import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING, OBSTACLE_TYPES, type Tuning } from './run';
import { formatTuning, parseStoredTuning } from './tuning';

/** A full tuning, independent of the committed defaults, so changing those never breaks these tests. */
const TUNING: Tuning = {
  startSpeed: 95,
  speedCap: 140,
  speedRamp: 500,
  startDensity: 8,
  densityCap: 15,
  densityRamp: 700,
  mixRamp: 400,
  rockUnlock: 0,
  rockWeight: 1,
  snagUnlock: 300,
  snagWeight: 0.5,
  logUnlock: 900,
  logWeight: 0.4,
  logDrift: 35,
  logSlide: 10,
  logSpin: 1.5,
  hippoUnlock: 1500,
  hippoWeight: 0.5,
  duckUnlock: 700,
  duckWeight: 0.2,
  duckDrift: 25,
  duckSlide: 6,
  crocUnlock: 1800,
  crocWeight: 0.5,
  crocSpeed: 50,
  crocCrossHeight: 240,
  whirlpoolUnlock: 500,
  whirlpoolWeight: 0.3,
  whirlpoolPull: 80,
  whirlpoolReach: 28,
  reedsUnlock: 300,
  reedsWeight: 0.3,
  reedsSteering: 0.6,
  reedsDrag: 4,
  eddyUnlock: 400,
  eddyWeight: 0.3,
  eddyShove: 70,
  nuisanceGap: 60,
  crateDrift: 15,
  crateGap: 200,
  acceleration: 220,
  drag: 2.2,
  topSpeed: 110,
  current: 35,
  bankBounce: 0.45,
  dragGain: 1.2,
  fullSteerDistance: 20,
  reachBottomMargin: 32,
  launchHitboxInset: 2,
  rockHitboxInset: 3,
  snagHitboxInset: 2,
  logHitboxInset: 7,
  hippoHitboxInset: 4,
  hippoTellDistance: 72,
  hippoLineUpWidth: 48,
  duckHitboxInset: 2,
  crocHitboxInset: 4,
  whirlpoolHitboxInset: 3,
  reedsHitboxInset: 1,
  eddyHitboxInset: 1,
  rowGapMin: 36,
  warmupDuration: 2,
  breatherLength: 30,
  zoneLength: 400,
  fillerLength: 50,
  wayThroughMargin: 16,
  hitstopDuration: 0.08,
  graceDuration: 1.2,
  knockbackSpeed: 90,
  sinkingBeatDuration: 1.5,
  reportLockout: 0.5,
};

describe('formatTuning', () => {
  it('writes the tuning as the core defaults declaration', () => {
    expect(formatTuning(TUNING)).toBe(
      `export const DEFAULT_TUNING: Readonly<Tuning> = {
  startSpeed: 95,
  speedCap: 140,
  speedRamp: 500,
  startDensity: 8,
  densityCap: 15,
  densityRamp: 700,
  mixRamp: 400,
  rockUnlock: 0,
  rockWeight: 1,
  snagUnlock: 300,
  snagWeight: 0.5,
  logUnlock: 900,
  logWeight: 0.4,
  logDrift: 35,
  logSlide: 10,
  logSpin: 1.5,
  hippoUnlock: 1500,
  hippoWeight: 0.5,
  duckUnlock: 700,
  duckWeight: 0.2,
  duckDrift: 25,
  duckSlide: 6,
  crocUnlock: 1800,
  crocWeight: 0.5,
  crocSpeed: 50,
  crocCrossHeight: 240,
  whirlpoolUnlock: 500,
  whirlpoolWeight: 0.3,
  whirlpoolPull: 80,
  whirlpoolReach: 28,
  reedsUnlock: 300,
  reedsWeight: 0.3,
  reedsSteering: 0.6,
  reedsDrag: 4,
  eddyUnlock: 400,
  eddyWeight: 0.3,
  eddyShove: 70,
  nuisanceGap: 60,
  crateDrift: 15,
  crateGap: 200,
  acceleration: 220,
  drag: 2.2,
  topSpeed: 110,
  current: 35,
  bankBounce: 0.45,
  dragGain: 1.2,
  fullSteerDistance: 20,
  reachBottomMargin: 32,
  launchHitboxInset: 2,
  rockHitboxInset: 3,
  snagHitboxInset: 2,
  logHitboxInset: 7,
  hippoHitboxInset: 4,
  hippoTellDistance: 72,
  hippoLineUpWidth: 48,
  duckHitboxInset: 2,
  crocHitboxInset: 4,
  whirlpoolHitboxInset: 3,
  reedsHitboxInset: 1,
  eddyHitboxInset: 1,
  rowGapMin: 36,
  warmupDuration: 2,
  breatherLength: 30,
  zoneLength: 400,
  fillerLength: 50,
  wayThroughMargin: 16,
  hitstopDuration: 0.08,
  graceDuration: 1.2,
  knockbackSpeed: 90,
  sinkingBeatDuration: 1.5,
  reportLockout: 0.5,
};
`,
    );
  });

  it('drops floating-point noise from the values', () => {
    // 0.1 + 0.2 and 7 × 0.35 are what stepping a 0.05-step slider can land on.
    const text = formatTuning({ ...TUNING, bankBounce: 0.1 + 0.2, drag: 7 * 0.35 });
    expect(text).toContain('  bankBounce: 0.3,\n');
    expect(text).toContain('  drag: 2.45,\n');
  });
});

describe('parseStoredTuning', () => {
  it('reads back stored tuning values', () => {
    expect(parseStoredTuning(JSON.stringify({ startSpeed: 95, drag: 3.5 }))).toEqual({
      startSpeed: 95,
      drag: 3.5,
    });
  });

  it.each([
    { stored: 'null', what: 'nothing stored' },
    { stored: '{not json', what: 'broken JSON' },
    { stored: '[1, 2]', what: 'an array' },
    { stored: '42', what: 'a number' },
  ])('reads no values from $what', ({ stored }) => {
    expect(parseStoredTuning(stored === 'null' ? null : stored)).toEqual({});
  });

  it('drops unknown keys and values that are not finite numbers', () => {
    const stored = JSON.stringify({ startSpeed: 95, drag: '3', topSpeed: null, warp: 9 });
    expect(parseStoredTuning(stored)).toEqual({ startSpeed: 95 });
  });
});

describe('default tuning', () => {
  const nuisances = Object.entries(OBSTACLE_TYPES).flatMap(([type, { pull, shove }]) => {
    const force = pull?.force ?? shove?.force;
    return force ? [{ type, force }] : [];
  });
  const slowing = Object.entries(OBSTACLE_TYPES).flatMap(([type, { slow }]) =>
    slow ? [{ type, slow }] : [],
  );

  it('has a nuisance of each effect to check', () => {
    expect(nuisances.length).toBeGreaterThan(0);
    expect(slowing.length).toBeGreaterThan(0);
    expect(nuisances.map(({ type }) => type)).toContain('eddy');
  });

  it.each(nuisances)("keeps the $type's force below full steering", ({ force }) => {
    expect(DEFAULT_TUNING[force]).toBeLessThan(DEFAULT_TUNING.acceleration);
  });

  it.each(slowing)('keeps some steering, but less than full, inside $type', ({ slow }) => {
    expect(DEFAULT_TUNING[slow.steering]).toBeGreaterThan(0);
    expect(DEFAULT_TUNING[slow.steering]).toBeLessThan(1);
  });

  it.each(slowing)('makes the drag heavier inside $type', ({ slow }) => {
    expect(DEFAULT_TUNING[slow.drag]).toBeGreaterThan(DEFAULT_TUNING.drag);
  });
});
