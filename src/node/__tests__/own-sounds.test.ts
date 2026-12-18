// The tools by which a person's own sounds get into their library and get
// their right names, over a library on a disk: that a folder is found however
// it is written and only read, what comes of a link, and that what was said of
// a sound is still so when the program is started again. The words and the
// rules are held in the tests of each tool. The network is one of the test's
// own.

import { EventEmitter } from 'node:events'
import { mkdir, mkdtemp, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { type ClientRequest, type IncomingMessage, type RequestOptions } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { hostOf } from '../../headless/__tests__/tools-support'
import { inline, type Workers } from '../../headless/jobs'
import { addSounds } from '../../headless/tools/add-sounds'
import { fetchSounds } from '../../headless/tools/fetch-sounds'
import { type ToolHost } from '../../headless/tools/host'
import { labelSound } from '../../headless/tools/label-sound'
import { Making } from '../../headless/tools/making'
import { callTool, type ToolAnswer } from '../../headless/tools/tool'
import { hertz, laid, RATE, thump, tick, tone } from '../../library/__tests__/fixtures/made-audio'
import { soundId } from '../../library/entry'
import { type NodeHost, nodeHost } from '../host'
import { DiskLibrary } from '../library/disk-library'
import { wavOf } from './library-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

/** What each address answers. */
const answers = new Map<string, Uint8Array>()

vi.mock('node:dns/promises', () => ({
  lookup: () => Promise.resolve([{ address: '93.184.216.34', family: 4 }]),
}))

vi.mock('node:https', () => ({
  request: ({ host, path }: RequestOptions, answered: (answer: IncomingMessage) => void) => {
    const body = answers.get(`https://${host}${path}`)
    const end = (): void => {
      const stream = Readable.from(body ? [body] : [])
      const answer = Object.assign(stream, { statusCode: body ? 200 : 403, headers: {} })
      queueMicrotask(() => answered(answer as unknown as IncomingMessage))
    }
    return Object.assign(new EventEmitter(), { end, destroy() {} }) as unknown as ClientRequest
  },
}))

/** A link is a key to its file, and these parts of it are what makes it one. */
const LINK = 'https://files.example/9f3c7a/sound?signature=b71d04'
const SECRETS = /9f3c7a|b71d04|files\.example\//

// --- A computer of the test's own -----------------------------------------------------------------

/** Two seconds with a hit on each of four beats, at 120 BPM. */
const BREAK = laid(
  2,
  [0, 0.5, 1, 1.5].map((sec, beat) => [sec, beat % 2 ? tick(0.2) : thump(120, 45, 0.3)] as const),
)
const KICK = thump(120, 45, 0.2)
const BELL = tone(0.4, hertz(72))
const idOf = (samples: Float32Array): string => soundId([samples], RATE)

/** All that a test has on disk. It is the home folder too. */
let base: string
let samples: string
const libraries: DiskLibrary[] = []

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-own-')))
  samples = join(base, 'Sunday Pack')
  vi.stubEnv('HOME', base)
})

afterEach(async () => {
  await Promise.all(libraries.splice(0).map((library) => library.close()))
  await rm(base, { recursive: true })
  answers.clear()
  vi.unstubAllEnvs()
})

/** A host with the library that lies in the folder of the test, opened as a program does that is started. */
async function started(over: Partial<ToolHost> = {}, workers: Workers = inline): Promise<ToolHost> {
  const library = await DiskLibrary.open({ home: join(base, 'home'), workers, ffmpeg: null })
  libraries.push(library)
  return hostOf({ library, ...over })
}

/** Puts a file into the pack, with the folders it is in. */
async function put(path: string, content: Uint8Array | string): Promise<void> {
  await mkdir(dirname(join(samples, path)), { recursive: true })
  await writeFile(join(samples, path), content)
}

/** All that is in a folder, with its size and every time it was changed. */
async function everything(folder: string): Promise<readonly unknown[]> {
  const names = await readdir(folder, { recursive: true })
  return Promise.all(
    ['', ...names.sort()].map(async (name) => {
      const { size, mtimeMs, ctimeMs, ino, mode } = await stat(join(folder, name))
      return { name, size, mtimeMs, ctimeMs, ino, mode }
    }),
  )
}

/** The text of an answer to what was done, or of one to what was refused. */
function textOf({ text, failed = false }: ToolAnswer, isRefused = false): string {
  expect(failed, text).toBe(isRefused)
  return text
}

// --- A folder -------------------------------------------------------------------------------------

describe('a folder of a disk', () => {
  beforeEach(async () => {
    await put('Loops/Crumb Break 120bpm.wav', wavOf(BREAK))
    await put('Hits/Crumb Kick.wav', wavOf(KICK))
  })

  it('is read with all that lies in it, and nothing there is another afterwards', async () => {
    await put('Songs/Parsnip.mp3', Uint8Array.from([0xff, 0xfb, 0x90, 0x64, ...new Uint8Array(99)]))
    await put('Hits/Broken.wav', 'No sound, whatever its name says.')
    await put('cover.txt', 'What else lies there.')
    const before = await everything(samples)
    const host = await started()
    const text = textOf(await callTool(addSounds, { folder: samples }, host))
    expect(text).toContain(`"${samples}" is in the library, with 2 sounds, 1 loop among them`)
    expect(text).toMatch(/- 1 file, "Songs\/Parsnip\.mp3"\. .*ffmpeg/)
    expect(text).toContain('"Hits/Broken.wav"')
    expect(text).toContain('"cover.txt"')
    expect(await everything(samples)).toEqual(before)
    // Looked through again it has the same to say of what nobody can play.
    const again = textOf(await callTool(addSounds, { folder: samples }, host))
    expect(again).toContain('Nothing in it is new')
    expect(again).toContain('"Hits/Broken.wav"')
  })

  it('is not said to be new to the library where a folder inside it was there before', async () => {
    const host = await started()
    textOf(await callTool(addSounds, { folder: join(samples, 'Loops') }, host))
    // It is another folder to the library, and still the loop in it is no news.
    const text = textOf(await callTool(addSounds, { folder: samples }, host))
    expect(text).toContain('1 file is new or was changed, and was read now. 1 was known already.')
  })

  it.each<[string, () => string]>([
    ['a slash behind it', () => `${samples}/`],
    ['quotes round it', () => `"${samples}"`],
    ['the home folder before it', () => '~/Sunday Pack'],
    ['all of that', () => " '~/Sunday Pack/' "],
    ['a way round to it', () => `${samples}/../Sunday Pack`],
  ])('is found with %s', async (_, written) => {
    const host = await started()
    const text = textOf(await callTool(addSounds, { folder: written() }, host))
    expect(text).toContain(`"${samples}" is in the library, with 2 sounds`)
    const out = textOf(await callTool(addSounds, { folder: written(), forget: true }, host))
    expect(out).toContain(`"${samples}" is out of the library`)
  })

  it.each<[string, () => string, readonly string[]]>([
    ['is not there', () => `${samples} 2`, ['There is no folder at', '/home/me/Loops']],
    ['is a file', () => `${samples}/Hits/Crumb Kick.wav`, ['is a file', 'the folder it lies in']],
    ['is written from nowhere', () => 'Sunday Pack', ['There is no folder at', 'no whole path']],
  ])('is told with what would be right where it %s', async (_, written, said) => {
    const known = [{ name: 'The loops of another program', path: '/home/me/Loops' }]
    const host = await started({ knownFolders: () => known })
    const text = textOf(await callTool(addSounds, { folder: written() }, host), true)
    for (const each of said) expect(text).toContain(each)
    expect(host.library?.folders()).toEqual([])
  })

  it('is out of the library as soon as that is asked, also while it is read', async () => {
    const { begun, workers } = holding()
    const host = await started({ making: new Making(5) }, workers)
    const first = textOf(await callTool(addSounds, { folder: samples }, host))
    expect(first).toContain('It goes on by itself')
    await begun
    expect(host.library?.folders()).toMatchObject([{ path: samples, scanning: true }])
    const out = textOf(await callTool(addSounds, { folder: '~/Sunday Pack/', forget: true }, host))
    expect(out).toContain(`"${samples}" is out of the library, and its reading was stopped`)
    expect(host.library?.folders()).toEqual([])
    expect(await readdir(samples)).toHaveLength(2)
    // Nothing is left of it that would keep it from being read by the next one who asks.
    const text = textOf(await callTool(addSounds, { folder: samples }, await started()))
    expect(text).toContain('with 2 sounds')
  })
})

/** Workers that do nothing until what they were asked for is called off. */
function holding(): { readonly begun: Promise<void>; readonly workers: Workers } {
  let begin: () => void
  const begun = new Promise<void>((resolve) => (begin = resolve))
  const run = ((_name, _input, { signal } = {}) =>
    new Promise((_, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason as Error))
      begin()
    })) as Workers['run']
  return { begun, workers: { width: 1, run } }
}

// --- A link ---------------------------------------------------------------------------------------

describe('a link', () => {
  /** Where the script of the threads is, which read what was fetched. */
  let dist: string
  const hosts: NodeHost[] = []

  beforeAll(async () => {
    dist = await mkdtemp(join(tmpdir(), 'live-mix-own-dist-'))
    await build({
      entryPoints: [fileURLToPath(new URL('../pool-worker.ts', import.meta.url))],
      outfile: join(dist, 'pool-worker.mjs'),
      ...{ bundle: true, format: 'esm', platform: 'node', target: 'es2022' },
    })
  })

  afterEach(() => Promise.all(hosts.splice(0).map((host) => host.close())))
  afterAll(() => rm(dist, { recursive: true }))

  /** A host that fetches as one on a computer does. */
  async function fetching(): Promise<ToolHost> {
    const host = await nodeHost({
      ...{ out: join(base, 'made'), ffmpeg: null },
      pool: { threads: 1, script: pathToFileURL(join(dist, 'pool-worker.mjs')) },
    })
    hosts.push(host)
    return started({ fetchSounds: host.fetchSounds })
  }

  /** What a call answers, and all that was said on the way. Nothing of it has the link in it. */
  async function told(args: JsonObject, host: ToolHost, isRefused = false): Promise<string> {
    const said: string[] = []
    const run = { onProgress: (_: number, words: string) => void said.push(words) }
    const answer = await callTool(fetchSounds, { link: LINK, ...args }, host, run)
    expect([...said, JSON.stringify(answer)].join('\n')).not.toMatch(SECRETS)
    return textOf(answer, isRefused)
  }

  it('to one sound gives what a piece plays it by, and its credit goes with it', async () => {
    answers.set(LINK, wavOf(BELL))
    const host = await fetching()
    const credit = 'Puddle Bell by its makers, CC BY 4.0'
    const text = await told({ name: 'Puddle Bell', credit }, host)
    expect(text).toContain(`${idOf(BELL)} "Puddle Bell": `)
    expect(text).toContain(`{"sound":"${idOf(BELL)}"}`)
    expect(text).toContain(`"${credit}"`)
    expect(host.library?.credit(idOf(BELL))).toBe(credit)
    const [file] = /"\/[^"]*\.wav"/.exec(text) ?? []
    expect((await stat(JSON.parse(file ?? '""') as string)).size).toBe(wavOf(BELL).length)
  })

  it('to an archive gives a library, and is asked for as one', async () => {
    const files = { 'Choir/Low.wav': wavOf(BELL), 'Choir/High.wav': wavOf(KICK) }
    answers.set(LINK, archiveOf({ ...files, '../Outside.wav': wavOf(BREAK) }))
    const host = await fetching()
    const order = { name: 'Kettle Choir' }
    expect(await told(order, host, true)).toContain('"library": true')
    const text = await told({ ...order, library: true }, host)
    expect(text).toMatch(/Kettle Choir" is in the library, with 2 sounds/)
    expect(text).toMatch(/Left out of the archive, 1 in all:\n- .*Outside\.wav/)
    expect(host.library?.get(idOf(BELL))?.name).toBe('Low')
    // Nobody has it twice, and whoever asks again is told where it is.
    const again = await told({ ...order, library: true }, host, true)
    expect(again).toMatch(/There is a folder of that name already, .* It is in the library\./)
  })

  it('that does not work is told without it, and with what would work', async () => {
    const text = await told({ name: 'Puddle Bell' }, await fetching(), true)
    expect(text).toContain('files.example')
    expect(text).toContain('Nothing was added to the library')
    expect(text).toContain('add_sounds')
  })
})

/** A tar archive with these files, in gzip. */
function archiveOf(files: Readonly<Record<string, Uint8Array>>): Uint8Array {
  const octal = (value: number, width: number) => `${value.toString(8).padStart(width, '0')}\0`
  const blocks = Object.entries(files).flatMap(([name, content]) => {
    const header = Buffer.alloc(512)
    header.write(name)
    header.write(octal(0o644, 7) + octal(0, 7) + octal(0, 7), 100)
    header.write(`${octal(content.length, 11)}${octal(0, 11)}${' '.repeat(8)}0`, 124)
    header.write('ustar\x0000', 257)
    const sum = header.reduce((all, byte) => all + byte, 0)
    header.write(`${octal(sum, 6)} `, 148)
    const body = Buffer.alloc(Math.ceil(content.length / 512) * 512)
    body.set(content)
    return [header, body]
  })
  return new Uint8Array(gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)])))
}

// --- What is said of a sound ----------------------------------------------------------------------

describe('what is said of a sound', () => {
  it('is so from then on, for every program, and the word of the person stands', async () => {
    await put('Loops/Crumb Break 92bpm.wav', wavOf(BREAK))
    const host = await started()
    textOf(await callTool(addSounds, { folder: samples }, host))
    const before = await everything(samples)
    const label = (args: JsonObject, at: ToolHost): Promise<ToolAnswer> =>
      callTool(labelSound, { sound: 'Crumb Break 92bpm', ...args }, at)
    const text = textOf(await label({ tempo: 120, name: 'Crumb Break', person: true }, host))
    expect(text).toContain('- tempo: 120 BPM (before: ')
    expect(text).toContain('it holds 4 beats at 120 BPM and is played as it is')
    expect(await everything(samples)).toEqual(before)

    const later = await started()
    expect(later.library?.get(idOf(BREAK))).toMatchObject({
      ...{ name: 'Crumb Break', tempo: { value: 120, from: 'person' }, beats: { value: 4 } },
    })
    const refused = textOf(await label({ sound: 'Crumb Break', tempo: 92 }, later), true)
    expect(refused).toContain('The person has said that its tempo is 120 BPM')
    // Taken out and added again, it is what they said it is.
    textOf(await callTool(addSounds, { folder: samples, forget: true }, later))
    expect(later.library?.get(idOf(BREAK))).toBeUndefined()
    textOf(await callTool(addSounds, { folder: samples }, later))
    expect(later.library?.get(idOf(BREAK))?.name).toBe('Crumb Break')
  })
})
