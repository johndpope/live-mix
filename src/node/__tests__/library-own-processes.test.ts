// Two programs that make instruments of one name at once, each a process of its
// own: no version is written twice, and one that is ended in the middle leaves
// whole files and keeps nobody from going on.

import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

import { inline } from '../../headless/jobs'
import { DiskLibrary } from '../library/disk-library'
import { idsOf, notesOf, wavOf } from './library-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

/** How many regions there are in each file. It ends with this comment. */
const REGIONS = 40
const END = '// the end'

/** A program that keeps so many versions of one name, says the number of each, and then goes. */
const PROGRAM = `
import { DiskLibrary } from './disk-library'
import { inline } from '../../headless/jobs'

const [home, by, count, sound] = process.argv.slice(2)
const library = await DiskLibrary.open({ home, workers: inline, ffmpeg: null })
const region = (key) => '<region> sample=' + sound + ' key=' + key + ' // Pluck'
const all = Array.from({ length: ${REGIONS} }, (_, i) => region(30 + i))
process.send('ready')
await new Promise((go) => process.once('message', go))
for (let i = 1; i <= Number(count); i += 1) {
  const text = (called) => ['// ' + by + ' ' + i + ' as ' + called, ...all, '${END}', ''].join('\\n')
  const { version } = await library.instruments.keep('plucks', text)
  process.send({ said: by + ' ' + i, version })
}
await library.close()
process.disconnect()
`

let base: string
const home = () => join(base, 'home')

beforeAll(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-own-two-')))
  await build({
    stdin: {
      contents: PROGRAM,
      loader: 'ts',
      resolveDir: fileURLToPath(new URL('../library', import.meta.url)),
    },
    outfile: join(base, 'program.mjs'),
    ...{ bundle: true, format: 'esm', platform: 'node', target: 'es2022' },
  })
  await mkdir(join(base, 'Samples'))
  await writeFile(join(base, 'Samples/Pluck.wav'), wavOf(notesOf()[0]))
  const library = await DiskLibrary.open({ home: home(), workers: inline, ffmpeg: null })
  await library.add(join(base, 'Samples'))
  await library.close()
})

afterAll(() => rm(base, { recursive: true }))

/** Starts a program, and answers with it once it has the library open. */
async function starting(by: string, count: number) {
  const program = fork(join(base, 'program.mjs'), [home(), by, String(count), idsOf()[0]])
  await once(program, 'message')
  return program
}

/** What each version is, by its number. Each has to be whole. */
async function versions(): Promise<Map<number, string>> {
  const folder = join(home(), 'instruments')
  const names = (await readdir(folder)).filter((name) => name.endsWith('.sfz'))
  return new Map(
    await Promise.all(
      names.map(async (name) => {
        const text = await readFile(join(folder, name), 'utf8')
        const number = Number(/^plucks@(\d+)\.sfz$/.exec(name)?.[1])
        expect(text.split('\n').filter((line) => line.startsWith('<region>'))).toHaveLength(REGIONS)
        expect(text.endsWith(`${END}\n`)).toBe(true)
        const [, said, as] = /^\/\/ (.*) as plucks@(\d+)$/m.exec(text) ?? []
        expect(Number(as)).toBe(number)
        return [number, said] as const
      }),
    ),
  )
}

it('two that write at once never write the same version', async () => {
  const programs = [await starting('one', 12), await starting('two', 12)]
  const told = new Map<number, string>()
  const ends = programs.map((program) => {
    program.on('message', ({ version, said }: { version: number; said: string }) => {
      expect(told.has(version)).toBe(false)
      told.set(version, said)
    })
    return once(program, 'exit')
  })
  for (const program of programs) program.send('go')
  await Promise.all(ends)
  expect([...told.keys()].sort((a, b) => a - b)).toEqual(
    Array.from({ length: 24 }, (_, i) => i + 1),
  )
  expect(await versions()).toEqual(told)
})

it('one that is ended in the middle leaves whole files, and another goes on', async () => {
  const before = (await versions()).size
  const program = await starting('three', 1000)
  let count = 0
  const some = new Promise<void>((enough) => {
    program.on('message', () => {
      count += 1
      if (count === 5) enough()
    })
  })
  program.send('go')
  await some
  const ended = once(program, 'exit')
  // With no word before it, as when the power goes.
  program.kill('SIGKILL')
  await ended
  const left = await versions()
  expect(left.size).toBeGreaterThanOrEqual(before + 5)

  const library = await DiskLibrary.open({ home: home(), workers: inline, ffmpeg: null })
  const text = `<region> sample=${idsOf()[0]} key=60 // Pluck\n`
  const { version } = await library.instruments.keep('plucks', () => text)
  expect(version).toBe(left.size + 1)
  expect(library.instruments.named('plucks')).toMatchObject({ version, entry: { zones: [{}] } })
  await library.close()
  // And nothing but the versions is left there.
  const names = await readdir(join(home(), 'instruments'))
  expect(names.filter((name) => !name.endsWith('.sfz'))).toEqual([])
})
