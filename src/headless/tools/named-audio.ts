// The samples behind a name. What was made, a sound of the library and a file
// are each named in their own way, and whoever asks for one wants to know that
// it is there, and what it is, before any of it is read.

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { isId, noteName } from '../../library/entry'
import { readName } from '../../library/names'
import { type LibraryEntry } from '../../library/types'
import { listed } from '../names'
import { type PartSound, shelfSound } from '../piece'
import { type RecordedSound } from '../piece/format'
import { bankSound } from '../piece/sounds'
import { idAndName, messageOf, quoted } from '../say'
import { recipeNamed } from '../sound'
import { soundFinder, spelledLike } from './finder'
import { type FileAudio, type FileRun, type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { noSound, type Nowhere } from './memory-works'
import { entryNamed, isFileName, isPlace } from './named'
import { namesMeant, withMeant } from './names-meant'
import { type Rejected } from './rejected'
import { recordingInside } from './rejected-parts'
import { openLeft, rejectedIn } from './rejections-kept'
import { withoutItsName } from './sound-names'
import { blindReelIn } from './unmeasured'
import { type KeptWork, readWorkName, soundMade, type WorkKind, type Works } from './works'

// --- A recording -----------------------------------------------------------------------------

/** A sound as it was recorded, which is not read yet. */
export interface Recording {
  /** What is to be said wherever it is heard. */
  readonly credit?: string
  /** What it is known by: another recording has another. */
  readonly content?: string
  /** Reads it. Several are takes of one thing. */
  readonly takes: () => Promise<readonly PlanarAudio[]>
}

/**
 * The recording that a sound is. One with a note that can be held is an
 * instrument to a part of a piece, and is a recording here all the same.
 * Undefined for an instrument, which has no sound until notes are played on it.
 */
export function recordingOf(
  { id, plays, credit, content }: PartSound,
  { library, openFile }: Pick<ToolHost, 'library' | 'openFile'>,
): Recording | undefined {
  const its = { credit, content }
  if (plays.kind === 'recording') return { ...its, takes: takesOf(plays) }
  if (library?.get(id)?.type === 'sound') {
    return { ...its, takes: async () => [await library.audio(id)] }
  }
  return openFile && (isPlace(id) || isFileName(id))
    ? { ...its, takes: async () => [await openFile(id)] }
    : undefined
}

/** The takes of one thing. Of a cymbal those are of one stroke, the one it comes with, and none of a softer or a fuller one. */
const takesOf = ({ takes, struck }: RecordedSound): Recording['takes'] =>
  struck ? async () => (await takes()).filter((_, take) => struck[take] === struck[0]) : takes

/**
 * What was made under a name that the finder passes over. It looks for what a
 * part of a piece is to play, where a piece called "Rain" is not the rain that
 * is asked for, so it knows a piece by its version alone. A layer can mean the
 * newest, or the sound that has the same title, unless something else that
 * sounds is called so.
 */
export async function madeCalled(
  asked: string,
  { works, library }: Pick<ToolHost, 'works' | 'library'>,
): Promise<KeptWork | undefined> {
  const found = await works.open(asked)
  const isNewest = readWorkName(asked).version === undefined
  if (!isNewest || !('work' in found)) return undefined
  const sound = await soundMade(asked, works)
  if (sound) return sound
  if (recipeNamed(asked.trim())) return undefined
  await library?.refresh()
  return library && (await entryNamed(library, asked)) ? undefined : found.work
}

/** A channel that never gets further from nothing than this, 80 dB under full scale, has no sound in it. */
const NOTHING = 1e-4

/** What there is to say of a sound with more channels than the two that are measured, and of where it is heard in others alone. */
export function channelsSaid(id: string, channels: readonly Float32Array[]): string[] {
  if (channels.length <= 2) return []
  const said = `${id} has ${channels.length} channels, and the first two were measured.`
  const heard = channels.flatMap((channel, index) =>
    channel.some((x) => Math.abs(x) > NOTHING) ? [index + 1] : [],
  )
  if (heard.length === 0 || heard[0] <= 2) return [said]
  const where = `${heard.length === 1 ? 'channel' : 'channels'} ${listed(heard.map(String))}`
  return [`${said} They are silent, and its sound is in ${where}.`]
}

// --- Whatever a name leads to ------------------------------------------------------------------

/** A sound that a call names. Nothing of it is read before it is asked for. */
export interface NamedAudio {
  /** What finds it again: `footstep@2-3`, the id of a sound of the library, or the place of a file. */
  readonly id: string
  readonly title: string
  /** What it is, in a few words. */
  readonly what: string
  /** Whether it goes round, and has no end. */
  readonly round: boolean
  /** What there is to say of the choice, where another could have been meant. */
  readonly said?: string
  /** What is to be said wherever it is heard. */
  readonly credit?: string
  /** What it is known by: another sound has another. */
  readonly content?: string
  /** What it was made as, where it was made here: all of it, or one of its variations. */
  readonly kind?: WorkKind
  /** What it was made from, where it was made here. */
  readonly document?: JsonObject
  /** The work, where all of it is meant: it has its report already. */
  readonly work?: KeptWork
  readonly read: () => Promise<FileAudio>
}

/** The part of a sound that is wanted, where that is not all of it. */
export type Stretch = Pick<FileRun, 'from' | 'to'>

/**
 * What a name leads to: something that was made, a sound of the library or a
 * file, or else why there is nothing to hear under it and what to do about it.
 * What was made comes first. A file that is too long to be a sound is one for
 * whoever wants no more than a stretch of it.
 */
export async function audioNamed(
  asked: string,
  host: ToolHost,
  stretch?: Stretch,
): Promise<NamedAudio | Nowhere> {
  const name = await withoutItsName(asked)
  if (isPlace(name)) return ofFile(name, host, stretch)
  const { library, works } = host
  const found = await openLeft(name, host)
  const { name: plain, version, variation } = readWorkName(name)
  if ('work' in found) return ofWork(found.work, variation, host)
  const own = library && (await ofLibrary(name, library, host))
  if (own) return own
  if (isFileName(name) || isId(name)) return ofFile(name, host, stretch)
  if ('draft' in found) {
    return { wrong: noSound(readWorkName(found.draft.name, found.draft.kind).name), near: [] }
  }
  // What was made under that name has other versions.
  if (version !== undefined && !('wrong' in (await works.open(plain)))) return found
  if (recipeNamed(plain)) {
    return {
      wrong: `${quoted(plain)} is a recipe, and has no sound until it is made. make_sound makes it with {"from":${quoted(plain)}}, and answers with its report.`,
      near: [],
    }
  }
  const instrument = bankSound(name)
  if (instrument) return unplayed(quoted(name), instrument)
  const rejected = await rejectedIn(host)
  return library
    ? nowhere(name, found, library, works, rejected)
    : withMeant(name, found, works, rejected)
}

/** One that was made. Of several variations it is the first, where nothing says which. */
function ofWork(work: KeptWork, variation: number | undefined, { works }: ToolHost): NamedAudio {
  const { name, kind, title, variations, report, document } = work
  const isAll = variation === undefined || variations === 1
  const id = variations === 1 ? name : `${name}-${variation ?? 1}`
  return {
    ...{ id, title, kind, document, what: `a ${kind} that was made here` },
    round: report.piece ? report.piece.loop : document.loop === true,
    // A version is never written over.
    ...{ credit: report.credits?.join('; '), content: JSON.stringify([id, document]) },
    ...(isAll && { work }),
    read: async () => (await works.audio(id))[0],
  }
}

/**
 * A sound of the library as it is now, by its id or by its whole name: of several
 * with that name the one that a piece plays, which is none that was rejected.
 * Undefined for a text that is neither.
 */
async function ofLibrary(
  asked: string,
  library: ToolLibrary,
  host: ToolHost,
): Promise<NamedAudio | Nowhere | undefined> {
  await library.refresh()
  const rejected = await rejectedIn(host)
  const named = await entryNamed(library, asked, (entry) => rejected.by(entry) !== undefined)
  if (!named) return undefined
  if ('wrong' in named) {
    return inSentences({ ...named, wrong: withWords(named.wrong) })
  }
  const found = await shelfSound(library, named.entry.id)
  if (!found || 'wrong' in found) return found && inSentences(found)
  return ofSound(asked, { sound: found.sound, said: named.said }, host)
}

async function ofFile(
  asked: string,
  host: ToolHost,
  stretch?: Stretch,
): Promise<NamedAudio | Nowhere> {
  // By its file a blind reel is what it is by its name, or it would be measured by that.
  const reel = await blindReelIn(asked, host)
  if (reel) return ofWork(reel, undefined, host)
  const found = await soundFinder(host).find(asked)
  if (!('wrong' in found)) return ofSound(asked, found, host)
  const { openFile } = host
  if (!stretch || !openFile || isId(asked)) return inSentences(found)
  try {
    // It was not heard, and may only be too long for that.
    const audio = await openFile(asked, stretch)
    const { name: title } = readName(asked)
    return { id: asked, title, what: 'a file', round: false, read: () => Promise.resolve(audio) }
  } catch (error) {
    return inSentences({ wrong: messageOf(error) })
  }
}

/** What was found for a part of a piece, as a sound to be heard by itself. */
async function ofSound(
  asked: string,
  { sound, said }: { readonly sound: PartSound; readonly said?: string },
  host: ToolHost,
): Promise<NamedAudio | Nowhere> {
  const { library } = host
  const recording = recordingOf(sound, host)
  if (!recording) {
    const entry = library?.get(sound.id)
    const one =
      library && entry?.type === 'instrument'
        ? await recordingInside(entry, library, await rejectedIn(host))
        : undefined
    return unplayed(said === undefined ? quoted(asked) : `${said}. That`, sound, one)
  }
  const { id, name: title, plays } = sound
  const { credit, content } = recording
  const entry = library?.get(id)
  return {
    ...{ id, title, said, what: entry ? 'a sound of the library' : 'a file' },
    ...{ credit, content },
    // A piece lets rain go on, whether or not it was made to go round.
    round:
      entry?.type === 'sound'
        ? entry.loop.value
        : plays.kind === 'recording' && plays.loop !== undefined,
    read: async () => (await recording.takes())[0],
  }
}

// --- Where there is nothing to hear ---------------------------------------------------------------

/** Some of those that answer say why in a clause, and others in sentences. */
export const inSentences = ({
  wrong,
  near = [],
}: {
  readonly wrong: string
  readonly near?: readonly string[]
}): Nowhere => ({ wrong: /[.?!]$/.test(wrong) ? wrong : `${wrong}.`, near })

/** What is wrong with a name that leads nowhere, with what finds a sound where that is not said yet. */
export const withWords = (wrong: string, finds = 'find_sounds finds one by words'): string =>
  wrong.includes('find_sounds') ? wrong : `${inSentences({ wrong }).wrong} ${finds}`

/** Why an instrument is not heard by itself, and what makes a sound of it. `one` is a recording that it plays. */
function unplayed(
  asked: string,
  { id, name, range: [low, high] = [60, 60], drums }: PartSound,
  one?: LibraryEntry,
): Nowhere {
  const drum = drums && Object.keys(drums).at(0)
  const plays =
    drum === undefined
      ? `${noteName(Math.round((low + high) / 2))}:4`
      : { steps: { [drum]: 'x...' } }
  const piece = {
    ...{ title: name, parts: { it: { sound: id } } },
    sections: { A: { bars: 1, play: { it: plays } } },
  }
  return {
    wrong: [
      `${asked} is an instrument, and has no sound of its own until it is played.`,
      `make_music plays it, and answers with what that measures: ${JSON.stringify({ piece })}.`,
      ...(one ? [`One of its recordings is ${idAndName(one)}.`] : []),
    ].join(' '),
    near: [],
  }
}

/** What is said of a name that is nobody's, with those of the library that are most like it as well. */
async function nowhere(
  asked: string,
  found: Nowhere,
  library: ToolLibrary,
  works: Works,
  rejected: Rejected,
): Promise<Nowhere> {
  const own = await spelledLike(asked, library, rejected)
  const near = [...(await namesMeant(asked, found.near, works, rejected)), ...own]
  const wrong = `${found.wrong} No sound of the library is called so either, and find_sounds finds one by words.`
  return { ...found, wrong, near }
}
