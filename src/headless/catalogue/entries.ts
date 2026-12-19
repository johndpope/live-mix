// The catalogue: everything that ships with the package as one list, each
// thing once, with what is written to use it. A list is made of what is there
// when it is first asked for, so nothing here has to be kept in step by hand.

import { NODE_DEVICES } from '../../core/devices'
import { defaultPreset, presetParams, resolvePreset } from '../../core/devices/presets'
import { type DeviceDescriptor } from '../../core/devices/registry'
import { FACTORY_CHAINS, FACTORY_PRESETS, type FactoryPreset } from '../../dsp/factory'
import { STOCK_WASM_DEVICES } from '../../dsp/registry'
import { kitDrums } from '../piece/drums'
import { RECIPES } from '../sound'
import { factsOf } from './facts'
import { CHAIN_FAMILIES, familyOfEffect, familyOfInstrument, PRESET_FAMILIES } from './families'
import { type CatalogueEntry } from './types'

/** A description has several sentences where a browser has the room. The first says what the thing is. */
const firstSentence = (text: string): string => /^.*?[.!?](?=\s|$)/s.exec(text)?.[0] ?? text

const drumsOf = (device: string): Pick<CatalogueEntry, 'words'> => {
  const drums = kitDrums(device)
  return drums ? { words: Object.keys(drums) } : {}
}

/** A device as it comes, and then each of its presets. */
function ofDevice(device: DeviceDescriptor): CatalogueEntry[] {
  const { id, name, category, description = name, presets = {} } = device
  const played = category === 'instrument'
  const shared = {
    kind: played ? ('sound' as const) : ('effect' as const),
    id,
    family: played ? familyOfInstrument(id) : familyOfEffect(device),
    ...drumsOf(id),
  }
  return [
    { ...shared, name, about: description },
    ...Object.keys(presets).map((preset) => ({
      ...shared,
      ...(played && { family: familyOfInstrument(id, preset) }),
      preset,
      name: `${name}: ${preset}`,
      about: `A preset of ${name}. ${firstSentence(description)}`,
    })),
  ]
}

const DEVICES = [...STOCK_WASM_DEVICES, ...NODE_DEVICES]
const DEVICE = new Map(DEVICES.map((device) => [device.id, device]))

/** Which preset of its instrument something names, and how many settings it changes of that. */
function namedIn({ deviceId, preset, params = {} }: FactoryPreset['instrument']) {
  const device = DEVICE.get(deviceId)
  if (!device) return undefined
  const its = preset === undefined ? defaultPreset(device) : resolvePreset(device, preset)
  const settings: Readonly<Record<string, number>> = presetParams(device, its)
  const changed = Object.entries(params).filter(([name, value]) => settings[name] !== value)
  return { plays: preset === undefined ? {} : { preset: its.name }, changed: changed.length }
}

/** Which preset of its instrument something plays as it is. Nothing where it changes a setting of that. */
function playsAsItIs(instrument: FactoryPreset['instrument']): Pick<CatalogueEntry, 'plays'> {
  const its = namedIn(instrument)
  return its?.changed === 0 ? { plays: its.plays } : {}
}

/** With so few settings of its own a sound is still the preset that it names. Mostly that is its level, or its width. */
const A_FEW = 2

/** The preset that a sound is with effects behind it: it has no more to it than that, and next to nothing is changed. */
export interface MadeOf {
  /** Undefined where it is the instrument as it comes. */
  readonly preset?: string
  /** Whether nothing at all is changed. */
  readonly isSame: boolean
}

/** What a sound of the bank or of a pack is made of. Undefined where it is a sound of its own. */
export function madeOf({ instrument, maker }: FactoryPreset): MadeOf | undefined {
  const { plays, changed } = namedIn(instrument) ?? { changed: Infinity }
  // With notes of its own, or a second instrument, it was heard as more than that.
  return maker || changed > A_FEW ? undefined : { ...plays, isSame: changed === 0 }
}

/** What plays beside the instrument of a preset. Nothing where that has all the voices. */
function playedBeside({ maker }: FactoryPreset): Pick<CatalogueEntry, 'beside'> {
  const parts = Object.values(maker?.parts ?? {})
  return parts.length > 0
    ? { beside: parts.map(({ deviceId: id, preset }) => ({ id, preset })) }
    : {}
}

/** A preset of the bank, or of one of its packs. */
export function entryOfPreset(preset: FactoryPreset): CatalogueEntry {
  const { id, name, description, category, instrument, effects, pack } = preset
  return {
    ...{ kind: 'sound', id, name, about: description },
    ...{ family: PRESET_FAMILIES[category], instrument: instrument.deviceId },
    ...playsAsItIs(instrument),
    ...playedBeside(preset),
    through: effects.map(({ deviceId }) => deviceId),
    ...drumsOf(instrument.deviceId),
    ...(pack !== undefined && { pack }),
  }
}

function everything(): CatalogueEntry[] {
  return [
    ...DEVICES.flatMap(ofDevice),
    ...FACTORY_PRESETS.map(entryOfPreset),
    ...FACTORY_CHAINS.map(({ id, name, description, category, effects }): CatalogueEntry => ({
      ...{ kind: 'effect', id, name, about: description, family: CHAIN_FAMILIES[category] },
      words: effects.map(({ deviceId }) => deviceId),
    })),
    ...RECIPES.map(({ id, family, recipe: { title, about, tags } }): CatalogueEntry => ({
      ...{ kind: 'recipe', id, name: title, about, family, words: tags },
    })),
  ].map((entry) => {
    const facts = factsOf(entry)
    return facts ? { ...entry, facts } : entry
  })
}

let all: readonly CatalogueEntry[] | undefined

/** Everything that ships with the package but for the packs, which are opened only when they are needed. */
export function catalogueEntries(): readonly CatalogueEntry[] {
  all ??= everything()
  return all
}
