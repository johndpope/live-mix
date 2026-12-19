// What a part's `sound` can be without anybody's library: one of the engine's
// instruments, or a preset of the bank with the effects that belong to it.
// Anything else is asked of a finder, which the host hands in.

import { NODE_DEVICES } from '../../core/devices'
import { type Patch, type PatchDevice } from '../../core/devices/patch'
import { defaultPreset, listPresets, presetParams } from '../../core/devices/presets'
import { describeStockWasmDevice, STOCK_WASM_DEVICES } from '../../dsp/registry'
import { FACTORY_PRESETS, factoryPreset } from '../../dsp/factory'
import { type KnownDevices } from '../devices'
import { listed, nearestNames, plainName } from '../names'
import { quoted } from '../say'
import { kitDrums } from './drums'
import { type InstrumentSound, type PartSound } from './format'
import { CATEGORY_ROLES, INSTRUMENT_ROLES, type Role, swellsAs } from './roles'
import { handOfInstrument } from './whose-hand'

/** What a finder answers: the sound, with what there is to say of the choice, or why there is none. */
export type FoundSound =
  | {
      readonly sound: PartSound
      /** Which preset of its instrument was found, for one that is an instrument with a preset. */
      readonly preset?: string
      /** What a file is known by wherever it lies, where it was found by its place. */
      readonly content?: string
      readonly said?: string
    }
  | { readonly wrong: string; readonly near?: readonly string[] }

/** The part of a piece that a sound is looked up for. */
export interface AskingPart {
  /** What it is in the mix, where the piece says it. */
  readonly role?: Role
}

/** Who knows of sounds beside the engine's own: a library, made sounds, files beside the piece. */
export interface SoundFinder {
  /**
   * What a name or some words lead to. A crash is a cymbal in a piece, and an accident by itself,
   * so a part says that it is one. No part is given for a sound that is to be heard alone.
   */
  find(asked: string, part?: AskingPart): Promise<FoundSound>
}

/** What to call a sound that is played as a recording is: many a one was computed here. */
export const recordingSaid = ({ made }: PartSound): string => made?.as ?? 'recording'

/** The same of several, each kind once: `a recording and sound effects`. */
export function recordingsSaid(sounds: readonly string[]): string {
  const kinds = [...new Set(sounds)]
  const isOne = (kind: string): boolean => sounds.indexOf(kind) === sounds.lastIndexOf(kind)
  return listed(kinds.map((kind) => (isOne(kind) ? `a ${kind}` : `${kind}s`)))
}

/** Every device there is, the browser's own nodes among them. */
export const STOCK_DEVICES: KnownDevices = {
  describe: (id) =>
    describeStockWasmDevice(id) ?? NODE_DEVICES.find((descriptor) => descriptor.id === id),
  ids: [...STOCK_WASM_DEVICES, ...NODE_DEVICES].map(({ id }) => id),
}

/** The preset that each instrument comes with, once it was looked for. It is asked of all that a search goes through. */
const comesWith = new Map<string, string | undefined>()

/**
 * The preset that an instrument comes with. It plays the same samples with that
 * as with none, so the two are one sound. Undefined for one that begins from
 * settings no preset has, and for all that has no presets.
 */
export function asItComes(id: string): string | undefined {
  if (!comesWith.has(id)) comesWith.set(id, presetAsItComes(id))
  return comesWith.get(id)
}

/**
 * The same of what is heard by itself. A sound that has no presets can have the
 * id of an effect that comes with one.
 */
export const soundAsItComes = (id: string): string | undefined =>
  STOCK_DEVICES.describe(id)?.category === 'instrument' ? asItComes(id) : undefined

function presetAsItComes(id: string): string | undefined {
  const device = STOCK_DEVICES.describe(id)
  if (!device) return undefined
  const plain = Object.entries(defaultPreset(device).params)
  const its = listPresets(device).find((preset) => {
    const params = presetParams(device, preset)
    return plain.every(([name, value]) => params[name] === value)
  })
  return its?.name
}

/** An instrument as it comes, with nothing after it. */
function instrumentSound(asked: string): PartSound | undefined {
  const plain = plainName(asked)
  const device = STOCK_WASM_DEVICES.find(
    ({ id, name, category }) =>
      category === 'instrument' && (plainName(id) === plain || plainName(name) === plain),
  )
  if (!device) return undefined
  const patch = {
    id: device.id,
    name: device.name,
    category: 'instrument',
    description: device.description ?? '',
    instrument: { deviceId: device.id },
    effects: [],
  }
  const role = INSTRUMENT_ROLES[device.id] ?? 'chords'
  return {
    ...{ id: device.id, name: device.name, role, drums: kitDrums(device.id) },
    hand: handOfInstrument(device.id, role),
    plays: playing(patch, role),
  }
}

/** How hard an instrument of the engine's is struck says little of how loud it gets, so what it swells is all of it. */
const playing = (patch: InstrumentSound['patch'], role: Role): InstrumentSound => ({
  ...{ kind: 'instrument', patch },
  ...(swellsAs(role) && { swells: 'whole' }),
})

/** A preset of the bank, or of one of its packs, as a part plays it. */
export function presetSound(preset: Patch & { readonly instrument: PatchDevice }): PartSound {
  const role = Object.hasOwn(CATEGORY_ROLES, preset.category)
    ? CATEGORY_ROLES[preset.category]
    : (INSTRUMENT_ROLES[preset.instrument.deviceId] ?? 'chords')
  const { deviceId } = preset.instrument
  return {
    ...{ id: preset.id, name: preset.name, role },
    ...{ drums: kitDrums(deviceId), hand: handOfInstrument(deviceId, role) },
    plays: playing(preset, role),
  }
}

/** The preset of the bank with this id or this name. */
export function bankPreset(asked: string): PartSound | undefined {
  const plain = plainName(asked)
  const preset =
    factoryPreset(asked) ??
    FACTORY_PRESETS.find(({ id, name }) => plainName(name) === plain || plainName(id) === plain)
  return preset && presetSound(preset)
}

/** Whether a preset is, by its name, the preset of the bank that has the id `sound`: a part can say both. */
export const saysTwice = (preset: unknown, sound: string | undefined): boolean =>
  sound !== undefined && typeof preset === 'string' && bankPreset(preset)?.id === sound

/** The instrument or the preset of the bank with this id or this name. */
export function bankSound(asked: string): PartSound | undefined {
  return instrumentSound(asked) ?? bankPreset(asked)
}

/** The bank alone: what a piece can use when no finder is handed in. */
export const bankFinder: SoundFinder = {
  find: (asked) => {
    const sound = bankSound(asked)
    if (sound) return Promise.resolve({ sound })
    const names = [
      ...STOCK_WASM_DEVICES.filter(({ category }) => category === 'instrument').map(({ id }) => id),
      ...FACTORY_PRESETS.map(({ name }) => name),
    ]
    return Promise.resolve({
      wrong: `there is no instrument and no preset ${quoted(asked)}`,
      near: nearestNames(asked, names),
    })
  },
}
