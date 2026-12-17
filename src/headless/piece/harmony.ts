// Where the harmony of a section becomes another: at each of its chords where
// it has them, and else where what a part plays by itself says so. A foot
// changes the pedal there, and what still rings of the harmony before is what
// a listener hears as mud. A turn too few leaves one chord in the next, and a
// turn too many damps a bass that nobody holds any more.

import { onEachBeat } from './slurs'
import { type PlacedSection } from './timeline'

/** A harmony: the beat of the piece it begins on, and its tones, 0 for C to 11 for B. */
export interface Turn {
  readonly beat: number
  readonly tones: ReadonlySet<number>
  /** The one it stands on, where there is any harmony. */
  readonly bass?: number
  /** What it is called, where it is a chord of the section. */
  readonly symbol?: string
}

/** Something a part strikes on its beat of the piece, and for how long its key is held, in seconds. */
interface Struck {
  readonly beat: number
  readonly note: number
  readonly atSec: number
  readonly durSec: number
}

/** All that is struck on one beat: its keys from the lowest up, and when the lowest is let go. */
interface Stroke {
  readonly beat: number
  readonly atSec: number
  readonly keys: readonly number[]
  readonly letGoSec: number
}

/** The strokes of one harmony taken together. */
interface Found extends Stroke {
  /** The keys of the stroke it begins with. */
  readonly first: readonly number[]
  /** The keys of its chords, for as long as it is a row of chords that are each struck at once, under a tune or none. */
  readonly row?: readonly number[]
}

/** So many different tones are a harmony. With fewer it is told on a bar line alone. */
export const HARMONY = 3
/** All under middle C tell it, and so many at least: what a tune passes through high over them is none of it. */
const MIDDLE = 60
const TELL_IT = 4
/** What is struck is looked at for so many strokes until it is one. */
const AHEAD = 32
const OCTAVE = 12
/** So many keys at once are a chord, and so is a fifth. */
const CHORD_KEYS = 3
const FIFTH = 7
/** A finger that stays for so long holds its key until the pedal is down again, in seconds. */
const HELD_SEC = 0.25
/** What is counted in a bar: the quarter note, and where there are three or six the dotted one as well. */
const DOTTED = 1.5
const NEAR = 1e-6

const isWhole = (value: number): boolean => Math.abs(value - Math.round(value)) < NEAR

const keysOf = (...all: (readonly number[])[]): number[] =>
  [...new Set(all.flat())].sort((a, b) => a - b)
const tonesOf = (keys: readonly number[]): Set<number> => new Set(keys.map((key) => key % OCTAVE))
const lowTonesOf = (keys: readonly number[]): Set<number> => {
  const tones = new Set<number>()
  for (const key of keys) {
    if (key >= MIDDLE && tones.size >= TELL_IT) break
    tones.add(key % OCTAVE)
  }
  return tones
}
const isHarmony = (keys: readonly number[]): boolean => tonesOf(keys).size >= HARMONY
const isChord = (keys: readonly number[]): boolean =>
  keys.length >= CHORD_KEYS || (keys.length === 2 && keys[1] - keys[0] === FIFTH)
/** How many of the tones of some keys were not there before. */
const newIn = (keys: readonly number[], before: readonly number[]): number => {
  const old = tonesOf(before)
  return [...tonesOf(keys)].filter((tone) => !old.has(tone)).length
}

/** The harmonies of a section at its place in a piece, of which a part strikes `notes`. */
export function turnsIn(place: PlacedSection, notes: readonly Struck[]): Turn[] {
  const { section, beat: start, beats } = place
  const { beatsPerBar } = section
  if (section.chords.length > 0) {
    return section.chords.map(({ beat, chord }) => ({
      beat: start + beat,
      tones: new Set(
        chord ? [chord.bass, ...chord.tones.map((tone) => (chord.root + tone) % OCTAVE)] : [],
      ),
      bass: chord?.bass,
      symbol: chord?.symbol,
    }))
  }
  const strokes = onEachBeat(
    notes.filter(({ beat }) => beat >= start && beat < start + beats),
    ({ beat }) => beat,
  ).map(strokeOf)
  const barOf = ({ beat }: Stroke): number => Math.floor((beat - start) / beatsPerBar + NEAR)
  const isCounted = (stroke: Stroke): boolean => {
    const inBar = stroke.beat - start - barOf(stroke) * beatsPerBar
    return isWhole(inBar) || (isWhole(beatsPerBar / DOTTED) && isWhole(inBar / DOTTED))
  }
  const found: Found[] = []
  strokes.forEach((stroke, i) => {
    const ahead = strokes.slice(i, i + AHEAD).filter((next) => barOf(next) === barOf(stroke))
    const was = found.at(-1)
    const onBar = i > 0 && barOf(stroke) > barOf(strokes[i - 1])
    const at = { onBar, onBeat: isCounted(stroke) }
    if (was && !turned(was, stroke, ahead, at)) found[found.length - 1] = together(was, stroke)
    else {
      const { keys } = stroke
      found.push({ ...stroke, first: keys, row: isChord(keys) ? keys : undefined })
    }
  })
  return found.map(({ beat, keys }) => ({
    ...{ beat, tones: lowTonesOf(keys) },
    bass: keys[0] % OCTAVE,
  }))
}

function strokeOf(struck: readonly Struck[]): Stroke {
  // A recording can be a little off its key.
  const keys = keysOf(struck.map(({ note }) => Math.round(note)))
  const bass = struck.filter(({ note }) => Math.round(note) === keys[0])
  return {
    ...{ beat: struck[0].beat, atSec: struck[0].atSec, keys },
    letGoSec: Math.max(...bass.map(({ atSec, durSec }) => atSec + durSec)),
  }
}

function together(was: Found, { keys, letGoSec }: Stroke): Found {
  const bass = was.keys[0]
  // Between two chords of a row a tune goes on over them, or their bass under them. A broken chord does not.
  const isBetween = keys.every((key) => key >= MIDDLE || key <= bass)
  const row = isChord(keys) ? keysOf(was.row ?? [], keys) : isBetween ? was.row : undefined
  return {
    ...was,
    keys: keysOf(was.keys, keys),
    letGoSec: keys[0] <= bass ? letGoSec : was.letGoSec,
    row: was.row && row,
  }
}

/**
 * Whether what is struck from a stroke on is another harmony than the one that
 * `was` there before it. `ahead` is what is struck from it on, up to the next bar.
 */
function turned(
  was: Found,
  stroke: Stroke,
  ahead: readonly Stroke[],
  { onBar, onBeat }: { readonly onBar: boolean; readonly onBeat: boolean },
): boolean {
  // The low end tells it, or else a tune over a broken chord would.
  const top = Math.max(MIDDLE, was.keys[0] + OCTAVE)
  const lowOf = (keys: readonly number[]): readonly number[] => keys.filter((key) => key < top)
  if (!onBar && was.row && isChord(stroke.keys)) return isNext(was, was.row, stroke, lowOf)
  const all = ahead.map(({ keys }) => keys)
  const [before, is] = [lowOf(was.keys), untilHarmony(all.map(lowOf))]
  const isTold = isHarmony(before) && isHarmony(is)
  // On a bar line the bass is struck again, so a change costs nothing: one tone that is new is enough.
  if (onBar) {
    const [old, next] = isTold ? [before, is] : [was.keys, untilHarmony(all)]
    return next[0] % OCTAVE !== was.keys[0] % OCTAVE || newIn(next, old) > 0
  }
  // Inside a bar a broken chord goes on until it comes back to its low end with others.
  if (!isHarmony(was.keys) || tonesOf(is).size < 2) return false
  const [bass, low] = [was.keys[0], is[0]]
  const isBack = low === stroke.keys[0] && low <= bass + OCTAVE
  const goesUp = !isHarmony(stroke.keys) && low > before[before.length - 1]
  // The fifth of a bass under it is no other bass: a left hand goes to and fro between them.
  const isUnder = low < bass && newIn([low], before) > 0 && (bass + FIFTH - low) % OCTAVE !== 0
  // Off the beat a tone that was there is still of the harmony before.
  const isBegun = onBeat || newIn(lowOf(stroke.keys), before) > 0
  const isOther = isTold && isBegun && newIn(is, before) * 2 > tonesOf(is).size
  return isBack && !goesUp && (isOther || isUnder)
}

/** What is struck in some strokes from the first on until it is a harmony. */
function untilHarmony(strokes: readonly (readonly number[])[]): readonly number[] {
  let keys: readonly number[] = []
  for (const next of strokes) {
    if (isHarmony(keys)) break
    keys = keysOf(keys, next)
  }
  return keys
}

/**
 * Whether a chord in a `row` of them is another harmony. With a bass of its own
 * it is where any of its tones is new. Over the same bass it is where half of
 * the others are, and somebody holds that bass or strikes it again.
 */
function isNext(
  was: Found,
  row: readonly number[],
  { keys, atSec }: Stroke,
  lowOf: (keys: readonly number[]) => readonly number[],
): boolean {
  const bass = was.keys[0]
  const tones = tonesOf(keys)
  const isNew = newIn(keys, row)
  if (keys[0] % OCTAVE !== bass % OCTAVE && keys[0] <= bass + OCTAVE) {
    // Over a bass that stands alone a chord is the rest of it, as in a waltz.
    const isAlone = tonesOf(lowOf(was.first)).size < 2 && tonesOf(lowOf(keys)).size > 1
    if (keys[0] < bass || !isAlone) return isNew > 0
    return isHarmony(row) && isNew * 2 > tones.size
  }
  const isHeld = keys[0] === bass || was.letGoSec > atSec + HELD_SEC
  tones.delete(bass % OCTAVE)
  return isHeld && isNew * 2 >= tones.size
}
