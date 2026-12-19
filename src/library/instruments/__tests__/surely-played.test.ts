// Which notes are named of the strokes that no instrument is made of. What is
// struck, and what only sounds along, is known from the making of each take.

import { describe, expect, it, vi } from 'vitest'

import { seededRandom } from '../../../core/clips/chance'
import {
  hertz,
  laid,
  noise,
  type Partial,
  RATE,
  shaped,
  tone,
} from '../../__tests__/fixtures/made-audio'
import { hearSound } from '../../hear'
import { type Recorded } from '../begins'
import { farOffSaid } from '../left-out'
import { type FoundStroke, strokesIn } from '../strokes'
import { surelyPlayed, withoutRumble } from '../surely-played'
import { pluck } from './made-plucks'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000 })

const recordedOf = (mix: Float32Array): Recorded => ({
  ...{ channels: [mix], bare: [mix] },
  ...{ mix, sampleRate: RATE },
})

/** A note that is blown for so many seconds. */
const blown = (
  key: number,
  seconds: number,
  partials: readonly Partial[],
  seed = key,
): Float32Array =>
  shaped(
    laid(seconds, [
      [0, tone(seconds, hertz(key), partials)],
      [0, noise(seconds, 0.004, seed)],
    ]),
    (sec) => Math.min(1, sec / 0.03, (seconds - sec) / 0.05),
  )

/** The rumble of a room about 31 Hz, which swells and sinks by itself: noise that has gone through a narrow gap. */
function rumble(seconds: number, gain: number, seed: number): Float32Array {
  const [hz, wide] = [31, 1.5]
  const random = seededRandom(seed, 'rumble')
  const keeps = 1 - (Math.PI * wide) / RATE
  const turns = 2 * keeps * Math.cos((2 * Math.PI * hz) / RATE)
  const out = new Float32Array(Math.round(seconds * RATE))
  let [last, before, power] = [0, 0, 0]
  for (let i = 0; i < out.length; i += 1) {
    const next = 2 * random() - 1 + turns * last - keeps * keeps * before
    before = last
    last = next
    out[i] = next
    power += next * next
  }
  const level = Math.sqrt(power / out.length)
  return out.map((value) => (gain * value) / level)
}

describe('the notes that are surely struck at a moment', () => {
  /** A reed: of its low notes the second partial and the third are far louder than the first. */
  const REED: readonly Partial[] = [
    [1, 0.02],
    [2, 0.2],
    [3, 0.2],
    [4, 0.05],
    [5, 0.02],
  ]
  const read = (...keys: number[]): { note: number; sure: number }[] =>
    keys.map((note) => ({ note, sure: 0.8 }))

  it('are the one that the ear hears where its partials were read as notes', () => {
    const recorded = recordedOf(laid(2, [[0.5, blown(34, 1.2, REED)]]))
    // The second partial of Bb1 is Bb2, and the third is F3.
    const moment = { atSec: 0.5, isStruck: true, notes: read(46, 53) }
    expect(surelyPlayed(recorded, moment, 1.7)).toEqual([34])
  })

  it('are all of those that are no partial of a lower one', () => {
    const both = laid(2, [
      [
        0.5,
        tone(1.2, hertz(48), [
          [1, 0.2],
          [2, 0.1],
        ]),
      ],
      [
        0.5,
        tone(1.2, hertz(52), [
          [1, 0.2],
          [2, 0.1],
        ]),
      ],
    ])
    const moment = { atSec: 0.5, isStruck: true, notes: read(48, 52, 60) }
    expect(surelyPlayed(recordedOf(both), moment, 1.7)).toEqual([48, 52])
  })

  it.each([
    ['an octave over', 48, 60],
    ['a twelfth over', 45, 64],
  ])('are those too that lie %s a lower one that only rings on', (_where, low, high) => {
    const over = laid(3, [
      [0.2, pluck({ key: low }, 2.6)],
      [1.2, pluck({ key: high }, 1.2)],
    ])
    const moment = { atSec: 1.2, isStruck: true, notes: read(low, high) }
    expect(surelyPlayed(recordedOf(over), moment, 2.4)).toContain(high)
  })

  it('are none that sounded before as it does then, and none that was read unsurely', () => {
    const long = recordedOf(
      tone(2, hertz(48), [
        [1, 0.2],
        [2, 0.1],
      ]),
    )
    expect(surelyPlayed(long, { atSec: 1, isStruck: true, notes: read(48) }, 2)).toEqual([])
    const quiet = recordedOf(laid(2, [[0.5, noise(1.2, 0.1)]]))
    const unsure = [{ note: 48, sure: 0.4 }]
    expect(surelyPlayed(quiet, { atSec: 0.5, isStruck: true, notes: unsure }, 1.7)).toEqual([])
  })
})

describe('what sounds before the first note', () => {
  /** Five strokes a second apart, of which some have a low note as well. */
  const strokesWith = (...low: readonly number[]): FoundStroke[] =>
    [1, 2, 3, 4, 5].map((atSec) => ({
      ...{ atSec, left: 'rung' },
      read: low.includes(atSec) ? [30, 60] : [60],
    }))
  const high = [1, 2, 3, 4, 5].map((atSec) => [atSec, blown(60, 0.8, [[1, 0.3]])] as const)
  const namesIn = (strokes: readonly FoundStroke[], low: Float32Array): (readonly number[])[] =>
    withoutRumble(strokes, recordedOf(laid(6, [[0, low], ...high]))).map(({ read = [] }) => read)

  it('is named nowhere, though it comes up at a stroke', () => {
    // It is softer for a moment before the third stroke.
    const swells = shaped(tone(6, hertz(30), [[1, 0.1]]), (sec) => (sec > 2.8 && sec < 3 ? 0.1 : 1))
    expect(namesIn(strokesWith(3), swells)).toEqual([[60], [60], [60], [60], [60]])
  })

  it('is no low note that rings until the next one is struck', () => {
    const struck = shaped(tone(6, hertz(30), [[1, 0.1]]), (sec) =>
      Math.floor(sec) === 2 || Math.floor(sec) === 4 ? 1 : 0,
    )
    expect(namesIn(strokesWith(2, 4), struck)).toEqual([[60], [30, 60], [60], [30, 60], [60]])
  })
})

describe('the notes that are named as missing of a reed', () => {
  const partials = (...gains: readonly number[]): Partial[] =>
    gains.map((gain, i) => [i + 1, gain / 5] as const)
  const HIGH = partials(1, 0.7, 0.5, 0.3, 0.2, 0.1)
  const LINE = [60, 34, 62, 34, 64, 34, 60, 34, 62]
  /** One note after another, with these partials in those of Bb1. */
  const namedIn = (low: readonly Partial[]): { keys: number[]; said: string | undefined } => {
    let at = 0.4
    const notes = LINE.map((key, i) => {
      const long = key === 34 ? 0.5 : 1.4
      const one = [at, blown(key, long, key === 34 ? low : HIGH, i)] as const
      at += long + 0.02
      return one
    })
    const audio = laid(at + 0.3, notes)
    const { strokes } = strokesIn({ channels: [audio], sampleRate: RATE }, hearSound([audio], RATE))
    const keys = [...new Set(strokes.flatMap((one) => (one.kept ? [one.kept.key] : [])))]
    return { keys: keys.sort((a, b) => a - b), said: farOffSaid('take 3', strokes, keys) }
  }

  it('are not the third partial of a low note that has a key', () => {
    const { keys, said } = namedIn(partials(0.01, 0.8, 1, 0.1, 0.2, 0.7, 0.1, 0.1, 0.4))
    expect(keys).toEqual([34, 60, 62, 64])
    expect(said).toBeUndefined()
  })

  it('are the low note itself where none of its strokes was taken, and not that partial', () => {
    const { keys, said } = namedIn(partials(0.01, 0.3, 1, 0.05, 0.1, 0.6))
    expect(keys).toEqual([60, 62, 64])
    expect(said).toMatch(/^Bb1 is played in "take 3" too, /)
  })
})

describe('the notes that are named as missing of a flute that is played over the rumble of a room', () => {
  const FLUTE: readonly Partial[] = [
    [1, 0.3],
    [2, 0.1],
    [3, 0.04],
  ]
  const LONG = [0.7, 0.2, 0.9, 0.4]
  const keys = [72, 76, 79, 77, 74, 72, 76]
  /** The rumble is there more than a second before the first note begins. */
  const take = (seed: number, gap: number): Float32Array => {
    let at = 1.2
    const notes = keys.map((key, i) => {
      const long = LONG[i % LONG.length]
      const one = [at, blown(key, long, FLUTE, i + 1)] as const
      at += long + gap
      return one
    })
    return laid(at + 0.3, [[0, rumble(at + 0.3, 0.1, seed)], ...notes])
  }

  it.each([
    [2, 0.25],
    [3, 0.25],
    [5, 0.25],
  ])('have none of that rumble (%i, %f s between the notes)', (seed, gap) => {
    const audio = take(seed, gap)
    const { strokes } = strokesIn({ channels: [audio], sampleRate: RATE }, hearSound([audio], RATE))
    const kept = strokes.flatMap((one) => (one.kept ? [one.kept.key] : []))
    expect(farOffSaid('take 3', strokes, kept)).toBeUndefined()
    expect(strokes.flatMap(({ read = [] }) => read).filter((key) => key < 60)).toEqual([])
  })
})
