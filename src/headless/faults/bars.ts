// One bar in the place of many: a part that goes on with what it played once,
// as a pattern does that nobody comes back to.

import { type JsonValue } from '../../core/json'
import { MOST_TOGETHER, OFF } from '../piece/plays'
import { quoted } from '../say'
import { changeIn, isPlayed, sectionsOf, type WrittenSection } from './document'
import { type Fault, type FinishedPiece, firstFrom } from './types'
import { exactly, NEAR, togetherIn, writtenIn, type WrittenNotes } from './written'

/** A part, and sections that follow each other in which it is to play one bar. */
interface Row {
  readonly part: string
  readonly sections: readonly WrittenSection[]
  /** How many bars of each it is to fill, by its name: the first so many. All of them, but in the last section. */
  readonly filled: ReadonlyMap<string, number>
}

/** What a part plays in a section. */
interface Played {
  /** Each thing that sounds together there. Nothing where one is played in any other way than by its notes. */
  readonly lines?: readonly WrittenNotes[]
  /** What begins in each bar, as a text that is the same for bars that are alike: empty for one in which nothing does. */
  readonly bars: readonly Bar[]
}

/** What begins in a bar. Nothing where that is not written note by note, so that nobody knows here. */
type Bar = string | undefined

/** Two notes this near stand in one place of a bar: a beat has so many. */
const PLACES_IN_A_BEAT = 48

export const oneBar: Fault = {
  name: 'one_bar',
  said: 'a part that plays one of its bars over and over',
  of: 'whole',
  unit: 'bars in a row',
  strengths: [4, 8, 12, 16],
  raises: ['one_bar'],
  plant: (piece, strength, pick) => {
    const sections = sectionsOf(piece)
    const form = formOf(piece, sections)
    return firstFrom(rowsOf(piece, form, strength), pick, ({ part, sections: row, filled }) => {
      const played = new Map(
        sections.map((section) => [section.name, playedIn(piece, part, section)]),
      )
      /** How often in a row the part plays a bar at most, with this one in the place of all that are to be filled. */
      const inARow = (bar?: string): number => {
        const bars = form.flatMap(({ name }) => {
          const own = played.get(name)?.bars ?? []
          const count = bar === undefined ? 0 : (filled.get(name) ?? 0)
          return [...Array<Bar>(count).fill(bar), ...own.slice(count)]
        })
        return mostInARow(bars, piece.report.piece?.loop ?? false)
      }
      if (inARow() >= strength) return undefined
      for (const { name, shape } of row) {
        // One that has its like beside it would come more often than it is said to.
        const at = played.get(name)?.bars.findIndex((bar) => inARow(bar) === strength) ?? -1
        const now = at < 0 ? undefined : filledWith(at, name, filled, played, shape.beatsPerBar)
        if (now) {
          return {
            change: changeIn(sections, 'play', part, now, OFF),
            said: `${quoted(part)} plays bar ${at + 1} of ${name} over and over, ${strength} times in a row`,
          }
        }
      }
      return undefined
    })
  },
}

/** The sections of a piece as they follow each other. */
const formOf = (
  { report: { piece } }: FinishedPiece,
  sections: readonly WrittenSection[],
): WrittenSection[] =>
  (piece?.sections ?? []).flatMap(
    ({ name }) => sections.find((section) => section.name === name) ?? [],
  )

/** Where a part can play one bar so often: first where it plays all through, then where it would come in for it. */
function rowsOf(
  { report: { piece } }: FinishedPiece,
  form: readonly WrittenSection[],
  bars: number,
): Row[] {
  // One that plays the same bar all the time already has nothing to lose.
  const parts = (piece?.parts ?? []).filter(
    ({ loudness, range, different }) => loudness !== null && range && different > 1,
  )
  const rows = parts.flatMap(({ name: part }) =>
    form.flatMap((_, at) => {
      const row = firstBars(form.slice(at), bars)
      return row ? [{ part, ...row }] : []
    }),
  )
  const isFull = ({ part, sections }: Row): boolean =>
    sections.every((section) => isPlayed(section, part))
  return [...rows.filter(isFull), ...rows.filter((row) => !isFull(row))]
}

/**
 * So many bars from the start of these sections on. Nothing where they end
 * before that, or where the count of the bars does not go on.
 */
function firstBars(form: readonly WrittenSection[], bars: number): Omit<Row, 'part'> | undefined {
  const filled = new Map<string, number>()
  let left = bars
  for (const [at, { name, shape }] of form.entries()) {
    if (shape.beatsPerBar !== form[0].shape.beatsPerBar || shape.pickup) return undefined
    filled.set(name, Math.min(left, shape.bars))
    left -= shape.bars
    if (left <= 0) return { sections: form.slice(0, at + 1), filled }
  }
  return undefined
}

function playedIn({ document }: FinishedPiece, part: string, section: WrittenSection): Played {
  const { bars, beatsPerBar } = section.shape
  const lines = togetherIn(section, part).map((play) => writtenIn(document, section, play))
  const isWritten = lines.every((line): line is WrittenNotes => line !== undefined)
  if (!isWritten) return { bars: Array<Bar>(bars).fill(undefined) }
  const begins = Array.from({ length: bars }, (_, bar) => {
    const from = bar * beatsPerBar
    return between(lines, from, from + beatsPerBar)
      .flatMap(({ notes }) => notes)
      .map(({ beat, note }) => `${Math.round((beat - from) * PLACES_IN_A_BEAT)} ${note}`)
  })
  return { lines, bars: begins.map((bar) => bar.sort().join()) }
}

/** The notes that begin from one beat to another. One that goes on past that is let go there. */
function between(lines: readonly WrittenNotes[], from: number, to: number): WrittenNotes[] {
  return lines.flatMap(({ notes, ...how }) => {
    const own = notes.flatMap((note) =>
      note.beat > from - NEAR && note.beat < to - NEAR
        ? [{ ...note, beats: Math.min(note.beats, to - note.beat) }]
        : [],
    )
    return own.length > 0 ? [{ notes: own, ...how }] : []
  })
}

/**
 * How often in a row the same bar comes at most, of those in which something
 * begins. One beside them that is not known counts as well, since it can be
 * the same. A piece that goes round goes on from its last bar into its first.
 */
function mostInARow(bars: readonly Bar[], loop: boolean): number {
  const all = loop ? [...bars, ...bars] : bars
  let most = 0
  let run = 0
  all.forEach((bar, at) => {
    const before = at > 0 ? all[at - 1] : ''
    if (bar === '') run = 0
    else if (bar === undefined) run = before ? run + 1 : 1
    else run = bar === before ? run + 1 : before === undefined ? 2 : 1
    most = Math.max(most, run)
  })
  return Math.min(most, bars.length)
}

/**
 * What a part plays in each section that is to be filled with a bar of `name`:
 * that bar so many times, and then what it played there. Nothing where that is
 * not written note by note, or where more would sound together than can.
 */
function filledWith(
  bar: number,
  name: string,
  filled: Row['filled'],
  played: ReadonlyMap<string, Played>,
  beatsPerBar: number,
): Map<string, JsonValue> | undefined {
  const from = bar * beatsPerBar
  const one = between(played.get(name)?.lines ?? [], from, from + beatsPerBar)
  const now = new Map<string, JsonValue>()
  for (const [section, count] of filled) {
    const { lines, bars } = played.get(section) ?? { bars: [] }
    if (!lines && count < bars.length) return undefined
    const again = one.map(({ notes, ...how }) => ({
      ...how,
      notes: Array.from({ length: count }, (_, n) =>
        notes.map((note) => ({ ...note, beat: note.beat - from + n * beatsPerBar })),
      ).flat(),
    }))
    const all = [...again, ...between(lines ?? [], count * beatsPerBar, Infinity)]
    if (all.length > MOST_TOGETHER) return undefined
    now.set(
      section,
      all.map(({ notes, ...how }) => ({ ...how, notes: notes.map(exactly) })),
    )
  }
  return now
}
