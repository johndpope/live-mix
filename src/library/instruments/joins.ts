// How a note sounds where it goes round: what the sampler makes of the end of
// the stretch and of what leads into its beginning, and whether anything moves
// there that does not move in the recording by itself.

import { type Moments, seenAs, type Track, trackOf } from './moments'

/** A stretch that a note goes round in, in frames of its recording. */
export interface Stretch {
  readonly start: number
  /** One past its last frame. */
  readonly end: number
  /** Over how many of its last frames it runs into what leads up to its start. */
  readonly fade: number
}

/** A move is what a stretch of so many moments does against the one before it. */
const SPANS = [3, 12, 50]
export const REACH = SPANS[SPANS.length - 1]
/** What is taken to go unnoticed, over each of those spans: in dB of the level, in dB of the bands and in cents. */
const UNNOTICED = { level: [0.7, 0.6, 0.6], bands: [1.2, 1, 1], pitch: [5, 4, 3] }
/** What the recording does by itself is what it stays under for so much of its time. */
const USUAL = 0.95
/** A band so far under the strongest counts for nothing, in dB, and one that is ten times as strong counts twice as much. */
const [COUNTS_DB, LOUDNESS] = [35, 0.3]

/** The largest moves of each kind over each span. */
export interface Moves {
  readonly level: readonly number[]
  readonly bands: readonly number[]
  readonly pitch: readonly number[]
}

/** How much each band counts. They add up to 1. */
export function countsOf({ bands, count }: Track, bandCount: number): Float64Array {
  const means = new Float64Array(bandCount)
  for (let m = 0; m < count; m += 1)
    for (let b = 0; b < bandCount; b += 1) means[b] += bands[m * bandCount + b] / count
  const most = means.reduce((top, mean) => Math.max(top, mean), -Infinity)
  const counts = means.map((mean) =>
    mean < most - COUNTS_DB ? 0 : 10 ** (((mean - most) / 10) * LOUDNESS),
  )
  const sum = counts.reduce((total, count) => total + count, 0)
  return counts.map((count) => count / sum)
}

/** What moves from each moment on, over each span: `top` picks one figure out of all of them. */
function movesOf(track: Track, counts: Float64Array, top: (moves: Float64Array) => number): Moves {
  const { count, level, bands, pitch } = track
  const bandCount = counts.length
  const levels = summed(level, 1)
  const bandSums = summed(bands, bandCount)
  const pitches = pitch && summed(pitch, 1)
  const over = (span: number, move: (m: number) => number): number =>
    top(Float64Array.from({ length: Math.max(0, count - 2 * span + 1) }, (_, i) => move(i + span)))
  const one = (sums: Float64Array, span: number) => (m: number) =>
    Math.abs(sums[m + span] - 2 * sums[m] + sums[m - span]) / span
  return {
    level: SPANS.map((span) => over(span, one(levels, span))),
    bands: SPANS.map((span) =>
      over(span, (m) => {
        let sum = 0
        const [after, at, before] = [(m + span) * bandCount, m * bandCount, (m - span) * bandCount]
        for (let b = 0; b < bandCount; b += 1)
          sum +=
            counts[b] *
            ((bandSums[after + b] - 2 * bandSums[at + b] + bandSums[before + b]) / span) ** 2
        return Math.sqrt(sum)
      }),
    ),
    pitch: pitches ? SPANS.map((span) => over(span, one(pitches, span))) : [],
  }
}

function summed(values: Float64Array, width: number): Float64Array {
  const sums = new Float64Array(values.length + width)
  for (let i = 0; i < values.length; i += 1) sums[i + width] = sums[i] + values[i]
  return sums
}

/** How much a note moves by itself, and never less than what goes unnoticed. */
export function usualMoves(track: Track, counts: Float64Array): Moves {
  const own = movesOf(track, counts, (moves) => {
    const sorted = moves.sort()
    return sorted.length > 0 ? sorted[Math.floor(USUAL * (sorted.length - 1))] : 0
  })
  const least = (kind: keyof Moves): number[] =>
    own[kind].map((move, i) => Math.max(move, UNNOTICED[kind][i]))
  return { level: least('level'), bands: least('bands'), pitch: least('pitch') }
}

/** The largest move of a track against what is usual: up to 1 nothing moves that does not move anyway. */
export function strangeness(track: Track, counts: Float64Array, usual: Moves): number {
  const own = movesOf(track, counts, (moves) =>
    moves.reduce((most, move) => Math.max(most, move), 0),
  )
  const kinds = ['level', 'bands', 'pitch'] as const
  return Math.max(...kinds.flatMap((kind) => own[kind].map((move, i) => move / usual[kind][i])))
}

/** How alike two parts of a wave are, as the sampler finds it before it runs one into the other: 0 to 1. */
export function alikeIn(wave: Float32Array, { start, end, fade }: Stretch): number {
  let [both, one, other] = [0, 0, 0]
  for (let k = 0; k < 256; k += 1) {
    const at = Math.floor((k * fade) / 256)
    const [a, b] = [wave[end - fade + at], wave[start - fade + at]]
    both += a * b
    one += a * a
    other += b * b
  }
  const most = Math.sqrt(one * other)
  return most > 0 ? Math.min(1, Math.max(0, both / most)) : 1
}

const gainOf = (a: number, alike: number): number =>
  1 / Math.sqrt(1 - 2 * a * (1 - a) * (1 - alike))

/** A join as it is found among the moments of a note: where it is, how far back it goes, and how many frames it is moved. */
export interface Join {
  readonly end: number
  readonly back: number
  readonly fade: number
  readonly shift: number
  readonly alike: number
}

/** What a note does around a join, worked out of its moments alone. */
export function joined(note: Moments, join: Join): Track {
  const { end, back, fade, shift, alike } = join
  const { channels, bandCount, kept, turns } = note
  const all = kept.length * channels
  const first = end - fade - REACH
  const count = fade + 2 * REACH
  const [re, im] = [new Float32Array(count * all), new Float32Array(count * all)]
  const rest = new Float64Array(count * bandCount)
  const [cos, sin] = [
    turns.map((turn) => Math.cos(turn * shift)),
    turns.map((turn) => Math.sin(turn * shift)),
  ]
  for (let j = 0; j < count; j += 1) {
    const at = first + j
    const a = Math.min(1, Math.max(0, (at - (end - fade)) / Math.max(1, fade)))
    const g = gainOf(a, alike)
    const [stays, comes] = [a < 1 ? g * (1 - a) : 0, a > 0 ? g * a : 0]
    const [here, there] = [at * all, (at - back) * all]
    for (let n = 0; n < all; n += 1) {
      const p = n % kept.length
      let [x, y] = [0, 0]
      if (stays > 0) {
        x = stays * note.re[here + n]
        y = stays * note.im[here + n]
      }
      if (comes > 0) {
        const [u, v] = [note.re[there + n], note.im[there + n]]
        x += comes * (u * cos[p] + v * sin[p])
        y += comes * (v * cos[p] - u * sin[p])
      }
      re[j * all + n] = x
      im[j * all + n] = y
    }
    for (let b = 0; b < bandCount; b += 1)
      rest[j * bandCount + b] =
        (stays > 0 ? stays ** 2 * note.rest[at * bandCount + b] : 0) +
        (comes > 0 ? comes ** 2 * note.rest[(at - back) * bandCount + b] : 0)
  }
  return trackOf(note, { re, im, rest, channels, count })
}

/** The same out of its samples: what the sampler plays around the end of a loop. */
export function played(
  note: Moments,
  channels: readonly Float32Array[],
  { start, end, fade }: Stretch,
): Track {
  const alike = fade > 1 ? alikeIn(channels[0], { start, end, fade }) : 1
  const beyond = REACH * note.hop + note.size / 2
  const first = end - fade - beyond
  const length = end - start
  const gains = Float32Array.from({ length: fade }, (_, i) => gainOf(i / fade, alike))
  const sound = channels.map((wave) => {
    const out = new Float32Array(fade + 2 * beyond)
    for (let i = 0; i < out.length; i += 1) {
      const at = first + i
      const into = i - beyond
      if (at >= end) out[i] = wave[start + ((at - end) % length)]
      else if (into <= 0 || fade < 2) out[i] = at < 0 ? 0 : wave[at]
      else {
        const a = into / fade
        out[i] = gains[into] * ((1 - a) * wave[at] + a * wave[at - length])
      }
    }
    return out
  })
  const count = Math.floor((fade + 2 * REACH * note.hop) / note.hop)
  return seenAs(note, sound, { from: note.size / 2, count })
}
