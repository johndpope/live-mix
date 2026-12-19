// Plucked strings made by arithmetic, for what is measured of recordings: how
// far each is out of tune, how loud it is and where it begins is known from its
// making. The same place in the same take gives the same samples.

import { seededRandom } from '../../../core/clips/chance'
import { hertz, RATE } from '../../__tests__/fixtures/made-audio'

export interface Pluck {
  /** Its key, and how many cents it is off that. */
  readonly key: number
  readonly cents?: number
  /** How loud it is, in dB. */
  readonly db?: number
  /** How fast it dies away: the seconds until its lowest partial is 60 dB down. */
  readonly rings?: number
  /** How many cents higher it is right after it is struck: a string that is struck hard is drawn tight. */
  readonly glide?: number
  /** How many cents higher it is at any second of it: a finger can push the string. */
  readonly pushed?: (sec: number) => number
  readonly seed?: number
}

/** How long the pitch of a string that was struck takes to come down. */
const GLIDE_SEC = 0.15
/** How stiff the string is, which spreads its partials a little. */
const STIFF = 0.0001
/** Where it is plucked, as a share of its length: its fifth partial is hardly there. */
const PLUCKED_AT = 0.21

/** A plucked string: partials that die away the sooner the higher they are, after the noise of the finger. */
export function pluck(
  { key, cents = 0, db = 0, rings = 5, glide = 0, pushed = () => 0, seed = key }: Pluck,
  seconds: number,
): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE))
  const random = seededRandom(seed, 'pluck')
  const gain = 0.4 * 10 ** (db / 20)
  for (let partial = 1; partial <= 14; partial += 1) {
    const hz = partial * hertz(key + cents / 100) * Math.sqrt(1 + STIFF * partial * partial)
    if (hz > 0.45 * RATE) break
    const loud = (gain * Math.abs(Math.sin(Math.PI * partial * PLUCKED_AT))) / partial
    const falls = (Math.log(1000) / rings) * (1 + 0.35 * (partial - 1))
    let phase = 2 * Math.PI * random()
    for (let i = 0; i < out.length; i += 1) {
      const at = i / RATE
      out[i] += loud * Math.exp(-falls * at) * Math.sin(phase)
      const higher = glide * Math.exp(-at / GLIDE_SEC) + pushed(at)
      phase += (2 * Math.PI * hz * 2 ** (higher / 1200)) / RATE
    }
  }
  const finger = Math.round(0.006 * RATE)
  for (let i = 0; i < Math.min(finger, out.length); i += 1) {
    out[i] += 0.5 * gain * (2 * random() - 1) * (1 - i / finger)
  }
  const up = Math.round(0.001 * RATE)
  for (let i = 0; i < Math.min(up, out.length); i += 1) out[i] *= i / up
  return out
}

/** How many cents a pluck is off its key over its first second, as loud as each moment of it is. */
export function centsHeard({ cents = 0, rings = 5, glide = 0 }: Pluck): number {
  let [sum, all] = [0, 0]
  for (let at = 0; at < 1; at += 0.001) {
    const loud = Math.exp((-Math.log(1000) / rings) * at)
    sum += loud * glide * Math.exp(-at / GLIDE_SEC)
    all += loud
  }
  return cents + sum / all
}
