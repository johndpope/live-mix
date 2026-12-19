// Where everything of a piece lies in time. Its sections are laid end to end,
// first in beats and then in seconds, by the tempo of each. A pickup is played
// over the end of the section before. At the very start there is none, so a
// piece that begins with one begins that much earlier, as it does for one that
// is longer than all there is before it, and one that loops plays it over its
// own end. Such a piece goes round: a beat past its end is one past
// its start, a round later. A player may give and take beside all that: a bend
// says how many times as fast as it is written the beat goes.

import { type Section } from './format'

/**
 * How many times as fast as it is written the beat goes, at beats of the piece.
 * It goes evenly from each to the next, at once where two stand on one beat,
 * and stays what it is before the first and after the last.
 */
export type Bend = readonly (readonly [beat: number, factor: number])[]

/** A section at one of the places it has in the form. */
export interface PlacedSection {
  readonly section: Section
  /** Its place in the form, from 0. */
  readonly index: number
  /** How often it was played before this: 0 the first time. */
  readonly round: number
  /** The number of its first bar in the piece, from 1. */
  readonly bar: number
  /** The beat of the piece it begins on, and how many it has. */
  readonly beat: number
  readonly beats: number
  readonly startSec: number
  readonly endSec: number
}

/** Some beats in which the tempo goes evenly from one to another: a section, or a stretch of one that is bent. */
interface Ramp {
  readonly beat: number
  readonly beats: number
  readonly tempo: readonly [from: number, to: number]
  readonly startSec: number
  readonly endSec: number
}

/** Seconds from the start of a ramp to its beat `beat`, where the tempo goes evenly from one to the other. */
function secondsInto([from, to]: readonly [number, number], beats: number, beat: number): number {
  const change = (to - from) / beats
  // Under this the closed form loses more to rounding than the tempo changes by.
  if (Math.abs(to - from) < 1e-6) return (beat * 60) / from
  return (60 / change) * Math.log1p((change * beat) / from)
}

/** Beats from the start of a ramp to `sec` seconds into it. */
function beatsInto([from, to]: readonly [number, number], beats: number, sec: number): number {
  const change = (to - from) / beats
  if (Math.abs(to - from) < 1e-6) return (sec * from) / 60
  return (from / change) * Math.expm1((sec * change) / 60)
}

/** Where the tempo and its bend both change, their product is followed in this many ramps a beat. */
const RAMPS_A_BEAT = 4

/** The ramps of a section that begins at beat `start` of the piece: one, and more where it is bent. */
function rampsOf(
  { tempo }: Section,
  start: number,
  beats: number,
  bend: Bend,
): Omit<Ramp, 'startSec' | 'endSec'>[] {
  if (bend.length === 0) return [{ beat: start, beats, tempo }]
  const [first, last] = tempo
  const points: Bend = [[-Infinity, bend[0][1]], ...bend, [Infinity, bend[bend.length - 1][1]]]
  return points.slice(1).flatMap(([until, then], i) => {
    const [since, now] = points[i]
    const [from, to] = [Math.max(since, start), Math.min(until, start + beats)]
    if (to <= from) return []
    const paceAt = (beat: number): number => {
      const written = first + ((last - first) * (beat - start)) / beats
      const factor = then === now ? now : now + ((then - now) * (beat - since)) / (until - since)
      return written * factor
    }
    const count = first === last || then === now ? 1 : Math.ceil((to - from) * RAMPS_A_BEAT)
    const turn = (n: number): number => (n === count ? to : from + ((to - from) * n) / count)
    return Array.from({ length: count }, (_, n) => ({
      ...{ beat: turn(n), beats: turn(n + 1) - turn(n) },
      tempo: [paceAt(turn(n)), paceAt(turn(n + 1))] as const,
    }))
  })
}

/** The last of those that begin where `at` is or before it, and the first where none does. */
function lastBy<T>(all: readonly T[], at: number, startOf: (each: T) => number): T {
  let low = 0
  let high = all.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (startOf(all[middle]) <= at) low = middle
    else high = middle - 1
  }
  return all[low]
}

/**
 * How many beats some sections need before the first of them: those of its own
 * pickup, or of a later one that is longer than all that comes before it.
 */
function beatsBefore(form: readonly Section[]): number {
  let [beat, most] = [0, 0]
  for (const { bars, beatsPerBar, pickup } of form) {
    most = Math.max(most, pickup - beat)
    beat += bars * beatsPerBar
  }
  return most
}

export class Timeline {
  readonly places: readonly PlacedSection[]
  /** The places in the ramps that their tempo goes in: one each, and more where they are bent. */
  private readonly ramps: readonly Ramp[]
  /** Beats before the first section, for a pickup that needs them. A piece that loops plays it at its end. */
  readonly pickup: number
  readonly beats: number
  readonly seconds: number

  /**
   * @param bendOf How the beat is bent in a section, in beats of the piece.
   * @param alike A section is played each time it comes as it was the first time, down to what is left to chance.
   * @param isAnew It goes round, and begins anew each time: what a foot has left ringing at its end is damped at its start.
   */
  constructor(
    private readonly form: readonly Section[],
    readonly loop: boolean,
    private readonly bendOf: (section: Section) => Bend = () => [],
    private readonly alike = false,
    readonly isAnew = false,
  ) {
    this.pickup = loop ? 0 : beatsBefore(form)
    const rounds = new Map<string, number>()
    const places: PlacedSection[] = []
    const ramps: Ramp[] = []
    let beat = 0
    let bar = 1
    let sec = 0
    form.forEach((section, index) => {
      const round = alike ? 0 : (rounds.get(section.name) ?? 0)
      rounds.set(section.name, round + 1)
      const beats = section.bars * section.beatsPerBar
      const its = rampsOf(section, beat, beats, bendOf(section))
      if (index === 0) sec = (this.pickup * 60) / its[0].tempo[0]
      const startSec = sec
      for (const ramp of its) {
        const endSec = sec + secondsInto(ramp.tempo, ramp.beats, ramp.beats)
        ramps.push({ ...ramp, startSec: sec, endSec })
        sec = endSec
      }
      places.push({ section, index, round, bar, beat, beats, startSec, endSec: sec })
      beat += beats
      bar += section.bars
    })
    this.places = places
    this.ramps = ramps
    this.beats = beat
    this.seconds = sec
  }

  /** The same for something that plays it round after round. One that is over at its end begins anew each time. */
  goingRound(): Timeline {
    return this.loop ? this : new Timeline(this.form, true, this.bendOf, this.alike, true)
  }

  /** The ramp a beat of the piece is in: the first for a pickup, the last for what rings past the end. */
  private rampAt(beat: number): Ramp {
    return lastBy(this.ramps, beat, (ramp) => ramp.beat)
  }

  /** How many rounds past the first a beat is, and where it lies in its own. */
  private around(beat: number): [rounds: number, beat: number] {
    // A hair under a round is the next one's first beat, whatever sum it came from.
    const rounds = this.loop && this.beats > 0 ? Math.floor(beat / this.beats + 1e-9) : 0
    return [rounds, beat - rounds * this.beats]
  }

  /** The second a beat of the piece falls on. */
  secondsAt(asked: number): number {
    const [rounds, beat] = this.around(asked)
    const ramp = this.rampAt(beat)
    const { tempo } = ramp
    const inside = beat - ramp.beat
    const start = rounds * this.seconds + ramp.startSec
    // Before the first section and after the last, the tempo stays what it was there.
    if (inside < 0) return start + (inside * 60) / tempo[0]
    const over = Math.max(0, inside - ramp.beats)
    return start + secondsInto(tempo, ramp.beats, inside - over) + (over * 60) / tempo[1]
  }

  /**
   * The second at which something is heard that is written on a beat and comes
   * at `sec`. A piece that loops plays its pickup over its end, and at its
   * start what is too late for that.
   */
  heardAt(beat: number, sec: number): number {
    const round = this.loop && (beat < 0 || sec > 0) ? Math.floor(sec / this.seconds) : 0
    return sec - round * this.seconds
  }

  /** The beat of the piece that is played at `sec`. */
  beatAt(asked: number): number {
    const rounds = this.loop && this.seconds > 0 ? Math.floor(asked / this.seconds) : 0
    const sec = asked - rounds * this.seconds
    const ramp = lastBy(this.ramps, sec, ({ startSec }) => startSec)
    const { tempo } = ramp
    const inside = sec - ramp.startSec
    const start = rounds * this.beats + ramp.beat
    if (inside < 0) return start + (inside * tempo[0]) / 60
    const over = Math.max(0, sec - ramp.endSec)
    return start + beatsInto(tempo, ramp.beats, inside - over) + (over * tempo[1]) / 60
  }

  /** Beats per minute at a beat of the piece. */
  tempoAt(asked: number): number {
    const [, beat] = this.around(asked)
    const ramp = this.rampAt(beat)
    const [from, to] = ramp.tempo
    const inside = Math.min(1, Math.max(0, (beat - ramp.beat) / ramp.beats))
    return from + (to - from) * inside
  }

  /** The bar a beat of the piece is in, from 1, and the beat of that bar, from 1. */
  barAt(asked: number): { bar: number; beat: number } {
    const [, beat] = this.around(asked)
    const place = lastBy(this.places, beat, (each) => each.beat)
    const { beatsPerBar } = place.section
    const bars = Math.floor((beat - place.beat) / beatsPerBar + 1e-6)
    return { bar: place.bar + bars, beat: beat - place.beat - bars * beatsPerBar + 1 }
  }
}
