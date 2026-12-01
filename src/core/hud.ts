// The HUD's words: presentation rather than a game rule, but Phaser-free, so
// it lives in the core where it can be tested against the font's data.

/** From this many metres on, the HUD drops the unit so the right-bank slot fits up to 99,999. */
const DROP_UNIT_FROM = 10_000;

/** Whole metres as the HUD's right-bank slot shows them: "1240m", then "12400" from 10,000 m on. */
export const hudDistance = (metres: number): string =>
  metres >= DROP_UNIT_FROM ? String(metres) : `${metres}m`;
