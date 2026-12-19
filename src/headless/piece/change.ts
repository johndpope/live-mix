// A change put into a piece: what it names takes the place of what was there,
// and `null` takes it away. Where a thing becomes another thing, what was
// said of the one before goes with it. A preset of a piano is none of a
// harp's, and steps beside the chords that were followed would be two things
// at once, so a plain merge would only ever end in a piece that is refused.
// A name that was misspelt is no thing, so what was said beside it stays.

import { type JsonObject, type JsonValue, sameJson } from '../../core/json'
import { FACTORY_PACKS } from '../../dsp/factory'
import { isId } from '../../library/entry'
import { applyChange } from '../change'
import { deviceNamed } from '../devices'
import { inside } from '../fields'
import { type Issue } from '../issues'
import { listed } from '../names'
import { quotedName, shown } from '../say'
import { chainStays, isMap, mixGivesWay, movingIn, peakStays } from './change-mix'
import { type LostMove, movesLost } from './change-moves'
import { namesMeant } from './change-names'
import { settingsUnheard } from './change-unheard'
import { MIX } from './format'
import { mixPresetNamed, placeOfChain } from './mix-presets'
import { areRows, OFF, waysIn } from './plays'
import { bankSound, saysTwice, STOCK_DEVICES } from './sounds'
import { writeOut } from './written-out'

/** What a piece has several of, each by a name of its own. */
export const BY_NAME = ['parts', 'groups', 'spaces', 'motifs', 'sections']

/**
 * The maps that stand under `key` in both, by name: what a change can make into
 * something else. A text on both sides is as good as one, with that in the
 * field `short`.
 */
function pairs(
  base: JsonObject,
  change: JsonObject,
  key: string,
  short?: string,
): [name: string, was: JsonObject, becomes: JsonObject][] {
  const [was, becomes] = [base[key], change[key]]
  if (!isMap(was) || !isMap(becomes)) return []
  return Object.entries(becomes).flatMap(([name, value]) => {
    const both = [Object.hasOwn(was, name) ? was[name] : undefined, value]
    const [before, after] = both.map((each) =>
      short !== undefined && typeof each === 'string' ? { [short]: each } : each,
    )
    return isMap(before) && isMap(after) ? [[name, before, after] as const] : []
  })
}

const ownMap = (map: JsonValue | undefined, key: string): JsonObject => {
  const value = isMap(map) && Object.hasOwn(map, key) ? map[key] : undefined
  return isMap(value) ? value : {}
}

/**
 * What goes of a part or a space with the sound or the device that it `was`,
 * where a change names `other`. The same one spelled in another way takes
 * nothing with it. One that was misspelt is of nothing, a preset has no
 * presets, and a recording has no settings either. What stands beside such a
 * name was meant for the thing that a change puts in its place, and stays.
 */
function itsOwn(names: string, was: JsonObject, other: JsonValue): readonly string[] {
  const name = was[names]
  if (typeof name !== 'string' || other === name) return []
  const asked = typeof other === 'string' ? other : ''
  const both = ['preset', 'params']
  if (names === 'device') {
    const device = deviceNamed(name, STOCK_DEVICES)
    return device && device.id !== deviceNamed(asked, STOCK_DEVICES)?.id ? both : []
  }
  const { id, plays } = bankSound(name) ?? {}
  if (plays?.kind === 'instrument') {
    if (id === bankSound(asked)?.id) return []
    const isPreset = plays.patch.instrument.deviceId !== id
    // One that says its own name once more as a preset has that of nothing else.
    return isPreset && !saysTwice(was.preset, id) ? ['params'] : both
  }
  const isPacked = FACTORY_PACKS.some((pack) => name.startsWith(`${pack.id}-`))
  return isPacked || isId(name) ? ['params'] : []
}

/** So many moves that went are named in a line, and the rest is counted. */
const MOVES_NAMED = 4

/** The moves that went, each once: a section can have the same as another. */
function movesSaid(lost: readonly LostMove[]): string[] {
  const names = [...new Set(lost.map(({ its }) => its))]
  if (names.length === 0) return []
  const named = names.slice(0, MOVES_NAMED).map(quotedName)
  const more = names.length - named.length
  const all = listed(more > 0 ? [...named, `${more} more`] : named)
  return [`the ${names.length > 1 ? 'moves' : 'move'} of ${all}`]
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

/** Where something of a section stands: in one of its fields, or under a name in that. */
type Place = readonly [section: string, field: string, key?: string]

/** Whether a section says itself what stands in its `field`, or under `key` in that: a map of nothing says nothing. */
function isSaid(section: JsonObject, field: string, key?: string): boolean {
  if (key !== undefined) return Object.hasOwn(ownMap(section, field), key)
  const said = Object.hasOwn(section, field) ? section[field] : undefined
  return said !== undefined && !(isMap(said) && Object.keys(said).length === 0)
}

/** The section that `name` has what stands at a place in it from: the nearest one it is like that says it. */
function takenFrom(
  sections: JsonObject,
  [name, field, key]: Place,
  trail: readonly string[] = [name],
): string | undefined {
  const { like } = ownMap(sections, name)
  if (typeof like !== 'string' || trail.includes(like)) return undefined
  if (isSaid(ownMap(sections, like), field, key)) return like
  return takenFrom(sections, [like, field, key], [...trail, like])
}

const isOff = (value: JsonValue | undefined): boolean =>
  typeof value === 'string' && value.trim().toLowerCase() === OFF

/**
 * The parts that rested in a section because it said so, which `change` takes
 * back, and the section that they play again as in.
 */
function playsAgain(
  base: JsonObject,
  change: JsonObject,
  changed: JsonObject,
): [section: string, part: string, from: string][] {
  const sections = ownMap(changed, 'sections')
  return Object.keys(ownMap(change, 'sections')).flatMap((name) => {
    const played = ownMap(ownMap(base.sections, name), 'play')
    return Object.entries(ownMap(ownMap(change.sections, name), 'play')).flatMap(
      ([part, value]): [string, string, string][] => {
        if (value !== null || !Object.hasOwn(played, part) || !isOff(played[part])) return []
        const from = takenFrom(sections, [name, 'play', part])
        const isPlayed = from !== undefined && !isOff(ownMap(ownMap(sections, from), 'play')[part])
        return isPlayed ? [[name, part, from]] : []
      },
    )
  })
}

/** What a null is told that would take a move or a pedal a section only takes over: what that is, and what ends it. */
const ENDED: Readonly<Record<string, readonly [what: string, instead: string]>> = {
  moves: ['this move', 'write where it is to stand, as one value'],
  pedal: ['this pedal', `write "${OFF}" where it is to be up`],
}

/** The same of all else that it takes over. */
const ANY = ['this', 'write what is meant instead'] as const

/**
 * What `change` takes from a section which said nothing of it, and the section
 * it has that from: it is in it as before, since no section can say that
 * something it takes over is not in it.
 */
function leftIn(
  base: JsonObject,
  change: JsonObject,
  changed: JsonObject,
): [place: Place, from: string][] {
  const sections = ownMap(changed, 'sections')
  const places = Object.keys(ownMap(change, 'sections')).flatMap((name): Place[] => {
    const section = ownMap(change.sections, name)
    return Object.entries(section).flatMap(([field, value]): Place[] => {
      if (value === null) return [[name, field]]
      const entries = Object.hasOwn(ENDED, field) ? Object.entries(ownMap(section, field)) : []
      return entries.flatMap(([key, of]): Place[] => (of === null ? [[name, field, key]] : []))
    })
  })
  return places.flatMap((place): [Place, string][] => {
    const [name, ...at] = place
    const from = isSaid(ownMap(base.sections, name), ...at) ? undefined : takenFrom(sections, place)
    return from === undefined ? [] : [[place, from]]
  })
}

/** `base` with `change` put into it, and what was left out of it because of that. */
export function changePiece(
  base: JsonObject,
  asked: JsonObject,
): { document: JsonObject; issues: readonly Issue[] } {
  // Both are changed in place from here on, which leaves what was handed in as it was.
  const document = applyChange({}, base) as JsonObject
  const given = structuredClone(asked)
  const issues: Issue[] = []
  // A list of parts is a slip, and would take the place of all the parts there are. So is a mix of one word.
  for (const field of [...BY_NAME, MIX]) {
    const value = given[field] ?? null
    if (value === null || isMap(value) || !isMap(document[field])) continue
    delete given[field]
    issues.push({ kind: 'wrong', path: field, message: slipSaid(field, value) })
  }
  const { change, issues: said } = namesMeant(document, given)
  issues.push(...said, ...writeOut(document, change))
  const drop = (
    from: JsonObject,
    keys: readonly string[],
    path: string,
    why: string,
    lost: readonly LostMove[] = [],
  ): void => {
    const gone = keys.filter((key) => Object.hasOwn(from, key))
    for (const key of gone) delete from[key]
    for (const { from: moves, key } of lost) delete moves[key]
    const what = listed([...gone.map((key) => JSON.stringify(key)), ...movesSaid(lost)])
    if (what === '') return
    issues.push({ kind: 'mended', path, message: `${why}, so ${what} of the one before went` })
  }

  for (const [field, names] of Object.entries({ parts: 'sound', spaces: 'device' })) {
    for (const [name, stood, becomes] of pairs(document, change, field, names)) {
      const other = becomes[names]
      if (other === undefined) continue
      const path = inside(inside(field, name), names)
      // A preset with no sound beside it is the sound.
      const was = { [names]: stood.preset, ...stood }
      const own = itsOwn(names, was, other)
      // A chain that is a space has no settings, and its devices can move all the same.
      const isOther = field === 'spaces' || own.length > 0
      // Its effects can be others as well, and have what the one before had.
      const now = [{ ...was, [names]: other }, applyChange(was, becomes) as JsonObject] as const
      const lost = isOther ? movesLost(document, change, [field, name], was, now) : []
      drop(stood, own, path, `has another ${names} now`, lost)
    }
  }
  for (const [name, was, becomes] of pairs(document, change, 'parts')) {
    const [before, now] = [was, becomes].map((part) => ownMap(part, 'duck'))
    // One part by its name and a list of that one are the same.
    if (now.by === undefined || sameJson([now.by].flat(), [before.by ?? null].flat())) continue
    const path = inside(inside(inside('parts', name), 'duck'), 'by')
    drop(before, ['voice'], path, 'makes room for another part now')
  }
  for (const { from, keys, path, why } of mixGivesWay(document, change)) {
    drop(from, keys, path, why)
  }
  issues.push(...chainStays(document, change), ...peakStays(document, change))
  for (const place of movingIn(change)) {
    const [was, becomes] = [document, change].map((each) => place.reduce(ownMap, each))
    if (becomes.effects === undefined) continue
    const now = applyChange(was, becomes) as JsonObject
    const before = { ...now, effects: was.effects }
    // The moves of a mix have gone already, by the rules above.
    const lost = place.length === 1 ? [] : movesLost(document, change, place, before, [now])
    // The one effect of an object can be another one now, as a space can.
    const [one, { device }] = [was, becomes].map((each) => ownMap(each, 'effects'))
    const own = device === undefined ? [] : itsOwn('device', one, device)
    const path = [...place, 'effects'].reduce(inside)
    const isNone = [now.effects ?? []].flat().length === 0
    if (own.length > 0) drop(one, own, inside(path, 'device'), 'has another device now', lost)
    else drop(one, [], path, `has ${isNone ? 'no' : 'other'} effects now`, lost)
  }
  for (const [name, section, changes] of pairs(document, change, 'sections')) {
    for (const [part, was, becomes] of pairs(section, changes, 'play')) {
      const [[way], before] = [waysIn(becomes), waysIn(was)]
      if (way === undefined || before.includes(way)) continue
      // One that did not say yet what it plays loses nothing to a way that does.
      if (before.length === 0 && !areRows(was)) continue
      const path = inside(inside(inside(inside('sections', name), 'play'), part), way)
      drop(was, Object.keys(was), path, 'is another way to play')
    }
    for (const [part, now] of Object.entries(ownMap(changes, 'play'))) {
      const [text, ...others] = [now].flat()
      // A text of the way there is has been written out by now, so this one is of another.
      if (typeof text !== 'string' || others.length > 0 || isOff(text)) continue
      const was = ownMap(ownMap(section, 'play'), part)
      const ways: readonly string[] = areRows(was) ? Object.keys(was) : waysIn(was)
      if (Object.keys(was).every((key) => ways.includes(key))) continue
      const path = inside(inside(inside('sections', name), 'play'), part)
      drop(was, Object.keys(was), path, 'is another way to play')
    }
  }
  const changed = applyChange(document, change) as JsonObject
  for (const [[name, field, key], from] of leftIn(document, change, changed)) {
    const at = inside(inside('sections', name), field)
    const path = key === undefined ? at : inside(at, key)
    const [what, instead] = key === undefined ? ANY : ENDED[field]
    const message = `null was left out, since ${what} stands in ${from}, which ${name} is like, and goes on here: ${instead}`
    issues.push({ kind: 'mended', path, message })
  }
  for (const [name, part, from] of playsAgain(document, change, changed)) {
    const path = inside(inside(inside('sections', name), 'play'), part)
    const message = `null took "${OFF}" away here, so it plays what it does in ${from} again. "${OFF}" has it rest`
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
