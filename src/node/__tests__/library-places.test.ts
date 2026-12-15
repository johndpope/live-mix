// Where the library keeps what it knows, how a folder that a person wrote is
// read, and the folders that other programs keep sounds in, which are offered to
// them and not looked into.

import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { refusal } from '../library/inside'
import { home, knownFolders, wholePath } from '../library/places'

/** What was asked of the disk by its name in `node:fs` and of which path, besides whether something is there. */
const looked = vi.hoisted((): string[] => [])
/** Folders of a computer of another kind, and the names that are in each. */
const there = vi.hoisted((): Record<string, readonly string[]> => ({}))

vi.mock('node:fs', async (original) => {
  const disk = await original<Record<string, unknown>>()
  const watched = Object.entries(disk).map(([name, value]) => {
    if (typeof value !== 'function') return [name, value] as const
    const call = value as (...given: unknown[]) => unknown
    return [
      name,
      (...given: unknown[]) => {
        const path = String(given[0])
        if (/^(open|read)/.test(name)) looked.push(`${name} ${path}`)
        if (name === 'readdirSync' && Object.hasOwn(there, path)) return there[path]
        if (name === 'statSync' && Object.hasOwn(there, path)) return { isDirectory: () => true }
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

afterEach(async () => {
  for (const path of Object.keys(there)) delete there[path]
  await rm(person, { recursive: true })
})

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

describe('folders other programs keep sounds in', () => {
  const mac = { home: '/Users/kim', platform: 'darwin' } as const
  const windows = { home: 'C:\\Users\\kim', platform: 'win32' } as const

  it('are offered with whether they are there, and not looked into', async () => {
    const path = join(person, 'Splice')
    const computer = { home: person, platform: 'darwin' } as const
    const splice = () => knownFolders(computer).find(({ name }) => name === 'Splice')
    expect(splice()).toEqual({ name: 'Splice', path, there: false })
    await writeFile(path, 'a file of that name')
    expect(splice()).toEqual({ name: 'Splice', path, there: false })
    await rm(path)
    // It cannot be asked whether this is a folder.
    await symlink('Splice', path)
    expect(splice()).toEqual({ name: 'Splice', path, there: false })
    await rm(path)
    await mkdir(path)
    looked.length = 0
    expect(splice()).toEqual({ name: 'Splice', path, there: true })
    // Only which programs there are.
    expect(looked).toEqual(['readdirSync /Applications'])
  })

  it('lie where each system keeps them, under the names that people know them by', () => {
    expect(knownFolders(mac)).toEqual(
      [
        ['Splice', '/Users/kim/Splice'],
        ["Live's User Library", '/Users/kim/Music/Ableton/User Library'],
        ['Packs of Live', '/Users/kim/Music/Ableton/Factory Packs'],
        ['Logic Pro Library', '/Users/kim/Music/Logic Pro Library.bundle'],
        ['Sounds and instruments of Logic', '/Library/Application Support/Logic'],
        ['Sounds and instruments of GarageBand', '/Library/Application Support/GarageBand'],
        ['Apple Loops', '/Library/Audio/Apple Loops/Apple'],
        ['Apple Loops of your own', '/Users/kim/Library/Audio/Apple Loops'],
        [
          "Instruments of your own for Logic's sampler",
          '/Users/kim/Music/Audio Music Apps/Sampler Instruments',
        ],
      ].map(([name, path]) => ({ name, path, there: false })),
    )
    expect(knownFolders(windows)).toEqual(
      [
        ['Splice', 'C:\\Users\\kim\\Documents\\Splice'],
        ["Live's User Library", 'C:\\Users\\kim\\Documents\\Ableton\\User Library'],
        ['Packs of Live', 'C:\\Users\\kim\\Documents\\Ableton\\Factory Packs'],
      ].map(([name, path]) => ({ name, path, there: false })),
    )
    expect(knownFolders({ home: '/home/kim', platform: 'linux' })).toEqual([])
  })

  it('are also in each Live that is installed, whatever its edition and its version', () => {
    const inside = (program: string) =>
      `/Applications/${program}.app/Contents/App-Resources/Core Library`
    there['/Applications'] = [
      ...['Ableton Live 11 Intro.app', 'Ableton Live 12 Suite.app', 'Logic Pro.app'],
      // One has no library in it, and the rest are called like it and are something else.
      ...['Ableton Live 12 Beta.app', 'Ableton Live 12 Suite', 'My Ableton Live 12 Suite.app'],
      ...['Ableton Live Packs', '.Ableton Live 12 Suite.app'],
    ]
    there[inside('Ableton Live 11 Intro')] = []
    there[inside('Ableton Live 12 Suite')] = []
    looked.length = 0
    expect(knownFolders(mac).filter(({ path }) => path.startsWith('/Applications'))).toEqual([
      {
        name: 'Core Library of Ableton Live 11 Intro',
        path: inside('Ableton Live 11 Intro'),
        there: true,
      },
      {
        name: 'Core Library of Ableton Live 12 Suite',
        path: inside('Ableton Live 12 Suite'),
        there: true,
      },
      {
        name: 'Core Library of Ableton Live 12 Beta',
        path: inside('Ableton Live 12 Beta'),
        there: false,
      },
    ])
    expect(looked).toEqual(['readdirSync /Applications'])

    const data = 'C:\\ProgramData\\Ableton'
    there[data] = ['Live 12 Suite', 'Live Reports', 'Push', 'Live']
    there[`${data}\\Live 12 Suite\\Resources\\Core Library`] = []
    expect(knownFolders(windows).slice(3)).toEqual([
      {
        name: 'Core Library of Ableton Live 12 Suite',
        path: `${data}\\Live 12 Suite\\Resources\\Core Library`,
        there: true,
      },
    ])
  })

  it('can each be named, and what they lie in is refused as before', () => {
    there['/Applications'] = ['Ableton Live 12 Suite.app']
    there['C:\\ProgramData\\Ableton'] = ['Live 12 Suite']
    for (const computer of [mac, windows]) {
      const all = knownFolders(computer)
      expect(all.length).toBeGreaterThan(3)
      for (const { path } of all) {
        // Nothing is against it but that this is not that computer.
        expect(refusal(path, computer)).toMatch(/^There is no folder at/)
      }
    }
    for (const path of ['/Applications', '/Library', '~/Library', '~']) {
      expect(refusal(path, mac)).toMatch(/where programs keep their files|whole home folder/)
    }
    expect(refusal('C:\\ProgramData', windows)).toMatch(/where programs keep their files/)
  })
})
