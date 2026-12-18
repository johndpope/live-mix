// What can happen in the middle of keeping: the server is killed, another one
// keeps something in the same folder in that moment, or the disk is full. Each
// of them is made to happen at every single step, on disks that can do all that
// is asked and on some that cannot. A stand-in is told of all that is asked of
// the disk, and of the files that are open on it. Servers that are processes of
// their own are in `output-processes.test.ts`.

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { type FileHandle } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { numberOf, workOf } from '../../headless/__tests__/works-cases'
import { type KeptWork, type WorkKind } from '../../headless/tools/works'
import { OutputFolder } from '../output'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

type Ask<Answer> = (call: string, given: unknown[]) => Answer

/** A disk that is watched. */
interface Disk {
  /** Who hears what it is asked before it does it, one after another. */
  hears: Ask<Promise<void> | void>[]
  /** What it does not do, and the code that it says then. */
  refuses?: Ask<string | undefined>
  /** The files that were opened on it. */
  readonly opened: FileHandle[]
}
const disk = vi.hoisted((): Disk => ({ hears: [], opened: [] }))

vi.mock('node:fs/promises', async (original) => {
  type Call = (...given: unknown[]) => unknown
  /** A call that is told of before it is made. What is asked of an open file is told with its path. */
  const told =
    (name: string, call: Call, path: readonly unknown[] = []): Call =>
    async (...given) => {
      for (const hear of [...disk.hears]) await hear(name, [...path, ...given])
      const code = disk.refuses?.(name, [...path, ...given])
      if (code !== undefined) throw Object.assign(new Error(code), { code, errno: -1 })
      // A flush is heard and not done. It takes as long as all else here, and no test rests on it.
      if (name === 'sync') return undefined
      const answer = await call(...(name === 'writeFile' ? given.slice(0, 2) : given))
      if (name === 'open') {
        disk.opened.push(answer as FileHandle)
        const file = answer as Record<string, Call>
        for (const its of ['writeFile', 'sync']) {
          file[its] = told(its, file[its].bind(file), [given[0]])
        }
      }
      return answer
    }
  const real = Object.entries(await original<Record<string, unknown>>())
  return Object.fromEntries(
    real.map(([name, its]) => [name, typeof its === 'function' ? told(name, its as Call) : its]),
  )
})

let base: string
let out: string
let began = 0
/** Goes on to a folder in which nothing is kept, with a disk that does all it is asked. */
const beginAgain = async () => {
  disk.hears = []
  delete disk.refuses
  // The system does this for a process that is killed.
  for (const file of disk.opened.splice(0)) await file.close()
  out = join(base, `Made ${(began += 1)}`)
}

beforeEach(async () => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'live-mix-moments-')))
  await beginAgain()
})

afterEach(async () => {
  await beginAgain()
  rmSync(base, { recursive: true })
})

// --- Works that are known by each of their files --------------------------------------------

const folder = () => new OutputFolder(out, '0.1.0', () => new Date('2026-12-14T12:00:00Z'))

/**
 * Keeps a work whose number can be read out of each of its files. An odd one is
 * one sound and a picture, and an even one is two sounds. So where a file of one
 * came to stand beside those of another, no name would be there twice.
 */
function keep(number: number, kind: WorkKind = 'piece'): Promise<KeptWork> {
  const sound = { channels: [new Float32Array(8).fill(number / 1000)], sampleRate: 8000 }
  const work = workOf('Rain', number, kind)
  return number % 2 === 1
    ? folder().keep(work, [sound], Uint8Array.of(number))
    : folder().keep(work, [sound, sound])
}
const ENDS = [
  ['-1.wav', '-2.wav', '.json'],
  ['.json', '.png', '.wav'],
]

const draft = (number: number, kind: WorkKind = 'piece') =>
  folder().draft({ kind, title: 'Rain', document: { number } })
const found = async (name: string) => numberOf(await folder().open(name))
/** What is found where nothing is kept. */
const nothing = () => ({
  wrong: `There is nothing named "rain": nothing that was made is in "${out}".`,
  near: [],
})

/** The number of the work that a file is of. Undefined when the file ends in the middle. */
function numberIn(path: string): number | undefined {
  const bytes = readFileSync(path)
  try {
    if (path.endsWith('.png')) return bytes[0]
    if (path.endsWith('.wav')) return Math.round((bytes.readIntLE(44, 3) / 2 ** 23) * 1000)
    return (JSON.parse(bytes.toString()) as { document: { number: number } }).document.number
  } catch {
    return undefined
  }
}

const isHidden = (path: string) => path.split(sep).some((part) => part.startsWith('.'))
/** All that lies in the folder, by its path. */
const all = () =>
  existsSync(out) ? (readdirSync(out, { recursive: true }) as string[]).sort() : []

/**
 * The versions that are there, each with the number of its work. A version is
 * there when its document is. It has to be whole then, and whether it is there
 * or not, nothing of another work may have a name of its.
 */
function versions(): Record<string, number> {
  const there: Record<string, number> = {}
  const ends = new Map<string, string[]>()
  for (const path of all().filter((path) => !isHidden(path) && path.includes('@'))) {
    const [, version, end] = /^(.+@\d+)(.+)$/.exec(path) ?? []
    ends.set(version, [...(ends.get(version) ?? []), end])
  }
  for (const [version, its] of ends) {
    const numbers = its.map((end) => numberIn(join(out, version + end)))
    const whole = numbers.filter((number) => number !== undefined)
    expect(new Set(whole).size, version).toBeLessThanOrEqual(1)
    if (numbers[its.indexOf('.json')] === undefined) continue
    expect(its, version).toEqual(ENDS[whole[0] % 2])
    expect(whole, version).toHaveLength(its.length)
    there[version.split(sep)[1]] = whole[0]
  }
  return there
}

/** Holds what is found to what is there: each version by its name, and the newest without one. */
async function expectFound(there: Record<string, number>): Promise<void> {
  for (const [name, number] of Object.entries(there)) expect(await found(name), name).toBe(number)
  const numbers = Object.keys(there).flatMap((name) => /^rain@(\d+)$/.exec(name)?.[1] ?? [])
  const newest = Math.max(0, ...numbers.map(Number))
  const its = await found('rain')
  if (newest > 0) expect(its).toBe(there[`rain@${newest}`])
  else expect(its).toMatchObject({ wrong: expect.stringContaining('nothing named') as string })
}

// --- Disks, and what happens on them ------------------------------------------------------------

const movesFolder: Ask<boolean> = (call, [from]) =>
  call === 'rename' && statSync(String(from)).isDirectory()
const DISKS: readonly (readonly [what: string, refuses: Ask<string | undefined>])[] = [
  ['a usual disk', () => undefined],
  ['a disk with no hard links', (call) => (call === 'link' ? 'EPERM' : undefined)],
  ['a disk that moves no folders', (...asked) => (movesFolder(...asked) ? 'EPERM' : undefined)],
  [
    'a disk that does neither',
    (...asked) => (asked[0] === 'link' || movesFolder(...asked) ? 'EPERM' : undefined),
  ],
]

/** Holds that no file was left open. A closed one has no number any more. */
const expectClosed = () => {
  for (const { fd } of disk.opened) expect(fd).toBe(-1)
}

/**
 * Does half of a write, as it is when it is broken off. A document then ends
 * with a bracket, as a whole one does.
 */
function half(call: string, [path, content]: unknown[]): void {
  if (call !== 'writeFile') return
  const bytes = Buffer.from(content as string)
  const middle = Math.floor(bytes.length / 2)
  const end = String(path).endsWith('.json') ? bytes.lastIndexOf('}', middle) + 1 : middle
  writeFileSync(String(path), bytes.subarray(0, end))
}

/**
 * Lets a call come to its `step`th question to the disk and no further, as a
 * process that is killed there. Answers what it was about to do, or undefined
 * where it was through before. Where `what` is given, only questions for that
 * are counted.
 */
function killedAt(
  step: number,
  halfway: boolean,
  call: () => Promise<unknown>,
  what?: string,
): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    let asked = 0
    const end = (name?: string) => {
      disk.hears = []
      resolve(name)
    }
    disk.hears.push((name, given) => {
      if (what !== undefined && name !== what) return undefined
      asked += 1
      if (asked < step) return undefined
      if (halfway) half(name, given)
      end(name)
      return new Promise(() => undefined)
    })
    call().then(() => end(), reject)
  })
}

/** Goes through all steps of a call, with a write that is broken off before it and in its middle. */
async function eachStep(
  run: (step: number, halfway: boolean) => Promise<string | undefined>,
): Promise<void> {
  let step = 1
  for (let name = await run(step, false); name !== undefined; name = await run(step, false)) {
    if (name === 'writeFile') await run(step, true)
    step += 1
  }
  expect(step).toBeGreaterThan(2)
}

/** Has something else happen in the moment before a call's `step`th question. Answers whether it did. */
async function meanwhile(
  step: number,
  call: () => Promise<unknown>,
  act: () => Promise<unknown>,
): Promise<boolean> {
  let asked = 0
  let happened = false
  disk.hears.push(async () => {
    asked += 1
    if (asked !== step) return
    const { hears } = disk
    disk.hears = []
    await act()
    happened = true
    disk.hears = hears
  })
  await call()
  disk.hears = []
  return happened
}

/** What servers have left that have not ended well. */
const left = () => all().filter((path) => path.endsWith('.new') && !path.includes(sep))
const age = (hours: number) => {
  const then = new Date(Date.now() - hours * 3_600_000)
  for (const path of left()) utimesSync(join(out, path), then, then)
}

describe.each(DISKS)('on %s', (what, refuses) => {
  const movesFolders = !/folders|neither/.test(what)
  /** How many versions there are already. A folder is moved for the first one, and for no other. */
  const starts = movesFolders ? [0, 1] : [0]

  it('a server that is killed leaves a version whole or not at all, and the next goes on', async () => {
    for (const before of starts) {
      const [killed, after] = before === 0 ? [1, 2] : [2, 5]
      await eachStep(async (step, halfway) => {
        await beginAgain()
        if (before > 0) await keep(3)
        disk.refuses = refuses
        const name = await killedAt(step, halfway, () => keep(killed))
        const there = versions()
        await expectFound(there)
        expect(await found('rain@7')).toHaveProperty('wrong')

        const { name: next } = await keep(after)
        if (movesFolders) expect(next).toMatch(/^rain@/)
        expect(there).not.toHaveProperty([next])
        expect(versions()).toEqual({ ...there, [next]: after })
        await expectFound(versions())
        return name
      })
    }
  })

  it('a version that it left whole is told as broken, where a person breaks it later', async () => {
    await eachStep(async (step, halfway) => {
      await beginAgain()
      if (movesFolders) await keep(3)
      disk.refuses = refuses
      const name = await killedAt(step, halfway, () => keep(1))
      const newest = Object.keys(versions()).at(-1)
      if (newest === undefined) return name
      const path = join(out, newest.split('@')[0], `${newest}.json`)
      writeFileSync(path, readFileSync(path, 'utf8').replace('"title": ', '"title" '))
      const wrong = `"${newest}" cannot be opened. "${path}" is not JSON any more: `
      for (const asked of ['rain', newest]) {
        expect(await found(asked)).toMatchObject({
          wrong: expect.stringContaining(wrong) as string,
        })
      }
      return name
    })
  })

  it('two servers at the same moment each have a version of their own', async () => {
    for (const [before, kind] of [
      ...starts.map((count) => [count, 'piece'] as const),
      [0, 'sound'] as const,
    ]) {
      let happened = true
      for (let step = 1; happened; step += 1) {
        await beginAgain()
        if (before > 0) await keep(3)
        disk.refuses = refuses
        const names: string[] = []
        const named = async (kept: Promise<KeptWork>) => {
          const { name } = await kept
          names.push(name)
        }
        happened = await meanwhile(
          step,
          () => named(keep(1)),
          () => named(keep(2, kind)),
        )
        if (!happened) break
        const [second, first] = names
        expect(versions()).toEqual({
          ...(before > 0 ? { 'rain@1': 3 } : {}),
          ...{ [first]: 1, [second]: 2 },
        })
        if (movesFolders) {
          const next = [1, 2].map((n) => `rain@${n + before}`)
          expect([...names].sort()).toEqual(kind === 'sound' ? ['rain-2@1', 'rain@1'] : next)
        }
        expect(all().filter(isHidden)).toEqual([])
      }
    }
  })

  it('a disk that is full keeps what is there, says so, and has the next one when there is room', async () => {
    for (const before of starts) {
      for (let step = 1; ; step += 1) {
        await beginAgain()
        if (before > 0) await keep(3)
        const there = all()
        let asked = 0
        disk.refuses = (call, given) => {
          const code = refuses(call, given)
          if (code !== undefined || !/^(writeFile|sync|open|link|mkdir|rename)$/.test(call))
            return code
          asked += 1
          if (asked === step) half(call, given)
          return asked >= step ? 'ENOSPC' : undefined
        }
        const said = await keep(1).then(
          () => undefined,
          (error: Error) => error.message,
        )
        if (said === undefined) {
          expect(step).toBeGreaterThan(2)
          break
        }
        const its = 'its disk is full. Make room on it, or name another folder.'
        expect(
          [out, join(out, 'rain')].map((path) => `Nothing can be kept in "${path}": ${its}`),
        ).toContain(said)
        expect(all()).toEqual(there)
        expectClosed()
        delete disk.refuses
        const next = `rain@${before + 1}`
        expect((await keep(2)).name).toBe(next)
        expect(versions()).toEqual({ ...(before > 0 ? { 'rain@1': 3 } : {}), [next]: 2 })
      }
    }
  })
})

describe.each(DISKS.slice(0, 2))('on %s', (_, refuses) => {
  const hasLinks = refuses('link', []) === undefined

  it('a draft is the last one or the one before, whole, whenever its server is killed', async () => {
    for (const before of [0, 1]) {
      await eachStep(async (step, halfway) => {
        await beginAgain()
        if (before > 0) await draft(3)
        disk.refuses = refuses
        const name = await killedAt(step, halfway, () => draft(1))
        // With no hard links half of a first one can be there. It is said to be broken, and is left alone.
        if (before > 0 || hasLinks) {
          const last = before > 0 ? 3 : nothing()
          expect([1, last]).toContainEqual(await found('rain'))
          expect((await draft(2)).name).toBe('rain@draft')
          expect(await found('rain')).toBe(2)
        } else expect(await found((await draft(2)).name)).toBe(2)
        return name
      })
    }
  })

  it('two drafts at the same moment are one of one title, and two of two kinds', async () => {
    for (const kind of ['piece', 'sound'] as const) {
      let happened = true
      for (let step = 1; happened; step += 1) {
        await beginAgain()
        disk.refuses = refuses
        const said = new Map<string, number>()
        const named = async (number: number, its: WorkKind) =>
          said.set((await draft(number, its)).name, number)
        happened = await meanwhile(
          step,
          () => named(1, 'piece'),
          () => named(2, kind),
        )
        if (!happened) break
        const names = [...said.keys()].sort()
        // With no hard links a first one is there before it is whole, and till then it is somebody else's.
        if (kind === 'sound') expect(names).toEqual(['rain-2@draft', 'rain@draft'])
        else if (hasLinks) expect(names).toEqual(['rain@draft'])
        for (const [name, number] of said) {
          expect(said.size > 1 ? [number] : [1, 2], name).toContain(await found(name))
        }
      }
    }
  })
})

it.each([DISKS[0], DISKS[3]])(
  'on %s a folder that is taken away is said, or there is another',
  async (_, refuses) => {
    const gone =
      'the system says ENOENT. Look at whether it is a folder, and whether the disk it is on is connected.'
    for (const taken of ['', 'rain']) {
      let happened = true
      for (let step = 1; happened; step += 1) {
        await beginAgain()
        await keep(3)
        disk.refuses = refuses
        let said = ''
        happened = await meanwhile(
          step,
          async () => {
            said = await keep(1).then(
              ({ name }) => name,
              (error: Error) => error.message,
            )
          },
          () => Promise.resolve(rmSync(join(out, taken), { recursive: true })),
        )
        // In that moment it can look like a folder of somebody else, and then another one is taken.
        expect([
          ...['rain@1', 'rain@2', 'rain-2@1'],
          ...[out, join(out, 'rain')].map((path) => `Nothing can be kept in "${path}": ${gone}`),
        ]).toContain(said)
        const there = versions()
        const { name } = await keep(2)
        expect(versions()).toEqual({ ...there, [name]: 2 })
        expect(await found(name)).toBe(2)
      }
    }
  },
)

describe('two servers at the same moment, one of which is killed', () => {
  it('leave nothing of the one beside a version of the other', async () => {
    // One of its files has a name by then.
    const killed = (number: number) => killedAt(2, false, () => keep(number), 'link')
    for (const [, refuses] of DISKS.slice(0, 2)) {
      for (const isFirst of [true, false]) {
        for (let step = 1; ; step += 1) {
          await beginAgain()
          await keep(3)
          disk.refuses = refuses
          const happened = await meanwhile(
            step,
            () => (isFirst ? killed(1) : keep(1)),
            () => (isFirst ? keep(2) : killed(2)),
          )
          if (!happened) break
          const there = versions()
          expect(Object.values(there)).toEqual([3, isFirst ? 2 : 1])
          await expectFound(there)
        }
      }
    }
  })
})

describe('the notes of a recording', () => {
  const midi = Uint8Array.of(77, 84, 104, 100)
  const read = () => folder().keepNotes('loop', midi)
  const path = () => join(out, 'Notes read', 'loop.mid')
  /** All that a person sees there. */
  const seen = () => all().filter((name) => !isHidden(name))

  it('are one file where two servers read them at the same moment', async () => {
    let happened = true
    for (let step = 1; happened; step += 1) {
      await beginAgain()
      const paths: string[] = []
      const readOnce = async () => void paths.push(await read())
      happened = await meanwhile(step, readOnce, readOnce)
      if (!happened) break
      expect(paths).toEqual([path(), path()])
      expect(all()).toEqual(['Notes read', join('Notes read', 'loop.mid')])
    }
  })

  it('are there as a whole or not at all where a server is killed', async () => {
    await eachStep(async (step, halfway) => {
      await beginAgain()
      const name = await killedAt(step, halfway, read)
      if (existsSync(path())) expect([...readFileSync(path())]).toEqual([...midi])
      expect(await read()).toBe(path())
      expect(seen()).toEqual(['Notes read', join('Notes read', 'loop.mid')])
      return name
    })
  })
})

describe('what a server has left that was killed', () => {
  it('is taken away a day later and not before, since it may be at work still', async () => {
    await eachStep(async (step, halfway) => {
      await beginAgain()
      await keep(3)
      const name = await killedAt(step, halfway, () => keep(1))
      const its = left()
      await keep(2)
      expect(left()).toEqual(its)
      age(23)
      await keep(2)
      expect(left()).toEqual(its)
      age(25)
      const there = versions()
      const { name: next } = await keep(2)
      expect(left()).toEqual([])
      expect(versions()).toEqual({ ...there, [next]: 2 })
      return name
    })
  })

  it('is known from what only looks like it', async () => {
    const id = '0b5fd1d5-2f6b-4c5f-9d0a-3c1a7c8f1d11'
    mkdirSync(join(out, '.mine.new'), { recursive: true })
    mkdirSync(join(out, `${id}.new`))
    writeFileSync(join(out, `.${id}.new`), 'A file of that name.')
    age(1000)
    const there = all()
    await keep(1)
    expect(all().filter((path) => !path.startsWith('rain'))).toEqual(there)
  })
})

describe('a file that is written', () => {
  it('is flushed before anything gets a name or goes away, and is closed', async () => {
    const loose = new Set<unknown>()
    let written = 0
    disk.hears.push((call, [path, , options]) => {
      if (call === 'sync') loose.delete(path)
      else if (call === 'writeFile') {
        written += 1
        if (!(options as { flush?: boolean } | undefined)?.flush) loose.add(path)
      } else if (/^(open|link|rename|rm)$/.test(call)) expect([...loose]).toEqual([])
    })
    for (const [, refuses] of DISKS) {
      disk.refuses = refuses
      for (const number of [1, 2]) {
        await keep(number)
        await draft(number)
        expect([...loose]).toEqual([])
      }
    }
    expect(written).toBeGreaterThan(0)
    expect(disk.opened).not.toHaveLength(0)
    expectClosed()
  })

  it('is said to have no room where it cannot be taken away again either', async () => {
    await keep(3)
    const codes: Readonly<Record<string, string>> = { sync: 'ENOSPC', rm: 'EBUSY' }
    disk.refuses = (call) => codes[call]
    await expect(keep(1)).rejects.toThrow('its disk is full')
  })
})
