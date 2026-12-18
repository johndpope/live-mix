// What a note is made of over its first partial. Most sounds have a row of
// partials at two, three and more times their pitch, and a tone with none is as
// plain as the beep of a test. How strong they are changes with the height: an
// instrument that is full around middle C can have next to none two octaves
// further up. So each note is looked at by itself, in what its part plays.

import { noteFrequency } from '../../dsp/note-frequency'
import { type PlayedNote } from '../piece/perform'
import { type RenderedPiece } from '../piece/render'
import { ownSound, powerGainAt, roomFor } from './own-sound'
import { type PartRows } from './rows'
import { Spectrum } from './spectrum'

/**
 * The stroke of a note is over so many seconds after it begins. What is held of
 * it from there on, and no more than so many of it, is looked at in its middle,
 * for no longer than so many.
 */
const AFTER = 0.08
const MOST = 0.35
const LOOK = 0.05
/** So many partials are counted, as far as they lie under this, in Hz. */
const PARTIALS = 12
const HIGHEST = 16_000
/** What lies this near to a partial belongs to it, as a share of the pitch: a tone can be bent, and strings are a little sharp up there. */
const WIDE = 0.04
/** And whatever lies within so many steps of the look, which tells nothing closer apart. */
const STEPS = 3

/** The power of each partial of a note in the finished piece, the first one first, with what the effects of its part make of it. */
export type Partials = (rows: PartRows, note: PlayedNote) => readonly number[]

/** What measures them in the parts of a piece. */
export function partialsIn(rendered: RenderedPiece): Partials {
  const { sampleRate } = rendered.audio
  const size = 2 ** Math.floor(Math.log2(LOOK * sampleRate))
  const [seen, room] = [new Spectrum(size), roomFor(sampleRate, size)]
  return (rows, { atSec, durSec, note }) => {
    const held = Math.min(MOST, Math.max(LOOK, durSec - AFTER))
    const from = Math.round((atSec + AFTER + (held - LOOK) / 2) * sampleRate)
    const powers = seen.look(ownSound(rows, rendered, from, room), 0)
    const [hz, step] = [noteFrequency(note), sampleRate / size]
    const wide = Math.max(WIDE * hz, STEPS * step)
    const gain = powerGainAt(rows, atSec + AFTER)
    const count = Math.min(PARTIALS, Math.floor((Math.min(HIGHEST, sampleRate / 2) - wide) / hz))
    return Array.from({ length: Math.max(0, count) }, (_, n) => {
      let sum = 0
      const last = Math.floor(((n + 1) * hz + wide) / step)
      for (let bin = Math.ceil(((n + 1) * hz - wide) / step); bin <= last; bin += 1)
        sum += powers[bin]
      return sum * gain
    })
  }
}

/** How strong all the partials over the first one are beside it, in dB. What lies 60 dB under it and more is as good as none. */
export const overtonesIn = ([first, ...others]: readonly number[]): number => {
  const all = others.reduce((sum, power) => sum + power, 0)
  return Math.max(-60, 10 * Math.log10((all + 1e-14) / (first + 1e-14)))
}
