// Fitting a loop of a person's library to a piece: how many beats it holds,
// how far its tempo and its key are from the piece's, and whether it can be
// brought there at all.
//
// A tempo is half of what has to be known. Read off a name or heard in the
// sound it may be half or double what a person would count, and nothing in the
// sound settles which. The piece does: a loop of 60 in a piece at 118 is one
// of 120. So what is settled is the count of beats, and the loop's length is
// what those beats take in the piece.

import { keyName, rootName } from './entry'
import { cutLoop, findHits, mendJoin } from './fit-cut'
import { atLength, atPitch } from './fit-speed'
import { stretchLoop } from './fit-stretch'
import { className, classOf, signature, usesFlats } from './keys'
import { type PieceKey, type SoundKey } from './types'

/** What has to be known of a loop before it is fitted. */
export interface LoopFacts {
  readonly seconds: number
  /** Beats per minute. Without it and without `beats` the piece's tempo chooses a count. */
  readonly tempo?: number
  /** How many beats it holds. It is believed before `tempo`; with both, a tail after its last beat is told. */
  readonly beats?: number
  /** Its key: `null` for one that has none, such as drums, and absent where it is not known. */
  readonly key?: SoundKey | null
  /**
   * The root of its key, 0 for C, where nobody knows whether that is major or minor. It is then
   * taken in the mode of the piece, and moved from root to root.
   */
  readonly keyRoot?: number
  /** Whether it has hits to be cut at. A loop without them is a sustained one. */
  readonly hits: boolean
}

/** How a loop is brought to a piece. */
export interface FitPlan {
  /** Beats of the piece it lasts, a whole number. */
  readonly beats: number
  /** Its new length over its old. */
  readonly ratio: number
  /** How far it is moved in pitch, -6 to 6. */
  readonly semitones: number
  readonly how: 'as it is' | 'cut' | 'stretched'
  /** What was settled and from what, as a clause to put after the loop's name. */
  readonly said: string
}

/** As much as a loop's length is changed, as a part of it. */
export const MOST_CHANGED = 0.25
/** The least and the most it is changed to, new over old. */
const SHORTEST = 1 - MOST_CHANGED
const LONGEST = 1 + MOST_CHANGED
/** No two keys are farther apart than this, in semitones: it is half way round the twelve. */
export const FARTHEST = 6
/**
 * A tempo this near another is the same one: a loop's file is easily some
 * frames longer or shorter than its beats, and nobody hears that.
 */
const SAME = 0.005
/** How far a length may be from a whole number of beats, as a part of it. */
const WHOLE = 0.03
/** The counts a loop is likely to hold, for one that nothing says the tempo of. */
const COUNTS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 64]
/** And those that few hold: they are asked only where none of the likely ones can be brought to the piece. */
const RARER = [48, 96, 128, 192, 256]

/**
 * The shortest way from the notes of one key to those of another, in
 * semitones, -6 to 6. A minor and C major are the same notes; C major and C
 * minor are not, and the way between them is the one to E flat major.
 */
export function semitonesBetween(from: SoundKey, to: SoundKey): number {
  const up = (((signature(to) - signature(from)) % 12) + 12) % 12
  return up > FARTHEST ? up - 12 : up
}

/**
 * The key that a loop is taken to be in where it goes into a piece in `to`: its own, or its root
 * in the mode of the piece where that is all that is known. `null` for one that has none, and
 * undefined where nothing is known. A loop on E in a piece in D dorian is in E dorian, which has the
 * notes of D major.
 */
export const keyToLeave = (
  { key, keyRoot }: Pick<LoopFacts, 'key' | 'keyRoot'>,
  to: PieceKey,
): LoopFacts['key'] =>
  key === undefined && keyRoot !== undefined
    ? { root: classOf(keyRoot + to.root - (to.own?.root ?? to.root)), mode: to.mode }
    : key

/** What the key is called that a loop is taken to be in, by its root where no more than that is known. */
export function leavesSaid(loop: Pick<LoopFacts, 'key' | 'keyRoot'>, to: PieceKey): string {
  const key = keyToLeave(loop, to)
  if (!key) return ''
  if (loop.key !== undefined || loop.keyRoot === undefined || !to.own) return keyName(key)
  return `${className(loop.keyRoot, usesFlats(key))} ${to.own.scale}`
}

/** A number as it is said, with no more digits after the point than tell something. */
const shown = (value: number, digits = 1): string => String(Number(value.toFixed(digits)))

function counted(count: number, thing: string): string {
  const number = shown(count)
  return `${number} ${number === '1' ? thing : `${thing}s`}`
}

/** `count` as a whole number, or null where it is none. */
function asWhole(count: number): number | null {
  const whole = Math.round(count)
  return whole > 0 && Math.abs(count - whole) <= WHOLE * whole ? whole : null
}

/** Why a loop at `tempo` does not fit a piece at `bpm`. */
function tooFar(tempo: number, bpm: number): string {
  const faster = bpm / tempo - 1
  const percent = Math.round(Math.abs(faster) * 100)
  return (
    `it is at ${shown(tempo)} BPM and would have to ${faster > 0 ? 'speed up' : 'slow'} ` +
    `by ${percent} percent for ${shown(bpm)}; ` +
    `one from ${Math.ceil(SHORTEST * bpm)} to ${Math.floor(LONGEST * bpm)} BPM would fit`
  )
}

/** How many seconds of a loop its beats take: all of them, or fewer where it rings on after the last. */
export function beatsTake({ seconds, beats, tempo }: LoopFacts): number {
  if (beats === undefined || tempo === undefined) return seconds
  const over = (beats * 60) / tempo
  // Twice as long as its beats take is no tail but a tempo read at double.
  return seconds <= over || asWhole(seconds / over) !== null ? seconds : over
}

/**
 * Why a loop that rings on after its last beat is not taken, or null where it
 * does not: its beats would be squeezed into their time together with its tail.
 */
function tailOf(loop: LoopFacts): string | null {
  const { seconds, beats = 0, tempo = 0 } = loop
  const over = beatsTake(loop)
  if (over === seconds) return null
  return (
    `it is ${shown(seconds, 2)} s long, ${shown(over, 2)} s for its ${counted(beats, 'beat')} ` +
    `at ${shown(tempo)} BPM and a tail after that, so it does not go round; ` +
    `cut to ${shown(over, 2)} s it would`
  )
}

/**
 * Settles how a loop is brought to a piece's tempo and key, or why it cannot
 * be. What is said of it, refusal or plan, is a clause to put after its name.
 */
export function planFit(
  loop: LoopFacts,
  to: { readonly bpm: number; readonly key?: PieceKey | null },
): FitPlan | { readonly refused: string } {
  const tempoOf = (beats: number): number => (beats * 60) / loop.seconds
  const ratioOf = (beats: number): number => tempoOf(beats) / to.bpm
  const fits = (beats: number): boolean =>
    ratioOf(beats) >= SHORTEST * (1 - SAME) && ratioOf(beats) <= LONGEST * (1 + SAME)

  if (loop.beats === undefined && loop.tempo === undefined) {
    const apart = (beats: number): number => Math.abs(ratioOf(beats) - 1)
    const nearest = (counts: readonly number[]): number =>
      counts.reduce((best, count) => (apart(count) < apart(best) ? count : best))
    const beats = [COUNTS, RARER].map(nearest).find(fits) ?? nearest(COUNTS)
    const guess = `nothing says its tempo; as ${counted(beats, 'beat')} `
    if (!fits(beats)) return { refused: guess + tooFar(tempoOf(beats), to.bpm) }
    const tempo = `it is at ${shown(tempoOf(beats))} BPM, the nearest to the piece,`
    return planOf(loop, to, beats, ratioOf(beats), guess + tempo)
  }

  const tail = tailOf(loop)
  if (tail !== null) return { refused: tail }

  const read = loop.beats ?? ((loop.tempo ?? 0) * loop.seconds) / 60
  const tempo = loop.beats === undefined ? (loop.tempo ?? 0) : tempoOf(read)
  const as = `read as ${counted(read, 'beat')} at ${shown(tempo)} BPM`
  const whole = asWhole(read)
  // A count that is no whole number may still be one read at half: a bar of three, as one and a half.
  const counts = (whole === null ? [asWhole(2 * read)] : [whole, whole / 2, 2 * whole]).filter(
    (count): count is number => count !== null && Number.isInteger(count),
  )
  // No two of them can fit, since each asks for twice the speed of another.
  const beats = counts.find(fits)
  if (beats !== undefined) {
    const held = `it holds ${counted(beats, 'beat')} at ${shown(tempoOf(beats))} BPM`
    return planOf(loop, to, beats, ratioOf(beats), beats === whole ? held : `${as}, ${held}`)
  }
  if (whole !== null) {
    const change = (count: number): number => Math.abs(to.bpm / tempoOf(count) - 1)
    const least = counts.reduce((best, count) => (change(count) < change(best) ? count : best))
    const why = tooFar(tempoOf(least), to.bpm)
    return { refused: least === whole ? why : `${as}; even as ${counted(least, 'beat')} ${why}` }
  }
  const nearest = Math.max(1, Math.round(read))
  return {
    refused:
      `it is ${shown(loop.seconds, 2)} s long, which at ${shown(tempo)} BPM is ` +
      `${counted(read, 'beat')}, and only a whole number of beats goes round; ` +
      `${counted(nearest, 'beat')} would be ${shown((nearest * 60) / tempo, 2)} s`,
  }
}

/** The plan for a loop that holds `beats` and fits. `count` says how that was settled. */
function planOf(
  loop: LoopFacts,
  to: Parameters<typeof planFit>[1],
  beats: number,
  ratio: number,
  count: string,
): FitPlan {
  const key = to.key ? keyToLeave(loop, to.key) : null
  const semitones = key && to.key ? semitonesBetween(key, to.key) : 0
  const done: string[] = []
  if (Math.abs(ratio - 1) > SAME) {
    done.push(`${loop.hits ? 'cut at its hits' : 'stretched'} to play at ${shown(to.bpm)}`)
  }
  if (key && to.key && semitones !== 0) {
    const way = semitones > 0 ? 'up' : 'down'
    const { root, own } = to.key
    const into = leavesSaid(
      loop.key === undefined ? { keyRoot: own?.root ?? root } : { key: to.key },
      to.key,
    )
    const keys = `from ${leavesSaid(loop, to.key)} to ${into}`
    done.push(`moved ${way} ${counted(Math.abs(semitones), 'semitone')}, ${keys}`)
  }
  const notes = [`${count} and is ${done.join(' and ') || 'played as it is'}`]
  if (key === undefined) notes.push('its key is not known for sure, so its pitch is left')
  if (key && loop.key === undefined && loop.keyRoot !== undefined) {
    notes.push(`it is in ${rootName(loop.keyRoot)}, and is taken in the mode of the piece`)
  }
  return {
    beats,
    ratio,
    semitones,
    how: done.length === 0 ? 'as it is' : loop.hits ? 'cut' : 'stretched',
    said: notes.join('; '),
  }
}

/**
 * A loop as a plan says it is brought to a piece: `to.seconds` long to the
 * frame, at the rate it has, and made to be played round and round.
 * `onsetsSec` says where its hits are, to about 10 ms. One whose file has
 * another rate than the piece is fitted first and brought to that rate after:
 * the change spreads the step where a file does not go round, and it is then
 * taken for a hit.
 */
export function fitLoop(
  audio: readonly Float32Array[],
  sampleRate: number,
  plan: FitPlan,
  to: { readonly seconds: number },
  onsetsSec: readonly number[],
): Float32Array[] {
  const frames = Math.round(to.seconds * sampleRate)
  const hits = findHits(audio, sampleRate, onsetsSec)
  const loop = mendJoin(audio, sampleRate, hits)
  const moved = atPitch(loop, plan.semitones)
  // As it is, or read slower or faster, it may be as long as it has to be, and then nothing else is
  // done to it. Its file can be another one than was planned for, and is brought there all the same.
  if (Math.abs(frames / moved[0].length - 1) <= SAME) return atLength(moved, frames)
  if (plan.how !== 'cut' || hits.length === 0) return stretchLoop(moved, sampleRate, frames)
  // Moved in pitch a loop is shorter or longer, and its hits lie that much closer or further apart.
  const by = moved[0].length / loop[0].length
  const there = hits.map(({ at, struck }) => ({ at: Math.round(at * by), struck }))
  return cutLoop(moved, sampleRate, there, frames)
}
