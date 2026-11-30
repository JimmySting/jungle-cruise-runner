// Palette colours the game draws in code, by role. Each is a colour from
// `art/palette.txt` (character in the comment), never a new one.

export const PALETTE = {
  /** `k`, the darkest colour: page background and bars. */
  darkest: 0x10121c,
  /** `U`, the water tile's base colour. */
  water: 0x3859b3,
  /** `G`, dark green: both banks. */
  bank: 0x26854c,
  /** `g`, green: the bank tick marks that show the scroll speed. */
  bankTick: 0x5ab552,
  /** `c`, cream: HUD text. */
  hudText: 0xf7f3b7,
  /** `H`, heather: grey-box rocks. */
  rock: 0xb0a7b8,
  /** `v`, violet: grey-box spent rocks, darker than live ones. */
  spentRock: 0x8c78a5,
  /** `K`, near black: the crack across a spent rock. */
  rockCrack: 0x2c1e31,
  /** `r`, red: a grey-box lifebuoy pip with its hull still there. */
  hullPip: 0xec273f,
  /** `D`, darkest brown: a lifebuoy pip whose hull is gone. */
  hullPipLost: 0x4d3533,
} as const;

/** A palette colour as a CSS hex string. */
export const cssColour = (colour: number): string => `#${colour.toString(16).padStart(6, '0')}`;
