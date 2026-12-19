// Two tones of two parts at one time: which of them rub, and which are the same
// tone and out of tune.

import { NEAR_HALF } from '../music/rubs'
import { beatsIn, type PlacedTone, type Scene, stretchesIn } from './harmony-scene'
import { TONE_FRAME } from './tones'
import { dbOf, middle, powerOf } from './tones-figures'

/** Why something that sounds like a fault is none: a word for each reason. */
export type Meant =
  | 'chord'
  | 'colour'
  | 'major seventh'
  | 'rings on'
  | 'pedal'
  | 'passing'
  | 'leads on'
  | 'blue'
  | 'suspended'
  | 'overtone'
  | 'by itself'
  | 'doubled'
  | 'bell'

/** What makes a fault a special one: the word it is told with. */
export type Because = 'low' | 'comes back' | 'chord before' | 'this note' | 'overtone of a low tone'

/** Something that is wrong with a tone beside another, or by itself. */
export interface Fault {
  readonly kind: 'clash' | 'out of tune' | 'outside'
  readonly one: PlacedTone
  /** The tone it is wrong beside, where that is one. */
  readonly other?: PlacedTone
  /** The first of its frames, and the one after the last. */
  readonly from: number
  readonly to: number
  /** For how many beats both are heard. */
  readonly beats: number
  /** How far apart the two are, in half steps. */
  readonly half?: number
  /** How far out of tune, in cents. */
  readonly cents?: number
  /** Of a tone that is out of tune by itself: how many half steps higher the rest of its part would have it. */
  readonly by?: number
  /** By how much one is louder than the other, and how far the softer is under all that sounds, in dB. */
  readonly apart?: number
  readonly under?: number
  /** By how many dB a tone of the chord before stands over the new one that it rubs with. */
  readonly over?: number
  /** No part plays that tone any more: a room gives it back. */
  readonly isInRoom?: boolean
  /** It is not `one` that rubs but this partial of it. */
  readonly partial?: number
  readonly because?: Because
  /** It has a reason in the music. */
  readonly meant?: Meant
}

/** Two tones that meet, and in which frames from `since` on both are heard. */
export interface Meeting extends Fault {
  readonly other: PlacedTone
  readonly on: Uint8Array
  readonly since: number
}

// --- Which meet ---------------------------------------------------------------------

/** A tone so far under the whole is not heard in a moment, and one so far under another does not rub with it, in dB. */
export const UNDER = 26
const APART = 20
/** How far under the whole a fault lies at the most, over all of its time, in dB. What is softer is covered by the rest. */
export const HEARD = { clash: 22, 'out of tune': 17, outside: 17, 'chord before': 17 } as const
/** A clash lasts so many beats. */
export const TENSE = 0.4
/** Two tones are out of tune from so many cents on, and for so many beats. */
export const CENTS = 15
export const LONG = 1
/** Two tones over two octaves and a half step apart rub by their overtones alone, and are told from so much of a beat on. */
const FAR = { half: 25.5, beats: 0.75 } as const
/** An octave and a half step, and no further. Beyond that two tones of the lows do not rub, nor does a hit with anything. */
const NEXT = 13.5
/** Under this note a hit is a drum, whose pitch falls while it rings. Its note is not known to a quarter tone, so it rubs only this near to a half step. */
const DRUM = { under: 45, half: 0.15, least: 24 } as const

const isDrum = (tone: PlacedTone): boolean => tone.isStruck && tone.note < DRUM.under
const isShortDrum = (tone: PlacedTone, frames = tone.heard.to - tone.heard.from): boolean =>
  isDrum(tone) && frames < DRUM.least
/** A drum that rings on low for so long, and on a key, is heard as a bass is. `frames` is for how long, unless that is all of it. */
export const isDrumOnKey = (tone: PlacedTone, frames?: number): boolean =>
  isDrum(tone) &&
  !isShortDrum(tone, frames) &&
  Math.abs(tone.note - Math.round(tone.note)) <= DRUM.half
/** A bell between two keys has no half step to anything. */
const isBetweenKeys = ({ heard: { isBell }, note }: PlacedTone): boolean =>
  isBell && Math.abs(note - Math.round(note)) > 0.25
/** How many cents a tone that swings may be off by it alone. */
const swings = ({ heard: { wide } }: PlacedTone): number =>
  wide >= 0.65 ? 15 : wide >= 0.35 ? 10 : 0

/** How loud the two are beside each other and beside the whole, over the frames that count. */
export function weighed<T extends Fault & Pick<Meeting, 'other'>>(
  scene: Scene,
  meeting: T,
  on: (frame: number) => boolean,
): T {
  let [one, other, whole, count] = [0, 0, 0, 0]
  for (let frame = meeting.from; frame < meeting.to; frame += 1) {
    if (!on(frame)) continue
    one += powerOf(meeting.one.levelAt(frame))
    other += powerOf(meeting.other.levelAt(frame))
    whole += powerOf(scene.whole[frame])
    count += 1
  }
  const [a, b] = [dbOf(one / count), dbOf(other / count)]
  return { ...meeting, apart: Math.abs(a - b), under: dbOf(whole / count) - Math.min(a, b) }
}

/** Whether two notes that lie so many half steps apart within an octave, 0 to 12, are a half step or a major seventh from each other. */
export const areBeside = (inOctave: number, near: number = NEAR_HALF): boolean =>
  Math.min(Math.abs(inOctave - 1), Math.abs(inOctave - 11)) <= near

/** What two tones are to each other by their notes alone, or undefined where they go together. */
function betweenOf(
  one: PlacedTone,
  other: PlacedTone,
): { kind: 'clash' } | { kind: 'out of tune'; cents: number } | undefined {
  const half = Math.abs(one.note - other.note)
  const inOctave = half % 12
  const isHit = one.isStruck || other.isStruck
  if (isHit && (half > NEXT || isShortDrum(one) || isShortDrum(other))) return undefined
  const near = isDrum(one) || isDrum(other) ? DRUM.half : NEAR_HALF
  if (areBeside(inOctave, near)) {
    return isBetweenKeys(one) || isBetweenKeys(other) ? undefined : { kind: 'clash' }
  }
  const cents = 100 * Math.min(...[0, 5, 7, 12].map((same) => Math.abs(inOctave - same)))
  if (cents < CENTS + Math.max(swings(one), swings(other)) || cents > 45 || isHit) return undefined
  const isKnown = [one, other].every(({ heard }) => heard.isKnown && heard.isSure)
  return isKnown ? { kind: 'out of tune', cents } : undefined
}

/** The frames of a tone in which it is heard beside all that sounds. */
const heardIn = (scene: Scene, tone: PlacedTone): Uint8Array =>
  tone.there.map((there, i) =>
    there && tone.levelAt(tone.from + i) > scene.whole[tone.from + i] - UNDER ? 1 : 0,
  )

/**
 * Every time that two tones meet which are a half step apart, or 11, 13, 23 and
 * on, or would be the same, a fourth or a fifth and are out of tune, for as long
 * as both are heard. A clash lasts `tense` beats at least, and longer where the
 * two are far apart.
 */
export function meetingsOf(
  scene: Scene,
  one: PlacedTone,
  other: PlacedTone,
  tense: number,
  heard = (tone: PlacedTone): Uint8Array => heardIn(scene, tone),
): Meeting[] {
  const between = betweenOf(one, other)
  if (!between) return []
  const [its, others] = [heard(one), heard(other)]
  const since = Math.max(one.from, other.from)
  const on = new Uint8Array(Math.max(0, Math.min(one.to, other.to) - since))
  for (let x = 0; x < on.length; x += 1) {
    const frame = since + x
    const isLike = Math.abs(one.levelAt(frame) - other.levelAt(frame)) <= APART
    on[x] = isLike && its[frame - one.from] && others[frame - other.from] ? 1 : 0
  }
  const beat = scene.beatFrom(since)
  const isClash = between.kind === 'clash'
  const half = Math.abs(one.note - other.note)
  const least = !isClash ? LONG : half > FAR.half ? Math.max(tense, FAR.beats) : tense
  return stretchesIn(on, (isClash ? 0.5 : 0.25) * beat).flatMap(([from, to, count]) => {
    // No note is as long as `TENSE`, which lies between a third of a beat and a half of one.
    // What only comes back is asked for by seconds, and a note can be as long as those are.
    const beats = least === tense ? count / beat : beatsIn(count, beat, least)
    if (beats < least) return []
    const meeting: Meeting = {
      ...{ ...between, one, other, from: since + from, to: since + to },
      ...{ beats, half, on, since },
    }
    return [weighed(scene, meeting, (frame) => on[frame - since] === 1)]
  })
}

/** Every two tones of two parts that meet so. */
export function meetingsIn(scene: Scene, tense: number): Meeting[] {
  const heard = new Map(scene.tones.map((tone) => [tone, heardIn(scene, tone)]))
  const order = [...scene.tones.keys()].sort((a, b) => scene.tones[a].from - scene.tones[b].from)
  return order.flatMap((first, at) => {
    const found: Meeting[] = []
    for (let next = at + 1; next < order.length; next += 1) {
      const second = order[next]
      if (scene.tones[second].from >= scene.tones[first].to) break
      const [i, j] = first < second ? [first, second] : [second, first]
      const [one, other] = [scene.tones[i], scene.tones[j]]
      if (one.part === other.part) continue
      const its = (tone: PlacedTone): Uint8Array => heard.get(tone) ?? heardIn(scene, tone)
      found.push(...meetingsOf(scene, one, other, tense, its))
    }
    return found
  })
}

// --- The chord before ---------------------------------------------------------------

/** The chord before is over the new one where it is this much louder so many looks after the change, and there for so many seconds, under this note. */
export const OVER = { db: 1, sec: 0.35, under: 60, looks: 8 } as const

/**
 * The tones of some that play the same note as one of them, in whichever
 * octave. What rings on has to be louder than each: under the bass that comes
 * nobody hears it, however far it stands over an overtone of that bass.
 */
export const sameNote = (tones: readonly PlacedTone[], { pitchClass }: PlacedTone): PlacedTone[] =>
  tones.filter((tone) => !tone.isStruck && tone.pitchClass === pitchClass)

/**
 * The chord before that rings on into the next: by how many dB a tone of it
 * stands over the new tone it rubs with, 0.2 s after the change. That is the
 * number that a mend is measured by.
 */
export function ringsOver(scene: Scene, meeting: Meeting): Meeting {
  const { one, other, from, to, on, since, half = 0 } = meeting
  if (one.isStruck || other.isStruck || half > NEXT) return meeting
  if (Math.max(one.note, other.note) >= OVER.under) return meeting
  for (const [old, fresh] of [
    [one, other],
    [other, one],
  ]) {
    for (let i = 1; i < scene.chords.length; i += 1) {
      const { from: change, has } = scene.chords[i]
      const before = scene.chords[i - 1].has
      const isLeft = old.begins < change - 0.2 * scene.beatFrom(change)
      if (!isLeft || !before.has(old.pitchClass) || has.has(old.pitchClass)) continue
      if (!has.has(fresh.pitchClass) || from - OVER.looks > change || change >= to) continue
      const at = Math.min(change + OVER.looks, scene.frames - 1)
      const looks = [-2, -1, 0, 1, 2].map((x) => at + x).filter((frame) => frame < scene.frames)
      const levelOf = (tone: PlacedTone): number =>
        middle(looks.map((frame) => tone.levelAt(frame)))
      let last = to - 1
      while (last > from && !on[last - since]) last -= 1
      const over = levelOf(old) - levelOf(fresh)
      const sounding = scene.tones.filter((tone) => tone.from <= at && at < tone.to)
      const isOver = sameNote(sounding, fresh).every(
        (tone) => levelOf(old) - levelOf(tone) >= OVER.db,
      )
      const isFault = isOver && over >= OVER.db && (last - change) * TONE_FRAME >= OVER.sec
      // It is told at the change, also where the new tone comes before that.
      const begins = Math.max(from, Math.min(change, to - 1))
      const told = { ...meeting, one: old, other: fresh, from: begins, over }
      return isFault ? { ...told, meant: undefined, because: 'chord before' } : told
    }
  }
  return meeting
}
