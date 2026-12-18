// How far a call is, for whoever waits for it at the standard error. At a
// terminal it is one line that is written over, and gone once the answer is
// there. In a log every line stays, so there are few of them, and what follows
// the first sentence of one is not said again in the next.

import { type Writable } from 'node:stream'

import { type ToolRun } from '../../headless/tools/tool'

/** The least time between two lines of a log, in ms. */
const APART_MS = 5000
/** How wide a terminal is that does not say it, or says 0, as one often does that a program made. */
const USUAL_WIDTH = 80

/** The standard error, which says of itself when it is a terminal. */
export type ErrorStream = Writable & { readonly isTTY?: boolean; readonly columns?: number }

/** Says how far one call is. */
export interface Progress {
  readonly tell: Required<ToolRun>['onProgress']
  /** The call is over: a terminal is left as it was, and nothing more is said. */
  readonly end: () => void
}

/** Says how far a call is on the standard error. */
export function progressOn(stderr: ErrorStream): Progress {
  const { isTTY = false } = stderr
  let isOver = false
  let saidMs = -Infinity
  let line = ''
  let rest = ''
  let later: ReturnType<typeof setTimeout> | undefined
  const log = (said: string): void => {
    clearTimeout(later)
    const leftMs = saidMs + APART_MS - performance.now()
    if (leftMs > 0) {
      // What comes too soon is said once it is time, unless something newer is by
      // then. It can be all that there is to say for minutes.
      later = setTimeout(log, leftMs, said)
      later.unref()
      return
    }
    saidMs = performance.now()
    const [first] = said.split('. ', 1)
    const isSaid = rest !== '' && said.slice(first.length) === rest
    rest = said.slice(first.length)
    stderr.write(`${isSaid ? first : said}\n`)
  }
  const show = (said: string): void => {
    const { columns = 0 } = stderr
    // One that fills the line goes on to the next one, and that would stay.
    const next = said.slice(0, (columns > 0 ? columns : USUAL_WIDTH) - 1)
    if (next === line) return
    line = next
    stderr.write(`\r${line}\x1b[K`)
  }
  return {
    tell(done, said) {
      if (!isOver) (isTTY ? show : log)(`${Math.floor(100 * done)}%  ${said}`)
    },
    end() {
      if (line !== '') stderr.write('\r\x1b[K')
      clearTimeout(later)
      isOver = true
    },
  }
}
