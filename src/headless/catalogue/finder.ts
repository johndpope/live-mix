// Finds the sound of a part by ordinary words. Whoever writes a piece knows
// what it wants to hear and none of the names here, so "grand piano" is played
// by the nearest sound there is, and the piece is told which. What has little
// to do with any of them is refused: a part that was to be a slamming door and
// plays a pad is worse than one that does not play.

import { plainName } from '../names'
import { bankSound, type FoundSound, presetSound, type SoundFinder } from '../piece/sounds'
import { quoted } from '../say'
import { catalogueEntries, entryOfPreset } from './entries'
import { listingOf } from './listing'
import { packedFor, packedPreset } from './packs'
import { readRequest, type Wish } from './request'
import { searchCatalogue, type Unwanted } from './search'
import { isThing } from './sentence'
import { namesMeant } from './spelling'
import { type CatalogueEntry, type CatalogueHit } from './types'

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

/**
 * Why the id of an effect is no sound. Undefined for any other text, and where
 * something that sounds is called so as well. Words with no dash between them
 * are a wish, though an effect has that name.
 */
export function effectInstead(asked: string): string | undefined {
  const entries = catalogueEntries()
  const name = asked.trim().toLowerCase()
  const its = listingOf(entries)
    .calledBy(asked)
    .map((index) => entries[index])
  return its.some(({ id }) => id === name) && its.every(({ kind }) => kind === 'effect')
    ? `${name} is an effect and no sound: it goes into "effects"`
    : undefined
}

async function byWords(asked: string, unwanted?: Unwanted): Promise<FoundSound> {
  const query = { text: asked, kind: 'sound', limit: NEAREST } as const
  const packed = (await packedFor(query)).map(entryOfPreset)
  const bank = catalogueEntries()
  const entries = packed.length === 0 ? bank : [...bank, ...packed]
  const { hits } = searchCatalogue(entries, query, unwanted)
  const best = hits.at(0)
  const effect = effectInstead(asked)
  const its = best && effect === undefined && best.meets >= WELL ? best.entry : undefined
  const sound = its && (bankSound(its.id) ?? (await ofPack(its.id)))
  if (!sound) {
    return {
      wrong: effect ?? `there is no sound ${quoted(asked)} here`,
      near: hits.filter(({ meets }) => meets > 0).map(({ entry }) => written(entry)),
    }
  }
  const { preset } = its
  const said = choiceSaid(asked, its)
  return {
    ...{ sound, ...(preset !== undefined && { preset }) },
    ...(said !== undefined && { said }),
  }
}

/**
 * What there is to say of what some words led to. A preset is called just so now
 * and then, which is a name and no slip: then it is said how that is written with
 * its instrument, and nothing is left to say of what is written like that.
 */
function choiceSaid(asked: string, its: CatalogueEntry): string | undefined {
  const { id, preset } = its
  const isIt = (name: string): boolean => plainName(name) === plainName(asked)
  if (preset !== undefined && isIt(`${id} ${preset}`)) return undefined
  return preset !== undefined && isIt(preset)
    ? `${quoted(asked)} is a preset of ${id}, which was taken with it: write ${quoted(`${id}: ${preset}`)}`
    : `${quoted(asked)} is the name of no sound, and the nearest to it was taken: ${written(its)}`
}

/**
 * The name of something to play that comes with the package, as names are
 * compared, where a text is that but for a slip in it.
 */
export function misspelt(text: string, unwanted?: Unwanted): string | undefined {
  const entries = catalogueEntries()
  const listing = listingOf(entries)
  const isPlayed = (index: number): boolean =>
    entries[index].kind !== 'effect' && unwanted?.isOut(entries[index]) !== true
  const nearest = namesMeant(text, listing).find(({ name }) =>
    listing.calledBy(name).some(isPlayed),
  )
  return nearest?.isDoubted === false ? nearest.name : undefined
}

/**
 * The recipe that is nearest to some words. A crash is a car by itself and a cymbal in a piece, so
 * where they name both, `inMusic` takes the one that is struck. It does not where something else
 * is named beside it, as in a splash of water, or where they are the whole name of the other.
 */
export function nearestRecipe(
  text: string,
  inMusic: boolean,
  unwanted?: Unwanted,
): CatalogueHit | undefined {
  const entries = catalogueEntries()
  const nearest = (family?: 'drums') =>
    searchCatalogue(entries, { text, kind: 'recipe', family, limit: 1 }, unwanted).hits.at(0)
  const first = nearest()
  const drum = inMusic ? nearest('drums') : undefined
  if (!first || !drum || drum.score >= first.score) return drum ?? first
  const { wishes, asked } = readRequest(text, listingOf(entries), 'recipe')
  const isHow = ({ of, ways }: Wish): boolean => of === 'character' && !ways.some(isThing)
  // Whichever of them is the softer or the longer, a soft crash and a long one are crashes.
  const isAlone = wishes.every((wish) => asked.includes(wish) || isHow(wish))
  return isAlone && first.score < 1 && drum.meets >= first.meets ? drum : first
}

const ofPack = async (asked: string) => {
  const preset = await packedPreset(asked)
  return preset && presetSound(preset)
}

/**
 * A finder for pieces that takes plain words: an id or a name as the bank's
 * own finder does, then a preset of a pack by its id or its name, and then the
 * nearest to what the words say. What is `unwanted` is passed over by words
 * alone, since whoever names a sound wants that one.
 */
export const bankByWords = (unwanted?: Unwanted): SoundFinder => ({
  async find(asked) {
    const sound = bankSound(asked) ?? (await ofPack(asked))
    return sound ? { sound } : byWords(asked, unwanted)
  },
})
