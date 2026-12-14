// What people walk on, as it is heard under a foot: how much of the weight
// comes back, what rings, what lies loose and gives way, what is thrown up.
// The levels of the parts of one ground are in dB against each other.

import { type BodyOptions } from '../materials'

export const GROUND_NAMES = [
  'gravel',
  'wood',
  'stone',
  'grass',
  'snow',
  'mud',
  'water',
  'metal',
  'leaves',
  'sand',
  'carpet',
] as const
type GroundName = (typeof GROUND_NAMES)[number]

/** A floor that rings under a foot. */
export interface Floor extends Pick<BodyOptions, 'material' | 'size' | 'hollow' | 'ring'> {
  readonly level: number
  /** Seconds that none of its tones rings over: it lies on something, all of it. */
  readonly longest: number
  /**
   * How much is lost of its low tones (0). A bare sheet swings so slowly in
   * them that the air gets out of its way and round its edge.
   */
  readonly thin?: number
  /** How hard it comes down again on what it lies on (0). */
  readonly rattle?: number
}

/** What lies loose under a foot and gives way for as long as it is pressed. */
export interface Loose {
  readonly level: number
  /** How many bits of it give way in a second while all of the weight is on it. */
  readonly often: number
  /** Between what and what they lie, in hertz, and how many times each swings. */
  readonly low: number
  readonly high: number
  readonly swings: number
  /** How weak the weakest is against the strongest, and how seldom a strong one is. */
  readonly least: number
  readonly lean: number
  /** How much only slides, against what snaps, how much less of that there is in each octave up, and how fast it follows the rest, in hertz. */
  readonly slide: number
  readonly tilt: number
  readonly follows: number
  /** Seconds until all of the weight is on it: it takes that long to press together. */
  readonly rise: number
  /** How long it goes on giving way: 1 for what packs at once. */
  readonly long: number
}

/** The larger pieces among what lies loose. They knock against each other, and each is heard by itself. */
export interface Knocks extends Pick<BodyOptions, 'material' | 'size' | 'ring'> {
  readonly level: number
  /** How many knock in a second while all of the weight is on them. */
  readonly often: number
  /** Seconds that two of them touch. */
  readonly contact: number
}

export interface Ground {
  /** The weight that comes down, and how high that sounds under a person of middling weight. */
  readonly thud: number
  readonly thudHz: number
  /** The sole that is stopped short, where the ground is hard enough to stop one. */
  readonly sole?: number
  readonly floor?: Floor
  readonly loose?: Loose
  readonly knocks?: Knocks
  /** What it is, where it runs. */
  readonly runs?: 'water' | 'mud'
}

export const GROUNDS: Readonly<Record<GroundName, Ground>> = {
  stone: {
    thud: -10,
    thudHz: 110,
    sole: 0,
    floor: { level: -8, material: 'stone', size: 0.5, ring: 0.1, longest: 0.03 },
  },
  wood: {
    thud: -12,
    thudHz: 100,
    sole: 1,
    floor: { level: 0, material: 'wood', size: 0.75, hollow: 0.2, ring: 0.2, longest: 0.2 },
  },
  metal: {
    thud: -12,
    thudHz: 90,
    sole: -1,
    floor: {
      level: -4,
      material: 'metal',
      size: 0.6,
      hollow: 0.2,
      ring: 0.3,
      longest: 0.4,
      thin: 1.5,
      rattle: 0.4,
    },
  },
  carpet: {
    thud: -2,
    thudHz: 80,
    sole: -24,
    loose: {
      level: -8,
      often: 2000,
      low: 500,
      high: 4000,
      swings: 2,
      least: 0.3,
      lean: 1,
      slide: 8,
      tilt: 1,
      follows: 120,
      rise: 0.04,
      long: 0.6,
    },
  },
  gravel: {
    thud: -4,
    thudHz: 100,
    sole: -10,
    floor: { level: -7, material: 'stone', size: 0.35, ring: 0.1, longest: 0.03 },
    knocks: { level: -4, material: 'stone', size: 0.13, ring: 0.4, often: 200, contact: 0.0003 },
    loose: {
      level: 0,
      often: 2000,
      low: 400,
      high: 5500,
      swings: 2,
      least: 0.02,
      lean: 2,
      slide: 7,
      tilt: 0.8,
      follows: 120,
      rise: 0.05,
      long: 1.4,
    },
  },
  sand: {
    thud: -10,
    thudHz: 75,
    loose: {
      level: 0,
      often: 2500,
      low: 700,
      high: 8000,
      swings: 2,
      least: 0.1,
      lean: 1.5,
      slide: 5,
      tilt: 1,
      follows: 220,
      rise: 0.08,
      long: 1.2,
    },
  },
  snow: {
    thud: -18,
    thudHz: 70,
    loose: {
      level: 0,
      often: 1200,
      low: 1400,
      high: 7000,
      swings: 4,
      least: 0.15,
      lean: 2,
      slide: 4,
      tilt: 0.4,
      follows: 260,
      rise: 0.07,
      long: 1.5,
    },
  },
  grass: {
    thud: -12,
    thudHz: 85,
    loose: {
      level: 0,
      often: 2000,
      low: 2400,
      high: 6000,
      swings: 3,
      least: 0.3,
      lean: 1.5,
      slide: 3,
      tilt: 0.3,
      follows: 200,
      rise: 0.08,
      long: 1.5,
    },
  },
  leaves: {
    thud: -16,
    thudHz: 85,
    loose: {
      level: 0,
      often: 3500,
      low: 1000,
      high: 8000,
      swings: 4,
      least: 0.1,
      lean: 1.5,
      slide: 2.5,
      tilt: 0.3,
      follows: 180,
      rise: 0.07,
      long: 1.7,
    },
  },
  mud: {
    thud: -6,
    thudHz: 70,
    runs: 'mud',
    loose: {
      level: -16,
      often: 700,
      low: 700,
      high: 4000,
      swings: 3,
      least: 0.1,
      lean: 1.5,
      slide: 3,
      tilt: 1,
      follows: 60,
      rise: 0.04,
      long: 1.2,
    },
  },
  water: { thud: -24, thudHz: 80, runs: 'water' },
}
