// What a part's `sound` can be without anybody's library: one of the engine's
// instruments, or a preset of the bank with the effects that belong to it.
// Anything else is asked of a finder, which the host hands in.

import { NODE_DEVICES } from '../../core/devices'
import { type Patch, type PatchDevice } from '../../core/devices/patch'
import { describeStockWasmDevice, STOCK_WASM_DEVICES } from '../../dsp/registry'
import { FACTORY_PRESETS, factoryPreset } from '../../dsp/factory'
import { type KnownDevices } from '../devices'
import { nearestNames, plainName } from '../names'
import { quoted } from '../say'
import { kitDrums } from './drums'
import { type PartSound } from './format'
import { CATEGORY_ROLES, INSTRUMENT_ROLES } from './roles'

/** What a finder answers: the sound, with what there is to say of the choice, or why there is none. */
export type FoundSound =
  | { readonly sound: PartSound; readonly said?: string }
  | { readonly wrong: string; readonly near?: readonly string[] }

/** Who knows of sounds beside the engine's own: a library, made sounds, files beside the piece. */
export interface SoundFinder {
  find(asked: string): Promise<FoundSound>
}

/** Every device there is, the browser's own nodes among them. */
export const STOCK_DEVICES: KnownDevices = {
  describe: (id) =>
    describeStockWasmDevice(id) ?? NODE_DEVICES.find((descriptor) => descriptor.id === id),
  ids: [...STOCK_WASM_DEVICES, ...NODE_DEVICES].map(({ id }) => id),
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
  return {
    id: device.id,
    name: device.name,
    role: INSTRUMENT_ROLES[device.id] ?? 'chords',
    drums: kitDrums(device.id),
    plays: { kind: 'instrument', patch },
  }
}

/** A preset of the bank, or of one of its packs, as a part plays it. */
export function presetSound(preset: Patch & { readonly instrument: PatchDevice }): PartSound {
  return {
    id: preset.id,
    name: preset.name,
    role: Object.hasOwn(CATEGORY_ROLES, preset.category)
      ? CATEGORY_ROLES[preset.category]
      : (INSTRUMENT_ROLES[preset.instrument.deviceId] ?? 'chords'),
    drums: kitDrums(preset.instrument.deviceId),
    plays: { kind: 'instrument', patch: preset },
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
