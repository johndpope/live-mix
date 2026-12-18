import { describe, expect, test } from 'vitest'

import { type Workers } from '../../jobs'
import { HeldRenders } from '../../piece'
import { type Ask, foundBeside, listen } from '../listen'

const workers = (width: number): Workers => ({
  width,
  run: () => {
    throw new Error('nobody asks the workers here')
  },
})

/** Something to find out that says when it is begun, and ends when it is told to. */
function slow(key: string, begun: string[]): { ask: Ask<string>; end: () => void } {
  let end = (): void => undefined
  const over = new Promise<void>((resolve) => {
    end = resolve
  })
  return {
    ask: {
      key,
      find: async () => {
        begun.push(key)
        await over
        return `${key} is found`
      },
    },
    end,
  }
}

const quick = (key: string, begun: string[]): Ask<string> => {
  const { ask, end } = slow(key, begun)
  end()
  return ask
}

/** Until everything that can go on has. */
const settled = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve()
}

describe('what is listened to', () => {
  test('is found once, however often it is asked for', async () => {
    const begun: string[] = []
    const all = [quick('a', begun), quick('b', begun), quick('a', begun)]
    const found = await listen(all, new Map(), { workers: workers(1) })
    expect(begun).toEqual(['a', 'b'])
    expect(all.map(found)).toEqual(['a is found', 'b is found', 'a is found'])
  })

  test('is not found again the next time', async () => {
    const begun: string[] = []
    const held = new Map<string, string>()
    await listen([quick('a', begun)], held, { workers: workers(1) })
    const found = await listen([quick('a', begun), quick('b', begun)], held, {
      workers: workers(1),
    })
    expect(begun).toEqual(['a', 'b'])
    expect(found(quick('a', begun))).toBe('a is found')
  })

  test('is found by as many workers as there are, and no more at once', async () => {
    const begun: string[] = []
    const [a, b, c] = ['a', 'b', 'c'].map((key) => slow(key, begun))
    const all = listen([a.ask, b.ask, c.ask], new Map(), { workers: workers(2) })
    await settled()
    expect(begun).toEqual(['a', 'b'])
    b.end()
    await settled()
    expect(begun).toEqual(['a', 'b', 'c'])
    a.end()
    c.end()
    await all
  })

  test('ends with what went wrong first, and begins nothing after it', async () => {
    const begun: string[] = []
    const wrong: Ask<string> = {
      key: 'wrong',
      find: () => Promise.reject(new Error('no such file')),
    }
    const slower = slow('a', begun)
    const all = listen([slower.ask, wrong, quick('b', begun)], new Map(), { workers: workers(2) })
    await expect(all).rejects.toThrow('no such file')
    slower.end()
    await settled()
    expect(begun).toEqual(['a'])
  })

  test('ends when it is told to', async () => {
    const begun: string[] = []
    const ending = new AbortController()
    const first = slow('a', begun)
    const all = listen([first.ask, quick('b', begun)], new Map(), {
      ...{ workers: workers(1), signal: ending.signal },
    })
    await settled()
    ending.abort(new Error('enough'))
    first.end()
    await expect(all).rejects.toThrow('enough')
    expect(begun).toEqual(['a'])
  })

  test('is held beside the renders of the same pieces', () => {
    const held = new HeldRenders()
    expect(foundBeside(held)).toBe(foundBeside(held))
    expect(foundBeside(held)).not.toBe(foundBeside(new HeldRenders()))
  })

  test('is let go of when much more has been asked for since', async () => {
    const begun: string[] = []
    const held = new Map<string, string>()
    const many = Array.from({ length: 3000 }, (_, i) => quick(String(i), begun))
    await listen([quick('a', begun), quick('b', begun)], held, { workers: workers(1) })
    await listen([quick('a', begun), ...many], held, { workers: workers(1) })
    await listen([], held, { workers: workers(1) })
    // What was used last stays: the one that was asked for again, and not the one beside it.
    expect(held.has('2999')).toBe(true)
    expect(held.size).toBeLessThan(3000)
    expect(held.has('b')).toBe(false)
  })
})
