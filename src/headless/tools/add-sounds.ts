// The tool that takes a folder of a person's into their library. Each file is
// listened to once, so a folder with thousands takes minutes, and the client of
// a server waits for less than one. So the reading goes on by itself, and the
// next call for the same folder waits for the same reading. A folder is never
// written to: what is known of it is kept in the library's own folder.

import { type JsonObject } from '../../core/json'
import { listed } from '../names'
import { messageOf, quoted } from '../say'
import { type ToolHost } from './host'
import { type LibraryFound, namedFolders, type ToolLibrary } from './library'
import { type HowFar, type Making } from './making'
import { lyingIn, placeNamed } from './packs'
import { type Rejected } from './rejected'
import { namingFolder, takingFolderOut } from './rejections-follow'
import { rejectedIn } from './rejections-kept'
import { nameOfFolder, rootsOf } from './roots'
import { farSaid, foundSaid, hasSounds, howFar, nextSaid, WAITS } from './say-added'
import { knownSaid, pathSaid } from './say-folders'
import { rejectCall } from './say-rejected'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'

interface Asked {
  readonly folder: string
  readonly forget?: boolean
}

// --- How a folder is named ----------------------------------------------------------------------

/** A text between quotes, as a terminal, a program or a message has them. */
const QUOTED = /^(?:"(.*)"|'(.*)'|`(.*)`|“(.*)”|‘(.*)’)$/s
/** What leads somewhere by itself: from the top of a disk, or from the home folder. */
const WHOLE = /^(?:[\\/]|[a-z]:|~(?=$|[\\/]))/i
/** What leads to another computer, in quotes or not. */
const LINK = /^\W*(?!file:)[a-z][a-z\d+.-]+:\/\//i

/** The folder a person means, without the quotes round it and the slash behind it. */
function folderNamed(written: string): string {
  const text = written.trim()
  const inside = QUOTED.exec(text)?.slice(1).join('')
  // Of "/" and of "C:\" the slash is all there is.
  return (inside?.trim() ?? text).replace(/([^\\/:])[\\/]+$/, '$1')
}

/** Whether a folder of the library is the one that was written. Which home folder a ~ stands for only the library knows. */
const isAt = (path: string, written: string): boolean =>
  path === written || (/^~[\\/]/.test(written) && path.endsWith(written.slice(1)))

// --- What is being read ---------------------------------------------------------------------------

/** A folder from when it was asked for until somebody has heard what came of it. */
interface Reading {
  /** What it goes by while it is made. No piece and no sound is called so. */
  readonly name: string
  /** As it was asked for, and by its whole path once the library has told that. */
  folder: string
  /** Whether the library has begun with it. */
  isBegun: boolean
  hasEnded: boolean
  /** What it came to, where it ended well. */
  found?: LibraryFound
  /** What there is to say then of what was rejected in a folder. */
  unkept?: readonly string[]
  /** Whether a call has taken the folder out of the library meanwhile. */
  isTakenOut: boolean
}

/** The readings of each host, by their names. A folder can be named in several ways, and only the library knows that they are one. */
const readings = new WeakMap<Making, Map<string, Reading>>()

function readingsOf({ making }: ToolHost): Map<string, Reading> {
  const all = readings.get(making) ?? new Map<string, Reading>()
  readings.set(making, all)
  return all
}

const nameOf = (folder: string): string => `folder ${folder}`

/** The reading of a folder, by the name it was asked for by or by its whole path. */
function readingOf(folder: string, host: ToolHost): Reading | undefined {
  const all = readingsOf(host)
  return all.get(nameOf(folder)) ?? [...all.values()].find((reading) => reading.folder === folder)
}

/** The reading is over for everybody: what it came to was told, or is of no use any more. */
function letGo(reading: Reading, host: ToolHost): void {
  const all = readingsOf(host)
  if (all.get(reading.name) === reading) all.delete(reading.name)
}

/** Whether the library is at it, or comes to it. One whose call was ended before it began never ends. */
const isGoingOn = ({ name, hasEnded }: Reading, { making }: ToolHost): boolean =>
  !hasEnded && making.has(name)

/** Whether the library is at something. It reads one folder after the other. */
const isBusy = (library: ToolLibrary, host: ToolHost): boolean =>
  namedFolders(library).some(({ scanning }) => scanning) ||
  [...readingsOf(host).values()].some((reading) => isGoingOn(reading, host))

/** What two looks through one folder came to, for whoever has heard of neither. */
const together = (first: LibraryFound, then: LibraryFound): LibraryFound => ({
  ...then,
  read: first.read + then.read,
  again: (first.again ?? 0) + (then.again ?? 0),
  changed: (first.changed ?? 0) + (then.changed ?? 0),
  known: Math.max(0, then.known - first.read),
  seconds: first.seconds + then.seconds,
})

// --- Adding -------------------------------------------------------------------------------------------

async function added(
  folder: string,
  library: ToolLibrary,
  host: ToolHost,
  run: ToolRun,
): Promise<ToolAnswer> {
  const { making } = host
  const before = readingOf(folder, host)
  const isGoing = before && isGoingOn(before, host)
  if (before && !isGoing) {
    making.stop(before.name)
    letGo(before, host)
  }
  const hasToWait = isBusy(library, host)
  // One that ended unheard is as old as it is, and a person can have put more into the folder since. So it is looked
  // through once more. Where that has to wait for another one, what is known by now is told at once.
  if (before?.found && hasToWait) {
    return done(before.found, before, host, await rejectedIn(host), true)
  }
  const reading: Reading = isGoing
    ? before
    : { name: nameOf(folder), folder, isBegun: false, hasEnded: false, isTakenOut: false }
  readingsOf(host).set(reading.name, reading)

  const make = async ({ signal, onProgress }: Required<ToolRun>): Promise<LibraryFound> => {
    onProgress(0, hasToWait ? WAITS : 'its files are looked for')
    try {
      const { found, unkept } = await namingFolder(host, () =>
        library.add(folder, {
          signal,
          onProgress(scan) {
            reading.folder = scan.folder
            reading.isBegun = true
            onProgress(...howFar(scan))
          },
        }),
      )
      reading.unkept = unkept
      reading.found = before?.found ? together(before.found, found) : found
      return reading.found
    } finally {
      reading.hasEnded = true
    }
  }

  try {
    const outcome = await making.order({ name: reading.name, content: '', make }, run)
    if ('howFar' in outcome) return notYet(folder, reading, outcome.howFar, library)
    letGo(reading, host)
    return done(outcome.made, reading, host, await rejectedIn(host))
  } catch (error) {
    if (run.signal?.aborted) throw error
    letGo(reading, host)
    return reading.isTakenOut
      ? refused(
          `${pathSaid(reading.folder)} is not read any more: another call asked to take it out of the library. Its files are where they were.`,
        )
      : notAdded(folder, reading, messageOf(error), library, host)
  }
}

/** What a folder came to, now or while nobody waited for it, and what there is to do with it. */
function done(
  found: LibraryFound,
  { unkept = [] }: Reading,
  host: ToolHost,
  rejected: Rejected,
  isFromBefore = false,
): ToolAnswer {
  const next = hasSounds(found)
    ? [nextSaid(found.folder)]
    : [
        `It stays in the library, and add_sounds looks through it again when there is more in it. ${JSON.stringify({ folder: found.folder, forget: true })} takes it out again.`,
        ...knownSaid(host),
      ]
  return {
    text: [
      ...foundSaid(found, rejected),
      ...(isFromBefore
        ? [
            'That was while no call waited for it. A file that was put into it since then is not in the library yet: another folder is being read now, and once that is done add_sounds takes it in.',
          ]
        : []),
      'The folder was only read. Nothing in it was written, moved or copied.',
      ...unkept,
      ...next,
    ].join('\n'),
    data: { ...found } as unknown as JsonObject,
  }
}

function notYet(
  folder: string,
  reading: Reading,
  { done, said }: HowFar,
  library: ToolLibrary,
): ToolAnswer {
  const isKnown = namedFolders(library).some(
    ({ path, there, lookedMs }) => there && lookedMs !== null && isAt(path, folder),
  )
  const [state, what] = reading.isBegun
    ? ['is not read to its end yet', 'was read already']
    : isKnown
      ? ['is in the library, and is not looked through again yet', 'was found in it before']
      : ['is not looked through yet']
  const there = what
    ? ` What ${what} can be found with find_sounds and sound_folders, and can be played.`
    : ''
  return {
    text: [
      `${pathSaid(reading.folder)} ${state}: ${farSaid(said, library)}`,
      `It goes on by itself.${there}`,
      `To hear what came of it, call add_sounds again with ${JSON.stringify({ folder })}: that waits for the rest, and reads nothing twice. ${JSON.stringify({ folder, forget: true })} stops it and takes the folder out of the library.`,
    ].join('\n'),
    data: { reading: reading.folder, done },
  }
}

/** Why a folder was not read, in the words of the library, and what would be right. */
function notAdded(
  folder: string,
  { isBegun }: Reading,
  said: string,
  library: ToolLibrary,
  host: ToolHost,
): ToolAnswer {
  // The library names a folder that is not there by its whole path. Another one can end as a path from the home folder does.
  const away = library
    .folders()
    .find(({ path, there }) => !there && (path === folder || said.includes(`"${path}"`)))
  if (away && !isBegun) {
    return refused(
      `${said} The library has it from before and keeps what it knows of it, so its sounds can be played as soon as it is there again. ${JSON.stringify({ folder: away.path, forget: true })} takes it out of the library.`,
    )
  }
  // The library names a wrong folder by its whole path, whatever it begins with in the call. These have no name in it.
  const isWrong =
    /^(?:~|\.{0,2})$/.test(folder) || said.includes(`${folder.replace(/^[~.](?=[\\/])/, '')}"`)
  return refused(
    [said, ...ledFrom(folder), ...(isWrong && !isBegun ? knownSaid(host) : [])].join(' '),
  )
}

/** Where a path led that begins nowhere. Whoever sent it does not know the folder that this program was started in. */
const ledFrom = (folder: string): string[] =>
  folder === '' || WHOLE.test(folder)
    ? []
    : [
        `${quoted(folder)} is no whole path, so it was looked for from the folder that this program was started in. Name it from the top of the disk or from the home folder, as in "~/Music/Samples".`,
      ]

// --- Taking it out -------------------------------------------------------------------------------------

async function takenOut(folder: string, library: ToolLibrary, host: ToolHost): Promise<ToolAnswer> {
  const before = namedFolders(library)
  const reading = readingOf(folder, host)
  const { folder: path = folder } = reading ?? {}
  const isGoing = reading !== undefined && isGoingOn(reading, host)
  if (reading) {
    reading.isTakenOut = true
    host.making.stop(reading.name)
    letGo(reading, host)
  }
  const stopped = isGoing ? ['Its reading was stopped, and add_sounds goes on with it.'] : []
  const pathsNow = (): string[] => namedFolders(library).map((each) => each.path)
  let unkept: readonly string[] = []
  try {
    unkept = await takingFolderOut(host, () => library.forget(path))
  } catch (error) {
    const isThere = pathsNow().includes(path)
    // One whose files were not all found yet never was in the library, and now it does not get there.
    if (!isGoing || isThere) {
      const said = messageOf(error)
      const inside = isThere ? undefined : await insideSaid(library, folder)
      return refused(
        inside ?? [said, ...stopped, ...ledFrom(folder), ...thoseIn(library, said)].join(' '),
      )
    }
  }
  const left = pathsNow()
  // Only the library knows the whole path, and whether it is read under that. Another call can have taken out one as well.
  const gone = before.filter((each) => !left.includes(each.path))
  const { path: forgotten = path, scanning = false } =
    gone.find((each) => isAt(each.path, path)) ?? gone.at(0) ?? {}
  return {
    text: [
      `${pathSaid(forgotten)} is out of the library${isGoing || scanning ? ', and its reading was stopped' : ''}.`,
      'Its files are where they were, and nothing in them was changed. What was said of its sounds is kept, in case it is added again.',
      left.length === 0
        ? 'No folder is left in the library.'
        : `Still in the library: ${listed(left.map(pathSaid))}.`,
      ...unkept,
    ].join(' '),
    data: { forgotten, left },
  }
}

/** The one folder that a name or a path leads to inside those of the library, and which of those it lies in. */
async function insideOf(
  library: ToolLibrary,
  asked: string,
): Promise<{ readonly path: string; readonly over: string } | undefined> {
  const place = await placeNamed(library, asked)
  if (!('within' in place) || !place.within.whole) return undefined
  const all = await lyingIn(library, place.within)
  const first = all.at(0)
  if (!first || all.some(({ at }) => at !== first.at)) return undefined
  return { path: first.at, over: rootsOf(library).get(first.place.folder) ?? first.at }
}

/**
 * What is said of a folder that lies in one of the library, such as a pack.
 * Whoever would have that out is told first how nothing in it is offered: with
 * the folder that was named to the library all that lies beside it goes too.
 */
async function insideSaid(library: ToolLibrary, asked: string): Promise<string | undefined> {
  const its = await insideOf(library, asked)
  if (!its) return undefined
  const { path, over } = its
  const name = nameOfFolder(path)
  const isKnownByName = (await insideOf(library, name))?.path === path
  return [
    `${pathSaid(asked)} lies inside a folder of the library, and cannot be taken out by itself.`,
    `So that nothing in it is offered any more: ${rejectCall(isKnownByName ? name : path, true)}.`,
    `Only ${pathSaid(over)} as a whole can be taken out.`,
  ].join(' ')
}

/** The folders that the library has, where they were not told already. */
function thoseIn(library: ToolLibrary, said: string): string[] {
  const paths = namedFolders(library).map((each) => pathSaid(each.path))
  return paths.every((path) => said.includes(path)) ? [] : [`In the library: ${listed(paths)}.`]
}

// --- The tool --------------------------------------------------------------------------------------------

async function addFolder(
  { folder: written, forget = false }: Asked,
  host: ToolHost,
  run: ToolRun,
): Promise<ToolAnswer> {
  const { library } = host
  if (!library) return refused("There is no library of a person's own sounds here.")
  if (LINK.test(written)) {
    return refused(
      `${quoted(written)} is a link, and a folder is on this computer. fetch_sounds gets what a link leads to, and adds that.`,
    )
  }
  await library.refresh()
  const folder = folderNamed(written)
  return forget ? takenOut(folder, library, host) : added(folder, library, host, run)
}

export const addSounds: HeadlessTool = {
  name: 'add_sounds',
  title: 'Add a folder of sounds',
  description: [
    "Takes a folder of the person's own into their library and reads what is in it: loops, single sounds, recordings, instruments, and the packs of other programs. From then on find_sounds finds them, and a piece plays them. The folder is only read: nothing in it is ever written, moved or copied.",
    '{"folder":"~/Music/Samples"}',
    'Every file is listened to once, so a large folder takes minutes the first time. That can be longer than a call waits. Then the answer says how far it is, the reading goes on by itself, and the same call again waits for the rest. A folder that is in the library already is looked through again, and only what is new or changed in it is read.',
    'This takes a folder out of the library. Its files stay where they are:',
    '{"folder":"~/Music/Samples","forget":true}',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      folder: {
        type: 'string',
        description:
          'The folder by its whole path, or from the home folder: "/home/me/Packs", "~/Music/Samples". All folders inside it are read as well.',
      },
      forget: {
        type: 'boolean',
        description:
          'Takes the folder out of the library, and stops its reading if it is being read. No file is deleted.',
      },
    },
    required: ['folder'],
    additionalProperties: false,
  },
  reach: 'open',
  run: (args, host, run) => addFolder(args as unknown as Asked, host, run),
}
