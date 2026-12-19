// What goes when a change puts other effects on the mix. A chain by its name
// is all of a mix but its fades and what moves in it. So the loudness, the
// peak and the effects of the one before go, and with them what was set in
// those effects for the whole piece. A move of something that none of the
// effects has any more goes as well, since it would only be refused, and so
// does how loud it all came to them where there is none now. What stays
// although it was meant for the effects before is told.

import { type PatchDevice } from '../../core/devices/patch'
import { type JsonObject, type JsonValue } from '../../core/json'
import { FieldReader, inside } from '../fields'
import { type Issue } from '../issues'
import { chainThatIs, readEffects } from './effects'
import { MIX } from './format'
import { CLIP, mixPresetNamed } from './mix-presets'
import { type Movable, readTargetIn } from './moves'
import { CHAIN_FIELDS, USUAL_MIX } from './read-mix'
import { STOCK_DEVICES } from './sounds'

/** What a move of the mix is named with where it does not stand on the mix. */
const OF_MIX = `${MIX}.`

/** Fields that go out of a map of a document, and why. */
export interface GivenWay {
  readonly from: JsonObject
  readonly keys: readonly string[]
  readonly path: string
  readonly why: string
}

export const isMap = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The map that stands under `key`, or an empty one. */
export const mapIn = (map: JsonObject, key: string): JsonObject => {
  const value = Object.hasOwn(map, key) ? map[key] : undefined
  return isMap(value) ? value : {}
}

/** All that can have effects and moves of its own, each by the names on the way to it. */
export const movingIn = (document: JsonObject): string[][] => [
  ...['parts', 'groups', 'spaces'].flatMap((field) =>
    Object.keys(mapIn(document, field)).map((name) => [field, name]),
  ),
  [MIX],
]

/** Whether a change says itself what becomes of this place, or of all that it stands in. */
export function says(change: JsonObject, [key, ...rest]: readonly string[]): boolean {
  if (!Object.hasOwn(change, key)) return false
  const value = change[key]
  return rest.length === 0 || !isMap(value) || says(value, rest)
}

/**
 * What of `document` gives way to a change of its mix. A name that is no chain
 * is refused, and takes nothing with it: the draft still has all there was.
 */
export function mixGivesWay(document: JsonObject, change: JsonObject): GivenWay[] {
  const [mix, changes] = [document, change].map((each) => mapIn(each, MIX))
  const { preset, effects } = changes
  const chain = typeof preset === 'string' ? mixPresetNamed(preset) : undefined
  const isTaken = change[MIX] === null
  const isOther = typeof preset !== 'string' && effects !== undefined
  if (!chain && !isTaken && !isOther) return []

  const all: GivenWay = {
    ...{ from: mix, path: inside(MIX, 'preset'), why: 'is all of a mix' },
    // What is sent beside the chain takes the place of what was there by itself.
    keys: CHAIN_FIELDS.filter((key) => !says(change, [MIX, key])),
  }
  const given = chain ? [all] : []
  const [before, after] = [mix, isOther ? { ...mix, ...changes } : changes].map(throughEffects)
  if (!before || !after) return given

  const why = `the mix has ${after.devices.length > 0 ? 'other' : 'no'} effects now`
  const isLost = (move: string): boolean => isInEffect(before, move) && !isInEffect(after, move)
  const own = mapIn(mix, 'moves')
  const goes = (move: string): boolean =>
    isLost(move) || (chain !== undefined && isSetting(own[move]) && isInEffect(before, move))
  const none: GivenWay = {
    ...{ from: mix, path: MIX, why: 'it has no effects now' },
    keys: isOther && after.devices.length === 0 && changes.into === undefined ? ['into'] : [],
  }
  const long: GivenWay = {
    ...{ from: own, path: inside(MIX, 'moves'), why },
    keys: Object.keys(own).filter((move) => goes(move) && !says(change, [MIX, 'moves', move])),
  }
  const sections = mapIn(document, 'sections')
  const inSections = Object.keys(sections).map((name): GivenWay => {
    const from = mapIn(mapIn(sections, name), 'moves')
    const lost = Object.keys(from).filter((move) => move.startsWith(OF_MIX) && isLost(move))
    const keys = lost.filter((move) => !says(change, ['sections', name, 'moves', move]))
    return { from, keys, path: inside(inside('sections', name), 'moves'), why }
  })
  return [...given, none, long, ...inSections]
}

/** What is said where `null` is to take a chain away by its name, which no document keeps. */
export function chainStays(document: JsonObject, change: JsonObject): Issue[] {
  const [mix, changes] = [document, change].map((each) => mapIn(each, MIX))
  const isAsked = changes.preset === null && changes.effects === undefined
  if (!isAsked || mix.preset !== undefined || mix.effects === undefined) return []
  const message =
    'null takes nothing away, since a chain is kept as what it stands for: null for "loudness", "peak" and "effects" does'
  return [{ kind: 'mended', path: inside(MIX, 'preset'), message }]
}

/**
 * What is said of the low peak of a chain where a change puts effects with no
 * clip in the place of that chain, and says nothing of the peak. It stays, and
 * the limiter would have to do what the clip did.
 */
export function peakStays(document: JsonObject, change: JsonObject): Issue[] {
  const [mix, changes] = [document, change].map((each) => mapIn(each, MIX))
  const { preset, effects } = changes
  if (typeof preset === 'string' || effects === undefined || changes.peak !== undefined) return []
  const [before, after] = [mix, { ...mix, ...changes }].map(throughEffects)
  const chain = before && chainThatIs(effectsOf(before), STOCK_DEVICES)
  const peak = chain?.mix.peak
  if (!chain || !after || peak !== mix.peak || peak === USUAL_MIX.peak) return []
  if (effectsOf(after).some(({ deviceId }) => deviceId === CLIP)) return []
  const message = `stays at ${peak}, which was chosen for the clip of "${chain.name}". With no clip the limiter alone holds the peaks under it: null puts it back at ${USUAL_MIX.peak}`
  return [{ kind: 'mended', path: inside(MIX, 'peak'), message }]
}

/** The effects of a mix, whose devices are nothing else. */
const effectsOf = ({ devices }: Movable): PatchDevice[] => devices.flatMap((device) => device ?? [])

/** A mix as its moves see it: with its own effects, or with those of the chain it names. Nothing where they cannot be read. */
function throughEffects({ effects, preset }: JsonObject): Movable | undefined {
  const named = typeof preset === 'string' ? mixPresetNamed(preset)?.mix.effects : undefined
  const reader = new FieldReader()
  const devices = readEffects(effects ?? named, '', STOCK_DEVICES, reader)
  return reader.stopped ? undefined : { name: MIX, pans: false, devices }
}

/** Whether a move is of a control that one of the effects has, and not of the level of it all. */
function isInEffect(mix: Movable, move: string): boolean {
  const control = move.startsWith(OF_MIX) ? move.slice(OF_MIX.length) : move
  return readTargetIn(mix, control, '', STOCK_DEVICES, new FieldReader())?.kind === 'control'
}

/** Whether a move is one value, which holds from start to end: a setting, and no way to go. */
const isSetting = (move: JsonValue): boolean =>
  Array.isArray(move) ? move.length === 1 : !isMap(move)
