// What changes while a section plays: `"pad.level": [-20, 0]` brings a part
// up over it to where its own level has it, and
// `"keys.auto-filter.cutoffHz": [400, 4000]` opens a filter. A name can hold
// spaces and dots, so a target is read from the names there are and not cut
// at its dots.

import { type PatchDevice, patchDeviceParams } from '../../core/devices/patch'
import { controlNamed, type KnownDevices, readControl } from '../devices'
import { type FieldReader, inside } from '../fields'
import { listed, nearestNames, plainName } from '../names'
import { DYNAMICS } from '../music'
import { amount, quoted, shown } from '../say'
import { type Curve, CURVES, type Move, type MoveTarget, MIX, type Way } from './format'
import { curveMeant, inPairs, isMap, written } from './moving-words'
import { type Control, isHeardEven, type Over, readShaped, type WrittenWay } from './shaped'

/** Something whose controls can move: a part, a group, a space or the mix, by its name. */
export interface Movable {
  readonly name: string
  readonly pans: boolean
  /** Its devices in order. A part's first is what plays it, or null for a recording. */
  readonly devices: readonly (PatchDevice | null)[]
}

/** How many values a move has at most. */
export const MOST_VALUES = 64
/** How far a move turns a level up at most, in dB. */
export const MOST_LOUDER = 12
/** It can go further down than one that stands: to where nothing is heard. */
const LEVEL = { what: 'a level in dB', least: -80, most: MOST_LOUDER, bring: true } as const
const PAN = { what: 'a place from left to right', least: -1, most: 1, bring: true } as const
const HARD = {
  what: 'how hard it plays, as a mark from "ppp" to "fff" or as a number,',
  ...{ least: 1, most: 127, bring: true },
} as const

/**
 * A move of a section: a value, or a list of them that it goes through evenly
 * from the section's start to its end. `[[0, -20], [8, 0]]` says the beat of
 * each value as well, and an object how it goes from one to the next.
 */
export function readMove(
  name: string,
  value: unknown,
  path: string,
  movables: readonly Movable[],
  known: KnownDevices,
  over: Over,
  reader: FieldReader,
): Move | undefined {
  const target = readTarget(name, path, movables, known, reader)
  return target && readMoveOf(target, value, path, movables, known, over, reader)
}

/** The same where it is known already what moves. */
export function readMoveOf(
  target: MoveTarget,
  value: unknown,
  path: string,
  movables: readonly Movable[],
  known: KnownDevices,
  over: Over,
  reader: FieldReader,
): Move | undefined {
  const control = target.kind === 'control' ? controlOf(target, movables, known) : undefined
  if (!isMap(value)) {
    const pairs = inPairs(value)
    if (pairs !== value) reader.mended(path, `was read as ${written(pairs)}`)
    const [way] = readWays(target, control, [{ value: pairs, path }], path, over, reader)
    return way && { target, ...way }
  }
  if (control && isChoice(control, path, reader)) return undefined
  const ways = (lists: readonly WrittenWay[], found: FieldReader): (Way | undefined)[] =>
    readWays(target, control, lists, path, over, found)
  const shaped = readShaped(value, path, { target, control, over, ways }, reader)
  return shaped && { target, ...shaped }
}

/** Whether a control switches between named things. It has no way from one to the next, which is said. */
export function isChoice(
  { spec: { name, choices } }: Control,
  path: string,
  reader: FieldReader,
): boolean {
  if (!choices) return false
  reader.wrong(
    path,
    `${name} is a choice between ${listed(choices)}, and nothing lies between them to go through`,
  )
  return true
}

/** The values of one control: one list of them, or two that it goes to and fro between. `path` is where its move stands. */
function readWays(
  target: MoveTarget,
  control: Control | undefined,
  lists: readonly WrittenWay[],
  path: string,
  over: Over,
  reader: FieldReader,
): (Way | undefined)[] {
  const all = lists.map((each) => ({
    ...each,
    list: reader.list(each.value, each.path, 'values', MOST_VALUES) ?? [],
  }))
  const empty = all.filter(({ list }) => list.length === 0)
  for (const { value, path: at } of empty) {
    reader.wrong(at, `is ${shown(value)}, where a value is meant or a list of them`)
  }
  if (empty.length > 0) return []
  // What is said of a note can be a share of full, and so can this where no number is over 1.
  const numbers = all
    .flatMap(({ list }) => list)
    .map((each: unknown): unknown => (Array.isArray(each) ? each[1] : each))
    .filter((each) => typeof each === 'number')
  const full =
    target.kind === 'dynamics' && numbers.length > 0 && numbers.every((each) => each <= 1) ? 127 : 1
  if (full !== 1) {
    reader.mended(path, `numbers up to 1 were read as shares of full: it goes from 1 to ${full}`)
  }
  const valueAt = (each: unknown, at: string): number | undefined => {
    switch (target.kind) {
      case 'control':
        return control && readControl(control.spec, each, at, reader)
      case 'level':
        return reader.number(each, at, LEVEL)
      case 'pan':
        return reader.number(each, at, PAN)
      case 'dynamics':
        if (typeof each === 'string' && Object.hasOwn(DYNAMICS, each)) return DYNAMICS[each]
        return reader.number(typeof each === 'number' ? each * full : each, at, HARD)
    }
  }
  const isEven = isHeardEven(target, control)
  return all.map((each) => readWay(each, valueAt, isEven, over, reader))
}

/** One list of values, each of them as `valueAt` reads it. */
function readWay(
  { value, path, list, curve = 'straight' }: WrittenWay & { readonly list: readonly unknown[] },
  valueAt: (each: unknown, at: string) => number | undefined,
  isEven: boolean,
  { what, beats }: Over,
  reader: FieldReader,
): Way | undefined {
  if (!list.some(Array.isArray) && !list.every(isMap)) {
    const values = list.flatMap(
      (each, index) => valueAt(each, Array.isArray(value) ? inside(path, index) : path) ?? [],
    )
    if (values.length < list.length) return undefined
    return { values, ...bent(values.map(() => curve)) }
  }

  const rule = { what: `a beat of ${what}`, least: 0, most: beats }
  let before = 0
  const points = list.flatMap((each, index): [beat: number, value: number, by: Curve][] => {
    const at = inside(path, index)
    const isCurved = Array.isArray(each) && each.length === 3 && typeof each[2] === 'string'
    if (!Array.isArray(each) || (each.length !== 2 && !isCurved)) {
      reader.wrong(
        at,
        `is ${shown(each)}, where a beat and a value are meant, as in [8, -6]: each value has its beat, or none has and they stand evenly from start to end`,
      )
      return []
    }
    const beat = reader.number(each[0], inside(at, 0), rule)
    const read = valueAt(each[1], inside(at, 1))
    const by = isCurved ? readCurveAfter(each[2], inside(at, 2), isEven, reader) : curve
    if (isCurved && by && index === list.length - 1) {
      reader.mended(
        inside(at, 2),
        'is of the way from its value to the next, and none comes after it, so it bends nothing',
      )
    }
    if (beat === undefined || read === undefined || by === undefined) return []
    if (beat < before) {
      reader.wrong(
        at,
        `stands on beat ${amount(beat)}, and the value before it on ${amount(before)}: they go on in time`,
      )
      return []
    }
    before = beat
    return [[beat, read, by]]
  })
  if (points.length < list.length) return undefined
  return {
    values: points.map(([, read]) => read),
    beats: points.map(([beat]) => beat),
    ...bent(points.map(([, , by]) => by)),
  }
}

/** The curve that stands behind a value. */
function readCurveAfter(
  value: unknown,
  path: string,
  isEven: boolean,
  reader: FieldReader,
): Curve | undefined {
  const { curve, since = '', wrong } = curveMeant(value, isEven)
  if (wrong !== undefined) reader.wrong(path, wrong)
  else if (curve === undefined) return reader.word(value, path, 'a curve', CURVES)
  else if (curve !== value) reader.mended(path, `was read as ${quoted(curve)}${since}`)
  return curve
}

/** The curves of a way, where it has any that are not straight. */
const bent = (curves: readonly Curve[]): Pick<Way, 'curves'> =>
  curves.length > 1 && curves.some((by) => by !== 'straight') ? { curves } : {}

/** What a control is, and where it stands with nothing that moves it. */
export function controlOf(
  { of, device, control }: Extract<MoveTarget, { kind: 'control' }>,
  movables: readonly Movable[],
  known: KnownDevices,
): Control {
  const held = movables.find(({ name }) => name === of)?.devices[device]
  const descriptor = held && known.describe(held.deviceId)
  const spec = descriptor?.params[control]
  if (!held || !descriptor || !spec) throw new Error(`${of} has no control ${control}`)
  return { spec, stands: patchDeviceParams(descriptor, held)[control] ?? spec.default }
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
      `${quoted(asked)} is no part, no space and no group, and a move is named by one and what moves, as in "${names[0] ?? MIX}.level"`,
      () => nearestNames(asked, names),
    )
    return undefined
  }
  const [held, rest] = split
  return readTargetIn(held, rest, path, known, reader, `${held.name}.`)
}

/** What moves of one thing. `before` is what stands before that where it is written: the name of the thing, or nothing. */
export function readTargetIn(
  { name: of, pans, devices }: Movable,
  rest: string,
  path: string,
  known: KnownDevices,
  reader: FieldReader,
  before = '',
): MoveTarget | undefined {
  if (rest === 'level') return { kind: 'level', of }
  // What has a place from left to right is a part, and so is what plays.
  if ((rest === 'pan' || rest === 'dynamics') && pans) return { kind: rest, of }

  // Each device by its id, the second of one kind as `auto-filter 2`.
  const named = devices.flatMap((device, index) => {
    if (!device) return []
    const same = devices.slice(0, index).filter((other) => other?.deviceId === device.deviceId)
    const name = same.length === 0 ? device.deviceId : `${device.deviceId} ${same.length + 1}`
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
    reader.wrong(path, `${what}. It has ${listed(keys)}`, () => nearestNames(word, keys))
    return undefined
  }
  // A control alone: the first device's own, or that of the only one that has it.
  const having = named.filter(({ descriptor }) => controlNamed(descriptor, rest) !== undefined)
  const meant =
    having.find(({ index }) => index === 0) ?? (having.length === 1 ? having[0] : undefined)
  const control = meant && controlNamed(meant.descriptor, rest)
  if (meant && control !== undefined) return { kind: 'control', of, device: meant.index, control }

  const send = /^sends?(?:\.(.+))?$/i.exec(rest)
  if (send) {
    const [, space] = send
    const how = space
      ? `${quoted(`${space}.level`)} in a section or as "level" in the moves of ${space}`
      : '"level" in the moves of that space'
    reader.wrong(path, `a send does not move. The level of its space does, as ${how}`)
    return undefined
  }
  const own = ['level', ...(pans ? ['pan', 'dynamics'] : [])]
  const can = [...own, ...named.map(({ name }) => `${name}.…`)]
  const near = () => {
    const controls = named.flatMap(({ name, index, descriptor }) =>
      Object.keys(descriptor.params).map((key) => (index === 0 ? key : `${name}.${key}`)),
    )
    return nearestNames(rest, [...own, ...controls])
  }
  const message =
    having.length > 1
      ? `${quoted(rest)} is a control of ${listed(having.map(({ name }) => name))}: say which, as in "${before}${having[0].name}.${rest}"`
      : `${of} has nothing that moves called ${quoted(rest)}. It has ${listed(can)}`
  reader.wrong(path, message, having.length > 1 ? [] : near)
  return undefined
}

/** `rest` with the name of its device as the piece has it, where that differs in capitals and signs alone. */
function respelled(rest: string, named: readonly { readonly name: string }[]): string {
  const dot = rest.lastIndexOf('.')
  const asked = plainName(rest.slice(0, Math.max(0, dot)))
  const same = named.find(({ name }) => plainName(name) === asked)
  return same ? `${same.name}${rest.slice(dot)}` : rest
}
