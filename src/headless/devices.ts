// A device as a document names it: which one, which of its presets, and the
// controls that are set apart from it. An instrument of a piece, an effect of
// a sound recipe and a shared space are all written this way, so they are
// read in one place and every slip is told with what was nearest to it.

import { type PatchDevice } from '../core/devices/patch'
import { hasPreset, resolvePreset } from '../core/devices/presets'
import { type DeviceDescriptor } from '../core/devices/registry'
import { type ParamSpec } from '../core/params'
import { type FieldReader, type Fields, inside, shareOver } from './fields'
import { whichEffect } from './general-effects'
import { listed, nearestNames, plainName, sameName } from './names'
import { quoted, shown } from './say'

/** The devices a document can name. */
export interface KnownDevices {
  /** The device of an id, or of one it had before. */
  describe(id: string): DeviceDescriptor | undefined
  /** The ids there are, for a name that is none of them. */
  readonly ids: readonly string[]
  /** What is said of an effect that only another kind of document can have, with what is near to it. */
  otherEffect?(id: string): { readonly said: string; readonly near: readonly string[] } | undefined
}

/** `the instrument`, `the effect`: what a message calls it. */
export type DeviceRole = 'instrument' | 'effect'

const CONTROLS_SHOWN = 12

/** The device of this id, however it is spelled in capitals and signs. */
export function deviceNamed(id: string, known: KnownDevices): DeviceDescriptor | undefined {
  const spelled = known.describe(id) ?? known.describe(sameName(id, known.ids) ?? '')
  return spelled?.unavailable ? undefined : spelled
}

/** The ids of every instrument, or of every effect. */
export function idsOf(role: DeviceRole, known: KnownDevices): string[] {
  return known.ids.filter((name) => isRole(known.describe(name), role))
}

/** The device `id` names. Says it when there is none, or when it is of the other sort. */
export function namedDevice(
  id: string,
  path: string,
  role: DeviceRole,
  known: KnownDevices,
  reader: FieldReader,
): DeviceDescriptor | undefined {
  const spelled = deviceNamed(id, known)
  if (!spelled) {
    const other = role === 'effect' ? known.otherEffect?.(id) : undefined
    const kinds = role === 'effect' && !other ? whichEffect(id, known) : undefined
    const { said, near } = other ?? {
      said: kinds ?? `there is no ${role} ${quoted(id)}`,
      near: kinds ? [] : nearestNames(id, idsOf(role, known)),
    }
    reader.wrong(path, said, near)
    return undefined
  }
  if (isRole(spelled, role)) return spelled
  const other = role === 'effect' ? 'an instrument and no effect' : 'an effect and no instrument'
  reader.wrong(path, `${spelled.id} is ${other}`)
  return undefined
}

function isRole(device: DeviceDescriptor | undefined, role: DeviceRole): boolean {
  return device !== undefined && (device.category === 'instrument') === (role === 'instrument')
}

/** A preset of `device` by its name, spelled as the device spells it. */
export function namedPreset(
  device: DeviceDescriptor,
  preset: string,
  path: string,
  reader: FieldReader,
): string | undefined {
  if (hasPreset(device, preset)) return resolvePreset(device, preset).name
  const names = Object.keys(device.presets ?? {})
  const same = sameName(preset, names)
  if (same !== undefined) return same
  const near = nearestNames(preset, names, 3, true)
  reader.wrong(
    path,
    names.length === 0
      ? `${device.id} has no presets`
      : `${device.id} has no preset ${quoted(preset)}`,
    near,
  )
  return undefined
}

/**
 * The controls of `device` as a map of numbers. A control with named settings
 * takes the name as well: `"type": "Highpass"`.
 */
export function readControls(
  device: DeviceDescriptor,
  value: unknown,
  path: string,
  reader: FieldReader,
): Record<string, number> {
  const controls: Record<string, number> = {}
  const map = reader.map(value, path, `what to set on ${device.id}`)
  const keys = Object.keys(device.params)
  const has = `. It has ${listed(keys.slice(0, CONTROLS_SHOWN))}${keys.length > CONTROLS_SHOWN ? ' and more' : ''}`
  for (const [name, asked] of Object.entries(map ?? {})) {
    const control = controlNamed(device, name)
    if (control === undefined) {
      const near = () => {
        const names = nearestNames(name, [...keys, ...keys.map((key) => device.params[key].name)])
        return [...new Set(names.map((found) => controlNamed(device, found) ?? found))]
      }
      const message = `${device.id} has no control ${quoted(name)}`
      reader.wrong(inside(path, name), message, near, has)
      continue
    }
    const read = readControl(device.params[control], asked, inside(path, name), reader)
    if (read !== undefined) controls[control] = read
  }
  return controls
}

/** The control a word means: by its key, or by the name a panel prints. */
export function controlNamed(device: DeviceDescriptor, name: string): string | undefined {
  if (Object.hasOwn(device.params, name)) return name
  const keys = Object.keys(device.params)
  const plain = plainName(name)
  return sameName(name, keys) ?? keys.find((key) => plainName(device.params[key].name) === plain)
}

/** One setting of a control, inside its range. */
export function readControl(
  spec: ParamSpec,
  value: unknown,
  path: string,
  reader: FieldReader,
): number | undefined {
  if (spec.choices && typeof value === 'string') {
    const chosen = reader.word(value, path, `a setting of ${spec.name}`, spec.choices)
    return chosen === undefined ? undefined : spec.min + spec.choices.indexOf(chosen)
  }
  const what = `${spec.name}${spec.unit === '' ? '' : ` in ${spec.unit}`}`
  // 40 can only be percent where 0 to 1 is all there is, and 1.2 is all of it.
  if (
    typeof value === 'number' &&
    spec.unit === '' &&
    !spec.choices &&
    spec.min === 0 &&
    spec.max === 1 &&
    value > 1 &&
    value <= 100
  ) {
    const { share, said } = shareOver(value)
    reader.mended(path, `${what} goes from 0 to 1: ${said}`)
    return share
  }
  if (typeof value === 'object') {
    reader.wrong(path, `is ${shown(value)}, where one number is meant, ${what}`)
    return undefined
  }
  return reader.number(value, path, {
    what,
    least: spec.min,
    most: spec.max,
    whole: spec.choices !== undefined,
    bring: true,
  })
}

/** `{ device, preset?, params? }`, for a place that takes an effect. */
export function readEffect(
  value: unknown,
  path: string,
  known: KnownDevices,
  reader: FieldReader,
): PatchDevice | undefined {
  // Its name alone is enough to say which one.
  const map: Fields | undefined =
    typeof value === 'string' ? { device: value } : reader.map(value, path, 'an effect')
  if (!map) return undefined
  reader.only(map, path, ['device', 'preset', 'params'])
  const id = reader.text(map.device, inside(path, 'device'), 'the name of an effect')
  if (id === undefined) {
    if (map.device === undefined)
      reader.wrong(path, 'names no device, as in {"device": "tape-echo"}')
    return undefined
  }
  const device = namedDevice(id, inside(path, 'device'), 'effect', known, reader)
  if (!device) return undefined
  return readSettings(device, map, path, reader)
}

/** A device with the preset and the controls `map` names for it. */
export function readSettings(
  device: DeviceDescriptor,
  map: Fields,
  path: string,
  reader: FieldReader,
): PatchDevice {
  const asked = reader.text(map.preset, inside(path, 'preset'), 'the name of a preset')
  const preset =
    asked === undefined ? undefined : namedPreset(device, asked, inside(path, 'preset'), reader)
  const params = readControls(device, map.params, inside(path, 'params'), reader)
  return {
    deviceId: device.id,
    ...(preset === undefined ? {} : { preset }),
    ...(Object.keys(params).length > 0 ? { params } : {}),
  }
}
