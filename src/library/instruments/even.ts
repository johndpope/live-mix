// What the recordings of an instrument need to be one. Each of its notes is
// brought to its own pitch and as loud as the ones beside it, and each recording
// begins where it is struck. A soft and a hard recording of one key stay as far
// apart as they were played. The drums of a kit stay as loud beside each other
// as they were recorded: only what is played in turn is brought to one level.

import { layerOf, type OwnKey, type Take } from './own'
import { HARDEST, SOFTEST } from './strengths'
import { type Stroke } from './stroke'

/** A recording that goes into an instrument. */
export interface Measured {
  /** What was asked for. Its part of the recording is in frames. */
  readonly take: Take
  /** What was measured of that. Left out where the recording is not there now. */
  readonly stroke?: Stroke
  /** How many frames the whole recording has, and how many of them go by in a second. */
  readonly frames?: number
  readonly sampleRate?: number
  /** It was in the instrument before: what it was put right by stays. */
  readonly stays?: boolean
  /** It stays, and is moved by other half steps than before: these can bring it to its key. */
  readonly moved?: boolean
  /** It was in the instrument before, for other strokes: only its level is another now. */
  readonly wasIn?: boolean
  /** Of a stroke that somebody played among others, how loud all else in it is beside its note, in dB, and how many cents it begins over that, where this can be told. */
  readonly restDb?: number
  readonly startsOff?: number
  /** And whether its note is struck again and again in it. */
  readonly isRolled?: boolean
}

export interface MeasuredKey extends Pick<OwnKey, 'key' | 'drum'> {
  readonly takes: readonly Measured[]
}

/** A note is believed that is as sure as this. */
export const SURE = 0.6
/** What is further from its key than this is another note, and no key out of tune. In cents. */
export const ANOTHER_NOTE = 60
/** Recordings of one string are no further apart than this. A voice is as far off as it likes each time. In cents. */
const ONE_STRING = 10
/** Recordings of one key are softer and harder ones where they are so far apart, and nothing lies between them. In dB. */
const SOFTER_DB = 6
const BETWEEN_DB = 3
/** The stroke that a hard recording stands for, of 127, and by how many dB the player makes ten times as hard louder. */
const HARD = 112
const TOUCH_DB = 30
/**
 * How much louder an instrument can get over its keys, in dB for each half step.
 * It is read from keys this far apart, and of fewer keys than so many not at
 * all: it would be how hard each of them happened to be struck.
 */
const STEEPEST = 0.25
const TELLING = 5
const TELLING_KEYS = 6
/** The most that a recording is turned up, in dB, and how far under the others all else in it stays by that. */
const MOST_GAIN = 24
const UNDER_DB = 20
/** What is less than this nobody hears, in cents and in dB, and it is left as it is. */
const [LEAST_CENTS, LEAST_DB] = [1, 0.3]

/** The keys with what each recording needs written into it. */
export function evened<Key extends MeasuredKey>(keys: readonly Key[]): readonly Key[] {
  const layered = keys.map((own) => ({ ...own, takes: byStrength(own.takes).map(asCut) }))
  const lineAt = lineOver(layered)
  return layered.map((own) => {
    const tuned = own.drum === undefined ? inTune(agreed(own)) : own.takes
    return { ...own, takes: levelled({ ...own, takes: tuned }, lineAt) }
  })
}

/** The mean of some values. */
export const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length
/** The one in the middle, or the mean of the two that are. */
function middleOf(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}
const tenths = (value: number): number => Math.round(10 * value) / 10

/** A take with something of it changed, or left as it is where it is in the instrument already. */
const changed = (one: Measured, change: Partial<Take>): Measured =>
  one.stays ? one : { ...one, take: { ...one.take, ...change } }

/** What of its recording a take plays, as it was measured. */
function asCut(one: Measured): Measured {
  const { stroke, frames = Infinity } = one
  if (!stroke) return one
  const { from, to, fade, turned } = stroke
  return changed(one, {
    ...(from > 0 && { from }),
    ...(to < frames && { to }),
    ...(fade !== undefined && { fade }),
    ...(turned !== undefined && { turned }),
  })
}

// --- In tune ------------------------------------------------------------------------------

/** How many cents over a key a note was heard, in whatever octave: which one of two it is can be hard to tell. */
export const centsOver = (note: number, key: number): number => {
  const off = 100 * (note - key)
  return off - 1200 * Math.round(off / 1200)
}

/** The note that was heard in a take, or the one that it is said to be where its partials bear that out. */
export const noteIn = ({ stroke }: Measured): number | undefined =>
  stroke?.note && stroke.note.sure >= SURE ? stroke.note.value : stroke?.asSaid

/** A note as it is played on a key: the half steps that were asked for can be what brings it there. */
export function broughtTo(key: number, note: number, { tune = 0 }: Pick<Take, 'tune'>): number {
  const moved = note + Math.round(tune)
  return Math.abs(moved - key) < Math.abs(note - key) ? moved : note
}

/** How many cents a take is over its key, by its note. */
export function offIn(one: Measured, key: number): number | undefined {
  const note = noteIn(one)
  return note === undefined ? undefined : centsOver(broughtTo(key, note, one.take), key)
}

/** How far off those of a key are that can be told, where they are of one string. */
export function offTogether({ key, takes }: MeasuredKey): number | undefined {
  const near = takes.flatMap((one) => {
    const off = offIn(one, key)
    return off === undefined || Math.abs(off) > ANOTHER_NOTE ? [] : [off]
  })
  const apart = Math.max(...near) - Math.min(...near)
  return near.length > 0 && apart <= ONE_STRING ? middleOf(near) : undefined
}

/**
 * The takes of a key, with a second look at those whose lines leave open which
 * is their note: it is the one where more of the others have theirs.
 */
function agreed(own: MeasuredKey): MeasuredKey {
  const offs = own.takes.map((one): readonly number[] => {
    const { line, sure = 0 } = one.stroke?.note ?? {}
    const notes = [noteIn(one), sure >= SURE ? line : undefined]
    return notes.map((note) =>
      note === undefined ? NaN : centsOver(broughtTo(own.key, note, one.take), own.key),
    )
  })
  const takes = own.takes.map((one, i) => {
    const [read, line] = offs[i]
    const there = (at: number): number =>
      offs.filter((its, k) => k !== i && its.some((off) => Math.abs(off - at) <= ONE_STRING)).length
    const { stroke } = one
    if (!stroke?.note?.line || there(line) <= there(read)) return one
    return { ...one, stroke: { ...stroke, note: { ...stroke.note, value: stroke.note.line } } }
  })
  return { ...own, takes }
}

/**
 * The takes of a key in tune. One whose note nobody can tell is as far off as
 * the others of its string. One that was another note was left as it was
 * recorded, and is put in tune once it is moved to its key.
 */
function inTune(own: MeasuredKey): readonly Measured[] {
  const others = offTogether(own)
  return own.takes.map((one) => {
    const off = offIn(one, own.key) ?? others ?? 0
    const cents = -tenths(off)
    const isLeft = Math.abs(cents) < LEAST_CENTS || Math.abs(off) > ANOTHER_NOTE
    if (isLeft) return one
    const isMoved = one.moved === true && one.take.cents === undefined
    return isMoved ? { ...one, take: { ...one.take, cents } } : changed(one, { cents })
  })
}

// --- How hard -----------------------------------------------------------------------------

/**
 * The takes of a key with the strokes that each is for, where nobody said so
 * and some are far softer than others. Those that were struck alike are for the
 * strokes that sound as they do, so that all of them are heard as far apart as
 * they were played.
 */
function byStrength(takes: readonly Measured[]): readonly Measured[] {
  if (takes.some(({ take, stays }) => stays === true || take.strength !== undefined)) return takes
  const levels = takes.map(({ stroke }) => stroke?.loudestDb ?? NaN)
  if (takes.length < 2 || !levels.every(Number.isFinite)) return takes
  const lots = struckAlike([...levels].sort((a, b) => a - b))
  if (lots.length === 1) return takes
  const means = lots.map(mean)
  const loudest = means[means.length - 1]
  let low = SOFTEST
  const strengths = lots.map((_, i): readonly [low: number, high: number] => {
    // The next ones take over half way to them, in dB.
    const under = loudest - (means[i] + (means.at(i + 1) ?? loudest)) / 2
    const high = Math.max(low, Math.round(HARD * 10 ** (-under / TOUCH_DB)))
    const its = [low, i === lots.length - 1 ? HARDEST : high] as const
    low = high + 1
    return its
  })
  return takes.map((one, i) =>
    changed(one, { strength: strengths[lots.findIndex((lot) => lot.includes(levels[i]))] }),
  )
}

/**
 * Levels from the softest on, in lots of those that were struck alike. They are
 * parted where most lies between two of them, and each part of them again, for
 * as long as that leaves a softer one and a harder one.
 */
function struckAlike(levels: readonly number[]): readonly (readonly number[])[] {
  const between = levels.slice(1).map((level, i) => level - levels[i])
  const most = Math.max(...between)
  const first = between.indexOf(most) + 1
  const [soft, hard] = [levels.slice(0, first), levels.slice(first)]
  // Of one alone there is nothing between.
  const isApart = most >= BETWEEN_DB && mean(hard) - mean(soft) >= SOFTER_DB
  return isApart ? [...struckAlike(soft), ...struckAlike(hard)] : [levels]
}

// --- As loud as each other ----------------------------------------------------------------

/** How loud a take is as the instrument has it. Undefined for one that could not be measured. */
function levelOf({ take, stroke, stays }: Measured): number | undefined {
  if (!stroke || stroke.silent) return undefined
  return stroke.db + (stays ? (take.gainDb ?? 0) : 0)
}

const levelsOf = (takes: readonly Measured[]): number[] =>
  takes.flatMap((one) => levelOf(one) ?? [])

/** Those of a key that answer to its hardest strokes. */
function hardest(takes: readonly Measured[]): readonly Measured[] {
  const top = takes.reduce((most, { take }) => Math.max(most, take.strength?.[1] ?? 127), 0)
  return takes.filter(({ take }) => (take.strength?.[1] ?? 127) === top)
}

/**
 * How loud each key is to be: a line through the keys as they are, since an
 * instrument can well get softer over them. Where some were there before, it is
 * theirs. A kit has none.
 */
function lineOver(keys: readonly MeasuredKey[]): ((key: number) => number) | undefined {
  const notes = keys.filter(({ drum }) => drum === undefined)
  const old = notes.filter(({ takes }) => takes.some(({ stays, stroke }) => stays && stroke))
  const points = (old.length > 0 ? old : notes).flatMap(({ key, takes }) => {
    const levels = levelsOf(hardest(takes))
    return levels.length > 0 ? [{ key, level: mean(levels) }] : []
  })
  if (points.length === 0) return undefined
  const slopes = points.flatMap((one, i) =>
    points.slice(i + 1).flatMap(({ key, level }) => {
      return Math.abs(key - one.key) < TELLING ? [] : [(level - one.level) / (key - one.key)]
    }),
  )
  const isTold = points.length >= TELLING_KEYS && slopes.length > 0
  const slope = isTold ? Math.min(STEEPEST, Math.max(-STEEPEST, middleOf(slopes))) : 0
  const middle = middleOf(points.map(({ level, key }) => level - slope * key))
  return (key) => middle + slope * key
}

/**
 * How far up the takes of a key can be moved together, in dB, before what else
 * sounds in one of them is as loud beside the other keys as a note of its own.
 */
function borneBy(takes: readonly Measured[], asked: number): number {
  const most = takes.map(({ restDb = -Infinity }) => asked - Math.max(0, restDb + UNDER_DB))
  return Math.max(0, Math.min(...most))
}

/**
 * The takes of a key with those that come in turn at one level, and all of them
 * moved together to where the key is to be.
 */
function levelled(
  { key, takes }: MeasuredKey,
  lineAt: ((key: number) => number) | undefined,
): readonly Measured[] {
  const loud = levelsOf(hardest(takes))
  const asked = lineAt && loud.length > 0 ? lineAt(key) - mean(loud) : 0
  const moved = Math.min(asked, borneBy(takes, asked))
  return takes.map((one) => {
    const level = levelOf(one)
    if (level === undefined || one.stays) return one
    const beside = levelsOf(takes.filter((other) => layerOf(other.take) === layerOf(one.take)))
    const gainDb = tenths(Math.min(MOST_GAIN, moved + mean(beside) - level))
    return Math.abs(gainDb) < LEAST_DB ? one : changed(one, { gainDb })
  })
}
