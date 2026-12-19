// The loudest moments of a rehearsal, and who made them. Whoever wrote the bank
// asks that of every figure for its loudness, and could only find it out by
// leaving out one thing after another.

import { loudnessFromMeanSquare } from '../../core/analysis/loudness'
import { dbOf, HOP_SEC } from '../piece/series'
import { type LoudMoment } from '../report/game'
import { worstOf } from '../report/moments'
import { rounded } from '../report/say'
import { type Heard } from './play-script'
import { loudIn, type Sounding } from './sounding'

/** So many tenths of a second are heard as one moment: a meter calls that momentary. */
const TENTHS = 4
/** Softer than this nothing is heard, in LUFS. */
const SILENT = -70

/**
 * The loudest of them from a second on. `power` is how strong the finished sound
 * is in each tenth of a second, and `heard` how strong each group was.
 */
export function loudestIn(
  power: Float32Array,
  heard: Readonly<Record<Heard, Float32Array>>,
  sounding: Sounding,
  from = 0,
): LoudMoment[] {
  const meanAt = (row: Float32Array, tenth: number): number =>
    row.subarray(tenth, tenth + TENTHS).reduce((sum, each) => sum + each, 0) / TENTHS
  const first = Math.round(from / HOP_SEC)
  const spots = Array.from({ length: Math.max(0, power.length - TENTHS + 1 - first) }, (_, n) => {
    const tenth = first + n
    const [startSec, endSec] = [tenth, tenth + TENTHS].map((each) => each * HOP_SEC)
    return { startSec, endSec, weight: loudnessFromMeanSquare(meanAt(power, tenth)) }
  })
  return worstOf(spots.filter(({ weight }) => weight > SILENT)).map(({ seconds: sec }) => {
    const tenth = Math.round(sec / HOP_SEC)
    const strengthOf = (group: Heard): number => dbOf(meanAt(heard[group], tenth)) / 2
    return {
      ...{ sec, lufs: rounded(loudnessFromMeanSquare(meanAt(power, tenth))) },
      loud: loudIn(strengthOf, [sec, sec + TENTHS * HOP_SEC], sounding),
    }
  })
}
