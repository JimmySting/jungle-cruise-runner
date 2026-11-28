// `pnpm skills:sync`: vendors the installed Phaser package's skills into
// .claude/skills/. Run by hand after bumping Phaser, then commit the result.
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncPhaserSkills } from './phaser-skills.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const phaserDir = dirname(createRequire(import.meta.url).resolve('phaser/package.json'));
const skillsDir = join(root, '.claude', 'skills');

const vendoredNames = await syncPhaserSkills({ phaserDir, skillsDir });
console.log(`Vendored ${vendoredNames.length} Phaser skills into ${relative(root, skillsDir)}/`);
