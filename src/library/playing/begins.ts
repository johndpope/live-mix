// How likely a note begins at each moment.
//
// Where a note begins, the wave does not go on as it did, highs come in that
// were not there, and all parts of the spectrum step up at once. None of these
// says it alone: a vibrato breaks the wave as well, and a room hides a step.
// So they are weighed together. The weights were fitted on recorded lines of
// 23 instruments, on half of the files, and what counts most is how much worse
// the wave goes on here than it does in the half second around. While a pitch
// moves, as in a vibrato, its partials go from one part of the spectrum to the
// next, and all of these say more than there is.

import { brokenOf } from './broken'
import { type Ground, HOP_SEC, topBetween } from './ground'
import { type Run } from './line'
import { trackOf } from './notes'
import { PITCHES, type PitchMap } from './pitches'
import { type Bands } from './signs'
import { type PlayingGrid } from './types'

const WEIGHTS = {
  highs: 0.844,
  wide: 0.746,
  own: -1.533,
  broken: 0.95,
  beside: 0.935,
  sixteenth: 2.735,
  eighth: 3.205,
  rest: -14.5,
  down: 0.402,
  up: 0.418,
  moves: -6.5,
  always: -5.639,
}
/** A pitch that goes further than this in the moments around is on its way to another note, in semitones. */
const WAVES = 0.7
/** A vibrato moves all the time, an attack for a moment only: so many moments on either side are asked as well. */
const WAVING = 12

/** Beside a sixteenth or an eighth of the beats by so much, a moment is hardly on it any more. */
const NEAR_SEC = 0.025
/** What is seen of a start comes this much after it. */
const SEEN_SEC = 0.02
/** What is taken where no beats are known: what it comes to on average where they are. */
const ANYWHERE = { sixteenth: 0.28, eighth: 0.14 } as const

/** How near a moment is to the sixteenths and the eighths of the beats, 0 to 1, and what that says of a start. */
export function nearBeats(
  hop: number,
  grid: PlayingGrid | undefined,
): { readonly sixteenth: number; readonly eighth: number; readonly odds: number } {
  const near = (unit: number): number => {
    const place = (hop * HOP_SEC - SEEN_SEC) / unit
    return Math.exp(-((((place - Math.round(place)) * unit) / NEAR_SEC) ** 2))
  }
  const { sixteenth, eighth } = grid
    ? { sixteenth: near(15 / grid.bpm), eighth: near(30 / grid.bpm) }
    : ANYWHERE
  const odds = WEIGHTS.sixteenth * sixteenth + WEIGHTS.eighth * eighth
  return { sixteenth, eighth, odds }
}

/** A start is looked for from so many moments before the place where the pitch changes to so many after it. */
const BACK = 2
const ON = 2

/**
 * Where a note that was found at `hop` begins, between the moments: where the
 * most is seen of a start near there. The pitch is told from looks so long that
 * they see a note before it is there, by 20 to 40 ms.
 */
export function startNear(
  begins: Float32Array,
  hop: number,
  most: number,
  round: boolean,
  grid?: PlayingGrid,
): number {
  const { length } = begins
  // What the beats say is left out, or every note would be put on them.
  const seen = (h: number): number => {
    const at = round ? (h + length) % length : Math.min(length - 1, Math.max(0, h))
    return begins[at] - nearBeats(at, grid).odds
  }
  let best = hop
  for (let h = hop - BACK; h <= hop + Math.min(ON, most); h += 1) if (seen(h) > seen(best)) best = h
  return Math.max(0, best + topBetween(seen(best - 1), seen(best), seen(best + 1)))
}

/** The middle one of the values around each place. */
function middles(values: Float32Array, reach: number, round: boolean): Float32Array {
  const n = values.length
  const out = new Float32Array(n)
  const around: number[] = []
  for (let i = 0; i < n; i += 1) {
    around.length = 0
    for (let k = i - reach; k <= i + reach; k += 1) {
      const at = round ? ((k % n) + n) % n : Math.min(n - 1, Math.max(0, k))
      around.push(values[at])
    }
    around.sort((a, b) => a - b)
    out[i] = around[reach]
  }
  return out
}

export function beginsOf(
  ground: Ground,
  map: PitchMap,
  { bands, level, highs }: Bands,
  runs: readonly Run[],
  tuning: number,
  grid?: PlayingGrid,
): Float32Array {
  const { hops, round } = ground
  const pitch = new Int16Array(hops).fill(-1)
  const track = new Float32Array(hops)
  const moves = new Float32Array(hops)
  for (const run of runs) {
    pitch.fill(run.pitch, run.from, run.to)
    track.set(trackOf(map, run, tuning), run.from)
    for (let h = run.from + 2; h < run.to - 2; h += 1) {
      moves[h] = Math.abs(track[h + 2] - track[h - 2])
    }
  }
  const waving = middles(moves, WAVING, round)
  for (let h = 0; h < hops; h += 1) {
    moves[h] = Math.min(moves[h], Math.max(0, 2 * WAVES - moves[h]), waving[h])
  }
  const broken = brokenOf(ground, track)
  const usual = middles(broken, 25, round)
  const where = (h: number): number =>
    round ? ((h % hops) + hops) % hops : Math.min(hops - 1, Math.max(0, h))
  let loudest = 1e-12
  for (const value of map.level) if (value > loudest) loudest = value
  const total = new Float32Array(hops)
  for (let h = 0; h < hops; h += 1) {
    let sum = 0
    for (let b = 0; b < bands; b += 1) sum += 10 ** (level[h * bands + b] / 10)
    total[h] = 10 * Math.log10(sum + 1e-9)
  }
  const out = new Float32Array(hops)
  for (let h = 0; h < hops; h += 1) {
    const rows = [-4, -3, -2, -1, 0, 1, 2, 3].map((off) => where(h + off) * bands)
    let high = 0
    let wide = 0
    for (let b = 0; b < bands; b += 1) {
      if (b >= highs) {
        const step = level[rows[5] + b] - Math.max(level[rows[2] + b], level[rows[3] + b])
        high += Math.min(20, Math.max(0, step)) / (bands - highs)
      }
      const after = level[rows[5] + b] + level[rows[6] + b] + level[rows[7] + b]
      const before = level[rows[0] + b] + level[rows[1] + b] + level[rows[2] + b]
      wide += Math.min(15, Math.max(0, (after - before) / 3)) / bands
    }
    const p = pitch[h]
    let own = 0
    if (p >= 0) {
      const at = (off: number): number =>
        10 * Math.log10(map.level[where(h + off) * PITCHES + p] / loudest + 1e-5)
      own = Math.max(at(2), at(4), at(6)) - Math.min(at(-2), at(-1), at(0))
    }
    let after = 0
    let before = 0
    for (let k = 2; k <= 6; k += 1) {
      after += total[where(h + k)] / 5
      before += total[where(h - k)] / 5
    }
    const step = after - before
    out[h] =
      WEIGHTS.always +
      WEIGHTS.highs * Math.sqrt(Math.min(12, high)) +
      WEIGHTS.wide * Math.min(10, wide) +
      WEIGHTS.own * Math.max(-3, Math.min(4, own)) +
      WEIGHTS.broken * broken[h] +
      WEIGHTS.beside * (broken[h] - usual[h]) +
      nearBeats(h, grid).odds +
      WEIGHTS.down * Math.max(-15, Math.min(0, step)) +
      WEIGHTS.up * Math.max(0, Math.min(12, step)) +
      WEIGHTS.moves * moves[h] +
      (p < 0 ? WEIGHTS.rest : 0)
  }
  return out
}
