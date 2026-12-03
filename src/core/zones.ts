// Zones (GLOSSARY.md): the river's lengths of fixed distance, each with its own
// look and the obstacles it leans on. Zones never set difficulty. The
// placement planner and the run each deal the same zone order from the run seed.

import type { ObstacleType } from './planner';
import { mulberry32 } from './random';
import { PX_PER_METRE, type Tuning } from './run';

/** One zone, as data. */
export interface Zone {
  /** Its name, as the River Authority signs it, shown over the water at its entry. */
  readonly name: string;
  /** The River Authority's deadpan line shown under the name. shortcut: one fixed placeholder, until the sign pools ticket deals them from a pool. */
  readonly tagline: string;
  /** Flat grey-box water colour, from the palette (`art/palette.txt`), as 0xRRGGBB. */
  readonly water: number;
  /** Flat grey-box bank colour, from the palette, as 0xRRGGBB. */
  readonly bank: number;
  /** Colour of the bank tick marks that show the scroll speed, from the palette, as 0xRRGGBB. */
  readonly bankTick: number;
  /** Emphasis: what each obstacle type's mix weight is multiplied by in this zone; 1 for a type left out. */
  readonly emphasis: Readonly<Partial<Record<ObstacleType, number>>>;
}

/** The opener: every run starts here, and only here. Calm, and leaning on rocks and logs. */
export const OPENER: Zone = {
  name: 'Brochure Waters',
  tagline: 'Exactly as pictured. Mostly.',
  water: 0x3859b3, // U
  bank: 0x26854c, // G
  bankTick: 0x5ab552, // g
  emphasis: { rock: 2, log: 2, snag: 0.5 },
};

/** Every zone but the opener: dealt from a shuffle-bag after it. */
export const DEALT_ZONES: readonly Zone[] = [
  {
    name: 'The Amazingly Damp',
    tagline: 'Hippos not native. Present anyway.',
    water: 0x008b8b, // e
    bank: 0x006554, // j
    bankTick: 0x62a477, // S
    emphasis: { hippo: 3, snag: 1.5, reeds: 1.5, log: 1.5 },
  },
  {
    name: 'The Nil',
    tagline: 'Not to be confused with.',
    water: 0x3388de, // u
    bank: 0xce9248, // t
    bankTick: 0xdab163, // Y
    emphasis: { croc: 3, reeds: 1.5, rock: 1.5 },
  },
];

/** Native px of river over which the water and bank colours blend into a new zone's: four 16 px tiles. */
export const ZONE_BLEND_LENGTH = 64;

/** Native px of river every zone lasts: the tuned zone length, at least 1 m. */
export const zoneLength = (tuning: Tuning): number => Math.max(1, tuning.zoneLength) * PX_PER_METRE;

/**
 * A run's zone order from its `seed`: zone `index` (0 the first) is the
 * opener, then the other zones dealt from a shuffle-bag that refills when
 * empty, so none repeats before every one has come, and none comes twice in
 * a row. The same order for the same seed.
 */
export const zoneOrder = (seed: number): ((index: number) => Zone) => {
  const random = mulberry32(seed);
  const order: Zone[] = [OPENER];
  return (index) => {
    while (order.length <= index) {
      const bag = [...DEALT_ZONES];
      // Fisher–Yates.
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [bag[i], bag[j]] = [bag[j]!, bag[i]!];
      }
      // A refilled bag never starts with the zone just dealt, so every boundary changes the zone.
      if (bag[0] === order.at(-1)) [bag[0], bag[bag.length - 1]] = [bag.at(-1)!, bag[0]!];
      order.push(...bag);
    }
    return order[Math.max(0, index)]!;
  };
};
