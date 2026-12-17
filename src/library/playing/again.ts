// A note played again.
//
// The pitch does not change where a note is played twice, so the way through
// the pitches runs on over it as over one long note. A hammer or a pick is
// heard there plainly. A bow or a breath hardly is, and there several things are
// weighed together: how much more seems to begin at a place than anywhere else
// in this recording, how near a beat it is, and how long the run is for a single
// note beside the rest of them. The weights were fitted on lines whose notes are
// known, on half of them. A tongue or a gate leaves a gap of a hundredth of a
// second between two notes, and that is looked for in the wave itself: of 5,700
// places where no note begins, two have one.

import { nearBeats } from './begins'
import { type Ground, HOP_SEC } from './ground'
import { type Run } from './line'
import { diedAway, hzOf, LOWEST, type PitchMap } from './pitches'
import { type PlayingGrid } from './types'

const WEIGHTS = {
  always: -3.4,
  begins: 0.394,
  beside: 0.597,
  sixteenth: 0.42,
  eighth: 2.712,
  long: 2.065,
  /** Where beats are known, they say more of it than how long a run is. */
  longInBeats: -0.772,
  gap: 0.8,
  parted: -2,
}
/** Where so many of the notes end in silence, one that is played again does as well, and has been told. */
const PARTED = 0.8
/** Nothing as strong lies within so many moments of a place where a note begins again. */
const ALONE = 7
/** Moments that a note has at least, before it is played again and after. */
const SHORTEST = 6
/**
 * A gap is looked for in looks of so many seconds: how far the sound falls there from its loudest
 * so many half moments before and after.
 */
const LOOK_SEC = 0.01
const BORDERS = [5, 6, 7, 8] as const
/** A gap counts from so many dB on, up to so many, for a place this many moments from it. */
const GAP_DB = 8
const GAP_MOST_DB = 20
const GAP_NEAR = 4
/** A note is cut where it is at least this likely to be played again, as a log of odds: one time in three. */
const LEAST = -0.6

/** A run that may be the one before it played again. */
export interface Played extends Run {
  /** How likely it is to begin here, as a log of odds, where the same note sounds just before it. */
  readonly again?: number
}

/** The middle one of some values. */
function middleOf(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length > 0 ? sorted[sorted.length >> 1] : 0
}

/** At every moment of a run, by how many dB the sound falls there for that moment only. */
function gapsIn({ samples, rate }: Ground, { from, to, pitch }: Run): Float32Array {
  const half = 0.5 * rate * Math.max(LOOK_SEC, 1 / hzOf(LOWEST + pitch))
  const most = BORDERS[BORDERS.length - 1]
  const loud = Float32Array.from({ length: 2 * (to - from) + 2 * most }, (_, i) => {
    const middle = (from + (i - most) / 2) * HOP_SEC * rate
    const first = Math.max(0, Math.round(middle - half))
    const last = Math.min(samples.length, Math.round(middle + half))
    let sum = 0
    for (let k = first; k < last; k += 1) sum += samples[k] * samples[k]
    return 10 * Math.log10(sum / Math.max(1, last - first) + 1e-12)
  })
  return Float32Array.from({ length: to - from }, (_, h) => {
    const i = 2 * h + most
    const before = Math.max(...BORDERS.map((off) => loud[i - off]))
    const after = Math.max(...BORDERS.map((off) => loud[i + off]))
    return Math.min(before, after) - loud[i]
  })
}

/**
 * Runs of one pitch, cut where the note is played again. `begins` says how
 * likely something begins at each moment, with what the beats say of it in it.
 */
export function playedAgain(
  ground: Ground,
  map: PitchMap,
  runs: readonly Run[],
  begins: Float32Array,
  grid?: PlayingGrid,
): Played[] {
  const { hops } = map
  const ends = new Map(runs.map((run) => [run, diedAway(map, run.pitch, run.from, run.to)]))
  const lengthOf = (run: Run): number => (ends.get(run) ?? run.to) - run.from
  const gaps = runs.map((run) => gapsIn(ground, run))
  /** Where the note may begin again: where most is seen of a start, and where the deepest gap is. */
  const peaks = (run: Run, r: number): number[] => {
    const out: number[] = []
    const gap = (h: number): number => gaps[r][h - run.from] ?? 0
    for (let h = run.from + SHORTEST + 1; h < run.from + lengthOf(run) - SHORTEST + 1; h += 1) {
      let start = true
      let deepest = gap(h) > GAP_DB
      for (let n = h - ALONE; (start || deepest) && n <= h + ALONE; n += 1) {
        start &&= begins[Math.min(hops - 1, Math.max(0, n))] <= begins[h]
        deepest &&= gap(n) <= gap(h)
      }
      if (start || deepest) out.push(h)
    }
    return out
  }
  const gapNear = (h: number, { from }: Run, r: number): number => {
    const near = gaps[r].subarray(Math.max(0, h - from - GAP_NEAR), h - from + GAP_NEAR + 1)
    return Math.max(0, Math.min(GAP_MOST_DB, Math.max(...near)) - GAP_DB)
  }
  const seen = (h: number): number => begins[h] - nearBeats(h, grid).odds
  const places = runs.map(peaks)
  const often = middleOf(places.flat().map(seen))
  const length = middleOf(runs.map(lengthOf))
  const silences = runs.slice(0, -1).filter(({ to }) => map.silent[to]).length
  const parted = silences > PARTED * (runs.length - 1) ? WEIGHTS.parted : 0
  const oddsAt = (h: number, run: Run, r: number): number => {
    const { sixteenth, eighth } = nearBeats(h, grid)
    const { long: free, longInBeats } = WEIGHTS
    return (
      WEIGHTS.always +
      WEIGHTS.begins * seen(h) +
      WEIGHTS.beside * (seen(h) - often) +
      WEIGHTS.sixteenth * sixteenth +
      WEIGHTS.eighth * eighth +
      (free + (grid ? longInBeats : 0)) * Math.log(lengthOf(run) / length) +
      WEIGHTS.gap * gapNear(h, run, r) +
      parted
    )
  }
  return runs.flatMap((run, r) => {
    const cuts = places[r]
      .map((h) => ({ h, odds: oddsAt(h, run, r) }))
      .filter(({ odds }) => odds > LEAST)
    const starts: { h: number; odds?: number }[] = [{ h: run.from }, ...cuts]
    return starts.map(({ h, odds }, i) => ({
      ...run,
      from: h,
      to: starts[i + 1]?.h ?? run.to,
      ...(odds === undefined ? {} : { again: odds }),
    }))
  })
}
