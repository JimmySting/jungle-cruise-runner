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
  /** `v`, violet: grey-box spent rocks, darker than live ones, and the tint on spent snags. */
  spentRock: 0x8c78a5,
  /** `K`, near black: the crack across a spent rock. */
  rockCrack: 0x2c1e31,
  /** `r`, red: a grey-box lifebuoy pip with its hull still there. */
  hullPip: 0xec273f,
  /** `D`, darkest brown: a lifebuoy pip whose hull is gone. */
  hullPipLost: 0x4d3533,
  /** `w`, white: the hit flash on the launch, the spray at a hit and a pip popping off. */
  hitWhite: 0xffffff,
  /** `H`, heather: the grey puffs from the stack at 2 hull. */
  puff: 0xb0a7b8,
  /** `K`, near black: the black smoke at 1 hull. */
  smoke: 0x2c1e31,
  /** `K`, near black: the grey-box dents on the launch at 1 hull. */
  dent: 0x2c1e31,
  /** `b`, brown: the grey-box patch on the launch at 2 hull and below. */
  patch: 0xa26d3f,
  /** `d`, dark brown: the seam across the patch. */
  patchSeam: 0x6e4c30,
  /** `m`, mint: the bubbles as the launch sinks. */
  bubble: 0xd3eed3,
  /** `W`, off-white: the incident report's paper. */
  reportPaper: 0xf6e8e0,
  /** `C`, darker cream: the incident report's dog-eared corner, folded over. */
  reportFold: 0xe8d282,
  /** `K`, near black: the incident report's printing, its outline, and the Again button. */
  reportInk: 0x2c1e31,
  /** `H`, heather: the incident report's ruled lines and labels. */
  reportRule: 0xb0a7b8,
  /** `r`, red: the rubber stamp on the incident report. */
  stamp: 0xec273f,
  /** `y`, yellow: the outline round the focused action on the incident report. */
  focus: 0xf3a833,
} as const;

/** A palette colour as a CSS hex string. */
export const cssColour = (colour: number): string => `#${colour.toString(16).padStart(6, '0')}`;
