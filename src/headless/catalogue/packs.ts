// What a request needs of the packs. They hold 25,000 presets beside the rest
// of the bank, take half a second to open, and whoever asks for a piano needs
// none of them. So they are opened for a word that nothing else has, and only
// what has that word is handed on.

import { type FactoryPreset, loadFactoryPacks } from '../../dsp/factory'
import { plainName } from '../names'
import { catalogueEntries } from './entries'
import { listingOf } from './listing'
import { readRequest } from './request'
import { conditionOf } from './search'
import { isPlayedFamily } from './sentence'
import { stemOf, stemsOf } from './stems'
import { type CatalogueQuery } from './types'

/** What nothing has that loads at once: the words of a request, and what else those could be called, as their stems. */
function lackingIn({ text = '', kind, family }: CatalogueQuery): string[][] {
  const entries = catalogueEntries()
  const listing = listingOf(entries)
  const holds = conditionOf({ kind, family })
  const isThere = (stems: readonly string[]): boolean =>
    [...listing.matches(stems).keys()].some((index) => holds(entries[index]))
  const wanted = readRequest(text, listing, kind).wishes.filter(({ against }) => !against)
  return wanted
    .flatMap(({ ways }) => ways)
    .flatMap(({ said, meant, stems, senses }) => {
      const called = [
        [...stems],
        ...senses.flatMap(({ same }) => same.map((each) => [...each.stems])),
      ]
      const isMet =
        called.some(isThere) || senses.some(({ any, figures }) => any || figures.length > 0)
      // A word that was set right is there, and the one that was written may be in a pack.
      return [...(meant === undefined ? [] : [stemsOf(said)]), ...(isMet ? [] : called)]
    })
}

/** Whether a text has a word in any of its forms. Only the words that begin like it are cut back, since there is much to read. */
function hasWord(stem: string): (text: string) => boolean {
  const likely = new RegExp(`\\b${stem.slice(0, 3)}[\\p{L}\\p{N}]*`, 'giu')
  return (text) => (text.match(likely) ?? []).some((word) => stemOf(word.toLowerCase()) === stem)
}

/** The presets of the packs that have what a request asks for and nothing else has. */
export async function packedFor(query: CatalogueQuery): Promise<readonly FactoryPreset[]> {
  const { kind = 'sound', family } = query
  const inPacks = kind === 'sound' && (family === undefined || isPlayedFamily(family))
  const lacking = inPacks ? lackingIn(query) : []
  if (lacking.length === 0) return []
  const has = lacking.map((stems) => stems.map(hasWord))
  return (await loadFactoryPacks()).filter(({ name, description }) => {
    const text = `${name} ${description}`
    return has.some((all) => all.every((is) => is(text)))
  })
}

let byName: ReadonlyMap<string, FactoryPreset> | undefined

/** The preset of a pack with this id or this name. */
export async function packedPreset(asked: string): Promise<FactoryPreset | undefined> {
  const presets = await loadFactoryPacks()
  byName ??= new Map(
    presets.flatMap((preset) => [
      [plainName(preset.name), preset],
      [plainName(preset.id), preset],
    ]),
  )
  return byName.get(plainName(asked))
}

/** The presets of the packs that an instrument plays. */
export const packedOf = async (device: string): Promise<readonly FactoryPreset[]> =>
  (await loadFactoryPacks()).filter(({ instrument }) => instrument.deviceId === device)
