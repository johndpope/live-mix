// One link, taken in: where it may lead, what is asked of the place it leads to
// and what is not, what is done with whatever comes, and that the link itself is
// told to nobody. The network is one of the test's own, behind the checks.

import { randomUUID } from 'node:crypto'
import { type LookupAddress } from 'node:dns'
import { EventEmitter } from 'node:events'
import {
  mkdir,
  mkdtemp,
  open,
  readdir,
  readFile,
  readlink,
  rm,
  utimes,
  writeFile,
  type FileHandle,
} from 'node:fs/promises'
import {
  createServer,
  request as overHttp,
  type ClientRequest,
  type IncomingMessage,
  type RequestListener,
  type RequestOptions,
} from 'node:http'
import { type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { PassThrough, Readable } from 'node:stream'
import { inspect } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { inline, type Workers } from '../../headless/jobs'
import { fromBase64 } from '../../library/__tests__/fixtures/base64'
import { joinBytes } from '../../library/__tests__/fixtures/byte-writer'
import { cafFile } from '../../library/__tests__/fixtures/caf-writer'
import { AIFF_16_STEREO, FLAC_16_MONO } from '../../library/__tests__/fixtures/ffmpeg-files'
import { flacFile } from '../../library/__tests__/fixtures/flac-writer'
import { download, isPublic, type Internet, type Request } from '../library/download'
import { takeIn } from '../library/take-in'

// --- A network of the test's own --------------------------------------------------------------

/** What each name leads to when it is looked up, and then when it is looked up again. */
const names = vi.hoisted(() => new Map<string, string[][]>())

vi.mock('node:dns/promises', () => ({
  lookup: (host: string) => {
    const answers = names.get(host)
    const found = answers && answers.length > 1 ? answers.shift() : answers?.[0]
    return found
      ? Promise.resolve(
          found.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })),
        )
      : Promise.reject(
          Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: 'ENOTFOUND' }),
        )
  },
}))

/** Where a Mac has its own program for this, and null for a computer that has none. */
const mac = vi.hoisted((): { afconvert: string | null } => ({ afconvert: null }))

vi.mock('../library/afconvert', async (original) => ({
  ...(await original<object>()),
  findAfconvert: () => mac.afconvert,
}))

interface Answer {
  readonly status?: number
  readonly headers?: Record<string, string>
  readonly body?: Iterable<Uint8Array> | Readable
  /** The code of the error that comes instead. */
  readonly fails?: string
}

/** A `request` that knows what each address answers. One it does not know is never answered. */
function network(answers: Record<string, Answer>) {
  const asked: RequestOptions[] = []
  const request: Request = (options, answered) => {
    asked.push(options)
    const asking = new EventEmitter()
    const answer = answers[`${options.host}${options.path}`] as Answer | undefined
    const end = () => {
      queueMicrotask(() => {
        if (answer?.fails) {
          asking.emit('error', Object.assign(new Error('no'), { code: answer.fails }))
        } else if (answer) {
          const { status = 200, headers = {}, body = [] } = answer
          const stream = body instanceof Readable ? body : Readable.from(body)
          const came = Object.assign(stream, { statusCode: status, headers })
          answered(came as unknown as IncomingMessage)
        }
      })
    }
    return Object.assign(asking, { end, destroy() {} }) as unknown as ClientRequest
  }
  return { request, asked }
}

// --- What it is asked for ------------------------------------------------------------------------

const text = (words: string) => new TextEncoder().encode(words)

/** A tone in both channels, as a WAV file. */
function wav(seconds = 0.5, sampleRate = 8000): Uint8Array {
  const tone = Float32Array.from({ length: seconds * sampleRate }, (_, i) => Math.sin(i / 10) / 2)
  return new Uint8Array(encodeWav({ channels: [tone, tone], sampleRate }))
}

/** The start of an MP3 file: an empty tag, and the head of a frame. */
const MP3 = Uint8Array.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 0xff, 0xfb, 0x90, 0x64, 0, 0])

/** A link is a key to its file, and these parts of this one are what makes it one. */
const LINK = 'https://files.example/9f3c7a/sound?signature=b71d04'
const SECRETS = ['9f3c7a', 'b71d04']
const HERE = 'files.example/9f3c7a/sound?signature=b71d04'

let base: string
let into: string

/** What in the folder of a test is still open. Linux tells it, and other systems are not asked. */
async function stillOpen(): Promise<string[]> {
  const all = await readdir('/proc/self/fd').catch(() => [])
  const paths = await Promise.all(all.map((at) => readlink(`/proc/self/fd/${at}`).catch(() => '')))
  return paths.filter((path) => path.startsWith(base))
}

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'live-mix-take-in-'))
  into = join(base, 'taken in')
  names.clear()
  names.set('files.example', [['93.184.216.34', '2606:2800:220:1::1']])
  for (const name of ['https_proxy', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY']) vi.stubEnv(name, '')
})

afterEach(async () => {
  mac.afconvert = null
  vi.useRealTimers()
  vi.unstubAllEnvs()
  const unclosed = await stillOpen()
  await rm(base, { recursive: true })
  expect(unclosed).toEqual([])
})

/** What is said when a link is refused, after a look that no part of the link is in it or left on the disk. */
async function refused(
  answers: Record<string, Answer>,
  { link = LINK, ...more }: { link?: string } & Partial<Parameters<typeof takeIn>[1]> = {},
): Promise<{ said: string; asked: RequestOptions[] }> {
  const { request, asked } = network(answers)
  const empty = join(base, 'nothing is kept here')
  const error: unknown = await takeIn(link, {
    into: empty,
    name: 'kick',
    request,
    ...more,
  }).catch((error: unknown) => error)
  if (!(error instanceof Error)) throw new Error('It was taken in.')
  const all = inspect(error, { depth: Infinity, showHidden: true })
  for (const secret of SECRETS) expect(all).not.toContain(secret)
  expect(await readdir(empty).catch(() => [])).toEqual([])
  return { said: error.message, asked }
}

describe('taking in a link', () => {
  it('keeps the sound under the name it is given, with the ending of what it is', async () => {
    const bytes = wav()
    const { request, asked } = network({
      [HERE]: { body: [bytes.slice(0, 1000), bytes.slice(1000)] },
    })
    const taken = await takeIn(LINK, { into, name: 'Dusty snare.mp3', request })
    expect(taken).toEqual({
      path: join(into, 'Dusty snare.wav'),
      bytes: bytes.length,
      format: 'wav',
      seconds: 0.5,
    })
    expect(await readdir(into)).toEqual(['Dusty snare.wav'])
    expect(new Uint8Array(await readFile(taken.path))).toEqual(bytes)
    expect(asked).toHaveLength(1)
    expect(asked[0]).toMatchObject({
      host: 'files.example',
      path: '/9f3c7a/sound?signature=b71d04',
      headers: { 'User-Agent': 'live-mix', Accept: '*/*' },
    })
    expect(Object.keys(asked[0].headers ?? {})).toEqual(['User-Agent', 'Accept'])
  })

  it.each([
    ['aiff', AIFF_16_STEREO],
    ['flac', FLAC_16_MONO],
  ])('knows an %s file by its first bytes', async (format, file) => {
    const { request } = network({ [HERE]: { body: [fromBase64(file)] } })
    // 2,000 frames at 44.1 kHz.
    expect(await takeIn(LINK, { into, name: 'a', request })).toMatchObject({
      path: join(into, `a.${format}`),
      format,
      seconds: 2000 / 44100,
    })
  })

  it('never writes over another file: it adds a number', async () => {
    const { request } = network({ [HERE]: { body: [wav()] } })
    const first = await takeIn(LINK, { into, name: 'kick', request })
    await writeFile(first.path, 'somebody changed it')
    const paths = []
    for (let i = 0; i < 2; i++)
      paths.push((await takeIn(LINK, { into, name: 'kick', request })).path)
    expect(paths).toEqual([join(into, 'kick 2.wav'), join(into, 'kick 3.wav')])
    expect(await readFile(first.path, 'utf8')).toBe('somebody changed it')
    expect((await readdir(into)).sort()).toEqual(['kick 2.wav', 'kick 3.wav', 'kick.wav'])
  })

  it.each([
    ['../../etc/cron.d/job', 'etc cron.d job.wav'],
    ['C:\\Users\\kim\\kick', 'C Users kim kick.wav'],
    ['.hidden', 'hidden.wav'],
    ['a*b?c<d>|e\n"f"\0g', 'a b c d e f g.wav'],
    ['Fl\u00fcgel, C#3 (soft) & dry.WAV', 'Fl\u00fcgel, C#3 (soft) & dry.wav'],
    ['808 vs. 909', '808 vs. 909.wav'],
    ['Flu\u0308gel', 'Fl\u00fcgel.wav'],
    ['kick . ', 'kick.wav'],
    ['///', 'sound.wav'],
    ['\u00e9'.repeat(300), `${'\u00e9'.repeat(60)}.wav`],
    // To Windows this is no file but a device, with any ending.
    ['Aux.wav', 'Aux sound.wav'],
  ])('makes a safe name of %j', async (name, safe) => {
    const { request } = network({ [HERE]: { body: [wav()] } })
    const { path } = await takeIn(LINK, { into, name, request })
    expect(path).toBe(join(into, safe))
    expect(await readdir(into)).toEqual([safe])
  })

  it('has ffmpeg read what only that reads, and keeps the file as it came', async () => {
    // It stands in for the program: whatever it is asked, it hands over this file.
    await writeFile(join(base, 'decoded.wav'), wav(2))
    await writeFile(join(base, 'ffmpeg'), `#!/bin/sh\ncat '${join(base, 'decoded.wav')}'\n`, {
      mode: 0o755,
    })
    vi.stubEnv('PATH', [base, process.env.PATH].join(delimiter))
    const { request } = network({ [HERE]: { body: [MP3] } })
    const taken = await takeIn(LINK, { into, name: 'pad', request })
    expect(taken).toEqual({
      path: join(into, 'pad.mp3'),
      bytes: MP3.length,
      format: 'mp3',
      seconds: 2,
    })
    expect(new Uint8Array(await readFile(taken.path))).toEqual(MP3)
    const { said } = await refused({ [HERE]: { body: [MP3] } }, { ffmpeg: null })
    expect(said).toMatch(/files\.example is an MP3 file.* ffmpeg/)
  })

  it('takes a CAF file that is packed for as long as it says the sound in it is', async () => {
    // Two seconds at 8,000 frames, with what a decoder gives before and behind them: 17 packets.
    const packed = cafFile({
      ...{ data: new Uint8Array(400), kind: 'aac ', rate: 8000, packetBytes: 0, bits: 0 },
      ...{ packetFrames: 1024, table: [16_000, 1408, 0] },
    })
    const ffmpeg = join(base, 'ffmpeg')
    for (const frames of [16_000, 17_408]) {
      await writeFile(join(base, 'decoded.wav'), wav(frames / 8000))
      await writeFile(ffmpeg, `#!/bin/sh\ncat '${join(base, 'decoded.wav')}'\n`, { mode: 0o755 })
      const { request } = network({ [HERE]: { body: [packed] } })
      const taken = await takeIn(LINK, { into, name: 'loop.caf', request, ffmpeg })
      expect(taken).toMatchObject({ format: 'caf', seconds: 2 })
      expect(new Uint8Array(await readFile(taken.path))).toEqual(packed)
    }
    expect(await readdir(into)).toEqual(['loop 2.caf', 'loop.caf'])
    const { said } = await refused({ [HERE]: { body: [packed] } }, { ffmpeg: null })
    expect(said).toMatch(/files\.example is a CAF file.* ffmpeg/)
  })

  it('names ffmpeg also where a Mac has its own program, when that does not read the file', async () => {
    vi.stubEnv('PATH', base)
    mac.afconvert = join(base, 'afconvert')
    const { said } = await refused({ [HERE]: { body: [text('OggS\0\x02')] } })
    expect(said).toMatch(/files\.example is an OGG file, and ffmpeg, .* Install it/)
  })

  it('says so in a sentence when the folder takes no file', async () => {
    const sentence = (folder: string, code: string) =>
      `No sound can be kept in "${folder}": the system says ${code}. Look at whether`
    const { request } = network({ [HERE]: { body: [MP3] } })
    const file = join(base, 'a file')
    await writeFile(file, '')
    await expect(takeIn(LINK, { into: file, name: 'kick', request })).rejects.toThrow(
      sentence(file, 'EEXIST'),
    )
    // It goes away while ffmpeg is at it.
    const ffmpeg = join(base, 'ffmpeg')
    await writeFile(join(base, 'decoded.wav'), wav())
    await writeFile(ffmpeg, `#!/bin/sh\nrm -r '${into}'\ncat '${join(base, 'decoded.wav')}'\n`, {
      mode: 0o755,
    })
    await expect(takeIn(LINK, { into, name: 'kick', request, ffmpeg })).rejects.toThrow(
      sentence(into, 'ENOENT'),
    )
  })

  it('stops when it is called off', async () => {
    const stop = new AbortController()
    const { request, asked } = network({})
    const taking = takeIn(LINK, { into, name: 'kick', request, signal: stop.signal })
    while (asked.length === 0) await new Promise((go) => setImmediate(go))
    stop.abort(new Error('Called off.'))
    await expect(taking).rejects.toThrow('Called off.')
    expect(await readdir(into)).toEqual([])
  })

  it('stops while ffmpeg is at it, too', async () => {
    const ffmpeg = join(base, 'ffmpeg')
    await writeFile(ffmpeg, `#!/bin/sh\ntouch '${join(base, 'begun')}'\nexec sleep 60\n`, {
      mode: 0o755,
    })
    const stop = new AbortController()
    const { request } = network({ [HERE]: { body: [MP3] } })
    const taking = takeIn(LINK, { into, name: 'pad', ffmpeg, request, signal: stop.signal })
    const ended = expect(taking).rejects.toThrow(/^Called off\.$/)
    while (!(await readdir(base)).includes('begun')) await new Promise((go) => setImmediate(go))
    stop.abort(new Error('Called off.'))
    await ended
    expect(await readdir(into)).toEqual([])
  })

  it('has the threads it is given read it, and stops while they are at it', async () => {
    const asked: string[] = []
    const reading = (run: Workers['run']): Pick<Workers, 'run'> => ({
      run: (name, job, how) => {
        asked.push(name)
        return run(name, job, how)
      },
    })
    const { request } = network({ [HERE]: { body: [wav()] } })
    const own = { into, name: 'kick', request, workers: reading(inline.run) }
    expect(await takeIn(LINK, own)).toMatchObject({ format: 'wav', seconds: 0.5 })
    expect(asked).toEqual(['open'])

    const stop = new AbortController()
    const never = ((_name, _job, how) =>
      new Promise((_done, off) => {
        how?.signal?.addEventListener('abort', () => off(new Error('It was let go.')))
      })) as Workers['run']
    const { signal } = stop
    const taking = takeIn(LINK, { into, name: 'snare', request, signal, workers: reading(never) })
    const ended = expect(taking).rejects.toThrow(/^Called off\.$/)
    while (asked.length < 2) await new Promise((go) => setImmediate(go))
    stop.abort(new Error('Called off.'))
    await ended
    expect(await readdir(into)).toEqual(['kick.wav'])
  })

  it('has a hidden name for what is not all there, which a walk through the folder passes over', async () => {
    const bytes = wav()
    let meanwhile: string[] = []
    async function* arriving() {
      yield bytes.slice(0, 1000)
      meanwhile = await readdir(into)
      yield bytes.slice(1000)
    }
    const { request } = network({ [HERE]: { body: Readable.from(arriving()) } })
    await takeIn(LINK, { into, name: 'kick', request })
    expect(meanwhile).toEqual([expect.stringMatching(/^\./)])
  })

  it('clears what was broken off long ago, and nothing that may still be on its way', async () => {
    await mkdir(into)
    const put = async (name: string, hoursAgo: number, inner?: number) => {
      const path = join(into, name)
      const at = (hours: number) => new Date(Date.now() - hours * 3_600_000)
      if (inner === undefined) await writeFile(path, 'half')
      else {
        await mkdir(path)
        await writeFile(join(path, 'kick.wav'), 'half')
        await utimes(join(path, 'kick.wav'), at(inner), at(inner))
      }
      await utimes(path, at(hoursAgo), at(hoursAgo))
      return name
    }
    const part = () => `.${randomUUID()}.part`
    await put(part(), 2)
    await put(part(), 30, 30)
    const stay = [
      await put(part(), 0.5),
      // What its makers are named beside is put together in a folder, which is as old as its first file.
      await put(part(), 2, 0.5),
      // And these are of no fetch: another program's half file, a person's folder, and a file of theirs.
      await put(`.${randomUUID()}.part.txt`, 90),
      await put('.kettle.part', 90, 90),
      await put('old.wav', 90),
    ]
    const { request } = network({ [HERE]: { body: [wav()] } })
    await takeIn(LINK, { into, name: 'kick', request })
    expect((await readdir(into)).sort()).toEqual([...stay, 'kick.wav'].sort())
  })
})

describe('where a link may lead', () => {
  it.each([
    ['hosts anywhere', '8.8.8.8 223.255.255.255 2606:2800:220:1::1', true],
    [
      'what is next to a closed range',
      '100.63.255.255 100.128.0.0 172.15.255.255 172.32.0.0',
      true,
    ],
    ['public ones inside IPv6', '::ffff:8.8.8.8 64:ff9b::808:808 2002:808:808::1', true],
    ['this computer', '0.0.0.0 127.0.0.1 127.255.255.255 :: ::1', false],
    ['networks at home and at work', '10.0.0.1 10.255.255.255 172.16.0.0 172.31.255.255', false],
    ['more of those', '192.168.1.1 100.64.0.0 100.127.255.255 fc00::1', false],
    ['what is next to a computer', '169.254.169.254 fe80::1 fe80::1%eth0', false],
    ['private ones inside IPv6', '::10.0.0.1 ::ffff:127.0.0.1 ::ffff:a00:1', false],
    [
      'those in other forms',
      '64:ff9b::10.0.0.1 64:ff9b::7f00:1 2002:7f00:1::1 2002:c0a8:101::1',
      false,
    ],
    ['tests and examples', '192.0.2.1 198.18.0.1 198.19.255.255 198.51.100.1 203.0.113.1', false],
    ['more examples', '2001:db8::1 3fff::1', false],
    ['protocols', '192.0.0.1 192.88.99.1 2001::1 64:ff9b:1::808:808 100::1', false],
    ['many at once, and none', '224.0.0.1 255.255.255.255 ff02::1 files.example', false],
  ])('takes %s, %s, for the public internet: %s', (_what, addresses, open) => {
    for (const address of addresses.split(' ')) expect(isPublic(address), address).toBe(open)
  })

  it('refuses a host with one private address among public ones, and asks nothing of it', async () => {
    names.set('files.example', [['93.184.216.34', '10.0.0.7', '2606:2800:220:1::1']])
    const { said, asked } = await refused({ [HERE]: { body: [wav()] } })
    expect(said).toMatch(/^files\.example is not on the public internet/)
    expect(asked).toEqual([])
  })

  it.each([
    '127.0.0.1',
    '2130706433',
    '0x7f.1',
    '017700000001',
    '10.1.2.3',
    '[::1]',
    '[::ffff:10.0.0.1]',
    'localhost',
    'localhost.',
  ])('refuses %s in the link itself', async (host) => {
    names.set('localhost', [['127.0.0.1']])
    names.set('localhost.', [['127.0.0.1']])
    const { said, asked } = await refused({}, { link: `https://${host}/9f3c7a?b71d04` })
    expect(said).toMatch(/is not on the public internet/)
    expect(asked).toEqual([])
  })

  it('connects to the addresses that were checked, whatever the name leads to by then', async () => {
    names.set('files.example', [['93.184.216.34', '2606:2800:220:1::1'], ['127.0.0.1']])
    const { request, asked } = network({ [HERE]: { body: [wav()] } })
    await takeIn(LINK, { into, name: 'kick', request })
    const look = asked[0].lookup
    const found = (options: { all: boolean }) =>
      new Promise((resolve) => {
        look?.('files.example', options, (_error, ...given) => resolve(given))
      })
    expect(await found({ all: true })).toEqual([
      [
        { address: '93.184.216.34', family: 4 },
        { address: '2606:2800:220:1::1', family: 6 },
      ],
    ])
    expect(await found({ all: false })).toEqual(['93.184.216.34', 4])
  })

  it.each([
    ['not a link 9f3c7a', /^This is not a link/],
    ['/9f3c7a/kick.wav', /^This is not a link/],
    ['http://files.example/9f3c7a', /^This link does not begin with https:/],
    ['file:///9f3c7a/kick.wav', /^This link does not begin with https:/],
    ['https://kim:b71d04@files.example/9f3c7a', /^This link has a name or a password in it/],
  ])('refuses %s', async (link, why) => {
    const { said, asked } = await refused({}, { link })
    expect(said).toMatch(why)
    expect(asked).toEqual([])
  })

  it('says of a name that it was not found', async () => {
    const { said } = await refused({}, { link: 'https://nowhere.example/9f3c7a' })
    expect(said).toMatch(/^There is no host with the name nowhere\.example\./)
  })
})

describe('a link that is sent on', () => {
  const on = (location: string, status = 302) => ({
    status,
    headers: { location, 'set-cookie': 'seen=1' },
  })

  it('is followed five times and no more, with nothing carried along', async () => {
    names.set('other.example', [['151.101.1.1']])
    const answers = {
      'files.example/1': on('/2', 301),
      'files.example/2': on('3?b71d04', 302),
      'files.example/3?b71d04': on('https://other.example/4', 303),
      'other.example/4': on('//files.example/5', 307),
      'files.example/5': on('https://other.example/6', 308),
      'other.example/6': { body: [wav()] },
      'files.example/0': on('/1'),
    }
    const { request, asked } = network(answers)
    const taken = await takeIn('https://files.example/1', { into, name: 'kick', request })
    expect(taken.seconds).toBe(0.5)
    expect(asked.map(({ host, path }) => `${host}${path}`)).toEqual([
      'files.example/1',
      'files.example/2',
      'files.example/3?b71d04',
      'other.example/4',
      'files.example/5',
      'other.example/6',
    ])
    for (const { headers } of asked) expect(headers).toEqual(asked[0].headers)
    const { said } = await refused(answers, { link: 'https://files.example/0' })
    expect(said).toMatch(/is sent on from one place to another more than 5 times/)
  })

  it('is followed to a name whose letters are sent as they are', async () => {
    // Node gives a header with a sign for each of its bytes.
    const location = Buffer.from('/Schl\u00e4ge hart.wav').toString('latin1')
    const { request, asked } = network({
      [HERE]: on(location),
      'files.example/Schl%C3%A4ge%20hart.wav': { body: [wav()] },
    })
    const taking = takeIn(LINK, { into, name: 'kick', request, signal: AbortSignal.timeout(2000) })
    expect(await taking.catch(() => asked.at(-1)?.path)).toMatchObject({ seconds: 0.5 })
  })

  it.each([
    ['https://inside.example/b71d04', /^inside\.example is not on the public internet/],
    ['https://169.254.169.254/b71d04', /^169\.254\.169\.254 is not on the public internet/],
    [
      'http://files.example/b71d04',
      /^files\.example sends this link on to one that does not begin with https:/,
    ],
    [
      'https://kim:b71d04@files.example/',
      /^files\.example sends this link on to one that has a name/,
    ],
    ['https://', /^files\.example sends this link on to something that is not a link/],
  ])('is checked anew: %s', async (location, why) => {
    names.set('inside.example', [['192.168.1.20']])
    const { said, asked } = await refused({ [HERE]: on(location) })
    expect(said).toMatch(why)
    expect(asked).toHaveLength(1)
  })
})

describe('what comes', () => {
  it('is read no further than the most that is taken, whatever was said of its size', async () => {
    let sent = 0
    function* endless() {
      for (;;) {
        sent += 1000
        yield new Uint8Array(1000)
      }
    }
    const { said } = await refused(
      { [HERE]: { headers: { 'content-length': '100' }, body: endless() } },
      { maxBytes: 5000 },
    )
    expect(said).toMatch(/^The file at files\.example is larger than 5,000 bytes/)
    expect(sent).toBeLessThan(50_000)
  })

  it('is not read at all when it says that it is larger', async () => {
    let read = false
    function* large() {
      read = true
      yield new Uint8Array(10)
    }
    const { said } = await refused({
      [HERE]: { headers: { 'content-length': String(100 * 2 ** 20 + 1) }, body: large() },
    })
    expect(said).toMatch(/^The file at files\.example is larger than 100 MB/)
    expect(read).toBe(false)
  })

  it.each([
    [
      'a page of text',
      text('<!doctype html>\n<title>Gone</title>\n<p>This link has run out.'),
      /a page of text.*short time/,
    ],
    ['a text with accents, cut in one', text('Zu sp\u00e4t!').slice(0, 6), /a page of text/],
    ['nothing', new Uint8Array(0), /sent nothing/],
    ['an archive', Uint8Array.from([0x50, 0x4b, 3, 4, 20, 0, 0, 0]), /an archive/],
    ['a picture', Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), /a picture/],
    ['notes', Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6]), /a MIDI file/],
    ['something else', Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7]), /no sound file/],
  ])('is refused when it is %s', async (_what, bytes, why) => {
    const { said } = await refused({ [HERE]: { body: [bytes] } })
    expect(said).toMatch(why)
    expect(said).toContain('files.example')
  })

  it('is refused when it is the first part of a sound, or too long a one', async () => {
    const half = await refused({ [HERE]: { body: [wav().slice(0, 5000)] } })
    expect(half.said).toMatch(/^The file from files\.example was not kept\. This WAV file/)
    const silence = { channels: [new Float32Array(601 * 8000)], sampleRate: 8000 }
    const long = await refused({ [HERE]: { body: [new Uint8Array(encodeWav(silence))] } })
    expect(long.said).toMatch(
      /^The file from files\.example was not kept\. This sound is 601 seconds/,
    )
  })

  it('is refused by what it says of itself when no library would take it, however small it is', async () => {
    // Six minutes of silence in eight channels: a few thousand bytes, and half a gigabyte once read.
    const block = { channels: Array.from({ length: 8 }, () => new Array<number>(4096).fill(0)) }
    const start = flacFile({
      ...{ bits: 16, rate: 48_000, total: 360 * 48_000 },
      blocks: [{ ...block, codings: [{ kind: 'constant' }] }],
    })
    const { said } = await refused({ [HERE]: { body: [joinBytes(start, new Uint8Array(1e5))] } })
    expect(said).toBe(
      'The file from files.example was not kept. This sound is 360 seconds long, and 349 is the most that is read.',
    )
  })

  it.each([
    [403, /^files\.example answered 403.*short time/],
    [404, /^files\.example answered 404.*short time/],
    [500, /^files\.example answered 500.*later/],
  ])('is no file when the answer is %i', async (status, why) => {
    const { said } = await refused({ [HERE]: { status, body: [wav()] } })
    expect(said).toMatch(why)
  })

  it('is nothing when the host cannot be reached, which may be since no proxy is used', async () => {
    const answers = { [HERE]: { fails: 'ECONNREFUSED' } }
    const { said } = await refused(answers)
    expect(said).toMatch(/^files\.example could not be reached: .*ECONNREFUSED/)
    expect(said).not.toMatch(/proxy/)
    vi.stubEnv('HTTPS_PROXY', 'http://kim:b71d04@gate.example:3128')
    const behind = await refused(answers)
    expect(behind.said).toMatch(/proxy/)
    expect(behind.said).not.toMatch(/gate/)
    names.clear()
    expect((await refused(answers)).said).toMatch(/proxy/)
  })
})

describe('a place that says nothing', () => {
  /** A file that only counts what is written to it. */
  function counted() {
    const file = { bytes: 0 }
    const to = {
      writeFile: async (chunk: Uint8Array) => {
        file.bytes += chunk.length
      },
    } as unknown as FileHandle
    return { file, to }
  }
  const until = async (so: () => boolean) => {
    while (!so()) await new Promise((go) => setImmediate(go))
  }
  const SILENT = 'files.example sent nothing for 30 seconds.'

  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }))

  it('is waited for 30 seconds, and may be silent since no proxy is used', async () => {
    vi.stubEnv('HTTPS_PROXY', 'http://gate.example:3128')
    const { request, asked } = network({})
    let said = ''
    const { to } = counted()
    const ending = download(LINK, to, { maxBytes: 1000, request }).catch((error: Error) => {
      said = error.message
    })
    await until(() => asked.length > 0)
    vi.advanceTimersByTime(29_999)
    await new Promise((go) => setImmediate(go))
    expect(said).toBe('')
    vi.advanceTimersByTime(1)
    await ending
    expect(said).toBe(
      `${SILENT} This computer is set to use a proxy, and live-mix does not go through one.`,
    )
  })

  it('is waited for 30 seconds from the last that came of it', async () => {
    const body = new PassThrough()
    const { request } = network({ [HERE]: { body } })
    let answer: (() => void) | undefined
    const late: Request = (options, answered) =>
      request(options, (came) => {
        answer = () => {
          answered(came)
        }
      })
    const { file, to } = counted()
    const asking = download(LINK, to, { maxBytes: 1000, request: late })
    const ended = expect(asking).rejects.toThrow(SILENT)
    await until(() => answer !== undefined)
    vi.advanceTimersByTime(29_999)
    answer?.()
    await new Promise((go) => setImmediate(go))
    vi.advanceTimersByTime(29_999)
    for (const bytes of [10, 20, 30]) {
      body.write(new Uint8Array(10))
      await until(() => file.bytes === bytes)
      vi.advanceTimersByTime(29_999)
    }
    vi.advanceTimersByTime(1)
    await ended
  })

  /** Has some bytes come every so many seconds, as often as it is asked, and says what became of them. */
  async function trickling(bytes: number, everySec: number, times: number, all?: number) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
    const body = new PassThrough()
    const headers: Record<string, string> =
      all === undefined ? {} : { 'content-length': String(all) }
    const { request } = network({ [HERE]: { headers, body } })
    const { file, to } = counted()
    let said: string | undefined
    const taking = download(LINK, to, { maxBytes: 1e6, request }).then(
      (came) => (said = `${came.bytes} bytes have come`),
      (error: Error) => (said = error.message),
    )
    for (let i = 1; i <= times && said === undefined; i += 1) {
      body.write(new Uint8Array(bytes))
      await until(() => file.bytes === i * bytes)
      await new Promise((go) => setImmediate(go))
      vi.advanceTimersByTime(everySec * 1000)
    }
    body.end()
    return taking
  }

  it('is not waited for either where it sends a byte now and then, and is never silent', async () => {
    expect(await trickling(1, 5, 1000)).toBe(
      'files.example sends less than 60,000 bytes in 60 seconds, which is too slow to be waited for. Try it again later.',
    )
    // A slow line, and a small file that is all there by then.
    expect(await trickling(20_000, 15, 40)).toBe('800000 bytes have come')
    expect(await trickling(10, 21, 4, 40)).toBe('40 bytes have come')
  })
})

describe('the connection itself', () => {
  // The one place where a socket is opened, to a server of this test on this
  // machine. A list that allows it is handed in under the options, where no
  // caller of `takeIn` can.
  const HERE_ALONE: Internet = {
    lookup: (): Promise<LookupAddress[]> => Promise.resolve([{ address: '127.0.0.1', family: 4 }]),
    allows: () => true,
  }

  async function served(answer: RequestListener, use: (port: number) => Promise<void>) {
    const server = createServer(answer).listen(0, '127.0.0.1')
    await new Promise((ready) => server.once('listening', ready))
    try {
      await use((server.address() as AddressInfo).port)
    } finally {
      await new Promise((closed) => server.close(closed))
    }
  }

  async function fetched(port: number, maxBytes = 100_000, signal?: AbortSignal) {
    const path = join(base, 'fetched')
    const to = await open(path, 'w')
    try {
      // The name is in no list of names, so only what is handed in leads anywhere.
      const { bytes } = await download(
        `https://nobody.example:${port}/9f3c7a`,
        to,
        { maxBytes, signal, request: overHttp },
        HERE_ALONE,
      )
      return { bytes, file: new Uint8Array(await readFile(path)) }
    } finally {
      await to.close()
    }
  }

  it('goes to the address that was looked up, and tells nothing of this computer', async () => {
    const sound = wav()
    let heard: string[] = []
    await served(
      (asked, answer) => {
        heard = asked.rawHeaders
        answer.end(sound)
      },
      async (port) => {
        expect(await fetched(port)).toEqual({ bytes: sound.length, file: sound })
        expect(heard).toEqual([
          'User-Agent',
          'live-mix',
          'Accept',
          '*/*',
          'Host',
          `nobody.example:${port}`,
          'Connection',
          'close',
        ])
      },
    )
  })

  it('is said to have ended when it ends before the file does', async () => {
    await served(
      (_asked, answer) => {
        answer.writeHead(200, { 'content-length': 1000 })
        answer.write(new Uint8Array(10), () => answer.socket?.destroy())
      },
      async (port) => {
        await expect(fetched(port)).rejects.toThrow(
          /^nobody\.example ended the connection before all of the file had come/,
        )
      },
    )
  })

  it('is closed when the work is called off before anything has come', async () => {
    const stop = new AbortController()
    let closed: Promise<unknown> = Promise.resolve()
    await served(
      (asked) => {
        closed = new Promise((done) => asked.socket.once('close', done))
        stop.abort(new Error('Called off.'))
      },
      async (port) => {
        await expect(fetched(port, 50_000, stop.signal)).rejects.toThrow(/^Called off\.$/)
        await closed
      },
    )
  })

  it.each([
    ['more comes than is taken', 200, /is larger than 50,000 bytes/],
    ['the answer is no', 403, /answered 403/],
    ['it leads on to nothing that is followed', 302, /one that does not begin with https/],
  ])('is closed as soon as %s, however much is still to come', async (_what, status, why) => {
    let closed: Promise<unknown> = Promise.resolve()
    await served(
      (asked, answer) => {
        closed = new Promise((done) => asked.socket.once('close', done))
        answer.writeHead(status, { location: 'http://nobody.example' })
        const more = () => {
          while (answer.write(new Uint8Array(10_000)));
        }
        answer.on('drain', more).on('error', () => undefined)
        more()
      },
      async (port) => {
        await expect(fetched(port, 50_000)).rejects.toThrow(why)
        await closed
      },
    )
  })
})
