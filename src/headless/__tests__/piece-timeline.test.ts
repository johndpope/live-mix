// Where the bars and beats of a piece fall.

import { describe, expect, it } from 'vitest'

import { type Section } from '../piece/format'
import { Timeline } from '../piece/timeline'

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

  it('goes round where it loops', () => {
    const line = new Timeline([section('A', {}), SLOW], true)
    expect(line.secondsAt(22)).toBeCloseTo(14, 9)
    expect(line.secondsAt(22 + 16)).toBeCloseTo(14 + 8, 9)
    expect(line.secondsAt(-3)).toBeCloseTo(-3, 9)
    expect(line.beatAt(14 + 8.5)).toBeCloseTo(22 + 16.5, 9)
    expect(line.barAt(22 + 4)).toEqual({ bar: 2, beat: 1 })
    expect(line.tempoAt(22 + 17)).toBe(60)
  })
})
