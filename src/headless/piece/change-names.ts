// The names in a change, as the piece has them. One that differs from a name
// that is there in capitals, accents, spaces and hyphens alone is that one,
// since nobody wants two parts that are told apart by a capital. Any other
// sign is part of a name: `A'` is the second A. One that is not there and lacks
// what a new thing cannot do without is a slip as well, and what is there is
// told. It stays out of the draft: a part with no sound would only be given
// one next, and then be a part that nobody plays.

import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { inside } from '../fields'
import { type Issue } from '../issues'
import { listed, nearestNames } from '../names'
import { isMap, mapIn } from './change-mix'
import { MIX } from './format'
import { roleByName } from './parts'
import { type Role, roleNamed } from './roles'
import { bankPreset, bankSound } from './sounds'

/** Where the things of a piece stand by their names, and what one of them is called. */
const THINGS = {
  ...{ parts: 'part', groups: 'group', spaces: 'space' },
  ...{ motifs: 'motif', sections: 'section' },
}
/** Where else such a name stands, and in which of those it is looked for, by its `patternOf`. */
const NAMED_AT: Readonly<Record<string, string>> = {
  'parts.*.group': 'groups',
  'parts.*.send': 'spaces',
  'parts.*.duck': 'parts',
  'parts.*.duck.*': 'parts',
  'sections.*.like': 'sections',
  'sections.*.play.*': 'motifs',
  'sections.*.play.*.motif': 'motifs',
}

/** A place in a piece whatever the names on the way are: `parts.*.duck`. Every second key is a name, as in `sections.A.play.keys`. */
const patternOf = (keys: readonly string[]): string =>
  keys.map((key, depth) => (depth % 2 === 1 ? '*' : key)).join('.')

/** A name, and what it is the name of. */
interface Named {
  readonly name: string
  readonly what: string
}

/** A change with its names as the piece has them, and what is said of those that were written otherwise or are not there. */
export function namesMeant(
  document: JsonObject,
  asked: JsonObject,
): { change: JsonObject; issues: readonly Issue[] } {
  const issues: Issue[] = []
  const all: Record<string, ReadonlyMap<string, string>> = {}
  const named = { ...asked }
  for (const [field, what] of Object.entries(THINGS)) {
    const those = asked[field]
    if (!isMap(those)) continue
    const there = mapIn(document, field)
    const names = Object.keys(there).map((name) => ({ name, what }))
    const both = applyChange(there, those) as JsonObject
    // Nobody writes a ring: what is like the one that it would be read as is a new one beside it.
    const meant = (name: string): Named | undefined => {
      const its = meantBy(name, names)
      return its && isLike(both, name, its.name) ? undefined : its
    }
    all[field] = meantIn(those, field, meant, issues)
    const known = Object.entries(withNames(those, all[field])).filter(([name, value]) => {
      const slip = notThere(field, name, value, there)
      if (slip) issues.push(slip)
      return !slip
    })
    named[field] = Object.fromEntries(known)
  }
  const change = Object.values(all).some(({ size }) => size > 0) ? inPlaces(named, all) : named
  return { change: inSections(document, change, issues), issues }
}

/** The names of the parts in what a change says of its sections, and of all that moves there, as they are once it is made. */
function inSections(document: JsonObject, change: JsonObject, issues: Issue[]): JsonObject {
  const { sections } = change
  if (!isMap(sections)) return change
  const there = (field: 'parts' | 'groups' | 'spaces'): Named[] => {
    const before = change[field] === null ? {} : mapIn(document, field)
    return Object.entries({ ...before, ...mapIn(change, field) }).flatMap(([name, value]) =>
      value === null ? [] : { name, what: THINGS[field] },
    )
  }
  const parts = there('parts')
  const moving = [...parts, ...there('groups'), ...there('spaces'), { name: MIX, what: MIX }]
  const read = (name: string, section: JsonObject): JsonObject => {
    const own = { ...section }
    for (const field of ['play', 'pedal', 'moves']) {
      const those = own[field]
      if (!isMap(those)) continue
      const meant = (each: string): Named | undefined =>
        field === 'moves' ? moveMeant(each, moving) : meantBy(each, parts)
      const path = inside(inside('sections', name), field)
      own[field] = withNames(those, meantIn(those, path, meant, issues))
    }
    return own
  }
  return {
    ...change,
    sections: Object.fromEntries(
      Object.entries(sections).map(([name, section]) => [
        name,
        isMap(section) ? read(name, section) : section,
      ]),
    ),
  }
}

/** Whether a section is like `other`, or like one that is. */
function isLike(
  sections: JsonObject,
  name: string,
  other: string,
  trail: readonly string[] = [],
): boolean {
  const { like } = mapIn(sections, name)
  if (typeof like !== 'string' || trail.includes(like)) return false
  return like === other || isLike(sections, like, other, [...trail, like])
}

/** A name in lower case, without accents, spaces and hyphens: all that two spellings of one can differ in. The marks of other scripts make another letter there, and stay. */
const asCalled = (name: string): string =>
  name
    .normalize('NFD')
    .toLowerCase()
    .replace(/[\u0300-\u036f\s-]+/g, '')

/** The one of `there` that `asked` is but for how it is spelled. Nothing where it is there as it stands, or more than one could be meant. */
function meantBy(asked: string, there: readonly Named[]): Named | undefined {
  if (there.some(({ name }) => name === asked)) return undefined
  const same = there.filter(({ name }) => asCalled(name) === asCalled(asked))
  return same.length === 1 ? same[0] : undefined
}

/** The same for what moves, `piano.level`: the name of a thing, and behind a dot what of it does. Either can hold dots of its own. */
function moveMeant(asked: string, there: readonly Named[]): Named | undefined {
  if (there.some(({ name }) => asked.startsWith(`${name}.`))) return undefined
  for (let dot = asked.lastIndexOf('.'); dot > 0; dot = asked.lastIndexOf('.', dot - 1)) {
    const meant = meantBy(asked.slice(0, dot), there)
    if (meant) return { ...meant, name: `${meant.name}${asked.slice(dot)}` }
  }
  return undefined
}

/** What each name of `map` that is written otherwise was meant to be, which is said. Where two would be one name neither is. */
function meantIn(
  map: JsonObject,
  path: string,
  meant: (name: string) => Named | undefined,
  issues: Issue[],
): ReadonlyMap<string, string> {
  const names = Object.keys(map)
  const all = names.map((name) => meant(name)?.name ?? name)
  return new Map(
    names.flatMap((name, index) => {
      const its = meant(name)
      if (!its || all.some((other, at) => other === its.name && at !== index)) return []
      const message = `was read as ${its.name}, as the ${its.what} is called`
      issues.push({ kind: 'mended', path: inside(path, name), message })
      return [[name, its.name] as const]
    }),
  )
}

const withNames = (map: JsonObject, names: ReadonlyMap<string, string>): JsonObject =>
  Object.fromEntries(Object.entries(map).map(([name, value]) => [names.get(name) ?? name, value]))

/** A change with the names that were read as others so too wherever else it says them. */
function inPlaces(
  value: JsonObject,
  all: Readonly<Record<string, ReadonlyMap<string, string>>>,
  place: readonly string[] = [],
): JsonObject {
  const read = (each: JsonValue, at: readonly string[]): JsonValue => {
    const names = all[NAMED_AT[patternOf(at)]] ?? new Map<string, string>()
    if (typeof each === 'string') return names.get(each) ?? each
    if (Array.isArray(each)) return each.map((one) => read(one, at))
    return isMap(each) ? inPlaces(withNames(each, names), all, at) : each
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, each]) => [key, read(each, [...place, key])]),
  )
}

/** What is said of a name that is not there, where nothing goes with it or it lacks what a new thing cannot do without. */
function notThere(
  field: string,
  name: string,
  value: JsonValue,
  there: JsonObject,
): Issue | undefined {
  const names = Object.keys(there)
  if (names.length === 0 || names.includes(name)) return undefined
  const path = inside(field, name)
  const has = `It has ${field === 'parts' ? partsSaid(there, name) : listed(names)}.`
  if (value === null) {
    return { kind: 'mended', path, message: `is not in it, so null takes nothing away. ${has}` }
  }
  const lack = isMap(value) ? lackOf(field, value) : undefined
  if (lack === undefined) return undefined
  const message = `is not in it, and ${lack}. ${has}`
  return { kind: 'wrong', path, message, near: nearestNames(name, names) }
}

/** What a new thing cannot do without, where `value` does not say it. */
function lackOf(field: string, value: JsonObject): string | undefined {
  const says = (...fields: string[]): boolean =>
    fields.some((each) => (value[each] ?? null) !== null)
  if (field === 'parts') {
    const { preset } = value
    const isSound = says('sound') || (typeof preset === 'string' && bankPreset(preset))
    return isSound ? undefined : 'names no sound, which a new part needs'
  }
  if (field === 'spaces' && !says('device')) return 'names no device, which a new space needs'
  if (field !== 'sections' || says('bars', 'chords', 'like')) return undefined
  return 'says neither its bars nor what it is like, as a new section does'
}

/** The parts by their names. Where one alone is in the mix what `asked` is a word for, it comes last, and that is said of it. */
function partsSaid(parts: JsonObject, asked: string): string {
  const names = Object.keys(parts)
  const role = roleNamed(asked)
  const [its, ...others] = role ? names.filter((name) => roleIn(name, parts[name]) === role) : []
  if (its === undefined || others.length > 0) return listed(names)
  return listed([...names.filter((name) => name !== its), `${its}, which is its ${role}`])
}

/** What a part is in the mix: by its role, by its name, or by a sound that comes with the package. */
function roleIn(name: string, written: JsonValue): Role | undefined {
  const part: JsonObject = isMap(written) ? written : { sound: written }
  if (typeof part.role === 'string') return roleNamed(part.role)
  const sound = typeof part.sound === 'string' ? bankSound(part.sound) : undefined
  return sound ? roleByName(name, sound) : roleNamed(name)
}
