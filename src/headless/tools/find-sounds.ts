// The tool that looks for a sound by what it is to be: first in what a person
// owns, each with what a piece has to do to it, then in what was made here and
// in what comes with the package. All are told as they are written in a piece,
// and where nothing is really what was asked for, that is said as well.

import { type JsonObject } from '../../core/json'
import { readWords } from '../../library/names'
import { type SearchHit } from '../../library/search'
import { type CatalogueEntry, catalogueEntries } from '../catalogue'
import { listed } from '../names'
import { quoted } from '../say'
import { dataOfMade, findMade, listedLine, madeSounds, newestOf } from './find-made'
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
import { noPlace, placeNamed } from './packs'
import { type LeftOut, leftOutOf, type Rejected, rejectedIn } from './rejected'
import { bankLine } from './say-bank'
import { entryLine, pieceNamed } from './say-entry'
import { noFolders, scanSaid } from './say-folders'
import { leftOutSaid } from './say-rejected'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'
import { type ListedWork } from './works'

/** What a call sends. */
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

/** What the names in a call mean. */
type Named = Pick<Look, 'piece' | 'within' | 'like'>

const LIMIT = 8
const MOST = 40
/** How many are told of in a suggestion. */
const NEAREST = 3

// --- What is asked ----------------------------------------------------------------------------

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
  if (asked.seconds && asked.seconds[0] > asked.seconds[1]) {
    return '"seconds" is the least and then the most, as [0.5, 4].'
  }
  if (own.length > 0 && !library) {
    return `There is no library of a person's own sounds here. Without ${listed(own)} it looks through what comes with Live Mix.`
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
  const like = await entryNamed(library, asked.like)
  if (like && 'entry' in like) return { piece, within: place?.within, like: like.entry }
  const { hits } = await library.search({ text: asked.like, limit: Infinity })
  const near = hits
    .filter(({ entry, meets }) => meets >= WELL && !rejected.by(entry))
    .slice(0, NEAREST)
    .map(({ entry }) => `${entry.id} (${quoted(entry.name)})`)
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
): Promise<string[]> {
  const names: string[] = []
  for (const name of CONDITIONS) {
    if (asked[name] === undefined) continue
    const look = lookOf({ ...asked, [name]: undefined }, named)
    const { own, bank } = await lookFor(look, host, run, rejected)
    if ((own?.good.length ?? 0) + (bank?.good.length ?? 0) > 0) names.push(`"${name}"`)
  }
  return names.length === 0 ? [] : [`There is something without ${listed(names, 'or without')}.`]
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

/** The same by its family, without what was rejected. */
function bankListed(all: readonly CatalogueEntry[], { kind }: Asked, rejected: Rejected): string {
  const families = new Map<string, string[]>()
  for (const entry of all) {
    if (rejected.by(entry)) continue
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

/** How what was found is used, with the first of each as the example. */
function usage({ own, made, bank }: Told): string {
  const written = ({ id, preset }: CatalogueEntry, field: 'sound' | 'device'): string =>
    JSON.stringify({ [field]: id, ...(preset !== undefined && { preset }) })
  const played = bank.find(({ kind }) => kind !== 'effect')
  const effect = bank.find(({ kind }) => kind === 'effect')
  const recipe = bank.find(({ kind }) => kind === 'recipe')
  const [first] = [...own.map(({ entry }) => entry.id), ...made.map(newestOf)]
  const sound = first ? JSON.stringify({ sound: first }) : played && written(played, 'sound')
  const isLoop = own.some(({ entry }) => entry.type === 'sound' && entry.loop.value)
  return [
    ...(sound ? [`A part plays one with ${sound}.`] : []),
    ...(isLoop ? ['A loop runs with {"hold":true}, and {"cut":"0-4 2-4"} cuts it up.'] : []),
    ...(effect ? [`An effect goes into "effects" as ${written(effect, 'device')}.`] : []),
    ...(recipe ? [`make_sound makes another of a sound effect: {"from":"${recipe.id}"}.`] : []),
    'describe_sounds has all that is known of any.',
  ].join(' ')
}

/** Words that nothing meets, wherever there was something to look at. */
function unmet({ own, bank }: Found): string[] {
  const [first, ...others] = [own, bank].filter((looked) => looked?.isAny)
  const words = first?.unused.filter((word) => others.every((each) => each?.unused.includes(word)))
  return words && words.length > 0 ? [`Nothing has to do with ${listed(words.map(quoted))}.`] : []
}

/** What to ask next, where nothing has anything to do with what was asked for. */
const askNext = ({ own, bank }: Found): string =>
  [
    ...(own ? ['sound_folders tells what there is in the library.'] : []),
    ...(bank ? ['A "kind" alone lists what comes with Live Mix.'] : []),
  ].join(' ')

/** The sounds that were made here before, and what was rejected of them. A work goes by its newest version, which is all that is told of it. */
async function madeHere(asked: Asked, { works }: ToolHost, rejected: Rejected) {
  const all = await works.all()
  const isOut = (work: ListedWork): boolean => rejected.by({ id: newestOf(work) }) !== undefined
  const among = (its: readonly ListedWork[]): Promise<ListedWork[]> =>
    madeSounds({ all: () => Promise.resolve(its) }, asked)
  const out = await among(all.filter(isOut))
  return {
    made: await among(all.filter((work) => !isOut(work))),
    out: leftOutOf(
      out.map((work) => ({ id: newestOf(work) })),
      rejected,
    ),
  }
}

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

async function findSounds(asked: Asked, host: ToolHost, run: ToolRun): Promise<ToolAnswer> {
  const { library } = host
  const wrong = wrongWith(asked, library)
  if (wrong !== undefined) return refused(wrong)
  const isElsewhere = asked.from === 'made' || asked.from === 'built-in'
  // A library that cannot be opened stops nobody who looks elsewhere. It is asked
  // before what was rejected is, since it knows some of that.
  if (!isElsewhere) await library?.refresh()
  const rejected = await rejectedIn(host)
  if (asked.from === 'made') {
    return findMade(host.works, asked.text, asked.limit ?? LIMIT, rejected)
  }
  const named = await namedIn(asked, library, rejected)
  if (typeof named === 'string') return refused(named)
  const look = lookOf(asked, named)
  const found = await lookFor(look, host, run, rejected)
  const { own, bank } = found
  if (look.where === 'library' && !own) return refused(noFolders(host))

  const isAnywhere = asked.from === undefined && ofLibrary(asked).length === 0
  const ofMade = isAnywhere ? await madeHere(asked, host, rejected) : undefined
  const made = ofMade?.made ?? []
  const outs: (LeftOut | undefined)[] = [own?.out, ofMade?.out, bank?.out]
  const told = toldOf(found, made, look.limit)
  const ownLine = ({ entry, why }: SearchHit): string =>
    library ? entryLine(library, entry, { piece: named.piece, why }) : ''
  const said: string[] = []
  if (own && told.own.length > 0) {
    said.push(headed(ownHeading(told.own, own, look), told.own.map(ownLine)))
  } else if (own && made.length + told.bank.length > 0) {
    said.push(`Nothing${own.out.size > 0 ? ' else' : ''} in the library is that.`)
  }
  if (made.length > 0) said.push(headed('Made here before:', told.made.map(listedLine)))
  if (told.bank.length > 0) said.push(headed('What comes with Live Mix:', told.bank.map(bankLine)))
  const isListed = look.text === undefined && look.where !== 'library'
  let without: readonly string[] = []
  if (isListed && (!own || asked.kind === 'instrument')) {
    const all = bankOf(asked)
    said.push(bankListed(all, asked, rejected))
    outs.push(leftOutOf(all, rejected))
  } else if (told.own.length + made.length + told.bank.length === 0) {
    const near = (heading: string, lines: readonly string[] = []): string[] =>
      lines.length === 0 ? [] : [headed(heading, lines)]
    const nearest = [
      ...near('The nearest in the library:', own?.nearest.map(ownLine)),
      ...near('The nearest of what comes with Live Mix:', bank?.nearest.map(bankLine)),
    ]
    without = await inTheWay(asked, named, host, run, rejected)
    const next = without.length + nearest.length === 0 ? [askNext(found)] : []
    const isElse = outs.some((out) => out && out.size > 0)
    const none = `Nothing${isElse ? ' else' : ''} is really that.`
    said.push([none, ...without, ...next].join(' '), ...nearest)
    outs.push(own?.nearestOut, bank?.nearestOut)
  }
  const isAnyNamed = said.some((part) => part.includes('\n- '))
  said.push(
    ...leftOutSaid(new Map(outs.flatMap((out) => [...(out ?? [])]))),
    ...(without.length + made.length === 0 ? unmet(found) : []),
    ...(own?.scan ? [scanSaid(own.scan)] : []),
    ...(library && !own && look.where !== 'built-in' ? [noFolders(host)] : []),
    ...(isAnyNamed ? [usage(told)] : []),
  )
  return { text: said.join('\n\n'), data: dataOf(told) }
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
      seconds: {
        type: 'array',
        items: { type: 'number', minimum: 0 },
        ...{ minItems: 2, maxItems: 2 },
        description: 'The least and the most that it may last.',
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
