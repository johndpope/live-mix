// Whether the notes of a take die away by themselves, as those of a string do
// that is plucked, or go on for as long as a bow or a breath keeps them going.
//
// Of one note by itself its loudest moment says so, which stands far out of all
// that is plucked. Of a take it stands far out in any case: there is quiet
// between its notes, and one is louder than the next. So they are looked at here
// one by one.

import { type PlanarAudio } from '../../core/render/encode'
import { levelsOf } from '../hear/level'
import { type HeardSound } from '../types'
import { median } from './sentences'

/** A note is looked at for so many seconds from where it is heard to begin, and one with less than this before the next says nothing. */
const [LONGEST_SEC, SHORTEST_SEC] = [1, 0.3]
/** Its first knock is over after so many seconds, and how loud it is there and at its end is taken over so many. */
const [STRUCK_SEC, OVER_SEC] = [0.02, 0.1]
/** What is plucked is softer by more than so many dB a second. What a bow or a breath keeps going swells as often as it gets softer. */
const FALLS_DB = 9

/** Whether the notes of a recording with several get softer by themselves from their beginning on. `heard` is what was heard of the whole of it. */
export function dieAway(
  { seconds, onsetsSec }: Pick<HeardSound, 'seconds' | 'onsetsSec'>,
  { channels, sampleRate }: PlanarAudio,
): boolean {
  const { power, stepSec } = levelsOf(channels, channels[0].length, sampleRate)
  /** How loud it is from some second on, in dB. */
  const loudAt = (sec: number): number => {
    const from = Math.round(sec / stepSec)
    const those = power.subarray(from, from + Math.round(OVER_SEC / stepSec))
    return 10 * Math.log10(those.reduce((sum, one) => sum + one, 0) / those.length + 1e-15)
  }
  const falls = onsetsSec.flatMap((atSec, i) => {
    const from = atSec + STRUCK_SEC
    const to = Math.min(onsetsSec[i + 1] ?? seconds, atSec + LONGEST_SEC) - OVER_SEC
    if (to + OVER_SEC - atSec < SHORTEST_SEC) return []
    return [(loudAt(from) - loudAt(to)) / (to - from)]
  })
  return falls.length > 0 && median(falls) > FALLS_DB
}
