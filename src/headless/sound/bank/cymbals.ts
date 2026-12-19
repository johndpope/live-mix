// Cymbals, for a beat and for what a beat arrives at. None of them has a note,
// so they stand in any key. The ride and its bell are one cymbal, and so are the
// crash, the crash that a hand stops and the swell: a seed is what a plate is, and
// two recipes that share it, and the name of their layer, strike the same one.

import { type SoundLayer } from '../types'
import { family } from './family'

/** The large one that a beat is kept on. */
const RIDE = { seed: 2914, size: 0.8 }
/** The thinner one beside it. */
const CRASH = { seed: 2165, size: 0.55 }

const struck = (
  { size }: { readonly size: number },
  where: 'bow' | 'bell' | 'edge',
  more: Readonly<Record<string, number>> = {},
): Readonly<Record<string, SoundLayer>> => ({ cymbal: { kind: 'cymbal', where, size, ...more } })

export const CYMBALS = family('drums', {
  'ride-cymbal': {
    title: 'Ride cymbal',
    about:
      'The tip of a stick on a large cymbal: a dry click, a ping with no note, a wash under it.',
    tags: ['ride', 'cymbal', 'drum', 'beat', 'ping', 'stick', 'swing', 'jazz'],
    seed: RIDE.seed,
    layers: struck(RIDE, 'bow'),
  },

  'ride-bell': {
    title: 'Ride bell',
    about: 'The shoulder of a stick on the bell of the same cymbal: more ring, and still no note.',
    tags: ['ride', 'bell', 'cymbal', 'drum', 'beat', 'ping', 'accent', 'stick'],
    seed: RIDE.seed,
    layers: struck(RIDE, 'bell'),
  },

  'crash-cymbal': {
    title: 'Crash cymbal',
    about: 'A thin cymbal is struck on its edge, opens up after the stroke and rings for seconds.',
    tags: ['crash', 'cymbal', 'drum', 'accent', 'arrival', 'hit', 'beat', 'loud'],
    seed: CRASH.seed,
    layers: struck(CRASH, 'edge'),
  },

  'crash-choke': {
    title: 'Crash cymbal, choked',
    about: 'The same crash, stopped by a hand as soon as it has opened up.',
    tags: ['crash', 'choke', 'cymbal', 'drum', 'stop', 'accent', 'short', 'hand'],
    seed: CRASH.seed,
    layers: struck(CRASH, 'edge', { choke: 0.5 }),
  },

  'cymbal-swell': {
    title: 'Cymbal swell',
    about:
      'Two soft mallets roll on a cymbal from nothing to full in three seconds, and let it ring.',
    tags: ['cymbal', 'swell', 'roll', 'mallet', 'build', 'riser', 'arrival', 'crescendo'],
    seed: CRASH.seed,
    layers: struck(CRASH, 'edge', { hardness: 0.3, roll: 3, strength: 1 }),
  },

  'flat-ride': {
    title: 'Flat ride cymbal',
    about: 'A ride with no bell to it: dry and dark, with hardly any wash.',
    tags: ['ride', 'flat', 'cymbal', 'drum', 'dry', 'dark', 'quiet', 'jazz'],
    seed: 5147,
    layers: struck({ size: 0.7 }, 'bow', { ring: 0.42, wash: 0.22, hardness: 0.9 }),
  },

  'splash-cymbal': {
    title: 'Splash cymbal',
    about: 'A small, thin cymbal is struck on its edge: higher than a crash, and sooner gone.',
    tags: ['splash', 'cymbal', 'drum', 'accent', 'small', 'short', 'bright', 'fill'],
    seed: 6910,
    layers: struck({ size: 0.35 }, 'edge', { ring: 0.35 }),
  },
})
