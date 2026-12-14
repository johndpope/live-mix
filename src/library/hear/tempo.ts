// The tempo of what keeps time.
//
// A sound that goes round nearly always holds a whole number of beats, so its
// length leaves only a handful of tempos to choose from, each of them exact.
// The hits say which: on the right one they fall on beats, halves and
// quarters, from the first moment of the file on. Where they fall on none of
// them, the sound was cut out of something longer or keeps no time, and the
// spaces between its hits alone are asked.

import { estimateTempo, onsetEnvelope, pickOnsets } from '../../core/analysis/onsets'
import { type Heard } from '../types'

/** The counts of beats a loop may hold. */
const COUNTS = [1, 2, 4, 8, 16, 32, 64, 3, 6, 12, 24, 48]
const SLOWEST = 50
const FASTEST = 200
/** Half and double sound alike, so of the two the one in this octave is taken. */
const USUAL_SLOWEST = 80
const USUAL_FASTEST = 160
/** Threes are rarer than twos and fours, and take more to be believed. */
const THREES = 0.78
/** How far from its place in the beat a hit still counts, in seconds: what a deviation is. */
const LOOSE_SEC = 0.012
/** The places in a beat, as a share of it, and what a hit there is worth. */
const PLACES: readonly (readonly [at: number, worth: number])[] = [
  [0, 1],
  [1 / 2, 0.8],
  [1 / 4, 0.6],
  [3 / 4, 0.6],
  [1 / 3, 0.5],
  [2 / 3, 0.5],
  [1, 1],
]
/** The first beat may lie this late in the file, in seconds: a moment before the hit, or a slow attack. */
const LATE_SEC = [0, 0.01, 0.02, 0.03, 0.04]
/** Hits thrown down by chance are worth this much on the best of the tempos. */
const BY_CHANCE = 0.4
/** A hit this soon is the start of the sound and says nothing of its beats, in seconds. */
const AT_START_SEC = 0.05

export interface Hit {
  readonly sec: number
  /** How far the level rises there, on a scale the ear would draw. */
  readonly strength: number
}

/** Where a sound is struck, and how hard. */
export function hitsOf(channels: readonly Float32Array[], rate: number): Hit[] {
  const envelope = onsetEnvelope(channels, rate)
  if (!envelope) return []
  const { hop, frames, compressed } = envelope
  return pickOnsets(envelope, rate).map((sec) => {
    const at = Math.floor((sec * rate) / hop)
    let strength = 0
    for (const band of compressed) {
      let before = at === 0 ? 0 : Infinity
      for (let n = Math.max(0, at - 3); n < at; n += 1) before = Math.min(before, band[n])
      let after = 0
      for (let n = at; n < Math.min(frames, at + 5); n += 1) after = Math.max(after, band[n])
      strength += Math.max(0, after - before) / compressed.length
    }
    return { sec, strength }
  })
}

/** How well hits fall on the beats of a tempo, 0 to 1, the first beat being at `first`. */
function worthAt(hits: readonly Hit[], beatSec: number, first: number): number {
  let sum = 0
  let all = 0
  for (const { sec, strength } of hits) {
    const beat = (sec - first) / beatSec
    const phase = beat - Math.floor(beat)
    let best = 0
    for (const [at, worth] of PLACES) {
      const off = ((phase - at) * beatSec) / LOOSE_SEC
      best = Math.max(best, worth * Math.exp(-0.5 * off * off))
    }
    sum += strength * best
    all += strength
  }
  return all > 0 ? sum / all : 0
}

export interface Round {
  readonly bpm: number
  readonly beats: number
  /** How much better its hits fall on those beats than by chance: the more hits, the more it says. */
  readonly evidence: number
}

/** The whole number of beats that the length of a sound holds best, or undefined with no hits to ask. */
export function roundOf(hits: readonly Hit[], seconds: number): Round | undefined {
  if (hits.length < 2) return undefined
  const bpmOf = (beats: number): number => (60 * beats) / seconds
  let best = { beats: 0, worth: 0, first: 0 }
  let most = 0
  for (const beats of COUNTS) {
    const bpm = bpmOf(beats)
    if (bpm < SLOWEST || bpm > FASTEST) continue
    const outside = Math.max(0, Math.log2(USUAL_SLOWEST / bpm), Math.log2(bpm / USUAL_FASTEST))
    const likely = (beats % 3 === 0 ? THREES : 1) * (1 - outside / 2)
    for (const first of LATE_SEC) {
      const worth = worthAt(hits, seconds / beats, first)
      if (worth * likely <= most) continue
      most = worth * likely
      best = { beats, worth, first }
    }
  }
  if (best.beats === 0) return undefined
  const telling = hits[0].sec < AT_START_SEC ? hits.slice(1) : hits
  const worth = worthAt(telling, seconds / best.beats, best.first)
  const evidence = (worth - BY_CHANCE) * Math.sqrt(telling.length)
  let { beats } = best
  if (bpmOf(beats) < USUAL_SLOWEST && COUNTS.includes(2 * beats)) beats *= 2
  if (bpmOf(beats) >= USUAL_FASTEST && COUNTS.includes(beats / 2)) beats /= 2
  return { bpm: bpmOf(beats), beats, evidence }
}

/** A sound goes round on its beats when its hits say so by this much: one cut out anywhere seldom does. */
const GOES_ROUND = 0.5

/**
 * The tempo of a sound, with the beats it holds when it goes round on them, or
 * null where nothing keeps time.
 */
export function tempoOf(
  hits: readonly Hit[],
  seconds: number,
  round: Round | undefined,
): Heard<{ readonly bpm: number; readonly beats: number | null }> | null {
  if (round && round.evidence > GOES_ROUND) {
    // Such a tempo is hardly ever wrong but for its octave, which it has in three of four.
    const sure = 0.75 * Math.min(1, round.evidence / 0.8)
    return { value: { bpm: round.bpm, beats: round.beats }, sure }
  }
  const free = estimateTempo(
    hits.map(({ sec }) => sec),
    seconds,
  )
  if (!free || free.confidence < 0.7) return null
  let { bpm } = free
  if (bpm < USUAL_SLOWEST) bpm *= 2
  if (bpm >= USUAL_FASTEST) bpm /= 2
  return { value: { bpm, beats: null }, sure: 0.65 * free.confidence }
}
