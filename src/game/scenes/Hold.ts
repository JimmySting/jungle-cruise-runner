import { type GameObjects, Scene } from 'phaser';
import {
  ANY_KEY_TO_CONTINUE,
  TAP_TO_CONTINUE,
  TURN_ME_UPRIGHT,
  UPRIGHT_HEADER,
} from '../../core/copy';
import type { Phase } from '../../core/session';
import { VIEW_WIDTH, type ViewSize } from '../../core/view';
import { PALETTE } from '../palette';

/** Key of the bitmap font the Run scene loads. */
const FONT = 'galmuri7';

/** The TAP TO CONTINUE band: its height in native px, and how much of the river shows through it. */
const BAND_HEIGHT = 17;
const BAND_ALPHA = 0.75;
/** How much of the river shows through the TURN ME UPRIGHT notice: almost none. */
const NOTICE_ALPHA = 0.92;
/** Native px between the notice's header and its line. */
const NOTICE_GAP = 6;
/** The notice's line is the font drawn this many times over. */
const NOTICE_SCALE = 2;

/** What the Run scene hands the hold overlay when it launches it. */
export interface HoldSceneData {
  /** The view as the Run scene last sized it. */
  readonly view: () => ViewSize;
  /** The session's phase now. */
  readonly phase: () => Phase;
  /** Whether the session is in landscape now. */
  readonly landscape: () => boolean;
  /** Whether the player resumes with a tap (a touch screen) rather than a key. */
  readonly touch: () => boolean;
}

/**
 * The hold overlays, over every other scene for the whole game: TAP TO
 * CONTINUE (or "any key") while the run is held, and the River Authority's
 * TURN ME UPRIGHT notice in landscape, in any phase. Takes no input itself;
 * the Run scene resumes the run on the next tap or key.
 */
export class Hold extends Scene {
  private handoff!: HoldSceneData;
  private band!: GameObjects.Rectangle;
  private prompt!: GameObjects.BitmapText;
  private notice!: GameObjects.Container;
  private noticeBack!: GameObjects.Rectangle;

  constructor() {
    super('Hold');
  }

  init(data: HoldSceneData): void {
    this.handoff = data;
  }

  create(): void {
    this.band = this.add.rectangle(0, 0, VIEW_WIDTH, BAND_HEIGHT, PALETTE.darkest, BAND_ALPHA);
    this.band.setOrigin(0);
    this.prompt = this.add
      .bitmapText(VIEW_WIDTH / 2, 0, FONT, '')
      .setOrigin(0.5)
      .setTint(PALETTE.hudText);
    this.noticeBack = this.add
      .rectangle(0, 0, VIEW_WIDTH, 1, PALETTE.darkest, NOTICE_ALPHA)
      .setOrigin(0);
    const header = this.add
      .bitmapText(VIEW_WIDTH / 2, 0, FONT, UPRIGHT_HEADER)
      .setOrigin(0.5, 1)
      .setTint(PALETTE.reportRule);
    const line = this.add
      .bitmapText(VIEW_WIDTH / 2, NOTICE_GAP, FONT, TURN_ME_UPRIGHT)
      .setOrigin(0.5, 0)
      .setScale(NOTICE_SCALE)
      .setTint(PALETTE.focus);
    this.notice = this.add.container(0, 0, [header, line]);
    this.update();
  }

  update(): void {
    const { scale, viewWidth, viewHeight } = this.handoff.view();
    this.cameras.main
      .setSize(viewWidth * scale, viewHeight * scale)
      .setOrigin(0, 0)
      .setZoom(scale)
      .setScroll(0, 0);

    const landscape = this.handoff.landscape();
    this.noticeBack.setVisible(landscape).setSize(VIEW_WIDTH, viewHeight);
    this.notice.setVisible(landscape).setY(Math.round(viewHeight / 2));

    // Under the notice, the held run waits for portrait before it asks for a tap.
    const prompting = !landscape && this.handoff.phase() === 'held';
    const middle = Math.round(viewHeight / 2);
    this.band.setVisible(prompting).setY(middle - Math.floor(BAND_HEIGHT / 2));
    this.prompt
      .setVisible(prompting)
      .setText(this.handoff.touch() ? TAP_TO_CONTINUE : ANY_KEY_TO_CONTINUE)
      .setY(middle);
  }
}
