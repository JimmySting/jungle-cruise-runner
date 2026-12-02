// Copy: every line of the game's words, as data (spec #25). M3 swaps single
// lines for shuffle-bag pools and M4c writes the real lines; neither touches code.

import type { HazardType } from './run';

/** The heading on the incident report: the River Authority's form. */
export const FORM_HEADER = 'RIVER AUTHORITY\nINCIDENT REPORT';

/** The form's number and revision, printed small in the report's bottom corners. */
export const FORM_NUMBER = 'RA-27b';
export const FORM_REVISION = 'REV. 3';

/** The Cause (GLOSSARY.md) named on the incident report, per hazard type. */
export const CAUSES: Readonly<Record<HazardType, string>> = {
  rock: 'Unscheduled Geological Contact',
  snag: 'Arboreal Obstruction',
  log: 'Floating Timber (Unlicensed)',
  hippo: 'Hippopotamus (Disgruntled)',
  duck: 'Waterfowl, Inflatable',
  croc: 'Reptile, Crossing',
};

/** The field labels on the incident report; `highScore` also labels it on the title screen. */
export const LABELS = {
  cause: 'CAUSE',
  distance: 'DISTANCE',
  rank: 'RANK',
  highScore: 'HIGH SCORE',
} as const;

/** The deadpan remark on the incident report. A placeholder until M4c. */
export const REMARK = 'Vessel performed as expected.';

/** The word stamped across the incident report. */
export const STAMP = 'SUNK';

/** The action on the incident report that starts a new run in place. */
export const AGAIN = 'AGAIN';

/** The action on the incident report that goes back to the title screen. */
export const TITLE = 'TITLE';

/** The tagline (GLOSSARY.md) under the title. One placeholder until M3's pool. */
export const TAGLINE = 'Licensed for river use. Mostly.';

/** The one-time HUD flash, and the second stamp on the incident report, for a new record. */
export const NEW_RECORD = 'NEW RECORD';

/** One rank (GLOSSARY.md): the title for any distance from `from` whole metres up to the next row's. */
export interface RankRow {
  readonly from: number;
  readonly title: string;
}

/** Ranks by distance, lowest first, the first from 0 m. Placeholder rows until M4c. */
export const RANKS: readonly RankRow[] = [
  { from: 0, title: 'Bilge Apprentice' },
  { from: 500, title: 'Deckhand of Some Note' },
  { from: 2000, title: 'Admiral of Damp' },
];

/** The Music and SFX toggles' labels on the title and the report, followed by `on` or `off`. */
export const TOGGLES = {
  music: 'MUSIC',
  sfx: 'SFX',
  on: 'ON',
  off: 'OFF',
} as const;

/** The marker on the title and the report while muted. */
export const MUTED = 'MUTED';

/** Shown while the run is held (GLOSSARY.md), worded for a touch screen and for a keyboard. */
export const TAP_TO_CONTINUE = 'TAP TO CONTINUE';
export const ANY_KEY_TO_CONTINUE = 'ANY KEY TO CONTINUE';

/** The River Authority's notice over the game while a phone is in landscape. */
export const UPRIGHT_HEADER = 'RIVER AUTHORITY NOTICE';
export const TURN_ME_UPRIGHT = 'TURN ME UPRIGHT';

/** The first-run hint (GLOSSARY.md), worded for a touch screen and for a keyboard. */
export const HINTS = {
  touch: 'DRAG TO STEER',
  key: 'ARROWS / WASD',
} as const;
