// How the tests of the starting recipes measure the course of a sound: how
// its level comes and goes, what in it comes again and how often, where it
// stands. They go by the samples alone, as the measures beside them do.

import { band, decibels, type Heard, levels, part, spectrum, strongest } from './sound-support'

/** The level of each stretch of so many seconds, in dB. */
export function course(sound: Heard, seconds: number): number[] {
  const all: number[] = []
  for (let at = 0; at + seconds <= sound.seconds + 1e-9; at += seconds) {
    all.push(decibels(part(sound, at, at + seconds).mid))
  }
  return all
}

/** How far the loud stretches of so many seconds stand over the quiet ones, in dB, without the few that stand out most. */
export function swing(sound: Heard, seconds: number): number {
  const all = course(sound, seconds).sort((a, b) => a - b)
  const at = (share: number): number => all[Math.round(share * (all.length - 1))]
  return at(0.9) - at(0.1)
}

/**
 * How many times a sound speaks: the stretches in which it comes within `near`
 * dB of its loudest, with at least 6 dB less between one and the next.
 */
export function calls(sound: Heard, near: number): number {
  const all = course(sound, 0.04)
  const top = Math.max(...all)
  let [count, speaks] = [0, false]
  for (const level of all) {
    if (!speaks && level > top - near) [count, speaks] = [count + 1, true]
    else if (level < top - near - 6) speaks = false
  }
  return count
}

/**
 * In how many waves a sound comes, by its level over each stretch of so many
 * seconds: how often it swells by 3 dB, once it has fallen by as much. What
 * lies more than 8 dB under its loudest is too faint to be one.
 */
export function waves(sound: Heard, seconds: number): number {
  const all = course(sound, seconds)
  const faint = Math.max(...all) - 8
  // The lowest level since it fell, or the highest since it swelled.
  let [count, swells, turn] = [0, false, faint]
  for (const each of all) {
    const level = Math.max(each, faint)
    if (swells ? level > turn : level < turn) turn = level
    if (Math.abs(level - turn) <= 3) continue
    ;[swells, turn] = [!swells, level]
    if (swells) count += 1
  }
  return count
}

/** How often a second a sound comes again, between two rates: the strongest tone of its level. */
export function beat(sound: Heard, least: number, most: number): number {
  const all = levels(sound).map((level) => 10 ** (level / 20))
  const mean = all.reduce((sum, level) => sum + level, 0) / all.length
  const { power, step } = spectrum(
    Float32Array.from(all, (level) => level - mean),
    200,
  )
  let best = Math.ceil(least / step)
  for (let k = best; k * step <= most; k += 1) if (power[k] > power[best]) best = k
  return best * step
}

/** How much louder the left is than the right, in dB. */
export const leftward = ({ left, right }: Heard): number => decibels(left) - decibels(right)

/** How far the strongest tone between two frequencies stands over all that lies within an octave of it, in dB. */
export function sung(sound: Heard, low: number, high: number): number {
  const hz = strongest(sound, low, high)
  return band(sound, hz * 0.94, hz * 1.06) - band(sound, hz / 1.41, hz * 1.41)
}

/** How much of a sound lies between two frequencies, in dB of all of it. */
export function share(sound: Heard, from: number, to: number): number {
  let [inside, all] = [0, 0]
  // Of one stretch after another, since a bed is another one when its next wave comes.
  for (let at = 0; at < sound.seconds; at += 2) {
    const stretch = part(sound, at, at + 2)
    inside += 10 ** (band(stretch, from, to) / 10)
    all += 10 ** (band(stretch, 20, sound.rate / 2) / 10)
  }
  return 10 * Math.log10(inside / all)
}

/** How much of it is felt more than it is heard, in dB of all of it: what lies under 125 Hz. */
export const felt = (sound: Heard): number => share(sound, 20, 125)

/** The seconds between each of a list of moments and the next. */
export const waits = (at: readonly number[]): number[] => at.slice(1).map((time, n) => time - at[n])

/** The middle one of a list. */
export const middle = (all: readonly number[]): number =>
  [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)]
