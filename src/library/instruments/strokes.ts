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
import { ANOTHER_NOTE, SURE } from './even'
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

/** A stroke of a recording. */
export interface FoundStroke {
  readonly atSec: number
  readonly left?: LeftOut
  /** What there is of one that is not left out: its key, what was measured of it, and whether the ones before it still sound in it. */
  readonly kept?: { readonly key: number; readonly stroke: Stroke; readonly rung: boolean }
}

/** A drum that is struck by itself: from right before that until it is over, in hundredths of a second, as a call has them. */
export interface FoundDrum {
  readonly drum: string
  readonly fromSec: number
  readonly toSec: number
}

export interface FoundStrokes {
  /** What the recording plays: single notes, several at once, drums, or nothing that is struck. */
  readonly plays: Playing['kind']
  /** Its strokes in their order. Of drums, none. */
  readonly strokes: readonly FoundStroke[]
  /** Of drums, the best one of each kind. */
  readonly drums: readonly FoundDrum[]
}

/** The most strokes of one key that are taken: they are played in turn. */
const TAKES = 4
/** A stroke is as long as this, in seconds. */
const LEAST_SEC = 0.22
/** And as long as this where it is cut before it is softer: it stops dead in a longer note, or nobody can tell from it how that goes on. */
const LEAST_CUT_SEC = 0.4
/** One that lasts longer than this is no better for it. */
const LONG_SEC = 2
/** What comes in turn lasts for this share of the longest at least: every other note would stop short. */
const EVEN = 0.6
/** Notes that begin this close together are struck at once, in seconds. */
const AT_ONCE_SEC = 0.045
/** A stroke begins so long before the steepest of its rise, and ends so long before the next one, in seconds. */
const BEFORE_SEC = 0.004
const APART_SEC = 0.007
/** The rise is looked for this far around where the note was read. */
const AROUND_SEC = 0.06
/** It has to be as steep as this, as a logarithm of the level over 6 ms, or the place is taken as it was read. */
const STEEP = 0.5
/** And it is louder by as much over this many of those steps after it than before, each a thousandth of a second. */
const WAVES = 20
/** How long a note is looked at before a moment and after it, how far from it, and at how many of its partials. In seconds. */
const TONE_SEC = 0.08
const AFTER_SEC = 0.015
const TONE_PARTIALS = 4
/** One that is struck then is louder by this at least, as a power: 3 dB. */
const COMES_UP = 2
/** One that is struck again is no softer than this beside how loud it was before, as a power: 20 dB. */
const STRUCK_AGAIN = 1e-2
/** An end that was cut is faded over so many seconds. */
const FADE_SEC = 0.02
/** Where of a stroke it is told whether it is alone, in seconds, and at how many places. */
const [ALONE_FROM, ALONE_TO, ALONE_PLACES] = [0.02, 0.45, 2]
/** How far on it is tuned by its own partials where its note is not sure by itself, and at how many places. */
const [TUNED_TO, TUNED_PLACES] = [1.1, 8]
/** A stroke is alone where all else in it is so far under it, in dB, and can still be used where nothing better is there. */
const ALONE_DB = -18
const USABLE_DB = -5
/** Another is struck with it where something is as loud as this in its first moment, and does not leave it alone after that. */
const BESIDE_DB = -14
/** Notes that were struck so many seconds ago, and so many of them, can still sound. */
const RINGING_SEC = 4
const RINGING = 5
/** A note that moves by more than this from its first half to its second goes to another, in cents. */
const BENT = 35
/** Another one is looked for in it while it is within 15 dB of its loudest, as a power, at places so far apart, in seconds, and at so many of them. */
const STILL_LOUD = 10 ** -1.5
const PLACE_SEC = 0.14
const MOST_PLACES = 24
/** A drum is heard for as long as this, in seconds, and is no better where it rings on past this. */
const [LEAST_DRUM_SEC, LONG_DRUM_SEC] = [0.05, 0.3]

/** The strokes of a recording. `heard` is what was heard of the whole of it before. */
export function strokesIn({ channels, sampleRate }: PlanarAudio, heard: HeardSound): FoundStrokes {
  const playing = playingOf(channels, sampleRate, heard)
  if (playing.kind === 'strokes') {
    return { plays: playing.kind, strokes: [], drums: drumsAlone(playing) }
  }
  const mix = mixOf(channels)
  const recorded = { channels, mix, sampleRate }
  const moments = momentsOf(playing, heard, recorded)
  const strokes = moments.flatMap((moment, i) => {
    if (!moment.isStruck) return []
    const next = moments
      .slice(i + 1)
      .find(({ isStruck, notes }) => isStruck || !areIn(notes, moment.notes))?.atSec
    const before = moments.slice(0, i).filter(({ isStruck }) => isStruck)
    return [judged(moment, next, before.slice(-RINGING), recorded)]
  })
  return { plays: playing.kind, strokes: chosen(strokes, sampleRate), drums: [] }
}

/** A moment at which notes were read. */
interface Moment {
  readonly atSec: number
  readonly notes: readonly { readonly note: number; readonly sure: number }[]
  /** Whether anything is struck there. One that rings on is read a second time where those over it are over. */
  readonly isStruck: boolean
}

/** Whether nothing is read but what was read before. */
const areIn = (notes: Moment['notes'], before: Moment['notes']): boolean =>
  notes.every(({ note }) => before.some((its) => Math.abs(its.note - note) < 0.5))

interface Recorded extends PlanarAudio {
  readonly mix: Float32Array
}

/** When something is struck: where notes begin, and also where a stroke was heard and no note was read. */
function momentsOf(
  { notes }: Playing,
  { onsetsSec }: HeardSound,
  { channels, mix, sampleRate }: Recorded,
): readonly Moment[] {
  const read: { atSec: number; notes: Moment['notes'][number][] }[] = []
  for (const { atSec, note, sure } of [...notes].sort((a, b) => a.atSec - b.atSec)) {
    const last = read.at(-1)
    if (last && atSec - last.atSec < AT_ONCE_SEC) last.notes.push({ note, sure })
    else read.push({ atSec, notes: [{ note, sure }] })
  }
  const highs = highsOf(channels, sampleRate)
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
    const loudAt = (sec: number): number =>
      tonesFrom(mix, sampleRate, partialsOf(one.note), sec + AFTER_SEC)
    return highs.comeUpNear(fromSec, atSec) && loudAt(atSec) > STRUCK_AGAIN * loudAt(last.atSec)
  }
  const found: Moment[] = []
  read.forEach(({ atSec, notes: its }, i) => {
    const between = i > 0 ? (read[i - 1].atSec + atSec) / 2 : 0
    const fromSec = Math.max(between, atSec - AROUND_SEC)
    const rises = highs.riseNear(fromSec, atSec)
    // There is nothing before a stroke that the recording begins with, which it could be louder than.
    const isAtStart = i === 0 && rises === undefined && atSec < AROUND_SEC
    const before = found.filter((each) => each.isStruck && atSec - each.atSec < RINGING_SEC)
    const isStruck =
      isAtStart ||
      rises !== undefined ||
      its.some((one) => isStruckIn(before, one, [fromSec, atSec]))
    found.push({ atSec: isAtStart ? 0 : (rises ?? atSec), notes: its, isStruck })
  })
  // A stroke can be heard a second time a moment after it was struck, and that is none of its own.
  const others = onsetsSec.filter((sec) =>
    found.every(
      ({ atSec, isStruck }) => !isStruck || sec < atSec - AROUND_SEC || sec > atSec + LEAST_SEC,
    ),
  )
  return [...found, ...others.map((atSec) => ({ atSec, notes: [], isStruck: true }))].sort(
    (a, b) => a.atSec - b.atSec,
  )
}

/**
 * Whether a note is louder after a moment than it was before: one that is as
 * loud was struck some other time. What is struck with it can have partials
 * where it has its own, and those say nothing of it while it has others.
 */
function comesUp(
  mix: Float32Array,
  sampleRate: number,
  note: number,
  atSec: number,
  other?: number,
): boolean {
  const all = partialsOf(note)
  const alone = all.filter((hz) => other === undefined || !isPartialOf(hz, hertz(other)))
  const partials = alone.length > 0 ? alone : all
  const loudFrom = (sec: number): number => tonesFrom(mix, sampleRate, partials, atSec + sec)
  return loudFrom(AFTER_SEC) > COMES_UP * loudFrom(-AFTER_SEC - TONE_SEC)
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

/** The highs of a sound, which come up first where something begins. */
interface Highs {
  /** Where they come up the steepest near a place, in seconds. Undefined where they do not come up at once. */
  readonly riseNear: (fromSec: number, atSec: number) => number | undefined
  /** Whether they come up near it at all, as they do less steeply under a soft stroke. */
  readonly comeUpNear: (fromSec: number, atSec: number) => boolean
}

/**
 * How the highs of a sound come up. The waves of a low note go up and down as
 * steeply as a stroke does, but they are no louder for it.
 */
function highsOf(channels: readonly Float32Array[], sampleRate: number): Highs {
  const size = Math.max(1, Math.round(sampleRate / 1000))
  const steps = Math.floor(channels[0].length / size)
  const stepSec = size / sampleRate
  /** How loud the highs are over a few steps, as a logarithm. */
  const highsOver = (first: number, count: number): number => {
    let sum = 0
    const from = Math.max(1, first * size)
    const to = Math.min(channels[0].length, (first + count) * size)
    for (const channel of channels) {
      for (let i = from; i < to; i += 1) sum += (channel[i] - channel[i - 1]) ** 2
    }
    return 0.5 * Math.log(sum / (count * size) + 1e-12)
  }
  const highs = (step: number): number => highsOver(step - 1, 3)
  const isLouderFrom = (step: number): boolean =>
    highsOver(step, WAVES) - highsOver(step - WAVES, WAVES) > STEEP
  const [half, whole] = [3, 6]
  const firstOf = (fromSec: number): number => Math.max(0, Math.round(fromSec / stepSec))
  const lastOf = (atSec: number): number =>
    Math.min(steps - whole - 1, Math.round((atSec + AROUND_SEC) / stepSec))
  return {
    riseNear: (fromSec, atSec) => {
      let steepest = STEEP
      let where: number | undefined
      for (let step = firstOf(fromSec); step <= lastOf(atSec); step += 1) {
        const rise = highs(step + whole) - highs(step)
        if (rise > steepest) [steepest, where] = [rise, step + half]
      }
      return where !== undefined && isLouderFrom(where) ? where * stepSec : undefined
    },
    comeUpNear: (fromSec, atSec) => {
      for (let step = firstOf(fromSec); step <= lastOf(atSec); step += 1) {
        if (isLouderFrom(step)) return true
      }
      return false
    },
  }
}

// --- One stroke ---------------------------------------------------------------------------

/** A stroke as it is by itself, with what is wrong with it. */
function judged(
  { atSec, notes }: Moment,
  next: number | undefined,
  before: readonly Moment[],
  { channels, mix, sampleRate }: Recorded,
): FoundStroke {
  const frames = mix.length
  const from = quietest(channels, Math.round((atSec - BEFORE_SEC) * sampleRate), sampleRate)
  const until =
    next === undefined ? frames : Math.min(frames, Math.round((next - APART_SEC) * sampleRate))
  const to = from + overIn(mix.subarray(from, until), sampleRate)
  if (to - from < LEAST_SEC * sampleRate) return { atSec, left: 'short' }
  const stroke = strokeIn(channels, sampleRate, { from, to })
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
  if (note === undefined) {
    if (notes.length > 1) return { atSec, left: 'several' }
    const [read] = notes
    const { value = NaN, sure = 0 } = stroke.note ?? {}
    const isBefore = sure >= SURE && ringing.some((its) => Math.abs(its - value) < 0.5)
    if (isBefore && !isAgain(value, read?.note)) return { atSec, left: 'rung' }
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
  const isBefore = rang.some((its) => Math.abs(its - (other ?? NaN)) < 0.5)
  if (Math.abs(stroke.bends) > BENT || (other !== undefined && !isBefore)) {
    return { atSec, left: 'bent' }
  }
  const isSure = (stroke.note?.sure ?? 0) >= SURE
  const cut = Math.round(FADE_SEC * sampleRate)
  return {
    atSec,
    kept: {
      key: Math.round(note.value),
      stroke: {
        ...stroke,
        note: isSure ? stroke.note : { ...note, value: shareOf(all, note.value, rang).note },
        ...(next !== undefined && { fade: cut }),
      },
      rung: share.before > ALONE_DB || isBefore,
    },
  }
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
 * were read, or else the only one that was. Undefined where the two do not
 * agree, and where nobody can tell which of several it is.
 */
function noteIn(
  { note }: Stroke,
  read: readonly { readonly note: number; readonly sure: number }[],
): { readonly value: number; readonly sure: number } | undefined {
  if (note && note.sure >= SURE) {
    return read.some((each) => Math.abs(each.note - note.value) < 0.5) ? note : undefined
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

/** Of each drum that is struck by itself, the stroke that is told the surest, and of several the one that rings the longest. */
function drumsAlone({ strokes }: Playing): readonly FoundDrum[] {
  const best = new Map<string, { readonly worth: number; readonly found: FoundDrum }>()
  const hundredths = (sec: number): number => Math.max(0, Math.floor(100 * sec) / 100)
  for (const { atSec, endSec, drums, sure } of strokes) {
    const [drum, ...others] = drums
    const rings = Math.min(LONG_DRUM_SEC, endSec - atSec)
    // How sure it is comes first: how long it rings is less than one of a hundred.
    const worth = Math.round(100 * sure) + rings
    if (others.length > 0 || rings < LEAST_DRUM_SEC) continue
    if (worth <= (best.get(drum)?.worth ?? 0)) continue
    const [fromSec, toSec] = [hundredths(atSec - BEFORE_SEC), hundredths(endSec)]
    best.set(drum, { worth, found: { drum, fromSec, toSec } })
  }
  return [...best.values()].map(({ found }) => found)
}
