// What the messages of a client are answered with. It knows nothing of how
// they come and go: each is handed to it, and what it says is handed on.
//
// Two generations of clients are served side by side, which the protocol calls
// legacy and modern. A legacy one begins with `initialize`, and what it says
// there holds until it leaves. A modern one begins with nothing: each of its
// requests says which version it speaks and what the client can do, and is
// answered by itself.
//
// Nothing here waits for a call. A render takes its time, and a client that
// gets no answer meanwhile takes the server for dead.

import { listed } from '../../headless/names'
import { quoted, shown } from '../../headless/say'
import { type ToolHost } from '../../headless/tools/host'
import { callTool, type HeadlessTool, type ToolAnswer } from '../../headless/tools/tool'
import { Call } from './call'
import {
  failure,
  Fault,
  type Id,
  INVALID_PARAMS,
  INVALID_REQUEST,
  type McpMessage,
  METHOD_NOT_FOUND,
  UNSUPPORTED_VERSION,
} from './message'

const MODERN = '2026-07-28'
/** The newest first. */
const LEGACY = ['2025-11-25', '2025-06-18']
const VERSIONS = [MODERN, ...LEGACY]

// Where a modern message holds what it says of the protocol itself.
const PROTOCOL_VERSION = 'io.modelcontextprotocol/protocolVersion'
const CLIENT_CAPABILITIES = 'io.modelcontextprotocol/clientCapabilities'
const SERVER_INFO = 'io.modelcontextprotocol/serverInfo'

/**
 * For how long, in ms, and for whom a client may keep what the server is and
 * what tools it has. Only an update of the server changes them, and a client
 * finds out by asking again. They are for one person, whose folders the
 * instructions may name.
 */
const FRESH = { ttlMs: 300_000, cacheScope: 'private' }

export interface McpOptions {
  readonly tools: readonly HeadlessTool[]
  readonly host: ToolHost
  /** How to work with the tools, told to a client once. */
  readonly instructions: string
  readonly version: string
}

/** Takes the messages of one client. */
export interface McpServer {
  /** Takes one message as JSON reads it, whatever it is. It is answered at once, or when its call is done. */
  take(message: unknown): void
  /** The client is gone: ends what it asked for, and says nothing more. */
  close(): void
}

type Params = Readonly<Record<string, unknown>>

/** Does what a request asks for. The result is given back or, where it takes time, sent later as `answer` makes it. */
type Method = (params: Params, id: Id, answer: (result: object) => McpMessage) => object | undefined

/** Answers the messages of one client. What it says goes to `send`. */
export function mcpServer(
  { tools, host, instructions, version }: McpOptions,
  send: (message: McpMessage) => void,
): McpServer {
  const serverInfo = { name: 'live-mix', version }
  const about = { capabilities: { tools: {} }, instructions }
  /** By the id of the request. */
  const running = new Map<unknown, Call>()
  /** The client began with `initialize`. */
  let begun = false
  let closed = false

  const initialize: Method = ({ protocolVersion: asked }) => {
    if (typeof asked !== 'string') {
      throw badParams(
        `"initialize" says which version its client speaks as a text under "protocolVersion", and ${shown(asked)} was sent.`,
      )
    }
    begun = true
    return { protocolVersion: LEGACY.includes(asked) ? asked : LEGACY[0], serverInfo, ...about }
  }

  const list: Method = ({ cursor }) => {
    // An empty one is none. A client that always writes it would be left without tools.
    if ((cursor ?? '') !== '') {
      throw badParams(
        'Invalid cursor: the list of tools is one page, and is asked for without one.',
      )
    }
    return { tools: tools.map(entry) }
  }

  const call: Method = ({ name, arguments: sent, _meta }, id, answer) => {
    if (typeof name !== 'string') {
      throw badParams(
        `"tools/call" names a tool as a text under "name", and ${shown(name)} was sent.`,
      )
    }
    const tool = tools.find((each) => each.name === name)
    if (!tool) {
      const names = tools.map((each) => each.name)
      throw badParams(`Unknown tool: ${quoted(name)} is none of ${listed(names)}.`)
    }
    const token = isObject(_meta) ? _meta.progressToken : undefined
    const made = new Call(send, isId(token) ? token : undefined)
    running.set(id, made)
    void callTool(tool, sent, host, made.run)
      .then((said) => made.finish(answer(content(said))))
      .catch((error: unknown) => made.finish(failure(error, id)))
      .finally(() => {
        // Another call may have the id of one that was cancelled.
        if (running.get(id) === made) running.delete(id)
      })
    return undefined
  }

  const legacy = new Map<string, Method>([
    ['initialize', initialize],
    ['ping', () => ({})],
    ['tools/list', list],
    ['tools/call', call],
  ])
  const modern = new Map<string, Method>([
    ['server/discover', () => ({ supportedVersions: VERSIONS, ...about, ...FRESH })],
    ['tools/list', (...asked) => ({ ...list(...asked), ...FRESH })],
    ['tools/call', call],
  ])

  function request(id: Id, method: string, params: Params): void {
    if (running.has(id)) {
      throw badRequest(
        `A request has an id of its own, and the call with the id ${shown(id)} is still running.`,
      )
    }
    const isModern = saysModern(method, params, begun)
    const methods = isModern ? modern : legacy
    const handle = methods.get(method)
    if (!handle) {
      const names = listed([...methods.keys()])
      throw new Fault(METHOD_NOT_FOUND, `Method not found: ${quoted(method)} is none of ${names}.`)
    }
    const answer = (result: object): McpMessage => {
      const _meta = { [SERVER_INFO]: serverInfo }
      const whole = isModern ? { resultType: 'complete', ...result, _meta } : result
      return { jsonrpc: '2.0', id, result: whole }
    }
    const result = handle(params, id, answer)
    if (result) send(answer(result))
  }

  /** Hears what wants no answer. Only the end of a call matters here. */
  function notice(method: string, { requestId }: Params): void {
    if (method !== 'notifications/cancelled') return
    running.get(requestId)?.end()
    running.delete(requestId)
  }

  return {
    take(message) {
      if (closed) return
      try {
        const asked = opened(message)
        if (asked?.id !== undefined) request(asked.id, asked.method, asked.params)
        else if (asked) notice(asked.method, asked.params)
      } catch (error) {
        const id = isObject(message) ? message.id : undefined
        send(failure(error, typeof id === 'string' || typeof id === 'number' ? id : undefined))
      }
    },
    close() {
      closed = true
      for (const each of running.values()) each.end()
      running.clear()
    },
  }
}

const isObject = (value: unknown): value is Params =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isId = (value: unknown): value is Id => typeof value === 'string' || Number.isInteger(value)

const badRequest = (said: string): Fault => new Fault(INVALID_REQUEST, said)
const badParams = (said: string): Fault => new Fault(INVALID_PARAMS, said)

/** What a message asks for, with an id where it wants an answer. Undefined where there is nothing to do. */
function opened(
  message: unknown,
): { readonly id?: Id; readonly method: string; readonly params: Params } | undefined {
  if (!isObject(message)) {
    throw badRequest(`A message is one JSON object by itself, and ${shown(message)} was sent.`)
  }
  const { jsonrpc, id, method } = message
  if (jsonrpc !== '2.0') {
    throw badRequest('A message holds "jsonrpc": "2.0", and this one does not.')
  }
  if (typeof method !== 'string') {
    // It answers something, and this server asks for nothing.
    if ('result' in message || 'error' in message) return undefined
    throw badRequest(`A message names its method as a text, and ${shown(method)} was sent.`)
  }
  const params = message.params ?? {}
  if (!('id' in message)) return isObject(params) ? { method, params } : undefined
  if (!isId(id)) {
    throw badRequest(`The id of a request is a text or a whole number, and ${shown(id)} was sent.`)
  }
  if (!isObject(params)) {
    throw badParams(
      `The params of ${quoted(method)} are one JSON object, and ${shown(params)} was sent.`,
    )
  }
  return { id, method, params }
}

/** Whether a request is a modern one, which it says itself. One that does not is of a client that has `begun`. */
function saysModern(method: string, { _meta }: Params, begun: boolean): boolean {
  const meta = _meta ?? {}
  if (!isObject(meta)) {
    throw badParams(`The "_meta" of a request is one JSON object, and ${shown(meta)} was sent.`)
  }
  const asked = meta[PROTOCOL_VERSION]
  if (method === 'initialize' && asked !== MODERN) return false
  if (asked === undefined) {
    if (begun || method === 'ping') return false
    throw badParams(
      `A client begins with "initialize", or says its version in each request, under "${PROTOCOL_VERSION}" in "_meta", and this one did neither.`,
    )
  }
  if (typeof asked !== 'string') {
    throw badParams(
      `A request says its version as a text under "${PROTOCOL_VERSION}", and ${shown(asked)} was sent.`,
    )
  }
  if (asked !== MODERN) {
    throw new Fault(
      UNSUPPORTED_VERSION,
      `Unsupported protocol version: a request says "${MODERN}", a client of ${listed(LEGACY, 'or')} begins with "initialize", and ${quoted(asked)} was sent.`,
      { supported: VERSIONS, requested: asked },
    )
  }
  const can = meta[CLIENT_CAPABILITIES]
  if (!isObject(can)) {
    throw badParams(
      `A request says what its client can do as an object under "${CLIENT_CAPABILITIES}" in "_meta", {} for nothing, and ${shown(can)} was sent.`,
    )
  }
  return true
}

/** A tool as a client lists it. */
const entry = ({
  name,
  title,
  description,
  input,
  reach,
  deletes = false,
}: HeadlessTool): object => ({
  ...{ name, title, description, inputSchema: input },
  // A client takes a tool that says nothing here for one that destroys.
  annotations: {
    readOnlyHint: reach === 'read',
    destructiveHint: deletes,
    openWorldHint: reach === 'reach',
  },
})

/**
 * What a tool answered, as a client reads it. Its `data` is not sent: a client
 * may show a model that alone, in place of the words and the pictures.
 */
const content = ({ text, pictures = [], failed = false }: ToolAnswer): object => ({
  content: [
    { type: 'text', text },
    ...pictures.map((png) => {
      return { type: 'image', data: Buffer.from(png).toString('base64'), mimeType: 'image/png' }
    }),
  ],
  isError: failed,
})
