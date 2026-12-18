// How loud a tone is from moment to moment, and how high. Its partials share
// the sound with those of other tones, and one of them can be covered for a
// while. So a tone goes as most of its partials go, and where a partial belongs
// to another tone it has nothing to say.

import { maxOf, middle, NOTHING, Row } from './tones-figures'

/** How many partials a tone is judged by. */
export const JUDGED = 8

/** What the partials of one reading are, in rows of `frames`, one row for each partial it is judged by. */
export interface Partials {
  readonly frames: number
  /** The level of each, and the note that it says the tone has. */
  readonly level: Float64Array
  readonly says: Float64Array
  /** Whether no other tone had taken it, and whether it is there at all. */
  readonly own: Uint8Array
  readonly there: Uint8Array
  /** The power of all that is the tone's own in each frame, and of the loudest line of that. */
  readonly mine: Float64Array
  readonly most: Float64Array
}

/** What a partial is held to be that is not there, beside its usual level, and how far over that a tone can be, in dB. */
const ABSENT = -45
const OVER = 3
/** The level of a partial that is told by nothing. */
const UNKNOWN = -150

/** The share of some frames in which something is so. */
export function shareOf(row: Uint8Array, from: number, to: number): number {
  let sum = 0
  for (let i = from; i < to; i += 1) sum += row[i]
  return sum / (to - from)
}

/** The value in the middle of the first `count`, each counting by its weight. They are put in order for it. */
function middleByWeight(value: Float64Array, weight: Float64Array, count: number): number {
  let all = 0
  for (let i = 0; i < count; i += 1) all += weight[i]
  for (let i = 1; i < count; i += 1) {
    const own = value[i]
    const counts = weight[i]
    let at = i
    while (at > 0 && value[at - 1] > own) {
      value[at] = value[at - 1]
      weight[at] = weight[at - 1]
      at -= 1
    }
    value[at] = own
    weight[at] = counts
  }
  let sum = 0
  for (let i = 0; i < count; i += 1) {
    sum += weight[i]
    if (sum >= 0.5 * all) return value[i]
  }
  return value[0]
}

/** The usual level of each partial, and those of them that a tone goes by: the ones that are mostly its own, where there are any. */
function goesBy({ frames, own }: Partials, usual: Float64Array, until: number): readonly number[] {
  const known: number[] = []
  const mostlyOwn: number[] = []
  for (let h = 0; h < JUDGED; h += 1) {
    if (!(usual[h] > UNKNOWN)) continue
    known.push(h)
    if (shareOf(own, h * frames, h * frames + until) > 0.5) mostlyOwn.push(h)
  }
  return mostlyOwn.length > 0 ? mostlyOwn : known
}

const value = new Float64Array(JUDGED)
const weight = new Float64Array(JUDGED)
const counts = new Float64Array(JUDGED)

/**
 * How a tone goes from frame to frame beside its usual level, by some of its
 * partials: as the one in the middle of them does. From frame `held` on one
 * that another tone has taken is not asked.
 */
function goesAs(
  { frames, level, own, there }: Partials,
  usual: Float64Array,
  use: readonly number[],
  held: number,
): Float64Array {
  for (let h = 0; h < JUDGED; h += 1) counts[h] = 10 ** (usual[h] / 30)
  const course = new Float64Array(frames)
  for (let x = 0; x < frames; x += 1) {
    let count = 0
    for (const h of use) {
      const at = h * frames + x
      if (x >= held && there[at] && !own[at]) continue
      value[count] = there[at] ? level[at] - usual[h] : ABSENT
      weight[count] = counts[h]
      count += 1
    }
    course[x] = count > 0 ? middleByWeight(value, weight, count) : ABSENT
  }
  return course
}

/** How loud a tone is that nobody wrote: as its partials are beside what they are in its four loudest frames. */
export function courseByEar(partials: Partials, mine: Float64Array): Float64Array {
  const { frames, level, there } = partials
  const loudest = Array.from({ length: frames }, (_, x) => x)
    .sort((a, b) => mine[b] - mine[a])
    .slice(0, 4)
  const meanOf = (value: (x: number) => number): number =>
    loudest.reduce((sum, x) => sum + value(x), 0) / loudest.length
  const usual = Float64Array.from({ length: JUDGED }, (_, h) =>
    loudest.every((x) => there[h * frames + x] === 1)
      ? meanOf((x) => level[h * frames + x])
      : NOTHING,
  )
  const use = goesBy(partials, usual, frames)
  if (use.length === 0) return mine
  const base = meanOf((x) => mine[x])
  return raised(goesAs(partials, usual, use, frames), base)
}

/** What a tone does beside its usual level, once that is known. */
function raised(course: Float64Array, base: number): Float64Array {
  for (let x = 0; x < course.length; x += 1) course[x] = Math.min(course[x], OVER) + base
  return course
}

/** Some levels that are asked for the one in the middle, or near the top. */
const levels = new Row()

/**
 * How loud a note is that was given and is let go after `down` frames: as its
 * partials are beside what they are while it is held. After that a partial
 * that another tone has taken says nothing, and one that is not there says
 * that the note is over.
 */
export function courseGiven(partials: Partials, mine: Float64Array, down: number): Float64Array {
  const { frames, level, there } = partials
  const held = Math.min(frames, Math.max(4, down))
  let sounds = 0
  for (let x = 0; x < held; x += 1) {
    for (let h = 0; h < JUDGED; h += 1) {
      if (!there[h * frames + x]) continue
      sounds += 1
      break
    }
  }
  const usual = new Float64Array(JUDGED).fill(NOTHING)
  for (let h = 0; h < JUDGED; h += 1) {
    levels.clear()
    for (let x = 0; x < held; x += 1) {
      if (there[h * frames + x]) levels.push(level[h * frames + x])
    }
    if (levels.length > 0 && levels.length >= 0.4 * sounds) usual[h] = levels.quantile(90)
  }
  const use = goesBy(partials, usual, held)
  if (use.length === 0) return mine
  const course = goesAs(partials, usual, use, held)
  levels.clear()
  for (let x = 0; x < held; x += 1) if (course[x] > -20) levels.push(mine[x] - course[x])
  return levels.length > 0 ? raised(course, levels.middle()) : mine
}

/** A note is gone when it is this far under its loudest, in dB. When it grows by this again, it is another that sounds. */
const GONE = 30
const GROWS = 6
/** A knock as a key is struck is over before this, in frames. */
const KNOCKS = 8
/** This far under what it was when it was let go, it still falls by so much in 16 frames, or it is no longer the note. */
const STAYS = { under: 8, falls: 2, frames: 16 } as const

/**
 * For how many frames a note sounds that is held for the first `down`: one
 * that is plucked is gone long before its key is let go.
 */
export function soundsFor(course: Float64Array, down: number): number {
  let last = Math.min(course.length, Math.max(3, down))
  const gone = maxOf(course, 0, last) - GONE
  while (last > KNOCKS && course[last - 1] < gone) last -= 1
  return last
}

/** A row in which each value is the middle of itself and of so many before and after it. */
export function smoothed(course: Float64Array, beside: number): Float64Array {
  const smooth = new Float64Array(course.length)
  for (let x = 0; x < smooth.length; x += 1) {
    smooth[x] = middle(course, Math.max(0, x - beside), Math.min(smooth.length, x + beside + 1))
  }
  return smooth
}

/**
 * The frame in which a note that is damped in frame `down` is over. A room
 * falls faster than by 2 dB in 0.4 s, so what stays there is what a driven
 * chord puts at its place.
 */
export function overAt(course: Float64Array, down: number): number {
  const frames = course.length
  if (down >= frames) return frames
  const smooth = smoothed(course, 2)
  const gone = maxOf(course) - GONE
  let end = frames
  let lowest = Infinity
  for (let x = down; x < frames; x += 1) {
    lowest = Math.min(lowest, smooth[x])
    if (smooth[x] > lowest + GROWS || smooth[x] < gone) {
      end = Math.max(4, x)
      break
    }
  }
  const was = maxOf(smooth, Math.max(0, down - 4), down + 1)
  for (let x = down + 3; x < end - STAYS.frames; x += 1) {
    const fell = middle(smooth, x, x + 4) - middle(smooth, x + STAYS.frames - 4, x + STAYS.frames)
    if (smooth[x] < was - STAYS.under && fell < STAYS.falls) return Math.max(4, x)
  }
  return end
}

/** Whether what a partial says of a tone is near enough to its note. The higher it is the less it is held to. */
export const agrees = (says: number, h: number, note: number): boolean =>
  Math.abs(says - note) < 0.1 + 0.0035 * (h + 1) ** 2

/** The partials that a tone is followed by from frame to frame: those that agree about its note, or all that say one where none does. */
function followedBy(said: Float64Array, weight: Float64Array, note: number): readonly number[] {
  const all: number[] = []
  const agreeing: number[] = []
  for (let h = 0; h < JUDGED; h += 1) {
    if (!(weight[h] > 0)) continue
    all.push(h)
    if (agrees(said[h], h, note)) agreeing.push(h)
  }
  return agreeing.length > 0 ? agreeing : all
}

/** The pitch of a tone from frame to frame: what some of its partials say there beside what each of them says on the whole. */
export function pitchIn(
  { frames: row, level, says, there }: Partials,
  { from, to }: { readonly from: number; readonly to: number },
  { said, weight, note }: { said: Float64Array; weight: Float64Array; note: number },
): Float64Array {
  const by = followedBy(said, weight, note)
  const pitch = new Float64Array(to - from)
  for (let x = 0; x < pitch.length; x += 1) {
    let sum = 0
    let counts = 0
    for (const h of by) {
      const at = h * row + from + x
      if (!there[at]) continue
      const each = weight[h] * 10 ** (level[at] / 40)
      sum += each * (says[at] - said[h])
      counts += each
    }
    pitch[x] = counts > 0 ? note + sum / Math.max(counts, 1e-30) : note
  }
  return pitch
}
