// Struck tongues of metal on one box, made by arithmetic: a small instrument
// that is tuned to no piano. When one of them is struck the others ring along
// with it, some of them as loud as itself, so its spectrum has lines in it that
// are none of its own. How far the struck one is off a key is known from its
// making. The same tongue gives the same samples.

import { seededRandom } from '../../../core/clips/chance'
import { RATE } from '../../__tests__/fixtures/made-audio'

/** A tongue that rings along with the one that is struck. */
export interface Along {
  readonly hz: number
  /** How loud it gets beside the struck one as that begins, in dB. */
  readonly db: number
  /** Seconds until it is there: the box has to carry it over. */
  readonly after?: number
  /** Seconds until it is 60 dB down. */
  readonly rings?: number
}

export interface Tongue {
  readonly hz: number
  readonly db?: number
  readonly rings?: number
  /** How many cents it is off itself right after it was struck: one that is bent far swings slower. */
  readonly begins?: number
  readonly along?: readonly Along[]
  /** How loud the knock on the box is beside it, in dB. */
  readonly knock?: number
  readonly seed?: number
}

/** The overtones of a bar that is clamped at one end, with how loud each is beside it and how much sooner it is over. */
const OVERTONES = [
  [6.27, 0.35, 5],
  [17.55, 0.1, 14],
] as const
/** How long one that was struck hard takes to settle. */
const SETTLES_SEC = 0.35
/** Frames that a line is worked out for at once. */
const STEP = 32
/** What the box says itself when it is knocked, in Hz. */
const BOX_HZ = 113

const falls = (rings: number): number => Math.log(1000) / rings

/** A tongue that is struck, with all that rings along with it. */
export function tongue(
  { hz, db = 0, rings = 4, begins = -9, along = [], knock = -8, seed = 1 }: Tongue,
  seconds: number,
): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE))
  const random = seededRandom(seed, 'tongue')
  const gain = 0.2 * 10 ** (db / 20)
  const add = (
    { at, loud, dies }: { readonly at: number; readonly loud: number; readonly dies: number },
    comesUp: (sec: number) => number,
    bends: (sec: number) => number = () => 1,
  ): void => {
    if (at > 0.45 * RATE) return
    const phase = 2 * Math.PI * random()
    let [x, y] = [Math.cos(phase), Math.sin(phase)]
    const levelAt = (sec: number): number =>
      gain * loud * Math.exp(-falls(dies) * sec) * comesUp(sec)
    // It turns and falls alike over each of these steps, of a thousandth of a second or less.
    for (let from = 0; from < out.length; from += STEP) {
      const turn = (2 * Math.PI * at * bends(from / RATE)) / RATE
      const [re, im] = [Math.cos(turn), Math.sin(turn)]
      const first = levelAt(from / RATE)
      const rise = (levelAt((from + STEP) / RATE) - first) / STEP
      for (let i = 0; i < Math.min(STEP, out.length - from); i += 1) {
        out[from + i] += (first + rise * i) * y
        ;[x, y] = [x * re - y * im, x * im + y * re]
      }
    }
  }
  const atOnce = (sec: number): number => Math.min(1, sec / 0.002)
  const settles = (sec: number): number => 2 ** ((begins * Math.exp(-sec / SETTLES_SEC)) / 1200)
  add({ at: hz, loud: 1, dies: rings }, atOnce, settles)
  for (const [ratio, loud, sooner] of OVERTONES) {
    add({ at: ratio * hz, loud, dies: rings / sooner }, atOnce, settles)
  }
  for (const one of along) {
    const { after = 0.05, rings: long = rings } = one
    const loud = 10 ** (one.db / 20)
    add({ at: one.hz, loud, dies: long }, (sec) => 1 - Math.exp(-sec / after))
  }
  const knocked = 10 ** (knock / 20)
  add({ at: BOX_HZ, loud: knocked, dies: 0.25 }, atOnce)
  for (let i = 0; i < Math.min(out.length, 0.03 * RATE); i += 1) {
    out[i] += gain * knocked * (2 * random() - 1) * Math.exp((-i / RATE) * 250)
  }
  return out
}

/** How many cents a tongue is off itself over its first second, as loud as each moment of it is. */
export function centsOff({ rings = 4, begins = -9 }: Tongue): number {
  let [sum, all] = [0, 0]
  for (let at = 0; at < 1; at += 0.001) {
    const loud = Math.exp(-falls(rings) * at)
    sum += loud * begins * Math.exp(-at / SETTLES_SEC)
    all += loud
  }
  return sum / all
}
