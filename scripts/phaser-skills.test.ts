import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { syncPhaserSkills } from './phaser-skills.ts';

const LICENSE_TEXT = 'The MIT License (MIT)\n\nCopyright (c) 2026 Phaser Studio Inc.\n';

let root: string;
let phaserDir: string;
let skillsDir: string;

async function addSkill(name: string, body = `# ${name}\n`, extra: Record<string, string> = {}) {
  const dir = join(phaserDir, 'skills', name);
  await mkdir(join(dir, 'references'), { recursive: true });
  await writeFile(
    join(dir, 'SKILL.md'),
    `---\nname: ${name}\ndescription: "Use for ${name}."\n---\n\n${body}`,
  );
  for (const [file, content] of Object.entries(extra)) {
    await writeFile(join(dir, file), content);
  }
}

const read = (...parts: string[]) => readFile(join(skillsDir, ...parts), 'utf8');

async function snapshotTree(dir: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) {
      const path = join(entry.parentPath, entry.name);
      out[path.slice(dir.length)] = await readFile(path, 'utf8');
    }
  }
  return out;
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'phaser-skills-'));
  phaserDir = join(root, 'phaser');
  skillsDir = join(root, '.claude', 'skills');
  await mkdir(join(phaserDir, 'skills'), { recursive: true });
  await writeFile(join(phaserDir, 'package.json'), JSON.stringify({ version: '4.2.1' }));
  await writeFile(join(phaserDir, 'LICENSE.md'), LICENSE_TEXT);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('syncPhaserSkills', () => {
  it('vendors each skill as phaser-<name>, skipping the physics skills', async () => {
    for (const name of ['scenes', 'tweens', 'physics-arcade', 'physics-matter']) {
      await addSkill(name);
    }

    await syncPhaserSkills({ phaserDir, skillsDir });

    const dirs = (await readdir(skillsDir, { withFileTypes: true }))
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort();
    expect(dirs).toEqual(['phaser-scenes', 'phaser-tweens']);
  });

  it("rewrites each skill's frontmatter name to its directory name", async () => {
    await addSkill('scenes');

    await syncPhaserSkills({ phaserDir, skillsDir });

    expect(await read('phaser-scenes', 'SKILL.md')).toBe(
      '---\nname: phaser-scenes\ndescription: "Use for scenes."\n---\n\n# scenes\n',
    );
  });

  it('copies reference files alongside each skill', async () => {
    await addSkill('scenes');
    await writeFile(join(phaserDir, 'skills', 'scenes', 'references', 'REFERENCE.md'), '# Ref\n');

    await syncPhaserSkills({ phaserDir, skillsDir });

    expect(await read('phaser-scenes', 'references', 'REFERENCE.md')).toBe('# Ref\n');
  });

  it('repoints links between vendored skills at their new directories', async () => {
    await addSkill(
      'scenes',
      '**Related skills:** ../tweens/SKILL.md, ../physics-arcade/SKILL.md\n',
    );
    await addSkill('tweens');
    await addSkill('physics-arcade');

    await syncPhaserSkills({ phaserDir, skillsDir });

    expect(await read('phaser-scenes', 'SKILL.md')).toContain(
      '**Related skills:** ../phaser-tweens/SKILL.md, ../physics-arcade/SKILL.md\n',
    );
  });

  it('writes a vendoring note naming the Phaser version and carrying its MIT license', async () => {
    await addSkill('scenes');

    await syncPhaserSkills({ phaserDir, skillsDir });

    const note = await read('PHASER-SKILLS.md');
    expect(note).toContain('Phaser 4.2.1');
    expect(note).toContain('`pnpm skills:sync`');
    expect(note).toContain(LICENSE_TEXT);
  });

  it('leaves the output unchanged when run twice', async () => {
    await addSkill('scenes', '../tweens/SKILL.md\n');
    await addSkill('tweens');

    await syncPhaserSkills({ phaserDir, skillsDir });
    const first = await snapshotTree(skillsDir);
    await syncPhaserSkills({ phaserDir, skillsDir });

    expect(await snapshotTree(skillsDir)).toEqual(first);
  });

  it('removes skills Phaser no longer ships, but keeps non-Phaser skills', async () => {
    await addSkill('scenes');
    await addSkill('tweens');
    await mkdir(join(skillsDir, 'my-skill'), { recursive: true });
    await writeFile(join(skillsDir, 'my-skill', 'SKILL.md'), 'mine\n');
    await syncPhaserSkills({ phaserDir, skillsDir });

    await rm(join(phaserDir, 'skills', 'tweens'), { recursive: true });
    await syncPhaserSkills({ phaserDir, skillsDir });

    const dirs = (await readdir(skillsDir)).sort();
    expect(dirs).toEqual(['PHASER-SKILLS.md', 'my-skill', 'phaser-scenes']);
    expect(await read('my-skill', 'SKILL.md')).toBe('mine\n');
  });
});
