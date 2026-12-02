import { describe, expect, it } from 'vitest';
import { difficultyAt } from './difficulty';
import { DEFAULT_TUNING, type Tuning } from './run';

/** A curve independent of the committed defaults: speed over 0–100 m, density over 100–300 m, mix over 300–600 m. */
const CURVE: Tuning = {
  ...DEFAULT_TUNING,
  startSpeed: 100,
  speedCap: 160,
  speedRamp: 100,
  startDensity: 6,
  densityCap: 12,
  densityRamp: 200,
  mixRamp: 300,
  rockUnlock: 0,
  rockWeight: 2,
  snagUnlock: 0,
  snagWeight: 1,
  hippoUnlock: 0,
  hippoWeight: 1,
};

describe('difficultyAt', () => {
  it.each([
    { at: 'the start', distance: 0, scrollSpeed: 100, density: 6 },
    { at: 'halfway up the speed ramp', distance: 50, scrollSpeed: 130, density: 6 },
    { at: 'the speed cap', distance: 100, scrollSpeed: 160, density: 6 },
    { at: 'halfway up the density ramp', distance: 200, scrollSpeed: 160, density: 9 },
    { at: 'the density cap', distance: 300, scrollSpeed: 160, density: 12 },
    { at: 'the mix cap', distance: 600, scrollSpeed: 160, density: 12 },
    { at: 'far past every cap', distance: 50_000, scrollSpeed: 160, density: 12 },
  ])('gives scroll speed and density at $at', ({ distance, scrollSpeed, density }) => {
    expect(difficultyAt(distance, CURVE)).toMatchObject({ scrollSpeed, density });
  });

  it('raises density only once speed has capped, and the mix only once density has', () => {
    const tuning = { ...CURVE, rockUnlock: 1 };
    let previous = difficultyAt(0, tuning);
    for (let distance = 1; distance <= 700; distance++) {
      const now = difficultyAt(distance, tuning);
      if (now.density > previous.density) expect(previous.scrollSpeed).toBe(CURVE.speedCap);
      if (now.mix.rock !== previous.mix.rock) expect(previous.density).toBe(CURVE.densityCap);
      previous = now;
    }
  });

  it('gives a type unlocked from the start its base weight all run', () => {
    for (const distance of [0, 150, 450, 50_000]) {
      expect(difficultyAt(distance, CURVE).mix).toMatchObject({ rock: 2, snag: 1, hippo: 1 });
    }
  });

  it.each([
    { at: 'before its unlock, inside the mix ramp', distance: 399, rock: 0 },
    { at: 'its unlock, a third up the mix ramp', distance: 400, rock: 2 / 3 },
    { at: 'the mix cap', distance: 600, rock: 2 },
    { at: 'far past every cap', distance: 50_000, rock: 2 },
  ])('fades a later type in over the mix ramp: weight at $at', ({ distance, rock }) => {
    const mix = difficultyAt(distance, { ...CURVE, rockUnlock: 400 }).mix;
    expect(mix.rock).toBeCloseTo(rock);
  });

  it('keeps a later type out of the mix until density has capped, even if it unlocks sooner', () => {
    const tuning = { ...CURVE, rockUnlock: 50 };
    expect(difficultyAt(299, tuning).mix.rock).toBe(0);
    expect(difficultyAt(450, tuning).mix.rock).toBeCloseTo(1);
  });

  it('jumps straight to a cap when its ramp is 0 m long', () => {
    const tuning = { ...CURVE, speedRamp: 0, densityRamp: 0, mixRamp: 0, rockUnlock: 10 };
    expect(difficultyAt(0, tuning)).toMatchObject({ scrollSpeed: 160, density: 12 });
    expect(difficultyAt(10, tuning).mix.rock).toBe(2);
  });
});
