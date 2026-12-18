// The end of a thread that does the jobs: it is sent one at a time, and
// answers with what the job made or with what went wrong.

import { type MessagePort } from 'node:worker_threads'

import { type JobRun } from '../headless/jobs'

/** What a thread is sent: a job to do, or that the one it is doing is no longer wanted. */
export type ToThread = { name: string; input: unknown } | 'stop'

/** What a thread answers once for each job. */
export type FromThread = { made: unknown } | { error: unknown }

/** A thread that does nothing but the jobs gives itself back only to hear that one is not wanted. */
const SLICE_MS = 40

/** Does the jobs of `table` that come in at `port`. */
export function doJobs(
  port: MessagePort,
  table: Readonly<Record<string, (input: never, run: JobRun) => Promise<unknown>>>,
): void {
  let stop: AbortController | undefined
  port.on('message', (message: ToThread) => {
    if (message === 'stop') {
      stop?.abort()
      return
    }
    stop = new AbortController()
    table[message.name](message.input as never, { signal: stop.signal, sliceMs: SLICE_MS }).then(
      (made) => port.postMessage({ made } satisfies FromThread, [...memoryOf(made)]),
      (error: unknown) => port.postMessage({ error } satisfies FromThread),
    )
  })
}

/** The memory the samples in `value` are in, which is handed over and not copied. */
export function memoryOf(value: unknown, found = new Set<ArrayBuffer>()): Set<ArrayBuffer> {
  if (ArrayBuffer.isView(value)) {
    if (value.buffer instanceof ArrayBuffer) found.add(value.buffer)
  } else if (typeof value === 'object' && value !== null) {
    for (const part of Object.values(value)) memoryOf(part, found)
  }
  return found
}
