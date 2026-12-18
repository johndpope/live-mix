// The strokes of a recording of one drum, however a part plays it: struck by a
// key, held, or as a piece that is cut from it. Which drum it is its name says
// better than a reading does, which finds no stroke in a cymbal that swells up
// and takes many a tom for a kick with a hat.

import { type PlayedPart } from '../piece/perform'
import { type Timeline } from '../piece/timeline'
import { heardOf } from './carry'
import { type MappedDrum } from './drum-map'
import { cutRun, type TakeRead } from './recorded'
import { type SheetStroke } from './types'
import { drumStroke, strokesIn } from './written'

/** What is read this near the end of a recording is no stroke. It breaks off there, which begins as one does. In seconds. */
const BREAKS_OFF_SEC = 0.05

/**
 * Every stroke of a part that plays such a recording. One that goes round and
 * one of several strokes play what was `read` in them where they are held or cut.
 */
export function drumStrokes(
  played: PlayedPart,
  takes: readonly TakeRead[],
  { drum, read, timeline }: OneDrum,
): SheetStroke[] {
  const { notes, held } = played
  const one = strokeOf(played, takes)
  if (!one) return [...read, ...strokesIn({ notes, held: [] }, drum, timeline)]
  const pieces = notes.flatMap(({ cut, note, beat, atSec, durSec, gain }) => {
    if (!cut) return []
    const { carry } = cutRun(cut, takes[0], { atSec, durSec, gain })
    const from = { is: 'written', key: note, beat } as const
    return heardOf(one, carry).map((heard) =>
      drumStroke({ ...heard, key: note, gain, from }, drum, timeline),
    )
  })
  return [...strokesIn({ notes, held }, drum, timeline), ...pieces]
}

interface OneDrum {
  readonly drum: MappedDrum
  /** The strokes that were read in what is held of it and cut from it. */
  readonly read: readonly SheetStroke[]
  readonly timeline: Timeline
}

/** Where a recording of one stroke has it. Undefined for any other. */
function strokeOf(
  { part: { sound } }: PlayedPart,
  takes: readonly TakeRead[],
): { readonly atSec: number; readonly endSec: number } | undefined {
  const { plays } = sound
  if (plays.kind !== 'recording' || plays.loop || takes.length === 0) return undefined
  const [{ playing, seconds }] = takes
  const all = playing.strokes.filter(({ atSec }) => atSec < seconds - BREAKS_OFF_SEC)
  const [first = { atSec: 0, endSec: seconds }, ...others] = all
  return others.length === 0 ? first : undefined
}
