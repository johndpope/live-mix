// The tools over the Model Context Protocol (MCP), for a client that runs this
// as a program of its own on the same computer: one JSON message to a line,
// in on one stream and out on another. What the messages are answered with is
// in `mcp/server.ts`.

import { finished, type Readable, type Writable } from 'node:stream'

import {
  failure,
  Fault,
  IN_A_LOG,
  INVALID_REQUEST,
  type McpMessage,
  PARSE_ERROR,
} from './mcp/message'
import { type McpOptions, mcpServer } from './mcp/server'

export { type McpMessage } from './mcp/message'
export { type McpOptions, type McpServer, mcpServer } from './mcp/server'

/** The longest line that is read. A whole written piece is a small part of it. */
const LONGEST_MB = 32
const LONGEST = LONGEST_MB * 1024 * 1024

export interface McpStreams {
  /** Read as bytes, so it has no encoding set. */
  readonly input: Readable
  /** Gets the protocol and nothing else. */
  readonly output: Writable
  /** Gets a line for each error that is answered, with nothing in it of what the client sent. */
  readonly log: Writable
}

/**
 * Serves a client over two streams, those of the program unless told
 * otherwise, until the first of them ends. What is running then is ended, and
 * is not answered.
 */
export function serveStdio(
  options: McpOptions,
  { input, output, log }: McpStreams = {
    input: process.stdin,
    output: process.stdout,
    log: process.stderr,
  },
): Promise<void> {
  const send = (message: McpMessage): void => {
    const code = message.error?.code
    if (code !== undefined) log.write(`live-mix: ${IN_A_LOG[code]} (${code})\n`)
    output.write(`${JSON.stringify(message)}\n`)
  }
  const server = mcpServer(options, send)
  const read = (line: string | undefined): void => {
    if (line?.trim() === '') return
    try {
      server.take(parsed(line))
    } catch (error) {
      send(failure(error))
    }
  }
  return new Promise((resolve) => {
    const end = (): void => {
      server.close()
      input.pause()
      // A program that exits while an answer is still on its way out cuts it off.
      output.write('', () => resolve())
    }
    // A client may close the log and go on.
    log.on('error', () => undefined)
    input.on('data', byLines(read))
    finished(input, { writable: false }, end)
    finished(output, { readable: false }, end)
  })
}

function parsed(line: string | undefined): unknown {
  if (line === undefined) {
    throw new Fault(
      INVALID_REQUEST,
      `A line holds ${LONGEST_MB} MB at most, and a longer one was sent, which was not read.`,
    )
  }
  try {
    return JSON.parse(line)
  } catch {
    throw new Fault(
      PARSE_ERROR,
      'Parse error: a message is one JSON object on a line of its own, and this line is no JSON.',
    )
  }
}

/**
 * Finds the lines in what comes in, which may be cut anywhere, in the middle
 * of a character too. A line that is too long is heard as undefined as soon as
 * it is, and nothing of it is kept.
 */
function byLines(hear: (line: string | undefined) => void): (chunk: Buffer) => void {
  let parts: Buffer[] = []
  let length = 0
  return (chunk) => {
    let from = 0
    while (from < chunk.length) {
      const at = chunk.indexOf('\n', from)
      const end = at < 0 ? chunk.length : at
      const wasTooLong = length > LONGEST
      length += end - from
      if (length <= LONGEST) parts.push(chunk.subarray(from, end))
      else if (!wasTooLong) {
        parts = []
        hear(undefined)
      }
      if (at >= 0) {
        if (length <= LONGEST) hear(Buffer.concat(parts).toString('utf8'))
        parts = []
        length = 0
      }
      from = end + 1
    }
  }
}
