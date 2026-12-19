/**
 * What sounds in one part of a piece: every tone with its height to the cent,
 * how loud it is from moment to moment and how long it lasts. Overtones are
 * put down to the tone they are of, and an instrument that sounds a second
 * note with every key shows both.
 *
 * Where the notes of the part are known they are followed, which finds what is
 * covered as well. A recording and a hit are heard by ear, and one that rings as
 * a cymbal does has no tone (`tones-crowd.ts`).
 */

import { believedByEar, type Believed, heardOfGiven } from './tones-belief'
import { built } from './tones-built'
import { candidatesOf } from './tones-candidates'
import { isCrowd, isDrumUnder, LOW_DRUM, type Stretch } from './tones-crowd'
import { around, maxOf, powerOf, quantile } from './tones-figures'
import { type GivenNote, readingsOf } from './tones-given'
import { Keys, type KeysHeard, soundingOf } from './tones-keys'
import { follow, Grid, type Line, parted, SOFTEST } from './tones-lines'
import { framesOf, powerToEar, TONE_FRAME, type Tops, topsOf } from './tones-looks'
import { settled } from './tones-readings'
import { lostOf } from './tones-sides'

export { type GivenNote } from './tones-given'
export { type AddedNote, type AddedTone } from './tones-keys'
export { thinnedTo, TONE_FRAME, TONES_RATE } from './tones-looks'

/** The sound of one part, and what is known of it. */
export interface TonesJob {
  /** Its sides at `TONES_RATE`, as `thinnedTo` makes them of a render. */
  readonly sides: readonly Float32Array[]
  /** The notes it was given. Absent where nobody knows them. */
  readonly notes?: readonly GivenNote[]
  /** It is a drum, or another thing that is struck and has no keys: a tone of it is one line that stands still. */
  readonly struck?: boolean
  /** It is known to be a cymbal, which has no note: only how loud it is is asked. */
  readonly cymbal?: boolean
}

/** A tone as it was heard. Its times are counted in frames of `TONE_FRAME` seconds. */
export interface HeardTone {
  readonly from: number
  readonly to: number
  /** A MIDI note with its fraction: 62.82 is a D sharp 18 cents flat. */
  readonly note: number
  /** How loud it is in each frame, in dB, as an ear weighs it: a sine at full scale on both sides is at 0. */
  readonly level: Float32Array
  /** How far its pitch swings, and how far it roams from start to end, in half steps. */
  readonly wide: number
  readonly roams: number
  /** How many of its overtones bear it out, and whether that is enough to hold its pitch against another. */
  readonly borneOut: number
  readonly isSure: boolean
  /** How loud its first eight partials are, NaN where one is not there, and in what share of its time each is its own. */
  readonly partials: Float32Array
  readonly share: Float32Array
  /** How loud each of those is beside all of the tone for as long as it is there, in dB. One may be gone long before the tone is. */
  readonly partialsBeside: Float32Array
  /** The frame from which on something sounded at its pitch. */
  readonly born: number
  /** Its part is a bell or a bar of metal, whose pitch is known only where its notes agree. */
  readonly isBell: boolean
  readonly isKnown: boolean
  /** It may be the overtone of so many times a lower tone of its part, or 0. */
  readonly echo: number
  /** How much softer it is where left and right are added, as on one speaker, in dB: 3 for one that is on one side alone, and more than 6 for one that is all but gone. */
  readonly lost: number
  /** Of a note that was given: its key as it sounds, and the frame in which it is let go. */
  readonly key?: number
  readonly down?: number
  /** The frame it was struck in, before the first one, where it rings over the end of a piece that goes round. */
  readonly since?: number
  /** The frame in which it is damped, where a pedal holds that off for longer. */
  readonly damped?: number
  /** Its instrument adds it to a key. */
  readonly isAdded?: boolean
}

/** What sounds in a part. */
export interface PartTones extends KeysHeard {
  readonly tones: readonly HeardTone[]
  /** It plays notes of its own under the keys that it is given, as chimes in the wind do. */
  readonly isFree?: boolean
  /** The power of the whole part to the ear in every frame. */
  readonly power: Float32Array
}

/** An ear is given every part as loud as most are in a mix: its loudest look has this power. */
const USUAL = 0.02

/**
 * Hears what sounds in a part. However loud it is the same is heard in it, so
 * what is told of a part does not change with the level it is mixed at.
 */
export function hearTones({ sides, cymbal = false, ...known }: TonesJob): PartTones {
  const power = powerToEar(sides)
  const loudest = maxOf(power)
  if (cymbal || !(loudest > 0)) return { ...NO_KEYS, tones: [], power }
  const up = Math.sqrt(USUAL / loudest)
  const usual = power.map((each) => up * up * each)
  return turned(heardIn({ ...known, sides }, up, usual), 1 / up)
}

/**
 * Which of the notes that were read in a sound, by whoever read them, are none,
 * since they stand in it as those of a cymbal do. That of a low drum is one.
 */
export function readInCrowd(
  sides: readonly Float32Array[],
  notes: readonly Stretch[],
): readonly boolean[] {
  const loudest = maxOf(powerToEar(sides))
  if (!(loudest > 0)) return notes.map(() => false)
  const tops = topsOf(sides, Math.sqrt(USUAL / loudest))
  const lines = parted(follow(tops))
  const tones = believedIn(lines, tops).map(({ tone }) => tone)
  const isOne = isCrowd(notes, lines, tones)
  return notes.map((note) => isOne && !isDrumUnder(note, lines))
}

/** What was heard in a part, where all of the part is turned up by a gain. */
export function turned({ tones, power, ...heard }: PartTones, gain: number): PartTones {
  const db = 20 * Math.log10(gain)
  const louder = (levels: Float32Array): Float32Array => levels.map((level) => level + db)
  return {
    ...heard,
    power: power.map((each) => gain * gain * each),
    tones: tones.map((tone) => ({
      ...{ ...tone, level: louder(tone.level), partials: louder(tone.partials) },
    })),
  }
}

/** What is heard in a part that is turned up by a gain, and has this power to the ear then. */
function heardIn(
  { sides, notes, struck = false }: TonesJob,
  gain: number,
  power: Float32Array,
): PartTones {
  const keys = notes && new Keys(notes, framesOf(sides))
  // Where its notes are known a top is only followed, and no soft one is.
  const tops = topsOf(sides, gain, keys && { adding: keys, softest: SOFTEST })
  const lines = parted(follow(tops))
  const told = (tones: readonly Believed[], heard: KeysHeard): PartTones => ({
    ...{ ...heard, power, tones: tones.map((tone) => toneOf(tone, sides)) },
  })
  const believed = (): readonly Believed[] => believedIn(lines, tops, keys && topsOf(sides, gain))
  const byEar = (all: readonly Believed[]): readonly Believed[] =>
    struck ? pitchesOf(all) : playedIn(all, power)
  if (!notes || !keys) {
    const all = believed()
    return told(lessCrowd(byEar(all), lines, all), NO_KEYS)
  }
  const heard = keys.done()
  const grid = new Grid(lines, tops.frames)
  const known = heardOfGiven(built(readingsOf(grid, soundingOf(notes, heard.adds)), grid, true))
  if (carriedBy(known, power) >= NOTES.carry) return told(known, heard)
  const ear = byEar(believed())
  const own = ear.filter(
    ({ tone }) =>
      !known.some((other) => isOf(tone, other.tone)) &&
      !notes.some(({ atSec }) => Math.abs(atSec - tone.from * TONE_FRAME) < NOTES.begins),
  )
  if (ear.length === 0 && carriedBy(known, power) < PLAYS) return told([], NO_KEYS)
  const isFree = carriedBy(own, power) >= NOTES.own
  return isFree ? { ...told(ear, NO_KEYS), isFree } : told(known, heard)
}

const NO_KEYS: KeysHeard = { adds: [], lean: 0, added: [] }

/** The tones that an ear believes in what these lines are of. What they are looked for in is all that sounds there. */
function believedIn(lines: readonly Line[], tops: Tops, all: Tops = tops): readonly Believed[] {
  const grid = new Grid(lines, tops.frames)
  return believedByEar(built(settled(candidatesOf(all), grid), grid, false))
}

/** How much louder all of a hit is than its loudest line, in dB: one line carries what has a pitch. */
const CARRIED = { low: 3, high: 1.5 } as const
/** A line that stands still swings by less than this, in half steps. That of a cymbal wanders. */
const STILL = 0.12
/** A tone of a hit lasts so many frames, or it comes back. */
const LASTS = { least: 8, alone: 24 } as const

/**
 * The tones of a recording that plays notes carry nearly all of its power, and
 * what looks like tones in wind, rain and hiss a fifth of it at the most.
 * Where they carry less than this share, only one that lasts is believed.
 */
const PLAYS = 0.3
/**
 * Where its notes carry less than this share of a part, an ear is asked as
 * well. Where it finds so much that is no octave of a note and does not begin
 * with one, in seconds, the sound plays notes of its own under the keys that
 * are held, as chimes in the wind do.
 */
const NOTES = { carry: 0.5, own: 0.3, begins: 0.1 } as const

/** The share of the power of a part that some tones of it carry. */
function carriedBy(tones: readonly Believed[], power: Float32Array): number {
  let carried = 0
  for (const { tone } of tones) for (const level of tone.level) carried += powerOf(level)
  return (
    carried /
    Math.max(
      1e-30,
      power.reduce((sum, each) => sum + each, 0),
    )
  )
}

/** Some of all the tones of a sound, less those that stand in the crowd of a cymbal. A low drum under one is left. */
function lessCrowd(
  tones: readonly Believed[],
  lines: readonly Line[],
  all: readonly Believed[],
): readonly Believed[] {
  const toneIn = ({ tone }: Believed): Believed['tone'] => tone
  const high = tones.filter(({ tone }) => tone.note >= LOW_DRUM)
  if (!isCrowd(high.map(toneIn), lines, all.map(toneIn))) return tones
  return tones.filter(({ tone }) => tone.note < LOW_DRUM)
}

function playedIn(tones: readonly Believed[], power: Float32Array): readonly Believed[] {
  if (carriedBy(tones, power) >= PLAYS) return tones
  return tones.filter(({ tone }) => tone.to - tone.from >= LASTS.alone)
}

/** Whether a tone sounds for half of its time with another that is the same, or an octave of it. */
function isOf(tone: Believed['tone'], other: Believed['tone']): boolean {
  const apart = around(tone.note - other.note)
  const both = Math.min(tone.to, other.to) - Math.max(tone.from, other.from)
  return Math.min(apart, 12 - apart) < 0.6 && both >= 0.5 * (tone.to - tone.from)
}

/** Of the tones of what is struck those that are a pitch to an ear. */
function pitchesOf(all: readonly Believed[]): Believed[] {
  const lasting = ({ tone: { from, to } }: Believed): number => to - from
  const clear = all.filter((one) => {
    const { note, broad, wide } = one.tone
    const isCarried = note < LOW_DRUM ? broad <= CARRIED.low : broad <= CARRIED.high && wide < STILL
    return isCarried && lasting(one) >= LASTS.least
  })
  return clear.filter(
    (one) =>
      lasting(one) >= LASTS.alone ||
      clear.some((other) => other !== one && Math.abs(other.tone.note - one.tone.note) < 0.3),
  )
}

/** A tone as it is handed on, without what only its finding needed. */
function toneOf({ tone, ...believed }: Believed, sides: readonly Float32Array[]): HeardTone {
  const { from, to, note, wide, borneOut, isSure, born, key, since, down = to } = tone
  const { damped = down } = tone
  const partials = Float32Array.from(tone.partials)
  return {
    ...{ from, to, note, wide, borneOut, isSure, partials, born, ...believed },
    level: Float32Array.from(tone.level),
    share: Float32Array.from(tone.share),
    partialsBeside: Float32Array.from(tone.partialsBeside),
    roams: quantile(tone.pitch, 90) - quantile(tone.pitch, 10),
    lost: lostOf(sides, { from, to, note, partials }),
    ...(key !== undefined && { key, down, ...(damped > down && { damped }) }),
    ...(since !== undefined && { since }),
    ...(tone.isAdded && { isAdded: true }),
  }
}
