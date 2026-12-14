// One call on its way, and what its client hears of it.

import { type ToolRun } from '../../headless/tools/tool'
import { type Id, type McpMessage } from './message'

/** The least time between two messages that say how far a call is, in ms. */
const PROGRESS_MS = 250

/**
 * A call from when it is begun until it is answered or ended, whichever comes
 * first. Its client hears nothing of it after that, whatever its tool still
 * does. Given a token, the client hears on the way how far the call is.
 */
export class Call {
  private readonly stop = new AbortController()
  private over = false
  /** How far the client was told the call is. */
  private told = -Infinity
  /** What the client is told next. */
  private next?: { done: number; said: string }
  /** Runs while it is too soon to say more. */
  private pause?: NodeJS.Timeout

  constructor(
    private readonly send: (message: McpMessage) => void,
    private readonly progressToken?: Id,
  ) {}

  /** What the tool is handed. */
  get run(): ToolRun {
    const { signal } = this.stop
    if (this.progressToken === undefined) return { signal }
    return { signal, onProgress: (done, said) => this.hear(done, said) }
  }

  finish(answer: McpMessage): void {
    if (this.over) return
    this.tell()
    this.send(answer)
    this.leave()
  }

  /** Ends the call, and what its tool has running, without an answer. */
  end(): void {
    this.leave()
    this.stop.abort()
  }

  private leave(): void {
    this.over = true
    clearTimeout(this.pause)
  }

  private hear(done: number, said: string): void {
    // What the client is told has to rise every time. What it was not told yet may get newer words.
    const isNews = this.next ? done >= this.next.done : done > this.told
    if (this.over || !isNews) return
    this.next = { done, said }
    if (!this.pause) this.tell()
  }

  private tell(): void {
    clearTimeout(this.pause)
    this.pause = undefined
    const { next, progressToken } = this
    if (!next) return
    this.next = undefined
    this.told = next.done
    const params = { progressToken, progress: next.done, total: 1, message: next.said }
    this.send({ jsonrpc: '2.0', method: 'notifications/progress', params })
    this.pause = setTimeout(() => this.tell(), PROGRESS_MS)
  }
}
