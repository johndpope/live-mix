// The messages that go out, and why one that came in is answered with an error.

export type Id = string | number

/** A message as it goes out. */
export interface McpMessage {
  readonly jsonrpc: '2.0'
  /**
   * Of the request that is answered, and left out where it could not be read.
   * JSON-RPC has null there, but the schema of the protocol does not, and a
   * client that reads by the schema throws such a message away unread.
   */
  readonly id?: Id
  readonly method?: string
  readonly params?: object
  readonly result?: object
  readonly error?: { readonly code: number; readonly message: string; readonly data?: object }
}

export const PARSE_ERROR = -32700
export const INVALID_REQUEST = -32600
export const METHOD_NOT_FOUND = -32601
export const INVALID_PARAMS = -32602
export const INTERNAL_ERROR = -32603
export const UNSUPPORTED_VERSION = -32022

/** What each of them is in a log. It says nothing of what a client sent, which may be private. */
export const IN_A_LOG: Readonly<Record<number, string>> = {
  [PARSE_ERROR]: 'a line was no JSON',
  [INVALID_REQUEST]: 'a line held no message that can be answered',
  [METHOD_NOT_FOUND]: 'a request asked for something there is not',
  [INVALID_PARAMS]: 'a request was not put as it should be',
  [INTERNAL_ERROR]: 'a tool could not be called, which is an error of the server',
  [UNSUPPORTED_VERSION]: 'a request was of a version that is not spoken here',
}

/** What is wrong with a message. */
export class Fault extends Error {
  constructor(
    readonly code: number,
    message: string,
    readonly data?: object,
  ) {
    super(message)
  }
}

/** The answer that says what went wrong. Whatever is no fault of the message is one of the server. */
export function failure(error: unknown, id?: Id): McpMessage {
  const { code, message, data } = error instanceof Fault ? error : faultHere(error)
  return { jsonrpc: '2.0', id, error: { code, message, data } }
}

const faultHere = (error: unknown): Fault =>
  new Fault(
    INTERNAL_ERROR,
    `The server itself failed: ${error instanceof Error ? error.message : String(error)}`,
  )
