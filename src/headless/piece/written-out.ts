// What is written as a word, a number or a list, written out as the map it is
// short for. A change goes into a map by its names, and puts all else in the
// place of what was there. A send that is a name alone, a hand that is a word
// or a tune that is a text would be gone as soon as a change adds something to
// it, and nobody would be told. So would the level and the sends of a part that
// a change writes by its sound alone.

import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { FieldReader, inside, isMap } from '../fields'
import { type Issue } from '../issues'
import { listed } from '../names'
import { quotedName } from '../say'
import { heardOf } from './change-unheard'
import { effectsGone } from './effects-gone'
import { MIX } from './format'
import { isWholeMove } from './moving-words'
import { USUAL_SEND } from './parts'
import { pedalInFull, readPedal } from './pedal'
import { areRows, OFF, waysIn, wayOfText } from './plays'
import { bankSound } from './sounds'
import { holdsSpan } from './spans'

const ownOf = (map: JsonValue | undefined, key: string): JsonValue | undefined =>
  isMap(map) && Object.hasOwn(map, key) ? map[key] : undefined

/** What a change is put into, all of it, which of its names led to one thing in it, and where what goes for it is told. */
interface Within {
  readonly document: JsonObject
  readonly change: JsonObject
  readonly trail: readonly string[]
  readonly tell: (message: string) => void
}

/**
 * The map that `value` is short for, with the map that the other side has
 * there. A text says why the change cannot go into it. Nothing where the change
 * takes its place, since it is all of such a thing by itself.
 */
type WriteOut = (
  value: JsonValue,
  other: JsonObject,
  within: Within,
) => JsonObject | string | undefined

const asField =
  (field: string): WriteOut =>
  (value) =>
    typeof value === 'string' ? { [field]: value } : undefined

/** Each space that is named, with what goes to it where nothing is said of that. A name that no space has was refused, and does not stay. */
const sends: WriteOut = (value, _, { document, change }) => {
  const isSpace = (name: string): boolean => {
    const becomes = ownOf(change.spaces, name)
    return becomes !== null && (becomes ?? ownOf(document.spaces, name) ?? null) !== null
  }
  return Object.assign(
    {},
    ...(Array.isArray(value) ? value : [value]).map((space) => {
      if (typeof space === 'string') return isSpace(space) ? { [space]: USUAL_SEND } : {}
      return isMap(space) ? space : {}
    }),
  ) as JsonObject
}

const leaders: WriteOut = (by) => (typeof by === 'string' || Array.isArray(by) ? { by } : undefined)

/** One that is off has nothing that could stay. */
const pedal: WriteOut = (change) => {
  if (readPedal(change, '', undefined, new FieldReader())?.change === 'off') return undefined
  return typeof change === 'string' ? { ...pedalInFull(change) } : { change }
}

const values: WriteOut = (value, more) => (isWholeMove(more) ? undefined : { values: value })

/** Which of several is meant nobody can tell, and all of them would go. */
const amongSeveral = (many: readonly JsonValue[], what: string, more: JsonObject): string =>
  `is a list of ${many.length} ${what}, and ${listed(Object.keys(more).map(quotedName))} says of none of them which: a list is written whole, with each of them in it`

/** All of several give way to one that says what it is, which is told. */
const insteadOf = (many: readonly JsonValue[], what: string): string =>
  `takes the place of a list of ${many.length} ${what}, so none of those is left: a list is written whole, with each of them in it`

const effects: WriteOut = (value, more, { tell }) => {
  const list = Array.isArray(value) ? value : [value]
  if (list.length > 1) {
    if (more.device === undefined) return amongSeveral(list, 'effects', more)
    tell(insteadOf(list, 'effects'))
    return undefined
  }
  const [one] = list
  return typeof one === 'string' ? { device: one } : isMap(one) ? one : undefined
}

const isOfNotes = (value: JsonValue): value is JsonValue[] =>
  Array.isArray(value) && value.length > 0 && value.every(Array.isArray)

/** A text or a list of notes, with the way to play that it is read as. Nothing for a rest, and for several things that sound together. */
function playedAs(
  value: JsonValue,
  other: JsonObject,
  { document, change, trail }: Within,
): JsonObject | undefined {
  if (isOfNotes(value)) return { notes: value }
  const list = Array.isArray(value) ? value : [value]
  const [one] = list
  if (list.length > 1 || typeof one !== 'string') return undefined
  const part = trail[trail.length - 1]
  const isIn = (all: JsonObject) => (name: string) => ownOf(all.motifs, name) !== undefined
  const has = (name: string): boolean => isIn(document)(name) || isIn(change)(name)
  const soundOf = (all: JsonObject): JsonValue | undefined => {
    const its = ownOf(all.parts, part)
    return isMap(its) ? ownOf(its, 'sound') : its
  }
  const sound = soundOf(change) ?? soundOf(document)
  // What is none of the bank's is a recording, or as good as one: no text of notes is read as a cut.
  const isOwn = typeof sound !== 'string' || bankSound(sound) === undefined
  const isCut = isOwn || waysIn(other).includes('cut')
  const way = wayOfText(one, { has }, (text) => holdsSpan(text, isCut))
  return way === OFF ? undefined : { [way]: way === 'hold' ? true : one }
}

/**
 * Whether a change says what is played by itself: in one of the ways, or in
 * rows of steps with nothing around them. A rhythm is a text of steps as well,
 * and no drum: it is the one field beside a way that holds such a text.
 */
const saysWhat = (more: JsonObject): boolean => {
  const rows = Object.entries(more).filter(([name, row]) => row !== null && name !== 'rhythm')
  return waysIn(more).length > 0 || areRows(Object.fromEntries(rows))
}

const played: WriteOut = (value, more, within) => {
  if (isMap(value)) {
    const isOfSteps = ['steps', 'step', 'hold'].some((field) => (more[field] ?? null) !== null)
    // A text of steps can stand in "steps" itself, and a motif can be called `X`.
    const isRows = waysIn(value).length === 0 && areRows(value)
    return isOfSteps && isRows ? { steps: value } : undefined
  }
  const several = Array.isArray(value) && value.length > 1 && !isOfNotes(value) ? value : undefined
  const together = 'things that sound together'
  if (saysWhat(more)) {
    if (several) within.tell(insteadOf(several, together))
    return undefined
  }
  return several ? amongSeveral(several, together, more) : playedAs(value, more, within)
}

/** What a part is to play in the way it does already. Another way takes the place of all that was said of it, and beside a note that is held nothing stands. */
const playedNow: WriteOut = (value, was, within) => {
  const written = playedAs(value, was, within)
  const [way] = Object.keys(written ?? {})
  const [before = way] = waysIn(was)
  return way === before && way !== 'hold' && !areRows(was) ? written : undefined
}

/** One thing in a list of what a part plays is that thing, with all that is said beside it there. */
const alone = (value: JsonValue): JsonValue =>
  Array.isArray(value) && value.length === 1 && isMap(value[0]) ? value[0] : value

/** Somewhere that something can be written short: how it is written out where it stands in the document, and how where a change writes it so. */
type Place = readonly [place: string, stands: WriteOut, becomes?: WriteOut]

/** One that a change writes short is the same as one that stands so in the document. */
const both = (place: string, full: WriteOut): Place => [place, full, full]

/** The name of an effect alone is its device, whatever stands beside that. */
const through = (place: string): Place => [place, effects, asField('device')]

/**
 * Every place where something can be written short, with `*` for a name that
 * the writer chose. Where the second way is left out, what a change writes
 * there is all of it: every space that a part is sent to and each value of a
 * move.
 */
const PLACES: readonly Place[] = [
  both('performing', asField('hand')),
  both('parts.*', asField('sound')),
  both('parts.*.performing', asField('hand')),
  ['parts.*.send', sends],
  both('parts.*.duck', leaders),
  both('parts.*.pedal', pedal),
  both('spaces.*', asField('device')),
  ...['parts.*', 'groups.*', 'spaces.*', MIX].map((of) => through(`${of}.effects`)),
  ...['parts.*', 'groups.*', 'spaces.*', MIX].map((of) => [`${of}.moves.*`, values] as const),
  ['sections.*.play.*', played, playedNow],
  ['sections.*.moves.*', values],
  both('sections.*.pedal.*', pedal),
]

/** The same of a sound effect. */
export const SOUND_PLACES: readonly Place[] = ['effects', 'layers.*.effects'].map(through)

/**
 * Writes out what is short on one side where the other has a map. Both are
 * changed in place: what cannot be gone into goes out of the change and is
 * told, and stays in the document as it was. The places are those of a piece,
 * unless others are given.
 */
export function writeOut(document: JsonObject, change: JsonObject, places = PLACES): Issue[] {
  const issues: Issue[] = []
  const go = (
    [was, more]: readonly [JsonObject, JsonObject],
    [key, ...rest]: readonly string[],
    [stands, becomes]: readonly [WriteOut, WriteOut?],
    [path, trail]: readonly [string, readonly string[]],
  ): void => {
    for (const name of key === '*' ? Object.keys(more) : [key]) {
      const [stood, says] = [ownOf(was, name), ownOf(more, name) ?? null]
      if (stood === undefined || says === null) continue
      const value = stands === played ? alone(stood) : stood
      was[name] = value
      const at = inside(path, name)
      const here = [...trail, name]
      if (rest.length > 0) {
        if (isMap(value) && isMap(says)) go([value, says], rest, [stands, becomes], [at, here])
        continue
      }
      const tell = (message: string) => void issues.push({ kind: 'mended', path: at, message })
      const within = { document, change, trail: here, tell }
      if (stands === effects && Array.isArray(says)) {
        // It takes the place of all that stood there, and what that lost by it is told.
        const gone = effectsGone(stood, says, (list) =>
          heardOf(trail, applyChange(was, { ...more, effects: list }) as JsonObject),
        )
        if (gone !== undefined) tell(gone)
        continue
      }
      if (!isMap(says)) {
        // An effect by its name alone goes into one that stands in a list as well.
        const goesIn = isMap(value) || stands === effects
        const written = goesIn ? becomes?.(says, isMap(value) ? value : {}, within) : undefined
        if (isMap(written)) more[name] = written
        if (!isMap(written) || isMap(value)) continue
      }
      // What a part plays can be short and a map: rows of steps with nothing around them.
      if (isMap(value) && stands !== played) continue
      const written = stands(value, more[name] as JsonObject, within)
      if (typeof written === 'string') {
        delete more[name]
        issues.push({ kind: 'wrong', path: at, message: written })
      } else if (written) was[name] = written
    }
  }
  for (const [place, ...full] of places) go([document, change], place.split('.'), full, ['', []])
  return issues
}
