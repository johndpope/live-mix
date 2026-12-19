// The highs of a recording. They come up first where something is struck, and at
// once, so they tell when a stroke begins. Where they are gone again a moment
// later and nothing else is louder for it, a clock ticked or a nail hit the wood.

/** The rise is looked for this far around where the note was read. */
export const AROUND_SEC = 0.06
/** It has to be as steep as this, as a logarithm of the level over 6 ms, or the place is taken as it was read. */
const STEEP = 0.5
/** And it is louder by as much over this many of those steps after it than before, each a thousandth of a second. */
const WAVES = 20
/**
 * A clock ticks into a note, or a nail: the highs come up and are as they were
 * after so many of those steps, and all of it is no louder for it than this, as
 * a power. What is struck leaves more behind.
 */
const TICK = { over: 45, count: 40, highs: 0.15, louder: 1.12 } as const

/** The highs of a sound, which come up first where something begins. */
export interface Highs {
  /** Where they come up the steepest near a place, in seconds. Undefined where they do not come up at once. */
  readonly riseNear: (fromSec: number, atSec: number) => number | undefined
  /** Whether they come up near it at all, as they do less steeply under a soft stroke, and are not over at once. */
  readonly comeUpNear: (fromSec: number, atSec: number) => boolean
  /** Whether they are over at once where they come up, and nothing else is louder for it. */
  readonly isTickAt: (atSec: number) => boolean
}

/**
 * How the highs of a sound come up. The waves of a low note go up and down as
 * steeply as a stroke does, but they are no louder for it. In one that `hasTicks`
 * a clock may tick. In any other whatever comes up is played, also a hat.
 */
export function highsOf(
  channels: readonly Float32Array[],
  sampleRate: number,
  hasTicks: boolean,
): Highs {
  const size = Math.max(1, Math.round(sampleRate / 1000))
  const steps = Math.floor(channels[0].length / size)
  const stepSec = size / sampleRate
  /** How loud the highs are over a few steps, as a logarithm. */
  const highsOver = (first: number, count: number): number => {
    let sum = 0
    const from = Math.max(1, first * size)
    const to = Math.min(channels[0].length, (first + count) * size)
    for (const channel of channels) {
      for (let i = from; i < to; i += 1) sum += (channel[i] - channel[i - 1]) ** 2
    }
    return 0.5 * Math.log(sum / (count * size) + 1e-12)
  }
  /** How loud all of it is over a few steps, as a power. */
  const loudOver = (first: number, count: number): number =>
    channels.reduce(
      (sum, channel) =>
        channel
          .subarray(first * size, (first + count) * size)
          .reduce((all, value) => all + value * value, sum),
      0,
    )
  const highs = (step: number): number => highsOver(step - 1, 3)
  const isLouderFrom = (step: number): boolean =>
    highsOver(step, WAVES) - highsOver(step - WAVES, WAVES) > STEEP
  const [half, whole] = [3, 6]
  const isTick = (step: number): boolean => {
    const { over, count } = TICK
    const [before, after] = [step - over - half, step + over]
    if (!hasTicks || before < 0 || after + count > steps) return false
    const isOver = highsOver(after, count) - highsOver(before, count) < TICK.highs
    return isOver && loudOver(after, count) < TICK.louder * loudOver(before, count)
  }
  const firstOf = (fromSec: number): number => Math.max(0, Math.round(fromSec / stepSec))
  const lastOf = (atSec: number): number =>
    Math.min(steps - whole - 1, Math.round((atSec + AROUND_SEC) / stepSec))
  return {
    riseNear: (fromSec, atSec) => {
      let steepest = STEEP
      let where: number | undefined
      for (let step = firstOf(fromSec); step <= lastOf(atSec); step += 1) {
        const rise = highs(step + whole) - highs(step)
        if (rise > steepest) [steepest, where] = [rise, step + half]
      }
      return where !== undefined && isLouderFrom(where) ? where * stepSec : undefined
    },
    isTickAt: (atSec) => isTick(Math.round(atSec / stepSec)),
    comeUpNear: (fromSec, atSec) => {
      for (let step = firstOf(fromSec); step <= lastOf(atSec); step += 1) {
        if (isLouderFrom(step) && !isTick(step)) return true
      }
      return false
    },
  }
}
