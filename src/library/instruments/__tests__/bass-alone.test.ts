// A bass that plays alone, and drum machines that ring as long as one. What is
// struck, when and on what pitch is known from the making of each loop.

import { describe, expect, it, vi } from 'vitest'

import {
  dying,
  harmonics,
  hertz,
  laid,
  RATE,
  shaped,
  thump,
  tick,
  tone,
} from '../../__tests__/fixtures/made-audio'
import { hearSound } from '../../hear'
import { bassAloneIn } from '../bass-alone'
import { type FoundStrokes, strokesIn } from '../strokes'
import { hat, kick, tom } from './made-drums'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000 })

const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7]

/** A loop of four seconds with a sound on each of its beats, or undefined for none. */
const loop = (at: (beat: number) => Float32Array): Float32Array =>
  laid(
    4,
    EIGHT.map((beat) => [beat / 2, at(beat)] as const),
  )

/** A low string that is struck with the noise of a pick, and stopped after so many seconds. */
const low = (key: number, seconds: number, seed: number): Float32Array =>
  laid(seconds, [
    [
      0,
      shaped(
        tone(
          seconds,
          hertz(key),
          harmonics(1, 4).map(([ratio, gain]) => [ratio, gain ** 2 / 2] as const),
        ),
        (sec) => dying(3)(sec) * Math.min(1, sec / 0.003, (seconds - sec) / 0.015),
      ),
    ],
    [0, tick(0.006, 0.4, seed)],
  ])

const found = (audio: Float32Array): FoundStrokes =>
  strokesIn({ channels: [audio], sampleRate: RATE }, hearSound([audio], RATE))

const keysOf = ({ strokes }: FoundStrokes): number[] =>
  [...new Set(strokes.flatMap(({ kept }) => (kept ? [kept.key] : [])))].sort((a, b) => a - b)

describe('a bass that plays alone', () => {
  it('is a line of notes, though each of them is struck like a kick', () => {
    const its = found(loop((beat) => low(beat % 4 === 2 ? 25 : 28, 0.42, beat)))
    expect(its.plays).toBe('line')
    expect(keysOf(its)).toEqual([25, 28])
    // None of its notes is a drum.
    expect(its.drums).toEqual([])
    expect(its.struck).toEqual([])
  })

  it('is one as well with a dead note here and there', () => {
    const dead = tick(0.03, 0.5, 9)
    const its = found(
      loop((beat) => (beat === 5 ? dead : low(beat % 4 === 2 ? 25 : 28, 0.42, beat))),
    )
    expect(its.plays).toBe('line')
    expect(keysOf(its)).toEqual([25, 28])
  })

  it('stays what it was heard as where it has one note, since a drum has one as well', () => {
    expect(found(loop((beat) => low(28, 0.42, beat))).plays).toBe('strokes')
  })
})

describe('what is no bass', () => {
  /** A kick that falls from far above and rings on at one tone. */
  const long = (hz: number, fromHz: number): Float32Array =>
    laid(0.48, [
      [0, thump(fromHz, hz, 0.8, 0.012)],
      [0, tick(0.004, 0.2, 5)],
    ])

  it('is a drum machine whose kicks ring on, on one tone or on two', () => {
    expect(found(loop(() => long(49, 220))).plays).toBe('strokes')
    expect(found(loop((beat) => long(beat % 4 === 3 ? 58.3 : 49, 220))).plays).toBe('strokes')
  })

  it('is a beat of kicks with toms, or with hats', () => {
    expect(found(loop((beat) => (beat % 4 === 3 ? tom(0.4) : kick()))).plays).toBe('strokes')
    expect(found(loop((beat) => (beat % 2 ? hat() : kick()))).plays).toBe('strokes')
  })

  it('is a beat with a low note in it here and there', () => {
    const note = (beat: number): Float32Array => low(beat === 7 ? 25 : 28, 0.42, beat)
    const beat = loop((at) => (at % 4 === 3 ? note(at) : at % 2 ? hat() : kick()))
    expect(found(beat).plays).toBe('strokes')
  })

  /** What the rule makes of a loop that was heard as drums. Each stroke has one tone, which is so many cents from its last one at any second. */
  const takenFor = (cents: (sec: number) => number): string | undefined => {
    const one = (hz: number): Float32Array => {
      let phase = 0
      return Float32Array.from({ length: 0.46 * RATE }, (_, i) => {
        phase += (2 * Math.PI * hz * 2 ** (cents(i / RATE) / 1200)) / RATE
        return 0.6 * Math.min(1, i / 90, (0.46 * RATE - i) / 600) * Math.sin(phase)
      })
    }
    const strokes = EIGHT.map((beat) => ({
      ...{ atSec: beat / 2, endSec: beat / 2 + 0.46, levelDb: 0, sure: 0.9 },
      ...{ drums: [], drumsDb: [] },
    }))
    const heard = { version: 1, kind: 'strokes', sure: 0.9, key: null, strokes } as const
    const audio = loop((beat) => one(beat % 4 === 3 ? 58.3 : 49))
    return bassAloneIn({ ...heard, notes: [], chords: [], phrases: [] }, audio, RATE)?.kind
  }

  it('is a row of tones that fall as they ring, or that swing about their pitch', () => {
    expect(takenFor(() => 0)).toBe('line')
    expect(takenFor((sec) => 240 * Math.exp(-sec / 0.1))).toBeUndefined()
    expect(
      takenFor((sec) => 100 * Math.sin(10 * Math.PI * Math.max(0, sec - 0.06))),
    ).toBeUndefined()
  })

  it('is a bass with a kick under every other note of it', () => {
    const both = (beat: number): Float32Array =>
      laid(0.45, [
        [0, low(beat % 4 === 2 ? 25 : 28, 0.42, beat)],
        ...(beat % 2 ? [] : [[0, thump(200, 49, 0.3, 0.02)] as const]),
      ])
    expect(found(loop(both)).plays).toBe('strokes')
  })
})
