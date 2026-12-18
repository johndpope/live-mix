// Where the notes of a part are known, nothing has to be looked for: each is
// followed from where it is struck to where it has died away. What is asked is
// how high it really sounds, and how far it swings.

import { blendsIn, type Held } from './tones-blend'
import { dbOf, middle, PARTIAL, Row, toEven } from './tones-figures'
import { cellNear, FINE, type Grid } from './tones-lines'
import { TONE_FRAME } from './tones-looks'
import { framesFrom, type Reading } from './tones-readings'

/** A note that a part is given, in seconds from the start of its sound. */
export interface GivenNote {
  readonly atSec: number
  /** How long its key is down. */
  readonly durSec: number
  /** How long it sounds until its damper falls, where a pedal holds that off for longer. */
  readonly ringsSec?: number
  /** For how long it has sounded before that, where it rings over the end of a piece that goes round and is heard at the start. */
  readonly soundedSec?: number
  /** Its key. */
  readonly note: number
  /** It sounds with a key and is not it: the instrument adds it. */
  readonly isAdded?: boolean
}

/** When a note that is given is damped: as its key is let go, or later for a pedal. */
export const dampedAt = ({
  atSec,
  durSec,
  ringsSec = durSec,
}: Pick<GivenNote, 'atSec' | 'durSec' | 'ringsSec'>): number => atSec + Math.max(durSec, ringsSec)

/** How many partials a note is found by, and in so many frames from its start. */
const PARTIALS = 8
const LOOKS = 40
/** A note is looked for this far from its key, and once the place of the part is known this far from there, in half steps. */
const REACH = { alone: 0.6, known: 0.25 } as const
/** Lines this far from a place still speak for it, in half steps. */
const NEAR = 0.05
/** So much more has to speak for another place than for that of the part. */
const MORE = 1.3
/** How many notes say where a part lies. */
const ENOUGH = 3
/** How long a note is followed after it is damped, in frames. */
const RINGS = 80
/** Lines no further than this from a partial are its own, in half steps. */
const ITS = 0.35

/** Which notes of which frames are asked, and how many of its first partials say nothing, as a key beside it has a part in them. */
interface Asked {
  readonly from: number
  readonly to: number
  readonly note: number
  readonly without: number
}

/** How far the lines lie from where a note has them that is asked for, and what each counts for. */
const beside = new Row()
const weight = new Row()

/**
 * How far from its key a note sounds, `about` where it is expected: there the
 * lines beside its partials agree best. Loud and low partials count for more,
 * and what is further off for less. NaN where there are none.
 */
function besideKey(
  grid: Grid,
  { from, to, note, without }: Asked,
  about: number,
  { reach, known }: { readonly reach: number; readonly known: boolean },
): number {
  beside.clear()
  weight.clear()
  for (let h = without; h < PARTIALS; h += 1) {
    const before = beside.length
    const place = note + about + PARTIAL[h]
    for (let frame = from; frame < to; frame += 1) {
      const x = grid.nearest(frame, place, reach + 0.05)
      if (x < 0) continue
      beside.push(grid.note[x] - PARTIAL[h] - note)
      weight.push(10 ** (grid.level[x] / 40) / Math.sqrt(h + 1))
    }
    if (beside.length - before < 2) {
      beside.length = before
      weight.length = before
    }
  }
  if (beside.length === 0) return NaN
  const side = Math.trunc(reach * 100)
  const placeOf = (n: number): number => about + (2 * n - side) / 100
  const lessAt = (at: number): number => 1 - (0.6 * Math.abs(at - about)) / reach
  const isHome = (at: number): boolean => Math.abs(at - about) < HOME
  // Nearly all of them speak for one of a few places. What is said for these is added up line by line.
  const nearly = nearlySaid(placeOf(0), side + 1)
  let most = -Infinity
  let atHome = -Infinity
  for (let n = 0; n <= side; n += 1) {
    const at = placeOf(n)
    nearly[n] *= lessAt(at)
    if (nearly[n] > most) most = nearly[n]
    if (isHome(at) && nearly[n] > atHome) atHome = nearly[n]
  }
  let [best, bestAt] = [-1, NaN]
  let [home, homeAt] = [-1, NaN]
  for (let n = 0; n <= side; n += 1) {
    const at = placeOf(n)
    if (!(nearly[n] > CLOSE * most || (isHome(at) && nearly[n] > CLOSE * atHome))) continue
    const sum = saidFor(at) * lessAt(at)
    if (sum > best) [best, bestAt] = [sum, at]
    if (isHome(at) && sum > home) [home, homeAt] = [sum, at]
  }
  return !known || best > MORE * home ? bestAt : homeAt
}

/** A place is still that of the part where it lies no further off than this, in half steps. */
const HOME = 0.07
/** How near to the most a sum has to be that is known to the seventh digit, for the most to be its. */
const CLOSE = 1 - 1e-6

/** What the lines say for one place. How much a line counts for goes over the places as a bell. */
function saidFor(at: number): number {
  let sum = 0
  for (let i = 0; i < beside.length; i += 1) {
    const off = (beside.all[i] - at) / NEAR
    if (off < 7 && off > -7) sum += Math.exp(-0.5 * off * off) * weight.all[i]
  }
  return sum
}

/**
 * About what the lines say for each of `count` places, two hundredths apart
 * from `first` on. From one place to the next what a line counts for grows by a
 * factor, which gets smaller by the same factor each time. So no more is asked
 * of a line than where it begins.
 */
function nearlySaid(first: number, count: number): Float64Array {
  const said = new Float64Array(count)
  const step = 0.02 / NEAR
  const slows = Math.exp(-step * step)
  for (let i = 0; i < beside.length; i += 1) {
    const off = (beside.all[i] - first) / NEAR
    let counts = weight.all[i] * Math.exp(-0.5 * off * off)
    let grows = Math.exp(step * (off - 0.5 * step))
    for (let n = 0; n < count; n += 1) {
      said[n] += counts
      counts *= grows
      grows *= slows
    }
  }
  return said
}

/**
 * How far a note swings, by the lines beside its first four partials. A swing
 * is the same in all of them and a line of another tone is in one, so the
 * least of the four counts.
 */
function swingIn(grid: Grid, { from, to, note, without }: Asked): number {
  const wide = Math.ceil(0.65 * FINE)
  const said: { swing: number; level: number }[] = []
  let loudest = -Infinity
  for (let h = without; h < without + 4; h += 1) {
    const at = cellNear(note + PARTIAL[h], toEven)
    beside.clear()
    weight.clear()
    levels.clear()
    for (let frame = from; frame < to; frame += 1) {
      const end = grid.end(frame)
      const first = grid.from(frame, at - wide)
      let most = 0
      let sum = 0
      for (let x = first; x < end && grid.cell[x] <= at + wide; x += 1) {
        const power = grid.powerAt(x)
        sum += power
        if (power > most) most = power
      }
      if (sum <= 0) continue
      levels.push(dbOf(sum))
      for (let x = first; x < end && grid.cell[x] <= at + wide; x += 1) {
        const power = grid.powerAt(x)
        if (power > 0.03 * most) putIn(grid.note[x] - PARTIAL[h] - note, Math.sqrt(power))
      }
    }
    if (beside.length < 6 || levels.length < 0.5 * (to - from)) continue
    const level = levels.middle()
    loudest = Math.max(loudest, level)
    said.push({ swing: widthOf(), level })
  }
  let least = Infinity
  for (const { swing, level } of said) if (level > loudest - 35) least = Math.min(least, swing)
  return least < Infinity ? least : 0
}

const levels = new Row()

/** Puts a line among the others, which go from the lowest to the highest. It comes after those at its place. */
function putIn(place: number, counts: number): void {
  beside.push(place)
  weight.push(counts)
  const { all } = beside
  let at = beside.length - 1
  for (; at > 0 && all[at - 1] > place; at -= 1) {
    all[at] = all[at - 1]
    weight.all[at] = weight.all[at - 1]
  }
  all[at] = place
  weight.all[at] = counts
}

/** How far the lines spread, from the tenth to the ninetieth hundredth of their weight. */
function widthOf(): number {
  let all = 0
  for (let i = 0; i < weight.length; i += 1) all += weight.all[i]
  let sum = 0
  let low = NaN
  let high = NaN
  for (let i = 0; i < weight.length; i += 1) {
    sum += weight.all[i] / all
    if (sum >= 0.1 && Number.isNaN(low)) low = beside.all[i]
    if (sum >= 0.9 && Number.isNaN(high)) high = beside.all[i]
  }
  return high - low
}

/**
 * A reading for every note that was given: from the frame it is struck to two
 * seconds after it is damped, or to where its key is struck again, at the
 * height its partials say. What the notes say in the middle is the place of
 * the part, and each is looked for once more beside that.
 */
export function readingsOf(grid: Grid, given: readonly GivenNote[]): Reading[] {
  const { frames } = grid
  const notes = [...given]
    .sort((a, b) => a.atSec - b.atSec || a.note - b.note)
    .flatMap(({ note, isAdded = false, ...given }) => {
      const at = toEven(given.atSec / TONE_FRAME)
      const [down, damped] = [given.atSec + given.durSec, dampedAt(given)].map((sec) =>
        Math.min(frames, Math.max(at + 3, toEven(sec / TONE_FRAME))),
      )
      const { soundedSec: sounded } = given
      const since = sounded === undefined ? {} : { since: at - toEven(sounded / TONE_FRAME) }
      return at >= frames - 3 ? [] : [{ at, down, damped, note, isAdded, ...since }]
    })
  const without = new Array<number>(notes.length).fill(0)
  for (const { of, partials } of blendsIn(notes.map(soundsUntil))) {
    for (const index of of) without[index] = Math.max(without[index], partials)
  }
  const lookedAt = ({ at, down, note }: (typeof notes)[number], index: number): Asked => ({
    ...{ from: Math.min(at + 3, down - 2), to: Math.min(down, at + 3 + LOOKS), note },
    without: without[index],
  })
  const alone = { reach: REACH.alone, known: false }
  const known = { reach: REACH.known, known: true }
  const said = notes
    .map((each, index) => besideKey(grid, lookedAt(each, index), 0, alone))
    .filter((beside) => !Number.isNaN(beside))
  const place = said.length >= ENOUGH ? middle(said) : 0
  const next = strikesAgain(notes, frames)
  return notes.map((each, index) => {
    const { at, down, damped, note: key, isAdded, since } = each
    const beside = besideKey(grid, lookedAt(each, index), place, known)
    const note = key + (Number.isNaN(beside) ? place : beside)
    const until = Math.max(at + 3, Math.min(damped + RINGS, next[index], frames))
    const first = Math.max(0, at - 1)
    const row = framesFrom(first, until - first)
    const power = powerFrom(grid, first, row.length, note)
    const held = { from: at + 5, to: Math.max(at + 8, down - 4), note, without: without[index] }
    return {
      ...{ frames: row, notes: new Float64Array(row.length).fill(note), power },
      ...{ beside: new Float64Array(row.length).fill(1), two: new Float64Array(row.length) },
      ...{ note, wide: down - at < 12 ? 0 : swingIn(grid, held), first: new Float64Array(0) },
      ...{ key, want: key + place, down, damped, isAdded, since },
    }
  })
}

/** The power of the first partials of a note together, in so many frames from the first on. */
function powerFrom(grid: Grid, first: number, count: number, note: number): Float64Array {
  const power = new Float64Array(count).fill(1e-15)
  const wide = Math.ceil(ITS * FINE)
  for (let h = 0; h < PARTIALS; h += 1) {
    const at = cellNear(note + PARTIAL[h], toEven)
    for (let i = 0; i < count; i += 1) power[i] += grid.powerIn(first + i, at - wide, at + wide)
  }
  return power
}

/** A note as one that is held until its damper falls, which is for how long it blends with others. */
const soundsUntil = ({ at, damped, note }: Held & { readonly damped: number }): Held => ({
  ...{ at, down: damped, note },
})

/** For each note the frame in which its key is struck again. */
function strikesAgain(
  notes: readonly { readonly at: number; readonly note: number }[],
  never: number,
): number[] {
  const last = new Map<number, { readonly at: number; readonly next: number }>()
  const next = new Array<number>(notes.length).fill(never)
  for (let i = notes.length - 1; i >= 0; i -= 1) {
    const { at, note } = notes[i]
    const later = last.get(note)
    // Two strokes of one key in one frame are none after the other.
    next[i] = later === undefined ? never : later.at > at ? later.at : later.next
    last.set(note, { at, next: next[i] })
  }
  return next
}
