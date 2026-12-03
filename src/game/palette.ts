// Palette colours the game draws in code, by role. Each is a colour from
// `art/palette.txt` (character in the comment), never a new one. Water and
// bank colours are each zone's (src/core/zones.ts).

export const PALETTE = {
  /** `k`, the darkest colour: page background and bars. */
  darkest: 0x10121c,
  /** `b`, brown: a grey-box bank sign's board. */
  signBoard: 0xa26d3f,
  /** `h`, pale heather: the tagline under a zone's name, dimmer than the name's cream. */
  zoneTagline: 0xdeceed,
  /** `d`, dark brown: a grey-box bank sign's post. */
  signPost: 0x6e4c30,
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
  /** `t`, tan: the splinters bursting off a collected repair crate. */
  splinter: 0xce9248,
  /** `w`, white: the repair crate's glint. */
  crateGlint: 0xffffff,
  /** `l`, lime: the heal glow on collecting a repair crate, pulsing on the launch and haloing the restored pip. */
  heal: 0x9de64e,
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

/**
 * The colour `share` of the way from `from` to `to`, channel by channel: 0 is
 * `from`, 1 is `to`. Between the two it is no palette colour, so only for a blend.
 */
export const blendColour = (from: number, to: number, share: number): number =>
  [16, 8, 0].reduce((colour, shift) => {
    const a = (from >> shift) & 0xff;
    const b = (to >> shift) & 0xff;
    return colour | (Math.round(a + (b - a) * share) << shift);
  }, 0);

/** A palette colour as a CSS hex string. */
export const cssColour = (colour: number): string => `#${colour.toString(16).padStart(6, '0')}`;
