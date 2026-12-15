// One bar in the place of many: a part that goes on with what it played once,
// as a pattern does that nobody comes back to.

import { type JsonValue } from '../../core/json'
import { OFF } from '../piece/plays'
import { quoted } from '../say'
import { changeIn, isPlayed, sectionsOf, type WrittenSection } from './document'
import { type Fault, type FinishedPiece, firstFrom } from './types'
import { exactly, NEAR, togetherIn, writtenIn, type WrittenNotes } from './written'

/** A part, and sections that follow each other in which it is to play one bar. */
interface Row {
  readonly part: string
  readonly sections: readonly WrittenSection[]
}

export const oneBar: Fault = {
  name: 'one_bar',
  said: 'a part that plays one of its bars over and over',
  of: 'whole',
  unit: 'bars in a row',
  strengths: [4, 8, 12, 16],
  raises: ['one_bar'],
  plant: (piece, strength, pick) => {
    const sections = sectionsOf(piece)
    return firstFrom(rowsOf(piece, sections, strength), pick, ({ part, sections: row }) => {
      const found = barIn(piece, part, row)
      return (
        found && {
          change: changeIn(
            ...([sections, 'play', part] as const),
            new Map(row.map(({ name, shape }) => [name, found.over(shape.bars)])),
            OFF,
          ),
          said: `${quoted(part)} plays bar ${found.bar + 1} of ${found.section} over and over, at least ${strength} times in a row`,
        }
      )
    })
  },
}

/** Where a part can play one bar so often: first where it plays all through, then where it would come in for it. */
function rowsOf(
  { report: { piece } }: FinishedPiece,
  sections: readonly WrittenSection[],
  bars: number,
): Row[] {
  const form = (piece?.sections ?? []).flatMap(
    ({ name }) => sections.find((section) => section.name === name) ?? [],
  )
  // One that plays the same bar all the time already has nothing to lose.
  const parts = (piece?.parts ?? []).filter(
    ({ loudness, range, different }) => loudness !== null && range && different > 1,
  )
  const rows = parts.flatMap(({ name: part }) =>
    form.flatMap((_, at) => {
      const row = inARow(form.slice(at), bars)
      return row ? [{ part, sections: row }] : []
    }),
  )
  const isFull = ({ part, sections: row }: Row): boolean =>
    row.every((section) => isPlayed(section, part))
  return [...rows.filter(isFull), ...rows.filter((row) => !isFull(row))]
}

/**
 * The first of these sections, as many as have so many bars. Nothing where they
 * end before that, or where the count of the bars does not go on.
 */
function inARow(form: readonly WrittenSection[], bars: number): WrittenSection[] | undefined {
  let count = 0
  for (const [at, { shape }] of form.entries()) {
    if (shape.beatsPerBar !== form[0].shape.beatsPerBar || shape.pickup) return undefined
    count += shape.bars
    if (count >= bars) return form.slice(0, at + 1)
  }
  return undefined
}

/**
 * The first bar of a part in which a note begins, from the first of these
 * sections in which all that it plays is written note by note, and that bar
 * as what fills so many. A note that goes on past its end is let go there.
 */
function barIn(
  { document }: FinishedPiece,
  part: string,
  row: readonly WrittenSection[],
): { bar: number; section: string; over: (bars: number) => JsonValue } | undefined {
  for (const section of row) {
    const lines = togetherIn(section, part).map((play) => writtenIn(document, section, play))
    const begins = lines.flatMap((line) => line?.notes.map(({ beat }) => beat) ?? [])
    if (begins.length === 0 || !lines.every((line): line is WrittenNotes => line !== undefined)) {
      continue
    }
    const { beatsPerBar } = section.shape
    const bar = Math.floor(Math.min(...begins) / beatsPerBar + NEAR)
    const from = bar * beatsPerBar
    const inIt = lines.flatMap(({ notes, ...how }) => {
      const own = notes.flatMap((note) => {
        const beat = note.beat - from
        const isIn = beat > -NEAR && beat < beatsPerBar - NEAR
        return isIn ? [{ ...note, beat, beats: Math.min(note.beats, beatsPerBar - beat) }] : []
      })
      return own.length > 0 ? [{ notes: own, ...how }] : []
    })
    const over = (bars: number): JsonValue =>
      inIt.map(({ notes, ...how }) => ({
        ...how,
        notes: Array.from({ length: bars }, (_, n) =>
          notes.map((note) => exactly({ ...note, beat: note.beat + n * beatsPerBar })),
        ).flat(),
      }))
    return { bar, section: section.name, over }
  }
  return undefined
}
