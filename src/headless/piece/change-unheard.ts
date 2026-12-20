// What a change sets and nobody hears. A move over the whole piece has the word
// on what it moves from the first beat to the last, so where that is set to
// stand is never heard. The effects of a list are sent whole, with all that is
// set in them, and a knob that is turned there does nothing where a version
// before had a move turn it. So that is said, with what takes the move away.
// A level is another thing: its moves count from where it stands.

import { type PatchDevice } from '../../core/devices/patch'
import { type JsonObject, type JsonValue } from '../../core/json'
import { readControls, readSettings } from '../devices'
import { FieldReader, inside } from '../fields'
import { type Issue } from '../issues'
import { amount } from '../say'
import { isMap, mapIn, movingIn, says } from './change-mix'
import { allWet, readEffectOrChain, readEffects } from './effects'
import { type MoveTarget } from './format'
import { controlOf, type Movable, readMoveOf, readTargetIn } from './moves'
import { readPan } from './parts'
import { type Over } from './shaped'
import { bankSound, STOCK_DEVICES } from './sounds'

/** So many of them are told one by one. */
const MOST_TOLD = 6
/** Moves are read here for their values, whatever the piece is that they go over. */
const OVER: Over = {
  ...{ what: 'the piece', beats: Infinity, beatsPerBar: 4 },
  ...{ tempo: 0, isSteady: true },
}

/** A setting that is not heard. */
interface Unheard {
  /** Where the change writes it. */
  readonly path: string
  readonly said: string
  /** Where the move stands that has it, name by name. */
  readonly move: readonly string[]
}

/** Something of a document that can move, with each of its devices. */
interface Whole extends Movable {
  readonly devices: readonly PatchDevice[]
}

/** What is said of each setting that `change` writes anew where `base` has a move for it. `changed` is what the two come to. */
export function settingsUnheard(
  base: JsonObject,
  change: JsonObject,
  changed: JsonObject,
): Issue[] {
  const all = movingIn(changed).flatMap((place) => unheardIn(place, base, change, changed))
  const told = all.slice(0, MOST_TOLD).map(({ path, said, move }, index): Issue => {
    const none = move.reduceRight<JsonValue>((within, key) => ({ [key]: within }), null)
    const how = `. null there takes the move away, as in ${JSON.stringify(none)}`
    return { kind: 'mended', path, message: index === 0 ? said + how : said }
  })
  const more = all.length - told.length
  if (more === 0) return told
  const rest =
    more === 1 ? 'one more setting of this change is' : `${more} more settings of this change are`
  return [
    ...told,
    { kind: 'mended', path: '', message: `and ${rest} not heard, for the same reason` },
  ]
}

/** Those of one thing that can have moves of its own, by the names on the way to it. */
function unheardIn(
  place: readonly string[],
  base: JsonObject,
  change: JsonObject,
  changed: JsonObject,
): Unheard[] {
  const [before, own, now] = [base, change, changed].map((each) => place.reduce(mapIn, each))
  const [was, is] = [before, now].map((each) => movableOf(place, each))
  return Object.entries(mapIn(now, 'moves')).flatMap(([name, written]) => {
    const move = [...place, 'moves', name]
    const target = targetIn(is, name)
    // Whoever sends the move as well knows of it.
    if (!target || says(change, move)) return []
    const { value, field = [] } = setIn(own, now, target, is)
    const goes = valuesOf(target, written, is)
    if (value === undefined || !goes || value === standsAt(targetIn(was, name), was, before))
      return []
    if (goes.length === 1 && goes[0] === value) return []
    const how = goes.length === 1 ? `holds it at ${valueSaid(goes[0], target, is)}` : 'moves it'
    const said = `${name} is ${valueSaid(value, target, is)} here and is not heard, since "moves" ${how} over the whole piece`
    return [{ path: [...place, ...field].reduce(inside), said, move }]
  })
}

/** What moves under this name of a thing. The name can say whose it is as well. */
function targetIn(thing: Movable, name: string): MoveTarget | undefined {
  const its = name.startsWith(`${thing.name}.`) ? name.slice(thing.name.length + 1) : name
  return readTargetIn(thing, its, '', STOCK_DEVICES, new FieldReader())
}

/**
 * What a change to a thing sets this to, if it does, and in which field. `now`
 * is the thing with that in it. Its effects are the last of its devices, and
 * its `params` are of the first.
 */
function setIn(
  own: JsonObject,
  now: JsonObject,
  target: MoveTarget,
  { devices }: Movable,
): { readonly value?: number; readonly field?: readonly string[] } {
  const reader = new FieldReader()
  if (target.kind === 'pan') return { value: readPan(own.pan, '', reader) }
  if (target.kind !== 'control') return {}
  const { device, control } = target
  // The knobs of one effect can be sent with no word of which it is, so it is read as it stands now.
  const sent = isMap(own.effects) ? now.effects : own.effects
  const effects = readEffects(sent, '', STOCK_DEVICES, reader)
  const index = device - (devices.length - effects.length)
  if (index >= 0) return { value: effects[index].params?.[control], field: ['effects'] }
  const first = device === 0 && devices[0] && STOCK_DEVICES.describe(devices[0].deviceId)
  if (!first) return {}
  return { value: readControls(first, own.params, '', reader)[control], field: ['params'] }
}

/** Where this stands with nothing that moves it, in a thing that is written so. Nothing where there is no such thing. */
function standsAt(
  target: MoveTarget | undefined,
  thing: Movable,
  { pan }: JsonObject,
): number | undefined {
  if (target?.kind === 'pan') return readPan(pan, '', new FieldReader()) ?? 0
  return target?.kind === 'control' ? controlOf(target, [thing], STOCK_DEVICES).stands : undefined
}

/** A value as it is written: a setting of names by its name. */
function valueSaid(value: number, target: MoveTarget, thing: Movable): string {
  if (target.kind !== 'control') return amount(value)
  const { spec } = controlOf(target, [thing], STOCK_DEVICES)
  return spec.choices?.[value - spec.min] ?? amount(value)
}

/** The values that a move goes through, each once. Nothing where it cannot be read. */
function valuesOf(target: MoveTarget, written: JsonValue, thing: Movable): number[] | undefined {
  const move = readMoveOf(target, written, '', [thing], STOCK_DEVICES, OVER, new FieldReader())
  return move && [...new Set([...move.values, ...(move.lfo?.to.values ?? [])])]
}

/** Whether a move of this thing can be read: something of it is called so, and can have these values. */
export function canMove(thing: Movable, name: string, written: JsonValue): boolean {
  const target = targetIn(thing, name)
  return target !== undefined && valuesOf(target, written, thing) !== undefined
}

/** Something of a document that can move, as far as that is known without a look into a library. */
export function movableOf([place, name = place]: readonly string[], thing: JsonObject): Whole {
  const reader = new FieldReader()
  const { device, preset, params } = thing
  const first =
    place === 'parts'
      ? playing(thing, reader)
      : place === 'spaces'
        ? readEffectOrChain({ device, preset, params }, '', STOCK_DEVICES, reader)
        : []
  const effects = readEffects(thing.effects, '', STOCK_DEVICES, reader)
  return { name, pans: place === 'parts', devices: [...first, ...effects] }
}

/**
 * The devices of a thing with what is heard of their settings: a space makes the last room or echo
 * in it wet by itself, and what a move over the whole piece sets is not heard where it stands.
 */
export function heardOf(place: readonly string[], thing: JsonObject): PatchDevice[] {
  const its = movableOf(place, thing)
  const moved = Object.keys(mapIn(thing, 'moves')).map((name) => targetIn(its, name))
  const devices = place[0] === 'spaces' ? allWet(its.devices, STOCK_DEVICES) : its.devices
  return devices.map(({ params = {}, ...device }, index) => {
    const isMoved = (control: string): boolean =>
      moved.some((to) => to?.kind === 'control' && to.device === index && to.control === control)
    const heard = Object.entries(params).filter(([control]) => !isMoved(control))
    return { ...device, params: Object.fromEntries(heard) }
  })
}

/** What plays a part as it is set there, with the effects of its sound. What is not of the package is played by the sampler. */
function playing({ sound, preset, params }: JsonObject, reader: FieldReader): PatchDevice[] {
  const plays = typeof sound === 'string' ? bankSound(sound)?.plays : undefined
  const { instrument, effects } =
    plays?.kind === 'instrument'
      ? plays.patch
      : { instrument: { deviceId: 'zone-sampler' }, effects: [] }
  const descriptor = STOCK_DEVICES.describe(instrument.deviceId)
  if (!descriptor) return []
  const { params: set, ...its } = readSettings(descriptor, { preset, params }, '', reader)
  return [{ ...instrument, ...its, params: { ...instrument.params, ...set } }, ...effects]
}
