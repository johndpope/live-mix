// The beat that somebody kept by himself, found again in strokes that are
// written down here: at an even tempo, at one that gives, in triplets, and
// with what a hand puts between them. And strokes at any time keep none.

import { describe, expect, it } from 'vitest'

import { goesHow } from '../music/off-beats'
import { onBeats, ownBeat } from '../music/own-beat'

const every = (apart: number, count: number): number[] =>
  Array.from({ length: count }, (_, n) => n * apart)
/** Strokes so many ms beside their places, in a row of no order. */
const beside = (secs: readonly number[], ms: number): number[] =>
  secs.map((sec, n) => sec + (ms * (((n * 7) % 11) - 5)) / 5 / 1000)

describe('the beat of some strokes', () => {
  // A figure and no row of one length, which fits more than one beat.
  const FIGURE = every(4, 8).flatMap((bar) =>
    [0, 0.5, 1, 1.5, 1.75, 2, 3, 3.5].map((at) => bar + at),
  )

  // At 150 BPM a sixteenth comes as soon before the next stroke as a grace note does.
  it.each([84, 100, 128, 150])('is found at %s BPM, in eighths and in sixteenths', (bpm) => {
    const secs = FIGURE.map((at) => 0.7 + (at * 60) / bpm)
    const own = ownBeat(beside(secs, 6))
    expect(own?.keeps).toBe(true)
    expect(own?.parts).toBe(4)
    expect(own?.bpm).toBeCloseTo(bpm, 0)
    expect(own?.within).toBeLessThan(9)
    // Each stroke is on the place it was played for.
    const places = own?.strokes.map(({ place }) => place) ?? []
    const [first] = places
    expect(places.map((place) => place - first)).toEqual(FIGURE)
  })

  it('is counted twice as fast where it is slow', () => {
    const own = ownBeat(FIGURE)
    expect(own?.bpm).toBeCloseTo(120, 0)
    expect(own?.strokes.map(({ place }) => place)).toEqual(FIGURE.map((at) => 2 * at))
  })

  it('is followed where the tempo gives, so that no stroke comes on another place', () => {
    let at = 0
    const secs = every(1, 96).map((n) => {
      const now = at
      at += 30 / (92 + 7 * Math.sin(n / 15))
      return now
    })
    const own = ownBeat(secs)
    expect(own?.keeps).toBe(true)
    const places = own?.strokes.map(({ place }) => place) ?? []
    expect(places.map((place) => place - places[0])).toEqual(every(0.5, 96))
    // An even beat through all of them is much further from them.
    expect(own?.strays).toBeGreaterThan(3 * (own?.within ?? Infinity))
    expect(own?.slowest).toBeLessThan(90)
    expect(own?.fastest).toBeGreaterThan(95)
  })

  it('is in triplets where they are, and leaves out what leads to another stroke', () => {
    const long = every(4, 6).flatMap((bar) =>
      [0, 2 / 3, 1, 5 / 3, 2, 7 / 3, 8 / 3, 3].map((at) => ((bar + at) * 60) / 110),
    )
    expect(ownBeat(long)).toMatchObject({ parts: 3, keeps: true })
    // A grace note before every fourth stroke, and the strings of a chord.
    const plain = every(0.3, 40)
    const graced = plain.flatMap((sec, n) => (n % 4 === 3 ? [sec - 0.07, sec, sec + 0.02] : [sec]))
    const own = ownBeat(graced)
    expect(own?.keeps).toBe(true)
    expect(own?.bpm).toBeCloseTo(ownBeat(plain)?.bpm ?? 0, 0)
    // They belong on the place of the stroke that they lead to.
    const places = own?.strokes.map(({ place }) => place) ?? []
    expect(places[3]).toBe(places[4])
  })

  it('is nothing for a few strokes, and none for those that come at any time', () => {
    expect(ownBeat(every(0.5, 7))).toBeUndefined()
    expect(ownBeat(every(0.5, 8))).toBeDefined()
    let state = 7
    const draw = (): number => (state = (state * 16_807) % 2_147_483_647) / 2_147_483_647
    let at = 0
    const any = every(1, 60).map(() => (at += 0.08 + 0.7 * draw()))
    expect(ownBeat(any)?.keeps).toBe(false)
  })
})

describe('a few strokes that stray', () => {
  it('keep no beat, where many that stray as far do', () => {
    // As far as 25 ms, where a sixteenth is 125 ms: a few are so near to some beat by chance.
    const few = ownBeat(beside(every(0.5, 10), 25))
    const many = ownBeat(beside(every(0.5, 40), 25))
    expect([few?.keeps, many?.keeps]).toEqual([false, true])
    expect(ownBeat(beside(every(0.5, 10), 6))?.keeps).toBe(true)
  })
})

describe('strokes on beats that are known', () => {
  it('belong on the nearest place, and in triplets where they are far nearer to those', () => {
    const { parts, strokes } = onBeats([0, 0.52, 0.97, 1.5, 1.78, 2], 0.5)
    expect(parts).toBe(4)
    expect(strokes.map(({ place }) => place)).toEqual([0, 0.5, 1, 1.5, 1.75, 2])
    expect(onBeats([0, 0.34, 0.66, 1, 1.33, 1.67], 0.5).parts).toBe(3)
  })

  it('go by their own beat where they were played faster than they are counted', () => {
    // Four percent faster: after eight beats they are a third of a beat before their places.
    const beats = every(0.5, 32).map((beat) => beat * 0.96)
    expect(onBeats(beats, 0.5).strokes.map(({ place }) => place)).toEqual(every(0.5, 32))
  })
})

describe('how a row of strokes goes', () => {
  it('is read past what all of them are late by', () => {
    const late = every(0.25, 32).map((beat) => beat + 0.05)
    expect(goesHow(late)).toEqual({ how: 'straight' })
    expect(goesHow(every(1 / 3, 24).map((beat) => beat + 0.05))).toEqual({ how: 'triplets' })
    const swung = every(0.25, 32).map((beat, n) => beat + 0.05 + (n % 2) * 0.05)
    expect(goesHow(swung)).toEqual({ how: 'swung', swing: 0.6, grid: 0.25 })
  })
})
