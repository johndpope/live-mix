// What stands in a document as a word, a number or a list, written out as the
// map it is short for. A change goes into a map by its names, and puts all else
// in the place of what was there. A send that is a name alone, a hand that is a
// word or a tune that is a text would be gone as soon as a change adds
// something to it, and nobody would be told.

import { type JsonObject, type JsonValue } from '../../core/json'
import { FieldReader, inside } from '../fields'
import { type Issue } from '../issues'
import { listed } from '../names'
import { quotedName } from '../say'
import { MIX } from './format'
import { isWholeMove } from './moving-words'
import { USUAL_SEND } from './parts'
import { readPedal } from './pedal'
import { areRows, OFF, waysIn, wayOfText } from './plays'
import { bankSound } from './sounds'
import { holdsSpan } from './spans'

const isMap = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const ownOf = (map: JsonValue | undefined, key: string): JsonValue | undefined =>
  isMap(map) && Object.hasOwn(map, key) ? map[key] : undefined

/** What a change is put into, all of it, and which of its names led to one thing in it. */
interface Within {
  readonly document: JsonObject
  readonly change: JsonObject
  readonly trail: readonly string[]
}

/**
 * The map that `value` is short for, for a change that says `more` of it. A
 * text says why the change cannot go into it. Nothing where the change takes
 * its place, since it is all of such a thing by itself.
 */
type WriteOut = (
  value: JsonValue,
  more: JsonObject,
  within: Within,
) => JsonObject | string | undefined

const asField =
  (field: string): WriteOut =>
  (value) =>
    typeof value === 'string' ? { [field]: value } : undefined

/** Each space that is named, with what goes to it where nothing is said of that. */
const sends: WriteOut = (value) =>
  Object.assign(
    {},
    ...(Array.isArray(value) ? value : [value]).map((space) =>
      typeof space === 'string' ? { [space]: USUAL_SEND } : isMap(space) ? space : {},
    ),
  ) as JsonObject

/** One that is off has nothing that could stay. */
const pedal: WriteOut = (change) =>
  readPedal(change, '', undefined, new FieldReader())?.change === 'off' ? undefined : { change }

const values: WriteOut = (value, more) => (isWholeMove(more) ? undefined : { values: value })

/** Which of several is meant nobody can tell, and all of them would go. */
const amongSeveral = (many: readonly JsonValue[], what: string, more: JsonObject): string =>
  `is a list of ${many.length} ${what}, and ${listed(Object.keys(more).map(quotedName))} says of none of them which: a list is written whole, with each of them in it`

const effects: WriteOut = (value, more) => {
  if (more.device !== undefined) return undefined
  const list = Array.isArray(value) ? value : [value]
  if (list.length > 1) return amongSeveral(list, 'effects', more)
  const [one] = list
  return typeof one === 'string' ? { device: one } : isMap(one) ? one : undefined
}

/** Whether a change says what is played by itself: in one of the ways, or in rows of steps with nothing around them. */
const saysWhat = (more: JsonObject): boolean =>
  waysIn(more).length > 0 ||
  areRows(Object.fromEntries(Object.entries(more).filter(([, row]) => row !== null)))

const played: WriteOut = (value, more, { document, change, trail }) => {
  if (isMap(value)) {
    const isOfSteps = ['steps', 'step', 'hold'].some((field) => (more[field] ?? null) !== null)
    return isOfSteps && areRows(value) ? { steps: value } : undefined
  }
  if (Array.isArray(value) && value.length > 0 && value.every(Array.isArray)) {
    return saysWhat(more) ? undefined : { notes: value }
  }
  const list = Array.isArray(value) ? value : [value]
  const [one] = list
  if (list.length === 1 && isMap(one)) return one
  if (saysWhat(more)) return undefined
  if (list.length > 1) return amongSeveral(list, 'things that sound together', more)
  if (typeof one !== 'string') return undefined
  const part = trail[trail.length - 1]
  const isIn = (all: JsonObject) => (name: string) => ownOf(all.motifs, name) !== undefined
  const has = (name: string): boolean => isIn(document)(name) || isIn(change)(name)
  const [was, becomes] = [document, change].map((each) => ownOf(each.parts, part))
  const sound = ownOf(becomes, 'sound') ?? ownOf(was, 'sound') ?? was
  // What is none of the bank's is a recording, or as good as one: no text of notes is read as a cut.
  const isOwn = typeof sound !== 'string' || bankSound(sound) === undefined
  const way = wayOfText(one, { has }, (text) => holdsSpan(text, isOwn))
  return way === OFF ? undefined : { [way]: way === 'hold' ? true : one }
}

/** Every place where something can be written short, with `*` for a name that the writer chose. */
const PLACES: readonly (readonly [place: string, full: WriteOut])[] = [
  ['performing', asField('hand')],
  ['parts.*', asField('sound')],
  ['parts.*.performing', asField('hand')],
  ['parts.*.send', sends],
  ['parts.*.duck', (by) => ({ by })],
  ['parts.*.pedal', pedal],
  ['spaces.*', asField('device')],
  ...['parts.*', 'groups.*', 'spaces.*', MIX].map((of) => [`${of}.effects`, effects] as const),
  ...['parts.*', 'groups.*', 'spaces.*', MIX].map((of) => [`${of}.moves.*`, values] as const),
  ['sections.*.play.*', played],
  ['sections.*.moves.*', values],
  ['sections.*.pedal.*', pedal],
]

/**
 * Writes out in `document` what is written short there and is an object in
 * `change`. Both are changed in place: what cannot be gone into goes out of the
 * change and is told, and stays in the document as it was.
 */
export function writeOut(document: JsonObject, change: JsonObject): Issue[] {
  const issues: Issue[] = []
  const go = (
    [was, more]: readonly [JsonObject, JsonObject],
    [key, ...rest]: readonly string[],
    full: WriteOut,
    [path, trail]: readonly [string, readonly string[]],
  ): void => {
    for (const name of key === '*' ? Object.keys(more) : [key]) {
      const [value, says] = [ownOf(was, name), ownOf(more, name)]
      if (value === undefined || !isMap(says)) continue
      const at = inside(path, name)
      const here = [...trail, name]
      if (rest.length > 0) {
        if (isMap(value)) go([value, says], rest, full, [at, here])
        continue
      }
      // What a part plays can be short and a map: rows of steps with nothing around them.
      if (isMap(value) && full !== played) continue
      const written = full(value, says, { document, change, trail: here })
      if (typeof written === 'string') {
        delete more[name]
        issues.push({ kind: 'wrong', path: at, message: written })
      } else if (written) was[name] = written
    }
  }
  for (const [place, full] of PLACES) go([document, change], place.split('.'), full, ['', []])
  return issues
}
