// What the tools stand on at a computer: what is started and made, and when, a
// person's files and their library as a tool comes to them, what is fetched and
// where it goes, and that all of it ends with the host. The threads run a script
// that is bundled here. The network is one of the test's own, and no test comes
// to the library or the home folder of whoever runs it.

import { EventEmitter } from 'node:events'
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  truncate,
  utimes,
  writeFile,
} from 'node:fs/promises'
import { type ClientRequest, type IncomingMessage, type RequestOptions } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { PassThrough, Readable } from 'node:stream'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest'

import { type JsonObject } from '../../core/json'
import { encodeWav, type PlanarAudio } from '../../core/render/encode'
import { readAsset, setAssetReader } from '../../dsp/assets'
import { answerOf, say, searched, trialOf } from '../../headless/__tests__/rejections-support'
import { findSoundsTool } from '../../headless/tools/find-sounds'
import { soundFinder } from '../../headless/tools/finder'
import { keepVerdict } from '../../headless/tools/keep-verdict'
import { labelSound } from '../../headless/tools/label-sound'
import { makeMusic } from '../../headless/tools/make-music'
import { makeSound } from '../../headless/tools/make-sound'
import { type Order } from '../../headless/tools/making'
import { callTool, type HeadlessTool, type ToolAnswer } from '../../headless/tools/tool'
import { flacFile } from '../../library/__tests__/fixtures/flac-writer'
import { harmonics, hertz, tone } from '../../library/__tests__/fixtures/made-audio'
import { type LibraryIndex, soundId } from '../../library/entry'
import { HEARING_VERSION } from '../../library/hear/index'
import { version } from '../../../package.json'
import { readFromDisk } from '../files'
import { type NodeHost, nodeHost, type NodeHostOptions } from '../host'
import { knownFolders } from '../library/places'
import { type Pool } from '../pool'

vi.mock('../library/places', { spy: true })
vi.mock('node:fs/promises', { spy: true })
// A piece that is checked has its keys struck and heard, which a computer that is busy takes its time for.
vi.setConfig({ testTimeout: 30_000 })

// --- A network of the test's own ------------------------------------------------------------------

interface Answer {
  readonly status?: number
  readonly headers?: Record<string, string>
  readonly body?: Iterable<Uint8Array> | Readable
}

/** What each address answers. */
const answers = new Map<string, Answer>()

vi.mock('node:dns/promises', () => ({
  lookup: () => Promise.resolve([{ address: '93.184.216.34', family: 4 }]),
}))

vi.mock('node:https', () => ({
  request: ({ host, path }: RequestOptions, answered: (answer: IncomingMessage) => void) => {
    const { status = 404, headers = {}, body = [] } = answers.get(`https://${host}${path}`) ?? {}
    const end = () => {
      const stream = body instanceof Readable ? body : Readable.from(body)
      const answer = Object.assign(stream, { statusCode: status, headers })
      queueMicrotask(() => answered(answer as unknown as IncomingMessage))
    }
    const asking = Object.assign(new EventEmitter(), { end, destroy() {} })
    return asking as unknown as ClientRequest
  },
}))

/** A link is a key to its file, and these parts of this one are what makes it one. */
const LINK = 'https://files.example/9f3c7a/sound?signature=b71d04'
const SECRETS = /9f3c7a|b71d04/

/** A tar archive with a file for each name, in gzip. */
function archiveOf(files: Record<string, string>): Uint8Array {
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
    body.write(content)
    return [header, body]
  })
  return gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]))
}

// --- A computer of the test's own -----------------------------------------------------------------

/** A note of a third of a second, as it is written in 32 bit floats. */
const NOTE: PlanarAudio = { channels: [tone(1 / 3, hertz(60), harmonics(1, 3))], sampleRate: 44100 }
const ID = soundId(NOTE.channels, NOTE.sampleRate)
const NOTE_FILE = new Uint8Array(encodeWav(NOTE, { bitDepth: 32 }))
/** Another one, for what must not be taken for the first. */
const OTHER: PlanarAudio = { ...NOTE, channels: [tone(0.2, hertz(67), harmonics(1, 2))] }
const OTHER_FILE = new Uint8Array(encodeWav(OTHER, { bitDepth: 32 }))
/** An MP3 file that nobody here can unpack. */
const PACKED_FILE = Uint8Array.from([0xff, 0xfb, 0x90, 0x64, ...new Uint8Array(600)])

const src = (path: string): string => fileURLToPath(new URL(`../../${path}`, import.meta.url))

const encoded = (audio: PlanarAudio): Uint8Array =>
  new Uint8Array(encodeWav(audio, { bitDepth: 32 }))

/** Where the script of the threads is. */
let dist: string
/** All that a test has on disk. */
let base: string
const opened: NodeHost[] = []

beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), 'live-mix-host-dist-'))
  // A piece that is checked has its keys struck, by the devices that lie where a script looks for them.
  await symlink(src('dsp/wasm'), join(dist, 'wasm'))
  await build({
    entryPoints: [src('node/pool-worker.ts')],
    outfile: join(dist, 'node/pool-worker.mjs'),
    ...{ bundle: true, format: 'esm', platform: 'node', target: 'es2022' },
  })
})

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-host-')))
  // A host that forgets where its library is comes to none but these.
  vi.stubEnv('HOME', base)
  vi.stubEnv('LIVE_MIX_HOME', join(base, 'the usual home'))
})

afterEach(async () => {
  await Promise.all(opened.splice(0).map((host) => host.close()))
  await rm(base, { recursive: true })
  answers.clear()
  vi.unstubAllEnvs()
})

afterAll(async () => {
  setAssetReader(undefined)
  await rm(dist, { recursive: true })
})

async function hostIn(over: Partial<NodeHostOptions> = {}): Promise<Required<NodeHost>> {
  const host = await nodeHost({
    ...{ out: join(base, 'made'), home: join(base, 'home'), cwd: base, ffmpeg: null },
    pool: { threads: 2, script: pathToFileURL(join(dist, 'node/pool-worker.mjs')) },
    ...over,
  })
  opened.push(host)
  return host as Required<NodeHost>
}

/** Puts a file in the folder of the test, with the folders it is in. */
async function put(path: string, content: Uint8Array | string = NOTE_FILE): Promise<string> {
  const whole = join(base, path)
  await mkdir(join(whole, '..'), { recursive: true })
  await writeFile(whole, content)
  return whole
}

/** The sentence that a promise is rejected with. */
const saidBy = (failing: Promise<unknown>): Promise<string> =>
  failing.then(
    () => 'It was not rejected.',
    (error: Error) => error.message,
  )

const threadsOf = ({ workers }: NodeHost): number => (workers as Pool).size

/** What is said of a piece of one note that is only checked. */
function checked(sound: string, host: NodeHost): Promise<ToolAnswer> {
  const sections = { A: { bars: 1, play: { one: 'C4:4' } } }
  const piece = { title: 'One', tempo: 120, parts: { one: { sound } }, sections, form: 'A' }
  return callTool(makeMusic, { piece, check: true }, host)
}

/** Something that is done on the disk, whatever it takes. */
type Step = (...paths: unknown[]) => Promise<unknown>

/** Something whose making never ends by itself. `begun` gives the signal that the making was handed. */
function endless(): { order: Order<unknown>; begun: Promise<AbortSignal> } {
  let begin: (signal: AbortSignal) => void
  const begun = new Promise<AbortSignal>((resolve) => (begin = resolve))
  const make: Order<unknown>['make'] = ({ signal }) => {
    begin(signal)
    return new Promise(() => undefined)
  }
  return { order: { name: 'long', content: '', make }, begun }
}

// --- The host -------------------------------------------------------------------------------------

it('starts no thread, makes no folder and opens nothing for a call that only looks', async () => {
  const host = await hostIn()
  const { library } = host
  await library.refresh()
  expect([library.folders(), library.roots?.()]).toEqual([[], []])
  expect([library.get(ID), library.credit(ID)]).toEqual([undefined, undefined])
  expect(await library.search({ text: 'a warm kick' })).toEqual({
    hits: [],
    unused: expect.arrayContaining(['kick']),
    asked: { thing: 'kick', words: ['warm'] },
    lacks: { thing: 'kick', words: [] },
  })
  expect(await host.works.open('harbour')).toHaveProperty('wrong')
  await saidBy(host.openFile('nowhere.wav'))
  host.knownFolders()
  expect([threadsOf(host), host.held.bytes]).toEqual([0, 0])
  await host.close()
  expect(await readdir(base)).toEqual([])
})

it('has the files of the package read from disk, unless somebody has them read in another way', async () => {
  const file = pathToFileURL(await put('device.wasm', 'a device')).href
  const read = async () => new TextDecoder().decode(await readAsset(file))
  expect(await read()).toBe('a device')
  setAssetReader(() => Promise.resolve(new TextEncoder().encode('another')))
  onTestFinished(() => setAssetReader(readFromDisk))
  await hostIn()
  expect(await read()).toBe('another')
})

it('keeps what is made in the folder it is given, with the version of the package', async () => {
  const { works, liveMix } = await hostIn()
  expect(liveMix).toBe(version)
  await works.draft({ kind: 'piece', title: 'Harbour', document: {} })
  const made = await readdir(join(base, 'made'), { recursive: true })
  const draft = made.find((name) => name.endsWith('.json')) ?? ''
  expect(await readFile(join(base, 'made', draft), 'utf8')).toContain(`"liveMix": "${version}"`)
})

it('answers a call after the wait that it is given, and the work goes on', async () => {
  const { making } = await hostIn({ waitMs: 5 })
  const { order } = endless()
  expect(await making.order(order)).toHaveProperty('howFar')
  expect(making.has(order.name)).toBe(true)
})

it('ends what is being made when the only call for it is ended', async () => {
  const { making } = await hostIn()
  const { order, begun } = endless()
  const ending = new AbortController()
  const called = saidBy(making.order(order, { signal: ending.signal }))
  const signal = await begun
  ending.abort(new Error('never mind'))
  expect(await called).toBe('never mind')
  expect(signal.aborted).toBe(true)
})

it('names the folders of other programs that are there', async () => {
  const there = { name: 'Loops', path: '/sounds/loops', there: true }
  vi.mocked(knownFolders).mockReturnValueOnce([
    there,
    { name: 'Packs', path: '/packs', there: false },
  ])
  expect((await hostIn()).knownFolders()).toEqual([there])
})

it('starts no other program for anybody when it is told to start none', async () => {
  await put('sounds/packed.mp3', PACKED_FILE)
  answers.set(LINK, { status: 200, body: [PACKED_FILE] })
  const { library, fetchSounds } = await hostIn({ ffmpeg: null })
  const { passed } = await library.add(join(base, 'sounds'))
  expect(passed).toMatchObject([{ why: 'ffmpeg', count: 1 }])
  const said = await saidBy(fetchSounds({ link: LINK, name: 'Rain', library: false }))
  expect(said).toContain('is an MP3 file, and ffmpeg, which reads those, is not on this computer')
})

// --- The library ----------------------------------------------------------------------------------

describe('the library', () => {
  it('is begun when a folder is named to it, and every other host finds what is in it', async () => {
    await put('sounds/Quellbrunn.wav')
    // Both are in one folder, however it is written.
    const [one, other] = [await hostIn(), await hostIn({ home: '~/home' })]
    expect(await soundFinder(other).find(ID)).toHaveProperty('wrong')
    expect(await readdir(base)).toEqual(['sounds'])
    const folder = join(base, 'sounds')
    const onProgress = vi.fn()
    expect(await one.library.add(folder, { onProgress })).toMatchObject({ sounds: 1, read: 1 })
    expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({ folder, done: 1 }))
    // A call is one look at the library, and the next one is another.
    expect(await soundFinder(other).find(ID)).toMatchObject({
      sound: { id: ID, name: 'Quellbrunn' },
    })
    expect(other.library.folders()).toMatchObject([{ path: folder, sounds: 1 }])
    expect(other.library.roots?.()).toMatchObject([{ path: folder, name: 'sounds' }])
    expect(await other.library.audio(ID)).toEqual(NOTE)
    expect(await other.library.missing(ID)).toBeNull()
    expect(await other.library.missing('lib:elsewhere')).not.toBeNull()
    await other.library.correct(ID, { by: 'person', name: 'Well' })
    await one.library.refresh()
    expect(one.library.get(ID)?.name).toBe('Well')
    await one.library.forget(folder)
    await other.library.refresh()
    expect(other.library.folders()).toEqual([])
  })

  it('knows what the person said can be used, which no model turns down with what plays it', async () => {
    for (const [note, pitch] of Object.entries({ C3: 48, E3: 52, G3: 55 })) {
      const channels = [tone(1 / 3, hertz(pitch), harmonics(1, 3))]
      await put(`sounds/Piano ${note}.wav`, encoded({ ...NOTE, channels }))
    }
    const one = await hostIn()
    await one.library.add(join(base, 'sounds'))
    await say(one, { reject: ['Piano C3'], said: 'it squeaks' })
    await say(one, { allow: ['Piano C3'] })
    // A server is started anew each time, and has nothing but what is kept.
    const other = await hostIn()
    const piano = { text: 'piano', from: 'library' }
    const { own } = await searched(other, { ...piano, kind: 'instrument' })
    await answerOf(labelSound, { sound: own[0], rejected: 'it is thin' }, other)
    const left = await searched(other, piano)
    expect(left.own.map((id) => other.library.get(id)?.name)).toEqual(['Piano C3'])
  })

  it('offers no instrument that is cut out of a recording which was rejected', async () => {
    await put('sounds/Quellbrunn.wav')
    const regions = [0, 5000].map(
      (from, i) => `<region> sample=Quellbrunn.wav key=${60 + i} offset=${from} end=${from + 3999}`,
    )
    await put('sounds/Cut.sfz', regions.join('\n'))
    const one = await hostIn()
    await one.library.add(join(base, 'sounds'))
    const offered = async (host: Required<NodeHost>) =>
      (await searched(host, { from: 'library' })).own.map((id) => host.library.get(id)?.name).sort()
    expect(await offered(one)).toEqual(['Cut', 'Quellbrunn'])
    await say(one, { reject: [ID], said: 'it hums' })
    expect(await offered(await hostIn())).toEqual([])
    await say(one, { allow: [ID] })
    expect(await offered(await hostIn())).toEqual(['Cut', 'Quellbrunn'])
  })

  it('has what was turned down known to a program that has just started, whatever is asked first', async () => {
    await put('sounds/Quellbrunn.wav')
    const one = await hostIn()
    await one.library.add(join(base, 'sounds'))
    await one.works.keep(trialOf([[ID, 'Quellbrunn']]), [NOTE])
    /** What a program answers that was asked nothing before. */
    const first = async (tool: HeadlessTool, args: JsonObject): Promise<string> =>
      answerOf(tool, args, await hostIn())
    const parts = { keys: { sound: 'felt-piano', role: 'chords' } }
    const sections = { A: { bars: 1, play: { keys: 'C4:4' } } }
    const piece = { title: 'One', tempo: 120, parts, sections, form: 'A' }
    const sound = { title: 'Drip', layers: { it: { kind: 'recorded', sound: ID } } }
    const liked = () => first(keepVerdict, { of: 'trial-of-keys@1', liked: ['1'] })
    const played = () => first(makeMusic, { piece, check: true })
    const layered = () => first(makeSound, { sound, check: true })

    const plays = `A part plays it with {"sound":"${ID}"}.`
    const before = '- "Quellbrunn", as chords, in trial-of-keys@1'
    expect(await liked()).toContain(plays)
    expect(await played()).toContain(before)
    expect(await layered()).not.toContain('was rejected')
    await one.library.correct(ID, { by: 'person', rejected: 'it hums' })
    const said = await liked()
    expect(said).toContain('It was rejected ("it hums"), and is still left out.')
    expect(said).not.toContain(plays)
    expect(await played()).not.toContain(before)
    expect(await layered()).toContain(`${ID} "Quellbrunn" was rejected ("it hums")`)
  })

  it('tells what is not to be used, and what a person said can be', async () => {
    await put('sounds/Quellbrunn.wav')
    const { library } = await hostIn()
    const told = () => [library.rejected?.().length, library.allowed?.().length]
    expect(told()).toEqual([0, 0])
    await library.add(join(base, 'sounds'))
    await library.correct(ID, { by: 'person', rejected: 'it hums' })
    expect(told()).toEqual([1, 0])
    await library.correct(ID, { by: 'person', rejected: null })
    expect(told()).toEqual([0, 1])
  })

  it.each<[string, JsonObject]>([
    ['anywhere', {}],
    ['in that folder', { in: 'sounds' }],
  ])('is searched %s as soon as its first folder was named', async (_, where) => {
    await put('sounds/Quellbrunn.wav')
    const host = await hostIn()
    const added = host.library.add(join(base, 'sounds'))
    const { text } = await callTool(findSoundsTool, { text: 'quellbrunn', ...where }, host)
    await added
    expect(text).toContain(`- ${ID} "Quellbrunn"`)
  })

  it('has nothing in it any more once its own folder was deleted, also where it is open', async () => {
    await put('sounds/Quellbrunn.wav')
    const { library } = await hostIn()
    await library.add(join(base, 'sounds'))
    await rm(join(base, 'home'), { recursive: true })
    await library.refresh()
    expect([library.folders(), library.get(ID)]).toEqual([[], undefined])
  })

  it('stops nobody who can do without it when it cannot be opened', async () => {
    await put('home/library', 'A file, where the folder should be.')
    await put('Quellbrunn.wav')
    const host = await hostIn()
    const why = `The library keeps its files in "${join(base, 'home/library')}", and that cannot be made`
    expect(await saidBy(host.library.refresh())).toContain(why)
    expect(await saidBy(host.library.search({ text: 'kick' }))).toContain(why)
    for (const sound of ['felt-piano', './Quellbrunn.wav']) {
      expect((await checked(sound, host)).text).toContain('Nothing is wrong with it')
    }
    expect((await checked('Quellbrunn', host)).text).toContain(why)
    await rm(join(base, 'home/library'))
    await host.library.add((await put('sounds/Quellbrunn.wav')).replace(/\/[^/]+$/, ''))
    expect((await checked('Quellbrunn', host)).text).toContain('Nothing is wrong with it')
  })

  it('has it told once each time the program is started that an older version has read a folder', async () => {
    const [folder, second] = [join(base, 'sounds'), join(base, 'more')]
    await put('sounds/Quellbrunn.wav')
    await put('more/Steinklang.wav', OTHER_FILE)
    const { library } = await hostIn()
    for (const each of [folder, second]) await library.add(each)
    // They are as the version before this one has left them.
    const kept = join(base, 'home/library/index.json')
    const index = JSON.parse(await readFile(kept, 'utf8')) as LibraryIndex
    const sounds = index.sounds.map(({ heard, ...sound }) => {
      return { ...sound, heard: { ...heard, version: HEARING_VERSION - 1 } }
    })
    await writeFile(kept, JSON.stringify({ ...index, sounds }))
    const read = (paths: string) => `An older live-mix has read ${paths}, so what is said of`
    const found = async (host: NodeHost) =>
      (await callTool(findSoundsTool, { text: 'Quellbrunn' }, host)).text
    const played = async (host: NodeHost) => (await checked('Quellbrunn', host)).text
    const searching = await hostIn()
    expect(await found(searching)).toContain(read(`"${folder}" and "${second}"`))
    expect(await found(searching)).not.toContain('older')
    expect(await played(searching)).not.toContain('older')
    // A piece tells of a folder that it plays a sound out of, and of no other.
    const playing = await hostIn()
    expect(await played(playing)).toContain(read(`"${folder}"`))
    expect(await played(playing)).not.toContain('older')
    expect(await found(playing)).toContain(read(`"${second}"`))
    expect(await found(playing)).not.toContain('older')
  })

  it('takes a folder from the place that all else starts from', async () => {
    const { library } = await hostIn()
    await put('sounds/Quellbrunn.wav')
    expect(await library.add('sounds')).toMatchObject({ folder: join(base, 'sounds'), sounds: 1 })
    await library.forget('sounds')
    expect(library.folders()).toEqual([])
  })

  it('has an instrument whose file is named, and that is said with what it is played by', async () => {
    const { library, openFile } = await hostIn()
    await put('sounds/Harp/C4.wav')
    await put('sounds/Harp/Harp.sfz', '<region> sample=C4.wav key=60')
    const own = await put('home/instruments/reed@1.sfz', '<region> sample=C4.wav key=60')
    expect(await saidBy(openFile('sounds/Harp/Harp.sfz'))).toContain(
      'to add_sounds, and then play it',
    )
    await library.add('sounds')
    const [{ entry }] = (await library.search({ type: 'instrument' })).hits
    const itsFile =
      'is the file of an instrument, which is made of other files. The library has it: name'
    expect(await saidBy(openFile('sounds/Harp/Harp.sfz'))).toBe(
      `"${join(base, 'sounds/Harp/Harp.sfz')}" ${itsFile} ${entry.id} "Harp" in the place of its file.`,
    )
    expect(await saidBy(openFile(own))).toContain('is the file of an instrument')
  })

  it.each([
    ['its place leads through a file', () => put('home', 'A file, and no folder.')],
    [
      'it is a link to a disk that is not there',
      async () => {
        await mkdir(join(base, 'home'))
        await symlink('/no such disk/library', join(base, 'home/library'))
      },
    ],
  ])('is not taken for one with nothing in it when %s', async (_, make) => {
    await make()
    const { library } = await hostIn()
    expect(await saidBy(library.search({ text: 'kick' }))).toContain(
      `The library keeps its files in "${join(base, 'home/library')}", and that cannot be made`,
    )
  })
})

// --- A file ---------------------------------------------------------------------------------------

describe('a sound file', () => {
  it.each([
    ['its whole path', () => join(base, 'my "sounds"/Tür am Hof.wav')],
    ['a path from the folder the program was started in', () => 'my "sounds"/Tür am Hof.wav'],
    ['a path that goes up from there', () => './x/../my "sounds"/Tür am Hof.wav'],
    ['a path from the home folder', () => '~/my "sounds"/Tür am Hof.wav'],
    ['a link to it from elsewhere', () => 'elsewhere/link.wav'],
    ['a name in another case', () => 'my "sounds"/tür am hof.WAV'],
    ['a name with its accents written apart', () => 'my "sounds"/Tür am Hof.wav'.normalize('NFD')],
  ])('is read and heard by %s', async (_, place) => {
    const file = await put('my "sounds"/Tür am Hof.wav')
    await mkdir(join(base, 'elsewhere'))
    await symlink(file, join(base, 'elsewhere/link.wav'))
    const { openFile, hearFile } = await hostIn()
    expect(await openFile(place())).toEqual(NOTE)
    expect(await hearFile(place())).toMatchObject({
      id: ID,
      header: { sampleRate: 44100, channels: 1, frames: NOTE.channels[0].length },
    })
  })

  it('is looked for from the folder the program was started in, unless another is given', async () => {
    const { openFile } = await hostIn({ cwd: undefined })
    expect(await saidBy(openFile('nothing.wav'))).toContain(`"${resolve('nothing.wav')}"`)
  })

  it.each<[string, string, () => Promise<unknown>, RegExp]>([
    ['a folder', 'sounds', () => put('sounds/one.wav'), /\/sounds" is a folder\..*add_sounds/],
    [
      'the file of an instrument',
      'sounds/Harp.sfz',
      () => put('sounds/Harp.sfz', '<region> sample=C4.wav'),
      /\/Harp\.sfz" is the file of an instrument.*\/sounds".*add_sounds/,
    ],
    [
      'a link to one, which lies in another folder than the link',
      'harp.wav',
      async () => symlink(await put('sounds/Harp.sfz', 'sample=C4.wav'), join(base, 'harp.wav')),
      /\/harp\.wav" is the file of an instrument.*\/sounds".*add_sounds/,
    ],
    [
      'not there, by a path from where the program was started',
      'sounds/nothing.wav',
      () => put('sounds/one.wav'),
      /no file at ".*\/sounds\/nothing\.wav".*"sounds\/nothing\.wav".*whole path/,
    ],
    [
      'not there, by its whole path',
      '/nowhere/nothing.wav',
      () => put('nothing.wav'),
      /no file at "\/nowhere\/nothing\.wav"\. Look at how it is written/,
    ],
    [
      'not there, by a path from the home folder',
      '~/sounds/nothing.wav',
      () => put('nothing.wav'),
      /no file at ".*\/sounds\/nothing\.wav"\. Look at how it is written/,
    ],
    [
      'not there, with a name as that of an instrument',
      'sounds/Harp.sfz',
      () => put('sounds/one.wav'),
      /no file at ".*\/sounds\/Harp\.sfz"/,
    ],
    [
      'not there, and written as another system writes it',
      'C:\\Sounds\\nothing.wav',
      () => put('nothing.wav'),
      /no file at ".*\/C:\\Sounds\\nothing\.wav".*whole path/,
    ],
    [
      'a link to nothing',
      'gone.wav',
      () => symlink('/nothing/here.wav', join(base, 'gone.wav')),
      /\/gone\.wav" is a link/,
    ],
    [
      'a text',
      'words.wav',
      () => put('words.wav', 'Not a sound, whatever its name says.'),
      /\/words\.wav" cannot be used\. This file is not a WAV, AIFF, FLAC or CAF file(?!.* See that)/,
    ],
    [
      'one that another program has to unpack, and there is none',
      'packed.mp3',
      () => put('packed.mp3', PACKED_FILE),
      /ffmpeg reads ".*\/packed\.mp3".*WAV/,
    ],
    [
      'only in a cloud',
      'away.wav',
      async () => truncate(await put('away.wav', ''), 5000),
      /\/away\.wav" is only in a cloud/,
    ],
    [
      'eleven minutes long',
      'long.wav',
      () => {
        const audio = { channels: [new Float32Array(11 * 60 * 4000)], sampleRate: 4000 }
        return put('long.wav', new Uint8Array(encodeWav(audio, { bitDepth: 16 })))
      },
      /\/long\.wav" is longer than 10 minutes, .* measure_audio measures a stretch of it with "from" and "to"\.$/,
    ],
    [
      'larger than half a gigabyte',
      'large.wav',
      async () => truncate(await put('large.wav'), 500 * 2 ** 20 + 1),
      /\/large\.wav" is larger than 500 MB, .* measure_audio measures a stretch of it with "from" and "to"\.$/,
    ],
    [
      'packed for one program alone',
      'own.aif',
      () => {
        const format = '\0\x01\0\0\0\x01\0\x10\x40\x0e\xac\x44\0\0\0\0\0\0able\0\0'
        return put('own.aif', Buffer.from(`FORM\0\0\0\x24AIFCCOMM\0\0\0\x18${format}`, 'latin1'))
      },
      /\/own\.aif" is packed in a way that only.*WAV/,
    ],
  ])('is refused in a sentence when it is %s', async (_, place, make, said) => {
    await make()
    const { openFile, hearFile } = await hostIn()
    for (const open of [openFile, hearFile]) {
      const why = await saidBy(open(place))
      expect(why).toMatch(said)
      expect(why).toMatch(/^[A-Z"].*\.$/)
    }
  })

  it('is read for a stretch of it and no more, so it can be longer than a sound can be', async () => {
    const sampleRate = 4000
    const second = Float32Array.from({ length: sampleRate }, (_, i) => i / sampleRate)
    const channel = new Float32Array(660 * sampleRate)
    channel.set(second, 655 * sampleRate)
    await put('long.wav', encoded({ channels: [channel], sampleRate }))
    await put('short.wav', encoded({ channels: [channel.subarray(655 * sampleRate)], sampleRate }))
    const { openFile } = await hostIn()
    const its = { sampleRate, wholeSeconds: 660 }
    expect(await openFile('long.wav', { from: 655, to: 656 })).toEqual({
      ...its,
      channels: [second],
    })
    const half = new Float32Array(sampleRate / 2)
    for (const to of [undefined, 660, 1000]) {
      expect(await openFile('long.wav', { from: 659.5, to })).toEqual({ ...its, channels: [half] })
    }
    expect(await openFile('long.wav', { to: 0.5 })).toEqual({ ...its, channels: [half] })
    // Nothing of it is told of by how long it is.
    for (const from of [660, 700]) {
      const none = { ...its, channels: [new Float32Array(0)] }
      expect(await openFile('long.wav', { from })).toEqual(none)
    }
    // It is the same with one that could be read whole.
    expect(await openFile('short.wav', { from: 0.25, to: 0.5 })).toEqual({
      ...{ sampleRate, wholeSeconds: 5 },
      channels: [second.slice(sampleRate / 4, sampleRate / 2)],
    })
  })

  it('is refused for a stretch that is too long, or that all of it would have to be read for', async () => {
    const audio = { channels: [new Float32Array(660 * 4000)], sampleRate: 4000 }
    await put('long.wav', encoded(audio))
    const silent = { channels: [[0, 0]], codings: [{ kind: 'constant' }] } as const
    const blocks = Array.from({ length: 100 }, () => silent)
    await put('packed.flac', flacFile({ bits: 16, rate: 8000, total: 660 * 8000, blocks }))
    const { openFile } = await hostIn()
    expect(await saidBy(openFile('long.wav', { from: 1 }))).toBe(
      'What is asked for of "long.wav" is longer than 10 minutes, which is the most for one sound. Ask for less of it.',
    )
    expect(await openFile('long.wav', { from: 1, to: 601 })).toHaveProperty('wholeSeconds', 660)
    expect(await saidBy(openFile('packed.flac', { from: 1, to: 2 }))).toBe(
      'All of "packed.flac" has to be unpacked for a stretch of it, and that is longer than 10 minutes. Save it as a WAV file, and ask for the stretch of that.',
    )
    expect(await saidBy(openFile('gone.wav', { from: 1, to: 2 }))).toMatch(/^There is no file at /)
  })

  it('is refused for a stretch that more has to be read for than there is room for', async () => {
    const large = 500 * 2 ** 20 + 1
    const silent = { channels: [[0, 0]], codings: [{ kind: 'constant' }] } as const
    const packed = flacFile({ bits: 16, rate: 8000, total: 500 * 8000, blocks: [silent] })
    await truncate(await put('packed.flac', packed), large)
    // Ten minutes with eight channels are 922 MB.
    const channels = Array.from({ length: 8 }, () => new Float32Array(1))
    const wide = Buffer.from(encoded({ channels, sampleRate: 48000 }))
    const bytes = 600 * 48000 * 8 * 4
    wide.writeUInt32LE(bytes, wide.indexOf('data') + 4)
    await truncate(await put('wide.wav', wide), wide.length + bytes)
    const { openFile } = await hostIn()
    for (const [name, to] of Object.entries({ 'packed.flac': 2, 'wide.wav': 600 })) {
      expect(await saidBy(openFile(name, { from: 0, to }))).toBe(
        `More than 500 MB of "${name}" would have to be read for that, which is the most for one sound. Save it as a WAV file where it is none, or ask for less of it.`,
      )
    }
    expect(await openFile('wide.wav', { from: 540, to: 540.5 })).toMatchObject({
      wholeSeconds: 600,
    })
  })

  it('that does not say how long it is is read whole, and whoever asked for a stretch cuts it', async () => {
    const block = { channels: [[0, 8192, -8192, 4096]], codings: [{ kind: 'verbatim' }] } as const
    await put('unsaid.flac', flacFile({ bits: 16, rate: 8000, total: 0, blocks: [block] }))
    const { openFile } = await hostIn()
    expect(await openFile('unsaid.flac', { from: 0.1, to: 0.2 })).toEqual({
      ...{ sampleRate: 8000, channels: [Float32Array.of(0, 0.25, -0.25, 0.125)] },
    })
  })

  it('is read no further once the call for it is ended, and with the host', async () => {
    await put('one.wav')
    const { openFile, hearFile, close } = await hostIn()
    const part = (name: string, run = {}) => openFile(name, { from: 0.1, ...run })
    const saidOf = (signal?: AbortSignal) =>
      Promise.all([openFile, hearFile, part].map((open) => saidBy(open('one.wav', { signal }))))
    expect(await saidOf(AbortSignal.abort(new Error('never mind')))).toEqual(
      Array(3).fill('never mind'),
    )
    await close()
    for (const signal of [undefined, new AbortController().signal]) {
      expect(await saidOf(signal)).toEqual(Array(3).fill('The program was ended.'))
    }
  })

  // Whoever runs the tests may be let at everything, so here the disk says no by itself.
  it.each([
    ['the folder it lies in', [realpath, lstat, open], 'EACCES'],
    ['the file itself', [open], 'EPERM'],
  ])('is not said to be gone when the program is not let at %s', async (_, steps, code) => {
    const file = await put('closed/kick.wav')
    const { openFile } = await hostIn()
    const no = Object.assign(new Error(`${code}: not permitted`), { code, syscall: 'open' })
    const mocked = steps.map((step) => vi.mocked(step as Step))
    for (const step of mocked) step.mockRejectedValue(no)
    const said = await saidBy(openFile('closed/kick.wav'))
    for (const step of mocked) step.mockReset()
    expect(said).toMatch(new RegExp(`^"${file}" cannot be .*the system says ${code}\\. See that`))
  })
})

describe('a folder', () => {
  it('is told with the sound files in it and the folders in it that have some, and nothing of it is opened', async () => {
    const files = ['two.wav', 'One.FLAC', 'packed.mp3', 'notes.txt', 'Harp.sfz', '.hidden.wav']
    for (const name of [...files, 'deep/three.wav', 'Letters/one.txt', '.git/four.wav']) {
      await put(`Evening takes/${name}`, 'Not a sound, whatever its name says.')
    }
    const { openFolder, wholePlace } = await hostIn()
    const places = [
      'Evening takes',
      './Evening takes/',
      '~/Evening takes',
      join(base, 'Evening takes'),
    ]
    // However its place is written, it is known for the same.
    expect(places.map((place) => wholePlace(place))).toEqual(
      places.map(() => join(base, 'Evening takes')),
    )
    for (const place of places) {
      expect(await openFolder(place), place).toEqual({
        sounds: ['One.FLAC', 'packed.mp3', 'two.wav'],
        // What a person calls the other one is told to nobody.
        ...{ folders: ['deep'], others: 1, unseen: 0 },
      })
    }
    expect(await openFolder('Evening takes/deep')).toEqual({
      ...{ sounds: ['three.wav'], folders: [], others: 0, unseen: 0 },
    })
  })

  it('with no sound file is told with those in it in which one lies not far down, how many have none, and how many of those go on further down', async () => {
    const have = ['Tapes/hum.wav', 'Old/hum.mp3', 'Deep/a/b/hum.wav']
    // What lies in these is no sound file, lies further down, or is hidden.
    const others = [
      'Letters/one.txt',
      'Harp/Harp.sfz',
      'Deeper/a/b/c/hum.wav',
      'Closet/.box/hum.wav',
    ]
    for (const path of [...have, ...others, 'Shelf/.hum.wav', '.Secret/hum.wav']) {
      await put(`Papers/${path}`)
    }
    await mkdir(join(base, 'Papers/Empty'))
    const { openFolder } = await hostIn()
    expect(await openFolder('Papers')).toEqual({
      ...{ sounds: [], folders: ['Deep', 'Old', 'Tapes'], others: 6, unseen: 1 },
    })
    const none = { sounds: [], others: 0, unseen: 0 }
    expect(await openFolder('Papers/Deeper')).toEqual({ ...none, folders: ['a'] })
    expect(await openFolder('Papers/Letters')).toEqual({ ...none, folders: [] })
  })

  it('has no more than 400 folders looked into for that, each in it as many as the others, and is told with how many were not', async () => {
    const numbers = Array.from({ length: 500 }, (_, n) => String(n).padStart(3, '0'))
    for (const name of numbers) await mkdir(join(base, 'Many', name), { recursive: true })
    for (const name of ['007', '399', '400', '008/deep']) await put(`Many/${name}/hum.wav`)
    // One with as many in it takes none from those that come after it.
    for (const name of numbers) await mkdir(join(base, 'Few/All', name), { recursive: true })
    await put('Few/Takes/one/two/hum.wav')
    // Of one in one, those further in count as much as the first.
    for (const name of numbers) await mkdir(join(base, 'Deep/All', name, 'in'), { recursive: true })
    // One that has a sound file is looked into no further, and leaves what is left to the others.
    const full = numbers.slice(0, 300)
    for (const name of full) await put(`Full/${name}/hum.wav`)
    for (const name of full) await mkdir(join(base, 'Full', name, 'in'))
    await put('Full/Takes/one/two/hum.wav')
    const { openFolder } = await hostIn()
    const looked = vi.mocked(readdir)
    for (const [place, folders, others, unseen] of [
      // The hundred that come last, and the one that has another in it.
      ['Many', ['007', '399'], 498, 101],
      ['Few', ['Takes'], 1, 1],
      ['Deep', [], 1, 1],
      ['Full', [...full, 'Takes'], 0, 0],
    ] as const) {
      looked.mockClear()
      expect(await openFolder(place)).toEqual({ sounds: [], folders, others, unseen })
      expect(looked.mock.calls.length - 1).toBeLessThanOrEqual(400)
    }
  })

  it('that lies in one, and that the program is not let into, is one of those that were not looked into', async () => {
    for (const name of ['closed', 'half/closed', 'open']) await put(`Papers/${name}/hum.wav`)
    // One that is named since a sound file was found in it is none of them, whatever else it has.
    for (const name of ['closed', 'in']) await put(`Papers/part/${name}/hum.wav`)
    const { openFolder } = await hostIn()
    const { readdir: real } = await vi.importActual<{ readdir: typeof readdir }>('node:fs/promises')
    const looked = vi.mocked(readdir as (path: string, how: object) => Promise<unknown>)
    looked.mockImplementation((path, how) =>
      path.endsWith('closed')
        ? Promise.reject(Object.assign(new Error('not permitted'), { code: 'EACCES' }))
        : real(path, how as never),
    )
    expect(await openFolder('Papers')).toEqual({
      ...{ sounds: [], folders: ['open', 'part'], others: 2, unseen: 2 },
    })
    looked.mockReset()
  })

  it('is none where a file is, or nothing', async () => {
    await put('one.wav')
    const { openFolder } = await hostIn()
    for (const place of ['one.wav', 'one.wav/', 'nothing', '/nowhere/nothing']) {
      expect(await openFolder(place), place).toBeUndefined()
    }
  })

  it('is not said to be none where the program is not let in', async () => {
    const file = await put('closed/one.wav')
    const { openFolder } = await hostIn()
    const no = Object.assign(new Error('EACCES: not permitted'), { code: 'EACCES' })
    vi.mocked(readdir).mockRejectedValueOnce(no)
    expect(await saidBy(openFolder('closed'))).toMatch(
      new RegExp(`^"${join(file, '..')}" cannot be .*the system says EACCES\\. See that`),
    )
  })
})

// --- What is fetched ------------------------------------------------------------------------------

describe('a sound from a link', () => {
  const order = { link: LINK, name: 'Rain on a roof', library: false }
  const credited = {
    ...order,
    page: 'https://makers.example/rain',
    credit: 'Rain by\nNobody, CC BY',
  }
  const folder = () => join(base, 'made/Fetched sounds')

  beforeEach(() => answers.set(LINK, { status: 200, body: [NOTE_FILE] }))

  it('goes into one folder with the others, which is the one to add', async () => {
    const { fetchSounds } = await hostIn({ out: '~/made' })
    const onProgress = vi.fn()
    expect(await fetchSounds(order, { onProgress })).toEqual({
      ...{ folder: folder(), file: join(folder(), 'Rain on a roof.wav') },
      ...{ bytes: NOTE_FILE.length, left: [] },
    })
    expect(new Uint8Array(await readFile(join(folder(), 'Rain on a roof.wav')))).toEqual(NOTE_FILE)
    expect(onProgress.mock.calls).toEqual([[0, '0.1 MB have come']])
  })

  it('has its page and its credit beside it, which hold for it alone', async () => {
    const { fetchSounds, library } = await hostIn()
    const first = await fetchSounds(credited)
    expect(first).toMatchObject({ folder: folder(), bytes: NOTE_FILE.length })
    expect(first.file).toBe(join(folder(), 'Rain on a roof/Rain on a roof.wav'))
    const beside = await readFile(join(folder(), 'Rain on a roof/credit.txt'), 'utf8')
    expect(beside).toContain('Rain on a roof is from https://makers.example/rain\n')
    expect(beside).toContain('Wherever it is heard, say: Rain by Nobody, CC BY\n')
    answers.set(LINK, { status: 200, body: [OTHER_FILE] })
    await fetchSounds({ ...order, name: 'Snow' })
    await library.add(folder())
    expect(library.credit(ID)).toBe('Rain by Nobody, CC BY')
    const other = soundId(OTHER.channels, OTHER.sampleRate)
    expect(library.get(other)?.name).toBe('Snow')
    expect(library.credit(other)).toBeUndefined()
  })

  it.each([
    [
      'its page alone',
      { page: 'https://makers.example/rain' },
      'Rain on a roof is from https://makers.example/rain\n',
    ],
    [
      'its credit alone',
      { credit: 'Rain by Nobody' },
      'Wherever it is heard, say: Rain by Nobody\n',
    ],
  ])('has beside it what is known of it: %s', async (_, known, beside) => {
    const { fetchSounds } = await hostIn()
    const { file = '' } = await fetchSounds({ ...order, ...known })
    expect(await readFile(join(file, '../credit.txt'), 'utf8')).toBe(beside)
  })

  it('gets a folder with a number when its name is taken, also by a link to nothing', async () => {
    const { fetchSounds } = await hostIn()
    await fetchSounds(credited)
    await symlink('/nothing/here', join(folder(), 'Rain on a roof 2'))
    const { file = '' } = await fetchSounds(credited)
    expect(file).toBe(join(folder(), 'Rain on a roof 3/Rain on a roof.wav'))
    expect((await readdir(folder())).sort()).toEqual(
      ['', ' 2', ' 3'].map((number) => `Rain on a roof${number}`),
    )
  })

  it.each([
    ['with a credit', credited],
    ['with none', order],
  ])('leaves nothing behind when it is none, and does not repeat the link: %s', async (_, its) => {
    answers.set(LINK, { status: 200, body: [Buffer.from('<html>It is not here any more.')] })
    const { fetchSounds } = await hostIn()
    const said = await saidBy(fetchSounds(its))
    expect(said).toMatch(/^What came from files\.example is a page of text/)
    expect(said).not.toMatch(SECRETS)
    expect(await readdir(folder())).toEqual([])
  })

  it.each([
    ['with a credit', credited],
    ['with none', order],
  ])('says which folder it is that nothing can be kept in: %s', async (_, its) => {
    await put('made/Fetched sounds', 'A file, where the folder should be.')
    const said = await saidBy((await hostIn()).fetchSounds(its))
    expect(said).toContain(`No sound can be kept in "${folder()}": the system says`)
  })

  it.each([
    ['what its makers ask for cannot be written', 'writeFile', /credit\.txt$/],
    ['its folder cannot be named', 'rename', /Rain on a roof$/],
  ] as const)('is not kept when %s, and says so in a sentence', async (_, name, what) => {
    const disk = await vi.importActual<Record<typeof name, Step>>('node:fs/promises')
    const full = Object.assign(new Error('ENOSPC: no space left'), {
      code: 'ENOSPC',
      syscall: name,
    })
    const step = vi.mocked({ writeFile, rename }[name] as Step)
    step.mockImplementation((...paths) =>
      paths.some((path) => what.test(String(path))) ? Promise.reject(full) : disk[name](...paths),
    )
    const { fetchSounds } = await hostIn()
    const said = await saidBy(fetchSounds(credited))
    step.mockReset()
    expect(said).toMatch(/^"[^"]*\/Fetched sounds" cannot be written: the system says ENOSPC\. See/)
    expect(await readdir(folder())).toEqual([])
  })

  it('has one line for each of them, whatever is in its name', async () => {
    const { fetchSounds } = await hostIn()
    const { file = '' } = await fetchSounds({ ...credited, name: 'Rain\nWherever it is heard' })
    expect(await readFile(join(file, '../credit.txt'), 'utf8')).toBe(
      'Rain Wherever it is heard is from https://makers.example/rain\nWherever it is heard, say: Rain by Nobody, CC BY\n',
    )
  })

  it('is not asked for where a report would not repeat all that is to be said', async () => {
    const { fetchSounds } = await hostIn()
    // Nothing is at the link any more, and that would be said of it once it was asked for.
    answers.clear()
    expect(await saidBy(fetchSounds({ ...credited, credit: 'x'.repeat(501) }))).toBe(
      'What its makers want said is 501 letters long, and 500 is the most that is repeated. Give the words that they ask for, and not all of a licence.',
    )
  })

  it.each([
    ['with a credit', credited],
    ['with none', order],
  ])('clears what was broken off long ago, and nothing else: %s', async (_, its) => {
    const left = '.0d3a08f8-3a52-4c1d-9f5e-2b7c1a90e6d4.part'
    const now = '.7b1f6c2e-58a4-4e0b-8c3d-6f2a9d41c7e5.part'
    const mine = '.notes.part'
    for (const name of [left, now, mine]) await put(`made/Fetched sounds/${name}/a.wav`, 'half')
    const longAgo = new Date(Date.now() - 2 * 3_600_000)
    for (const name of [left, mine]) {
      for (const at of [`${name}/a.wav`, name]) await utimes(join(folder(), at), longAgo, longAgo)
    }
    await (await hostIn()).fetchSounds(its)
    expect((await readdir(folder())).filter((name) => name.startsWith('.')).sort()).toEqual(
      [now, mine].sort(),
    )
  })

  it('is called off by its signal, and with the host', async () => {
    const { fetchSounds, close } = await hostIn()
    // Whoever asks waits for bytes that never come.
    answers.set(LINK, {
      status: 200,
      get body() {
        return new PassThrough()
      },
    })
    const ending = new AbortController()
    const called = saidBy(fetchSounds(order, { signal: ending.signal }))
    ending.abort(new Error('never mind'))
    expect(await called).toBe('never mind')
    const { signal } = new AbortController()
    const left = [{}, { signal }].map((run) => saidBy(fetchSounds(order, run)))
    await close()
    expect(await Promise.all(left)).toEqual(Array(2).fill('The program was ended.'))
    expect(await readdir(folder())).toEqual([])
  })
})

describe('a library from a link', () => {
  const order = {
    ...{ link: LINK, name: 'Toy Piano', library: true },
    ...{ page: 'https://makers.example/piano', credit: 'Toy Piano by Nobody' },
  }
  const FILES = { 'Toy Piano/C4.wav': 'the sound of a C', '../outside.wav': 'not here' }

  it('gets a folder of its own, and tells how far it is by the bytes that came', async () => {
    const archive = archiveOf(FILES)
    const body = [archive.slice(0, 100), archive.slice(100)]
    const headers = { 'content-length': String(archive.length) }
    answers.set(LINK, { status: 200, headers, body })
    const { fetchSounds } = await hostIn()
    const told: [number, string][] = []
    const fetched = await fetchSounds(order, { onProgress: (...so) => told.push(so) })
    const folder = join(base, 'made/Fetched libraries/Toy Piano')
    expect(fetched).toEqual({
      ...{ folder, bytes: expect.any(Number) },
      left: [expect.stringContaining('outside.wav')],
    })
    expect((await readdir(folder)).sort()).toEqual(['C4.wav', 'credit.txt'])
    expect(await readFile(join(folder, 'credit.txt'), 'utf8')).toContain(
      'Toy Piano is from https://makers.example/piano\nWherever it is heard, say: Toy Piano by Nobody\n',
    )
    const done = told.map(([so]) => so)
    expect(done).toEqual([...done].sort((a, b) => a - b))
    const [first, all] = told.filter(([, said]) => said === '0.0 of 0.0 MB have come')
    expect(first[0]).toBeGreaterThan(0)
    expect(first[0]).toBeLessThan(all[0])
    // It is still to be unpacked then.
    expect(all[0]).toBeLessThan(1)
    expect(told.at(-1)).toEqual([1, 'unpacking it'])
    expect(told.map(([, said]) => said).join()).not.toMatch(SECRETS)
  })

  it('says how much has come where nobody knows how much there is', async () => {
    const archive = archiveOf(FILES)
    answers.set(LINK, { status: 200, body: [Buffer.alloc(0), archive] })
    const { fetchSounds } = await hostIn()
    const told: [number, string][] = []
    await fetchSounds(order, { onProgress: (...so) => told.push(so) })
    expect(told[0]).toEqual([0, expect.stringMatching(/MB/)])
    expect(told.at(-1)?.[0]).toBe(1)
  })

  it('does not repeat the link when it cannot be had', async () => {
    const { fetchSounds } = await hostIn()
    const said = await saidBy(fetchSounds(order))
    expect(said).toMatch(/^"Toy Piano" could not be fetched\. files\.example answered 404/)
    expect(said).not.toMatch(SECRETS)
  })
})

// --- The end --------------------------------------------------------------------------------------

describe('the end of the host', () => {
  it('ends what is being made, also what goes on though its call was answered', async () => {
    const { making, close } = await hostIn({ waitMs: 5 })
    const { order, begun } = endless()
    await making.order(order)
    const signal = await begun
    expect(signal.aborted).toBe(false)
    await close()
    expect(signal.aborted).toBe(true)
  })

  it('ends the threads and what they do', async () => {
    const host = await hostIn()
    const recipe = { title: 'Long', seconds: 30, layers: [{ noise: {} }] }
    const working = saidBy(host.workers.run('sound', { recipe, variation: 0 } as never))
    expect(threadsOf(host)).toBe(1)
    await host.close()
    expect(await working).toMatch(/closed/)
    expect(threadsOf(host)).toBe(0)
  })

  it.each(['openFile', 'hearFile'] as const)(
    'ends the other program that unpacks a file: %s',
    async (read) => {
      await put('packed.mp3', PACKED_FILE)
      const script = `#!/bin/sh\necho $$ > '${join(base, 'process')}'\nexec sleep 60\n`
      const ffmpeg = await put('ffmpeg', script)
      await chmod(ffmpeg, 0o755)
      const host = await hostIn({ ffmpeg })
      const reading = saidBy(host[read]('packed.mp3'))
      const id = await vi.waitFor(
        async () => {
          const written = Number(await readFile(join(base, 'process'), 'utf8'))
          expect(written).toBeGreaterThan(0)
          return written
        },
        { timeout: 4000 },
      )
      await host.close()
      expect(await reading).toBe('The program was ended.')
      expect(() => process.kill(id, 0)).toThrow('ESRCH')
    },
  )

  it('calls off what the library reads, and takes no file for a broken one', async () => {
    await put('sounds/Quellbrunn.wav')
    // A thread that is never done with it.
    const deaf = `import { parentPort } from 'node:worker_threads'; parentPort.on('message', () => 0)`
    const script = new URL(`data:text/javascript,${encodeURIComponent(deaf)}`)
    const host = await hostIn({ pool: { threads: 1, script } })
    const reading = saidBy(host.library.add(join(base, 'sounds')))
    await vi.waitFor(() => expect(threadsOf(host)).toBe(1))
    // Whoever asks meanwhile has the same library, and there is one to close.
    await host.library.refresh()
    await host.close()
    expect(await reading).toBe('The library was closed.')
  })

  it('comes also where the library is being opened and cannot be', async () => {
    await put('home/library', 'A file, where the folder should be.')
    const { library, close } = await hostIn()
    const adding = saidBy(library.add(join(base, 'sounds')))
    await close()
    expect(await adding).toContain('that cannot be made')
  })
})
