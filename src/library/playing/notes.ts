// From runs of one pitch to notes: what each is called, where it begins, and
// which of them are only on the way from one note to the next.

import { type Ground, topBetween } from './ground'
import { type Played } from './again'
import { type Run } from './line'
import { FINE, LOWEST, PITCHES, type PitchMap } from './pitches'
import { Settle } from './settle'

/** A run that may have a slide before it. */
export interface Steady extends Played {
  /** Where it stands on its pitch: later than `from` where it slides there. */
  readonly steady: number
}

/** A note in moments, before it is put in seconds. */
export interface Found {
  from: number
  to: number
  steady: number
  /** MIDI note with its fraction. */
  note: number
  strength: number
  other: number
  /** Where it is the note before it played again, how likely that is, as a log of odds. */
  again?: number
}

/** A run longer than this is a note, however it moves. */
const PASSING_MOST = 11
/** What is on the way moves by this much at least, in semitones, and has so much of the way left at most. */
const PASSING_MOVES = 0.45
const PASSING_LEFT = 3
/** A quick slide goes by too fast to be told for a while: so many moments, and it moves by more before that. */
const LOST_MOST = 12
const LOST_MOVES = 0.8
const LOST_LEFT = 12
/** A note has begun where its partials are this near their loudest. */
const BEGUN_DB = 13
/** From one moment to the next it comes up by this at least, before it has begun. */
const RISING_DB = 0.5
/** How many moments into the note before it a note can have begun. */
const REACH = 4
/** A note this far off its pitch has left it, in semitones. */
const LEFT = 0.4
/** How many moments a slide takes at most. */
const SLIDE_MOST = 40
/** Moments after a start in which a note gets as loud as it will, for telling where it began. */
const SWELL = 16
/** A slow start is looked for this many moments back, and has come up by this much since. */
const SLOW_MOST = 40
const SLOW_DB = 6
/** What comes up by more than this in four moments is not slow. */
const STEEP_DB = 6
/** What is this far under the note is not yet the note. */
const FAINT_DB = 20
/** How much a level may go back on its way up. */
const DIP_DB = 0.7
/** A look sees a note this many moments before it is there. */
const FORESEEN = 2
/** Under this note the short looks are not exact, and a pitch that goes less than this from its middle stands still. */
const TRACKED = 46
const STILL = 0.15
/** A short look sees this many moments to both sides of its own. */
const SEEN = 7
/** A note is not played twice in so few moments: what was taken for two is one, with its start told apart. */
const SOON = 9

/** The pitch at every moment of a run, as near as it can be told, over the semitone it is in. */
export function trackOf(map: PitchMap, { from, to, pitch }: Run, tuning: number): Float32Array {
  const steps = PITCHES * FINE
  const track = new Float32Array(to - from)
  const middle = pitch * FINE + (FINE - 1) / 2 + tuning * FINE
  const low = Math.max(1, Math.ceil(middle - 1.1 * FINE))
  const high = Math.min(steps - 2, Math.floor(middle + 1.1 * FINE))
  for (let hop = from; hop < to; hop += 1) {
    const at = hop * steps
    let best = low
    for (let s = low; s <= high; s += 1) {
      if (map.strength[at + s] > map.strength[at + best]) best = s
    }
    const top =
      best +
      topBetween(map.strength[at + best - 1], map.strength[at + best], map.strength[at + best + 1])
    track[hop - from] = LOWEST + (top - (FINE - 1) / 2) / FINE
  }
  return track
}

/** How far a track goes from its start to its end, by the line laid through it. */
function moved(track: Float32Array): number {
  const n = track.length
  if (n < 3) return 0
  const middle = (n - 1) / 2
  let up = 0
  let across = 0
  for (let i = 0; i < n; i += 1) {
    up += (i - middle) * track[i]
    across += (i - middle) ** 2
  }
  return (up / across) * (n - 1)
}

/** How far a track goes from its middle, in semitones, where no look sees the notes beside it. */
function wandering(track: Float32Array): number {
  const own = track.subarray(SEEN, -SEEN)
  const middle = own.reduce((sum, value) => sum + value / own.length, 0)
  return own.reduce((sum, value) => sum + Math.abs(value - middle) / own.length, 0)
}

/**
 * The pitch in the middle of what a note does, from where it stands on it. One
 * long look at a note is the more exact, but of a vibrato it finds one of the
 * two ends, since it is there the most. So where the short looks go to and fro
 * their middle is taken. The ends of the note count for little: there it comes
 * from another or goes to it.
 */
function middleOf(map: PitchMap, { steady, to }: Steady, note: number, tuning: number): number {
  const pitch = Math.round(note - tuning) - LOWEST
  if (pitch < 0 || pitch >= PITCHES) return note
  const track = trackOf(map, { from: steady, to, pitch }, tuning)
  if (note < TRACKED && wandering(track) < STILL) return note
  let sum = 0
  let all = 0
  track.forEach((value, i) => {
    const part = 1 - Math.cos((2 * Math.PI * (i + 0.5)) / track.length)
    sum += part * value
    all += part
  })
  return Math.abs(sum / all - note) < 0.5 ? sum / all : note
}

/** Runs that are only on the way to the next one are given to it. */
export function withoutSlides(map: PitchMap, runs: readonly Played[], tuning: number): Steady[] {
  const out: Steady[] = []
  let begun: number | undefined
  runs.forEach((run, i) => {
    const next = runs[i + 1]
    const last = runs[i - 1]
    const way = next ? Math.sign(next.pitch - run.pitch) : 0
    const gap = next ? next.from - run.to : 0
    const [moves, left] = gap > 1 ? [LOST_MOVES, LOST_LEFT] : [PASSING_MOVES, PASSING_LEFT]
    const passing =
      next !== undefined &&
      way !== 0 &&
      gap <= LOST_MOST &&
      run.to - run.from <= PASSING_MOST &&
      Math.abs(next.pitch - run.pitch) <= left &&
      (last === undefined || run.from - last.to > 1 || Math.sign(run.pitch - last.pitch) === way) &&
      way * moved(trackOf(map, run, tuning)) > moves
    if (passing) {
      begun ??= run.from
      return
    }
    out.push({ ...run, from: begun ?? run.from, steady: run.from })
    begun = undefined
  })
  return out
}

/** The last moment at which the note before still stands on its own pitch, before it leaves for the next. */
function left(map: PitchMap, last: Found, until: number, tuning: number): number {
  const pitch = Math.round(last.note - tuning) - LOWEST
  const from = Math.max(last.steady + 5, until - SLIDE_MOST)
  if (from >= until || pitch < 0 || pitch >= PITCHES) return until
  const track = trackOf(map, { from, to: until, pitch }, tuning)
  let hop = until
  while (hop > from && Math.abs(track[hop - 1 - from] - last.note) > LEFT) hop -= 1
  return hop
}

/**
 * Where a note that swells up slowly began: the pitch is told only once it is
 * louder than what went before, and by then it may have sounded for a while.
 * Where it comes up all at once somewhere on the way, it began there, and what
 * is before that is the note before it.
 */
function slowly(
  at: (hop: number) => number,
  from: number,
  least: number,
  most: number,
  joined: boolean,
): number {
  let lowest = at(from)
  let place = from
  for (let hop = from - 1; hop >= Math.max(least, from - SLOW_MOST); hop -= 1) {
    const level = at(hop)
    if (level > lowest + DIP_DB || level < most - FAINT_DB) break
    if (level < lowest) {
      lowest = level
      place = hop
    }
  }
  if (at(from) - lowest < SLOW_DB) return from
  let steepest = place + 4
  for (let hop = place + 4; hop <= from + 2; hop += 1) {
    if (at(hop) - at(hop - 4) > at(steepest) - at(steepest - 4)) steepest = hop
  }
  if (at(steepest) - at(steepest - 4) > STEEP_DB) return Math.min(from, steepest - 4 + FORESEEN)
  if (joined) return from
  while (at(place) < lowest + 1.5) place += 1
  return Math.min(from, place + FORESEEN)
}

/** Runs as notes: their pitch from one look at each, and their start where they come up. */
export function foundIn(
  ground: Ground,
  map: PitchMap,
  runs: readonly Steady[],
  tuning: number,
): Found[] {
  const settle = new Settle(ground)
  const same = (a: number, b: number): boolean => Math.round(a - tuning) === Math.round(b - tuning)
  const found: Found[] = []
  for (const run of runs) {
    const { from, to, steady, again } = run
    const settled = settle.over(steady, to)
    const heard = { ...settled, note: middleOf(map, run, settled.note, tuning) }
    const last = found.at(-1)
    const soon = last !== undefined && from - last.to <= 1 && from - last.from < SOON
    if (soon && same(last.note, heard.note)) Object.assign(last, { ...heard, to, steady })
    else found.push({ from, to, steady, again, ...heard })
  }
  const { hops, level } = map
  found.forEach((note, i) => {
    const row = Math.round(note.note - tuning) - LOWEST
    if (row < 0 || row >= PITCHES) return
    const last = found[i - 1]
    const joined = last !== undefined && note.from - last.to <= 1
    if (joined && same(last.note, note.note)) return
    const at = (hop: number): number => 10 * Math.log10(level[hop * PITCHES + row] + 1e-12)
    let most = -Infinity
    for (let hop = note.steady; hop < Math.min(hops, note.to, note.steady + SWELL); hop += 1) {
      most = Math.max(most, at(hop))
    }
    const least = last ? (joined ? Math.max(last.steady + 5, note.from - REACH) : last.to) : 0
    let start = note.from
    if (!joined && note.steady === note.from) {
      while (start < note.to - 5 && at(start) < most - BEGUN_DB) start += 1
    }
    if (start === note.from) {
      while (
        start > least &&
        at(start - 1) < at(start) - RISING_DB &&
        at(start - 1) > most - BEGUN_DB
      ) {
        start -= 1
      }
    }
    if (joined) start = Math.min(start, left(map, last, note.from, tuning))
    start = Math.min(
      start,
      slowly(at, note.from, last ? (joined ? last.steady + 5 : last.to) : 0, most, joined),
    )
    if (last && last.to > start) last.to = start
    note.from = start
  })
  return found
}
