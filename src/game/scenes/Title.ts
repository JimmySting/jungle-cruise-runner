import { type GameObjects, Scene } from 'phaser';
import { LABELS, TAGLINE } from '../../core/copy';
import { GAME_TITLE } from '../../core/index';
import type { Target } from '../../core/session';
import { clientToView, VIEW_WIDTH, type ViewSize } from '../../core/view';
import {
  addAudioToggles,
  type AudioControls,
  type AudioToggles,
  TOGGLE_HEIGHT,
} from '../audio-toggles';
import { PALETTE } from '../palette';

/** Key of the bitmap font the Run scene loads. */
const FONT = 'galmuri7';

/** Where the title band starts, as a share of the view height down from the top: clear of the launch below. */
const BAND_TOP = 0.22;
/** The band behind the words, in native px tall, and how much of the river shows through it. */
const BAND_HEIGHT = 72;
const BAND_ALPHA = 0.75;
/** Rows inside the band, in native px from its top. */
const TITLE_Y = 8;
const TAGLINE_Y = 31;
const HIGH_SCORE_Y = 43;
/** The Music and SFX toggles' row, by its centre. */
const TOGGLES_Y = 56 + TOGGLE_HEIGHT / 2;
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
  /** The Music and SFX toggles and mute. */
  readonly audio: AudioControls;
}

/**
 * The title screen: an overlay on the live world scene, where the Probably
 * Fine idles on still water. Its only targets are the Music and SFX toggles;
 * a tap anywhere else or a key press starts the run, and the title fades out
 * over it.
 */
export class Title extends Scene {
  private handoff!: TitleSceneData;
  private overlay!: GameObjects.Container;
  private toggles!: AudioToggles;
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
    this.toggles = addAudioToggles(this, this.handoff.audio);
    this.toggles.row.setPosition(VIEW_WIDTH / 2, TOGGLES_Y);
    const parts: GameObjects.GameObject[] = [band, title, tagline, this.toggles.row];
    // Only once a run has set one: a first-ever visit shows none.
    if (highScore !== undefined) {
      parts.push(centred(HIGH_SCORE_Y, `${LABELS.highScore} ${highScore}m`, PALETTE.focus));
    }
    this.overlay = this.add.container(0, 0, parts);
    this.fit();
    this.toggles.refresh();
  }

  update(): void {
    this.fit();
    this.toggles.refresh();
    if (this.fading || this.handoff.isOnTitle()) return;
    // The run has started under it: fade out over the launch already on the water.
    this.fading = true;
    this.tweens.add({
      targets: [this.overlay, this.toggles.marker],
      alpha: 0,
      duration: FADE_MS,
      onComplete: () => this.scene.stop(),
    });
  }

  /** The toggle under a point on the page (client px), if any, so the Run scene doesn't take a tap there as the start. */
  targetAt(clientX: number, clientY: number): Target | undefined {
    if (this.fading) return undefined;
    const view = this.handoff.view();
    const point = clientToView({ x: clientX, y: clientY }, view, window.devicePixelRatio || 1);
    // The view's y runs up from the bottom; the overlay's world y runs down from the top.
    const [x, y] = [point.x, view.viewHeight - point.y];
    return this.toggles.targetAt(x, y);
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
