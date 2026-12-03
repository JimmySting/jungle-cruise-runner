import { describe, expect, it } from 'vitest';
import { analyzeTranscript, source } from './context.ts';

const usage = (context: number, output: number) => ({
  input_tokens: 10,
  cache_read_input_tokens: context - 10,
  output_tokens: output,
});

const transcript = [
  { type: 'user', message: { content: 'Implement #1' } },
  {
    type: 'assistant',
    message: {
      id: 'a',
      usage: usage(60_000, 500),
      content: [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'git show abc' } }],
    },
  },
  // The same response continues in a second entry repeating its usage.
  {
    type: 'assistant',
    message: {
      id: 'a',
      usage: usage(60_000, 500),
      content: [{ type: 'tool_use', id: 't2', name: 'mcp__Claude_Browser__computer', input: {} }],
    },
  },
  {
    type: 'user',
    message: {
      content: [
        { type: 'tool_result', tool_use_id: 't1', content: 'x'.repeat(4000) },
        {
          type: 'tool_result',
          tool_use_id: 't2',
          content: [
            { type: 'text', text: 'ok' },
            { type: 'image', source: {} },
          ],
        },
      ],
    },
  },
  { type: 'assistant', message: { id: 'b', usage: usage(62_000, 200), content: [] } },
]
  .map((entry) => JSON.stringify(entry))
  .join('\n');

describe('analyzeTranscript', () => {
  const use = analyzeTranscript(transcript);

  it('reads start and peak context from the model calls', () => {
    expect(use.start).toBe(60_000);
    expect(use.peak).toBe(62_000);
  });

  it('counts each response once', () => {
    expect(use.output).toBe(700);
  });

  it('attributes tool results to their source', () => {
    expect(use.sources['read: git show/diff/log']).toEqual({ calls: 1, tokens: 1000, images: 0 });
    expect(use.sources['playtest']).toEqual({ calls: 1, tokens: 1, images: 1 });
  });
});

describe('source', () => {
  it('tells edit scripts from reads', () => {
    expect(source('Bash', "python3 - <<'EOF'\n")).toBe('edit scripts');
    expect(source('Bash', 'sed -n 1,80p src/core/run.ts')).toBe('read: shell');
  });
});
