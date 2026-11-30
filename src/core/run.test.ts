import { describe, expect, it } from 'vitest';
import { createRun } from './run';

describe('run', () => {
  it('starts with no scroll', () => {
    expect(createRun({ scrollSpeed: 120 }).scroll).toBe(0);
  });

  it('advances the scroll by scroll speed × tick per step', () => {
    const run = createRun({ scrollSpeed: 120 });
    run.step();
    expect(run.scroll).toBeCloseTo(2);
    for (let i = 1; i < 30; i++) run.step();
    // Half a second at 120 px/s.
    expect(run.scroll).toBeCloseTo(60);
  });

  it('scrolls at the default scroll speed when given no tuning', () => {
    const run = createRun();
    for (let i = 0; i < 60; i++) run.step();
    expect(run.scroll).toBeCloseTo(70);
  });
});
