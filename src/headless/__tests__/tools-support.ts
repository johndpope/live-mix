// What the tests of the tools stand on: a host that has everything in memory,
// and a person's sounds in it, which are made here and heard as a scan hears
// them.

import { encodeWav, type PlanarAudio } from '../../core/render/encode'
import {
  type Making as Made,
  madeFile,
  madeId,
  madePlace,
} from '../../library/__tests__/made-sounds'
import { idOfText } from '../../library/entry'
import { hearFile } from '../../library/hear-file'
import { type FoundSound, SoundLibrary } from '../../library/library'
import { type LibraryInstrument } from '../../library/types'
import { inline } from '../jobs'
import { HeldRenders } from '../piece'
import { type ToolHost } from '../tools/host'
import { type LibraryCounts, type ToolLibrary } from '../tools/library'
import { Making } from '../tools/making'
import { memoryWorks } from '../tools/memory-works'
import { memoryRecords } from '../tools/records'
import { type Works } from '../tools/works'

/** A file of a folder: what a scan finds in it, and its samples where it is to be played. */
export interface Filed {
  readonly found: FoundSound
  readonly audio?: PlanarAudio
}

/** A file with a sound in it, which is heard as a scan hears one. */
export function filed(path: string, audio: PlanarAudio): Filed {
  const bytes = new Uint8Array(encodeWav(audio, { bitDepth: 32 }))
  const heard = hearFile({ bytes, maxSeconds: 600 })
  if ('unread' in heard) throw new Error(heard.said)
  return { found: { ...heard, place: madePlace(path) }, audio }
}

/** A file that is only looked for: what would be heard in it is made up. `number` sets it apart from the others. */
export const listed = (path: string, making: Made & { readonly number: number }): Filed => ({
  found: madeFile(path, making),
})

/** A file that says how sounds of the folder go together. */
export interface FiledInstrument {
  readonly path: string
  readonly instrument: LibraryInstrument
}

/** A kit: the sounds with these numbers, each on the key it stands beside. */
export function kitOf(path: string, keys: readonly (readonly [key: number, number: number])[]) {
  const notes = keys.map(([key]) => key)
  const instrument: LibraryInstrument = {
    ...{ type: 'instrument', id: idOfText(path), made: 'sfz', places: [], tags: [], notes: [] },
    name: path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.')),
    family: { value: 'percussion', from: 'name', sure: 0.8 },
    ...{ lowNote: Math.min(...notes), highNote: Math.max(...notes) },
    zones: keys.map(([key, number]) => ({
      ...{ sound: madeId(number), rootNote: key, lowNote: key, highNote: key },
    })),
  }
  return { path, instrument }
}

/** The folders of a computer by their paths, and what lies in each. */
export type Disk = Readonly<Record<string, readonly (Filed | FiledInstrument)[]>>

/** A library in memory, which has the folders of `disk` that are named: all of them, unless told otherwise. */
export function libraryOf(disk: Disk, named: readonly string[] = Object.keys(disk)): ToolLibrary {
  const library = new SoundLibrary()
  const samples = new Map<string, PlanarAudio>()
  const folders: { readonly id: string; readonly path: string }[] = []

  const take = (path: string): string => {
    const known = folders.find((folder) => folder.path === path)
    const id = known?.id ?? `folder ${folders.length + 1}`
    if (!known) folders.push({ id, path })
    for (const file of disk[path]) {
      if ('instrument' in file) {
        library.putInstrument(file.instrument, madePlace(file.path, { folder: id }))
        continue
      }
      const { found, audio } = file
      library.put({ ...found, place: { ...found.place, folder: id } })
      if (audio) samples.set(found.id, audio)
    }
    return id
  }
  const countsIn = (folder: string): LibraryCounts => {
    const entries = library.search({ within: { folder }, limit: Infinity }).hits
    const sounds = entries.flatMap(({ entry }) => (entry.type === 'sound' ? [entry] : []))
    const families: Record<string, number> = {}
    for (const { family } of sounds) families[family.value] = (families[family.value] ?? 0) + 1
    return {
      ...{ sounds: sounds.length, loops: sounds.filter(({ loop }) => loop.value).length },
      ...{ families, instruments: entries.length - sounds.length, away: 0 },
    }
  }
  for (const path of named) take(path)

  return {
    refresh: () => Promise.resolve(),
    folders: () =>
      folders.map(({ id, path }) => ({
        ...{ id, path, name: path.slice(path.lastIndexOf('/') + 1), there: true },
        ...{ lookedMs: 1_700_000_000_000, scanning: false, waiting: 0 },
        ...countsIn(id),
      })),
    search: (query) => Promise.resolve(library.search(query)),
    get: (id) => library.get(id),
    rejected: () => library.rejected(),
    allowed: () => library.allowed(),
    known: (place) => library.known(place),
    missing: (id) =>
      Promise.resolve(
        samples.has(id) || library.get(id)?.type === 'instrument'
          ? null
          : { said: `"${library.get(id)?.name}" is not where it was`, near: [] },
      ),
    audio: (id) => {
      const audio = samples.get(id)
      return audio ? Promise.resolve(audio) : Promise.reject(new Error(`there is no sound ${id}`))
    },
    credit: () => undefined,
    correct: (id, correction) => {
      library.correct(id, correction)
      return Promise.resolve(library.get(id))
    },
    add: (folder) =>
      new Promise((resolve, reject) => {
        if (!Object.hasOwn(disk, folder)) reject(new Error(`There is no folder "${folder}".`))
        else {
          const found = { folder, known: 0, read: disk[folder].length, passed: [], seconds: 1 }
          resolve({ ...found, ...countsIn(take(folder)) })
        }
      }),
    forget: (folder) =>
      new Promise((resolve, reject) => {
        const at = folders.findIndex(({ path }) => path === folder)
        if (at < 0) reject(new Error(`The library has no folder "${folder}".`))
        else {
          library.forget(folders[at].id)
          folders.splice(at, 1)
          resolve()
        }
      }),
  }
}

/** What is made in a folder on a disk, which something tells from any other. */
export const markedWorks = (mark = 'this-folder'): Works => ({
  ...memoryWorks(),
  mark: () => Promise.resolve(mark),
})

/** A host as a test needs one: the jobs are done on this thread, and every call is waited for. */
export const hostOf = (over: Partial<ToolHost> = {}): ToolHost => ({
  ...{ workers: inline, held: new HeldRenders(), works: memoryWorks() },
  ...{ making: new Making(Infinity), records: memoryRecords(), ...over },
})
