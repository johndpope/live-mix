// What is read of a folder that a person named, and what never is: a folder
// that holds far more than somebody's samples, a file that is only in a cloud,
// and whatever lies outside, however a link or an instrument's file leads there.

import { type Stats } from 'node:fs'
import {
  lstat,
  mkdir,
  mkdtemp,
  realpath,
  rename,
  rm,
  symlink,
  truncate,
  utimes,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, type PlatformPath } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  onlyInCloud,
  openInside,
  refusal,
  walk,
  type InsideFile,
  type PassedOver,
} from '../library/inside'

/** Every path the disk was asked about, so that a test can say where they lay. */
const asked = vi.hoisted((): string[] => [])
/** What a test does in the moment before the disk is asked. */
const meanwhile = vi.hoisted((): { act?: () => Promise<void> } => ({}))
/**
 * Where the disks of a made-up Windows are: its `C:\Samples` is the folder
 * `C:/Samples` in there. They mind no case.
 */
const windows = vi.hoisted((): { disks?: string } => ({}))

vi.mock('node:fs/promises', async (original) => {
  const disk = await original<Record<string, unknown>>()
  const namesIn = disk.readdir as (folder: string) => Promise<string[]>
  const onDisks = async (path: string, disks: string) => {
    let at = disks
    for (const part of path.split('\\')) {
      const names = await namesIn(at).catch((): string[] => [])
      at += `/${names.find((name) => name.toLowerCase() === part.toLowerCase()) ?? part}`
    }
    return at
  }
  const watched = Object.entries(disk).map(([name, value]) => {
    if (typeof value !== 'function') return [name, value] as const
    const call = value as (...given: unknown[]) => unknown
    return [
      name,
      async (path: unknown, ...more: unknown[]) => {
        asked.push(String(path))
        await meanwhile.act?.()
        const { disks } = windows
        if (disks === undefined) return call(path, ...more)
        const answer = await call(await onDisks(String(path), disks), ...more)
        if (name !== 'realpath') return answer
        return String(answer).replace(`${disks}/`, '').replaceAll('/', '\\')
      },
    ] as const
  })
  return Object.fromEntries(watched)
})

vi.mock('node:path', async (original) => {
  const paths = await original<PlatformPath>()
  const get = (_: unknown, name: string): unknown =>
    Reflect.get(windows.disks === undefined ? paths : paths.win32, name)
  return new Proxy(paths, { get })
})

const HINT = 'Name the folder your samples are in, such as ~/Music/Samples.'

/** The folder a person named, and one beside it that they did not. */
let folder: string
let other: string
let base: string

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-inside-')))
  folder = join(base, 'Samples')
  other = join(base, 'Other')
  await mkdir(folder)
  await mkdir(other)
})

afterEach(async () => {
  delete meanwhile.act
  delete windows.disks
  vi.unstubAllGlobals()
  await rm(base, { recursive: true })
})

const at = (path: string) => join(folder, path)

/** Has this computer say that it is of another kind. */
const on = (platform: NodeJS.Platform) =>
  vi.stubGlobal('process', Object.create(process, { platform: { value: platform } }))

/** Puts a link to the other folder in the place of one of the named folder's own. */
async function swap(path: string): Promise<void> {
  await rename(at(path), join(base, 'away'))
  await symlink(other, at(path))
}

/**
 * Asks something once for each moment in which a link can take the place of a
 * folder: before the first time the disk is asked, before the second, and so on.
 */
async function atEachMoment(path: string, ask: () => Promise<unknown>): Promise<void> {
  asked.length = 0
  await ask()
  const { length } = asked
  for (let moment = 0; moment < length; moment++) {
    asked.length = 0
    meanwhile.act = async () => {
      if (asked.length <= moment) return
      delete meanwhile.act
      await swap(path)
    }
    await ask()
    await rm(at(path))
    await rename(join(base, 'away'), at(path))
  }
}

/** Makes files under the named folder, each holding its own path. */
async function make(...paths: string[]): Promise<void> {
  for (const path of paths) {
    await mkdir(dirname(at(path)), { recursive: true })
    await writeFile(at(path), path)
  }
}

async function walked(options?: Parameters<typeof walk>[1]) {
  asked.length = 0
  const files: InsideFile[] = []
  const passed: Record<string, string> = {}
  for await (const found of walk(folder, options)) {
    if ('passed' in found) passed[found.path] = found.passed
    else files.push(found)
  }
  return { files, paths: files.map(({ path }) => path), passed }
}

const askedOutside = () => asked.filter((path) => path !== folder && !path.startsWith(folder + '/'))

describe('folders that are not read whole', () => {
  const mac = { home: '/Users/kim', platform: 'darwin' } as const
  const linux = { home: '/home/kim', platform: 'linux' } as const
  const windows = { home: 'C:\\Users\\kim', platform: 'win32' } as const

  it.each([
    [linux, '/', 'is a whole disk'],
    [linux, '/mnt/c', 'is a whole disk'],
    [linux, '/media/kim/Backup', 'is a whole disk'],
    [linux, '/run/media', 'holds whole disks'],
    [mac, '/Volumes/Backup', 'is a whole disk'],
    [windows, 'D:\\', 'is a whole disk'],
    [windows, 'd:', 'is a whole disk', 'd:\\'],
    [windows, '\\\\server\\share', 'is a whole disk', '\\\\server\\share\\'],
    [mac, '/Users/kim', 'is a whole home folder'],
    [mac, '/users/ada/', 'is a whole home folder', '/users/ada'],
    [linux, '/home/ada', 'is a whole home folder'],
    [windows, 'c:\\users\\KIM', 'is a whole home folder'],
    [mac, '/Users', 'holds whole home folders'],
    [{ home: '/data/people/kim', platform: 'linux' } as const, '/data', 'holds whole home folders'],
    [mac, '/System/Library/Sounds', 'belongs to the system'],
    [mac, '/private/etc', 'belongs to the system'],
    [linux, '/usr/lib/sounds', 'belongs to the system'],
    [linux, '/proc/1', 'belongs to the system'],
    [windows, 'C:\\Windows\\Media', 'belongs to the system'],
    [windows, 'D:\\$Recycle.Bin\\S-1-5', 'belongs to the system'],
    [mac, '/Applications', 'is where programs keep their files'],
    [mac, '/private/tmp', 'is where programs keep their files'],
    [linux, '/usr/local', 'is where programs keep their files'],
    [linux, '/run/user/1000', 'is where programs keep their files'],
    [mac, '/Library', 'is where programs keep their files'],
    [mac, '/Users/kim/Library', 'is where programs keep their files'],
    [windows, 'C:\\Program Files', 'is where programs keep their files'],
    [windows, 'C:\\Users\\kim\\AppData', 'is where programs keep their files'],
    [windows, 'C:\\Users\\kim\\AppData\\Roaming', 'is where programs keep their files'],
  ])('refuses on %o the folder %s, since it %s', (computer, path, why, whole = path) => {
    expect(refusal(path, computer)).toBe(`"${whole}" ${why}. ${HINT}`)
  })

  it('says it of the home when that is written as ~', () => {
    expect(refusal('~', mac)).toBe(`"/Users/kim" is a whole home folder. ${HINT}`)
  })

  it.each([
    [mac, '~/Music/None'],
    [mac, '/Volumes/Backup/None'],
    [mac, '/Library/Audio/None'],
    [mac, '/private/var/folders/ab/cd/T/None'],
    [linux, '/mnt/c/None'],
    [linux, '/usr/share/None'],
    [linux, '/run/user/1000/gvfs/smb-share:server=attic,share=sounds/None'],
    [{ home: '/var/home/kim', platform: 'linux' } as const, '~/None'],
    [{ home: '/data/people/kim', platform: 'linux' } as const, '/data/people/ki'],
    [windows, 'D:\\None'],
    [windows, 'C:\\ProgramData\\None'],
    [windows, '\\\\server\\share\\None'],
  ])('has nothing on %o against %s but that it is not there', (computer, path) => {
    expect(refusal(path, computer)).toMatch(
      /^There is no folder at "[^"]+"\. Look at how it is written/,
    )
  })

  it('takes a folder of samples', () => {
    expect(refusal(folder)).toBeNull()
    expect(refusal(folder + '/')).toBeNull()
  })

  it('goes by where a folder really is', async () => {
    await symlink('/usr', at('system'))
    expect(refusal(at('system'))).toBe(
      `"${at('system')}" leads to "/usr", which belongs to the system. ${HINT}`,
    )
    await symlink(other, at('home'))
    expect(refusal(at('home'), { home: other, platform: process.platform })).toBe(
      `"${at('home')}" leads to "${other}", which is a whole home folder. ${HINT}`,
    )
    expect(refusal(other, { home: at('home'), platform: process.platform })).toBe(
      `"${other}" is a whole home folder. ${HINT}`,
    )
  })

  it('says of a file that it is one', async () => {
    await make('kick.wav')
    expect(refusal(at('kick.wav'))).toBe(
      `"${at('kick.wav')}" is a file. Name the folder it lies in.`,
    )
  })
})

describe('walking a folder', () => {
  it('gives each file with its path under the folder, its size, its time and its real place', async () => {
    await make('b.txt', 'Drums/a.wav', 'Drums/Kicks/deep.wav', 'Drums/z.wav')
    await utimes(at('b.txt'), 1_700_000_000, 1_700_000_000)
    const { files, paths, passed } = await walked()
    expect(paths).toEqual(['b.txt', 'Drums/a.wav', 'Drums/z.wav', 'Drums/Kicks/deep.wav'])
    expect(files[0]).toEqual({
      path: 'b.txt',
      size: 5,
      changedMs: 1_700_000_000_000,
      real: at('b.txt'),
    })
    expect(passed).toEqual({})
  })

  it('gives files as it goes', async () => {
    await make('a.wav', 'Drums/inner.wav')
    asked.length = 0
    const steps = walk(folder)
    expect((await steps.next()).value).toMatchObject({ path: 'a.wav' })
    expect(asked.filter((path) => path.includes('inner'))).toEqual([])
    expect((await steps.next()).value).toMatchObject({ path: 'Drums/inner.wav' })
    expect((await steps.next()).done).toBe(true)
  })

  it('passes over what is hidden, and says so', async () => {
    await make('.DS_Store', '.cache/a.wav', '__MACOSX/._kick.wav', 'Kicks/.b.wav', 'kick.wav')
    const { paths, passed } = await walked()
    expect(paths).toEqual(['kick.wav'])
    expect(passed).toEqual({
      '.DS_Store': 'hidden',
      '.cache': 'hidden',
      __MACOSX: 'hidden',
      'Kicks/.b.wav': 'hidden',
    })
  })

  it('ends where a folder holds a link to itself, with each file once', async () => {
    await make('Kicks/a.wav')
    await symlink('.', at('Kicks/again'))
    await symlink('..', at('Kicks/up'))
    await symlink(folder, at('all'))
    const { paths, passed } = await walked()
    expect(paths).toEqual(['Kicks/a.wav'])
    expect(passed).toEqual({})
  })

  it('follows a link that leads to a place inside', async () => {
    await make('.store/pads/warm.wav', 'Kicks/a.wav')
    await symlink('.store/pads', at('Pads'))
    await symlink('.store/pads', at('Warm'))
    await symlink(at('Kicks/a.wav'), at('first.wav'))
    await symlink(`../${basename(folder)}/Kicks/a.wav`, at('round.wav'))
    await symlink('Kicks', at('Also'))
    const { files, passed } = await walked()
    expect(files.map(({ path, real }) => [path, real])).toEqual([
      ['first.wav', at('Kicks/a.wav')],
      ['round.wav', at('Kicks/a.wav')],
      ['Kicks/a.wav', at('Kicks/a.wav')],
      ['Pads/warm.wav', at('.store/pads/warm.wav')],
    ])
    expect(passed).toEqual({ '.store': 'hidden' })
  })

  it('follows a link that gives the whole path, by the name of the folder and by where it is', async () => {
    await make('Kicks/a.wav')
    const alias = join(base, 'alias')
    await symlink(folder, alias)
    await mkdir(at('Links'))
    await symlink(join(alias, 'Kicks/a.wav'), at('Links/by name.wav'))
    await symlink(at('Kicks/a.wav'), at('Links/by place.wav'))
    const found = []
    for await (const each of walk(alias)) found.push([each.path, 'real' in each && each.real])
    expect(found).toEqual([
      ['Kicks/a.wav', at('Kicks/a.wav')],
      ['Links/by name.wav', at('Kicks/a.wav')],
      ['Links/by place.wav', at('Kicks/a.wav')],
    ])
  })

  it('follows a link whose path has slashes and dots in it that say nothing', async () => {
    await make('Kicks/a.wav')
    await symlink(`${base}/.//Samples/.//Kicks/a.wav`, at('first.wav'))
    await symlink(`${folder}/./`, at('Kicks/all'))
    const { paths, passed } = await walked()
    expect(paths).toEqual(['first.wav', 'Kicks/a.wav'])
    expect(passed).toEqual({})
  })

  it('knows the folder by its name in another case, where the disks take that for the same', async () => {
    await make('Kicks/a.wav')
    await symlink(join(base, 'SAMPLES/Kicks/a.wav'), at('first.wav'))
    on('darwin')
    expect((await walked()).paths).toEqual(['first.wav', 'Kicks/a.wav'])
    on('linux')
    expect((await walked()).passed).toEqual({ 'first.wav': 'outside' })
  })

  it('says of a link that it leads out, and does not ask what is there', async () => {
    await make('kick.wav')
    await writeFile(join(other, 'secret.wav'), 'not theirs to read')
    await symlink(at('kick.wav'), join(other, 'back.wav'))
    await symlink(other, at('Elsewhere'))
    await symlink('../Other/secret.wav', at('near.wav'))
    await symlink('Elsewhere/secret.wav', at('second.wav'))
    await symlink(join(other, 'back.wav'), at('round.wav'))
    await symlink('../..', at('up'))
    const { paths, passed } = await walked()
    expect(paths).toEqual(['kick.wav'])
    expect(passed).toEqual({
      Elsewhere: 'outside',
      'near.wav': 'outside',
      'second.wav': 'outside',
      'round.wav': 'outside',
      up: 'outside',
    })
    expect(askedOutside()).toEqual([])
  })

  it.each([
    ['before it is read', 'a.wav'],
    ['while its files are given', 'Kicks/100.wav'],
  ])('asks no more of a folder whose place a link takes %s', async (_when, last) => {
    const names = Array.from({ length: 200 }, (_, i) => `${i + 100}.wav`)
    await make('a.wav', ...names.map((name) => `Kicks/${name}`), 'Pads/b.wav')
    for (const name of names) await writeFile(join(other, name), 'not theirs to read')
    const found: (InsideFile | PassedOver)[] = []
    for await (const each of walk(folder)) {
      found.push(each)
      if (each.path !== last) continue
      await swap('Kicks')
      asked.length = 0
    }
    expect(asked.filter((path) => path.startsWith(at('Kicks/')))).toEqual([])
    expect(found.filter((each) => 'passed' in each)).toEqual([{ path: 'Kicks', passed: 'outside' }])
    expect(found.at(-1)).toMatchObject({ path: 'Pads/b.wav' })
  })

  it('gives no place outside, in whatever moment a link takes the place of a folder', async () => {
    await make('Kicks/a.wav')
    await symlink('Kicks', at('Also'))
    await symlink('Kicks/a.wav', at('first.wav'))
    await writeFile(join(other, 'a.wav'), 'not theirs to read')
    await atEachMoment('Kicks', async () => {
      const { files } = await walked()
      expect(files.filter(({ real }) => !real.startsWith(folder + '/'))).toEqual([])
    })
  })

  it('says of a file that it is only in a cloud', async () => {
    await make('far.wav', 'near.wav')
    const stat = async (path: string): Promise<Stats> =>
      Object.assign(await lstat(path), path.endsWith('far.wav') && { size: 90_000, blocks: 0 })
    const { paths, passed } = await walked({ stat })
    expect(paths).toEqual(['near.wav'])
    expect(passed).toEqual({ 'far.wav': 'cloud' })
  })

  it('goes on past what cannot be read, and says it', async () => {
    await make('a.wav', 'locked.wav', 'z.wav')
    await symlink('gone.wav', at('dangling.wav'))
    await symlink('two.wav', at('one.wav'))
    await symlink('one.wav', at('two.wav'))
    const stat = (path: string) =>
      path.endsWith('locked.wav') ? Promise.reject(new Error('EACCES')) : lstat(path)
    const { paths, passed } = await walked({ stat })
    expect(paths).toEqual(['a.wav', 'z.wav'])
    expect(passed).toEqual({
      'dangling.wav': 'unreadable',
      'locked.wav': 'unreadable',
      'one.wav': 'unreadable',
      'two.wav': 'unreadable',
    })
  })

  it('goes on past a folder that went away meanwhile', async () => {
    await make('a.wav', 'Drums/b.wav', 'Pads/c.wav')
    const steps = walk(folder)
    await steps.next()
    await rm(at('Drums'), { recursive: true })
    const rest = []
    for await (const found of steps) rest.push(found)
    expect(rest).toMatchObject([{ path: 'Drums', passed: 'unreadable' }, { path: 'Pads/c.wav' }])
  })

  it('stops when it is called off', async () => {
    await make('a.wav', 'b.wav')
    const stop = new AbortController()
    const steps = walk(folder, { signal: stop.signal })
    await steps.next()
    stop.abort(new Error('Called off.'))
    await expect(steps.next()).rejects.toThrow('Called off.')
    // Also where there is nothing to give.
    await expect(walk(other, { signal: stop.signal }).next()).rejects.toThrow('Called off.')
  })

  it('says when the folder itself is not there, or may not be read', async () => {
    await expect(walk(at('Nothing')).next()).rejects.toThrow(
      `There is no folder at "${at('Nothing')}".`,
    )
    asked.length = 0
    meanwhile.act = async () => {
      // Where it is may be asked, as on a Mac that has not been told to allow more.
      if (asked.length > 1) throw Object.assign(new Error('no'), { code: 'EPERM' })
    }
    await expect(walk(folder).next()).rejects.toThrow(
      `"${folder}" cannot be read: the system says EPERM. Allow this program to read it`,
    )
  })
})

describe('a file that is only in a cloud', () => {
  it('has a size and no room taken on the disk', () => {
    expect(onlyInCloud({ size: 1, blocks: 0 }, 'darwin')).toBe(true)
    expect(onlyInCloud({ size: 0, blocks: 0 }, 'darwin')).toBe(false)
    expect(onlyInCloud({ size: 90_000, blocks: 176 }, 'darwin')).toBe(false)
    expect(onlyInCloud({ size: 90_000, blocks: 0 }, 'win32')).toBe(true)
  })

  it('is not a small one that the disk keeps in its own table', () => {
    expect(onlyInCloud({ size: 511, blocks: 0 }, 'win32')).toBe(false)
    expect(onlyInCloud({ size: 512, blocks: 0 }, 'win32')).toBe(true)
  })
})

describe('opening what an instrument file names', () => {
  it('gives the file with the path and the place it really has', async () => {
    await make('Kits/Snares/snare 01.wav')
    expect(await openInside(folder, 'Kits\\Snares/snare 01.wav')).toEqual({
      path: 'Kits/Snares/snare 01.wav',
      size: 24,
      changedMs: (await lstat(at('Kits/Snares/snare 01.wav'))).mtimeMs,
      real: at('Kits/Snares/snare 01.wav'),
    })
  })

  it('reads a path from the folder that the instrument is in', async () => {
    await make('Samples/kick.wav', 'Kits/kick.wav')
    expect(await openInside(folder, '..\\Samples\\kick.wav', 'Kits')).toMatchObject({
      path: 'Samples/kick.wav',
    })
    expect(await openInside(folder, './kick.wav', 'Kits')).toMatchObject({ path: 'Kits/kick.wav' })
    expect(await openInside(folder, '../../kick.wav', 'Kits')).toEqual({ refused: 'climbs out' })
    expect(await openInside(folder, '/kick.wav', 'Kits')).toEqual({ refused: 'absolute path' })
  })

  it.each(['../Samples/kick.wav', '..\\Samples\\kick.wav'])(
    'takes %s, which goes out of the folder and comes back in by its name',
    async (path) => {
      await make('kick.wav')
      expect(await openInside(folder, path)).toMatchObject({ path: 'kick.wav' })
    },
  )

  it.each([
    ['/etc/hosts', 'absolute path'],
    ['\\Windows\\win.ini', 'absolute path'],
    ['C:\\Windows\\win.ini', 'drive letter'],
    ['c:kick.wav', 'drive letter'],
    ['\\\\server\\share\\kick.wav', 'network place'],
    ['//server/share/kick.wav', 'network place'],
    ['\\\\?\\C:\\kick.wav', 'network place'],
    ['../Other/secret.wav', 'climbs out'],
    ['..\\Other\\secret.wav', 'climbs out'],
    ['Kits/../../Other/secret.wav', 'climbs out'],
    ['..', 'climbs out'],
    ['kick.wav\0.txt', 'null byte'],
  ])('refuses %j, with a word for why, and asks about nothing outside', async (path, refused) => {
    await writeFile(join(other, 'secret.wav'), 'not theirs to read')
    asked.length = 0
    expect(await openInside(folder, path)).toEqual({ refused })
    expect(askedOutside()).toEqual([])
  })

  it('refuses a link that leads out, and does not ask what is there', async () => {
    await writeFile(join(other, 'secret.wav'), 'not theirs to read')
    await symlink(other, at('Elsewhere'))
    await symlink(join(other, 'secret.wav'), at('kick.wav'))
    asked.length = 0
    expect(await openInside(folder, 'Elsewhere/secret.wav')).toEqual({ refused: 'leads outside' })
    expect(await openInside(folder, 'elsewhere/SECRET.wav')).toEqual({ refused: 'leads outside' })
    expect(await openInside(folder, 'kick.wav')).toEqual({ refused: 'leads outside' })
    expect(askedOutside()).toEqual([])
  })

  it.each(['kicks/a.wav', 'Also/a.wav'])(
    'gives no place outside for %s, in whatever moment a link takes the place of a folder',
    async (path) => {
      await make('Kicks/a.wav')
      await symlink('Kicks', at('Also'))
      await writeFile(join(other, 'a.wav'), 'not theirs to read')
      await atEachMoment('Kicks', async () => {
        const found = await openInside(folder, path)
        expect('real' in found ? found.real : '').not.toContain(other)
      })
    },
  )

  it('opens through a link that leads to a place inside', async () => {
    await make('.store/warm.wav')
    await symlink('.store', at('Pads'))
    expect(await openInside(folder, 'Pads/warm.wav')).toMatchObject({
      real: at('.store/warm.wav'),
    })
  })

  it('finds a name that is written in another case, one part at a time', async () => {
    await make('Kits/Snares/Snare 01.wav', 'Kits/snare.txt')
    const snare = { path: 'Kits/Snares/Snare 01.wav', real: at('Kits/Snares/Snare 01.wav') }
    expect(await openInside(folder, 'KITS\\snares\\SNARE 01.WAV')).toMatchObject(snare)
    expect(await openInside(folder, '../kits/Snares/snare 01.wav', 'Other')).toMatchObject(snare)
  })

  it('looks in every folder whose name is the same but for the case', async () => {
    // An archive from a disk that does not mind the case can come out as two folders.
    await make('Kits/one.wav', 'kits/three.wav')
    expect(await openInside(folder, 'kits/one.wav')).toMatchObject({ size: 12 })
    expect(await openInside(folder, 'Kits/three.wav')).toMatchObject({ size: 14 })
    // What cannot be looked into does not end the search, such as a file with that name.
    await make('KITS')
    expect(await openInside(folder, 'Kits/ONE.wav')).toMatchObject({ size: 12 })
  })

  it('takes the file whose name is written the same, and else the first by name', async () => {
    await make('Kits/a.wav')
    await writeFile(at('Kits/Kick.wav'), 'other')
    await writeFile(at('Kits/kick.wav'), 'this one')
    expect(await openInside(folder, 'kits/kick.wav')).toMatchObject({ size: 8 })
    await writeFile(at('Kits/snare.wav'), 'other')
    await writeFile(at('Kits/SNARE.wav'), 'this one')
    expect(await openInside(folder, 'Kits/Snare.wav')).toMatchObject({ size: 8 })
  })

  it('finds a name whose accents are written in the other form', async () => {
    const name = 'Schl\u00e4ge/hart.wav'
    await make(name.normalize('NFD'))
    const found = await openInside(folder, name.normalize('NFC'))
    expect(found).toMatchObject({ size: Buffer.byteLength(name.normalize('NFD')) })
  })

  it.each([
    [
      '\u03a3\u03c4\u03bf\u03af\u03c7\u03bf\u03c2.wav',
      '\u03a3\u03a4\u039f\u038a\u03a7\u039f\u03a3.WAV',
    ],
    ['Gro\u00dfe Trommel.wav', 'GROSSE TROMMEL.WAV'],
    ['Gro\u00dfe Trommel.wav', 'GRO\u1e9eE TROMMEL.WAV'],
  ])('finds %s as %s, where a letter has no one other case', async (name, named) => {
    await make(name)
    expect(await openInside(folder, named)).toMatchObject({ size: Buffer.byteLength(name) })
  })

  it('opens again whatever a walk gave, also by a name that is no path on another system', async () => {
    await make('Kits\\kick.wav', 'C:Am chord.wav', '.store/warm.wav', 'Kits/Snares/a.wav')
    await symlink('.store', at('Pads'))
    const { files, paths } = await walked()
    expect(paths).toEqual([
      'C:Am chord.wav',
      'Kits\\kick.wav',
      'Kits/Snares/a.wav',
      'Pads/warm.wav',
    ])
    for (const file of files) expect(await openInside(folder, file.path)).toEqual(file)
  })

  it('says of what is not there, and of a folder, that there is no such file', async () => {
    await make('Kits/kick.wav')
    for (const path of ['Kits/snare.wav', '..snare.wav', 'Kits', '', 'Kits/kick.wav/more.wav']) {
      expect(await openInside(folder, path)).toEqual({ refused: 'not there' })
    }
  })

  it('does not work out what a path says that is longer than any is, which can take minutes', async () => {
    await make('kick.wav')
    expect(await openInside(folder, './'.repeat(1000) + 'kick.wav')).toMatchObject({ size: 8 })
    const long = './'.repeat(3000) + 'kick.wav'
    expect(await openInside(folder, long)).toEqual({ refused: 'not there' })
  })

  it('does not open a file that is only in a cloud', async () => {
    await make('far.wav')
    await truncate(at('far.wav'), 0)
    await truncate(at('far.wav'), 90_000)
    expect(await openInside(folder, 'far.wav')).toEqual({ refused: 'only in a cloud' })
  })
})

describe('a folder on Windows', () => {
  // The words of its paths and its links are those of Windows. The disk is this computer's.
  beforeEach(async () => {
    folder = join(base, 'C:/Samples')
    await make('Kits/kick.wav', '.store/warm.wav')
    await symlink('\\\\server\\share', at('Net'))
    await symlink('c:\\samples\\.store\\', at('Pads'))
    await symlink('KITS', at('Same'))
    on('win32')
    windows.disks = base
    folder = 'C:\\Samples'
    asked.length = 0
  })

  const askedBehindNet = () => asked.filter((path) => /^(C:\\Samples\\Net)?\\/.test(path))

  it('is walked as on any other computer', async () => {
    const { files, passed } = await walked()
    expect(files.map(({ path, real }) => [path, real])).toEqual([
      ['Kits/kick.wav', 'C:\\Samples\\Kits\\kick.wav'],
      ['Pads/warm.wav', 'C:\\Samples\\.store\\warm.wav'],
    ])
    expect(passed).toEqual({ '.store': 'hidden', Net: 'outside' })
    expect(askedBehindNet()).toEqual([])
  })

  it.each([
    ['Kits\\kick.wav', { path: 'Kits/kick.wav', real: 'C:\\Samples\\Kits\\kick.wav' }],
    ['kits\\KICK.wav', { path: 'Kits/kick.wav', real: 'C:\\Samples\\Kits\\kick.wav' }],
    ['Pads\\warm.wav', { path: 'Pads/warm.wav', real: 'C:\\Samples\\.store\\warm.wav' }],
    ['Net\\kick.wav', { refused: 'leads outside' }],
    ['\\Kits\\kick.wav', { refused: 'absolute path' }],
  ])('answers %s, and asks nothing of a network', async (path, answer) => {
    expect(await openInside(folder, path)).toMatchObject(answer)
    expect(askedBehindNet()).toEqual([])
  })
})
