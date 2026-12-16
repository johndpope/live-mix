// Where a recording sounds, between the places where it rests.
//
// Loud is loud beside what was just heard: a room goes on after a phrase, and
// a soft phrase after a loud one is a phrase all the same. So a moment counts
// as a rest once it is far under the loudest of the last second or so, or down
// where the recording has its own noise.

import { type Ground, HOP_SEC, sampleAt } from './ground'

export interface Phrase {
  readonly fromSec: number
  readonly toSec: number
}

/** What is this far under the loudest of it all is a rest. */
const DEEPEST_DB = 50
/** And so is what is this far under what was just heard, which is forgotten by so much in a second. */
const UNDER_DB = 30
const FORGOTTEN_DB = 6
/** What is no more than this over the noise of the recording is a rest as well. */
const OVER_NOISE_DB = 8
/** Noise is what the softest of so many moments lie under. */
const SOFTEST = 0.05
/** What is shorter than this between two rests is no phrase. */
const SHORTEST_SEC = 0.05

/** The phrases, with rests shorter than `restSec` left inside them. */
export function phrasesOf(ground: Ground, restSec: number): Phrase[] {
  const { samples, hops, seconds } = ground
  const levels = new Float32Array(hops)
  let loudest = -Infinity
  for (let h = 0; h < hops; h += 1) {
    let power = 0
    const from = sampleAt(ground, h)
    const to = Math.min(samples.length, sampleAt(ground, h + 1))
    for (let i = from; i < to; i += 1) power += samples[i] * samples[i]
    levels[h] = 10 * Math.log10(power / Math.max(1, to - from) + 1e-12)
    loudest = Math.max(loudest, levels[h])
  }
  if (!(loudest > -100)) return []
  const noise = Float32Array.from(levels).sort()[Math.floor(SOFTEST * (hops - 1))]
  // Where it never rests, its softest moments are no noise.
  const floor = Math.max(loudest - DEEPEST_DB, Math.min(loudest - UNDER_DB, noise + OVER_NOISE_DB))
  const rest = Math.round(restSec / HOP_SEC)
  const found: { from: number; to: number }[] = []
  let heard = -Infinity
  for (let h = 0; h < hops; h += 1) {
    heard = Math.max(levels[h], heard - FORGOTTEN_DB * HOP_SEC)
    if (levels[h] < floor || levels[h] < heard - UNDER_DB) continue
    const last = found[found.length - 1]
    if (last && h - last.to < rest) last.to = h + 1
    else found.push({ from: h, to: h + 1 })
  }
  const least = SHORTEST_SEC / HOP_SEC
  const long = found.filter(({ from, to }) => to - from >= least)
  return (long.length > 0 ? long : found).map(({ from, to }) => ({
    fromSec: from * HOP_SEC,
    toSec: Math.min(seconds, to * HOP_SEC),
  }))
}
