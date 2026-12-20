// The names in a change, as the piece has them. One that differs from a name
// that is there in capitals, accents, spaces and hyphens alone is that one,
// since nobody wants two parts that are told apart by a capital. Any other
// sign is part of a name: `A'` is the second A. One that is not there and lacks
// what a new thing cannot do without is a slip as well, and what is there is
// told. It stays out of the draft: a part with no sound would only be given
// one next, and then be a part that nobody plays.

import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { FieldReader, inside } from '../fields'
import { type Issue } from '../issues'
import { listed, nearestNames } from '../names'
import { quoted } from '../say'
import { isMap, mapIn } from './change-mix'
import { NAME_BEGINS, NAME_ENDS, readForm } from './form'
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
  'parts.*.duck.by': 'parts',
  'sections.*.like': 'sections',
  'sections.*.play.*': 'motifs',
  'sections.*.play.*.motif': 'motifs',
}

/** The one of these places where a map is known by such names. The keys of any other map there are its fields. */
const KEYED_AT = 'parts.*.send'

/** A place in a piece whatever the names on the way are: `parts.*.duck`. In a section the fourth key is one as well, as in `sections.A.play.keys`. */
const patternOf = (keys: readonly string[]): string => {
  const isName = (depth: number): boolean => depth === 1 || (depth === 3 && keys[0] === 'sections')
  return keys.map((key, depth) => (isName(depth) ? '*' : key)).join('.')
}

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
  const read = inSections(document, change, issues)
  return { change: inForm(document, read, all.sections, issues), issues }
}

/** What a piece has under `field` once a change to it is made. */
function onceMade(document: JsonObject, change: JsonObject, field: keyof typeof THINGS): Named[] {
  const before = change[field] === null ? {} : mapIn(document, field)
  return Object.entries({ ...before, ...mapIn(change, field) }).flatMap(([name, value]) =>
    value === null ? [] : { name, what: THINGS[field] },
  )
}

/** A change with the sections in its form as they are called once it is made. What was `said` of one is not said again. */
function inForm(
  document: JsonObject,
  change: JsonObject,
  said: ReadonlyMap<string, string> | undefined,
  issues: Issue[],
): JsonObject {
  const { form } = change
  if (form === undefined) return change
  const sections = onceMade(document, change, 'sections')
  const read = new Map<string, string>()
  const called = (each: JsonValue): JsonValue =>
    typeof each === 'string' ? textAsCalled(each, sections, read) : each
  const its = Array.isArray(form) ? form.map(called) : called(form)
  for (const [asked, name] of read) {
    if (said?.has(asked)) continue
    const message = `${quoted(asked)} was read as ${name}, as the section is called`
    issues.push({ kind: 'mended', path: 'form', message })
  }
  return { ...change, form: its }
}

/** Whether this can be read as a form of these sections. */
function isForm(text: string, sections: readonly Named[]): boolean {
  const reader = new FieldReader()
  const names = sections.map(({ name }) => name)
  readForm(text, '', names, reader)
  return !reader.stopped
}

/**
 * The text of a form with each name in it that is written otherwise as its
 * section is called, the longest first, as a form is read. Those are put into
 * `read`. What can be read as it stands is left so, and what can be other names
 * one behind the other as well: nobody can tell which are meant.
 */
function textAsCalled(text: string, sections: readonly Named[], read: Map<string, string>): string {
  if (sections.length === 0 || isForm(text, sections)) return text
  const spelled = sections
    .map(({ name }) => [...asCalled(name)])
    .sort((a, b) => b.length - a.length)
    .map((letters) =>
      letters.map((one) => `\\u{${one.codePointAt(0)?.toString(16)}}`).join(`${LEFT_OUT.source}*`),
    )
  // The last letter can have an accent too.
  const name = `(?:${spelled.join('|')})${LEFT_OUT.source}*?`
  const any = new RegExp(`${NAME_BEGINS}${name}${NAME_ENDS}`, 'giu')
  const written = text.normalize('NFD').replace(any, (stretch) => {
    const asked = stretch.normalize()
    const its = meantBy(asked, sections)
    if (!its || isForm(asked, sections)) return asked
    const within = ({ name }: Named): boolean => asCalled(asked).includes(asCalled(name))
    const others = sections.filter((each) => each !== its && within(each))
    if (isForm(textAsCalled(asked, others, new Map()), others)) return asked
    read.set(asked, its.name)
    return its.name
  })
  return written.normalize()
}

/** The names of the parts in what a change says of its sections, and of all that moves there, as they are once it is made. */
function inSections(document: JsonObject, change: JsonObject, issues: Issue[]): JsonObject {
  const { sections } = change
  if (!isMap(sections)) return change
  const there = (field: keyof typeof THINGS): Named[] => onceMade(document, change, field)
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

/** An accent, a space or a hyphen. The marks of other scripts are none: they make another letter there. */
const LEFT_OUT = /[\u0300-\u036f\s-]/g

/** A name in lower case, without accents, spaces and hyphens: all that two spellings of one can differ in. */
const asCalled = (name: string): string => name.normalize('NFD').toLowerCase().replace(LEFT_OUT, '')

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
    if (!isMap(each)) return each
    return inPlaces(patternOf(at) === KEYED_AT ? withNames(each, names) : each, all, at)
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
export function lackOf(field: string, value: JsonObject): string | undefined {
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
