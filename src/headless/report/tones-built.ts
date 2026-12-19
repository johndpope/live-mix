// From readings to tones. Every line of a part is given to one tone, the
// strongest first, and how high and how loud a tone is comes from the lines
// that are its own. With each goes what speaks for it and against it: whether
// it is a tone at all is asked in `tones-belief.ts`.

import { blendsIn, type Lined, shareLines } from './tones-blend'
import { type Claims, claimsOf, isOthers } from './tones-claims'
import {
  agrees,
  courseByEar,
  courseGiven,
  JUDGED,
  overAt,
  type Partials,
  pitchIn,
  shareOf,
  smoothed,
  soundsFor,
} from './tones-course'
import { dbOf, maxOf, middle, NOTHING, PARTIAL, quantile, Row, toEven } from './tones-figures'
import { cellNear, FINE, type Grid } from './tones-lines'
import { apartIn, type Reading, swingOf } from './tones-readings'

/** A tone that would have this one as its overtone: how many times lower, in what share of the frames its line is there, and how loud beside this one. */
export interface UnderIt {
  readonly times: number
  readonly share: number
  readonly level: number
}

/** One tone of a part, frame by frame, and what it is judged by. */
export interface Tone {
  /** The first of its frames, and the one after the last. */
  readonly from: number
  readonly to: number
  /** Its note, with its fraction. */
  readonly note: number
  /** Its pitch and its loudness in each frame, and the level of the lines that are its own. */
  readonly pitch: Float64Array
  readonly level: Float64Array
  readonly own: Float64Array
  /** The level of what is its own where it is loudest. */
  readonly loudest: number
  /** In what share of its frames each partial it is judged by is its own, and how loud that is. */
  readonly share: Float64Array
  readonly partials: Float64Array
  /** How loud each of those is beside all of the tone for as long as it is there. */
  readonly partialsBeside: Float64Array
  /** How far its partials disagree about its pitch, in half steps, and how many of its overtones bear it out. */
  readonly disagrees: number
  readonly borneOut: number
  /** How far it swings, in half steps. */
  readonly wide: number
  /** How strong it was read beside the strongest tone there. */
  readonly beside: number
  readonly under: UnderIt
  /** How far it rises over what sounded at its place before, in dB, and the note of the tone that this belonged to. */
  readonly rises: number
  readonly before: number | null
  /** How much louder all of it is than its loudest line, in dB: much for noise. */
  readonly broad: number
  readonly isSure: boolean
  /** Of a note that was given: its key, the frame it was struck in where that is before the first one, and those it is let go and damped in. */
  readonly key?: number
  readonly since?: number
  readonly down?: number
  readonly damped?: number
  readonly isAdded?: boolean
  /** Of a note that was given: a lower one that is held with it has a partial there that lies beside the keys. */
  readonly isMixed?: boolean
  /** The frame from which on its pitch was there already. */
  readonly born: number
}

/** The number of a partial that another tone may have this one as, where that is an odd one: the even ones are octaves. */
const ODD = [3, 5, 6, 7, 9, 10, 11, 12] as const
/** The partials of a tone that lie a tenth of a half step and more beside the keys. */
const BESIDE_KEYS = [5, 7, 10, 11, 13, 14] as const
/** How many partials a tone takes the lines of. */
const TAKES = 24
/** A new stroke: a rise by so many dB within three frames, four or more after the last. */
const STRUCK = { rises: 7, within: 3, apart: 4 } as const
const SHORTEST = 3

// --- How high -----------------------------------------------------------------------

/**
 * One pitch out of what each partial says of it: a straight line over the
 * square of their numbers, as the stiffness of a string bends them. What
 * disagrees with the others counts for less and less.
 */
function pitchOf(
  says: Float64Array,
  weight: Float64Array,
): { readonly note: number; readonly disagrees: number } | undefined {
  const most = maxOf(weight)
  if (!(most > 0)) return undefined
  const first = weight.map((each) => (each > 0 ? each / most : 0))
  const bends = first.filter((each) => each > 0).length >= 4
  let counts = first
  let stiff = 0
  let note = 0
  let disagrees = 0
  const square = (h: number): number => (h + 1) ** 2
  const over = (value: (h: number) => number): number => {
    let sum = 0
    let all = 0
    for (let h = 0; h < JUDGED; h += 1) {
      if (counts[h] <= 0) continue
      sum += counts[h] * value(h)
      all += counts[h]
    }
    return sum / all
  }
  for (let round = 0; round < 4; round += 1) {
    if (bends) {
      const middleSquare = over(square)
      const middleNote = over((h) => says[h])
      const together = over((h) => (square(h) - middleSquare) * (says[h] - middleNote))
      const spread = over((h) => (square(h) - middleSquare) ** 2)
      stiff = Math.max(0, Math.min(0.0035, together / Math.max(spread, 1e-9)))
    }
    note = over((h) => says[h] - stiff * square(h))
    const off = says.map((each, h) => Math.abs(each - note - stiff * square(h)))
    counts = first.map((each, h) => (each > 0 ? each / (1 + (off[h] / 0.06) ** 2) : 0))
    disagrees = over((h) => off[h])
  }
  return { note, disagrees }
}

/**
 * The frame from which on the pitch of a tone was there before the tone was
 * read: its first three partials followed back for as long as one of them
 * sounds, and is not 8 dB softer than where the tone begins.
 */
function bornIn(grid: Grid, from: number, note: number): number {
  const earliest = Math.max(0, from - 80)
  if (earliest >= from) return from
  const levelAt = (frame: number, h: number): number => {
    const x = grid.nearest(frame, note + PARTIAL[h], 0.35)
    return x < 0 ? -Infinity : grid.level[x]
  }
  const loud = [0, 1, 2].map((h) => {
    let most = -300
    for (let frame = from; frame < Math.min(from + 8, grid.frames + 1); frame += 1) {
      most = Math.max(most, levelAt(frame, h))
    }
    return most
  })
  const asked = [0, 1, 2].filter((h) => loud[h] >= Math.max(...loud) - 12)
  let last = from
  for (let frame = from - 1; frame >= earliest; frame -= 1) {
    if (asked.some((h) => levelAt(frame, h) > loud[h] - 8)) last = frame
    else if (last - frame > 6) break
  }
  return last
}

// --- One tone -----------------------------------------------------------------------

/** A reading with the lines it was given, and how loud it is over time. */
interface Taken {
  readonly reading: Reading
  readonly index: number
  readonly partials: Partials
  readonly mine: Float64Array
  readonly course: Float64Array
}

/** What a tone is made of. */
interface Whole {
  readonly grid: Grid
  readonly readings: readonly Reading[]
  readonly isGiven: boolean
}

/** What one partial says, frame by frame, as it is asked of one after the other. */
const notes = new Row()
const levels = new Row()
const apart = new Row()

/** What each partial says of a tone between two of its frames: the note, what that counts for, how loud it is, also beside the tone, and how often it is its own. */
function askedOf(
  { reading, partials, course }: Taken,
  { from, to, held }: { readonly from: number; readonly to: number; readonly held: number },
  isGiven: boolean,
) {
  const { frames: row, level, says, own, there } = partials
  const skip = held > 9 ? 4 : held > 5 ? 2 : 0
  const said = new Float64Array(JUDGED)
  const weight = new Float64Array(JUDGED)
  const loud = new Float64Array(JUDGED).fill(NaN)
  const beside = new Float64Array(JUDGED).fill(NaN)
  const share = new Float64Array(JUDGED)
  for (let h = 0; h < JUDGED; h += 1) {
    const at = h * row + from
    share[h] = shareOf(own, at, at + held)
    levels.clear()
    apart.clear()
    for (let x = 0; x < to - from; x += 1) {
      if (!there[at + x]) continue
      levels.push(level[at + x])
      apart.push(level[at + x] - course[from + x])
    }
    loud[h] = levels.middle()
    beside[h] = apart.middle()
    const onlyOwn = isGiven && shareOf(own, at + skip, at + held) >= 0.5
    levels.clear()
    notes.clear()
    for (let x = skip; x < held; x += 1) {
      if (!there[at + x] || (onlyOwn && !own[at + x])) continue
      notes.push(says[at + x])
      levels.push(level[at + x])
    }
    if (notes.length < 0.5 * (held - skip) || notes.length < 2) continue
    const mid = notes.middle()
    said[h] = reading.wide > 0.15 ? weighed() : mid
    apart.clear()
    for (let i = 0; i < notes.length; i += 1) apart.push(Math.abs(notes.all[i] - mid))
    const spread = apart.middle()
    weight[h] = (10 ** (levels.middle() / 40) * Math.sqrt(h + 1)) / (1 + spread * 20)
  }
  return { said, weight, loud, beside, share }
}

/** The mean of what a partial says, each frame counting by its amplitude. */
function weighed(): number {
  let sum = 0
  let all = 0
  for (let i = 0; i < notes.length; i += 1) {
    const counts = 10 ** (levels.all[i] / 20)
    sum += counts * notes.all[i]
    all += counts
  }
  return sum / all
}

/** How much louder all of a tone is than its loudest line, in the middle of its first frames. */
function broadOf(own: Float64Array, most: Float64Array, from: number, held: number): number {
  apart.clear()
  for (let x = 0; x < held; x += 1) apart.push(own[x] - dbOf(most[from + x]))
  return apart.middle()
}

/** One tone: what a reading is between two of its frames. */
function toneOf(taken: Taken, from: number, to: number, whole: Whole): Tone {
  const { reading, partials, mine, course } = taken
  const { grid, isGiven } = whole
  const frames = to - from
  const begins = reading.frames[from]
  const held = isGiven ? soundsFor(course, (reading.down ?? 0) - begins) : frames
  const { said, weight, loud, beside, share } = askedOf(taken, { from, to, held }, isGiven)
  const found = pitchOf(said, weight)
  let note = found?.note ?? reading.note
  let borneOut = 0
  /** The first of those that bear it out. */
  let good = 0
  /** How loud the loudest is, and the loudest of those that say a note. */
  let strongest = -Infinity
  let asked = -Infinity
  for (let h = 0; h < JUDGED; h += 1) {
    if (loud[h] > strongest) strongest = loud[h]
    if (!(weight[h] > 0)) continue
    if (loud[h] > asked) asked = loud[h]
    if (h === 0 || !(share[h] > 0.3) || !agrees(said[h], h, note)) continue
    if (borneOut === 0) good = h
    borneOut += 1
  }
  const hasFirst = !Number.isNaN(loud[0])
  if (!isGiven && borneOut < 2 && note >= 50 && weight[0] > 0 && Math.abs(said[0] - note) > 0.06) {
    if (!(borneOut === 1 && loud[0] < loud[good] - 10)) note = said[0]
  }
  if (isGiven && weight[0] > 0) {
    // Where the first partial and the others disagree, the one is right that says what the other notes of the part do.
    const want = reading.want ?? note
    if (loud[0] > asked - 10 && Math.abs(said[0] - want) < Math.abs(note - want)) note = said[0]
  }
  const pitch = pitchIn(partials, { from, to }, { said, weight, note })
  const own = mine.slice(from, to)
  return {
    ...{ from: begins, to: begins + frames, note, pitch, level: course.slice(from, to), own },
    ...{ loudest: quantile(own, 90, 0, held), share, partials: loud, partialsBeside: beside },
    ...{ disagrees: found?.disagrees ?? NaN, borneOut },
    wide: isGiven
      ? reading.wide
      : Math.max(
          swingOf(reading.notes.subarray(from, to)),
          apartIn(reading.two.subarray(from, to)),
        ),
    beside: middle(reading.beside, from, to),
    under: isGiven ? { times: 0, share: 0, level: 0 } : underIt(taken, from, to, note, grid),
    ...(isGiven || from > 0 ? NEW : roseOver(taken, frames, whole)),
    broad: broadOf(own, partials.most, from, held),
    isSure:
      borneOut >= 3 || (hasFirst && share[0] > 0.5 && (borneOut >= 2 || loud[0] > strongest - 10)),
    ...{ key: reading.key, since: reading.since, down: reading.down, damped: reading.damped },
    isAdded: reading.isAdded,
    ...(isGiven && isMixed(reading, whole.readings) && { isMixed: true }),
    born: isGiven ? begins : bornIn(grid, begins, note),
  }
}

/** Whether a line stands where a lower tone would have it that has this one as an odd partial, and how loud that is. */
function underIt(
  { reading, partials, mine }: Taken,
  from: number,
  to: number,
  note: number,
  grid: Grid,
): UnderIt {
  const home = middle(reading.notes, from, to)
  const { level, there } = partials
  const hasFirst = there.subarray(from, to).some((each) => each === 1)
  let best: UnderIt = { times: 0, share: 0, level: 0 }
  for (const times of ODD) {
    let count = 0
    const beside: number[] = []
    for (let x = from; x < to; x += 1) {
      const asked = note + (reading.notes[x] - home) - PARTIAL[times - 1]
      const at = grid.nearest(reading.frames[x], asked, 0.4)
      if (at < 0) continue
      count += 1
      if (!hasFirst) beside.push(grid.level[at] - mine[x])
      else if (there[x]) beside.push(grid.level[at] - level[x])
    }
    const share = count / (to - from)
    if (share > best.share + 0.05) best = { times, share, level: middle(beside) }
  }
  return best
}

/** What a tone rises over that comes out of nothing. */
const NEW = { rises: 99, before: null } as const

/** How far a tone rises over what sounded at its place before it, and whose that was. */
function roseOver(
  { reading, index, partials }: Taken,
  frames: number,
  { grid, readings }: Whole,
): Pick<Tone, 'rises' | 'before'> {
  const begins = reading.frames[0]
  const [from, to] = [Math.max(0, begins - 9), Math.max(0, begins - 1)]
  if (to <= from) return NEW
  const at = cellNear(reading.notes[0], toEven)
  const loud: number[] = []
  const owners = new Map<number, number>()
  for (let frame = from; frame < to; frame += 1) {
    let best = -Infinity
    const end = grid.end(frame)
    for (let x = grid.from(frame, at - 4); x < end && grid.cell[x] <= at + 4; x += 1) {
      best = Math.max(best, grid.level[x])
      const who = grid.owner[x]
      if (who >= 0 && who !== index) owners.set(who, (owners.get(who) ?? 0) + 1)
    }
    if (best > -Infinity) loud.push(best)
  }
  if (loud.length < 0.5 * (to - from)) return NEW
  const [owner] = [...owners].sort((a, b) => b[1] - a[1] || a[0] - b[0])
  return {
    rises: maxOf(partials.level, 0, Math.min(6, frames)) - middle(loud),
    before: owner ? readings[owner[0]].note : null,
  }
}

// --- All of them --------------------------------------------------------------------

/** Whether what is heard at the pitch of a note that was given may be a partial of a lower one, and beside its key for that. */
function isMixed(one: Reading, all: readonly Reading[]): boolean {
  const { frames, down = 0, note } = one
  return all.some(
    (low) =>
      low.note < note &&
      low.frames[0] < down &&
      (low.damped ?? 0) > frames[0] &&
      BESIDE_KEYS.some((times) => Math.abs(note - low.note - PARTIAL[times - 1]) < 0.35),
  )
}

/**
 * The tones of a part. Strongest first, each takes the lines beside its
 * partials that nobody has taken yet. Notes that were given do so while they
 * are held, and then again while they ring on, and every line at the pitch of
 * one of them is that note before it is an overtone of a lower one: it was
 * struck there. What was read by ear leaves a line to the tone whose partial
 * it lies on, and is cut where it is struck anew.
 */
export function built(from: readonly Reading[], grid: Grid, isGiven: boolean): Tone[] {
  const strength = new Map(from.map((one) => [one, maxOf(one.power) * middle(one.beside)]))
  const readings = [...from].sort((a, b) => (strength.get(b) ?? 0) - (strength.get(a) ?? 0))
  const all = readings.map(({ frames: { length: frames } }): Partials => ({
    frames,
    level: new Float64Array(JUDGED * frames).fill(NOTHING),
    says: new Float64Array(JUDGED * frames).fill(NaN),
    ...{ own: new Uint8Array(JUDGED * frames), there: new Uint8Array(JUDGED * frames) },
    ...{ mine: new Float64Array(frames), most: new Float64Array(frames) },
  }))
  const claims = isGiven ? undefined : claimsOf(readings, grid)
  /** Every one takes the lines beside some of its partials, in the frames that `within` says. */
  const each = (within: (one: Reading) => Span, partials: Span): void => {
    readings.forEach((one, i) => take(one, i, all[i], { grid, claims }, within(one), partials))
  }
  /** How many of its frames a note is held for, and what is still its own after. */
  const heldFor = ({ frames, down = 0 }: Reading): number =>
    Math.min(frames.length, down + 3 - frames[0])
  if (isGiven) {
    for (const within of [
      (one: Reading): Span => [0, heldFor(one)],
      (one: Reading): Span => [heldFor(one), one.frames.length],
    ]) {
      each(within, [0, 1])
      each(within, [1, TAKES])
    }
    shareBetween(readings, all, grid)
  } else each(({ frames }) => [0, frames.length], [0, TAKES])
  const whole = { grid, readings, isGiven }
  return readings.flatMap((reading, index) => {
    const partials = all[index]
    const mine = partials.mine.map(dbOf)
    if (isGiven) {
      const { down = 0, damped = down, frames } = reading
      const course = courseGiven(partials, mine, down - frames[0])
      const over = overAt(course, damped - frames[0])
      return [toneOf({ reading, index, partials, mine, course }, 0, over, whole)]
    }
    const course = courseByEar(partials, mine)
    const cuts = [0, ...strokesIn(course), course.length]
    return cuts
      .slice(1)
      .flatMap((to, i) =>
        to - cuts[i] < SHORTEST
          ? []
          : [toneOf({ reading, index, partials, mine, course }, cuts[i], to, whole)],
      )
  })
}

/** Gives two low keys that are held together each its share of the lines that lie between them. */
function shareBetween(readings: readonly Reading[], all: readonly Partials[], grid: Grid): void {
  const lined = readings.map(({ frames, note }, index): Lined => ({
    ...{ index, note, begins: frames[0], partials: all[index] },
  }))
  const sounding = readings.map(({ frames, damped = 0, note }) => ({
    ...{ at: frames[0], down: damped, note },
  }))
  for (const blend of blendsIn(sounding)) {
    shareLines(
      grid,
      blend,
      blend.of.map((index) => lined[index]),
    )
  }
}

/** Some of a row: from which on, and up to which. */
type Span = readonly [from: number, to: number]

/** Gives a tone the lines beside some of its partials that no tone has yet, in some of its frames. What is another's by `claims` is as if it were not there. */
function take(
  { frames, notes, wide }: Reading,
  index: number,
  { frames: row, level, says, own, there, mine, most }: Partials,
  { grid, claims }: { readonly grid: Grid; readonly claims?: Claims },
  [from, to]: Span,
  [first, last]: Span,
): void {
  for (let h = first; h < last; h += 1) {
    const reach = Math.ceil(Math.min(0.6, (h < 3 ? 0.3 : 0.4) + 0.5 * wide) * FINE)
    for (let x = from; x < to; x += 1) {
      const asked = notes[x] + PARTIAL[h]
      const at = cellNear(asked, toEven)
      const end = grid.end(frames[x])
      const begins = grid.from(frames[x], at - reach)
      let sum = 0
      let place = 0
      let loudest = -1
      for (let y = begins; y < end && grid.cell[y] <= at + reach; y += 1) {
        if (claims && isOthers(claims, y, index, Math.abs(grid.note[y] - asked))) continue
        const power = grid.powerAt(y)
        sum += power
        place += power * grid.note[y]
        if (loudest < 0 || grid.level[y] > grid.level[loudest]) loudest = y
        if (grid.owner[y] >= 0) continue
        mine[x] += power
        if (power > most[x]) most[x] = power
      }
      if (h < JUDGED && loudest >= 0) {
        level[h * row + x] = dbOf(sum)
        says[h * row + x] = place / Math.max(sum, 1e-30) - PARTIAL[h]
        own[h * row + x] = grid.owner[loudest] < 0 ? 1 : 0
        there[h * row + x] = level[h * row + x] > NOTHING + 21 ? 1 : 0
      }
      for (let y = begins; y < end && grid.cell[y] <= at + reach; y += 1) {
        if (grid.owner[y] >= 0) continue
        if (claims && isOthers(claims, y, index, Math.abs(grid.note[y] - asked))) continue
        grid.owner[y] = index
      }
    }
  }
}

/** Where a tone is struck again. */
function strokesIn(course: Float64Array): number[] {
  const { rises, within, apart } = STRUCK
  const frames = course.length
  const smooth = smoothed(course, 1)
  const cuts: number[] = []
  let x = apart
  while (x < frames - 2) {
    let lowest = Infinity
    for (let y = Math.max(0, x - apart); y < x; y += 1) lowest = Math.min(lowest, smooth[y])
    const isRise = maxOf(smooth, x, x + within) - lowest > rises && smooth[x] - smooth[x - 1] > 1
    if (!isRise || x - (cuts[cuts.length - 1] ?? 0) < apart) {
      x += 1
      continue
    }
    let steepest = x
    for (let y = x; y < Math.min(frames, x + within); y += 1) {
      if (smooth[y] - smooth[y - 1] > smooth[steepest] - smooth[steepest - 1]) steepest = y
    }
    cuts.push(steepest)
    x = steepest + apart
  }
  return cuts
}
