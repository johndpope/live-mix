// An example of the guide that is sent as somebody's own piece. The guide shows how a
// piece is written, and every example of it plays as it stands. So whoever takes its
// notes along hands over a piece that others have been handed too, and nothing that is
// measured of it says so.

import { type JsonObject, type JsonValue } from '../../core/json'
import { isMap, mapIn } from '../piece/change-mix'
import { type ToMend } from '../report/game'
import { quoted } from '../say'
import { GUIDE_PAGES } from './guide/pages.gen'

/** A piece as short as one can be. The description of `make_music` shows it, and it is seen before any page of the guide. */
export const LEAST_PIECE =
  '{"title":"Harbour at six","tempo":84,"key":"D minor","parts":{"keys":{"sound":"felt-piano"},"bass":{"sound":"string-bass"}},"sections":{"A":{"bars":4,"chords":"Dm9 | Bbmaj7 | F6 | C6","play":{"keys":"D4:1 F4:.5 A4:.5 C5:2 | D5:1.5 C5:.5 A4:2 | [F4 A4 D5]:4 | r:1 G4:1 A4:2","bass":{"follow":"bass"}}}},"form":"A A"}'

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
  /** Where it stands, as in `music_guide "composing"`. */
  readonly place: string
  readonly lines: ReadonlySet<string>
}

let known: readonly Example[] | undefined

/** The examples of the guide. They are read from its pages once, when the first piece is sent. */
const examples = (): readonly Example[] =>
  (known ??= GUIDE_PAGES.flatMap(({ topic, text }) =>
    [...text.matchAll(/^```json piece\n([^]*?)^```/gm)].map(([, json]) => ({
      place: `music_guide ${quoted(topic)}`,
      lines: linesOf(JSON.parse(json) as JsonObject),
    })),
  ))

/** The one that is seen first. Its tune is all that it has, so that alone tells whose it is, whatever stands beside it. */
const LEAST: Example = {
  place: 'the description of make_music',
  lines: linesOf(JSON.parse(LEAST_PIECE) as JsonObject),
}

/**
 * What there is to put right in a piece whose lines of notes are for more than a half those
 * of one example, and where it stands if that is in a bank. It is made all the same.
 */
export function ofTheGuide(piece: JsonObject, path?: string): ToMend[] {
  const own = [...linesOf(piece)]
  const ofAPage = examples().find(({ lines }) => {
    const same = own.filter((line) => lines.has(line)).length
    const isAll = same > 1 && same === lines.size
    return (same >= ENOUGH || isAll) && same > own.length / 2
  })
  const example = ofAPage ?? (own.some((line) => LEAST.lines.has(line)) ? LEAST : undefined)
  if (!example) return []
  const plays = path === undefined ? 'sections: They play' : `${path}: It plays`
  return [
    {
      said: `${plays} the notes of the example in ${example.place}, which shows only how a piece is written.`,
      how: 'Write a tune, chords and sections in place of these for whoever asked, or tell them where this one is from.',
    },
  ]
}
