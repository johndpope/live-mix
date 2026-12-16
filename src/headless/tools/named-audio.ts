// The samples behind a name. What was made, a sound of the library and a file
// are each named in their own way, and whoever asks for one wants to know that
// it is there, and what it is, before any of it is read.

import { type PlanarAudio } from '../../core/render/encode'
import { isId, noteName } from '../../library/entry'
import { nearestNames } from '../names'
import { type PartSound, shelfSound } from '../piece'
import { bankSound } from '../piece/sounds'
import { quoted } from '../say'
import { recipeNamed } from '../sound'
import { soundFinder } from './finder'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { noSound, type Nowhere } from './memory-works'
import { entryNamed, isFileName, isPlace, type NamedEntry } from './named'
import { openLeft, type Rejected, rejectedOrNone } from './rejected'
import { type KeptWork, readWorkName } from './works'

// --- A recording -----------------------------------------------------------------------------

/** A sound as it was recorded, which is not read yet. */
export interface Recording {
  /** How long it is: the longest of its takes, where it has several. Absent where nobody knows before it is read. */
  readonly seconds?: number
  /** What is to be said wherever it is heard. */
  readonly credit?: string
  /** Reads it. Several are takes of one thing. */
  readonly takes: () => Promise<readonly PlanarAudio[]>
}

/**
 * The recording that a sound is. One with a note that can be held is an
 * instrument to a part of a piece, and is a recording here all the same.
 * Undefined for an instrument, which has no sound until notes are played on it.
 */
export function recordingOf(
  { id, plays, credit }: PartSound,
  { library, openFile }: Pick<ToolHost, 'library' | 'openFile'>,
): Recording | undefined {
  if (plays.kind === 'recording') return { seconds: plays.seconds, credit, takes: plays.takes }
  const entry = library?.get(id)
  if (library && entry?.type === 'sound') {
    const { seconds } = entry.heard
    return { seconds, credit, takes: async () => [await library.audio(id)] }
  }
  return openFile && (isPlace(id) || isFileName(id))
    ? { takes: async () => [await openFile(id)] }
    : undefined
}

/**
 * What was made under a name that the finder passes over. It looks for what a
 * part of a piece is to play, where a piece called "Rain" is not the rain that
 * is asked for, so it knows a piece by its version alone. A layer can mean the
 * newest, or the sound that has the same title, unless something else that
 * sounds is called so.
 */
export async function madeCalled(asked: string, host: ToolHost): Promise<KeptWork | undefined> {
  const { works, library } = host
  const found = await works.open(asked)
  const isNewest = readWorkName(asked).version === undefined
  if (!isNewest || !('work' in found)) return undefined
  const sound = await works.newest({ kind: 'sound', title: asked })
  if (sound) return sound
  const other = recipeNamed(asked.trim()) ?? (library && (await ownNamed(library, asked)))
  return other ? undefined : found.work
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
  /** The work, where all of it is meant: it has its report already. */
  readonly work?: KeptWork
  readonly read: () => Promise<PlanarAudio>
}

/**
 * What a name leads to: something that was made, a sound of the library or a
 * file, or else why there is nothing to hear under it and what to do about it.
 * What was made comes first.
 */
export async function audioNamed(asked: string, host: ToolHost): Promise<NamedAudio | Nowhere> {
  const name = asked.trim()
  if (isPlace(name)) return ofFile(name, host)
  const { library } = host
  const found = await openLeft(name, host)
  const { name: plain, version, variation } = readWorkName(name)
  if ('work' in found) return ofWork(found.work, variation, host)
  const own = library && (await ofLibrary(name, library, host))
  if (own) return own
  if (isFileName(name) || isId(name)) return ofFile(name, host)
  if ('draft' in found) {
    return { wrong: noSound(readWorkName(found.draft.name, found.draft.kind).name), near: [] }
  }
  if (version !== undefined) return found
  if (recipeNamed(plain)) {
    return {
      wrong: `${quoted(name)} is a recipe, and has no sound until it is made. make_sound makes it with {"from":${quoted(plain)}}, and answers with its report.`,
      near: [],
    }
  }
  const instrument = bankSound(name)
  if (instrument) return unplayed(quoted(name), instrument, library)
  return library ? nowhere(name, found, library, await rejectedOrNone(host)) : found
}

/** One that was made. Of several variations it is the first, where nothing says which. */
function ofWork(work: KeptWork, variation: number | undefined, { works }: ToolHost): NamedAudio {
  const { name, kind, title, variations, report, document } = work
  const isAll = variation === undefined || variations === 1
  const id = variations === 1 ? name : `${name}-${variation ?? 1}`
  return {
    ...{ id, title, what: `a ${kind} that was made here` },
    round: report.piece ? report.piece.loop : document.loop === true,
    ...(isAll && { work }),
    read: async () => (await works.audio(id))[0],
  }
}

/** What the library has under an id or a whole name, as it is now. */
async function ownNamed(library: ToolLibrary, asked: string): Promise<NamedEntry | undefined> {
  await library.refresh()
  return entryNamed(library, asked)
}

/** A sound of the library, by its id or by its whole name. Undefined for a text that is neither. */
async function ofLibrary(
  asked: string,
  library: ToolLibrary,
  host: ToolHost,
): Promise<NamedAudio | Nowhere | undefined> {
  const named = await ownNamed(library, asked)
  if (!named) return undefined
  if ('wrong' in named) {
    const { wrong, near } = inSentences(named)
    return { wrong: `${wrong} find_sounds finds one by words.`, near }
  }
  const found = await shelfSound(library, named.entry.id)
  if (!found || 'wrong' in found) return found && inSentences(found)
  return ofSound(asked, { sound: found.sound, said: named.said }, host)
}

async function ofFile(asked: string, host: ToolHost): Promise<NamedAudio | Nowhere> {
  const found = await soundFinder(host).find(asked)
  return 'wrong' in found ? inSentences(found) : ofSound(asked, found, host)
}

/** What was found for a part of a piece, as a sound to be heard by itself. */
function ofSound(
  asked: string,
  { sound, said }: { readonly sound: PartSound; readonly said?: string },
  host: ToolHost,
): NamedAudio | Nowhere {
  const { library } = host
  const recording = recordingOf(sound, host)
  if (!recording) {
    return unplayed(said === undefined ? quoted(asked) : `${said}. That`, sound, library)
  }
  const { id, name: title, plays } = sound
  const entry = library?.get(id)
  return {
    ...{ id, title, said, what: entry ? 'a sound of the library' : 'a file' },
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

/** Why an instrument is not heard by itself, and what makes a sound of it. */
function unplayed(
  asked: string,
  { id, name, range: [low, high] = [60, 60], drums }: PartSound,
  library: ToolLibrary | undefined,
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
  const entry = library?.get(id)
  const one = entry?.type === 'instrument' ? library?.get(entry.zones[0].sound) : undefined
  return {
    wrong: [
      `${asked} is an instrument, and has no sound of its own until it is played.`,
      `make_music plays it, and answers with what that measures: ${JSON.stringify({ piece })}.`,
      ...(one ? [`One of its recordings is ${one.id} (${quoted(one.name)}).`] : []),
    ].join(' '),
    near: [],
  }
}

/** What is said of a name that is nobody's, with those of the library that are most like it as well. */
async function nowhere(
  asked: string,
  found: Nowhere,
  library: ToolLibrary,
  rejected: Rejected,
): Promise<Nowhere> {
  const { hits } = await library.search({ type: 'sound', limit: Infinity })
  const there = hits.filter(({ entry, away }) => !away && !rejected.by(entry))
  const ids = new Map(there.map(({ entry: { name, id } }) => [name, id]))
  const near = [
    ...nearestNames(asked, found.near),
    ...nearestNames(asked, ids.keys()).map((name) => `${ids.get(name) ?? ''} (${quoted(name)})`),
  ]
  return {
    wrong: `${found.wrong} No sound of the library is called so either, and find_sounds finds one by words.`,
    // What was made is told of in any case, where nothing is like it.
    near: near.length > 0 ? near : found.near,
  }
}
