// What a recording of somebody who speaks is like. People record a line with
// silence at both ends and each at a level of their own. In a game that silence
// is a pause nobody meant, and a voice that is louder than the one it answers
// sounds as if it stood nearer. So the silence is not played, and all lines are
// played at one level.
//
// A bake measures the level and writes it into the bank. Where it did not, it is
// measured here, once for each recording.

import { LoudnessAnalyzer, loudnessFromMeanSquare } from '../core/analysis/loudness'

/** How loud a line is to be, in LUFS, and by how many dB it is turned up for that at most. */
const SPOKEN = { loudness: -19, most: 40 } as const

/** How words are told from the room they were recorded in, from use. Times in seconds. */
const WORDS = {
  window: 0.01,
  /** How far under the loudest moment a word may be, in dB. */
  underDb: 35,
  /** Kept before the first word and after the last: a breath, and the end of an s. */
  before: 0.06,
  after: 0.15,
} as const

/** Where in a recording somebody speaks, in seconds. */
export interface Words {
  readonly from: number
  readonly seconds: number
}

/** The samples of a recording: what a game decoded, or what a bake read of a file. */
export interface Recorded extends Pick<
  AudioBuffer,
  'length' | 'sampleRate' | 'duration' | 'numberOfChannels'
> {
  getChannelData(channel: number): Float32Array
}

const words = new WeakMap<Recorded, Words>()
const gains = new WeakMap<Recorded, number>()

/** From the first word of a recording to the last, or all of it where there is no word. */
export function wordsOf(recording: Recorded): Words {
  const known = words.get(recording) ?? findWords(recording)
  words.set(recording, known)
  return known
}

/** The gain that brings a recording to the level of every other line, in dB. */
export function gainOf(recording: Recorded): number {
  const known = gains.get(recording) ?? findGain(recording)
  gains.set(recording, known)
  return known
}

function findWords(recording: Recorded): Words {
  const { length, sampleRate, duration } = recording
  const frames = Math.max(1, Math.round(WORDS.window * sampleRate))
  const powers = new Float64Array(Math.ceil(length / frames))
  for (let c = 0; c < recording.numberOfChannels; c += 1) {
    const samples = recording.getChannelData(c)
    for (let i = 0; i < length; i += 1) powers[Math.floor(i / frames)] += samples[i] * samples[i]
  }
  let loudest = 0
  for (const power of powers) loudest = Math.max(loudest, power)
  const least = loudest * 10 ** (-WORDS.underDb / 10)
  // One window by itself is a click. Two in a row are a word.
  let first = -1
  let last = -1
  for (let i = 1; i < powers.length; i += 1) {
    if (powers[i] < least || powers[i - 1] < least) continue
    if (first < 0) first = i - 1
    last = i
  }
  if (first < 0) return { from: 0, seconds: duration }
  const from = Math.max(0, (first * frames) / sampleRate - WORDS.before)
  const to = Math.min(duration, ((last + 1) * frames) / sampleRate + WORDS.after)
  return { from, seconds: to - from }
}

function findGain(recording: Recorded): number {
  const { sampleRate } = recording
  const { from, seconds } = wordsOf(recording)
  const [first, end] = [Math.round(from * sampleRate), Math.round((from + seconds) * sampleRate)]
  const left = recording.getChannelData(0).subarray(first, end)
  // What has one channel is heard on both sides.
  const right =
    recording.numberOfChannels > 1 ? recording.getChannelData(1).subarray(first, end) : left
  const analyzer = new LoudnessAnalyzer(sampleRate)
  analyzer.process(left, right)
  let loudness = analyzer.integrated
  if (loudness === -Infinity) {
    // Shorter than the windows loudness is measured in, or too soft for them.
    let power = 0
    for (let i = 0; i < left.length; i += 1) power += left[i] * left[i] + right[i] * right[i]
    loudness = loudnessFromMeanSquare(power / left.length)
  }
  return loudness === -Infinity ? 0 : Math.min(SPOKEN.most, SPOKEN.loudness - loudness)
}
