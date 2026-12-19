// What there is to say of the folders of a person's library: how much is in
// one, how far it is with reading them, and which this computer has that
// nobody named yet.

import { keyName, rootName } from '../../library/entry'
import { type LoopFacts } from '../../library/fit'
import { loopOf } from '../../library/loop'
import { type LibraryEntry, type LibrarySound } from '../../library/types'
import { amount, counted } from '../say'
import { listedShort } from '../report/say'
import { type ToolHost } from './host'
import { type LibraryFolder, type LibraryScan, namedFolders } from './library'

/** How many kinds of sound are named with their number. */
const KINDS = 5
/** How many of the folders that a computer has are named. */
const KNOWN = 6
/** How many are named of those that have nothing in them. */
const EMPTY = 3

/** A path as it is taken again, so it is never cut off. */
export const pathSaid = (path: string): string => JSON.stringify(path)

/** How often each is there, the most first. */
export function tallied<T>(all: readonly T[], of: (one: T) => string): [name: string, of: T[]][] {
  const groups = new Map<string, T[]>()
  for (const one of all) {
    const name = of(one)
    const group = groups.get(name)
    if (group) group.push(one)
    else groups.set(name, [one])
  }
  return [...groups].sort(([, a], [, b]) => b.length - a.length)
}

export const soundsOf = (entries: readonly LibraryEntry[]): LibrarySound[] =>
  entries.flatMap((entry) => (entry.type === 'sound' ? [entry] : []))

/** What loops have to have alike to go together as they are. */
export function beatAndKey({ tempo: bpm, key, keyRoot }: LoopFacts): string {
  const tempo = bpm === undefined ? 'tempo not known' : `${amount(Math.round(bpm))} BPM`
  if (key === null) return `${tempo}, drums`
  if (key) return `${tempo} in ${keyName(key)}`
  return keyRoot === undefined ? `${tempo}, key not known` : `${tempo} in ${rootName(keyRoot)}`
}

/** The tempo and the key of a loop whose tempo is known. */
const ifKnown = (sound: LibrarySound): string[] => {
  const loop = loopOf(sound)
  return loop === undefined || loop === 'bed' || loop.tempo === undefined ? [] : [beatAndKey(loop)]
}

/** What there is in a folder: how many, how many of them go round, and of which kinds. */
export function contentsSaid(entries: readonly LibraryEntry[]): string {
  const sounds = soundsOf(entries)
  const loops = sounds.filter(({ loop }) => loop.value)
  const [most] = tallied(loops.flatMap(ifKnown), (said) => said)
  // Two loops that go together can be chance, and from here on it is what a piece can be made of.
  const common = most && most[1].length > 2 ? ` (${most[1].length} at ${most[0]})` : ''
  const families = tallied(sounds, ({ family }) => family.value)
  const instruments = entries.length - sounds.length
  if (entries.length === 0) return 'no sounds'
  return [
    [
      ...(sounds.length === loops.length ? [] : [counted(sounds.length, 'sound')]),
      ...(loops.length === 0
        ? []
        : [
            `${counted(loops.length, 'loop')}${sounds.length === loops.length ? '' : ' among them'}${common}`,
          ]),
      ...(instruments === 0 ? [] : [counted(instruments, 'instrument')]),
    ].join(', '),
    ...(families.length === 0
      ? []
      : [
          listedShort(
            families.map(([name, { length }]) => `${name} ${length}`),
            KINDS,
          ),
        ]),
  ].join(': ')
}

/** How far it is with files that were not read yet. */
export function scanSaid({ folder, doing, done, total }: LibraryScan): string {
  if (doing === 'waiting') {
    return `${counted(total - done, 'file')} of ${pathSaid(folder)} wait to be read. add_sounds with that folder goes on with it.`
  }
  const files = total > 0 ? `${done} of ${counted(total, 'file')}` : counted(done, 'file')
  return `${pathSaid(folder)} is still being read, ${files} so far, so there can be more later.`
}

/** About how long something takes, in seconds: nobody knows it any better before it is done. */
function aboutSaid(seconds: number): string {
  if (seconds < 60) return 'less than a minute'
  const minutes = Math.ceil(seconds / 60)
  return minutes < 90
    ? `about ${counted(minutes, 'minute')}`
    : `about ${Math.round(minutes / 60)} hours`
}

/** What a search or a piece says once of the folders that an older version has read, in one line. */
export function olderSaid(folders: readonly LibraryFolder[]): string[] {
  const older = folders.flatMap(({ path, older }) => (older ? [{ path, ...older }] : []))
  if (older.length === 0) return []
  const time = aboutSaid(older.reduce((sum, { seconds }) => sum + seconds, 0))
  const paths = listedShort(older.map(({ path }) => pathSaid(path)))
  return [
    older.length === 1
      ? `An older live-mix has read ${paths}, so what is said of its sounds can be another thing today. add_sounds with it hears them again, in ${time}.`
      : `An older live-mix has read ${paths}, so what is said of their sounds can be another thing today. add_sounds with each of them hears them again, in ${time} for all.`,
  ]
}

/** What is to be known of a folder before what is in it, in a sentence of its own. */
export function stateSaid({ there, scanning, waiting, lookedMs, older }: LibraryFolder): string[] {
  if (!there) {
    return [
      'It is not there now, so nothing in it can be played. Perhaps its disk is not connected.',
    ]
  }
  if (scanning) return ['It is still being read, so there can be more later.']
  if (waiting > 0) {
    return [
      `${counted(waiting, 'file')} in it wait to be read. add_sounds with it goes on with that.`,
    ]
  }
  if (lookedMs === null) {
    return ['It was never looked through to its end. add_sounds with it does that.']
  }
  if (!older) return []
  const [were, them] = older.files === 1 ? ['was', 'it'] : ['were', 'them']
  return [
    `${counted(older.files, 'file')} in it ${were} read by an older live-mix, in another way than now. add_sounds with it reads ${them} again, in ${aboutSaid(older.seconds)}.`,
  ]
}

/** The folders that have nothing in them, in one line. */
export function emptySaid(empty: readonly LibraryFolder[]): string[] {
  const paths = empty.map(({ path }) => pathSaid(path))
  if (paths.length < 2) return paths.map((path) => `${path} has no sounds.`)
  return [`${paths.length} folders have no sounds: ${listedShort(paths, EMPTY)}.`]
}

/** The way from a folder to one that is in it, from the first slash on. Undefined where it is in another. */
const wayFrom = (over: string, path: string): string | undefined => {
  const way = path.startsWith(over) ? path.slice(over.length) : undefined
  return way !== undefined && /^$|^[\\/]/.test(way) ? way : undefined
}

/**
 * A way through folders that are called by what kind of thing is in them. All
 * the sounds of a program lie at the end of it, and one pack of them alone lies
 * in a folder with a name of its own.
 */
const ALL_OF_IT = /^(?:[\\/](?:audio|library|loops|packs|samples|sounds))*[\\/]?$/i

/** The folders with sounds that this computer has and nobody named, in a sentence of their own. */
export function knownSaid({ knownFolders, library }: ToolHost): string[] {
  const named = namedFolders(library).map(({ path }) => path)
  const isAdded = (path: string): boolean =>
    named.some((each) => {
      const inside = wayFrom(path, each)
      return wayFrom(each, path) !== undefined || (inside !== undefined && ALL_OF_IT.test(inside))
    })
  const known = (knownFolders?.() ?? []).filter(({ path }) => !isAdded(path))
  const all = known.map(({ name, path }) => `${name} (${path})`)
  return all.length === 0
    ? []
    : [
        `This computer has more that nobody added yet: ${listedShort(all, KNOWN)}. add_sounds takes such a folder.`,
      ]
}

/** What to do where nobody has named a folder yet. */
export function noFolders({ knownFolders }: ToolHost): string {
  const known = (knownFolders?.() ?? []).map(({ name, path }) => `${name} (${path})`)
  return [
    "None of the person's own sounds are in the library yet. add_sounds takes a folder of them.",
    ...(known.length === 0 ? [] : [`This computer has ${listedShort(known, KNOWN)}.`]),
  ].join(' ')
}
