// What a text names in all that comes with the package. A list of sounds has
// `felt-piano with the preset "Felt"`, a person says "Felt Piano: Felt", and
// both are the same one. So whatever an answer calls a sound by can be sent
// back as it stands.

import { defaultPreset, listPresets, presetParams } from '../../core/devices/presets'
import { isId } from '../../library/entry'
import { type CatalogueEntry, type CatalogueKind } from '../catalogue'
import { namedPreset } from '../devices'
import { FieldReader } from '../fields'
import { plainName } from '../names'
import { STOCK_DEVICES } from '../piece/sounds'
import { bankNames, BETWEEN } from './describe-sounds'
import { type Nowhere } from './memory-works'
import { readWorkName } from './works'

/** What a list begins a line with: what something is asked for by, and what it is called in quotes. */
const LISTED = /^(\S+)\s+"(?:[^"\\]|\\.)*"$/

/** What can be heard comes before what others go through, where both have a name. */
const HEARD_FIRST: Readonly<Record<CatalogueKind, number>> = { sound: 0, recipe: 1, effect: 2 }

let all: ReturnType<typeof bankNames> | undefined

/** The names of everything that comes with the package, which never change. */
const names = (): ReturnType<typeof bankNames> => (all ??= bankNames())

/**
 * All that has a name in what comes with the package but for its packs, what is
 * meant by it first: its id, what it is called, or a device with its preset. A
 * preset by itself is not told, since many devices have one of that name.
 */
export function bankNamed(asked: string): readonly CatalogueEntry[] {
  const name = plainName(asked.replace(BETWEEN, ' '))
  const { written, called } = names()
  const titled = (called.get(name) ?? []).filter(({ preset }) => preset === undefined)
  // One that is played by an instrument can be called what a preset of that is called after its name.
  const saysPreset = withPreset(asked) !== undefined
  const rank = ({ kind, preset }: CatalogueEntry): number =>
    2 * HEARD_FIRST[kind] + (saysPreset === (preset !== undefined) ? 0 : 1)
  const its = [...(written.get(name) ?? []), ...titled].sort((a, b) => rank(a) - rank(b))
  return its.length > 0 ? its : playedBy(asked)
}

/** The devices that have a preset of this name. */
export const presetsCalled = (asked: string): readonly CatalogueEntry[] =>
  (names().called.get(plainName(asked)) ?? []).filter(({ preset }) => preset !== undefined)

/** A device, and what is written after it as one of its presets. */
interface WithPreset {
  readonly device: string
  readonly preset: string
}

function withPreset(asked: string): WithPreset | undefined {
  const [device, preset, ...others] = asked.split(BETWEEN.test(asked) ? BETWEEN : ':')
  if (preset === undefined || others.length > 0) return undefined
  return { device: device.trim(), preset: preset.trim().replace(/^"(.*)"$/, '$1') }
}

/** The presets of the bank that are written as one of the instrument that plays them. A piece takes them like that too. */
function playedBy(asked: string): readonly CatalogueEntry[] {
  const { device, preset } = withPreset(asked) ?? {}
  if (device === undefined || preset === undefined) return []
  const id = STOCK_DEVICES.ids.find((each) => plainName(each) === plainName(device))
  const its = names().written.get(plainName(preset)) ?? []
  return its.filter(({ instrument }) => id !== undefined && instrument === id)
}

/** Why a text leads nowhere that names a device with a preset it has not. Undefined for any other text. */
export function lacksPreset(asked: string): Nowhere | undefined {
  const { device, preset } = withPreset(asked) ?? {}
  if (device === undefined || preset === undefined) return undefined
  const [its] = bankNamed(device).filter((each) => (each.preset ?? each.instrument) === undefined)
  const known = its && STOCK_DEVICES.describe(its.id)
  if (!known) return undefined
  const reader = new FieldReader()
  namedPreset(known, preset, '', reader)
  const [issue] = reader.issues
  return issue && { wrong: `${issue.message}.`, near: issue.near ?? [] }
}

/**
 * The preset that an instrument comes with. It plays the same samples with that
 * as with none, so the two are one sound. Undefined for one that begins from
 * settings no preset has, and for all that has no presets.
 */
export function asItComes(id: string): string | undefined {
  const device = STOCK_DEVICES.describe(id)
  if (!device) return undefined
  const plain = Object.entries(defaultPreset(device).params)
  const its = listPresets(device).find((preset) => {
    const params = presetParams(device, preset)
    return plain.every(([name, value]) => params[name] === value)
  })
  return its?.name
}

/** A sound as it is asked for, where a line of a list was sent with what the sound is called after it. */
export function withoutItsName(asked: string): string {
  const text = asked.trim()
  const first = LISTED.exec(text)?.[1]
  if (first === undefined) return text
  const isKnown =
    isId(first) ||
    readWorkName(first).version !== undefined ||
    bankNamed(first).some(({ id, preset }) => id === first && preset === undefined)
  return isKnown ? first : text
}
