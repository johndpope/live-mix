// What is heard of an instrument that makes notes of its own. Most play the
// keys they are given. A few have a note maker before them, which makes a
// chord, an answer or a whole walk out of one key and can have some of it
// played by other instruments. Which notes those are can be known without a
// render: they are made here as the render makes them, stretch by stretch.

import { madePhrase, playsMaker } from '../../dsp/patch-render'
import { type PlayedNote, type PlayedPart } from '../piece/perform'
import { type Timeline } from '../piece/timeline'
import { type Work, workOf } from '../piece/work'

/** The rate of a render, by whose frames it places its notes. */
const RATE = 48_000

/**
 * A part as what plays it: an instrument, with the notes it is given. Of one
 * that makes notes of its own, each instrument that is heard in it, with the
 * notes that were made for it.
 */
export function voicesOf(
  played: PlayedPart,
  timeline: Timeline,
  seed: number,
): readonly PlayedPart[] {
  const { part } = played
  const { plays } = part.sound
  if (plays.kind !== 'instrument' || !playsMaker(plays.patch)) return [played]
  const { patch } = plays
  const lapSec = timeline.loop ? timeline.seconds : undefined
  const stretches = workOf(played, [], { sampleRate: RATE, seed, lapSec })
  const made = stretches.flatMap((work) => madeIn(work, patch))
  const others = patch.maker?.parts ?? {}
  return [undefined, ...Object.keys(others)].flatMap((voice) => {
    const instrument = voice === undefined ? patch.instrument : others[voice]
    const notes = made
      .filter((one) => (one.voice && others[one.voice] ? one.voice : undefined) === voice)
      .map(({ voice: _, ...note }) => ({ ...note, beat: timeline.beatAt(note.atSec) }))
      .sort((a, b) => a.atSec - b.atSec || a.note - b.note)
    if (notes.length === 0 || instrument.bypass) return []
    const sound = { ...plays, patch: { ...patch, instrument, maker: undefined } }
    return [{ part: { ...part, sound: { ...part.sound, plays: sound } }, notes, held: [] }]
  })
}

interface MadeNote extends Omit<PlayedNote, 'beat'> {
  /** The voice of the note maker that plays it, where that has a name. */
  readonly voice?: string
}

/** The notes that are made in one stretch of a part, where they are in the piece. */
function madeIn(
  { stretch: { at, frames, before = 0, ring, sounds }, frames: total }: Work,
  patch: Parameters<typeof madePhrase>[0],
): MadeNote[] {
  const notes = sounds.map((each) => ({
    ...{ atSec: each.at / RATE, durSec: each.frames / RATE },
    ...{ note: each.note, gain: each.gain },
  }))
  const begins = (ring?.before ?? before) / RATE
  // Of what goes round, one round is heard. What is before and after it is there so that all is under way.
  const [first, last] = ring ? [0, frames / RATE] : [-Infinity, Infinity]
  return madePhrase(patch, { notes }, total / RATE).notes.flatMap((one) => {
    const { atSec, durSec, note, gain = 1, part: voice } = one
    const from = Math.max(first, atSec - begins)
    const until = Math.min(last, atSec - begins + durSec)
    if (until <= from) return []
    const place = { atSec: at / RATE + from, durSec: until - from }
    return [{ ...place, note, gain, written: false, ...(voice !== undefined && { voice }) }]
  })
}
