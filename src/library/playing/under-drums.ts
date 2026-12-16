// Notes under drums, as in a loop that was cut out of a song.
//
// Drums hide notes in two ways. What is struck is spread over the whole
// spectrum, but that is soon over. And a kick has a tone of its own where a bass
// plays. It brings that along every time, whatever chord it is struck in, and it
// would be heard as the lowest note of all of them. So what all kicks bring is
// taken off each of them, and what is left is asked for its notes.

import { brightness, sumsOf } from './kit'
import { type Strike } from './strikes'

/**
 * The stroke of a hat, a snare or a cymbal steps up over this share of the
 * spectrum, with its highs no further than this under the rest of it, in dB. One
 * that is nearly all highs steps up over less of it.
 */
const WIDE = 0.25
const BRIGHT_DB = -3
const LESS_WIDE = 0.15
const ALL_HIGHS_DB = 3
/** The softest that is asked, beside the highs of the brightest one. */
const SOFT_DB = 25
/**
 * Where there are drums, so many strokes are such at least, and this share of
 * all of them. Of 378 recordings with no drums in them only a row of metal bars
 * has as many.
 */
const LEAST = 3
const DRUMS = 0.05

/** Whether there are drums in it. */
export function drumsIn(strikes: readonly Strike[]): boolean {
  const sums = strikes.map(sumsOf)
  const brightest = sums.reduce((most, { high }) => Math.max(most, high), -Infinity)
  const ofDrums = strikes.filter(
    ({ step }, i) =>
      step >= LESS_WIDE &&
      brightness(sums[i]) > (step >= WIDE ? BRIGHT_DB : ALL_HIGHS_DB) &&
      sums[i].high > brightest - SOFT_DB,
  )
  return ofDrums.length >= Math.max(LEAST, DRUMS * strikes.length)
}

/** A kick has this much less of the lows than the heaviest of them at most. */
const KICK_DB = 12
/** It takes so many of them to tell what they all bring. */
const LEAST_KICKS = 3
/** How many looks a kick is asked for: from the one before it, which sees it coming, to where the longest has died away. */
const LOOKS = 14
/** The tone of the kicks is where they bring at least this share of what they bring most of. */
const TONE = 0.03

/**
 * Rows of a spectrum, `width` steps to each and one every `lookSec`, without the
 * tone of the kicks: where they all bring something to the lowest `low` steps,
 * nothing can be told of what else is there, so nothing is left there.
 */
export function withoutKicks(
  rows: Float32Array,
  width: number,
  low: number,
  lookSec: number,
  round: boolean,
  strikes: readonly Strike[],
): Float32Array {
  const frames = rows.length / width
  const heights = strikes.map((strike) => sumsOf(strike).low)
  const heaviest = heights.reduce((most, height) => Math.max(most, height), -Infinity)
  const kicks = strikes.flatMap(({ atSec }, i) =>
    heights[i] > heaviest - KICK_DB ? [Math.floor(atSec / lookSec)] : [],
  )
  if (kicks.length < LEAST_KICKS) return rows
  const placeOf = (look: number): number => (round ? ((look % frames) + frames) % frames : look)
  const at = (look: number, step: number): number => rows[placeOf(look) * width + step] ?? 0
  const tone = Float32Array.from({ length: LOOKS * low }, (_, i) => {
    const step = i % low
    const after = Math.floor(i / low) - 1
    const brought = kicks.map((look) => at(look + after, step) - at(look - 2, step))
    return brought.sort((a, b) => a - b)[brought.length >> 1]
  })
  const most = tone.reduce((all, each) => Math.max(all, each), 0)
  const out = rows.slice()
  for (const look of kicks) {
    tone.forEach((each, i) => {
      const where = placeOf(look + Math.floor(i / low) - 1)
      if (each > TONE * most && where >= 0 && where < frames) out[where * width + (i % low)] = 0
    })
  }
  return out
}
