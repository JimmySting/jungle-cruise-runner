import { type GameObjects, type Input, Scene, TintModes } from 'phaser';
import {
  BANK_WIDTH,
  type Drag,
  ROW_HEIGHT,
  CRATE_SIZE,
  OBSTACLE_TYPES,
  type Obstacle,
  START_HULL,
  type Steer,
  TICK,
  type Run as RunState,
  type RunEvent,
  type Tuning,
} from '../../core/run';
import { NEW_RECORD } from '../../core/copy';
import type { ObstacleType } from '../../core/planner';
import { hudDistance } from '../../core/hud';
import { createSession, type Phase, type Session, type Target } from '../../core/session';
import { formatToggle } from '../../core/storage';
import { clientToView, type Point, sizeView, VIEW_WIDTH, type ViewSize } from '../../core/view';
import type { Zone } from '../../core/zones';
import fontImage from '../../assets/fonts/galmuri7/galmuri7.png?url';
import fontData from '../../assets/fonts/galmuri7/galmuri7.xml?url';
import { fadeMusic, playMusic, playSfx, setMix, stopMusic } from '../audio';
import type { AudioControls } from '../audio-toggles';
import { blendColour, PALETTE } from '../palette';
import { browserStorage } from '../storage';
import type { HoldSceneData } from './Hold';
import type { Report, ReportSceneData } from './Report';
import type { Title, TitleSceneData } from './Title';

/** Key of the one texture built from every sprite grid (ADR 0003). */
const ATLAS = 'atlas';
/** The launch's one frame in the atlas. */
const LAUNCH_FRAME = 'launch/0';
/** The snag's one frame in the atlas, drawn for the left bank; the right bank's is flipped. */
const SNAG_FRAME = 'snag/0';
/** A spent snag's hit reaction: its tip snaps off, leaving this many native px from the roots. */
const SNAG_SNAPPED_WIDTH = 30;
/** The log's one frame in the atlas, drawn level; the run's angle turns it. */
const LOG_FRAME = 'log/0';
/** Hit reaction: a spent log spins away like a propeller, this many radians per second on top of its own spin. */
const LOG_PROPELLER_SPIN = 14;
/** The rubber duck's frames in the atlas: afloat, then deflated once spent (its hit reaction). */
const DUCK_FRAME = 'duck/0';
const DUCK_SPENT_FRAME = 'duck/1';
/** The hippo's frames in the atlas: two of bubbles while submerged, then surfaced, then spent. */
const HIPPO_BUBBLE_FRAMES = ['hippo/0', 'hippo/1'];
const HIPPO_SURFACED_FRAME = 'hippo/2';
const HIPPO_SPENT_FRAME = 'hippo/3';
/** The crocodile's frames in the atlas, drawn crossing rightward: two of its tell while waiting, four of its tail swishing while crossing, then spent. */
const CROC_WAITING_FRAMES = ['croc/0', 'croc/1'];
const CROC_CROSSING_FRAMES = ['croc/2', 'croc/3', 'croc/4', 'croc/5'];
const CROC_SPENT_FRAME = 'croc/6';
/** The repair crate's bob in the atlas, the second frame a pixel lower, and how long each shows, in ms: 1 fps, as `anim float` in `art/crate.grid`. */
const CRATE_FRAMES = ['crate/0', 'crate/1'];
const CRATE_FRAME_MS = 1000;
/** The crate's glint: a sparkle on its lid's top-right corner, `CRATE_GLINT_X`, `CRATE_GLINT_Y` px into its sprite, showing for `CRATE_GLINT_MS` every `CRATE_GLINT_PERIOD_MS`. */
const CRATE_GLINT_X = 11;
const CRATE_GLINT_Y = 3;
const CRATE_GLINT_MS = 300;
const CRATE_GLINT_PERIOD_MS = 800;
/** The glint's arm length, in px, through each fifth of it: a dot growing to a five-pixel star and back. */
const CRATE_GLINT_ARMS = [0, 1, 2, 1, 0];
/** Each nuisance's frames in the atlas: the whirlpool's swirl, turning; the reeds' tips, swaying; the eddy's streaks, flowing right. */
const NUISANCE_FRAMES: Partial<Record<ObstacleType, readonly string[]>> = {
  whirlpool: ['whirlpool/0', 'whirlpool/1'],
  reeds: ['reeds/0', 'reeds/1'],
  eddy: ['eddy/0', 'eddy/1', 'eddy/2', 'eddy/3'],
};
/** How long each frame of an obstacle's loop shows, in ms: 4 fps, as `anim bubbles` in `art/hippo.grid`, `anim waiting` and `anim crossing` in `art/croc.grid` and `anim swirl` in `art/whirlpool.grid`, `anim sway` in `art/reeds.grid` and `anim flow` in `art/eddy.grid`. */
const LOOP_FRAME_MS = 250;
/** Key of the HUD's bitmap font. */
const FONT = 'galmuri7';

/** Tile size in native px; bank ticks are this far apart. */
const TILE = 16;
/** Bank tick mark size in native px, drawn against the water's edge. */
const BANK_MARK_WIDTH = 4;
const BANK_MARK_HEIGHT = 2;
/** A grey-box zone-entry bank sign: its board on the left bank and the post under it, in native px. */
const SIGN_BOARD_LEFT = 3;
const SIGN_BOARD_WIDTH = 20;
const SIGN_BOARD_HEIGHT = 10;
const SIGN_POST_WIDTH = 2;
const SIGN_POST_HEIGHT = 6;
/** Gap between the zone name, centred over the water, and either bank, in native px. */
const SIGN_TEXT_GAP = 3;
/** The zone name blinks between these two opacities, this many ms each: always see-through, so it plainly reads as something to pass through. */
const ZONE_NAME_ALPHAS = [0.75, 0.35] as const;
const ZONE_NAME_BLINK_MS = 300;
/** Gap between the zone name and its tagline under it, in native px. */
const ZONE_TAGLINE_GAP = 2;
/** Gap between the top of the view and the HUD text, in native px. */
const HUD_TOP = 1;
/** Gap between the bottom of the view and the first-run hint, in native px: inside the thumb margin below the Reach. */
const HINT_BOTTOM = 4;
/** Grey-box lifebuoy pips: diameter, gap between them and inset from the view's left edge, in native px. */
const PIP_SIZE = 6;
const PIP_GAP = 2;
const PIP_LEFT = 1;

/**
 * `?seed=N` in the page URL, read once at load: every run of the session lays
 * out the river from it. Without one each run gets a fresh seed.
 */
const SEED = ((): number | undefined => {
  const raw = new URLSearchParams(window.location.search).get('seed');
  if (raw === null || raw.trim() === '') return undefined;
  const seed = Number(raw);
  return Number.isInteger(seed) ? seed : undefined;
})();

/** Time between bob steps; each step moves the launch one native pixel. */
const BOB_MS = 250;
/**
 * On-screen climb speed, in native px/s, above which the bob holds still: a
 * pixel dropping back while the launch pushes up-screen reads as a judder.
 */
const BOB_HOLD_CLIMB = 10;
/** Key of a 1×1 white texture, generated at start, that the grey-box particles are made of. */
const PIXEL = 'pixel';
/** Screen shake on a hit: how far the camera jumps each frame, in whole native px, and for how long. */
const SHAKE_PX = 2;
const SHAKE_MS = 250;
/** How long the launch flashes white on a hit. */
const FLASH_MS = 120;
/** The grace blink: the launch is hidden every other this many ms. */
const BLINK_MS = 70;
/** Spray at a hit: how many specks. */
const SPRAY_COUNT = 6;
/** Splinters bursting off a collected crate: how many. */
const SPLINTER_COUNT = 8;
/** A popped pip: its fall, in native px/s², and how long it takes to fade out, in seconds. */
const PIP_GRAVITY = 160;
const PIP_LIFE_S = 1;
/** The heal glow on collecting a crate: how long the launch pulses and the restored pip's halo fades, and the pulse's half-period, in ms. */
const HEAL_MS = 600;
const HEAL_PULSE_MS = 100;
/** How far the restored pip's halo reaches past it, in native px. */
const HEAL_HALO_PX = 2;
/** The lean at 1 hull, in radians. */
const LEAN = 0.12;
/** Where the stack puffs come from, from the launch's centre, in native px (up is negative). */
const STACK_Y = -3;
/** The sinking beat: how far the launch tilts, in radians, and sinks down-screen, in native px, by its end. */
const SINK_TILT = 0.7;
const SINK_DEPTH = 6;
/** Bubbles while sinking: ms between them, and how far either side of the launch's centre they rise, in native px. */
const BUBBLE_MS = 60;
const BUBBLE_SPREAD = 6;

/** A lifebuoy pip popping off the HUD and falling away, in native px. */
interface PoppedPip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds left; also its alpha. */
  life: number;
}

/** The track the run plays, looping, from the start of every run. */
const RUN_MUSIC = 'run-loop';

/** Tint that leaves a sprite's colours as they are. */
const NO_TINT = 0xffffff;

/** The centre x of lifebuoy pip `i`: three 6 px pips and two 2 px gaps from x 1 end at x 23, inside the 26 px bank. */
const pipX = (i: number) => PIP_LEFT + PIP_SIZE / 2 + i * (PIP_SIZE + PIP_GAP);

/** A whole number from -`max` to `max`. */
const jitter = (max: number) => Math.floor(Math.random() * (max * 2 + 1)) - max;

/** The one-time NEW RECORD flash in the HUD: how long it shows, and how fast it blinks, in ms. */
const RECORD_FLASH_MS = 1500;
const RECORD_BLINK_MS = 150;

/** Matches on a touch screen: only there does landscape hold the run, and the hold ask for a tap. */
const COARSE_POINTER = '(pointer: coarse)';

/** Longest frame the run catches up on; longer stalls drop the rest, so the run never fast-forwards. */
const MAX_FRAME_S = 0.1;

/**
 * Pointer-downs inside an element with this attribute never start drag
 * steering, so on-page UI such as the tuning panel stays usable.
 */
export const NO_STEER_ATTRIBUTE = 'data-no-steer';

/**
 * Registry key the dev tuning panel writes the tuning to. Read at the start of
 * every run, and applied live mid-run whenever it changes.
 */
export const TUNING_KEY = 'tuning';

/** The one pointer steering: its id, where it and the launch were at touch-down, and where it is now. All client px except `launch`. */
interface Touch {
  id: number;
  launch: Point;
  from: Point;
  to: Point;
}

/** Arrows and WASD; either key of a pair steers. */
type SteerKeys = Record<
  'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'W' | 'A' | 'S' | 'D',
  Input.Keyboard.Key
>;

/**
 * The run: a grey-box river scrolling down the view, with the launch steered
 * by the keyboard or by drag steering on touch. Works in native pixels; the camera zooms by the view scale.
 */
export class Run extends Scene {
  private session!: Session;
  private view!: ViewSize;
  /** Seconds of real time not yet stepped. */
  private pending = 0;
  private river!: GameObjects.Graphics;
  /** The zone-entry bank sign's board and post, and the zone's name over the water beside it, scrolling with the river. */
  private signBoard!: GameObjects.Graphics;
  private signText!: GameObjects.BitmapText;
  /** The zone's tagline under its name: sentence case and dimmer, so it reads as the small print. */
  private signTagline!: GameObjects.BitmapText;
  /** Where the bottom of the sign is, in native px of river (comparable with the run's scroll); none while no sign is up. */
  private signAt: number | undefined;
  /** The zone whose colours the river is blending from, and the one it is blending into. */
  private zoneFrom!: Zone;
  private zoneTo!: Zone;
  /** Rocks and the HUD's hull pips, both grey-box rects drawn each frame. */
  private obstacles!: GameObjects.Graphics;
  /** Snag, hippo, crocodile, whirlpool, reeds, eddy and repair crate sprites, kept under the launch; one image per such thing on the river, reused frame to frame. */
  private spriteLayer!: GameObjects.Layer;
  private sprites: GameObjects.Image[] = [];
  /** The repair crates' glints, drawn in code over their sprites. */
  private glints!: GameObjects.Graphics;
  /** The drifting obstacles' sprites (logs, the duck), above the rocks, snags, hippos and crocodiles and below the launch. */
  private driftingLayer!: GameObjects.Layer;
  /** One sprite per drifting obstacle on the river, with the extra turn its hit reaction has spun it, in radians. */
  private drifting = new Map<Obstacle, { image: GameObjects.Image; propeller: number }>();
  private hud!: GameObjects.Graphics;
  private launch!: GameObjects.Image;
  /** Grey-box damage state drawn over the launch: the patch, then dents. */
  private damage!: GameObjects.Graphics;
  /** Spray at a hit's contact point, and the stack's grey puffs (2 hull) and black smoke (1 hull). */
  private spray!: GameObjects.Particles.ParticleEmitter;
  /** Splinters off a collected repair crate, at the launch. */
  private splinters!: GameObjects.Particles.ParticleEmitter;
  private puffs!: GameObjects.Particles.ParticleEmitter;
  private smoke!: GameObjects.Particles.ParticleEmitter;
  /** Bubbles rising off the launch through the sinking beat. */
  private bubbles!: GameObjects.Particles.ParticleEmitter;
  /** Scene-clock times the shake and the flash end at. */
  private shakeUntil = 0;
  private flashUntil = 0;
  private poppedPips: PoppedPip[] = [];
  /** Hull after the last hit or crate, so a hit at 0 hull pops no pip. */
  private lastHitHull = START_HULL;
  /** The pip a crate just popped back, and the scene-clock time its heal glow ends at. */
  private healed = { pip: -1, until: 0 };
  /** Distance in the right-bank slot of the HUD strip. */
  private distanceText!: GameObjects.BitmapText;
  /** Whole metres last shown, so the HUD and `data-distance` change only when it does. */
  private shownMetres = -1;
  /** The one-time NEW RECORD flash, centred in the HUD strip. */
  private recordText!: GameObjects.BitmapText;
  /** The first-run hint, on the bottom edge. */
  private hintText!: GameObjects.BitmapText;
  /** Scene-clock time the NEW RECORD flash ends at. */
  private recordUntil = 0;
  private keys!: SteerKeys;
  private bobbed = false;
  /** Whether the launch climbed faster than `BOB_HOLD_CLIMB` over the last frame that stepped. */
  private climbing = false;
  /** The mix last mirrored into the game container's data attributes. */
  private shownMix = '';
  /** The pointer doing drag steering, if one is down. */
  private touch: Touch | undefined;

  constructor() {
    super('Run');
  }

  /** The run being played or, from the third hit to Again, the one that sank. */
  private get run(): RunState {
    return this.session.run;
  }

  preload(): void {
    // Relative to index.html, so the same URLs work in dev, preview and on Pages.
    this.load.atlas(ATLAS, 'atlas.png', 'atlas.json');
    this.load.bitmapFont(FONT, fontImage, fontData);
  }

  create(): void {
    this.pending = 0;
    this.touch = undefined;
    this.climbing = false;
    this.shakeUntil = 0;
    this.flashUntil = 0;
    this.recordUntil = 0;
    this.poppedPips = [];
    this.lastHitHull = START_HULL;
    this.healed = { pip: -1, until: 0 };
    if (!this.textures.exists(PIXEL)) {
      this.make
        .graphics({}, false)
        .fillStyle(PALETTE.hitWhite)
        .fillRect(0, 0, 1, 1)
        .generateTexture(PIXEL, 1, 1)
        .destroy();
    }
    this.river = this.add.graphics();
    this.signBoard = this.add.graphics();
    this.signText = this.add
      .bitmapText(VIEW_WIDTH / 2, 0, FONT, '')
      .setOrigin(0.5, 1)
      .setCenterAlign()
      .setMaxWidth(VIEW_WIDTH - 2 * BANK_WIDTH - 2 * SIGN_TEXT_GAP)
      .setTint(PALETTE.hudText);
    this.signTagline = this.add
      .bitmapText(VIEW_WIDTH / 2, 0, FONT, '')
      .setOrigin(0.5, 1)
      .setCenterAlign()
      .setMaxWidth(VIEW_WIDTH - 2 * BANK_WIDTH - 2 * SIGN_TEXT_GAP)
      .setTint(PALETTE.zoneTagline);
    this.obstacles = this.add.graphics();
    this.spriteLayer = this.add.layer();
    this.glints = this.add.graphics();
    this.sprites = [];
    this.driftingLayer = this.add.layer();
    this.drifting = new Map();
    const stack = (tint: number, frequency: number, scale: number, lifespan: number) =>
      this.add.particles(0, 0, PIXEL, {
        emitting: false,
        frequency,
        lifespan,
        scale,
        tint,
        speedX: { min: -4, max: 4 },
        speedY: { min: -10, max: -2 },
        alpha: { start: 1, end: 0 },
      });
    this.puffs = stack(PALETTE.puff, 250, 2, 900);
    this.smoke = stack(PALETTE.smoke, 50, 3, 1200);
    this.launch = this.add.image(VIEW_WIDTH / 2, 0, ATLAS, LAUNCH_FRAME);
    this.puffs.startFollow(this.launch, 0, STACK_Y);
    this.smoke.startFollow(this.launch, 0, STACK_Y);
    this.damage = this.add.graphics();
    this.bubbles = this.add.particles(0, 0, PIXEL, {
      emitting: false,
      frequency: BUBBLE_MS,
      lifespan: 700,
      scale: { min: 1, max: 2 },
      tint: PALETTE.bubble,
      x: { min: -BUBBLE_SPREAD, max: BUBBLE_SPREAD },
      speedX: { min: -3, max: 3 },
      speedY: { min: -18, max: -8 },
      alpha: { start: 1, end: 0 },
    });
    this.bubbles.startFollow(this.launch);
    this.spray = this.add.particles(0, 0, PIXEL, {
      emitting: false,
      speed: { min: 10, max: 30 },
      lifespan: 350,
      tint: PALETTE.hitWhite,
      alpha: { start: 1, end: 0 },
    });
    this.splinters = this.add.particles(0, 0, PIXEL, {
      emitting: false,
      speed: { min: 15, max: 40 },
      lifespan: 300,
      tint: PALETTE.splinter,
      alpha: { start: 1, end: 0 },
    });
    this.hud = this.add.graphics();
    // Right-aligned to the view's right edge, so it grows leftward into the
    // 26 px right bank; the unit drops from 10,000 m on so it stays off the water (src/core/hud.ts).
    this.distanceText = this.add
      .bitmapText(VIEW_WIDTH, HUD_TOP, FONT, '')
      .setOrigin(1, 0)
      .setTint(PALETTE.hudText);
    // Too wide for a bank slot, so it flashes briefly at the top edge, above the Reach: the HUD's
    // one exception to staying off the water (CONTEXT.md, Game flow and HUD).
    this.recordText = this.add
      .bitmapText(VIEW_WIDTH / 2, HUD_TOP, FONT, NEW_RECORD)
      .setOrigin(0.5, 0)
      .setTint(PALETTE.focus)
      .setVisible(false);
    this.hintText = this.add
      .bitmapText(VIEW_WIDTH / 2, 0, FONT, '')
      .setOrigin(0.5, 1)
      .setTint(PALETTE.hudText)
      .setVisible(false);
    // Phaser resets these on game blur, so a key held while switching tabs doesn't stick.
    this.keys = this.input.keyboard!.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D') as SteerKeys;

    this.fit();
    this.session = createSession({
      viewHeight: this.view.viewHeight,
      tuning: this.registry.get(TUNING_KEY) as Partial<Tuning> | undefined,
      seed: SEED,
      storage: browserStorage(),
    });
    this.showZone();
    this.enter(undefined, this.session.phase);
    this.shownMix = '';
    this.showMix();
    // Landscape means a touch screen wider than tall; a desktop window never checks orientation.
    const coarse = window.matchMedia(COARSE_POINTER);
    const checkLandscape = () => {
      this.session.setLandscape(coarse.matches && window.innerWidth > window.innerHeight);
    };
    checkLandscape();
    coarse.addEventListener('change', checkLandscape);
    const holdData: HoldSceneData = {
      view: () => this.view,
      phase: () => this.session.phase,
      landscape: () => this.session.landscape,
      touch: () => coarse.matches,
    };
    this.scene.launch('Hold', holdData);
    // 'setdata' for the first write, 'changedata' for every one after.
    const onTuning = (_parent: unknown, key: string, tuning: Partial<Tuning>) => {
      if (key === TUNING_KEY) this.session.setTuning(tuning);
    };
    this.registry.events.on('setdata', onTuning);
    this.registry.events.on('changedata', onTuning);
    this.shownMetres = -1;
    this.showDistance();
    this.placeLaunch();

    // The bob is a code effect, not a drawn frame: one native pixel down, then back,
    // held still while the launch climbs (see `BOB_HOLD_CLIMB`).
    this.time.addEvent({
      delay: BOB_MS,
      loop: true,
      callback: () => {
        this.bobbed = !this.bobbed;
        this.placeLaunch();
      },
    });

    // The mobile browser bars resize the visual viewport; window resize misses some of those.
    const onResize = () => {
      this.fit();
      this.session.setViewHeight(this.view.viewHeight);
      checkLandscape();
      this.placeLaunch();
    };
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);

    // On the whole page, so a thumb in the bars steers too. Only the first pointer steers.
    const onDown = (event: PointerEvent) => {
      if (this.touch) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.target instanceof Element && event.target.closest(`[${NO_STEER_ATTRIBUTE}]`))
        return;
      // What's under the press: an overlay's button or toggle, else the river.
      // Only a press that leaves the run running steers it.
      if (!this.session.press(this.overlayTarget(event) ?? 'world')) return;
      const at = { x: event.clientX, y: event.clientY };
      const { x, y } = this.run.launch;
      this.touch = { id: event.pointerId, launch: { x, y }, from: at, to: at };
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== this.touch?.id) return;
      this.touch.to = { x: event.clientX, y: event.clientY };
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId === this.touch?.id) this.touch = undefined;
    };
    // Looking away holds the run (sinking and the other phases never hold). The drag ends too,
    // or a pointer released outside the window would leave it stuck.
    const lookAway = () => {
      this.touch = undefined;
      this.session.hold();
    };
    const onVisibility = () => {
      if (document.hidden) lookAway();
    };
    // Every discrete key goes to the session; a held key steers from the next tick.
    const onKey = (event: KeyboardEvent) => {
      const mods = event.metaKey || event.ctrlKey || event.altKey;
      const handled = this.session.key({ key: event.key, repeat: event.repeat, mods });
      // Tab moves focus on the report, never out of the page. No other default is stopped, so F5 still reloads.
      if (handled && event.key === 'Tab') event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', lookAway);
    document.addEventListener('visibilitychange', onVisibility);

    this.events.once('shutdown', () => {
      stopMusic();
      this.scene.stop('Report');
      this.scene.stop('Title');
      this.scene.stop('Hold');
      coarse.removeEventListener('change', checkLandscape);
      this.registry.events.off('setdata', onTuning);
      this.registry.events.off('changedata', onTuning);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', lookAway);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onKey);
    });
  }

  update(_time: number, delta: number): void {
    this.pending += Math.min(delta / 1000, MAX_FRAME_S);
    const steer = this.readSteer();
    const drag = this.readDrag();
    const startY = this.run.launch.y;
    let steps = 0;
    while (this.pending >= TICK) {
      this.session.step(steer, drag);
      this.pending -= TICK;
      steps++;
    }
    if (steps > 0) this.climbing = (this.run.launch.y - startY) / (steps * TICK) > BOB_HOLD_CLIMB;
    // Every step's events and every command's since the last frame, in order.
    for (const event of this.session.takeEvents()) {
      // Every hit sounds, the third included.
      if (event.type === 'hit') {
        this.showHit(event);
        playSfx('hit');
      } else if (event.type === 'collect') this.showCollect(event);
      else if (event.type === 'bump') playSfx('bump');
      else if (event.type === 'zoneEntry') this.enterZone(event.zone);
      else if (event.type === 'newRecord') this.recordUntil = this.time.now + RECORD_FLASH_MS;
      else if (event.type === 'phase') this.enter(event.from, event.to);
      else if (event.type === 'toggled') {
        // The mix first, so the blip is heard only once the SFX are on.
        this.showMix();
        if (event.toggle !== 'mute') playSfx('blip');
      }
    }
    if (this.session.phase === 'sinking') fadeMusic(1 - this.session.sinking);
    this.showMix();
    this.movePoppedPips(Math.min(delta / 1000, MAX_FRAME_S));
    this.shake();
    this.drawRiver();
    this.drawSign();
    this.drawObstacles();
    this.drawDrifting(Math.min(delta / 1000, MAX_FRAME_S));
    this.placeLaunch();
    this.showDistance();
    this.drawHull();
    this.showHud();
  }

  /**
   * Shows a phase change (`from` is nothing at boot): mirrors the phase into
   * `data-phase` on the game container (a stable hook for the smoke test, in
   * every build), opens the title or the incident report over the river, and
   * tidies up after a new run. The run loop plays from the top through each
   * run (not on resume) and is silent on the report; `update` fades it over the sinking beat.
   */
  private enter(from: Phase | undefined, phase: Phase): void {
    if (from === 'report') {
      this.startedNewRun();
      playSfx('blip');
    }
    this.game.canvas.parentElement?.setAttribute('data-phase', phase);
    this.bubbles.emitting = phase === 'sinking';
    // A hold never restarts the music: it plays on through a focus loss, and the page's own
    // suspend pauses it while hidden.
    if (phase === 'running' && from !== 'held') playMusic(RUN_MUSIC);
    // A thumb down when landscape held the run steers no more; the next tap resumes and steers.
    // Unless a resume already followed it, whose touch-down steers.
    if (phase === 'held' && this.session.phase === 'held') this.touch = undefined;
    if (phase === 'title') {
      const data: TitleSceneData = {
        highScore: this.session.highScore,
        view: () => this.view,
        isOnTitle: () => this.session.phase === 'title',
        audio: this.audioControls(),
      };
      this.scene.launch('Title', data);
    }
    if (phase === 'report') {
      stopMusic();
      const data: ReportSceneData = {
        report: this.session.report!,
        view: () => this.view,
        lockoutRemaining: () => this.session.lockoutRemaining,
        focused: () => this.session.focused,
        audio: this.audioControls(),
      };
      this.scene.launch('Report', data);
    }
  }

  /** The toggles and mute as the title and the report read them. */
  private audioControls(): AudioControls {
    return {
      music: () => this.session.music,
      sfx: () => this.session.sfx,
      muted: () => this.session.muted,
    };
  }

  /** What the open overlay has under a pointer event, if anything. */
  private overlayTarget({ clientX, clientY }: PointerEvent): Target | undefined {
    for (const key of ['Report', 'Title'] as const) {
      if (this.scene.isActive(key))
        return (this.scene.get(key) as Report | Title).targetAt(clientX, clientY);
    }
    return undefined;
  }

  /**
   * Sets the audio engine to the session's toggles and mute, and mirrors them
   * into `data-music`, `data-sfx` and `data-muted` on the game container, a
   * stable hook for the smoke test.
   */
  private showMix(): void {
    const { music, sfx, muted } = this.session;
    setMix({ music, sfx, muted });
    const shown = `${music}${sfx}${muted}`;
    if (shown === this.shownMix) return;
    this.shownMix = shown;
    const container = this.game.canvas.parentElement;
    container?.setAttribute('data-music', formatToggle(music));
    container?.setAttribute('data-sfx', formatToggle(sfx));
    container?.setAttribute('data-muted', String(muted));
  }

  /** Again or Title: the report goes, and the new run starts with none of the last one's looks. */
  private startedNewRun(): void {
    this.scene.stop('Report');
    this.touch = undefined;
    this.poppedPips = [];
    this.lastHitHull = START_HULL;
    this.healed = { pip: -1, until: 0 };
    this.shakeUntil = 0;
    this.flashUntil = 0;
    this.recordUntil = 0;
    this.pending = 0;
    this.bubbles.killAll();
    this.puffs.killAll();
    this.smoke.killAll();
    this.showZone();
    this.showDistance();
    this.placeLaunch();
  }

  /** Shows the run's zone at once, with no blend and no sign: at the start, and for a new run. */
  private showZone(): void {
    this.zoneFrom = this.zoneTo = this.run.zone;
    this.signAt = undefined;
  }

  /**
   * A zone entry: the colours start blending from the zone shown into
   * `zone`, and its bank sign goes up at the boundary, which has just reached
   * the spawn line (`ROW_HEIGHT` above the view's top edge), out of sight until the river brings it down.
   */
  private enterZone(zone: Zone): void {
    this.zoneFrom = this.zoneTo;
    this.zoneTo = zone;
    this.signAt = this.run.scroll + this.view.viewHeight + ROW_HEIGHT;
    this.signText.setText(zone.name.toUpperCase());
    this.signTagline.setText(zone.tagline);
  }

  /** The zone-entry bank sign and the zone's name and tagline, blinking, where the river has brought them, until fully below the view. */
  private drawSign(): void {
    const g = this.signBoard.clear();
    // Up from the view's bottom edge.
    const bottom = Math.round((this.signAt ?? -Infinity) - this.run.scroll);
    const taglineTop = this.signTagline.height + ZONE_TAGLINE_GAP;
    if (bottom + taglineTop + this.signText.height < 0) {
      this.signAt = undefined;
      this.signText.setVisible(false);
      this.signTagline.setVisible(false);
      return;
    }
    const y = this.view.viewHeight - bottom;
    g.fillStyle(PALETTE.signPost).fillRect(
      SIGN_BOARD_LEFT + (SIGN_BOARD_WIDTH - SIGN_POST_WIDTH) / 2,
      y - SIGN_POST_HEIGHT,
      SIGN_POST_WIDTH,
      SIGN_POST_HEIGHT,
    );
    g.fillStyle(PALETTE.signBoard).fillRect(
      SIGN_BOARD_LEFT,
      y - SIGN_POST_HEIGHT - SIGN_BOARD_HEIGHT,
      SIGN_BOARD_WIDTH,
      SIGN_BOARD_HEIGHT,
    );
    const blink = Math.floor(this.time.now / ZONE_NAME_BLINK_MS) % ZONE_NAME_ALPHAS.length;
    this.signText
      .setY(y - taglineTop)
      .setAlpha(ZONE_NAME_ALPHAS[blink])
      .setVisible(true);
    this.signTagline.setY(y).setAlpha(ZONE_NAME_ALPHAS[blink]).setVisible(true);
  }

  /** The Slap's looks for one hit: shake, flash, spray at the contact and the lost pip popping off. */
  private showHit({ at, hull }: Extract<RunEvent, { type: 'hit' }>): void {
    const now = this.time.now;
    this.shakeUntil = now + SHAKE_MS;
    this.flashUntil = now + FLASH_MS;
    this.spray.explode(SPRAY_COUNT, at.x, this.view.viewHeight - at.y);
    if (hull < this.lastHitHull) {
      this.poppedPips.push({
        x: pipX(hull),
        y: HUD_TOP + PIP_SIZE / 2,
        vx: 10 + Math.random() * 20,
        vy: -50,
        life: PIP_LIFE_S,
      });
    }
    this.lastHitHull = hull;
  }

  /** A crate collected: a splinter burst at the launch, the launch pulsing with the heal glow, and the lost pip popping back onto the HUD in a fading halo. The damage state steps back by itself, drawn from hull. */
  private showCollect({ hull }: Extract<RunEvent, { type: 'collect' }>): void {
    const { x, y } = this.run.launch;
    this.splinters.explode(SPLINTER_COUNT, x, this.view.viewHeight - y);
    if (hull > this.lastHitHull) {
      this.healed = { pip: hull - 1, until: this.time.now + HEAL_MS };
    }
    this.lastHitHull = hull;
  }

  private movePoppedPips(dt: number): void {
    for (const pip of this.poppedPips) {
      pip.x += pip.vx * dt;
      pip.y += pip.vy * dt;
      pip.vy += PIP_GRAVITY * dt;
      pip.life -= dt;
    }
    this.poppedPips = this.poppedPips.filter(({ life }) => life > 0);
  }

  /** Jumps the camera by whole native pixels while a shake lasts, then puts it back. */
  private shake(): void {
    const shaking = this.time.now < this.shakeUntil;
    this.cameras.main.setScroll(shaking ? jitter(SHAKE_PX) : 0, shaking ? jitter(SHAKE_PX) : 0);
  }

  private readSteer(): Steer {
    const k = this.keys;
    const held = (a: Input.Keyboard.Key, b: Input.Keyboard.Key) => (a.isDown || b.isDown ? 1 : 0);
    return {
      x: held(k.RIGHT, k.D) - held(k.LEFT, k.A),
      y: held(k.UP, k.W) - held(k.DOWN, k.S),
    };
  }

  /** The drag in the core's terms, or nothing while no thumb is down. */
  private readDrag(): Drag | undefined {
    const touch = this.touch;
    if (!touch) return undefined;
    // Converted each frame, so a resize mid-drag keeps from and to in the same frame.
    const devicePixelRatio = window.devicePixelRatio || 1;
    return {
      launch: touch.launch,
      from: clientToView(touch.from, this.view, devicePixelRatio),
      to: clientToView(touch.to, this.view, devicePixelRatio),
    };
  }

  /**
   * Sizes the canvas to the viewport: backing store in device pixels, CSS size
   * divided by DPR so one canvas pixel is one device pixel, bars around it.
   */
  private fit(): void {
    const devicePixelRatio = window.devicePixelRatio || 1;
    this.view = sizeView({
      width: window.innerWidth,
      height: window.innerHeight,
      devicePixelRatio,
    });
    const { scale, viewWidth, viewHeight, barWidth, barHeight } = this.view;
    const width = viewWidth * scale;
    const height = viewHeight * scale;

    // Scale.NONE sets the canvas CSS size to game size × zoom, but only setZoom
    // always writes it: resize skips it when zoom is 1 (DPR 1), which would leave
    // the CSS size from before. So resize first, then setZoom.
    this.scale.resize(width, height);
    this.scale.setZoom(1 / devicePixelRatio);
    const { style } = this.scale.canvas;
    style.position = 'absolute';
    style.left = `${barWidth / devicePixelRatio}px`;
    style.top = `${barHeight / devicePixelRatio}px`;
    // setZoom read the canvas bounds before it moved; pointer input maps through
    // them, so without this the first press after a fit lands off by the bars.
    this.scale.updateBounds();

    this.cameras.main.setSize(width, height).setOrigin(0, 0).setZoom(scale).setScroll(0, 0);
  }

  /**
   * Draws the launch at whole native pixels (the core keeps floats, no
   * interpolation), with its hit flash, grace blink and damage state.
   */
  private placeLaunch(): void {
    const { x, y } = this.run.launch;
    const { hull, graceRemaining } = this.run;
    const now = this.time.now;
    // The sinking beat: tilting over and going down, fading out under the water.
    const sinking = this.session.sinking;
    const lean = (hull <= 1 ? LEAN : 0) + SINK_TILT * sinking;
    const visible = !(graceRemaining > 0 && Math.floor(now / BLINK_MS) % 2 === 1);
    const bob = this.bobbed && !this.climbing && sinking === 0 ? 1 : 0;
    this.launch
      .setPosition(
        Math.round(x),
        this.view.viewHeight - Math.round(y) + bob + Math.round(SINK_DEPTH * sinking),
      )
      .setRotation(lean)
      .setAlpha(1 - sinking)
      .setVisible(visible);
    const healing = now < this.healed.until && Math.floor(now / HEAL_PULSE_MS) % 2 === 0;
    if (now < this.flashUntil) this.launch.setTint(PALETTE.hitWhite).setTintMode(TintModes.FILL);
    // Added, not filled, so the launch glows lime rather than turning into a lime silhouette.
    else if (healing) this.launch.setTint(PALETTE.heal).setTintMode(TintModes.ADD);
    else this.launch.setTint(NO_TINT).setTintMode(TintModes.MULTIPLY);

    // Damage state (GLOSSARY.md), grey-box: a patch at 2 hull, dents and the lean at 1.
    const g = this.damage.clear().setPosition(this.launch.x, this.launch.y).setRotation(lean);
    g.setVisible(visible).setAlpha(1 - sinking);
    if (hull <= 2) {
      g.fillStyle(PALETTE.patch).fillRect(1, 5, 3, 3);
      g.fillStyle(PALETTE.patchSeam).fillRect(1, 6, 3, 1);
    }
    if (hull <= 1) {
      g.fillStyle(PALETTE.dent).fillRect(-6, 2, 2, 3).fillRect(-5, -6, 1, 2);
    }
    this.puffs.emitting = hull === 2;
    // The stack goes out as the launch goes under.
    this.smoke.emitting = hull <= 1 && sinking < 0.5;
  }

  /** Hides the HUD on the title, blinks the NEW RECORD flash while it lasts, and fades the first-run hint. */
  private showHud(): void {
    const inRun = this.session.phase !== 'title';
    this.hud.setVisible(inRun);
    this.distanceText.setVisible(inRun);
    const now = this.time.now;
    this.recordText.setVisible(
      now < this.recordUntil && Math.floor(now / RECORD_BLINK_MS) % 2 === 0,
    );
    const { hint } = this.session;
    this.hintText.setVisible(hint !== undefined);
    if (hint !== undefined) {
      this.hintText
        .setText(hint.text)
        .setY(this.view.viewHeight - HINT_BOTTOM)
        .setAlpha(hint.opacity);
    }
  }

  /**
   * Shows the distance as whole metres ("1240m", "12400" from 10,000 m on) in the HUD and mirrors it into
   * `data-distance` on the game container, a stable hook for the smoke test.
   */
  private showDistance(): void {
    const metres = Math.floor(this.run.distance);
    if (metres === this.shownMetres) return;
    this.shownMetres = metres;
    this.distanceText.setText(hudDistance(metres));
    this.game.canvas.parentElement?.setAttribute('data-distance', String(metres));
  }

  /**
   * Obstacles at whole native pixels. Rocks are grey-box rects, spent ones
   * darker with a crack across; snags are sprites, spent ones darker with
   * their tip snapped off; hippos are sprites, bubbles while submerged and
   * sunk back to the eyes once spent; crocodiles are sprites facing the way
   * they cross, eyes and ripple while waiting and dived once spent;
   * whirlpools are sprites, a turning swirl; reeds are sprites, swaying;
   * eddies are sprites, flowing the way they shove. Drifting types are `drawDrifting`'.
   */
  private drawObstacles(): void {
    const { viewHeight } = this.view;
    const g = this.obstacles.clear();
    let sprites = 0;
    for (const { type, x, y, width, height, angle, spent, submerged, crossing } of this.run
      .obstacles) {
      if (OBSTACLE_TYPES[type].drift) continue;
      const left = Math.round(x - width / 2);
      const top = viewHeight - Math.round(y + height / 2);
      if (type === 'snag') {
        this.drawSnag(this.sprite(sprites++, SNAG_FRAME, left, top), x > VIEW_WIDTH / 2, spent);
        continue;
      }
      if (type === 'hippo') {
        const bubbles = this.loopFrame(HIPPO_BUBBLE_FRAMES);
        const frame = spent ? HIPPO_SPENT_FRAME : submerged ? bubbles : HIPPO_SURFACED_FRAME;
        this.sprite(sprites++, frame, left, top);
        continue;
      }
      const nuisance = NUISANCE_FRAMES[type];
      if (nuisance) {
        // An eddy turned half round shoves left; flipped, its sprite flows that way.
        this.sprite(sprites++, this.loopFrame(nuisance), left, top).setFlipX(angle !== 0);
        continue;
      }
      if (type === 'croc') {
        const loop = this.loopFrame(crossing ? CROC_CROSSING_FRAMES : CROC_WAITING_FRAMES);
        const frame = spent ? CROC_SPENT_FRAME : loop;
        // Turned half round faces left; the sprite is symmetric top to bottom, so a flip draws it.
        this.sprite(sprites++, frame, left, top).setFlipX(angle !== 0);
        continue;
      }
      g.fillStyle(spent ? PALETTE.spentRock : PALETTE.rock);
      g.fillRect(left, top, width, height);
      if (spent) {
        // A one-pixel diagonal, drawn as pixels so it stays crisp.
        g.fillStyle(PALETTE.rockCrack);
        for (let i = 3; i < width - 3; i++) g.fillRect(left + i, top + i, 1, 1);
      }
    }
    // Crates on top of the static obstacles they drift past, each glinting: its signature, never on an obstacle.
    const now = this.time.now;
    const bob = Math.floor(now / CRATE_FRAME_MS) % CRATE_FRAMES.length;
    const glint = now % CRATE_GLINT_PERIOD_MS;
    const glints = this.glints.clear().fillStyle(PALETTE.crateGlint);
    for (const { x, y } of this.run.crates) {
      const left = Math.round(x - CRATE_SIZE / 2);
      const top = viewHeight - Math.round(y + CRATE_SIZE / 2);
      this.sprite(sprites++, CRATE_FRAMES[bob]!, left, top);
      if (glint >= CRATE_GLINT_MS) continue;
      // The frame's index is how far it has bobbed down.
      const gx = left + CRATE_GLINT_X;
      const gy = top + bob + CRATE_GLINT_Y;
      const arm = CRATE_GLINT_ARMS[Math.floor((glint / CRATE_GLINT_MS) * CRATE_GLINT_ARMS.length)]!;
      glints.fillRect(gx - arm, gy, 2 * arm + 1, 1).fillRect(gx, gy - arm, 1, 2 * arm + 1);
    }
    for (const image of this.sprites.slice(sprites)) image.setVisible(false);
  }

  /** The frame of an obstacle's 4 fps loop showing now. */
  private loopFrame(frames: readonly string[]): string {
    return frames[Math.floor(this.time.now / LOOP_FRAME_MS) % frames.length]!;
  }

  /** The `index`th sprite on the river, showing atlas `frame` with its top-left corner at (`left`, `top`) in native px, unflipped, untinted and uncropped. */
  private sprite(index: number, frame: string, left: number, top: number): GameObjects.Image {
    let image = this.sprites[index];
    if (!image) {
      image = this.add.image(0, 0, ATLAS, frame).setOrigin(0, 0);
      this.spriteLayer.add(image);
      this.sprites.push(image);
    }
    return image
      .setFrame(frame)
      .setPosition(left, top)
      .setFlipX(false)
      .clearTint()
      .setCrop()
      .setVisible(true);
  }

  /** A snag in `image`, drawn for its bank; a spent one darker with its tip snapped off. */
  private drawSnag(image: GameObjects.Image, rightBank: boolean, spent: boolean): void {
    image.setFlipX(rightBank);
    // Phaser measures a crop on the flipped image, so the roots are at the right on the right bank.
    const roots = rightBank ? image.width - SNAG_SNAPPED_WIDTH : 0;
    if (spent) image.setTint(PALETTE.spentRock).setCrop(roots, 0, SNAG_SNAPPED_WIDTH, image.height);
  }

  /**
   * The drifting obstacles at the run's positions and angles. A spent log is
   * turned further by its hit reaction, a propeller spin; a spent duck shows
   * deflated. Both purely visual. `seconds` is the frame's real time, so the
   * spin carries on through the sinking beat and hitstop alike.
   */
  private drawDrifting(seconds: number): void {
    const { viewHeight } = this.view;
    const onRiver = new Set<Obstacle>();
    for (const obstacle of this.run.obstacles) {
      const { type, spent } = obstacle;
      if (!OBSTACLE_TYPES[type].drift) continue;
      onRiver.add(obstacle);
      const frame = type === 'duck' ? (spent ? DUCK_SPENT_FRAME : DUCK_FRAME) : LOG_FRAME;
      let sprite = this.drifting.get(obstacle);
      if (!sprite) {
        sprite = { image: this.add.image(0, 0, ATLAS, frame), propeller: 0 };
        this.driftingLayer.add(sprite.image);
        this.drifting.set(obstacle, sprite);
      }
      if (spent && type === 'log') sprite.propeller += LOG_PROPELLER_SPIN * seconds;
      sprite.image
        .setFrame(frame)
        .setPosition(Math.round(obstacle.x), viewHeight - Math.round(obstacle.y))
        .setRotation(obstacle.angle + sprite.propeller);
    }
    // Drifting obstacles gone below the view, or from a run that ended.
    for (const [obstacle, { image }] of this.drifting) {
      if (onRiver.has(obstacle)) continue;
      image.destroy();
      this.drifting.delete(obstacle);
    }
  }

  /** One lifebuoy pip per point of hull, in the left-bank slot of the HUD strip, lost ones dark. */
  private drawHull(): void {
    const g = this.hud.clear();
    const radius = PIP_SIZE / 2;
    // The restored pip's heal glow, from 1 down to 0.
    const glow = Math.max(0, this.healed.until - this.time.now) / HEAL_MS;
    for (let i = 0; i < START_HULL; i++) {
      const healing = i === this.healed.pip && glow > 0;
      if (healing) {
        g.fillStyle(PALETTE.heal, glow);
        g.fillCircle(pipX(i), HUD_TOP + radius, radius + HEAL_HALO_PX);
      }
      g.fillStyle(i < this.run.hull ? PALETTE.hullPip : PALETTE.hullPipLost);
      // A pixel bigger for the first half of the glow: the pop.
      g.fillCircle(pipX(i), HUD_TOP + radius, healing && glow > 0.5 ? radius + 1 : radius);
    }
    for (const { x, y, life } of this.poppedPips) {
      g.fillStyle(PALETTE.hullPip, life / PIP_LIFE_S);
      g.fillCircle(Math.round(x), Math.round(y), radius);
    }
  }

  private drawRiver(): void {
    const { viewHeight } = this.view;
    const rightBank = VIEW_WIDTH - BANK_WIDTH;
    const g = this.river.clear();
    // Flat grey-box colours from the zone's palette subset, blending in from the last zone's.
    const share = this.run.zoneBlend;
    const colour = (key: 'water' | 'bank' | 'bankTick') =>
      blendColour(this.zoneFrom[key], this.zoneTo[key], share);

    g.fillStyle(colour('water'));
    g.fillRect(BANK_WIDTH, 0, rightBank - BANK_WIDTH, viewHeight);
    g.fillStyle(colour('bank'));
    g.fillRect(0, 0, BANK_WIDTH, viewHeight);
    g.fillRect(rightBank, 0, BANK_WIDTH, viewHeight);

    // Ticks ride the river down-screen, snapped to whole native pixels and
    // anchored to the bottom, so a resize adds or removes river at the top.
    const offset = (viewHeight + Math.round(this.run.scroll)) % TILE;
    g.fillStyle(colour('bankTick'));
    for (let y = offset - TILE; y < viewHeight; y += TILE) {
      g.fillRect(BANK_WIDTH - BANK_MARK_WIDTH, y, BANK_MARK_WIDTH, BANK_MARK_HEIGHT);
      g.fillRect(rightBank, y, BANK_MARK_WIDTH, BANK_MARK_HEIGHT);
    }
  }
}
