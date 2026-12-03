// `pnpm context:report [transcript.jsonl ...]`: where this repo's Claude Code
// sessions spent context. With no arguments, reports the 5 latest sessions of
// this repo and its worktrees, plus their subagents.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { analyzeTranscript } from './context.ts';

const LATEST = 5;
const projectsDir = join(homedir(), '.claude', 'projects');

function latestTranscripts(): string[] {
  const gitDir = execFileSync('git', ['rev-parse', '--git-common-dir'], {
    encoding: 'utf8',
  }).trim();
  // Claude Code names a project's folder after its path, every non-alphanumeric made `-`.
  const slug = dirname(resolve(gitDir)).replace(/[^A-Za-z0-9]/g, '-');
  return readdirSync(projectsDir)
    .filter((dir) => dir.startsWith(slug))
    .flatMap((dir) =>
      readdirSync(join(projectsDir, dir))
        .filter((file) => file.endsWith('.jsonl'))
        .map((file) => join(projectsDir, dir, file)),
    )
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
    .slice(0, LATEST);
}

function subagentTranscripts(transcript: string): string[] {
  const dir = join(dirname(transcript), basename(transcript, '.jsonl'), 'subagents');
  try {
    return readdirSync(dir)
      .filter((file) => file.endsWith('.jsonl'))
      .map((file) => join(dir, file));
  } catch {
    return [];
  }
}

const k = (tokens: number) => `${Math.round(tokens / 1000)}k`;
const transcripts = process.argv.length > 2 ? process.argv.slice(2) : latestTranscripts();

for (const transcript of transcripts) {
  const use = analyzeTranscript(readFileSync(transcript, 'utf8'));
  console.log(`\n${basename(dirname(transcript))}`);
  console.log(
    `  start ${k(use.start)}  peak ${k(use.peak)}  output (thinking included) ${k(use.output)}`,
  );
  const sources = Object.entries(use.sources).sort(([, a], [, b]) => b.tokens - a.tokens);
  for (const [name, { calls, tokens, images }] of sources) {
    console.log(
      `  ${name.padEnd(24)} ≈${k(tokens).padStart(4)}  ${calls} calls${images ? `, ${images} images` : ''}`,
    );
  }
  for (const sub of subagentTranscripts(transcript)) {
    const subUse = analyzeTranscript(readFileSync(sub, 'utf8'));
    console.log(
      `  subagent ${basename(sub, '.jsonl')}: start ${k(subUse.start)}  peak ${k(subUse.peak)}`,
    );
  }
}
