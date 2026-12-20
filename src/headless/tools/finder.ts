// Finds what a part of a piece is to play, wherever it is: a sound of the
// person's library by its id or its name, a file by its place, something that
// was made before, a recipe of the bank, an instrument with one of its presets.
// What has none of these names is read as a wish in plain words. What a person
// has comes before what ships with the engine, whose own names the piece knows
// by itself. What they said no to is played where it is named, and passed over
// where words would lead to it.

import { type PlanarAudio } from '../../core/render/encode'
import { isId } from '../../library/entry'
import { type HeardFile } from '../../library/hear-file'
import { readWords, wordsOf } from '../../library/names'
import { type SearchHit } from '../../library/search'
import { canBeThing, saysWhat } from '../../library/search-words'
import { type LibraryEntry } from '../../library/types'
import { bankByWords, type CatalogueEntry, catalogueEntries, searchCatalogue } from '../catalogue'
import { effectInstead, misspelt, nearestRecipe } from '../catalogue/finder'
import { packedPreset } from '../catalogue/packs'
import { type Unwanted } from '../catalogue/search'
import { stemOf, stemsOf } from '../catalogue/stems'
import { nearestNamed, nearestNames, plainName } from '../names'
import {
  type AskingPart,
  type FoundSound,
  type PartSound,
  presetSound,
  shelfSound,
  type SoundFinder,
} from '../piece'
import { bankSound } from '../piece/sounds'
import { idAndName, messageOf, quoted } from '../say'
import { recipeNamed, RECIPES, type StartingRecipe, strokesOf } from '../sound'
import { writtenOf } from './bank-names'
import { heardOnce, heardRecipe, heardSound, type HeardTakes, heardTakes } from './heard-sound'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { WELL } from './look'
import { byWork, playedNear } from './made-played'
import { entryNamed, isFileName, isPlace } from './named'
import { drumOfOwn, newestOf, readAs } from './own-played'
import { type Rejected } from './rejected'
import { namesLeft, rejectedIn } from './rejections-kept'
import { bankName } from './say-bank'
import { saidOfRejected } from './say-rejected'
import { isKind, type Played, presetNamed, withoutItsName } from './sound-names'
import { setBack } from './spread'
import { blindReelIn, whyUnmeasured } from './unmeasured'
import { readWorkName } from './works'

/** What it looks in. */
export type FinderHost = Pick<
  ToolHost,
  'workers' | 'works' | 'library' | 'openFile' | 'hearFile' | 'records'
>

/**
 * How well a sound of the library has to meet plain words. Over it lies what is
 * called so, or is of that kind and measures as they say. Under it is what is
 * only of the same kind: a trombone, where a horn was asked for.
 */
const OWN = 0.7
/** Under this, what the library has is not even of that kind, and is not told of. */
const LIKE = 0.4
/** How many of the nearest are looked at, and told of. */
const NEAREST = 3
/** How much of the path of a file says what it is: its name and the folders right over it. */
const SAYS = 3
/** A sound that is struck again and again is another take each time, of so many. */
const TAKES = 4
const MOST_TAKES = 8

export interface FinderOptions {
  /**
   * A name that is nobody's leads nowhere: "lab-hooves", which was made in
   * another folder, says of no sound what it is. Without this the nearest to
   * its words is taken where it has each of them, or where each of them says
   * something of a sound, as in "warm-pad": that is how a wish is written too.
   */
  readonly namesAreNames?: boolean
}

/** Written as names are and as no wish is: letters and digits with a dash, a dot or an underscore between them. */
const AS_NAME = /^[\p{L}\p{M}\p{N}]+(?:[-_.][\p{L}\p{M}\p{N}]+)+$/u

/** A finder over all that a host has. */
export function soundFinder(host: FinderHost, options: FinderOptions = {}): SoundFinder {
  const { library } = host
  let known: Promise<Rejected> | undefined
  return {
    async find(text, part) {
      // The sounds of a piece are asked for side by side, and looked up in one state of the library,
      // which is asked what is new in it for what was rejected there. Where it cannot be opened, all
      // else is found without it, and a search of it says why.
      known ??= rejectedIn(host)
      const rejected = await known
      const asked = await withoutItsName(text)
      return (
        (await byPlace(asked, host)) ??
        (await byWork(asked, host)) ??
        (await byRecipe(asked, host)) ??
        (library ? await byEntry(asked, library, host, rejected) : idAlone(asked)) ??
        (library ? await drumOfOwn(asked, library, host.workers) : undefined) ??
        (isFileName(asked) ? await ofFile(asked, host) : undefined) ??
        (await byPack(asked)) ??
        (await byPreset(asked)) ??
        (await noVersion(asked, host, rejected)) ??
        (await byWords(asked, host, rejected, { ...options, inMusic: isMusic(part) }))
      )
    },
  }
}

// --- The library -----------------------------------------------------------------------

async function byEntry(
  asked: string,
  library: ToolLibrary,
  { workers }: FinderHost,
  rejected: Rejected,
): Promise<FoundSound | undefined> {
  const isOut = (entry: LibraryEntry): boolean => rejected.by(entry) !== undefined
  // Each begins with its id, and has what it is called after it.
  const isLeft = (near: string): boolean => rejected.by({ id: near.split(' ')[0] }) === undefined
  const named = await entryNamed(library, asked, isOut)
  if (!named) return undefined
  if ('wrong' in named) return { ...named, near: newestOf(asked, library, isOut) }
  const { entry } = named
  // Signs do not count in a name, and "Tom 7" is no seventh version of "tom".
  const { version } = readWorkName(asked)
  const its = library.instruments?.byId(entry.id) ?? readWorkName(entry.name)
  if (version !== undefined && its.version !== version) return undefined
  if (isOut(entry) && isKind(asked)) return undefined
  const found = await shelfSound(library, entry.id, workers)
  if (found && 'wrong' in found) return { ...found, near: found.near?.filter(isLeft) }
  const said = named.said ?? readAs(asked, entry, library)
  return found && said !== undefined ? { ...found, said } : found
}

const idAlone = (asked: string): FoundSound | undefined =>
  isId(asked.trim())
    ? { wrong: `${asked.trim()} is the id of a sound in a library, and there is none here` }
    : undefined

// --- A file ------------------------------------------------------------------------------

const byPlace = async (asked: string, host: FinderHost): Promise<FoundSound | undefined> =>
  isPlace(asked) ? ofFile(asked, host) : undefined

async function ofFile(asked: string, host: FinderHost): Promise<FoundSound> {
  const { library, workers, hearFile, openFile } = host
  const place = asked.trim()
  if (!hearFile || !openFile) {
    return { wrong: `${quoted(place)} is the place of a file, and no files are read here` }
  }
  const wrong = whyUnmeasured(await blindReelIn(place, host))
  if (wrong !== undefined) return { wrong }
  let file: HeardFile
  try {
    file = await hearFile(place)
  } catch (error) {
    return { wrong: messageOf(error) }
  }
  // One that the library has as well is known by more than its own name, and found wherever it goes.
  const own = library && (await shelfSound(library, file.id, workers))
  if (own && 'sound' in own) {
    return { sound: own.sound, said: `${quoted(place)} is in the library, as ${own.sound.id}` }
  }
  const path = place.split(/[\\/]/).slice(-SAYS).join('/')
  const read = async (): Promise<readonly PlanarAudio[]> => [await openFile(place)]
  const sound = await heardSound(heardOnce(file), { id: place, path }, read)
  return { sound, content: file.id }
}

// --- What was made ------------------------------------------------------------------------

/** Why there is nothing under the name of a version. A sound can have a name that ends like one, so it is said last. */
async function noVersion(
  asked: string,
  { works, library }: FinderHost,
  rejected: Rejected,
): Promise<FoundSound | undefined> {
  const { name, version } = readWorkName(asked)
  const found = version === undefined ? undefined : await works.open(asked)
  if (!found || !('wrong' in found)) return undefined
  const own = library ? await nearestOwn(asked, library, mostOf(rejected)) : []
  const left = leftOf(own, rejected).map(({ entry }) => written(entry))
  const near = nearestNames(name, await playedNear(name, found.near, works))
  const made = await namesLeft(near, works, rejected)
  return { wrong: found.wrong, near: [...made, ...left] }
}

// --- A recipe that ships ---------------------------------------------------------------------

/** What was heard in the recipes that were asked for. They never change, and take a while to make. */
const heardRecipes = new Map<string, Promise<HeardTakes>>()

async function byRecipe(asked: string, { workers }: FinderHost): Promise<FoundSound | undefined> {
  const starting = recipeNamed(asked.trim())
  return starting && { sound: await ofRecipe(starting, workers) }
}

async function ofRecipe(
  starting: StartingRecipe,
  workers: FinderHost['workers'],
): Promise<PartSound> {
  const { id, recipe } = starting
  const goesOn = recipe.loop === true
  const count = goesOn ? 1 : Math.min(MOST_TAKES, Math.max(TAKES, recipe.variations ?? 1))
  // What rings on is struck as its recipe says, softly and fully. No two of those are one variation, or
  // the soft stroke would be the full one over again, and only quieter.
  const strokes = strokesOf(recipe)
  const ways = strokes.length > 0 ? strokes.map((stroke) => stroke.recipe) : [recipe]
  const [, ...later] = ways.flatMap((way, n) =>
    Array.from({ length: count }, (_, take) => ({ recipe: way, variation: n * count + take })),
  )
  const render = async (): Promise<readonly PlanarAudio[]> => {
    // Every later one is as loud as the first, which is made once for all of them.
    const first = await workers.run('sound', { recipe })
    const made = later.map((each) => workers.run('sound', { ...each, first }))
    return [first, ...(await Promise.all(made))]
  }
  const struck =
    strokes.length === 0
      ? undefined
      : strokes.flatMap(({ strength }) => Array<number>(count).fill(strength))
  let made: readonly PlanarAudio[] | undefined
  const hear = async (): Promise<HeardTakes> => {
    made = await render()
    return heardTakes(made, workers)
  }
  const heard = heardRecipes.get(id) ?? hear()
  heardRecipes.set(id, heard)
  try {
    return await heardRecipe(
      await heard,
      starting,
      () => (made ? Promise.resolve(made) : render()),
      struck,
    )
  } catch (error) {
    heardRecipes.delete(id)
    throw error
  }
}

// --- A pack --------------------------------------------------------------------------------------

/** A preset of a pack by its id, which as words can be nearer to something else. */
async function byPack(asked: string): Promise<FoundSound | undefined> {
  // The packs take a while to open, and nothing else than an id is written like this.
  const packed = /^\w+(?:-\w+)+$/.test(asked) ? await packedPreset(asked) : undefined
  return packed?.id === asked ? { sound: presetSound(packed) } : undefined
}

// --- An instrument with its preset ----------------------------------------------------------------

/** An instrument with one of its presets. That is a name, though as words it can be nearer to something else. */
async function byPreset(asked: string): Promise<FoundSound | undefined> {
  const named = presetNamed(asked)
  if (!named) return undefined
  // A preset of a pack can be called so as well, and that is what is played then.
  const packed = await packedPreset(asked)
  if (packed) return { sound: presetSound(packed) }
  const sound = bankSound(named.id)
  return sound && { sound, preset: named.preset }
}

// --- Plain words --------------------------------------------------------------------------------

/** What some words lead to, by what it is asked for. */
interface Led extends Played {
  /** What there is to say of it. Nothing where the words are its name. */
  readonly said?: string
  /** What plays it. A sound effect is made once it is taken. */
  readonly sound: () => PartSound | Promise<PartSound>
}

/** Why some words lead nowhere, with what is near. */
type Refused = Extract<FoundSound, { readonly wrong: string }>

/** What is written to have it, with what it is called where its id does not tell. */
const written = ({ id, name, preset }: Played): string =>
  isId(id) ? idAndName({ id, name }) : bankName({ id, preset })

/** Whether words are to be read as a musician means them. What lies far behind a piece is as often water. */
const isMusic = (part: AskingPart | undefined): boolean =>
  part !== undefined && part.role !== 'texture'

/** How words are read. */
interface Reading extends FinderOptions {
  /** As a musician means them. */
  readonly inMusic: boolean
}

async function byWords(
  asked: string,
  host: FinderHost,
  rejected: Rejected,
  { namesAreNames = false, inMusic }: Reading,
): Promise<FoundSound> {
  const { library, works } = host
  const unwanted = butNamed(asked, rejected.ofBank)
  const all = library ? await nearestOwn(asked, library, mostOf(rejected)) : []
  // A slip in a name of what comes with the package leads to that, whatever a person has that is
  // like it, but not where they have something with every word as it stands.
  const meant = misspelt(asked, unwanted)
  const hits = meant === undefined ? all : all.filter(({ entry }) => hasAll(entry, asked))
  const near = leftOf(hits, rejected)
  const isName = AS_NAME.test(asked.trim()) && (namesAreNames || meant === undefined)
  // What has each of its words can be what a name means, and so can what is nearest to a wish.
  const isMeant = (led: Led | Refused): boolean =>
    !namesAreNames && 'id' in led && (saysAll(asked) || hasEach(led, asked, library))
  // The id of an effect is no wish. What its word would find is still told of.
  const effect = effectInstead(asked)
  const leads = (led: Led | Refused): Led | Refused => {
    if (effect) return { wrong: effect, near: 'wrong' in led ? led.near : [written(led)] }
    return isName && !isMeant(led) ? ofThatName(asked, led) : led
  }
  const bank = (its?: Unwanted): Promise<Led | Refused> => inBank(asked, host, inMusic, meant, its)
  const led = leads((await firstOf(near, asked, host)) ?? (await bank(unwanted)))
  // What they would lead to if nothing was rejected.
  const first = async (): Promise<Led | Refused | undefined> => {
    const its = (await firstOf(hits, asked, host)) ?? (rejected.ofBank ? await bank() : undefined)
    return its && leads(its)
  }
  const passed = rejected.isAny ? await passedOver(asked, first, led, host, rejected) : undefined
  if ('wrong' in led) {
    const made = await works.open(asked)
    // One that is spelled wrong can be the name of a recipe as well, and its words can be nearest to
    // something else.
    const names = [
      ...('wrong' in made ? await playedNear(asked, made.near, works) : []),
      ...(namesAreNames ? RECIPES.map(({ id }) => id) : []),
    ]
    const own = await namesLeft(nearestNames(asked, names), works, rejected)
    const theirs = library ? await spelledLike(asked, library, rejected) : []
    const kept = near.map(({ entry }) => written(entry))
    return {
      wrong: passed === undefined ? led.wrong : `${passed}. Beside it, ${led.wrong}`,
      near: [...new Set([...own, ...theirs, ...kept, ...(led.near ?? [])])],
    }
  }
  const { preset } = led
  const said =
    passed === undefined ? led.said : `${passed}. The next nearest was taken: ${written(led)}`
  return {
    sound: await led.sound(),
    ...(preset !== undefined && { preset }),
    ...(said !== undefined && { said }),
  }
}

/** The sounds of a library that are spelled most like a name which is that of none, as they are written. */
export async function spelledLike(
  asked: string,
  library: ToolLibrary,
  rejected: Rejected,
): Promise<readonly string[]> {
  const { hits } = await library.search({ type: 'sound', limit: Infinity })
  const there = hits.flatMap(({ entry, away }) => (away || rejected.by(entry) ? [] : [entry]))
  return nearestNamed(asked, there).slice(0, 3).map(idAndName)
}

/** Whether every word of a text is in one of these. */
function areIn(texts: readonly string[], asked: string): boolean {
  const own = stemsOf(texts.join(' '))
  return stemsOf(asked).every((stem) => own.includes(stem))
}

/** The same of what a sound is called, or of where it lies. */
const hasAll = ({ name, places }: LibraryEntry, asked: string): boolean =>
  areIn([name, ...places.map(({ path }) => path)], asked)

/** The same of what some words lead to, in the library or in the package. */
function hasEach(
  { id, name, preset = '' }: Played,
  asked: string,
  library: ToolLibrary | undefined,
): boolean {
  const entry = library?.get(id)
  return entry ? hasAll(entry, asked) : areIn([id, name, preset], asked)
}

/**
 * Whether each word of a name says something of a sound, by itself or with the one beside it, as
 * in "warm-pad" and "hand-drum". In "own-kick-c2" one of them does.
 */
function saysAll(asked: string): boolean {
  const kinds = new Set(readWords(asked).families.flatMap(({ word }) => wordsOf(word)))
  return wordsOf(asked).every((word) => kinds.has(word) || saysWhat(word))
}

/** What a name leads to as words, where that is called so but for its signs, and else why it leads nowhere. */
function ofThatName(asked: string, led: Led | Refused): Led | Refused {
  const isIt = (name: string): boolean => plainName(name) === plainName(asked)
  if ('wrong' in led || led.said === undefined || isIt(led.id) || isIt(led.name)) return led
  const words = asked.trim().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
  return {
    wrong: `there is no sound ${quoted(asked)} here. One that was made in another folder is named by the place of its file. As words, ${quoted(words)} would find ${written(led)}`,
  }
}

/** How many of the nearest are looked through: all that is rejected can come before what is taken. */
const mostOf = ({ isAny }: Rejected): number => (isAny ? Infinity : NEAREST)

/**
 * Whether a sound is called what some words name that name no kind of sound: a turnstile can be
 * in "Turnstile 02". What only says how it is to be is no name: "something warm" is no "Warm Keys".
 */
function calledIn(asked: string): ((entry: LibraryEntry) => boolean) | undefined {
  const { families, words } = readWords(asked)
  const names = families.length > 0 ? [] : words.filter(canBeThing).map(stemOf)
  if (names.length === 0) return undefined
  return ({ name }) => {
    const its = new Set(stemsOf(name))
    return names.every((word) => its.has(word))
  }
}

/** The sounds of a library that are nearest to some words, where they say what kind of sound it is, or what it is called. */
async function nearestOwn(
  asked: string,
  library: ToolLibrary,
  most: number,
): Promise<readonly SearchHit[]> {
  const { families, loop } = readWords(asked)
  const isCalled = calledIn(asked)
  if (families.length === 0 && !isCalled) return []
  const { hits } = await library.search({
    ...{ text: asked, limit: most },
    // What goes round plays by itself, so it is taken where it was asked for. All else is played at
    // the notes of the part, whichever it is at.
    ...(loop !== true && families.at(0)?.family !== 'beat' && { loop: false, anyNote: true }),
  })
  return hits.filter(({ entry, score }) => (isCalled ? isCalled(entry) : score >= LIKE))
}

/** More than the best score and all that a sound is set back by. */
const STEP = 2

/** The nearest that were not rejected. What lies beside one that was comes after what is as near. */
function leftOf(hits: readonly SearchHit[], rejected: Rejected): readonly SearchHit[] {
  const rankOf = ({ entry, score, away }: SearchHit): number =>
    (away ? 0 : 2 * STEP) + (score >= OWN ? STEP : 0) + score - setBack(rejected.beside(entry))
  return hits
    .filter(({ entry }) => !rejected.by(entry))
    .map((hit) => ({ hit, rank: rankOf(hit) }))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, NEAREST)
    .map(({ hit }) => hit)
}

/** The first of the nearest that is what the words say, and is where it was. */
async function firstOf(
  hits: readonly SearchHit[],
  asked: string,
  { library, workers }: FinderHost,
): Promise<Led | undefined> {
  const isCalled = calledIn(asked)
  for (const { entry, score } of hits.slice(0, NEAREST)) {
    const isIt = score >= OWN || isCalled?.(entry) === true
    const found = library && isIt ? await shelfSound(library, entry.id, workers) : undefined
    if (!found || 'wrong' in found) continue
    const { id, name } = entry
    const said = `${quoted(asked)} is the name of no sound, and the nearest to it in the library was taken: ${written(entry)}`
    return { id, name, said, sound: () => found.sound }
  }
  return undefined
}

/**
 * What of all that comes with the package is nearest to some words, or that nothing is near. The
 * name that they were `meant` to be leads to a recipe before all else, as it does with no slip in it.
 */
async function inBank(
  asked: string,
  { workers }: FinderHost,
  inMusic: boolean,
  meant: string | undefined,
  unwanted?: Unwanted,
): Promise<Led | Refused> {
  const recipe = nearestRecipe(asked, inMusic, unwanted)
  const query = { text: asked, kind: 'sound', limit: 1 } as const
  const sounds = searchCatalogue(catalogueEntries(), query, unwanted).hits
  const isNearer = recipe && recipe.meets >= WELL && recipe.meets > (sounds.at(0)?.meets ?? 0)
  const isMeant = recipe && plainName(recipe.entry.id) === meant
  const starting = isNearer || isMeant ? recipeNamed(recipe.entry.id) : undefined
  if (starting) {
    return {
      ...{ id: starting.id, name: starting.recipe.title },
      said: `${quoted(asked)} is the name of no sound, and the nearest to it was taken: ${starting.id}`,
      sound: () => ofRecipe(starting, workers),
    }
  }
  const found = await bankByWords(unwanted).find(asked)
  if ('wrong' in found) return found
  const { sound, preset, said } = found
  return { ...{ id: sound.id, name: sound.name, preset, said }, sound: () => sound }
}

/** What is called or written just so was named, so it is found although it was rejected. */
function butNamed(asked: string, unwanted: Unwanted | undefined): Unwanted | undefined {
  const name = plainName(asked)
  const isNamed = (entry: CatalogueEntry): boolean =>
    [entry.name, writtenOf(entry)].some((each) => plainName(each) === name)
  return unwanted && { ...unwanted, isOut: (entry) => unwanted.isOut(entry) && !isNamed(entry) }
}

/** What the words would lead to if it was not rejected, and how that is lifted. Undefined where they lead to what is taken. */
async function passedOver(
  asked: string,
  nearest: () => Promise<Led | Refused | undefined>,
  taken: Led | Refused,
  host: FinderHost,
  rejected: Rejected,
): Promise<string | undefined> {
  const { library } = host
  const named = library && (await entryNamed(library, asked))
  const first: Played | Refused | undefined =
    named && 'entry' in named ? named.entry : await nearest()
  if (!first || 'wrong' in first) return undefined
  const isTaken = 'id' in taken && taken.id === first.id && taken.preset === first.preset
  if (isTaken) return undefined
  const its = await saidOfRejected(first, rejected, host)
  return (
    its && `${quoted(asked)} would be ${its.called}, which ${its.was}: ${its.back} offers it again`
  )
}
