// A thread of the pool with jobs that go wrong, for pool.test.ts.

import { readSync } from 'node:fs'
import { parentPort } from 'node:worker_threads'

import { type JobRun } from '../../headless/jobs'
import { doJobs } from '../pool-jobs'

let echoes = 0

if (parentPort) {
  doJobs(parentPort, {
    echo: (input: unknown) => {
      echoes += 1
      return Promise.resolve(input)
    },
    /** How many times this thread has echoed. */
    echoes: () => Promise.resolve(echoes),
    fail: () => Promise.reject(new RangeError('too loud')),
    crash: () => process.exit(3),
    /** Done only when it is told that nobody wants it any more. */
    wait: (_: unknown, { signal }: JobRun) =>
      new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('stopped')))
      }),
    /** Says in `sent` that its answer is on its way, and nothing ends the thread then before the input of its program does. */
    sent: (sent: Int32Array) => {
      setImmediate(() => {
        Atomics.store(sent, 0, 1)
        Atomics.notify(sent, 0)
        readSync(0, Buffer.alloc(1))
      })
      return Promise.resolve()
    },
  })
}
