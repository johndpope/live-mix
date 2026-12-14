// Where the library keeps what it knows, how a folder that a person wrote is
// read, and the folder another program saves sounds in, which is offered to them
// and not looked into.

import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { home, knownFolders, wholePath } from '../library/places'

/** What was asked of the disk by its name in `node:fs`, besides whether something is there. */
const looked = vi.hoisted((): string[] => [])

vi.mock('node:fs', async (original) => {
  const disk = await original<Record<string, unknown>>()
  const watched = Object.entries(disk).map(([name, value]) => {
    if (typeof value !== 'function' || !/^(open|read)/.test(name)) return [name, value] as const
    const call = value as (...given: unknown[]) => unknown
    return [
      name,
      (...given: unknown[]) => {
        looked.push(name)
        return call(...given)
      },
    ] as const
  })
  return Object.fromEntries(watched)
})

let person: string

beforeEach(async () => {
  person = await mkdtemp(join(tmpdir(), 'live-mix-places-'))
})

afterEach(() => rm(person, { recursive: true }))

describe('where the library is kept', () => {
  it('is a hidden folder in the home of the person, unless a variable names another', () => {
    expect(home({})).toBe(join(homedir(), '.live-mix'))
    expect(home({ LIVE_MIX_HOME: '/data/sounds' })).toBe('/data/sounds')
    expect(home({ LIVE_MIX_HOME: '' })).toBe(join(homedir(), '.live-mix'))
  })

  it('reads ~ in the variable, which no shell has been over in a settings file', () => {
    expect(home({ LIVE_MIX_HOME: '~/Music/.live-mix' })).toBe(join(homedir(), 'Music', '.live-mix'))
  })
})

describe('a folder as a person writes it', () => {
  it('is whole when ~ stands for their home', () => {
    const kim = { home: '/Users/kim', platform: 'darwin' } as const
    expect(wholePath('~', kim)).toBe('/Users/kim')
    expect(wholePath('~/Music/Samples/', kim)).toBe('/Users/kim/Music/Samples')
    expect(wholePath('/Volumes/Disk/Samples', kim)).toBe('/Volumes/Disk/Samples')
    expect(wholePath('/Music/~/Samples', kim)).toBe('/Music/~/Samples')
    expect(wholePath('~old', kim)).toBe(join(process.cwd(), '~old'))
    expect(wholePath('c:', kim)).toBe(join(process.cwd(), 'c:'))
    const windows = { home: 'C:\\Users\\kim', platform: 'win32' } as const
    expect(wholePath('~\\Music', windows)).toBe('C:\\Users\\kim\\Music')
    expect(wholePath('~/Music/Samples', windows)).toBe('C:\\Users\\kim\\Music\\Samples')
    // By itself it is the folder that this program is in on that drive.
    expect(wholePath('C:', windows)).toBe('C:\\')
  })

  it('keeps every sign of a home that has signs of its own', () => {
    expect(wholePath('~/Music', { home: '/home/$&-$1', platform: 'linux' })).toBe(
      '/home/$&-$1/Music',
    )
  })
})

describe('folders other programs save sounds in', () => {
  it('are offered with whether they are there, and not looked into', async () => {
    const path = join(person, 'Splice')
    const computer = { home: person, platform: 'darwin' } as const
    expect(knownFolders(computer)).toEqual([{ name: 'Splice', path, there: false }])
    await writeFile(path, 'a file of that name')
    expect(knownFolders(computer)).toEqual([{ name: 'Splice', path, there: false }])
    await rm(path)
    // It cannot be asked whether this is a folder.
    await symlink('Splice', path)
    expect(knownFolders(computer)).toEqual([{ name: 'Splice', path, there: false }])
    await rm(path)
    await mkdir(path)
    looked.length = 0
    expect(knownFolders(computer)).toEqual([{ name: 'Splice', path, there: true }])
    expect(looked).toEqual([])
  })

  it('lie where each system keeps them, and nowhere on one that the program is not made for', () => {
    expect(knownFolders({ home: 'C:\\Users\\kim', platform: 'win32' })).toEqual([
      { name: 'Splice', path: 'C:\\Users\\kim\\Documents\\Splice', there: false },
    ])
    expect(knownFolders({ home: '/home/kim', platform: 'linux' })).toEqual([])
  })
})
