// Finds what a part of a piece is to play, wherever it is: a sound of the
// person's library by its id or its name, a file by its place, something that
// was made before, a recipe of the bank. What has none of these names is read
// as a wish in plain words. What a person has comes before what ships with the
// engine, whose own names the piece knows by itself.

import { type PlanarAudio } from '../../core/render/encode'
import { isId } from '../../library/entry'
import { type HeardFile } from '../../library/hear-file'
import { readWords } from '../../library/names'
import { type SearchHit } from '../../library/search'
import { type LibraryEntry } from '../../library/types'
import { bankByWords, catalogueEntries, searchCatalogue } from '../catalogue'
import { plainKey, readKey } from '../music'
import { nearestNames } from '../names'
import { type FoundSound, type PartSound, shelfSound, type SoundFinder } from '../piece'
import { quoted } from '../say'
import { recipeNamed, type StartingRecipe } from '../sound'
import { heardOnce, heardSound, type HeardTakes, heardTakes, type KnownFacts } from './heard-sound'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { noSound } from './memory-works'
import { entryNamed, isFileName, isPlace } from './named'
import { type KeptWork, readWorkName } from './works'

/** What it looks in. */
export type FinderHost = Pick<ToolHost, 'workers' | 'works' | 'library' | 'openFile' | 'hearFile'>

/**
 * How well a sound of the library has to meet plain words. Over it lies what is
 * called so, or is of that kind and measures as they say. Under it is what is
 * only of the same kind: a trombone, where a horn was asked for.
 */
const OWN = 0.7
/** Under this, what the library has is not even of that kind, and is not told of. */
const LIKE = 0.4
/** How well a recipe has to be what they say. */
const WELL = 0.5
/** How many of the nearest are looked at, and told of. */
const NEAREST = 3
/** How much of the path of a file says what it is: its name and the folders right over it. */
const SAYS = 3
/** A sound that is struck again and again is another take each time, of so many. */
const TAKES = 4
const MOST_TAKES = 8

const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** A finder over all that a host has. */
export function soundFinder(host: FinderHost): SoundFinder {
  const { library } = host
  let known: Promise<void> | undefined
  return {
    async find(asked) {
      // The sounds of a piece are asked for side by side, and looked up in one state of the library.
      // Where that cannot be opened, all else is found without it, and a search of it says why.
      known ??= library?.refresh().catch(() => undefined) ?? Promise.resolve()
      await known
      return (
        (await byPlace(asked, host)) ??
        (await byWork(asked, host)) ??
        (await byRecipe(asked, host)) ??
        (library ? await byEntry(asked, library) : idAlone(asked)) ??
        (isFileName(asked) ? await ofFile(asked, host) : undefined) ??
        (await noVersion(asked, host)) ??
        (await byWords(asked, host))
      )
    },
  }
}

// --- The library -----------------------------------------------------------------------

async function byEntry(asked: string, library: ToolLibrary): Promise<FoundSound | undefined> {
  const named = await entryNamed(library, asked)
  if (!named || 'wrong' in named) return named
  // Signs do not count in a name, and "Tom 7" is no seventh version of "tom".
  const { version } = readWorkName(asked)
  if (version !== undefined && readWorkName(named.entry.name).version !== version) return undefined
  const found = await shelfSound(library, named.entry.id)
  return found && 'sound' in found && named.said !== undefined
    ? { ...found, said: named.said }
    : found
}

const idAlone = (asked: string): FoundSound | undefined =>
  isId(asked.trim())
    ? { wrong: `${asked.trim()} is the id of a sound in a library, and there is none here` }
    : undefined

// --- A file ------------------------------------------------------------------------------

const byPlace = async (asked: string, host: FinderHost): Promise<FoundSound | undefined> =>
  isPlace(asked) ? ofFile(asked, host) : undefined

async function ofFile(asked: string, host: FinderHost): Promise<FoundSound> {
  const { library, hearFile, openFile } = host
  const place = asked.trim()
  if (!hearFile || !openFile) {
    return { wrong: `${quoted(place)} is the place of a file, and no files are read here` }
  }
  let file: HeardFile
  try {
    file = await hearFile(place)
  } catch (error) {
    return { wrong: saidOf(error) }
  }
  // One that the library has as well is known by more than its own name, and found wherever it goes.
  const own = library && (await shelfSound(library, file.id))
  if (own && 'sound' in own) {
    return { sound: own.sound, said: `${quoted(place)} is in the library, as ${own.sound.id}` }
  }
  const path = place.split(/[\\/]/).slice(-SAYS).join('/')
  const read = async (): Promise<readonly PlanarAudio[]> => [await openFile(place)]
  return { sound: await heardSound(heardOnce(file), { id: place, path }, read) }
}

// --- What was made ------------------------------------------------------------------------

async function byWork(asked: string, host: FinderHost): Promise<FoundSound | undefined> {
  const { works, workers } = host
  const { version, variation } = readWorkName(asked, 'sound')
  const found = await works.open(asked)
  if ('wrong' in found) return undefined
  // A piece is often called after what is in it: "Rain" has rain, and that is not the piece.
  if (version === undefined && ('draft' in found || found.work.kind !== 'sound')) return undefined
  if ('draft' in found) return { wrong: noSound(readWorkName(asked, found.draft.kind).name) }
  const { work } = found
  const id = variation === undefined ? work.name : `${work.name}-${variation}`
  const read = (): Promise<readonly PlanarAudio[]> => works.audio(id)
  let heard: HeardTakes
  try {
    heard = await heardTakes(await read(), workers)
  } catch (error) {
    return { wrong: saidOf(error) }
  }
  const { title, report } = work
  const known = { id, path: title, facts: factsOf(work, heard.seconds) }
  const credit = report.credits?.join('; ')
  const sound = await heardSound(heard, { ...known, credit }, read)
  return { sound, ...(version === undefined && { said: `${quoted(asked)} is ${id}` }) }
}

/** Why there is nothing under the name of a version. A sound can have a name that ends like one, so it is said last. */
async function noVersion(
  asked: string,
  { works, library }: FinderHost,
): Promise<FoundSound | undefined> {
  const { name, version } = readWorkName(asked)
  const found = version === undefined ? undefined : await works.open(asked)
  if (!found || !('wrong' in found)) return undefined
  const own = library ? await nearestOwn(asked, library) : []
  // Where nothing is like the name, it is told of all that was made.
  const near = [...nearestNames(name, found.near), ...own.map(({ entry }) => written(entry))]
  return { wrong: found.wrong, near }
}

/** What is known for sure of something that was made here. */
function factsOf({ document, report: { piece } }: KeptWork, seconds: number): KnownFacts {
  if (!piece) return document.loop === true ? GOES_ON : { loop: false }
  const key = piece.key === null ? undefined : readKey(piece.key)
  const [from, to] = piece.tempo
  return {
    loop: piece.loop,
    ...(key && { key: plainKey(key) }),
    ...(piece.loop && from === to && { tempo: from, beats: Math.round((seconds * from) / 60) }),
  }
}

/** A sound effect that loops goes on as rain does. It has no beat. */
const GOES_ON: KnownFacts = { loop: true, family: 'ambience' }

// --- A recipe that ships ---------------------------------------------------------------------

/** What was heard in the recipes that were asked for. They never change, and take a while to make. */
const heardRecipes = new Map<string, Promise<HeardTakes>>()

async function byRecipe(asked: string, { workers }: FinderHost): Promise<FoundSound | undefined> {
  const starting = recipeNamed(asked.trim())
  return starting && { sound: await ofRecipe(starting, workers) }
}

async function ofRecipe(
  { id, recipe }: StartingRecipe,
  workers: FinderHost['workers'],
): Promise<PartSound> {
  const goesOn = recipe.loop === true
  const count = goesOn ? 1 : Math.min(MOST_TAKES, Math.max(TAKES, recipe.variations ?? 1))
  const render = (): Promise<readonly PlanarAudio[]> =>
    Promise.all(
      Array.from({ length: count }, (_, variation) => workers.run('sound', { recipe, variation })),
    )
  let made: readonly PlanarAudio[] | undefined
  const hear = async (): Promise<HeardTakes> => {
    made = await render()
    return heardTakes(made, workers)
  }
  const heard = heardRecipes.get(id) ?? hear()
  heardRecipes.set(id, heard)
  try {
    return await heardSound(
      await heard,
      { id, path: recipe.title, facts: goesOn ? GOES_ON : { loop: false } },
      () => (made ? Promise.resolve(made) : render()),
    )
  } catch (error) {
    heardRecipes.delete(id)
    throw error
  }
}

// --- Plain words --------------------------------------------------------------------------------

async function byWords(
  asked: string,
  { library, workers, works }: FinderHost,
): Promise<FoundSound> {
  const near = library ? await nearestOwn(asked, library) : []
  for (const { entry, score } of near) {
    const found = library && score >= OWN ? await shelfSound(library, entry.id) : undefined
    if (found && 'sound' in found) {
      return {
        sound: found.sound,
        said: `${quoted(asked)} is the name of no sound, and the nearest to it in the library was taken: ${written(entry)}`,
      }
    }
  }
  const query = { text: asked, limit: 1 } as const
  const entries = catalogueEntries()
  const [recipe] = searchCatalogue(entries, { ...query, kind: 'recipe' }).hits
  const [sound] = searchCatalogue(entries, { ...query, kind: 'sound' }).hits
  const starting = recipeNamed(recipe.entry.id)
  if (starting && recipe.meets >= WELL && recipe.meets > sound.meets) {
    return {
      sound: await ofRecipe(starting, workers),
      said: `${quoted(asked)} is the name of no sound, and the nearest to it was taken: ${starting.id}`,
    }
  }
  const found = await bankByWords().find(asked)
  if ('sound' in found) return found
  const made = await works.open(asked)
  // Where nothing is like the name, it is told of all that was made.
  const own = 'wrong' in made ? nearestNames(asked, made.near) : []
  const kept = near.map(({ entry }) => written(entry))
  return { ...found, near: [...own, ...kept, ...(found.near ?? [])] }
}

const written = ({ id, name }: LibraryEntry): string => `${id} (${quoted(name)})`

/** The sounds of a library that are nearest to some words, where they say what kind of sound it is. */
async function nearestOwn(asked: string, library: ToolLibrary): Promise<readonly SearchHit[]> {
  const { families, loop } = readWords(asked)
  if (families.length === 0) return []
  const { hits } = await library.search({
    ...{ text: asked, limit: NEAREST },
    // What goes round plays by itself, so it is taken where it was asked for.
    ...(loop !== true && families[0].family !== 'beat' && { loop: false }),
  })
  return hits.filter(({ score }) => score >= LIKE)
}
