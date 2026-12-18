// What was measured of everything that ships with the package, one short row a
// thing (`facts.gen.ts`), and how a row is written and read. A row has the
// figures its kind has and no others, two digits of each that count.

import { MEASURED } from './facts.gen'
import { type CatalogueEntry, type CatalogueFacts, type CatalogueKind } from './types'

/** What goes into an effect while it is measured, in LUFS: what the parts of a piece come to before theirs. */
export const INTO_EFFECTS = -20

/** Two digits that count, and no zero before the point: most of the file is these. */
const short = (value: number): string =>
  String(Number(value.toPrecision(2))).replace(/^(-?)0\./, '$1.')
const whole = (value: number): string => String(Math.round(value) + 0)

/** The figures of one thing as its row has them. */
export function rowOf(kind: CatalogueKind, facts: CatalogueFacts): string {
  const { loudness, brightness, attack, tail, seconds, lowest, highest, brighter = 0 } = facts
  const figures = [whole(loudness), short(brightness)]
  switch (kind) {
    case 'sound':
      figures.push(short(attack ?? 0), short(tail ?? 0), short(seconds))
      if (lowest !== undefined && highest !== undefined) figures.push(`${lowest}`, `${highest}`)
      break
    case 'effect':
      figures.push(short(seconds), whole(brighter))
      break
    case 'recipe':
      if (attack !== undefined && tail !== undefined) figures.push(short(attack), short(tail))
      figures.push(short(seconds))
      if (lowest !== undefined && highest !== undefined) figures.push(`${lowest}`, `${highest}`)
      break
  }
  return figures.join(' ')
}

function read(kind: CatalogueKind, row: string): CatalogueFacts {
  const [loudness, brightness, ...rest] = row.split(' ').map(Number)
  switch (kind) {
    case 'sound': {
      const [attack, tail, seconds, lowest, highest] = rest
      const facts = { loudness, brightness, attack, tail, seconds }
      return lowest === undefined ? facts : { ...facts, lowest, highest }
    }
    case 'effect': {
      const [tail, brighter] = rest
      const louder = loudness - INTO_EFFECTS
      return { loudness, brightness, tail, seconds: tail, louder, brighter }
    }
    case 'recipe': {
      if (rest.length === 1) return { loudness, brightness, seconds: rest[0] }
      const [attack, tail, seconds, lowest, highest] = rest
      const facts = { loudness, brightness, attack, tail, seconds }
      return lowest === undefined ? facts : { ...facts, lowest, highest }
    }
  }
}

/** What was measured just now, told as what is kept of the others. */
export const asKept = (kind: CatalogueKind, facts: CatalogueFacts): CatalogueFacts =>
  read(kind, rowOf(kind, facts))

type Named = Pick<CatalogueEntry, 'kind' | 'id' | 'preset'>

const keyOf = ({ kind, id, preset }: Named): string => `${kind}|${id}|${preset ?? ''}`

let rows: ReadonlyMap<string, string> | undefined

/** A line is a thing and its row, with a bar between them. A line that begins with a space is a preset of the thing before. */
function allRows(): Map<string, string> {
  const found = new Map<string, string>()
  for (const kind of ['sound', 'effect', 'recipe'] as const) {
    let id = ''
    for (const line of MEASURED[kind].split('\n')) {
      const [name, row] = line.split('|')
      const preset = name.startsWith(' ') ? name.slice(1) : undefined
      if (preset === undefined) id = name
      if (row) found.set(keyOf({ kind, id, preset }), row)
    }
  }
  return found
}

/** What was measured of a thing that ships with the package, or undefined for one that was not. */
export function factsOf(entry: Named): CatalogueFacts | undefined {
  rows ??= allRows()
  const row = rows.get(keyOf(entry))
  return row === undefined ? undefined : read(entry.kind, row)
}
