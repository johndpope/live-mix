// The tool that tells what there is in a person's library: the folders that
// were named, with those inside that have the most in them, and one of them
// with what it has for a piece: its loops by their tempo and key, its single
// sounds by their kind, and its instruments.

import { type JsonObject } from '../../core/json'
import { loopOf } from '../../library/loop'
import { isAmong } from '../../library/search-within'
import { type LibraryEntry, type LibrarySound } from '../../library/types'
import { listed } from '../names'
import { listedShort } from '../report/say'
import { counted, quoted } from '../say'
import { type Lying, packsIn } from './folder-tree'
import { type ToolHost } from './host'
import { type LeftOut, leftOutOf, soundsAmong } from './left-out'
import { type LibraryFolder, namedFolders, type ToolLibrary } from './library'
import { entryNamed, type Within } from './named'
import { lyingIn, type LyingIn, noPlace, placeNamed } from './packs'
import { type Rejected } from './rejected'
import { readRejections } from './rejections'
import { rejectedIn } from './rejections-kept'
import { pathOf } from './roots'
import { entryLine } from './say-entry'
import {
  beatAndKey,
  contentsSaid,
  emptySaid,
  knownSaid,
  noFolders,
  pathSaid,
  soundsOf,
  stateSaid,
  tallied,
} from './say-folders'
import { recordingsMark } from './say-inside'
import { allowCall, folderMark, isTheirs, leftOutSaid, namesEach } from './say-rejected'
import { type HeadlessTool, refused, type ToolAnswer } from './tool'

interface Asked {
  readonly in?: string
}

/** How many folders are told of in all, and in each that was named at least and at most. */
const PACKS = { all: 36, least: 4, most: 20 }
/** So many are told of one by one. */
const FEW = 12
/** How many tempos and keys have a line, and how many instruments. */
const GROUPS = 30
const INSTRUMENTS = 12
/** A longer answer than this names fewer of each group. */
const LETTERS = 6000
const NAMES = [12, 6, 3, 1, 0]
/** What is named of what was left out has so much at the least, however much is told before it. */
const LETTERS_OUT = 1500

/** Lines under a heading, or nothing where there are none. */
const headed = (heading: string, lines: readonly string[]): string[] =>
  lines.length === 0 ? [] : [[heading, ...lines.map((line) => `- ${line}`)].join('\n')]

/** What lies in a place, once each, also where it is there twice. */
const entriesOf = (lying: readonly Lying[]): LibraryEntry[] => [
  ...new Set(lying.map(({ entry }) => entry)),
]

// --- All that was named -----------------------------------------------------------------------

/** That a folder was rejected, or how much of what is in it. Nothing where all of it may be offered. */
function outSaid(path: string, entries: readonly LibraryEntry[], rejected: Rejected): string {
  const mark = folderMark(path, rejected)
  const count = mark === '' ? soundsAmong(entries.filter((entry) => rejected.by(entry))) : 0
  return count === 0 ? mark : ` ${count} of these ${count === 1 ? 'was' : 'were'} rejected.`
}

/** The folders that have the most of it, a line for each, and how many more there are. */
function packLines(
  { path: root }: LibraryFolder,
  lying: readonly Lying[],
  most: number,
  rejected: Rejected,
): string[] {
  const { packs, left } = packsIn(lying, most)
  const others = new Set(left.flatMap(({ entries }) => entries)).size
  return [
    ...packs.map(({ path, entries }) => {
      const out = outSaid(pathOf(root, path), entries, rejected)
      return `${path || 'in none of them'}: ${contentsSaid(entries)}${out === '' ? '' : `.${out}`}`
    }),
    ...(left.length === 0
      ? []
      : [`${counted(left.length, 'smaller folder')} with ${counted(others, 'sound')} in all`]),
  ]
}

async function folderSaid(
  library: ToolLibrary,
  folder: LibraryFolder,
  most: number,
  rejected: Rejected,
): Promise<string> {
  const lying = await lyingIn(library, { folder: folder.id })
  const entries = entriesOf(lying)
  const said = [
    `${pathSaid(folder.path)} has ${contentsSaid(entries)}.${outSaid(folder.path, entries, rejected)}`,
    ...stateSaid(folder),
  ]
  // Of one that was rejected nobody has to know what else is in it.
  const isOut = rejected.inFolder(folder.path).length > 0
  const lines = isOut ? [] : packLines(folder, lying, most, rejected)
  if (lines.length === 0) return said.join(' ')
  return headed([...said, 'The folders in it with the most:'].join(' '), lines)[0]
}

/** Whether there is nothing in a folder, and nothing to do about that. */
const isEmpty = (folder: LibraryFolder): boolean =>
  folder.sounds + folder.instruments === 0 && stateSaid(folder).length === 0

async function overview(library: ToolLibrary, host: ToolHost): Promise<ToolAnswer> {
  const folders = library.folders()
  const empty = folders.filter(isEmpty)
  const told = folders.filter((folder) => !empty.includes(folder))
  const share = Math.floor(PACKS.all / told.length)
  const most = Math.min(PACKS.most, Math.max(PACKS.least, share))
  const rejected = await rejectedIn(host)
  const said = await Promise.all(told.map((folder) => folderSaid(library, folder, most, rejected)))
  return {
    text: [
      ...rejected.unread,
      ...said,
      ...emptySaid(empty),
      ...knownSaid(host),
      'sound_folders with "in" tells what one of these has for a piece, and find_sounds looks for a sound in all of them.',
    ].join('\n\n'),
    data: {
      folders: folders.map(({ path, sounds, loops, instruments, waiting, there, older }) => ({
        ...{ path, sounds, loops, instruments, waiting, there },
        ...(older && { older: older.files }),
      })),
    },
  }
}

// --- One of them ---------------------------------------------------------------------------------

/** Sounds that have something alike, by their names in order. A name is what a piece calls a sound by, so it is told whole. */
type Group = readonly [alike: string, names: readonly string[]]

interface Groups {
  readonly loops: readonly Group[]
  readonly beds: readonly Group[]
  readonly hits: readonly Group[]
}

/** One for all names: `localeCompare` makes one for every two, which takes seconds where there are many. */
const COLLATOR = new Intl.Collator('en', { numeric: true })
/** By their letters, and 2 before 10. */
const inOrder = (a: string, b: string): number => COLLATOR.compare(a, b)

function groupsOf(sounds: readonly LibrarySound[]): Groups {
  const [loops, beds, hits]: (readonly [alike: string, name: string])[][] = [[], [], []]
  for (const sound of sounds) {
    const { name, family } = sound
    const loop = loopOf(sound)
    if (loop === undefined) hits.push([family.value, name])
    else if (loop === 'bed') beds.push([family.value, name])
    else loops.push([beatAndKey(loop), name])
  }
  const grouped = (all: readonly (readonly [alike: string, name: string])[]): Group[] =>
    tallied(all, ([alike]) => alike).map(([alike, of]) => [
      alike,
      of.map(([, name]) => name).sort(inOrder),
    ])
  return { loops: grouped(loops), beds: grouped(beds), hits: grouped(hits) }
}

function groupLine([alike, names]: Group, most: number): string {
  const told = names.slice(0, most).map((name) => JSON.stringify(name))
  const more = names.length - told.length
  if (more > 0 && told.length > 0) told.push(`${more} more`)
  return `${alike} (${names.length})${told.length === 0 ? '' : `: ${listed(told)}`}`
}

/** The largest groups, in the order of what is alike in them, and how many are in none of these. */
function groupLines(groups: readonly Group[], most: number, others: string): string[] {
  const largest = groups.slice(0, GROUPS)
  const left = groups.slice(GROUPS).reduce((sum, [, { length }]) => sum + length, 0)
  return [
    ...largest.sort(([a], [b]) => inOrder(a, b)).map((group) => groupLine(group, most)),
    ...(left === 0 ? [] : [`${left} more, ${others}`]),
  ]
}

/** The folders inside it with how much is in each, where it has several. */
function insideSaid(lying: readonly Lying[]): string[] {
  const { packs, left } = packsIn(lying, PACKS.most)
  const folders = packs.flatMap(({ path, entries }) => (path ? [`${path} ${entries.length}`] : []))
  if (folders.length < 2) return []
  const all = [...folders, ...(left.length > 0 ? [`${left.length} more`] : [])]
  return [`Its folders: ${all.join(', ')}.`]
}

/** What a place has for a piece, with as many names of each group as there is room for. */
function hasSaid(
  lineOf: (entry: LibraryEntry) => string,
  { loops, beds, hits }: Groups,
  instruments: readonly LibraryEntry[],
  lying: readonly Lying[],
): string {
  const told = instruments.slice(0, INSTRUMENTS).map(lineOf)
  const others = instruments.length - told.length
  const instrumentLines = [...told, ...(others > 0 ? [`${others} more`] : [])]
  const inside = insideSaid(lying)
  let said = ''
  for (const most of NAMES) {
    said = [
      ...headed(
        'Loops, by their tempo and key:',
        groupLines(loops, most, 'at other tempos or in other keys'),
      ),
      ...headed(
        'What goes on, with no beat that is known:',
        groupLines(beds, most, 'of other kinds'),
      ),
      ...headed('Single sounds:', groupLines(hits, most, 'of other kinds')),
      ...headed('Instruments:', instrumentLines),
      ...inside,
    ].join('\n\n')
    if (said.length <= LETTERS) break
  }
  return said
}

/**
 * What `allow` brings one of these back by, and nothing else: its name, and its
 * id where that is no name to it, or that of more that is out. Another folder
 * can have one of that name, and so can what comes with the package.
 */
async function alone({ id, name }: LibraryEntry, host: ToolHost): Promise<string> {
  const read = await readRejections({ allow: [name], when: '' }, host)
  const again = 'wrong' in read ? [] : (read.again ?? [])
  return again.length === 1 && again[0].id === id ? name : id
}

/**
 * What was left out of a place, by the names that it is allowed again by. No
 * search tells them, and whoever wants one of these back asks for the place.
 * Nothing where all of them are named already.
 */
async function outNamed(
  entries: readonly LibraryEntry[],
  out: LeftOut,
  rejected: Rejected,
  room: number,
  host: ToolHost,
): Promise<string[]> {
  if (namesEach(entries, out)) return []
  const { loops, beds, hits } = groupsOf(soundsOf(entries))
  const sounds = [...loops, ...beds, ...hits]
  const instruments = entries
    .filter(isInstrument)
    .map(({ name }) => name)
    .sort(inOrder)
  // What a model turned down is taken back in another way, which is told before this. What is
  // offered from another folder is not offered from this one for its name.
  const theirs = new Map(
    entries
      .filter((entry) => rejected.all(entry).some(isTheirs))
      .map((entry) => [entry.name, entry] as const),
  )
  const [one] = [...sounds.flatMap(([, names]) => names), ...instruments].flatMap(
    (name) => theirs.get(name) ?? [],
  )
  const back = one ? `. ${allowCall([await alone(one, host)])} offers one of them alone:` : ':'
  let said: string[] = []
  for (const most of NAMES) {
    said = headed(`Rejected, by name${back}`, [
      ...groupLines(sounds, most, 'of other kinds'),
      ...(instruments.length > 0 ? [groupLine(['instrument', instruments], most)] : []),
    ])
    if (said.join('').length <= room) break
  }
  return said
}

/** Whether something may be offered from where it lies. A sound that is in two folders can be rejected in one of them. */
const isLeft = ({ entry, place }: LyingIn, rejected: Rejected): boolean =>
  !rejected.by(entry) && rejected.left({ ...entry, places: [place] }).places.length > 0

/** Each of these by where it lies in the folder that was asked for, before any other place that has it as well. */
function asHere(lying: readonly LyingIn[]): LibraryEntry[] {
  const here = new Map<LibraryEntry, LibraryEntry>()
  for (const { entry, place } of lying) {
    if (here.has(entry)) continue
    here.set(entry, { ...entry, places: [place, ...entry.places.filter((its) => its !== place)] })
  }
  return [...here.values()]
}

/** What leads a piece to a sound: its name, or its id where something else is called so as well. */
async function nameOrId(
  { id, name }: LibraryEntry,
  library: ToolLibrary,
  rejected: Rejected,
): Promise<string> {
  const its = await entryNamed(library, name, (entry) => rejected.by(entry) !== undefined)
  const isAlone = its && 'entry' in its && its.entry.id === id && its.said === undefined
  return isAlone ? name : id
}

async function onePlace(
  library: ToolLibrary,
  within: Within,
  asked: string,
  host: ToolHost,
): Promise<ToolAnswer> {
  const rejected = await rejectedIn(host)
  const lying = await lyingIn(library, within)
  const entries = entriesOf(lying)
  // Two that were named can be called the same, and a folder can lie in several of them that is asked for by its
  // name alone. Then it is said of which each thing is so.
  const around = new Set(lying.map(({ place }) => place.folder))
  const isNamed = (id: string): boolean => within.folder !== undefined && isAmong(within, id)
  const named = library.folders().filter(({ id }) => around.has(id) || isNamed(id))
  const state = named.flatMap((folder) =>
    stateSaid(folder).map((said) =>
      named.length === 1 ? said : `Of ${pathSaid(folder.path)}: ${said}`,
    ),
  )
  if (entries.length === 0) {
    // What was asked for can be a folder in one that was named, which has others.
    const paths = within.path || named.length === 0 ? [asked] : named.map(({ path }) => path)
    const empty = `${listed(paths.map(pathSaid))} ${paths.length === 1 ? 'has' : 'have'} no sounds.`
    return { text: [empty, ...state].join(' '), data: dataOf([], []) }
  }

  const places = tallied(lying, ({ at }) => at).map(([at]) => at)
  const has = contentsSaid(entries)
  const called = within.whole || within.path === '' ? 'are called' : 'have names with'
  const heading =
    places.length === 1
      ? `${pathSaid(places[0])} has ${has}.`
      : `${places.length} folders ${called} ${quoted(asked)}: ${listedShort(places.map(pathSaid))}. Together they have ${has}.`

  const leftLying = lying.filter((each) => isLeft(each, rejected))
  const left = entriesOf(leftLying)
  // A folder can have tens of thousands: each of them looked for in the whole list takes seconds.
  const isTold = new Set(left)
  const others = entries.filter((entry) => !isTold.has(entry))
  const out = leftOutOf(others, { ...rejected, all: (its) => rejected.anywhere(its) })
  const isFew = left.length <= FEW
  const groups = groupsOf(soundsOf(left))
  const lineOf = (entry: LibraryEntry): string =>
    `${entryLine(library, entry)}${recordingsMark(entry, rejected)}`
  const lines = asHere(leftLying)
  const told = isFew
    ? lines.map((entry) => `- ${lineOf(entry)}`).join('\n')
    : hasSaid(lineOf, groups, lines.filter(isInstrument), leftLying)
  const [first] = isFew ? [] : [...groups.loops, ...groups.beds, ...groups.hits]
  const one = first && soundsOf(left).find(({ name }) => name === first[1][0])
  const example = one ? await nameOrId(one, library, rejected) : left.at(0)?.id
  const usage = (sound: string): string =>
    `A part plays one with ${JSON.stringify({ sound })}. find_sounds with ${JSON.stringify({ in: asked })} looks for a sound among these, and says what has to be changed of a loop for a piece. describe_sounds has all that is known of any.`
  return {
    text: [
      ...rejected.unread,
      [heading, ...state].join(' '),
      ...(left.length === 0 ? [] : [told]),
      ...leftOutSaid(out),
      ...(await outNamed(
        others,
        out,
        rejected,
        Math.max(LETTERS_OUT, LETTERS - told.length),
        host,
      )),
      ...(example === undefined ? [] : [usage(example)]),
    ].join('\n\n'),
    data: dataOf(entries, places),
  }
}

const isInstrument = ({ type }: LibraryEntry): boolean => type === 'instrument'

const dataOf = (entries: readonly LibraryEntry[], places: readonly string[]): JsonObject => {
  const sounds = soundsOf(entries)
  return {
    ...{ places: [...places], sounds: sounds.length },
    loops: sounds.filter(({ loop }) => loop.value).length,
    instruments: entries.length - sounds.length,
  }
}

async function soundFolders({ in: asked }: Asked, host: ToolHost): Promise<ToolAnswer> {
  const { library } = host
  if (!library) return refused("There is no library of a person's own sounds here.")
  await library.refresh()
  if (namedFolders(library).length === 0) return { text: noFolders(host), data: { folders: [] } }
  if (asked === undefined || asked.trim() === '') return overview(library, host)
  const place = await placeNamed(library, asked)
  if ('within' in place) return onePlace(library, place.within, asked, host)
  return refused(noPlace(asked, place.near))
}

export const soundFoldersTool: HeadlessTool = {
  name: 'sound_folders',
  title: "Look through the person's sounds",
  description: [
    'Tells what there is in the person\'s own library of sounds: every folder that was named, with the packs in it that have the most, and how many of their loops share one tempo and key. With "in", one folder or pack: its loops by their tempo and key, its single sounds by their kind, and its instruments.',
    'Look here before you write a piece from their sounds. Loops of one pack were made to go together, and a piece stands best on what is there at one tempo and in one key.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      in: {
        type: 'string',
        description: 'A folder by its path or by its name alone, such as the name of a pack.',
      },
    },
    additionalProperties: false,
  },
  reach: 'read',
  run: (args, host) => soundFolders(args, host),
}
