// What the tools stand on at a person's computer: threads that render, a folder
// that what is made is kept in, the sounds the person has, and the files that a
// call names by where they are.
//
// Nothing of it is there before it is needed. Whoever only lists the tools
// starts no thread and makes no folder. The library is opened when something is
// asked of it, and one that cannot be opened stops those alone who ask.

import { randomUUID } from 'node:crypto'
import { lstat, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, parse, resolve } from 'node:path'

import { version } from '../../package.json'
import { setAssetReader } from '../dsp/assets'
import { HeldRenders } from '../headless/piece'
import { type FileAudio, type FileRun, type InFolder, type ToolHost } from '../headless/tools/host'
import { type FetchOrder, type FetchSounds, type ToolLibrary } from '../headless/tools/library'
import { Making } from '../headless/tools/making'
import { SoundLibrary } from '../library/library'
import { readFromDisk } from './files'
import { gamesIn } from './games'
import { checkCredit, NAME as CREDIT, toBeSaid } from './library/credits'
import { decoderOf } from './library/decoder'
import { DiskLibrary, type LibraryOptions } from './library/disk-library'
import { fetchLibrary, type FetchProgress } from './library/fetch-library'
import { isHidden } from './library/find-sound'
import { kindOf } from './library/kinds'
import { cannotBe, codeOf } from './library/lock'
import { home as homeOf, knownFolders, wholePath } from './library/places'
import {
  MOST_SECONDS,
  MOST_SOUND_BYTES,
  type Passed,
  Reader,
  type Taken,
} from './library/read-file'
import { clearLeft, takeIn, type TakeInOptions, type TakenIn } from './library/take-in'
import { OutputFolder } from './output'
import { Pool, type PoolOptions } from './pool'
import { diskRecords } from './records'

// The parts of a piece are rendered on threads, and it is mixed on this one. Who
// has the files of the package in other places sets another reader after this.
setAssetReader(readFromDisk)

/** Where a host keeps things, and how it works. */
export interface NodeHostOptions {
  /** The folder where what is made is kept. */
  readonly out: string
  /** How long a call waits for what it makes, in milliseconds. Infinity for a caller that has all the time there is. */
  readonly waitMs?: number
  /** Where the library is kept, and what a person said: `LIVE_MIX_HOME` or `~/.live-mix` unless given. */
  readonly home?: string
  /** The whole path of ffmpeg, or null to start no other program. It is looked for unless given. */
  readonly ffmpeg?: string | null
  /** How the threads are run. */
  readonly pool?: PoolOptions
  /** The folder that the place of a file starts from where it is not written in full: the one the program was started in unless given. */
  readonly cwd?: string
}

/** What the tools stand on, until it is closed. */
export interface NodeHost extends ToolHost {
  /** Ends all that goes on: what is being made, what is read and fetched, and the threads. */
  close(): Promise<void>
}

/** Makes what the tools stand on at this computer. It starts and writes nothing by itself. */
export function nodeHost(options: NodeHostOptions): Promise<NodeHost> {
  const { waitMs, ffmpeg, cwd = process.cwd() } = options
  const closing = new AbortController()
  const { signal } = closing
  const making = new Making(waitMs)
  const workers = new Pool(options.pool)
  const works = new OutputFolder(options.out, version)
  const home = wholePath(options.home ?? homeOf())
  const library = onDemand({ home, workers, ffmpeg }, cwd)
  const reader = new Reader(workers, () => decoderOf(ffmpeg))
  const { openFile, hearFile } = filesFrom(cwd, reader, signal, library)
  return Promise.resolve({
    ...{ workers, works, making, library, openFile, hearFile },
    ...{ held: new HeldRenders(), liveMix: version, records: diskRecords(home) },
    openFolder: (place) => insideOf(wholeFrom(cwd, place)),
    wholePlace: (place) => wholeFrom(cwd, place),
    knownFolders: () => knownFolders().filter(({ there }) => there),
    fetchSounds: fetchingInto(works.folder, { ffmpeg, workers }, signal),
    games: gamesIn(works.folder, ffmpeg),
    async close() {
      const reason = new Error('The program was ended.')
      closing.abort(reason)
      making.close(reason)
      await library.close()
      await workers.close()
    },
  })
}

/** The whole path of a place as a person writes it: from their home where it begins with `~`, or else from a folder. */
export const wholeFrom = (folder: string, place: string): string =>
  /^~(?=$|[\\/])/.test(place) ? wholePath(place) : resolve(folder, place)

// --- The library ----------------------------------------------------------------------------------

/** Whether there is something at a path. Where the system cannot say, there is, and whoever opens it is told why. */
const isThere = (path: string): Promise<boolean> =>
  lstat(path).then(
    () => true,
    (error: unknown) => codeOf(error) !== 'ENOENT',
  )

/**
 * The library of this computer, opened when something is asked of it. While no
 * folder was ever named there is none, and a call that searches it begins none.
 * It has all that the tools can ask one for: what is left out here nobody is told.
 */
function onDemand(
  options: LibraryOptions & { readonly home: string },
  cwd: string,
): Required<ToolLibrary> & { close(): Promise<void> } {
  let opening: Promise<DiskLibrary> | undefined
  let opened: DiskLibrary | undefined
  const open = (): Promise<DiskLibrary> => {
    opening ??= DiskLibrary.open(options).then(
      (library) => (opened = library),
      (error: unknown) => {
        // A person can put right what is wrong, and ask again.
        opening = undefined
        throw error
      },
    )
    return opening
  }
  const begun = async (): Promise<DiskLibrary | undefined> =>
    opening || (await isThere(join(options.home, 'library'))) ? open() : undefined
  return {
    refresh: async () => (await begun())?.refresh(),
    folders: () => opened?.folders() ?? [],
    roots: () => opened?.roots() ?? [],
    newlyOlder: (among) => opened?.newlyOlder(among) ?? [],
    get: (id) => opened?.get(id),
    rejected: () => opened?.rejected() ?? [],
    allowed: () => opened?.allowed() ?? [],
    known: (place) => opened?.known(place),
    credit: (id) => opened?.credit(id),
    search: async (query) => ((await begun()) ?? new SoundLibrary()).search(query),
    missing: async (id) => (await open()).missing(id),
    audio: async (id) => (await open()).audio(id),
    correct: async (id, correction) => (await open()).correct(id, correction),
    add: async (folder, run) => (await open()).add(wholeFrom(cwd, folder), run),
    forget: async (folder) => (await open()).forget(wholeFrom(cwd, folder)),
    instruments: {
      folder: join(options.home, 'instruments'),
      named: (name) => opened?.instruments.named(name),
      byId: (id) => opened?.instruments.byId(id),
      text: async (its) => (await open()).instruments.text(its),
      keep: async (...its) => (await open()).instruments.keep(...its),
    },
    close: async () => (await opening?.catch(() => undefined))?.close(),
  }
}

// --- A file that a call names ---------------------------------------------------------------------

/** Reads the sound files that calls name by their places, in the way and within the limits of the library. */
function filesFrom(
  cwd: string,
  reader: Reader,
  signal: AbortSignal,
  library: ToolLibrary,
): Required<Pick<ToolHost, 'openFile' | 'hearFile'>> {
  const read = async <Made>(
    place: string,
    look: (folder: string, name: string) => Promise<Pick<Taken<Made>, 'made'> | Passed>,
  ): Promise<Made> => {
    const path = wholeFrom(cwd, place)
    // Whoever names a link means what it leads to. The reader follows none out of the folder.
    const real = await realpath(path).catch((error: unknown) => {
      // It may well be there, so nobody is sent to look for another name.
      if (['EACCES', 'EPERM'].includes(codeOf(error))) throw cannotBe('read', path, error)
      return path
    })
    const what = await lstat(real).catch(() => undefined)
    if (what?.isSymbolicLink()) {
      throw new Error(
        `"${path}" is a link, and there is nothing where it leads. Name the file itself.`,
      )
    }
    if (what?.isDirectory()) {
      throw new Error(
        `"${path}" is a folder. Name a sound file in it, or name the folder to add_sounds, and then play what is in it by its name.`,
      )
    }
    if (what && kindOf(real) === 'instrument') {
      const its = await instrumentAt([path, real], library)
      const next =
        its === undefined
          ? `Name the folder it lies in, "${dirname(real)}", to add_sounds, and then play it by its name.`
          : `The library has it: name ${its} in the place of its file.`
      throw new Error(
        `"${path}" is the file of an instrument, which is made of other files. ${next}`,
      )
    }
    const found = await look(dirname(real), basename(real))
    if ('passed' in found) throw new Error(whyNot(found, path, place))
    return found.made
  }
  const ended = (its?: AbortSignal) => (its ? AbortSignal.any([its, signal]) : signal)
  return {
    async openFile(place, { from, to, signal: its } = {}) {
      const run = { signal: ended(its) }
      return from === undefined && to === undefined
        ? (await read(place, (folder, name) => reader.open(folder, name, run))).audio
        : read(place, (folder, name) =>
            openStretch(reader, { folder, name, place }, { from, to, ...run }),
          )
    },
    hearFile: (place, { signal: its } = {}) =>
      read(place, (folder, name) => reader.hear(folder, name, { signal: ended(its) })),
  }
}

/** What an instrument of the library is named by, where its file lies at one of these paths. */
async function instrumentAt(
  paths: readonly string[],
  library: ToolLibrary,
): Promise<string | undefined> {
  await library.refresh()
  // One that was made here is called as its file is, and its folder is none that was named.
  const own = library.instruments
  for (const path of paths.filter((each) => dirname(each) === own?.folder)) {
    const name = parse(path).name
    const made = own?.named(name)
    if (made && 'entry' in made) return JSON.stringify(name)
  }
  const roots = new Map(library.folders().map(({ id, path }) => [id, path]))
  const { hits } = await library.search({ type: 'instrument', limit: Infinity })
  const its = hits.find(({ entry }) =>
    entry.places.some((place) => paths.includes(join(roots.get(place.folder) ?? '', place.path))),
  )
  return its && `${its.entry.id} ${JSON.stringify(its.entry.name)}`
}

/**
 * Reads a stretch of a file, and nothing else of it where its samples lie open,
 * so that the file can be of any length. One whose start does not say how long
 * it is is read whole.
 */
async function openStretch(
  reader: Reader,
  {
    folder,
    name,
    place,
  }: { readonly folder: string; readonly name: string; readonly place: string },
  { from = 0, to = Infinity, signal }: FileRun,
): Promise<Pick<Taken<FileAudio>, 'made'> | Passed> {
  const header = await reader.header(folder, name, signal)
  const { frames = 0, sampleRate = 1 } = header ?? {}
  const [first, end] = [from, to].map((sec) => Math.min(frames, Math.round(sec * sampleRate)))
  const its = { sampleRate, wholeSeconds: frames / sampleRate }
  if (frames > 0 && end <= first) return { made: { ...its, channels: [new Float32Array(0)] } }
  if (end - first > MOST_SECONDS * sampleRate) {
    throw new Error(
      `What is asked for of "${place}" is longer than ${MOST_SECONDS / 60} minutes, which is the most for one sound. Ask for less of it.`,
    )
  }
  const stretch = frames > 0 ? { from: first, to: end } : undefined
  const read = await reader.open(folder, name, { stretch, signal })
  if ('made' in read) return { made: { ...read.made.audio, ...(stretch && its) } }
  if (read.passed === 'long') {
    throw new Error(
      `All of "${place}" has to be unpacked for a stretch of it, and that is longer than ${MOST_SECONDS / 60} minutes. Save it as a WAV file, and ask for the stretch of that.`,
    )
  }
  if (read.passed === 'large') {
    throw new Error(
      `More than ${MOST_SOUND_BYTES / 2 ** 20} MB of "${place}" would have to be read for that, which is the most for one sound. Save it as a WAV file where it is none, or ask for less of it.`,
    )
  }
  return read
}

/** What to do about a file that is too much for one sound, which a stretch of it need not be. */
const CUT_OUT =
  'Cut out what is needed of it, and name that. measure_audio measures a stretch of it with "from" and "to".'

/**
 * What lies in the folder at a path. No file of it is opened. Undefined for
 * anything else, which whoever opens it is told of. The folders in it are looked
 * into, no further than `leadingToSounds` goes, and only those that lead to a
 * sound file are named: what a person calls the others is told to nobody.
 */
async function insideOf(path: string): Promise<InFolder | undefined> {
  const its = await listed(path)
  if (!its) return undefined
  const { folders, unseen } = await leadingToSounds(path, its.folders)
  return { ...its, folders, others: its.folders.length - folders.length, unseen }
}

/** The sound files and the folders in a folder, by name, without what is hidden. Undefined where there is no folder. */
async function listed(path: string): Promise<InFolder | undefined> {
  const found = await readdir(path, { withFileTypes: true }).catch((error: unknown) => {
    if (['EACCES', 'EPERM'].includes(codeOf(error))) throw cannotBe('read', path, error)
    return undefined
  })
  if (!found) return undefined
  const seen = found.filter(({ name }) => !isHidden(name))
  const [folders, files] = [true, false].map((isFolder) =>
    seen.flatMap((each) => (each.isDirectory() === isFolder ? [each.name] : [])).sort(),
  )
  return { sounds: files.filter((name) => ['sound', 'packed'].includes(kindOf(name))), folders }
}

/** How many folders are looked into for sound files, of all that are in one. */
const MOST_LOOKED = 400
/** How much further in than a folder itself its sound files can lie. */
const FURTHER = 2

/**
 * Those of some folders in one in which a sound file lies, in themselves or not
 * far down. A person can name the folder that all of their things are in, so the
 * look has an end, and each of these has the same share of it. One in which it
 * came to no sound file before that is left out, and counted: it can have some
 * all the same.
 */
async function leadingToSounds(
  root: string,
  names: readonly string[],
): Promise<{ readonly folders: string[]; readonly unseen: number }> {
  const [found, unseen] = [new Set<string>(), new Set<string>()]
  let left = MOST_LOOKED
  let open = names.map((name) => ({ name, paths: [join(root, name)] }))
  for (let deep = 0; deep <= FURTHER && open.length > 0; deep += 1) {
    const share = Math.ceil(left / open.length)
    const looked = await Promise.all(
      open.map(async ({ name, paths }) => {
        const now = paths.slice(0, Math.min(share, left))
        left -= now.length
        if (now.length < paths.length) unseen.add(name)
        const inside = await Promise.all(
          now.map(async (path) => {
            const its = await listed(path).catch(() => undefined)
            if (!its) {
              // What lies in one that the program is not let into, nobody can tell.
              unseen.add(name)
              return []
            }
            if (its.sounds.length > 0) found.add(name)
            return its.folders.map((each) => join(path, each))
          }),
        )
        return { name, paths: inside.flat() }
      }),
    )
    open = looked.filter(({ name, paths }) => !found.has(name) && paths.length > 0)
  }
  for (const { name } of open) unseen.add(name)
  return {
    folders: names.filter((name) => found.has(name)),
    unseen: [...unseen].filter((name) => !found.has(name)).length,
  }
}

/** Why the file at a path cannot be had, and what to do about it. `place` is how the path was written. */
function whyNot({ passed, said }: Passed, path: string, place: string): string {
  switch (passed) {
    // Not there either, with a name as another system writes it, such as C:\kick.wav.
    case 'outside':
    case 'gone':
      return isAbsolute(place) || place.startsWith('~')
        ? `There is no file at "${path}". Look at how it is written, and whether the disk it is on is connected.`
        : `There is no file at "${path}", which is where "${place}" leads from the folder that this program was started in. Name it by its whole path.`
    case 'cloud':
      return `"${path}" is only in a cloud, and to open it would fetch it. Have it kept on this computer, then ask again.`
    case 'long':
      return `"${path}" is longer than ${MOST_SECONDS / 60} minutes, which is the most for one sound. ${CUT_OUT}`
    case 'large':
      return `"${path}" is larger than ${MOST_SOUND_BYTES / 2 ** 20} MB, which is the most for one sound. ${CUT_OUT}`
    case 'ffmpeg':
      return `Only ffmpeg reads "${path}", and none was found on this computer. Install it, or save the sound as a WAV, AIFF, FLAC or CAF file.`
    case 'live':
      return `"${path}" is packed in a way that only the program it was saved with opens. Export it from there as a WAV file.`
    case 'unreadable':
      // What the system says by itself does not tell what to do.
      return `"${path}" cannot be used. ${said}${said?.includes('the system says') ? ' See that this program may read it, then ask again.' : ''}`
  }
}

// --- What is fetched ------------------------------------------------------------------------------

/** How much of the way the fetching of a library is. Then it is unpacked. */
const FETCHED = 0.9

/** Fetches into two folders beside what is made: one for all single sounds, and one with a folder for each library. */
function fetchingInto(
  out: string,
  { ffmpeg, workers }: Pick<TakeInOptions, 'ffmpeg' | 'workers'>,
  closing: AbortSignal,
): FetchSounds {
  return async (order, { onProgress, signal: its } = {}) => {
    const signal = its ? AbortSignal.any([its, closing]) : closing
    const { link: address, name, page, credit } = order
    const told = (progress: FetchProgress): void => onProgress?.(...howFar(progress))
    if (order.library) {
      const { folder, bytes, left } = await fetchLibrary(
        { name, address, page, credit },
        { into: join(out, 'Fetched libraries'), signal, onProgress: told },
      )
      return { folder, bytes, left }
    }
    const folder = join(out, 'Fetched sounds')
    const options: TakeInOptions = {
      ...{ into: folder, name, ffmpeg, workers, signal },
      onBytes: (done, total) => told({ doing: 'fetching', done, total }),
    }
    const { path: file, bytes } =
      page === undefined && credit === undefined
        ? await takeIn(address, options)
        : await takeInWithCredit(order, options)
    return { folder, file, bytes, left: [] }
  }
}

/** How far a library is, and the same in words. */
function howFar({ doing, done, total }: FetchProgress): [done: number, said: string] {
  if (doing === 'unpacking') return [FETCHED + ((1 - FETCHED) * done) / total, 'unpacking it']
  const inMb = (bytes: number): string => (bytes / 2 ** 20).toFixed(1)
  return total === 0
    ? [0, `${inMb(done)} MB have come`]
    : [(FETCHED * done) / total, `${inMb(done)} of ${inMb(total)} MB have come`]
}

/**
 * Takes in a sound whose makers are to be named. What is written of them beside
 * it holds for all that lies there, so it gets a folder of its own. That gets
 * its name once everything is in it.
 */
async function takeInWithCredit(order: FetchOrder, options: TakeInOptions): Promise<TakenIn> {
  const { into } = options
  const part = join(into, `.${randomUUID()}.part`)
  try {
    checkCredit(order.credit)
    await clearLeft(into)
    const taken = await takeIn(order.link, { ...options, into: part })
    await writeFile(join(part, CREDIT), toBeSaid(order))
    const file = basename(taken.path)
    const folder = await nameIt(part, join(into, parse(file).name))
    return { ...taken, path: join(folder, file) }
  } catch (error) {
    // What the system says by itself is no sentence.
    if (error instanceof Error && 'syscall' in error) throw cannotBe('written', into, error)
    // The hidden folder is nothing that a person could look at.
    const said = error instanceof Error ? error.message : ''
    throw said.includes(part) ? new Error(said.replace(part, () => into)) : error
  } finally {
    // It is not there when it could not be made, or has got its name.
    await rm(part, { recursive: true, force: true }).catch(() => undefined)
  }
}

/** Gives a folder its name, with a number when something else has it. */
async function nameIt(folder: string, path: string): Promise<string> {
  for (let i = 1; ; i += 1) {
    const named = i === 1 ? path : `${path} ${i}`
    try {
      await rename(folder, named)
      return named
    } catch (error) {
      const other = await lstat(named).catch(() => undefined)
      if (!other) throw error
    }
  }
}
