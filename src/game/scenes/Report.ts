import { type GameObjects, Scene } from 'phaser';
import {
  AGAIN,
  FORM_HEADER,
  FORM_NUMBER,
  FORM_REVISION,
  LABELS,
  NEW_RECORD,
  STAMP,
  TITLE,
} from '../../core/copy';
import type { Report as ReportData } from '../../core/session';
import { VIEW_WIDTH, type ViewSize } from '../../core/view';
import { playSfx } from '../audio';
import {
  addAudioToggles,
  type AudioControls,
  type AudioToggles,
  TOGGLE_HEIGHT,
} from '../audio-toggles';
import { PALETTE } from '../palette';

/** Key of the bitmap font the Run scene loads. */
const FONT = 'galmuri7';

/** The paper: its size and the gap to the view's left edge, in native px. */
const PAPER_WIDTH = 148;
const PAPER_HEIGHT = 188;
const PAPER_LEFT = (VIEW_WIDTH - PAPER_WIDTH) / 2;
/** The dog-eared corner: how far the fold cuts into the top-right corner along each edge, in native px. */
const FOLD = 10;
/** How far the paper's shadow falls down and right of it, in native px. */
const SHADOW = 2;
/** Inner margin of the paper, in native px. */
const MARGIN = 8;
/** Native px from one line of the bitmap font to the next. */
const LINE = 9;
/** Rows down the paper, in native px from its top: the rules, then each field's label (its value is a line below). */
const HEADER_RULE_Y = 29;
const CAUSE_Y = 34;
const DISTANCE_Y = 64;
const HIGH_SCORE_Y = 84;
const RANK_Y = 104;
const REMARK_RULE_Y = 126;
const REMARK_Y = 130;
/** The foot row's centre, where the form number and revision sit in the corners. */
const FOOT_Y = PAPER_HEIGHT - MARGIN - 3;
/** The two buttons, in native px: Again left of centre, Title right, just above the foot row. */
const BUTTON_WIDTH = 56;
const BUTTON_HEIGHT = 15;
const BUTTON_GAP = 8;
/** Clear paper between the buttons' foot and the foot row's centre, in native px. */
const BUTTON_FOOT_GAP = 10;
const BUTTON_Y = FOOT_Y - BUTTON_FOOT_GAP - BUTTON_HEIGHT;
/** The Music and SFX toggles' row, by its centre: just under the paper, riding up with it. */
const TOGGLES_Y = PAPER_HEIGHT + SHADOW + 4 + TOGGLE_HEIGHT / 2;
/** A rubber stamp, set in from the paper's right margin. */
interface StampSpec {
  readonly words: string;
  /** Its box's width, in native px. */
  readonly width: number;
  /** Where its centre lands, in native px from the paper's top. */
  readonly y: number;
  /** Its tilt as it lands, in degrees. */
  readonly angle: number;
}
/** Every stamp's box height, and how far its right edge sits inside the paper's margin, in native px. */
const STAMP_HEIGHT = 17;
const STAMP_INSET = 2;
/** Across the rank. */
const SUNK_STAMP: StampSpec = { words: STAMP, width: 46, y: RANK_Y + 2, angle: -12 };
/** Beside the high score it set. */
const RECORD_STAMP: StampSpec = { words: NEW_RECORD, width: 54, y: HIGH_SCORE_Y - 2, angle: 8 };
/** How long the paper takes to slide up, and each stamp to slam down, in ms. */
const SLIDE_MS = 320;
const SLAM_MS = 140;
/** How big a stamp starts before it slams down. */
const STAMP_START_SCALE = 3;

/** Names of the Again and Title buttons, for the smoke test (e2e/boot.spec.ts) to find them. */
export const AGAIN_NAME = 'again';
export const TITLE_NAME = 'title';

/** What the Run scene hands the report when it launches it. */
export interface ReportSceneData {
  readonly report: ReportData;
  /** The view as the Run scene last sized it. */
  readonly view: () => ViewSize;
  /** Seconds of input lockout left. */
  readonly lockoutRemaining: () => number;
  /** Asks for Again; the Run scene stops this scene if it starts a new run. */
  readonly again: () => void;
  /** Asks for Title; the Run scene stops this scene if it goes. */
  readonly title: () => void;
  /** The Music and SFX toggles and mute; the session ignores the toggles through the lockout. */
  readonly audio: AudioControls;
}

/** One of the report's actions: its button and what it asks for. */
interface Action {
  readonly button: GameObjects.Container;
  readonly ring: GameObjects.Rectangle;
  /** Asks the Run scene for this action. */
  readonly ask: () => void;
}

/**
 * The incident report: an overlay on the live world scene. The paper slides
 * up, then the stamps slam down. Again is focused from the start; Left/Right
 * or Tab moves focus to Title and back, Space or Enter asks for the focused
 * one, Esc asks for Title, and a tap asks for the one tapped. Under the paper,
 * a tap flips the Music or SFX toggle. The Run scene's session ignores the
 * asks and the toggles through the input lockout, and focus holds still too.
 */
export class Report extends Scene {
  private handoff!: ReportSceneData;
  private paper!: GameObjects.Container;
  private actions: Action[] = [];
  private toggles!: AudioToggles;
  /** Which of `actions` is focused. */
  private focused = 0;
  /** How far up the paper has slid, 0 (below the view) to 1 (centred). */
  private slide = 0;

  constructor() {
    super('Report');
  }

  init(data: ReportSceneData): void {
    this.handoff = data;
    this.slide = 0;
    this.focused = 0;
  }

  create(): void {
    const { report } = this.handoff;
    const ink = PALETTE.reportInk;
    const text = (x: number, y: number, words: string, colour: number = ink) =>
      this.add.bitmapText(x, y, FONT, words).setTint(colour);
    const rule = (y: number) =>
      this.add.rectangle(MARGIN, y, PAPER_WIDTH - MARGIN * 2, 1, PALETTE.reportRule).setOrigin(0);
    const wrapped = (y: number, words: string) =>
      text(MARGIN, y, words).setMaxWidth(PAPER_WIDTH - MARGIN * 2);
    /** A field's label, and its value a line below. */
    const field = (y: number, label: string, value: GameObjects.BitmapText) => [
      text(MARGIN, y, label, PALETTE.reportRule),
      value,
    ];

    const header = text(PAPER_WIDTH / 2, MARGIN, FORM_HEADER)
      .setCenterAlign()
      .setOrigin(0.5, 0);
    // Distances always with their unit (GLOSSARY.md: Distance).
    const fields = [
      ...field(CAUSE_Y, LABELS.cause, wrapped(CAUSE_Y + LINE, report.cause)),
      ...field(DISTANCE_Y, LABELS.distance, text(MARGIN, DISTANCE_Y + LINE, `${report.distance}m`)),
      ...field(
        HIGH_SCORE_Y,
        LABELS.highScore,
        text(MARGIN, HIGH_SCORE_Y + LINE, `${report.highScore}m`),
      ),
      ...field(RANK_Y, LABELS.rank, wrapped(RANK_Y + LINE, report.rank)),
    ];
    const remark = wrapped(REMARK_Y, report.remark);

    const buttonY = BUTTON_Y + BUTTON_HEIGHT / 2;
    const offset = (BUTTON_WIDTH + BUTTON_GAP) / 2;
    this.actions = [
      this.action(PAPER_WIDTH / 2 - offset, buttonY, AGAIN, AGAIN_NAME, () => this.handoff.again()),
      this.action(PAPER_WIDTH / 2 + offset, buttonY, TITLE, TITLE_NAME, () => this.handoff.title()),
    ];

    const stamps = [SUNK_STAMP, ...(report.newRecord ? [RECORD_STAMP] : [])].map((spec) =>
      this.stamp(spec),
    );

    // Form number and revision, small in the two foot corners.
    const formNumber = text(MARGIN, FOOT_Y, FORM_NUMBER, PALETTE.reportRule).setOrigin(0, 0.5);
    const formRevision = text(
      PAPER_WIDTH - MARGIN,
      FOOT_Y,
      FORM_REVISION,
      PALETTE.reportRule,
    ).setOrigin(1, 0.5);

    this.toggles = addAudioToggles(this, this.handoff.audio);
    this.toggles.row.setPosition(PAPER_WIDTH / 2, TOGGLES_Y);

    this.paper = this.add.container(PAPER_LEFT, 0, [
      this.drawSheet(),
      header,
      rule(HEADER_RULE_Y),
      ...fields,
      rule(REMARK_RULE_Y),
      remark,
      formNumber,
      formRevision,
      ...this.actions.map(({ button }) => button),
      ...stamps,
      this.toggles.row,
    ]);

    // Slides up, then the stamps slam down one after another: rect slam tweens.
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: SLIDE_MS,
      ease: 'Cubic.easeOut',
      onUpdate: (tween) => (this.slide = tween.getValue() ?? 0),
      onComplete: () => {
        this.slide = 1;
        stamps.forEach((stamp, i) => {
          this.tweens.add({
            targets: stamp,
            scale: 1,
            alpha: 1,
            delay: i * SLAM_MS * 2,
            duration: SLAM_MS,
            ease: 'Quad.easeIn',
            onStart: () => stamp.setVisible(true),
            // As it lands.
            onComplete: () => playSfx('stamp'),
          });
        });
      },
    });

    const keyboard = this.input.keyboard!;
    // A key held through the lockout repeats; only a fresh press counts.
    const fresh = (use: () => void) => (event: KeyboardEvent) => {
      if (!event.repeat) use();
    };
    const activate = fresh(() => this.actions[this.focused]!.ask());
    const moveFocus = fresh(() => {
      // Focus holds still through the lockout, like every other input here.
      if (this.handoff.lockoutRemaining() > 0) return;
      this.focused = (this.focused + 1) % this.actions.length;
    });
    keyboard.on('keydown-SPACE', activate);
    keyboard.on('keydown-ENTER', activate);
    keyboard.on('keydown-LEFT', moveFocus);
    keyboard.on('keydown-RIGHT', moveFocus);
    keyboard.on('keydown-TAB', moveFocus);
    keyboard.on(
      'keydown-ESC',
      fresh(() => this.handoff.title()),
    );
    // Tab moves focus between the two actions, never out of the page.
    keyboard.addCapture('TAB');
    this.events.once('shutdown', () => keyboard.removeCapture('TAB'));

    this.fit();
  }

  /** A button centred at (x, y) on the paper, with a focus ring round it, that calls `ask` when tapped. */
  private action(x: number, y: number, words: string, name: string, ask: () => void): Action {
    const ring = this.add
      .rectangle(0, 0, BUTTON_WIDTH + 4, BUTTON_HEIGHT + 4)
      .setStrokeStyle(1, PALETTE.focus);
    const face = this.add
      .rectangle(0, 0, BUTTON_WIDTH, BUTTON_HEIGHT, PALETTE.reportInk)
      .setName(name)
      .setInteractive({ useHandCursor: true });
    const label = this.add
      .bitmapText(0, 0, FONT, words)
      .setTint(PALETTE.reportPaper)
      .setOrigin(0.5);
    // On release, so the press can't start drag steering in the new run.
    face.on('pointerup', ask);
    return { button: this.add.container(x, y, [ring, face, label]), ring, ask };
  }

  /** A rubber stamp, hidden and oversized until it slams down. */
  private stamp({ words, width, y, angle }: StampSpec): GameObjects.Container {
    const x = PAPER_WIDTH - MARGIN - STAMP_INSET - width / 2;
    return this.add
      .container(x, y, [
        this.add.rectangle(0, 0, width, STAMP_HEIGHT).setStrokeStyle(2, PALETTE.stamp),
        this.add.bitmapText(0, 0, FONT, words).setTint(PALETTE.stamp).setOrigin(0.5),
      ])
      .setVisible(false)
      .setAngle(angle)
      .setScale(STAMP_START_SCALE)
      .setAlpha(0);
  }

  /**
   * The sheet itself, in the paper's own coordinates: a drop shadow, a one-pixel
   * outline and the dog-eared top-right corner folded over. Built from one-pixel
   * rows so the fold's diagonal stays crisp at any scale.
   */
  private drawSheet(): GameObjects.Graphics {
    const g = this.add.graphics();
    /** The paper's right edge on row `y`: the fold cuts the corner on its first `FOLD` rows. */
    const rightEdge = (y: number) => (y < FOLD ? PAPER_WIDTH - FOLD + y : PAPER_WIDTH);
    const rows = (colour: number, dx: number, dy: number, grow: number) => {
      g.fillStyle(colour);
      for (let y = -grow; y < PAPER_HEIGHT + grow; y++) {
        // Grown by `grow`, the fold's diagonal moves out with it.
        const right = rightEdge(Math.max(0, y + grow)) + grow;
        g.fillRect(dx - grow, dy + y, right + grow, 1);
      }
    };
    rows(PALETTE.darkest, SHADOW, SHADOW, 0);
    rows(PALETTE.reportInk, 0, 0, 1);
    rows(PALETTE.reportPaper, 0, 0, 0);
    // The folded-over flap: a triangle under the cut, its two inner edges lightly ruled.
    const foldLeft = PAPER_WIDTH - FOLD;
    for (let y = 0; y < FOLD; y++) {
      g.fillStyle(PALETTE.reportFold).fillRect(foldLeft, y, y, 1);
      g.fillStyle(PALETTE.reportRule).fillRect(foldLeft, y, 1, 1);
    }
    g.fillStyle(PALETTE.reportRule).fillRect(foldLeft, FOLD, FOLD, 1);
    return g;
  }

  update(): void {
    this.fit();
  }

  /** Matches the Run scene's camera, places the paper on its slide, rings the focused action and dims both through the lockout. */
  private fit(): void {
    const { scale, viewWidth, viewHeight } = this.handoff.view();
    this.cameras.main
      .setSize(viewWidth * scale, viewHeight * scale)
      .setOrigin(0, 0)
      .setZoom(scale)
      .setScroll(0, 0);
    const rest = Math.round((viewHeight - PAPER_HEIGHT) / 2);
    this.paper.setY(Math.round(viewHeight + (rest - viewHeight) * this.slide));
    const locked = this.handoff.lockoutRemaining() > 0;
    this.actions.forEach(({ button, ring }, i) => {
      ring.setVisible(i === this.focused);
      button.setAlpha(locked ? 0.5 : 1);
    });
    this.toggles.refresh(locked);
  }
}
