// The dev tuning panel: sliders that change the run's feel while playing.
// Imported only behind `import.meta.env.DEV` (src/main.ts), so it never ships.
// Plain DOM over the page: a side bar on desktop, a drawer behind a corner
// button on a phone.

import type { Game } from 'phaser';
import { DEFAULT_TUNING, type Tuning } from '../../core/run';
import { formatTuning, parseStoredTuning } from '../../core/tuning';
import { OPENER } from '../../core/zones';
import { cssColour, PALETTE } from '../palette';
import { NO_STEER_ATTRIBUTE, TUNING_KEY } from '../scenes/Run';

/** localStorage key for the slider values. */
const STORAGE_KEY = 'jungle-cruise-runner.tuning';

interface Slider {
  key: keyof Tuning;
  label: string;
  min: number;
  max: number;
  step: number;
}

/** One slider per tuning value the panel tunes; the Reach margin stays as committed. */
const SLIDERS: readonly Slider[] = [
  { key: 'acceleration', label: 'Acceleration (px/s²)', min: 0, max: 600, step: 5 },
  { key: 'drag', label: 'Drag, speed lost (/s)', min: 0, max: 10, step: 0.1 },
  { key: 'current', label: 'Current (px/s)', min: 0, max: 150, step: 1 },
  { key: 'topSpeed', label: 'Top speed (px/s)', min: 0, max: 300, step: 5 },
  { key: 'dragGain', label: 'Drag-steering gain (×)', min: 0.2, max: 4, step: 0.1 },
  { key: 'fullSteerDistance', label: 'Full-steer distance (px)', min: 1, max: 80, step: 1 },
  { key: 'startSpeed', label: 'Start scroll speed (px/s)', min: 0, max: 300, step: 1 },
  { key: 'speedCap', label: 'Scroll speed cap (px/s)', min: 0, max: 300, step: 1 },
  { key: 'speedRamp', label: 'Speed ramp (m)', min: 0, max: 3000, step: 10 },
  { key: 'startDensity', label: 'Start density (/100 m)', min: 0, max: 40, step: 0.5 },
  { key: 'densityCap', label: 'Density cap (/100 m)', min: 0, max: 40, step: 0.5 },
  { key: 'densityRamp', label: 'Density ramp, after speed (m)', min: 0, max: 3000, step: 10 },
  { key: 'mixRamp', label: 'Mix ramp, after density (m)', min: 0, max: 3000, step: 10 },
  { key: 'rockUnlock', label: 'Rock unlock (m)', min: 0, max: 3000, step: 10 },
  { key: 'rockWeight', label: 'Rock weight', min: 0, max: 10, step: 0.1 },
  { key: 'snagUnlock', label: 'Snag unlock (m)', min: 0, max: 3000, step: 10 },
  { key: 'snagWeight', label: 'Snag weight', min: 0, max: 10, step: 0.1 },
  { key: 'logUnlock', label: 'Log unlock (m)', min: 0, max: 3000, step: 10 },
  { key: 'logWeight', label: 'Log weight', min: 0, max: 10, step: 0.1 },
  { key: 'logDrift', label: 'Log drift speed (px/s)', min: 0, max: 150, step: 1 },
  { key: 'logSlide', label: 'Log slide, most (px/s)', min: 0, max: 60, step: 1 },
  { key: 'logSpin', label: 'Log spin (rad/s)', min: 0, max: 6, step: 0.1 },
  { key: 'hippoUnlock', label: 'Hippo unlock (m)', min: 0, max: 3000, step: 10 },
  { key: 'hippoWeight', label: 'Hippo weight', min: 0, max: 10, step: 0.1 },
  { key: 'duckUnlock', label: 'Duck unlock (m)', min: 0, max: 3000, step: 10 },
  { key: 'duckWeight', label: 'Duck weight', min: 0, max: 10, step: 0.05 },
  { key: 'duckDrift', label: 'Duck drift speed (px/s)', min: 0, max: 150, step: 1 },
  { key: 'duckSlide', label: 'Duck slide, most (px/s)', min: 0, max: 60, step: 1 },
  { key: 'crocUnlock', label: 'Croc unlock (m)', min: 0, max: 3000, step: 10 },
  { key: 'crocWeight', label: 'Croc weight', min: 0, max: 10, step: 0.1 },
  { key: 'crocSpeed', label: 'Croc crossing speed (px/s)', min: 0, max: 200, step: 1 },
  { key: 'crocCrossHeight', label: 'Croc cross height (px)', min: 0, max: 400, step: 2 },
  { key: 'whirlpoolUnlock', label: 'Whirlpool unlock (m)', min: 0, max: 3000, step: 10 },
  { key: 'whirlpoolWeight', label: 'Whirlpool weight', min: 0, max: 10, step: 0.1 },
  { key: 'whirlpoolPull', label: 'Whirlpool pull (px/s²)', min: 0, max: 400, step: 5 },
  { key: 'whirlpoolReach', label: 'Whirlpool pull reach (px)', min: 0, max: 120, step: 2 },
  { key: 'reedsUnlock', label: 'Reeds unlock (m)', min: 0, max: 3000, step: 10 },
  { key: 'reedsWeight', label: 'Reeds weight', min: 0, max: 10, step: 0.1 },
  { key: 'reedsSteering', label: 'Reeds steering kept (×)', min: 0, max: 1, step: 0.05 },
  { key: 'reedsDrag', label: 'Reeds drag (/s)', min: 0, max: 20, step: 0.1 },
  { key: 'eddyUnlock', label: 'Eddy unlock (m)', min: 0, max: 3000, step: 10 },
  { key: 'eddyWeight', label: 'Eddy weight', min: 0, max: 10, step: 0.1 },
  { key: 'eddyShove', label: 'Eddy shove (px/s²)', min: 0, max: 400, step: 5 },
  { key: 'nuisanceGap', label: 'Nuisance gap to hazards (px)', min: 0, max: 300, step: 2 },
  { key: 'crateDrift', label: 'Crate drift speed (px/s)', min: 0, max: 150, step: 1 },
  { key: 'crateGap', label: 'Crate gap, least (m)', min: 0, max: 2000, step: 10 },
  { key: 'bankBounce', label: 'Bank bounce (×)', min: 0, max: 1, step: 0.05 },
  { key: 'launchHitboxInset', label: 'Launch hitbox inset (px)', min: 0, max: 8, step: 0.5 },
  { key: 'rockHitboxInset', label: 'Rock hitbox inset (px)', min: 0, max: 8, step: 0.5 },
  { key: 'snagHitboxInset', label: 'Snag hitbox inset (px)', min: 0, max: 8, step: 0.5 },
  { key: 'logHitboxInset', label: 'Log hitbox inset (px)', min: 0, max: 12, step: 0.5 },
  { key: 'hippoHitboxInset', label: 'Hippo hitbox inset (px)', min: 0, max: 8, step: 0.5 },
  { key: 'hippoTellDistance', label: 'Hippo tell distance (px)', min: 0, max: 200, step: 2 },
  { key: 'hippoLineUpWidth', label: 'Hippo line-up width (px)', min: 0, max: 360, step: 4 },
  { key: 'duckHitboxInset', label: 'Duck hitbox inset (px)', min: 0, max: 8, step: 0.5 },
  { key: 'crocHitboxInset', label: 'Croc hitbox inset (px)', min: 0, max: 8, step: 0.5 },
  { key: 'whirlpoolHitboxInset', label: 'Whirlpool hitbox inset (px)', min: 0, max: 8, step: 0.5 },
  { key: 'reedsHitboxInset', label: 'Reeds hitbox inset (px)', min: 0, max: 8, step: 0.5 },
  { key: 'eddyHitboxInset', label: 'Eddy hitbox inset (px)', min: 0, max: 8, step: 0.5 },
  { key: 'rowGapMin', label: 'Row gap min (px)', min: 0, max: 300, step: 2 },
  { key: 'warmupDuration', label: 'Warm-up duration (s)', min: 0, max: 6, step: 0.1 },
  { key: 'breatherLength', label: 'Zone breather (m)', min: 0, max: 200, step: 1 },
  { key: 'zoneLength', label: 'Zone length (m)', min: 50, max: 2000, step: 10 },
  { key: 'fillerLength', label: 'Filler stretch (m)', min: 0, max: 200, step: 1 },
  { key: 'wayThroughMargin', label: 'Filler way-through margin (px)', min: 0, max: 100, step: 1 },
  { key: 'hitstopDuration', label: 'Hitstop (s)', min: 0, max: 0.3, step: 0.01 },
  { key: 'graceDuration', label: 'Grace period (s)', min: 0, max: 3, step: 0.05 },
  { key: 'knockbackSpeed', label: 'Knockback speed (px/s)', min: 0, max: 250, step: 5 },
  { key: 'sinkingBeatDuration', label: 'Sinking beat (s)', min: 0, max: 5, step: 0.1 },
  { key: 'reportLockout', label: 'Report input lockout (s)', min: 0, max: 2, step: 0.05 },
];

const STYLE = `
#tuning-panel {
  position: fixed;
  z-index: 10;
  font: 12px/1.3 system-ui, sans-serif;
  color: ${cssColour(PALETTE.hudText)};
}
#tuning-panel button {
  font: inherit;
  color: inherit;
  background: ${cssColour(OPENER.bank)};
  border: 0;
  border-radius: 4px;
  padding: 6px 8px;
}
#tuning-panel .tp-body {
  box-sizing: border-box;
  background: ${cssColour(PALETTE.darkest)}ee;
  padding: 10px 12px;
  overflow-y: auto;
  touch-action: pan-y;
}
#tuning-panel label { display: block; margin-bottom: 8px; }
#tuning-panel .tp-row { display: flex; justify-content: space-between; }
#tuning-panel input { width: 100%; margin: 4px 0 0; }
#tuning-panel .tp-buttons { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
/* Phone: a corner button over the left bank opens a drawer over the bottom of the canvas. */
#tuning-panel { top: 4px; left: 4px; }
#tuning-panel .tp-body {
  display: none;
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  max-height: 60vh;
}
#tuning-panel[data-open] .tp-body { display: block; }
/* Desktop: always open, as a side bar along the right edge. */
@media (min-width: 720px) and (hover: hover) and (pointer: fine) {
  #tuning-panel { top: 0; left: auto; right: 0; bottom: 0; width: 240px; }
  #tuning-panel .tp-toggle { display: none; }
  #tuning-panel .tp-body { display: block; position: static; height: 100%; max-height: none; }
}
`;

/** Runs `use` on localStorage, or returns `fallback` where storage is blocked outright (some private modes). */
const withStorage = <T>(use: (storage: Storage) => T, fallback: T): T => {
  try {
    return use(localStorage);
  } catch {
    return fallback;
  }
};

/** Copies `text`, falling back to `execCommand` where the Clipboard API is missing (plain http on the LAN). */
const copyText = async (text: string): Promise<boolean> => {
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the old way.
    }
  }
  const area = document.createElement('textarea');
  area.value = text;
  document.body.append(area);
  area.select();
  // Deprecated, but the only way without a secure context.
  const copied = document.execCommand('copy');
  area.remove();
  return copied;
};

/** Builds the panel into the page and hands its tuning to `game`'s Run scene. */
export const mountTuningPanel = (game: Game): void => {
  let tuning: Tuning = {
    ...DEFAULT_TUNING,
    ...withStorage((storage) => parseStoredTuning(storage.getItem(STORAGE_KEY)), {}),
  };
  const apply = () => {
    // A fresh object each time, so the registry always sees a change.
    game.registry.set(TUNING_KEY, { ...tuning });
  };
  const store = () => {
    const values = Object.fromEntries(SLIDERS.map(({ key }) => [key, tuning[key]]));
    // Where storage is blocked the values still apply, just not past a reload.
    withStorage((storage) => storage.setItem(STORAGE_KEY, JSON.stringify(values)), undefined);
  };

  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);

  const panel = document.createElement('div');
  panel.id = 'tuning-panel';
  // Touching the panel never starts drag steering (src/game/scenes/Run.ts).
  panel.setAttribute(NO_STEER_ATTRIBUTE, '');
  // Keys pressed on a focused slider move the slider, not the launch.
  panel.addEventListener('keydown', (event) => event.stopPropagation());
  panel.addEventListener('keyup', (event) => event.stopPropagation());

  const toggle = document.createElement('button');
  toggle.className = 'tp-toggle';
  toggle.type = 'button';
  toggle.textContent = 'Tune';
  toggle.addEventListener('click', () => panel.toggleAttribute('data-open'));

  const body = document.createElement('div');
  body.className = 'tp-body';

  const refreshers = SLIDERS.map(({ key, label, min, max, step }) => {
    const row = document.createElement('label');
    const heading = document.createElement('span');
    heading.className = 'tp-row';
    const name = document.createElement('span');
    name.textContent = label;
    const shown = document.createElement('span');
    heading.append(name, shown);
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min, max, step });
    const show = () => {
      input.value = String(tuning[key]);
      shown.textContent = input.value;
    };
    input.addEventListener('input', () => {
      tuning = { ...tuning, [key]: input.valueAsNumber };
      shown.textContent = input.value;
      apply();
      store();
    });
    row.append(heading, input);
    body.append(row);
    return show;
  });
  const showAll = () => refreshers.forEach((refresh) => refresh());

  const button = (label: string, onClick: (self: HTMLButtonElement) => void) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.addEventListener('click', () => onClick(element));
    return element;
  };
  const buttons = document.createElement('div');
  buttons.className = 'tp-buttons';
  buttons.append(
    button('Copy as TS', (self) => {
      const text = formatTuning(tuning);
      // Also logged, so it can be copied by hand where copying fails.
      console.info(text);
      void copyText(text).then((copied) => {
        self.textContent = copied ? 'Copied' : 'Copy failed (see console)';
        setTimeout(() => (self.textContent = 'Copy as TS'), 1500);
      });
    }),
    button('Restart run', () => game.scene.getScene('Run')?.scene.restart()),
    button('Reset to defaults', () => {
      withStorage((storage) => storage.removeItem(STORAGE_KEY), undefined);
      tuning = { ...DEFAULT_TUNING };
      showAll();
      apply();
    }),
  );
  body.append(buttons);

  panel.append(toggle, body);
  document.body.append(panel);
  showAll();
  apply();
};
