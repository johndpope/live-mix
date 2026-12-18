// How often each of the twelve tones is heard. A piece in D minor in which an
// F sharp sounds a quarter of the time has a wrong note somewhere, whatever
// anyone wrote, and beside the version before it a new one stands out.

import { isDrumOnKey, UNDER } from './harmony-rubs'
import { type Scene } from './harmony-scene'

/** In how many hundredths of the time in which anything sounds each of the twelve tones is heard, from C to B. */
export function twelveOf({ tones, whole, frames }: Scene): number[] {
  const isHeard = Array.from({ length: 12 }, () => new Uint8Array(frames))
  for (const tone of tones) {
    const heard: number[] = []
    for (let frame = tone.from; frame < tone.to; frame += 1) {
      if (tone.isThere(frame) && tone.levelAt(frame) > whole[frame] - UNDER) heard.push(frame)
    }
    // A stroke that is over at once has a height of its own, and is no note to anybody.
    if (tone.isStruck && !isDrumOnKey(tone, heard.length)) continue
    for (const frame of heard) isHeard[tone.pitchClass][frame] = 1
  }
  const all = whole.reduce((count, level) => count + (level > SILENCE ? 1 : 0), 0)
  return isHeard.map((row) =>
    all === 0 ? 0 : Math.round((100 * row.reduce((count, each) => count + each, 0)) / all),
  )
}

/** All that sounds in a moment is this loud, in dB, or it is silent. */
const SILENCE = -60
