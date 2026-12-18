// What is learnt of an instrument from the notes it is given, where that is
// hard to see: a sound that swells, one whose overtones lie beside the keys, a
// bell, and two low keys of one hand.

import { describe, expect, it, vi } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type HeardTone, hearTones, type PartTones } from '../report/tones'
import { hzOf } from '../report/tones-figures'
import { isForeign } from '../report/tones-strokes'
import { givenOf, heardIn, type MadeOf, type MadeTone, noiseOn, soundOf } from './harmony-support'

vi.setConfig({ testTimeout: 30_000 })

/** Eight keys, one every two beats, each held for so many. */
const keysHeld = (beats: number): MadeTone[] =>
  [60, 62, 64, 67, 69, 64, 62, 60].map((note, n) => [note, 2 * n, beats])
/** The same keys so many half steps away, made of something else. */
const over = (keys: readonly MadeTone[], by: number, of: MadeOf): MadeTone[] =>
  keys.map(([note, beat, beats]) => [note + by, beat, beats, of])
const addsOf = ({ adds }: PartTones): string[] =>
  adds.map(({ what, by }) => `${what} ${by.toFixed(1)}`)
const notesOf = ({ tones }: PartTones): number[] =>
  [...tones].sort((a, b) => a.from - b.from || a.note - b.note).map(({ note }) => Math.round(note))
const loudest = ({ level }: HeardTone): number => Math.max(...level)
/** A sound with a breath of noise in it, so loud from its lowest to its highest point. */
function breathing(sides: readonly Float32Array[], loud: number): Float32Array[] {
  const random = seededRandom(1, 'the breath of a bell')
  return sides.map((side) => side.map((each) => each + loud * (random() - 0.5)))
}

describe('what an instrument sounds with its keys', () => {
  it('is a second note too where the written one is still coming up', () => {
    // Strokes of a third of a second, in which the written note rises by 20 dB.
    const keys = keysHeld(0.7)
    const swells = over(keys, 0, { gain: 0.02, dies: -60 })
    expect(addsOf(heardIn([...swells, ...over(keys, -6, { gain: 0.05 })], keys))).toEqual([
      'second -6.0',
    ])
  })

  it('is a second note too where that comes in only once its key was held for a while', () => {
    const keys = keysHeld(1.8)
    const later = keys.map(([note, beat]): MadeTone => [note - 6, beat + 1.1, 0.7, { gain: 0.05 }])
    expect(addsOf(heardIn([...keys, ...later], keys))).toEqual(['second -6.0'])
  })

  it('is none that comes with only some of a few notes, as in a breath, and one where there are many of them', () => {
    // A soft tone three half steps over five keys of twelve.
    const heardWith = (count: number): PartTones => {
      const keys = Array.from({ length: count }, (_, n): MadeTone => [
        60 + ((5 * n) % 12),
        2 * n,
        1.8,
      ])
      const some = keys.filter((_, n) => n % 12 < 5)
      const tones = [...keys, ...over(some, 3, { gain: 0.03, partials: 1 })]
      return hearTones({ sides: soundOf(tones, { beats: 2 * count }), notes: givenOf(keys) })
    }
    expect(addsOf(heardWith(12))).toEqual([])
    expect(addsOf(heardWith(36))).toEqual(['second 3.0'])
  })

  it('is reckoned from where the lowest partials of its notes are, and not from those that lie beside the keys', () => {
    // The fourth partial of this sound is half a half step sharp.
    const keys = keysHeld(1.8)
    const sharp = over(keys, 0, { gain: 0.05, partials: [1, 4.13] })
    const { adds, lean } = heardIn([...sharp, ...over(keys, -9, { gain: 0.03, partials: 1 })], keys)
    expect(Math.abs(lean)).toBeLessThan(0.05)
    expect(adds.map(({ what, by }) => `${what} ${by.toFixed(1)}`)).toEqual(['second -9.0'])
  })

  it('is another key where a bell is tuned to one, whose partials are near those of any key', () => {
    // The octave of what sounds is a half step under that of the key, and a high partial lies on the fifth one of the key.
    const keys = keysHeld(1.8)
    const bell = [
      ...over(keys, -1, { gain: 0.05, partials: [1, 2.01], dies: 10 }),
      ...over(keys, -1, { gain: 0.03, partials: [2.76, 5.3], dies: 25 }),
    ]
    const heard = hearTones({ sides: breathing(soundOf(bell), 0.004), notes: givenOf(keys) })
    expect(addsOf(heard)).toEqual(['moved -1.0'])
    expect(notesOf(heard)).toEqual(keys.map(([note]) => note - 1))
  })

  it('is another key where it is tuned to one a whole step away, whose flank is no swing of the notes', () => {
    // No key comes a whole step over the one before, whose sound is still in the room.
    const keys = [60, 61, 64, 65, 68, 69, 72].map((note, n): MadeTone => [note, 2 * n, 1.8])
    const heard = hearTones({
      sides: breathing(soundOf(over(keys, -2, { gain: 0.1, dies: 6 })), 0.04),
      notes: givenOf(keys),
    })
    expect(addsOf(heard)).toEqual(['moved -2.0'])
    expect(notesOf(heard)).toEqual(keys.map(([note]) => note - 2))
  })

  it('is no other key where the sound has its own and something louder beside it', () => {
    // A bell with a loud partial a sixth over its note, and that note as well.
    const keys = keysHeld(1.8)
    const bell = [
      ...over(keys, 0, { gain: 0.03, partials: [1, 2], dies: 10 }),
      ...over(keys, 8.7, { gain: 0.06, partials: 1, dies: 10 }),
    ]
    expect(heardIn(bell, keys).adds.filter(({ what }) => what === 'moved')).toEqual([])
  })

  it('is no other key where only some of the notes have something louder there', () => {
    // A bass whose body pulls the first partial of two of its keys down, and knocks a sixth under them.
    const keys: readonly MadeTone[] = [45, 36, 46, 43, 45, 41, 46, 40].map((note, n) => [
      note,
      2 * n,
      1.8,
    ])
    const bass = keys.flatMap(([note, beat, beats]): MadeTone[] =>
      note >= 45
        ? [
            [note - 0.45, beat, beats, { partials: 1 }],
            [note - 9.1, beat, beats, { gain: 0.03, partials: 1, dies: 50 }],
          ]
        : [[note, beat, beats]],
    )
    const heard = heardIn(bass, keys)
    expect(addsOf(heard)).toEqual([])
    expect(notesOf(heard)).toEqual(keys.map(([note]) => note))
  })
})

describe('a note that is given', () => {
  it('is as high as its first partial says where that lies nearer to its key, whatever is struck with it', () => {
    // Two overtones 30 cents sharp that are as loud, and a far louder one that is soon over.
    const sounds: readonly MadeTone[] = [
      [57, 0, 8, { gain: 0.02, partials: [1, 2.035, 3.0525] }],
      [57, 0, 2, { gain: 0.2, partials: [4] }],
    ]
    const { tones } = heardIn(sounds, [[57, 0, 8]])
    expect(tones.map(({ note }) => note.toFixed(1))).toEqual(['57.0'])
  })
})

describe('a line beside a note that is given', () => {
  it('is none of its partials where it lies too far beside all of them, or over the twenty-fourth', () => {
    const isForeignAt = (times: number, cents: number, swings = 0): boolean =>
      isForeign(hzOf(40) * times * 2 ** (cents / 1200), [100, 40], swings)
    // At 247 Hz a look tells what is 9 cents apart, and 30 more are let go by.
    const near = [-40, -38, 38, 40].map((cents) => isForeignAt(3, cents))
    expect(near).toEqual([true, false, false, true])
    // A part that swings may be further off, and so may the tenth partial and those over it.
    expect([50, 52].map((cents) => isForeignAt(3, cents, 12))).toEqual([false, true])
    expect([41, 43].map((cents) => isForeignAt(12, cents))).toEqual([false, true])
    expect([24, 25].map((times) => isForeignAt(times, 0))).toEqual([false, true])
  })
})

describe('a note that dies away while its key is held', () => {
  it('is heard, for as long as it sounds', () => {
    // Plucked, and gone after a second of the four that it is held.
    const plucked: readonly MadeTone[] = [
      [33, 0, 8, { dies: 60 }],
      [31, 8, 8, { dies: 60 }],
    ]
    const heard = heardIn(plucked, plucked)
    expect(notesOf(heard)).toEqual([33, 31])
    for (const { level, isSure } of heard.tones) {
      expect(isSure).toBe(true)
      expect(level[20]).toBeGreaterThan(Math.max(...level) - 40)
      expect(level[80]).toBeLessThan(Math.max(...level) - 40)
    }
  })

  it('is not, where there is no more of it than a knock as its key is struck', () => {
    const sounds: readonly MadeTone[] = [
      [57, 0, 8],
      [57, 8, 8],
    ]
    const knocks = noiseOn([0, 8])
    const sides = soundOf(sounds).map((side, i) => side.map((each, n) => each + knocks[i][n]))
    const notes = givenOf([...sounds, [52, 0, 8], [52, 8, 8]])
    expect(notesOf(hearTones({ sides, notes }))).toEqual([57, 57])
  })
})

describe('two low keys of one hand', () => {
  it('are as loud as each is by itself, though no look can tell their lowest partials apart', () => {
    for (const [low, high] of [
      [42, 43],
      [36, 38],
    ]) {
      const both: readonly MadeTone[] = [
        [low, 0, 8],
        [high, 0, 8],
      ]
      const [one, other] = [...heardIn(both, both).tones].sort((a, b) => a.note - b.note)
      expect([one.note, other.note].map(Math.round)).toEqual([low, high])
      const [alone] = heardIn([both[0]], [both[0]]).tones
      expect(Math.abs(loudest(one) - loudest(other))).toBeLessThan(4)
      expect(Math.abs(loudest(one) - loudest(alone))).toBeLessThan(4)
    }
  })

  it('are not made alike where one of them is soft', () => {
    const both: readonly MadeTone[] = [
      [42, 0, 8],
      [43, 0, 8, { gain: 0.1 * 10 ** (-20 / 20) }],
    ]
    const [one, other] = [...heardIn(both, both).tones].sort((a, b) => a.note - b.note)
    expect(loudest(one) - loudest(other)).toBeGreaterThan(14)
  })
})
