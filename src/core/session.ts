// The game session: one run at a time and the flow around it (spec #25).
// Stepped one fixed tick at a time by the scene, like the run it wraps. Never
// knows about the DOM; the scene feeds it input and draws what it reports.

import { CAUSES, RANKS, REMARK } from './copy';
import { createRockSpawner, randomSeed, type RockSpawner } from './rocks';
import {
  createRun,
  DEFAULT_TUNING,
  type Drag,
  type HazardType,
  type Run,
  type RunEvent,
  type Steer,
  TICK,
  type Tuning,
} from './run';
import { MIN_VIEW_HEIGHT } from './view';

/**
 * Where the session is. `running`: the run takes steering. `sinking`: the
 * sinking beat, input ignored. `report`: the incident report, Again ignored
 * until the input lockout ends. (`title` and `held` come in later tickets.)
 */
export type Phase = 'running' | 'sinking' | 'report';

/** What the incident report shows. */
export interface Report {
  /** The Cause (GLOSSARY.md): the final hit's hazard, in the River Authority's words. */
  readonly cause: string;
  readonly remark: string;
  /** The final distance, in whole metres. */
  readonly distance: number;
  /** The rank (GLOSSARY.md) for that distance. */
  readonly rank: string;
}

export interface Session {
  readonly phase: Phase;
  /** The run being played, or the one that sank while sinking and on the report. Again replaces it. */
  readonly run: Run;
  /** What happened to the run during the last step. */
  readonly events: readonly RunEvent[];
  /** How far through the sinking beat, 0 to 1; 1 on the report. 0 while running. */
  readonly sinking: number;
  /** The incident report, while on it. */
  readonly report: Report | undefined;
  /** Seconds of input lockout left on the report; Again is ignored while above 0. */
  readonly lockoutRemaining: number;
  /** Advances one `TICK`. Steering reaches the run only while running. */
  step(keys?: Steer, touch?: Drag): void;
  /**
   * Again (GLOSSARY.md): a fresh run in place, and back to running. Only on the
   * report once the lockout is over; anywhere else it does nothing. True if it started one.
   */
  again(): boolean;
  /** Passes a new view height to this run and every later one. */
  setViewHeight(viewHeight: number): void;
  /** Changes the given tuning values from the next step on, for this run and every later one. */
  setTuning(tuning: Partial<Tuning>): void;
}

export interface SessionOptions {
  viewHeight?: number;
  tuning?: Partial<Tuning>;
  /** A seed every run lays out its rocks from (`?seed=N`); without one each run gets a fresh seed. */
  seed?: number;
  /** Makes each run's rock spawner; wins over `seed`. */
  spawner?: () => RockSpawner;
}

/** The rank title for `metres` of distance, from the table in the copy. */
export const rankFor = (metres: number): string => {
  let title = RANKS[0]!.title;
  for (const row of RANKS) if (metres >= row.from) title = row.title;
  return title;
};

/** A timer, in seconds, one `TICK` further down; float noise left at the end counts as done. */
const countDown = (seconds: number) => (seconds - TICK > 1e-9 ? seconds - TICK : 0);

export const createSession = ({
  viewHeight = MIN_VIEW_HEIGHT,
  tuning = {},
  seed,
  spawner = () => createRockSpawner(seed ?? randomSeed()),
}: SessionOptions = {}): Session => {
  let feel: Tuning = { ...DEFAULT_TUNING, ...tuning };
  let height = viewHeight;
  const newRun = () => createRun({ viewHeight: height, tuning: feel, spawner: spawner() });
  let run = newRun();
  let phase: Phase = 'running';
  let events: readonly RunEvent[] = [];
  /** Seconds into the sinking beat. */
  let sinkElapsed = 0;
  let cause: HazardType = 'rock';
  let report: Report | undefined;
  let lockout = 0;

  return {
    get phase() {
      return phase;
    },
    get run() {
      return run;
    },
    get events() {
      return events;
    },
    get sinking() {
      if (phase === 'running') return 0;
      if (phase === 'report') return 1;
      const beat = feel.sinkingBeatDuration;
      return beat > 0 ? Math.min(1, sinkElapsed / beat) : 1;
    },
    get report() {
      return report;
    },
    get lockoutRemaining() {
      return lockout;
    },
    step(keys, touch) {
      if (phase === 'running') {
        run.step(keys, touch);
        events = run.events;
        for (const event of events) if (event.type === 'sunk') cause = event.hazard;
        if (run.sunk) {
          phase = 'sinking';
          sinkElapsed = 0;
        }
        return;
      }
      // Sinking and the report: the world scene stays live, but no input reaches it.
      const frozen = run.hitstopRemaining > 0;
      run.step();
      events = run.events;
      if (phase === 'sinking') {
        // The beat starts when the third hit's hitstop ends, in step with the scroll slowing.
        if (frozen) return;
        sinkElapsed += TICK;
        if (sinkElapsed < feel.sinkingBeatDuration - 1e-9) return;
        const distance = Math.floor(run.distance);
        report = { cause: CAUSES[cause], remark: REMARK, distance, rank: rankFor(distance) };
        lockout = feel.reportLockout;
        phase = 'report';
        return;
      }
      lockout = countDown(lockout);
    },
    again() {
      if (phase !== 'report' || lockout > 0) return false;
      run = newRun();
      phase = 'running';
      events = [];
      report = undefined;
      return true;
    },
    setViewHeight(viewHeight) {
      height = viewHeight;
      run.setViewHeight(viewHeight);
    },
    setTuning(tuning) {
      feel = { ...feel, ...tuning };
      run.setTuning(tuning);
    },
  };
};
