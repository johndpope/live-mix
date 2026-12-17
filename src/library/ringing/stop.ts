// Where a recording stops while it still sounds. A string that is struck rings
// for a long time, and recordings of it are often cut short to save room. Such a
// one ends from one moment to the next, far above silence. One that was faded
// out, that was damped, or that rang until nothing was left ends as it should,
// and so does a rhythm, or what a gate opens and shuts, at the end of its bar.
// So does a note that was held for as long as it was wanted. That one stops as
// well, and all that tells it from a string is that it has hardly got softer.

import { type Channels, loudIn, restAt } from './measures'

/** What is softer than this is no sound: -80 dB. */
const SOUND = 1e-4
/** What is shorter than this does not say how it dies away. */
const LEAST_SEC = 0.2
/** An edge can have been taken off over so long, and is still heard as one. */
const EDGE_SEC = 0.03
/** What was faded is this far down in its last moment, against the stretch that the moment is the end of. */
const FADED_DB = 9
const MOMENT_SEC = 0.02
const STRETCH_SEC = 0.12
/**
 * What is so far under what comes within so long before it and after it is a
 * silence. Two strings that beat do not come to rest so far. It is meant where
 * all there is of it is longer than one slip of the program that wrote it.
 */
const SILENT_DB = 30
const BESIDE_SEC = 0.2
const SLIP_SEC = 0.06
/** It still sounds when it is no further than this under its loudest. */
const STILL_DB = 55
/**
 * It was dying away when it is so far under its loudest and still falling. From
 * the second on it was so whatever its last seconds say: strings that beat can
 * be as loud at the end of them as at their beginning.
 */
const DIED_DB = 6
const DIED_ANYWAY_DB = 15
/** The level is read in steps of this length. A cycle of the lowest note there is fits in one. */
const STEP_SEC = 0.05
/** How fast it dies is read from so much of its end, or from this share of a short one: most of a struck string is gone soon after it was struck. */
const END_SEC = 3
const END_SHARE = 2 / 3
/** What falls by less than this in a second, in dB, is held. */
const LEAST_FALL = 1

/** Where a recording stops. */
export interface Stop {
  /** The last frame at which it is at its full level: over what comes after it, its edge can have been taken off. */
  readonly at: number
  /** Whether it can have been held until then, as far as anybody hears: it has hardly got softer. */
  readonly held: boolean
}

/** Where a recording stops while it still sounds. Undefined where it ends as it should. */
export function stopOf(channels: Channels, rate: number): Stop | undefined {
  let last = channels[0].length
  while (last > 0 && channels.every((channel) => Math.abs(channel[last - 1]) < SOUND)) last -= 1
  if (last < LEAST_SEC * rate) return undefined
  const frames = (seconds: number): number => Math.round(seconds * rate)
  if (restAt(channels, last, -1, frames(MOMENT_SEC), frames(STRETCH_SEC)) > FADED_DB)
    return undefined
  const at = last - frames(EDGE_SEC)
  if (isParted(channels, at, rate)) return undefined
  const step = frames(STEP_SEC)
  const levels = Array.from({ length: Math.floor(at / step) }, (_, n) =>
    loudIn(channels, at - (n + 1) * step, at - n * step),
  )
  const under = levels.reduce((most, level) => Math.max(most, level), -Infinity) - levels[0]
  const most = Math.min(Math.round(END_SEC / STEP_SEC), Math.floor(END_SHARE * levels.length))
  // Read from its end back, so what rises there falls in the sound.
  const falls = slopeOf(levels.slice(0, most)) / STEP_SEC
  if (under > STILL_DB) return undefined
  const held = under < (falls < LEAST_FALL ? DIED_ANYWAY_DB : DIED_DB)
  return { at, held }
}

/** Whether a sound is silent and goes on after it, in the stretch up to frame `at` that says how it dies away. */
function isParted(channels: Channels, at: number, rate: number): boolean {
  const half = Math.round((MOMENT_SEC / 2) * rate)
  const count = Math.floor(Math.min(END_SEC * rate, END_SHARE * at) / half) - 1
  const levels = Array.from({ length: Math.max(0, count) }, (_, n) =>
    loudIn(channels, at - (n + 2) * half, at - n * half),
  )
  const beside = Math.round((BESIDE_SEC * rate) / half)
  const loudest = (those: readonly number[]): number =>
    those.reduce((most, level) => Math.max(most, level), -Infinity)
  const silent = levels.filter((level, n) => {
    const [after, before] = [
      levels.slice(Math.max(0, n - beside), n),
      levels.slice(n + 1, n + 1 + beside),
    ]
    return Math.min(loudest(after), loudest(before)) - level > SILENT_DB
  })
  return (silent.length + 1) * half > SLIP_SEC * rate
}

/** How much each value is above the one before it, as the straight line that fits them best has it. */
function slopeOf(values: readonly number[]): number {
  const middle = (values.length - 1) / 2
  let [both, squares] = [0, 0]
  values.forEach((value, i) => {
    both += (i - middle) * value
    squares += (i - middle) ** 2
  })
  return both / (squares || 1)
}
