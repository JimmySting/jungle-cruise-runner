import { describe, expect, it } from 'vitest';
import { createRun, type Run, type Steer } from './run';

/** Steps the run `ticks` times holding the same steer. */
const hold = (run: Run, steer: Steer, ticks: number): void => {
  for (let i = 0; i < ticks; i++) run.step(steer);
};
const NONE: Steer = { x: 0, y: 0 };
const UP: Steer = { x: 0, y: 1 };
const RIGHT: Steer = { x: 1, y: 0 };
const UP_RIGHT: Steer = { x: 1, y: 1 };
const LEFT: Steer = { x: -1, y: 0 };
const DOWN: Steer = { x: 0, y: -1 };

describe('run', () => {
  it('starts with no scroll', () => {
    expect(createRun({ tuning: { scrollSpeed: 120 } }).scroll).toBe(0);
  });

  it('advances the scroll by scroll speed × tick per step', () => {
    const run = createRun({ tuning: { scrollSpeed: 120 } });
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
    const run = createRun({ tuning: { scrollSpeed: 120 } });
    expect(run.distance).toBe(0);
    run.step();
    // 2 px of scroll.
    expect(run.distance).toBeCloseTo(0.25);
    for (let i = 1; i < 60; i++) run.step();
    // One second at 120 px/s: 120 px, 15 m.
    expect(run.distance).toBeCloseTo(15);
  });

  it("never counts the launch's own movement as distance", () => {
    const still = createRun({ viewHeight: 320 });
    const steered = createRun({ viewHeight: 320 });
    for (let i = 0; i < 60; i++) {
      still.step();
      steered.step({ x: 1, y: 1 });
    }
    expect(steered.launch.y).not.toBeCloseTo(still.launch.y);
    expect(steered.distance).toBe(still.distance);
  });
});

describe('launch movement', () => {
  it('drifts down with no input and rests on the bottom wall', () => {
    const run = createRun({ viewHeight: 320 });
    const start = run.launch.y;
    run.step(NONE);
    expect(run.launch.y).toBeLessThan(start);
    hold(run, NONE, 600);
    // The 24 px tall launch sits with its bottom edge on the view's bottom edge.
    expect(run.launch.y).toBe(12);
    run.step(NONE);
    expect(run.launch.y).toBe(12);
  });

  it('climbs off the bottom wall when steered up from rest', () => {
    const run = createRun({ viewHeight: 320 });
    hold(run, NONE, 600);
    expect(run.launch.y).toBe(12);
    hold(run, UP, 60);
    expect(run.launch.y).toBeGreaterThan(30);
  });

  it('beats the current while holding up and stops at the top limit', () => {
    const run = createRun({ viewHeight: 320 });
    const start = run.launch.y;
    hold(run, UP, 30);
    expect(run.launch.y).toBeGreaterThan(start);
    hold(run, UP, 600);
    // The launch's top edge stops 48 px below the view's top: 320 − 48 − 12.
    // Each bump off the limit lets the current pull it back a few px.
    let highest = 0;
    let lowest = Infinity;
    for (let i = 0; i < 120; i++) {
      run.step(UP);
      highest = Math.max(highest, run.launch.y);
      lowest = Math.min(lowest, run.launch.y);
    }
    expect(highest).toBe(260);
    expect(lowest).toBeGreaterThan(250);
  });

  it('bleeds speed with drag after input stops, drifting on', () => {
    const run = createRun({ viewHeight: 320 });
    hold(run, RIGHT, 30);
    const steered = run.launch.vx;
    const x = run.launch.x;
    hold(run, NONE, 30);
    expect(run.launch.vx).toBeGreaterThan(0);
    expect(run.launch.vx).toBeLessThan(steered / 2);
    expect(run.launch.x).toBeGreaterThan(x);
    hold(run, NONE, 600);
    expect(run.launch.vx).toBeCloseTo(0);
  });

  it("caps the launch's own speed at top speed", () => {
    // No drag, so only the cap stops it speeding up.
    const run = createRun({ viewHeight: 320, tuning: { drag: 0, topSpeed: 50 } });
    hold(run, RIGHT, 60);
    expect(run.launch.vx).toBeCloseTo(50);
  });

  it('is no faster steering diagonally than straight', () => {
    const tuning = { drag: 0, topSpeed: 50 };
    const straight = createRun({ viewHeight: 320, tuning });
    const diagonal = createRun({ viewHeight: 320, tuning });
    for (const ticks of [5, 60]) {
      hold(straight, RIGHT, ticks);
      hold(diagonal, UP_RIGHT, ticks);
      expect(Math.hypot(diagonal.launch.vx, diagonal.launch.vy)).toBeCloseTo(straight.launch.vx);
    }
    expect(straight.launch.vx).toBeCloseTo(50);
  });

  it('adds the current on top of the top speed', () => {
    const run = createRun({ viewHeight: 320, tuning: { drag: 0, topSpeed: 50, current: 35 } });
    hold(run, DOWN, 15);
    expect(run.launch.vy).toBeCloseTo(-50);
    const y = run.launch.y;
    run.step(DOWN);
    // 50 px/s of its own plus 35 px/s of current, for one sixtieth of a second.
    expect(run.launch.y - y).toBeCloseTo(-85 / 60);
  });

  it.each([
    { bank: 'right', steer: RIGHT, edge: 146, bounced: -30 },
    { bank: 'left', steer: LEFT, edge: 34, bounced: 30 },
  ])('clamps at the $bank bank and bounces back by the bank bounce', ({ steer, edge, bounced }) => {
    // No drag, so the launch meets the bank at its 60 px/s top speed.
    const run = createRun({ viewHeight: 320, tuning: { drag: 0, topSpeed: 60, bankBounce: 0.5 } });
    for (let i = 0; i < 600 && run.launch.x !== edge; i++) run.step(steer);
    // The 16 px wide launch stays clear of the 26 px banks.
    expect(run.launch.x).toBe(edge);
    expect(run.launch.vx).toBeCloseTo(bounced);
  });

  it('bounces off the top limit too', () => {
    const run = createRun({ viewHeight: 320, tuning: { drag: 0, topSpeed: 60, bankBounce: 0.5 } });
    for (let i = 0; i < 600 && run.launch.y !== 260; i++) run.step(UP);
    expect(run.launch.y).toBe(260);
    expect(run.launch.vy).toBeCloseTo(-30);
  });

  it('keeps its distance from the bottom when the view height changes', () => {
    const run = createRun({ viewHeight: 320 });
    hold(run, NONE, 30);
    const { x, y } = run.launch;
    run.setViewHeight(400);
    expect(run.launch).toMatchObject({ x, y });
  });

  it('moves the top limit with the view height', () => {
    const run = createRun({ viewHeight: 320 });
    run.setViewHeight(400);
    hold(run, UP, 600);
    // 400 − 48 − 12.
    expect(run.launch.y).toBeGreaterThan(330);
    expect(run.launch.y).toBeLessThanOrEqual(340);
    // Shrinking the view below the launch puts it straight back inside.
    run.setViewHeight(320);
    expect(run.launch.y).toBe(260);
  });

  it('ends in the same state for the same inputs', () => {
    const script: Steer[] = [UP_RIGHT, UP, LEFT, NONE, DOWN, RIGHT, { x: -0.4, y: 0.7 }];
    const play = () => {
      const run = createRun({ viewHeight: 360 });
      for (let i = 0; i < 2000; i++) run.step(script[Math.floor(i / 37) % script.length]);
      return { scroll: run.scroll, ...run.launch };
    };
    expect(play()).toEqual(play());
  });
});
