// Calls that take their time: they run side by side, the client that wants to
// hears how far each one is, and one that is cancelled or left behind is ended
// with nothing more said of it. The tool here runs until the test ends it.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type ToolHost } from '../../headless/tools/host'
import { type HeadlessTool, type ToolAnswer, type ToolRun } from '../../headless/tools/tool'
import { mcpServer } from '../mcp'

/** What each request of a client of 2026-07-28 carries. */
const META = {
  'io.modelcontextprotocol/protocolVersion': '2026-07-28',
  'io.modelcontextprotocol/clientCapabilities': {},
}

/** A message as a client reads it, with what the tests look at in it. */
interface Sent {
  id: unknown
  method: string
  params: { progressToken: unknown; progress: number; message: string }
  result: { content: { text: string }[] }
}

/** One run of the slow tool, as it sees it. */
interface Run extends ToolRun {
  finish: (answer: ToolAnswer) => void
  fail: (error: Error) => void
}

/** A server with a quick tool and a slow one whose client has begun, and everything it has sent since. */
function serve() {
  const sent: Sent[] = []
  const runs: Run[] = []
  const about = { title: '', description: '', input: { type: 'object' }, reach: 'write' } as const
  const tools: HeadlessTool[] = [
    { ...about, name: 'quick', run: async () => ({ text: 'here' }) },
    {
      ...about,
      name: 'slow',
      run: (_args, _host, run) =>
        new Promise((finish, fail) => runs.push({ ...run, finish, fail })),
    },
  ]
  const host = {} as ToolHost
  const server = mcpServer({ tools, host, instructions: '', version: '1' }, (message) => {
    sent.push(JSON.parse(JSON.stringify(message)) as Sent)
  })
  const tell = (method: string, params?: unknown): void =>
    server.take({ jsonrpc: '2.0', method, params })
  const ask = (id: unknown, method: string, params?: unknown): void =>
    server.take({ jsonrpc: '2.0', id, method, params })
  ask('begin', 'initialize', { protocolVersion: '2025-11-25' })
  sent.length = 0
  return {
    ...{ sent, runs, ask, tell, close: server.close },
    /** Calls the slow tool, and answers with how it sees its run. */
    call(id: unknown, progressToken?: unknown): Run {
      ask(id, 'tools/call', { name: 'slow', _meta: { progressToken } })
      return runs[runs.length - 1]
    },
    cancel: (requestId: unknown): void => tell('notifications/cancelled', { requestId }),
    /** What was told of how far calls are. */
    told: () =>
      sent.filter(({ method }) => method === 'notifications/progress').map(({ params }) => params),
  }
}

/** The result of a call that answered with this text. */
const result = (text: string) => ({ content: [{ type: 'text', text }], isError: false })

/** Lets everything that is ready to go on do so. */
const settled = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})

afterEach(() => {
  expect(vi.getTimerCount()).toBe(0)
  vi.useRealTimers()
})

describe('a call that takes its time', () => {
  it('holds up nothing: a ping, a list and another call are answered while it runs', async () => {
    const { sent, ask, call } = serve()
    const run = call(1)
    ask(2, 'ping')
    ask(3, 'tools/list')
    expect(sent.map(({ id }) => id)).toEqual([2, 3])
    ask(4, 'tools/call', { name: 'quick' })
    await settled()
    expect(sent.slice(2)).toEqual([{ jsonrpc: '2.0', id: 4, result: result('here') }])
    run.finish({ text: 'done' })
    await settled()
    expect(sent.slice(3)).toEqual([{ jsonrpc: '2.0', id: 1, result: result('done') }])
  })

  it('runs beside others of its kind, and each is answered when it is done', async () => {
    const { sent, call } = serve()
    const first = call('first')
    const second = call('second')
    second.finish({ text: 'the second' })
    await settled()
    first.finish({ text: 'the first' })
    await settled()
    expect(sent.map(({ id, result }) => [id, result.content[0].text])).toEqual([
      ['second', 'the second'],
      ['first', 'the first'],
    ])
  })

  it('keeps its id to itself until it is answered', async () => {
    const { sent, ask, call, runs } = serve()
    const first = call(1)
    ask(1, 'tools/call', { name: 'slow' })
    ask(1, 'ping')
    const error = { code: -32600, message: expect.stringContaining('1') }
    expect(sent).toEqual([
      { jsonrpc: '2.0', id: 1, error },
      { jsonrpc: '2.0', id: 1, error },
    ])
    expect(runs).toHaveLength(1)
    first.finish({ text: 'done' })
    await settled()
    ask(1, 'ping')
    expect(sent.slice(2)).toEqual([
      { jsonrpc: '2.0', id: 1, result: result('done') },
      { jsonrpc: '2.0', id: 1, result: {} },
    ])
  })
})

describe('how far a call is', () => {
  it.each([
    ['a client of before', {}],
    ['a client of 2026-07-28', META],
  ])('is told to %s that gave a token for it, at once and in the words of the tool', (_, meta) => {
    const { sent, ask, runs, cancel } = serve()
    ask(1, 'tools/call', { name: 'slow', _meta: { ...meta, progressToken: 'a token' } })
    runs[0].onProgress?.(0.25, '2 of 8 parts')
    expect(sent).toEqual([
      {
        jsonrpc: '2.0',
        method: 'notifications/progress',
        params: { progressToken: 'a token', progress: 0.25, total: 1, message: '2 of 8 parts' },
      },
    ])
    cancel(1)
  })

  it('is told of each call under its own token, 0 among them', () => {
    const { told, call, cancel } = serve()
    const first = call(1, 0)
    const second = call(2, 1)
    second.onProgress?.(0.5, 'b')
    first.onProgress?.(0.1, 'a')
    expect(told().map(({ progressToken, message }) => [progressToken, message])).toEqual([
      [1, 'b'],
      [0, 'a'],
    ])
    cancel(1)
    cancel(2)
  })

  it.each([undefined, null, {}, true])('is not told under what is no token: %j', async (token) => {
    const { sent, call } = serve()
    const run = call(1, token)
    run.onProgress?.(0.5, 'half')
    run.finish({ text: 'done' })
    await settled()
    expect(sent).toEqual([{ jsonrpc: '2.0', id: 1, result: result('done') }])
  })

  it('is told about four times a second however often the tool says it, and once more at the end', async () => {
    const { sent, told, call } = serve()
    const run = call(1, 'token')
    for (let ms = 1; ms <= 1100; ms += 1) {
      run.onProgress?.(ms / 1100, `${ms} of 1100`)
      vi.advanceTimersByTime(1)
    }
    expect(told().length).toBeGreaterThanOrEqual(4)
    expect(told().length).toBeLessThanOrEqual(5)
    run.finish({ text: 'done' })
    await settled()
    const last = { progressToken: 'token', progress: 1, total: 1, message: '1100 of 1100' }
    expect(sent.slice(-2)).toEqual([
      { jsonrpc: '2.0', method: 'notifications/progress', params: last },
      { jsonrpc: '2.0', id: 1, result: result('done') },
    ])
    const steps = told().map(({ progress }) => progress)
    expect(steps).toEqual([...new Set(steps)].sort((a, b) => a - b))
  })

  it('is told when its turn comes, though the tool says nothing more', () => {
    const { told, call, cancel } = serve()
    const run = call(1, 'token')
    run.onProgress?.(0.1, 'a')
    run.onProgress?.(0.2, 'b')
    run.onProgress?.(0.3, 'c')
    run.onProgress?.(0.3, 'd')
    expect(told().map(({ message }) => message)).toEqual(['a'])
    vi.advanceTimersByTime(1000)
    expect(told().map(({ message }) => message)).toEqual(['a', 'd'])
    cancel(1)
  })

  it('only ever rises, whatever the tool says', async () => {
    const { told, call } = serve()
    const run = call(1, 'token')
    for (const done of [0, 0.5, 0.4, 0.5, NaN, -1, 0.7, 0.6, 0.7]) {
      run.onProgress?.(done, 'on the way')
      vi.advanceTimersByTime(1000)
    }
    // The first of these is told at once, and what comes after it has to wait.
    for (const done of [0.8, 0.95, 0.9]) run.onProgress?.(done, 'nearly')
    run.finish({ text: 'done' })
    await settled()
    expect(told().map(({ progress }) => progress)).toEqual([0, 0.5, 0.7, 0.8, 0.95])
  })

  it('is not told once the call is answered', async () => {
    const { sent, call } = serve()
    const run = call(1, 'token')
    run.onProgress?.(0.1, 'a')
    run.finish({ text: 'done' })
    await settled()
    run.onProgress?.(0.9, 'too late')
    vi.advanceTimersByTime(1000)
    expect(sent.map(({ id, params }) => id ?? params.message)).toEqual(['a', 1])
  })
})

describe('a call that is cancelled', () => {
  it.each(['finishes', 'fails'])('is ended, and nothing is said when it %s', async (how) => {
    const { sent, call, cancel } = serve()
    const run = call(1, 'token')
    expect(run.signal?.aborted).toBe(false)
    run.onProgress?.(0.1, 'a')
    run.onProgress?.(0.2, 'b')
    cancel(1)
    expect(run.signal?.aborted).toBe(true)
    vi.advanceTimersByTime(1000)
    run.onProgress?.(0.9, 'too late')
    if (how === 'finishes') run.finish({ text: 'done' })
    else run.fail(new Error('it was ended'))
    await settled()
    expect(sent.map(({ params }) => params?.message)).toEqual(['a'])
  })

  it('is silent at once, whatever its tool says as it is ended', () => {
    const { sent, call, cancel } = serve()
    const run = call(1, 'token')
    run.signal?.addEventListener('abort', () => run.onProgress?.(0.5, 'on its way out'))
    cancel(1)
    expect(sent).toEqual([])
  })

  it('is the one that was named, and only while it runs', async () => {
    const { sent, call, cancel, tell } = serve()
    cancel(1)
    const first = call(1)
    const second = call('1')
    cancel('1')
    cancel('1')
    cancel(2)
    cancel(null)
    tell('notifications/cancelled')
    tell('notifications/cancelled', [1])
    tell('notifications/something-else', { requestId: 1 })
    expect([first, second].map(({ signal }) => signal?.aborted)).toEqual([false, true])
    first.finish({ text: 'done' })
    await settled()
    cancel(1)
    expect(sent).toEqual([{ jsonrpc: '2.0', id: 1, result: result('done') }])
    expect(first.signal?.aborted).toBe(false)
  })

  it('answers nothing in the place of a later one with its id', async () => {
    const { sent, call, cancel, ask } = serve()
    const first = call(1)
    cancel(1)
    const second = call(1)
    first.finish({ text: 'of the first' })
    await settled()
    expect(sent).toEqual([])
    cancel(1)
    expect(second.signal?.aborted).toBe(true)
    ask(1, 'ping')
    expect(sent).toEqual([{ jsonrpc: '2.0', id: 1, result: {} }])
  })
})

describe('a client that is gone', () => {
  it('has what it asked for ended, and is sent nothing more', async () => {
    const { sent, ask, call, close } = serve()
    const runs = [call(1, 'token'), call(2)]
    runs[0].onProgress?.(0.1, 'a')
    runs[0].onProgress?.(0.2, 'b')
    close()
    expect(runs.map(({ signal }) => signal?.aborted)).toEqual([true, true])
    vi.advanceTimersByTime(1000)
    runs[0].onProgress?.(0.3, 'c')
    runs[0].finish({ text: 'done' })
    runs[1].fail(new Error('it was ended'))
    ask(3, 'ping')
    ask(4, 'tools/call', { name: 'quick' })
    await settled()
    expect(sent.map(({ params }) => params?.message)).toEqual(['a'])
  })
})
