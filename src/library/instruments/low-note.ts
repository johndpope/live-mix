// The note of a string or a pipe far down that is played softly. Its partials lie
// so close together that a look of a fifth of a second does not part them, and the
// lowest of them, which would tell it, are hardly there. Over a longer time they
// are parted. A thud lies as far down and has no row of partials over it.

import { levelsOf } from '../hear/level'
import { pitchOf } from '../hear/pitch'
import { placesIn } from '../hear/places'
import { type Heard } from '../types'
import { SURE } from './even'
import { isBareIn } from './strays'

/** A look is taken for so many times as long, first for the shorter time. */
const LONGER = [2, 4]
/** At how many places of a stroke, and up to which note. What lies higher is parted in the shorter time. */
const [PLACES, HIGHEST] = [8, 40]

/** The note that is heard in the mix of a stroke between two seconds, where it lies so low. Null where none is sure. */
export function lowNoteIn(
  mix: Float32Array,
  sampleRate: number,
  [fromSec, toSec]: readonly [fromSec: number, toSec: number],
): Heard<number> | null {
  for (const times of LONGER) {
    // Taken for one of a higher rate, a recording goes by faster, and each look holds more of it.
    const rate = times * sampleRate
    const levels = levelsOf([mix], mix.length, rate)
    const places = placesIn(mix, rate, levels, fromSec / times, toSec / times, PLACES)
    const read = places.length > 0 ? pitchOf(places, rate) : null
    if (!read || read.sure < SURE || isBareIn(places, read.value)) continue
    const value = read.value - 12 * Math.log2(times)
    return value <= HIGHEST ? { value, sure: read.sure } : null
  }
  return null
}
