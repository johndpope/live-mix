// The drums of the labelled set: every drum of the three stock kits struck
// once, and patterns of them played round at tempos from 62 to 178.
//
// A kit's drums are where they are on every kit for the kick, the snare, the
// rim, the hats, the shaker and the clap. The other four keys are another
// drum on each (a tom on one is a conga on the next), so one pattern is
// another groove on another kit.

import { type PatchDevice } from '../../../core/devices/patch'
import { KIT_INSTRUMENTS } from '../../../dsp/factory/kits'
import { CLUB, FAULT, KIT, row, type Row } from '../../../dsp/factory/sounds/rhythm'
import { type SoundFamily } from '../../types'
import { inBars, madePatch, type SetRecipe, struck } from './set-recipe'

const [SOFT_KIT, FAULTS, CLUB_KIT] = KIT_INSTRUMENTS

/** What each key of a kit is, from C up, and how long it is left to ring. */
const DRUMS: Readonly<Record<string, readonly (readonly [string, SoundFamily, number])[]>> = {
  [SOFT_KIT]: [
    ['kick', 'kick', 1.2],
    ['sub', 'kick', 2.5],
    ['snare', 'snare', 1],
    ['brush', 'snare', 1],
    ['rim', 'rim', 0.6],
    ['closed hat', 'hat', 0.6],
    ['shaker', 'shaker', 0.6],
    ['open hat', 'hat', 1.5],
    ['clap', 'clap', 1],
    ['low tom', 'tom', 1.5],
    ['tick', 'percussion', 0.6],
    ['high tom', 'tom', 1.5],
  ],
  [FAULTS]: [
    ['click', 'effect', 0.5],
    ['double click', 'effect', 0.5],
    ['pop', 'effect', 0.5],
    ['crackle', 'texture', 1],
    ['pip', 'effect', 0.6],
    ['cut of noise', 'noise', 0.6],
    ['static', 'noise', 1],
    ['buzz', 'effect', 0.8],
    ['zap', 'effect', 0.8],
    ['chirp', 'effect', 0.8],
    ['stutter', 'effect', 1],
    ['bit', 'effect', 0.8],
  ],
  [CLUB_KIT]: [
    ['kick', 'kick', 1.2],
    ['crash', 'cymbal', 3],
    ['snare', 'snare', 1],
    ['ride', 'cymbal', 2.5],
    ['rim', 'rim', 0.6],
    ['closed hat', 'hat', 0.6],
    ['shaker', 'shaker', 0.6],
    ['open hat', 'hat', 1.5],
    ['clap', 'clap', 1],
    ['low conga', 'percussion', 1],
    ['cowbell', 'percussion', 1],
    ['high conga', 'percussion', 1],
  ],
}

/** Four characters to a kit that has them, taken in turn, so the set does not hold twelve drums of one. */
const kitOf = (kit: string, character: number): PatchDevice => ({
  deviceId: kit,
  params: kit === FAULTS ? { length: 0.8 + 0.2 * character } : { kit: character },
})

export const drumRecipes = (): SetRecipe[] =>
  Object.entries(DRUMS).flatMap(([kit, drums]) =>
    drums.map(([drum, family, longestSec], key) => ({
      is: { name: `${kit} ${drum}`, family, loop: false },
      patch: madePatch(`${kit}-${key}`, kitOf(kit, key % 4)),
      play: struck(60 + key, 0.1, longestSec, key % 3 === 0 ? 1 : 0.8),
      cut: true,
    })),
  )

/** The patterns, by the bars each takes to come round. */
const GROOVES: Readonly<Record<string, { readonly bars: number; readonly rows: readonly Row[] }>> =
  {
    'kick on every beat': { bars: 1, rows: [row(KIT.kick, 'X... x... x... x...')] },
    'four on the floor': {
      bars: 1,
      rows: [
        row(KIT.kick, 'X... X... X... X...'),
        row(KIT.clap, '.... x... .... x...'),
        row(KIT.open, '..x. ..x. ..x. ..x.'),
      ],
    },
    backbeat: {
      bars: 1,
      rows: [
        row(KIT.kick, 'X... .... x.x. ....'),
        row(KIT.snare, '.... X... .... X...'),
        row(KIT.hat, 'x.o. x.o. x.o. x.o.'),
      ],
    },
    'hats alone': { bars: 1, rows: [row(KIT.hat, 'x.o. x.o. x.o. x.-.')] },
    'shaker alone': { bars: 1, rows: [row(KIT.shaker, 'X-o- x-o- X-o- x-oo')] },
    'threes against four': {
      bars: 1,
      rows: [row(KIT.tick, 'x..x ..x. ..x. x...'), row(KIT.kick, 'X... .... X... ....')],
    },
    'shuffle in twelve': {
      bars: 1,
      rows: [
        row(KIT.kick, 'X.. ... X.x ...', { per: 12 }),
        row(KIT.snare, '... X.. ... X..', { per: 12 }),
        row(KIT.hat, 'x.o x.o x.o x.o', { per: 12 }),
      ],
    },
    broken: {
      bars: 2,
      rows: [
        row(KIT.kick, 'X..x ..x. .... .... X.x. .... ..x. ....'),
        row(KIT.snare, '.... X..- .-.. X... .... X..- .-.. X.-.'),
        row(KIT.hat, 'x.x. x.x. x.x. x.x.'),
      ],
    },
    'half time': {
      bars: 2,
      rows: [
        row(KIT.kick, 'X... .... .... ..x. .x.. .... .... ....'),
        row(KIT.snare, '.... .... X... .... .... .... X... ....'),
        row(KIT.hat, 'o... o.-. o... o.-.'),
      ],
    },
    'sparse knock': {
      bars: 2,
      rows: [
        row(KIT.kick, 'X... .... .... .... .... .... .... ....'),
        row(KIT.rim, '.... .... x... .... .... .... x..o ....'),
      ],
    },
    heartbeat: { bars: 2, rows: [row(KIT.kick, 'X.x. .... .... ....')] },
    'one drop': {
      bars: 2,
      rows: [
        row(KIT.kick, '.... .... X... ....'),
        row(KIT.rim, '.... .... X... .... .... .... X... ..x.'),
        row(KIT.hat, 'o.x. o.x. o.x. o.x.', { swing: 0.2 }),
      ],
    },
    'swung sixteenths': {
      bars: 2,
      rows: [
        row(KIT.kick, 'X... ..x. ..X. .... X... ..x. .x.. ....', { swing: 0.3 }),
        row(KIT.snare, '.... X... .... X..-', { swing: 0.3 }),
        row(KIT.hat, 'x-o- x-o- x-o- x-o-', { swing: 0.3 }),
      ],
    },
    'toms answering': {
      bars: 2,
      rows: [
        row(KIT.lowTom, 'X... .... x..x .... X... .... ..x. ....'),
        row(KIT.highTom, '.... x... .... ..o. .... x... .... x.o.'),
      ],
    },
    congas: {
      bars: 2,
      rows: [
        row(CLUB.lowConga, '.... ..xx .... ..x. .... ..xx .... .x..'),
        row(CLUB.highConga, 'x..o .... x.o. x... x..o .... x.o. ..x.'),
        row(CLUB.shaker, 'o-o- o-o- o-o- o-o-'),
      ],
    },
    'waltz of four bars': {
      bars: 3,
      rows: [row(KIT.kick, 'X... .... ....'), row(KIT.hat, '.... x... x.o.')],
    },
    'fast break': {
      bars: 2,
      rows: [
        row(KIT.kick, 'X... .... ..X. .... X... .... .X.. ....'),
        row(KIT.snare, '.... X..- .-.. X... .... X..- .-.. X.-.'),
        row(KIT.brush, 'x.x. x.x. x.x. x.x.'),
      ],
    },
    'three bars and a fill': {
      bars: 4,
      rows: [
        row(
          KIT.kick,
          'X... ..x. X... .... X... ..x. X... .... X... ..x. X... .... X... .... .... ....',
        ),
        row(
          KIT.snare,
          '.... x... .... x... .... x... .... x... .... x... .... x... .... x.x. xxxx XXXX',
        ),
        row(
          KIT.hat,
          'x.x. x.x. x.x. x.x. x.x. x.x. x.x. x.x. x.x. x.x. x.x. x.x. x.x. x... .... ....',
        ),
      ],
    },
    faults: {
      bars: 2,
      rows: [
        row(FAULT.click, 'x.x. x.x. x.x. x.xx'),
        row(FAULT.pop, 'X... .... ..x. .... X... .... .... x...'),
        row(FAULT.cut, '.... x... .... x... .... x... .... x.x.'),
      ],
    },
    'few faults': {
      bars: 2,
      rows: [
        row(FAULT.pop, 'X... .... .... .... ..x. .... .... ....'),
        row(FAULT.static, '.... .... x... .... .... .... x... ....'),
        row(FAULT.bit, '.... .... .... ..o. .... .... .... ....'),
      ],
    },
  }

/** Which pattern on which kit, in which of its characters, how fast, over how many bars. */
type Line = readonly [groove: string, kit: string, character: number, tempo: number, bars: number]

const LINES: readonly Line[] = [
  ['kick on every beat', SOFT_KIT, 0, 120, 1],
  ['kick on every beat', CLUB_KIT, 1, 126, 2],
  ['four on the floor', CLUB_KIT, 0, 124, 1],
  ['four on the floor', CLUB_KIT, 3, 128, 2],
  ['four on the floor', SOFT_KIT, 2, 118, 4],
  ['four on the floor', CLUB_KIT, 2, 132, 1],
  ['backbeat', SOFT_KIT, 0, 84, 1],
  ['backbeat', SOFT_KIT, 2, 100, 2],
  ['backbeat', CLUB_KIT, 2, 92, 1],
  ['backbeat', SOFT_KIT, 3, 112, 4],
  ['backbeat', CLUB_KIT, 0, 76, 2],
  ['hats alone', SOFT_KIT, 2, 96, 1],
  ['hats alone', CLUB_KIT, 3, 140, 2],
  ['shaker alone', SOFT_KIT, 3, 105, 1],
  ['shaker alone', CLUB_KIT, 0, 88, 2],
  ['threes against four', SOFT_KIT, 2, 108, 1],
  ['threes against four', CLUB_KIT, 3, 98, 2],
  ['shuffle in twelve', SOFT_KIT, 0, 66, 1],
  ['shuffle in twelve', CLUB_KIT, 2, 110, 2],
  ['shuffle in twelve', SOFT_KIT, 1, 138, 2],
  ['broken', SOFT_KIT, 0, 94, 2],
  ['broken', CLUB_KIT, 2, 86, 2],
  ['broken', CLUB_KIT, 0, 134, 4],
  ['broken', SOFT_KIT, 3, 104, 2],
  ['half time', SOFT_KIT, 1, 70, 2],
  ['half time', CLUB_KIT, 1, 144, 2],
  ['half time', SOFT_KIT, 2, 150, 4],
  ['sparse knock', SOFT_KIT, 0, 74, 2],
  ['sparse knock', CLUB_KIT, 1, 62, 2],
  ['sparse knock', SOFT_KIT, 3, 90, 2],
  ['heartbeat', SOFT_KIT, 1, 64, 2],
  ['heartbeat', CLUB_KIT, 1, 80, 2],
  ['one drop', SOFT_KIT, 1, 72, 2],
  ['one drop', CLUB_KIT, 1, 78, 4],
  ['swung sixteenths', SOFT_KIT, 0, 82, 2],
  ['swung sixteenths', CLUB_KIT, 2, 91, 2],
  ['swung sixteenths', SOFT_KIT, 3, 102, 4],
  ['toms answering', SOFT_KIT, 0, 106, 2],
  ['toms answering', SOFT_KIT, 2, 130, 2],
  ['congas', CLUB_KIT, 0, 114, 2],
  ['congas', CLUB_KIT, 3, 122, 4],
  ['waltz of four bars', SOFT_KIT, 3, 116, 3],
  ['waltz of four bars', CLUB_KIT, 0, 160, 3],
  ['fast break', SOFT_KIT, 2, 172, 2],
  ['fast break', CLUB_KIT, 2, 165, 4],
  ['fast break', SOFT_KIT, 0, 178, 4],
  ['fast break', CLUB_KIT, 3, 174, 2],
  ['three bars and a fill', SOFT_KIT, 0, 95, 4],
  ['three bars and a fill', CLUB_KIT, 0, 125, 4],
  ['faults', FAULTS, 1, 93, 2],
  ['faults', FAULTS, 0, 135, 2],
  ['few faults', FAULTS, 3, 68, 2],
  ['few faults', FAULTS, 2, 155, 4],
]

export const beatRecipes = (): SetRecipe[] =>
  LINES.map(([groove, kit, character, tempo, bars]) => ({
    is: {
      name: `${groove} on ${kit} ${character} at ${tempo}, ${bars} bars`,
      family: 'beat',
      loop: true,
      tempo,
      beats: bars * 4,
    },
    patch: madePatch(`${kit}-${character}`, kitOf(kit, character)),
    play: inBars(bars, tempo, GROOVES[groove].rows),
  }))
