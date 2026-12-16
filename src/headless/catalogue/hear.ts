// The figures of a thing from what was rendered of it. What each of them means
// is said in `CatalogueFacts`; here it is arithmetic on samples.

import { LoudnessAnalyzer, loudnessFromMeanSquare } from '../../core/analysis/loudness'
import { type PlanarAudio } from '../../core/render/encode'
import { levelsOf } from '../../library/hear/level'
import { spectrumOf } from '../../library/hear/spectrum'
import { loudestPower } from '../sound/loudness'
import { type CatalogueFacts } from './types'

/** Nothing is said to be quieter than this: under it the standard takes a sound for silence. */
const QUIETEST_LUFS = -70
/** What has not reached this far under its loudest has not begun to be heard well, as a power. */
const WELL = 10 ** -0.6
/** And what is this far under it has died away. */
const GONE = 10 ** -4
/** Less than this over 2 kHz is nothing, as a share. */
const NONE = 1e-6

type Sides = readonly [left: Float32Array, right: Float32Array]

const sidesOf = ({ channels: [left, right = left] }: PlanarAudio): Sides => [left, right]

/** The loudness of so many frames from its start, as the standard has it. */
export function loudnessOf(audio: PlanarAudio, frames: number): number {
  const analyzer = new LoudnessAnalyzer(audio.sampleRate)
  const [left, right] = sidesOf(audio)
  analyzer.process(left, right, frames)
  return Math.max(QUIETEST_LUFS, analyzer.integrated)
}

/** Where its power lies: the centre of it, and the share over 2 kHz. */
function spectrum(audio: PlanarAudio): { brightness: number; high: number } {
  const [left, right] = sidesOf(audio)
  // One side after the other, since sides that are unlike could cancel if they were added.
  const both = new Float32Array(left.length + right.length)
  both.set(left)
  both.set(right, left.length)
  const { brightnessHz, shares } = spectrumOf(both, audio.sampleRate)
  return { brightness: brightnessHz ?? 0, high: Math.max(NONE, shares[2] + shares[3]) }
}

/** When it is at its full level and when it has died away, in seconds from its start. */
function shape(audio: PlanarAudio): { well: number; most: number; gone: number } {
  const sides = sidesOf(audio)
  const { smooth, loudest, stepSec } = levelsOf(sides, sides[0].length, audio.sampleRate)
  if (loudest === 0) return { well: 0, most: 0, gone: 0 }
  const first = (least: number): number => smooth.findIndex((power) => power >= least)
  let last = smooth.length
  while (smooth[last - 1] < loudest * GONE) last -= 1
  return {
    well: first(loudest * WELL) * stepSec,
    most: first(loudest) * stepSec,
    gone: last * stepSec,
  }
}

/** Of a sound, from its phrase and from one note whose key is let go at `heldSec`. */
export function factsOfNotes(
  phrase: PlanarAudio,
  note: PlanarAudio,
  heldSec: number,
): CatalogueFacts {
  const { well, gone } = shape(note)
  return {
    loudness: loudnessOf(phrase, phrase.channels[0].length),
    brightness: spectrum(phrase).brightness,
    attack: well,
    tail: Math.max(0, gone - heldSec),
    seconds: gone,
  }
}

/** Of an effect, from what went in until `stopsSec` and what came out of it. */
export function factsOfEffect(
  before: PlanarAudio,
  after: PlanarAudio,
  stopsSec: number,
): CatalogueFacts {
  const frames = Math.round(stopsSec * after.sampleRate)
  const loudness = loudnessOf(after, frames)
  const { brightness, high } = spectrum(after)
  const tail = Math.max(0, shape(after).gone - stopsSec)
  return {
    ...{ loudness, brightness, tail, seconds: tail },
    louder: loudness - loudnessOf(before, frames),
    brighter: 10 * Math.log10(high / spectrum(before).high),
  }
}

/** Of a sound effect, which may go round. */
export function factsOfRecipe(audio: PlanarAudio, round: boolean): CatalogueFacts {
  const { sampleRate } = audio
  const sides = sidesOf(audio)
  const facts = {
    loudness: Math.max(
      QUIETEST_LUFS,
      loudnessFromMeanSquare(2 * loudestPower([sides[0], sides[1]], sampleRate, round)),
    ),
    brightness: spectrum(audio).brightness,
  }
  if (round) return { ...facts, seconds: sides[0].length / sampleRate }
  const { well, most, gone } = shape(audio)
  return { ...facts, attack: well, tail: gone - most, seconds: gone }
}

/** How one note of a sound came out. */
export interface HeardNote {
  readonly note: number
  /** In LUFS, where it is loudest. */
  readonly loudness: number
  /** The note that is heard, with a fraction, or null where none is clear. */
  readonly pitch: number | null
}

/** The notes this near the middle say how loud a sound is, and in which octave it comes. */
const AROUND = 12
/** An ear takes this much less as half as loud, in dB. */
const HALF_AS_LOUD = 10
/** So many of them have to agree on the octave before another note is held to it. */
const AGREED = 3
/** A wave of a lower note than this is longer than what its pitch is read from. */
const LOWEST_READ = 28

const median = (values: readonly number[]): number =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

/**
 * The lowest and the highest note a sound is good for, from how its notes came
 * out: the longest run of them in which each is loud enough and in its octave.
 * `middle` is a note it is mostly played around.
 */
export function notesThatSpeak(
  notes: readonly HeardNote[],
  middle: number,
): Pick<CatalogueFacts, 'lowest' | 'highest'> {
  const near = notes.filter(({ note }) => Math.abs(note - middle) <= AROUND)
  const usual = median(near.map(({ loudness }) => loudness))
  const octaves = near.map(octaveOf).filter((octave) => octave !== undefined)
  const own = median(octaves)
  const agreed = octaves.filter((octave) => octave === own).length >= AGREED
  const isGood = (heard: HeardNote): boolean => {
    const octave = agreed ? octaveOf(heard) : undefined
    return heard.loudness >= usual - HALF_AS_LOUD && (octave === undefined || octave === own)
  }
  let best = { from: 0, to: 0 }
  let from = 0
  for (let at = 0; at <= notes.length; at += 1) {
    if (at < notes.length && isGood(notes[at])) continue
    if (at - from > best.to - best.from) best = { from, to: at }
    from = at + 1
  }
  // One note by itself is nothing to play a tune on.
  if (best.to - best.from < 2) return {}
  return { lowest: notes[best.from].note, highest: notes[best.to - 1].note }
}

/** How many octaves a note comes out from where it is written, where that is clear. */
function octaveOf({ note, pitch }: HeardNote): number | undefined {
  if (pitch === null || pitch < LOWEST_READ) return undefined
  const octaves = (pitch - note) / 12
  const whole = Math.round(octaves)
  return Math.abs(octaves - whole) < 0.1 ? whole : undefined
}
