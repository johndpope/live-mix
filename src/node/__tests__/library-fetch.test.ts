// A library from a link: one archive that becomes a folder with everything in it,
// or no folder at all. The library and the network are made up here.

import { EventEmitter } from 'node:events'
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  readlink,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { type ClientRequest, type IncomingMessage, type RequestOptions } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough, Readable } from 'node:stream'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type Request } from '../library/download'
import { fetchLibrary, type FetchProgress, type PublishedLibrary } from '../library/fetch-library'
import { unpack } from '../library/unpack/index'

// It unpacks as ever, and what it was handed is kept.
vi.mock('../library/unpack/index', { spy: true })

const names = vi.hoisted(() => new Map<string, string>())

vi.mock('node:dns/promises', () => ({
  lookup: async (host: string) => [{ address: names.get(host), family: 4 }],
}))

/** A library that nobody made. */
const TOY: PublishedLibrary = {
  name: 'Toy Piano',
  page: 'https://makers.example/toy-piano.html',
  address: 'https://makers.example/files/a-key/toy-piano.tar.gz',
  credit: 'Toy Piano by Nobody, CC BY 4.0',
}

/** A tar archive with a file for each name, in gzip. */
function archiveOf(files: Record<string, string>): Uint8Array {
  const blocks = Object.entries(files).flatMap(([name, content]) => {
    const header = Buffer.alloc(512)
    const octal = (value: number, width: number) => value.toString(8).padStart(width, '0')
    header.write(name, 0)
    header.write(`${octal(0o644, 7)}\0${octal(0, 7)}\0${octal(0, 7)}\0`, 100)
    header.write(`${octal(content.length, 11)}\0${octal(0, 11)}\0${' '.repeat(8)}0`, 124)
    header.write('ustar\x0000', 257)
    header.write(
      `${octal(
        header.reduce((sum, byte) => sum + byte, 0),
        6,
      )}\0 `,
      148,
    )
    const body = Buffer.alloc(Math.ceil(content.length / 512) * 512)
    body.write(content)
    return [header, body]
  })
  return gzipSync(Buffer.concat([...blocks, Buffer.alloc(1024)]))
}

const FILES = {
  'Toy Piano/Toy Piano.sfz': '<region> sample=Samples\\C4.wav',
  'Toy Piano/Samples/C4.wav': 'the sound of a C',
  'Toy Piano/Samples/G4.wav': 'and of a G',
}

interface Answer {
  readonly status?: number
  readonly headers?: Record<string, string>
  readonly body?: Iterable<Uint8Array> | AsyncIterable<Uint8Array>
}

/** A `request` that gives every address the same answer. */
function network({ status = 200, headers = {}, body = [] }: Answer) {
  const asked: RequestOptions[] = []
  const request: Request = (options, answered) => {
    asked.push(options)
    const end = () => {
      const stream = body instanceof Readable ? body : Readable.from(body)
      const came = Object.assign(stream, { statusCode: status, headers })
      queueMicrotask(() => {
        answered(came as unknown as IncomingMessage)
      })
    }
    const asking = Object.assign(new EventEmitter(), { end, destroy() {} })
    return asking as unknown as ClientRequest
  }
  return { request, asked }
}

let into: string

/** What in the folder of a test is still open. Linux tells it, and other systems are not asked. */
async function stillOpen(): Promise<string[]> {
  const all = await readdir('/proc/self/fd').catch(() => [])
  const paths = await Promise.all(all.map((at) => readlink(`/proc/self/fd/${at}`).catch(() => '')))
  return paths.filter((path) => path.startsWith(into))
}

beforeEach(async () => {
  into = await mkdtemp(join(tmpdir(), 'live-mix-fetch-'))
  names.set('makers.example', '93.184.216.34')
})

afterEach(async () => {
  const unclosed = await stillOpen()
  await rm(into, { recursive: true })
  expect(unclosed).toEqual([])
})

describe('fetching a library', () => {
  it('makes a folder of what is in its archive, with whom to name beside the files', async () => {
    const archive = archiveOf(FILES)
    const { request, asked } = network({ body: [archive.slice(0, 100), archive.slice(100)] })
    const { folder, files, bytes, left } = await fetchLibrary(TOY, { into, request })
    expect(folder).toBe(join(into, 'Toy Piano'))
    expect(await readdir(into)).toEqual(['Toy Piano'])
    expect((await readdir(folder)).sort()).toEqual(['Samples', 'Toy Piano.sfz', 'credit.txt'])
    expect(await readFile(join(folder, 'Samples', 'C4.wav'), 'utf8')).toBe('the sound of a C')
    expect(await readFile(join(folder, 'Samples', 'G4.wav'), 'utf8')).toBe('and of a G')
    const credit = await readFile(join(folder, 'credit.txt'), 'utf8')
    expect(credit).toContain(`Toy Piano is from ${TOY.page}\n`)
    expect(credit).toMatch(/^Wherever it is heard, say: Toy Piano by Nobody, CC BY 4\.0$/m)
    expect(credit).not.toContain('a-key')
    const all = Object.values(FILES).join('') + credit
    expect({ files, bytes, left }).toEqual({ files: 4, bytes: all.length, left: [] })
    expect(asked.map(({ host, path }) => `https://${host}${path}`)).toEqual([TOY.address])
  })

  it('tells how far it is, first with the fetching and then with the unpacking', async () => {
    const archive = archiveOf(FILES)
    const told: FetchProgress[] = []
    const { length } = archive
    const body = [archive.slice(0, 100), archive.slice(100)]
    const onProgress = (progress: FetchProgress) => told.push(progress)
    const headers = { 'content-length': String(length) }
    await fetchLibrary(TOY, { into, ...network({ headers, body }), onProgress })
    expect(told.slice(0, 2)).toEqual([
      { doing: 'fetching', done: 100, total: length },
      { doing: 'fetching', done: length, total: length },
    ])
    expect(told.at(-1)).toEqual({ doing: 'unpacking', done: length, total: length })

    told.length = 0
    await fetchLibrary({ ...TOY, name: 'Unsaid' }, { into, ...network({ body }), onProgress })
    expect(told[0]).toEqual({ doing: 'fetching', done: 100, total: 0 })
  })

  it('says what was left out of the archive, and counts no hidden file', async () => {
    const more = { '../outside.wav': 'not here', 'Toy Piano/.DS_Store': 'of no use to anybody' }
    const { request } = network({ body: [archiveOf({ ...FILES, ...more })] })
    const { left, files } = await fetchLibrary(TOY, { into, request })
    expect(left).toEqual([expect.stringContaining('outside.wav')])
    expect(files).toBe(4)
  })

  it('keeps a credit.txt that the makers put in themselves', async () => {
    const { request } = network({
      body: [archiveOf({ ...FILES, 'Toy Piano/credit.txt': 'Thanks to all.' })],
    })
    const { folder } = await fetchLibrary(TOY, { into, request })
    const credit = await readFile(join(folder, 'credit.txt'), 'utf8')
    expect(credit).toMatch(/^Thanks to all\.\n/)
    expect(credit).toMatch(/^Wherever it is heard, say: Toy Piano by Nobody, CC BY 4\.0$/m)
  })

  it('says on one line whom to name, whatever it was handed', async () => {
    const { request } = network({ body: [archiveOf(FILES)] })
    const library = { ...TOY, credit: ' Toy Piano\nby Nobody ' }
    const { folder } = await fetchLibrary(library, { into, request })
    const credit = await readFile(join(folder, 'credit.txt'), 'utf8')
    expect(credit).toMatch(/^Wherever it is heard, say: Toy Piano by Nobody$/m)
  })

  it('asks for nothing where a report would not repeat all that is to be said', async () => {
    const { request, asked } = network({ body: [archiveOf(FILES)] })
    const credit = `Toy Piano by Nobody. ${'It was made at home. '.repeat(30)}CC BY 4.0`
    await expect(fetchLibrary({ ...TOY, credit }, { into, request })).rejects.toThrow(
      '"Toy Piano" could not be fetched. What its makers want said is 660 letters long, and 500 is the most that is repeated.',
    )
    expect(asked).toEqual([])
    expect(await readdir(into)).toEqual([])
  })

  it('gives its folder a name that every disk takes, without the ending of the archive', async () => {
    for (const [name, folder] of [
      ['../../etc/Toy: Piano.tar.gz', 'etc Toy Piano'],
      ['Kicks.zip', 'Kicks'],
      ['con', 'con library'],
      ['???', 'library'],
    ]) {
      const { request } = network({ body: [archiveOf(FILES)] })
      const fetched = await fetchLibrary({ ...TOY, name }, { into, request })
      expect(fetched.folder).toBe(join(into, folder))
    }
  })

  it('is not begun a second time while the first goes on', async () => {
    const archive = archiveOf(FILES)
    let second = ''
    async function* meanwhile() {
      yield archive.slice(0, 100)
      second = await fetchLibrary(TOY, { into, ...network({}) }).then(() => 'It came.', String)
      yield archive.slice(100)
    }
    const first = await fetchLibrary(TOY, { into, ...network({ body: meanwhile() }) })
    expect(second).toMatch(/"Toy Piano" is being fetched already\./)
    expect(second).toContain(first.folder)
    expect(first.files).toBe(4)
  })

  it('is whole when two programs fetch it into one folder at the same time', async () => {
    const files = Object.fromEntries(
      Array.from({ length: 60 }, (_, i) => [`Toy Piano/${i % 6}/${i}.wav`, `sound ${i}`]),
    )
    const answer = () => ({ into, ...network({ body: [archiveOf(files)] }) })
    // By another name of the folder it is, for all that this process knows, another one.
    const alias = `${into}-alias`
    await symlink(into, alias)
    try {
      let second: Promise<unknown> | undefined
      const onProgress = ({ doing }: FetchProgress) => {
        if (doing === 'unpacking') second ??= fetchLibrary(TOY, { ...answer(), into: alias })
      }
      const first = fetchLibrary(TOY, { ...answer(), onProgress })
      const ends = [await first.catch(() => 'failed'), await second?.catch(() => 'failed')]
      expect(ends).not.toEqual(['failed', 'failed'])
      expect(await readdir(into)).toEqual(['Toy Piano'])
      const there = await readdir(join(into, 'Toy Piano'), { recursive: true })
      expect(there.filter((name) => name.endsWith('.wav'))).toHaveLength(60)
    } finally {
      await rm(alias)
    }
  })

  it('leaves a folder as it is that has its name', async () => {
    const mine = join(into, 'Toy Piano')
    await mkdir(mine)
    await writeFile(join(mine, 'mine.wav'), 'a sound of my own')
    const { request, asked } = network({ body: [archiveOf(FILES)] })
    await expect(fetchLibrary(TOY, { into, request })).rejects.toThrow(
      `There is a folder of that name already, ${mine}. Use what is in it`,
    )
    expect(asked).toEqual([])
    expect(await readdir(mine)).toEqual(['mine.wav'])
  })
})

describe('a library that does not come', () => {
  async function failed(answer: Answer, library = TOY): Promise<string> {
    const { request } = network(answer)
    const error: unknown = await fetchLibrary(library, { into, request }).catch(
      (error: unknown) => error,
    )
    if (!(error instanceof Error)) throw new Error('It came.')
    expect(await readdir(into)).toEqual([])
    return error.message
  }

  it('is said with its name, the reason, and where its makers publish it', async () => {
    const said = await failed({ status: 404 })
    expect(said).toMatch(/^"Toy Piano" could not be fetched\. makers\.example answered 404/)
    expect(said).toMatch(/Its makers publish it at https:\/\/makers\.example\/toy-piano\.html\.$/)
    const unsaid = await failed({ status: 404 }, { name: 'Toy', address: TOY.address })
    expect(unsaid).not.toContain('publish')
  })

  it('is said without the link to it, which can be a key', async () => {
    for (const answer of [{ status: 404 }, { body: [Buffer.from('nothing')] }]) {
      expect(await failed(answer)).not.toContain('a-key')
    }
  })

  it('is said in whole sentences when the words are those of the system', async () => {
    await writeFile(join(into, 'file'), '')
    await expect(
      fetchLibrary(TOY, { into: join(into, 'file'), ...network({ body: [archiveOf(FILES)] }) }),
    ).rejects.toThrow(/ EEXIST: [^.]*'[^']*'\. Its makers publish it at https:[^ ]*\.$/)
  })

  it('leaves nothing when its archive is damaged', async () => {
    const archive = archiveOf(FILES)
    expect(await failed({ body: [archive.slice(0, archive.length / 2)] })).toMatch(/archive/)
    expect(await failed({ body: [Buffer.from('<html>Moved</html>')] })).toMatch(/no archive/)
  })

  it('leaves nothing when its credit cannot be written beside its files', async () => {
    // Here since a folder has that name. A disk that is full just then would do the same.
    const files = { ...FILES, 'Toy Piano/credit.txt/more.wav': 'a sound' }
    expect(await failed({ body: [archiveOf(files)] })).toMatch(/EISDIR/)
  })

  it('is held to where a link may lead', async () => {
    names.set('makers.example', '192.168.1.5')
    expect(await failed({ body: [archiveOf(FILES)] })).toMatch(/not on the public internet/)
    expect(await failed({}, { ...TOY, address: 'http://makers.example/toy.zip' })).toMatch(/https:/)
  })

  it('is no larger than it may be, which is 4 GB when nothing is said', async () => {
    const endless = (function* () {
      for (;;) yield new Uint8Array(500)
    })()
    const held = fetchLibrary(TOY, { into, maxBytes: 2000, ...network({ body: endless }) })
    await expect(held).rejects.toThrow(/larger than 2,000 bytes/)
    const size = (bytes: number) => ({ headers: { 'content-length': String(bytes) } })
    expect(await failed(size(4 * 2 ** 30 + 1))).toMatch(/larger than 4,096 MB/)
    const { request } = network({ ...size(4 * 2 ** 30), body: [archiveOf(FILES)] })
    expect((await fetchLibrary(TOY, { into, request })).files).toBe(4)
  })

  it('may grow to 1 GB and to 100,000 files from a small archive, and no further', async () => {
    await fetchLibrary(TOY, { into, ...network({ body: [archiveOf(FILES)] }) })
    const most = { mostBytes: 2 ** 30, mostFiles: 100_000 }
    expect(vi.mocked(unpack).mock.lastCall?.[2]).toMatchObject(most)
  })

  it.each(['fetching', 'unpacking'])(
    'leaves nothing when it is called off while %s',
    async (at) => {
      const stop = new AbortController()
      const archive = archiveOf(FILES)
      const body = new PassThrough()
      body.write(archive.slice(0, 100))
      // While it is fetched the rest never comes, so nothing else can end it.
      if (at === 'unpacking') body.end(archive.slice(100))
      const onProgress = ({ doing }: FetchProgress) => {
        if (doing === at) stop.abort(new Error('Called off.'))
      }
      await expect(
        fetchLibrary(TOY, { into, ...network({ body }), onProgress, signal: stop.signal }),
      ).rejects.toThrow(/^Called off\.$/)
      expect(await readdir(into)).toEqual([])
    },
  )

  it('leaves one folder when the computer stops, with a name that nobody takes for the library, and the next try clears that and nothing else', async () => {
    const kept = await mkdtemp(join(tmpdir(), 'live-mix-fetch-'))
    const archive = archiveOf(FILES)
    // What is on the disk in the middle of a fetch is what a stop then leaves.
    async function* looked() {
      yield archive.slice(0, 100)
      while ((await readdir(into)).length === 0) await new Promise((go) => setImmediate(go))
      await cp(into, kept, { recursive: true })
      yield archive.slice(100)
    }
    try {
      await fetchLibrary(TOY, { into, ...network({ body: looked() }) })
      const there = await readdir(kept)
      expect(there).toHaveLength(1)
      expect(there[0]).toMatch(/^\./)
      await writeFile(join(kept, there[0], 'half.wav'), 'half of a sound')
      await mkdir(join(kept, there[0], 'files'), { recursive: true })
      await writeFile(join(kept, there[0], 'files', 'old.wav'), 'of the last time')
      const id = '0b9f6a3e-5f0e-4c43-9f43-6d7b9a3c1f20'
      const others = [`.Toy Organ.${id}.part`, `.Toy Piano.2.${id}.part`, '.Toy Piano.notes']
      for (const name of others) await mkdir(join(kept, name))

      const { folder } = await fetchLibrary(TOY, { into: kept, ...network({ body: [archive] }) })
      expect((await readdir(kept)).sort()).toEqual([...others, 'Toy Piano'].sort())
      expect((await readdir(folder)).sort()).toEqual(['Samples', 'Toy Piano.sfz', 'credit.txt'])
    } finally {
      await rm(kept, { recursive: true })
    }
  })
})
