// The game session: one run at a time and the flow around it (spec #25).
// Stepped one fixed tick at a time by the scene, like the run it wraps. Never
// knows about the DOM; the scene feeds it input and draws what it reports.

import { CAUSES, HINTS, RANKS, REMARK } from './copy';
import { type Planner, randomSeed } from './planner';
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
import {
  createMemoryStorage,
  forgiving,
  formatToggle,
  type GameStorage,
  parseMetres,
  parseToggle,
  STORAGE_KEYS,
} from './storage';
import { MIN_VIEW_HEIGHT } from './view';

/**
 * Where the session is. `title`: the title screen, the launch at its start
 * position, no scroll and steering ignored, until a start gesture. `running`:
 * the run takes steering. `sinking`: the sinking beat, input ignored. `report`:
 * the incident report, Again and Title ignored until the input lockout ends.
 * `held`: the hold (GLOSSARY.md), entered only from running; nothing steps
 * until the next input resumes it.
 */
export type Phase = 'title' | 'running' | 'held' | 'sinking' | 'report';

/** How the run was started from the title: a tap (or click), or a key press. */
export type Gesture = 'touch' | 'key';

/** What a press landed on: the river itself, a report button, or a toggle. */
export type Target = 'world' | 'again' | 'title' | 'music' | 'sfx';

/** A key press as the scene saw it: `KeyboardEvent.key`, whether it is a held key's repeat, and whether Cmd, Ctrl or Alt was down. */
export interface KeyPress {
  readonly key: string;
  readonly repeat: boolean;
  readonly mods: boolean;
}

/** Keys that never count on their own. */
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn']);

/**
 * Something that happened: the run's own events, `newRecord` at the one tick
 * the run's whole-metre distance passes a high score that existed before it,
 * `phase` whenever a step or an input changes the phase, and `toggled` whenever
 * a toggle or mute flips.
 */
export type SessionEvent =
  | RunEvent
  | { readonly type: 'newRecord' }
  | { readonly type: 'phase'; readonly from: Phase; readonly to: Phase }
  | { readonly type: 'toggled'; readonly toggle: 'music' | 'sfx' | 'mute' };

/** The first-run hint (GLOSSARY.md) as the scene should draw it now. */
export interface Hint {
  readonly text: string;
  /** 0 to 1: fades in from 0, holds at 1, fades out to 0. */
  readonly opacity: number;
}

/** The first-run hint's fade in, time at full opacity and fade out, in seconds; it starts with the run, inside the warm-up. */
const HINT_FADE = 0.5;
const HINT_HOLD = 2.5;
const HINT_TOTAL = HINT_FADE + HINT_HOLD + HINT_FADE;
/** The saved hint-seen value; anything else reads as not seen. */
const HINT_SEEN = 'seen';

/** What the incident report shows. */
export interface Report {
  /** The Cause (GLOSSARY.md): the final hit's hazard, in the River Authority's words. */
  readonly cause: string;
  readonly remark: string;
  /** The final distance, in whole metres. */
  readonly distance: number;
  /** The rank (GLOSSARY.md) for that distance. */
  readonly rank: string;
  /** The high score in whole metres as saved at the sink, so this run's distance if it set or beat it. */
  readonly highScore: number;
  /** New record (GLOSSARY.md): this run beat a high score that existed before it. */
  readonly newRecord: boolean;
}

export interface Session {
  readonly phase: Phase;
  /** The run being played, or the one that sank while sinking and on the report. Again replaces it. */
  readonly run: Run;
  /** How far through the sinking beat, 0 to 1; 1 on the report. 0 while running. */
  readonly sinking: number;
  /** The incident report, while on it. */
  readonly report: Report | undefined;
  /** Seconds of input lockout left on the report; Again, Title, the toggles and focus moves are ignored while above 0. */
  readonly lockoutRemaining: number;
  /** The report action Space and Enter activate: Again when the report opens; nothing off the report. */
  readonly focused: 'again' | 'title' | undefined;
  /** How the last run was started from the title; nothing until the first start. */
  readonly startedWith: Gesture | undefined;
  /** The high score (GLOSSARY.md) in whole metres, as saved: from the tick a run sinks, that run counts. Nothing before any run has sunk. */
  readonly highScore: number | undefined;
  /** The Music toggle (GLOSSARY.md): saved, on unless turned off. */
  readonly music: boolean;
  /** The SFX toggle (GLOSSARY.md): saved, on unless turned off. */
  readonly sfx: boolean;
  /** Mute (GLOSSARY.md): this page only, never saved, and independent of both toggles. */
  readonly muted: boolean;
  /**
   * The first-run hint, while it shows: from the start of each run until it has
   * faded out once, worded for how the run was started. A hold or sink ends it
   * for that run, unseen, so the next run shows it again.
   */
  readonly hint: Hint | undefined;
  /** Whether the scene last reported landscape (`setLandscape`). */
  readonly landscape: boolean;
  /** Everything that happened since the last call, in order; empties the queue. */
  takeEvents(): readonly SessionEvent[];
  /** Advances one `TICK`. Steering reaches the run only while running; on the title nothing moves. */
  step(keys?: Steer, touch?: Drag): void;
  /**
   * A tap or click on `target`. `world` starts the run from the title (by
   * touch) or resumes a held one; `again` and `title` leave the report once
   * the lockout is over; `music` and `sfx` flip their toggle on the title, or
   * on the report once the lockout is over, never starting a run. True only
   * when it's `world` and the run is running after it: the press then steers.
   */
  press(target: Target): boolean;
  /**
   * A key press. Repeats and modifier keys alone never count. M mutes in every
   * phase (not with Cmd, Ctrl or Alt). On the title any other key starts the
   * run, and while held it resumes. On the report Space and Enter activate the
   * focused action, Esc is Title, and Left, Right and Tab move focus, which
   * holds still through the lockout. True if the key was handled.
   */
  key(press: KeyPress): boolean;
  /**
   * The hold (GLOSSARY.md): the player looked away (tab hidden, focus lost).
   * Only while running; anywhere else it does nothing. True if it held.
   */
  hold(): boolean;
  /**
   * The scene's report of landscape (a touch screen wider than tall). Turning
   * to landscape holds a running run, which stays held after portrait returns
   * until the next input. No run starts in landscape, from the title or on
   * Again; nothing else is frozen.
   */
  setLandscape(landscape: boolean): void;
  /** Passes a new view height to this run and every later one. */
  setViewHeight(viewHeight: number): void;
  /** Changes the given tuning values from the next step on, for this run and every later one. */
  setTuning(tuning: Partial<Tuning>): void;
}

export interface SessionOptions {
  viewHeight?: number;
  tuning?: Partial<Tuning>;
  /** A seed every run lays out its river and deals its zones from (`?seed=N`); without one each run gets a fresh seed. */
  seed?: number;
  /** Makes each run's placement planner, which then lays out the river in place of one from `seed`; the zones are still dealt from `seed`. */
  planner?: () => Planner;
  /** Where the high score is kept; in memory if left out. Blocked storage still plays. */
  storage?: GameStorage;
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
  planner,
  storage = createMemoryStorage(),
}: SessionOptions = {}): Session => {
  const saved = forgiving(storage);
  let highScore = parseMetres(saved.get(STORAGE_KEYS.highScore));
  /** The Music and SFX toggles, by the key each is saved under. */
  const toggles = {
    music: parseToggle(saved.get(STORAGE_KEYS.music)),
    sfx: parseToggle(saved.get(STORAGE_KEYS.sfx)),
  };
  let muted = false;
  let hintSeen = saved.get(STORAGE_KEYS.hintSeen) === HINT_SEEN;
  /** Seconds the hint has shown this run, or nothing while it doesn't show. */
  let hintElapsed: number | undefined;
  /** Shows the hint from the start of a run, until it has been seen once. */
  const startHint = () => {
    hintElapsed = hintSeen ? undefined : 0;
  };
  let feel: Tuning = { ...DEFAULT_TUNING, ...tuning };
  let height = viewHeight;
  // Without a planner option the run lays out its river from its seed.
  const newRun = () =>
    createRun({
      viewHeight: height,
      tuning: feel,
      seed: seed ?? randomSeed(),
      planner: planner?.(),
    });
  let run = newRun();
  let phase: Phase = 'title';
  let startedWith: Gesture | undefined;
  let landscape = false;
  let queue: SessionEvent[] = [];
  /** Changes the phase and queues the change. */
  const enter = (to: Phase) => {
    queue.push({ type: 'phase', from: phase, to });
    phase = to;
  };
  /** Seconds into the sinking beat. */
  let sinkElapsed = 0;
  let cause: HazardType = 'rock';
  let report: Report | undefined;
  let lockout = 0;
  let focused: 'again' | 'title' | undefined;
  /** Whether the run that sank beat an earlier high score. */
  let newRecord = false;
  /** Whether this run's one-time new-record event has fired. */
  let recordFlashed = false;
  /** Whether `metres` beats a high score that existed before; with none, nothing does. */
  const beats = (metres: number) => highScore !== undefined && metres > highScore;

  /** Holds a running run; anywhere else does nothing. */
  const hold = (): boolean => {
    if (phase !== 'running') return false;
    enter('held');
    hintElapsed = undefined;
    return true;
  };

  /** Again or Title: a fresh run in place, to `next`, once the lockout is over. */
  const leaveReport = (next: 'running' | 'title'): boolean => {
    if (phase !== 'report' || lockout > 0) return false;
    if (next === 'running' && landscape) return false;
    run = newRun();
    recordFlashed = false;
    enter(next);
    if (next === 'running') startHint();
    report = undefined;
    focused = undefined;
    return true;
  };

  /** The first tap or key press on the title: starts the run in place, and records how. */
  const start = (gesture: Gesture): boolean => {
    if (phase !== 'title' || landscape) return false;
    startedWith = gesture;
    enter('running');
    startHint();
    return true;
  };

  /** The next input after a hold: back to running, unless in landscape. */
  const resume = (): boolean => {
    if (phase !== 'held' || landscape) return false;
    enter('running');
    return true;
  };

  /** Space, Enter, Esc and focus moves on the report. True if `key` is one of them. */
  const reportKey = (key: string): boolean => {
    if (key === ' ' || key === 'Enter') leaveReport(focused === 'title' ? 'title' : 'running');
    else if (key === 'Escape') leaveReport('title');
    else if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Tab') {
      // Two actions, so every move flips focus; it holds still through the lockout.
      if (lockout <= 0) focused = focused === 'again' ? 'title' : 'again';
    } else return false;
    return true;
  };

  /** Whether the toggles take a tap now: on the title, or on the report once the lockout is over. */
  const togglesOpen = () => phase === 'title' || (phase === 'report' && lockout <= 0);
  /** Flips one toggle and saves it, where the toggles take a tap. */
  const flip = (which: keyof typeof toggles): boolean => {
    if (!togglesOpen()) return false;
    toggles[which] = !toggles[which];
    saved.set(STORAGE_KEYS[which], formatToggle(toggles[which]));
    queue.push({ type: 'toggled', toggle: which });
    return true;
  };

  return {
    get phase() {
      return phase;
    },
    get run() {
      return run;
    },
    takeEvents() {
      const taken = queue;
      queue = [];
      return taken;
    },
    get hint() {
      if (hintElapsed === undefined || startedWith === undefined) return undefined;
      const fadeOut = (HINT_TOTAL - hintElapsed) / HINT_FADE;
      return { text: HINTS[startedWith], opacity: Math.min(1, hintElapsed / HINT_FADE, fadeOut) };
    },
    get landscape() {
      return landscape;
    },
    get startedWith() {
      return startedWith;
    },
    get highScore() {
      return highScore;
    },
    get music() {
      return toggles.music;
    },
    get sfx() {
      return toggles.sfx;
    },
    get muted() {
      return muted;
    },
    get sinking() {
      if (phase === 'title' || phase === 'running' || phase === 'held') return 0;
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
    get focused() {
      return focused;
    },
    step(keys, touch) {
      // The title: the launch idles at its start position, with no scroll. Held: nothing moves.
      if (phase === 'title' || phase === 'held') return;
      if (phase === 'running') {
        run.step(keys, touch);
        queue.push(...run.events);
        if (!recordFlashed && beats(Math.floor(run.distance))) {
          recordFlashed = true;
          queue.push({ type: 'newRecord' });
        }
        for (const event of run.events) if (event.type === 'sunk') cause = event.hazard;
        if (hintElapsed !== undefined) {
          hintElapsed += TICK;
          // Seen only once it has fully faded out.
          if (hintElapsed >= HINT_TOTAL - 1e-9) {
            hintElapsed = undefined;
            hintSeen = true;
            saved.set(STORAGE_KEYS.hintSeen, HINT_SEEN);
          }
        }
        if (run.sunk) {
          enter('sinking');
          hintElapsed = undefined;
          sinkElapsed = 0;
          // Saved now, so closing the tab during the sinking beat keeps it.
          const metres = Math.floor(run.distance);
          newRecord = beats(metres);
          if (highScore === undefined || newRecord) {
            highScore = metres;
            saved.set(STORAGE_KEYS.highScore, String(metres));
          }
        }
        return;
      }
      // Sinking and the report: the world scene stays live, but no input reaches it.
      const frozen = run.hitstopRemaining > 0;
      run.step();
      queue.push(...run.events);
      if (phase === 'sinking') {
        // The beat starts when the third hit's hitstop ends, in step with the scroll slowing.
        if (frozen) return;
        sinkElapsed += TICK;
        if (sinkElapsed < feel.sinkingBeatDuration - 1e-9) return;
        const distance = Math.floor(run.distance);
        report = {
          cause: CAUSES[cause],
          remark: REMARK,
          distance,
          rank: rankFor(distance),
          highScore: highScore ?? distance,
          newRecord,
        };
        lockout = feel.reportLockout;
        focused = 'again';
        enter('report');
        return;
      }
      lockout = countDown(lockout);
    },
    press(target) {
      if (target === 'world') {
        if (!start('touch')) resume();
        return phase === 'running';
      }
      if (target === 'music' || target === 'sfx') flip(target);
      else leaveReport(target === 'again' ? 'running' : 'title');
      return false;
    },
    key({ key, repeat, mods }) {
      if (repeat || MODIFIER_KEYS.has(key)) return false;
      // Not with a modifier: Cmd+M minimises the window.
      if (key.toLowerCase() === 'm') {
        if (mods) return false;
        muted = !muted;
        queue.push({ type: 'toggled', toggle: 'mute' });
        return true;
      }
      if (phase === 'report') return reportKey(key);
      return start('key') || resume();
    },
    hold,
    setLandscape(turned) {
      landscape = turned;
      if (landscape) hold();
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
