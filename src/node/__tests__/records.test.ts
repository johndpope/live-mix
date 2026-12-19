// Records on a disk: that each is a file in the folder of its kind and nowhere
// else, that it is whole whatever happens while it is written, and what is said
// of one that cannot be read.

import { type ChildProcess, fork } from 'node:child_process'
import { once } from 'node:events'
import {
  mkdir,
  mkdtemp,
  open,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as after } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AWKWARD, recordsCases } from '../../headless/__tests__/records-cases'
import { diskRecords } from '../records'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

let base: string
let home: string

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-records-')))
  home = join(base, 'home')
})

afterEach(async () => {
  await rm(base, { recursive: true })
})

/** Everything that is a file under a folder, by its path from there. */
async function filesIn(folder: string): Promise<string[]> {
  const all = await readdir(folder, { recursive: true, withFileTypes: true })
  return all
    .filter((each) => !each.isDirectory())
    .map((each) => join(each.parentPath, each.name).slice(folder.length + 1))
    .sort()
}

const only = async (kind: string): Promise<string> => {
  const [name, ...others] = await readdir(join(home, kind))
  expect(others).toEqual([])
  return join(home, kind, name)
}

/** Writes a program that has records on a disk, and gives how it is begun under a name. */
async function programOf(contents: string): Promise<(who: string) => Promise<ChildProcess>> {
  const program = join(base, 'keeps.mjs')
  await build({
    stdin: {
      contents: `
        import { diskRecords } from './records'
        const [, , home, who] = process.argv
        const records = diskRecords(home)
        ${contents}
        process.send('ready')
      `,
      loader: 'ts',
      resolveDir: fileURLToPath(new URL('..', import.meta.url)),
    },
    ...{ bundle: true, format: 'esm', platform: 'node', outfile: program, logLevel: 'error' },
    banner: {
      js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
    },
  })
  return async (who) => {
    const child = fork(program, [home, who], { stdio: 'inherit' })
    await once(child, 'message')
    return child
  }
}

describe('records on a disk', () => {
  recordsCases(() => diskRecords(home))

  it('begin no folder before something is kept', async () => {
    const records = diskRecords(home)
    expect(await records.all('verdicts')).toEqual([])
    expect(await records.get('verdicts', 'a')).toBeUndefined()
    expect(await records.drop('verdicts', 'a')).toBe(false)
    expect(await readdir(base)).toEqual([])
  })

  it('are a file each in the folder of their kind, which a person can tell by its name', async () => {
    const records = diskRecords(home)
    for (const name of AWKWARD) await records.keep('reels', name, { name })
    const files = await filesIn(base)
    expect(files).toHaveLength(AWKWARD.length)
    for (const file of files) expect(file).toMatch(/^home\/reels\/[^/\\]+-[a-z2-7]{12}\.json$/)
    // No two of them are one on a disk that does not tell A from a.
    expect(new Set(files.map((file) => file.toLowerCase())).size).toBe(files.length)
    await records.keep('profiles', 'Late night', {})
    expect(await only('profiles')).toMatch(/[\\/]Late night-[a-z2-7]{12}\.json$/)
  })

  it('are read again by the next program', async () => {
    await diskRecords(home).keep('verdicts', 'a', { said: 'too slow' })
    expect(await diskRecords(home).get('verdicts', 'a')).toEqual({ said: 'too slow' })
  })

  it('are seen as soon as another program keeps them, changes them or takes them away', async () => {
    const [one, other] = [diskRecords(home), diskRecords(home)]
    expect(await one.all('verdicts')).toEqual([])
    await other.keep('verdicts', 'a', { number: 1 })
    expect(await one.all('verdicts')).toEqual([{ name: 'a', record: { number: 1 } }])
    await other.keep('verdicts', 'a', { number: 2 })
    expect(await one.all('verdicts')).toEqual([{ name: 'a', record: { number: 2 } }])
    expect(await one.get('verdicts', 'a')).toEqual({ number: 2 })
    await other.drop('verdicts', 'a')
    expect(await one.all('verdicts')).toEqual([])
  })

  it.each([
    ['no JSON', '{"version": 1, "name": "a", "rec'],
    ['nothing at all', ''],
    ['no record', '[1, 2, 3]'],
    ['a record with no name', '{"version": 1, "record": {}}'],
  ])('pass over a file with %s in a list, and name it when it is asked for', async (_, text) => {
    const records = diskRecords(home)
    await records.keep('verdicts', 'a', { number: 1 })
    await records.keep('verdicts', 'b', { number: 2 })
    const [path] = (await filesIn(home)).filter((file) => file.includes('a-'))
    await writeFile(join(home, path), text)
    expect(await records.all('verdicts')).toEqual([{ name: 'b', record: { number: 2 } }])
    await expect(records.get('verdicts', 'a')).rejects.toThrow(
      `"${join(home, path)}" cannot be understood: it is no record of live-mix, or was cut off. Take it away or mend it, then ask again.`,
    )
    // It can be kept again, and then all is well.
    await records.keep('verdicts', 'a', { number: 3 })
    expect(await records.get('verdicts', 'a')).toEqual({ number: 3 })
  })

  it('leave what a newer live-mix wrote alone', async () => {
    const records = diskRecords(home)
    await records.keep('profiles', 'a', { number: 1 })
    const path = await only('profiles')
    const newer = JSON.stringify({ version: 2, name: 'a', record: { other: true } })
    await writeFile(path, newer)
    expect(await records.all('profiles')).toEqual([])
    const said = `"${path}" was written by a newer live-mix, and this one would not understand it. Update this one, or name another folder in LIVE_MIX_HOME.`
    await expect(records.get('profiles', 'a')).rejects.toThrow(said)
    await expect(records.keep('profiles', 'a', {})).rejects.toThrow(said)
    expect(await readFile(path, 'utf8')).toBe(newer)
  })

  it('pass over what a person put beside them', async () => {
    const records = diskRecords(home)
    await records.keep('profiles', 'a', { number: 1 })
    const path = await only('profiles')
    const folder = join(home, 'profiles')
    await writeFile(join(folder, 'copy of a.json'), await readFile(path))
    await writeFile(join(folder, '.DS_Store'), 'x')
    await writeFile(join(folder, 'notes.txt'), 'x')
    await mkdir(join(folder, 'old.json'))
    expect(await records.all('profiles')).toEqual([{ name: 'a', record: { number: 1 } }])
  })

  it('say what to do when they cannot be written or read', async () => {
    await writeFile(home, 'a file, and no folder')
    const records = diskRecords(home)
    const folder = join(home, 'verdicts')
    await expect(records.keep('verdicts', 'a', {})).rejects.toThrow(
      /^".*verdicts.*" cannot be written: the system says E[A-Z]+\. See that this program may write there and that the disk has room, then ask again\.$/,
    )
    await expect(records.all('verdicts')).rejects.toThrow(
      new RegExp(`^"${folder}" cannot be read: the system says E[A-Z]+\\.`),
    )
    await expect(records.get('verdicts', 'a')).rejects.toThrow(
      /^".*verdicts.*" cannot be read: the system says E[A-Z]+\./,
    )
  })

  it('leave whoever is reading one with all of it when it is kept again', async () => {
    const records = diskRecords(home)
    await records.keep('verdicts', 'a', { number: 1 })
    const reading = await open(await only('verdicts'))
    try {
      await records.keep('verdicts', 'a', { number: 2 })
      expect(JSON.parse(await reading.readFile('utf8'))).toMatchObject({ record: { number: 1 } })
    } finally {
      await reading.close()
    }
  })

  it('leave the one before whole when a program is ended while it writes', async () => {
    await diskRecords(home).keep('verdicts', 'a', { number: 1 })
    const path = await only('verdicts')
    // What such a program leaves: a file that was not given its name.
    await writeFile(`${path}.0a1b.new`, '{"version": 1, "name": "a", "rec')
    const records = diskRecords(home)
    expect(await records.all('verdicts')).toEqual([{ name: 'a', record: { number: 1 } }])
    await records.keep('verdicts', 'a', { number: 2 })
    expect(await records.get('verdicts', 'a')).toEqual({ number: 2 })
  })

  it('are all there when two programs keep some at once, and when one is killed', async () => {
    const begin = await programOf(`
      process.on('message', async (count) => {
        for (let number = 0; number < count; number += 1) {
          await records.keep('verdicts', who + ' ' + number, { who, number, said: 'x'.repeat(2000) })
          await records.keep('profiles', 'one', { who, number, said: 'x'.repeat(2000) })
          process.send(number)
        }
        process.disconnect()
      })
    `)
    const [one, two, killed] = await Promise.all(['one', 'two', 'killed'].map(begin))
    const ended = [one, two].map((child) => once(child, 'exit'))
    one.send(20)
    two.send(20)
    killed.send(100_000)
    await once(killed, 'message')
    killed.kill('SIGKILL')
    await Promise.all(ended)

    const records = diskRecords(home)
    const kept = await records.all('verdicts')
    for (const who of ['one', 'two']) {
      const its = kept.filter(({ record }) => record.who === who)
      expect(its).toHaveLength(20)
    }
    for (const { record } of [...kept, ...(await records.all('profiles'))]) {
      expect(record.said).toHaveLength(2000)
    }
    expect(await records.all('profiles')).toHaveLength(1)
  })

  it('are changed by one program after the other, and none waits for one that was killed at it', async () => {
    const begin = await programOf(`
      process.on('message', async (count) => {
        for (let number = 0; number < count; number += 1) {
          await records.alone(async () => {
            if (who === 'killed') await new Promise(() => process.send('holds it'))
            const { [who]: before = 0, ...others } = (await records.get('profiles', 'one')) ?? {}
            await records.keep('profiles', 'one', { ...others, [who]: before + 1 })
          })
        }
        process.disconnect()
      })
    `)
    const [one, two, killed] = await Promise.all(['one', 'two', 'killed'].map(begin))
    killed.send(1)
    await once(killed, 'message')
    const isGone = once(killed, 'exit')
    killed.kill('SIGKILL')
    await isGone
    expect(await readdir(home)).toEqual(['records.lock'])

    const ended = [one, two].map((child) => once(child, 'exit'))
    one.send(20)
    two.send(20)
    await Promise.all(ended)
    expect(await diskRecords(home).get('profiles', 'one')).toEqual({ one: 20, two: 20 })
    expect(await readdir(home)).toEqual(['profiles'])
  })

  it('let the next one change them where what was done alone fails', async () => {
    const did: string[] = []
    const changing = (who: string) => async () => {
      did.push(who)
      await after(5)
      did.push(who)
      if (who === 'two') throw new Error('the disk is full')
      return who
    }
    const [one, two, three] = await Promise.allSettled(
      ['one', 'two', 'three'].map(async (who) => diskRecords(home).alone?.(changing(who))),
    )
    expect(one).toEqual({ status: 'fulfilled', value: 'one' })
    expect(two).toMatchObject({ status: 'rejected', reason: new Error('the disk is full') })
    expect(three).toEqual({ status: 'fulfilled', value: 'three' })
    expect([0, 2, 4].map((at) => did[at] === did[at + 1])).toEqual([true, true, true])
    expect(await readdir(home)).toEqual([])
  })

  it('are not mixed up when a file is given the name of another', async () => {
    const records = diskRecords(home)
    await records.keep('profiles', 'a', { number: 1 })
    const from = await only('profiles')
    await records.keep('profiles', 'b', { number: 2 })
    const files = (await readdir(join(home, 'profiles'))).map((name) =>
      join(home, 'profiles', name),
    )
    const to = files.find((file) => file !== from) ?? ''
    await rename(from, to)
    expect(await records.all('profiles')).toEqual([])
    await expect(records.get('profiles', 'b')).rejects.toThrow('cannot be understood')
  })
})
