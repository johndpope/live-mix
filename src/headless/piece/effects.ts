// Effects as a piece lists them: a device with its settings, or a chain of
// the bank by its name, which stands for the devices in it.

import { type PatchDevice } from '../../core/devices/patch'
import { type DeviceDescriptor } from '../../core/devices/registry'
import { type JsonValue, sameJson } from '../../core/json'
import { FACTORY_CHAINS } from '../../dsp/factory'
import { deviceNamed, idsOf, type KnownDevices, readEffect } from '../devices'
import { FieldReader, type Fields, inside } from '../fields'
import { whichEffect } from '../general-effects'
import { editDistance, nearestNames, plainName } from '../names'
import { quoted } from '../say'
import { tellWideKnee } from './knee'
import { MIX_PRESETS, type MixPreset, mixPresetNamed, placeOfChain } from './mix-presets'

const MOST_EFFECTS = 16

/** The effects of a chain of the bank, by its id or its name. */
export function chainNamed(asked: string): readonly PatchDevice[] | undefined {
  const plain = plainName(asked)
  const chain =
    FACTORY_CHAINS.find(({ id }) => id === asked) ??
    FACTORY_CHAINS.find(({ name }) => plainName(name) === plain)
  return chain?.effects
}

/** The effects and the chains with the names that are nearest to one that nothing has, the nearest first. */
export const effectsNear = (name: string, known: KnownDevices): string[] =>
  nearestNames(name, [...idsOf('effect', known), ...FACTORY_CHAINS.map((each) => each.name)])

/** The device that has a name, or the one whose name it is but for one letter. */
export function deviceMeant(name: string, known: KnownDevices): DeviceDescriptor | undefined {
  const is = deviceNamed(name, known)
  const near = is ? undefined : effectsNear(name, known).at(0)
  const isSlip = near !== undefined && editDistance(plainName(name), plainName(near)) <= 1
  return isSlip ? deviceNamed(near, known) : is
}

/** One entry of a list of effects, as the devices it stands for. */
export function readEffectOrChain(
  value: unknown,
  path: string,
  known: KnownDevices,
  reader: FieldReader,
): readonly PatchDevice[] {
  const map = typeof value === 'object' && value !== null ? (value as Fields) : undefined
  const name = map ? map.device : value
  if (typeof name === 'string' && !deviceNamed(name, known)) {
    const chain = chainNamed(name)
    const at = map ? inside(path, 'device') : path
    const ofMix = mixPresetNamed(name)
    const other = known.otherEffect?.(name)
    const kinds = whichEffect(name, known)
    if (!chain && ofMix) {
      reader.wrong(at, placeOfChain(ofMix))
    } else if (!chain && other) {
      reader.wrong(at, other.said, other.near)
    } else if (!chain && kinds) {
      reader.wrong(at, kinds)
    } else if (!chain) {
      reader.wrong(at, `there is no effect ${quoted(name)}`, () => effectsNear(name, known))
    } else if (map && Object.keys(map).length > 1) {
      const held = chain.map(({ deviceId }) => deviceId).join(', ')
      reader.wrong(at, `${quoted(name)} is a chain of effects (${held}), and takes no settings`)
    }
    return chain ?? []
  }
  const effect = readEffect(value, path, known, reader)
  if (!effect) return []
  tellWideKnee(effect, path, reader)
  return [effect]
}

/** A list of effects, in the order the sound goes through them. */
export function readEffects(
  value: unknown,
  path: string,
  known: KnownDevices,
  reader: FieldReader,
): PatchDevice[] {
  const list = reader.list(value, path, 'effects', MOST_EFFECTS) ?? []
  return list.flatMap((entry, index) =>
    readEffectOrChain(entry, Array.isArray(value) ? inside(path, index) : path, known, reader),
  )
}

/** The ready chain that these effects are, number for number: a piece has one written out, and its name no more. */
export function chainThatIs(
  effects: readonly PatchDevice[],
  known: KnownDevices,
): MixPreset | undefined {
  const plain = (devices: readonly PatchDevice[]): JsonValue => devices as unknown as JsonValue
  return MIX_PRESETS.find(({ mix }) => {
    const its = readEffects(mix.effects, '', known, new FieldReader())
    return sameJson(plain(its), plain(effects))
  })
}

/** The devices of every chain of the bank. What one of them lets through is the chain's to say, and not a document's. */
const OF_CHAINS: ReadonlySet<PatchDevice> = new Set(
  FACTORY_CHAINS.flatMap(({ effects }) => effects),
)

/** Whether a document says itself how much a device lets through as it came. */
const saysMix = (device: PatchDevice): boolean =>
  device.params?.mix !== undefined && !OF_CHAINS.has(device)

/**
 * The devices of a space with nothing of what is sent to it let through as it
 * came, since that is heard already. The last room or echo of them gives back
 * nothing else, of those that the document does not set itself. Where it sets
 * the first of all, that is the space, and all of it stays as it is written.
 */
export function allWet(
  devices: readonly PatchDevice[],
  known: KnownDevices,
): readonly PatchDevice[] {
  if (devices.slice(0, 1).some(saysMix)) return devices
  const mixes = devices.map(({ deviceId }) => known.describe(deviceId)?.params.mix?.max)
  const rooms = devices.map(({ deviceId }, index) => {
    const category = known.describe(deviceId)?.category
    return mixes[index] !== undefined && (category === 'reverb' || category === 'delay')
  })
  const first = mixes.findIndex((most) => most !== undefined)
  const wet = devices
    .map(
      (device, index) =>
        (rooms.includes(true) ? rooms[index] : index === first) && !saysMix(device),
    )
    .lastIndexOf(true)
  return devices.map((device, index) =>
    index === wet ? { ...device, params: { ...device.params, mix: mixes[index] ?? 1 } } : device,
  )
}
