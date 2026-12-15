// One thing of the catalogue in full, for whoever wants to set it or to make
// something of its own out of it. A search gives one line of each, since most
// of what it finds is not taken.

import { type PatchDevice, type PatchMaker } from '../../core/devices/patch'
import { defaultPreset, presetParams, resolvePreset } from '../../core/devices/presets'
import { type ParamSpec } from '../../core/params'
import { factoryChain, type FactoryPreset, factoryPreset } from '../../dsp/factory'
import { kitDrums } from '../piece/drums'
import { STOCK_DEVICES } from '../piece/sounds'
import {
  type Kind,
  type KindName,
  KINDS,
  recipeNamed,
  type SoundEffectDevice,
  type SoundRecipe,
} from '../sound'
import { catalogueEntries } from './entries'
import { measuredEntry } from './find'
import { type MeasureOptions } from './measure'
import { packedPreset } from './packs'
import { type CatalogueEntry, type CatalogueKind } from './types'

/** One control of a device, in the words that the handles of a recipe are told in. */
export interface CatalogueControl {
  /** What a panel calls it. */
  readonly name: string
  /** What turning it does to the sound. */
  readonly says: string
  readonly least: number
  readonly most: number
  /** What it is when nothing is said of it. */
  readonly usual: number | string
  readonly unit?: string
  /** Its settings, for one that has names for them: any of these is written in place of a number. */
  readonly words?: readonly string[]
}

/** An instrument or an effect, as it comes or as one of its presets sets it. */
export interface DescribedDevice {
  readonly of: 'device'
  readonly entry: CatalogueEntry
  /** By what is written to set each. */
  readonly controls: Readonly<Record<string, CatalogueControl>>
  readonly presets: readonly CatalogueEntry[]
  /** What the drums of a kit are called in a pattern. */
  readonly drums?: readonly string[]
}

/** A preset of the bank or of a pack: an instrument as it is set, and what that goes through. */
export interface DescribedPreset {
  readonly of: 'preset'
  readonly entry: CatalogueEntry
  readonly instrument: SoundEffectDevice
  readonly effects: readonly SoundEffectDevice[]
  /** What writes notes of its own from those that are played. */
  readonly maker?: PatchMaker
  readonly drums?: readonly string[]
}

/** Effects in a row. */
export interface DescribedChain {
  readonly of: 'chain'
  readonly entry: CatalogueEntry
  readonly effects: readonly SoundEffectDevice[]
}

/** A sound effect to start from. */
export interface DescribedRecipe {
  readonly of: 'recipe'
  readonly entry: CatalogueEntry
  /** All of it, whoever asked's own to change and to send back. */
  readonly recipe: SoundRecipe
  /** What can be said of each kind of layer that is in it. */
  readonly kinds: Readonly<Partial<Record<KindName, Pick<Kind, 'about' | 'handles'>>>>
}

export type CatalogueDescription =
  DescribedDevice | DescribedPreset | DescribedChain | DescribedRecipe

export interface DescribeOptions extends MeasureOptions {
  /** Which is meant where several have one id. Without it, the sound before the effect and the effect before the recipe. */
  readonly kind?: CatalogueKind
}

const controlOf = (
  { name, min, max, unit, choices, description = name }: ParamSpec,
  value: number,
): CatalogueControl => ({
  ...{ name, says: description, least: min, most: max },
  usual: choices?.[value - min] ?? value,
  ...(unit !== '' && { unit }),
  ...(choices && { words: choices }),
})

const drumsOf = (instrument: string): { drums?: readonly string[] } => {
  const drums = kitDrums(instrument)
  return drums ? { drums: Object.keys(drums) } : {}
}

/** A device as a document has it. */
const asWritten = ({ deviceId, preset, params }: PatchDevice): SoundEffectDevice => ({
  device: deviceId,
  ...(preset !== undefined && { preset }),
  ...(params && { params }),
})

function ofDevice(entry: CatalogueEntry): DescribedDevice | undefined {
  const { id, preset } = entry
  const device = STOCK_DEVICES.describe(id)
  if (!device) return undefined
  const set = preset === undefined ? defaultPreset(device) : resolvePreset(device, preset)
  const values = presetParams(device, set)
  return {
    ...{ of: 'device', entry },
    controls: Object.fromEntries(
      Object.entries(device.params).map(([name, spec]) => [name, controlOf(spec, values[name])]),
    ),
    presets: catalogueEntries().filter((other) => other.id === id && other.preset !== undefined),
    ...drumsOf(id),
  }
}

const ofPreset = (entry: CatalogueEntry, preset: FactoryPreset): DescribedPreset => ({
  ...{ of: 'preset', entry },
  instrument: asWritten(preset.instrument),
  effects: preset.effects.map(asWritten),
  ...(preset.maker && { maker: preset.maker }),
  ...drumsOf(preset.instrument.deviceId),
})

function ofRecipe(entry: CatalogueEntry): DescribedRecipe | undefined {
  const starting = recipeNamed(entry.id)
  if (!starting) return undefined
  const recipe = structuredClone<SoundRecipe>(starting.recipe)
  const kinds = new Set(Object.values(recipe.layers).map(({ kind }) => kind))
  return {
    ...{ of: 'recipe', entry, recipe },
    kinds: Object.fromEntries(
      [...kinds].map((kind) => {
        const { about, handles } = KINDS[kind]
        return [kind, { about, handles }]
      }),
    ),
  }
}

/** One thing in full by its id, and by its preset where it is one of a device's. Nothing for what there is not. */
export async function describeEntry(
  id: string,
  preset?: string,
  { kind, ...options }: DescribeOptions = {},
): Promise<CatalogueDescription | undefined> {
  const called = catalogueEntries().filter(
    (each) => each.id === id && each.preset === preset && (kind ?? each.kind) === each.kind,
  )
  const entry = called.find((each) => each.kind === 'sound') ?? called.at(0)
  switch (entry?.kind) {
    case 'sound': {
      const ofBank = factoryPreset(id)
      return ofBank ? ofPreset(entry, ofBank) : ofDevice(entry)
    }
    case 'effect': {
      const chain = factoryChain(id)
      return chain ? { of: 'chain', entry, effects: chain.effects.map(asWritten) } : ofDevice(entry)
    }
    case 'recipe':
      return ofRecipe(entry)
    case undefined: {
      const isPacked = preset === undefined && (kind ?? 'sound') === 'sound'
      const packed = isPacked ? await packedPreset(id) : undefined
      return packed?.id === id ? ofPreset(await measuredEntry(packed, options), packed) : undefined
    }
  }
}
