// The instruments that are made here, on disk: each version is a file that stays
// as it is, the name leads to the newest one, and what a person did to a file,
// or another program made, is there with the next question.

import { writeFileSync } from 'node:fs'
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  utimes,
  writeFile,
} from 'node:fs/promises'
import { hostname, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { inline, type Workers } from '../../headless/jobs'
import { type OwnInstrument, spread, type Take } from '../../library/instruments/own'
import { ownFile } from '../../library/instruments/own-file'
import { type LibraryInstrument } from '../../library/types'
import { DiskLibrary } from '../library/disk-library'
import { idsOf, notesOf, oneAfterAnother, stretchAt, wavOf, workersThat } from './library-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

/** What comes of asking the disk for a folder or a file: the code of what it says where it does nothing. */
const disk = vi.hoisted(
  (): { asked?: (path: string, given: unknown) => string | undefined } => ({}),
)

vi.mock('node:fs/promises', async (original) => {
  const real = await original<Record<string, (...given: unknown[]) => unknown>>()
  const watched = ['mkdir', 'open'].map((name) => {
    const call = async (path: unknown, ...more: unknown[]) => {
      const code = disk.asked?.(String(path), more[0])
      if (code !== undefined) throw Object.assign(new Error(code), { code, errno: -1 })
      return real[name](path, ...more)
    }
    return [name, call] as const
  })
  return { ...real, ...Object.fromEntries(watched) }
})

let base: string
const libraries: DiskLibrary[] = []

const at = (path: string) => join(base, path)
const [low, high] = notesOf()
const [lowId, highId] = idsOf()
const OURS = 'home/instruments'

async function put(path: string, content: Uint8Array | string): Promise<void> {
  await mkdir(dirname(at(path)), { recursive: true })
  await writeFile(at(path), content)
}

async function opening(workers: Workers = inline): Promise<DiskLibrary> {
  const library = await DiskLibrary.open({ home: at('home'), workers, ffmpeg: null })
  libraries.push(library)
  return library
}

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-own-')))
  await put('One/Low Pluck.wav', wavOf(low))
  await put('Two/High Pluck.wav', wavOf(high))
})

afterEach(async () => {
  delete disk.asked
  await Promise.all(libraries.splice(0).map((library) => library.close()))
  await rm(base, { recursive: true })
})

/** An instrument of these takes, one on each key from 48 up. */
const plucks = (...takes: readonly Partial<Take>[]): OwnInstrument => ({
  keys: spread(
    takes.map((take, i) => ({
      key: 48 + 4 * i,
      takes: [{ sound: [lowId, highId][i % 2], name: ['Low Pluck', 'High Pluck'][i % 2], ...take }],
    })),
  ),
  ...{ stops: {}, right: [], weak: [] },
})

const keep = (library: DiskLibrary, name: string, instrument: OwnInstrument) =>
  library.instruments.keep(name, (called) => ownFile(called, instrument))

/** What a name leads to, which has to be an instrument that can be played. */
function named(library: DiskLibrary, name: string): LibraryInstrument {
  const found = library.instruments.named(name)
  if (!found || !('entry' in found)) throw new Error(JSON.stringify(found))
  return found.entry
}

const soundsIn = ({ zones }: LibraryInstrument) => zones.map(({ sound }) => sound)

describe('an instrument that is made here', () => {
  it('is an entry of the library, out of recordings that lie in several folders', async () => {
    const library = await opening()
    await library.add(at('One'))
    await library.add(at('Two'))
    const kept = await keep(library, 'evening plucks', plucks({}, {}))
    expect(kept).toEqual({ name: 'evening plucks', version: 1, isNew: true })
    const made = named(library, 'evening plucks')
    expect(soundsIn(made)).toEqual([lowId, highId])
    expect(library.get(made.id)).toEqual(made)
    expect(await library.missing(made.id)).toBeNull()
    const { hits } = await library.search({ text: 'evening plucks', type: 'instrument' })
    expect(hits[0].entry.id).toBe(made.id)
    // Its folder is none that anybody named.
    expect(library.folders().map(({ path }) => path)).toEqual([at('One'), at('Two')])
    expect(await readdir(at(OURS))).toEqual(['evening plucks@1.sfz'])
  })

  it('keeps every version, and the name leads to the newest', async () => {
    const library = await opening()
    await library.add(at('One'))
    await library.add(at('Two'))
    const versions = [plucks({}), plucks({}, {}), plucks({ level: -3 }, {})]
    const made: LibraryInstrument[] = []
    for (const each of versions) {
      await keep(library, 'evening plucks', each)
      made.push(named(library, 'evening plucks'))
    }
    expect(new Set(made.map(({ id }) => id)).size).toBe(3)
    // One that has the same in it as another is still one of its own, by its number and by its name.
    await keep(library, 'other plucks', plucks({}))
    await keep(library, 'other plucks', plucks({}, {}))
    await keep(library, 'other plucks', plucks({}))
    const others = [1, 2, 3].map((version) => named(library, `other plucks@${version}`).id)
    expect(new Set([...others, ...made.map(({ id }) => id)]).size).toBe(6)
    expect(named(library, 'other plucks').id).toBe(others[2])
    // Today and after a restart.
    for (const each of [library, await opening()]) {
      expect(named(each, 'Evening Plucks').id).toBe(made[2].id)
      expect(named(each, 'evening plucks@1').id).toBe(made[0].id)
      expect(named(each, 'evening plucks@2').id).toBe(made[1].id)
      expect(each.get(made[0].id)).toMatchObject({ name: 'evening plucks@1', zones: made[0].zones })
      expect(each.instruments.named('evening plucks@7')).toEqual({
        wrong: 'there is no version 7 of "evening plucks": the newest is evening plucks@3',
      })
      expect(each.instruments.named('evening')).toBeUndefined()
    }
    // The same once more is no version.
    const same = { name: 'evening plucks', version: 3, isNew: false }
    expect(await keep(library, 'Evening Plucks', versions[2])).toEqual(same)
    expect((await readdir(at(OURS))).filter((name) => name.startsWith('evening'))).toHaveLength(3)
  })

  it('is read as a person has changed it, and the version before it stands where a file goes', async () => {
    const library = await opening()
    await library.add(at('One'))
    await keep(library, 'plucks', plucks({}))
    await keep(library, 'plucks', plucks({ level: -3 }))
    const before = named(library, 'plucks')
    const file = at(`${OURS}/plucks@2.sfz`)
    await writeFile(file, (await readFile(file, 'utf8')).replace('volume=-3', 'volume=-4.5'))
    await library.refresh()
    expect(named(library, 'plucks').zones[0].gainDb).toBe(-4.5)
    // What was made with it as it was is told that it is gone, and does not sound otherwise.
    expect(library.get(before.id)).toBeUndefined()

    await rm(file)
    await library.refresh()
    expect(named(library, 'plucks')).toMatchObject({ own: { version: 1 } })
    // The number of one that is gone is given again only where it was the last.
    expect((await keep(library, 'plucks', plucks({ level: 1 }))).version).toBe(2)
  })

  it('is the same to whoever plays it and to whoever changes it, in whatever letters a person saved it', async () => {
    const library = await opening()
    await library.add(at('One'))
    await keep(library, 'cordes grêles', plucks({ name: 'Corde grêle' }))
    const text = await readFile(at(`${OURS}/cordes grêles@1.sfz`), 'utf8')
    const louder = text.replace(/(sample=\S+)/, '$1 volume=-3')
    const saved = [Buffer.from(louder, 'latin1'), Buffer.from(`\ufeff${louder}`, 'utf16le')]
    for (const [i, bytes] of saved.entries()) {
      await put(`${OURS}/cordes grêles@${i + 2}.sfz`, bytes)
      await library.refresh()
      expect(named(library, 'cordes grêles').zones).toMatchObject([{ sound: lowId, gainDb: -3 }])
      const newest = { name: 'cordes grêles', version: i + 2 }
      expect(await library.instruments.text(newest)).toBe(louder)
    }
  })

  it('is told of a recording that is away by its name, and is the same one when that is back', async () => {
    const library = await opening()
    await library.add(at('One'))
    await library.add(at('Two'))
    await keep(library, 'plucks', plucks({}, {}))
    const { id } = named(library, 'plucks')
    // The disk is not connected.
    await rename(at('Two'), at('Elsewhere'))
    await library.refresh()
    expect(named(library, 'plucks').id).toBe(id)
    expect((await library.missing(id))?.said).toContain('"High Pluck" cannot be played')
    await rename(at('Elsewhere'), at('Two'))
    expect(await library.missing(id)).toBeNull()
    // The library does not know it any more.
    await library.forget(at('Two'))
    await library.refresh()
    expect(named(library, 'plucks').id).toBe(id)
    expect((await library.missing(id))?.said).toBe(
      'The instrument "plucks" lacks a recording: "High Pluck", which is in no folder of the library that is there now. Connect the disk that it is on, or name the folder again.',
    )
    await library.forget(at('One'))
    await library.refresh()
    expect(library.instruments.named('plucks')).toEqual({
      ...{ name: 'plucks', version: 1 },
      wrong: '"plucks@1": None of the 2 sounds it names was found. The first is "Low Pluck".',
    })
    await library.add(at('Two'))
    await library.add(at('One'))
    expect(await library.missing(id)).toBeNull()
    expect(named(library, 'plucks').id).toBe(id)
  })

  it('plays a part of a recording from where that lies now, with another one in its old place', async () => {
    await put('Three/Both.wav', wavOf(oneAfterAnother([48, 52])))
    const library = await opening()
    await library.add(at('Three'))
    const { hits } = await library.search({ text: 'both' })
    const its = { sound: hits[0].entry.id, name: 'Both', ...stretchAt(0) }
    await keep(library, 'plucks', plucks(its))
    const { id } = named(library, 'plucks')
    await rename(at('Three/Both.wav'), at('Three/Old.wav'))
    await put('Three/Both.wav', wavOf(high))
    await library.add(at('Three'))
    expect(await library.missing(id)).toBeNull()
    expect(named(library, 'plucks').id).toBe(id)
    expect((await library.audio(lowId)).channels[0]).toEqual(low)
  })

  it('plays its part of a recording at every start once the file has come back with another time', async () => {
    const restarted = async () => {
      await Promise.all(libraries.splice(0).map((each) => each.close()))
      return opening()
    }
    const library = await opening()
    await library.add(at('One'))
    await library.add(at('Two'))
    await keep(library, 'plucks', plucks({ fade: 4800 }, { fade: 4800 }))
    const { id } = named(library, 'plucks')
    // As it comes out of a backup.
    for (const file of ['One/Low Pluck.wav', 'Two/High Pluck.wav']) {
      await utimes(at(file), 1_700_000_000, 1_700_000_000)
    }
    for (let start = 1; start <= 3; start += 1) {
      const again = await restarted()
      expect(named(again, 'plucks').id).toBe(id)
      expect(await again.missing(id)).toBeNull()
    }
    // Another recording that was saved over one of them is not played in its place.
    await put('Two/High Pluck.wav', wavOf(oneAfterAnother([64, 67])))
    for (let start = 1; start <= 2; start += 1) {
      const again = await restarted()
      const { id: its } = named(again, 'plucks')
      expect((await again.missing(its))?.said).toContain('lacks a recording')
      expect((await again.missing(its))?.said).toContain('"High Pluck"')
    }
  })

  it('has a stretch of a recording heard once, by whoever has the library open first', async () => {
    let heard = 0
    const counting = workersThat((_, job) => {
      heard += 1
      return job()
    })
    await put('Three/Both.wav', wavOf(oneAfterAnother([48, 52])))
    const library = await opening(counting)
    await library.add(at('Three'))
    const { hits } = await library.search({ text: 'both' })
    const its = { sound: hits[0].entry.id, name: 'Both' }
    const those = [0, 1].map((i) => ({ ...its, ...stretchAt(i) }))
    await keep(library, 'plucks', plucks(...those))
    expect(soundsIn(named(library, 'plucks'))).toEqual([lowId, highId])
    // The file, and each stretch.
    expect(heard).toBe(3)
    await keep(library, 'plucks', plucks(those[0], { ...those[1], level: -2 }))
    expect(soundsIn(named(library, 'plucks'))).toEqual([lowId, highId])
    const again = await opening(counting)
    expect(soundsIn(named(again, 'plucks'))).toEqual([lowId, highId])
    expect(heard).toBe(3)
  })
})

describe('keeping one', () => {
  it('says what is wrong where nothing can be written, and leaves nothing half', async () => {
    await put(OURS, 'This is a file, and no folder.')
    const library = await opening()
    await library.add(at('One'))
    await expect(keep(library, 'plucks', plucks({}))).rejects.toThrow(
      `Nothing can be kept in "${at(OURS)}": the system says EEXIST. Look at whether it is a folder, and whether the disk it is on is connected.`,
    )
    expect(library.instruments.named('plucks')).toBeUndefined()
    // All else goes on as before.
    expect((await library.search({ text: 'low pluck' })).hits[0].entry.id).toBe(lowId)
  })

  it('says that nothing may be written where the disk takes no writing, with its folder there or not', async () => {
    const library = await opening()
    await library.add(at('One'))
    // Such a disk is asked for a folder with all that it lies in, and answers that there is none.
    disk.asked = (path, given) => {
      if (!path.startsWith(at(OURS))) return undefined
      return JSON.stringify(given) === '{"recursive":true}' ? 'ENOENT' : 'EROFS'
    }
    await expect(keep(library, 'plucks', plucks({}))).rejects.toThrow(
      `Nothing can be kept in "${at(OURS)}": the system says EROFS. Allow this program to write there, or name another folder.`,
    )
    delete disk.asked
    await keep(library, 'plucks', plucks({}))
    disk.asked = (path, given) =>
      path.startsWith(at(OURS)) && typeof given === 'string' ? 'EROFS' : undefined
    await expect(keep(library, 'plucks', plucks({ level: 1 }))).rejects.toThrow(
      /cannot be written: the system says EROFS\. See that this program may write there/,
    )
    expect(await readdir(at(OURS))).toEqual(['plucks@1.sfz'])
    // What was made before is played as ever.
    expect(named(library, 'plucks').own?.version).toBe(1)
  })

  it('passes over what a program left that was ended in the middle', async () => {
    const library = await opening()
    await library.add(at('One'))
    await keep(library, 'plucks', plucks({}))
    const whole = await readFile(at(`${OURS}/plucks@1.sfz`), 'utf8')
    // Half of a file that had no name yet, and the lock of a program that is no more.
    await put(`${OURS}/.3b2c.new`, whole.slice(0, whole.length / 2))
    const dead = { pid: 2 ** 22 + 1, host: hostname(), since: '2026-01-01' }
    await put(`${OURS}/.writing`, JSON.stringify(dead))
    const other = await opening()
    expect(named(other, 'plucks')).toMatchObject({ own: { version: 1 } })
    expect((await keep(other, 'plucks', plucks({ level: 2 }))).version).toBe(2)
    expect((await readdir(at(OURS))).sort()).toEqual(['plucks@1.sfz', 'plucks@2.sfz'])
  })

  it('leaves its folder for no name, and makes one of it that every disk takes', async () => {
    const library = await opening()
    await library.add(at('One'))
    const names = [
      ['../../elsewhere', 'elsewhere'],
      ['/One/plucks', 'One plucks'],
      ['Plucks: soft/hard?', 'Plucks soft hard'],
      ['plucks@7', 'plucks 7'],
      ['con', 'con instrument'],
      ['...', 'instrument'],
      [`what ${'was '.repeat(20)}played`, `what${' was'.repeat(14)}`],
    ]
    for (const [asked, name] of names) {
      expect(await keep(library, asked, plucks({}))).toEqual({ name, version: 1, isNew: true })
      expect(named(library, name).own?.version).toBe(1)
    }
    // A piece has it by the name that it was asked for under. A number is that of a version there, and signs alone are none.
    const others = names.filter(([asked]) => !['plucks@7', '...'].includes(asked))
    for (const [asked, name] of others) {
      expect(library.instruments.named(asked), asked).toEqual(library.instruments.named(name))
    }
    expect(library.instruments.named('...')).toBeUndefined()
    const files = names.map(([, name]) => `${name}@1.sfz`)
    expect((await readdir(at(OURS))).sort()).toEqual(files.sort())
    expect((await readdir(base)).sort()).toEqual(['One', 'Two', 'home'])
    expect(await readdir(at('One'))).toEqual(['Low Pluck.wav'])
  })

  it('writes over nothing that a person put there', async () => {
    const library = await opening()
    await library.add(at('One'))
    await put(`${OURS}/plucks.sfz`, `<region> sample=${lowId} key=48 // Low Pluck`)
    await put(`${OURS}/plucks@3.sfz`, 'No instrument at all.')
    expect((await keep(library, 'plucks', plucks({}))).version).toBe(4)
    expect(await readFile(at(`${OURS}/plucks@3.sfz`), 'utf8')).toBe('No instrument at all.')
    expect(library.instruments.named('plucks@3')).toMatchObject({
      wrong: expect.stringContaining('names no sound to play') as string,
    })
    // Another one is laid there while the next is written, once that has its number.
    disk.asked = (path) => {
      if (path.endsWith('.new')) writeFileSync(at(`${OURS}/plucks@5.sfz`), 'Mine.')
      return undefined
    }
    expect((await keep(library, 'plucks', plucks({ level: 1 }))).version).toBe(6)
    expect(await readFile(at(`${OURS}/plucks@5.sfz`), 'utf8')).toBe('Mine.')
  })
})
