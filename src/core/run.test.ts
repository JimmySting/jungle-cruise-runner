import { describe, expect, it } from 'vitest';
import {
  createRun as createAnyRun,
  DEFAULT_TUNING,
  type Drag,
  CRATE_SIZE,
  CROC_HEIGHT,
  EDDY_HEIGHT,
  HIPPO_HEIGHT,
  HIPPO_WIDTH,
  LAUNCH_HEIGHT,
  LAUNCH_WIDTH,
  type Obstacle,
  PX_PER_METRE,
  REEDS_HEIGHT,
  REEDS_WIDTH,
  ROCK_SIZE,
  type Run,
  type RunEvent,
  type RunOptions,
  type Steer,
  TICK,
  type Tuning,
} from './run';
import { type Bank, createPlanner, crocX, type Planner } from './planner';
import {
  crateRows,
  crocRows,
  duckRows,
  eddyRows,
  hippoRows,
  logRows,
  NO_ROCKS,
  reedsRows,
  rowsAt,
  snagRows,
  whirlpoolRows,
} from './stub-planners';
import { VIEW_WIDTH } from './view';
import { CAUSES } from './copy';
import { DEALT_ZONES, OPENER, ZONE_BLEND_LENGTH, type Zone } from './zones';

/** A run with no rocks in the way unless the test brings its own planner, so random rocks never knock a test's launch about. */
const createRun = (options: RunOptions = {}): Run =>
  createAnyRun({ planner: NO_ROCKS, ...options });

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

/** Tuning for a river that scrolls at `speed` px/s all run: the difficulty curve starts at its cap. */
const steady = (speed: number): Partial<Tuning> => ({ startSpeed: speed, speedCap: speed });

/** The last step's events but zone entries, which every run has whatever its obstacles. */
const obstacleEvents = (run: Run): RunEvent[] =>
  run.events.filter(({ type }) => type !== 'zoneEntry');

/** Steps until the first hit, then returns the run with that step's events still readable. */
const untilHit = (run: Run, steer: Steer = NONE): Run => {
  for (let i = 0; i < 6000; i++) {
    run.step(steer);
    if (run.events.some((event) => event.type === 'hit')) return run;
  }
  throw new Error('no hit');
};

describe('run', () => {
  it('starts with no scroll', () => {
    expect(createRun({ tuning: steady(120) }).scroll).toBe(0);
  });

  it('advances the scroll by scroll speed × tick per step', () => {
    const run = createRun({ tuning: { ...steady(120), warmupDuration: 0 } });
    run.step();
    expect(run.scroll).toBeCloseTo(2);
    for (let i = 1; i < 30; i++) run.step();
    // Half a second at 120 px/s.
    expect(run.scroll).toBeCloseTo(60);
  });

  it('starts at the default start speed when given no other tuning', () => {
    const run = createRun({ tuning: { warmupDuration: 0 } });
    run.step();
    // 100 px/s for one tick.
    expect(run.scroll).toBeCloseTo(100 * TICK);
  });

  it('scrolls at the difficulty curve’s speed for the distance so far', () => {
    // 60 px/s at the start, up to 120 px/s by 10 m.
    const curve = { startSpeed: 60, speedCap: 120, speedRamp: 10, warmupDuration: 0 };
    const run = createRun({ tuning: curve });
    /** Scroll speed over the next step, in px/s. */
    const speed = () => {
      const before = run.scroll;
      run.step();
      return (run.scroll - before) / TICK;
    };
    expect(speed()).toBeCloseTo(60);
    while (run.distance < 5) run.step();
    // Halfway up the ramp; one tick of 2 px is at most 0.25 m, so within 3 px/s.
    expect(Math.abs(speed() - 90)).toBeLessThan(3);
    while (run.distance < 10) run.step();
    expect(speed()).toBeCloseTo(120);
    while (run.distance < 1000) run.step();
    expect(speed()).toBeCloseTo(120);
  });

  it('grows distance by scroll ÷ 8 per step', () => {
    const run = createRun({ tuning: { ...steady(120), warmupDuration: 0 } });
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
    // The 24 px tall launch sits with its bottom edge 32 px up, leaving room for a thumb below.
    expect(run.launch.y).toBe(44);
    run.step(NONE);
    expect(run.launch.y).toBe(44);
  });

  it('rests on the bottom wall at the tuned reach bottom margin', () => {
    const run = createRun({ viewHeight: 320, tuning: { reachBottomMargin: 0 } });
    hold(run, NONE, 600);
    // With no margin the launch's bottom edge is on the view's bottom edge.
    expect(run.launch.y).toBe(12);
  });

  it('climbs off the bottom wall when steered up from rest', () => {
    const run = createRun({ viewHeight: 320 });
    hold(run, NONE, 600);
    expect(run.launch.y).toBe(44);
    hold(run, UP, 60);
    expect(run.launch.y).toBeGreaterThan(62);
  });

  it('beats the current while holding up and stops at the top limit', () => {
    const run = createRun({ viewHeight: 320 });
    const start = run.launch.y;
    hold(run, UP, 45);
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
    hold(run, DOWN, 20);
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

  it.each([
    { bank: 'right', steer: RIGHT },
    { bank: 'left', steer: LEFT },
  ])('bumps the $bank bank once when it meets it, not again while held against it', ({ steer }) => {
    const run = createRun({ viewHeight: 320 });
    let bumps = 0;
    // 5 s holding into the bank: it gets there in about 1 s and then stays pressed against it.
    for (let i = 0; i < 300; i++) {
      run.step(steer);
      bumps += run.events.filter((event) => event.type === 'bump').length;
    }
    expect(bumps).toBe(1);
  });

  it('never bumps the bottom wall or the top limit', () => {
    const run = createRun({ viewHeight: 320 });
    const types: string[] = [];
    for (let i = 0; i < 300; i++) {
      run.step(NONE);
      types.push(...run.events.map((event) => event.type));
    }
    for (let i = 0; i < 300; i++) {
      run.step(UP);
      types.push(...run.events.map((event) => event.type));
    }
    expect(types).not.toContain('bump');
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
      const run = createRun({ viewHeight: 360, planner: createPlanner(42) });
      for (let i = 0; i < 2000; i++) run.step(script[Math.floor(i / 37) % script.length]);
      return { scroll: run.scroll, ...run.launch, hull: run.hull, rocks: [...run.obstacles] };
    };
    expect(play()).toEqual(play());
  });
});

/** A drag that started with the launch where it is now and the thumb at (100, 100), moved by (dx, dy). */
const dragFrom = (run: Run, dx: number, dy: number): Drag => ({
  launch: { x: run.launch.x, y: run.launch.y },
  from: { x: 100, y: 100 },
  to: { x: 100 + dx, y: 100 + dy },
});

describe('drag steering', () => {
  it('holds position against the current while the thumb stays still', () => {
    const run = createRun({ viewHeight: 320 });
    const start = { ...run.launch };
    const still = dragFrom(run, 0, 0);
    for (let i = 0; i < 600; i++) run.step(undefined, still);
    // The current sits the launch a few px below its target, pushing back up.
    expect(run.launch.x).toBeCloseTo(start.x);
    expect(run.launch.y).toBeLessThan(start.y);
    expect(run.launch.y).toBeGreaterThan(start.y - 10);
  });

  it('settles where the thumb moved it, scaled by the drag gain', () => {
    // No current, so the launch can rest exactly on its target.
    const run = createRun({ viewHeight: 320, tuning: { current: 0, dragGain: 1.5 } });
    const start = { ...run.launch };
    const moved = dragFrom(run, 20, 10);
    for (let i = 0; i < 600; i++) run.step(undefined, moved);
    expect(run.launch.x).toBeCloseTo(start.x + 30);
    expect(run.launch.y).toBeCloseTo(start.y + 15);
  });

  it.each([
    { distance: 20, gain: 1, fullSteerDistance: 20, share: 1 },
    { distance: 40, gain: 1, fullSteerDistance: 20, share: 1 },
    { distance: 10, gain: 1, fullSteerDistance: 20, share: 0.5 },
    { distance: 10, gain: 2, fullSteerDistance: 20, share: 1 },
    { distance: 10, gain: 2, fullSteerDistance: 40, share: 0.5 },
  ])(
    'steers $share as hard as a key for $distance px of thumb at gain $gain, full steer at $fullSteerDistance px',
    ({ distance, gain, fullSteerDistance, share }) => {
      const tuning = { dragGain: gain, fullSteerDistance };
      const keyed = createRun({ viewHeight: 320, tuning });
      keyed.step(RIGHT);
      const dragged = createRun({ viewHeight: 320, tuning });
      dragged.step(undefined, dragFrom(dragged, distance, 0));
      expect(dragged.launch.vx).toBeCloseTo(keyed.launch.vx * share);
    },
  );

  it('steers by touch, not keys, while both are active', () => {
    const run = createRun({ viewHeight: 320 });
    run.step(LEFT, dragFrom(run, 20, 0));
    expect(run.launch.vx).toBeGreaterThan(0);
  });

  it('gets no steering input with no drag and no keys', () => {
    const idle = createRun({ viewHeight: 320 });
    const none = createRun({ viewHeight: 320 });
    hold(idle, NONE, 60);
    for (let i = 0; i < 60; i++) none.step();
    expect(none.launch).toEqual(idle.launch);
    expect(none.launch.vx).toBe(0);
    expect(none.launch.vy).toBe(0);
  });
});

describe('live tuning', () => {
  it('scrolls at a new scroll speed from the next step', () => {
    const run = createRun({ tuning: { ...steady(60), warmupDuration: 0 } });
    hold(run, NONE, 60);
    expect(run.scroll).toBeCloseTo(60);
    run.setTuning(steady(120));
    hold(run, NONE, 60);
    // One second at 60 px/s, then one at 120 px/s.
    expect(run.scroll).toBeCloseTo(180);
  });

  it('keeps the values a change leaves out', () => {
    const run = createRun({ viewHeight: 320, tuning: { drag: 0, topSpeed: 50, ...steady(60) } });
    run.setTuning(steady(120));
    hold(run, RIGHT, 60);
    expect(run.launch.vx).toBeCloseTo(50);
  });

  it('checks hits with new hitbox insets from the next step', () => {
    // 13 px apart: a close shave with the default insets, a hit with none.
    const run = createRun({ viewHeight: 320, tuning: NO_WARMUP, planner: oneRockAt(103) });
    run.setTuning({ launchHitboxInset: 0, rockHitboxInset: 0 });
    collect(run, 600);
    expect(run.hull).toBe(2);
  });

  it('moves the bottom wall with a new reach bottom margin', () => {
    const run = createRun({ viewHeight: 320 });
    hold(run, NONE, 600);
    expect(run.launch.y).toBe(44);
    run.setTuning({ reachBottomMargin: 0 });
    hold(run, NONE, 600);
    expect(run.launch.y).toBe(12);
  });
});

/** A planner that puts one rock at `x` on the spawn line at the start, then none for a long way. */
const oneRockAt = (x: number): Planner => rowsAt(x, 100_000);
/** No warm-up, so the rock comes straight at full speed. */
const NO_WARMUP = { warmupDuration: 0 };

/** Steps the run `ticks` times, collecting every event. */
const collect = (run: Run, ticks: number, steer: Steer = NONE): RunEvent[] => {
  const events: RunEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    run.step(steer);
    events.push(...obstacleEvents(run));
  }
  return events;
};

describe('rocks', () => {
  it('costs one hull when its hitbox overlaps the launch hitbox', () => {
    // Straight down onto the launch at the centre.
    const run = createRun({ viewHeight: 320, tuning: NO_WARMUP, planner: oneRockAt(90) });
    expect(run.hull).toBe(3);
    const events = collect(run, 600);
    expect(run.hull).toBe(2);
    expect(events.filter((event) => event.type === 'hit')).toHaveLength(1);
  });

  it('is a close shave, costing nothing, when only the sprites overlap', () => {
    // The launch sits at x 90: sprites 13 px apart overlap, the 12 and 10 px hitboxes don't.
    const run = createRun({ viewHeight: 320, tuning: NO_WARMUP, planner: oneRockAt(103) });
    const events = collect(run, 600);
    expect(run.hull).toBe(3);
    expect(events).toEqual([{ type: 'closeShave' }]);
  });

  it('is nothing at all when the sprites never overlap', () => {
    const run = createRun({ viewHeight: 320, tuning: NO_WARMUP, planner: oneRockAt(106) });
    expect(collect(run, 600)).toEqual([]);
    expect(run.hull).toBe(3);
  });

  it('reports the hit at the middle of the hitbox overlap, with the hull left', () => {
    const run = createRun({ viewHeight: 320, tuning: NO_WARMUP, planner: oneRockAt(94) });
    const [hit] = collect(run, 600);
    // Launch hitbox x 84–96, rock hitbox x 89–99: they overlap on 89–96.
    expect(hit).toMatchObject({ type: 'hit', at: { x: 92.5 }, hull: 2 });
  });

  it('turns spent on a hit: never hits again, never close-shaves, one hull at most', () => {
    const run = createRun({ viewHeight: 320, tuning: NO_WARMUP, planner: oneRockAt(90) });
    const events = collect(run, 600);
    // Leaving, the sprites still overlap after the hitboxes part: no close shave.
    expect(events).toEqual([expect.objectContaining({ type: 'hit' })]);
    expect(run.hull).toBe(2);
  });

  it('never blocks the launch: it climbs on up through a spent rock', () => {
    const run = untilHit(
      createRun({ viewHeight: 320, tuning: NO_WARMUP, planner: oneRockAt(90) }),
      UP,
    );
    const rock = run.obstacles.find(({ spent }) => spent)!;
    expect(run.launch.y).toBeLessThan(rock.y);
    hold(run, UP, 120);
    expect(run.launch.y).toBeGreaterThan(rock.y);
  });

  it('stops the hull at 0, where the run sinks', () => {
    // A rock straight at the launch every 20 px.
    const run = createRun({ viewHeight: 320, tuning: NO_WARMUP, planner: rowsAt(90, 20) });
    const hulls = collect(run, 1200).flatMap((event) => (event.type === 'hit' ? [event.hull] : []));
    expect(hulls).toEqual([2, 1, 0]);
    expect(run.hull).toBe(0);
  });

  it.each([
    { bank: 'right', steer: RIGHT, rockX: 31 },
    { bank: 'left', steer: LEFT, rockX: 149 },
  ])('never costs hull at the $bank bank', ({ steer, rockX }) => {
    const run = createRun({ viewHeight: 320, tuning: NO_WARMUP, planner: oneRockAt(rockX) });
    // Meeting the bank bumps it, harmlessly; nothing else happens there.
    expect(collect(run, 1200, steer).filter((event) => event.type !== 'bump')).toEqual([]);
    expect(run.hull).toBe(3);
  });
});

describe('snags', () => {
  /** One snag on the right bank at the start, then none for a long way. */
  const oneSnag = () =>
    createRun({ viewHeight: 320, tuning: NO_WARMUP, planner: snagRows('right', 100_000) });

  it('scrolls with the river, leaning off its bank', () => {
    const run = oneSnag();
    while (run.obstacles.length === 0) run.step();
    const [snag] = run.obstacles;
    expect(snag).toMatchObject({ type: 'snag', kind: 'hazard', width: 48, height: 16 });
    // Its outer 8 px sit over the right bank, the other 40 px on the water.
    expect(snag!.x + snag!.width / 2).toBe(162);
    const { y } = snag!;
    const scroll = run.scroll;
    hold(run, NONE, 30);
    expect(run.obstacles[0]!.y).toBeCloseTo(y - (run.scroll - scroll));
    expect(run.obstacles[0]!.x).toBe(snag!.x);
  });

  it('lets a launch in mid-river pass untouched', () => {
    const run = oneSnag();
    expect(collect(run, 600)).toEqual([]);
    expect(run.hull).toBe(3);
  });

  it('hits a launch hugging its bank once, then is spent', () => {
    const run = oneSnag();
    const events = collect(run, 900, RIGHT).filter(({ type }) => type !== 'bump');
    expect(events).toEqual([expect.objectContaining({ type: 'hit', hull: 2 })]);
    expect(run.obstacles.every(({ spent }) => spent)).toBe(true);
  });

  it('names its Cause when it sinks the launch', () => {
    const tuning = { ...NO_WARMUP, ...steady(60), hitstopDuration: 0, graceDuration: 0 };
    const run = createRun({ viewHeight: 320, tuning, planner: snagRows('right', 4) });
    const events = collect(run, 1200, RIGHT);
    const sunk = events.find((event) => event.type === 'sunk');
    expect(sunk).toEqual({ type: 'sunk', hazard: 'snag' });
    expect(CAUSES.snag).toBe('Arboreal Obstruction');
  });

  it('leaves its bank soft: hugging the other bank only bumps', () => {
    const run = oneSnag();
    expect(collect(run, 900, LEFT).filter(({ type }) => type !== 'bump')).toEqual([]);
    expect(run.hull).toBe(3);
  });
});

describe('hippos', () => {
  /** Straight above the launch's start, mid-river. */
  const MID_RIVER = VIEW_WIDTH / 2;
  /** Just off the left bank: clear of a launch mid-river, in the way of one hugging the left bank. */
  const BY_LEFT_BANK = 40;
  /** A run with one hippo at `x`, stepped until it spawns, then none for a long way. */
  const oneHippo = (x: number, tuning: Partial<Tuning> = {}): Run => {
    const run = createRun({
      viewHeight: 320,
      tuning: { ...NO_WARMUP, ...tuning },
      planner: hippoRows(x, 100_000),
    });
    while (run.obstacles.length === 0) run.step();
    return run;
  };

  it('surfaces when the launch lines up with it from at least a tell distance below, once its bubbles are in view', () => {
    const run = oneHippo(MID_RIVER);
    // Out of sight above the view's top edge, it stays down, so its bubbles always show first.
    while (run.obstacles[0]!.y + HIPPO_HEIGHT / 2 > 320) {
      expect(run.obstacles[0]!.submerged).toBe(true);
      run.step();
    }
    expect(run.obstacles[0]).toMatchObject({
      type: 'hippo',
      kind: 'hazard',
      width: HIPPO_WIDTH,
      height: HIPPO_HEIGHT,
      submerged: false,
    });
  });

  it('stays down while the launch is not lined up with it', () => {
    const run = oneHippo(BY_LEFT_BANK);
    for (let i = 0; i < 900; i++) {
      run.step();
      expect(run.obstacles.every(({ submerged }) => submerged)).toBe(true);
    }
    expect(run.hull).toBe(3);
  });

  it('lines up with a launch off to one side, within its line-up width', () => {
    // A 120 px strip centred on the hippo reaches the launch mid-river, 50 px off.
    const run = oneHippo(BY_LEFT_BANK, { hippoLineUpWidth: 120 });
    while (run.obstacles[0]!.y + HIPPO_HEIGHT / 2 > 320) run.step();
    expect(run.obstacles[0]!.submerged).toBe(false);
  });

  it('stays down, and never hits, when the launch lines up closer than a tell distance', () => {
    // Slow, so the launch reaches the hippo's spot before it passes.
    const run = oneHippo(BY_LEFT_BANK, steady(40));
    // Wait mid-river until the hippo is 40 px above the launch, centre to centre: closer than a tell distance.
    while (run.obstacles[0]!.y - run.launch.y > 40) run.step();
    let crossed = false;
    const events: RunEvent[] = [];
    while (run.obstacles.length > 0) {
      run.step(LEFT);
      events.push(...run.events.filter(({ type }) => type !== 'bump'));
      const [hippo] = run.obstacles;
      if (!hippo) break;
      expect(hippo.submerged).toBe(true);
      // Sprites overlapping: the launch is over the bubbles.
      crossed ||=
        Math.abs(hippo.x - run.launch.x) < (HIPPO_WIDTH + LAUNCH_WIDTH) / 2 &&
        Math.abs(hippo.y - run.launch.y) < (HIPPO_HEIGHT + LAUNCH_HEIGHT) / 2;
    }
    expect(crossed).toBe(true);
    expect(events).toEqual([]);
    expect(run.hull).toBe(3);
  });

  it('stays where it rose once up, riding the river', () => {
    const run = oneHippo(MID_RIVER);
    const { x, y } = run.obstacles[0]!;
    const scroll = run.scroll;
    hold(run, RIGHT, 30);
    expect(run.obstacles[0]).toMatchObject({ x, submerged: false });
    expect(run.obstacles[0]!.y).toBeCloseTo(y - (run.scroll - scroll));
  });

  it('hits a launch in its path once, then is spent', () => {
    const run = oneHippo(MID_RIVER);
    const events = collect(run, 900).filter(({ type }) => type !== 'bump');
    expect(events).toEqual([expect.objectContaining({ type: 'hit', hull: 2 })]);
    expect(run.obstacles.every(({ spent }) => spent)).toBe(true);
  });

  it('names its Cause when it sinks the launch', () => {
    const tuning = { ...NO_WARMUP, ...steady(60), hitstopDuration: 0, graceDuration: 0 };
    const run = createRun({ viewHeight: 320, tuning, planner: hippoRows(MID_RIVER, 80) });
    const sunk = collect(run, 1800).find((event) => event.type === 'sunk');
    expect(sunk).toEqual({ type: 'sunk', hazard: 'hippo' });
    expect(CAUSES.hippo).toBe('Hippopotamus (Disgruntled)');
  });
});

describe('crocodiles', () => {
  /** Crosses once its centre is this many px up from the view's bottom edge. */
  const CROSS_LINE = 256;
  /** Crosses at `CROSS_LINE`, at 20 px/s. */
  const CROC: Partial<Tuning> = {
    ...NO_WARMUP,
    ...steady(60),
    crocCrossHeight: CROSS_LINE,
    crocSpeed: 20,
  };
  /** A run with one croc waiting on `bank`, on a view `viewHeight` px tall, stepped until it spawns, then none for a long way. */
  const oneCroc = (bank: Bank, tuning: Partial<Tuning> = {}, viewHeight = 320): Run => {
    const run = createRun({
      viewHeight,
      tuning: { ...CROC, ...tuning },
      planner: crocRows(bank, 100_000),
    });
    while (run.obstacles.length === 0) run.step();
    return run;
  };

  it.each([
    { name: 'sits still', steer: NONE },
    { name: 'heads for it', steer: LEFT },
    { name: 'runs from it', steer: UP_RIGHT },
  ])(
    'waits at its bank until its row reaches the fixed view point, then crosses, whatever the launch $name',
    ({ steer }) => {
      const run = oneCroc('left', { graceDuration: Infinity });
      const waitingX = crocX('left');
      while (run.obstacles[0]!.y > CROSS_LINE) {
        expect(run.obstacles[0]).toMatchObject({ type: 'croc', x: waitingX, crossing: false });
        run.step(steer);
      }
      expect(run.obstacles[0]!.crossing).toBe(true);
      // Two seconds at 20 px/s.
      const { x } = run.obstacles[0]!;
      hold(run, steer, 120);
      expect(run.obstacles[0]!.x).toBeCloseTo(x + 40);
    },
  );

  it('crosses at the same height on a taller view, so the river plays the same, only seen further ahead', () => {
    const run = oneCroc('left', {}, 400);
    while (run.obstacles[0]!.y > CROSS_LINE) {
      expect(run.obstacles[0]!.crossing).toBe(false);
      run.step();
    }
    expect(run.obstacles[0]!.crossing).toBe(true);
  });

  it('waits until fully in view, however high its cross height, so its tell always shows first', () => {
    const run = oneCroc('left', { crocCrossHeight: 1000 });
    while (run.obstacles[0]!.y + CROC_HEIGHT / 2 > 320) {
      expect(run.obstacles[0]!.crossing).toBe(false);
      run.step();
    }
    expect(run.obstacles[0]!.crossing).toBe(true);
  });

  it('crosses leftward from the right bank', () => {
    const run = oneCroc('right');
    while (!run.obstacles[0]!.crossing) run.step();
    const { x } = run.obstacles[0]!;
    hold(run, NONE, 60);
    expect(run.obstacles[0]!.x).toBeCloseTo(x - 20);
  });

  it('never hits while waiting at its bank', () => {
    // It never crosses while in view, so the launch, hugging the left bank, passes over its tell.
    const run = oneCroc('left', { crocCrossHeight: -100 });
    const events = collect(run, 900, LEFT).filter(({ type }) => type !== 'bump');
    expect(events).toEqual([]);
  });

  it('hits a launch in its path once, then is spent', () => {
    // Crossing from 256 px up reaches mid-river as it comes down to the launch, at the Reach's bottom.
    const run = oneCroc('left');
    const events = collect(run, 900).filter(({ type }) => type !== 'bump');
    expect(events).toEqual([expect.objectContaining({ type: 'hit', hull: 2 })]);
    expect(run.obstacles.every(({ spent }) => spent)).toBe(true);
  });

  it('stops where it was hit, diving there', () => {
    const run = untilHit(oneCroc('left'));
    const { x } = run.obstacles[0]!;
    hold(run, NONE, 60);
    expect(run.obstacles[0]!.x).toBe(x);
  });

  it('names its Cause when it sinks the launch', () => {
    // Each leaves its bank 50 px up, level with the launch hugging that bank at the Reach's bottom.
    const tuning = {
      ...CROC,
      crocCrossHeight: 50,
      crocSpeed: 300,
      hitstopDuration: 0,
      graceDuration: 0,
    };
    const run = createRun({ viewHeight: 320, tuning, planner: crocRows('left', 80) });
    const sunk = collect(run, 1800, LEFT).find((event) => event.type === 'sunk');
    expect(sunk).toEqual({ type: 'sunk', hazard: 'croc' });
    expect(CAUSES.croc).toBe('Reptile, Crossing');
  });
});

/**
 * Every rock the run spawns over `ticks` steps, as it was on the step it first
 * appeared, with the scroll then. Rocks already in `seen` don't count.
 */
const spawned = (
  run: Run,
  ticks: number,
  seen = new Set<Obstacle>(),
): { rock: Obstacle; scroll: number }[] => {
  const first: { rock: Obstacle; scroll: number }[] = [];
  for (let i = 0; i < ticks; i++) {
    run.step();
    for (const rock of run.obstacles) {
      if (seen.has(rock)) continue;
      seen.add(rock);
      first.push({ rock: { ...rock }, scroll: run.scroll });
    }
  }
  return first;
};

describe('rock spawning', () => {
  const planner = () => createPlanner(1234);
  // Endless grace after the first hit, so the launch never sinks and the river runs on.
  const NO_WARMUP = { warmupDuration: 0, breatherLength: 0, graceDuration: Infinity };

  it("spawns no rock during the opener's breather", () => {
    const breatherLength = 40;
    const run = createRun({ viewHeight: 320, tuning: { breatherLength }, planner: planner() });
    while (run.distance < breatherLength) {
      expect(run.obstacles).toEqual([]);
      run.step();
    }
    // The first filler rock sits on the breather's top edge, so it spawns a rock's height later.
    while (run.distance < breatherLength + ROCK_SIZE / PX_PER_METRE) run.step();
    expect(run.obstacles).toHaveLength(1);
  });

  it.each([320, 360, 400])('spawns every rock above the view top on a %i px view', (viewHeight) => {
    const run = createRun({ viewHeight, tuning: NO_WARMUP, planner: planner() });
    const rocks = spawned(run, 3600);
    expect(rocks.length).toBeGreaterThan(20);
    for (const { rock } of rocks) expect(rock.y - rock.height / 2).toBeGreaterThan(viewHeight);
  });

  it('spawns above the new view top when the view grows mid-run', () => {
    const run = createRun({ viewHeight: 320, tuning: NO_WARMUP, planner: planner() });
    spawned(run, 600);
    const onScreen = new Set(run.obstacles);
    run.setViewHeight(400);
    const rocks = spawned(run, 600, onScreen);
    expect(rocks.length).toBeGreaterThan(3);
    for (const { rock } of rocks) expect(rock.y - rock.height / 2).toBeGreaterThan(400);
  });

  it('puts one rock in each row, never closer than the tuned minimum gap', () => {
    // 14 rocks per 100 m: rows about 57 px apart on average, so gaps of 30–52 px.
    const tuning = { ...NO_WARMUP, rowGapMin: 30, startDensity: 14, densityCap: 14 };
    const run = createRun({ viewHeight: 320, tuning, planner: planner() });
    // Where each rock sits on the river, bottom row first.
    const rows = spawned(run, 3600).map(({ rock, scroll }) => rock.y + scroll);
    expect(rows.length).toBeGreaterThan(20);
    // Clear water between one 16 px rock and the next.
    const gaps = rows.slice(1).map((row, i) => row - (rows[i] ?? NaN) - 16);
    for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(30 - 1e-9);
    expect(gaps.some((gap) => gap > 31)).toBe(true);
  });

  it.each([0, 3, 6])(
    'keeps every hitbox inside the water with a %i px rock hitbox inset',
    (inset) => {
      const run = createRun({
        viewHeight: 320,
        tuning: { ...NO_WARMUP, rockHitboxInset: inset },
        planner: planner(),
      });
      const rocks = spawned(run, 3600);
      const xs = rocks.map(({ rock }) => rock.x);
      // The water runs from x 26 to 154; the hitbox is 16 − 2 × inset wide.
      expect(Math.min(...xs) - (8 - inset)).toBeGreaterThanOrEqual(26);
      expect(Math.max(...xs) + (8 - inset)).toBeLessThanOrEqual(154);
      // Spread across the water, not bunched in the middle.
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(80);
    },
  );

  it('lays out the same rocks for the same seed', () => {
    const play = (seed: number) =>
      spawned(createRun({ viewHeight: 320, planner: createPlanner(seed) }), 3600);
    expect(play(7)).toEqual(play(7));
    expect(play(7)).not.toEqual(play(8));
  });
});

describe('logs', () => {
  // 60 px/s scroll, logs drifting 30 px/s on top, sliding 10 px/s, spinning 1 rad/s.
  const tuning = { ...NO_WARMUP, ...steady(60), logDrift: 30, logSpin: 1 };
  /** A run with one log at `x` sliding `slide` px/s, stepped until the log has spawned. */
  const oneLog = (x: number, slide = 0) => {
    const run = createRun({ viewHeight: 320, tuning, planner: logRows(x, 100_000, slide) });
    while (run.obstacles.length === 0) run.step();
    return run;
  };
  /** The one obstacle on the river. */
  const log = (run: Run) => run.obstacles[0]!;

  it('comes down the river faster than it scrolls, at the drift speed on top', () => {
    const run = oneLog(40);
    const { y } = log(run);
    hold(run, NONE, 60);
    // One second: 60 px of scroll plus 30 px of drift.
    expect(y - log(run).y).toBeCloseTo(90);
  });

  it.each([
    { way: 'right', slide: 10 },
    { way: 'left', slide: -10 },
  ])('slides $way at its slide speed, spinning that way', ({ slide }) => {
    const run = oneLog(90, slide);
    const { x, angle } = log(run);
    hold(run, NONE, 60);
    expect(log(run).x - x).toBeCloseTo(slide);
    // Turns at the spin speed, clockwise when sliding right.
    expect(log(run).angle - angle).toBeCloseTo(Math.sign(slide));
  });

  it('hits once, then is spent', () => {
    const run = untilHit(oneLog(90));
    expect(log(run).spent).toBe(true);
    expect(collect(run, 600)).toEqual([]);
    expect(run.hull).toBe(2);
  });

  it('never drifts into another obstacle while in view, on a river still speeding up', () => {
    // Logs as common as rocks from the start, packed tight, while the scroll ramps 40 → 180 px/s over 400 m.
    const ramping: Partial<Tuning> = {
      ...NO_WARMUP,
      rowGapMin: 0,
      startDensity: 50,
      densityCap: 50,
      startSpeed: 40,
      speedCap: 180,
      speedRamp: 400,
      densityRamp: 0,
      mixRamp: 0,
      logUnlock: 0,
      logWeight: 1,
      breatherLength: 0,
      graceDuration: Infinity,
    };
    const boxes = (a: Obstacle, b: Obstacle) =>
      Math.abs(a.x - b.x) < (a.width + b.width) / 2 &&
      Math.abs(a.y - b.y) < (a.height + b.height) / 2;
    let logsSeen = 0;
    for (let seed = 0; seed < 20; seed++) {
      const run = createRun({ viewHeight: 400, tuning: ramping, planner: createPlanner(seed) });
      for (let i = 0; i < 3600; i++) {
        run.step();
        for (const log of run.obstacles.filter(({ type }) => type === 'log')) {
          logsSeen++;
          for (const other of run.obstacles) {
            if (other !== log) expect(boxes(log, other)).toBe(false);
          }
        }
      }
    }
    expect(logsSeen).toBeGreaterThan(1000);
  });

  it('names itself as the hazard that sank the launch, the Floating Timber', () => {
    const run = createRun({
      viewHeight: 320,
      tuning: { ...tuning, hitstopDuration: 0, graceDuration: 0 },
      planner: logRows(90, 4),
    });
    const events = collect(run, 1200);
    const sunk = events.find((event) => event.type === 'sunk');
    expect(sunk).toEqual({ type: 'sunk', hazard: 'log' });
    expect(CAUSES.log).toBe('Floating Timber (Unlicensed)');
  });
});

describe('the rubber duck', () => {
  // 60 px/s scroll, ducks drifting 20 px/s on top.
  const tuning = { ...NO_WARMUP, ...steady(60), duckDrift: 20 };
  /** A run with one duck at `x` sliding `slide` px/s, stepped until the duck has spawned. */
  const oneDuck = (x: number, slide = 0) => {
    const run = createRun({ viewHeight: 320, tuning, planner: duckRows(x, 100_000, slide) });
    while (run.obstacles.length === 0) run.step();
    return run;
  };
  /** The one obstacle on the river. */
  const duck = (run: Run) => run.obstacles[0]!;

  it('comes down the river faster than it scrolls, at the drift speed on top', () => {
    const run = oneDuck(40);
    const { y } = duck(run);
    hold(run, NONE, 60);
    // One second: 60 px of scroll plus 20 px of drift.
    expect(y - duck(run).y).toBeCloseTo(80);
  });

  it('slides at its slide speed without turning', () => {
    const run = oneDuck(90, -8);
    const { x } = duck(run);
    hold(run, NONE, 60);
    expect(duck(run).x - x).toBeCloseTo(-8);
    expect(duck(run).angle).toBe(0);
  });

  it("is a hazard about the launch's size", () => {
    const { kind, width, height } = duck(oneDuck(90));
    expect(kind).toBe('hazard');
    expect(width).toBe(LAUNCH_WIDTH);
    expect(Math.abs(height - LAUNCH_HEIGHT)).toBeLessThanOrEqual(4);
  });

  it('hits once, then is spent', () => {
    const run = untilHit(oneDuck(90));
    expect(duck(run).spent).toBe(true);
    expect(collect(run, 600)).toEqual([]);
    expect(run.hull).toBe(2);
  });

  it('names itself as the hazard that sank the launch, the Waterfowl, Inflatable', () => {
    const run = createRun({
      viewHeight: 320,
      tuning: { ...tuning, hitstopDuration: 0, graceDuration: 0 },
      planner: duckRows(90, 4),
    });
    const sunk = collect(run, 1200).find((event) => event.type === 'sunk');
    expect(sunk).toEqual({ type: 'sunk', hazard: 'duck' });
    expect(CAUSES.duck).toBe('Waterfowl, Inflatable');
  });
});

describe('whirlpools', () => {
  // 60 px/s scroll; the launch sits still at x 90 unless something moves it. The pull reaches 24 px past a whirlpool's hitbox.
  const tuning = { ...NO_WARMUP, ...steady(60), current: 0, whirlpoolReach: 24 };
  /** A run with one whirlpool at `x`, stepped until it has gone fully below the view; with every event on the way. */
  const pastOne = (x: number) => {
    const run = createRun({ viewHeight: 320, tuning, planner: whirlpoolRows(x, 100_000) });
    const events: RunEvent[] = [];
    let seen = false;
    for (let i = 0; i < 1200 && !(seen && run.obstacles.length === 0); i++) {
      run.step();
      seen ||= run.obstacles.length > 0;
      events.push(...obstacleEvents(run));
    }
    return { run, events };
  };

  it('is a nuisance', () => {
    const run = createRun({ viewHeight: 320, tuning, planner: whirlpoolRows(80, 100_000) });
    while (run.obstacles.length === 0) run.step();
    expect(run.obstacles[0]!.kind).toBe('nuisance');
  });

  it.each([
    { side: 'left', x: 80, pulled: (x: number) => x < 90 },
    { side: 'right', x: 100, pulled: (x: number) => x > 90 },
  ])('pulls an overlapping launch toward its centre, on its $side', ({ x, pulled }) => {
    expect(pulled(pastOne(x).run.launch.x)).toBe(true);
  });

  it('leaves a launch beyond its reach alone', () => {
    // Its hitbox's right edge at 58, the launch's left at 84: 26 px apart.
    expect(pastOne(40).run.launch.x).toBe(90);
  });

  it('pulls a launch within its reach, harder the closer it comes', () => {
    /** How far left one whirlpool passing at `x` moves the launch, with drag so high it keeps almost no drift: about the pull it felt, added up. */
    const pulled = (x: number) => {
      const run = createRun({
        viewHeight: 320,
        tuning: { ...tuning, drag: 30 },
        planner: whirlpoolRows(x, 100_000),
      });
      hold(run, NONE, 1200);
      return 90 - run.launch.x;
    };
    // 16 px and 6 px between the hitboxes as it passes.
    expect(pulled(50)).toBeGreaterThan(0);
    expect(pulled(60)).toBeGreaterThan(pulled(50));
  });

  it.each([
    { pull: 'the default', whirlpoolPull: DEFAULT_TUNING.whirlpoolPull, escapes: true },
    // The control: a pull well past full steering traps it, so the check above can fail.
    { pull: 'twice full steering', whirlpoolPull: 2 * DEFAULT_TUNING.acceleration, escapes: false },
  ])('lets a launch steer out when its pull is $pull', ({ whirlpoolPull, escapes }) => {
    // Whirlpools 16 px apart at x 84: a long run of pull, with several reaching the launch at once.
    const run = createRun({
      viewHeight: 320,
      tuning: { ...tuning, whirlpoolPull },
      planner: whirlpoolRows(84, 16),
    });
    hold(run, NONE, 600);
    // Pulled in: the launch's hitbox overlaps the column.
    expect(run.launch.x).toBeLessThan(90);
    hold(run, RIGHT, 600);
    // Clear of the column's full pull once its hitbox's left edge passes the whirlpools' hitboxes: 84 + 18 + 6.
    expect(run.launch.x > 108).toBe(escapes);
  });

  it('never costs hull, never hits and is never a close shave', () => {
    const { run, events } = pastOne(84);
    expect(run.hull).toBe(3);
    expect(events).toEqual([]);
  });
});

describe('reeds', () => {
  // 60 px/s scroll; the launch sits still at x 90 unless something moves it.
  const tuning = { ...NO_WARMUP, ...steady(60), current: 0 };
  /** Launch x past which its hitbox is clear of reeds' at x 90: their hitbox's right edge plus the launch's half-hitbox. */
  const OUT_OF_REEDS =
    90 +
    REEDS_WIDTH / 2 -
    DEFAULT_TUNING.reedsHitboxInset +
    LAUNCH_WIDTH / 2 -
    DEFAULT_TUNING.launchHitboxInset;
  /** A run under an endless column of reeds at x 90, stepped until the launch is well inside it. */
  const inside = (more: Partial<Tuning> = {}) => {
    const run = createRun({
      viewHeight: 320,
      tuning: { ...tuning, ...more },
      planner: reedsRows(90, 0),
    });
    hold(run, NONE, 600);
    return run;
  };

  it('is a nuisance that never costs hull, never hits and is never a close shave', () => {
    const run = inside();
    expect(run.obstacles[0]!.kind).toBe('nuisance');
    const events: RunEvent[] = [];
    for (let i = 0; i < 300; i++) {
      run.step();
      events.push(...obstacleEvents(run));
    }
    expect(run.hull).toBe(3);
    expect(events).toEqual([]);
  });

  /** How far right `run`'s launch goes steering right for a fifth of a second, then coasting for half a second. */
  const pushRight = (run: Run) => {
    const from = run.launch.x;
    hold(run, RIGHT, 12);
    hold(run, NONE, 30);
    return run.launch.x - from;
  };
  /** The same push on open water. */
  const open = () => pushRight(createRun({ viewHeight: 320, tuning }));

  it.each([
    // Each slows it alone: full drag with weaker steering, full steering with heavier drag.
    { effect: 'weaker steering', more: { reedsDrag: DEFAULT_TUNING.drag } },
    { effect: 'heavier drag', more: { reedsSteering: 1 } },
    { effect: 'both at default', more: {} },
  ])('slow the launch inside them with $effect', ({ more }) => {
    expect(pushRight(inside(more))).toBeLessThan(open() * 0.9);
  });

  it.each([
    { steering: 'the default', reedsSteering: DEFAULT_TUNING.reedsSteering, escapes: true },
    // The control: with no steering left it stays stuck, so the check above can fail.
    { steering: 'none', reedsSteering: 0, escapes: false },
  ])(
    'let a launch push through when the steering kept is $steering',
    ({ reedsSteering, escapes }) => {
      const run = inside({ reedsSteering });
      // Sluggish: at default tuning about 2 px/s sideways, so it takes half a minute.
      hold(run, RIGHT, 1800);
      expect(run.launch.x > OUT_OF_REEDS).toBe(escapes);
    },
  );

  it('weaken a whirlpool reaching into them as much as the steering, so the launch still pushes through', () => {
    // Reeds at x 90 beside a whirlpool at x 40, row after row; the pull reaches everywhere, near full.
    const beside: Planner = {
      next: () => ({
        kind: 'filler',
        length: REEDS_HEIGHT,
        placements: [
          { type: 'reeds', x: 90, y: REEDS_HEIGHT / 2 },
          { type: 'whirlpool', x: 40, y: REEDS_HEIGHT / 2 },
        ],
      }),
    };
    const run = createRun({
      viewHeight: 320,
      // Its own reeds, so the defaults can change: half steering, against the whirlpool's near-full pull.
      tuning: { ...tuning, whirlpoolReach: 10_000, reedsSteering: 0.5, reedsDrag: 5 },
      planner: beside,
    });
    hold(run, NONE, 600);
    // Slow going against a pull this strong, but always forward: a minute of steering gets it out.
    hold(run, RIGHT, 3600);
    expect(run.launch.x).toBeGreaterThan(OUT_OF_REEDS);
  });

  it('let the launch steer as on open water once they have passed', () => {
    const run = createRun({ viewHeight: 320, tuning, planner: reedsRows(90, 100_000) });
    let seen = false;
    for (let i = 0; i < 1200 && !(seen && run.obstacles.length === 0); i++) {
      run.step();
      seen ||= run.obstacles.length > 0;
    }
    expect(seen).toBe(true);
    expect(pushRight(run)).toBeCloseTo(open());
  });
});

describe('eddies', () => {
  // 60 px/s scroll; the launch sits still at x 90, the river's middle, unless something moves it.
  const tuning = { ...NO_WARMUP, ...steady(60), current: 0 };
  /** A run with one eddy at `x`, stepped until it has gone fully below the view; with every event on the way. */
  const pastOne = (x: number) => {
    const run = createRun({ viewHeight: 320, tuning, planner: eddyRows(x, 100_000) });
    const events: RunEvent[] = [];
    let seen = false;
    for (let i = 0; i < 1200 && !(seen && run.obstacles.length === 0); i++) {
      run.step();
      seen ||= run.obstacles.length > 0;
      events.push(...obstacleEvents(run));
    }
    return { run, events };
  };

  it.each([
    { half: 'left', x: 84, shoved: (x: number) => x > 90 },
    { half: 'right', x: 96, shoved: (x: number) => x < 90 },
  ])(
    "shoves an overlapping launch sideways, to the river's middle, from its $half half",
    ({ x, shoved }) => {
      expect(shoved(pastOne(x).run.launch.x)).toBe(true);
    },
  );

  it('leaves a launch it does not overlap alone', () => {
    // Its hitbox's right edge at 58, the launch's left at 84.
    expect(pastOne(40).run.launch.x).toBe(90);
  });

  it('is a nuisance that never costs hull, never hits and is never a close shave', () => {
    const { run, events } = pastOne(90);
    expect(run.hull).toBe(3);
    expect(events).toEqual([]);
    const again = createRun({ viewHeight: 320, tuning, planner: eddyRows(90, 100_000) });
    while (again.obstacles.length === 0) again.step();
    expect(again.obstacles[0]!.kind).toBe('nuisance');
  });

  /** Lets eddies at x 84 shove `run`'s launch right past x 92, then steers left for half a minute: whether it gets back past their centre. */
  const steerBack = (run: Run): boolean => {
    for (let i = 0; i < 1200 && run.launch.x <= 92; i++) run.step();
    expect(run.launch.x).toBeGreaterThan(92);
    hold(run, LEFT, 1800);
    return run.launch.x < 84;
  };

  it.each([
    { shove: 'the default', eddyShove: DEFAULT_TUNING.eddyShove, corrects: true },
    // The control: a shove past full steering wins, so the check above can fail.
    { shove: 'past full steering', eddyShove: 2 * DEFAULT_TUNING.acceleration, corrects: false },
  ])('lets a launch correct its line when its shove is $shove', ({ eddyShove, corrects }) => {
    // An endless column of eddies at x 84, all shoving right; the launch steers left against them.
    const run = createRun({
      viewHeight: 320,
      tuning: { ...tuning, eddyShove },
      planner: eddyRows(84, 0),
    });
    expect(steerBack(run)).toBe(corrects);
  });

  it("counts with a whirlpool's pull reaching into it, so together they never beat steering", () => {
    // An eddy at x 84 shoving right beside a whirlpool at x 140 pulling right, row after row; the pull reaches everywhere, near full.
    const beside: Planner = {
      next: () => ({
        kind: 'filler',
        length: EDDY_HEIGHT,
        placements: [
          { type: 'eddy', x: 84, y: EDDY_HEIGHT / 2 },
          { type: 'whirlpool', x: 140, y: EDDY_HEIGHT / 2 },
        ],
      }),
    };
    const run = createRun({
      viewHeight: 320,
      tuning: { ...tuning, whirlpoolReach: 10_000 },
      planner: beside,
    });
    expect(steerBack(run)).toBe(true);
  });
});

describe('warm-up', () => {
  it('ramps the scroll from 0 up to scroll speed over the warm-up duration', () => {
    const run = createRun({ tuning: { ...steady(60), warmupDuration: 1 } });
    run.step();
    // Barely moving on the first step.
    expect(run.scroll).toBeGreaterThan(0);
    expect(run.scroll).toBeLessThan(0.1);
    hold(run, NONE, 59);
    // Speeding up evenly from 0 to 60 px/s over one second covers 30 px.
    expect(run.scroll).toBeGreaterThan(29);
    expect(run.scroll).toBeLessThan(31);
    const warmedUp = run.scroll;
    hold(run, NONE, 60);
    // Then a full second at 60 px/s.
    expect(run.scroll - warmedUp).toBeCloseTo(60);
  });

  it('scrolls at full speed from the start with no warm-up', () => {
    const run = createRun({ tuning: { ...steady(60), warmupDuration: 0 } });
    run.step();
    expect(run.scroll).toBeCloseTo(1);
  });
});

describe('zones', () => {
  /** 100 m zones on a river scrolling one metre (8 px) a tick from the start. */
  const ZONES: Partial<Tuning> = { ...steady(480), warmupDuration: 0, zoneLength: 100 };

  /** Every zone-entry over the first `metres` of a run from `seed`, with the distance it came at. */
  const entries = (seed: number, metres = 700) => {
    const run = createRun({ seed, tuning: ZONES });
    const seen: { zone: Zone; distance: number }[] = [];
    while (run.distance < metres) {
      run.step();
      for (const event of run.events) {
        if (event.type === 'zoneEntry') seen.push({ zone: event.zone, distance: run.distance });
      }
    }
    return seen;
  };

  it('enters the opener on the first step, then a zone every zone length', () => {
    const seen = entries(1);
    expect(seen[0]).toEqual({ zone: OPENER, distance: 1 });
    expect(seen.length).toBeGreaterThanOrEqual(7);
    for (let i = 2; i < seen.length; i++) {
      expect(seen[i]!.distance - seen[i - 1]!.distance).toBe(100);
    }
  });

  it.each([1, 2, 3, 4, 5])(
    'deals each zone after the opener once before any repeats, seed %i',
    (seed) => {
      const dealt = entries(seed)
        .slice(1, 5)
        .map(({ zone }) => zone.name);
      const names = DEALT_ZONES.map(({ name }) => name).sort();
      expect(dealt.slice(0, 2).sort()).toEqual(names);
      expect(dealt.slice(2, 4).sort()).toEqual(names);
    },
  );

  it.each([1, 2, 3, 4, 5, 6, 7, 8])(
    'never enters the same zone twice in a row, seed %i',
    (seed) => {
      const names = entries(seed, 1500).map(({ zone }) => zone.name);
      for (let i = 1; i < names.length; i++) expect(names[i]).not.toBe(names[i - 1]);
    },
  );

  it('deals the same order for the same seed, and different orders across seeds', () => {
    const order = (seed: number) => entries(seed).map(({ zone }) => zone.name);
    expect(order(7)).toEqual(order(7));
    const firsts = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => order(seed)[1]));
    expect(firsts.size).toBe(DEALT_ZONES.length);
  });

  it('shows the zone it entered, blending into it over the blend length', () => {
    const run = createRun({ seed: 1, tuning: ZONES });
    expect(run.zone).toBe(OPENER);
    expect(run.zoneBlend).toBe(1);
    let entered: Zone | undefined;
    while (!entered) {
      run.step();
      for (const event of run.events) {
        if (event.type === 'zoneEntry' && event.zone !== OPENER) entered = event.zone;
      }
    }
    expect(run.zone).toBe(entered);
    expect(run.zoneBlend).toBe(0);
    // 8 px a tick.
    hold(run, NONE, ZONE_BLEND_LENGTH / 16);
    expect(run.zoneBlend).toBeCloseTo(0.5);
    hold(run, NONE, ZONE_BLEND_LENGTH / 16);
    expect(run.zoneBlend).toBeCloseTo(1);
    hold(run, NONE, 10);
    expect(run.zoneBlend).toBe(1);
  });
});

describe('hitstop', () => {
  it('freezes scroll, distance and movement for its duration, then lets go', () => {
    // 6 ticks of hitstop.
    const tuning = { ...NO_WARMUP, hitstopDuration: 0.1 };
    const run = untilHit(createRun({ viewHeight: 320, tuning, planner: oneRockAt(90) }));
    const { scroll, distance } = run;
    const launch = { ...run.launch };
    expect(run.hitstopRemaining).toBeCloseTo(0.1);
    for (let i = 0; i < 6; i++) {
      run.step(UP_RIGHT);
      expect(run.scroll).toBe(scroll);
      expect(run.distance).toBe(distance);
      expect(run.launch).toEqual(launch);
    }
    expect(run.hitstopRemaining).toBe(0);
    run.step(UP_RIGHT);
    expect(run.scroll).toBeGreaterThan(scroll);
    expect(run.launch).not.toEqual(launch);
  });

  it('holds the grace period still too', () => {
    const tuning = { ...NO_WARMUP, hitstopDuration: 0.1, graceDuration: 1 };
    const run = untilHit(createRun({ viewHeight: 320, tuning, planner: oneRockAt(90) }));
    hold(run, NONE, 6);
    expect(run.graceRemaining).toBeCloseTo(1);
  });

  it('starts nothing with no hit', () => {
    const run = createRun({ viewHeight: 320, tuning: NO_WARMUP, planner: oneRockAt(106) });
    hold(run, NONE, 600);
    expect(run.hitstopRemaining).toBe(0);
    expect(run.graceRemaining).toBe(0);
  });
});

describe('knockback', () => {
  const tuning = { ...NO_WARMUP, knockbackSpeed: 95 };

  it('sends the launch straight down at knockback speed from a rock dead ahead', () => {
    const run = untilHit(createRun({ viewHeight: 320, tuning, planner: oneRockAt(90) }));
    expect(run.launch.vx).toBeCloseTo(0);
    expect(run.launch.vy).toBeCloseTo(-95);
  });

  it("points from the rock's centre to the launch's centre", () => {
    // The rock comes down just right of the launch, so the launch goes down and left.
    const run = untilHit(createRun({ viewHeight: 320, tuning, planner: oneRockAt(98) }));
    const rock = run.obstacles.find(({ spent }) => spent)!;
    const { x, y, vx, vy } = run.launch;
    expect(Math.hypot(vx, vy)).toBeCloseTo(95);
    expect(vx).toBeLessThan(0);
    expect(vy).toBeLessThan(0);
    // Same direction as rock → launch: their cross product is 0.
    expect(vx * (y - rock.y) - vy * (x - rock.x)).toBeCloseTo(0);
  });

  it('replaces the speed the launch had, whatever it was', () => {
    // Climbing hard into the rock still bounces back down.
    const run = untilHit(createRun({ viewHeight: 320, tuning, planner: oneRockAt(90) }), UP);
    expect(run.launch.vy).toBeCloseTo(-95);
  });

  it('keeps steering: drift carries the bounce, and the keys still steer', () => {
    // Climbing into the rock, so the hit comes mid-river rather than on the bottom wall.
    const steered = untilHit(createRun({ viewHeight: 320, tuning, planner: oneRockAt(90) }), UP);
    const coasting = untilHit(createRun({ viewHeight: 320, tuning, planner: oneRockAt(90) }), UP);
    const hitY = coasting.launch.y;
    hold(steered, RIGHT, 20);
    hold(coasting, NONE, 20);
    expect(coasting.launch.y).toBeLessThan(hitY);
    expect(steered.launch.x).toBeGreaterThan(coasting.launch.x);
  });
});

describe('grace period', () => {
  // A slow river, rocks 20 px apart centre to centre, straight at the launch:
  // the second reaches the launch's hitbox 2 s after the first, and overlaps it for 3 s.
  const twoRocks = (graceDuration: number) =>
    createRun({
      viewHeight: 320,
      tuning: {
        ...NO_WARMUP,
        ...steady(10),
        hitstopDuration: 0,
        knockbackSpeed: 0,
        graceDuration,
      },
      planner: rowsAt(90, 4),
    });

  it('starts at the grace duration on a hit and runs out', () => {
    const run = untilHit(twoRocks(1));
    expect(run.graceRemaining).toBe(1);
    hold(run, NONE, 30);
    expect(run.graceRemaining).toBeCloseTo(0.5);
    hold(run, NONE, 30);
    expect(run.graceRemaining).toBe(0);
  });

  it('blocks hits and leaves the rock it overlaps live', () => {
    const run = untilHit(twoRocks(10));
    const [first, second] = run.obstacles;
    // 2.5 s on, the second rock is well inside the launch's hitbox.
    const events = collect(run, 150);
    expect(Math.abs(second!.y - run.launch.y)).toBeLessThan(10);
    expect(events).toEqual([]);
    expect(run.hull).toBe(2);
    expect(first!.spent).toBe(true);
    expect(second!.spent).toBe(false);
  });

  it('makes no close shave of a pass it let through', () => {
    // Two more rocks pass through the launch inside the 10 s of grace.
    const run = untilHit(twoRocks(10));
    expect(collect(run, 540).filter(({ type }) => type === 'closeShave')).toEqual([]);
  });

  it('hits with a rock still overlapped when it ends', () => {
    // Grace ends 2.5 s after the first hit, halfway through the second rock's overlap.
    const run = untilHit(twoRocks(2.5));
    const ticks: number[] = [];
    for (let i = 1; i <= 200; i++) {
      run.step();
      if (run.events.some((event) => event.type === 'hit')) ticks.push(i);
    }
    expect(ticks).toEqual([150]);
    expect(run.hull).toBe(1);
  });
});

describe('repair crate', () => {
  /** A steady river with no warm-up or hitstop, laid out by `planner`. */
  const crateRun = (planner: Planner, tuning: Partial<Tuning> = {}) =>
    createRun({
      viewHeight: 320,
      tuning: { ...NO_WARMUP, ...steady(60), hitstopDuration: 0, knockbackSpeed: 0, ...tuning },
      planner,
    });

  it('never spawns at full hull: the slot stays empty water', () => {
    // Straight at the launch, every 200 px, for 20 s.
    const run = crateRun(crateRows(90, 100));
    for (let i = 0; i < 1200; i++) {
      run.step();
      expect(run.crates).toEqual([]);
    }
    expect(run.hull).toBe(3);
  });

  it('restores one hull on collecting, with a collect event, and is gone', () => {
    // A rock straight at the launch, then a crate 400 px above it, at the spawn line 2.5 s after the hit; grace over long before then.
    const run = untilHit(crateRun(crateRows(90, 400, 90), { graceDuration: 0.1 }));
    expect(run.hull).toBe(2);
    const events = collect(run, 600);
    expect(events).toEqual([{ type: 'collect', hull: 3 }]);
    expect(run.hull).toBe(3);
    expect(run.crates).toEqual([]);
  });

  it('works during the grace period', () => {
    const run = untilHit(crateRun(crateRows(90, 400, 90), { graceDuration: 10 }));
    for (let i = 0; i < 600 && run.hull < 3; i++) run.step();
    expect(run.events).toContainEqual({ type: 'collect', hull: 3 });
    expect(run.graceRemaining).toBeGreaterThan(0);
  });

  it('drifts down a little faster than the scroll', () => {
    const run = untilHit(crateRun(crateRows(40, 400, 90), { crateDrift: 30 }));
    while (run.crates.length === 0) run.step();
    const [before] = run.crates;
    const scroll = run.scroll;
    hold(run, NONE, 60);
    // One second at 60 px/s scroll plus 30 px/s drift.
    expect(before!.y - run.crates[0]!.y).toBeCloseTo(run.scroll - scroll + 30);
  });

  it('is gone once missed, drifted fully below the view, and costs nothing', () => {
    // Launch hitbox x 84–96, crate x 32–48: it drifts past.
    const run = untilHit(crateRun(crateRows(40, 400, 90)));
    const events: RunEvent[] = [];
    let seen = false;
    for (let i = 0; i < 600; i++) {
      run.step();
      events.push(...obstacleEvents(run));
      seen ||= run.crates.length > 0;
    }
    expect(seen).toBe(true);
    expect(run.crates).toEqual([]);
    expect(events).toEqual([]);
    expect(run.hull).toBe(2);
  });

  it('can’t be collected once sunk', () => {
    // Three rocks 20 px apart straight at the launch, then a crate that reaches it in the sinking beat.
    const rock = (y: number) => ({ type: 'rock' as const, x: 90, y });
    const planner: Planner = {
      next: () => ({
        kind: 'filler',
        length: 100_000,
        placements: [rock(8), rock(28), rock(48)],
        crate: { x: 90, y: 300 },
      }),
    };
    const run = crateRun(planner, { graceDuration: 0, sinkingBeatDuration: 10 });
    while (!run.sunk) run.step();
    let overLaunch = false;
    const events: RunEvent[] = [];
    for (let i = 0; i < 600; i++) {
      run.step();
      events.push(...obstacleEvents(run));
      overLaunch ||= run.crates.some(({ y }) => Math.abs(y - run.launch.y) < CRATE_SIZE / 2);
    }
    expect(overLaunch).toBe(true);
    expect(events).toEqual([]);
    expect(run.hull).toBe(0);
  });
});

describe('sinking', () => {
  // Rocks 20 px apart straight at the launch, no grace: three hits in a row.
  const threeRocks = (tuning: Partial<Tuning> = {}) =>
    createRun({
      viewHeight: 320,
      tuning: {
        ...NO_WARMUP,
        ...steady(60),
        hitstopDuration: 0,
        graceDuration: 0,
        sinkingBeatDuration: 1,
        ...tuning,
      },
      planner: rowsAt(90, 4),
    });
  /** Steps until the third hit, then returns the run with that step's events still readable. */
  const untilThirdHit = (run: Run, steer: Steer = NONE): Run => {
    for (let hits = 0; hits < 3;) {
      untilHit(run, steer);
      hits++;
    }
    return run;
  };

  it('is afloat until the third hit, then sunk with a sunk event', () => {
    const run = threeRocks();
    expect(run.sunk).toBe(false);
    untilHit(run);
    untilHit(run);
    expect(run.sunk).toBe(false);
    untilHit(run);
    expect(run.hull).toBe(0);
    expect(run.sunk).toBe(true);
    expect(run.events.map(({ type }) => type)).toEqual(['hit', 'sunk']);
  });

  it('names the hazard that sank the launch', () => {
    const run = untilThirdHit(threeRocks());
    expect(run.events).toContainEqual({ type: 'sunk', hazard: 'rock' });
  });

  it('keeps the distance final from the third hit while the scroll slows to a stop', () => {
    const run = untilThirdHit(threeRocks());
    const { distance, scroll } = run;
    run.step();
    // Still moving just after the hit, but no longer counted.
    expect(run.scroll).toBeGreaterThan(scroll);
    expect(run.distance).toBe(distance);
    hold(run, NONE, 59);
    const stopped = run.scroll;
    hold(run, NONE, 60);
    // Stopped by the end of the one-second beat.
    expect(run.scroll).toBe(stopped);
    expect(run.distance).toBe(distance);
    // Slowing evenly from 60 px/s to 0 over one second covers about 30 px.
    expect(stopped - scroll).toBeGreaterThan(28);
    expect(stopped - scroll).toBeLessThan(32);
  });

  it('gives no knockback and no grace period', () => {
    const run = untilThirdHit(threeRocks({ knockbackSpeed: 95, graceDuration: 1 }));
    expect(run.launch.vx).toBe(0);
    expect(run.launch.vy).toBe(0);
    expect(run.graceRemaining).toBe(0);
  });

  it('ignores steering from then on', () => {
    const run = untilThirdHit(threeRocks());
    const launch = { ...run.launch };
    hold(run, UP_RIGHT, 30);
    run.step(NONE, { launch: { x: 0, y: 0 }, from: { x: 0, y: 0 }, to: { x: 100, y: 100 } });
    expect(run.launch).toEqual(launch);
  });

  it('takes no more hits once sunk', () => {
    const run = untilThirdHit(threeRocks({ sinkingBeatDuration: 10 }));
    expect(collect(run, 600).filter(({ type }) => type === 'hit')).toEqual([]);
    expect(run.hull).toBe(0);
  });
});
