// An example of the guide that is sent as somebody's own piece. The guide shows how a
// piece is written, and every example of it plays as it stands. So whoever takes its
// notes along hands over a piece that others have been handed too, and nothing that is
// measured of it says so.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type Issue } from '../issues'
import { isMap, mapIn } from '../piece/change-mix'
import { quoted } from '../say'
import { GUIDE_PAGES } from './guide/pages.gen'

/** A line of notes that is no longer than this can be the same by chance: a bar of eighths on one note. */
const LONG = 20
/** So many lines are enough to tell whose piece it is. An example can have no more than two: then it is both of them. */
const ENOUGH = 3

/** The lines of notes in what a section plays, wherever they stand in it. The steps of a drum machine are not told apart. */
function linesIn(played: JsonValue): string[] {
  if (typeof played === 'string') return [played.replace(/\s+/g, ' ').trim()]
  if (Array.isArray(played)) return played.flatMap(linesIn)
  return isMap(played)
    ? Object.entries(played).flatMap(([name, its]) => (name === 'steps' ? [] : linesIn(its)))
    : []
}

/** Each line of notes of a piece once: those of its motifs, and those that its sections play. */
function linesOf(piece: JsonObject): Set<string> {
  const played = Object.values(mapIn(piece, 'sections')).map((its) =>
    isMap(its) ? mapIn(its, 'play') : {},
  )
  const lines = [mapIn(piece, 'motifs'), ...played].flatMap(linesIn)
  return new Set(lines.filter((line) => line.length > LONG))
}

interface Example {
  readonly topic: string
  readonly lines: ReadonlySet<string>
}

let known: readonly Example[] | undefined

/** The examples of the guide. They are read from its pages once, when the first piece is sent. */
const examples = (): readonly Example[] =>
  (known ??= GUIDE_PAGES.flatMap(({ topic, text }) =>
    [...text.matchAll(/^```json piece\n([^]*?)^```/gm)].map(([, json]) => ({
      ...{ topic, lines: linesOf(JSON.parse(json) as JsonObject) },
    })),
  ))

/** Says so of a piece whose lines of notes are for more than a half those of one example. It is made all the same. */
export function ofTheGuide(piece: JsonObject): Issue[] {
  const own = [...linesOf(piece)]
  const example = examples().find(({ lines }) => {
    const same = own.filter((line) => lines.has(line)).length
    const isAll = same > 1 && same === lines.size
    return (same >= ENOUGH || isAll) && same > own.length / 2
  })
  if (!example) return []
  return [
    {
      ...{ kind: 'mended', path: 'sections' },
      message: `play the notes of the example in music_guide ${quoted(example.topic)}, which shows only how a piece is written. Write a tune, chords and sections of their own for whoever asked, or tell them where this one is from`,
    },
  ]
}
