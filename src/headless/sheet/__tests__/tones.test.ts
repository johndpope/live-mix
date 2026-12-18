import { describe, expect, test } from 'vitest'

import { type PlanarAudio } from '../../../core/render/encode'
import { hiss, take } from '../../__tests__/piece-support'
import { tonesOf } from '../tones'
import { type KeyTone } from '../types'

const A3 = 57
const HZ = 220

/** Partials as [times the key, how loud], each dying away as a string does. */
const partials =
  (...all: readonly (readonly [ratio: number, gain: number])[]) =>
  (sec: number): number =>
    all.reduce((sum, [ratio, gain]) => sum + gain * Math.sin(2 * Math.PI * HZ * ratio * sec), 0) *
    0.2 *
    Math.exp(-sec)

/** A tone and its overtones, each as many times softer as it is higher. */
const row = (ratio: number, gain = 1, count = 8): [number, number][] =>
  Array.from({ length: count }, (_, i) => [ratio * (i + 1), gain / (i + 1)])

const SECONDS = 1.2
const heard = (...all: readonly (readonly [number, number])[]): number[] =>
  tonesOf(take(SECONDS, partials(...all)), A3).map(
    ({ semitones }) => Math.round(semitones * 10) / 10 + 0,
  )

describe('what a key sounds', () => {
  test('is the key, for a tone with its overtones', () => {
    const [first, ...others] = tonesOf(take(SECONDS, partials(...row(1))), A3)
    expect(others).toEqual([])
    expect(first.semitones).toBeCloseTo(0, 2)
    expect(first.strength).toBe(1)
    expect(first.sure).toBeGreaterThan(0.9)
  })

  test('tells how far it is out of tune', () => {
    // 25 cents up.
    const [tone] = tonesOf(take(SECONDS, partials(...row(2 ** (0.25 / 12)))), A3)
    expect(tone.semitones).toBeCloseTo(0.25, 2)
  })

  test('is the key where its lowest partial is missing, or the softest', () => {
    expect(heard([2, 1], [3, 0.8], [4, 0.6], [5, 0.5])).toEqual([0])
    expect(heard([1, 0.05], [2, 0.3], [3, 1], [4, 0.4], [5, 0.4])).toEqual([0])
  })

  test('is the key where the loud partials are those of its octave, and others say that it is not', () => {
    // As a low string sounds in a body that is too small for it.
    const low = [0.02, 0.56, 0.35, 1, 0.11, 0.13, 0.11, 0.16]
    const played = (gains: readonly number[]) =>
      heard(...gains.map((gain, i): [number, number] => [i + 1, gain]))
    expect(played(low)).toEqual([0])
    // With nothing of the others it is the octave.
    expect(played(low.map((gain, i) => (i % 2 ? gain : gain / 100)))).toEqual([12])
  })

  test('is one tone where several beat with each other', () => {
    const cents = (by: number): number => 2 ** (by / 1200)
    expect(heard(...row(cents(-14)), ...row(1), ...row(cents(14)))).toEqual([0])
  })

  test('is one tone where a hand shakes it', () => {
    // 30 cents up and down, five and a half times a second.
    const shaken = (sec: number): number =>
      sec + ((2 ** (30 / 1200) - 1) / (2 * Math.PI * 5.5)) * Math.sin(2 * Math.PI * 5.5 * sec)
    const sound = take(SECONDS, (sec) => {
      const at = shaken(sec)
      return row(1).reduce(
        (sum, [n, gain]) => sum + 0.1 * gain * Math.sin(2 * Math.PI * HZ * n * at),
        0,
      )
    })
    expect(tonesOf(sound, A3).map(({ semitones }) => Math.round(semitones))).toEqual([0])
  })
})

describe('an instrument that sounds something else', () => {
  test('an octave under its key', () => {
    expect(heard(...row(0.5))).toEqual([-12])
  })

  test('an octave over its key', () => {
    expect(heard(...row(2))).toEqual([12])
  })

  test('five semitones over it, as a recording does that lies on the wrong key', () => {
    expect(heard(...row(2 ** (5 / 12)))).toEqual([5])
  })

  test('a fifth over it as well', () => {
    const tones = tonesOf(take(SECONDS, partials(...row(1), ...row(1.5, 0.5))), A3)
    expect(tones.map(({ semitones }) => Math.round(semitones * 100) / 100)).toEqual([0, 7.02])
    // Half as loud are 6 dB less, and those are 10 to the power of -6/40 of the strength.
    expect(tones[1].strength).toBeGreaterThan(0.6)
    expect(tones[1].strength).toBeLessThan(0.8)
  })

  test('a third and a fifth as well, as a chord on every key does', () => {
    expect(heard(...row(1), ...row(2 ** (3 / 12)), ...row(2 ** (7 / 12)))).toEqual([0, 3, 7])
  })

  test('an octave under it as well', () => {
    expect(heard(...row(1), [0.5, 0.8])).toEqual([0, -12])
  })

  test('is one tone where a hand shakes it by a semitone', () => {
    // Up and down by 80 cents, six times a second: what is heard goes from a semitone under it to one over it.
    const wide = (2 ** (80 / 1200) - 1) / (2 * Math.PI * 6)
    const sound = take(SECONDS, (sec) => {
      const at = sec + wide * Math.sin(2 * Math.PI * 6 * sec)
      return row(2).reduce(
        (sum, [n, gain]) => sum + 0.1 * gain * Math.sin(2 * Math.PI * HZ * n * at),
        0,
      )
    })
    expect(tonesOf(sound, A3 + 12).map(({ semitones }) => Math.round(semitones))).toEqual([0])
  })

  test('has no tone of its own where a bar is struck, whose second partial is gone at once', () => {
    // A bar of metal: 2.76 times its note, as loud as that and over after a tenth of a second.
    const bar = take(
      SECONDS,
      (sec) =>
        0.3 * Math.sin(2 * Math.PI * HZ * sec) * Math.exp(-sec) +
        0.6 * Math.sin(2 * Math.PI * HZ * 2.76 * sec) * Math.exp(-sec / 0.08),
    )
    expect(tonesOf(bar, A3).map(({ semitones }) => Math.round(semitones))).toEqual([0])
  })

  test('has none where a bar rings on at 2.76 times its note, which is no octave of any tone', () => {
    expect(heard([1, 1], [2.76, 0.8], [5.4, 0.5])).toEqual([0])
  })

  test('has none that is not there itself, where two partials of a gong happen to be a fifth apart', () => {
    expect(heard([1, 1], [2.38, 0.6], [3.57, 0.6])).toEqual([0])
  })

  test('is the key where one high partial lies near a multiple of it and all between are missing', () => {
    expect(heard([1, 1], [2.76, 1.1], [8.0, 0.2])).toEqual([0])
  })

  test('is not told by what lies high over it, where any partial is near to one of its own', () => {
    expect(heard(...row(1), [13.4, 0.6], [15.5, 0.5])).toEqual([0])
  })

  test('has nothing of a tone that is hardly there', () => {
    // 26 dB under it.
    expect(heard(...row(1), ...row(1.5, 0.05))).toEqual([0])
  })
})

/** What is on the left and what is on the right, at each second. */
const stereo = (left: (sec: number) => number, right: (sec: number) => number): PlanarAudio => {
  const [one, other] = [take(SECONDS, left), take(SECONDS, right)]
  return { channels: [...one.channels, ...other.channels], sampleRate: one.sampleRate }
}
const over = (semitones: number): number => 2 ** (semitones / 12)
/** The tones in whole half steps from the key. */
const wholeOf = (tones: readonly KeyTone[]): number[] =>
  tones.map(({ semitones }) => Math.round(semitones) + 0)

describe('a key that sounds two notes at once', () => {
  test.each([
    [3, 0],
    [4, -5],
    [6, -5],
    [8, -10],
    [-8, -5],
    [10, -10],
    [-11, 0],
  ])('has the one %i half steps from it, %i dB beside it', (semitones, db) => {
    const sound = partials(...row(1), ...row(over(semitones), 10 ** (db / 20)))
    const tones = tonesOf(take(SECONDS, sound), A3)
    expect(wholeOf(tones)).toEqual([0, semitones])
    // A low one is heard as softer than it is, by up to 3.4 dB here, and partials
    // of the two that lie on one another are counted for one of them.
    expect(40 * Math.log10(tones[1].strength)).toBeGreaterThan(db - 4)
    expect(40 * Math.log10(tones[1].strength)).toBeLessThan(db + 2.5)
  })

  test('tells that its own comes late, after another', () => {
    // A minor sixth under it at once, and the note itself 80 ms later.
    const [false_, own] = [partials(...row(over(-8))), partials(...row(1))]
    const sound = take(SECONDS, (sec) => false_(sec) + (sec < 0.08 ? 0 : own(sec - 0.08)))
    const tones = tonesOf(sound, A3)
    expect(wholeOf(tones)).toEqual([0, -8])
    expect(tones[0].late).toBeGreaterThan(0.06)
    expect(tones[0].late).toBeLessThan(0.1)
    expect(tones[1].late).toBe(0)
  })

  test('has both where the second is over long before the first', () => {
    // It is 17 dB softer after 0.3 s, and 58 dB after a second.
    const [long, short] = [partials(...row(1)), partials(...row(over(5)))]
    const sound = take(SECONDS, (sec) => long(sec) + short(sec) * Math.exp(-sec / 0.15))
    expect(wholeOf(tonesOf(sound, A3))).toEqual([0, 5])
  })

  test('has one where the second comes when the first is over, which is another stroke', () => {
    const [first, second] = [partials(...row(1)), partials(...row(over(3)))]
    const sound = take(SECONDS, (sec) =>
      sec < 0.6 ? first(sec) * Math.exp(-sec / 0.03) : second(sec - 0.6),
    )
    expect(tonesOf(sound, A3)).toHaveLength(1)
  })
})

describe('a tone on two sides', () => {
  const [tone, other] = [partials(...row(1)), partials(...row(over(-8)))]

  test('loses nothing where both are the same, and half where it is on one of them', () => {
    expect(tonesOf(stereo(tone, tone), A3)[0].lost).toBeCloseTo(0, 1)
    expect(
      tonesOf(
        stereo(tone, () => 0),
        A3,
      )[0].lost,
    ).toBeCloseTo(3.01, 1)
    expect(tonesOf(take(SECONDS, tone), A3)[0].lost).toBe(0)
  })

  test('is heard where one side is the other turned over, and says that it goes where they are added', () => {
    const sound = stereo(
      (sec) => other(sec) + tone(sec),
      (sec) => other(sec) - tone(sec),
    )
    const [own, false_] = tonesOf(sound, A3)
    expect(wholeOf([own, false_])).toEqual([0, -8])
    expect(own.strength).toBeGreaterThan(0.9)
    // The eighth partial of the other lies 14 cents beside its fifth, so 18 dB are lost and not all.
    expect(own.lost).toBeGreaterThan(15)
    expect(false_.lost).toBeLessThan(1)
  })
})

describe('one note that has more to it', () => {
  test('is one where a drum falls to it from an octave over it', () => {
    // Its pitch is the key's times 1 + exp(-t / 20 ms).
    const fall = (sec: number): number => sec + 0.02 * (1 - Math.exp(-sec / 0.02))
    const drum = take(
      SECONDS,
      (sec) => 0.5 * Math.sin(2 * Math.PI * (HZ / 4) * fall(sec)) * Math.exp(-3 * sec),
    )
    expect(wholeOf(tonesOf(drum, A3 - 24))).toEqual([0])
  })

  test('is one where its body rings at a height of its own, 14 dB under it', () => {
    expect(heard(...row(1), [1.37, 0.24])).toEqual([0])
  })

  test('is one where it is driven', () => {
    const driven = (sec: number): number =>
      0.3 * Math.tanh(6 * Math.sin(2 * Math.PI * HZ * sec)) * Math.exp(-sec)
    expect(wholeOf(tonesOf(take(SECONDS, driven), A3))).toEqual([0])
  })

  test('is told of a sound that is over after a fifth of a second', () => {
    const [tone, ...others] = tonesOf(take(0.2, partials(...row(1))), A3)
    expect(Math.abs(tone.semitones)).toBeLessThan(0.1)
    expect(others).toEqual([])
  })
})

describe('a bell', () => {
  /** The partials of a tuned bell beside the note it is called by, which is its second: hum, prime, tierce, quint, nominal. */
  const bell = (of: number): [number, number][] =>
    (
      [
        [0.5, 0.4],
        [1, 1],
        [1.2, 0.9],
        [1.5, 0.15],
        [2, 0.8],
        [2.5, 0.2],
        [2.67, 0.2],
        [3, 0.35],
        [4, 0.25],
      ] as const
    ).map(([ratio, gain]) => [ratio * of, gain])

  test('sounds a minor third over its note as well', () => {
    const tones = heard(...bell(1))
    expect(tones[0]).toBe(0)
    // Its hum lies an octave under the note, and is no other one.
    expect(tones.filter((tone) => Math.abs(tone % 12) > 0.3)).toEqual([3.2])
  })

  test('is less sure of a tone of one partial than of the note', () => {
    const [note, third] = tonesOf(take(SECONDS, partials(...bell(1))), A3)
    expect(note.sure).toBeGreaterThan(0.8)
    expect(third.sure).toBeLessThan(note.sure)
  })

  test('that was taken for its third sounds a minor third under its key', () => {
    const [first] = heard(...bell(1 / 1.2))
    // In some octave: -3.2, or that less twelve.
    expect(Math.abs(((((first + 3.2) % 12) + 12) % 12) - 0)).toBeLessThan(0.3)
  })
})

describe('what has no tone', () => {
  test('is noise', () => {
    expect(tonesOf(take(SECONDS, hiss(0.3)), A3)).toEqual([])
  })

  test('is noise that a soft partial stands out of, as a drum may have', () => {
    // 22 dB under all of the noise: a listener is told no note by it.
    const [air, tone] = [hiss(0.3), partials([1, 0.12])]
    expect(
      tonesOf(
        take(SECONDS, (sec) => air() + tone(sec)),
        A3,
      ),
    ).toEqual([])
  })

  test('and silence', () => {
    expect(
      tonesOf(
        take(SECONDS, () => 0),
        A3,
      ),
    ).toEqual([])
  })

  test('a thud before a tone is none of its own', () => {
    const thud = (sec: number): number =>
      0.5 * Math.exp(-sec / 0.03) * Math.sin(2 * Math.PI * 95 * sec)
    const tone = partials(...row(1))
    const sound = take(SECONDS, (sec) => tone(sec) + thud(sec))
    expect(tonesOf(sound, A3).map(({ semitones }) => Math.round(semitones))).toEqual([0])
  })

  test('breath around a tone is none either', () => {
    const [air, tone] = [hiss(0.06), partials(...row(1))]
    const sound = take(SECONDS, (sec) => tone(sec) + air())
    expect(tonesOf(sound, A3).map(({ semitones }) => Math.round(semitones))).toEqual([0])
  })
})
