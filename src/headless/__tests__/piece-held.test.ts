import { describe, expect, it } from 'vitest'

import { HeldRenders } from '../piece/held'
import { type RenderedStretch } from '../piece/stretch-job'

/** A render of so many bytes. */
const render = (bytes: number): RenderedStretch => ({
  audio: { sampleRate: 48_000, channels: [new Float32Array(bytes / 4)] },
  power: new Float32Array(0),
  common: new Float32Array(0),
  bands: new Float32Array(0),
})

describe('the renders that are held', () => {
  it('are there for the next piece that asks for them', () => {
    const held = new HeldRenders()
    const made = render(400)
    const first = held.open()
    expect(first.take('a')).toBeUndefined()
    first.keep('a', made)
    first.close()
    expect(held.open().take('a')).toBe(made)
  })

  it('are dropped when there are too many, the one used longest ago first', () => {
    const held = new HeldRenders(1000)
    for (const key of ['a', 'b']) {
      const piece = held.open()
      piece.keep(key, render(400))
      piece.close()
    }
    const again = held.open()
    again.take('a')
    again.close()
    const next = held.open()
    next.keep('c', render(400))
    next.close()
    expect(['a', 'b', 'c'].filter((key) => held.open().take(key))).toEqual(['a', 'c'])
    expect(held.bytes).toBeLessThanOrEqual(1000)
  })

  it('stay while a piece at hand plays them, however many they are', () => {
    const held = new HeldRenders(1000)
    const [one, other] = [held.open(), held.open()]
    for (const key of ['a', 'b', 'c', 'd']) one.keep(key, render(400))
    other.take('b')
    one.close()
    // What the other one plays is still there, and what nobody plays is let go.
    expect(other.take('b')).toBeDefined()
    expect(held.bytes).toBeLessThanOrEqual(1000)
    const late = held.open()
    late.keep('e', render(800))
    expect(other.take('b')).toBeDefined()
    late.close()
    other.close()
    expect(held.bytes).toBeLessThanOrEqual(1000)
  })

  it('count one that two pieces make at once a single time', () => {
    const held = new HeldRenders()
    const [one, other] = [held.open(), held.open()]
    const made = render(400)
    one.keep('a', made)
    const bytes = held.bytes
    other.keep('a', render(400))
    expect(held.bytes).toBe(bytes)
    expect(other.take('a')).toBe(made)
  })

  it('weigh all that is kept of each', () => {
    const held = new HeldRenders()
    held.open().keep('key', {
      audio: { sampleRate: 48_000, channels: [new Float32Array(10), new Float32Array(10)] },
      power: new Float32Array(5),
      common: new Float32Array(5),
      bands: new Float32Array(25),
    })
    expect(held.bytes).toBe(4 * 55 + 2 * 3)
  })
})

describe('what else is held beside them', () => {
  const bytesOf = ({ byteLength }: Float32Array): number => byteLength
  /** Something of so many bytes, and how many times it was made. */
  const making = (bytes: number) => {
    const its = { times: 0 }
    const make = (): Promise<Float32Array> => {
      its.times += 1
      return Promise.resolve(new Float32Array(bytes / 4))
    }
    return { its, make }
  }

  it('is made once, and is there from then on', async () => {
    const held = new HeldRenders()
    const { its, make } = making(400)
    expect(held.has('a')).toBe(false)
    const first = await held.once('a', make, bytesOf)
    expect(first.isNew).toBe(true)
    expect(held.has('a')).toBe(true)
    expect(await held.once('a', make, bytesOf)).toEqual({ made: first.made, isNew: false })
    expect(its.times).toBe(1)
    // A render of a stretch that goes by the same key is something else.
    expect(held.open().take('a')).toBeUndefined()
  })

  it('has one limit with them, and what was used longest ago goes first', async () => {
    const held = new HeldRenders(1000)
    const piece = held.open()
    piece.keep('stretch', render(400))
    piece.close()
    await held.once('a', making(400).make, bytesOf)
    const again = held.open()
    expect(again.take('stretch')).toBeDefined()
    again.close()
    await held.once('b', making(400).make, bytesOf)
    expect([held.has('a'), held.has('b')]).toEqual([false, true])
    expect(held.open().take('stretch')).toBeDefined()
    expect(held.bytes).toBeLessThanOrEqual(1000)

    // To ask for one that is there is to use it.
    const two = new HeldRenders(1000)
    for (const key of ['a', 'b', 'a', 'c']) await two.once(key, making(400).make, bytesOf)
    expect(['a', 'b', 'c'].map((key) => two.has(key))).toEqual([true, false, true])
  })

  it('is not held where it is larger than all that may be, and nothing is let go for it', async () => {
    const held = new HeldRenders(1000)
    await held.once('a', making(400).make, bytesOf)
    const large = making(4000)
    expect((await held.once('large', large.make, bytesOf)).made).toHaveLength(1000)
    expect([held.has('a'), held.has('large')]).toEqual([true, false])
    expect((await held.once('large', large.make, bytesOf)).isNew).toBe(true)
    expect(large.its.times).toBe(2)
  })

  it('is made a single time for all that ask for it at once', async () => {
    const held = new HeldRenders()
    const { its, make } = making(400)
    const all = await Promise.all([1, 2, 3].map(() => held.once('a', make, bytesOf)))
    expect(all.map(({ isNew }) => isNew)).toEqual([true, false, false])
    expect(its.times).toBe(1)
  })

  it('is not held where its making failed, and whoever waited for that makes it', async () => {
    const held = new HeldRenders()
    const failing = held.once<Float32Array>(
      'a',
      () => Promise.reject(new Error('It was ended.')),
      bytesOf,
    )
    const { its, make } = making(400)
    const waiting = held.once('a', make, bytesOf)
    await expect(failing).rejects.toThrow('It was ended.')
    expect((await waiting).isNew).toBe(true)
    expect(its.times).toBe(1)
  })

  it('is not waited for by who was ended, and is there for the others', async () => {
    const held = new HeldRenders()
    let finish = (_: Float32Array): void => undefined
    const slow = held.once(
      'a',
      () => new Promise<Float32Array>((resolve) => (finish = resolve)),
      bytesOf,
    )
    const ending = new AbortController()
    const left = held.once('a', making(400).make, bytesOf, ending.signal)
    ending.abort(new Error('Nobody waits for it.'))
    await expect(left).rejects.toThrow('Nobody waits for it.')
    finish(new Float32Array(100))
    expect((await slow).isNew).toBe(true)
    expect(held.has('a')).toBe(true)
  })
})
