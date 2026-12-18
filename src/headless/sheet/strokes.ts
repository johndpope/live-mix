// How often a sound is struck. What a key plays is meant to be one note, and
// some recordings that go by that name hold five, one after the other. Whoever
// writes for such a key writes a phrase with each note, so it has to be known.
//
// Where something comes in is found as it is in a reading (`playing/strikes.ts`).
// That is quick to see one, in a tail that wavers as well. So each of them is
// held against how loud the sound is before it and after it.

import { type PlanarAudio } from '../../core/render/encode'
import { mixOf } from '../../library/playing/ground'
import { looksOf, strikesOf } from '../../library/playing/strikes'
import { dB } from './partials'

/** How loud it is, is told in blocks of this many seconds. */
const BLOCK_SEC = 0.01
/** So many blocks before a stroke are held against the loudest few of so many after it. */
const BEFORE = 5
const AFTER = 5
const LOUDEST = 3
/** The share of the spectrum that has to step up for a stroke. */
const STEPS_UP = 0.15
/** It is louder by this after a stroke, or its edges are, and the other of the two is not softer by so much, in dB. */
const RISES_DB = 1.5
const FALLS_DB = 3
/**
 * A stroke is sudden: it goes this share of its way up in two blocks. The way
 * is looked at from before the stroke to so many blocks after it. A swell, and
 * strings that beat, get as much louder, but little by little.
 */
const SUDDEN = 0.5
const WAY_UP = 7
/** What is softer than the loudest by more than this is no stroke, in dB. */
const DEEPEST_DB = 24
/** What gets louder by so much this soon after the start is still on its way in, in dB and in seconds. */
const WAY_IN = { db: 8, sec: 0.15 } as const

/** How often a sound is struck, at the least: two strokes that are less than 50 ms apart, or a soft one under a loud one, are not told apart. */
export function strokesIn({ channels, sampleRate }: PlanarAudio): number {
  const mix = mixOf(channels)
  const { level, edge } = blocksOf(mix, Math.round(BLOCK_SEC * sampleRate))
  const [loudest, sharpest] = [mostOf(level), mostOf(edge)]
  if (loudest === 0) return 0
  const begin = level.findIndex((power) => power * dB(DEEPEST_DB) >= loudest)
  let strokes = 1
  for (const { atSec, step } of strikesOf(looksOf(mix, sampleRate, false))) {
    const at = Math.round(atSec / BLOCK_SEC)
    if (step < STEPS_UP || at < begin + BEFORE || at + AFTER > level.length) continue
    const [louder, sharper] = [riseAt(level, at), riseAt(edge, at)]
    const isHeard = louder.to * dB(DEEPEST_DB) >= loudest || sharper.to * dB(DEEPEST_DB) >= sharpest
    const isStruck =
      (louder.db >= RISES_DB && isSudden(level, at)) ||
      (sharper.db >= RISES_DB && isSudden(edge, at))
    const rises = isStruck && Math.min(louder.db, sharper.db) > -FALLS_DB
    const isWayIn = strokes === 1 && louder.db >= WAY_IN.db && (at - begin) * BLOCK_SEC < WAY_IN.sec
    if (isHeard && rises && !isWayIn) strokes += 1
  }
  return strokes
}

/** The power of a sound block by block, and that of its edges, which a high or a sharp sound has more of. */
function blocksOf(
  mix: Float32Array,
  block: number,
): { readonly level: Float64Array; readonly edge: Float64Array } {
  const count = Math.max(1, Math.floor(mix.length / block))
  const [level, edge] = [new Float64Array(count), new Float64Array(count)]
  let last = 0
  for (let at = 0; at < count; at += 1) {
    for (let i = at * block; i < Math.min(mix.length, (at + 1) * block); i += 1) {
      level[at] += mix[i] ** 2
      edge[at] += (mix[i] - last) ** 2
      last = mix[i]
    }
  }
  return { level, edge }
}

const mostOf = (powers: Float64Array): number =>
  powers.reduce((most, power) => Math.max(most, power), 0)

/** How much louder it is after a block than before it, in dB, and how loud it is then. */
function riseAt(powers: Float64Array, at: number): { readonly db: number; readonly to: number } {
  const mean = (from: number, to: number): number =>
    powers.subarray(Math.max(0, from), to).reduce((sum, power) => sum + power, 0) / (to - from)
  const before = mean(at - BEFORE - 1, at - 1)
  let to = 0
  for (let from = at; from + LOUDEST <= at + AFTER; from += 1) {
    to = Math.max(to, mean(from, from + LOUDEST))
  }
  return { db: to === 0 ? -Infinity : 10 * Math.log10(to / before), to }
}

/** Whether it gets louder all at once about a block, and not little by little. */
function isSudden(powers: Float64Array, at: number): boolean {
  const first = Math.max(0, at - BEFORE - 1)
  const here = at - first
  const swings = Array.from(powers.subarray(first, at + WAY_UP), Math.sqrt)
  const steps = swings.slice(2).map((swing, i) => swing - swings[i])
  const way = Math.max(...swings.slice(here)) - Math.min(...swings.slice(0, here + 1))
  return Math.max(...steps.slice(Math.max(0, here - 3), here + 3)) >= SUDDEN * way
}
