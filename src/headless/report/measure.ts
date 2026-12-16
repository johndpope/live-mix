// What a finished sound measures, whatever made it: a piece, a sound effect
// or a file from anywhere. It is plain data in and plain data out, so a thread
// of its own can do it while another one answers.

import { measure, type Measurement } from '../../analysis'
import { LOUDNESS_OFFSET_LU } from '../../core/analysis/loudness'
import { type PlanarAudio } from '../../core/render/encode'
import { bandsOf } from '../piece/bands'
import { hear } from '../piece/series'
import { loudestPower } from '../sound/loudness'

export interface MeasureJob {
  /** In one channel or two. */
  readonly audio: PlanarAudio
  /** Set for one that goes round: it has no end, and what is at its join is heard over it. */
  readonly round?: boolean
}

export interface SoundMeasures {
  readonly whole: Measurement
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
  /** Whether it stops while it is still loud, with nothing that lets it out. */
  readonly cut: boolean
  /** How often it is flat at its peak, at full scale: what lay over it is lost. */
  readonly flats: number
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
export function measureSound({ audio, round = false }: MeasureJob): SoundMeasures {
  const { channels, sampleRate } = audio
  const [left, right = new Float32Array(left.length)] = channels
  const both = { sampleRate, channels: [left, right] }
  // As `measure` does: what one channel holds is heard once, and in two it adds up.
  const loudest = loudestPower([left, right], sampleRate, round) * 2
  const peak = channels.reduce((most, channel) => Math.max(most, peakIn(channel)), 0)
  return {
    whole: measure(channels, sampleRate),
    power: hear(both).power,
    bands: bandsOf(both),
    loudest: loudest > 0 ? LOUDNESS_OFFSET_LU + 10 * Math.log10(loudest) : null,
    silence: silenceAround(channels, sampleRate, peak * SILENT_UNDER),
    ...(round || peak === 0
      ? { endsUnder: null, cut: false }
      : endOf(channels, Math.round(MOMENT_SEC * sampleRate), Math.round(INSTANT_SEC * sampleRate))),
    flats: peak < FULL ? 0 : channels.reduce((sum, channel) => sum + flatsIn(channel, peak), 0),
  }
}

const peakIn = (channel: Float32Array): number => {
  let most = 0
  for (const x of channel) most = Math.max(most, Math.abs(x))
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
): { endsUnder: number; cut: boolean } {
  const { length } = channels[0]
  let most = 0
  for (let end = length; end > 0; end -= moment) {
    most = Math.max(most, powerIn(channels, end - moment, end))
  }
  const last = powerIn(channels, length - moment, length)
  const letOut = powerIn(channels, length - instant, length)
  const before = powerIn(channels, length - instant - moment, length - instant)
  const endsUnder = 10 * Math.log10(most / last)
  return {
    endsUnder: Math.min(endsUnder, 200),
    cut: endsUnder < ENDS_UNDER_DB && letOut > before * 10 ** (-LET_OUT_DB / 10),
  }
}

/** How often a channel stands still at the peak. */
function flatsIn(channel: Float32Array, peak: number): number {
  let flats = 0
  let run = 0
  let was = 0
  for (const x of channel) {
    run = Math.abs(x) >= peak * 0.9999 && x === was ? run + 1 : 1
    was = x
    if (run === FLAT_SAMPLES && Math.abs(x) >= peak * 0.9999) flats += 1
  }
  return flats
}
