// The place where something that goes round comes back to its own start. What
// was played past its end is laid over its start, so nothing stops and nothing
// begins there.

import { noteFrequency } from '../../dsp/note-frequency'

/** Two sounds further from alike than this are weighed as if they were this far: they would have to be made ever louder. */
const LEAST_ALIKE = -0.5
/** How far a note that is held may be moved so that it meets its own start, in semitones: three cents. */
const UNHEARD = 0.03

/**
 * The first `frames` frames of a sound, with up to `over` of those that come
 * after them laid over their start, and as loud there as on both sides of it.
 * A beat that comes round is the same sound twice, and its two halves add up.
 * A chord that has been held for a minute is at another place in its waves
 * each time and they do not, so how the two are weighed follows from how
 * alike they are.
 */
export function joined(
  channels: readonly Float32Array[],
  frames: number,
  over: number,
): Float32Array[] {
  const span = Math.min(over, frames, channels[0].length - frames)
  let [start, past, both] = [0, 0, 0]
  for (const channel of channels) {
    for (let i = 0; i < span; i += 1) {
      start += channel[i] ** 2
      past += channel[frames + i] ** 2
      both += channel[i] * channel[frames + i]
    }
  }
  const alike = start * past > 0 ? Math.max(LEAST_ALIKE, both / Math.sqrt(start * past)) : 1
  return channels.map((channel) => {
    const round = channel.slice(0, frames)
    for (let i = 0; i < span; i += 1) {
      const rise = (i + 0.5) / span
      const fall = 1 - rise
      const strength = Math.sqrt(rise ** 2 + fall ** 2 + 2 * alike * rise * fall)
      round[i] = (channel[i] * rise + channel[frames + i] * fall) / strength
    }
    return round
  })
}

/**
 * The note that is held for a round of `seconds` at a pitch that has a whole
 * number of waves in it, so that a plain tone meets its own start. The note as
 * it is where that would be heard, in a short round of a low one.
 */
export function wholeWaves(note: number, seconds: number): number {
  const waves = noteFrequency(note) * seconds
  const moved = 12 * Math.log2(Math.round(waves) / waves)
  return Math.abs(moved) <= UNHEARD ? note + moved : note
}
