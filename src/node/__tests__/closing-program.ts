// A program that closes its pool while the answer of a thread is on its way, for
// pool.test.ts. The thread is held until the answer was taken, or the program
// would now and then end well by the thread being gone first.

import { writeSync } from 'node:fs'

import { type PatchJob } from '../../headless/jobs'
import { Pool } from '../pool'

const pool = new Pool({ threads: 1, script: new URL('trial-worker.mjs', import.meta.url) })
const sent = new Int32Array(new SharedArrayBuffer(4))
pool.run('sent' as 'patch', sent as unknown as PatchJob).catch(() => undefined)
// While it stands here it takes nothing in.
Atomics.wait(sent, 0, 0)
// What was sent before is taken in one turn of the loop at the latest, and the second comes after it.
setImmediate(() => setImmediate(() => writeSync(1, 'taken ')))
await pool.close()
writeSync(1, 'closed')
