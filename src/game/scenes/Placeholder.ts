import { Scene, Textures } from 'phaser';
import { GAME_TITLE } from '../../core';

/** Key of the one texture built from every sprite grid (ADR 0003). */
const ATLAS = 'atlas';
/** Stand-in sprite proving the art path; replaced when the run scene lands. */
const STAND_IN = 'launch';
/** Display scale of the stand-in, so one sprite pixel is this many screen pixels. */
const SCALE = 8;
/** Time between bob steps; each step moves the launch by one whole sprite pixel. */
const BOB_MS = 250;

/** Animation as the art build writes it into the atlas JSON. */
interface AtlasAnimation {
  key: string;
  frames: string[];
  frameRate: number;
}

export class Placeholder extends Scene {
  constructor() {
    super('Placeholder');
  }

  preload(): void {
    // Relative to index.html, so the same URLs work in dev, preview and on Pages.
    this.load.atlas(ATLAS, 'atlas.png', 'atlas.json');
  }

  create(): void {
    const texture = this.textures.get(ATLAS);
    // Provisional: pixel-art scaling is decided in M1.
    texture.setFilter(Textures.FilterMode.NEAREST);

    const { animations } = texture.customData as { animations: AtlasAnimation[] };
    for (const { key, frames, frameRate } of animations) {
      this.anims.create({
        key,
        frames: frames.map((frame) => ({ key: ATLAS, frame })),
        frameRate,
        repeat: -1,
      });
    }

    const { width, height } = this.scale;
    this.add
      .text(width / 2, height / 3, GAME_TITLE, {
        fontFamily: 'sans-serif',
        fontSize: '48px',
        color: '#f4e9c8',
      })
      .setOrigin(0.5);
    const launch = this.add
      .sprite(width / 2, (height * 2) / 3, ATLAS, `${STAND_IN}/0`)
      .setScale(SCALE);
    // The bob is a code effect, not a drawn frame: one sprite pixel down, then back.
    const restY = launch.y;
    this.time.addEvent({
      delay: BOB_MS,
      loop: true,
      callback: () => launch.setY(launch.y === restY ? restY + SCALE : restY),
    });
  }
}
