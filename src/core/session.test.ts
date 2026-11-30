import { describe, expect, it } from 'vitest';
import { RANKS, REMARK } from './copy';
import type { RockSpawner } from './rocks';
import type { Steer, Tuning } from './run';
import { createSession, rankFor, type Session, type SessionOptions } from './session';

const NONE: Steer = { x: 0, y: 0 };
const UP: Steer = { x: 0, y: 1 };

/** A rock straight at the launch's start column every 4 px, with no grace: three quick hits. */
const ROCKS_AHEAD = (): RockSpawner => ({ next: () => ({ x: 90, gap: 4 }) });

const QUICK: Partial<Tuning> = {
  warmupDuration: 0,
  warmupRockFreeDistance: 0,
  hitstopDuration: 0,
  graceDuration: 0,
  sinkingBeatDuration: 1,
  reportLockout: 0.5,
};

const createQuickSession = (options: SessionOptions = {}): Session =>
  createSession({ viewHeight: 320, tuning: QUICK, spawner: ROCKS_AHEAD, ...options });

/** Steps `ticks` times with the same steer. */
const hold = (session: Session, ticks: number, steer: Steer = NONE): void => {
  for (let i = 0; i < ticks; i++) session.step(steer);
};

/** Steps until the phase is `phase`, failing after a minute of game time. */
const until = (session: Session, phase: Session['phase']): void => {
  for (let i = 0; i < 3600; i++) {
    if (session.phase === phase) return;
    session.step();
  }
  throw new Error(`never reached ${phase}`);
};

describe('session', () => {
  it('starts running a fresh run', () => {
    const session = createQuickSession();
    expect(session.phase).toBe('running');
    expect(session.run.hull).toBe(3);
    expect(session.run.distance).toBe(0);
  });

  it('goes to sinking on the third hit, then to the report after the sinking beat', () => {
    const session = createQuickSession();
    until(session, 'sinking');
    expect(session.run.sunk).toBe(true);
    // One second of beat is 60 ticks.
    hold(session, 59);
    expect(session.phase).toBe('sinking');
    session.step();
    expect(session.phase).toBe('report');
  });

  it("starts the sinking beat once the third hit's hitstop is over", () => {
    // 6 ticks of hitstop, then the one-second beat.
    const session = createQuickSession({ tuning: { ...QUICK, hitstopDuration: 0.1 } });
    until(session, 'sinking');
    hold(session, 6 + 59);
    expect(session.phase).toBe('sinking');
    session.step();
    expect(session.phase).toBe('report');
  });

  it('ignores steering while sinking', () => {
    const steered = createQuickSession();
    const still = createQuickSession();
    until(steered, 'sinking');
    until(still, 'sinking');
    hold(steered, 30, UP);
    steered.step(NONE, { launch: { x: 90, y: 50 }, from: { x: 0, y: 0 }, to: { x: 50, y: 50 } });
    hold(still, 31);
    expect(steered.run.launch).toEqual(still.run.launch);
    expect(steered.phase).toBe('sinking');
  });

  it('reports how far through the sinking beat it is', () => {
    const session = createQuickSession();
    expect(session.sinking).toBe(0);
    until(session, 'sinking');
    hold(session, 30);
    expect(session.sinking).toBeCloseTo(0.5);
    until(session, 'report');
    expect(session.sinking).toBe(1);
  });

  it('ignores Again while running and sinking', () => {
    const session = createQuickSession();
    expect(session.again()).toBe(false);
    until(session, 'sinking');
    expect(session.again()).toBe(false);
    expect(session.phase).toBe('sinking');
  });

  it('ignores Again during the input lockout, then takes it', () => {
    const session = createQuickSession();
    until(session, 'report');
    expect(session.lockoutRemaining).toBe(0.5);
    // Half a second of lockout is 30 ticks.
    hold(session, 29);
    expect(session.again()).toBe(false);
    expect(session.phase).toBe('report');
    session.step();
    expect(session.lockoutRemaining).toBe(0);
    expect(session.again()).toBe(true);
    expect(session.phase).toBe('running');
  });

  it('resets the run in place on Again: start position, full hull, distance 0', () => {
    const session = createQuickSession();
    const start = { ...session.run.launch };
    until(session, 'report');
    hold(session, 30);
    const sunk = session.run;
    session.again();
    expect(session.run).not.toBe(sunk);
    expect(session.run.launch).toEqual(start);
    expect(session.run.hull).toBe(3);
    expect(session.run.distance).toBe(0);
    expect(session.run.sunk).toBe(false);
    expect(session.report).toBeUndefined();
    // And it plays on to another report.
    until(session, 'report');
  });

  it('lays out every run from a fixed seed the same way', () => {
    const session = createSession({ viewHeight: 320, tuning: QUICK, seed: 42 });
    until(session, 'report');
    const first = session.report;
    hold(session, 30);
    session.again();
    until(session, 'report');
    expect(session.report).toEqual(first);
  });

  it('keeps the view height and tuning it was given for the next run', () => {
    const session = createQuickSession();
    until(session, 'report');
    hold(session, 30);
    session.setTuning({ scrollSpeed: 120 });
    session.setViewHeight(400);
    session.again();
    // The launch starts a quarter of the way up the 400 px view.
    expect(session.run.launch.y).toBe(100);
    session.step();
    // 120 px/s with no warm-up: 2 px in one tick.
    expect(session.run.scroll).toBeCloseTo(2);
  });
});

describe('incident report', () => {
  it('names the Cause, the remark, the final distance in whole metres and its rank', () => {
    const session = createQuickSession();
    until(session, 'sinking');
    const metres = Math.floor(session.run.distance);
    until(session, 'report');
    expect(session.report).toEqual({
      cause: 'Unscheduled Geological Contact',
      remark: REMARK,
      distance: metres,
      rank: 'Bilge Apprentice',
    });
  });

  it('has no report before the run sinks', () => {
    const session = createQuickSession();
    until(session, 'sinking');
    expect(session.report).toBeUndefined();
  });
});

describe('rank', () => {
  it('starts at 0 m with Bilge Apprentice and ends with Admiral of Damp', () => {
    expect(RANKS).toHaveLength(3);
    expect(RANKS[0]).toEqual({ from: 0, title: 'Bilge Apprentice' });
    expect(RANKS[2]!.title).toBe('Admiral of Damp');
  });

  it('gives each row from its threshold up to the next', () => {
    const [, middle, top] = RANKS;
    expect(rankFor(0)).toBe('Bilge Apprentice');
    expect(rankFor(middle!.from - 1)).toBe('Bilge Apprentice');
    expect(rankFor(middle!.from)).toBe(middle!.title);
    expect(rankFor(top!.from - 1)).toBe(middle!.title);
    expect(rankFor(top!.from)).toBe('Admiral of Damp');
    expect(rankFor(1_000_000)).toBe('Admiral of Damp');
  });
});

describe('pinned seed', () => {
  // The smoke test (e2e/boot.spec.ts) loads `?seed=25` and waits for the report.
  // If a tuning or spawner change breaks this, it fails here first.
  const PINNED_SEED = 25;

  it.each([320, 360, 400])(
    'sinks within about 20 s with no input on a %i px view, on the default tuning',
    (viewHeight) => {
      const session = createSession({ viewHeight, seed: PINNED_SEED });
      for (let tick = 0; tick < 20 * 60 && session.phase === 'running'; tick++) session.step();
      expect(session.phase).toBe('sinking');
    },
  );
});
