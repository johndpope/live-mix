// The tool that looks for a sound by what it is to be: first in what a person
// owns, each with what a piece has to do to it, then in what was made here and
// in what comes with the package. All are told as they are written in a piece,
// and where nothing is really what was asked for, that is said as well.

import { type JsonObject } from '../../core/json'
import { readWords } from '../../library/names'
import { type SearchHit } from '../../library/search'
import { isRefusal } from '../../library/search-wish'
import { type CatalogueEntry, catalogueEntries } from '../catalogue'
import { listed } from '../names'
import { listedShort } from '../report/say'
import { idAndName, quoted } from '../say'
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
import { type ToolLibrary } from './library'
import {
  bankKind,
  canBeOwn,
  type Found,
  isOfKind,
  type Look,
  lookFor,
  SOUND_KINDS,
  type SoundKind,
  WELL,
} from './look'
import { entryNamed } from './named'
import { playedAs } from './own-named'
import { noPlace, placeNamed } from './packs'
import { type LeftOut, leftOutOf, type Rejected, rejectedIn } from './rejected'
import { bankLine } from './say-bank'
import { entryLine, pieceNamed } from './say-entry'
import { noFolders, olderSaid, scanSaid } from './say-folders'
import { behindMark, insideMark, recordingsMark } from './say-inside'
import { leftOutSaid } from './say-rejected'
import { withoutItsName } from './sound-names'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'
import { type ListedWork } from './works'

/** What a call asks for. */
interface Asked {
  readonly text?: string
  readonly kind?: SoundKind
  readonly from?: 'library' | 'built-in' | 'made'
  readonly in?: string
  readonly tempo?: number
  readonly key?: string
  readonly seconds?: readonly [least: number, most: number]
  readonly like?: string
  readonly limit?: number
}

/** A call as it is sent, with its length in a list or as one number. */
type Sent = Omit<Asked, 'seconds'> & { readonly seconds?: unknown }

/** What the names in a call mean. */
type Named = Pick<Look, 'piece' | 'within' | 'like'>

const LIMIT = 8
const MOST = 40
/** How many are told of in a suggestion. */
const NEAREST = 3

// --- What is asked ----------------------------------------------------------------------------

const isLength = (value: unknown): value is number => typeof value === 'number' && value >= 0

const NUMBER = String.raw`(\d*\.?\d+) ?(?:s|secs?|seconds?)?`
/** A length written out: "about 2 seconds", "1-3 s", and the list as it stands. "Under 3" and "1:30" are none. */
const WRITTEN = [
  new RegExp(`^(?:about |~ ?)?${NUMBER}$`, 'i'),
  new RegExp(`^${NUMBER} ?(?:-|–|to|, ) ?${NUMBER}$`, 'i'),
  /^\[ ?(\d*\.?\d+) ?, ?(\d*\.?\d+) ?\]$/,
]
/** The numbers of a length that is a text, or none where it says anything else. */
const numbersOf = (text: string): number[] =>
  WRITTEN.flatMap((length) => length.exec(text.trim())?.slice(1).map(Number) ?? [])

/**
 * The least and the most that a sound may last, or what is wrong with them. One number is
 * about that long, from three quarters of it to four thirds.
 */
function lengthIn(sent: unknown): NonNullable<Asked['seconds']> | string {
  // A field that can be of two types says none, and some clients then send it as a text.
  const told: unknown = typeof sent === 'string' ? numbersOf(sent) : sent
  const given: readonly unknown[] = Array.isArray(told) ? told : [told]
  const [least, most, ...others] = given
  if (isLength(least) && given.length === 1) return [(least * 3) / 4, (least * 4) / 3]
  if (isLength(least) && isLength(most) && least <= most && others.length === 0) {
    return [least, most]
  }
  return '"seconds" is the least and then the most, as [0.5, 4], or one number for about that long.'
}

/** What in a call is said of a person's own sounds alone, and of what comes with the package alone. */
const ofLibrary = ({ in: folder, like, from }: Asked): string[] => [
  ...(folder === undefined ? [] : ['"in"']),
  ...(like === undefined ? [] : ['"like"']),
  ...(from === 'library' ? ['"from": "library"'] : []),
]
const ofBank = ({ kind, from }: Asked): string[] => [
  ...(kind === undefined || canBeOwn(kind) ? [] : [`"kind": "${kind}"`]),
  ...(from === 'built-in' ? ['"from": "built-in"'] : []),
]

const lookOf = (asked: Asked, { piece, within, like }: Named): Look => ({
  where:
    ofLibrary(asked).length > 0 ? 'library' : ofBank(asked).length > 0 ? 'built-in' : undefined,
  ...{ text: asked.text, kind: asked.kind, seconds: asked.seconds, piece, like },
  ...(asked.in !== undefined && { within }),
  limit: asked.limit ?? LIMIT,
})

/** What says nothing of something that was made here. */
const NOT_OF_MADE = ['in', 'like', 'kind', 'seconds', 'tempo', 'key'] as const

/** What stands in the way of looking at all. */
function wrongWith(asked: Asked, library: ToolLibrary | undefined): string | undefined {
  if (asked.from === 'made') {
    const others = NOT_OF_MADE.filter((name) => asked[name] !== undefined).map(quoted)
    return others.length === 0
      ? undefined
      : `${listed(others)} ${others.length === 1 ? 'does' : 'do'} not go with "from": "made". What was made here is looked for by "text" alone, the words of its title and its tags.`
  }
  const [own, bank] = [ofLibrary(asked), ofBank(asked)]
  if (own.length > 0 && bank.length > 0) {
    return `${listed(own)} ${own.length === 1 ? 'looks' : 'look'} among the person's own sounds, and ${listed(bank)} only in what comes with Live Mix. Leave one of them out.`
  }
  if (own.length > 0 && !library) {
    return `There is no library of a person's own sounds here. Without ${listed(own)} it looks through what comes with Live Mix.`
  }
  if (asked.like?.trim() === '') {
    return '"like" is empty. It is the id or the name of a sound in the library, as this tool gives it.'
  }
  if (Object.entries(asked).every(([name, value]) => name === 'limit' || value === undefined)) {
    return 'Say what to look for: "text" in ordinary words, a "kind", or both. sound_folders tells what there is in the library.'
  }
  return undefined
}

/** Reads the names in a call, or says what is wrong with one of them. */
async function namedIn(
  asked: Asked,
  library: ToolLibrary | undefined,
  rejected: Rejected,
): Promise<Named | string> {
  const told = pieceNamed(asked)
  if (typeof told === 'string') return told
  const words = readWords(asked.text ?? '')
  const bpm = told.bpm ?? words.tempo ?? undefined
  const key = told.key ?? words.key ?? undefined
  const piece = (bpm ?? key) === undefined ? undefined : { bpm, key }
  if (!library) return { piece }

  const place = asked.in === undefined ? undefined : await placeNamed(library, asked.in)
  if (place && 'near' in place) return noPlace(asked.in ?? '', place.near)
  if (asked.like === undefined) return { piece, within: place?.within }
  const like = await entryNamed(library, await withoutItsName(asked.like))
  if (like && 'entry' in like) return { piece, within: place?.within, like: like.entry }
  const { hits } = await library.search({ text: asked.like, limit: Infinity })
  const near = hits
    .filter(({ entry, meets }) => meets >= WELL && !rejected.by(entry))
    .slice(0, NEAREST)
    .map(({ entry }) => idAndName(entry))
  const what =
    near.length > 0
      ? `Was ${listed(near, 'or')} meant?`
      : 'With "text" in the place of "like" it is looked for by what it is.'
  return `The library has no sound ${quoted(asked.like)}. ${what}`
}

// --- What is said ---------------------------------------------------------------------------------

const headed = (heading: string, lines: readonly string[]): string =>
  [heading, ...lines.map((line) => `- ${line}`)].join('\n')

/** What can be left out to find more. */
const CONDITIONS = ['kind', 'in', 'seconds'] as const

/** Says which condition leaves nothing over that is what the words say. */
async function inTheWay(
  asked: Asked,
  named: Named,
  host: ToolHost,
  run: ToolRun,
  rejected: Rejected,
  conditions: readonly (typeof CONDITIONS)[number][] = CONDITIONS,
): Promise<string[]> {
  const names: string[] = []
  for (const name of conditions) {
    if (asked[name] === undefined) continue
    const look = lookOf({ ...asked, [name]: undefined }, named)
    const { own, bank } = await lookFor(look, host, run, rejected)
    if ((own?.good.length ?? 0) + (bank?.good.length ?? 0) > 0) names.push(`"${name}"`)
  }
  return names.length === 0 ? [] : [`There is something without ${listed(names, 'or without')}.`]
}

const ASK_FOLDERS = 'sound_folders tells what there is in the library.'

/** Says that a person has none of what is to be listed, and what else to ask for where only that was looked through. */
async function noneSaid(
  asked: Asked,
  named: Named,
  host: ToolHost,
  run: ToolRun,
  rejected: Rejected,
  isElse: boolean,
): Promise<string> {
  const { kind, in: folder, seconds } = asked
  const where = folder === undefined ? "The person's own folders hold" : `${quoted(folder)} holds`
  const what =
    kind === undefined ? `nothing${isElse ? ' else' : ''}` : `no ${isElse ? 'other ' : ''}${kind}`
  const none = `${where} ${what}${seconds ? ' that lasts that long' : ''}.`
  if (ofLibrary(asked).length === 0) return none
  // A list without its kind is another list.
  const without = await inTheWay(asked, named, host, run, rejected, ['in', 'seconds'])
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

/**
 * Words that nothing meets, wherever there was something to look at. What was refused is left out
 * all the same, but what is told of may have some in it where no name says that it has none.
 */
function unmet({ own, bank }: Found): string[] {
  const [first, ...others] = [own, bank].filter((looked) => looked?.isAny)
  const words = first?.unused.filter((word) => others.every((each) => each?.unused.includes(word)))
  const said = (start: string, those: readonly string[] = []): string[] =>
    those.length > 0 ? [`${start} ${listed(those.map(quoted))}.`] : []
  return [
    ...said(
      'Nothing has to do with',
      words?.filter((word) => !isRefusal(word)),
    ),
    ...said('Nothing says that it has', words?.filter(isRefusal)),
  ]
}

/** What to ask next, where nothing has anything to do with what was asked for. */
const askNext = ({ own, bank }: Found): string =>
  [
    ...(own ? [ASK_FOLDERS] : []),
    ...(bank ? ['A "kind" alone lists what comes with Live Mix.'] : []),
  ].join(' ')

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

/** What was found in a person's own sounds is headed by how much there is of it. */
function ownHeading({ length }: Told['own'], { count }: NonNullable<Found['own']>, { like }: Look) {
  const many = count > length ? `, ${length} of ${count}` : ''
  return `In the library${many}${like ? `, the most like ${quoted(like.name)} first` : ''}:`
}

/** The word for what is asked for, where a person has others of its kind and nothing that is called so: keys, and no harpsichord. */
function lacking({ own }: Found, { text = '' }: Look): string | undefined {
  const word = readWords(text).families.at(0)?.word
  return word !== undefined && own?.unused.includes(word) ? word : undefined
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
  if (!isElsewhere) await library?.refresh()
  const rejected = await rejectedIn(host)
  if (asked.from === 'made') {
    const { works, workers } = host
    const found = await findMade(works, asked.text, asked.limit ?? LIMIT, rejected, workers)
    return { ...found, text: [...rejected.unread, found.text].join('\n\n') }
  }
  const named = await namedIn(asked, library, rejected)
  if (typeof named === 'string') return refused(named)
  const look = lookOf(asked, named)
  const found = await lookFor(look, host, run, rejected)
  const { own, bank } = found
  if (look.where === 'library' && !own) return refused(noFolders(host))

  const isAnywhere = asked.from === undefined && ofLibrary(asked).length === 0
  const ofMade = isAnywhere ? await madeHere(asked, host, rejected) : undefined
  const { made = [], titled = [] } = ofMade ?? {}
  const outs: LeftOut[] = [own, ofMade, bank].flatMap((its) => its?.out ?? [])
  const told = toldOf(found, made, look.limit)
  const ownLine = ({ entry, why }: SearchHit): string =>
    library
      ? `${entryLine(library, entry, { piece: named.piece, why })}${recordingsMark(entry, rejected)}`
      : ''
  const shippedLines = (entries: readonly CatalogueEntry[] = []): Promise<readonly string[]> =>
    Promise.all(
      entries.map(
        async (entry) =>
          `${bankLine(entry)}${insideMark(entry, rejected)}${await behindMark(entry, rejected)}`,
      ),
    )
  // Without words all of a kind is to be listed, and nothing is only near to that.
  const isList = look.text === undefined && look.like === undefined
  const lacks = lacking(found, look)
  const said: string[] = []
  if (own && told.own.length > 0) {
    const heading =
      lacks === undefined
        ? ownHeading(told.own, own, look)
        : `Nothing in the library is called ${quoted(lacks)}. The nearest in it:`
    said.push(headed(heading, told.own.map(ownLine)))
  } else if (own && isList) {
    said.push(await noneSaid(asked, named, host, run, rejected, own.out.size > 0))
  } else if (own && made.length + told.bank.length > 0) {
    said.push(`Nothing${own.out.size > 0 ? ' else' : ''} in the library is that.`)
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
    without = await inTheWay(asked, named, host, run, rejected)
    const next = without.length + nearest.length === 0 ? [askNext(found)] : []
    const isElse = outs.some((out) => out.size > 0)
    const none = `Nothing${isElse ? ' else' : ''} is really that.`
    said.push([none, ...without, ...next].join(' '), ...nearest)
    outs.push(...[own, bank].flatMap((its) => its?.nearestOut ?? []))
  }
  const isAnyNamed = said.some((part) => part.includes('\n- '))
  said.push(
    ...(titled.length > 0 ? [titledSaid(titled)] : []),
    ...leftOutSaid(new Map(outs.flatMap((out) => [...out]))),
    ...(without.length + made.length + titled.length === 0 ? unmet(found) : []),
    ...(own?.scan ? [scanSaid(own.scan)] : []),
    ...(own ? olderSaid((await library?.newlyOlder?.()) ?? []) : []),
    ...(library && !own && look.where !== 'built-in' ? [noFolders(host)] : []),
    ...(isAnyNamed ? [await usage(told, host.works, lacks !== undefined)] : []),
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
        maximum: MOST,
        description: `How many, ${LIMIT} unless given.`,
      },
    },
    additionalProperties: false,
  },
  reach: 'read',
  run: (args, host, run) => findSounds(args, host, run),
}
