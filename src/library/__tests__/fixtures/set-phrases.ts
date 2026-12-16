// The loops of the labelled set that have notes: lines, chords that change,
// and chords or single keys held through with no beat. Each line and each
// change of chords starts and ends in its key and leans on the three notes of
// its home chord, so that its key is no matter of opinion.

import { type Stroke } from '../../../dsp/factory/sounds/recipe'
import { type SoundFamily, type SoundKey } from '../../types'
import { bankPatch, heldRound, inBeats, type SetRecipe } from './set-recipe'

/** Keys one after another, `step` beats apart, each held for `hold` of a step; 0 is a rest. */
const run = (step: number, hold: number, keys: readonly number[]): Stroke[] =>
  keys.flatMap((key, index) =>
    key === 0 ? [] : [[index * step, hold * step, key, index % 4 === 0 ? 0.9 : 0.7] as const],
  )

/** Chords one after another, each struck `times` times in its `beats` beats. */
const changes = (
  beats: number,
  times: number,
  hold: number,
  chords: readonly (readonly number[])[],
): Stroke[] =>
  chords.flatMap((chord, index) =>
    Array.from({ length: times }, (_, strike) =>
      chord.map(
        (key) =>
          [index * beats + (strike * beats) / times, (hold * beats) / times, key, 0.7] as const,
      ),
    ).flat(),
  )

const major = (root: number): SoundKey => ({ root, mode: 'major' })
const minor = (root: number): SoundKey => ({ root, mode: 'minor' })

interface Played {
  readonly preset: string
  readonly family: SoundFamily
  readonly key: SoundKey
  readonly tempo: number
  readonly beats: number
  readonly strokes: readonly Stroke[]
}

const PLAYED: Readonly<Record<string, Played>> = {
  'line of a string bass': {
    preset: 'thumbed-neck-bass',
    family: 'bass',
    key: minor(4),
    tempo: 96,
    beats: 8,
    strokes: run(0.5, 0.9, [28, 0, 28, 31, 35, 0, 33, 31, 28, 0, 28, 35, 40, 35, 31, 30]),
  },
  'line of an acid bass': {
    preset: 'acid-console-line',
    family: 'bass',
    key: minor(9),
    tempo: 128,
    beats: 4,
    strokes: run(0.25, 0.6, [33, 33, 45, 33, 36, 33, 40, 33, 33, 45, 40, 36, 33, 43, 36, 40]),
  },
  'broken chords of a harp': {
    preset: 'small-harp-room',
    family: 'pluck',
    key: major(0),
    tempo: 84,
    beats: 8,
    strokes: run(0.5, 0.9, [48, 55, 60, 64, 67, 64, 60, 55, 53, 57, 60, 65, 55, 59, 62, 67]),
  },
  'pattern of a marimba': {
    preset: 'short-wood-marimba',
    family: 'mallet',
    key: major(7),
    tempo: 112,
    beats: 8,
    strokes: run(
      0.25,
      0.5,
      [
        67, 0, 74, 71, 0, 67, 71, 0, 74, 0, 76, 74, 0, 71, 67, 0, 67, 0, 74, 71, 0, 67, 71, 0, 72,
        0, 74, 71, 0, 69, 66, 0,
      ],
    ),
  },
  'line of a flute': {
    preset: 'flute-small-room',
    family: 'winds',
    key: minor(2),
    tempo: 72,
    beats: 8,
    strokes: [
      [0, 1.4, 74, 0.8],
      [1.5, 0.45, 77, 0.7],
      [2, 0.9, 81, 0.8],
      [3, 0.45, 79, 0.7],
      [3.5, 0.45, 77, 0.7],
      [4, 1.4, 76, 0.8],
      [5.5, 0.45, 73, 0.7],
      [6, 1.8, 74, 0.8],
    ],
  },
  'picking of a guitar': {
    preset: 'flatpick-chamber',
    family: 'guitar',
    key: major(9),
    tempo: 100,
    beats: 8,
    strokes: run(0.5, 1.6, [45, 57, 61, 64, 45, 61, 64, 69, 50, 57, 62, 66, 52, 56, 59, 64]),
  },
  'tune of a piano': {
    preset: 'close-felt-piano',
    family: 'piano',
    key: major(5),
    tempo: 66,
    beats: 8,
    strokes: [...run(1, 0.95, [65, 69, 72, 69, 70, 67, 64, 65]), ...run(2, 0.95, [41, 48, 46, 41])],
  },
  'chords of an organ': {
    preset: 'small-chamber-organ',
    family: 'organ',
    key: minor(0),
    tempo: 90,
    beats: 16,
    strokes: changes(4, 1, 0.95, [
      [48, 60, 63, 67],
      [53, 60, 65, 68],
      [55, 59, 62, 67],
      [48, 60, 63, 67],
    ]),
  },
  'chords of tines': {
    preset: 'dry-booth-tines',
    family: 'keys',
    key: major(10),
    tempo: 88,
    beats: 16,
    strokes: changes(4, 2, 0.8, [
      [46, 58, 62, 65],
      [43, 58, 62, 67],
      [51, 58, 63, 67],
      [53, 57, 60, 65],
    ]),
  },
  'chords of an upright piano': {
    preset: 'dark-wood-upright',
    family: 'piano',
    key: major(2),
    tempo: 120,
    beats: 16,
    strokes: changes(4, 4, 0.7, [
      [50, 57, 62, 66],
      [45, 57, 61, 64],
      [47, 59, 62, 66],
      [43, 59, 62, 67],
    ]),
  },
  'stabs of brass off the beat': {
    preset: 'aurora-quick-brass-section',
    family: 'brass',
    key: minor(9),
    tempo: 124,
    beats: 8,
    strokes: changes(1, 1, 0.4, [
      [57, 60, 64],
      [57, 60, 64],
      [57, 60, 64],
      [57, 60, 64],
      [53, 57, 60],
      [53, 57, 60],
      [52, 56, 59],
      [57, 60, 64],
    ]).map(([at, hold, key, gain]) => [at + 0.5, hold, key, gain] as const),
  },
  'chords of slow strings': {
    preset: 'viola-rank-room',
    family: 'strings',
    key: major(3),
    tempo: 76,
    beats: 16,
    strokes: changes(4, 1, 1, [
      [51, 58, 63, 67],
      [48, 60, 63, 67],
      [56, 60, 63, 68],
      [58, 62, 65, 70],
    ]),
  },
  'strumming of a guitar': {
    preset: 'bridge-pickup-plate',
    family: 'guitar',
    key: major(7),
    tempo: 104,
    beats: 8,
    strokes: changes(2, 4, 0.8, [
      [43, 50, 55, 59, 62],
      [48, 52, 55, 60, 64],
      [50, 57, 62, 66],
      [43, 50, 55, 59, 62],
    ]),
  },
}

/** What is held through, on what, for how long. One key alone is a note and not a key. */
const HELD: readonly (readonly [
  preset: string,
  family: SoundFamily,
  seconds: number,
  key: SoundKey | undefined,
  ...notes: number[],
])[] = [
  ['gathered-unison', 'pad', 8, minor(9), 45, 57, 60, 64],
  ['quartet-on-ee', 'choir', 6, major(0), 48, 55, 60, 64],
  ['dusk-soft-brass', 'pad', 5.3, minor(6), 42, 54, 57, 61],
  ['still-vowel-choir', 'choir', 7, major(10), 46, 58, 62, 65],
  ['flame-organ-candle-flute-chapel', 'winds', 5, major(4), 52, 59, 64, 68],
  ['saw-table-strings', 'strings', 4, undefined, 50],
  ['close-bow', 'strings', 4.5, undefined, 43],
  ['small-chamber-organ', 'organ', 3, undefined, 57],
]

export const phraseRecipes = (): SetRecipe[] => [
  ...Object.entries(PLAYED).map(
    ([name, { preset, family, key, tempo, beats, strokes }]): SetRecipe => ({
      is: { name: `${name} at ${tempo}`, family, loop: true, key, tempo, beats },
      patch: bankPatch(preset),
      play: inBeats(beats, tempo, strokes),
    }),
  ),
  ...HELD.map(([preset, family, seconds, key, ...notes]): SetRecipe => ({
    is: {
      name: `${preset} held on ${notes.join(' ')}`,
      family,
      loop: true,
      ...(key ? { key } : { note: notes[0] }),
    },
    patch: bankPatch(preset),
    play: heldRound(seconds, notes),
  })),
]
