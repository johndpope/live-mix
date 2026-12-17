// How what a piece asks for is handed out to the workers.

import { describe, expect, it } from 'vitest'

import { type Workers } from '../jobs'
import { HeldRenders } from '../piece/held'
import { makeAll, missingOf } from '../piece/make'
import { type RenderedStretch, type StretchJob } from '../piece/stretch-job'
import { type Asked } from '../piece/work'

const sound = (name: string): RenderedStretch => ({
  audio: { sampleRate: 48_000, channels: [Float32Array.of(name.length), Float32Array.of(0)] },
  power: new Float32Array(1),
  common: new Float32Array(1),
  bands: new Float32Array(1),
})

/** Something a piece asks for, whose job is no more than its name. */
const asked = (key: string, frames: number): Asked => ({
  ...{ key, frames },
  job: () => Promise.resolve({ patch: { id: key } } as StretchJob),
})

/** Workers that make what they are told once `when` says so. */
function workersOf(
  width: number,
  when: (name: string, signal?: AbortSignal) => Promise<void> = () => Promise.resolve(),
): Workers & { began: string[]; most: number } {
  let busy = 0
  const workers = {
    width,
    began: [] as string[],
    most: 0,
    run: (async (_: string, job: StretchJob, run?: { signal?: AbortSignal }) => {
      workers.began.push(job.patch.id)
      busy += 1
      workers.most = Math.max(workers.most, busy)
      try {
        await when(job.patch.id, run?.signal)
        return sound(job.patch.id)
      } finally {
        busy -= 1
      }
    }) as Workers['run'],
  }
  return workers
}

const PIECE = [asked('short', 1), asked('long', 9), asked('middle', 5), asked('long', 9)]

describe('what a piece asks for', () => {
  it('is made once each, the longest first, and not where it is held already', async () => {
    const open = new HeldRenders().open()
    open.keep('middle', sound('middle'))
    const workers = workersOf(1)
    const told: string[] = []
    await makeAll(missingOf(PIECE, open), open, workers, {}, ({ key }) => told.push(key))
    expect(workers.began).toEqual(['long', 'short'])
    expect(told).toEqual(['long', 'short'])
    expect(open.take('long')).toEqual(sound('long'))
    expect(missingOf(PIECE, open)).toEqual([])
  })

  it('is made by as many workers as there are', async () => {
    const open = new HeldRenders().open()
    const many = Array.from({ length: 7 }, (_, n) => asked(`${n}`, n))
    const turn = (): Promise<void> => new Promise((done) => void setTimeout(done, 1))
    const workers = workersOf(3, turn)
    await makeAll(many, open, workers, {}, () => undefined)
    expect(workers.most).toBe(3)
    expect(workers.began).toHaveLength(7)
  })

  it('is given up when one cannot be made, and says why', async () => {
    const held = new HeldRenders()
    const open = held.open()
    let ended: unknown
    const workers = workersOf(2, (name, signal) => {
      if (name === 'middle') return Promise.reject(new Error('it broke'))
      return new Promise((_, reject) => {
        signal?.addEventListener('abort', () => {
          ended = signal.reason
          reject(new Error('given up'))
        })
      })
    })
    const making = makeAll(missingOf(PIECE, open), open, workers, {}, () => undefined)
    await expect(making).rejects.toThrow('it broke')
    expect(ended).toEqual(new Error('it broke'))
    expect(workers.began).toEqual(['long', 'middle'])
  })

  it('is told of its end while what it plays is still being read', async () => {
    const stop = new AbortController()
    const workers = workersOf(1)
    const reading: Asked = {
      ...asked('long', 9),
      job: (signal) =>
        new Promise((_, reject) => {
          if (!signal) reject(new Error('it is told of no end'))
          signal?.addEventListener('abort', () => reject(signal.reason as Error))
        }),
    }
    const open = new HeldRenders().open()
    const making = makeAll([reading], open, workers, { signal: stop.signal }, () => undefined)
    stop.abort(new Error('enough'))
    await expect(making).rejects.toThrow('enough')
    expect(workers.began).toEqual([])
  })

  it('is kept as far as it was made when it is ended', async () => {
    const open = new HeldRenders().open()
    const stop = new AbortController()
    const workers = workersOf(1, (name) => {
      if (name === 'middle') stop.abort(new Error('enough'))
      return Promise.resolve()
    })
    const run = { signal: stop.signal }
    const making = makeAll(missingOf(PIECE, open), open, workers, run, () => undefined)
    await expect(making).rejects.toThrow('enough')
    expect(workers.began).toEqual(['long', 'middle'])
    expect(open.take('long')).toBeDefined()
    expect(open.take('short')).toBeUndefined()
  })
})
