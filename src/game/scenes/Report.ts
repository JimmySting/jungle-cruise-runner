import { type GameObjects, Scene } from 'phaser';
import { AGAIN, FORM_HEADER, FORM_NUMBER, FORM_REVISION, LABELS, STAMP } from '../../core/copy';
import type { Report as ReportData } from '../../core/session';
import { VIEW_WIDTH, type ViewSize } from '../../core/view';
import { playSfx } from '../audio';
import { PALETTE } from '../palette';

/** Key of the bitmap font the Run scene loads. */
const FONT = 'galmuri7';

/** The paper: its size and the gap to the view's left edge, in native px. */
const PAPER_WIDTH = 148;
const PAPER_HEIGHT = 156;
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
const DISTANCE_Y = 66;
const RANK_Y = 88;
const REMARK_RULE_Y = 108;
const REMARK_Y = 112;
/** The Again button, in native px, centred across the paper near its foot. */
const BUTTON_WIDTH = 56;
const BUTTON_HEIGHT = 15;
const BUTTON_Y = PAPER_HEIGHT - MARGIN - BUTTON_HEIGHT;
/** The rubber stamp's box, and where its centre lands on the paper, in native px. */
const STAMP_WIDTH = 46;
const STAMP_HEIGHT = 17;
const STAMP_X = PAPER_WIDTH - MARGIN - STAMP_WIDTH / 2 - 2;
const STAMP_Y = 86;
/** The stamp's tilt as it lands, in degrees. */
const STAMP_ANGLE = -12;
/** How long the paper takes to slide up, and the stamp to slam down, in ms. */
const SLIDE_MS = 320;
const SLAM_MS = 140;
/** How big the stamp starts before it slams down. */
const STAMP_START_SCALE = 3;

/** Name of the Again button, for the smoke test (e2e/boot.spec.ts) to find it. */
export const AGAIN_NAME = 'again';

/** What the Run scene hands the report when it launches it. */
export interface ReportSceneData {
  readonly report: ReportData;
  /** The view as the Run scene last sized it. */
  readonly view: () => ViewSize;
  /** Seconds of input lockout left. */
  readonly lockoutRemaining: () => number;
  /** Asks for Again; the Run scene stops this scene if it starts a new run. */
  readonly again: () => void;
}

/**
 * The incident report: an overlay on the live world scene. The paper slides
 * up, then the stamp slams down. Again is focused from the start; Space or
 * Enter, or a tap on it, asks for it.
 */
export class Report extends Scene {
  private handoff!: ReportSceneData;
  private paper!: GameObjects.Container;
  private button!: GameObjects.Container;
  /** How far up the paper has slid, 0 (below the view) to 1 (centred). */
  private slide = 0;

  constructor() {
    super('Report');
  }

  init(data: ReportSceneData): void {
    this.handoff = data;
    this.slide = 0;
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

    const header = text(PAPER_WIDTH / 2, MARGIN, FORM_HEADER)
      .setCenterAlign()
      .setOrigin(0.5, 0);
    const causeLabel = text(MARGIN, CAUSE_Y, LABELS.cause, PALETTE.reportRule);
    const cause = wrapped(CAUSE_Y + LINE, report.cause);
    const distanceLabel = text(MARGIN, DISTANCE_Y, LABELS.distance, PALETTE.reportRule);
    // Always with its unit (GLOSSARY.md: Distance).
    const distance = text(MARGIN, DISTANCE_Y + LINE, `${report.distance}m`);
    const rankLabel = text(MARGIN, RANK_Y, LABELS.rank, PALETTE.reportRule);
    const rank = wrapped(RANK_Y + LINE, report.rank);
    const remark = wrapped(REMARK_Y, report.remark);

    const focusRing = this.add
      .rectangle(0, 0, BUTTON_WIDTH + 4, BUTTON_HEIGHT + 4)
      .setStrokeStyle(1, PALETTE.focus);
    const face = this.add
      .rectangle(0, 0, BUTTON_WIDTH, BUTTON_HEIGHT, ink)
      .setName(AGAIN_NAME)
      .setInteractive({ useHandCursor: true });
    const label = text(0, 0, AGAIN, PALETTE.reportPaper).setOrigin(0.5);
    this.button = this.add.container(PAPER_WIDTH / 2, BUTTON_Y + BUTTON_HEIGHT / 2, [
      focusRing,
      face,
      label,
    ]);
    // On release, so the press can't start drag steering in the new run.
    face.on('pointerup', () => this.handoff.again());

    const stamp = this.add.container(STAMP_X, STAMP_Y, [
      this.add.rectangle(0, 0, STAMP_WIDTH, STAMP_HEIGHT).setStrokeStyle(2, PALETTE.stamp),
      text(0, 0, STAMP, PALETTE.stamp).setOrigin(0.5),
    ]);
    stamp.setVisible(false).setAngle(STAMP_ANGLE).setScale(STAMP_START_SCALE).setAlpha(0);

    // Form number and revision, small in the two corners either side of Again.
    const footY = BUTTON_Y + BUTTON_HEIGHT / 2;
    const formNumber = text(MARGIN, footY, FORM_NUMBER, PALETTE.reportRule).setOrigin(0, 0.5);
    const formRevision = text(
      PAPER_WIDTH - MARGIN,
      footY,
      FORM_REVISION,
      PALETTE.reportRule,
    ).setOrigin(1, 0.5);

    this.paper = this.add.container(PAPER_LEFT, 0, [
      this.drawSheet(),
      header,
      rule(HEADER_RULE_Y),
      causeLabel,
      cause,
      distanceLabel,
      distance,
      rankLabel,
      rank,
      rule(REMARK_RULE_Y),
      remark,
      formNumber,
      formRevision,
      this.button,
      stamp,
    ]);

    // Slides up, then the stamp slams down: a rect slam tween.
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: SLIDE_MS,
      ease: 'Cubic.easeOut',
      onUpdate: (tween) => (this.slide = tween.getValue() ?? 0),
      onComplete: () => {
        this.slide = 1;
        stamp.setVisible(true);
        this.tweens.add({
          targets: stamp,
          scale: 1,
          alpha: 1,
          duration: SLAM_MS,
          ease: 'Quad.easeIn',
          // As it lands.
          onComplete: () => playSfx('stamp'),
        });
      },
    });

    const keyboard = this.input.keyboard!;
    // A key held through the lockout repeats; only a fresh press counts.
    const press = (event: KeyboardEvent) => {
      if (!event.repeat) this.handoff.again();
    };
    keyboard.on('keydown-SPACE', press);
    keyboard.on('keydown-ENTER', press);

    this.fit();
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

  /** Matches the Run scene's camera, places the paper on its slide and dims Again through the lockout. */
  private fit(): void {
    const { scale, viewWidth, viewHeight } = this.handoff.view();
    this.cameras.main
      .setSize(viewWidth * scale, viewHeight * scale)
      .setOrigin(0, 0)
      .setZoom(scale)
      .setScroll(0, 0);
    const rest = Math.round((viewHeight - PAPER_HEIGHT) / 2);
    this.paper.setY(Math.round(viewHeight + (rest - viewHeight) * this.slide));
    // Focused from the start; dimmed while the lockout ignores it.
    this.button.setAlpha(this.handoff.lockoutRemaining() > 0 ? 0.5 : 1);
  }
}
