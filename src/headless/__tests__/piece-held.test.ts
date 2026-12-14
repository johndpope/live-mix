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
