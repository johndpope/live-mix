// The tool that looks for a sound by what it is to be: first in what a person
// owns, each with what a piece has to do to it, then in what was made here and
// in what comes with the package. All are told as they are written in a piece,
// and where nothing is really what was asked for, that is said as well.

import { type JsonObject } from '../../core/json'
import { type SearchHit } from '../../library/search'
import { type CatalogueEntry, catalogueEntries } from '../catalogue'
import { listed } from '../names'
import { listedShort } from '../report/say'
import { idAndName, quoted } from '../say'
import {
  type Asked,
  lengthIn,
  lookOf,
  namedIn,
  NOT_OF_MADE,
  ofLibrary,
  type Sent,
  wrongWith,
} from './find-asked'
import { LIMITS } from './find-limits'
import {
  dataOfMade,
  findMade,
  leftOfMade,
  listedLines,
  madeLeftOut,
  madeSounds,
  madeTitled,
  newestOf,
} from './find-made'
import { type ToolHost } from './host'
import { type LeftOut, leftOutOf } from './left-out'
import { namedFolders } from './library'
import { bankKind, type Found, isOfKind, lookFor, SOUND_KINDS } from './look'
import { foldersOf } from './named'
import { playedAs } from './own-named'
import { type Rejected } from './rejected'
import { rejectedIn } from './rejections-kept'
import { bankLine, bankName } from './say-bank'
import { entryLine } from './say-entry'
import { noFolders, olderSaid, scanSaid } from './say-folders'
import {
  ASK_FOLDERS,
  askNext,
  headed,
  type LeftByField,
  leftBySaid,
  takesSaid,
  unmet,
} from './say-found'
import { behindMark, insideMark, recordingsMark } from './say-inside'
import { missingIn, noneNear, ownHeading } from './say-missing'
import { leftOutSaid } from './say-rejected'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'
import { type ListedWork } from './works'

// --- What is said ---------------------------------------------------------------------------------

/** One more look for the same call, with something of what it asks left out. */
type Search = (asked: Asked) => Promise<Found>

/** What can be left out to find more. */
const CONDITIONS = ['kind', 'in', 'seconds'] as const

/** So many of what a condition leaves out are named. */
const NAMED = 3

/** Says which condition leaves nothing over that is what the words say, and the first of what there is without it. */
async function inTheWay(
  asked: Asked,
  search: Search,
  conditions: readonly (typeof CONDITIONS)[number][] = CONDITIONS,
): Promise<string[]> {
  const ways: string[] = []
  for (const name of conditions) {
    if (asked[name] === undefined) continue
    const { own, bank } = await search({ ...asked, [name]: undefined })
    const there = [
      ...(own?.good ?? []).map(({ entry }) => idAndName(entry)),
      ...(bank?.good ?? []).map(bankName),
    ]
    if (there.length > 0) ways.push(`"${name}": ${listed(there.slice(0, NAMED))}`)
  }
  return ways.length === 0 ? [] : [`There is something without ${ways.join(', or without ')}.`]
}

/**
 * Says which field of a call left out what is asked for as well, where less was found than was
 * wanted. How many it leaves out is counted in the list that the call brings without it.
 */
async function leftByFields(
  asked: Asked,
  search: Search,
  { good, count }: NonNullable<Found['own']>,
): Promise<string[]> {
  const told = new Set(good.map(({ entry }) => entry.id))
  const left: LeftByField[] = []
  for (const field of CONDITIONS) {
    if (asked[field] === undefined || count >= (asked.limit ?? LIMITS.usual)) continue
    const { own } = await search({ ...asked, [field]: undefined, from: 'library' })
    if (!own) continue
    const more = own.good.filter(({ entry }) => !told.has(entry.id)).length
    left.push({ field, more, isAll: own.all === own.good.length })
  }
  return leftBySaid(left)
}

/** Says that a person has none of what is to be listed, and what else to ask for where only that was looked through. */
async function noneSaid(asked: Asked, search: Search, isElse: boolean): Promise<string> {
  const { kind, in: folder, seconds } = asked
  const where = folder === undefined ? "The person's own folders hold" : `${quoted(folder)} holds`
  const what =
    kind === undefined ? `nothing${isElse ? ' else' : ''}` : `no ${isElse ? 'other ' : ''}${kind}`
  const none = `${where} ${what}${seconds ? ' that lasts that long' : ''}.`
  if (ofLibrary(asked).length === 0) return none
  // A list without its kind is another list.
  const without = await inTheWay(asked, search, ['in', 'seconds'])
  return [none, ...(without.length > 0 ? without : [ASK_FOLDERS])].join(' ')
}

/** Everything of a kind that comes with the package. */
const bankOf = ({ kind, seconds }: Asked): readonly CatalogueEntry[] =>
  catalogueEntries().filter((entry) => {
    const { preset, instrument, words, facts } = entry
    if (kind !== undefined && (entry.kind !== bankKind(kind) || !isOfKind(entry, kind))) {
      return false
    }
    // Presets, and chains of effects, are made of what is listed.
    if ((preset ?? instrument) !== undefined || (entry.kind === 'effect' && words)) return false
    return !(seconds && facts && (facts.seconds < seconds[0] || facts.seconds > seconds[1]))
  })

/**
 * The same by its family, without what was rejected. As it comes an instrument
 * is one of its presets, and with that one alone rejected it still has others.
 * A sound effect is out with a preset only where nothing else plays in it.
 */
function bankListed(all: readonly CatalogueEntry[], { kind }: Asked, rejected: Rejected): string {
  const isOut = (entry: CatalogueEntry): boolean =>
    rejected.all(entry).some(({ what }) => what !== 'preset' || entry.kind === 'recipe')
  const families = new Map<string, string[]>()
  for (const entry of all) {
    if (isOut(entry)) continue
    families.set(entry.family, [...(families.get(entry.family) ?? []), entry.id])
  }
  if (families.size === 0) {
    return `Nothing${all.length > 0 ? ' else' : ''} that comes with Live Mix is of that kind and lasts that long.`
  }
  const isPlayed = kind === 'instrument' || kind === 'effect'
  return headed(
    `What comes with Live Mix, by its family${isPlayed ? '. Most have presets too' : ''}:`,
    [...families].map(([family, ids]) => `${family}: ${ids.join(', ')}`),
  )
}

/** Whether it is an instrument that was made here, whose name leads to the newest version of it. */
const isMadeHere = ({ entry }: SearchHit): boolean =>
  entry.type === 'instrument' && entry.own?.version !== undefined

/**
 * How what was found is used, with the first of each as the example. A
 * person's own is none where it is only `near` to what something else is.
 */
async function usage(
  { own, made, bank }: Told,
  works: ToolHost['works'],
  near: boolean,
): Promise<string> {
  const written = ({ id, preset }: CatalogueEntry, field: 'sound' | 'device'): string =>
    JSON.stringify({ [field]: id, ...(preset !== undefined && { preset }) })
  const played = bank.find(({ kind }) => kind !== 'effect')
  const effect = bank.find(({ kind }) => kind === 'effect')
  const recipe = bank.find(({ kind }) => kind === 'recipe')
  const [hit] = near && (made.length > 0 || played) ? [] : own
  const isByName = hit !== undefined && isMadeHere(hit)
  const first = isByName
    ? await playedAs(hit.entry.name, hit.entry, works)
    : (hit?.entry.id ?? made.map(newestOf).at(0))
  const sound = first ? JSON.stringify({ sound: first }) : played && written(played, 'sound')
  const isLoop = own.some(({ entry }) => entry.type === 'sound' && entry.loop.value)
  return [
    ...(sound ? [`A part plays one with ${sound}.`] : []),
    ...(own.some(isMadeHere)
      ? [
          'An instrument that was made here is its newest version by its name, and this one by its id.',
        ]
      : []),
    ...(isLoop ? ['A loop runs with {"hold":true}, and {"cut":"0-4 2-4"} cuts it up.'] : []),
    ...(effect ? [`An effect goes into "effects" as ${written(effect, 'device')}.`] : []),
    ...(recipe ? [`make_sound makes another of a sound effect: {"from":"${recipe.id}"}.`] : []),
    'describe_sounds has all that is known of any.',
  ].join(' ')
}

/** The sounds that were made here before, what else is called so, and what was rejected of them. */
async function madeHere(asked: Asked, { works }: ToolHost, rejected: Rejected) {
  const { left, out } = await leftOfMade(works, rejected)
  const among = (its: readonly ListedWork[], most?: number): Promise<ListedWork[]> =>
    madeSounds({ all: () => Promise.resolve(its) }, asked, most)
  // Who says more than the words looks for a sound to play, which a piece is not.
  const isByWords = NOT_OF_MADE.every((name) => asked[name] === undefined)
  const titled = (its: readonly ListedWork[]): readonly ListedWork[] =>
    isByWords ? madeTitled(its, asked.text) : []
  const its = [...(await among(out, Infinity)), ...titled(out)]
  return {
    ...{ made: await among(left), titled: titled(left) },
    out: await madeLeftOut(its, rejected, works),
  }
}

/** That something which is no sound was made here under these words. */
const titledSaid = (titled: readonly ListedWork[]): string =>
  `"from":"made" finds what was made here with these words in its title: ${listedShort(titled.map(newestOf))}.`

/** What is told of: no more of any than was asked for. */
interface Told {
  readonly own: readonly SearchHit[]
  readonly made: readonly ListedWork[]
  readonly bank: readonly CatalogueEntry[]
}

function toldOf({ own, bank }: Found, made: readonly ListedWork[], limit: number): Told {
  const ofOwn = own?.good.slice(0, limit) ?? []
  // Beside what a person has there is less to tell of what they can have as well.
  return {
    ...{ own: ofOwn, made: made.slice(0, limit) },
    bank: bank?.good.slice(0, ofOwn.length > 0 ? Math.ceil(limit / 2) : limit) ?? [],
  }
}

async function findSounds(
  { text: words, in: folder, seconds: sent, ...others }: Sent,
  host: ToolHost,
  run: ToolRun,
): Promise<ToolAnswer> {
  const { library } = host
  const seconds = sent === undefined ? undefined : lengthIn(sent)
  if (typeof seconds === 'string') return refused(seconds)
  // What is empty says nothing, and is as good as left out.
  const [text, within] = [words?.trim(), folder?.trim() === '' ? undefined : folder]
  const asked: Asked = { ...others, in: within, seconds, text: text === '' ? undefined : text }
  const wrong = wrongWith(asked, library)
  if (wrong !== undefined) return refused(wrong)
  const isElsewhere = asked.from === 'made' || asked.from === 'built-in'
  // A library that cannot be opened stops nobody who looks elsewhere. It is asked
  // before what was rejected is, since it knows some of that.
  if (library && !isElsewhere) {
    await library.refresh()
    // The first folder is known only once its files are listed, which a search waits for.
    if (namedFolders(library).length === 0) await library.search({ text: asked.text, limit: 0 })
  }
  const rejected = await rejectedIn(host)
  if (asked.from === 'made') {
    const { works, workers } = host
    const found = await findMade(works, asked.text, asked.limit ?? LIMITS.usual, rejected, workers)
    return { ...found, text: [...rejected.unread, found.text].join('\n\n') }
  }
  const named = await namedIn(asked, library, rejected)
  if (typeof named === 'string') return refused(named)
  const look = lookOf(asked, named)
  const found = await lookFor(look, host, run, rejected)
  const search: Search = (its) => lookFor(lookOf(its, named), host, run, rejected)
  const { own, bank } = found
  if (look.where === 'library' && !own) return refused(noFolders(host))

  const isAnywhere = asked.from === undefined && ofLibrary(asked).length === 0
  const ofMade = isAnywhere ? await madeHere(asked, host, rejected) : undefined
  const { made = [], titled = [] } = ofMade ?? {}
  const outs: LeftOut[] = [own, ofMade, bank].flatMap((its) => its?.out ?? [])
  const told = toldOf(found, made, look.limit)
  const folderIn = library && foldersOf(library)
  const lineOf = ({ entry, why }: SearchHit): string =>
    library && folderIn
      ? `${entryLine(library, entry, { piece: named.piece, why, folder: folderIn(entry) })}${recordingsMark(entry, rejected)}`
      : ''
  const ownLine = (hit: SearchHit): string =>
    `${lineOf(hit)}${takesSaid(own?.takes.get(hit.entry.id), look.limit)}`
  const shippedLines = (entries: readonly CatalogueEntry[] = []): Promise<readonly string[]> =>
    Promise.all(
      entries.map(
        async (entry) =>
          `${bankLine(entry)}${insideMark(entry, rejected)}${await behindMark(entry, rejected)}`,
      ),
    )
  // Without words all of a kind is to be listed, and nothing is only near to that.
  const isList = look.text === undefined && look.like === undefined
  const missing = missingIn(found, told.own, look)
  const said: string[] = []
  if (own && told.own.length > 0) {
    said.push(headed(ownHeading(told.own, own, look, missing), told.own.map(ownLine)))
  } else if (own && isList) {
    said.push(await noneSaid(asked, search, own.out.size > 0))
  } else if (own && made.length + told.bank.length > 0) {
    said.push(`Nothing${own.out.size > 0 ? ' else' : ''} in the library is that.`)
  }
  if (own && !isList && said.length > 0) {
    said.push(...(await leftByFields(asked, search, own)))
  }
  if (made.length > 0) {
    said.push(headed('Made here before:', await listedLines(told.made, host, rejected)))
  }
  if (told.bank.length > 0) {
    said.push(headed('What comes with Live Mix:', await shippedLines(told.bank)))
  }
  let without: readonly string[] = []
  if (isList) {
    // What a person has of a kind is there to choose from, but hardly every kind of instrument.
    const isEnough = told.own.length > 0 && asked.kind !== 'instrument'
    if (look.where !== 'library' && !isEnough) {
      const all = bankOf(asked)
      said.push(bankListed(all, asked, rejected))
      outs.push(leftOutOf(all, rejected))
    }
  } else if (told.own.length + made.length + told.bank.length === 0) {
    const near = (heading: string, lines: readonly string[] = []): string[] =>
      lines.length === 0 ? [] : [headed(heading, lines)]
    const nearest = [
      ...near('The nearest in the library:', own?.nearest.map(ownLine)),
      ...near('The nearest of what comes with Live Mix:', await shippedLines(bank?.nearest)),
    ]
    without = await inTheWay(asked, search)
    const next = without.length + nearest.length === 0 ? [...noneNear(found), askNext(found)] : []
    const isElse = outs.some((out) => out.size > 0)
    const ofOwn = look.where === 'library' ? missing.said : []
    const none = ofOwn.length > 0 ? ofOwn : [`Nothing${isElse ? ' else' : ''} is really that.`]
    said.push([...none, ...without, ...next].join(' '), ...nearest)
    said.push(...near('Only called so in the library:', own?.namesakes.map(ownLine)))
    outs.push(...[own, bank].flatMap((its) => its?.nearestOut ?? []))
  }
  const isAnyNamed = said.some((part) => part.includes('\n- '))
  const isMissingSaid = told.own.length > 0 || look.where === 'library'
  said.push(
    ...(titled.length > 0 ? [titledSaid(titled)] : []),
    ...leftOutSaid(new Map(outs.flatMap((out) => [...out]))),
    ...(without.length + made.length + titled.length === 0
      ? unmet(found, look.text, isMissingSaid ? missing.words : [])
      : []),
    ...(own?.scan ? [scanSaid(own.scan)] : []),
    ...(own ? olderSaid(library?.newlyOlder?.() ?? []) : []),
    ...(library && !own && look.where !== 'built-in' ? [noFolders(host)] : []),
    ...(isAnyNamed ? [await usage(told, host.works, missing.isThing)] : []),
  )
  return { text: [...rejected.unread, ...said].join('\n\n'), data: dataOf(told) }
}

const dataOf = ({ own, made, bank }: Told): JsonObject => ({
  library: own.map(({ entry: { id, name, type }, score, meets }) => ({
    ...{ id, name, type, score, meets },
  })),
  ...(made.length > 0 && { made: made.map(dataOfMade) }),
  builtIn: bank.map(({ id, preset, name, kind }) => ({
    ...{ id, name, kind },
    ...(preset !== undefined && { preset }),
  })),
})

export const findSoundsTool: HeadlessTool = {
  name: 'find_sounds',
  title: 'Find a sound',
  description: [
    "Finds sounds by ordinary words: first the person's own recordings, loops and instruments, and then the instruments, effects and sound effects that come with Live Mix. Every answer begins with what a piece calls the sound by.",
    'Say what piece it is for, and the loops that have to be changed least for its tempo and its key come first, each with what is changed:',
    '{"text":"sad cello","kind":"loop","tempo":100,"key":"E minor"}',
    'Words can say what it is (kick, choir, rain), how it sounds (warm, dusty, far away) and what it is called. Ask for one thing at a time: a drum loop in one call, a bass in the next.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      text: {
        type: 'string',
        description: 'What it is to be, as a person would say it: "dusty break", "huge dark hall".',
      },
      kind: {
        type: 'string',
        enum: SOUND_KINDS,
        description:
          'instrument: plays notes or drums. loop: a recording that goes round or on. one-shot: a recording that is played once. effect: what a part goes through, such as a reverb, a tape or a compressor. recipe: a sound effect of Live Mix, such as a door, steps or thunder.',
      },
      from: {
        type: 'string',
        enum: ['library', 'built-in', 'made'],
        description:
          'Only the person\'s own sounds, only what comes with Live Mix, or only what was made here, the last first. With no "text" all that was made is listed.',
      },
      in: {
        type: 'string',
        description:
          'Only what lies in this folder of the library, by its path or its name alone, such as the name of a pack.',
      },
      tempo: {
        type: 'number',
        minimum: 20,
        maximum: 300,
        description: 'Of the piece it is for, in BPM.',
      },
      key: { type: 'string', description: 'Of the piece it is for: "D minor", "F# dorian".' },
      // Of two types, which not every client takes in a schema, so its words say it.
      seconds: {
        description:
          'How long it may last: a list of the least and the most, as [0.5, 4], or one number for about that long, from three quarters of it to four thirds.',
      },
      like: {
        type: 'string',
        description:
          'A sound of the library by its id or its name: finds others that sound like it.',
      },
      limit: {
        type: 'integer',
        minimum: 1,
        maximum: LIMITS.most,
        description: `How many, ${LIMITS.usual} unless given.`,
      },
    },
    additionalProperties: false,
  },
  reach: 'read',
  run: (args, host, run) => findSounds(args, host, run),
}
