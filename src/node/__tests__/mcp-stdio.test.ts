// The server on two streams, as a client on the same computer runs it: how
// messages are found in what comes in, what becomes of a line that cannot be
// read, what the log says, and how it ends. The last tests run it as a program
// of its own, whose standard output ends in ways no other stream does.

import { type ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough, type Readable, Writable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'

import { type ToolHost } from '../../headless/tools/host'
import { type HeadlessTool, type ToolAnswer } from '../../headless/tools/tool'
import { serveStdio } from '../mcp'

// Much else can be going on at the machine. A wait ends as soon as what it is for has come.
vi.setConfig({ testTimeout: 30_000 })
const until = (holds: () => unknown) => vi.waitFor(holds, { timeout: 20_000, interval: 5 })

const MB = 1024 * 1024

const META = {
  'io.modelcontextprotocol/protocolVersion': '2026-07-28',
  'io.modelcontextprotocol/clientCapabilities': {},
}

const ping = (id: unknown) => ({ jsonrpc: '2.0', id, method: 'ping' })
const pong = (id: unknown) => ({ jsonrpc: '2.0', id, result: {} })
const list = (id: unknown) => ({ ...ping(id), method: 'tools/list', params: { _meta: META } })
const call = (id: unknown, name: string, args?: object) => ({
  ...{ jsonrpc: '2.0', id, method: 'tools/call' },
  params: { _meta: META, name, arguments: args },
})

const lines = (...messages: object[]): string =>
  messages.map((message) => `${JSON.stringify(message)}\n`).join('')

/** The messages in what was written, each on a line. Throws where a line is no JSON. */
const messagesIn = (text: string): unknown[] =>
  text
    .split('\n')
    .slice(0, -1)
    .map((line): unknown => JSON.parse(line))

/** Frees what nothing holds any more. */
function collectGarbage(): void {
  setFlagsFromString('--expose-gc')
  const collect = runInNewContext('gc') as () => void
  collect()
}

/** Everything that has come out of a stream. */
function textOf(stream: Readable): () => string {
  let text = ''
  stream.setEncoding('utf8').on('data', (chunk: string) => (text += chunk))
  return () => text
}

/** Lets everything that is ready to go on do so. */
async function settled(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) await new Promise((resolve) => setImmediate(resolve))
}

/** A server on streams of the test, with a tool that runs until the test ends it and one that throws what it is sent. */
function serve(output: Writable = new PassThrough()) {
  const runs: { signal?: AbortSignal; finish: (answer: ToolAnswer) => void }[] = []
  const about = { title: '', description: '', input: { type: 'object' }, reach: 'read' } as const
  const tools: HeadlessTool[] = [
    {
      ...about,
      name: 'slow',
      run: (_args, _host, { signal }) => new Promise((finish) => runs.push({ signal, finish })),
    },
    {
      ...about,
      name: 'break',
      run: async (args) => {
        throw new Error(JSON.stringify(args))
      },
    },
  ]
  const input = new PassThrough()
  const log = new PassThrough()
  const logged = textOf(log)
  const written = output instanceof PassThrough ? textOf(output) : () => ''
  const ended = vi.fn()
  const options = { tools, host: {} as ToolHost, instructions: '', version: '1' }
  const end = serveStdio(options, { input, output, log }).then(ended)
  return {
    ...{ input, output, runs, logged, ended, end },
    sent: () => messagesIn(written()),
  }
}

describe('the lines that come in', () => {
  const text = Buffer.from(
    `${JSON.stringify(ping(1))}\n${JSON.stringify(ping('🎹'))}\r\n\n \r\n${JSON.stringify(ping(3))}\n`,
  )
  const inTheCharacter = text.indexOf('🎹') + 2

  it.each([
    ['in one piece', [text]],
    ['byte by byte', [...text].map((byte) => Buffer.from([byte]))],
    [
      'cut in the middle of a character',
      [text.subarray(0, inTheCharacter), text.subarray(inTheCharacter)],
    ],
  ])('are read as the messages they are when they come %s', async (_, chunks) => {
    const { input, sent } = serve()
    for (const chunk of chunks) input.write(chunk)
    await until(() => expect(sent()).toHaveLength(3))
    expect(sent()).toEqual([pong(1), pong('🎹'), pong(3)])
  })

  it.each(['hello', '{"jsonrpc":"2.0","id":1,"method":', '{"id":1}{"id":2}'])(
    'are answered when they are no JSON, and the next one is read: %s',
    async (line) => {
      const { input, sent } = serve()
      input.write(`${line}\n${lines(ping(2))}`)
      await until(() => expect(sent()).toHaveLength(2))
      const error = { code: -32700, message: expect.stringContaining('JSON') }
      expect(sent()).toEqual([{ jsonrpc: '2.0', error }, pong(2)])
    },
  )

  it('are refused when they are longer than 32 MB, without waiting for their end', async () => {
    const { input, sent } = serve()
    const most = Buffer.alloc(32 * MB, ' ')
    most.write(JSON.stringify(ping(1)))
    input.write(most)
    input.write('\n')
    input.write(most)
    input.write(' ')
    await until(() => expect(sent()).toHaveLength(2))
    const error = { code: -32600, message: expect.stringContaining('32 MB') }
    expect(sent()).toEqual([pong(1), { jsonrpc: '2.0', error }])
    input.write(most)
    input.write(`\n${lines(ping(2))}`)
    await until(() => expect(sent()).toHaveLength(3))
    expect(sent()[2]).toEqual(pong(2))
  })

  it('are not kept in memory once they are longer than 32 MB', async () => {
    const { input } = serve()
    // What a piece of a line is in, for as long as anything holds it.
    const pieces = Array.from({ length: 6 }, () => {
      const piece = Buffer.alloc(8 * MB, ' ')
      input.write(piece)
      return new WeakRef(piece.buffer)
    })
    await until(() => {
      collectGarbage()
      expect(pieces.filter((piece) => piece.deref()).length).toBe(0)
    })
  })

  it('are read and answered while a call runs', async () => {
    const { input, sent, runs } = serve()
    input.write(lines(call(1, 'slow'), ping(2)))
    await until(() => expect(sent()).toEqual([pong(2)]))
    runs[0].finish({ text: 'done' })
    await until(() => expect(sent()).toHaveLength(2))
    expect(sent()[1]).toMatchObject({ id: 1, result: { content: [{ text: 'done' }] } })
  })
})

describe('the log', () => {
  it('says that something went wrong and nothing of what was sent', async () => {
    const { input, sent, logged } = serve()
    const secret = 'moonlight'
    const _meta = { ...META, 'io.modelcontextprotocol/protocolVersion': secret }
    const reason = { requestId: 4, reason: secret }
    input.write(`{"${secret}": \n`)
    input.write(
      lines(
        { [secret]: secret },
        { ...list(secret), method: secret },
        { ...list(1), params: { _meta } },
        call(2, secret),
        call(3, 'break', { title: secret }),
        call(4, 'slow', { title: secret }),
        { jsonrpc: '2.0', method: 'notifications/cancelled', params: reason },
      ),
    )
    await until(() => expect(sent()).toHaveLength(6))
    expect(JSON.stringify(sent())).toContain(secret)
    expect(logged()).not.toContain(secret)
    expect(logged()).toMatch(/^(live-mix: a [^\n]+ \(-32\d{3}\)\n){5}$/)
  })
})

describe('the end', () => {
  it('comes when the input ends: what runs is ended, and nothing more is answered', async () => {
    const { input, sent, runs, end } = serve()
    input.write(lines(call(1, 'slow'), ping(2)))
    await until(() => expect(sent()).toHaveLength(1))
    input.end('{"jsonrpc":"2.0","id":3,"meth')
    await end
    expect(runs[0].signal?.aborted).toBe(true)
    runs[0].finish({ text: 'too late' })
    await settled()
    expect(sent()).toEqual([pong(2)])
  })

  it('waits for what was answered before to leave', async () => {
    const leaving: (() => void)[] = []
    const slow = new Writable({ write: (_chunk, _encoding, left) => void leaving.push(left) })
    const { input, end, ended } = serve(slow)
    input.end(lines(ping(1)))
    await until(() => expect(leaving).toHaveLength(1))
    await settled()
    expect(ended).not.toHaveBeenCalled()
    leaving[0]()
    await until(() => expect(leaving).toHaveLength(2))
    leaving[1]()
    await end
  })

  it('comes quietly when the input breaks off', async () => {
    const { input, sent, runs, end } = serve()
    input.write(lines(call(1, 'slow')))
    await until(() => expect(runs).toHaveLength(1))
    input.destroy(new Error('read EIO'))
    await end
    expect(runs[0].signal?.aborted).toBe(true)
    runs[0].finish({ text: 'too late' })
    await settled()
    expect(sent()).toEqual([])
  })

  it('comes quietly when the output breaks off, and nothing more is read', async () => {
    const { input, output, runs, logged, end } = serve()
    input.write(lines(call(1, 'slow')))
    await until(() => expect(runs).toHaveLength(1))
    output.destroy(new Error('write EPIPE'))
    await end
    expect(runs[0].signal?.aborted).toBe(true)
    input.write('hello\n')
    await settled()
    expect(logged()).toBe('')
  })
})

describe('as a program', () => {
  /** It says so in its log when its one tool is ended. Its list is more than a pipe holds. */
  const PROGRAM = `
    import { serveStdio } from '../mcp'

    const slow = {
      ...{ name: 'slow', title: '', input: { type: 'object' }, reach: 'read' },
      description: 'x'.repeat(500_000),
      run: (_args, _host, { signal }) =>
        new Promise(() => signal.addEventListener('abort', () => console.error('slow was ended'))),
    }
    await serveStdio({ tools: [slow], host: {}, instructions: '', version: '1' })
    process.exit(0)
  `
  let dist: string

  beforeAll(async () => {
    dist = await mkdtemp(join(tmpdir(), 'live-mix-mcp-'))
    const resolveDir = fileURLToPath(new URL('.', import.meta.url))
    await build({
      stdin: { contents: PROGRAM, loader: 'ts', resolveDir },
      outfile: join(dist, 'program.mjs'),
      ...{ bundle: true, format: 'esm', platform: 'node', target: 'es2022' },
    })
  })

  afterAll(() => rm(dist, { recursive: true }))

  function start() {
    const program = spawn(process.execPath, [join(dist, 'program.mjs')])
    // One that is still there has failed its test.
    onTestFinished(() => void program.kill('SIGKILL'))
    return { program, logged: textOf(program.stderr) }
  }

  const exitOf = async (program: ChildProcess): Promise<unknown> =>
    ((await once(program, 'exit')) as unknown[])[0]

  it('ends with its input, and what it answered before comes whole', async () => {
    const { program, logged } = start()
    const exit = exitOf(program)
    program.stdin.end(lines(list(1), call(2, 'slow')))
    // Nobody reads its output until it has ended what ran.
    await until(() => expect(logged()).toBe('slow was ended\n'))
    const written = textOf(program.stdout)
    expect(await exit).toBe(0)
    await until(() => expect(program.stdout.readableEnded).toBe(true))
    expect(messagesIn(written())).toEqual([expect.objectContaining({ id: 1 })])
    expect(written().length).toBeGreaterThan(500_000)
  })

  it('ends quietly when nobody reads its output any more', async () => {
    const { program, logged } = start()
    const exit = exitOf(program)
    program.stdin.write(lines(call(1, 'slow'), list(2)))
    await once(program.stdout, 'data')
    program.stdout.destroy()
    program.stdin.write(lines(list(3), list(4)))
    expect(await exit).toBe(0)
    expect(logged()).toBe('slow was ended\n')
  })

  it('goes on when nobody reads its log', async () => {
    const { program } = start()
    const exit = exitOf(program)
    const written = textOf(program.stdout)
    program.stderr.destroy()
    program.stdin.write('hello\n')
    await until(() => expect(messagesIn(written())).toHaveLength(1))
    program.stdin.end(lines(ping(1)))
    expect(await exit).toBe(0)
    await until(() => expect(program.stdout.readableEnded).toBe(true))
    expect(messagesIn(written())).toEqual([{ jsonrpc: '2.0', error: expect.anything() }, pong(1)])
  })
})
