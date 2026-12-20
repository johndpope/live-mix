// What an effect loses where a change sends the effects as a list. A list is all there is
// of them, so a preset or a knob that is not said again in it is gone, and nothing is wrong
// with what it comes to. Whoever has read the effects as a list sends one back, with what
// was to be another and no more. A knob is left out of that where a space or a move over the
// whole piece has the word on it, since nobody heard it where it stood.

import { type PatchDevice } from '../../core/devices/patch'
import { defaultPreset, presetParams, resolvePreset } from '../../core/devices/presets'
import { type DeviceDescriptor } from '../../core/devices/registry'
import { type JsonObject, type JsonValue, sameJson } from '../../core/json'
import { controlNamed, readSettings } from '../devices'
import { FieldReader } from '../fields'
import { listed } from '../names'
import { quoted, quotedName, shown } from '../say'
import { isMap, mapIn } from './change-mix'
import { deviceMeant } from './effects'
import { STOCK_DEVICES } from './sounds'

/** So many of the things that went are named in a line, and the rest is counted. */
const NAMED = 4

/** An effect as it is written, with the device that its name means and where it stands in its list. */
interface Written {
  readonly device: DeviceDescriptor
  readonly its: JsonObject
  readonly index: number
}

/** The effects of a list that are devices. A chain by its name has no settings that could go. */
const devicesIn = (list: readonly JsonValue[]): Written[] =>
  list.flatMap((each, index) => {
    const its = typeof each === 'string' ? { device: each } : each
    if (!isMap(its) || typeof its.device !== 'string') return []
    const device = deviceMeant(its.device, STOCK_DEVICES)
    return device ? [{ device, its, index }] : []
  })

/** Where each control stands with this preset, or by itself without one. */
const standing = (device: DeviceDescriptor, { preset }: PatchDevice): Record<string, number> =>
  presetParams(device, preset === undefined ? defaultPreset(device) : resolvePreset(device, preset))

/** What an effect lost, as it is said: its preset, or a knob with where that stood. */
interface Lost {
  readonly said: string
  readonly knob?: readonly [name: string, stood: JsonValue]
}

/**
 * What `was` had that `now` does not say again, where it is another thing by that. Whoever
 * names another preset has said anew what all of it is, and nothing is lost.
 */
function lost(was: Written, now: Written): Lost[] {
  const { device } = was
  const [before, after] = [was, now].map(({ its }) =>
    readSettings(device, its, '', new FieldReader()),
  )
  const { preset } = before
  // Null and a name that no preset has are no other one, and are put right with a word on the preset alone.
  if (after.preset !== undefined && after.preset !== preset) return []
  const [stood, stands] = [before, after].map((each) => standing(device, each))
  const [own, said] = [was, now].map(({ its }) =>
    Object.keys(mapIn(its, 'params')).map((name) => [name, controlNamed(device, name)] as const),
  )
  const isLost = (control: string): boolean =>
    said.every(([, named]) => named !== control) &&
    (before.params?.[control] ?? stood[control]) !== stands[control]
  const isOwn = (control: string): boolean => before.params?.[control] !== undefined
  const isWithout =
    now.its.preset === undefined &&
    Object.keys(stood).some((control) => !isOwn(control) && isLost(control))
  return [
    ...(preset !== undefined && isWithout ? [{ said: `its preset ${quoted(preset)}` }] : []),
    ...own.flatMap(([name, control = '']): Lost[] => {
      const at = mapIn(was.its, 'params')[name]
      return isOwn(control) && isLost(control)
        ? [{ said: `${quotedName(name)} at ${shown(at)}`, knob: [name, at] }]
        : []
    }),
  ]
}

/** Each effect that is in both, with what it lost. Of several of one device, those that have the most in common are the same one. */
function losses(
  before: readonly Written[],
  sent: readonly Written[],
): Map<Written, { readonly now: Written; readonly what: readonly Lost[] }> {
  const pairs = before.flatMap((was) =>
    sent
      .filter(({ device }) => device.id === was.device.id)
      .map((now) => ({ was, now, what: lost(was, now) })),
  )
  const found = new Map<Written, { now: Written; what: Lost[] }>()
  const taken = new Set<Written>()
  for (const { was, now, what } of pairs.sort((a, b) => a.what.length - b.what.length)) {
    if (found.has(was) || taken.has(now)) continue
    found.set(was, { now, what })
    taken.add(now)
  }
  return found
}

/**
 * What is told of a list of effects in the place of those that `stood` there, in one line:
 * what those that are in both lost, and how it is kept. Nothing where nothing was lost.
 * `heardWith` tells what is heard of the settings where such a list stands there.
 */
export function effectsGone(
  stood: JsonValue,
  sent: readonly JsonValue[],
  heardWith: (effects: JsonValue[]) => readonly PatchDevice[],
): string | undefined {
  const all = Array.isArray(stood) ? stood : [stood]
  const [before, now] = [all, sent].map(devicesIn)
  const gone = losses(before, now)
  /** Whether a knob is heard once the list says it as it stood. */
  const isHeard = ({ device, its, index }: Written, [name, at]: readonly [string, JsonValue]) => {
    const params = mapIn(its, 'params')
    const [without, back] = [params, { ...params, [name]: at }].map((all) => {
      const one = { ...its, device: device.id, params: all }
      return heardWith(sent.map((each, n) => (n === index ? one : each))) as unknown as JsonValue
    })
    return !sameJson(without, back)
  }
  let room = NAMED
  let more = 0
  const said = before.flatMap((was, index) => {
    const its = gone.get(was)
    const what = its?.what.filter(({ knob }) => !knob || isHeard(its.now, knob)) ?? []
    const named = what.slice(0, room).map(({ said }) => said)
    room -= named.length
    more += what.length - named.length
    // The second of one device is told apart from the first as it is in a move of it.
    const nth = before.slice(0, index + 1).filter(({ device }) => device === was.device).length
    const name = nth > 1 ? `${was.device.id} ${nth}` : was.device.id
    return named.length > 0 ? [`${name} lost ${listed(named)}`] : []
  })
  if (said.length === 0) return undefined
  const [one] = now
  const instead = (): string => JSON.stringify({ ...one.its, device: one.device.id })
  // Once this is read the list stands there, and an object brings back no more than it names.
  const way =
    all.length === 1 && sent.length === 1
      ? `An object in its place would have kept the rest: "effects": ${instead()}. What went is back once it is named`
      : 'Each effect of a list is written with all that it keeps'
  const rest = more > 0 ? `, and ${more} more went` : ''
  return `is a list, which is written whole, so ${said.join('; ')}${rest}. ${way}`
}
