// The server over which a model calls the tools: what clients of both
// generations are answered, what is said of a message that is none, and what
// becomes of a tool's answer. Each test hands it messages and reads what it
// sends as a client would read it.

import { describe, expect, it } from 'vitest'

import { type ToolHost } from '../../headless/tools/host'
import { HEADLESS_TOOLS } from '../../headless/tools/list'
import { type HeadlessTool, refused, type ToolAnswer } from '../../headless/tools/tool'
import { mcpServer } from '../mcp'

const HOST = { works: 'a stand-in' } as unknown as ToolHost

const VERSION = 'io.modelcontextprotocol/protocolVersion'
const CAPABILITIES = 'io.modelcontextprotocol/clientCapabilities'

/** What each request of a client of 2026-07-28 carries. */
const META = { [VERSION]: '2026-07-28', [CAPABILITIES]: {} }

/** What each result for one carries. */
const COMPLETE = {
  resultType: 'complete',
  _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'live-mix', version: '1.2.3' } },
}

/** A message as a client reads it, with what the tests look at in it. */
interface Sent {
  id: unknown
  result: { [name: string]: unknown; content: { text: string }[] }
  error: { code: number; message: string }
}

/** A made-up tool. It answers with the arguments it was handed, unless told otherwise. */
function tool(name: string, more: Partial<HeadlessTool> = {}): HeadlessTool {
  return {
    name,
    title: `The ${name} one`,
    description: `Answers as ${name} does.`,
    input: { type: 'object' },
    reach: 'read',
    run: async (args) => ({ text: JSON.stringify(args) }),
    ...more,
  }
}

const answering = (name: string, answer: ToolAnswer): HeadlessTool =>
  tool(name, { run: async () => answer })

/** A server with these tools, and everything it has sent. */
function serve(...tools: HeadlessTool[]) {
  const sent: Sent[] = []
  const options = { tools, host: HOST, instructions: 'Ask for one thing.', version: '1.2.3' }
  const { take } = mcpServer(options, (message) => {
    sent.push(JSON.parse(JSON.stringify(message)) as Sent)
  })
  const ask = (id: unknown, method: string, params?: unknown): void =>
    take(JSON.parse(JSON.stringify({ jsonrpc: '2.0', id, method, params })))
  const begin = (protocolVersion: unknown = '2025-11-25'): void => {
    const clientInfo = { name: 'a-test', version: '1' }
    ask('begin', 'initialize', { protocolVersion, capabilities: {}, clientInfo })
  }
  return { sent, take, ask, begin }
}

/** A server whose client has begun with `initialize`, with nothing read yet of what it sends next. */
function begun(...tools: HeadlessTool[]) {
  const client = serve(...tools)
  client.begin()
  client.take({ jsonrpc: '2.0', method: 'notifications/initialized' })
  client.sent.length = 0
  return client
}

/** Lets everything that is ready to go on do so. */
const settled = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

describe('a client that begins with initialize', () => {
  it.each(['2025-06-18', '2025-11-25'])('is answered in the version it asks for, %s', (version) => {
    const { sent, begin } = serve()
    begin(version)
    const result = {
      protocolVersion: version,
      capabilities: { tools: {} },
      serverInfo: { name: 'live-mix', version: '1.2.3' },
      instructions: 'Ask for one thing.',
    }
    expect(sent).toEqual([{ jsonrpc: '2.0', id: 'begin', result }])
  })

  it.each(['2024-11-05', '2026-07-28', '2031-01-01', ''])(
    'is offered the newest version that begins so when it asks for "%s"',
    (version) => {
      const { sent, begin } = serve()
      begin(version)
      expect(sent[0].result.protocolVersion).toBe('2025-11-25')
    },
  )

  it('is told what is missing when it names no version', () => {
    const { sent, begin } = serve()
    begin(20251125)
    expect(sent).toEqual([
      {
        jsonrpc: '2.0',
        id: 'begin',
        error: { code: -32602, message: expect.stringContaining('"protocolVersion"') },
      },
    ])
  })

  it('pings, lists and calls, and finds nothing of the newer generation in the answers', async () => {
    const { sent, ask } = begun(tool('echo'))
    ask(1, 'ping')
    ask(2, 'tools/list')
    ask(3, 'tools/call', { name: 'echo', arguments: { bars: 4 } })
    await settled()
    expect(sent).toEqual([
      { jsonrpc: '2.0', id: 1, result: {} },
      { jsonrpc: '2.0', id: 2, result: { tools: [expect.objectContaining({ name: 'echo' })] } },
      {
        jsonrpc: '2.0',
        id: 3,
        result: { content: [{ type: 'text', text: '{"bars":4}' }], isError: false },
      },
    ])
  })

  it('may ping before it begins, and is told how to begin when it asks for anything else', () => {
    const { sent, ask } = serve(tool('echo'))
    ask(1, 'ping')
    ask(2, 'tools/list')
    ask(3, 'tools/call', { name: 'echo' })
    const error = { code: -32602, message: expect.stringMatching(/initialize.*protocolVersion/) }
    expect(sent).toEqual([
      { jsonrpc: '2.0', id: 1, result: {} },
      { jsonrpc: '2.0', id: 2, error },
      { jsonrpc: '2.0', id: 3, error },
    ])
  })

  it('may begin twice', () => {
    const { sent, begin, ask } = serve()
    begin('2025-11-25')
    begin('2025-06-18')
    ask(1, 'tools/list')
    expect(sent.map(({ result }) => result.protocolVersion)).toEqual([
      '2025-11-25',
      '2025-06-18',
      undefined,
    ])
    expect(sent[2].result).toEqual({ tools: [] })
  })
})

describe('a client of 2026-07-28', () => {
  it('is told what the server is when it asks', () => {
    const { sent, ask } = serve()
    ask('discover-1', 'server/discover', { _meta: META })
    const result = {
      ...COMPLETE,
      supportedVersions: ['2026-07-28', '2025-11-25', '2025-06-18'],
      capabilities: { tools: {} },
      instructions: 'Ask for one thing.',
      ttlMs: expect.toSatisfy((ms: number) => Number.isInteger(ms) && ms >= 0),
      cacheScope: 'private',
    }
    expect(sent).toEqual([{ jsonrpc: '2.0', id: 'discover-1', result }])
  })

  it('lists and calls with nothing said before', async () => {
    const { sent, ask } = serve(tool('echo'))
    ask(1, 'tools/list', { _meta: META })
    ask(2, 'tools/call', { _meta: META, name: 'echo', arguments: { bars: 4 } })
    await settled()
    expect(sent.map(({ result }) => result)).toEqual([
      {
        ...COMPLETE,
        tools: [expect.objectContaining({ name: 'echo' })],
        ttlMs: expect.any(Number),
        cacheScope: 'private',
      },
      { ...COMPLETE, content: [{ type: 'text', text: '{"bars":4}' }], isError: false },
    ])
  })

  it('finds none of what only the older ones have', () => {
    const { sent, ask } = serve()
    const gone = ['initialize', 'ping', 'logging/setLevel']
    for (const method of gone) ask(method, method, { _meta: META, protocolVersion: '2025-11-25' })
    expect(sent.map(({ id, error }) => [id, error.code])).toEqual(gone.map((id) => [id, -32601]))
  })

  it.each(['2031-01-01', '2025-11-25', ''])(
    'is told which versions there are when its requests name "%s"',
    async (requested) => {
      const { sent, ask } = serve(tool('echo'))
      const _meta = { ...META, [VERSION]: requested }
      ask(1, 'server/discover', { _meta })
      ask(2, 'tools/call', { _meta, name: 'echo' })
      await settled()
      const error = {
        code: -32022,
        message: expect.stringMatching(/^Unsupported protocol version/),
        data: { supported: ['2026-07-28', '2025-11-25', '2025-06-18'], requested },
      }
      expect(sent).toEqual([
        { jsonrpc: '2.0', id: 1, error },
        { jsonrpc: '2.0', id: 2, error },
      ])
    },
  )

  it.each([
    ['none', undefined, VERSION],
    ['a text', 'two', '"two" was sent'],
    ['a list', [META], 'a list of 1 was sent'],
    ['one with no version', { [CAPABILITIES]: {} }, VERSION],
    ['one whose version is a number', { ...META, [VERSION]: 20260728 }, VERSION],
    ['one with no capabilities', { [VERSION]: '2026-07-28' }, CAPABILITIES],
    ['one whose capabilities are a list', { ...META, [CAPABILITIES]: [] }, CAPABILITIES],
  ])(
    'is told what is wrong with the _meta of a request, whatever others have: %s',
    (_, _meta, said) => {
      const { sent, ask } = serve(tool('echo'))
      ask(1, 'server/discover', { _meta: META })
      ask(2, 'tools/call', { _meta, name: 'echo' })
      ask(3, 'server/discover', { _meta: META })
      const result = expect.objectContaining(COMPLETE)
      expect(sent).toEqual([
        { jsonrpc: '2.0', id: 1, result },
        { jsonrpc: '2.0', id: 2, error: { code: -32602, message: expect.stringContaining(said) } },
        { jsonrpc: '2.0', id: 3, result },
      ])
    },
  )

  it('is served beside an older one, whichever came first', () => {
    const { sent, ask, begin } = serve()
    ask(1, 'tools/list', { _meta: META })
    begin()
    ask(2, 'tools/list')
    ask(3, 'tools/list', { _meta: META })
    ask(4, 'ping')
    expect(sent.map(({ id, result }) => [id, result.resultType])).toEqual([
      [1, 'complete'],
      ['begin', undefined],
      [2, undefined],
      [3, 'complete'],
      [4, undefined],
    ])
  })
})

describe('the list of tools', () => {
  it('holds them in the order they were handed over, each with what it takes and may touch', () => {
    const input = { type: 'object', properties: { bars: { type: 'integer' } } } as const
    const reaches = ['write', 'read', 'reach', 'open'] as const
    const { sent, ask } = begun(...reaches.map((reach) => tool(`to_${reach}`, { input, reach })))
    ask(1, 'tools/list', {})
    const hints = (readOnlyHint: boolean, openWorldHint: boolean) => ({
      readOnlyHint,
      destructiveHint: false,
      openWorldHint,
    })
    const entry = (name: string, annotations: object) => ({
      name,
      title: `The ${name} one`,
      description: `Answers as ${name} does.`,
      inputSchema: input,
      annotations,
    })
    expect(sent[0].result.tools).toEqual([
      entry('to_write', hints(false, false)),
      entry('to_read', hints(true, false)),
      entry('to_reach', hints(false, true)),
      entry('to_open', hints(false, false)),
    ])
  })

  it('says of those that can take away what was kept that they can, and of no other', () => {
    const { sent, ask } = begun(...HEADLESS_TOOLS)
    ask(1, 'tools/list')
    const tools = sent[0].result.tools as {
      name: string
      annotations: { destructiveHint: boolean }
    }[]
    expect(tools).toHaveLength(HEADLESS_TOOLS.length)
    const deleting = tools.filter(({ annotations }) => annotations.destructiveHint)
    // A bake writes over what the one before it made under that title.
    expect(deleting.map(({ name }) => name)).toEqual(['bake_game_audio', 'make_profile'])
  })

  it('is one page, and no other is to be had', () => {
    const { sent, ask } = begun(tool('echo'))
    ask(1, 'tools/list', { cursor: null })
    ask(2, 'tools/list', { cursor: '' })
    ask(3, 'tools/list', { cursor: 'the next one' })
    const result = { tools: [expect.objectContaining({ name: 'echo' })] }
    const error = { code: -32602, message: expect.stringMatching(/^Invalid cursor/) }
    expect(sent).toEqual([
      { jsonrpc: '2.0', id: 1, result },
      { jsonrpc: '2.0', id: 2, result },
      { jsonrpc: '2.0', id: 3, error },
    ])
  })
})

describe('a message', () => {
  const ping = { jsonrpc: '2.0', id: 7, method: 'ping' }

  it.each([0, -3, 'a', ''])('is answered under its own id: %j', (id) => {
    const { sent, ask } = begun()
    ask(id, 'ping')
    expect(sent).toEqual([{ jsonrpc: '2.0', id, result: {} }])
  })

  // One whose id cannot be read is answered with none. The protocol knows no null there.
  it.each([
    ['a text', 'ping', undefined],
    ['null', null, undefined],
    ['a list of messages', [ping, ping], undefined],
    ['an empty list', [], undefined],
    ['an empty object', {}, undefined],
    ['one of no version of JSON-RPC', { id: 7, method: 'ping' }, 7],
    ['one of an older JSON-RPC', { ...ping, jsonrpc: '1.0' }, 7],
    ['one without a method', { jsonrpc: '2.0', id: 7 }, 7],
    ['one whose method is a number', { ...ping, method: 1 }, 7],
    ['one whose method is a number, without an id', { jsonrpc: '2.0', method: 1 }, undefined],
    ['one whose id is null', { ...ping, id: null }, undefined],
    ['one whose id is an object', { ...ping, id: {} }, undefined],
    ['one whose id is a fraction', { ...ping, id: 1.5 }, 1.5],
  ])('that is %s is refused, and the next one is answered', (_, message, id) => {
    const { sent, take } = begun()
    take(message)
    take(ping)
    expect(sent).toEqual([
      { jsonrpc: '2.0', id, error: { code: -32600, message: expect.stringMatching(/ .*\.$/) } },
      { jsonrpc: '2.0', id: 7, result: {} },
    ])
  })

  it('that asks for what there is not is told what there is', () => {
    const { sent, ask } = begun()
    ask(1, 'resources/list')
    ask(2, 'server/discover')
    ask(3, 'resources/list', { _meta: META })
    const older = { code: -32601, message: expect.stringContaining('ping, tools/list') }
    expect(sent.map(({ error }) => error)).toEqual([
      older,
      older,
      { code: -32601, message: expect.stringContaining('server/discover, tools/list') },
    ])
    expect(sent[0].error.message).toContain('"resources/list"')
  })

  it.each([
    [['echo'], 'a list of 1 was sent'],
    ['echo', '"echo" was sent'],
    [5, '5 was sent'],
  ])('whose params are no object is refused: %j', (params, said) => {
    const { sent, ask } = begun()
    ask(1, 'ping', params)
    const error = { code: -32602, message: expect.stringContaining(said) }
    expect(sent).toEqual([{ jsonrpc: '2.0', id: 1, error }])
  })

  it('that asks for nothing is not answered, whatever is in it', async () => {
    const { sent, take } = begun(tool('echo'))
    take({ jsonrpc: '2.0', method: 'notifications/initialized' })
    take({ jsonrpc: '2.0', method: 'notifications/roots/list_changed', params: [1] })
    take({ jsonrpc: '2.0', method: 'tools/call', params: { name: 'echo' } })
    take({ jsonrpc: '2.0', method: 'nothing-there' })
    take({ jsonrpc: '2.0', id: 1, result: {} })
    take({ jsonrpc: '2.0', id: 2, error: { code: -1, message: 'no' } })
    await settled()
    expect(sent).toEqual([])
  })
})

describe('what a tool answers', () => {
  /** What a client that began with `initialize` is sent for a call. */
  async function called(made: HeadlessTool, params: object = {}): Promise<Sent> {
    const { sent, ask } = begun(made)
    ask(1, 'tools/call', { name: made.name, ...params })
    await settled()
    expect(sent).toHaveLength(1)
    return sent[0]
  }

  // A client may show a model `structuredContent` alone, and then it reads no words and sees no picture.
  it('is a text, and what is for a program stays here', async () => {
    const data = { bars: 16, parts: ['drums', 'bass'] }
    const { result } = await called(answering('make', { text: 'Sixteen bars.', data }))
    expect(result).toEqual({ content: [{ type: 'text', text: 'Sixteen bars.' }], isError: false })
  })

  it('has its pictures behind the text, each as the bytes of its own file', async () => {
    const bytes = Uint8Array.from([1, 137, 80, 78, 71, 2])
    const pictures = [bytes.subarray(1, 5), Uint8Array.from([255])]
    const { result } = await called(answering('draw', { text: 'Two.', pictures }))
    expect(result).toEqual({
      content: [
        { type: 'text', text: 'Two.' },
        { type: 'image', data: 'iVBORw==', mimeType: 'image/png' },
        { type: 'image', data: '/w==', mimeType: 'image/png' },
      ],
      isError: false,
    })
  })

  it('is marked when what was asked was not done, or went wrong', async () => {
    const failing = async (): Promise<never> => {
      throw new Error('the disk is full')
    }
    const denied = await called(answering('deny', refused('No bars.')))
    expect(denied.result).toEqual({
      content: [{ type: 'text', text: 'No bars.' }],
      isError: true,
    })
    const broken = await called(tool('break', { run: failing }))
    expect(broken.result).toEqual({
      content: [{ type: 'text', text: 'break failed: the disk is full' }],
      isError: true,
    })
  })

  it.each([
    ['an object', { bars: 4 }, '{"bars":4}'],
    ['an object as a text', '{"bars":4}', '{"bars":4}'],
    ['null', null, '{}'],
    ['nothing', undefined, '{}'],
  ])('is for the arguments it was sent: %s', async (_, sent, text) => {
    const { result } = await called(tool('echo'), { arguments: sent })
    expect(result).toEqual({ content: [{ type: 'text', text }], isError: false })
  })

  it.each([[['bars']], ['four bars'], [4]])(
    'says what is wrong with arguments that are no object: %j',
    async (sent) => {
      const { result } = await called(tool('echo'), { arguments: sent })
      expect(result.isError).toBe(true)
      expect(result.content[0].text).toMatch(/^echo: .*one JSON object/)
    },
  )

  it('is made over the host', async () => {
    const run: HeadlessTool['run'] = async (_, host) => ({ text: String(host === HOST) })
    expect((await called(tool('look', { run }))).result.content[0].text).toBe('true')
  })

  it('is an error of the server when the tool cannot even be called', async () => {
    const { error } = await called(tool('broken', { input: { $ref: '#/$defs/nowhere' } }))
    expect(error).toEqual({ code: -32603, message: expect.stringContaining('nowhere') })
  })
})

describe('a call for a tool that is not there', () => {
  it.each([
    ['a client of before', undefined],
    ['a client of 2026-07-28', META],
  ])('is an error that names the ones there are, for %s', (_, _meta) => {
    const { sent, ask } = begun(tool('make_music'), tool('get_piece'))
    ask(1, 'tools/call', { _meta, name: 'make_musik', arguments: {} })
    ask(2, 'tools/call', { _meta, arguments: {} })
    const unknown = expect.stringMatching(/^Unknown tool: "make_musik".*make_music and get_piece/)
    expect(sent).toEqual([
      { jsonrpc: '2.0', id: 1, error: { code: -32602, message: unknown } },
      {
        jsonrpc: '2.0',
        id: 2,
        error: { code: -32602, message: expect.stringContaining('"name"') },
      },
    ])
  })
})
