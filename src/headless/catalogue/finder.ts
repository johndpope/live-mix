// Finds the sound of a part by ordinary words. Whoever writes a piece knows
// what it wants to hear and none of the names here, so "grand piano" is played
// by the nearest sound there is, and the piece is told which. What has little
// to do with any of them is refused: a part that was to be a slamming door and
// plays a pad is worse than one that does not play.

import { bankSound, type FoundSound, presetSound, type SoundFinder } from '../piece/sounds'
import { quoted } from '../say'
import { catalogueEntries, entryOfPreset } from './entries'
import { packedFor, packedPreset } from './packs'
import { searchCatalogue } from './search'
import { type CatalogueEntry } from './types'

/**
 * How well a sound has to be what was asked for. Over it lie what is called so
 * and what is nearest to a thing that the bank has not, and under it what is
 * only of the same family, or only has the word in its name.
 */
const WELL = 0.5
/** How many are named beside a refusal. */
const NEAREST = 3

/** What is written to have it. */
const written = ({ id, preset }: CatalogueEntry): string =>
  preset === undefined ? id : `${id} with the preset ${quoted(preset)}`

async function byWords(asked: string): Promise<FoundSound> {
  const query = { text: asked, kind: 'sound', limit: NEAREST } as const
  const packed = (await packedFor(query)).map(entryOfPreset)
  const bank = catalogueEntries()
  const { hits } = searchCatalogue(packed.length === 0 ? bank : [...bank, ...packed], query)
  const [best] = hits
  const { id, preset } = best.entry
  const sound = best.meets < WELL ? undefined : (bankSound(id) ?? (await ofPack(id)))
  if (!sound) {
    return {
      wrong: `nothing that a part can play is ${quoted(asked)}`,
      near: hits.filter(({ meets }) => meets > 0).map(({ entry }) => written(entry)),
    }
  }
  return {
    ...{ sound, ...(preset !== undefined && { preset }) },
    said: `${quoted(asked)} is the name of no sound, and the nearest to it was taken: ${written(best.entry)}`,
  }
}

const ofPack = async (asked: string) => {
  const preset = await packedPreset(asked)
  return preset && presetSound(preset)
}

/**
 * A finder for pieces that takes plain words: an id or a name as the bank's
 * own finder does, then a preset of a pack by its id or its name, and then the
 * nearest to what the words say.
 */
export const bankByWords = (): SoundFinder => ({
  async find(asked) {
    const sound = bankSound(asked) ?? (await ofPack(asked))
    return sound ? { sound } : byWords(asked)
  },
})
