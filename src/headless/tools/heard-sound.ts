// A sound that lies in no library, as something a part of a piece can play: a
// file that is named by its place, something that was made before, a recipe that
// ships. It is judged as a sound of a library is, by what it is called and by
// what is heard in it, so a part plays it as it would play that one.

import { encodeWav, type PlanarAudio } from '../../core/render/encode'
import { idOfText, soundId } from '../../library/entry'
import { type HeardFile } from '../../library/hear-file'
import { SoundLibrary } from '../../library/library'
import { type Correction } from '../../library/types'
import { type Workers } from '../jobs'
import { type PartSound, shelfSound } from '../piece'
import { type RecordedSound } from '../piece/format'

/** What was heard in a sound that has several takes, and none of its samples. */
export interface HeardTakes {
  /** What was heard in the first of them. */
  readonly file: HeardFile
  /** Tells the samples of all of them from any others. */
  readonly content: string
  readonly count: number
  /** How long the longest is. */
  readonly seconds: number
}

/** What is known of a sound beside what is heard in it. */
export interface KnownSound {
  /** What finds it again: this is what the kept piece says. */
  readonly id: string
  /** What it is called, which is read for what it says, as the path of a file is. */
  readonly path: string
  readonly facts?: KnownFacts
  /** What is to be said wherever it is heard. */
  readonly credit?: string
  /** How its takes were struck, where that is known. */
  readonly struck?: Pick<RecordedSound, 'struck' | 'ringsOn' | 'isCymbal'>
}

export type KnownFacts = Omit<Correction, 'by'>

/** Hears samples that lie in no file. Several are takes of one thing, and are played in turn. */
export async function heardTakes(
  takes: readonly PlanarAudio[],
  workers: Workers,
): Promise<HeardTakes> {
  const bytes = new Uint8Array(encodeWav(takes[0], { bitDepth: 32 }))
  const file = await workers.run('hear', { bytes, maxSeconds: Infinity })
  if ('unread' in file) throw new Error(file.said)
  const ids = takes.map(({ channels, sampleRate }) => soundId(channels, sampleRate))
  return {
    ...{ file, content: idOfText(ids.join(' ')), count: takes.length },
    seconds: Math.max(...takes.map(({ channels, sampleRate }) => channels[0].length / sampleRate)),
  }
}

/** The same of a file, which is one take. */
export const heardOnce = (file: HeardFile): HeardTakes => ({
  ...{ file, content: file.id, count: 1, seconds: file.heard.seconds },
})

/** A sound as a part plays it. `read` gives its takes, and is called when it is played. */
export async function heardSound(
  { file, content, count, seconds }: HeardTakes,
  { id, path, facts, credit, struck }: KnownSound,
  read: () => Promise<readonly PlanarAudio[]>,
): Promise<PartSound> {
  const library = new SoundLibrary()
  library.put({ ...file, place: { folder: '', path, size: 0, changedMs: 0 } })
  if (facts) library.correct(file.id, { by: 'model', ...facts })
  const found = await shelfSound(
    {
      get: (asked) => library.get(asked),
      missing: () => Promise.resolve(null),
      audio: async () => (await read())[0],
      credit: () => credit,
    },
    file.id,
  )
  if (!found || 'wrong' in found) throw new Error(`nothing was heard in ${id}`)
  const sound = { ...found.sound, id }
  if (sound.plays.kind !== 'recording') return sound
  const plays = { ...sound.plays, ...struck }
  return count > 1
    ? { ...sound, content, plays: { ...plays, seconds, takes: read } }
    : { ...sound, plays }
}
