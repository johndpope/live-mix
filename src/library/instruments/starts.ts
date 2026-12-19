// Whether a stroke is on its note from its beginning. A finger that slides onto a
// fret, a string that is bent and let go, a breath that finds its note: each of
// them begins beside it, and that is over within a tenth of a second or two. In
// the take it is an ornament. On a key it is in every note that is played there.
// One that is held can begin on the key where it has come to its note.
//
// So short a time is too short for a spectrum. The wave is laid on itself some
// periods later, and how much later it fits the best says how long a period is.

import { noteFrequency } from '../../dsp/note-frequency'

/** It is asked from these moments of a stroke on, in seconds, and each time for so long, or for so many periods of a low note. Together that is its first tenth of a second. */
const MOMENTS = [0.01, 0.025, 0.04, 0.055, 0.07]
const [LOOK_SEC, LOOK_PERIODS] = [0.03, 2.5]
/** The wave is laid on itself about so many seconds later: over several periods, a small difference adds up. */
const [LATER_SEC, MOST_PERIODS] = [0.011, 10]
/** So far to either side of the note it is looked for, in cents, and over several periods for that part of this: any further, and it would fit as well half a period or a whole one too far. */
const [REACH, REACH_BY_PERIODS] = [250, 800]
/** How well the two have to fit, 1 being wholly. What else sounds, and the noise of a finger, make it less. */
const FITS = 0.85
/** From so many Hz on a note is looked at without its third tone and what lies over that. In a bar of metal those are no partials of it, and they are the loudest at first. */
const BARE_HZ = 400
/** So much of a stroke is looked at in all, in seconds. */
const ALL_SEC = 0.25
/** What is further off its note than this in its first moments slides into it, in cents. */
export const SLIDES_CENTS = 25
/** It has come to its note where it is no further off than this, in cents, and for so many seconds after that. It is asked every so many seconds, and may take so long. */
const COME_CENTS = 20
const [STAYS_SEC, STEP_SEC, COMES_SEC] = [0.05, 0.01, 0.1]

/** A stroke in a recording, with its note. */
interface Its {
  readonly from: number
  readonly to: number
  readonly note: number
}

/** How many cents a stroke lies over its note in its first tenth of a second. Undefined where nobody can tell. */
export function startsOffIn(mix: Float32Array, sampleRate: number, its: Its): number | undefined {
  const found = offsIn(mix, sampleRate, its, MOMENTS).flatMap((off) => off ?? [])
  if (found.length <= MOMENTS.length / 2) return undefined
  return found.reduce((sum, off) => sum + off, 0) / found.length
}

/** After how many seconds a note that slides in has come to its pitch. 0 where it does not slide, where it takes too long and where nobody can tell. */
export function comesToIn(mix: Float32Array, sampleRate: number, its: Its): number {
  if (Math.abs(startsOffIn(mix, sampleRate, its) ?? 0) <= SLIDES_CENTS) return 0
  const [most, stays] = [COMES_SEC, STAYS_SEC].map((sec) => Math.round(sec / STEP_SEC))
  const moments = Array.from({ length: most + stays + 1 }, (_, i) => i * STEP_SEC)
  const offs = offsIn(mix, sampleRate, its, moments)
  const isThere = (off = Infinity): boolean => Math.abs(off) < COME_CENTS
  const at = offs.findIndex(
    (off, i) => isThere(off) && offs.slice(i, i + stays).every((one = 0) => isThere(one)),
  )
  return at > 0 && at <= most ? at * STEP_SEC : 0
}

/** How many cents a stroke lies over its note at some seconds of it. Undefined where nobody can tell. */
export function offsIn(
  mix: Float32Array,
  sampleRate: number,
  { from, to, note }: Its,
  seconds: readonly number[],
): readonly (number | undefined)[] {
  const hz = noteFrequency(note)
  const own = mix.subarray(from, Math.min(to, from + Math.round(ALL_SEC * sampleRate)))
  const wave = hz < BARE_HZ ? own : meanOver(own, Math.round(sampleRate / hz / 3))
  return seconds.map((sec) => offAt(wave.subarray(Math.round(sec * sampleRate)), sampleRate, hz))
}

/** A wave with each sample the mean of so many: a tone with a whole number of waves in that is gone. */
function meanOver(wave: Float32Array, count: number): Float32Array {
  let sum = 0
  return wave.map((value, i) => {
    sum += value - (i < count ? 0 : wave[i - count])
    return sum / count
  })
}

/** How many cents a wave lies over a tone where it begins. */
function offAt(wave: Float32Array, sampleRate: number, hz: number): number | undefined {
  const periods = Math.min(MOST_PERIODS, Math.max(1, Math.floor(LATER_SEC * hz)))
  const later = (periods * sampleRate) / hz
  const size = Math.round(Math.max(LOOK_SEC, LOOK_PERIODS / hz) * sampleRate)
  const reach = 2 ** (Math.min(REACH, REACH_BY_PERIODS / periods) / 1200)
  const [first, last] = [Math.floor(later / reach) - 1, Math.ceil(later * reach) + 1]
  if (wave.length < size + last) return undefined
  let own = 0
  for (let i = 0; i < size; i += 1) own += wave[i] * wave[i]
  const fits: number[] = []
  let [best, at] = [0, -1]
  for (let lag = first; lag <= last; lag += 1) {
    let [both, other] = [0, 0]
    for (let i = 0; i < size; i += 1) {
      both += wave[i] * wave[i + lag]
      other += wave[i + lag] * wave[i + lag]
    }
    const fit = both / Math.sqrt(own * other + 1e-20)
    fits.push(fit)
    if (fit > best) [best, at] = [fit, fits.length - 1]
  }
  if (best < FITS || at < 1 || at > fits.length - 2) return undefined
  const [a, b, c] = fits.slice(at - 1, at + 2)
  const beside = (a - c) / (2 * (a - 2 * b + c))
  return 1200 * Math.log2(later / (first + at + beside))
}
