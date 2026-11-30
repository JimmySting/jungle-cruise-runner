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

  it('grows distance by scroll ÷ 8 per step', () => {
    const run = createRun({ scrollSpeed: 120 });
    expect(run.distance).toBe(0);
    run.step();
    // 2 px of scroll.
    expect(run.distance).toBeCloseTo(0.25);
    for (let i = 1; i < 60; i++) run.step();
    // One second at 120 px/s: 120 px, 15 m.
    expect(run.distance).toBeCloseTo(15);
  });
});
