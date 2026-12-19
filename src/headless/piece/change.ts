// A change put into a piece: what it names takes the place of what was there,
// and `null` takes it away. Where a thing becomes another thing, what was
// said of the one before goes with it. A preset of a piano is none of a
// harp's, and steps beside the chords that were followed would be two things
// at once, so a plain merge would only ever end in a piece that is refused.
// A name that was misspelt is no thing, so what was said beside it stays.

import { type JsonObject, type JsonValue } from '../../core/json'
import { FACTORY_PACKS } from '../../dsp/factory'
import { isId } from '../../library/entry'
import { applyChange } from '../change'
import { deviceNamed } from '../devices'
import { inside } from '../fields'
import { type Issue } from '../issues'
import { listed } from '../names'
import { shown } from '../say'
import { chainStays, mixGivesWay, peakStays } from './change-mix'
import { namesMeant } from './change-names'
import { alikeWritten } from './change-short'
import { settingsUnheard } from './change-unheard'
import { MIX } from './format'
import { mixPresetNamed, placeOfChain } from './mix-presets'
import { OFF, waysIn } from './plays'
import { bankSound, STOCK_DEVICES } from './sounds'

/** What a piece has several of, each by a name of its own. */
export const BY_NAME = ['parts', 'groups', 'spaces', 'motifs', 'sections']

const isMap = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The maps that stand under `key` in both, by name: what a change can make into something else. */
function pairs(
  base: JsonObject,
  change: JsonObject,
  key: string,
): [name: string, was: JsonObject, becomes: JsonObject][] {
  const [was, becomes] = [base[key], change[key]]
  if (!isMap(was) || !isMap(becomes)) return []
  return Object.entries(becomes).flatMap(([name, value]) => {
    const before = Object.hasOwn(was, name) ? was[name] : undefined
    return isMap(before) && isMap(value) ? [[name, before, value] as const] : []
  })
}

const ownMap = (map: JsonValue | undefined, key: string): JsonObject => {
  const value = isMap(map) && Object.hasOwn(map, key) ? map[key] : undefined
  return isMap(value) ? value : {}
}

/**
 * What can have been said of the sound or the device that a name is of. One
 * that was misspelt is of nothing, a preset has no presets, and a recording has
 * no settings either. What stands beside such a name was meant for the thing
 * that a change puts in its place, and stays for it.
 */
function itsOwn(names: string, name: JsonValue | undefined): readonly string[] {
  if (typeof name !== 'string') return []
  const both = ['preset', 'params']
  if (names === 'device') return deviceNamed(name, STOCK_DEVICES) ? both : []
  const { id, plays } = bankSound(name) ?? {}
  if (plays?.kind === 'instrument') {
    return plays.patch.instrument.deviceId === id ? both : ['params']
  }
  const isPacked = FACTORY_PACKS.some((pack) => name.startsWith(`${pack.id}-`))
  return isPacked || isId(name) ? ['params'] : []
}

/** Whether two names are of one sound or of one device, which has an id and is printed with a name. */
function isSame(names: string, name: JsonValue, other: JsonValue | undefined): boolean {
  const idOf = (each: JsonValue | undefined): typeof each => {
    if (typeof each !== 'string') return each
    const its = names === 'device' ? deviceNamed(each, STOCK_DEVICES) : bankSound(each)
    return its?.id ?? each
  }
  return idOf(name) === idOf(other)
}

/** What a change is told that has something else in the place of a map, which would take all of it away. */
function slipSaid(field: string, value: JsonValue): string {
  const chain = field === MIX && typeof value === 'string' ? mixPresetNamed(value) : undefined
  if (chain) return placeOfChain(chain)
  const meant = field === MIX ? 'what is said of the whole is' : `${field} by their names are`
  return `is ${shown(value)}, where ${meant} meant, written as an object`
}

/**
 * The parts that `change` takes from a section which said nothing of them. A
 * merge has nothing to take there, and the part would play on as it does in
 * the section that this one is like, where it was meant to rest.
 */
function restsOf(
  base: JsonObject,
  change: JsonObject,
  changed: JsonObject,
): [section: string, part: string][] {
  return Object.keys(ownMap(change, 'sections')).flatMap((name) => {
    const played = ownMap(ownMap(base.sections, name), 'play')
    return Object.entries(ownMap(ownMap(change.sections, name), 'play')).flatMap(
      ([part, value]): [string, string][] =>
        value === null &&
        !Object.hasOwn(played, part) &&
        Object.hasOwn(ownMap(changed, 'parts'), part)
          ? [[name, part]]
          : [],
    )
  })
}

/**
 * The moves that `change` takes from a section which said nothing of them, and
 * the section it has them from: they are in it as before, since no section can
 * say that something it takes over is not in it.
 */
function movesKept(
  base: JsonObject,
  change: JsonObject,
  changed: JsonObject,
): [section: string, move: string, from: string][] {
  const sections = ownMap(changed, 'sections')
  const saidBy = (name: string, move: string, trail: readonly string[]): string | undefined => {
    const { like } = ownMap(sections, name)
    if (typeof like !== 'string' || trail.includes(like)) return undefined
    const isHere = Object.hasOwn(ownMap(ownMap(sections, like), 'moves'), move)
    return isHere ? like : saidBy(like, move, [...trail, like])
  }
  return Object.entries(ownMap(change, 'sections')).flatMap(([name, section]) => {
    const own = ownMap(ownMap(base.sections, name), 'moves')
    return Object.entries(ownMap(section, 'moves')).flatMap(
      ([move, value]): [string, string, string][] => {
        const isTaken = value === null && !Object.hasOwn(own, move)
        const from = isTaken ? saidBy(name, move, [name]) : undefined
        return from === undefined ? [] : [[name, move, from]]
      },
    )
  })
}

/** `base` with `change` put into it, and what was left out of it because of that. */
export function changePiece(
  base: JsonObject,
  asked: JsonObject,
): { document: JsonObject; issues: readonly Issue[] } {
  // Changed in place from here on, which leaves what was handed in as it was.
  const document = applyChange({}, base) as JsonObject
  const given = { ...asked }
  const issues: Issue[] = []
  // A list of parts is a slip, and would take the place of all the parts there are. So is a mix of one word.
  for (const field of [...BY_NAME, MIX]) {
    const value = given[field] ?? null
    if (value === null || isMap(value) || !isMap(document[field])) continue
    delete given[field]
    issues.push({ kind: 'wrong', path: field, message: slipSaid(field, value) })
  }
  const { change: named, issues: said } = namesMeant(document, given)
  issues.push(...said)
  const motifs = [document, named].flatMap((each) => Object.keys(ownMap(each, 'motifs')))
  const change = alikeWritten(document, named, new Set(motifs))
  const drop = (from: JsonObject, keys: readonly string[], path: string, why: string): void => {
    const gone = keys.filter((key) => Object.hasOwn(from, key))
    for (const key of gone) delete from[key]
    if (gone.length > 0) {
      const what = listed(gone.map((key) => JSON.stringify(key)))
      issues.push({ kind: 'mended', path, message: `${why}, so ${what} of the one before went` })
    }
  }

  for (const [field, names] of Object.entries({ parts: 'sound', spaces: 'device' })) {
    for (const [name, was, becomes] of pairs(document, change, field)) {
      if (becomes[names] === undefined || isSame(names, becomes[names], was[names])) continue
      const path = inside(inside(field, name), names)
      drop(was, itsOwn(names, was[names]), path, `has another ${names} now`)
    }
  }
  for (const [name, was, becomes] of pairs(document, change, 'parts')) {
    const [before, now] = [was, becomes].map((part) => ownMap(part, 'duck'))
    if (now.by === undefined || now.by === before.by) continue
    const path = inside(inside(inside('parts', name), 'duck'), 'by')
    drop(before, ['voice'], path, 'makes room for another part now')
  }
  for (const { from, keys, path, why } of mixGivesWay(document, change)) {
    drop(from, keys, path, why)
  }
  issues.push(...chainStays(document, change), ...peakStays(document, change))
  for (const [name, section, changes] of pairs(document, change, 'sections')) {
    for (const [part, was, becomes] of pairs(section, changes, 'play')) {
      const [way] = waysIn(becomes)
      if (way === undefined || Object.hasOwn(was, way)) continue
      const path = inside(inside(inside(inside('sections', name), 'play'), part), way)
      drop(was, Object.keys(was), path, 'is another way to play')
    }
  }
  const changed = applyChange(document, change) as JsonObject
  for (const [name, move, from] of movesKept(document, change, changed)) {
    const path = inside(inside(inside('sections', name), 'moves'), move)
    const message = `null was left out, since this move stands in ${from}, which ${name} is like, and goes on here: write where it is to stand, as one value`
    issues.push({ kind: 'mended', path, message })
  }
  const rests = restsOf(document, change, changed)
  for (const [name, part] of rests) {
    const path = inside(inside(inside('sections', name), 'play'), part)
    issues.push({ kind: 'mended', path, message: `null was read as "${OFF}"` })
  }
  issues.push(...settingsUnheard(base, change, changed))
  return {
    document: rests.reduce<JsonObject>(
      (all, [name, part]) =>
        applyChange(all, { sections: { [name]: { play: { [part]: OFF } } } }) as JsonObject,
      changed,
    ),
    issues,
  }
}
