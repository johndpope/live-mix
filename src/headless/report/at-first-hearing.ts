// What a person complains of when they hear a piece for the first time, and
// what no figure of loudness or of balance shows. It is told before all else
// that is worth a look.

import { bareTones } from './bare-tone'
import { groovesIn } from './groove'
import { type HeardPiece } from './heard'
import { heldNoise } from './held-noise'
import { hollowIn } from './hollow'
import { type Found } from './moments'
import { offTheBeat } from './off-the-beat'
import { ringingStrokes } from './ringing-strokes'
import { type Remark } from './types'

/** All that is worth a look. One that a noise is held under is not told as well that it is too clean. */
export const besideNoise = (all: readonly Found<Remark>[]): readonly Found<Remark>[] =>
  all.some(({ its }) => its.code === 'held_noise')
    ? all.filter(({ its }) => its.code !== 'clean')
    : all

/** What is heard in a piece at once: first what is in a sound, then what is in the notes. */
export function atFirstHearing(heard: HeardPiece): Found<Remark>[] {
  const { parts, prepared } = heard.rendered
  return [
    ...ringingStrokes(heard),
    ...heldNoise(heard),
    ...offTheBeat(heard),
    ...groovesIn(parts, prepared.timeline),
    ...hollowIn(heard),
    ...bareTones(heard),
  ]
}
