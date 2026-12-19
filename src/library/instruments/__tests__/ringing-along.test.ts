// A stroke whose neighbours ring along with it. Each is made by arithmetic, so
// how far the struck one is off its key is known from its making.

import { describe, expect, it, vi } from 'vitest'

import { seededRandom } from '../../../core/clips/chance'
import { hertz, laid, RATE, shaped, tone } from '../../__tests__/fixtures/made-audio'
import { strokeIn } from '../stroke'
import { centsOff, tongue, type Tongue } from './made-tongues'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000 })

const moved = (hz: number, cents: number): number => hz * 2 ** (cents / 1200)

/** How many cents from its key a tongue was heard, and how many it is by its making. */
function heard(key: number, cents: number, its: Omit<Tongue, 'hz'>) {
  const made: Tongue = { ...its, hz: moved(hertz(key), cents) }
  const { note, asSaid } = strokeIn([tongue(made, 2.5)], RATE, { said: key })
  const off = (its: number | undefined) => (its === undefined ? undefined : 100 * (its - key))
  return { note: off(note?.value), asSaid: off(asSaid), truth: cents + centsOff(made) }
}

describe('the note of one that others ring along with', () => {
  it('is its own, and not between it and what lies near its octave', () => {
    // Two tongues that ring louder than the struck one, near twice its note.
    for (const [key, cents, under, over] of [
      [58, 29, -58, 9],
      [61, -24, 47, -12],
      [66, 33, -65, -31],
    ]) {
      const hz = moved(hertz(key), cents)
      const { note, truth } = heard(key, cents, {
        along: [
          { hz: moved(2 * hz, under), db: 7, after: 0.02 },
          { hz: moved(2 * hz, over), db: 4, after: 0.03 },
          { hz: moved(hz, 440), db: -13 },
        ],
      })
      expect(Math.abs((note ?? NaN) - truth), `${key}`).toBeLessThan(3)
    }
  })

  it('is that of the one that was struck, where another that is as loud soon after lies beside it', () => {
    for (const [key, cents, beside, db, after] of [
      [70, 27, -77, -2.8, 0.06],
      [66, 34, -66, 0, 0.15],
      [62, -18, 72, -1.5, 0.08],
      [74, 8, -61, -3.5, 0.04],
      [57, 13, -61, -1.3, 0.1],
    ]) {
      const hz = moved(hertz(key), cents)
      const { note, truth } = heard(key, cents, {
        along: [
          { hz: moved(hz, beside), db, after },
          { hz: moved(hz, beside - 205), db: -9 },
        ],
      })
      expect(Math.abs((note ?? NaN) - truth), `${key}`).toBeLessThan(3)
    }
  })

  it('is left open where another begins with it that is nearly as loud, with the louder one told', () => {
    const hz = moved(hertz(68), 24)
    const along = [{ hz: moved(hz, -62), db: -1, after: 0.001 }]
    const made = tongue({ hz, along }, 2.5)
    const { note } = strokeIn([made], RATE)
    const { value = NaN, line = NaN } = note ?? {}
    expect(Math.abs(value - line)).toBeGreaterThan(0.1)
    expect(Math.abs(100 * (line - 68) - 24 - centsOff({ hz }))).toBeLessThan(3)
  })

  it('is its own where the body has a louder tone beside it that is over within a second', () => {
    for (const [key, cents, beside] of [
      [57, -18, -65],
      [70, 27, 80],
    ]) {
      const hz = moved(hertz(key), cents)
      const { note, truth } = heard(key, cents, {
        along: [{ hz: moved(hz, beside), db: 8, after: 0.001, rings: 0.9 }],
      })
      expect(Math.abs((note ?? NaN) - truth), `${key}`).toBeLessThan(3)
    }
  })

  it('is left open where nothing is struck and both come up slowly, as under a bow', () => {
    const lines = laid(2.5, [
      [0, tone(2.5, moved(440, 20), [[1, 0.3]])],
      [0, tone(2.5, moved(440, -25), [[1, 0.14]])],
    ])
    const { note } = strokeIn([shaped(lines, (at) => Math.min(1, at / 0.6))], RATE)
    const { value = NaN, line = NaN } = note ?? {}
    expect(Math.abs(100 * (line - 69) - 20)).toBeLessThan(3)
    expect(line - value).toBeGreaterThan(0.05)
  })

  it('is right for each of twenty on boxes of all kinds', () => {
    const random = seededRandom(11, 'boxes')
    const between = (low: number, high: number): number => low + (high - low) * random()
    const off = Array.from({ length: 20 }, (_, seed) => {
      const [key, cents] = [57 + Math.floor(between(0, 22)), between(-40, 40)]
      const hz = moved(hertz(key), cents)
      const side = random() < 0.5 ? -1 : 1
      const beside = side * between(55, 80)
      const { note, truth } = heard(key, cents, {
        ...{ seed, rings: between(3, 4.5) },
        along: [
          { hz: moved(hz, beside), db: between(-6, -1), after: between(0.03, 0.12) },
          { hz: moved(hz, beside + side * between(170, 230)), db: between(-12, -4) },
          { hz: moved(2 * hz, between(-65, 65)), db: between(-9, 6), after: 0.03 },
          { hz: 0.5 * hz, db: -34 },
        ],
      })
      return Math.abs((note ?? NaN) - truth)
    })
    expect(Math.max(...off)).toBeLessThan(3)
  })

  it('is the one that was said, where those that ring along lie as the partials of a lower one do', () => {
    // A box that is tuned to the notes of G: what is struck on it has the others at its sides.
    const others = [
      [55, 24, -6],
      [67, 18, -8],
      [71, 40, -9],
      [74, 5, -10],
    ] as const
    for (const [key, cents] of [
      [62, -12],
      [69, -33],
    ]) {
      const along = others.map(([note, off, db]) => ({ hz: moved(hertz(note), off), db }))
      const { note, asSaid, truth } = heard(key, cents, { along })
      expect(Math.abs((note ?? asSaid ?? NaN) - truth), `${key}`).toBeLessThan(3)
    }
    // A glass has tones in no row, and nobody can be sure of its note by them.
    const glass = tone(3, hertz(80.31), [
      [1, 0.3],
      [2.32, 0.2],
      [4.25, 0.12],
    ])
    const { note: unsure, asSaid } = strokeIn([glass], RATE, { said: 80 })
    expect(unsure?.sure ?? 0).toBeLessThan(0.6)
    expect(asSaid).toBeCloseTo(80.31, 1)
    // A low string with its third partial over all others is what it is, whatever it is said to be.
    const row = [0.1, 0.15, 0.3, 0.1, 0.06].map((gain, i): readonly [number, number] => [
      i + 1,
      gain,
    ])
    const { note } = strokeIn([tone(2, hertz(43), row)], RATE, { said: 62 })
    expect(Math.abs((note?.value ?? 0) - 43)).toBeLessThan(0.05)
  })

  it('stays between two that are played as one note, and with a row of partials that agree', () => {
    // Two reeds a little apart, which beat with each other from the first moment on.
    const reeds = laid(2, [
      [0, tone(2, moved(440, 9), [[1, 0.2]])],
      [0, tone(2, moved(440, -9), [[1, 0.2]])],
    ])
    expect(Math.abs(100 * ((strokeIn([reeds], RATE).note?.value ?? 0) - 69))).toBeLessThan(2)
    // A low string whose body draws its lowest partial down: the ear goes by the row above it.
    const row = [2, 3, 4, 5, 6, 7].map((h): readonly [number, number] => [h, 0.3 / h])
    const low = laid(2, [
      [0, tone(2, 55, row)],
      [0, tone(2, moved(55, -26), [[1, 0.1]])],
    ])
    const { note } = strokeIn([low], RATE)
    expect(Math.abs(100 * ((note?.value ?? 0) - 33))).toBeLessThan(6)
  })
})
