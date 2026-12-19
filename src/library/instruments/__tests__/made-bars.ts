// Bars of metal or wood made by arithmetic, for what is measured of recordings of
// them. Their tones are no partials of their note, and the stick makes a noise.

import { seededRandom } from '../../../core/clips/chance'
import { hertz, RATE } from '../../__tests__/fixtures/made-audio'

/** The tones of a bar: how many times its frequency, and how loud. */
const TONES = [
  [1, 1],
  [2.76, 0.5],
  [5.4, 0.3],
  [8.93, 0.15],
] as const

export interface Bar {
  readonly key: number
  /** How loud it is, in dB. */
  readonly db?: number
  /** The seconds until its lowest tone is 60 dB down. The higher ones are gone sooner. */
  readonly rings?: number
  /** After how many seconds a hand stops it, within 30 ms. */
  readonly stopped?: number
  readonly seed?: number
}

/** A bar that is struck with a stick. */
export function bar(
  { key, db = 0, rings = 1.6, stopped = Infinity, seed = key }: Bar,
  seconds: number,
): Float32Array {
  const random = seededRandom(seed, 'bar')
  const gain = 0.3 * 10 ** (db / 20)
  const out = new Float32Array(Math.round(seconds * RATE))
  for (const [ratio, loud] of TONES) {
    const step = (2 * Math.PI * ratio * hertz(key)) / RATE
    if (step > 0.9 * Math.PI) continue
    const falls = (Math.log(1000) / rings) * (1 + 1.2 * (ratio - 1))
    const phase = 2 * Math.PI * random()
    for (let i = 0; i < out.length; i += 1) {
      out[i] += gain * loud * Math.exp((-falls * i) / RATE) * Math.sin(phase + step * i)
    }
  }
  const stick = 0.004 * RATE
  return out.map((value, i) => {
    const knock = i < stick ? 0.5 * gain * (2 * random() - 1) * (1 - i / stick) : 0
    const stops = Math.min(1, Math.max(0, (stopped - i / RATE) / 0.03))
    return stops * Math.min(1, i / (0.0005 * RATE)) * (value + knock)
  })
}
