import type { GameObjects, Scene } from 'phaser';
import { MUTED, TOGGLES } from '../core/copy';
import { VIEW_WIDTH } from '../core/view';
import { PALETTE } from './palette';

/** Key of the bitmap font the Run scene loads. */
const FONT = 'galmuri7';

/** Each toggle's button and the gap between the two, in native px. */
const BUTTON_WIDTH = 52;
export const TOGGLE_HEIGHT = 11;
const BUTTON_GAP = 6;
/** Where the MUTED marker sits, in native px down from the view's top edge. */
const MUTED_Y = 1;

/** Names of the Music and SFX toggles, for the smoke test (e2e/boot.spec.ts) to find them. */
export const MUSIC_TOGGLE_NAME = 'music-toggle';
export const SFX_TOGGLE_NAME = 'sfx-toggle';

/** What a scene showing the toggles reads and asks the Run scene for. */
export interface AudioControls {
  readonly music: () => boolean;
  readonly sfx: () => boolean;
  readonly muted: () => boolean;
  /** Asks to flip a toggle; the session ignores it where toggles don't count (the report's lockout). */
  readonly toggleMusic: () => void;
  readonly toggleSfx: () => void;
}

/** The Music and SFX toggles side by side, and the MUTED marker, in one scene. */
export interface AudioToggles {
  /** The two toggles, centred on x 0 and y 0, for the scene to place. */
  readonly row: GameObjects.Container;
  /** The MUTED marker, already placed. */
  readonly marker: GameObjects.BitmapText;
  /** Relabels the toggles, shows the marker while muted, and dims the toggles when `dimmed`. */
  refresh(dimmed?: boolean): void;
  /** Whether a point in the scene's world (native px, y down) lands on either toggle. */
  hits(x: number, y: number): boolean;
}

/**
 * Builds the toggles in `scene`. Each flips on release, like the report's
 * buttons, so a press never starts or steers anything. The MUTED marker is
 * centred at the top of the view, over the river and clear of any overlay.
 */
export const addAudioToggles = (scene: Scene, controls: AudioControls): AudioToggles => {
  const button = (x: number, name: string, ask: () => void) => {
    const face = scene.add
      .rectangle(0, 0, BUTTON_WIDTH, TOGGLE_HEIGHT, PALETTE.darkest)
      .setStrokeStyle(1, PALETTE.reportRule)
      .setName(name)
      .setInteractive({ useHandCursor: true });
    face.on('pointerup', ask);
    const label = scene.add.bitmapText(0, 0, FONT, '').setTint(PALETTE.hudText).setOrigin(0.5);
    return { face, label, container: scene.add.container(x, 0, [face, label]) };
  };
  const offset = (BUTTON_WIDTH + BUTTON_GAP) / 2;
  const music = button(-offset, MUSIC_TOGGLE_NAME, controls.toggleMusic);
  const sfx = button(offset, SFX_TOGGLE_NAME, controls.toggleSfx);
  const row = scene.add.container(0, 0, [music.container, sfx.container]);
  const marker = scene.add
    .bitmapText(VIEW_WIDTH / 2, MUTED_Y, FONT, MUTED)
    .setOrigin(0.5, 0)
    .setTint(PALETTE.focus);

  const label = (name: string, on: boolean) => `${name} ${on ? TOGGLES.on : TOGGLES.off}`;
  return {
    row,
    marker,
    refresh(dimmed = false) {
      music.label.setText(label(TOGGLES.music, controls.music()));
      sfx.label.setText(label(TOGGLES.sfx, controls.sfx()));
      row.setAlpha(dimmed ? 0.5 : 1);
      marker.setVisible(controls.muted());
    },
    hits(x, y) {
      return [music.face, sfx.face].some((face) => face.getBounds().contains(x, y));
    },
  };
};
