// The names of all that comes with the package: what each thing is written as,
// and what else it is called.

import { hasPreset } from '../../core/devices/presets'
import { catalogueEntries, type CatalogueEntry } from '../catalogue'
import { plainName } from '../names'
import { STOCK_DEVICES } from '../piece/sounds'

export interface BankNames {
  /** By what each is written as, and by what an instrument is called, as a piece takes it. */
  readonly written: ReadonlyMap<string, readonly CatalogueEntry[]>
  /** By what else each is called: the title of a recipe, and a preset without its device. */
  readonly called: ReadonlyMap<string, readonly CatalogueEntry[]>
  /** By all of these names as they are spelled. */
  readonly spelled: ReadonlyMap<string, readonly CatalogueEntry[]>
}

/** What stands between a device and its preset where an answer tells of the two. */
export const BETWEEN = /\s(?:with the )?preset\s/i

/** A device with its preset as a person writes it: `felt-piano: Felt`. */
export const writtenOf = ({ id, preset }: Pick<CatalogueEntry, 'id' | 'preset'>): string =>
  preset === undefined ? id : `${id}: ${preset}`

/** Whether a preset is one of its device by its name. The others have an id of their own. */
export function isByName(device: string, preset: string): boolean {
  const its = STOCK_DEVICES.describe(device)
  return its !== undefined && hasPreset(its, preset)
}

let all: BankNames | undefined

/** The names of everything that comes with the package. They never change, and are gathered once. */
export const bankNames = (): BankNames => (all ??= gathered())

function gathered(): BankNames {
  const written = new Map<string, CatalogueEntry[]>()
  const called = new Map<string, CatalogueEntry[]>()
  const spelled = new Map<string, CatalogueEntry[]>()
  const add = (names: typeof written, name: string, entry: CatalogueEntry): void => {
    const before = names.get(plainName(name)) ?? []
    if (!before.includes(entry)) names.set(plainName(name), [...before, entry])
    spelled.set(name, [...(spelled.get(name) ?? []), entry])
  }
  // What is written for one thing can be what another is called. Then the first is meant.
  for (const entry of catalogueEntries()) add(written, writtenOf(entry), entry)
  for (const entry of catalogueEntries()) {
    const { kind, name, preset } = entry
    add(kind === 'sound' || preset !== undefined ? written : called, name, entry)
    if (preset !== undefined) add(called, preset, entry)
  }
  return { written, called, spelled }
}
