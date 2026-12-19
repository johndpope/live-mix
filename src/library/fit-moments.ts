// The moments of a slice that have a place on the beat: its stroke, the next one,
// which may be heard a little before it was found, or longer before that where it
// comes up slowly, and between the two the place where a held note is let go, if it is.
//
// What follows a stroke goes on at its own pace, for a drum falls and a string
// dies away as fast in every tempo. What is on its way to the next stroke has to
// be there by then: a sound that swells up to it, and a tone that slides to its
// pitch, all the way or only in the end. Which is which is told here.

import { alikeness, bestOf, type Slice } from './fit-lay'
import { stillToCome } from './fit-level'
import { toneAt } from './fit-tones'

/** A sound that ends is this much softer, as a power, within so long: 14 dB in 45 ms. No string dies away as fast. */
const FALLS = 10 ** 1.4
const FALLS_SECONDS = 0.045
/** And before that it was no more than so much under the ring at its loudest: 16 dB. What is softer than that has no end of its own. */
const LOUD = 10 ** -1.6
/** It has fallen when it is down by 6 dB, and is gone when it is down by 15. */
const FALLEN = 1 / 4
const GONE = 1 / 32
/** It was held when it fell by no more than 6 dB in as long before that. What dies away, as a drum does, has no end. */
const HELD = 4
/** Going back in time the level still rises where it is this much more a step before: 1.1 dB. */
const RISES = 1.3
/** From there to the next stroke it is so long at least. What ends later ends with the slice. */
const SILENT_SECONDS = 0.012
/**
 * A note that ends so soon after its stroke is as long as it was in every tempo,
 * and one that ends so late is as long as the beat says. Between them it goes over.
 */
const SHORT_SECONDS = 0.1
const LONG_SECONDS = 0.16
/** An end that would move by less than this stays where its own pace brings it. */
const MOVES_SECONDS = 0.003
/** So long after what is copied of a stroke, at least, a note ends, and so much of it was there to be changed. */
const ROOM_SECONDS = 0.01
const CHANGES_SECONDS = 0.02
/** So long before the next stroke that one may be heard already. */
const LEADS_SECONDS = 0.008
/** How finely the level is looked at. */
const STEP_SECONDS = 0.005

/** A frame of the file and the one it is laid on, both counted from the stroke. */
export interface Knot {
  readonly at: number
  readonly place: number
}

/**
 * The knots about the end of a held note before the next stroke: where it begins
 * to fall, and where it is gone. None where it rings on up to that. The fall is as
 * quick as it was and comes where the change of tempo puts it.
 */
export function endOf(
  sound: readonly Float32Array[],
  sampleRate: number,
  { start, end, long, kept }: Slice,
): Knot[] {
  const step = Math.round(STEP_SECONDS * sampleRate)
  const count = end - start
  const falls = Math.round(FALLS_SECONDS / STEP_SECONDS)
  const still = stillToCome(sound, 0, count - Math.round(LEADS_SECONDS * sampleRate), step)
  const last = still.length - 1
  const first = Math.ceil(kept / step / 2)
  const isFalling = (k: number): boolean => still[k] > FALLS * still[Math.min(last, k + falls)]
  let from = last - falls
  while (from >= first && !(still[from] >= LOUD * still[first] && isFalling(from))) from -= 1
  if (from < first) return []
  // Back to the first step it falls from, on the same level as that.
  const level = still[from]
  while (from > first && still[from - 1] < RISES * level && isFalling(from - 1)) from -= 1
  // And back to where the fall begins, for it is before that that it was held or was not. A low note may be
  // as loud in one step as in the next while it falls, so the step before that one is asked too.
  let begins = from
  const isStillFalling = (k: number): boolean =>
    still[k - 1] >= RISES * still[k] || (k > 1 && still[k - 2] >= RISES ** 2 * still[k])
  while (begins > first && isStillFalling(begins)) begins -= 1
  if (still[Math.max(0, begins - falls)] > HELD * still[begins]) return []
  const under = (part: number, k: number): number => {
    let at = k
    while (at < last && still[at] > part * still[from]) at += 1
    return at
  }
  const fallen = under(FALLEN, from)
  const gone = under(GONE, fallen)
  if (count - gone * step < SILENT_SECONDS * sampleRate) return []
  const [before, after] = [Math.max(kept, (from - 1) * step), (gone + 1) * step]
  const [short, late] = [SHORT_SECONDS, LONG_SECONDS].map((seconds) => seconds * sampleRate)
  const part = Math.min(1, Math.max(0, (fallen * step - short) / (late - short)))
  const onTheBeat = Math.round((fallen * step * long) / count) - fallen * step
  const earliest = kept + Math.round(ROOM_SECONDS * sampleRate) - before
  const later = Math.max(earliest, Math.round(part * onTheBeat))
  if (Math.abs(later) < MOVES_SECONDS * sampleRate) return []
  if (before < kept + CHANGES_SECONDS * sampleRate || after + later > long - step) return []
  // The joint before the end lies before all of the fall, or a part of that would be heard twice.
  const held = Math.max(kept, (begins - 1) * step)
  return [held, after].map((at) => ({ at, place: at + later }))
}

/** A stroke may be found so much after it begins: a hit is found a wave late at times. */
const EARLY_SECONDS = 0.014
/** It is heard from the first step of 1 ms on that is twice as loud as any in the wave of 40 Hz before all of those. */
const EARLY_STEP_SECONDS = 0.001
const EARLY_RISES = 2
const EARLY_AFTER_SECONDS = 0.025
/** One that comes up slowly is found later still, when it is loud. It is looked for so far back, by the level in half a wave of 40 Hz. */
const SLOW_SECONDS = 0.06
const SLOW_STEP_SECONDS = 0.0025
const SLOW_STEPS = 5
/** One that is there no more than so many steps before the end of the slice is a quick one. */
const SLOW_LATE = 4
/** From the softest of those on it comes up by 4 dB at least, and what makes room for it falls by 0.6 dB a step before that. */
const SLOW_RISES = 2.5
const SLOW_FALLS = 1.14
/** What comes up is no stroke where it was there before: two tones that beat are as alike as this to themselves in the 60 ms before. */
const SLOW_ALIKE = 0.75

/** How many frames before the end of a slice a stroke begins that comes up slowly, or what was there before to make room for it. */
function comesUp(sound: readonly Float32Array[], sampleRate: number): number {
  const count = sound[0].length
  const step = Math.round(SLOW_STEP_SECONDS * sampleRate)
  const near = Math.round(SLOW_SECONDS / SLOW_STEP_SECONDS)
  const powers: number[] = []
  for (let back = 0; back <= near && (back + SLOW_STEPS) * step <= count; back += 1) {
    const to = count - back * step
    let power = 0
    for (const x of sound) for (let i = to - SLOW_STEPS * step; i < to; i += 1) power += x[i] ** 2
    powers.push(power)
  }
  const least = Math.min(...powers.slice(0, near - SLOW_STEPS + 1))
  let at = powers.findIndex((power) => power <= 1.5 * least)
  if (!powers.slice(0, at + 1).some((power) => power > SLOW_RISES * least)) return 0
  if (at < SLOW_LATE) return 0
  const up = at * step
  while (powers[at + 1] < powers[at]) at += 1
  // Where it is softest it may be as soft in one step as in the next.
  const fell = (steps: number): boolean => powers[at + steps] > SLOW_FALLS ** steps * powers[at]
  while (at < near && (fell(1) || fell(2) || fell(3))) at += 1
  const goes = at * step
  const furthest = Math.min(count - up, goes + near * step)
  const alike = (later: number, by: number): number =>
    alikeness(sound, count - up, sound, count - up - later, up, by)
  return alike(bestOf(goes, furthest, alike), 1) > SLOW_ALIKE ? 0 : goes
}

/** How many frames before the end of a slice the next stroke is heard already. */
export function heardEarly(sound: readonly Float32Array[], sampleRate: number): number {
  const slowly = comesUp(sound, sampleRate)
  const count = sound[0].length
  const step = Math.round(EARLY_STEP_SECONDS * sampleRate)
  const powerAt = (back: number): number => {
    const from = count - back
    return sound.reduce((all, x) => {
      return x.subarray(from, from + step).reduce((sum, value) => sum + value * value, all)
    }, 0)
  }
  const most = step * Math.round(EARLY_SECONDS / EARLY_STEP_SECONDS)
  const furthest = Math.min(count, most + Math.round(EARLY_AFTER_SECONDS * sampleRate))
  let loudest = 0
  for (let back = furthest; back > most; back -= step) loudest = Math.max(loudest, powerAt(back))
  for (let back = most; back > 0; back -= step) {
    if (powerAt(back) <= EARLY_RISES * loudest) continue
    // The level in half a wave tells it no nearer than that.
    return slowly > back + SLOW_STEPS * SLOW_STEP_SECONDS * sampleRate ? slowly : back
  }
  return slowly
}

/** A swell is told by moments of this length, and by so many of them at least. */
const SWELL_SECONDS = 0.02
const SWELL_MOMENTS = 4
/** It is there when the loudest of the last quarter is this much over all before it, as a power: 2 dB. */
const SWELLS = 1.6

/**
 * Whether what rings on after the first `kept` frames grows louder up to the next
 * stroke: all of it, or its highs, as a cymbal that is turned round does over a
 * drum that dies away.
 */
export function swells(sound: readonly Float32Array[], sampleRate: number, kept: number): boolean {
  const step = Math.round(SWELL_SECONDS * sampleRate)
  const count = sound[0].length - Math.round(LEADS_SECONDS * sampleRate)
  const many = Math.floor((count - kept) / step)
  if (many < SWELL_MOMENTS) return false
  const rises = (powerAt: (x: Float32Array, i: number) => number): boolean => {
    let [before, last] = [0, 0]
    for (let k = 1; k <= many; k += 1) {
      const to = count - (k - 1) * step
      let power = 0
      for (const x of sound) for (let i = to - step; i < to; i += 1) power += powerAt(x, i)
      if (k <= Math.ceil(many / 4)) last = Math.max(last, power)
      else before = Math.max(before, power)
    }
    return last > SWELLS * before
  }
  return rises((x, i) => x[i] ** 2) || rises((x, i) => (x[i] - x[i - 1]) ** 2)
}

/** How often the strongest tone is looked at before the next stroke, how far apart, and how long a look is. */
const LOOKS = 4
const LOOKS_SECONDS = 0.04
const LOOK_SECONDS = 0.06
/** It slides when it goes the same way from look to look, by so many cents at least. */
const SLIDES = 12
/** And by no less in the end than this part of the most: the fall of a drum is slower and slower, and is its own. */
const STEADY = 0.8
/** One that slides only late does so by this many times as much: where two tones beat, the strongest is a little higher and lower by turns. */
const LATE = 3

/**
 * How the strongest tone of what rings on after the first `kept` frames gets to the
 * next stroke's: it slides the whole way, up or down and as fast in the end as before,
 * or only late, or it does not.
 */
export function slideOf(
  sound: readonly Float32Array[],
  sampleRate: number,
  kept: number,
): 'whole' | 'late' | null {
  const length = Math.round(LOOK_SECONDS * sampleRate)
  const count = sound[0].length - Math.round(LEADS_SECONDS * sampleRate)
  const highest = count - length
  const widest = LOOKS_SECONDS * sampleRate
  const apart = Math.min(widest, (highest - kept) / (LOOKS - 1))
  if (apart < widest / 2) return null
  const mono = new Float32Array(sound[0].length)
  for (const x of sound) for (let i = 0; i < mono.length; i += 1) mono[i] += x[i]
  const by = Math.round(length / 8)
  const looks = Array.from({ length: LOOKS }, (_, k) => Math.round(highest - k * apart) - by)
  const steps: number[] = []
  let hz = toneAt(mono, sampleRate, looks[0], length, by, 0)
  for (const at of looks.slice(1)) {
    const is = toneAt(mono, sampleRate, at, length, by, hz)
    steps.push(1200 * Math.log2(hz / is))
    hz = is
  }
  const least = (SLIDES * apart) / widest
  // As they go on from the last one, up or down.
  const on = steps.map((step) => step * Math.sign(steps[0]))
  if (!(on[0] >= least && on[0] >= STEADY * Math.max(...on) && Math.min(...on) > -least))
    return null
  if (Math.min(...on) >= least) return 'whole'
  return on[0] >= LATE * least ? 'late' : null
}
