import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { within } from '../wait'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('a wait with an end', () => {
  it.each([
    ['done', () => Promise.resolve(7)],
    ['given up', () => Promise.reject(new Error('it broke'))],
  ])('is over as soon as the work is %s', async (_, work) => {
    await within(5, work())
    expect(vi.getTimerCount()).toBe(0)
  })

  it('is over after its time where the work never ends', async () => {
    const over = vi.fn()
    void within(5, new Promise(() => {})).then(over)
    await vi.advanceTimersByTimeAsync(4999)
    expect(over).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(over).toHaveBeenCalled()
  })
})
