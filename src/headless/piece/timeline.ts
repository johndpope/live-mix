// Where everything of a piece lies in time. Its sections are laid end to end,
// first in beats and then in seconds, by the tempo of each. A pickup is played
// over the end of the section before. At the very start there is none, so a
// piece that begins with one begins that much earlier, and one that loops plays
// it over its own end. Such a piece goes round: a beat past its end is one past
// its start, a round later.

import { type Section } from './format'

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

/** Seconds from the start of a section to its beat `beat`, where the tempo goes evenly from one to the other. */
function secondsInto([from, to]: readonly [number, number], beats: number, beat: number): number {
  const change = (to - from) / beats
  // Under this the closed form loses more to rounding than the tempo changes by.
  if (Math.abs(to - from) < 1e-6) return (beat * 60) / from
  return (60 / change) * Math.log1p((change * beat) / from)
}

/** Beats from the start of a section to `sec` seconds into it. */
function beatsInto([from, to]: readonly [number, number], beats: number, sec: number): number {
  const change = (to - from) / beats
  if (Math.abs(to - from) < 1e-6) return (sec * from) / 60
  return (from / change) * Math.expm1((sec * change) / 60)
}

export class Timeline {
  readonly places: readonly PlacedSection[]
  /** Beats before the first section, for its pickup. A piece that loops plays it at its end. */
  readonly pickup: number
  readonly beats: number
  readonly seconds: number

  constructor(
    form: readonly Section[],
    readonly loop: boolean,
  ) {
    this.pickup = loop || form.length === 0 ? 0 : form[0].pickup
    const rounds = new Map<string, number>()
    const places: PlacedSection[] = []
    let beat = 0
    let bar = 1
    let sec = form.length === 0 ? 0 : (this.pickup * 60) / form[0].tempo[0]
    form.forEach((section, index) => {
      const round = rounds.get(section.name) ?? 0
      rounds.set(section.name, round + 1)
      const beats = section.bars * section.beatsPerBar
      const endSec = sec + secondsInto(section.tempo, beats, beats)
      places.push({ section, index, round, bar, beat, beats, startSec: sec, endSec })
      sec = endSec
      beat += beats
      bar += section.bars
    })
    this.places = places
    this.beats = beat
    this.seconds = sec
  }

  /** The place a beat of the piece is in: the first for a pickup, the last for what rings past the end. */
  private placeOf(beat: number): PlacedSection {
    let low = 0
    let high = this.places.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (this.places[middle].beat <= beat) low = middle
      else high = middle - 1
    }
    return this.places[low]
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
    const place = this.placeOf(beat)
    const { tempo } = place.section
    const inside = beat - place.beat
    const start = rounds * this.seconds + place.startSec
    // Before the first section and after the last, the tempo stays what it was there.
    if (inside < 0) return start + (inside * 60) / tempo[0]
    const over = Math.max(0, inside - place.beats)
    return start + secondsInto(tempo, place.beats, inside - over) + (over * 60) / tempo[1]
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
    const last = this.places[this.places.length - 1]
    const place = this.places.find(({ endSec }) => sec < endSec) ?? last
    const { tempo } = place.section
    const inside = sec - place.startSec
    const start = rounds * this.beats + place.beat
    if (inside < 0) return start + (inside * tempo[0]) / 60
    const over = Math.max(0, sec - place.endSec)
    return start + beatsInto(tempo, place.beats, inside - over) + (over * tempo[1]) / 60
  }

  /** Beats per minute at a beat of the piece. */
  tempoAt(asked: number): number {
    const [, beat] = this.around(asked)
    const place = this.placeOf(beat)
    const [from, to] = place.section.tempo
    const inside = Math.min(1, Math.max(0, (beat - place.beat) / place.beats))
    return from + (to - from) * inside
  }

  /** The bar a beat of the piece is in, from 1, and the beat of that bar, from 1. */
  barAt(asked: number): { bar: number; beat: number } {
    const [, beat] = this.around(asked)
    const place = this.placeOf(beat)
    const { beatsPerBar } = place.section
    const bars = Math.floor((beat - place.beat) / beatsPerBar + 1e-6)
    return { bar: place.bar + bars, beat: beat - place.beat - bars * beatsPerBar + 1 }
  }
}
