// A recording of notes that are held one after another, with the vibrato that a
// breath, a bow or a voice has. That has them come up several times a second, and
// none of it is a stroke. They are made by arithmetic, so it is known where each
// begins and how long it goes on.

import { describe, expect, it, vi } from 'vitest'

import { hertz, laid, noise, RATE, shaped } from '../../__tests__/fixtures/made-audio'
import { hearSound } from '../../hear'
import { strokesIn } from '../strokes'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000 })

/** How often in a second a note comes up, and by how many dB to either side. */
type Vibrato = readonly [often: number, db: number]

/** A note that is blown: it gets louder and softer as its pitch goes up and down. */
function blown(key: number, seconds: number, [often, db]: Vibrato): Float32Array {
  const step = (2 * Math.PI * hertz(key)) / RATE
  let phase = 0
  return Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => {
    const at = i / RATE
    const swing = Math.min(1, at / 0.5) * Math.sin(2 * Math.PI * often * at)
    phase += step * 2 ** ((15 * swing) / 1200)
    const speaks = Math.min(1, at / 0.05, (seconds - at) / 0.08)
    const wave = Math.sin(phase) + 0.4 * Math.sin(2 * phase) + 0.15 * Math.sin(3 * phase)
    return 0.12 * 10 ** ((db * swing) / 20) * speaks * wave
  })
}

/** Some of them, each at its second, over the hiss of a room. */
const take = (
  seconds: number,
  notes: readonly (readonly [atSec: number, key: number, seconds: number])[],
  vibrato: Vibrato,
): Float32Array =>
  laid(seconds, [
    [0, noise(seconds, 0.0005)],
    ...notes.map(([atSec, key, long]) => [atSec, blown(key, long, vibrato)] as const),
  ])

/** The strokes that are found, each with its key and with how long it goes on, or with why it is left out. */
const found = (audio: Float32Array) =>
  strokesIn({ channels: [audio], sampleRate: RATE }, hearSound([audio], RATE)).strokes.map(
    ({ atSec, kept, left }) => ({
      atSec,
      key: kept?.key ?? left,
      seconds: kept ? (kept.stroke.to - kept.stroke.from) / RATE : 0,
    }),
  )

describe('a note that is held with a vibrato', () => {
  it('is one stroke for as long as it goes on, however deep the vibrato is', () => {
    for (const [often, db] of [
      [4.6, 8],
      [5.5, 4],
    ] as const) {
      const which = `${often} times a second, by ${db} dB`
      const notes = [72, 69].map((key, i) => [0.5 + 3.5 * i, key, 3] as const)
      const strokes = found(take(7.5, notes, [often, db]))
      expect(
        strokes.map(({ key }) => key),
        which,
      ).toEqual([72, 69])
      for (const { seconds } of strokes) expect(seconds, which).toBeGreaterThan(2.8)
    }
  })

  it('is another stroke where the same one is tongued anew', () => {
    const strokes = found(
      take(
        5,
        [
          [0.5, 74, 1.4],
          [1.9, 74, 1.1],
          [3, 74, 1.5],
        ],
        [5, 4],
      ),
    )
    expect(strokes.map(({ atSec }) => Math.round(10 * atSec) / 10)).toEqual([0.5, 1.9, 3])
    expect(strokes[0].key).toBe(74)
  })

  it('is one stroke each time that it is blown, where nothing at all is heard in between', () => {
    // Takes that were put together have no hiss of a room between them.
    const audio = laid(7.5, [
      [0, blown(65, 1.2, [5, 2])],
      [1.35, blown(65, 1.4, [5, 2])],
      [2.8, blown(69, 1.4, [5, 2])],
      [4.25, blown(72, 1.4, [5, 2])],
      [5.7, blown(60, 1.6, [5, 2])],
    ])
    const { strokes } = strokesIn(
      { channels: [audio], sampleRate: RATE },
      hearSound([audio], RATE),
      { isHeld: true },
    )
    expect(strokes.map(({ kept }) => kept?.key)).toEqual([65, 65, 69, 72, 60])
  })
})

describe('a note that is held with a bow', () => {
  it('is known to go on where the bow turns in it, and to begin where it begins', () => {
    // 14 dB softer for a tenth of a second in the middle of it.
    const turns = shaped(blown(69, 5, [5, 0]), (at) => (Math.abs(at - 2.5) < 0.05 ? 0.2 : 1))
    const audio = laid(6, [
      [0, noise(6, 0.0005)],
      [0.5, turns],
    ])
    const { strokes } = strokesIn(
      { channels: [audio], sampleRate: RATE },
      hearSound([audio], RATE),
      { isHeld: true },
    )
    expect(strokes.map(({ kept }) => kept?.stroke.fromMiddle ?? false)).toEqual([false, true])
    expect(Math.abs(strokes[1].atSec - 3.05)).toBeLessThan(0.07)
  })
})

describe('a note that is held and slides into its pitch', () => {
  /** A voice that begins so many cents beside its note and has come to it after so many seconds, as loud from the first moment on. */
  const sung = (key: number, seconds: number, [cents, sec]: readonly [number, number]) => {
    const step = (2 * Math.PI * hertz(key)) / RATE
    let phase = 0
    return Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => {
      const at = i / RATE
      phase += step * 2 ** ((cents * Math.max(0, 1 - at / sec)) / 1200)
      const speaks = Math.min(1, at / 0.01, (seconds - at) / 0.05)
      return 0.1 * speaks * [1, 2, 3].reduce((sum, n) => sum + Math.sin(n * phase + n) / n, 0)
    })
  }
  const kept = (isHeld: boolean) => {
    const audio = laid(6, [
      [0, noise(6, 0.0003)],
      [0.5, sung(60, 2, [0, 1])],
      [3, sung(64, 2, [-160, 0.08])],
    ])
    const heard = hearSound([audio], RATE)
    const { strokes } = strokesIn({ channels: [audio], sampleRate: RATE }, heard, { isHeld })
    return strokes.map(({ kept: one }) => ({
      ...{ key: one?.key, beginsSec: (one?.stroke.from ?? 0) / RATE },
      ...{ startsOff: one?.startsOff ?? NaN, fromMiddle: one?.stroke.fromMiddle ?? false },
    }))
  }

  it('begins where it has come to it, and so in the middle of it', () => {
    const [first, second] = kept(true)
    expect(first).toMatchObject({ key: 60, fromMiddle: false })
    expect(Math.abs(first.beginsSec - 0.5)).toBeLessThan(0.02)
    expect(second).toMatchObject({ key: 64, fromMiddle: true })
    // Of its 160 cents 20 are left after 70 ms.
    expect(Math.abs(second.beginsSec - 3.07)).toBeLessThan(0.02)
    expect(Math.abs(second.startsOff)).toBeLessThan(15)
  })

  it('begins where it begins where nobody knows that it is held, and is told as one that slides', () => {
    const [, second] = kept(false)
    expect(Math.abs(second.beginsSec - 3)).toBeLessThan(0.02)
    expect(second.startsOff).toBeLessThan(-25)
  })
})
