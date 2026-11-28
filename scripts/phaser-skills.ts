import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Skills not vendored: ADR 0002 rules out physics bodies. */
const EXCLUDED_SKILLS = new Set(['physics-arcade', 'physics-matter']);

const PREFIX = 'phaser-';
const NOTE_FILE = 'PHASER-SKILLS.md';

export interface SyncOptions {
  /** Root of the installed Phaser package (holds `package.json`, `LICENSE.md`, `skills/`). */
  phaserDir: string;
  /** Project skills directory, e.g. `.claude/skills`. */
  skillsDir: string;
}

/**
 * Replaces every `phaser-*` skill in `skillsDir` with a fresh copy of the
 * installed Phaser package's skills, then writes the vendoring note.
 * Deterministic: a second run with the same Phaser leaves no diff.
 */
export async function syncPhaserSkills({ phaserDir, skillsDir }: SyncOptions): Promise<string[]> {
  const sourceDir = join(phaserDir, 'skills');
  const upstreamNames = (await readdir(sourceDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && !EXCLUDED_SKILLS.has(entry.name))
    .map((entry) => entry.name)
    .sort();
  const upstreamSet = new Set(upstreamNames);
  const vendoredNames = upstreamNames.map((name) => PREFIX + name);

  await removePreviousSync(skillsDir);

  for (const [i, upstreamName] of upstreamNames.entries()) {
    const vendoredName = vendoredNames[i]!;
    const target = join(skillsDir, vendoredName);
    await cp(join(sourceDir, upstreamName), target, { recursive: true });
    await rewriteMarkdown(target, (text) => rewriteLinks(text, upstreamSet));
    const skillFile = join(target, 'SKILL.md');
    await writeFile(skillFile, renameSkill(await readFile(skillFile, 'utf8'), vendoredName));
  }

  const { version } = JSON.parse(await readFile(join(phaserDir, 'package.json'), 'utf8')) as {
    version: string;
  };
  const license = (await readFile(join(phaserDir, 'LICENSE.md'), 'utf8')).replace(/\r\n/g, '\n');
  await writeFile(join(skillsDir, NOTE_FILE), vendoringNote(version, vendoredNames, license));

  return vendoredNames;
}

async function removePreviousSync(skillsDir: string): Promise<void> {
  let entries;
  try {
    entries = await readdir(skillsDir, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  for (const entry of entries) {
    if ((entry.isDirectory() && entry.name.startsWith(PREFIX)) || entry.name === NOTE_FILE) {
      await rm(join(skillsDir, entry.name), { recursive: true, force: true });
    }
  }
}

async function rewriteMarkdown(dir: string, transform: (text: string) => string): Promise<void> {
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.md')) {
      const path = join(entry.parentPath, entry.name);
      await writeFile(path, transform(await readFile(path, 'utf8')));
    }
  }
}

function renameSkill(skill: string, name: string): string {
  const frontmatter = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(skill)?.[0];
  if (!frontmatter || !/^name:/m.test(frontmatter)) {
    throw new Error(`No frontmatter name to rewrite for ${name}`);
  }
  return frontmatter.replace(/^name:.*$/m, `name: ${name}`) + skill.slice(frontmatter.length);
}

/** Repoints `../<skill>/` links at the renamed directory; excluded skills stay as they are. */
function rewriteLinks(text: string, upstreamNames: Set<string>): string {
  return text.replace(/\.\.\/([a-z0-9-]+)\//g, (link, name: string) =>
    upstreamNames.has(name) ? `../${PREFIX}${name}/` : link,
  );
}

function vendoringNote(version: string, vendoredNames: string[], license: string): string {
  return `# Vendored Phaser skills

The \`${PREFIX}*\` skills in this directory are copied from Phaser ${version}'s
first-party skills (\`node_modules/phaser/skills/\`). Do not edit them by hand:
re-run \`pnpm skills:sync\` after bumping Phaser and commit the result.

Changes from upstream:

- Each skill lives in \`${PREFIX}<name>/\` and its frontmatter \`name\` matches.
- Links between vendored skills point at the renamed directories. Links to
  the excluded skills are left as they are and do not resolve.
- Not vendored: ${[...EXCLUDED_SKILLS].sort().join(', ')} (ADR 0002 rules out physics bodies).

Vendored skills (${vendoredNames.length}): ${vendoredNames.join(', ')}.

## Phaser license

${license.trimEnd()}
`;
}
