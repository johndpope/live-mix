// Music that follows the chords of its section: held, struck in a rhythm, one
// note at a time, strummed, or as a bass line. What makes a row of chords one
// part and not a list is how little moves from one to the next, so each chord
// is set out as near to the one before as its notes allow. That is searched
// for among every way there is, since a rule of thumb that holds for three
// voices fails for five.

import { seededUnit } from '../../core/clips/chance'
import { mod } from '../../core/makers/key'
import { NEAR } from './bars'
import { momentOf } from './feel'
import { goneOver, goOver } from './go-over'
import { areMud, areMudInHand } from './rubs'
import { type RhythmHit } from './steps'
import { type BarShape, type BeatNote, type Chord, type TimedChord, VELOCITY } from './types'

/** How a part follows the chords it is given. */
export interface FollowOptions {
  /** A `bass` plays what each chord stands on, the note after its slash, and the others its tones. */
  readonly style: 'chords' | 'arp' | 'strum' | 'bass'
  /** The lowest and the highest note it plays, as MIDI notes. */
  readonly low: number
  readonly high: number
  /** Notes of a chord, 1 to 8: 4 when absent. */
  readonly voices?: number
  /** When it is struck, and how hard. */
  readonly rhythm?: readonly RhythmHit[]
  /**
   * Beats from one hit to the next when there is no rhythm, counted from
   * where each chord begins, so that a chord is struck when it comes in.
   */
  readonly every?: number
  /** How much of the time to the next hit a note lasts, from 0.05: all of it when absent, and into the next over 1. */
  readonly hold?: number
  /** The order of an arpeggio: `up` when absent. */
  readonly order?: 'up' | 'down' | 'up-down' | 'random'
  /** Beats from one string of a strum to the next: 0.04 when absent. */
  readonly spread?: number
  /** What a bass plays: `roots` when absent. */
  readonly line?: 'roots' | 'octaves' | 'fifths' | 'walk'
  /** How hard it plays where a rhythm says `x`, or says nothing. */
  readonly velocity?: number
  /** What its draws are keyed by: the piece's seed, then the part and the section. */
  readonly seed: number
  readonly place: readonly (string | number)[]
  /** The voicing the chords before these ended on, which the first of these is set out from. */
  readonly from?: readonly number[]
  /**
   * For chords that go over into each other, as what is bowed, blown or sung does: for how many
   * beats a note that is left is held on under the chord that begins on a beat, and none where no
   * chord does. A voice that keeps its note goes on with it.
   */
  readonly carried?: (beat: number) => number
  /** The section, whose bars the draws are keyed by as well. */
  readonly shape: BarShape
}

// --- Which notes ------------------------------------------------------------------

/** Two notes under C3 stand at least this far apart, or the chord is mud. */
const LOW_GAP = 3
const C3 = 48
const MOST_VOICES = 8

/**
 * How much a chord misses a tone, the least first. Its fifth says nothing,
 * and its root is most often played by a bass. An altered fifth is what the
 * chord is called after. The last two are its seventh, or its sixth, and its
 * third, or what is played in its place.
 */
function missed(tone: number): number {
  if (tone === 7) return 0
  if (tone === 0) return 1
  if (tone > 12) return 2 + tone / 100
  return tone < 6 ? 5 : tone < 9 ? 3 : 4
}

/** Which tone is doubled first: the root, the fifth, the third, then any other. */
const doubled = (tone: number): number => (tone === 0 ? 0 : tone > 8 ? 3 : tone < 6 ? 2 : 1)

/** The pitch classes `voices` notes of a chord play, one that is doubled as often as it is played. */
function classesOf(chord: Chord, voices: number, low: number, high: number): number[] {
  const pitch = (tone: number): number => mod(chord.root + tone, 12)
  /** How many notes of the range are that tone. */
  const room = (tone: number): number =>
    Math.floor((high - low - mod(pitch(tone) - low, 12)) / 12) + 1
  const tones = chord.tones.filter(
    (tone, i, all) =>
      room(tone) > 0 && all.findIndex((other) => pitch(other) === pitch(tone)) === i,
  )
  const kept = [...tones].sort((a, b) => missed(b) - missed(a)).slice(0, voices)
  const order = [...kept].sort((a, b) => doubled(a) - doubled(b))
  const again = Array.from({ length: voices }, (_, time) =>
    order.filter((tone) => room(tone) > time + 1),
  )
  return [...kept, ...again.flat()].slice(0, voices).map(pitch)
}

/**
 * What decides between two ways that move as little as each other: no
 * neighbours a step apart, no gap of more than an octave, and near the
 * middle. For eight voices it adds up to less than one semitone.
 */
const taste = (gap: number, away: number): number => (gap < 3 || gap > 12 ? 0.02 : 0) + away / 2000

/** A way to set out a chord. */
interface Laid {
  /** Its notes, the lowest first. */
  readonly notes: readonly number[]
  /** How far they are from where they were wanted, with the taste of it. */
  readonly cost: number
  /** The notes that it had to do without. */
  readonly barred: ReadonlySet<number>
}

/**
 * The notes of `classes` between `low` and `high` that are in all nearest to
 * `targets`, the lowest to the lowest and so on up, and none of them `barred`.
 * Nothing when there is no such way. They are placed from the lowest up, and
 * of every two ways that placed the same classes up to the same note only the
 * better is kept, which leaves the best of all at the end.
 */
function arranged(
  classes: readonly number[],
  targets: readonly number[],
  low: number,
  high: number,
  barred: ReadonlySet<number>,
): Laid | undefined {
  const kinds = [...new Set(classes)]
  const times = kinds.map((kind) => classes.filter((other) => other === kind).length)
  // How often each class has been placed, as the digits of one number: placing a note adds to it.
  const units = times.map((_, k) => times.slice(0, k).reduce((all, count) => all * (count + 1), 1))
  const states = times.reduce((all, count) => all * (count + 1), 1)
  // Beside that stands the note placed last: 0 for none yet, 1 for the lowest of the range.
  const span = high - low + 2
  const costs = new Float64Array(states * span).fill(Infinity)
  const cameFrom = new Int32Array(states * span)
  costs[0] = 0
  for (let state = 0; state < states - 1; state += 1) {
    const placed = times.map((count, k) => Math.floor(state / units[k]) % (count + 1))
    const target = targets[placed.reduce((sum, count) => sum + count, 0)]
    for (let last = 0; last < span; last += 1) {
      const at = state * span + last
      if (costs[at] === Infinity) continue
      const free = low + last
      for (let k = 0; k < kinds.length; k += 1) {
        if (placed[k] === times[k]) continue
        for (let note = free + mod(kinds[k] - free, 12); note <= high; note += 12) {
          const gap = last === 0 ? LOW_GAP : note - free + 1
          if ((note < C3 && gap < LOW_GAP) || barred.has(note)) continue
          const away = Math.abs(note - (low + high) / 2)
          const cost = costs[at] + Math.abs(note - target) + taste(gap, away)
          const to = (state + units[k]) * span + note - low + 1
          if (cost >= costs[to]) continue
          costs[to] = cost
          cameFrom[to] = at
        }
      }
    }
  }
  let at = (states - 1) * span
  for (let end = at; end < states * span; end += 1) if (costs[end] < costs[at]) at = end
  const cost = costs[at]
  if (cost === Infinity) return undefined
  const notes: number[] = []
  for (; at > 0; at = cameFrom[at]) notes.push(low + (at % span) - 1)
  return { notes: notes.reverse(), cost, barred }
}

/** The first two notes of a chord that rub where they lie, however well they go together higher up. */
function rubIn(notes: readonly number[]): readonly number[] {
  for (const [i, low] of notes.entries()) {
    const over = new Set(notes.map((note) => mod(note - low, 12)))
    const other = notes.slice(i + 1).find((note) => {
      return areMud(low, note) && areMudInHand(low, note, over)
    })
    if (other !== undefined) return [low, other]
  }
  return []
}

/** After so many ways in which two notes rub, the nearest is taken. Of 15,000 chords in ranges of every kind none took more than 24. */
const MOST_WAYS = 100

/**
 * The nearest way to set out `classes` in which no two notes rub, or the
 * nearest of all where each has two that do. Of two notes that rub one has to
 * go, so the search goes on without the one and without the other, from the
 * way that moves the least each time: the first in which nothing rubs is the
 * nearest of those.
 */
function clearest(
  classes: readonly number[],
  targets: readonly number[],
  low: number,
  high: number,
): readonly number[] {
  const without = (barred: ReadonlySet<number>): Laid[] => {
    const way = arranged(classes, targets, low, high, barred)
    return way ? [way] : []
  }
  const [nearest] = without(new Set())
  let ways = nearest ? [nearest] : []
  for (let looked = 0; looked < MOST_WAYS && ways.length > 0; looked += 1) {
    const least = ways.reduce((best, way) => (way.cost < best.cost ? way : best))
    const rub = rubIn(least.notes)
    if (rub.length === 0) return least.notes
    ways = ways.filter((way) => way !== least)
    for (const note of rub) ways.push(...without(new Set([...least.barred, note])))
  }
  return nearest?.notes ?? []
}

/** Where `count` voices would stand if nothing moved: as before, or spread round the middle at the start. */
function targetsFor(before: readonly number[], count: number, middle: number): readonly number[] {
  if (before.length === count) return before
  return Array.from({ length: count }, (_, i) => {
    if (before.length === 0) return middle + 4 * (i - (count - 1) / 2)
    // With another number of voices, each stands where it would between the same two ends.
    const at = count === 1 ? (before.length - 1) / 2 : (i * (before.length - 1)) / (count - 1)
    const under = before[Math.floor(at)]
    return under + (at % 1) * (before[Math.ceil(at)] - under)
  })
}

/** A chord set out as near to `before` as it goes with no two notes that rub, in fewer notes where there is no room for all. */
function voicing(
  chord: Chord,
  before: readonly number[],
  voices: number,
  low: number,
  high: number,
): number[] {
  for (let count = voices; count > 0; count -= 1) {
    const classes = classesOf(chord, count, low, high)
    const notes = clearest(classes, targetsFor(before, classes.length, (low + high) / 2), low, high)
    if (notes.length > 0) return [...notes]
  }
  return []
}

// --- When -------------------------------------------------------------------------

/** One hit on a chord: when, how long its notes last and were to last, and how hard it is. */
type Strike = Omit<BeatNote, 'note'>

/** The shortest time from hit to hit, a fourth of a sixteenth: shorter is no rhythm but a hang. */
const SHORTEST = 1 / 16

/** When a chord is struck: at the hits of the rhythm, every so often, or once when it comes in. */
function strikesOf(
  { beat, beats }: TimedChord,
  { rhythm, hold = 1, velocity = VELOCITY.plain }: FollowOptions,
  every = beats,
): Strike[] {
  const end = beat + beats
  const share = Math.max(0.05, hold)
  const strike = (at: number, next: number, hit: number): Strike => ({
    beat: at,
    // One that is held into the next hit goes over the end of its chord as well.
    beats: Math.min(share * (next - at), Math.max(1, share) * (end - at)),
    ...(share !== 1 && { given: Math.min(next, end) - at }),
    velocity: Math.min(1, (velocity / VELOCITY.plain) * hit),
  })
  if (rhythm) {
    return rhythm.flatMap((hit, i) => {
      if (hit.beat < beat - NEAR || hit.beat >= end - NEAR) return []
      return [strike(hit.beat, rhythm[i + 1]?.beat ?? end, hit.velocity)]
    })
  }
  const apart = Math.max(SHORTEST, every)
  const count = Math.max(1, Math.ceil(beats / apart - NEAR))
  return Array.from({ length: count }, (_, i) => {
    const at = beat + i * apart
    return strike(at, Math.min(at + apart, end), VELOCITY.plain)
  })
}

/** The notes of a voicing in the order an arpeggio plays them, for `count` hits. */
function inOrder(
  notes: readonly number[],
  count: number,
  order: FollowOptions['order'],
  draw: (round: number, note: number) => number,
): number[] {
  const down = [...notes].reverse()
  const once = (round: number): readonly number[] => {
    switch (order) {
      case 'down':
        return down
      case 'up-down':
        return [...notes, ...down.slice(1, -1)]
      case 'random':
        // Every note once each time round, so that none is missing for long.
        return [...notes].sort((a, b) => draw(round, a) - draw(round, b))
      case 'up':
      case undefined:
        return notes
    }
  }
  const out: number[] = []
  for (let round = 0; notes.length > 0 && out.length < count; round += 1) out.push(...once(round))
  return out.slice(0, count)
}

// --- Bass lines -------------------------------------------------------------------

/** The lowest note of a pitch class from `low` up. */
const lowest = (pitch: number, low: number): number => low + mod(pitch - low, 12)

/** What a leap costs a walk, by its semitones: steps are free, and a tritone or a seventh is dear. */
const LEAP = [20, 0, 0, 0.2, 0.2, 0.4, 1.2, 0.4, 0.9, 0.9, 2, 2, 0.6]
/** What a note that is not the chord's costs, where another chord of the section has it, and where none has. */
const PASSING = 0.3
const STRANGE = 1.5
/** What a walk does only where there is no other way. */
const FORBIDDEN = 8

/** The pitch classes of a chord and of what it stands on. */
const pitchesOf = (chord: Chord): number[] => [
  chord.bass,
  ...chord.tones.map((tone) => mod(chord.root + tone, 12)),
]

/** Where a walk begins and where it goes: up to which note of the next chord, if one follows. */
interface Way {
  readonly start: number
  readonly goal: number | undefined
  readonly low: number
  readonly high: number
}

/**
 * A walk of `count` notes over a chord that arrives at its goal by a step or
 * a fifth: notes of the chord, and between them others that come by a step
 * and go by one. Those are by choice of `known`, the notes of the section's
 * chords, which is as near as there is to a key here. It is the cheapest of
 * every way there is. `draw` adds a little to the price of each note, so that
 * one change of chords is not walked the same way each time.
 */
function walk(
  chord: Chord,
  count: number,
  { start, goal, low, high }: Way,
  known: ReadonlySet<number>,
  draw: (step: number, note: number) => number,
): number[] {
  const own = new Set(pitchesOf(chord))
  const notes = Array.from({ length: high - low + 1 }, (_, i) => low + i)
  const passing = notes.map((note) => !own.has(note % 12))
  /** What a note costs at a step, wherever it was come from. */
  const price = (note: number, i: number, step: number): number => {
    const strange = passing[i] ? (known.has(note % 12) ? PASSING : STRANGE) : 0
    const paid = draw(step, note) / 2 + strange + (note === start ? PASSING : 0)
    if (step < count - 1) return paid
    if (goal === undefined) return paid + (passing[i] ? FORBIDDEN : 0)
    const apart = Math.abs(goal - note)
    const arrives = apart === 1 || apart === 2 || (apart === 7 && !passing[i])
    return paid + (arrives ? apart / 20 : 2 * FORBIDDEN)
  }
  let costs = notes.map((note) => (note === start ? 0 : Infinity))
  const cameFrom: number[][] = []
  for (let step = 1; step < count; step += 1) {
    const from = notes.map(() => 0)
    const before = costs
    costs = notes.map((note, i) => {
      let best = Infinity
      before.forEach((cost, at) => {
        const apart = Math.abs(i - at)
        const leaps = (passing[i] || passing[at]) && apart > 2
        const total = cost + (LEAP[apart] ?? 4) + (leaps ? FORBIDDEN : 0)
        if (total >= best) return
        best = total
        from[i] = at
      })
      return best + price(note, i, step)
    })
    cameFrom.push(from)
  }
  let at = costs.reduce((best, cost, i) => (cost < costs[best] ? i : best), 0)
  const line = [notes[at]]
  for (const from of cameFrom.reverse()) {
    at = from[at]
    line.push(notes[at])
  }
  return line.reverse()
}

/** The note a bass goes to and back from: the octave of its note, or the chord's fifth over it. */
function other(chord: Chord, bass: number, line: 'octaves' | 'fifths'): number {
  if (line === 'octaves') return bass + 12
  const fifth = mod(chord.root + (chord.tones.find((tone) => tone > 5 && tone < 9) ?? 7), 12)
  // On a chord that stands on its fifth, that is its root.
  return lowest(fifth === chord.bass ? chord.root : fifth, bass)
}

// --- All of it --------------------------------------------------------------------

/** Whether a part that follows a chord finds a note of it between its two ends. With none it is silent on it. */
export const hasNote = (
  { root, tones, bass }: Chord,
  { style, low, high }: Pick<FollowOptions, 'style' | 'low' | 'high'>,
): boolean =>
  (style === 'bass' ? [bass] : tones.map((tone) => mod(root + tone, 12))).some(
    (pitch) => lowest(pitch, low) <= high,
  )

/** How often a style is struck when nothing is said: an arpeggio and a bass that moves need more than one hit. */
function everyOf({ style, line = 'roots', every }: FollowOptions): number | undefined {
  if (every !== undefined) return every
  if (style === 'arp') return 0.5
  return style === 'bass' && line !== 'roots' ? 1 : undefined
}

/**
 * The notes of a part that follows `chords`, and the voicing it ended on,
 * which the chords after these go on `from`: a bass leaves that as it was. No
 * note lasts past its chord, and where there is no chord there is none.
 */
export function follow(
  chords: readonly TimedChord[],
  options: FollowOptions,
): { notes: BeatNote[]; last: number[] } {
  const { style, line = 'roots', spread = 0.04, seed, place, shape } = options
  const low = Math.max(0, Math.ceil(options.low))
  const high = Math.min(127, Math.floor(options.high))
  const voices = Math.min(MOST_VOICES, Math.max(1, Math.round(options.voices ?? 4)))
  const notes: BeatNote[] = []
  let last = [...(options.from ?? [])].sort((a, b) => a - b)
  if (low > high) return { notes, last }
  const known = new Set(chords.flatMap(({ chord }) => (chord ? pitchesOf(chord) : [])))
  const carried = goOver(options) ? options.carried : undefined
  /** Chords that go over into each other, each with its notes. */
  const over: BeatNote[][] = []

  chords.forEach((timed, index) => {
    const { chord } = timed
    if (!chord) return
    const strikes = strikesOf(timed, options, everyOf(options))
    // One that no hit falls on is not heard, so the next moves from what was heard before it.
    if (strikes.length === 0) return
    const draw = (beat: number, ...parts: (string | number)[]): number => {
      const bar = Math.floor(beat / shape.beatsPerBar + NEAR)
      return seededUnit(seed, ...place, bar, momentOf(beat - bar * shape.beatsPerBar), ...parts)
    }
    const oneEach = (line: readonly number[]): void => {
      line.forEach((note, i) => notes.push({ ...strikes[i], note }))
    }

    if (style === 'bass') {
      const bass = lowest(chord.bass, low)
      if (bass > high) return
      if (line === 'walk') {
        const next = chords[index + 1]?.chord
        const goal = next ? lowest(next.bass, low) : undefined
        // Over two octaves up it would be a tune and no bass, however wide its range.
        const way = { start: bass, goal, low, high: Math.min(high, low + 24) }
        const chance = (step: number, note: number): number =>
          draw(strikes[step].beat, 'walk', note)
        oneEach(walk(chord, strikes.length, way, known, chance))
        return
      }
      const away = line === 'roots' ? bass : other(chord, bass, line)
      oneEach(strikes.map((_, i) => (i % 2 === 1 && away <= high ? away : bass)))
      return
    }

    last = voicing(chord, last, voices, low, high)
    if (style === 'arp') {
      const order = (round: number, note: number): number => draw(timed.beat, 'order', round, note)
      oneEach(inOrder(last, strikes.length, options.order, order))
      return
    }
    if (carried) {
      if (last.length > 0) over.push(last.map((note) => ({ ...strikes[0], note })))
      return
    }
    strikes.forEach(({ beat, beats, given, velocity }, i) => {
      const strings = style === 'strum' && i % 2 === 1 ? [...last].reverse() : last
      // Half of its time at most, so that the last string is heard as well, and before the next stroke.
      const widest = Math.min(beats, given ?? beats) / 2 / Math.max(1, last.length - 1)
      const apart = style === 'strum' ? Math.min(Math.max(0, spread), widest) : 0
      strings.forEach((note, k) => {
        const late = k * apart
        notes.push({
          ...{ beat: beat + late, beats: beats - late, note, velocity },
          ...(given !== undefined && { given: given - late }),
          ...(style === 'strum' && { stroke: beat }),
        })
      })
    })
  })
  return { notes: carried && over.length > 0 ? goneOver(over, carried) : notes, last }
}
