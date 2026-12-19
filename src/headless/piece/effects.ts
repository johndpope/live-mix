// Effects as a piece lists them: a device with its settings, or a chain of
// the bank by its name, which stands for the devices in it.

import { type PatchDevice } from '../../core/devices/patch'
import { type JsonValue, sameJson } from '../../core/json'
import { FACTORY_CHAINS } from '../../dsp/factory'
import { deviceNamed, idsOf, type KnownDevices, readEffect } from '../devices'
import { FieldReader, type Fields, inside } from '../fields'
import { whichEffect } from '../general-effects'
import { nearestNames, plainName } from '../names'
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
      const names = () => [...idsOf('effect', known), ...FACTORY_CHAINS.map((each) => each.name)]
      reader.wrong(at, `there is no effect ${quoted(name)}`, () => nearestNames(name, names()))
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

/**
 * The devices of a space with nothing of what is sent to it let through as it
 * came, since that is heard already. `asked` is whether the document sets how
 * much of it is let through itself.
 */
export function allWet(
  devices: readonly PatchDevice[],
  asked: boolean,
  known: KnownDevices,
): readonly PatchDevice[] {
  if (asked) return devices
  const mixes = devices.map(({ deviceId }) => known.describe(deviceId)?.params.mix?.max)
  const spaces = devices.map(({ deviceId }, index) => {
    const category = known.describe(deviceId)?.category
    return mixes[index] !== undefined && (category === 'reverb' || category === 'delay')
  })
  const last = spaces.lastIndexOf(true)
  const wet = last >= 0 ? last : mixes.findIndex((most) => most !== undefined)
  return devices.map((device, index) =>
    index === wet ? { ...device, params: { ...device.params, mix: mixes[index] ?? 1 } } : device,
  )
}
