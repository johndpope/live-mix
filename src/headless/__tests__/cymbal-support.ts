// A cymbal that is computed, for the tests of what has no note: some sixty
// lines at no whole multiples of anything, each of which swings by itself, and
// noise. One low line is as strong in it as one was measured in recorded rides,
// and is no note all the same.

import { seededRandom } from '../../core/clips/chance'
import { type PlanarAudio } from '../../core/render/encode'

export interface CymbalOf {
  /** Its low line, in Hz. */
  readonly low?: number
  /** How far that lies under the whole, in dB. */
  readonly under?: number
  readonly seconds?: number
  /** Another one is another cymbal. */
  readonly seed?: number
  readonly rate?: number
}

const LINES = 60
/** The lines of a plate lie as far from each other at any height, in Hz. */
const [LOWEST, APART] = [620, 105]

/** One stroke of a cymbal that nobody has recorded. */
export function cymbalOf({
  low = 459,
  under = 5.3,
  seconds = 3,
  seed = 1,
  rate = 48_000,
}: CymbalOf = {}): PlanarAudio {
  const random = seededRandom(seed, 'the cymbal of a test')
  const sound = new Float32Array(Math.round(seconds * rate))
  /** Adds a line that dies away by so many dB in a second, with a fainter one beside it that it beats with. */
  const add = (hz: number, gain: number, dies: number, beats: number): void => {
    const [turn, other] = [2 * Math.PI * random(), 2 * Math.PI * random()]
    for (let n = 0; n < sound.length; n += 1) {
      const sec = n / rate
      const at = 2 * Math.PI * hz * sec
      const swings = Math.sin(at + turn) + beats * Math.sin(at + 2 * Math.PI * 1.7 * sec + other)
      sound[n] += gain * 10 ** ((-dies * sec) / 20) * swings
    }
  }
  const gain = 0.02
  for (let i = 0; i < LINES; i += 1) {
    add(LOWEST + APART * (i + 0.8 * random()), gain * (0.6 + 0.8 * random()), 9, 0.3)
  }
  // All the others together have this power, and the low one is so far under the whole.
  const share = 10 ** (-under / 10)
  const others = LINES * (gain * gain * 1.05) * 1.09
  add(low, Math.sqrt((others * share) / (1 - share)), 8, 0.05)
  for (let n = 0; n < sound.length; n += 1) {
    const sec = n / rate
    const hiss = 0.02 * 10 ** -sec + 0.3 * Math.exp(-sec / 0.004)
    sound[n] = 0.5 * (sound[n] + hiss * (2 * random() - 1)) * Math.min(1, sec / 0.001)
  }
  return { channels: [sound], sampleRate: rate }
}
