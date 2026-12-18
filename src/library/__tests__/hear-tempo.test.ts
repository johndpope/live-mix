// The tempo of what keeps time, and the beats it holds when it goes round.

import { describe, expect, it } from 'vitest'

import { hearSound } from '../hear'
import { hertz, laid, noise, RATE, thump, tick, tone } from './fixtures/made-audio'

const KICK = thump(150, 55, 0.25)
const SNARE = laid(0.2, [
  [0, tick(0.18)],
  [0, thump(220, 180, 0.12), 0.5],
])
const HAT = tick(0.05, 0.25)

type Hit = readonly [beat: number, sound: Float32Array, gain?: number]

/** A loop of `beats` beats at `tempo`, what rings past its end lying under its start. */
function loop(tempo: number, beats: number, hits: readonly Hit[]): Float32Array {
  const beatSec = 60 / tempo
  const frames = Math.round(beats * beatSec * RATE)
  const twice = laid(
    2 * beats * beatSec + 0.5,
    [0, beats].flatMap((from) =>
      hits.map(([beat, sound, gain]) => [(from + beat) * beatSec, sound, gain] as const),
    ),
  )
  return twice.slice(frames, 2 * frames)
}

const every = (beats: number, step: number, sound: Float32Array, from = 0, gain = 1): Hit[] =>
  Array.from({ length: Math.round(beats / step) }, (_, i) => [from + i * step, sound, gain])

/** A kick on one and three, a snare on two and four, hats on the eighths. */
const backbeat = (beats: number): Hit[] => [
  ...every(beats, 2, KICK),
  ...every(beats, 2, SNARE, 1),
  ...every(beats, 0.5, HAT),
]

/** How far a tempo is from another, its half and its double being as right, as a share. */
const off = (heard: number, tempo: number): number =>
  Math.min(...[0.5, 1, 2].map((times) => Math.abs(heard / (times * tempo) - 1)))

describe('the tempo of a loop', () => {
  it.each([
    [62, 4],
    [74, 8],
    [83.5, 8],
    [92, 32],
    [97, 4],
    [105, 2],
    [110, 16],
    [128, 8],
    [143, 16],
    [174, 16],
  ])('at %s with %s beats is right to a fraction of a percent', (tempo, beats) => {
    const heard = hearSound([loop(tempo, beats, backbeat(beats))], RATE).tempo
    expect(heard).not.toBeNull()
    if (!heard) return
    expect(off(heard.value.bpm, tempo)).toBeLessThan(0.002)
    expect(heard.value.beats).toBe(Math.round((beats * heard.value.bpm) / tempo))
  })

  it('is taken between 80 and 160 where half and double are as good', () => {
    for (const tempo of [90, 120, 150]) {
      const heard = hearSound([loop(tempo, 8, backbeat(8))], RATE).tempo
      expect(heard?.value.bpm).toBeGreaterThan(0.998 * tempo)
      expect(heard?.value.bpm).toBeLessThan(1.002 * tempo)
      expect(heard?.value.beats).toBe(8)
      expect(heard?.sure).toBeLessThan(1)
    }
  })

  it.each([3, 6, 12])('is heard in threes, %i beats of them', (beats) => {
    const waltz = [...every(beats, 3, KICK), ...every(beats, 3, HAT, 1), ...every(beats, 3, HAT, 2)]
    const heard = hearSound([loop(120, beats, waltz)], RATE).tempo
    expect(heard?.value.beats).toBe(beats)
    expect(heard?.value.bpm).toBeCloseTo(120, 0)
  })

  it('is heard where only two drums strike in two bars, and is less sure there', () => {
    const tempoOf = (hits: readonly Hit[]) => hearSound([loop(88, 8, hits)], RATE).tempo
    const sparse = tempoOf([
      [0, KICK],
      [4, SNARE],
    ])
    expect(off(sparse?.value.bpm ?? 0, 88)).toBeLessThan(0.002)
    expect(sparse?.sure).toBeLessThan(tempoOf(backbeat(8))?.sure ?? 0)
  })
})

describe('a loop with one side turned over', () => {
  it('has the hits, the tempo and the beats that either of its sides has', () => {
    const side = loop(105, 8, backbeat(8))
    const other = side.map((value) => -value)
    const alone = hearSound([side], RATE)
    expect(alone.tempo?.value.beats).toBe(8)
    for (const audio of [
      [side, other],
      [side, other, side, other],
    ]) {
      const { onsetsSec, tempo, loop, family } = hearSound(audio, RATE)
      expect({ onsetsSec, tempo, loop, family }).toEqual({
        onsetsSec: alone.onsetsSec,
        tempo: alone.tempo,
        loop: alone.loop,
        family: alone.family,
      })
    }
  })
})

describe('the tempo of a recording that does not go round', () => {
  it('is heard to 2 percent, with no count of beats', () => {
    // It starts and stops where it happens to.
    const long = loop(101, 16, backbeat(16))
    const cut = long.slice(Math.round(0.21 * RATE), Math.round(7.1 * RATE))
    const heard = hearSound([cut], RATE).tempo
    expect(off(heard?.value.bpm ?? 0, 101)).toBeLessThan(0.02)
    expect(heard?.value.beats).toBeNull()
  })
})

describe('no tempo', () => {
  const without: Readonly<Record<string, Float32Array>> = {
    'a held tone': tone(3, hertz(57)),
    'steady noise': noise(3),
    'one hit': laid(2, [[0, KICK]]),
    'hits at no particular times': laid(
      4,
      [0, 0.31, 1.07, 1.26, 2.11, 2.83, 3.29].map((at) => [at, SNARE]),
    ),
  }

  it.each(Object.entries(without))('is heard in %s', (_, sound) => {
    expect(hearSound([sound], RATE).tempo).toBeNull()
  })
})
