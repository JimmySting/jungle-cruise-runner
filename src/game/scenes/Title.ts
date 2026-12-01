import { type GameObjects, Scene } from 'phaser';
import { LABELS, TAGLINE } from '../../core/copy';
import { GAME_TITLE } from '../../core/index';
import { VIEW_WIDTH, type ViewSize } from '../../core/view';
import { PALETTE } from '../palette';

/** Key of the bitmap font the Run scene loads. */
const FONT = 'galmuri7';

/** Where the title band starts, as a share of the view height down from the top: clear of the launch below. */
const BAND_TOP = 0.22;
/** The band behind the words, in native px tall, and how much of the river shows through it. */
const BAND_HEIGHT = 58;
const BAND_ALPHA = 0.75;
/** Rows inside the band, in native px from its top. */
const TITLE_Y = 8;
const TAGLINE_Y = 31;
const HIGH_SCORE_Y = 43;
/** The title is the font drawn this many times over. */
const TITLE_SCALE = 2;
/** Widest the tagline runs before it wraps, in native px. */
const TAGLINE_WIDTH = 160;
/** How long the title takes to fade out once the run starts, in ms. */
const FADE_MS = 400;

/** What the Run scene hands the title when it launches it. */
export interface TitleSceneData {
  /** The high score in whole metres, if there is one; shown under the tagline. */
  readonly highScore: number | undefined;
  /** The view as the Run scene last sized it. */
  readonly view: () => ViewSize;
  /** Whether the session is still on the title; once it isn't, the title fades out and stops. */
  readonly isOnTitle: () => boolean;
}

/**
 * The title screen: an overlay on the live world scene, where the Probably
 * Fine idles on still water. It takes no input itself; the Run scene starts
 * the run on the first tap or key press, and the title fades out over it.
 */
export class Title extends Scene {
  private handoff!: TitleSceneData;
  private overlay!: GameObjects.Container;
  private fading = false;

  constructor() {
    super('Title');
  }

  init(data: TitleSceneData): void {
    this.handoff = data;
    this.fading = false;
  }

  create(): void {
    const { highScore } = this.handoff;
    const centred = (y: number, words: string, colour: number) =>
      this.add
        .bitmapText(VIEW_WIDTH / 2, y, FONT, words)
        .setOrigin(0.5, 0)
        .setTint(colour);
    const band = this.add
      .rectangle(0, 0, VIEW_WIDTH, BAND_HEIGHT, PALETTE.darkest, BAND_ALPHA)
      .setOrigin(0);
    const title = centred(TITLE_Y, GAME_TITLE, PALETTE.hudText).setScale(TITLE_SCALE);
    const tagline = centred(TAGLINE_Y, TAGLINE, PALETTE.reportRule)
      .setMaxWidth(TAGLINE_WIDTH)
      .setCenterAlign();
    const parts: GameObjects.GameObject[] = [band, title, tagline];
    // Only once a run has set one: a first-ever visit shows none.
    if (highScore !== undefined) {
      parts.push(centred(HIGH_SCORE_Y, `${LABELS.highScore} ${highScore}m`, PALETTE.focus));
    }
    this.overlay = this.add.container(0, 0, parts);
    this.fit();
  }

  update(): void {
    this.fit();
    if (this.fading || this.handoff.isOnTitle()) return;
    // The run has started under it: fade out over the launch already on the water.
    this.fading = true;
    this.tweens.add({
      targets: this.overlay,
      alpha: 0,
      duration: FADE_MS,
      onComplete: () => this.scene.stop(),
    });
  }

  /** Matches the Run scene's camera and keeps the band at its share of the view height. */
  private fit(): void {
    const { scale, viewWidth, viewHeight } = this.handoff.view();
    this.cameras.main
      .setSize(viewWidth * scale, viewHeight * scale)
      .setOrigin(0, 0)
      .setZoom(scale)
      .setScroll(0, 0);
    this.overlay.setY(Math.round(viewHeight * BAND_TOP));
  }
}
