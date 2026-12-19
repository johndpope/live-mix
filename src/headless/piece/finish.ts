// The last of a piece: it is brought to the loudness that was asked for, with
// no peak over the one that was. Where its peaks allow it that is one gain.
// Where they do not, they are held down where they are (`hold.ts`), and it is
// told what that took from the lift of the piece.

import { TruePeakDetector, truePeakOf as peakOf } from '../../core/analysis/loudness'
import { type PlanarAudio } from '../../core/render/encode'
import { type JobRun } from '../jobs'
import { type PieceMix } from './format'
import { heldUp } from './hold'
import { dbOf, gainOf, hear, HOP_SEC, liftOf, loudnessOf } from './series'

/** A loudness this near to the one that was asked for is that one, in LU. */
const NEAR_LU = 0.5
/** How often its peaks are held at most. What that takes from the loudness is only known once it is done. */
const MOST_TRIES = 4
/** How far the peaks are held down at most, in dB. Past it a mix is flattened and not louder. */
const MOST_DRIVE = 12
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
  /** How far the peaks were over the one that was asked for, in dB, and were held down by. 0 when none was. */
  readonly heldDb: number
  /** Where that was, and how far each was over it. Left out when none was. */
  readonly held?: readonly PeakOver[]
  /** How much less its loudest two seconds stand over the softer half of it than before that, in dB. */
  readonly liftLostDb: number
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

/** What a piece comes to when it is turned up by some gain, and what it is then where its peaks were held down for that. */
interface Tried {
  readonly gainDb: number
  readonly loudness: number
  readonly held?: { readonly sound: PlanarAudio; readonly power: ArrayLike<number> }
}

/** `audio` at the loudness of `mix`, under its peak. One that goes `round` has its end before its start all the while. */
export async function finish(
  audio: PlanarAudio,
  mix: Pick<PieceMix, 'loudness' | 'peak'>,
  round: boolean,
  run: JobRun,
): Promise<Finished> {
  const { power } = hear(audio)
  const before = loudnessOf(power)
  const peak = dbOf(truePeakOf(audio, round))
  if (before === -Infinity) {
    return {
      audio,
      gainDb: 0,
      heldDb: 0,
      liftLostDb: 0,
      loudness: before,
      peak,
      overLoudness: null,
    }
  }

  const overLoudness = peak - before
  const byOneGain = (gainDb: number, loudness: number): Finished => ({
    audio: turnedUp(audio, gainOf(gainDb)),
    ...{ gainDb, heldDb: 0, liftLostDb: 0, loudness, peak: peak + gainDb, overLoudness },
  })
  const wanted = mix.loudness - before
  if (peak + wanted <= mix.peak) return byOneGain(wanted, mix.loudness)

  const away = (loudness: number): number => Math.abs(mix.loudness - loudness)
  const most = mix.peak + MOST_DRIVE - peak
  let gainDb = Math.min(wanted, most)
  // To hold a lone stroke far down can make a piece softer: what is soft counts too once no stroke stands far over it.
  let nearest: Tried = { gainDb: mix.peak - peak, loudness: before + mix.peak - peak }
  for (let tries = 1; tries <= MOST_TRIES; tries += 1) {
    const sound = await heldUp(audio, gainDb, mix.peak, round, run)
    const { power: left } = hear(sound)
    const loudness = loudnessOf(left)
    if (away(loudness) < away(nearest.loudness)) {
      nearest = { gainDb, loudness, held: { sound, power: left } }
    }
    if (away(loudness) <= NEAR_LU || gainDb >= most) break
    gainDb = Math.min(most, gainDb + mix.loudness - loudness)
  }

  const { held } = nearest
  if (!held) return byOneGain(nearest.gainDb, nearest.loudness)
  // Between the samples a peak can still be a hair over it.
  const reached = dbOf(truePeakOf(held.sound, round))
  const over = Math.max(0, reached - mix.peak)
  return {
    audio: over > 0 ? turnedUp(held.sound, gainOf(-over)) : held.sound,
    gainDb: nearest.gainDb,
    heldDb: peak + nearest.gainDb - mix.peak,
    held: peaksOver(audio, gainOf(mix.peak - nearest.gainDb), round),
    liftLostDb: liftOf(power) - liftOf(held.power),
    ...{ loudness: nearest.loudness - over, peak: reached - over, overLoudness },
  }
}

/** The highest peak of a sound between its samples, as a gain. One that goes round has none where it joins that is not one of its own. */
export const truePeakOf = ({ channels, sampleRate }: PlanarAudio, round: boolean): number =>
  peakOf(channels, sampleRate, round)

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
