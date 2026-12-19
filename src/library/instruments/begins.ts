// When something is struck in a recording that somebody played: where a note is
// read that comes up there, and where a stroke was heard and none was read. A clock
// that ticks strikes nothing, and neither does a note that only goes on, with the
// vibrato that somebody holds it with.

import { type PlanarAudio } from '../../core/render/encode'
import { type NoteHeard, type StrokeHeard } from '../playing'
import { type HeardSound } from '../types'
import { canBeClock } from './drums-heard'
import { AROUND_SEC, highsOf } from './highs'
import { standingOut } from './swells'

/** A stroke is as long as this, in seconds. */
export const LEAST_SEC = 0.22
/** Notes that were struck so many seconds ago can still sound. */
export const RINGING_SEC = 4
/** Notes that begin this close together are struck at once, in seconds. */
const AT_ONCE_SEC = 0.045
/** So long after it was struck a note can still be read for the first time, in seconds. */
const LATE_SEC = 1
/** How long a note is looked at before a moment and after it, how far from it, and at how many of its partials. In seconds. */
const TONE_SEC = 0.08
const AFTER_SEC = 0.015
const TONE_PARTIALS = 4
/** One that is struck then is louder by this at least, as a power: 3 dB. */
const COMES_UP = 2
/** One that is struck again is no softer than this beside how loud it was before, as a power: 20 dB. */
const STRUCK_AGAIN = 1e-2

/** A moment at which notes were read. */
export interface Moment {
  readonly atSec: number
  readonly notes: readonly { readonly note: number; readonly sure: number }[]
  /** Whether anything is struck there. One that rings on is read a second time where those over it are over. */
  readonly isStruck: boolean
}

/** Whether nothing is read but what was read before. */
export const areIn = (notes: Moment['notes'], before: Moment['notes']): boolean =>
  notes.every(({ note }) => before.some((its) => Math.abs(its.note - note) < 0.5))

/** What was heard to begin in it: notes, and what may be drums. */
interface Begun {
  readonly notes: readonly Pick<NoteHeard, 'atSec' | 'note' | 'sure'>[]
  readonly strokes: readonly Pick<StrokeHeard, 'atSec' | 'drums'>[]
}

export interface Recorded extends PlanarAudio {
  /** Its channels without the hum of the room, and those as one. */
  readonly bare: readonly Float32Array[]
  readonly mix: Float32Array
}

/** The moments of a recording at which a note was read or a stroke was heard, each with whether something is struck there. */
export function momentsOf(
  { notes, strokes }: Begun,
  { onsetsSec }: Pick<HeardSound, 'onsetsSec'>,
  { channels, mix, sampleRate }: Recorded,
): readonly Moment[] {
  const read: { atSec: number; notes: Moment['notes'][number][] }[] = []
  for (const { atSec, note, sure } of [...notes].sort((a, b) => a.atSec - b.atSec)) {
    const last = read.at(-1)
    if (last && atSec - last.atSec < AT_ONCE_SEC) last.notes.push({ note, sure })
    else read.push({ atSec, notes: [{ note, sure }] })
  }
  const highs = highsOf(channels, sampleRate, canBeClock(strokes, notes))
  const standsOut = standingOut(mix, { channels, sampleRate })
  /** Whether a note is as loud at a place as one is at least that was struck anew, beside how loud it was at a moment before. */
  const isThereIn = (before: Moment, note: number, atSec: number): boolean => {
    const loudAt = (sec: number): number =>
      tonesFrom(mix, sampleRate, partialsOf(note), sec + AFTER_SEC)
    return loudAt(atSec) > STRUCK_AGAIN * loudAt(before.atSec)
  }
  /**
   * Whether a note is struck while those before it may still ring. One of those
   * gets louder again by itself where its strings are not wholly in tune, and
   * hums where another note sets it going. So where a note rang already its
   * highs have to come up as well, and it cannot be far softer than before.
   */
  const isStruckIn = (
    before: readonly Moment[],
    one: Moment['notes'][number],
    [fromSec, atSec]: readonly [fromSec: number, atSec: number],
  ): boolean => {
    if (!comesUp(mix, sampleRate, one.note, atSec)) return false
    const last = before.filter(({ notes: rang }) => areIn([one], rang)).at(-1)
    if (!last) return true
    return highs.comeUpNear(fromSec, atSec) && isThereIn(last, one.note, atSec)
  }
  const found: Moment[] = []
  /**
   * Whether nothing begins at a place but what a note does all the time that is
   * held: the one that was struck last goes on, no other is read, and it comes up by
   * no more than it does before and after that.
   */
  const onlyGoesOn = (atSec: number, isAtOnce: boolean, notes: Moment['notes']): boolean => {
    const last = found.filter((each) => each.isStruck && each.atSec < atSec).at(-1)
    if (!last || last.notes.length === 0 || !areIn(notes, last.notes)) return false
    // A drum that is struck over a note is a stroke, however many of them there are.
    if (strokes.some((each) => each.drums.length > 0 && Math.abs(each.atSec - atSec) < AROUND_SEC))
      return false
    const sounds = last.notes.some(({ note }) => isThereIn(last, note, atSec))
    return sounds && !standsOut(atSec, isAtOnce)
  }
  read.forEach(({ atSec, notes: its }, i) => {
    const between = i > 0 ? (read[i - 1].atSec + atSec) / 2 : 0
    const fromSec = Math.max(between, atSec - AROUND_SEC)
    const rises = highs.riseNear(fromSec, atSec)
    // There is nothing before a stroke that the recording begins with, which it could be louder than.
    const isAtStart = i === 0 && rises === undefined && atSec < AROUND_SEC
    const before = found.filter((each) => each.isStruck && atSec - each.atSec < RINGING_SEC)
    const isTick = rises !== undefined && highs.isTickAt(rises)
    const isStruck =
      !isTick &&
      (isAtStart ||
        ((rises !== undefined || its.some((one) => isStruckIn(before, one, [fromSec, atSec]))) &&
          !onlyGoesOn(rises ?? atSec, rises !== undefined, its)))
    found.push({ atSec: isAtStart ? 0 : (rises ?? atSec), notes: its, isStruck })
  })
  /** The notes that come up in a stroke and were read a moment later, where something else sounds as it begins. */
  const readLater = (atSec: number): Moment['notes'] => {
    const next = found.find((each) => each.atSec > atSec)
    if (!next || next.isStruck || next.atSec > atSec + LATE_SEC) return []
    return next.notes.filter(({ note }) => comesUp(mix, sampleRate, note, atSec))
  }
  const others = onsetsSec.flatMap((atSec): Moment[] => {
    // A stroke can be heard a second time a moment after it was struck, and that is none of its own.
    const isTold = found.some(
      (each) =>
        each.isStruck && atSec >= each.atSec - AROUND_SEC && atSec <= each.atSec + LEAST_SEC,
    )
    if (isTold) return []
    const rises = highs.riseNear(atSec - AROUND_SEC, atSec)
    if (rises !== undefined && highs.isTickAt(rises)) return []
    const notes = readLater(atSec)
    return onlyGoesOn(atSec, rises !== undefined, notes) ? [] : [{ atSec, notes, isStruck: true }]
  })
  return [...found, ...others].sort((a, b) => a.atSec - b.atSec)
}

/**
 * Whether a note is louder after a moment than it was before: one that is as
 * loud was struck some other time. What is struck with it can have partials
 * where it has its own, and those say nothing of it while it has others.
 */
export function comesUp(
  mix: Float32Array,
  sampleRate: number,
  note: number,
  atSec: number,
  other?: number,
): boolean {
  return risesBy(mix, sampleRate, note, atSec, other) > COMES_UP
}

/** How much louder a note is after a moment than before it, as a power. */
export function risesBy(
  mix: Float32Array,
  sampleRate: number,
  note: number,
  atSec: number,
  other?: number,
): number {
  return (
    loudAfter(mix, sampleRate, note, atSec, other) / loudBefore(mix, sampleRate, note, atSec, other)
  )
}

/** How loud a note is right after a moment, as a power. */
export function loudAfter(
  mix: Float32Array,
  sampleRate: number,
  note: number,
  atSec: number,
  other?: number,
): number {
  return tonesFrom(mix, sampleRate, partialsBeside(note, other), atSec + AFTER_SEC)
}

/** How loud a note is right before a moment, as a power. */
export function loudBefore(
  mix: Float32Array,
  sampleRate: number,
  note: number,
  atSec: number,
  other?: number,
): number {
  return tonesFrom(mix, sampleRate, partialsBeside(note, other), atSec - AFTER_SEC - TONE_SEC)
}

/** The lowest partials of a note without those of another one, where it has some that are its own. */
function partialsBeside(note: number, other: number | undefined): readonly number[] {
  const all = partialsOf(note)
  const alone = all.filter((hz) => other === undefined || !isPartialOf(hz, hertz(other)))
  return alone.length > 0 ? alone : all
}

/** The lowest partials of a note, in Hz. */
const partialsOf = (note: number): number[] =>
  Array.from({ length: TONE_PARTIALS }, (_, i) => (i + 1) * hertz(note))

/** Whether a tone lies as near to a partial of another as nobody can tell apart in so few waves. */
const isPartialOf = (hz: number, tone: number): boolean =>
  Math.abs(hz - Math.max(1, Math.round(hz / tone)) * tone) < 2 / TONE_SEC

/** The power of some tones in the few waves from a second on. */
function tonesFrom(
  mix: Float32Array,
  sampleRate: number,
  tones: readonly number[],
  sec: number,
): number {
  const from = Math.max(0, Math.round(sec * sampleRate))
  const waves = mix.subarray(from, from + Math.round(TONE_SEC * sampleRate))
  let power = 0
  for (const hz of tones) {
    const turn = (2 * Math.PI * hz) / sampleRate
    let [re, im] = [0, 0]
    waves.forEach((x, i) => {
      const seen = x * (1 - Math.cos((2 * Math.PI * i) / waves.length))
      re += seen * Math.cos(turn * i)
      im += seen * Math.sin(turn * i)
    })
    power += re * re + im * im
  }
  return power
}

const hertz = (note: number): number => 440 * 2 ** ((note - 69) / 12)
