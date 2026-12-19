// A recording that somebody played, as the strokes that an instrument can be
// made of: which of them are one note by itself, long enough and in tune, and
// why the others are not. What the recording plays is read in ../playing. Here
// each of its notes is cut out where it is struck and measured by itself.

import { type PlanarAudio } from '../../core/render/encode'
import { noteFrequency } from '../../dsp/note-frequency'
import { type Levels, levelsOf } from '../hear/level'
import { pitchOf } from '../hear/pitch'
import { placesIn } from '../hear/places'
import { type Playing, playingOf } from '../playing'
import { mixOf } from '../playing/ground'
import { type HeardSound } from '../types'
import { goesOnBeside, isAnotherIn, isOctaveLow, shareOf } from './alone'
import { areIn, comesUp, LEAST_SEC, momentsOf, type Recorded, RINGING_SEC } from './begins'
import { bassAloneIn } from './bass-alone'
import { chosen } from './chosen'
import { type Rest, restIn, ROOM_DB } from './clear'
import { type DrumCount, drumsAlone, drumsCounted, type FoundDrum } from './drums-heard'
import { ANOTHER_NOTE, SURE } from './even'
import { heldIn, type HeldStroke } from './held-notes'
import { withoutHum } from './hum'
import { lineOf } from './one-line'
import { comesToIn, startsOffIn } from './starts'
import { stoppedIn } from './stopped'
import { farUnder, isBareIn, noiseIn, type Played, type Sign } from './strays'
import { letGoAfter, movedBy, overIn, type Stroke, strokeIn } from './stroke'
import { type Ending } from './struck'
import { type Strike, strikesIn } from './struck-again'
import { type Beat } from './sure-snare'
import { surelyPlayed, withoutRumble } from './surely-played'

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
  /** It slides into its note. */
  | 'slides'
  /** There are better ones of its key. */
  | 'more'
  /** It is no note that anybody played, but a hand, a step or the room. */
  | 'noise'

/** A stroke of a recording. */
export interface FoundStroke {
  readonly atSec: number
  readonly left?: LeftOut
  /** Of one that is left out for what was heard in it, the keys of the notes that are surely struck there. */
  readonly read?: readonly number[]
  /** What there is of one that is not left out: its key, and what was measured of it. */
  readonly kept?: KeptStroke
  /** Of one that is taken for a noise, the key that was read in it, what tells it, and its first and last frame. */
  readonly stray?: {
    readonly key: number
    readonly sign: Sign
    readonly from: number
    readonly to: number
  }
}

/** One that an instrument can be made of. */
export interface KeptStroke extends Played {
  readonly stroke: Stroke
  /** Whether others sound in it, such as the ones before it, and how loud they are. */
  readonly rung: boolean
  readonly rest: Rest
  /** How many cents it begins over its note, where that can be told. */
  readonly startsOff?: number
  /** Whether its note is struck again and again in it, too soon each time for a stroke of its own. */
  readonly isRolled?: true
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

/** A stroke is as long as this where it is cut before it is softer: it stops dead in a longer note, or nobody can tell from it how that goes on. */
const LEAST_CUT_SEC = 0.4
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
/** With something in it that is no further under it than this, in dB, a stroke is of no use. */
const USABLE_DB = -5
/** Another is struck with it where something is as loud as this in its first moment, and is no softer than the second after that. */
const [BESIDE_DB, GOES_ON_DB] = [-14, -18]
/** So many notes that were struck before one can still sound in it. */
const RINGING = 5
/** A note that moves by more than this from its first half to its second goes to another, in cents. */
const BENT = 35
/** Another one is looked for in it while it is within 15 dB of its loudest, as a power, at places so far apart, in seconds, and at so many of them. */
const STILL_LOUD = 10 ** -1.5
const PLACE_SEC = 0.14
const MOST_PLACES = 24

/**
 * The strokes of a recording. `heard` is what was heard of the whole of it before,
 * `ending` what is known of how its notes end, and `beat` what is known of a loop.
 */
export function strokesIn(
  { channels, sampleRate }: PlanarAudio,
  heard: HeardSound,
  ending: Ending = {},
  beat?: Beat,
): FoundStrokes {
  const bare = channels.map((channel) => withoutHum(channel, sampleRate))
  const mix = mixOf(bare)
  const heardAs = playingOf(bare, sampleRate, heard)
  const isDrums = heardAs.kind === 'strokes'
  const playing = (isDrums ? bassAloneIn(heardAs, mix, sampleRate) : undefined) ?? heardAs
  const { kind: plays, sure } = playing
  const drums = drumsAlone(playing, { mix, sampleRate }, beat)
  const its = { plays, sure, struck: drumsCounted(playing), drums }
  if (plays === 'strokes') return { ...its, strokes: [] }
  const recorded = { channels, bare, mix, sampleRate }
  const read = momentsOf(playing, heard, recorded)
  const line = ending.isHeld === true ? lineOf(playing) : undefined
  const held = line ? heldIn(line, read, recorded) : read
  const moments: readonly Cut[] = ending.isHeld === true ? held : strikesIn(read, recorded)
  /** A stroke up to the next one, or as a whole with those in it that strike its own note again. */
  const cut = (at: number, isWhole = false): FoundStroke => {
    const moment = moments[at]
    const after = moments
      .slice(at + 1)
      .filter(({ firstSec }) => !isWhole || firstSec === undefined)
      .find(({ isStruck, notes }) => isStruck || !areIn(notes, moment.notes))?.atSec
    const next = moment.endSec ?? after
    const before = moments
      .slice(0, at)
      .filter(({ isStruck, firstSec }) => isStruck && firstSec === undefined)
    const one = judged(moment, next, before.slice(-RINGING), recorded, ending)
    if (!one.left) return one
    const struck = surelyPlayed(recorded, moment, next ?? mix.length / sampleRate)
    return struck.length > 0 ? { ...one, read: struck } : one
  }
  const strokes = moments.flatMap(({ isStruck, firstSec }, i) => {
    if (!isStruck || firstSec !== undefined) return []
    const parts = [cut(i)]
    for (let at = i + 1; at < moments.length; at += 1) {
      if (moments[at].firstSec !== undefined) parts.push(cut(at))
      else if (moments[at].isStruck) break
    }
    if (parts.length === 1 || parts.some(({ left }) => left !== 'short')) return parts
    const { kept, ...whole } = cut(i, true)
    return [{ ...whole, ...(kept && { kept: { ...kept, isRolled: true as const } }) }]
  })
  const played = withoutRumble(withoutNoises(strokes, ending), recorded)
  return { ...its, strokes: chosen(played, sampleRate, ending) }
}

/** A moment that a stroke is cut at: of what is held it can say where that ends, and of what is struck that it strikes the same note again. */
type Cut = HeldStroke & Strike

// --- One stroke ---------------------------------------------------------------------------

/** Since when a note is struck again and again, each time too soon for the stroke before to be of use, in seconds. */
function rowFrom(note: number, atSec: number, before: readonly Strike[]): number | undefined {
  const last = before.at(-1)
  if (!last || atSec - last.atSec > LEAST_CUT_SEC) return undefined
  const isIt = last.notes.length === 1 && Math.abs(last.notes[0].note - note) < 0.5
  return isIt ? (rowFrom(note, last.atSec, before.slice(0, -1)) ?? last.atSec) : undefined
}

/** A stroke as it is by itself, with what is wrong with it. */
function judged(
  { atSec, notes, fromMiddle, firstSec }: Cut,
  next: number | undefined,
  before: readonly Strike[],
  recorded: Recorded,
  { isHeld = false }: Ending,
): FoundStroke {
  const { channels, bare, mix, sampleRate } = recorded
  const frames = mix.length
  const from = quietest(channels, Math.round((atSec - BEFORE_SEC) * sampleRate), sampleRate)
  const until =
    next === undefined ? frames : Math.min(frames, Math.round((next - APART_SEC) * sampleRate))
  const to = from + overIn(mix.subarray(from, until), sampleRate)
  if (to - from < LEAST_SEC * sampleRate) return { atSec, left: 'short' }
  const whole = strokeIn(channels, sampleRate, { from, to, bare })
  const stroke = isHeld ? fromItsPitchOn(whole, recorded) : whole
  const leastSec = stroke.ringsOn === false ? LEAST_CUT_SEC : LEAST_SEC
  if (stroke.to - stroke.from < leastSec * sampleRate) return { atSec, left: 'short' }
  const own = mix.subarray(stroke.from, stroke.to)
  const levels: Levels = levelsOf([own], own.length, sampleRate)
  const all = placesIn(own, sampleRate, levels, ALONE_FROM, TUNED_TO, TUNED_PLACES)
  const said = noteIn(stroke, notes)
  const isLow = said !== undefined && isOctaveLow(all, said.value)
  const note = isLow ? { value: said.value + 12, sure: said.sure } : said
  const ringing = before
    .filter((each) => atSec - each.atSec < RINGING_SEC)
    .flatMap((each) => each.notes.map(({ note: its }) => its))
  /** Whether a note of before is struck once more here, with another. */
  const isAgain = (its: number, other?: number): boolean =>
    comesUp(mix, sampleRate, its, atSec, other)
  /** Those of before that only ring on in a note. */
  const rangIn = (own: number): number[] =>
    ringing.filter((its) => Math.abs(its - own) > 0.5 && !isAgain(its, own))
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
  const part = { from: stroke.from, to: stroke.to, note: note.value }
  // What sounds from where its note was struck first is that note, whatever its tones are.
  const rowSec = firstSec ?? rowFrom(note.value, atSec, before)
  const began = rowSec && Math.round((rowSec - BEFORE_SEC) * sampleRate)
  const rest = restIn(mix, sampleRate, { ...part, began, levels }, rang)
  if (Math.max(share.before, rest.before) > USABLE_DB) return { atSec, left: 'rung' }
  // One far over it, or one that is over soon, can be there though it was not read.
  const isAnother = first.some((place) => isAnotherIn(place, note.value, rang))
  if (isAnother) return { atSec, left: 'several' }
  if (share.beside > BESIDE_DB) {
    if (others.length > 0) return { atSec, left: 'several' }
    // Of what nobody read as a note much is over at once: a finger, and the tones of the body.
    if (goesOnBeside(all, note.value, rang) > GOES_ON_DB) return { atSec, left: 'beside' }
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
  const stopSec = isHeld ? undefined : stoppedIn(levels, noteFrequency(note.value))
  const startsOff = startsOffIn(mix, sampleRate, part)
  return {
    atSec,
    kept: {
      ...{ key, isSure, isBare: isBareIn(all, note.value) },
      stroke: {
        ...(stopSec === undefined ? stroke : letGoAfter(stroke, channels, sampleRate, stopSec)),
        note: isSure ? note : { ...note, value: shareOf(all, note.value, rang).note },
        ...(next !== undefined && { fade: cut }),
        ...((fromMiddle === true || stroke !== whole) && { fromMiddle: true }),
      },
      ...{ rung: rest.all > ROOM_DB || comesBack, rest },
      ...(startsOff !== undefined && { startsOff }),
    },
  }
}

/** A note that is held without what comes before it is on its pitch: nothing is struck there that would be missed. */
function fromItsPitchOn(stroke: Stroke, { channels, bare, mix, sampleRate }: Recorded): Stroke {
  const { from, to, note } = stroke
  const sec = note ? comesToIn(mix, sampleRate, { from, to, note: note.value }) : 0
  if (sec === 0) return stroke
  const at = quietest(channels, from + Math.round(sec * sampleRate), sampleRate)
  return strokeIn(channels, sampleRate, { from: at, to, bare })
}

const strayAt = (
  atSec: number,
  { key, stroke: { from, to } }: { readonly key: number; readonly stroke: Stroke },
  sign: Sign,
): FoundStroke => ({ atSec, left: 'noise', stray: { key, sign, from, to } })

/** The strokes with those left out that lie so far under all others, and are so much softer, that nobody played them. */
function withoutNoises(
  strokes: readonly FoundStroke[],
  { isHeld }: Ending,
): readonly FoundStroke[] {
  const kept = strokes.flatMap((one) => one.kept ?? [])
  const signs = farUnder(kept, isHeld)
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
