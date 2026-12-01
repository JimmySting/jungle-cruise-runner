import { describe, expect, it } from 'vitest';
import { RANKS, REMARK } from './copy';
import type { Planner } from './planner';
import type { Steer, Tuning } from './run';
import { createMemoryStorage, STORAGE_KEYS } from './storage';
import {
  createSession,
  type Gesture,
  rankFor,
  type Session,
  type SessionOptions,
  type Target,
} from './session';

const NONE: Steer = { x: 0, y: 0 };
const UP: Steer = { x: 0, y: 1 };

/** A rock straight at the launch's start column every 4 px, with no grace: three quick hits. */
const ROCKS_AHEAD = (): Planner => ({
  next: () => ({ kind: 'filler', length: 20, placements: [{ type: 'rock', x: 90, y: 0 }] }),
});

const QUICK: Partial<Tuning> = {
  warmupDuration: 0,
  hitstopDuration: 0,
  graceDuration: 0,
  sinkingBeatDuration: 1,
  reportLockout: 0.5,
};

/** A session past the title, started by touch. */
const createQuickSession = (options: SessionOptions = {}): Session => {
  const session = createSession({
    viewHeight: 320,
    tuning: QUICK,
    planner: ROCKS_AHEAD,
    ...options,
  });
  session.press('world');
  return session;
};

/** Steps `ticks` times with the same steer. */
const tick = (session: Session, ticks: number, steer: Steer = NONE): void => {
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

/** A fresh press of `key`, no modifiers; `x` by default, a key with no meaning of its own. */
const press = (key = 'x', more: { repeat?: boolean; mods?: boolean } = {}) => ({
  key,
  repeat: false,
  mods: false,
  ...more,
});
const KEY = press();
const M = press('m');

/** Starts the run from the title the way `gesture` does. */
const startBy = (session: Session, gesture: Gesture): boolean =>
  gesture === 'touch' ? session.press('world') : session.key(KEY);

/** Presses `target`; true if the phase changed. */
const moved = (session: Session, target: Target): boolean => {
  const before = session.phase;
  session.press(target);
  return session.phase !== before;
};

/** Presses a toggle; true if it flipped. */
const flips = (session: Session, which: 'music' | 'sfx'): boolean => {
  const before = session[which];
  session.press(which);
  return session[which] !== before;
};

describe('title', () => {
  it('opens on the title with a fresh run at its start position', () => {
    const session = createSession({ viewHeight: 320, tuning: QUICK, planner: ROCKS_AHEAD });
    expect(session.phase).toBe('title');
    expect(session.run.hull).toBe(3);
    expect(session.run.distance).toBe(0);
    expect(session.run.launch).toMatchObject({ x: 90, y: 80 });
  });

  it('ignores steering and does not scroll', () => {
    const session = createSession({ viewHeight: 320, tuning: QUICK, planner: ROCKS_AHEAD });
    tick(session, 60, UP);
    session.step(NONE, { launch: { x: 90, y: 80 }, from: { x: 0, y: 0 }, to: { x: 50, y: 50 } });
    expect(session.phase).toBe('title');
    expect(session.run.scroll).toBe(0);
    expect(session.run.launch).toMatchObject({ x: 90, y: 80 });
  });

  it.each(['touch', 'key'] as const)(
    'starts the run in place on a %s gesture and records how it started',
    (gesture) => {
      const session = createSession({ viewHeight: 320, tuning: QUICK, planner: ROCKS_AHEAD });
      const run = session.run;
      expect(session.startedWith).toBeUndefined();
      expect(startBy(session, gesture)).toBe(true);
      expect(session.phase).toBe('running');
      expect(session.startedWith).toBe(gesture);
      expect(session.run).toBe(run);
      session.step(UP);
      expect(session.run.scroll).toBeGreaterThan(0);
      expect(session.run.launch.vy).toBeGreaterThan(0);
    },
  );

  it('takes a start gesture only on the title', () => {
    const session = createQuickSession();
    expect(session.key(KEY)).toBe(false);
    expect(session.startedWith).toBe('touch');
    until(session, 'report');
    tick(session, 30);
    expect(session.key(KEY)).toBe(false);
    expect(session.phase).toBe('report');
  });
});

describe('session', () => {
  it('runs a fresh run once started', () => {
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
    tick(session, 59);
    expect(session.phase).toBe('sinking');
    session.step();
    expect(session.phase).toBe('report');
  });

  it("starts the sinking beat once the third hit's hitstop is over", () => {
    // 6 ticks of hitstop, then the one-second beat.
    const session = createQuickSession({ tuning: { ...QUICK, hitstopDuration: 0.1 } });
    until(session, 'sinking');
    tick(session, 6 + 59);
    expect(session.phase).toBe('sinking');
    session.step();
    expect(session.phase).toBe('report');
  });

  it('ignores steering while sinking', () => {
    const steered = createQuickSession();
    const still = createQuickSession();
    until(steered, 'sinking');
    until(still, 'sinking');
    tick(steered, 30, UP);
    steered.step(NONE, { launch: { x: 90, y: 50 }, from: { x: 0, y: 0 }, to: { x: 50, y: 50 } });
    tick(still, 31);
    expect(steered.run.launch).toEqual(still.run.launch);
    expect(steered.phase).toBe('sinking');
  });

  it('reports how far through the sinking beat it is', () => {
    const session = createQuickSession();
    expect(session.sinking).toBe(0);
    until(session, 'sinking');
    tick(session, 30);
    expect(session.sinking).toBeCloseTo(0.5);
    until(session, 'report');
    expect(session.sinking).toBe(1);
  });

  it('ignores Again while running and sinking', () => {
    const session = createQuickSession();
    expect(moved(session, 'again')).toBe(false);
    until(session, 'sinking');
    expect(moved(session, 'again')).toBe(false);
    expect(session.phase).toBe('sinking');
  });

  it('ignores Again during the input lockout, then takes it', () => {
    const session = createQuickSession();
    until(session, 'report');
    expect(session.lockoutRemaining).toBe(0.5);
    // Half a second of lockout is 30 ticks.
    tick(session, 29);
    expect(moved(session, 'again')).toBe(false);
    expect(session.phase).toBe('report');
    session.step();
    expect(session.lockoutRemaining).toBe(0);
    expect(moved(session, 'again')).toBe(true);
    expect(session.phase).toBe('running');
  });

  it('ignores Title while running and sinking, and during the input lockout', () => {
    const session = createQuickSession();
    expect(moved(session, 'title')).toBe(false);
    until(session, 'sinking');
    expect(moved(session, 'title')).toBe(false);
    until(session, 'report');
    tick(session, 29);
    expect(moved(session, 'title')).toBe(false);
    expect(session.phase).toBe('report');
  });

  it('goes back to the title on Title, with a fresh run at its start position', () => {
    const session = createQuickSession();
    const start = { ...session.run.launch };
    until(session, 'report');
    tick(session, 30);
    const sunk = session.run;
    expect(moved(session, 'title')).toBe(true);
    expect(session.phase).toBe('title');
    expect(session.run).not.toBe(sunk);
    expect(session.run.launch).toEqual(start);
    expect(session.run.hull).toBe(3);
    expect(session.run.distance).toBe(0);
    expect(session.report).toBeUndefined();
    expect(moved(session, 'title')).toBe(false);
    // And a start gesture plays on from there.
    expect(session.key(KEY)).toBe(true);
    expect(session.startedWith).toBe('key');
    until(session, 'report');
  });

  it('resets the run in place on Again: start position, full hull, distance 0', () => {
    const session = createQuickSession();
    const start = { ...session.run.launch };
    until(session, 'report');
    tick(session, 30);
    const sunk = session.run;
    session.press('again');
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
    session.key(KEY);
    until(session, 'report');
    const first = session.report;
    tick(session, 30);
    session.press('again');
    until(session, 'report');
    expect(session.report).toEqual(first);
  });

  it('keeps the view height and tuning it was given for the next run', () => {
    const session = createQuickSession();
    until(session, 'report');
    tick(session, 30);
    session.setTuning({ scrollSpeed: 120 });
    session.setViewHeight(400);
    session.press('again');
    // The launch starts a quarter of the way up the 400 px view.
    expect(session.run.launch.y).toBe(100);
    session.step();
    // 120 px/s with no warm-up: 2 px in one tick.
    expect(session.run.scroll).toBeCloseTo(2);
  });
});

describe('hold', () => {
  it('holds a running run, and nothing steps while held', () => {
    const session = createQuickSession();
    tick(session, 10, UP);
    const { scroll, distance } = session.run;
    const launch = { ...session.run.launch };
    expect(session.hold()).toBe(true);
    expect(session.phase).toBe('held');
    session.takeEvents();
    tick(session, 120, UP);
    expect(session.phase).toBe('held');
    expect(session.takeEvents()).toEqual([]);
    expect(session.run.scroll).toBe(scroll);
    expect(session.run.distance).toBe(distance);
    expect(session.run.launch).toEqual(launch);
  });

  it('is entered only from running: not on the title, the sinking beat or the report', () => {
    const session = createSession({ viewHeight: 320, tuning: QUICK, planner: ROCKS_AHEAD });
    expect(session.hold()).toBe(false);
    expect(session.phase).toBe('title');
    session.press('world');
    until(session, 'sinking');
    expect(session.hold()).toBe(false);
    expect(session.phase).toBe('sinking');
    until(session, 'report');
    expect(session.hold()).toBe(false);
    expect(session.phase).toBe('report');
  });

  it('resumes on the next input, and held keys steer from the next tick', () => {
    const session = createQuickSession();
    tick(session, 10);
    session.hold();
    expect(session.press('world')).toBe(true);
    expect(session.phase).toBe('running');
    session.step(UP);
    expect(session.run.launch.vy).toBeGreaterThan(0);
  });

  it('takes the resuming touch-down as the drag anchor, so the launch does not jump', () => {
    const session = createQuickSession();
    tick(session, 10);
    session.hold();
    session.press('world');
    const { x, y } = session.run.launch;
    const thumb = { x: 40, y: 300 };
    session.step(NONE, { launch: { x, y }, from: thumb, to: thumb });
    expect(Math.abs(session.run.launch.x - x)).toBeLessThan(1);
    expect(Math.abs(session.run.launch.y - y)).toBeLessThan(1);
    // The thumb moving on from there steers, as any drag does.
    tick(session, 30);
    for (let i = 0; i < 30; i++)
      session.step(NONE, { launch: { x, y }, from: thumb, to: { x: thumb.x + 30, y: thumb.y } });
    expect(session.run.launch.x).toBeGreaterThan(x + 10);
  });

  it('resumes only while held', () => {
    const session = createSession({ viewHeight: 320, tuning: QUICK, planner: ROCKS_AHEAD });
    session.key(KEY);
    expect(session.key(KEY)).toBe(false);
    expect(session.phase).toBe('running');
  });

  it('never resumes by itself', () => {
    const session = createQuickSession();
    session.hold();
    tick(session, 600, UP);
    expect(session.phase).toBe('held');
  });
});

describe('landscape', () => {
  it('holds a running run, which stays held until portrait returns and an input arrives', () => {
    const session = createQuickSession();
    tick(session, 10);
    session.setLandscape(true);
    expect(session.phase).toBe('held');
    expect(session.press('world')).toBe(false);
    expect(session.phase).toBe('held');
    session.setLandscape(false);
    tick(session, 60);
    expect(session.phase).toBe('held');
    expect(session.press('world')).toBe(true);
    expect(session.phase).toBe('running');
  });

  it('freezes nothing on the title, the sinking beat or the report', () => {
    const session = createSession({ viewHeight: 320, tuning: QUICK, planner: ROCKS_AHEAD });
    session.setLandscape(true);
    expect(session.phase).toBe('title');
    session.setLandscape(false);
    session.press('world');
    until(session, 'sinking');
    session.setLandscape(true);
    until(session, 'report');
    tick(session, 60);
    expect(session.lockoutRemaining).toBe(0);
    expect(session.phase).toBe('report');
  });

  it('starts no run in landscape, from the title or on Again', () => {
    const session = createSession({ viewHeight: 320, tuning: QUICK, planner: ROCKS_AHEAD });
    session.setLandscape(true);
    expect(session.press('world')).toBe(false);
    expect(session.phase).toBe('title');
    session.setLandscape(false);
    session.press('world');
    until(session, 'report');
    tick(session, 60);
    session.setLandscape(true);
    expect(moved(session, 'again')).toBe(false);
    expect(session.phase).toBe('report');
    session.setLandscape(false);
    expect(moved(session, 'again')).toBe(true);
  });

  it('reports whether it is in landscape', () => {
    const session = createQuickSession();
    expect(session.landscape).toBe(false);
    session.setLandscape(true);
    expect(session.landscape).toBe(true);
  });
});

describe('phase events', () => {
  /** The phase events taken since the last take, as `from>to`. */
  const phases = (session: Session): string[] =>
    session
      .takeEvents()
      .flatMap((event) => (event.type === 'phase' ? [`${event.from}>${event.to}`] : []));

  /** A quick session on the report with the lockout over, its events taken. */
  const onReport = (): Session => {
    const session = createQuickSession();
    until(session, 'report');
    tick(session, 30);
    session.takeEvents();
    return session;
  };

  it('emits one phase event per successful command', () => {
    const session = createSession({ viewHeight: 320, tuning: QUICK, planner: ROCKS_AHEAD });
    expect(phases(session)).toEqual([]);
    session.key(KEY);
    expect(phases(session)).toEqual(['title>running']);
    session.hold();
    expect(phases(session)).toEqual(['running>held']);
    session.press('world');
    expect(phases(session)).toEqual(['held>running']);

    const again = onReport();
    again.press('again');
    expect(phases(again)).toEqual(['report>running']);
    const title = onReport();
    title.press('title');
    expect(phases(title)).toEqual(['report>title']);
  });

  it('emits nothing for a refused command', () => {
    const session = createQuickSession();
    session.hold();
    session.takeEvents();
    expect(session.hold()).toBe(false);
    session.setLandscape(true);
    expect(session.press('world')).toBe(false);
    expect(session.key(KEY)).toBe(false);
    expect(phases(session)).toEqual([]);

    const report = createQuickSession();
    until(report, 'report');
    report.takeEvents();
    expect(moved(report, 'again')).toBe(false);
    expect(moved(report, 'title')).toBe(false);
    expect(phases(report)).toEqual([]);
  });

  it('emits running to held when landscape holds the run', () => {
    const session = createQuickSession();
    session.takeEvents();
    session.setLandscape(true);
    expect(phases(session)).toEqual(['running>held']);
  });

  it('emits running to sinking and sinking to report on the ticks they happen', () => {
    const session = createQuickSession();
    session.takeEvents();
    const at: [number, string[]][] = [];
    for (let i = 0; i < 3600 && session.phase !== 'report'; i++) {
      const before = session.phase;
      session.step();
      const taken = phases(session);
      if (taken.length > 0) at.push([i, taken]);
      if (before !== session.phase) expect(taken).toEqual([`${before}>${session.phase}`]);
    }
    expect(at.map(([, taken]) => taken)).toEqual([['running>sinking'], ['sinking>report']]);
    // A one-second beat with no hitstop is 60 ticks.
    expect(at[1]![0] - at[0]![0]).toBe(60);
  });

  it('keeps events from several steps and commands, in order, until taken', () => {
    const session = createQuickSession();
    until(session, 'report');
    const types = session.takeEvents().map((event) => event.type);
    expect(types[0]).toBe('phase');
    expect(types.filter((type) => type === 'hit')).toHaveLength(3);
    expect(types).toContain('sunk');
    expect(types.indexOf('sunk')).toBeLessThan(types.lastIndexOf('phase'));
    expect(phases(session)).toEqual([]);

    const held = createQuickSession();
    held.hold();
    held.press('world');
    held.hold();
    expect(phases(held)).toEqual(['title>running', 'running>held', 'held>running', 'running>held']);

    const mixed = createSession({ viewHeight: 320, tuning: QUICK, planner: ROCKS_AHEAD });
    /** Steps until the hull is down to `hull`. */
    const hitTo = (hull: number) => {
      for (let i = 0; i < 3600 && mixed.run.hull > hull; i++) mixed.step();
    };
    mixed.key(KEY);
    hitTo(2);
    mixed.hold();
    tick(mixed, 5);
    mixed.press('world');
    hitTo(1);
    const order = mixed
      .takeEvents()
      .map((event) => (event.type === 'phase' ? `${event.from}>${event.to}` : event.type));
    expect(order.filter((type) => type.includes('>'))).toEqual([
      'title>running',
      'running>held',
      'held>running',
    ]);
    // The run's events from before the hold come before it, and those after the resume after it.
    const hits = order.flatMap((type, i) => (type === 'hit' ? [i] : []));
    expect(hits[0]).toBeGreaterThan(0);
    expect(hits.at(-1)).toBeGreaterThan(order.indexOf('held>running'));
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
      highScore: metres,
      newRecord: false,
    });
  });

  it('has no report before the run sinks', () => {
    const session = createQuickSession();
    until(session, 'sinking');
    expect(session.report).toBeUndefined();
  });
});

describe('high score', () => {
  it('has none on a first-ever session', () => {
    expect(createQuickSession().highScore).toBeUndefined();
  });

  it('is saved in whole metres when the run sinks, before the sinking beat ends', () => {
    const storage = createMemoryStorage();
    const session = createQuickSession({ storage });
    until(session, 'sinking');
    const metres = Math.floor(session.run.distance);
    expect(metres).toBeGreaterThan(0);
    expect(session.highScore).toBe(metres);
    // A session opened now, as after closing the tab mid-beat, has it.
    expect(createSession({ storage }).highScore).toBe(metres);
  });

  /** A session whose storage already holds `highScore`. */
  const withHighScore = (highScore: string) =>
    createQuickSession({ storage: createMemoryStorage({ [STORAGE_KEYS.highScore]: highScore }) });

  it('is no new record on a first-ever run, which only sets it', () => {
    const session = createQuickSession();
    until(session, 'report');
    expect(session.report).toMatchObject({ highScore: session.report!.distance, newRecord: false });
  });

  it('is a new record when an earlier high score is beaten', () => {
    const session = withHighScore('1');
    until(session, 'report');
    expect(session.report!.distance).toBeGreaterThan(1);
    expect(session.report).toMatchObject({ highScore: session.report!.distance, newRecord: true });
  });

  it('is no new record when the earlier high score stands, and keeps it', () => {
    const session = withHighScore('5000');
    until(session, 'report');
    expect(session.report).toMatchObject({ highScore: 5000, newRecord: false });
    expect(session.highScore).toBe(5000);
  });

  it('is no new record on a run that only equals it', () => {
    const first = createQuickSession();
    until(first, 'report');
    const session = withHighScore(String(first.report!.distance));
    until(session, 'report');
    expect(session.report).toMatchObject({ newRecord: false });
  });

  /** Plays to the report, returning the whole metres at each tick a new-record event came. */
  const newRecordTicks = (session: Session): number[] => {
    const at: number[] = [];
    for (let i = 0; i < 3600 && session.phase !== 'report'; i++) {
      session.step();
      if (session.takeEvents().some(({ type }) => type === 'newRecord')) {
        at.push(Math.floor(session.run.distance));
      }
    }
    return at;
  };

  it('fires the new-record event once, at the tick distance passes the earlier high score', () => {
    expect(newRecordTicks(withHighScore('1'))).toEqual([2]);
  });

  it('fires no new-record event without an earlier high score, or when it stands', () => {
    expect(newRecordTicks(createQuickSession())).toEqual([]);
    expect(newRecordTicks(withHighScore('5000'))).toEqual([]);
  });

  it("counts the session's own earlier runs", () => {
    const session = createQuickSession();
    until(session, 'report');
    tick(session, 30);
    session.press('again');
    until(session, 'report');
    // Every run here sinks at the same distance: equal, so no record.
    expect(session.report).toMatchObject({ newRecord: false });
  });
});

describe('storage', () => {
  it.each(['', 'banana', '-5', '12.5', '1e3', ' 40', '{}', '99999999999999999999'])(
    'reads a saved high score of %j as none',
    (raw) => {
      const storage = createMemoryStorage({ [STORAGE_KEYS.highScore]: raw });
      const session = createQuickSession({ storage });
      expect(session.highScore).toBeUndefined();
      until(session, 'report');
      expect(session.report).toMatchObject({ newRecord: false });
      expect(storage.get(STORAGE_KEYS.highScore)).toBe(String(session.report!.distance));
    },
  );

  it('still plays where storage is blocked, keeping the high score for the page', () => {
    const blocked = {
      get: () => {
        throw new Error('SecurityError');
      },
      set: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const session = createQuickSession({ storage: blocked });
    expect(session.highScore).toBeUndefined();
    until(session, 'report');
    const metres = session.report!.distance;
    expect(session.highScore).toBe(metres);
    tick(session, 30);
    expect(moved(session, 'again')).toBe(true);
    until(session, 'report');
    expect(session.highScore).toBe(metres);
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
  // If a tuning or planner change breaks this, it fails here first.
  const PINNED_SEED = 25;

  it.each([320, 360, 400])(
    'sinks within about 20 s with no input on a %i px view, on the default tuning',
    (viewHeight) => {
      const session = createSession({ viewHeight, seed: PINNED_SEED });
      session.press('world');
      for (let tick = 0; tick < 20 * 60 && session.phase === 'running'; tick++) session.step();
      expect(session.phase).toBe('sinking');
    },
  );
});

describe('Music and SFX toggles and mute', () => {
  const onTitle = (options: SessionOptions = {}) =>
    createSession({ viewHeight: 320, tuning: QUICK, planner: ROCKS_AHEAD, ...options });

  it('starts with both toggles on and unmuted', () => {
    const session = onTitle();
    expect({ music: session.music, sfx: session.sfx, muted: session.muted }).toEqual({
      music: true,
      sfx: true,
      muted: false,
    });
  });

  it.each(['music', 'sfx'] as const)(
    'toggles %s on the title, saved for the next page load',
    (which) => {
      const storage = createMemoryStorage();
      const session = onTitle({ storage });
      const toggle =
        which === 'music' ? () => flips(session, 'music') : () => flips(session, 'sfx');
      const other = which === 'music' ? 'sfx' : 'music';
      expect(toggle()).toBe(true);
      expect(session[which]).toBe(false);
      expect(session[other]).toBe(true);
      expect(session.phase).toBe('title');
      expect(onTitle({ storage })[which]).toBe(false);
      expect(toggle()).toBe(true);
      expect(session[which]).toBe(true);
      expect(onTitle({ storage })[which]).toBe(true);
    },
  );

  it.each(['', 'banana', 'false', '0', 'OFF', ' off'])(
    'reads a saved toggle of %j as on',
    (raw) => {
      const storage = createMemoryStorage({ [STORAGE_KEYS.music]: raw, [STORAGE_KEYS.sfx]: raw });
      const session = onTitle({ storage });
      expect([session.music, session.sfx]).toEqual([true, true]);
    },
  );

  it('reads both toggles as on where storage is blocked, and still flips them for the page', () => {
    const blocked = {
      get: () => {
        throw new Error('SecurityError');
      },
      set: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const session = onTitle({ storage: blocked });
    expect([session.music, session.sfx]).toEqual([true, true]);
    expect(flips(session, 'music')).toBe(true);
    expect(session.music).toBe(false);
  });

  it('ignores the toggles mid-run, through the sinking beat and through the report lockout', () => {
    const session = createQuickSession();
    expect([flips(session, 'music'), flips(session, 'sfx')]).toEqual([false, false]);
    until(session, 'sinking');
    expect([flips(session, 'music'), flips(session, 'sfx')]).toEqual([false, false]);
    until(session, 'report');
    expect(session.lockoutRemaining).toBeGreaterThan(0);
    expect([flips(session, 'music'), flips(session, 'sfx')]).toEqual([false, false]);
    expect([session.music, session.sfx]).toEqual([true, true]);
    tick(session, 30);
    expect([flips(session, 'music'), flips(session, 'sfx')]).toEqual([true, true]);
    expect([session.music, session.sfx]).toEqual([false, false]);
    // A toggle on the report leaves it on the report.
    expect(session.phase).toBe('report');
  });

  it('mutes and unmutes in every phase, never saved and never changing the toggles', () => {
    const storage = createMemoryStorage();
    const session = onTitle({ storage });
    session.press('sfx');
    session.key(M);
    expect(session.muted).toBe(true);
    expect([session.music, session.sfx]).toEqual([true, false]);
    expect(session.phase).toBe('title');
    session.key(KEY);
    session.key(M);
    expect(session.muted).toBe(false);
    session.key(M);
    expect(session.muted).toBe(true);
    until(session, 'report');
    session.key(M);
    expect(session.muted).toBe(false);
    session.key(M);
    expect([session.music, session.sfx]).toEqual([true, false]);
    // A fresh page load comes back unmuted, whatever the last one left.
    expect(onTitle({ storage }).muted).toBe(false);
  });
});

describe('first-run hint', () => {
  /** No rock for a long way: the run lasts. */
  const CLEAR = (): Planner => ({
    next: () => ({ kind: 'filler', length: 1e9, placements: [{ type: 'rock', x: 90, y: 0 }] }),
  });
  const fresh = (options: SessionOptions = {}) =>
    createSession({ viewHeight: 320, tuning: QUICK, planner: CLEAR, ...options });

  it.each([
    ['touch', 'DRAG TO STEER'],
    ['key', 'ARROWS / WASD'],
  ] as const)('is requested on the first run started by %s, worded for it', (gesture, text) => {
    const session = fresh();
    expect(session.hint).toBeUndefined();
    startBy(session, gesture);
    expect(session.hint).toEqual({ text, opacity: 0 });
    tick(session, 15);
    expect(session.hint!.text).toBe(text);
    expect(session.hint!.opacity).toBeGreaterThan(0);
  });

  /** Ticks from the start of a run until the hint has faded out: 3.5 s. */
  const HINT_TICKS = 210;

  it('fades in, holds, and is marked seen only once it has faded out', () => {
    const storage = createMemoryStorage();
    const session = fresh({ storage });
    session.press('world');
    tick(session, 60);
    expect(session.hint!.opacity).toBe(1);
    tick(session, HINT_TICKS - 61);
    expect(session.hint!.opacity).toBeGreaterThan(0);
    expect(session.hint!.opacity).toBeLessThan(1);
    expect(storage.get(STORAGE_KEYS.hintSeen)).toBeNull();
    session.step();
    expect(session.hint).toBeUndefined();
    expect(storage.get(STORAGE_KEYS.hintSeen)).toBe('seen');
  });

  it('never shows again once seen: not on Again, nor in a later session', () => {
    const storage = createMemoryStorage();
    const session = createQuickSession({ storage, tuning: QUICK, planner: CLEAR });
    tick(session, HINT_TICKS);
    expect(session.hint).toBeUndefined();
    const later = createQuickSession({ storage });
    expect(later.hint).toBeUndefined();
    until(later, 'report');
    tick(later, 30);
    later.press('again');
    expect(later.hint).toBeUndefined();
  });

  it('ends on an early hold, unseen, and shows again on the next run', () => {
    const storage = createMemoryStorage();
    const session = fresh({ storage });
    session.key(KEY);
    tick(session, 30);
    session.hold();
    expect(session.hint).toBeUndefined();
    session.press('world');
    tick(session, HINT_TICKS);
    expect(session.hint).toBeUndefined();
    expect(storage.get(STORAGE_KEYS.hintSeen)).toBeNull();
    const next = fresh({ storage });
    next.key(KEY);
    expect(next.hint).toEqual({ text: 'ARROWS / WASD', opacity: 0 });
  });

  it('ends on an early sink, unseen, and shows again after Again', () => {
    const storage = createMemoryStorage();
    // Fast enough to sink well inside the hint.
    const session = createQuickSession({ storage, tuning: { ...QUICK, scrollSpeed: 400 } });
    tick(session, 1);
    expect(session.hint).toBeDefined();
    until(session, 'sinking');
    expect(session.hint).toBeUndefined();
    until(session, 'report');
    expect(storage.get(STORAGE_KEYS.hintSeen)).toBeNull();
    tick(session, 30);
    session.press('again');
    expect(session.hint).toEqual({ text: 'DRAG TO STEER', opacity: 0 });
  });

  it.each(['', 'yes', 'true', 'SEEN'])('reads a saved hint-seen of %j as not seen', (raw) => {
    const session = fresh({ storage: createMemoryStorage({ [STORAGE_KEYS.hintSeen]: raw }) });
    session.press('world');
    expect(session.hint).toBeDefined();
  });
});

describe('input', () => {
  const onTitle = () => createSession({ viewHeight: 320, tuning: QUICK, planner: ROCKS_AHEAD });
  /** A quick session on the report, `lockout` true to stay inside the input lockout. */
  const onReport = (lockout = false): Session => {
    const session = createQuickSession();
    until(session, 'report');
    if (!lockout) tick(session, 30);
    session.takeEvents();
    return session;
  };
  /** The toggled events taken since the last take. */
  const toggled = (session: Session): string[] =>
    session.takeEvents().flatMap((event) => (event.type === 'toggled' ? [event.toggle] : []));

  describe('press', () => {
    it("starts the run on 'world' from the title, by touch, and steers it", () => {
      const session = onTitle();
      expect(session.press('world')).toBe(true);
      expect(session.phase).toBe('running');
      expect(session.startedWith).toBe('touch');
    });

    it("resumes a held run on 'world', and steers it while running", () => {
      const session = createQuickSession();
      expect(session.press('world')).toBe(true);
      session.hold();
      expect(session.press('world')).toBe(true);
      expect(session.phase).toBe('running');
    });

    it("refuses 'world' where it leaves no run running: sinking, the report, landscape", () => {
      const session = createQuickSession();
      session.setLandscape(true);
      expect(session.press('world')).toBe(false);
      expect(session.phase).toBe('held');
      session.setLandscape(false);
      session.press('world');
      until(session, 'sinking');
      expect(session.press('world')).toBe(false);
      const report = onReport();
      expect(report.press('world')).toBe(false);
      expect(report.phase).toBe('report');
    });

    it('never starts the run on a toggle press on the title', () => {
      const session = onTitle();
      expect(session.press('music')).toBe(false);
      expect(session.press('sfx')).toBe(false);
      expect(session.phase).toBe('title');
      expect([session.music, session.sfx]).toEqual([false, false]);
    });

    it('takes Again and Title only on the report, and never steers the next run', () => {
      const session = onTitle();
      expect(moved(session, 'again')).toBe(false);
      expect(moved(session, 'title')).toBe(false);
      const again = onReport();
      expect(again.press('again')).toBe(false);
      expect(again.phase).toBe('running');
      const title = onReport();
      expect(title.press('title')).toBe(false);
      expect(title.phase).toBe('title');
    });

    it('ignores the toggles during the lockout', () => {
      const session = onReport(true);
      expect([flips(session, 'music'), flips(session, 'sfx')]).toEqual([false, false]);
    });
  });

  describe('key', () => {
    it('starts the run from the title by key, and resumes a held run', () => {
      const session = onTitle();
      expect(session.key(KEY)).toBe(true);
      expect(session.startedWith).toBe('key');
      session.hold();
      expect(session.key(press('Enter'))).toBe(true);
      expect(session.phase).toBe('running');
    });

    it.each(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn'])('ignores %s alone', (key) => {
      const session = onTitle();
      expect(session.key(press(key))).toBe(false);
      expect(session.phase).toBe('title');
    });

    it('ignores repeats', () => {
      const session = onTitle();
      expect(session.key(press('x', { repeat: true }))).toBe(false);
      expect(session.key(press('m', { repeat: true }))).toBe(false);
      expect(session.phase).toBe('title');
      expect(session.muted).toBe(false);
    });

    it.each(['m', 'M'])('mutes on %s in every phase, never starting or resuming', (key) => {
      const session = onTitle();
      expect(session.key(press(key))).toBe(true);
      expect(session.muted).toBe(true);
      expect(session.phase).toBe('title');
      session.key(KEY);
      session.hold();
      expect(session.key(press(key))).toBe(true);
      expect(session.muted).toBe(false);
      expect(session.phase).toBe('held');
      const report = onReport(true);
      expect(report.key(press(key))).toBe(true);
      expect(report.muted).toBe(true);
    });

    it('does nothing on M with Cmd, Ctrl or Alt', () => {
      const session = onTitle();
      expect(session.key(press('m', { mods: true }))).toBe(false);
      expect(session.muted).toBe(false);
      expect(session.phase).toBe('title');
    });

    it('moves focus on Left, Right and Tab, and activates it on Space and Enter', () => {
      const session = onReport();
      expect(session.focused).toBe('again');
      expect(session.key(press('ArrowRight'))).toBe(true);
      expect(session.focused).toBe('title');
      expect(session.key(press('ArrowLeft'))).toBe(true);
      expect(session.focused).toBe('again');
      expect(session.key(press('Tab'))).toBe(true);
      expect(session.focused).toBe('title');
      // Enter on Title lands on the title, and starts no run.
      expect(session.key(press('Enter'))).toBe(true);
      expect(session.phase).toBe('title');
      const again = onReport();
      expect(again.key(press(' '))).toBe(true);
      expect(again.phase).toBe('running');
    });

    it('goes to Title on Esc, starting no run', () => {
      const session = onReport();
      expect(session.key(press('Escape'))).toBe(true);
      expect(session.phase).toBe('title');
    });

    it('holds focus and ignores the actions through the lockout, still taking Tab', () => {
      const session = onReport(true);
      for (const key of ['ArrowRight', 'ArrowLeft', 'Tab']) {
        expect(session.key(press(key))).toBe(true);
        expect(session.focused).toBe('again');
      }
      for (const key of [' ', 'Enter', 'Escape']) session.key(press(key));
      expect(session.phase).toBe('report');
    });

    it('ignores any other key on the report, and every key but M while running', () => {
      const session = onReport();
      expect(session.key(KEY)).toBe(false);
      expect(session.phase).toBe('report');
      const running = createQuickSession();
      expect(running.key(press('Tab'))).toBe(false);
      expect(running.phase).toBe('running');
    });
  });

  it('focuses Again each time the report opens, and nothing elsewhere', () => {
    const session = createQuickSession();
    expect(session.focused).toBeUndefined();
    until(session, 'report');
    expect(session.focused).toBe('again');
    tick(session, 30);
    session.key(press('Tab'));
    session.press('again');
    expect(session.focused).toBeUndefined();
    until(session, 'report');
    expect(session.focused).toBe('again');
    tick(session, 30);
    session.press('title');
    expect(session.focused).toBeUndefined();
  });

  it('emits toggled only when a toggle or mute flips', () => {
    const session = onTitle();
    session.press('music');
    session.press('sfx');
    session.key(M);
    session.key(press('m', { mods: true }));
    expect(toggled(session)).toEqual(['music', 'sfx', 'mute']);
    const locked = onReport(true);
    locked.press('music');
    locked.press('sfx');
    expect(toggled(locked)).toEqual([]);
  });
});
