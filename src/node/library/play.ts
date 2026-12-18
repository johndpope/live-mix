// The samples of a sound, read from where its file is now. A year can have gone
// by since that was heard: the file was moved, its disk is not connected, or
// another sound was saved over it. So nothing is taken for granted but the id,
// which is made of the samples themselves. And whoever asks for what cannot be
// had is told why, in words that they can do something with.
//
// A sound can be a part of a file that holds many. It is read by itself then, as
// it was when it was heard, and what is so of its file is so of it.

import { join } from 'node:path'

import { type PlanarAudio } from '../../core/render/encode'
import { type HeardFile } from '../../library/hear-file'
import { UNREADABLE, type SoundLibrary } from '../../library/library'
import { listed } from '../../library/formats/sentences'
import { type LibraryEntry, type LibrarySound, type SoundPlace } from '../../library/types'
import { cleaned, quoted } from '../../library/words'
import { openInside } from './inside'
import { canUnpack, kindOf } from './kinds'
import { isFolder } from './listing'
import { takeIn } from './passed'
import { type FileStamp, notOpened, type Passed, type Reader, type Taken } from './read-file'
import { searchFinal } from './scan-answers'
import { shown } from './scan-report'
import { type KeptFolder, type Waiting } from './store'

/** What a file turned out to hold that was not the one the library knew. */
export interface ReadAnew {
  readonly place: SoundPlace
  readonly read: Taken<HeardFile> | Passed
}

/** A library while the files of its sounds are looked at. */
export interface Looking {
  readonly library: SoundLibrary
  readonly folders: readonly KeptFolder[]
  readonly waiting: readonly Waiting[]
  readonly reader: Reader
  readonly signal: AbortSignal
  /** What was read again on the way. The library has it, and it is not on disk yet. */
  readonly anew: ReadAnew[]
  /** What was looked for on the way, by where it lies. Many sounds can be parts of one file. */
  readonly looked: Map<string, Promise<FileStamp | Trouble>>
}

/** Why an entry cannot be played now, in a sentence, and others like it that can. */
export interface Missing {
  readonly said: string
  readonly near: readonly string[]
}

/** Why a file cannot be had: what is so, and what to do about it where there is something. */
interface Trouble {
  readonly fact: string
  readonly advice?: string
  /** The folder, where it helps to look through that again. */
  readonly again?: string
}

/** As many are named that can be played in its stead. */
const NEAR = 3
/** As many are looked at for them. The others may be gone as well. */
const NEAR_AMONG = 12
/** Longer than most paths. What is cut is the front. */
const LONGEST_PLACE = 300

/** Why an entry cannot be played now. Null when it can. */
export async function missingOf(at: Looking, id: string): Promise<Missing | null> {
  const entry = at.library.get(id)
  if (!entry) return { said: notInIt(id), near: [] }
  const said = await whyNot(at, entry)
  return said === null ? null : { said, near: (await near(at, entry)).map(({ id }) => id) }
}

/** The samples of a sound, from the first of its places that has them. Whoever asks is told why when none has. */
export async function samplesOf(at: Looking, id: string): Promise<PlanarAudio> {
  const entry = at.library.get(id)
  if (!entry) throw new Error(notInIt(id))
  if (entry.type === 'instrument') {
    throw new Error(
      `${quoted(entry.name)} is an instrument. Each of its zones names a sound: ask for that.`,
    )
  }
  const troubles: Trouble[] = []
  for (const place of placesOf(at, entry)) {
    const got = (await troubleAt(at, entry, place)) ?? (await samplesAt(at, entry, place))
    if ('channels' in got) return got
    troubles.push(got)
  }
  const like = (await near(at, entry)).map(({ name, id }) => `${quoted(name)} (${id})`)
  const said = inWords(entry, troubles[0])
  throw new Error(like.length > 0 ? `${said} Like it: ${like.join(', ')}.` : said)
}

// --- Looking ------------------------------------------------------------------------------------

async function whyNot(at: Looking, entry: LibraryEntry): Promise<string | null> {
  if (entry.type === 'sound') {
    const trouble = await troubleWith(at, entry)
    return trouble && inWords(entry, trouble)
  }
  const its = `The instrument ${quoted(entry.name)} lacks`
  const { lacks: away = [] } = entry.own ?? {}
  if (away.length > 0) {
    const [what, are, isOn] =
      away.length === 1 ? ['a recording', 'is', 'it is'] : ['recordings', 'are', 'they are']
    return `${its} ${what}: ${listed(away.map(quoted), NEAR)}, which ${are} in no folder of the library that is there now. Connect the disk that ${isOn} on, or name the folder again.`
  }
  const lacks = `${its} a recording`
  for (const id of new Set(entry.zones.map(({ sound }) => sound))) {
    const sound = at.library.get(id)
    if (sound?.type !== 'sound') {
      return `${lacks}, which the library does not have any more. Look through its folder again.`
    }
    const trouble = await troubleWith(at, sound)
    if (!trouble) continue
    const { fact, advice, again } = trouble
    // The instrument is made anew then, of what is there.
    const then = again === undefined ? advice : `Look through the folder "${again}" again.`
    return `${lacks}. ${inWords(sound, { fact, advice: then })}`
  }
  return null
}

/** Others like an entry that can be played now, the nearest first. No recording has the drums or the keys of an instrument. */
async function near(at: Looking, { id, type }: LibraryEntry): Promise<LibraryEntry[]> {
  const { hits } = searchFinal(at.library, at.waiting, {
    ...{ like: id, limit: NEAR_AMONG },
    ...(type === 'instrument' && { type }),
  })
  const found: LibraryEntry[] = []
  for (const { entry } of hits) {
    if ((await whyNot(at, entry)) === null) found.push(entry)
    if (found.length === NEAR) break
  }
  return found
}

/** Why a sound cannot be read from any of its places, by the first of them. Null when it can. */
async function troubleWith(at: Looking, sound: LibrarySound): Promise<Trouble | null> {
  const troubles: Trouble[] = []
  for (const place of placesOf(at, sound)) {
    const trouble = await troubleAt(at, sound, place)
    if (!trouble) return null
    troubles.push(trouble)
  }
  return troubles[0]
}

/**
 * The places of a sound. A part of a file is known only where an instrument
 * asked for it, and it lies in every copy of that file just as well.
 */
function* placesOf({ library }: Looking, { places }: LibrarySound): Generator<SoundPlace> {
  yield* places
  for (const { stretch, ...file } of places) {
    const id = stretch && library.known(file)
    const whole = id === undefined || id === UNREADABLE ? undefined : library.get(id)
    for (const copy of whole?.places ?? []) yield { ...copy, stretch }
  }
}

/**
 * Why a sound cannot be read from one of its places. Its file need not be opened
 * to know that it can, unless it has changed, or is `doubted` even so.
 */
async function troubleAt(
  at: Looking,
  { id }: LibrarySound,
  place: SoundPlace,
  doubted = false,
): Promise<Trouble | null> {
  const { library, folders, reader, signal, anew } = at
  const { folder, path, stretch } = place
  const root = folders.find(({ id }) => id === folder)?.path ?? ''
  const found = await fileOf(at, root, path)
  if ('fact' in found) return found

  let now: SoundPlace = { folder, path, size: found.size, changedMs: found.changedMs, stretch }
  if (doubted || library.known(now) === undefined) {
    const read = await reader.hear(root, path, { stretch, signal })
    if ('passed' in read && !read.file) return notRead(read, root, path)
    takeIn(library, place, read)
    anew.push({ place, read })
    // It can have been written again since it was looked at.
    const { file = now } = read
    now = { folder, path, size: file.size, changedMs: file.changedMs, stretch }
  }
  const known = library.known(now)
  if (known === id) return null
  const file = fileAt(root, path)
  if (known !== UNREADABLE) {
    const its = stretch ? 'the part of it that this was is' : 'is'
    const now = `${its} another sound now, with the id ${known}`
    return { fact: `its file ${file} was written over, and ${now}.`, again: root }
  }
  const { reason } = library.index().unreadable.find(({ place }) => isSamePlace(place, now)) ?? {}
  return { fact: `its file ${file} was written over. ${reason}`, again: root }
}

/** A file as it is now, or why it cannot be read. It is looked for once, however many sounds it holds. */
function fileOf(at: Looking, root: string, path: string): Promise<FileStamp | Trouble> {
  const key = join(root, path)
  const file = at.looked.get(key) ?? lookFor(at, root, path)
  at.looked.set(key, file)
  return file
}

async function lookFor(at: Looking, root: string, path: string): Promise<FileStamp | Trouble> {
  if (!(await isFolder(root))) return notThere(root, path)
  const found = await openInside(root, path)
  if ('refused' in found) return notRead(notOpened(found.refused), root, path)
  return (await isShut(at, root, path)) ? notRead({ passed: 'ffmpeg' }, root, path) : found
}

const isSamePlace = (one: SoundPlace, other: SoundPlace): boolean =>
  one.folder === other.folder &&
  one.path === other.path &&
  one.stretch?.from === other.stretch?.from &&
  one.stretch?.to === other.stretch?.to &&
  one.stretch?.fade === other.stretch?.fade &&
  one.stretch?.turned === other.stretch?.turned

/** Whether a file has to be unpacked elsewhere, as it was when it was heard, and nothing here does that any more. */
async function isShut({ reader, signal }: Looking, root: string, path: string): Promise<boolean> {
  const { decoder } = reader
  if (kindOf(path) === 'packed') return !canUnpack(decoder, path)
  // A CAF file says only inside whether it is packed. Its samples have no depth then.
  if (decoder !== null || !/\.caf$/i.test(path)) return false
  return (await reader.header(root, path, signal))?.bits === 0
}

/** The samples of a sound from one of its places, where everything looks as it did. */
async function samplesAt(
  at: Looking,
  sound: LibrarySound,
  place: SoundPlace,
): Promise<PlanarAudio | Trouble> {
  const { library, folders, reader, signal } = at
  const { folder, path, stretch } = place
  const root = folders.find(({ id }) => id === folder)?.path ?? ''
  const read = await reader.open(root, path, { stretch, signal })
  if ('passed' in read) {
    if (!read.file) return notRead(read, root, path)
  } else {
    const { file, made, byOther } = read
    if (made.id === sound.id) return made.audio
    // Another version of what unpacks it comes to other samples, and the file is the same.
    if (byOther && library.known({ folder, ...file, path, stretch }) === sound.id) return made.audio
  }
  // Its size and its time are as they were, and yet it holds something else.
  const trouble = await troubleAt(at, sound, place, true)
  return (
    trouble ?? { fact: `its file ${fileAt(root, path)} was changed as it was read.`, again: root }
  )
}

// --- In words -----------------------------------------------------------------------------------

const notInIt = (id: string): string =>
  `The library has no entry ${quoted(cleaned(id, 80))}. Search for one, and take its id from the answer.`

const inWords = ({ name }: LibrarySound, { fact, advice }: Trouble): string =>
  `${quoted(name)} cannot be played: ${fact}${advice === undefined ? '' : ` ${advice}`}`

/** Where a file is, to show to a person. */
const fileAt = (root: string, path: string): string =>
  quoted(shown(join(root, path), LONGEST_PLACE))

const notThere = (root: string, path: string): Trouble => ({
  fact: `the folder "${root}" is not there, and its file is ${quoted(shown(path, LONGEST_PLACE))} in it.`,
  advice: 'Connect the disk that it is on, or name the folder again where it is now.',
})

/** What is said of a file that could not be read, where the reason is not in what it holds. */
function notRead({ passed, said }: Passed, root: string, path: string): Trouble {
  const file = fileAt(root, path)
  switch (passed) {
    case 'gone':
      return {
        fact: `its file was at ${file} and is not there any more.`,
        advice: 'If it was moved, look through the folder that it is in now.',
        again: root,
      }
    case 'outside':
      return {
        fact: `${file} leads out of the folder now, and nothing outside it is opened.`,
        advice: 'Look through the folder that it is in now.',
      }
    case 'cloud':
      return {
        fact: `its file ${file} is only in a cloud now, and to open it would fetch it.`,
        advice: 'Have it kept on this computer.',
      }
    case 'ffmpeg':
      return {
        fact: `only ffmpeg reads its file ${file}, and none was found on this computer.`,
        advice: 'Install it, then ask again.',
      }
    case 'long':
    case 'large':
    case 'live':
      return {
        fact: `its file ${file} was written over, and is none now that is read.`,
        again: root,
      }
    case 'unreadable':
      return { fact: `its file is ${file}. ${said}` }
  }
}
