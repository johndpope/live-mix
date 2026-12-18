// How a note that somebody holds comes up and goes down by itself. The vibrato of
// a breath, a bow or a voice has it come up several times a second, and each of
// those can be heard as something that begins. What is struck while a note goes
// on, or tongued anew, comes up by far more than the note does before and after.

import { type PlanarAudio } from '../../core/render/encode'

/** The levels are looked at in steps of this many seconds, two of them at a time. */
const STEP_SEC = 0.01
/** A rise goes from the softest of so many steps before a place to the loudest of as many after it: a slow vibrato takes about as long. */
const REACH = 8
/** Where something was heard to begin its rise is looked for from so many steps before to so many after. */
const [BEFORE, AFTER] = [3, 6]
/** What a note does by itself is seen in so many steps to either side of that, without so many that lie beside it. */
const [AROUND, BESIDE] = [100, 15]
/** Of its rises there this share is smaller than the usual one. Between strokes that are of any use it lies still for longer. */
const USUAL = 0.4
/** A stroke comes up by more than so many times the usual rise, and by so many dB more. Where the highs do not come up at once it takes the more of the two. */
const [AT_ONCE, SLOWLY, MORE_DB] = [3, 3.5, 2]
/** Under this there is nothing to hear, as a power. */
const NOTHING = 1e-12

/** Whether something comes up at a place by more than what sounds there does by itself, given whether its highs come up at once. */
export type StandsOut = (atSec: number, isAtOnce: boolean) => boolean

/** What stands out in a recording from what goes on in it, by the level of `mix` or by that of the highs of its channels. */
export function standingOut(mix: Float32Array, { channels, sampleRate }: PlanarAudio): StandsOut {
  const size = Math.max(1, Math.round(STEP_SEC * sampleRate))
  const all = [levelsIn([mix], size, 0), levelsIn(channels, size, 1)]
  return (atSec, isAtOnce) => {
    const at = Math.round((atSec * sampleRate) / size)
    return all.some((levels) => {
      const near = risesIn(levels, at - BEFORE, at + AFTER + 1)
      // A vibrato can begin there, or be over.
      const usual = Math.max(
        usualOf(risesIn(levels, at - AROUND, at - BESIDE)),
        usualOf(risesIn(levels, at + BESIDE, at + AROUND)),
      )
      return Math.max(0, ...near) > (isAtOnce ? AT_ONCE : SLOWLY) * usual + MORE_DB
    })
  }
}

/** The level of each step with the one before it, in dB: of the waves as they are, or of how far each frame is from the one `before` it, which leaves their highs. */
function levelsIn(channels: readonly Float32Array[], size: number, before: 0 | 1): Float64Array {
  const power = new Float64Array(Math.floor(channels[0].length / size))
  for (const channel of channels) {
    for (let step = 0; step < power.length; step += 1) {
      for (let i = Math.max(before, step * size); i < (step + 1) * size; i += 1) {
        const value = before === 0 ? channel[i] : channel[i] - channel[i - 1]
        power[step] += value * value
      }
    }
  }
  const frames = 2 * size * channels.length
  return power.map(
    (own, step) => 10 * Math.log10((own + power[Math.max(0, step - 1)]) / frames + NOTHING),
  )
}

/** By how much it comes up at each step between two. */
function risesIn(levels: Float64Array, from: number, to: number): number[] {
  const rises: number[] = []
  for (let at = Math.max(0, from); at < Math.min(levels.length, to); at += 1) {
    const before = levels.subarray(Math.max(0, at - REACH), at + 1)
    const after = levels.subarray(at, at + REACH + 1)
    rises.push(Math.max(...after) - Math.min(...before))
  }
  return rises
}

/** The usual one of some rises, 0 for none. */
const usualOf = (rises: readonly number[]): number =>
  [...rises].sort((a, b) => a - b)[Math.floor(USUAL * rises.length)] ?? 0
