// A room that is not silent: a fridge hums in it, and a clock ticks. What is laid
// over the notes here is made by arithmetic, so it is known what has to be left of
// it, and which notes are to be heard.

import { describe, expect, it, vi } from 'vitest'

import {
  dying,
  harmonics,
  hertz,
  laid,
  noise,
  type Partial,
  RATE,
  shaped,
  tick,
  tone,
} from '../../__tests__/fixtures/made-audio'
import { hearSound } from '../../hear'
import { type DrumHeard } from '../../playing'
import { momentsOf } from '../begins'
import { highsOf } from '../highs'
import { withoutHum } from '../hum'
import { strokeIn } from '../stroke'
import { strokesIn } from '../strokes'
import { pluck } from './made-plucks'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000 })

/** The mains and its multiples, 60 dB under full scale at the loudest of them. */
const hum = (seconds: number, mains = 50): Float32Array =>
  tone(
    seconds,
    mains,
    [1, 2, 3, 4, 6].map((times): Partial => [times, times === 2 ? 0.001 : 0.0006]),
  )
/** Something struck that has two tones in no row, as glass has. */
const glass = (key: number, seconds: number, gain = 0.3): Float32Array =>
  shaped(
    tone(seconds, hertz(key), [
      [1, gain],
      [2.32, gain / 8],
    ]),
    dying(9),
  )
const powerOf = (samples: Float32Array): number =>
  samples.reduce((sum, value) => sum + value * value, 0) / samples.length

describe('the hum of a room', () => {
  it('is taken out of what is measured, and what was played is left as it was', () => {
    for (const mains of [50, 60, 49.96, 60.05]) {
      const [note, hums] = [glass(81, 4), hum(4, mains)]
      const left = withoutHum(
        laid(4, [
          [0, note],
          [0, hums],
          [0, noise(4, 0.0003)],
        ]),
        RATE,
      )
      const lows = left.map((value, i) => value - note[i])
      // The hiss is 75 dB down, and next to nothing of the hum lies over that.
      expect(10 * Math.log10(powerOf(lows) / powerOf(hums)), `${mains}`).toBeLessThan(-14)
      expect(Math.abs(10 * Math.log10(powerOf(left) / powerOf(note))), `${mains}`).toBeLessThan(0.1)
    }
  })

  it('is told from low notes and from what is held, which are given back as they are', () => {
    const others: readonly Float32Array[] = [
      // The lowest G of a bass, and an A of a cello, which die away.
      pluck({ key: 31, rings: 6 }, 4),
      pluck({ key: 45, rings: 6 }, 4),
      // One that is tuned to fifty waves a second is told by its dying away alone.
      pluck({ key: 31, cents: 35, rings: 4 }, 4),
      // An organ that is out of tune by as much as brings it to a hundred waves a second.
      tone(4, 100, harmonics(1, 6)),
      noise(3, 0.01),
      laid(4, [[0.5, glass(76, 3)]]),
      pluck({ key: 60 }, 0.6),
    ]
    // The very same samples. A test that shows how two long recordings differ would run for minutes.
    others.forEach((one, i) => expect(withoutHum(one, RATE) === one, `${i}`).toBe(true))
  })

  it('is not the note of a glass or a soft pipe that is recorded in it', () => {
    for (const key of [69, 78, 86]) {
      for (const gain of [0.3, 0.01]) {
        const over = laid(4, [
          [0, glass(key + 0.2, 4, gain)],
          [0, hum(4)],
        ])
        const { note } = strokeIn([over], RATE)
        expect(Math.abs((note?.value ?? NaN) - key - 0.2), `${key} at ${gain}`).toBeLessThan(0.04)
      }
    }
  })

  it('is no key of an instrument, and hides none of those that were played', () => {
    const played = [79, 84, 88].map((key, i) => [0.5 + 3 * i, glass(key, 2.8)] as const)
    const channels = [laid(9.5, [...played, [0, hum(9.5)]])]
    const { strokes } = strokesIn({ channels, sampleRate: RATE }, hearSound(channels, RATE))
    expect(strokes.flatMap(({ kept }) => kept?.key ?? [])).toEqual([79, 84, 88])
  })
})

describe('a clock in the room', () => {
  it('ticks into notes that ring on, and none of them begins or ends with that', () => {
    const played = [60, 64, 67].map(
      (key, i) => [0.4 + 3 * i, pluck({ key, rings: 9 }, 2.9)] as const,
    )
    const ticks = Array.from({ length: 9 }, (_, i) => [0.9 + i, tick(0.02, 0.02, i + 1)] as const)
    const channels = [laid(9.4, [...played, ...ticks])]
    const { strokes } = strokesIn({ channels, sampleRate: RATE }, hearSound(channels, RATE))
    const kept = strokes.flatMap((one) => (one.kept ? [one.kept] : []))
    expect(kept.map(({ key }) => key)).toEqual([60, 64, 67])
    kept.forEach(({ stroke: { from, to } }) => expect((to - from) / RATE).toBeGreaterThan(2.8))
  })

  it('is told at each of its ticks where a room hisses, whose highs are never quite the same', () => {
    const at = Array.from({ length: 9 }, (_, i) => 0.5 + 0.4 * i)
    const mix = laid(4.5, [
      [0, tone(4.5, hertz(72), [[1, 0.05]])],
      [0, noise(4.5, 0.01)],
      ...at.map((atSec, i) => [atSec, tick(0.02, 0.05, i + 1)] as const),
    ])
    const { isTickAt } = highsOf([mix], RATE, true)
    expect(at.filter(isTickAt)).toEqual(at)
  })

  it('is told as hats, and those that somebody plays beside other drums are none', () => {
    const at = [2, 3, 4]
    const mix = laid(5, [
      [0.4, pluck({ key: 60, rings: 9 }, 4.5)],
      ...at.map((atSec) => [atSec, tick(0.02, 0.02, atSec)] as const),
    ])
    const recorded = { channels: [mix], bare: [mix], mix, sampleRate: RATE }
    const notes = [{ atSec: 0.4, note: 60, sure: 1 }]
    const struckAt = (drums: readonly DrumHeard[]) => {
      const strokes = at.map((atSec, i) => ({ atSec, drums: [drums[i % drums.length]] }))
      const found = momentsOf({ notes, strokes }, { onsetsSec: [0.4, ...at] }, recorded)
      return found.flatMap(({ atSec, isStruck }) => (isStruck ? [Math.round(atSec)] : []))
    }
    expect(struckAt(['hat'])).toEqual([0])
    expect(struckAt(['kick', 'hat', 'snare'])).toEqual([0, ...at])
  })

  it('ticks into the beginning of a note, which is the note that is read after the tick', () => {
    const mix = laid(4, [
      [0.5, glass(84, 3, 0.05)],
      [0.67, tick(0.02, 0.05)],
    ])
    const recorded = { channels: [mix], bare: [mix], mix, sampleRate: RATE }
    const read = (note: number) => [{ atSec: 0.67, note, sure: 0.5 }]
    const found = momentsOf({ notes: read(84), strokes: [] }, { onsetsSec: [0.5] }, recorded)
    expect(
      found.map(({ isStruck, notes }) => [isStruck, ...notes.map(({ note }) => note)]),
    ).toEqual([
      [true, 84],
      [false, 84],
    ])
    expect(found[0].atSec).toBeCloseTo(0.5, 2)
    // One that rang before and does not come up there is none of what somebody knocks beside it.
    const knocked = laid(4, [
      [0, glass(72, 4, 0.05)],
      [0.5, shaped(noise(0.4, 0.05), dying(0.4))],
    ])
    const other = { channels: [knocked], bare: [knocked], mix: knocked, sampleRate: RATE }
    expect(
      momentsOf({ notes: read(72), strokes: [] }, { onsetsSec: [0.5] }, other)[0].notes,
    ).toEqual([])
  })
})
