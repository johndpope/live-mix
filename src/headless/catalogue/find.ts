// Finds in everything that ships with the package. What loads at once was
// measured when the package was made. What is in a pack is measured here, when
// it is first given back, and only then: there are 25,000 of them, and each
// takes a third of a second.

import { type FactoryPreset } from '../../dsp/factory'
import { catalogueEntries, entryOfPreset } from './entries'
import { asKept } from './facts'
import { type MeasureOptions, measurePreset } from './measure'
import { packedFor } from './packs'
import { searchCatalogue, type Unwanted } from './search'
import {
  type CatalogueEntry,
  type CatalogueFacts,
  type CatalogueFound,
  type CatalogueQuery,
} from './types'

const measured = new WeakMap<FactoryPreset, CatalogueFacts>()

/** A preset of a pack as the catalogue has the others, with its figures. */
export async function measuredEntry(
  preset: FactoryPreset,
  options: MeasureOptions,
): Promise<CatalogueEntry> {
  const entry = entryOfPreset(preset)
  const facts =
    measured.get(preset) ?? asKept('sound', await measurePreset(preset, entry.family, options))
  measured.set(preset, facts)
  return { ...entry, facts }
}

/**
 * Finds by ordinary words in everything that ships with the package. The packs
 * are opened for a word that the rest has not. What is `unwanted` is not found.
 */
export async function findInBank(
  query: CatalogueQuery,
  options: MeasureOptions = {},
  unwanted?: Unwanted,
): Promise<CatalogueFound> {
  const bank = catalogueEntries()
  const presets = new Map((await packedFor(query)).map((preset) => [entryOfPreset(preset), preset]))
  if (presets.size === 0) return searchCatalogue(bank, query, unwanted)
  // Not one of those is measured yet, so the best are found by the words alone.
  const byWords = { ...query, brightness: undefined, seconds: undefined }
  const { hits, unused } = searchCatalogue([...bank, ...presets.keys()], byWords, unwanted)
  const packed = hits.flatMap(({ entry }) => presets.get(entry) ?? [])
  const entries = await Promise.all(packed.map((preset) => measuredEntry(preset, options)))
  return { hits: searchCatalogue([...bank, ...entries], query, unwanted).hits, unused }
}
