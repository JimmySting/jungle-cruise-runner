/** What a Claude Code session transcript says about its context use. */
export interface ContextUse {
  /** Context tokens at the first model call: system prompt, tools, CLAUDE.md, skills. */
  start: number;
  /** Highest context tokens at any model call. */
  peak: number;
  /** Tokens the model wrote, thinking included. */
  output: number;
  /** Tool results by source. Tokens are estimated at 4 characters each. */
  sources: Record<string, { calls: number; tokens: number; images: number }>;
}

interface Block {
  type: string;
  id?: string;
  name?: string;
  input?: { command?: string };
  tool_use_id?: string;
  content?: string | Block[];
  text?: string;
}

interface Entry {
  type?: string;
  message?: {
    id?: string;
    content?: string | Block[];
    usage?: {
      input_tokens: number;
      output_tokens: number;
      cache_read_input_tokens?: number;
      cache_creation_input_tokens?: number;
    };
  };
}

/** Groups a tool call by what it fed into context. */
export function source(name: string, command = ''): string {
  if (name === 'Bash') {
    if (/<<'?EOF|python3 -|cat >/.test(command)) return 'edit scripts';
    if (/\bpnpm\b/.test(command)) return 'pnpm';
    if (/\bgh\b/.test(command)) return 'gh';
    if (/\bgit (show|diff|log)\b/.test(command)) return 'read: git show/diff/log';
    return 'read: shell';
  }
  if (name === 'Read') return 'read: Read';
  if (name.includes('Browser')) return 'playtest';
  if (name === 'Agent') return 'agents';
  if (name === 'Skill') return 'skills';
  return 'other';
}

export function analyzeTranscript(jsonl: string): ContextUse {
  const use: ContextUse = { start: 0, peak: 0, output: 0, sources: {} };
  const sourceOf = new Map<string, string>();
  const counted = new Set<string>();

  for (const line of jsonl.split('\n')) {
    if (!line.trim()) continue;
    const entry = JSON.parse(line) as Entry;
    const message = entry.message;
    if (!message || typeof message.content === 'string') continue;

    if (entry.type === 'assistant') {
      for (const block of message.content ?? []) {
        if (block.type === 'tool_use' && block.id) {
          sourceOf.set(block.id, source(block.name ?? '', block.input?.command));
        }
      }
      // One API response is split over several entries that repeat its usage.
      const usage = message.usage;
      if (usage && !counted.has(message.id ?? '')) {
        counted.add(message.id ?? '');
        const context =
          usage.input_tokens +
          (usage.cache_read_input_tokens ?? 0) +
          (usage.cache_creation_input_tokens ?? 0);
        use.start ||= context;
        use.peak = Math.max(use.peak, context);
        use.output += usage.output_tokens;
      }
    } else if (entry.type === 'user') {
      for (const block of message.content ?? []) {
        if (block.type !== 'tool_result') continue;
        const tally = (use.sources[sourceOf.get(block.tool_use_id ?? '') ?? 'other'] ??= {
          calls: 0,
          tokens: 0,
          images: 0,
        });
        tally.calls++;
        const parts =
          typeof block.content === 'string'
            ? [{ type: 'text', text: block.content }]
            : (block.content ?? []);
        for (const part of parts) {
          if (part.type === 'image') tally.images++;
          else tally.tokens += Math.round((part.text ?? '').length / 4);
        }
      }
    }
  }
  return use;
}
