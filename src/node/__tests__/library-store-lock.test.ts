// One writer at a time: who gets a lock, what another is told who wants it too,
// and when a lock that was left is taken over. Two processes can judge one that
// was left in the same moment, so a test has the second one come at every moment
// of what the first one does. And within the one that has the lock, one thing is
// written after another.

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import {
  mkdtemp,
  open,
  readdir,
  readFile,
  rm,
  stat,
  utimes,
  writeFile,
  type FileHandle,
} from 'node:fs/promises'
import { hostname, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Lock, type Holder } from '../library/lock'
import { Store } from '../library/store'
import { Writer } from '../library/writer'

// Much else can be going on at the machine. A wait ends as soon as what it is for has come.
vi.setConfig({ testTimeout: 30_000 })
const until = (holds: () => unknown) => vi.waitFor(holds, { timeout: 20_000, interval: 5 })

/** What a test does in the moment before the disk is asked something. */
const meanwhile = vi.hoisted((): { act?: (what: string) => Promise<void>; asked: number } => ({
  asked: 0,
}))

vi.mock('node:fs/promises', async (original) => {
  const disk = await original<Record<string, unknown>>()
  const watched = Object.entries(disk).map(([name, value]) => {
    if (typeof value !== 'function') return [name, value] as const
    const call = value as (...given: unknown[]) => unknown
    return [
      name,
      async (...given: unknown[]) => {
        meanwhile.asked += 1
        await meanwhile.act?.(name)
        return call(...given)
      },
    ] as const
  })
  return Object.fromEntries(watched)
})

let folder: string
let path: string
/** The locks that a test took, which touch their files until they are let go. */
let taken: Lock[]

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'live-mix-lock-'))
  path = join(folder, 'scan.lock')
  taken = []
})

afterEach(async () => {
  vi.useRealTimers()
  delete meanwhile.act
  await Promise.all(taken.map((lock) => lock.release()))
  await rm(folder, { recursive: true })
})

/** Takes the lock, or answers who has it. */
async function take(): Promise<Lock | Holder> {
  const got = await Lock.take(path)
  if (got instanceof Lock) taken.push(got)
  return got
}

async function taking(): Promise<Lock> {
  const got = await take()
  if (!(got instanceof Lock)) throw new Error('Somebody else has the lock.')
  return got
}

/** Leaves the lock of a process, as one that ended in the middle of its work does. */
async function left(holder: Partial<Holder>, minutesAgo = 0): Promise<void> {
  const since = '2026-12-14T01:02:03.000Z'
  const whole = { pid: process.pid, host: hostname(), since, key: 'left', ...holder }
  await writeFile(path, JSON.stringify(whole))
  const at = new Date(Date.now() - minutesAgo * 60_000)
  await utimes(path, at, at)
}

/** The number of a process that has ended. */
const gone = (): number => spawnSync(process.execPath, ['-e', '']).pid

describe('a lock', () => {
  it('is had by one at a time, and tells the next who that is and since when', async () => {
    const before = new Date().toISOString()
    const lock = await taking()
    const holder = await take()
    expect(holder).toMatchObject({ pid: process.pid, host: hostname() })
    const { since } = holder as Holder
    expect(since >= before && since <= new Date().toISOString()).toBe(true)
    await lock.release()
    expect(await readdir(folder)).toEqual([])
    expect(await take()).toBeInstanceOf(Lock)
  })

  it('is taken over when the process that made it is gone', async () => {
    await left({ pid: gone() })
    const lock = await taking()
    expect(await lock.isHeld()).toBe(true)
    expect(await take()).toMatchObject({ pid: process.pid })
    expect(await readdir(folder)).toEqual(['scan.lock'])
  })

  it('is taken over from a process that has not touched it for a minute', async () => {
    await left({ pid: process.ppid }, 0.9)
    expect(await take()).toMatchObject({ pid: process.ppid })
    await left({ pid: process.ppid }, 1.1)
    expect(await take()).toBeInstanceOf(Lock)
  })

  it('is judged by the time alone when it was made on another computer', async () => {
    // A number that is nobody's here can be somebody's there.
    await left({ pid: gone(), host: `not ${hostname()}` })
    expect(await take()).toMatchObject({ host: `not ${hostname()}` })
    await left({ pid: gone(), host: `not ${hostname()}` }, 1.1)
    expect(await take()).toBeInstanceOf(Lock)
  })

  it('is touched for as long as it is held', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const lock = await taking()
    for (const minutes of [1, 2, 3]) {
      const now = Date.now()
      await vi.advanceTimersByTimeAsync(60_000)
      await until(async () => {
        expect((await stat(path)).mtimeMs, `after ${minutes}`).toBeGreaterThan(now)
      })
      expect(await take()).toMatchObject({ pid: process.pid })
    }
    await lock.release()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('says whose it is from the moment it is there', async () => {
    // A program that is ended between the two would keep the next one waiting for a minute.
    const seen: string[] = []
    const looking = () => void (existsSync(path) && seen.push(readFileSync(path, 'utf8')))
    const file = await open(join(folder, 'any'), 'w')
    const writing = Object.getPrototypeOf(file) as FileHandle
    const { writeFile: write } = writing
    await file.close()
    await rm(join(folder, 'any'))
    const spy = vi.spyOn(writing, 'writeFile').mockImplementation(function (
      this: FileHandle,
      ...given
    ) {
      looking()
      return write.apply(this, given)
    })
    meanwhile.act = () => Promise.resolve(looking())
    const lock = await taking()
    await lock.release()
    spy.mockRestore()
    expect(seen.length).toBeGreaterThan(1)
    for (const text of seen) expect(JSON.parse(text)).toMatchObject({ pid: process.pid })
  })

  it('is had by one, at whatever moment another comes for it', async () => {
    meanwhile.asked = 0
    await (await taking()).release()
    const moments = meanwhile.asked
    expect(moments).toBeGreaterThan(3)
    for (let moment = 1; moment <= moments; moment += 1) {
      meanwhile.asked = 0
      let other: Lock | Holder | undefined
      meanwhile.act = async () => {
        if (meanwhile.asked < moment) return
        delete meanwhile.act
        other = await take()
      }
      const mine = await take()
      delete meanwhile.act
      const have = [mine, other].filter((got) => got instanceof Lock)
      expect(have, `at moment ${moment}`).toHaveLength(1)
      expect(await have[0].isHeld(), `at moment ${moment}`).toBe(true)
      await have[0].release()
      expect(await readdir(folder)).toEqual([])
    }
  })

  it.each(['EPERM', 'ENOTSUP', 'ENOSYS'])(
    'is had on a disk that gives no file a second name, which answers %s',
    async (code) => {
      meanwhile.act = (what) =>
        what === 'link'
          ? Promise.reject(Object.assign(new Error(`${code}: not here`), { code }))
          : Promise.resolve()
      const lock = await taking()
      expect(await take()).toMatchObject({ pid: process.pid })
      expect(await lock.isHeld()).toBe(true)
      expect(await readdir(folder)).toEqual(['scan.lock'])
      await lock.release()
      expect(await readdir(folder)).toEqual([])
    },
  )

  it('takes away what a program has left that ended while it asked for one', async () => {
    const theirs = 'corrections.lock.0a1b.new'
    // One that was set aside can be given back yet.
    const aside = 'scan.lock.0a1b'
    for (const name of ['scan.lock.0a1b.new', aside, theirs]) {
      await writeFile(join(folder, name), 'left')
    }
    await taking()
    expect((await readdir(folder)).sort()).toEqual([theirs, 'scan.lock', aside])
  })

  it('waits for one that was made this moment to say whose it is', async () => {
    await writeFile(path, '')
    let looks = 0
    meanwhile.act = async () => {
      looks += 1
      if (looks !== 4) return
      delete meanwhile.act
      await left({ pid: process.ppid })
    }
    expect(await take()).toMatchObject({ pid: process.ppid })
  })

  it('leaves nothing behind where it could not be written', async () => {
    const file = await open(join(folder, 'any'), 'w')
    const full = Object.assign(new Error('ENOSPC: no space left'), { code: 'ENOSPC' })
    const write = vi.spyOn(Object.getPrototypeOf(file) as FileHandle, 'writeFile')
    write.mockRejectedValueOnce(full)
    await file.close()
    await rm(join(folder, 'any'))
    await expect(take()).rejects.toThrow(`"${path}" cannot be written: the system says ENOSPC.`)
    write.mockRestore()
    expect(await readdir(folder)).toEqual([])
    expect(await take()).toBeInstanceOf(Lock)
  })

  it.each([
    ['cannot be read', 'readFile'],
    ['cannot be written', 'rename'],
  ])('that was left and %s is said to be so', async (said, refused) => {
    await left({ pid: gone() })
    meanwhile.act = (what) =>
      what === refused
        ? Promise.reject(Object.assign(new Error('EACCES: not yours'), { code: 'EACCES' }))
        : Promise.resolve()
    await expect(take()).rejects.toThrow(`"${path}" ${said}: the system says EACCES.`)
  })

  it('that says nothing for a minute is taken over', async () => {
    await writeFile(path, 'no lock at all')
    const at = new Date(Date.now() - 66_000)
    await utimes(path, at, at)
    expect(await take()).toBeInstanceOf(Lock)
  })

  it('that was left is had by one, at whatever moment another comes for it', async () => {
    const pid = gone()
    await left({ pid })
    meanwhile.asked = 0
    await (await taking()).release()
    const moments = meanwhile.asked
    expect(moments).toBeGreaterThan(3)
    for (let moment = 1; moment <= moments; moment += 1) {
      await left({ pid })
      meanwhile.asked = 0
      let other: Lock | Holder | undefined
      meanwhile.act = async () => {
        if (meanwhile.asked < moment) return
        delete meanwhile.act
        other = await take()
      }
      const mine = await take()
      delete meanwhile.act
      const have = [mine, other].filter((got) => got instanceof Lock)
      // Whoever has it can tell by looking, also when its file was away for a moment.
      const held = await Promise.all(have.map((lock) => lock.isHeld()))
      expect(held.filter(Boolean), `at moment ${moment}`).toHaveLength(1)
      expect(have, `at moment ${moment}`).toHaveLength(1)
      await Promise.all(have.map((lock) => lock.release()))
      expect(await readdir(folder)).toEqual([])
    }
  })

  it('is left alone by whoever had it before it was taken over', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    const slept = await taking()
    await left({ pid: process.ppid })
    const text = await readFile(path, 'utf8')
    const { mtimeMs } = await stat(path)
    expect(await slept.isHeld()).toBe(false)
    await vi.advanceTimersByTimeAsync(40_000)
    await slept.release()
    expect(await readFile(path, 'utf8')).toBe(text)
    expect((await stat(path)).mtimeMs).toBe(mtimeMs)
  })
})

describe('a lock that is dated by a clock which is ahead of the one here', () => {
  const THERE = { pid: process.pid, host: `not ${hostname()}` }

  /** Looks at it so many seconds after the last time, by both clocks of this computer. */
  const lookAfter = (seconds: number): Promise<Lock | Holder> => {
    vi.advanceTimersByTime(seconds * 1000)
    return take()
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date', 'performance'] })
    await left(THERE, -60)
    expect(await take()).toMatchObject(THERE)
  })

  it('is taken over once it was looked at for a minute and nobody touched it', async () => {
    expect(await lookAfter(59)).toMatchObject(THERE)
    expect(await lookAfter(2)).toBeInstanceOf(Lock)
  })

  it('is somebody else’s for as long as it is touched', async () => {
    for (let count = 1; count <= 4; count += 1) {
      vi.advanceTimersByTime(40_000)
      await left(THERE, -60)
      expect(await take(), `touched ${count} times`).toMatchObject(THERE)
    }
    expect(await lookAfter(59)).toMatchObject(THERE)
    expect(await lookAfter(2)).toBeInstanceOf(Lock)
  })

  it('is looked at for a minute whatever this computer’s own clock is set to meanwhile', async () => {
    // Half of what it was ahead is made good, and then more than that is taken back.
    for (const minutes of [30, -45]) {
      vi.setSystemTime(Date.now() + minutes * 60_000)
      expect(await lookAfter(29), `set by ${minutes} minutes`).toMatchObject(THERE)
    }
    expect(await lookAfter(3)).toBeInstanceOf(Lock)
  })

  it('is another one where it has the time of the one before and somebody else holds it', async () => {
    const { mtime } = await stat(path)
    vi.advanceTimersByTime(40_000)
    await left({ ...THERE, pid: 1 })
    await utimes(path, mtime, mtime)
    expect(await take()).toMatchObject({ pid: 1 })
    expect(await lookAfter(40)).toMatchObject({ pid: 1 })
    expect(await lookAfter(21)).toBeInstanceOf(Lock)
  })

  it('is had by whoever waits for it, who goes on from what others saw before', async () => {
    vi.advanceTimersByTime(40_000)
    const waiting = Lock.wait(path)
    const asked = meanwhile.asked
    await until(() => expect(meanwhile.asked).toBeGreaterThan(asked + 6))
    expect(await readFile(path, 'utf8')).toContain(THERE.host)
    vi.advanceTimersByTime(21_000)
    const lock = await waiting
    taken.push(lock)
    expect(await lock.isHeld()).toBe(true)
  })
})

describe('waiting for a lock', () => {
  it('has it once it is let go', async () => {
    const order: string[] = []
    const first = await taking()
    const second = Lock.wait(path).then((lock) => {
      order.push('second')
      taken.push(lock)
    })
    // Long enough for it to have asked more than once.
    const asked = meanwhile.asked
    const calls: string[] = []
    meanwhile.act = (what) => Promise.resolve(void calls.push(what))
    await until(() => expect(meanwhile.asked).toBeGreaterThan(asked + 6))
    delete meanwhile.act
    // Whoever waits looks, and writes nothing a hundred times a second.
    expect(new Set(calls)).toEqual(new Set(['readFile', 'stat']))
    order.push('first is done')
    await first.release()
    await second
    expect(order).toEqual(['first is done', 'second'])
  })
})

describe('what one program writes', () => {
  it('is written one after another, also when one of them fails', async () => {
    const writer = new Writer(await Store.open(folder), () => Promise.resolve())
    const order: string[] = []
    /** Writes something in two steps. The disk is asked between them, and others could come first. */
    const writing = (name: string, fails = false) =>
      writer.write(async () => {
        order.push(`${name} begins`)
        await readdir(folder)
        if (fails) throw new Error(`${name} failed.`)
        order.push(`${name} ends`)
      })
    await writer.asWriter(async () => {
      const failed = expect(writing('first', true)).rejects.toThrow('first failed.')
      await Promise.all([failed, writing('second'), writing('third')])
    })
    expect(order).toEqual([
      'first begins',
      ...['second begins', 'second ends'],
      ...['third begins', 'third ends'],
    ])
    // Whoever has not got the lock writes nothing.
    await expect(writing('fourth')).rejects.toThrow('Another program has taken over the library')
    expect(order).toHaveLength(5)
  })
})
