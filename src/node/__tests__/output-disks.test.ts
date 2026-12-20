// What the disk of an output folder can be like: one that takes upper and lower
// case for one, one that takes letters apart, one that lets go of nothing, one
// with a thousand works on it, and one that this program may not use. A stand-in
// does what such a disk does.

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { numberOf, soundOf, upTo, workOf } from '../../headless/__tests__/works-cases'
import { OutputFolder } from '../output'

type Ask<Answer> = (call: string, given: unknown[]) => Answer

/** What the disk does with what it is given before it does what is asked, and what it does not do. */
const disk = vi.hoisted((): { takes?: Ask<void>; refuses?: Ask<string | undefined> } => ({}))

vi.mock('node:fs/promises', async (original) => {
  const real = Object.entries(await original<Record<string, unknown>>())
  return Object.fromEntries(
    real.map(([name, its]) => [
      name,
      typeof its !== 'function'
        ? its
        : async (...given: unknown[]) => {
            disk.takes?.(name, given)
            const code = disk.refuses?.(name, given)
            if (code !== undefined) throw Object.assign(new Error(code), { code, errno: -1 })
            return (its as (...given: unknown[]) => unknown)(...given)
          },
    ]),
  )
})

let base: string
let out: string

beforeEach(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'live-mix-disks-')))
  out = join(base, 'Made')
})

afterEach(() => {
  delete disk.takes
  delete disk.refuses
  rmSync(base, { recursive: true })
})

const folder = () => new OutputFolder(out, '0.1.0')
/** Keeps a work and answers its name. */
const keep = async (title: string, number = 1) =>
  (await folder().keep(workOf(title, number), [soundOf(number)])).name
const draft = (title: string) => folder().draft({ kind: 'piece', title, document: {} })
/** Which work a name leads to. */
const found = async (name: string) => numberOf(await folder().open(name))
/** All that lies in the folder, by its path. */
const all = () =>
  existsSync(out) ? (readdirSync(out, { recursive: true }) as string[]).sort() : []

describe('a disk that gives a path another form', () => {
  /** Has every path in the folder become what the disk makes of it. */
  const makes = (its: (path: string) => string) => {
    disk.takes = (_, given) => {
      for (const [index, each] of given.entries()) {
        if (typeof each === 'string' && each.startsWith(out + sep)) given[index] = its(each)
      }
    }
  }

  /** A path with the names in it in the case they were made in. */
  const asMade = (path: string): string => {
    let at = out
    for (const part of relative(out, path).split(sep)) {
      const names = existsSync(at) && statSync(at).isDirectory() ? readdirSync(at) : []
      const its = names.find((name) => name.toUpperCase() === part.toUpperCase())
      at = join(at, its ?? part)
    }
    return at
  }

  it('has no work of ours in a folder of somebody else, nor two titles in one', async () => {
    mkdirSync(join(out, 'Rain'), { recursive: true })
    writeFileSync(join(out, 'Rain', 'Rain@1.json'), 'Not ours.')
    makes(asMade)
    expect(await keep('Rain', 1)).toBe('rain-2@1')
    expect(await keep('Rain', 2)).toBe('rain-2@2')
    expect(readdirSync(join(out, 'Rain'))).toEqual(['Rain@1.json'])
    // Nor is a file of somebody else one of a version.
    const ours = readdirSync(join(out, 'rain-2'))
    writeFileSync(join(out, 'rain-2', 'RAIN-2@3.JSON'), 'Not ours.')
    expect(await keep('Rain', 3)).toBe('rain-2@4')
    expect(readFileSync(join(out, 'rain-2', 'RAIN-2@3.JSON'), 'utf8')).toBe('Not ours.')
    expect(readdirSync(join(out, 'rain-2')).sort()).toEqual(
      ['RAIN-2@3.JSON', ...ours, 'rain-2@4.json', 'rain-2@4.wav'].sort(),
    )
    // A small sigma has two forms and one capital.
    expect(await keep('ΟΔΟΣ', 4)).toBe('οδος@1')
    expect(await keep('οδοσ', 5)).toBe('οδοσ-2@1')
    expect(await found('οδος')).toBe(4)
    expect(await found('οδοσ-2')).toBe(5)
  })

  it('finds a title again that is written there in more signs', async () => {
    makes((path) => path.normalize('NFD'))
    expect(await keep('서울 밤', 1)).toBe('서울-밤@1')
    expect(await keep('서울 밤', 2)).toBe('서울-밤@2')
    expect((await draft('부산')).name).toBe('부산@draft')
    expect(readdirSync(out)).toEqual(['.drafts', '서울-밤'.normalize('NFD')])
    expect(await found('서울 밤')).toBe(2)
    expect(await found('서울-밤@1')).toBe(1)
    expect(await folder().open('서울 낮')).toMatchObject({ near: ['서울-밤'] })
    expect(await folder().open('부산항')).toMatchObject({ near: ['부산'] })
  })

  it('is one folder by its mark before anything lies in it and after that', async () => {
    makes((path) => path.normalize('NFD'))
    const typed = ['NFC', 'NFD'].map(
      (form) => new OutputFolder(join(out, 'Café'.normalize(form)), '0.1.0'),
    )
    const marks = [await typed[0].mark()]
    await typed[0].keep(workOf('Rain', 1), [soundOf(1)])
    for (const each of typed) marks.push(await each.mark())
    expect(new Set(marks).size).toBe(1)
  })
})

describe('a disk that takes nothing away', () => {
  it('has every version all the same', async () => {
    // Where another program has a file open, some systems do not let go of it.
    disk.refuses = (call) => (call === 'rm' ? 'EBUSY' : undefined)
    for (const number of upTo(3)) expect(await keep('Rain', number)).toBe(`rain@${number}`)
    for (const number of upTo(3)) expect(await found(`rain@${number}`)).toBe(number)
    expect((await draft('Rain')).name).toBe('rain@draft')
  })
})

describe('a disk with a thousand works on it', () => {
  it('is asked no more for one of them than for one alone', async () => {
    let asked: string[] = []
    const asking = async (call: () => Promise<unknown>) => {
      asked = []
      disk.takes = (name) => void asked.push(name)
      await call()
      delete disk.takes
      return asked
    }
    await keep('Rain', 1)
    const alone = await asking(() => found('rain'))
    const { files } = await folder().keep(workOf('Rain', 2), [])
    for (const number of upTo(1000)) {
      const other = `work-${number}`
      mkdirSync(join(out, other))
      writeFileSync(join(out, other, `${other}@1.json`), readFileSync(files?.document ?? ''))
    }
    expect(await asking(() => found('rain'))).toEqual(alone)
    expect(alone.filter((name) => name === 'readFile')).toHaveLength(1)
    // One that leads nowhere is held against the names alone.
    await asking(async () => {
      expect(await folder().open('work-567x')).toHaveProperty(['near', 0], 'work-567')
    })
    expect(asked).not.toContain('readFile')
    expect(asked.length).toBeLessThan(40)
  })
})

describe('a folder that this program may not use', () => {
  it('is named, with what to do about it', async () => {
    const says = (code: string) => `the system says ${code}. Allow this program to write there`
    for (const [code, why] of [
      ['EACCES', says('EACCES')],
      ['EPERM', says('EPERM')],
      ['EROFS', says('EROFS')],
      ['EDQUOT', 'its disk is full. Make room on it'],
    ]) {
      disk.refuses = (call) => (call === 'mkdir' ? code : undefined)
      const message = `Nothing can be kept in "${out}": ${why}, or name another folder.`
      await expect(keep('Rain')).rejects.toThrow(new Error(message))
      await expect(draft('Rain')).rejects.toThrow(new Error(message))
    }
    expect(all()).toEqual([])

    // A person can also have closed the folder of one name.
    delete disk.refuses
    await keep('Rain')
    const there = all()
    disk.refuses = (call, [path]) =>
      call === 'open' && String(path).startsWith(join(out, 'rain')) ? 'EACCES' : undefined
    await expect(keep('Rain')).rejects.toThrow(
      new Error(
        `Nothing can be kept in "${join(out, 'rain')}": ${says('EACCES')}, or name another folder.`,
      ),
    )
    expect(all()).toEqual(there)
  })

  it('is told of where it cannot be read, and so is a folder in it', async () => {
    await keep('Rain', 1)
    await keep('Snow', 5)
    const denied = (path: string) => {
      disk.refuses = (call, [asked]) => (call === 'readdir' && asked === path ? 'EPERM' : undefined)
      return `"${path}" cannot be read: the system says EPERM. Allow this program to read it`
    }
    const rain = denied(join(out, 'rain'))
    expect(await folder().open('rain')).toEqual({
      wrong: `"rain" is not opened. ${rain}.`,
      near: [],
      others: ['snow'],
    })
    expect(await found('snow')).toBe(5)
    const whole = `${denied(out)}, or name another folder.`
    await expect(folder().all()).rejects.toThrow(new Error(whole))
    expect(await found('rain')).toBe(1)
    expect(await keep('Rain', 2)).toBe('rain@2')
    expect(await keep('Hail', 3)).toBe('hail@1')
    expect(await folder().open('rein')).toEqual({ wrong: whole, near: [] })
    await expect(folder().audio('rein')).rejects.toThrow(new Error(whole))
  })

  it('has its versions all the same where it is the one of the drafts', async () => {
    await keep('Rain', 1)
    await draft('Rain')
    await draft('Snow')
    const drafts = join(out, '.drafts')
    // What is in a closed folder cannot be looked at, and the folder itself can.
    const closed = (code: string) => (call: string, given: unknown[]) =>
      given.some((path) => String(path).startsWith(drafts + sep)) ||
      (call === 'readdir' && given[0] === drafts)
        ? code
        : undefined
    disk.refuses = closed('EACCES')
    expect(await found('rain')).toBe(1)
    expect(await keep('Rain', 2)).toBe('rain@2')
    expect(await keep('Hail', 3)).toBe('hail@1')
    expect(await folder().open('rein')).toEqual({
      wrong: 'There is nothing named "rein".',
      near: ['rain'],
    })
    await expect(draft('Rain')).rejects.toThrow(
      new Error(
        `Nothing can be kept in "${drafts}": the system says EACCES. Allow this program to write there, or name another folder.`,
      ),
    )
    // Where the disk fails nobody knows what is there, and that is another thing.
    disk.refuses = closed('EIO')
    expect(await folder().open('rain')).toEqual({
      wrong: `"${out}" cannot be read: the system says EIO. Look at whether the disk it is on is connected, or name another folder.`,
      near: [],
    })
    delete disk.refuses
    expect((await draft('Rain')).name).toBe('rain@draft')
  })
})
