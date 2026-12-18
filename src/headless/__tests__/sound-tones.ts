// Whether a sound has a note in it. An ear hears a tone where one line of the
// spectrum stands far over what lies around it, so that is what is measured:
// each line against its own sixth of an octave.

import { type Heard, spectrum } from './sound-support'

/** The lines to either side of one that belong to it: a pure tone is that wide in a spectrum. */
const OWN = 3

export interface Tone {
  readonly hz: number
  /** How far it stands over the mean of what lies within a sixth of an octave around it, in dB. */
  readonly over: number
}

/** The line that stands out most between two frequencies. */
export function clearest({ mid, rate }: Heard, low = 200, high = 0.42 * rate): Tone {
  const { power, step } = spectrum(mid, rate)
  const summed = new Float64Array(power.length + 1)
  for (let k = 0; k < power.length; k += 1) summed[k + 1] = summed[k] + power[k]
  let found: Tone = { hz: 0, over: -Infinity }
  for (let k = Math.ceil(low / step); k < Math.floor(high / step); k += 1) {
    if (power[k] < power[k - 1] || power[k] <= power[k + 1]) continue
    const from = Math.min(Math.floor(k * 2 ** (-1 / 12)), k - OWN - 4)
    const to = Math.max(Math.ceil(k * 2 ** (1 / 12)), k + OWN + 4)
    const own = summed[k + OWN + 1] - summed[k - OWN]
    const around = (summed[to + 1] - summed[from] - own) / (to - from - 2 * OWN)
    const over = 10 * Math.log10(power[k] / (around + 1e-30))
    if (over > found.over) found = { hz: k * step, over }
  }
  return found
}

/** How far the clearest tone of a stretch stands out, in dB. Noise has about 10 of it, and a bell 30 and more. */
export const standsOut = (sound: Heard, low?: number, high?: number): number =>
  clearest(sound, low, high).over
