// The fields in which two versions say something else. Whoever is told of them
// wrote them, or has them at hand, so a field is named by the key it stands under
// and by whose it is. What a key is for is not known here, so that one which
// comes later is named as well.

import { canonicalJson, type JsonObject, type JsonValue } from '../../core/json'
import { MIX } from '../piece/format'
import { rangeWords } from '../piece/range'
import { quoted } from '../say'
import { mapIn } from './heard'
import { AS_IT_COMES, moveKey, moveNamed, moveSays, pedalSays, rangeSays, UP } from './says'

/** What a document has under names of their own. */
const NAMED = ['parts', 'groups', 'spaces', 'layers', 'sections'] as const

/** Whose a field is. */
interface Whose {
  /** Where that stands: under one of these, in the mix, or in the document itself. */
  readonly kind: (typeof NAMED)[number] | 'mix' | 'whole'
  /** `keys`, or `A`. */
  readonly of: string
}

/** A field that is another in the second of two documents, or something that only one of them has. */
export interface OtherField extends Whose {
  /** The key it stands under. Absent for what only one of the two has at all. */
  readonly field?: string
  /** Of a field that says something of each of several, the one that is another: a part, a motif or what moves. */
  readonly each?: string
  /** Which of the two has it, where only one does. */
  readonly only?: 0 | 1
}

/** All in which the second of two documents says something else than the first, and not the same in other words. */
export function otherFields(
  documents: readonly [before: JsonObject, after: JsonObject],
): OtherField[] {
  const named = NAMED.flatMap((kind) => {
    const [had, has] = documents.map((document) => mapIn(document, kind))
    return allOf(has, had).flatMap((of): OtherField[] => {
      const only = onlyIn(Object.hasOwn(had, of), Object.hasOwn(has, of))
      const both = [mapIn(had, of), mapIn(has, of)]
      return only === undefined ? fieldsApart({ kind, of }, both) : [{ kind, of, only }]
    })
  })
  const itself = documents.map((document) => {
    const own = Object.entries(document).filter(([key]) => ![...NAMED, MIX].includes(key))
    return Object.fromEntries(own)
  })
  const mixes = documents.map((document) => mapIn(document, MIX))
  return [
    ...named,
    ...fieldsApart({ kind: 'mix', of: MIX }, mixes),
    ...fieldsApart({ kind: 'whole', of: '' }, itself),
  ]
}

const allOf = (...maps: readonly JsonObject[]): string[] => [...new Set(maps.flatMap(Object.keys))]

const onlyIn = (first: boolean, second: boolean): 0 | 1 | undefined =>
  first === second ? undefined : first ? 0 : 1

/** What is said in one place of a document. */
interface Said {
  readonly field: string
  readonly each?: string
  readonly says: string
}

function fieldsApart(whose: Whose, both: readonly JsonObject[]): OtherField[] {
  const [had, has] = both.map((fields) => saidIn(whose, fields))
  return [...new Map([...had, ...has])].flatMap(([key, { field, each }]) =>
    had.get(key)?.says === has.get(key)?.says
      ? []
      : [{ ...whose, field, each, only: onlyIn(had.has(key), has.has(key)) }],
  )
}

/** All that is said there, by what tells one field from the others in whatever spelling. */
function saidIn({ kind, of }: Whose, fields: JsonObject): ReadonlyMap<string, Said> {
  const isPart = kind === 'parts'
  const ofEach = (
    field: string,
    says: (value: JsonValue) => string,
    plain = (each: string): string => each,
  ): [string, Said][] =>
    Object.entries(mapIn(fields, field)).map(([each, value]) => [
      JSON.stringify([field, plain(each)]),
      { field, each, says: says(value) },
    ])
  const once = (field: string, says: string, usual?: string): [string, Said][] =>
    says === usual ? [] : [[JSON.stringify([field]), { field, says }]]
  const others = isPart ? ['range', ...rangeWords(fields)] : []
  const said = Object.keys(fields).flatMap((field) => {
    if (others.includes(field)) return []
    switch (field) {
      case 'moves': {
        const plain = (each: string): string =>
          moveKey(kind === 'sections' ? each : moveNamed(each, of))
        return ofEach(field, (value) => moveSays(value).says, plain)
      }
      case 'pedal':
        return isPart ? once(field, pedalSays(fields[field]), UP) : ofEach(field, pedalSays)
      case 'play':
      case 'motifs':
        return ofEach(field, textOf)
      default:
        return once(field, textOf(fields[field]))
    }
  })
  return new Map([...said, ...(isPart ? once('range', rangeSays(fields), AS_IT_COMES) : [])])
}

const textOf = (value: JsonValue): string => JSON.stringify(canonicalJson(value))

/**
 * Whose they are, each once and with its fields, as in `"keys" (pan, effects)`.
 * `whole` is what the document is of, and `alone` what is said of something that
 * only the first or only the second of the two has.
 */
export function ownersSaid(
  fields: readonly OtherField[],
  whole: string,
  alone: readonly [first: string, second: string],
): string[] {
  const its = new Map<string, Set<string>>()
  for (const { kind, of, field, only = 0 } of fields) {
    const isNamed = kind !== 'mix' && kind !== 'whole'
    const name = kind === 'sections' ? `section ${of}` : quoted(of)
    const owner = isNamed ? name : `the ${kind === 'mix' ? of : whole}`
    its.set(owner, new Set([...(its.get(owner) ?? []), field ?? alone[only]]))
  }
  return [...its].map(([owner, all]) => `${owner} (${[...all].join(', ')})`)
}
