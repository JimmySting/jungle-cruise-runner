// pnpm sfx:links
//
// Prints a ZzFX designer link for every named sound in src/game/sfx.ts. Open
// one, tweak it in the designer, and paste the array back into sfx.ts.

import { SFX } from '../src/game/sfx.ts';
import { sfxLink } from './audio.ts';

for (const [name, params] of Object.entries(SFX)) {
  console.log(`${name}: ${sfxLink(name, params)}`);
}
