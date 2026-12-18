// Records on a disk that cannot be read. What a person said is in them, so a
// list says of each that it is not in it, and a list that is not whole for a
// reason of the disk is none. A stand-in refuses what a disk can refuse: a test
// can run as somebody who may read everything.

import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type RecordKind, type Unread } from '../../headless/tools/records'
import { diskRecords } from '../records'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

/** What the disk refuses to read, and how many files are being read. */
const disk = vi.hoisted(
  (): { refuses?: (path: string) => string | undefined; reading: number } => ({
    reading: 0,
  }),
)
/** The most files that were being read at once. */
let most: number

vi.mock('node:fs/promises', async (original) => {
  const real = await original<{ readFile: (...given: unknown[]) => Promise<unknown> }>()
  return {
    ...real,
    readFile: async (...given: unknown[]) => {
      const code = disk.refuses?.(String(given[0]))
      if (code !== undefined) throw Object.assign(new Error(code), { code })
      disk.reading += 1
      most = Math.max(most, disk.reading)
      try {
        return await real.readFile(...given)
      } finally {
        disk.reading -= 1
      }
    },
  }
})

let home: string

beforeEach(async () => {
  most = 0
  home = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-unread-')))
})

afterEach(async () => {
  delete disk.refuses
  await rm(home, { recursive: true })
})

/** Keeps a record under each of these names, and answers the path of each. */
async function keep(kind: RecordKind, ...names: readonly string[]): Promise<string[]> {
  const records = diskRecords(home)
  const paths: string[] = []
  for (const name of names) {
    await records.keep(kind, name, { name })
    const files = await readdir(join(home, kind))
    paths.push(join(home, kind, files.find((file) => file.startsWith(`${name}-`)) ?? ''))
  }
  return paths
}

/** The names of all of a kind, and what is told of those that are not among them. */
async function listed(kind: RecordKind): Promise<{ names: string[]; told: Unread[] }> {
  const told: Unread[] = []
  const all = await diskRecords(home).all(kind, (its) => told.push(its))
  return { names: all.map(({ name }) => name), told }
}

const ofNewer = (name: string): string =>
  JSON.stringify({ version: 2, name, record: { other: true } })

describe('a list of records', () => {
  it('tells of each that a newer live-mix wrote, that was cut off or that is none', async () => {
    const [, newer, cut, other] = await keep('verdicts', 'a', 'b', 'c', 'd', 'e')
    await writeFile(newer, ofNewer('b'))
    const text = await readFile(cut, 'utf8')
    await writeFile(cut, text.slice(0, text.length / 2))
    await writeFile(other, '[1, 2, 3]')
    expect(await listed('verdicts')).toEqual({
      names: ['a', 'e'],
      told: [
        { path: newer, why: 'newer' },
        { path: cut, why: 'broken' },
        { path: other, why: 'broken' },
      ],
    })
    // Whoever does not ask is told nothing, and gets the same.
    const all = await diskRecords(home).all('verdicts')
    expect(all.map(({ name }) => name)).toEqual(['a', 'e'])
  })

  it('takes one for that of a newer live-mix by its version alone, whatever else is in it', async () => {
    const [path] = await keep('verdicts', 'a', 'b')
    for (const its of [{ version: 2 }, { version: 3, name: 7, record: [] }]) {
      await writeFile(path, JSON.stringify(its))
      expect(await listed('verdicts')).toEqual({ names: ['b'], told: [{ path, why: 'newer' }] })
    }
  })

  it('tells of nothing that is no record', async () => {
    const [path] = await keep('profiles', 'a')
    const folder = join(home, 'profiles')
    const text = await readFile(path)
    const file = path.slice(folder.length + 1)
    // A copy, under a name that has all a record's has, and under one that has not.
    await writeFile(join(folder, `copy of ${file}`), text)
    await writeFile(join(folder, 'copy of a.json'), 'no record')
    // What a write leaves that was cut off, what an editor does, and what some disks put beside each file.
    await writeFile(`${path}.0a1b.new`, '{"version": 1, "name": "a", "rec')
    await writeFile(`${path}~`, 'x')
    await writeFile(join(folder, `._${file}`), 'x')
    await writeFile(join(folder, '.DS_Store'), 'x')
    await writeFile(join(folder, 'notes.txt'), 'x')
    await mkdir(join(folder, 'old-abcdefghijkl.json'))
    expect(await listed('profiles')).toEqual({ names: ['a'], told: [] })
    expect(await listed('verdicts')).toEqual({ names: [], told: [] })
  })

  it.each(['EACCES', 'EPERM'])('tells of one that this program may not open: %s', async (code) => {
    const [path] = await keep('rejections', 'a', 'b')
    disk.refuses = (its) => (its === path ? code : undefined)
    expect(await listed('rejections')).toEqual({ names: ['b'], told: [{ path, why: 'closed' }] })
  })

  it('tells of none that is taken away while it is read', async () => {
    const [path] = await keep('rejections', 'a', 'b')
    disk.refuses = (its) => (its === path ? 'ENOENT' : undefined)
    expect(await listed('rejections')).toEqual({ names: ['b'], told: [] })
  })

  it.each(['EMFILE', 'ENFILE', 'EIO'])(
    'is none where the disk fails, and not the file: %s',
    async (code) => {
      const [, path] = await keep('verdicts', 'a', 'b', 'c')
      await writeFile(join(home, 'verdicts', 'd-abcdefghijkl.json'), 'no record')
      disk.refuses = (its) => (its === path ? code : undefined)
      const told: Unread[] = []
      await expect(diskRecords(home).all('verdicts', (its) => told.push(its))).rejects.toThrow(
        `"${path}" cannot be read: the system says ${code}. See that this program may read it, then ask again.`,
      )
      expect(told).toEqual([])
    },
  )

  it('is read a few files at a time, however many there are and are asked for', async () => {
    const names = Array.from({ length: 100 }, (_, number) => String(number))
    const records = diskRecords(home)
    await Promise.all(names.map((name) => records.keep('verdicts', name, { name })))
    await Promise.all(names.map((name) => records.keep('rejections', name, { name })))
    most = 0
    const [verdicts, rejections] = await Promise.all([
      records.all('verdicts'),
      records.all('rejections'),
    ])
    expect(verdicts).toHaveLength(100)
    expect(rejections).toHaveLength(100)
    expect(most).toBeLessThanOrEqual(32)
    // One after the other would take as many times longer.
    expect(most).toBeGreaterThan(8)
  })
})

describe('a record that is kept again', () => {
  it.each(['EACCES', 'EPERM'])(
    'stays as it was where this program may not open it, and why is said: %s',
    async (code) => {
      const [path] = await keep('rejections', 'a')
      const before = await readFile(path, 'utf8')
      disk.refuses = (its) => (its === path ? code : undefined)
      await expect(diskRecords(home).keep('rejections', 'a', { other: true })).rejects.toThrow(
        `"${path}" cannot be read: the system does not allow it. See that this program may read it, then ask again.`,
      )
      delete disk.refuses
      expect(await readFile(path, 'utf8')).toBe(before)
    },
  )
})

describe('a record that is taken away', () => {
  it('stays where a newer live-mix wrote it, and that is said as it is where it is kept again', async () => {
    const [path] = await keep('rejections', 'a')
    await writeFile(path, ofNewer('a'))
    const records = diskRecords(home)
    const said = `"${path}" was written by a newer live-mix, and this one would not understand it. Update this one, or name another folder in LIVE_MIX_HOME.`
    await expect(records.keep('rejections', 'a', {})).rejects.toThrow(said)
    await expect(records.drop('rejections', 'a')).rejects.toThrow(said)
    expect(await readFile(path, 'utf8')).toBe(ofNewer('a'))
  })

  it('is gone where nobody can read it', async () => {
    const records = diskRecords(home)
    const [cut, closed] = await keep('rejections', 'a', 'b')
    await writeFile(cut, '{"version": 1, "na')
    expect(await records.drop('rejections', 'a')).toBe(true)
    disk.refuses = (its) => (its === closed ? 'EACCES' : undefined)
    expect(await records.drop('rejections', 'b')).toBe(true)
    expect(await readdir(join(home, 'rejections'))).toEqual([])
  })
})
