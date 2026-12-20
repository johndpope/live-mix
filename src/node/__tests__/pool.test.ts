// The threads that render: the same samples as on one thread, and what
// happens to a job and to its thread when one of them goes wrong.

import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { inline, type JobAsked, type PatchJob } from '../../headless/jobs'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { Pool, type PoolOptions } from '../pool'

const src = (path: string): string => fileURLToPath(new URL(`../../${path}`, import.meta.url))

/** A folder laid out as a build is, with the scripts of the threads in it. */
let dist: string
let pool: Pool

beforeAll(async () => {
  readAssetsFromSource()
  dist = await mkdtemp(join(tmpdir(), 'live-mix-pool-'))
  await symlink(src('dsp/wasm'), join(dist, 'wasm'))
  await build({
    entryPoints: ['pool-worker', '__tests__/trial-worker', '__tests__/closing-program'].map(
      (name) => src(`node/${name}.ts`),
    ),
    entryNames: '[name]',
    outdir: join(dist, 'node'),
    outExtension: { '.js': '.mjs' },
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'es2022',
  })
})

afterEach(() => pool.close())

afterAll(async () => {
  setAssetReader(undefined)
  await rm(dist, { recursive: true })
})

function poolOf(script: 'pool-worker' | 'trial-worker', options: PoolOptions = {}): Pool {
  pool = new Pool({ script: pathToFileURL(join(dist, 'node', `${script}.mjs`)), ...options })
  return pool
}

/** A job of the trial worker, whose names the pool's types do not know. */
function trial(name: string, input?: unknown, asked?: JobAsked): Promise<unknown> {
  return pool.run(name as 'patch', input as PatchJob, asked)
}

describe('the pool', () => {
  it('renders a patch as the calling thread does, several at once', async () => {
    const jobs = [50, 57].map((note): PatchJob => ({
      patch: {
        id: `piano-${note}`,
        name: 'Piano',
        category: 'keys',
        description: '',
        instrument: { deviceId: 'felt-piano' },
        effects: [{ deviceId: 'plate-reverb' }],
      },
      durationSec: 0.5,
      phrase: { notes: [{ atSec: 0, durSec: 0.3, note }] },
    }))
    poolOf('pool-worker', { threads: 2 })
    const onThreads = await Promise.all(jobs.map((job) => pool.run('patch', job)))
    expect(pool.size).toBe(2)
    expect(onThreads).toEqual(await Promise.all(jobs.map((job) => inline.run('patch', job))))
    expect(Math.max(...onThreads[0].channels[0])).toBeGreaterThan(0.01)
  })

  it('never has more threads than it may', async () => {
    poolOf('trial-worker', { threads: 2 })
    const answers = Promise.all([1, 2, 3, 4, 5].map((n) => trial('echo', n)))
    expect(pool.size).toBe(2)
    expect(await answers).toEqual([1, 2, 3, 4, 5])
    expect(pool.size).toBe(2)
  })

  it('is not made for a number of threads with which nothing would ever be done', () => {
    poolOf('trial-worker')
    for (const threads of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const message = `live-mix: a pool has 1 thread or more, got ${threads}`
      expect(() => new Pool({ threads })).toThrow(new RangeError(message))
    }
  })

  it('copies the samples of a job, and hands over those that are given to it', async () => {
    poolOf('trial-worker', { threads: 1 })
    const [kept, given] = [new Float32Array([1, 2, 3]), new Float32Array([4, 5])]
    // The first is one of two rows in the same memory, which goes over once.
    const both = [new Float32Array(given.buffer, 0, 1), given]
    const waits = trial('echo', 'first')
    expect(await trial('echo', { kept, both }, { gives: both })).toEqual({
      ...{ kept: new Float32Array([1, 2, 3]) },
      ...{ both: [new Float32Array([4]), new Float32Array([4, 5])] },
    })
    await waits
    expect([...kept]).toEqual([1, 2, 3])
    expect(both.map(({ length }) => length)).toEqual([0, 0])
  })

  it('rejects a job that fails with what it failed with, and gives its thread the next one', async () => {
    poolOf('trial-worker', { threads: 1 })
    const [failed, next] = await Promise.allSettled([trial('fail'), trial('echo', 'next')])
    expect(failed).toEqual({ status: 'rejected', reason: new RangeError('too loud') })
    expect(next).toEqual({ status: 'fulfilled', value: 'next' })
  })

  it('rejects the job of a thread that is lost, and starts another for the next one', async () => {
    poolOf('trial-worker', { threads: 1 })
    const [lost, next] = await Promise.allSettled([trial('crash'), trial('echo', 'next')])
    const reason = new Error('live-mix: a thread ended in the middle of its work (3)')
    expect(lost).toEqual({ status: 'rejected', reason })
    expect(next).toEqual({ status: 'fulfilled', value: 'next' })
  })

  it('rejects a job that cannot be sent to a thread', async () => {
    poolOf('trial-worker', { threads: 1, idleMs: 30 })
    await expect(trial('echo', () => 1)).rejects.toThrow('could not be cloned')
    expect(pool.size).toBe(1)
    await vi.waitFor(() => expect(pool.size).toBe(0))
    expect(await trial('echo', 'next')).toBe('next')
  })

  it('lets go of a job that is no longer wanted, and its thread takes the next one', async () => {
    poolOf('trial-worker', { threads: 1 })
    const stop = new AbortController()
    const unwanted = trial('wait', null, { signal: stop.signal })
    const next = trial('echo', 'next')
    stop.abort(new Error('never mind'))
    await expect(unwanted).rejects.toThrow('never mind')
    expect(await next).toBe('next')
    expect(pool.size).toBe(1)
  })

  it('does not begin a job that was given up while it waited', async () => {
    poolOf('trial-worker', { threads: 1 })
    const [first, second] = [new AbortController(), new AbortController()]
    const working = trial('wait', null, { signal: first.signal })
    const waiting = trial('echo', 1, { signal: second.signal })
    second.abort(new Error('never mind'))
    await expect(waiting).rejects.toThrow('never mind')
    await expect(trial('echo', 2, { signal: second.signal })).rejects.toThrow('never mind')
    first.abort(new Error('enough'))
    await expect(working).rejects.toThrow('enough')
    expect(await trial('echoes')).toBe(0)
  })

  it('ends a thread that has had nothing to do for a while', async () => {
    poolOf('trial-worker', { threads: 1, idleMs: 30 })
    await trial('echo', 1)
    expect(pool.size).toBe(1)
    await vi.waitFor(() => expect(pool.size).toBe(0))
    expect(await trial('echo', 2)).toBe(2)
  })

  it('keeps a thread for as long as it is told to, also when that is for good', async () => {
    for (const idleMs of [Number.POSITIVE_INFINITY, 2 ** 31]) {
      poolOf('trial-worker', { threads: 1, idleMs })
      await trial('echo', 1)
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(pool.size).toBe(1)
      await pool.close()
    }
  })

  it('rejects what is under way and what waits when it is closed', async () => {
    poolOf('trial-worker', { threads: 1 })
    const answers = Promise.allSettled([trial('wait'), trial('echo', 1)])
    await pool.close()
    const reason = new Error('live-mix: the pool was closed')
    expect(await answers).toEqual([
      { status: 'rejected', reason },
      { status: 'rejected', reason },
    ])
    expect(pool.size).toBe(0)
  })

  it('keeps a program that closes it going until its threads are gone, also with an answer on its way', async () => {
    poolOf('trial-worker')
    const program = spawn(process.execPath, [join(dist, 'node', 'closing-program.mjs')])
    onTestFinished(() => void program.kill('SIGKILL'))
    let said = ''
    program.stdout.on('data', (chunk) => {
      said += String(chunk)
      // It has taken the answer. The thread may end now.
      program.stdin.end()
    })
    const [code] = (await once(program, 'close')) as [number | null]
    expect({ code, said }).toEqual({ code: 0, said: 'taken closed' })
  })

  it('starts nothing any more once it is closed', async () => {
    poolOf('trial-worker', { threads: 1 })
    await pool.close()
    await expect(trial('echo', 1)).rejects.toThrow('live-mix: the pool was closed')
    expect(pool.size).toBe(0)
  })
})
