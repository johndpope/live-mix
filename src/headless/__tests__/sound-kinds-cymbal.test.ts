// A cymbal. What is measured is what tells it from a bell and from a hiss: that
// no tone of it stands far over its neighbours and yet all of them stay where they
// are, up to where hardly anybody hears them, that its highs are gone before its
// lows are and with no step in them, that a stick is heard in every stroke, that a
// crash opens up after it, that a soft stroke is darker, and that it is the same
// cymbal every time, struck at another spot.

import { describe, expect, it, vi } from 'vitest'

import { KINDS } from '../sound'
import { plate, type PlateStroke } from '../sound/shapes/plate'
import {
  apart,
  band,
  bright,
  decibels,
  heard,
  type Heard,
  lasting,
  levels,
  octaves,
  over,
  part,
  RATE,
  rendered,
  spectrum,
  turnsOf,
} from './sound-support'
import { standsOut } from './sound-tones'

// Seconds of a thousand tones take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 120_000 })

const PLACES = [{ where: 'bow' }, { where: 'bell' }, { where: 'edge' }]
/** At the rate of a file, where what lies over 12 kHz is there as well. */
const WHOLE = 48_000

const struck = (
  layer: object = {},
  more: object = {},
  variation = 0,
  sampleRate = RATE,
): Promise<Heard> =>
  rendered({ layers: { one: { kind: 'cymbal', ...layer } }, ...more }, { variation, sampleRate })

/** When it is loudest, in seconds. */
function loudestAt(sound: Heard): number {
  const all = levels(sound)
  return 0.005 * all.indexOf(Math.max(...all))
}

/** How far its first five thousandths of a second stand over what is left when the click is over, in dB. */
const clicks = ({ mid }: Heard): number =>
  decibels(mid.subarray(0, 0.005 * RATE)) - decibels(mid.subarray(0.03 * RATE, 0.08 * RATE))

/** The level between two frequencies for the tenth of a second from `at` on, in dB. */
const bandAt = (sound: Heard, at: number, low: number, high: number): number =>
  band(part(sound, at, at + 0.1), low, high)

/** When what lies between 3 and 8 kHz is at its loudest, in seconds. */
function opensAt(sound: Heard): number {
  const at = Array.from({ length: 25 }, (_, n) => 0.02 * n)
  const high = at.map((from) => bandAt(sound, from, 3000, 8000))
  return at[high.indexOf(Math.max(...high))]
}

/** What the stroke itself has between two frequencies, in dB: its first eight thousandths of a second. */
function atStroke({ mid, rate }: Heard, low: number, high: number): number {
  const count = Math.round(0.008 * rate)
  const stroke = new Float32Array(2 * count)
  // A stretch is looked at mostly in its middle, so that is where the stroke begins.
  stroke.set(mid.subarray(0, count), count)
  return band(heard(stroke, stroke, rate), low, high)
}

const meanOf = (x: readonly number[]): number => x.reduce((sum, each) => sum + each, 0) / x.length

/** How far two rows go up and down together: 1 for the same row, near 0 for two that have nothing in common. */
function together(a: readonly number[], b: readonly number[]): number {
  const [ma, mb] = [meanOf(a), meanOf(b)]
  const both = meanOf(a.map((each, n) => (each - ma) * (b[n] - mb)))
  const own = [a, b].map((x, n) => meanOf(x.map((each) => (each - [ma, mb][n]) ** 2)))
  return both / Math.sqrt(own[0] * own[1])
}

/** How alike two are in what rings on, line by line of the spectrum: 1 for the same plate, near 0 for two. */
function alike(one: Heard, other: Heard): number {
  const [a, b] = [one, other].map((sound) => {
    const { power, step } = spectrum(part(sound, 0.1, 1.4).mid, RATE)
    return Array.from({ length: 900 }, (_, n) => {
      const from = Math.round((1000 * 2 ** (n / 450)) / step)
      return Math.log(power.subarray(from, from + 4).reduce((sum, each) => sum + each, 1e-20))
    })
  })
  return together(a, b)
}

/** What there is between two frequencies, every five hertz of it, in dB. */
function linesIn(sound: Heard, low: number, high: number): number[] {
  const { power, step } = spectrum(sound.mid, sound.rate)
  return Array.from({ length: Math.floor((high - low) / 5) }, (_, n) => {
    const [from, to] = [n, n + 1].map((each) => Math.round((low + 5 * each) / step))
    const lines = power.subarray(from, Math.max(from + 1, to))
    return 10 * Math.log10(lines.reduce((sum, each) => sum + each, 1e-20))
  })
}

/** Whether what stands out between two frequencies is the same half a second later: near 1 for tones, near 0 for a hiss. */
function staying(sound: Heard, low: number, high: number): number {
  const [now, later] = [0.15, 0.6].map((at) => {
    const all = linesIn(part(sound, at, at + 0.25), low, high)
    return all.map((each, n) => each - meanOf(all.slice(Math.max(0, n - 20), n + 21)))
  })
  return together(now, later)
}

/** How far one quarter of an octave lies from the next at the most, between two frequencies, in dB. */
function steepest(sound: Heard, low: number, high: number): number {
  const at = (hz: number): number => band(sound, hz, hz * 2 ** 0.25) - 10 * Math.log10(hz)
  const count = Math.floor(12 * Math.log2(high / low)) - 5
  const steps = Array.from({ length: count }, (_, n) => {
    const hz = low * 2 ** (n / 12)
    return Math.abs(at(hz * 2 ** 0.25) - at(hz))
  })
  return Math.max(...steps)
}

/** How far the strongest of the low tones are from each other in two strokes, in dB: one standard deviation. */
function unlike(one: Heard, other: Heard): number {
  const [a, b] = [one, other].map((sound) => linesIn(part(sound, 0.1, 1.1), 200, 800))
  const most = a.map((each, n) => Math.max(each, b[n]))
  const strong = [...most].sort((x, y) => y - x)[Math.floor(most.length / 5)]
  const far = a.flatMap((each, n) => (most[n] >= strong ? [each - b[n]] : []))
  return Math.sqrt(meanOf(far.map((each) => (each - meanOf(far)) ** 2)))
}

describe('a cymbal', () => {
  turnsOf(KINDS.cymbal.handles, { kind: 'cymbal' }, [
    {
      handle: 'where',
      says: 'on its edge it opens up after the stroke, and on the bow it is all there at once',
      from: { where: 'bow', size: 0.5 },
      to: { where: 'edge', size: 0.5 },
      measure: opensAt,
      more: [0.05, 0.3],
    },
    {
      handle: 'size',
      says: 'a large one is lower than a splash',
      from: { size: 0.1 },
      to: { size: 0.9 },
      measure: bright,
      more: [-1.6, -0.3],
    },
    {
      handle: 'strength',
      says: 'a full stroke has more of a click than a soft one',
      from: { strength: 0.4 },
      to: { strength: 1 },
      measure: clicks,
      more: [1, 8],
    },
    {
      handle: 'hardness',
      says: 'a stick sets the highs going, and felt does not',
      from: { hardness: 0.2 },
      to: { hardness: 1 },
      measure: over(4000),
      more: [6, 60],
    },
    {
      handle: 'ring',
      says: 'what is free rings longer than what is held',
      from: { ring: 0.2 },
      to: { ring: 0.8 },
      measure: (sound) => octaves(lasting(sound)),
      more: [1.5, 3],
    },
    {
      handle: 'wash',
      says: 'more goes on under the click',
      from: { wash: 0.2 },
      to: { wash: 0.8 },
      measure: clicks,
      more: [-14, -4],
    },
    {
      handle: 'roll',
      says: 'two mallets that roll on it are loudest where they end',
      from: { roll: 0 },
      to: { roll: 2, where: 'edge', hardness: 0.3 },
      measure: loudestAt,
      more: [1.85, 2.15],
    },
    {
      handle: 'choke',
      says: 'a hand that takes hold of it stops it',
      from: { where: 'edge' },
      to: { where: 'edge', choke: 0.3 },
      measure: (sound) => sound.seconds,
      more: [-12, -3],
    },
  ])

  it.each(PLACES)('has no note in it, struck on the $where', async ({ where }) => {
    for (const strength of [0.4, 1]) {
      const sound = await struck({ where, strength })
      // Under 800 Hz its tones lie far apart, and all of them are weak.
      for (const from of [0.06, 0.2, 0.5, 1]) {
        const clear = standsOut(part(sound, from, from + 0.17), 800)
        expect(clear, `struck at ${strength}, from ${from} s on`).toBeLessThan(19)
      }
      expect(over(800)(sound)).toBeGreaterThan(-6)
    }
  })

  it('has nothing over 5 kHz that sticks out, where a line is a whistle', async () => {
    for (const { where } of PLACES) {
      const sound = await struck({ where, strength: 1 })
      const clear = standsOut(part(sound, 0.06, 0.23), 5000)
      expect(clear, where).toBeLessThan(14)
    }
  })

  it.each(PLACES)(
    'is struck by a stick that is heard, softly as well, on the $where',
    async (place) => {
      for (const strength of [0.4, 1]) {
        const strokes = await Promise.all(
          [0, 1, 2].map((n) => struck({ ...place, strength }, {}, n, WHOLE)),
        )
        const beside = (low: number, high: number): number =>
          meanOf(strokes.map((each) => atStroke(each, low, high) - atStroke(each, 2000, 6000)))
        // As far up as anybody hears, and with some weight of its own.
        expect(beside(12_000, 20_000), `struck at ${strength}`).toBeGreaterThan(-13)
        expect(beside(150, 500), `struck at ${strength}`).toBeGreaterThan(-18)
      }
    },
  )

  it.each(PLACES)(
    'rings in tones over 11 kHz as well, and has no step on the way, on the $where',
    async (place) => {
      const sound = await struck(place, {}, 0, WHOLE)
      expect(staying(sound, 11_000, 16_000)).toBeGreaterThan(0.35)
      for (const at of [0.1, 0.6]) {
        expect(steepest(part(sound, at, at + 0.4), 2500, 16_000), `at ${at} s`).toBeLessThan(13)
      }
    },
  )

  it('loses its highs first, and rings on in its middle', async () => {
    for (const { where } of PLACES) {
      const sound = await struck({ where })
      const falls = (low: number, high: number): number =>
        bandAt(sound, 0.15, low, high) - bandAt(sound, 0.65, low, high)
      expect(falls(7000, 11_000), where).toBeGreaterThan(falls(1000, 2500) + 4)
    }
  })

  it('is darker where it is struck softly, and not only quieter', async () => {
    for (const { where } of PLACES) {
      const [soft, full] = [
        await struck({ where, strength: 0.4 }),
        await struck({ where, strength: 1 }),
      ]
      expect(over(5000)(full), where).toBeGreaterThan(over(5000)(soft) + 1)
    }
  })

  it('is the same one at every stroke, and no two strokes are the same', async () => {
    const [one, other] = [await struck(), await struck({}, {}, 1)]
    expect(alike(one, other)).toBeGreaterThan(0.75)
    expect(apart(one.mid, other.mid)).toBeGreaterThan(0.1)
    // Another seed is another cymbal out of the same foundry.
    expect(alike(one, await struck({}, { seed: 12 }))).toBeLessThan(0.5)
  })

  it('is struck at another spot every time, which is heard in its low tones as well', async () => {
    for (const { where } of PLACES) {
      const [one, other] = [await struck({ where }), await struck({ where }, {}, 1)]
      expect(unlike(one, other), where).toBeGreaterThan(2.7)
    }
  })

  it('is the same one on its bow and on its bell', async () => {
    const [bow, bell] = [await struck({ where: 'bow' }), await struck({ where: 'bell' })]
    expect(alike(bow, bell)).toBeGreaterThan(0.6)
  })

  it('swells without a gap while it is rolled on, and says nothing of single strokes at the end', async () => {
    const sound = await struck({ where: 'edge', roll: 3, hardness: 0.3, strength: 1 })
    const at = (from: number): number => decibels(part(sound, from, from + 0.2).mid)
    const way = [0.2, 0.8, 1.4, 2, 2.6].map(at)
    for (let n = 1; n < way.length; n += 1) expect(way[n]).toBeGreaterThan(way[n - 1] + 2)
    const last = levels(part(sound, 2.4, 2.95))
    const smooth = last.map((_, n) => {
      const near = last.slice(Math.max(0, n - 4), n + 5)
      return near.reduce((sum, each) => sum + each, 0) / near.length
    })
    expect(Math.max(...smooth) - Math.min(...smooth)).toBeLessThan(7)
  })

  it('is stopped by a hand within a few hundredths of a second, and not cut', async () => {
    const sound = await struck({ where: 'edge', choke: 0.4 })
    const before = decibels(part(sound, 0.35, 0.4).mid)
    expect(decibels(part(sound, 0.4, 0.42).mid)).toBeGreaterThan(before - 12)
    expect(decibels(part(sound, 0.5, 0.55).mid)).toBeLessThan(before - 18)
    expect(sound.seconds).toBeLessThan(0.7)
  })

  it('is worked on until all of it is over, which is never before its last stroke', async () => {
    // A hundred tones, all as strong, and one of them rings ten times as long as the rest.
    const tones = Array.from({ length: 100 }, (_, n) => {
      return { hz: 1000 + 20 * n, ring: n === 50 ? 3 : 0.3, rise: 0.01, side: 0 }
    })
    const nothing = { now: new Float64Array(), later: new Float64Array() }
    const pushed = { now: new Float64Array(100).fill(1), later: new Float64Array(100) }
    const struckAt = (at: number): PlateStroke => ({ at, tones: pushed, haze: nothing })
    const lasts = async (...strokes: number[]): Promise<number> => {
      const span = { rate: RATE, frames: 6 * RATE, round: false }
      const rests = (): Promise<void> => Promise.resolve()
      const [left] = await plate({ tones, haze: [] }, strokes.map(struckAt), span, () => 0.5, rests)
      return left.length / RATE
    }
    // The last of them begins 20 dB under all of them, and so they are over when it has fallen by 50.
    expect(await lasts(0)).toBeCloseTo(2.5, 1)
    expect(await lasts(0, 3)).toBeCloseTo(5.5, 1)
  })
})
