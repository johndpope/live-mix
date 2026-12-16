// Where in the beats things fall: what a recording counts in, and how far from
// that it is played.
//
// Nobody plays on the grid. A bow speaks late, a drummer leans back, and every
// second sixteenth of a swung pattern comes after its place. What is written
// down is the place that was meant, and how far off it was played is said
// beside it. So one step is looked for that all of it stands on, together with
// how late it is as a whole and how much of a pair of steps the first one
// takes. A finer step always fits better, so it has to be worth its price.

import { type PlayingGrid } from './types'

/** Something that begins, and how sure it is that it does. */
export interface Moment {
  readonly atSec: number
  readonly sure: number
}

/** How a recording is counted. */
export interface Count {
  /** The step it counts in, in beats. */
  readonly step: number
  /** How many of them a bar has, and how many all of it. */
  readonly perBar: number
  readonly steps: number
  /** The share of a pair of steps that the first one takes: 0.5 is straight. */
  readonly swing: number
  /** How far it lies behind its places, in seconds: under 0 for before them. */
  readonly lateSec: number
  /** How far from there the moments are, either way, on average. */
  readonly looseSec: number
  /** How many of them are nowhere near a step: they are played between two. */
  readonly between: number
  /** The step each moment stands on, in the order they were given in. */
  readonly places: readonly number[]
}

/** The steps that are tried, in beats, and what each costs, in moments that are off their place. */
const STEPS: readonly (readonly [step: number, price: number])[] = [
  [1, 0],
  [1 / 2, 0.3],
  [1 / 4, 0.7],
  [1 / 3, 0.9],
]
/** A moment this far from its place is off it. */
const OFF_SEC = 0.035
/**
 * How late all of it may be, up to 70 ms either way: the least first, so that of
 * two that fit alike it is that one. In quick steps it is no more than half of
 * one, since from there on it stands on the next.
 */
const LATE_SEC = Array.from(
  { length: 29 },
  (_, i) => (i % 2 === 0 ? -0.005 : 0.005) * ((i + 1) >> 1),
)
/** Pairs of these steps may be swung, from a little to as far as a shuffle goes. */
const SWUNG = [1 / 2, 1 / 4]
const LEAST_SWING = 0.53
const MOST_SWING = 0.72
const SWING_STEP = 0.01
const SWING_PRICE = 0.4
/** A pair of which the first takes this much is a dotted one, and that stands on finer steps. */
const DOTTED = 0.75
/**
 * It is swung where at least this share of the second ones lead to something on
 * the next pair: notes that are early here and late there look swung as well.
 */
const LEADING = 0.5

const NEAR = 1e-6

/** Where a chord may change, in beats: on each of them, or on halves or quarters where a bar has no whole number of beats. */
export const chordStepOf = ({ beatsPerBar }: PlayingGrid): number =>
  [1, 1 / 2].find((step) => Number.isInteger(beatsPerBar / step)) ?? 1 / 4

interface Fit {
  readonly step: number
  readonly swing: number
  readonly lateSec: number
  readonly cost: number
}

/** The place a moment is nearest to, in steps, and how far from it, in beats. */
function placeOf(beat: number, step: number, swing: number): { place: number; off: number } {
  if (swing === 0.5) {
    const place = Math.round(beat / step)
    return { place, off: beat - place * step }
  }
  const pair = Math.floor(beat / (2 * step))
  const within = beat - 2 * step * pair
  const second = 2 * step * swing
  if (within < second / 2) return { place: 2 * pair, off: within }
  if (within < step + second / 2) return { place: 2 * pair + 1, off: within - second }
  return { place: 2 * pair + 2, off: within - 2 * step }
}

/** What all of it counts in. */
export function countOf(moments: readonly Moment[], grid: PlayingGrid): Count {
  const beatSec = 60 / grid.bpm
  const whole = (step: number): boolean => {
    const perBar = grid.beatsPerBar / step
    return Math.abs(perBar - Math.round(perBar)) < NEAR
  }
  const costOf = (step: number, swing: number, lateSec: number): number => {
    let sum = 0
    for (const { atSec, sure } of moments) {
      const { off } = placeOf((atSec - lateSec) / beatSec, step, swing)
      sum += sure * Math.min(1, ((off * beatSec) / OFF_SEC) ** 2)
    }
    return sum
  }
  const none: Fit = { step: 1 / 4, swing: 0.5, lateSec: 0, cost: Infinity }
  let straight = none
  let swung = none
  for (const [step, price] of STEPS) {
    if (!whole(step)) continue
    const swings = [0.5]
    if (SWUNG.includes(step)) {
      for (let swing = LEAST_SWING; swing < MOST_SWING + NEAR; swing += SWING_STEP)
        swings.push(swing)
    }
    const lates = LATE_SEC.filter((late) => Math.abs(late) <= (step * beatSec) / 2)
    for (const swing of swings) {
      for (const late of lates) {
        const cost = costOf(step, swing, late) + price + (swing === 0.5 ? 0 : SWING_PRICE)
        const fit = { step, swing, lateSec: late, cost }
        if (swing === 0.5 && cost < straight.cost - NEAR) straight = fit
        if (swing !== 0.5 && cost < swung.cost - NEAR) swung = fit
      }
    }
  }
  const even = settled(moments, grid, straight)
  if (swung.cost >= straight.cost) return even
  const count = settled(moments, grid, swung)
  const taken = new Set(count.places)
  const second = count.places.filter((place) => place % 2 !== 0)
  const leading = second.filter((place) => taken.has((place + 1) % count.steps)).length
  const within = count.swing > LEAST_SWING - NEAR && count.swing < DOTTED
  return within && leading >= LEADING * second.length ? count : even
}

/** The places of a fit, with its lateness and its swing taken from the moments that stand on them. */
function settled(moments: readonly Moment[], grid: PlayingGrid, fit: Fit): Count {
  const { step } = fit
  const beatSec = 60 / grid.bpm
  const steps = Math.max(1, Math.round(grid.beats / step))
  const found = moments.map(({ atSec, sure }) => {
    const { place, off } = placeOf((atSec - fit.lateSec) / beatSec, step, fit.swing)
    return { place, sure, off: off * beatSec }
  })
  const near = found.filter(({ off }) => Math.abs(off) < OFF_SEC)
  const mean = (which: typeof near): number | undefined => {
    const all = which.reduce((sum, { sure }) => sum + sure, 0)
    return all > 0 ? which.reduce((sum, { off, sure }) => sum + off * sure, 0) / all : undefined
  }
  const first = near.filter(({ place }) => place % 2 === 0)
  const second = near.filter(({ place }) => place % 2 !== 0)
  const swung = fit.swing !== 0.5
  const late = mean(swung ? first : near) ?? 0
  const further = swung ? (mean(second) ?? 0) - late : 0
  let loose = 0
  for (const { place, off } of near) {
    loose += Math.abs(off - late - (place % 2 !== 0 ? further : 0)) / near.length
  }
  return {
    step,
    perBar: Math.round(grid.beatsPerBar / step),
    steps,
    swing: fit.swing + further / (2 * step * beatSec),
    lateSec: fit.lateSec + late,
    looseSec: loose,
    between: found.length - near.length,
    // What comes a little before the end of a loop is the first thing in it.
    places: found.map(({ place }) => ((place % steps) + steps) % steps),
  }
}
