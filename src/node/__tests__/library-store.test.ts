// What is kept of a library on disk: that it is whole whatever happens while it
// is written, that what cannot be understood is set aside and not written over,
// and that the word of everybody who has the library open is kept.

import { renameSync } from 'node:fs'
import {
  mkdir,
  mkdtemp,
  open,
  readdir,
  readFile,
  rm,
  writeFile,
  type FileHandle,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { madeFile, madeId } from '../../library/__tests__/made-sounds'
import { SoundLibrary } from '../../library/library'
import { Lock } from '../library/lock'
import { Store, type KeptFolder, type KeptIndex } from '../library/store'

// Much else can be going on at the machine. A wait ends as soon as what it is for has come.
vi.setConfig({ testTimeout: 30_000 })
const until = (holds: () => unknown) => vi.waitFor(holds, { timeout: 20_000, interval: 5 })

/** What the disk answers in place of what it would, by what it is asked and for which file. */
const disk = vi.hoisted((): { refuses?: (asked: string, path: string) => boolean } => ({}))

vi.mock('node:fs/promises', async (original) => {
  const real = await original<Record<string, unknown>>()
  const watched = Object.entries(real).map(([name, value]) => {
    if (typeof value !== 'function') return [name, value] as const
    const call = value as (...given: unknown[]) => unknown
    return [
      name,
      async (path: unknown, ...more: unknown[]) => {
        if (disk.refuses?.(name, String(path))) {
          throw Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' })
        }
        return call(path, ...more)
      },
    ] as const
  })
  return Object.fromEntries(watched)
})

let home: string
const at = (name: string) => join(home, 'library', name)
const textOf = (name: string) => readFile(at(name), 'utf8')
const names = async () => (await readdir(join(home, 'library'))).sort()

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'live-mix-store-'))
})

afterEach(async () => {
  delete disk.refuses
  vi.restoreAllMocks()
  await rm(home, { recursive: true })
})

const PACKS: KeptFolder = { id: 'packs', path: '/Samples', lookedMs: null, credits: [] }

/** An index of sounds with these names. */
function indexOf(...paths: string[]): KeptIndex {
  const library = new SoundLibrary()
  paths.forEach((path, number) => library.put(madeFile(path, { number })))
  return { index: library.index(), instrumentFiles: [], waiting: [] }
}

/** The names of the sounds that are kept. */
async function kept(): Promise<string[]> {
  const { library } = await (await Store.open(home)).load()
  return library.sounds().map(({ name }) => name)
}

/** A store with one folder and two sounds. */
async function filled(): Promise<Store> {
  const store = await Store.open(home)
  await store.saveFolders([PACKS])
  await store.saveIndex(indexOf('Kick.wav', 'Snare.wav'))
  return store
}

describe('what is kept', () => {
  it('is nothing at first, and then what was written last', async () => {
    const empty = await (await Store.open(home)).load()
    expect(empty).toMatchObject({ folders: [], instrumentFiles: [], waiting: [] })
    expect(empty.library.sounds()).toEqual([])

    const stamp = { path: 'Keys/A3.wav', size: 10, changedMs: 5 }
    const folder = {
      ...PACKS,
      lookedMs: 12,
      credits: [
        { ...stamp, path: 'credit.txt', say: 'Made by a friend.' },
        { ...stamp, path: 'Keys/credit.txt', say: null },
      ],
    }
    const instrumentFile = {
      ...{ folder: 'packs', path: 'Keys.sfz' },
      ...{ given: [stamp], lacked: ['Map/low.txt'] },
    }
    const ofOthers = {
      ...{ folder: 'packs', path: 'Keys.adg', outside: '../../etc' },
      given: [stamp, { ...stamp, folder: 'others' }],
      lacked: [
        { name: 'B3.wav' },
        {
          ...{ name: 'C4.wav', beside: '../C4.wav', within: 'Keys/C4.wav', pack: 'Made Up' },
          ...{ whole: '/Elsewhere/Keys/C4.wav', bytes: 10, frames: 5, sampleRate: 48_000 },
        },
      ],
      unsure: [{ name: 'A3.wav', frames: 5 }],
    }
    const waiting = {
      folder: 'packs',
      done: 2,
      total: 9,
      directories: ['', 'Keys'],
      instruments: ['Keys.sfz'],
    }
    const store = await Store.open(home)
    await store.saveFolders([folder])
    await store.saveIndex({
      ...indexOf('Kick.wav'),
      instrumentFiles: [instrumentFile, ofOthers],
      waiting: [waiting],
    })
    const { library, ...rest } = await (await Store.open(home)).load()
    expect(library.sounds().map(({ name }) => name)).toEqual(['Kick'])
    expect(rest).toEqual({
      folders: [folder],
      instrumentFiles: [instrumentFile, ofOthers],
      waiting: [waiting],
    })
    expect(await names()).toEqual(['folders.json', 'index.json'])
  })

  it('is the last whole one when the disk is full in the middle of writing', async () => {
    const store = await filled()
    const before = await textOf('index.json')
    const file = await open(at('index.json'))
    const proto = Object.getPrototypeOf(file) as FileHandle
    await file.close()
    const { writeFile: write } = proto
    vi.spyOn(proto, 'writeFile').mockImplementation(async function (this: FileHandle, content) {
      await write.call(this, (content as string).slice(0, 100))
      throw Object.assign(new Error('ENOSPC: no space left'), { code: 'ENOSPC' })
    })
    await expect(store.saveIndex(indexOf('Clap.wav'))).rejects.toThrow(
      `"${at('index.json')}" cannot be written: the system says ENOSPC. See that this program may write there and that the disk has room, then ask again.`,
    )
    expect(await textOf('index.json')).toBe(before)
    expect(await names()).toEqual(['folders.json', 'index.json'])
  })

  it('is nowhere when its folder cannot be made, and whoever asks is told what to do', async () => {
    await writeFile(join(home, 'library'), 'a file')
    await expect(Store.open(home)).rejects.toThrow(
      `The library keeps its files in "${join(home, 'library')}", and that cannot be made: the system says EEXIST. See that this program may write there, or name another folder in LIVE_MIX_HOME.`,
    )
  })

  it('has no sounds of a folder that nobody named', async () => {
    const store = await filled()
    await store.saveFolders([{ ...PACKS, id: 'others' }])
    expect(await kept()).toEqual([])
  })

  it('is kept again after a person threw its folder away while it was open', async () => {
    const store = await filled()
    await rm(join(home, 'library'), { recursive: true })
    const lock = await store.take()
    if (!(lock instanceof Lock)) throw new Error('Somebody else has the lock.')
    await store.saveIndex(indexOf('Clap.wav'))
    await store.saveFolders([PACKS])
    await lock.release()
    expect(await kept()).toEqual(['Clap'])
  })

  it('is known to be new when another program has written it', async () => {
    const mine = await filled()
    expect(await mine.isIndexNew()).toBe(false)
    const theirs = await Store.open(home)
    await theirs.load()
    await theirs.saveIndex(indexOf('Clap.wav'))
    expect(await theirs.isIndexNew()).toBe(false)
    expect(await mine.isIndexNew()).toBe(true)
    await mine.load()
    expect(await mine.isIndexNew()).toBe(false)
    await theirs.saveFolders([{ ...PACKS, lookedMs: 12 }])
    expect(await mine.isIndexNew()).toBe(true)
  })

  it('is known to be new also when that was while it was read', async () => {
    const mine = await filled()
    await writeFile(at('theirs'), await textOf('index.json'))
    let wasRead = false
    disk.refuses = (asked, path) => {
      // What is asked next comes after the other program has written it.
      if (wasRead) renameSync(at('theirs'), at('index.json'))
      wasRead = !wasRead && asked === 'readFile' && path.endsWith('index.json')
      return false
    }
    await mine.load()
    expect(await names()).toEqual(['folders.json', 'index.json'])
    expect(await mine.isIndexNew()).toBe(true)
  })
})

describe('what cannot be understood', () => {
  it('is set aside when it is an index, and the folders are to be looked through anew', async () => {
    await (await filled()).saveFolders([{ ...PACKS, lookedMs: 12 }])
    const broken = (await textOf('index.json')).slice(0, 200)
    const other = JSON.stringify({ version: 0, sounds: 'another way' })
    for (const [i, text] of [broken, other].entries()) {
      await writeFile(at('index.json'), text)
      const store = await Store.open(home)
      const { library, folders } = await store.load()
      expect(library.sounds()).toEqual([])
      // That nothing is known to be in it does not mean that nothing was found there.
      expect(folders).toEqual([{ ...PACKS, lookedMs: null }])
      // It is left as it is until there is something to write.
      expect(await textOf('index.json')).toBe(text)
      await store.saveIndex(indexOf('Clap.wav'))
      await store.saveIndex(indexOf('Clap.wav', 'Hat.wav'))
      expect(await textOf(`index.unread-${i + 1}.json`)).toBe(text)
      expect(await kept()).toEqual(['Clap', 'Hat'])
    }
    expect(await names()).toEqual([
      'folders.json',
      'index.json',
      'index.unread-1.json',
      'index.unread-2.json',
    ])
  })

  it('is left as it is when a newer live-mix wrote it, and whoever asks is told', async () => {
    const store = await filled()
    await store.correct(madeId(0), { by: 'person', name: 'Mine' })
    const later = JSON.stringify({ version: 2, sounds: 'another way' })
    for (const name of ['index.json', 'folders.json', 'corrections.json']) {
      const before = await textOf(name)
      await writeFile(at(name), later)
      await expect((await Store.open(home)).load()).rejects.toThrow(
        `"${at(name)}" was written by a newer live-mix, and this one would not understand it. Update this one, or name another folder in LIVE_MIX_HOME.`,
      )
      expect(await textOf(name)).toBe(later)
      await writeFile(at(name), before)
    }
    await writeFile(at('corrections.json'), later)
    const saying = store.correct(madeId(1), { by: 'person', name: 'New' })
    await expect(saying).rejects.toThrow('a newer live-mix')
    expect(await textOf('corrections.json')).toBe(later)
    expect(await names()).toEqual(['corrections.json', 'folders.json', 'index.json'])
  })

  it('is set aside when it is the list of folders, and what else is in it is kept', async () => {
    await filled()
    const damaged = [{ path: '/No id' }, { ...PACKS, id: 'others', credits: [{ say: 'Me' }] }]
    const text = JSON.stringify({ version: 1, folders: [PACKS, ...damaged] })
    await writeFile(at('folders.json'), text)
    const store = await Store.open(home)
    const { folders } = await store.load()
    expect(folders).toEqual([PACKS])
    await store.saveFolders(folders)
    expect(await textOf('folders.unread-1.json')).toBe(text)
  })

  it('is left out of what the index has beside the sounds', async () => {
    const store = await filled()
    const whole = { folder: 'packs', path: 'Keys.sfz', given: [], lacked: [] }
    const damaged = [
      { ...whole, given: [{ path: 'A3.wav' }] },
      { ...whole, given: [{ path: 'A3.wav', size: 10, changedMs: 5, folder: 1 }] },
      { ...whole, lacked: [1] },
      { ...whole, lacked: [{ beside: 'A3.wav' }] },
      { ...whole, lacked: [{ name: 'A3.wav', whole: 1 }] },
      { ...whole, lacked: [{ name: 'A3.wav', bytes: '10' }] },
      { ...whole, unsure: ['A3.wav'] },
      { ...whole, outside: 1 },
      'Keys.sfz',
    ]
    await store.saveIndex({
      ...indexOf('Kick.wav'),
      instrumentFiles: [whole, ...damaged] as never,
      waiting: [
        { folder: 'packs', done: 1, total: 2, directories: 'all', instruments: [] },
      ] as never,
    })
    const { library, instrumentFiles, waiting } = await (await Store.open(home)).load()
    expect(library.sounds()).toHaveLength(1)
    expect(instrumentFiles).toEqual([whole])
    expect(waiting).toEqual([])
  })

  it('is copied before it is written over when it is a part of the corrections', async () => {
    const [kick, snare] = [madeId(0), madeId(1)]
    const said = [{ by: 'person', family: 'clap' }]
    const text = JSON.stringify({
      version: 1,
      corrections: [
        { id: kick, said },
        { id: 'the snare', said },
      ],
    })
    const store = await filled()
    await writeFile(at('corrections.json'), text)
    await store.correct(snare, { by: 'model', name: 'Dry' })
    await store.correct(snare, { by: 'model', loop: false })
    expect(await textOf('corrections.unread-1.json')).toBe(text)
    expect(await names()).not.toContain('corrections.unread-2.json')
    const { library } = await (await Store.open(home)).load()
    expect(library.get(kick)?.family.value).toBe('clap')
    expect(library.get(snare)).toMatchObject({ name: 'Dry', loop: { value: false, from: 'model' } })
  })

  it('is not taken for nothing when the system does not let it be read', async () => {
    const store = await filled()
    await store.correct(madeId(0), { by: 'person', name: 'Mine' })
    const before = await textOf('corrections.json')
    disk.refuses = (asked, path) => asked === 'readFile' && path.endsWith('corrections.json')
    await expect(store.load()).rejects.toThrow(
      `"${at('corrections.json')}" cannot be read: the system says EACCES. See that this program may read it, then ask again.`,
    )
    await expect(store.correct(madeId(1), { by: 'person', name: 'New' })).rejects.toThrow('EACCES')
    delete disk.refuses
    expect(await textOf('corrections.json')).toBe(before)
    // Whoever comes next does not wait for a lock that was left.
    await store.correct(madeId(1), { by: 'person', name: 'New' })
  })
})

describe('what is said', () => {
  it('is kept when two say something in the same moment, and each learns of the other', async () => {
    const [mine, theirs] = [await filled(), await Store.open(home)]
    await Promise.all([mine.load(), theirs.load()])
    const ids = Array.from({ length: 10 }, (_, number) => madeId(number))
    const learnt = await Promise.all(
      ids.map(async (id, i) => {
        const store = i % 2 === 0 ? mine : theirs
        // One program has one correction under way at a time.
        await until(() => expect(turn[i % 2]).toBe(i))
        const said = await store.correct(id, { by: 'person', name: `Number ${i}` })
        turn[i % 2] += 2
        return said.map((each) => each.id)
      }),
    )
    const { library } = await (await Store.open(home)).load()
    expect(
      library
        .corrections()
        .corrections.map(({ id }) => id)
        .sort(),
    ).toEqual([...ids].sort())
    const rest = [await mine.newlySaid(), await theirs.newlySaid()]
    for (const own of [0, 1]) {
      const all = [
        ...learnt.filter((_, i) => i % 2 === own).flat(),
        ...rest[own].map(({ id }) => id),
      ]
      expect([...new Set(all)].sort()).toEqual([...ids].sort())
    }
    expect(await mine.newlySaid()).toEqual([])
  })
})

/** Whose turn it is in each of two programs. */
const turn = [0, 1]

describe('what a program left that ended in the middle of writing', () => {
  it('is taken away by the next that may write', async () => {
    await mkdir(join(home, 'library'))
    const left = ['index.json.1.new', 'folders.json.2.new', 'corrections.json.3.new']
    for (const name of left) await writeFile(at(name), 'half')
    await writeFile(at('index.unread-1.json'), 'old')
    const store = await Store.open(home)
    const lock = await store.take()
    expect(await names()).toEqual(['corrections.json.3.new', 'index.unread-1.json', 'scan.lock'])
    await store.correct(madeId(0), { by: 'person', name: 'Mine' })
    await (lock as Lock).release()
    expect(await names()).toEqual(['corrections.json', 'index.unread-1.json'])
  })
})
