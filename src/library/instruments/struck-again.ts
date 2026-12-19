// Where the note of a stroke begins once more before anything else is struck.
// Two sticks roll on a bar, and a string is picked down and up. And a finger that
// lands on a string makes it sound a little, a moment before the other hand plucks
// it. So soon after a beginning whatever comes up is taken for a part of it, and
// what is cut there has its note in it twice, or the end of another one before it.
//
// A beginning is told by the highs, which come up at once, and by the tones that
// come up with them. A string that beats with another one gets louder again, and so
// does a note that swells, but neither does so at once. A hat, a finger or another
// note has tones of its own, and what comes back far softer is an echo.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Moment, type Recorded, risesBy } from './begins'
import { highsOf } from './highs'

/** What comes up so soon after a beginning, or so soon before the next one, is a part of that, in seconds. */
const APART_SEC = 0.045
/** A note can be read so many seconds before it is plucked, where a finger makes it sound. */
const EARLY_SEC = 0.2
/** Its own pluck makes it louder by this at least, as a power: 10 dB. */
const PLUCKED = 10
/** The highs of a note that is struck again are no softer than this beside those of its first beginning, as a logarithm: 6 dB. An echo is. */
const ECHO = -0.7
/** What comes up is the same note where its tones lie as they did before, 1 being wholly. A finger or a hat has 0.25 at the most. */
const ALIKE = 0.5
/** And of the note itself so much comes up again at least, 1 being all that began. Of a hat or a click that is struck with it and once more that is 0.02 at the most. */
const OF_IT = 0.025
/** The note itself is looked at up to so many times its frequency, the highest one where several are struck, and up to so many Hz at least. */
const [PARTIALS, UP_TO_HZ] = [6.2, 3000]
/** Of a rise the spectrum is taken over so many seconds that begin so long after it and end so long before it. */
const [LOOK_SEC, OFF_SEC] = [0.07, 0.004]
const SIZE = 8192
/** Between these it is looked at, in Hz. */
const [LOWEST_HZ, HIGHEST_HZ] = [80, 12_000]

/** A moment of a recording. Where the note of the stroke before it is struck once more, that is with when it was struck first, in seconds. */
export interface Strike extends Moment {
  readonly firstSec?: number
}

/**
 * The moments with each stroke where its own note begins, and with one more
 * wherever that is struck again before the next one. A note that was read too
 * early stays where it was read, as one that is not struck: the stroke before
 * it ends there.
 */
export function strikesIn(moments: readonly Moment[], recorded: Recorded): readonly Strike[] {
  const { channels, mix, sampleRate } = recorded
  const highs = highsOf(channels, sampleRate, false)
  const isSame = alikeIn(mix, sampleRate)
  const strikes = moments.flatMap((one, i): readonly Strike[] => {
    if (!one.isStruck) return [one]
    const next = moments.slice(i + 1).find(({ isStruck }) => isStruck)?.atSec
    const until = (next ?? mix.length / sampleRate) - APART_SEC
    const rises = highs.risesIn(one.atSec + APART_SEC, until)
    const [note] = one.notes
    const own = rises.find(
      (sec) =>
        one.notes.length === 1 &&
        sec < one.atSec + EARLY_SEC &&
        highs.loudAt(sec) > highs.loudAt(one.atSec) &&
        risesBy(recorded, note.note, sec) > PLUCKED,
    )
    const from = own ?? one.atSec
    const highest = Math.max(0, ...one.notes.map((its) => its.note))
    const again = rises.filter(
      (sec) =>
        sec > from + APART_SEC &&
        highs.loudAt(sec) - highs.loudAt(from) > ECHO &&
        isSame(highest, from, sec),
    )
    return [
      ...(own === undefined
        ? [one]
        : [
            { ...one, isStruck: false },
            { ...one, atSec: own },
          ]),
      ...again.map((atSec) => ({ ...one, atSec, firstSec: from })),
    ]
  })
  return strikes.sort((a, b) => a.atSec - b.atSec)
}

/** Tells whether what comes up at a second of a recording has the tones of what began with a note at another, or of what sounds right before it, and has that note in it. */
function alikeIn(
  mix: Float32Array,
  sampleRate: number,
): (note: number, beganSec: number, atSec: number) => boolean {
  const fft = new Fft(SIZE)
  const count = Math.round(LOOK_SEC * sampleRate)
  const [first, last] = [LOWEST_HZ, HIGHEST_HZ].map((hz) => Math.round((hz * SIZE) / sampleRate))
  /** The spectrum from a second on. The higher a tone is, the more it counts, or the lowest would be all there is. */
  const seenFrom = (sec: number): Float64Array => {
    const [re, im] = [new Float64Array(SIZE), new Float64Array(SIZE)]
    const from = Math.max(0, Math.round(sec * sampleRate))
    mix.subarray(from, from + count).forEach((value, i) => {
      re[i] = value * (1 - Math.cos((2 * Math.PI * (i + 0.5)) / count))
    })
    fft.forward(re, im)
    return re
      .subarray(first, last)
      .map((value, k) => (first + k) * Math.hypot(value, im[first + k]))
  }
  return (note, beganSec, atSec) => {
    const before = seenFrom(atSec - 2 * OFF_SEC - LOOK_SEC)
    const comes = seenFrom(atSec + OFF_SEC).map((value, k) => Math.max(0, value - before[k]))
    const began = seenFrom(beganSec + OFF_SEC)
    const upTo = Math.max(UP_TO_HZ, PARTIALS * 440 * 2 ** ((note - 69) / 12))
    const its = Math.round((upTo * SIZE) / sampleRate) - first
    if (shareOf(began.subarray(0, its), comes.subarray(0, its)) < OF_IT) return false
    return [began, before].some((heard) => alike(heard, comes) > ALIKE)
  }
}

/** How well two spectra lie on one another, 0 to 1. */
const alike = (a: Float64Array, b: Float64Array): number => Math.sqrt(shareOf(a, b) * shareOf(b, a))

/** How much of a spectrum is in another one, 1 being all of it. */
function shareOf(its: Float64Array, other: Float64Array): number {
  let [both, all] = [0, 1e-30]
  its.forEach((value, k) => {
    both += value * other[k]
    all += value * value
  })
  return both / all
}
