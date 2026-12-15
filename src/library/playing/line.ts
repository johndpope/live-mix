// One voice: the likeliest way through the pitches of every moment, cut into
// notes.
//
// At each moment one pitch is the strongest, and nearly always it is the one
// that is played. What is left to settle is where one note ends and the next
// begins. A new note costs something, so that a moment of another pitch makes
// none, and it costs less where the pitch it goes to has just become louder:
// what is new at a moment is what counts, since a room carries on what was
// played before.

import { playedAgain } from './again'
import { beginsOf, startNear } from './begins'
import { type Ground, HOP_SEC, topBetween } from './ground'
import { diedAway, FINE, LOWEST, PITCHES, type PitchMap } from './pitches'
import { type Found, foundIn, withoutSlides } from './notes'
import { bandsOf } from './signs'
import { type NoteHeard, type PlayingGrid } from './types'

/** With the pitches together on a row of semitones no better than this, the row is taken to be a piano's. */
const ON_A_ROW = 0.4

/**
 * What is paid on the way through the pitches. It is gone twice: roughly at
 * first, so that it is known which pitch may begin where, and then with what is
 * seen of beginnings (./begins.ts), which says more of when than a level does.
 */
interface Prices {
  /** A new note, and every semitone it lies from the one before it. */
  readonly change: number
  readonly leap: number
  /** At every moment a pitch that is not the strongest one, for how much weaker it is. */
  readonly pitch: number
  /** And a rest where something sounds, beside that. */
  readonly rest: number
  /** A moment this far under the loudest one is quiet, and a rest costs nothing there. */
  readonly quietDb: number
}
const ROUGHLY: Prices = { change: 3, leap: 0.02, pitch: 1, rest: 0.55, quietDb: -42 }
const WITH_BEGINS: Prices = { change: 1.5, leap: 0.05, pitch: 0.7, rest: 0.45, quietDb: -48 }

/** A note some octaves from the one before it is most of the time that one, taken for another. */
const OCTAVES = 0.8
/** What it costs that a note stops. */
const STOP = 0.5
/** The most that one moment can speak against a pitch. */
const WORST = 9
/** A pitch that has just become louder is cheaper to go to: by so much for each dB, up to so many of them. */
const RISE = 0.16
const RISE_MOST_DB = 14
/** It has become louder from the softest of so many moments before to the loudest of so many after. */
const RISE_BEFORE = 5
const RISE_AFTER = 8
/** On the rough way a note that becomes louder by this much at least may be there once more. */
const AGAIN = 4.2
const AGAIN_LEAST_DB = 3
/** What is seen of a beginning counts for no more than this, and against one for no more than that. */
const BEGIN_MOST = 5
const BEGIN_LEAST = -3
/** A note has so many moments at least. */
const SHORTEST = 6

/** A run of one pitch, in moments. */
export interface Run {
  readonly from: number
  readonly to: number
  /** The pitch as a row of the map. */
  readonly pitch: number
}

/** How far all that sounds lies over the keys of a piano, in semitones, -0.5 to 0.5, and how well it keeps to it. */
function tuningOf({ hops, strength }: PitchMap): { tuning: number; together: number } {
  const steps = PITCHES * FINE
  let x = 0
  let y = 0
  let all = 0
  for (let hop = 0; hop < hops; hop += 1) {
    let best = 1
    const at = hop * steps
    for (let s = 1; s < steps - 1; s += 1) if (strength[at + s] > strength[at + best]) best = s
    const b = strength[at + best]
    if (!(b > 0)) continue
    const top = best + topBetween(strength[at + best - 1], b, strength[at + best + 1])
    const turn = (2 * Math.PI * (top - (FINE - 1) / 2)) / FINE
    x += b * Math.cos(turn)
    y += b * Math.sin(turn)
    all += b
  }
  return {
    tuning: Math.atan2(y, x) / (2 * Math.PI),
    together: all > 0 ? Math.hypot(x, y) / all : 0,
  }
}

/** A pitch this far off a semitone still counts for all of it, and one this far off for a part of it. */
const ON_IT = 0.3
const OFF_IT = 1
const OFF_PART = 0.4
/** What a semitone keeps of its strength where no pitch stands out near it. */
const BLURRED = 0.6

/**
 * The strength of each semitone at each moment, on a row of semitones moved by
 * `tuning`. Low notes and pure ones are strong a semitone either way as well,
 * but there is only one place where they are strongest, and that is asked.
 */
function semitonesOf({ hops, strength }: PitchMap, tuning: number): Float32Array {
  const steps = PITCHES * FINE
  const out = new Float32Array(hops * PITCHES)
  for (let hop = 0; hop < hops; hop += 1) {
    const at = hop * steps
    const row = hop * PITCHES
    for (let pitch = 0; pitch < PITCHES; pitch += 1) {
      const s = Math.round((pitch + tuning) * FINE + (FINE - 1) / 2)
      const value = strength[at + Math.min(steps - 1, Math.max(0, s))]
      out[row + pitch] = value > 0 ? BLURRED * value : value
    }
    for (let s = 1; s < steps - 1; s += 1) {
      const b = strength[at + s]
      const a = strength[at + s - 1]
      const c = strength[at + s + 1]
      if (!(b > 0) || b < a || b <= c) continue
      const place = (s + topBetween(a, b, c) - (FINE - 1) / 2) / FINE - tuning
      for (let pitch = Math.ceil(place - OFF_IT); pitch <= place + OFF_IT; pitch += 1) {
        if (pitch < 0 || pitch >= PITCHES) continue
        const off = Math.abs(place - pitch)
        const part = off <= ON_IT ? 1 : 1 - ((1 - OFF_PART) * (off - ON_IT)) / (OFF_IT - ON_IT)
        if (b * part > out[row + pitch]) out[row + pitch] = b * part
      }
    }
  }
  return out
}

/** The pitches, and a rest. */
const STATES = PITCHES + 1
const REST = PITCHES

/** How loud each moment is, how strong its strongest pitch, and what is quiet and what is usual beside them. */
interface Moments {
  readonly loudness: Float32Array
  readonly strongest: Float32Array
  readonly floor: number
  readonly usual: number
}

function momentsOf(
  semitones: Float32Array,
  level: Float32Array,
  hops: number,
  quietDb: number,
): Moments {
  const loudness = new Float32Array(hops)
  const strongest = new Float32Array(hops)
  let loudest = 0
  for (let hop = 0; hop < hops; hop += 1) {
    let most = 0
    let best = 0
    for (let p = 0; p < PITCHES; p += 1) {
      most = Math.max(most, level[hop * PITCHES + p])
      best = Math.max(best, semitones[hop * PITCHES + p])
    }
    loudness[hop] = most
    strongest[hop] = best
    loudest = Math.max(loudest, most)
  }
  const floor = loudest * 10 ** (quietDb / 20)
  const loud = strongest.filter((_, hop) => loudness[hop] > 10 * floor).sort()
  return { loudness, strongest, floor, usual: loud.length > 0 ? loud[loud.length >> 1] : 1 }
}

/** By how many dB a pitch becomes louder around a moment. */
function risenAt(
  level: Float32Array,
  hops: number,
  round: boolean,
  floor: number,
): (hop: number, pitch: number) => number {
  const at = (hop: number, pitch: number): number => {
    const where = round ? ((hop % hops) + hops) % hops : hop
    return where < 0 || where >= hops ? 0 : level[where * PITCHES + pitch]
  }
  return (hop, pitch) => {
    let before = Infinity
    for (let n = hop - RISE_BEFORE; n <= hop; n += 1) before = Math.min(before, at(n, pitch))
    let after = 0
    for (let n = hop; n <= hop + RISE_AFTER; n += 1) after = Math.max(after, at(n, pitch))
    return Math.min(RISE_MOST_DB, 20 * Math.log10((after + floor) / (before + floor)))
  }
}

/** The likeliest way through the pitches: runs of one pitch each, with rests between them left out. */
function runsOf(
  semitones: Float32Array,
  level: Float32Array,
  hops: number,
  round: boolean,
  begins?: Float32Array,
): Run[] {
  const prices = begins ? WITH_BEGINS : ROUGHLY
  const { loudness, strongest, floor, usual } = momentsOf(semitones, level, hops, prices.quietDb)
  const risen = risenAt(level, hops, round, floor)
  // The best of the ways that have held a pitch long enough to leave it, and since when they have.
  const settled = new Float64Array(STATES).fill(-Infinity)
  const since = new Int32Array(STATES)
  const sinceAt = new Int32Array(hops * STATES)
  const cameFrom = new Int16Array(hops * STATES).fill(-1)
  // Those that have only just come to it, by how many moments ago.
  const young = Array.from({ length: SHORTEST }, () => new Float64Array(STATES).fill(-Infinity))
  const gives = new Float64Array(STATES)
  const entering = new Float64Array(STATES)
  const near: number[] = []

  for (let hop = 0; hop < hops; hop += 1) {
    const row = hop * PITCHES
    const quiet = loudness[hop] < floor
    for (let p = 0; p < PITCHES; p += 1) {
      const beside = (semitones[row + p] - strongest[hop]) / usual
      gives[p] = quiet ? -prices.pitch : prices.pitch * Math.max(-WORST, Math.min(0, beside))
    }
    gives[REST] = quiet ? 0 : -prices.pitch * prices.rest * Math.min(1, strongest[hop] / usual)

    const begin = begins ? Math.max(BEGIN_LEAST, Math.min(BEGIN_MOST, begins[hop])) : 0
    // Only those near the best can be where a new note comes from: the leap costs less than that.
    let first = -Infinity
    for (let p = 0; p < STATES; p += 1) if (settled[p] > first) first = settled[p]
    near.length = 0
    for (let p = 0; p < STATES; p += 1) {
      if (settled[p] > first - prices.leap * PITCHES - OCTAVES) near.push(p)
    }
    for (let q = 0; q < STATES; q += 1) {
      const rise = q === REST ? 0 : risen(hop, q)
      const change = prices.change - (RISE * rise + begin)
      let best = -Infinity
      let from = -1
      if (hop === 0) best = q === REST ? 0 : -change
      for (const p of hop === 0 ? [] : near) {
        if (p === q) continue
        let cost = q === REST ? STOP : change
        if (p !== REST && q !== REST) {
          const apart = Math.abs(p - q)
          cost += prices.leap * apart
          if (apart % 12 === 0) cost += OCTAVES
        }
        if (settled[p] - cost > best) {
          best = settled[p] - cost
          from = p
        }
      }
      // With what begins known, a note that is played again is found afterwards (./again.ts).
      if (!begins && rise >= AGAIN_LEAST_DB && settled[q] - (AGAIN - RISE * rise) > best) {
        best = settled[q] - (AGAIN - RISE * rise)
        from = q
      }
      entering[q] = best
      cameFrom[hop * STATES + q] = from
    }
    const slot = (hop + 1) % SHORTEST
    const ripe = young[slot]
    for (let q = 0; q < STATES; q += 1) {
      if (ripe[q] > settled[q]) {
        settled[q] = ripe[q]
        since[q] = hop - SHORTEST + 1
      }
      settled[q] += gives[q]
      sinceAt[hop * STATES + q] = since[q]
      for (let n = 0; n < SHORTEST; n += 1) if (n !== slot) young[n][q] += gives[q]
      // The place that has just been emptied takes those that come to a pitch now.
      ripe[q] = entering[q] + gives[q]
    }
  }

  let state = 0
  for (let q = 1; q < STATES; q += 1) if (settled[q] > settled[state]) state = q
  const runs: Run[] = []
  let to = hops
  while (to > 0) {
    const from = sinceAt[(to - 1) * STATES + state]
    if (state !== REST) runs.push({ from, to, pitch: state })
    const before = cameFrom[from * STATES + state]
    if (before < 0 || from <= 0) break
    state = before
    to = from
  }
  return runs.reverse()
}

/**
 * What speaks for a note being right, as a log of odds: how strong its pitch
 * is and how far over every other, whether something began there, how near it
 * lies to the row of semitones the rest is on, and whether it is the strongest
 * for as long as it lasts. A leap is less sure than a step. Found by holding
 * three thousand notes against what was written.
 */
const oddsOf = (
  { strength, other }: Found,
  begin: number,
  off: number,
  on: number,
  leap: number,
  joined: boolean,
): number =>
  0.9 +
  2.94 * strength -
  (1.72 * other) / Math.max(1e-6, strength) +
  0.25 * Math.max(-6, Math.min(6, begin)) +
  2.1 * on -
  7.2 * off -
  0.21 * Math.min(12, leap) +
  (joined ? 1 : 0)

const likely = (odds: number): number => 1 / (1 + Math.exp(-odds))

/** A pitch this near the strongest one of its moment is the strongest, as a share of it. */
const STRONGEST = 0.97
/** A note less sure than this is not said. */
const LEAST_SURE = 0.35
/**
 * The longest look at the pitch is so many moments long. A note no longer than that, with less than
 * this share of the power of the one before it and of the one after, is what those two leave in it.
 */
const LOOK = 13
const LEFT = 0.125

/** A drum hides what is under it for no longer than this: a note that is there before it and after it goes on. */
const HIDDEN_SEC = 0.1
/** And a note under drums is less sure by so much, as a log of odds. */
const LESS = 1

/** The notes of one voice. `drums` says whether drums are struck over it. */
export function notesOf(
  ground: Ground,
  map: PitchMap,
  drums: boolean,
  grid?: PlayingGrid,
): NoteHeard[] {
  const { hops } = map
  const { tuning, together } = tuningOf(map)
  const over = together > ON_A_ROW ? tuning : 0
  const semitones = semitonesOf(map, over)
  const rough = runsOf(semitones, map.level, hops, ground.round)
  const signs = bandsOf(ground)
  const begins = beginsOf(ground, map, signs, rough, over, grid)
  const way = runsOf(semitones, map.level, hops, ground.round, begins)
  // A drum that is struck over a note looks like its being played again.
  const runs = drums ? way : playedAgain(ground, map, way, begins, signs, grid)
  const found = foundIn(ground, map, withoutSlides(map, runs, over), over)
  let loudest = 1e-12
  const read = found.map((note, i) => {
    const { from, to, steady } = note
    const last = found[i - 1]
    const off = Math.abs(note.note - over - Math.round(note.note - over))
    const row = Math.min(PITCHES - 1, Math.max(0, Math.round(note.note - over) - LOWEST))
    let level = 0
    for (let hop = from; hop < to; hop += 1) level = Math.max(level, map.level[hop * PITCHES + row])
    loudest = Math.max(loudest, level)
    let on = 0
    for (let hop = steady; hop < to; hop += 1) {
      const own = semitones[hop * PITCHES + row]
      let strongest = own
      for (let p = 0; p < PITCHES; p += 1)
        strongest = Math.max(strongest, semitones[hop * PITCHES + p])
      if (own >= STRONGEST * strongest) on += 1 / Math.max(1, to - steady)
    }
    let begin = -Infinity
    for (let hop = Math.max(0, from - 2); hop <= Math.min(hops - 1, from + 4); hop += 1) {
      begin = Math.max(begin, begins[hop])
    }
    const leap = last ? Math.abs(note.note - last.note) : 0
    const joined = last !== undefined && from - last.to <= 1
    // A note played again is right when its pitch is, and when it was played again at all.
    const again = note.again === undefined ? 1 : likely(note.again)
    const odds = oddsOf(note, begin, off, on, leap, joined) - (drums ? LESS : 0)
    const sure = again * likely(odds)
    return { level, sure, until: diedAway(map, row, from, to) }
  })
  const starts = found.map(({ from, to }) =>
    startNear(begins, from, (to - from) >> 2, ground.round, grid),
  )
  const said: NoteHeard[] = []
  found.forEach(({ from, to, note, again }, i) => {
    const { level, sure, until } = read[i]
    const around = Math.min(read[i - 1]?.level ?? 0, read[i + 1]?.level ?? 0)
    if (to - from <= LOOK && level < LEFT * around) return
    const last = said.at(-1)
    const joined = until === to && found[i + 1]?.from <= to
    const endSec = Math.min(ground.seconds, HOP_SEC * (joined ? starts[i + 1] : until))
    const hidden =
      drums &&
      last !== undefined &&
      Math.abs(last.note - note) < 0.5 &&
      starts[i] * HOP_SEC - last.endSec < HIDDEN_SEC
    if (hidden) {
      said[said.length - 1] = { ...last, endSec }
    } else if (sure >= LEAST_SURE) {
      const levelDb = 10 * Math.log10(level / loudest + 1e-9)
      said.push({ atSec: starts[i] * HOP_SEC, endSec, note, levelDb, sure })
    } else if (last && again !== undefined) {
      // It is not told as played again, so the note before it goes on.
      said[said.length - 1] = { ...last, endSec }
    }
  })
  return said
}
