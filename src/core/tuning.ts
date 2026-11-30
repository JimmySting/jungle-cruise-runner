// Tuning as text, for the dev tuning panel (src/game/dev/): the "Copy as TS"
// output and the values it keeps in localStorage.

import { DEFAULT_TUNING, type Tuning } from './run';

/** Every tuning key, in the order the core defaults declare them. */
const KEYS = Object.keys(DEFAULT_TUNING) as (keyof Tuning)[];

/** Rounds off floating-point noise (0.30000000000000004 → 0.3); 10 significant digits is far finer than any slider step. */
const dropFloatNoise = (value: number): number => Number(value.toPrecision(10));

/** The tuning as a `DEFAULT_TUNING` declaration, ready to paste over the one in `run.ts`. */
export const formatTuning = (tuning: Tuning): string =>
  [
    'export const DEFAULT_TUNING: Readonly<Tuning> = {',
    ...KEYS.map((key) => `  ${key}: ${dropFloatNoise(tuning[key])},`),
    '};',
    '',
  ].join('\n');

/**
 * Stored tuning (JSON, as the panel writes it) back as values. Anything that
 * isn't a known key with a finite number is dropped, so bad storage never
 * stops the run from starting.
 */
export const parseStoredTuning = (raw: string | null): Partial<Tuning> => {
  let stored: unknown;
  try {
    stored = JSON.parse(raw ?? '{}');
  } catch {
    return {};
  }
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) return {};
  const values: Partial<Tuning> = {};
  for (const key of KEYS) {
    const value = (stored as Record<string, unknown>)[key];
    if (typeof value === 'number' && Number.isFinite(value)) values[key] = value;
  }
  return values;
};
