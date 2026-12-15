// What the tests of cut recordings share: pieces of a loop and of a recording
// with no beat, recordings in which every frame and every stroke is known, and
// what is heard of them.

import { expect } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type PlanarAudio } from '../../core/render/encode'
import { type LoopFacts } from '../../library/fit'
import { planCut, type Run } from '../piece/cut-plan'
import { type RecordedCut } from '../piece/cuts'
import { layRecordings, type Recordings } from '../piece/recordings'
import { type FittedLoop } from '../piece/takes'
import { take, tone } from './piece-support'

export const RATE = 48_000
/** At 120 BPM, which is what the loops here are at. */
export const BEAT = RATE / 2

/** Eight beats as they are played in a piece at 120, or at another speed. */
export function eight(facts: Partial<LoopFacts> = {}, run: Partial<Run> = {}): FittedLoop {
  const loop = { beats: 8, seconds: 4, tempo: 120, hits: true, ...facts }
  const fitted = planCut(loop, { bpm: 120 }, { speed: 1, semitones: 0, ...run })
  if ('refused' in fitted) throw new Error(fitted.refused)
  return fitted
}

/** A piece of a loop that begins at `at` beats of the render, `from` one beat of it `to` another. */
export const beats = (
  [from, to]: readonly [number, number],
  at: number,
  more: Partial<RecordedCut> = {},
): RecordedCut => ({
  ...{ from, to, at: at * BEAT, frames: Math.abs(to - from) * BEAT },
  ...{ gain: 1, semitones: 0, loop: eight(), ...more },
})

/** A piece of a recording with no beat, all of it in seconds. */
export const seconds = (
  [from, to]: readonly [number, number],
  at: number,
  more: Partial<RecordedCut> = {},
): RecordedCut => ({
  ...{ from, to, at: at * RATE, frames: Math.abs(to - from) * RATE },
  ...{ gain: 1, semitones: 0, ...more },
})

/** One side of what is laid, as many seconds of it. */
export const laid = (recordings: Partial<Recordings>, lasts: number): Float32Array =>
  layRecordings({ takes: [], hits: [], held: [], ...recordings }, lasts * RATE, RATE).channels[0]

/** Noise that is another at each frame, so that what is heard can only be from one place. */
export function noise(lasts: number): PlanarAudio {
  const random = seededRandom(5, 'what is cut')
  return take(lasts, () => random() - 0.5)
}

/** Strokes at these seconds and silence between them: each is at its loudest at once, and gone after 0.2 s. */
export function struck(lasts: number, ...at: readonly number[]): PlanarAudio {
  const random = seededRandom(7, 'a stroke')
  const grain = Float32Array.from({ length: RATE / 5 }, () => 0.5 + random() / 2)
  const sound = new Float32Array(lasts * RATE)
  for (const sec of at) {
    grain.forEach((x, i) => {
      const level = 0.8 * Math.exp(-i / 2000) * (1 - i / grain.length)
      sound[(Math.round(sec * RATE) + i) % sound.length] += level * (i % 2 === 0 ? x : -x)
    })
  }
  return { channels: [sound], sampleRate: RATE }
}

/** A recording with a hum that goes on all through it. */
export function withHum(source: PlanarAudio, hz = 220): PlanarAudio {
  const hum = tone(hz, 0.2)
  source.channels[0].forEach((x, i, all) => {
    all[i] = x + hum(i / RATE)
  })
  return source
}

/** Whether it has the sound of `of` from a frame on, for `frames` of them. */
export function isThat(
  heard: Float32Array,
  at: number,
  of: (i: number) => number,
  [from, to]: readonly [number, number],
): void {
  let most = 0
  for (let i = from; i < to; i += 1) most = Math.max(most, Math.abs(heard[at + i] - of(i)))
  expect(most).toBeLessThan(1e-6)
}

/** The loudest it is from one frame to another. */
export const peak = (channel: Float32Array, from = 0, to = channel.length): number =>
  channel
    .subarray(Math.round(from), Math.round(to))
    .reduce((most, x) => Math.max(most, Math.abs(x)), 0)

/** How much of a recording is heard at a frame, when so much of it is noise. */
export const shareOf = (heard: Float32Array, at: number, of: Float32Array, from: number): number =>
  heard[at] / of[from]

/** The furthest it goes from one frame to the next. */
export const steepest = (channel: Float32Array): number =>
  channel.reduce((most, x, i) => Math.max(most, Math.abs(x - (channel[i - 1] ?? 0))), 0)
