// The sound that the files in `ffmpeg-files.ts` were made from. A test makes it
// again from this, so a decoder is held to the samples and not to another decoder.

import { seededRandom } from '../../../core/clips/chance'

/**
 * Two tones and a little noise, as whole numbers of `bits`. The second channel
 * is close to the first one, as the two sides of a recording are.
 */
export function sourceSound(frames: number, channels: number, bits: number): Int32Array[] {
  const random = seededRandom(7, 'source sound')
  const full = 2 ** (bits - 1) - 1
  const out = Array.from({ length: channels }, () => new Int32Array(frames))
  for (let i = 0; i < frames; i += 1) {
    const swell = 0.2 + 0.8 * Math.sin((Math.PI * i) / frames)
    const tone = 0.6 * Math.sin(i * 0.031) + 0.25 * Math.sin(i * 0.173 + 1)
    for (let channel = 0; channel < channels; channel += 1) {
      const noise = 0.01 * (2 * random() - 1)
      out[channel][i] = Math.round(full * swell * (tone * (1 - 0.1 * channel) + noise))
    }
  }
  return out
}
