// What changes while a section plays: `"pad.level": [-20, 0]` brings a part
// up over it, and `"keys.auto-filter.cutoffHz": [400, 4000]` opens a filter.
// A name can hold spaces and dots, so a target is read from the names there
// are and not cut at its dots.

import { type PatchDevice } from '../../core/devices/patch'
import { controlNamed, type KnownDevices, readControl } from '../devices'
import { type FieldReader, inside } from '../fields'
import { listed, nearestNames, plainName } from '../names'
import { quoted, shown } from '../say'
import { type Move, type MoveTarget, MIX } from './format'

/** Something whose controls can move: a part, a space or the mix, by its name. */
export interface Movable {
  readonly name: string
  readonly pans: boolean
  /** Its devices in order. A part's first is what plays it, or null for a recording. */
  readonly devices: readonly (PatchDevice | null)[]
}

const MOST_VALUES = 64
/** A level that moves can go further down than one that stands: to where nothing is heard. */
const LEVEL = { what: 'a level in dB', least: -80, most: 12, bring: true } as const
const PAN = { what: 'a place from left to right', least: -1, most: 1, bring: true } as const

/** The moves of a section: each goes evenly through its values, from the section's start to its end. */
export function readMove(
  name: string,
  value: unknown,
  path: string,
  movables: readonly Movable[],
  known: KnownDevices,
  reader: FieldReader,
): Move | undefined {
  const target = readTarget(name, path, movables, known, reader)
  if (!target) return undefined
  const list = reader.list(value, path, 'values', MOST_VALUES) ?? []
  if (list.length === 0) {
    reader.wrong(path, `is ${shown(value)}, where a value is meant or a list of them`)
    return undefined
  }
  const values = list.flatMap((each, index) => {
    const at = Array.isArray(value) ? inside(path, index) : path
    const read =
      target.kind === 'control'
        ? readControl(specOf(target, movables, known), each, at, reader)
        : reader.number(each, at, target.kind === 'level' ? LEVEL : PAN)
    return read ?? []
  })
  return values.length === list.length ? { target, values } : undefined
}

function specOf(
  { of, device, control }: Extract<MoveTarget, { kind: 'control' }>,
  movables: readonly Movable[],
  known: KnownDevices,
) {
  const held = movables.find(({ name }) => name === of)?.devices[device]
  const spec = held && known.describe(held.deviceId)?.params[control]
  if (!spec) throw new Error(`${of} has no control ${control}`)
  return spec
}

/** The thing of the longest name that `target` begins with, and what comes after its dot. */
function splitAt<T extends { readonly name: string }>(
  target: string,
  things: readonly T[],
): [thing: T, rest: string] | undefined {
  const held = things
    .filter(({ name }) => target === name || target.startsWith(`${name}.`))
    .sort((a, b) => b.name.length - a.name.length)
    .at(0)
  return held && [held, target.slice(held.name.length + 1)]
}

function readTarget(
  target: string,
  path: string,
  movables: readonly Movable[],
  known: KnownDevices,
  reader: FieldReader,
): MoveTarget | undefined {
  const split = splitAt(target, movables)
  if (!split) {
    const asked = target.split('.')[0]
    const names = movables.map(({ name }) => name)
    reader.wrong(
      path,
      `${quoted(asked)} is no part and no space, and a move is named by one and what moves, as in "${names[0] ?? MIX}.level"`,
      nearestNames(asked, names),
    )
    return undefined
  }
  const [{ name: of, pans, devices }, rest] = split
  if (rest === 'level') return { kind: 'level', of }
  if (rest === 'pan' && pans) return { kind: 'pan', of }

  // Each device by its id, the second of one kind as `auto-filter 2`.
  const named = devices.flatMap((device, index) => {
    if (!device) return []
    const before = devices.slice(0, index).filter((other) => other?.deviceId === device.deviceId)
    const name = before.length === 0 ? device.deviceId : `${device.deviceId} ${before.length + 1}`
    const descriptor = known.describe(device.deviceId)
    return descriptor ? [{ name, index, descriptor }] : []
  })
  const inDevice = splitAt(rest, named) ?? splitAt(respelled(rest, named), named)
  if (inDevice) {
    const [{ name, index, descriptor }, word] = inDevice
    const control = controlNamed(descriptor, word)
    if (control !== undefined) return { kind: 'control', of, device: index, control }
    const keys = Object.keys(descriptor.params)
    const what =
      word === '' ? `names no control of ${name}` : `${name} has no control ${quoted(word)}`
    reader.wrong(path, `${what}. It has ${listed(keys)}`, nearestNames(word, keys))
    return undefined
  }
  // A control alone: the first device's own, or that of the only one that has it.
  const having = named.filter(({ descriptor }) => controlNamed(descriptor, rest) !== undefined)
  const meant =
    having.find(({ index }) => index === 0) ?? (having.length === 1 ? having[0] : undefined)
  const control = meant && controlNamed(meant.descriptor, rest)
  if (meant && control !== undefined) return { kind: 'control', of, device: meant.index, control }

  const can = ['level', ...(pans ? ['pan'] : []), ...named.map(({ name }) => `${name}.…`)]
  const near = named.flatMap(({ name, index, descriptor }) =>
    Object.keys(descriptor.params).map((key) => (index === 0 ? key : `${name}.${key}`)),
  )
  const message =
    having.length > 1
      ? `${quoted(rest)} is a control of ${listed(having.map(({ name }) => name))}: say which, as in "${of}.${having[0].name}.${rest}"`
      : `${of} has nothing that moves called ${quoted(rest)}. It has ${listed(can)}`
  reader.wrong(
    path,
    message,
    having.length > 1 ? [] : nearestNames(rest, [...can.slice(0, pans ? 2 : 1), ...near]),
  )
  return undefined
}

/** `rest` with the name of its device as the piece has it, where that differs in capitals and signs alone. */
function respelled(rest: string, named: readonly { readonly name: string }[]): string {
  const dot = rest.lastIndexOf('.')
  const asked = plainName(rest.slice(0, Math.max(0, dot)))
  const same = named.find(({ name }) => plainName(name) === asked)
  return same ? `${same.name}${rest.slice(dot)}` : rest
}
