// Where the bars and beats of a piece fall.

import { describe, expect, it } from 'vitest'

import { type Section } from '../piece/format'
import { type Bend, Timeline } from '../piece/timeline'

const section = (name: string, how: Partial<Section>): Section => ({
  ...{ name, bars: 4, beatsPerBar: 4, pickup: 0, tempo: [120, 120] as const },
  ...{ chords: [], lines: new Map(), moves: [] },
  ...how,
})

const SLOW = section('slow', { bars: 2, beatsPerBar: 3, tempo: [60, 60] })
const RISE = section('rise', { tempo: [60, 120] })

describe('where a piece is at each beat', () => {
  it('is laid out section by section, each at its own tempo and meter', () => {
    const { places, beats, seconds } = new Timeline([section('A', {}), SLOW, SLOW], false)
    expect(
      places.map(({ bar, beat, startSec, endSec, round }) => [bar, beat, startSec, endSec, round]),
    ).toEqual([
      [1, 0, 0, 8, 0],
      [5, 16, 8, 14, 0],
      [7, 22, 14, 20, 1],
    ])
    expect([beats, seconds]).toEqual([28, 20])
  })

  it('names the bar and the beat of it', () => {
    const line = new Timeline([section('A', {}), SLOW], false)
    expect(line.barAt(0)).toEqual({ bar: 1, beat: 1 })
    expect(line.barAt(6.5)).toEqual({ bar: 2, beat: 3.5 })
    expect(line.barAt(16)).toEqual({ bar: 5, beat: 1 })
    expect(line.barAt(20)).toEqual({ bar: 6, beat: 2 })
  })

  it('goes evenly from one tempo to another, and is found again from its seconds', () => {
    const line = new Timeline([RISE, section('A', {})], false)
    // Half way through its beats it is at 90.
    expect(line.tempoAt(8)).toBeCloseTo(90, 9)
    expect(line.tempoAt(20)).toBe(120)
    const step = 1e-4
    expect((60 * step) / (line.secondsAt(8 + step) - line.secondsAt(8))).toBeCloseTo(90, 2)
    for (const beat of [0, 3.7, 8, 15.99, 16, 21.5]) {
      expect(line.beatAt(line.secondsAt(beat))).toBeCloseTo(beat, 9)
    }
  })

  it('keeps the tempo of its ends before its start and after its end', () => {
    const line = new Timeline([RISE], false)
    expect(line.secondsAt(-1)).toBeCloseTo(-1, 9)
    expect(line.beatAt(-1)).toBeCloseTo(-1, 9)
    expect(line.secondsAt(18) - line.seconds).toBeCloseTo(1, 9)
    expect(line.beatAt(line.seconds + 1)).toBeCloseTo(18, 9)
  })

  it('begins with its pickup, which one that loops has no time for before its start', () => {
    const led = section('A', { pickup: 2 })
    const line = new Timeline([led], false)
    expect([line.pickup, line.secondsAt(-2), line.secondsAt(0), line.seconds]).toEqual([2, 0, 1, 9])
    const loop = new Timeline([led], true)
    expect([loop.pickup, loop.secondsAt(0), loop.seconds]).toEqual([0, 0, 8])
  })

  it('begins with a later pickup, where that is longer than all that comes before it', () => {
    const short = section('X', { bars: 1, beatsPerBar: 1 })
    const led = section('A', { bars: 1, pickup: 3 })
    const line = new Timeline([short, led], false)
    expect(line.pickup).toBe(2)
    // The first of its beats falls on the very start, and each of the others on one of its own.
    expect([-2, -1, 0, 1].map((beat) => line.secondsAt(beat))).toEqual([0, 0.5, 1, 1.5])
    expect(line.places.map(({ beat, startSec }) => [beat, startSec])).toEqual([
      [0, 1],
      [1, 1.5],
    ])
    // Behind as much as it needs it begins nothing earlier, and one that goes round has room at its end.
    expect(new Timeline([section('X', {}), led], false).pickup).toBe(0)
    expect(new Timeline([short, short, short, led], false).pickup).toBe(0)
    expect(
      new Timeline([section('X', { bars: 1, beatsPerBar: 1, pickup: 1 }), led], false).pickup,
    ).toBe(2)
    expect(new Timeline([short, led], true).pickup).toBe(0)
  })

  it('goes round where it loops', () => {
    const line = new Timeline([section('A', {}), SLOW], true)
    expect(line.secondsAt(22)).toBeCloseTo(14, 9)
    expect(line.secondsAt(22 + 16)).toBeCloseTo(14 + 8, 9)
    expect(line.secondsAt(-3)).toBeCloseTo(-3, 9)
    expect(line.beatAt(14 + 8.5)).toBeCloseTo(22 + 16.5, 9)
    expect(line.barAt(22 + 4)).toEqual({ bar: 2, beat: 1 })
    expect(line.tempoAt(22 + 17)).toBe(60)
  })

  it('begins anew in each round of something that plays it round and round, and goes on where it loops', () => {
    const led = section('A', { pickup: 2 })
    const round = new Timeline([led, SLOW], false).goingRound()
    expect([round.loop, round.isAnew, round.pickup]).toEqual([true, true, 0])
    expect([round.secondsAt(0), round.secondsAt(16), round.seconds]).toEqual([0, 8, 14])
    const loop = new Timeline([led], true)
    expect(loop.goingRound()).toBe(loop)
    expect(loop.isAnew).toBe(false)
  })
})

describe('a beat that gives and takes', () => {
  /** Slower into the end of the first section, back in tempo at once, and held back a little at the very end. */
  const BEND: Bend = [
    [10, 1],
    [16, 0.5],
    [16, 1],
    [24, 1.2],
    [32, 0.8],
  ]
  const factorAt = (beat: number): number => {
    if (beat < 10) return 1
    if (beat < 16) return 1 - (0.5 * (beat - 10)) / 6
    if (beat < 24) return 1 + (0.2 * (beat - 16)) / 8
    return beat < 32 ? 1.2 - (0.4 * (beat - 24)) / 8 : 0.8
  }
  /** The seconds between two beats, a thousandth of a beat at a time. */
  const summed = (from: number, to: number, tempoAt: (beat: number) => number): number => {
    const steps = Math.round((to - from) * 1000)
    let sec = 0
    for (let n = 0; n < steps; n += 1) sec += 0.06 / tempoAt(from + (n + 0.5) / 1000)
    return sec
  }

  it.each<[string, Section, (beat: number) => number]>([
    ['one tempo', section('A', {}), () => 120],
    ['a tempo that changes', RISE, (beat) => 60 + (60 * (beat % 16)) / 16],
  ])('lies where all of it adds up to, with %s', (_, a, written) => {
    const line = new Timeline([a, a], false, () => BEND)
    const paceAt = (beat: number): number => written(beat) * factorAt(beat)
    for (const beat of [3, 10, 13.5, 16, 20, 25.25, 32]) {
      expect(line.secondsAt(beat)).toBeCloseTo(summed(0, beat, paceAt), 3)
      expect(line.beatAt(line.secondsAt(beat))).toBeCloseTo(beat, 9)
      expect(line.tempoAt(beat)).toBeCloseTo(beat === 32 ? written(31.9999) * 0.8 : paceAt(beat), 1)
    }
    expect(line.places.map(({ startSec }) => startSec)).toEqual([0, line.secondsAt(16)])
    expect(line.seconds).toBe(line.places[1].endSec)
    expect(line.barAt(17)).toEqual({ bar: 5, beat: 2 })
  })

  it('goes on past the end as it ended, and before the start as it began', () => {
    const led = section('A', { pickup: 2 })
    const line = new Timeline([led], false, () => [
      [0, 0.5],
      [16, 0.25],
    ])
    expect(line.secondsAt(-2)).toBeCloseTo(0, 9)
    expect(line.secondsAt(0)).toBeCloseTo(2, 9)
    expect(line.secondsAt(17) - line.seconds).toBeCloseTo(2, 9)
    expect(line.beatAt(line.seconds + 2)).toBeCloseTo(17, 9)
  })

  it('goes round where it loops, as long each time', () => {
    const line = new Timeline([section('A', {})], true, () => [[8, 0.5]])
    expect(line.seconds).toBe(16)
    expect(line.secondsAt(16 + 3)).toBeCloseTo(16 + 3, 9)
    expect(line.secondsAt(-1)).toBeCloseTo(-1, 9)
    expect(line.beatAt(16 + 3)).toBeCloseTo(16 + 3, 9)
  })

  it('is bent in some of its sections and not in others', () => {
    const steady = section('B', {})
    const bends = (its: Section): Bend => (its === steady ? [] : [[0, 0.5]])
    const line = new Timeline([section('A', {}), steady, section('C', {})], false, bends)
    expect(line.places.map(({ startSec, endSec }) => endSec - startSec)).toEqual([16, 8, 16])
  })
})
