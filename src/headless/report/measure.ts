// What a finished sound measures, whatever made it: a piece, a sound effect
// or a file from anywhere. It is plain data in and plain data out, so a thread
// of its own can do it while another one answers.

import { measure, type Measurement } from '../../analysis'
import { LOUDNESS_OFFSET_LU } from '../../core/analysis/loudness'
import { type PlanarAudio } from '../../core/render/encode'
import { bandsOf } from '../piece/bands'
import { type PeakOver, peaksOver } from '../piece/finish'
import { hear, HOP_SEC } from '../piece/series'
import { loudestPower } from '../sound/loudness'
import { type Ring, ringsIn } from './rings'
import { type Stillness, stillNoiseIn } from './still-noise'
import { MIDDLE, strengthIn } from './strength'

export interface MeasureJob {
  /** In one channel or two. */
  readonly audio: PlanarAudio
  /** Set for one that goes round: it has no end, and what is at its join is heard over it. */
  readonly round?: boolean
  /** Set for a piece: what a listener takes for a slip is looked for as well. In any other sound a tick can be all it is. */
  readonly closely?: boolean
  /** Set for a groove: the strength of its middle is measured too, in steps short enough for what lies between two strokes. */
  readonly middle?: boolean
}

export interface SoundMeasures {
  readonly whole: Measurement
  /** How much louder its right side is than its left, in dB, without what stands still in either, which nobody hears. Null for one channel and where both are empty. */
  readonly lean: number | null
  /** How strong it is in each tenth of a second, as the ear weighs it. */
  readonly power: Float32Array
  /** The same in each band, not weighed, in rows of `BANDS`. */
  readonly bands: Float32Array
  /** How loud its loudest 50 ms are, in LUFS. Null for silence. */
  readonly loudest: number | null
  /** The seconds of silence before its first sound, and after its last. */
  readonly silence: readonly [before: number, after: number]
  /** How far its last moment lies under its loudest one, in dB. Null for one that goes round, and for silence. */
  readonly endsUnder: number | null
  /** Whether nothing lets it out where it stops, and whether it is still loud there as well. */
  readonly stops: boolean
  readonly cut: boolean
  /** How often it is flat at its peak, at full scale: what lay over it is lost. */
  readonly flats: number
  /** When that is: each tenth of a second that has some, and how many. */
  readonly flatAt: readonly { readonly atSec: number; readonly count: number }[]
  /** Where it goes over full scale between its samples. */
  readonly over: readonly PeakOver[]
  /** The strokes in it that are one short tone up high. Absent where nobody looked closely. */
  readonly rings?: readonly Ring[]
  /** The noise in it that stands still. Absent as well. */
  readonly noise?: Stillness
  /** How strong its middle is in each `STEP_SEC`. Absent where nobody asked for it. */
  readonly middle?: Float32Array
}

/** What is softer than this is silence, in LUFS: a recording of silence has a little noise. */
const SILENCE = -65

/** Whether nothing is heard in a tenth of a second that is so strong, as the ear weighs it. */
export const isSilence = (power: number): boolean =>
  LOUDNESS_OFFSET_LU + 10 * Math.log10(power) < SILENCE

/** Whether nothing is heard in a sound from its start to its end. */
export const isSilent = ({ power }: Pick<SoundMeasures, 'power'>): boolean =>
  power.every((each) => isSilence(each))

/** What is this far under the peak is silence. */
const SILENT_UNDER = 0.001
/** The moment a sound ends in, and how far under the loudest moment it has to be for an ear to take it as an end. */
const MOMENT_SEC = 0.05
const ENDS_UNDER_DB = 30
/** The last instant of that moment. Where it lies this far under the moment before it, the sound was let out. */
const INSTANT_SEC = 0.001
const LET_OUT_DB = 12
/** How many samples in a row stand at the peak where a wave was cut off, and how near to full scale that is. */
const FLAT_SAMPLES = 3
const FULL = 0.99

/** Measures a sound. */
export function measureSound({
  audio,
  round = false,
  closely = false,
  middle = false,
}: MeasureJob): SoundMeasures {
  const { channels, sampleRate } = audio
  const [left, right = new Float32Array(left.length)] = channels
  const both = { sampleRate, channels: [left, right] }
  // As `measure` does: what one channel holds is heard once, and in two it adds up.
  const loudest = loudestPower([left, right], sampleRate, round) * 2
  const heights = channels.map(heightOf)
  const peak = Math.max(...heights.map(({ most }) => most))
  const whole = measure(channels, sampleRate)
  const bands = bandsOf(both)
  const flats = peak < FULL ? [] : channels.flatMap((channel) => flatsIn(channel, peak))
  return {
    whole,
    lean: leanIn(
      heights.map(({ squares }) => squares),
      whole,
    ),
    power: hear(both).power,
    bands,
    loudest: loudest > 0 ? LOUDNESS_OFFSET_LU + 10 * Math.log10(loudest) : null,
    silence: silenceAround(channels, sampleRate, peak * SILENT_UNDER),
    ...(round || peak === 0
      ? { endsUnder: null, stops: false, cut: false }
      : endOf(channels, Math.round(MOMENT_SEC * sampleRate), Math.round(INSTANT_SEC * sampleRate))),
    flats: flats.length,
    flatAt: inTenths(flats, sampleRate),
    over: (whole.truePeakDbtp ?? 0) > 0 ? peaksOver(audio, 1, round) : [],
    ...(closely && { rings: ringsIn(both, bands), noise: stillNoiseIn(both, bands) }),
    ...(middle && { middle: strengthIn(audio, MIDDLE) }),
  }
}

/** How high a channel goes, and the sum of its squares. Found in one go, the second takes no time beside the first. */
function heightOf(channel: Float32Array): { readonly most: number; readonly squares: number } {
  const { length } = channel
  let [most, squares] = [0, 0]
  for (let at = 0; at < length; at += 1) {
    const its = Math.abs(channel[at])
    if (its > most) most = its
    squares += its * its
  }
  return { most, squares }
}

/** How much stronger the second of two channels is than the first, in dB. */
function leanIn(squares: readonly number[], { frames, dcOffset }: Measurement): number | null {
  if (squares.length < 2) return null
  const [left, right] = squares.map((sum, side) =>
    Math.max(0, sum / frames - (dcOffset[side] ?? 0) ** 2),
  )
  return left + right > 0 ? 10 * Math.log10(right / left) : null
}

/** The highest sample of a channel from one frame up to another. It is asked for every frame of a piece, so nothing is called for each of them. */
export function peakIn(channel: Float32Array, from = 0, to = channel.length): number {
  const end = Math.min(to, channel.length)
  let most = 0
  for (let at = from; at < end; at += 1) {
    const its = Math.abs(channel[at])
    if (its > most) most = its
  }
  return most
}

function silenceAround(
  channels: readonly Float32Array[],
  sampleRate: number,
  over: number,
): [number, number] {
  const { length } = channels[0]
  const heard = (at: number): boolean => channels.some((channel) => Math.abs(channel[at]) > over)
  let first = 0
  while (first < length && !heard(first)) first += 1
  let last = length
  while (last > first && !heard(last - 1)) last -= 1
  return [first / sampleRate, (length - last) / sampleRate]
}

/** The mean power from one frame to another, in all channels together. */
function powerIn(channels: readonly Float32Array[], from: number, to: number): number {
  let sum = 0
  for (const channel of channels) {
    for (let i = Math.max(0, from); i < to; i += 1) sum += channel[i] * channel[i]
  }
  return sum / (to - from)
}

/** How a sound ends. */
function endOf(
  channels: readonly Float32Array[],
  moment: number,
  instant: number,
): { endsUnder: number; stops: boolean; cut: boolean } {
  const { length } = channels[0]
  let most = 0
  for (let end = length; end > 0; end -= moment) {
    most = Math.max(most, powerIn(channels, end - moment, end))
  }
  const last = powerIn(channels, length - moment, length)
  const letOut = powerIn(channels, length - instant, length)
  const before = powerIn(channels, length - instant - moment, length - instant)
  const endsUnder = 10 * Math.log10(most / last)
  const stops = letOut > before * 10 ** (-LET_OUT_DB / 10)
  return {
    endsUnder: Math.min(endsUnder, 200),
    ...{ stops, cut: endsUnder < ENDS_UNDER_DB && stops },
  }
}

/** The frames at which a channel stands still at the peak. */
function flatsIn(channel: Float32Array, peak: number): number[] {
  const flats: number[] = []
  let run = 0
  let was = 0
  channel.forEach((x, frame) => {
    run = Math.abs(x) >= peak * 0.9999 && x === was ? run + 1 : 1
    was = x
    if (run === FLAT_SAMPLES && Math.abs(x) >= peak * 0.9999) flats.push(frame)
  })
  return flats
}

/** Some frames by the tenth of a second they are in: a file that was cut off all through has a great many. */
function inTenths(frames: readonly number[], sampleRate: number): SoundMeasures['flatAt'] {
  const tenths = new Map<number, number>()
  for (const frame of frames) {
    const tenth = Math.floor(frame / (HOP_SEC * sampleRate))
    tenths.set(tenth, (tenths.get(tenth) ?? 0) + 1)
  }
  return [...tenths].map(([tenth, count]) => ({ atSec: tenth * HOP_SEC, count }))
}
