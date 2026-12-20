// What a change makes of a bank. Its maps are gone into like those of any other document.
// A piece and a sound that are written in it are changed as make_music and make_sound change
// theirs: one knob of an effect that stands alone leaves the others as they are, and what
// belonged to a sound or a device goes with it, which is told.

import { isJsonObject, type JsonObject, type JsonValue } from '../../core/json'
import { applyChange, inTurn } from '../change'
import { FieldReader, inside } from '../fields'
import { type Issue } from '../issues'
import { changePiece } from '../piece'
import { effectsReady } from '../piece/change-device'
import { lackOf } from '../piece/change-names'
import { readForm } from '../piece/form'
import { writeOut } from '../piece/written-out'
import { isChanged, NO_CHANGE, NO_FROM } from './piece-source'

interface ChangedPiece {
  readonly piece?: JsonValue
  readonly issues: readonly Issue[]
}

const mapOf = (value: JsonValue | undefined): JsonObject => (isJsonObject(value) ? value : {})

const under = (path: string, issues: readonly Issue[]): Issue[] =>
  issues.map((issue) => ({ ...issue, path: issue.path === '' ? path : `${path}.${issue.path}` }))

/** `before` with `change` put into it, and what is said of that. Neither is changed. */
export function changedBank(
  before: JsonValue = {},
  change: JsonValue,
): { readonly bank: JsonValue; readonly issues: readonly Issue[] } {
  if (!isJsonObject(before) || !isJsonObject(change)) {
    return { bank: applyChange(before, change), issues: [] }
  }
  const [was, its] = [structuredClone(before), structuredClone(change)]
  const issues = soundsReady(was, its)
  const bank = applyChange(was, its) as JsonObject
  for (const field of ['music', 'stings']) {
    for (const [name, thing] of Object.entries(mapOf(bank[field]))) {
      const [stood, sent] = [was, its].map((each) => mapOf(mapOf(each[field])[name]).piece)
      if (!isJsonObject(thing) || !isJsonObject(sent)) continue
      const { piece, issues: said } = changedPiece(stood, sent)
      if (piece) thing.piece = piece
      issues.push(...under(inside(inside(field, name), 'piece'), said))
    }
  }
  return { bank, issues }
}

/** Makes each sound that is written in a bank ready for the change to it. Both are changed in place. */
function soundsReady(was: JsonObject, change: JsonObject, path = ''): Issue[] {
  return Object.entries(change).flatMap(([key, its]) => {
    const stood = was[key]
    if (!isJsonObject(its) || !isJsonObject(stood)) return []
    const at = inside(path, key)
    const said = key === 'sound' ? under(at, effectsReady(stood, its)) : []
    return [...said, ...soundsReady(stood, its, at)]
  })
}

/** What was `sent` for a piece where another one or its name `stood`. No piece where it is as it was put into the bank. */
function changedPiece(stood: JsonValue | undefined, sent: JsonObject): ChangedPiece {
  if (Object.hasOwn(sent, 'from')) return begunAt(stood, sent)
  // What it takes away has a null in it, and nothing is left of that once it is put into something.
  if (typeof stood !== 'string' && !isJsonObject(stood)) {
    return { ...(isChanged(sent) && { piece: sent }), issues: [] }
  }
  // One that says that it is a change is one to what stands there, as without that word.
  const { change = {}, ...beside } = sent
  if (!isJsonObject(change)) {
    return { piece: stood, issues: [{ kind: 'wrong', path: 'change', message: NO_CHANGE }] }
  }
  const its = inTurn(change, beside)
  if (typeof stood === 'string') {
    if (isChanged(sent) || !isWhole(its)) {
      return { piece: { from: stood, change: its }, issues: [] }
    }
    const message = `is a piece of its own now, in the place of ${stood}, since it has all that one needs. A change to that is {"from":${JSON.stringify(stood)},"change":{…}}`
    return { issues: [{ kind: 'mended', path: '', message }] }
  }
  if (!isChanged(stood)) {
    const { document, issues } = changePiece(stood, its)
    return { piece: document, issues }
  }
  // One that was refused is a change still, and goes on with this one.
  const { from, change: before, ...others } = stood
  const first = inTurn(mapOf(before), structuredClone(others))
  const issues = writeOut(first, its)
  return { piece: { ...(from !== undefined && { from }), change: inTurn(first, its) }, issues }
}

/**
 * One that names the piece it begins at. Nothing of what `stood` there is in it, and nobody would
 * find that out by themselves: whoever sends one change after another may name it each time.
 */
function begunAt(stood: JsonValue | undefined, sent: JsonObject): ChangedPiece {
  if (!isJsonObject(stood)) return { piece: sent, issues: [] }
  const { from } = sent
  if (typeof from !== 'string') {
    return { piece: stood, issues: [{ kind: 'wrong', path: 'from', message: NO_FROM }] }
  }
  const isNameAlone = Object.keys(sent).length === 1 && from !== stood.from
  // What was wrong with a change that was refused can be the name alone, and the change stays.
  if (isChanged(stood) && isNameAlone) return { piece: { ...stood, ...sent }, issues: [] }
  const message = `begins at ${from} again, so nothing is left of what stood here, nor of what was changed in it. A change to that is sent with no "from"`
  return { piece: sent, issues: [{ kind: 'mended', path: '', message }] }
}

/**
 * Whether a piece needs no other. Each of its parts has a sound and each of its sections a
 * length, and it names none that it has not. Anything less can only be a change to one.
 */
function isWhole(piece: JsonObject): boolean {
  const { parts, sections, form } = piece
  const [its, all] = [parts, sections].map(mapOf)
  const names = Object.keys(all)
  const reader = new FieldReader()
  if (form !== undefined) readForm(form, 'form', names, reader)
  const isThere = ([field, name]: readonly [string, string]): boolean =>
    Object.hasOwn(mapOf(piece[field]), name)
  return (
    !reader.stopped &&
    names.length > 0 &&
    Object.keys(its).length > 0 &&
    namedIn(its, all).every(isThere) &&
    Object.values(all).every((section) => lackOf('sections', mapOf(section)) === undefined) &&
    Object.values(its).every(
      (part) => typeof part === 'string' || lackOf('parts', mapOf(part)) === undefined,
    )
  )
}

/** What the parts and the sections of a piece name of it, each with where it would stand. Of a word alone nobody can tell whether it is a motif. */
function namedIn(parts: JsonObject, sections: JsonObject): (readonly [string, string])[] {
  const texts = (value: JsonValue | undefined): string[] =>
    [value ?? []].flat().flatMap((one) => (typeof one === 'string' ? one : Object.keys(mapOf(one))))
  return [
    ...Object.values(parts).flatMap((part) => {
      const { send, group } = mapOf(part)
      return [
        ...texts(send).map((name) => ['spaces', name] as const),
        ...(typeof group === 'string' ? [['groups', group] as const] : []),
      ]
    }),
    ...Object.values(sections).flatMap((section) => {
      const { like, play, pedal } = mapOf(section)
      const played = Object.values(mapOf(play)).map((each) => mapOf(each).motif)
      return [
        ...(typeof like === 'string' ? [['sections', like] as const] : []),
        ...[play, pedal].flatMap((each) =>
          Object.keys(mapOf(each)).map((name) => ['parts', name] as const),
        ),
        ...played.flatMap((name) => (typeof name === 'string' ? [['motifs', name] as const] : [])),
      ]
    }),
  ]
}
