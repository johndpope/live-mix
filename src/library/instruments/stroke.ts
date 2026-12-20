// One stroke of a recording, or one note, as it is measured before it goes into
// an instrument: where it begins, how loud it is, what its note is over the time
// that the ear takes it from, how long it rings, and what is wrong with it.
// Nothing is changed here. ./even.ts works out from this what each one needs.

import { Biquad, kWeightingCoefficients } from '../../core/analysis/loudness'
import { atRest, type Levels, levelsOf, loudestPower, type Shape, shapeOf } from '../hear/level'
import { pitchOf } from '../hear/pitch'
import { type Place, placesIn } from '../hear/places'
import { mixOf } from '../playing/ground'
import { stopOf } from '../ringing/stop'
import { type Heard } from '../types'
import { shareOf } from './alone'
import { ANOTHER_NOTE, SURE } from './even'
import { withoutHum } from './hum'
import { goneIn, letGoIn } from './let-go'
import { lowNoteIn } from './low-note'
import { byItsLines, bySaid } from './own-lines'
import { type Treatment, treated } from './treated'

/** A note that was heard in a stroke. */
export interface HeardNote extends Heard<number> {
  /** The note of its loudest line, where its lines leave open which of the two it is. Another recording of its key can tell. */
  readonly line?: number
}

/** What was measured of a stroke. Its frames count from the first of the recording it is in. */
export interface Stroke extends Treatment {
  /** Whether there is nothing in it. All else says nothing then. */
  readonly silent: boolean
  /** The first frame of it, and one past its last. */
  readonly from: number
  readonly to: number
  /** How loud it is as the ear has it, over the loudest 0.4 s that begin in its first second, in dB. */
  readonly db: number
  /** The same where another stroke ends it `SOON_SEC` after it was struck, as a closed hat ends an open one. */
  readonly soonDb: number
  /** How loud it is at its loudest, in dB: what the player goes by when it brings a soft stroke up to a hard one. */
  readonly loudestDb: number
  /** Its note over its first second, with its fraction. */
  readonly note: HeardNote | null
  /** The note that it is said to be, as far off as its own partials have it. Left out where they do not bear it out. */
  readonly asSaid?: number
  /** How many cents its second half lies over its first. */
  readonly bends: number
  /** Seconds until it is 30 dB down, or over. */
  readonly ringsSec: number
  /**
   * Set where it was cut while it still sounds: whether it is so much softer by
   * then that it rings on from there when it is played, whatever it is. One that
   * is not stops dead in every note that is longer, unless it is only `held`.
   */
  readonly ringsOn?: boolean
  /** Whether it begins in the middle of a note that somebody held, such as where a bow turned. */
  readonly fromMiddle?: boolean
  /** Whether it can have been held until it was cut, as far as anybody hears. Where it is known to be struck, it was not, and rings on all the same. */
  readonly held?: boolean
  /**
   * Set where it was let go while it rang: the last frame at which it is at its
   * level still, the first at which nothing is left of it but the room, and what
   * `ringsOn` would be of one that was cut where it was let go.
   */
  readonly letGo?: { readonly at: number; readonly goneAt: number; readonly ringsOn: boolean }
  /** What its samples come to rest at, where that is so far from zero that it ends with a step. */
  readonly restsAt?: number
  /** How much louder its right side is than its left as it is played, in dB, and no further than `MOST_LEAN` either way. Left out where it has one channel. */
  readonly lean?: number
}

/** A part of a recording, in frames. All of it, where nothing is said. */
export interface Part {
  readonly from?: number
  readonly to?: number
  /** The note that it is said to be, as a key. It can be meant in another octave. */
  readonly said?: number
  /** The whole recording without the hum of its room, where somebody took that out before. */
  readonly bare?: readonly Float32Array[]
}

/** A side that is so far under the other has as good as nothing on it, in dB. */
export const MOST_LEAN = 40

/** What is ended soon after it was struck is ended after so many seconds: a sixteenth later at 100 beats in a minute. */
export const SOON_SEC = 0.15

/** Under this there is nothing to hear, as a power: 90 dB under full scale. */
const SILENT = 1e-9
/** What comes before a stroke begins is kept for so long, in seconds. */
const BEFORE_SEC = 0.002
/** One that begins within this many seconds of its recording needs no other start. */
const AT_ONCE_SEC = 0.005
/** Its climb is followed back for as long as it was half as loud a few steps of its levels before. */
const CLIMB_STEPS = 4
const CLIMBS = 0.5
/** What lies before its climb is heard as the beginning of it from 30 dB under its loudest on, as a power. */
const HEARD = 1e-3
/** How much of a stroke the ear takes its note from, and at how many places it is looked at. */
const NOTE_SEC = 1.1
const NOTE_PLACES = 8
/** One that lies far down is looked at over so many seconds. */
const LOW_SEC = 2.2
/** It is the note that it is said to be where all that is none of that is so far under it, in dB. */
const ALL_ELSE_DB = -10
/** A low string can be further off its key than its partials are looked for. So they are looked for beside that as well, in half steps. */
const FAR_OFF = 0.35
/** It has rung out when it is 30 dB down, as a power. */
const RUNG_OUT = 1e-3
/** What is 10 dB louder after that is another, over so many seconds: strings that are not wholly in tune come up in less. */
const [AGAIN, BEATS_SEC] = [10, 0.25]
/** An end still sounds that is no further than 50 dB under the loudest, as a power. */
const STILL_SOUNDS = 1e-5
/** It was faded already where its last two steps are 9 dB under the twelve before them. */
const [LAST_STEPS, STEPS_BEFORE] = [2, 12]
const FADED = 10 ** -0.9
/** A step at the end is heard from 40 dB under the loudest on, as a power. It is as high as the last frames are. */
const STEP = 1e-4
const LAST_FRAMES = 3
/** Over how long such an end is faded, in seconds, and the most of a short stroke that this takes. */
const FADE_SEC = 0.02
const FADE_SHARE = 1 / 8

/** Measures a stroke. The samples it is given stay as they are. */
export function strokeIn(
  channels: readonly Float32Array[],
  sampleRate: number,
  { from = 0, to = channels[0]?.length ?? 0, said, bare }: Part = {},
): Stroke {
  const recorded = channels.map((channel) => channel.subarray(from, to))
  const own = recorded.map((channel) => atRest(channel, sampleRate))
  const frames = own[0]?.length ?? 0
  const levels = levelsOf(own, frames, sampleRate)
  if (!(levels.loudest > SILENT)) return { ...NOTHING, from, to }
  const shape = shapeOf(levels, frames / sampleRate)
  const begins = beginOf(levels, shape)
  const first = begins < AT_ONCE_SEC ? 0 : Math.round((begins - BEFORE_SEC) * sampleRate)
  const isCut = isCutIn(levels)
  const step = stepAfter(recorded)
  const isStep = step * step > STEP * levels.loudest
  const fade = Math.min(sampleRate * FADE_SEC, (frames - first) * FADE_SHARE)
  // What lies beside zero alone is still there where the sound itself has gone.
  const isBeside = isStep && !isCut && stepAfter(own) ** 2 <= STEP * levels.loudest
  const turned = own.length === 2 ? turnedFrom(own[0], own[1], sampleRate) : undefined
  const played = treated(own, sampleRate, { turned })
  const ends = treated(played, sampleRate, { fade: Math.round(fade) })
  // It is played with the hum of its room, and its note is read without that.
  const quiet = own.map((channel, i) => {
    if (!bare) return withoutHum(channel, sampleRate)
    return bare[i] === channels[i] ? channel : atRest(bare[i].subarray(from, to), sampleRate)
  })
  const hums = quiet.some((channel, i) => channel !== own[i])
  const read = hums ? treated(quiet, sampleRate, { turned }) : played
  const stop = isCut ? stopOf(after(ends, first), sampleRate) : undefined
  // Of one that was cut as well: where a room or a hiss is all that is left of it, that still sounds.
  const letGo = letGoOf(after(played, first), sampleRate)
  return {
    silent: false,
    ...{ from: from + first, to: from + frames },
    ...((isCut || isStep) && { fade: Math.round(fade) }),
    ...(isCut && { ringsOn: stop !== undefined && !stop.held }),
    ...(stop?.held && { held: true }),
    ...(letGo && { letGo: movedOn(letGo, from + first) }),
    ...(isBeside && { restsAt: step }),
    ...(turned !== undefined && { turned }),
    ...(played.length === 2 && { lean: leanOf(after(played, first)) }),
    db: loudness(after(played, first), sampleRate),
    soonDb: loudness(after(played, first), sampleRate, SOON_SEC),
    loudestDb: inDb(loudestPower(levels)),
    ...noteOf(mixOf(read), sampleRate, { levels, shape, said }),
    ringsSec: rungAt(levels) - begins,
  }
}

const NOTHING: Omit<Stroke, 'from' | 'to'> = {
  ...{ silent: true, db: -Infinity, soonDb: -Infinity, loudestDb: -Infinity },
  ...{ note: null, bends: 0, ringsSec: 0 },
}

const inDb = (power: number): number => 10 * Math.log10(power)
const after = (channels: readonly Float32Array[], first: number): Float32Array[] =>
  channels.map((channel) => channel.subarray(first))

/** How much louder the right one of two channels is than the left, in dB. */
function leanOf(channels: readonly Float32Array[]): number {
  const [left, right] = channels.map((channel) => channel.reduce((sum, x) => sum + x * x, 0))
  return Math.max(-MOST_LEAN, Math.min(MOST_LEAN, inDb(right) - inDb(left)))
}

/**
 * Where a stroke begins, in seconds: where its level comes up over 40 dB under
 * its loudest. Hiss can be as loud as that. A stroke with some before it begins
 * at the foot of its climb, unless what comes before that is louder than hiss,
 * as the first of a scrape is, or climbs as well, as a bow does that comes on
 * slowly.
 */
function beginOf({ power, stepSec, loudest }: Levels, { beginSec, speaksSec }: Shape): number {
  const begin = Math.round(beginSec / stepSec)
  let foot = Math.round(speaksSec / stepSec)
  for (let at = -1; at !== foot;) {
    at = foot
    for (let before = at - 1; before >= Math.max(begin, at - CLIMB_STEPS); before -= 1) {
      if (power[before] < CLIMBS * power[at] && power[before] <= power[foot]) foot = before
    }
  }
  const isHeard = power.subarray(begin, foot).some((step) => step > HEARD * loudest)
  const middle = Math.round((begin + foot) / 2)
  const climbs = meanOf(power, begin, middle) < CLIMBS * meanOf(power, middle, foot)
  return (isHeard || climbs ? begin : foot) * stepSec
}

/** The mean of some steps, 0 for none. */
function meanOf(steps: Float64Array, from: number, to: number): number {
  const those = steps.subarray(Math.max(0, from), Math.max(0, to))
  return those.reduce((sum, value) => sum + value, 0) / Math.max(1, those.length)
}

/** Whether an end was cut while it sounded: it had not died away, and nobody was fading it. */
function isCutIn({ power, loudest }: Levels): boolean {
  const last = power.length - LAST_STEPS
  const end = meanOf(power, last, power.length)
  const isFaded = last > 0 && end < FADED * meanOf(power, last - STEPS_BEFORE, last)
  return end >= STILL_SOUNDS * loudest && !isFaded
}

/** Where a stroke was let go while it rang, with what comes of one that is cut there. */
function letGoOf(channels: readonly Float32Array[], sampleRate: number): Stroke['letGo'] {
  const levels = levelsOf(channels, channels[0].length, sampleRate)
  const sec = letGoIn(levels)
  return sec === undefined ? undefined : goneAfter(channels, sampleRate, levels, sec)
}

/**
 * A stroke that was let go at a second of it, as somebody else found out. How
 * loud it is counts over what sounds of it then, also where that is short.
 */
export function letGoAfter(
  stroke: Stroke,
  channels: readonly Float32Array[],
  sampleRate: number,
  sec: number,
): Stroke {
  const own = channels.map((channel) =>
    atRest(channel.subarray(stroke.from, stroke.to), sampleRate),
  )
  const levels = levelsOf(own, own[0].length, sampleRate)
  const short = Math.min(1, sec / (TOGETHER * WEIGHED_SEC))
  return {
    ...stroke,
    db: loudness(own, sampleRate, short < 1 ? sec : undefined) - inDb(short),
    letGo: movedOn(goneAfter(own, sampleRate, levels, sec), stroke.from),
  }
}

/** What comes of a stroke that is let go at a second of it. */
function goneAfter(
  channels: readonly Float32Array[],
  sampleRate: number,
  levels: Levels,
  sec: number,
): NonNullable<Stroke['letGo']> {
  const at = Math.round(sec * sampleRate)
  const goneAt = Math.round(goneIn(levels, sec) * sampleRate)
  const stop = stopOf(
    channels.map((channel) => channel.subarray(0, at)),
    sampleRate,
  )
  return { at, goneAt, ringsOn: stop !== undefined && !stop.held }
}

/** Where a stroke was let go, with so many frames before it. */
export const movedOn = (
  { at, goneAt, ringsOn }: NonNullable<Stroke['letGo']>,
  by: number,
): NonNullable<Stroke['letGo']> => ({ at: by + at, goneAt: by + goneAt, ringsOn })

/** How far from zero the last frames of a recording are, with its sign: as high is the step that it ends with. */
function stepAfter(channels: readonly Float32Array[]): number {
  return channels
    .flatMap((channel) => [...channel.subarray(-LAST_FRAMES)])
    .reduce((most, value) => (Math.abs(value) > Math.abs(most) ? value : most), 0)
}

/**
 * Where a stroke is over, in frames. One that has rung out and comes up again is
 * another, which was too soft for anybody to hear it begin. Whoever holds the
 * first for as long would hear that come in.
 */
export function overIn(mix: Float32Array, sampleRate: number): number {
  const { power, stepSec } = levelsOf([mix], mix.length, sampleRate)
  const steps = Math.round(BEATS_SEC / stepSec)
  let [top, low, at] = [0, 0, 0]
  for (let from = 0; from + steps <= power.length; from += steps) {
    const loud = meanOf(power, from, from + steps)
    const gone = RUNG_OUT * top
    if (low < gone && loud > gone && loud > AGAIN * low)
      return Math.round(at * stepSec * sampleRate)
    if (loud > top) [top, low, at] = [loud, loud, from]
    else if (loud < low) [low, at] = [loud, from]
  }
  return mix.length
}

/** When it is 30 dB down for good, in seconds. */
function rungAt({ smooth, stepSec, loudest }: Levels): number {
  let last = smooth.length
  while (last > 0 && smooth[last - 1] < RUNG_OUT * loudest) last -= 1
  return last * stepSec
}

/** Its note over the time that the ear takes it from, and how far that moves meanwhile. */
function noteOf(
  mix: Float32Array,
  sampleRate: number,
  { levels, shape, said }: { levels: Levels; shape: Shape; said: number | undefined },
): Pick<Stroke, 'note' | 'asSaid' | 'bends'> {
  const { speaksSec, goneSec } = shape
  const until = Math.min(speaksSec + NOTE_SEC, goneSec)
  const places = placesIn(mix, sampleRate, levels, speaksSec, until, NOTE_PLACES)
  const half = places.length >> 1
  const [early, late] = [places.slice(0, half), places.slice(half)].map((those) =>
    those.length > 0 ? pitchOf(those, sampleRate) : null,
  )
  const from = { mix, rate: sampleRate, fromSec: speaksSec, toSec: until, places }
  const heard = places.length > 0 ? pitchOf(places, sampleRate) : null
  const long: [number, number] = [speaksSec, Math.min(speaksSec + LOW_SEC, goneSec)]
  const read = heard ?? (said === undefined ? lowNoteIn(mix, sampleRate, long) : null)
  // Where another note was read than the one that was said, or none that is sure, that one's own line can tell it.
  const isOther = read !== null && Math.abs(read.value - (said ?? NaN)) > ANOTHER_NOTE / 100
  const isOpen = said !== undefined && (!read || isOther || read.sure < SURE)
  const told = isOpen ? bySaid(said, from, isOther ? read.value : undefined) : undefined
  const own =
    read && (isOther && told !== undefined ? { note: told } : byItsLines(read.value, from))
  const partials = said === undefined ? undefined : borneOut(said, places)
  const byLine = told === undefined ? undefined : (own?.note ?? told)
  const asSaid = partials === undefined ? byLine : byItsLines(partials, from).note
  return {
    note: read &&
      own && {
        ...{ value: own.note, sure: read.sure },
        ...(own.line !== undefined && { line: own.line }),
      },
    ...(asSaid !== undefined && { asSaid }),
    // What was read went from one line to another where its own is a single one.
    bends: early && late && own?.note === read?.value ? movedBy(late.value - early.value) : 0,
  }
}

/**
 * A note that somebody said, as far off as its partials lie in some places. To
 * hear which note it is takes more than that, but one that is known is told by
 * them where next to nothing else sounds. Undefined where much else does.
 */
function borneOut(said: number, places: readonly Place[]): number | undefined {
  for (const off of [0, -FAR_OFF, FAR_OFF]) {
    for (const meant of [said, said - 12, said + 12]) {
      const { note, beside } = shareOf(places, meant + off, [])
      if (beside < ALL_ELSE_DB && Math.abs(note - meant) <= ANOTHER_NOTE / 100) return note
    }
  }
  return undefined
}

/**
 * How many cents a note has moved that was read some half steps away from where
 * it was. A partial of it can be taken for it, or a note that it is a partial
 * of itself: an octave or a twelfth is no move.
 */
export function movedBy(halfSteps: number): number {
  const partial = Math.round(2 ** (Math.abs(halfSteps) / 12))
  return 100 * (halfSteps - Math.sign(halfSteps) * 12 * Math.log2(partial))
}

// --- As loud as the ear has it ------------------------------------------------------------

/** The step that loudness is added up in, how many of them count together, and how many can be the first of those. */
const WEIGHED_SEC = 0.01
const [TOGETHER, BEGINS] = [40, 100]

/**
 * The weighted power of the loudest 0.4 s that begin in the first second, in dB,
 * as the mean of the channels: what has one is played on both sides. One that is
 * over sooner, or that is ended after some `seconds`, counts as if silence came
 * after it, which is what comes.
 */
function loudness(
  channels: readonly Float32Array[],
  sampleRate: number,
  seconds = Infinity,
): number {
  const size = Math.round(WEIGHED_SEC * sampleRate)
  const steps = new Float64Array(TOGETHER + BEGINS)
  const { shelf, highpass } = kWeightingCoefficients(sampleRate)
  for (const channel of channels) {
    const [head, ear] = [new Biquad(shelf), new Biquad(highpass)]
    const until = Math.min(channel.length, size * steps.length, seconds * sampleRate)
    for (let i = 0; i < until; i += 1) {
      const heard = ear.process(head.process(channel[i]))
      steps[Math.floor(i / size)] += heard * heard
    }
  }
  let [sum, most] = [0, 0]
  steps.forEach((step, n) => {
    sum += step - (n >= TOGETHER ? steps[n - TOGETHER] : 0)
    most = Math.max(most, sum)
  })
  return inDb(most / (TOGETHER * size * channels.length))
}

// --- Two channels that cancel each other ----------------------------------------------------

/** So many dB are lost where the two are added up, and so many fewer with one of them turned over. */
const LOST_DB = 4
const FEWER_DB = 3
/** From here up one of them is turned over whose lows are alike as they are. */
const TURNED_OVER_HZ = 300
/** What is under this counts as the lows for that, with this share of the power in them at least, and so many dB lost at most. */
const LOWS_HZ = 150
const LOWS_SHARE = 0.02
const LOWS_LOST_DB = 1.5

/** What two channels are as loud as each by itself, added up, and one of them turned over. */
interface Sums {
  own: number
  added: number
  turned: number
}

/** From how many Hz up the right channel is to be turned over, or undefined where the two get on. */
function turnedFrom(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
): number | undefined {
  const all: Sums = { own: 0, added: 0, turned: 0 }
  const lows: Sums = { own: 0, added: 0, turned: 0 }
  const [low, other] = [lowPass(sampleRate), lowPass(sampleRate)]
  for (let i = 0; i < left.length; i += 1) {
    count(all, left[i], right[i])
    count(lows, low(left[i]), other(right[i]))
  }
  const lost = inDb(all.own / all.added)
  if (!(lost > LOST_DB && lost - inDb(all.own / all.turned) >= FEWER_DB)) return undefined
  const isOne = lows.own > LOWS_SHARE * all.own && inDb(lows.own / lows.added) < LOWS_LOST_DB
  return isOne ? TURNED_OVER_HZ : 0
}

function count(sums: Sums, left: number, right: number): void {
  sums.own += (left * left + right * right) / 2
  sums.added += ((left + right) / 2) ** 2
  sums.turned += ((left - right) / 2) ** 2
}

/** What lets the lows by: two filters of the second order, one after the other. */
function lowPass(sampleRate: number): (value: number) => number {
  const slope = Math.tan((Math.PI * LOWS_HZ) / sampleRate)
  const [first, second] = [0.541, 1.307].map((q) => {
    const a0 = 1 + slope / q + slope * slope
    const b0 = (slope * slope) / a0
    return new Biquad({
      ...{ b0, b1: 2 * b0, b2: b0 },
      ...{ a1: (2 * (slope * slope - 1)) / a0, a2: (1 - slope / q + slope * slope) / a0 },
    })
  })
  return (value) => second.process(first.process(value))
}
