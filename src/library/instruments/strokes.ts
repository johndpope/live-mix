// A recording that somebody played, as the strokes that an instrument can be
// made of: which of them are one note by itself, long enough and in tune, and
// why the others are not. What the recording plays is read in ../playing. Here
// each of its notes is cut out where it is struck and measured by itself.

import { type PlanarAudio } from '../../core/render/encode'
import { type Levels, levelsOf } from '../hear/level'
import { pitchOf } from '../hear/pitch'
import { placesIn } from '../hear/places'
import { type Playing, playingOf } from '../playing'
import { mixOf } from '../playing/ground'
import { type HeardSound } from '../types'
import { goesOnBeside, isAnotherIn, shareOf } from './alone'
import {
  areIn,
  comesUp,
  LEAST_SEC,
  type Moment,
  momentsOf,
  type Recorded,
  RINGING_SEC,
} from './begins'
import { type DrumCount, drumsAlone, drumsCounted, type FoundDrum } from './drums-heard'
import { ANOTHER_NOTE, SURE } from './even'
import { withoutHum } from './hum'
import { farUnder, isBareIn, noiseIn, type Played, type Sign } from './strays'
import { movedBy, overIn, type Stroke, strokeIn } from './stroke'

/** Why a stroke is left out of an instrument. */
export type LeftOut =
  /** The next one comes too soon: for a note, to tell how it rings on from there, or for what others of its key are heard for. */
  | 'short'
  /** Several notes are struck at once. */
  | 'several'
  /** One note was read, and something else goes on beside it as loud as another one would. */
  | 'beside'
  /** The ones before it are nearly as loud in it. */
  | 'rung'
  /** Nobody can tell its note. */
  | 'unsure'
  /** Its note goes to another. */
  | 'bent'
  /** There are better ones of its key. */
  | 'more'
  /** It is no note that anybody played, but a hand, a step or the room. */
  | 'noise'

/** A stroke of a recording. */
export interface FoundStroke {
  readonly atSec: number
  readonly left?: LeftOut
  /** What there is of one that is not left out: its key, what was measured of it, and whether the ones before it still sound in it. */
  readonly kept?: Played & { readonly stroke: Stroke; readonly rung: boolean }
  /** Of one that is taken for a noise, the key that was read in it, what tells it, and its first and last frame. */
  readonly stray?: {
    readonly key: number
    readonly sign: Sign
    readonly from: number
    readonly to: number
  }
}

export interface FoundStrokes {
  /** What the recording plays: single notes, several at once, drums, or nothing that is struck. */
  readonly plays: Playing['kind']
  /** How sure that is, 0 to 1. */
  readonly sure: number
  /** Its strokes in their order. Of drums, none. */
  readonly strokes: readonly FoundStroke[]
  /** The drums that are heard in it, also over notes, and the best one of each that is struck by itself. */
  readonly struck: readonly DrumCount[]
  readonly drums: readonly FoundDrum[]
}

/** The most strokes of one key that are taken: they are played in turn. */
const TAKES = 4
/** A stroke is as long as this where it is cut before it is softer: it stops dead in a longer note, or nobody can tell from it how that goes on. */
const LEAST_CUT_SEC = 0.4
/** One that lasts longer than this is no better for it. */
const LONG_SEC = 2
/** What comes in turn lasts for this share of the longest at least: every other note would stop short. */
const EVEN = 0.6
/** A stroke begins so long before the steepest of its rise, and ends so long before the next one, in seconds. */
const BEFORE_SEC = 0.004
const APART_SEC = 0.007
/** An end that was cut is faded over so many seconds. */
const FADE_SEC = 0.02
/** A knock can have a tone. It is 30 dB down before so many seconds are over. */
const RINGS_SEC = 0.6
/** Where of a stroke it is told whether it is alone, in seconds, and at how many places. */
const [ALONE_FROM, ALONE_TO, ALONE_PLACES] = [0.02, 0.45, 2]
/** How far on it is tuned by its own partials where its note is not sure by itself, and at how many places. */
const [TUNED_TO, TUNED_PLACES] = [1.1, 8]
/** A stroke is alone where all else in it is so far under it, in dB, and can still be used where nothing better is there. */
const ALONE_DB = -18
const USABLE_DB = -5
/** Another is struck with it where something is as loud as this in its first moment, and does not leave it alone after that. */
const BESIDE_DB = -14
/** So many notes that were struck before one can still sound in it. */
const RINGING = 5
/** A note that moves by more than this from its first half to its second goes to another, in cents. */
const BENT = 35
/** Another one is looked for in it while it is within 15 dB of its loudest, as a power, at places so far apart, in seconds, and at so many of them. */
const STILL_LOUD = 10 ** -1.5
const PLACE_SEC = 0.14
const MOST_PLACES = 24

/** The strokes of a recording. `heard` is what was heard of the whole of it before. */
export function strokesIn({ channels, sampleRate }: PlanarAudio, heard: HeardSound): FoundStrokes {
  const bare = channels.map((channel) => withoutHum(channel, sampleRate))
  const playing = playingOf(bare, sampleRate, heard)
  const { kind: plays, sure } = playing
  const its = { plays, sure, struck: drumsCounted(playing), drums: drumsAlone(playing) }
  if (plays === 'strokes') return { ...its, strokes: [] }
  const recorded = { channels, bare, mix: mixOf(bare), sampleRate }
  const moments = momentsOf(playing, heard, recorded)
  const strokes = moments.flatMap((moment, i) => {
    if (!moment.isStruck) return []
    const next = moments
      .slice(i + 1)
      .find(({ isStruck, notes }) => isStruck || !areIn(notes, moment.notes))?.atSec
    const before = moments.slice(0, i).filter(({ isStruck }) => isStruck)
    return [judged(moment, next, before.slice(-RINGING), recorded)]
  })
  return { ...its, strokes: chosen(withoutNoises(strokes), sampleRate) }
}

// --- One stroke ---------------------------------------------------------------------------

/** A stroke as it is by itself, with what is wrong with it. */
function judged(
  { atSec, notes }: Moment,
  next: number | undefined,
  before: readonly Moment[],
  { channels, bare, mix, sampleRate }: Recorded,
): FoundStroke {
  const frames = mix.length
  const from = quietest(channels, Math.round((atSec - BEFORE_SEC) * sampleRate), sampleRate)
  const until =
    next === undefined ? frames : Math.min(frames, Math.round((next - APART_SEC) * sampleRate))
  const to = from + overIn(mix.subarray(from, until), sampleRate)
  if (to - from < LEAST_SEC * sampleRate) return { atSec, left: 'short' }
  const stroke = strokeIn(channels, sampleRate, { from, to, bare })
  if (stroke.ringsOn === false && to - from < LEAST_CUT_SEC * sampleRate) {
    return { atSec, left: 'short' }
  }
  const note = noteIn(stroke, notes)
  const ringing = before
    .filter((each) => atSec - each.atSec < RINGING_SEC)
    .flatMap((each) => each.notes.map(({ note: its }) => its))
  /** Whether a note of before is struck once more here, with another. */
  const isAgain = (its: number, other?: number): boolean =>
    comesUp(mix, sampleRate, its, atSec, other)
  /** Those of before that only ring on in a note. */
  const rangIn = (own: number): number[] =>
    ringing.filter((its) => Math.abs(its - own) > 0.5 && !isAgain(its, own))
  const own = mix.subarray(stroke.from, stroke.to)
  const levels: Levels = levelsOf([own], own.length, sampleRate)
  const all = placesIn(own, sampleRate, levels, ALONE_FROM, TUNED_TO, TUNED_PLACES)
  if (note === undefined && notes.length > 1) return { atSec, left: 'several' }
  const read = notes.at(0)
  const { value = NaN, sure = 0 } = stroke.note ?? {}
  const isBefore = sure >= SURE && ringing.some((its) => Math.abs(its - value) < 0.5)
  // What was read here was struck here. Where nothing was, one of before can still ring.
  const isTold = note !== undefined && read !== undefined
  if (!isTold && isBefore && !isAgain(value, read?.note)) return { atSec, left: 'rung' }
  if (note === undefined) {
    if (!read) return { atSec, left: 'unsure' }
    if (isBefore) return { atSec, left: 'several' }
    // What goes on beside a note can be why nobody can tell it.
    const isBeside = goesOnBeside(all, read.note, rangIn(read.note)) > BESIDE_DB
    return { atSec, left: isBeside ? 'beside' : 'unsure' }
  }
  const rang = rangIn(note.value)
  const first = placesIn(own, sampleRate, levels, ALONE_FROM, ALONE_TO, ALONE_PLACES)
  const others = notes.map((each) => each.note).filter((its) => Math.abs(its - note.value) > 0.5)
  const share = shareOf(first, note.value, rang, others)
  if (share.before > USABLE_DB) return { atSec, left: 'rung' }
  // One far over it, or one that is over soon, can be there though it was not read.
  const isAnother = first.some((place) => isAnotherIn(place, note.value, rang))
  if (isAnother) return { atSec, left: 'several' }
  if (share.beside > BESIDE_DB) {
    if (others.length > 0) return { atSec, left: 'several' }
    // Of what nobody read as a note much is over at once: a finger, and the tones of the body.
    if (goesOnBeside(all, note.value, rang) > ALONE_DB) return { atSec, left: 'beside' }
  }
  // One that was struck before can come up again from under it, and is told as one that still sounds.
  const other = otherIn(own, sampleRate, levels, note.value)
  const comesBack = rang.some((its) => Math.abs(its - (other ?? NaN)) < 0.5)
  if (Math.abs(stroke.bends) > BENT || (other !== undefined && !comesBack)) {
    return { atSec, left: 'bent' }
  }
  const key = Math.round(note.value)
  const sign = noiseIn(all, note.value)
  if (sign) return strayAt(atSec, { key, stroke }, sign)
  const isSure = (stroke.note?.sure ?? 0) >= SURE
  const cut = Math.round(FADE_SEC * sampleRate)
  return {
    atSec,
    kept: {
      ...{ key, isSure, isBare: isBareIn(all, note.value) },
      stroke: {
        ...stroke,
        note: isSure ? stroke.note : { ...note, value: shareOf(all, note.value, rang).note },
        ...(next !== undefined && { fade: cut }),
      },
      rung: share.before > ALONE_DB || comesBack,
    },
  }
}

const strayAt = (
  atSec: number,
  { key, stroke: { from, to } }: { readonly key: number; readonly stroke: Stroke },
  sign: Sign,
): FoundStroke => ({ atSec, left: 'noise', stray: { key, sign, from, to } })

/** The strokes with those left out that lie so far under all others, and are so much softer, that nobody played them. */
function withoutNoises(strokes: readonly FoundStroke[]): readonly FoundStroke[] {
  const signs = farUnder(strokes.flatMap(({ kept }) => (kept ? [kept] : [])))
  return strokes.map((one) => {
    const sign = one.kept && signs.get(one.kept)
    return one.kept && sign ? strayAt(one.atSec, one.kept, sign) : one
  })
}

/**
 * The note that is heard in a stroke after its own, where there is one: it was
 * sung or bowed on to that, or struck so softly that nobody heard it begin.
 */
function otherIn(
  own: Float32Array,
  sampleRate: number,
  levels: Levels,
  note: number,
): number | undefined {
  let last = levels.smooth.length
  while (last > 0 && levels.smooth[last - 1] < STILL_LOUD * levels.loudest) last -= 1
  const until = last * levels.stepSec
  const most = Math.min(MOST_PLACES, 1 + Math.round(until / PLACE_SEC))
  const places = placesIn(own, sampleRate, levels, 0, until, most)
  // One place alone can hold the end of the one and the beginning of the other.
  const heard = places.slice(1).map((place, i) => pitchOf([places[i], place], sampleRate))
  return heard.find(
    (each) => each && each.sure >= SURE && Math.abs(movedBy(each.value - note)) > ANOTHER_NOTE,
  )?.value
}

/**
 * The note of a stroke: as it is heard by itself where that is one of those that
 * were read, or else the only one that was. Where none was read among the others
 * it is the one that is heard by itself, if that rings for longer than a knock
 * does. Undefined where the two do not agree, and where nobody can tell which of
 * several it is.
 */
function noteIn(
  { note, ringsSec }: Stroke,
  read: readonly { readonly note: number; readonly sure: number }[],
): { readonly value: number; readonly sure: number } | undefined {
  if (note && note.sure >= SURE) {
    const isRead = read.some((each) => Math.abs(each.note - note.value) < 0.5)
    return isRead || (read.length === 0 && ringsSec >= RINGS_SEC) ? note : undefined
  }
  const [only, ...others] = read
  if (read.length === 0 || others.length > 0 || only.sure < SURE) return undefined
  return { value: only.note, sure: only.sure }
}

/** The softest frame of the few milliseconds before one, so that the wave does not begin with a step. */
function quietest(channels: readonly Float32Array[], at: number, sampleRate: number): number {
  const powerAt = (i: number): number =>
    channels.reduce((sum, channel) => sum + channel[i] * channel[i], 0)
  let best = Math.max(0, at)
  for (let i = best; i > Math.max(0, at - BEFORE_SEC * sampleRate); i -= 1) {
    if (powerAt(i) < powerAt(best)) best = i
  }
  return best
}

// --- Which ones ---------------------------------------------------------------------------

/**
 * The strokes with the best of each key kept. Those that are alone come first,
 * and of them those that do not stop dead: one that was let go is over by itself.
 * Only where a key has none, one that others ring in is better than nothing.
 */
function chosen(strokes: readonly FoundStroke[], sampleRate: number): readonly FoundStroke[] {
  const off = outOfTune(strokes)
  const keys = new Map<number, FoundStroke[]>()
  for (const { atSec, kept } of strokes) {
    if (!kept) continue
    const key = Math.round((kept.stroke.note?.value ?? kept.key) - off)
    keys.set(key, [...(keys.get(key) ?? []), { atSec, kept: { ...kept, key } }])
  }
  const sorted = new Map<number, FoundStroke>()
  const ends = ({ kept }: FoundStroke): boolean =>
    kept?.stroke.ringsOn !== false || kept.stroke.letGo !== undefined
  for (const those of keys.values()) {
    const alone = those.filter(({ kept }) => kept?.rung === false)
    const clean = alone.length > 0 ? alone : those
    const worth = (one: FoundStroke): number =>
      clean.some(ends) && !ends(one) ? 0 : Math.min(LONG_SEC, rings(one, sampleRate))
    const best = clean.sort((a, b) => worth(b) - worth(a))
    best.forEach((one, i) => {
      const { atSec } = one
      if (worth(one) < EVEN * worth(best[0])) sorted.set(atSec, { atSec, left: 'short' })
      else sorted.set(atSec, i < TAKES ? one : { atSec, left: 'more' })
    })
  }
  return strokes.map((one) =>
    one.kept ? (sorted.get(one.atSec) ?? { atSec: one.atSec, left: 'rung' }) : one,
  )
}

/** How long a stroke rings, in seconds. What is heard after it was let go is none of it. */
function rings({ kept }: FoundStroke, sampleRate: number): number {
  const { from = 0, letGo, ringsSec = 0 } = kept?.stroke ?? {}
  return letGo ? Math.min(ringsSec, (letGo.at - from) / sampleRate) : ringsSec
}

/**
 * How far all of it is out of tune, in half steps, from -0.5 to 0.5: an
 * instrument that is a quarter tone flat has its notes half way between two
 * keys, and each of them is to go the same way.
 */
function outOfTune(strokes: readonly FoundStroke[]): number {
  let [x, y] = [0, 0]
  for (const { kept } of strokes) {
    const turn = 2 * Math.PI * (kept?.stroke.note?.value ?? NaN)
    if (Number.isNaN(turn)) continue
    x += Math.cos(turn)
    y += Math.sin(turn)
  }
  return Math.atan2(y, x) / (2 * Math.PI)
}
