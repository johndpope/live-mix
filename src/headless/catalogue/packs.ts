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

/** How a word begins in most of its forms. */
const beginsOf = (word: string): string => word.slice(0, 3)

/**
 * Which of some words a text has, in any of their forms. A text is gone over
 * once for all of them, and only what begins like one is cut back, since there
 * is much to read.
 */
function wordsIn(stems: ReadonlySet<string>): (text: string) => ReadonlySet<string> {
  const begins = [...new Set([...stems].map(beginsOf))]
  // One can begin inside another: "no vibrato" is looked for as it stands, and "vibrato" as well.
  const likely = new RegExp(`\\b(?=((?:${begins.join('|')})[\\p{L}\\p{N}]*))`, 'giu')
  const known = new Map<string, string | undefined>()
  const stemIn = (word: string): string | undefined => {
    if (!known.has(word)) {
      const stem = stemOf(word)
      known.set(word, stems.has(stem) && word.startsWith(beginsOf(stem)) ? stem : undefined)
    }
    return known.get(word)
  }
  return (text) =>
    new Set([...text.matchAll(likely)].flatMap(([, word]) => stemIn(word.toLowerCase()) ?? []))
}

/** The presets of the packs that have what a request asks for and nothing else has. */
export async function packedFor(query: CatalogueQuery): Promise<readonly FactoryPreset[]> {
  const { kind = 'sound', family } = query
  const inPacks = kind === 'sound' && (family === undefined || isPlayedFamily(family))
  const lacking = inPacks ? lackingIn(query) : []
  if (lacking.length === 0) return []
  const wordsOf = wordsIn(new Set(lacking.flat()))
  return (await loadFactoryPacks()).filter(({ name, description }) => {
    const has = wordsOf(`${name} ${description}`)
    return has.size > 0 && lacking.some((stems) => stems.every((stem) => has.has(stem)))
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
