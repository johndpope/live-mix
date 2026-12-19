// What the end of a game held down while it was rehearsed. A game ends with a
// ceiling and has nothing that brings it up to that. What comes there lower goes
// through as it is. What comes higher is turned down until it fits, and with it
// all else that sounds at that moment. Nothing of that is left in the finished
// sound but a peak that stands at the ceiling, so all of it is heard before it.

import { ceilingOf } from '../../game/mixer'
import { type GameBank } from '../../game/types'
import { dbOf, HOP_SEC } from '../piece/series'
import { type HeldDown } from '../report/game'
import { worstOf } from '../report/moments'
import { rounded } from '../report/say'
import { type Metered } from './play-script'
import { loudIn, type Sounding } from './sounding'

/** Less than this is what a ceiling turns down to be sure, in dB. */
const LEAST = 0.05

/** Where the peaks went over the ceiling of `bank`, and what was loud there. */
export function heldDownIn(
  peaks: Readonly<Record<Metered, Float32Array>>,
  sounding: Sounding,
  bank: GameBank,
): HeldDown {
  const ceilingDb = ceilingOf(bank)
  const over = [...peaks.mix].map((peak) => dbOf(peak) - ceilingDb)
  const spots = over.flatMap((weight, tenth) =>
    weight > LEAST ? [{ startSec: tenth * HOP_SEC, endSec: (tenth + 1) * HOP_SEC, weight }] : [],
  )
  return {
    ceiling: ceilingDb,
    seconds: rounded(spots.length * HOP_SEC),
    moments: worstOf(spots).map(({ seconds: sec }) => {
      const tenth = Math.round(sec / HOP_SEC)
      const peakOf = (group: keyof typeof peaks): number => dbOf(peaks[group][tenth])
      return {
        ...{ sec, db: rounded(over[tenth]) },
        loud: loudIn(peakOf, [sec, sec + HOP_SEC], sounding),
      }
    }),
  }
}
