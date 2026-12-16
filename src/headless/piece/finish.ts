// The last of a piece: it is brought to the loudness that was asked for, with
// no peak over the one that was. Where its peaks allow it that is one gain.
// Where they do not, a limiter holds them down.

import { TruePeakDetector } from '../../core/analysis/loudness'
import { type PlanarAudio } from '../../core/render/encode'
import { limitRendered } from '../../dsp/limit-rendered'
import { type JobRun } from '../jobs'
import { type PieceMix } from './format'
import { dbOf, gainOf, hear, HOP_SEC, loudnessOf } from './series'

/** A loudness this near to the one that was asked for is that one, in LU. */
const NEAR_LU = 0.5
/** How often the limiter is tried. What it takes from the loudness is only known once it has. */
const MOST_TRIES = 4
/** How far into the limiter the peaks are driven at most, in dB. Past it a mix is flattened and not louder. */
const MOST_DRIVE = 12
/** What a limiter hears of a piece that loops before its start, and after its end, in seconds. */
const BEFORE_SEC = 6
const AFTER_SEC = 0.1
/** Samples beside a sound that say what is between its first and its last ones. */
const BESIDE = 16

/** The highest peak of a tenth of a second, where it goes over some level. */
export interface PeakOver {
  readonly atSec: number
  /** How far it goes over it, in dB. */
  readonly over: number
}

/** A finished piece, and what was done to it. */
export interface Finished {
  readonly audio: PlanarAudio
  /** What all of it was turned up by, in dB. */
  readonly gainDb: number
  /** How far the peaks were over the one that was asked for, in dB, and were held down by. 0 when no limiter was needed. */
  readonly heldDb: number
  /** Where that was, and how far each was over it. Left out when no limiter was needed. */
  readonly held?: readonly PeakOver[]
  /** In LUFS. -Infinity when nothing is heard. */
  readonly loudness: number
  /** The highest peak between the samples, in dBTP. */
  readonly peak: number
  /**
   * How far the highest peak lay over the loudness before anything was done
   * here, in dB. The less it is the denser the mix is, and it is the same
   * however loud it was asked to be. Null when nothing is heard.
   */
  readonly overLoudness: number | null
}

/** `audio` at the loudness of `mix`, under its peak. One that goes `round` has its end before its start all the while. */
export async function finish(
  audio: PlanarAudio,
  mix: Pick<PieceMix, 'loudness' | 'peak'>,
  round: boolean,
  run: JobRun,
): Promise<Finished> {
  const before = loudnessOf(hear(audio).power)
  const peak = dbOf(truePeakOf(audio, round))
  if (before === -Infinity) {
    return { audio, gainDb: 0, heldDb: 0, loudness: before, peak, overLoudness: null }
  }

  const overLoudness = peak - before
  const wanted = mix.loudness - before
  if (peak + wanted <= mix.peak) {
    return {
      audio: turnedUp(audio, gainOf(wanted)),
      ...{ gainDb: wanted, heldDb: 0, loudness: mix.loudness, peak: peak + wanted },
      overLoudness,
    }
  }
  const most = mix.peak + MOST_DRIVE - peak
  let gainDb = Math.min(wanted, most)
  for (let tries = 1; ; tries += 1) {
    const limited = await limit(turnedUp(audio, gainOf(gainDb)), mix.peak, round, run)
    const loudness = loudnessOf(hear(limited).power)
    const missing = mix.loudness - loudness
    if (Math.abs(missing) > NEAR_LU && gainDb < most && tries < MOST_TRIES) {
      gainDb = Math.min(most, gainDb + missing)
      continue
    }
    // Between the samples a limiter can be a hair over what it was told.
    const reached = dbOf(truePeakOf(limited, round))
    const over = Math.max(0, reached - mix.peak)
    return {
      audio: over > 0 ? turnedUp(limited, gainOf(-over)) : limited,
      ...{ gainDb, heldDb: peak + gainDb - mix.peak },
      held: peaksOver(audio, gainOf(mix.peak - gainDb), round),
      ...{ loudness: loudness - over, peak: reached - over, overLoudness },
    }
  }
}

/** A sound once the limiter was over it. It may be changed where it lies. */
async function limit(
  audio: PlanarAudio,
  ceiling: number,
  round: boolean,
  run: JobRun,
): Promise<PlanarAudio> {
  const { channels, sampleRate } = audio
  const how = { ceiling, gain: 0, autoGain: 0 }
  if (!round) {
    await limitRendered(audio, how, run)
    return audio
  }
  const frames = channels[0].length
  const before = Math.round(BEFORE_SEC * sampleRate)
  const around = channels.map((channel) => {
    const sound = new Float32Array(before + frames + Math.round(AFTER_SEC * sampleRate))
    for (let i = 0; i < sound.length; i += 1) {
      sound[i] = channel[(((i - before) % frames) + frames) % frames]
    }
    return sound
  })
  await limitRendered({ channels: around, sampleRate }, how, run)
  return { sampleRate, channels: around.map((channel) => channel.slice(before, before + frames)) }
}

/** The highest peak of a sound between its samples, as a gain. One that goes round has none where it joins that is not one of its own. */
export function truePeakOf({ channels, sampleRate }: PlanarAudio, round: boolean): number {
  let peak = 0
  for (const channel of channels) {
    const detector = new TruePeakDetector(sampleRate)
    const [ends, starts] = besideOf(channel, round)
    detector.pushBlock(ends, ends.length, 0)
    peak = detector.pushBlock(channel, channel.length, peak)
    // What is between the last samples is only known once others have come after them.
    peak = detector.pushBlock(starts, starts.length, peak)
  }
  return peak
}

/** What is heard just before a sound begins, and just after it ends. */
const besideOf = (
  channel: Float32Array,
  round: boolean,
): [before: Float32Array, after: Float32Array] =>
  round
    ? [channel.slice(-BESIDE), channel.slice(0, BESIDE)]
    : [new Float32Array(BESIDE), new Float32Array(BESIDE)]

/** The peaks of a sound that go over a level, which is given as a gain: the highest of each tenth of a second. */
export function peaksOver(
  { channels, sampleRate }: PlanarAudio,
  level: number,
  round: boolean,
): PeakOver[] {
  const hop = Math.round(HOP_SEC * sampleRate)
  const { length } = channels[0]
  const peaks = new Map<number, { readonly at: number; readonly peak: number }>()
  for (const channel of channels) {
    const detector = new TruePeakDetector(sampleRate)
    const [ends, starts] = besideOf(channel, round)
    detector.pushBlock(ends, ends.length, 0)
    for (let from = 0; from < length; from += hop) {
      const tenth = channel.subarray(from, from + hop)
      let peak = detector.pushBlock(tenth, tenth.length, level)
      if (from + hop >= length) peak = detector.pushBlock(starts, starts.length, peak)
      if (peak <= level) continue
      // What is between two samples is only known a few later, so it can be of the tenth before.
      let at = Math.max(0, from - BESIDE)
      for (let i = at; i < from + tenth.length; i += 1) {
        if (Math.abs(channel[i]) > Math.abs(channel[at])) at = i
      }
      const its = Math.floor(at / hop)
      if (peak > (peaks.get(its)?.peak ?? 0)) peaks.set(its, { at, peak })
    }
  }
  return [...peaks.values()].map(({ at, peak }) => ({
    atSec: at / sampleRate,
    over: dbOf(peak / level),
  }))
}

const turnedUp = ({ channels, sampleRate }: PlanarAudio, gain: number): PlanarAudio => ({
  sampleRate,
  channels: channels.map((channel) => channel.map((x) => x * gain)),
})
