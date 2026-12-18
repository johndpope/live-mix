// Where a note was let go while it rang. Each is made so that it is known when,
// and so is what dies away by itself, where nobody let anything go.

import { describe, expect, it, vi } from 'vitest'

import { laid, noise, RATE, shaped, thump, tone } from '../../__tests__/fixtures/made-audio'
import { hearSound } from '../../hear'
import { levelsOf } from '../../hear/level'
import { goneIn, letGoIn } from '../let-go'
import { strokesIn } from '../strokes'
import { pluck } from './made-plucks'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

const heardIn = (audio: Float32Array): number | undefined =>
  letGoIn(levelsOf([audio], audio.length, RATE))

/** A sound with a damper on it from some second on, which makes it 60 dB softer in so many seconds. */
const damped = (audio: Float32Array, from: number, seconds: number): Float32Array =>
  shaped(audio, (at) => (at < from ? 1 : 10 ** ((-3 * (at - from)) / seconds)))

describe('where a note was let go', () => {
  it('is where a damper fell on it, however slowly, and also over the hiss of a room', () => {
    const string = pluck({ key: 45, rings: 9 }, 3)
    const room = noise(3, 0.002, 3)
    for (const from of [0.5, 1, 2]) {
      for (const seconds of [0.08, 0.3, 0.6]) {
        for (const hiss of [0, 1]) {
          const audio = damped(string, from, seconds).map((value, i) => value + hiss * room[i])
          const off = (heardIn(audio) ?? NaN) - from
          expect(Math.abs(off), `${from} s, ${seconds} s, ${hiss}`).toBeLessThan(0.05)
        }
      }
    }
  })

  it('is where a bow or a breath ends that kept its note going', () => {
    const held = shaped(tone(3, 220), (at) => Math.min(1, at / 0.3))
    expect(heardIn(damped(held, 2, 0.4))).toBeCloseTo(2, 1)
  })

  it('is there as well where the next one has begun at the end of it', () => {
    // A bow is on its string for a moment before anybody hears it begin.
    const audio = laid(2.5, [
      [0, damped(tone(2.5, 130), 1.5, 0.2)],
      [2.46, shaped(tone(0.04, 196), (at) => at / 0.1)],
    ])
    expect(heardIn(audio)).toBeCloseTo(1.5, 1)
  })

  it('is nowhere in what dies away by itself, however fast, or was cut while it rang', () => {
    for (const rings of [0.3, 1, 9]) {
      expect(heardIn(pluck({ key: 52, rings }, 2)), String(rings)).toBeUndefined()
    }
    expect(heardIn(laid(2, [[0, thump(160, 52, 0.4)]]))).toBeUndefined()
    // Two strings that are not wholly in tune come to rest once in every beat, and up again.
    const beating = laid(3, [
      [0, pluck({ key: 57, rings: 6 }, 3)],
      [0, pluck({ key: 57, cents: 9, rings: 6, seed: 3 }, 3)],
    ])
    expect(heardIn(beating)).toBeUndefined()
  })

  it('is nowhere in what had rung out by then', () => {
    // It is 50 dB down, and somebody ended the file there.
    expect(heardIn(damped(pluck({ key: 45, rings: 3 }, 4), 2.5, 0.1))).toBeUndefined()
  })
})

describe('where a note is gone that was let go', () => {
  it('is where nothing is louder any more than the room, whatever that is as loud as', () => {
    // It falls by 60 dB in 0.6 s from its second second on.
    const note = damped(
      shaped(tone(4, 220), (at) => Math.min(1, at / 0.3)),
      2,
      0.6,
    )
    const goneOver = (hiss: number): number => {
      const room = noise(4, hiss, 3)
      const levels = levelsOf([note.map((value, i) => value + room[i])], note.length, RATE)
      return goneIn(levels, letGoIn(levels) ?? NaN)
    }
    // Each room is 20 dB softer than the one before it, so the note is heard in it for 0.2 s longer.
    const [loud, soft, softest] = [0.03, 0.003, 0.0003].map(goneOver)
    expect(loud).toBeGreaterThan(2.1)
    expect(soft - loud).toBeCloseTo(0.2, 1)
    expect(softest - soft).toBeCloseTo(0.2, 1)
  })

  it('is its end where it is faded to nothing until then', () => {
    const levels = levelsOf([damped(tone(3, 220), 2, 1)], 3 * RATE, RATE)
    expect(goneIn(levels, 2)).toBeGreaterThan(2.8)
  })
})

describe('the strokes of a take that were let go', () => {
  /** What is found of strokes three seconds apart in a room: its hiss goes on after each, and a key is heard right before its hammer. */
  const foundIn = (
    strokes: readonly { readonly key: number; readonly held: number; readonly db: number }[],
    hiss: number,
  ) => {
    const all = 0.2 + 3 * strokes.length
    const played = strokes.flatMap(({ held, ...one }, i) => {
      const at = 0.2 + 3 * i
      const string = pluck({ ...one, rings: 9, seed: i + 1 }, 2.95)
      return [
        [at, damped(string, held, 0.15)] as const,
        ...(i > 0 ? [[at - 0.03, noise(0.03, 0.002, i)] as const] : []),
      ]
    })
    const audio = laid(all, [...played, [0, noise(all, hiss, 5)]])
    return strokesIn({ channels: [audio], sampleRate: RATE }, hearSound([audio], RATE)).strokes
  }

  it('are over by themselves, though the room is cut off by the next one', () => {
    const strokes = foundIn(
      [
        { key: 50, held: 2.9, db: -12 },
        { key: 50, held: 1.5, db: 0 },
        { key: 57, held: 1.2, db: 0 },
      ],
      0.0005,
    )
    expect(strokes.map(({ kept, left }) => left ?? kept?.key)).toEqual([50, 50, 57])
    // This one would stop dead there, if nobody had let it go.
    expect(strokes[1].kept?.stroke.ringsOn).toBe(false)
  })

  it('are too short where the others of their key rang on for far longer, whatever the room does after them', () => {
    const strokes = foundIn(
      [
        { key: 50, held: 2.5, db: 0 },
        { key: 50, held: 0.45, db: -10 },
        { key: 57, held: 1.2, db: 0 },
      ],
      0.005,
    )
    expect(strokes.map(({ kept, left }) => left ?? kept?.key)).toEqual([50, 'short', 57])
  })
})
