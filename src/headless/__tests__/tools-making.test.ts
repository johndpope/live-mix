// What is being made while calls come and go: a call that leaves, one that is
// told to come back, one that fails, and what each of them leaves for the next.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type HowFar, type MakeRun, Making, type Order } from '../tools/making'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

/** A making that ends when the test says so. */
class Work implements Order<string> {
  readonly content: string
  readonly begun: MakeRun[] = []
  finish: (made: string) => void = () => undefined
  fail: (error: Error) => void = () => undefined

  constructor(
    readonly name: string,
    content = name,
  ) {
    this.content = content
  }

  readonly make = (run: MakeRun): Promise<string> => {
    this.begun.push(run)
    return new Promise((resolve, reject) => {
      this.finish = resolve
      this.fail = reject
    })
  }
}

/** Long enough for everything that waits on nothing to be done. */
const settled = (): Promise<void> => vi.advanceTimersByTimeAsync(0).then(() => undefined)

describe('a call for something to be made', () => {
  it('waits for it, and hears how far it is, which never goes back', async () => {
    const making = new Making()
    const rain = new Work('rain')
    const heard: HowFar[] = []
    const call = making.order(rain, { onProgress: (done, said) => heard.push({ done, said }) })
    await settled()
    rain.begun[0].onProgress(0.5, 'half')
    rain.begun[0].onProgress(0.4, 'less')
    rain.begun[0].onProgress(0.5, 'still half')
    rain.finish('rain')
    expect(await call).toEqual({ made: 'rain' })
    expect(heard).toEqual([
      { done: 0.5, said: 'half' },
      { done: 0.5, said: 'still half' },
    ])
    // Somebody had it.
    expect(making.has('rain')).toBe(false)
    expect(await making.join('rain')).toBeUndefined()
  })

  it('is told how far it is once it has waited, and what is made is there for the next one', async () => {
    const making = new Making(1000)
    const rain = new Work('rain')
    const first = making.order(rain)
    await settled()
    rain.begun[0].onProgress(0.25, 'a quarter')
    await vi.advanceTimersByTimeAsync(1000)
    expect(await first).toEqual({ howFar: { done: 0.25, said: 'a quarter' } })
    rain.finish('rain')
    await settled()
    expect(making.has('rain')).toBe(true)
    expect(await making.join('rain')).toEqual({ made: 'rain' })
    expect(making.has('rain')).toBe(false)
  })

  it('has its name among those of what is being made, until somebody has had it', async () => {
    const making = new Making(1000)
    const [rain, snow] = [new Work('rain'), new Work('snow')]
    const calls = [making.order(rain), making.order(snow)]
    await vi.advanceTimersByTimeAsync(1000)
    await Promise.all(calls)
    rain.finish('rain')
    await settled()
    expect(making.names()).toEqual(['rain', 'snow'])
    await making.join('rain')
    expect(making.names()).toEqual(['snow'])
  })

  it('can know that it was made before the call came, until somebody has had it', async () => {
    const making = new Making(1000)
    const [rain, snow] = [new Work('rain'), new Work('snow')]
    const calls = [making.order(rain), making.order(snow)]
    await vi.advanceTimersByTimeAsync(1000)
    await Promise.all(calls)
    const areMade = () => [rain, snow, new Work('rain', 'five')].map((each) => making.isMade(each))
    expect(areMade()).toEqual([false, false, false])
    rain.finish('rain')
    await settled()
    expect(areMade()).toEqual([true, false, false])
    await making.order(rain)
    // What failed is there for the next one too, and was not made.
    snow.fail(new Error('the disk is full'))
    await settled()
    expect(areMade()).toEqual([false, false, false])
  })

  it('waits for what is already being made of the same, and not of anything else', async () => {
    const making = new Making()
    const [one, two] = [new Work('rain', 'three'), new Work('rain', 'four')]
    const calls = [making.order(one), making.order(one), making.order(two)]
    await settled()
    expect(one.begun).toHaveLength(1)
    expect(two.begun).toHaveLength(1)
    expect([making.hasOrder(one), making.hasOrder(new Work('rain', 'five'))]).toEqual([true, false])
    one.finish('three')
    two.finish('four')
    expect(await Promise.all(calls)).toEqual([
      { made: 'three' },
      { made: 'three' },
      { made: 'four' },
    ])
  })

  it('that only knows a name waits for what was last begun under it', async () => {
    const making = new Making(1000)
    const [one, two] = [new Work('rain', 'three'), new Work('rain', 'four')]
    const calls = [making.order(one), making.order(two)]
    await vi.advanceTimersByTimeAsync(1000)
    await Promise.all(calls)
    two.finish('four')
    expect(await making.join('rain')).toEqual({ made: 'four' })
    one.finish('three')
    expect(await making.join('rain')).toEqual({ made: 'three' })
  })

  it('waits for ever where it has all the time there is', async () => {
    const rain = new Work('rain')
    const call = new Making(Infinity).order(rain)
    await vi.advanceTimersByTimeAsync(1e9)
    rain.finish('rain')
    expect(await call).toEqual({ made: 'rain' })
  })

  it('has waited for so long since it came, whatever it did before it asked for this', async () => {
    const making = new Making(1000)
    const rain = new Work('rain')
    const began = performance.now()
    await vi.advanceTimersByTimeAsync(700)
    const heard: unknown[] = []
    const call = making.order(rain, { began }).then((outcome) => heard.push(outcome))
    await vi.advanceTimersByTimeAsync(299)
    expect(heard).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    await call
    expect(heard).toEqual([{ howFar: { done: 0, said: 'just begun' } }])
    // One that comes to it too late is told at once how far it is, and has what is made all the same.
    const late = making.join('rain', { began })
    await settled()
    expect(await late).toHaveProperty('howFar')
    rain.finish('rain')
    await settled()
    expect(await making.join('rain', { began })).toEqual({ made: 'rain' })
  })
})

describe('a call that is ended', () => {
  const ended = new Error('the person stopped it')

  it('ends what it had begun', async () => {
    const making = new Making()
    const rain = new Work('rain')
    const end = new AbortController()
    const call = making.order(rain, { signal: end.signal })
    await settled()
    end.abort(ended)
    await expect(call).rejects.toBe(ended)
    expect(rain.begun[0].signal.aborted).toBe(true)
    expect(making.has('rain')).toBe(false)
  })

  it('leaves it to another call that waits for the same', async () => {
    const making = new Making()
    const rain = new Work('rain')
    const end = new AbortController()
    const [call, other] = [making.order(rain, { signal: end.signal }), making.order(rain)]
    await settled()
    end.abort(ended)
    await expect(call).rejects.toBe(ended)
    expect(rain.begun[0].signal.aborted).toBe(false)
    rain.finish('rain')
    expect(await other).toEqual({ made: 'rain' })
  })

  it('leaves what a call was told goes on', async () => {
    const making = new Making(1000)
    const rain = new Work('rain')
    const first = making.order(rain)
    await vi.advanceTimersByTimeAsync(1000)
    await first
    const end = new AbortController()
    const second = making.join('rain', { signal: end.signal })
    end.abort(ended)
    await expect(second).rejects.toBe(ended)
    expect(rain.begun[0].signal.aborted).toBe(false)
    expect(making.has('rain')).toBe(true)
  })

  it('begins nothing where it was ended before', async () => {
    const making = new Making()
    const rain = new Work('rain')
    await expect(making.join('rain', { signal: AbortSignal.abort(ended) })).resolves.toBeUndefined()
    await expect(making.order(rain, { signal: AbortSignal.abort(ended) })).rejects.toBe(ended)
    await settled()
    expect(rain.begun.every(({ signal }) => signal.aborted)).toBe(true)
    expect(making.has('rain')).toBe(false)
  })
})

describe('what is ended by its name', () => {
  it('is all that is made under it, and those who wait hear why', async () => {
    const making = new Making()
    const [rain, hail] = [new Work('rain'), new Work('hail')]
    const calls = [making.order(rain), making.order(hail)]
    await settled()
    rain.begun[0].signal.addEventListener('abort', () => {
      rain.fail(rain.begun[0].signal.reason as Error)
    })
    expect(making.stop('rain')).toBe(true)
    await expect(calls[0]).rejects.toThrow('the making of rain was stopped')
    expect(hail.begun[0].signal.aborted).toBe(false)
    expect(making.stop('rain')).toBe(false)
    hail.finish('hail')
    expect(await calls[1]).toEqual({ made: 'hail' })
  })
})

describe('what is made under a name and nobody has had yet', () => {
  it('is known by the name, and held all the same, for as long as nothing is still being made', async () => {
    const making = new Making(1000)
    const [one, two] = [new Work('rain', 'three'), new Work('rain', 'four')]
    const calls = [making.order(one), making.order(two), making.order(new Work('hail'))]
    await vi.advanceTimersByTimeAsync(1000)
    await Promise.all(calls)
    expect(await making.madeAs('snow')).toBeUndefined()
    expect(await making.madeAs('rain')).toBeUndefined()
    two.finish('four')
    await settled()
    expect(await making.madeAs('rain')).toBeUndefined()
    one.finish('three')
    await settled()
    // The one that was begun last is the newest.
    expect(await making.madeAs('rain')).toBe('four')
    expect(await making.madeAs('rain')).toBe('four')
    expect(await making.join('rain')).toEqual({ made: 'four' })
    expect(await making.madeAs('rain')).toBe('three')
  })
})

describe('what was ordered and has been made, but for writing it down', () => {
  it('is waited for by its name, and is not made yet', async () => {
    const making = new Making(0)
    const rain = new Work('rain')
    const first = making.order(rain)
    await settled()
    await first
    rain.begun[0].onWriting()
    const made = making.madeAs('rain')
    expect(making.isMade(rain)).toBe(false)
    expect(making.failedAs('rain')).toBeUndefined()
    // Whoever would change it waits for it still.
    expect(making.isGoingOn('rain')).toBe(true)
    rain.finish('rain')
    expect(await made).toBe('rain')
    expect(making.isMade(rain)).toBe(true)
    expect(making.isGoingOn('rain')).toBe(false)
  })
})

describe('what was begun under a name', () => {
  it('goes on until it is made or has failed, whether or not anybody has heard of it', async () => {
    const making = new Making(1000)
    const [one, two] = [new Work('rain', 'three'), new Work('rain', 'four')]
    const calls = [making.order(one), making.order(two)]
    await vi.advanceTimersByTimeAsync(1000)
    await Promise.all(calls)
    expect([making.isGoingOn('rain'), making.isGoingOn('snow')]).toEqual([true, false])
    two.finish('four')
    await settled()
    expect(making.isGoingOn('rain')).toBe(true)
    one.fail(new Error('the disk is full'))
    await settled()
    expect([making.has('rain'), making.isGoingOn('rain')]).toEqual([true, false])
  })

  /** Work that is done at once and is kept when its turn has come, as a version is. */
  const keeping = (content: string, kept: string[], done?: Promise<unknown>): Order<string> => ({
    ...{ name: 'rain', content },
    make: async ({ turn }) => {
      await done
      await turn()
      kept.push(content)
      return content
    },
  })

  it('is led to by it where it was begun last, and never again once there is another', async () => {
    const making = new Making(0)
    const [first, last] = [new Work('rain', 'first'), new Work('rain', 'last')]
    for (const work of [first, last]) {
      const call = making.order(work)
      await settled()
      expect(await call).toHaveProperty('howFar')
      work.finish(work.content)
      await settled()
    }
    expect(await making.madeAs('rain')).toBe('last')
    expect(await making.join('rain')).toEqual({ made: 'last' })
    expect(await making.join('rain')).toBeUndefined()
    // It is held all the same. Whoever sends it again has it, and it is not made twice.
    expect(await making.madeAs('rain')).toBe('first')
    expect(await making.order(first)).toEqual({ made: 'first' })
    expect(first.begun).toHaveLength(1)
  })

  it('is waited for by it while it goes on, though what was begun after it is over', async () => {
    const making = new Making(0)
    const [first, last] = [new Work('rain', 'first'), new Work('rain', 'last')]
    const calls = [making.order(first), making.order(last)]
    await settled()
    await Promise.all(calls)
    last.fail(new Error('no'))
    await settled()
    await expect(making.join('rain')).rejects.toThrow('no')
    const call = making.join('rain')
    first.finish('first')
    expect(await call).toEqual({ made: 'first' })
  })

  it('is kept in the order in which it was asked for, whatever is done first', async () => {
    const making = new Making()
    const kept: string[] = []
    let done: () => void = () => undefined
    const slow = new Promise<void>((resolve) => (done = resolve))
    const calls = [
      making.order(keeping('one', kept, slow)),
      making.order(keeping('two', kept)),
      making.order({ ...keeping('else', kept), name: 'snow' }),
    ]
    await settled()
    expect(kept).toEqual(['else'])
    done()
    expect(await Promise.all(calls)).toEqual(['one', 'two', 'else'].map((made) => ({ made })))
    expect(kept).toEqual(['else', 'one', 'two'])
  })

  it('has its turn also after one that failed, and none once it was ended', async () => {
    const making = new Making()
    const kept: string[] = []
    const [first, last] = [new Work('rain', 'first'), new Work('rain', 'last')]
    const calls = [making.order(first), making.order(keeping('two', kept))]
    await settled()
    first.fail(new Error('the disk is full'))
    await expect(calls[0]).rejects.toThrow('the disk is full')
    expect(await calls[1]).toEqual({ made: 'two' })
    void making.order(last).catch(() => undefined)
    const waits = making.order(keeping('three', kept))
    await settled()
    making.stop('rain')
    await expect(waits).rejects.toThrow('the making of rain was stopped')
    last.finish('last')
    await settled()
    expect(kept).toEqual(['two'])
  })

  it('is as good as made once it is being kept, and whoever would end it has it', async () => {
    const making = new Making(1000)
    let done: (made: string) => void = () => undefined
    const order: Order<string> = {
      ...{ name: 'rain', content: 'rain' },
      make: async ({ turn }) => {
        await turn()
        return new Promise((resolve) => (done = resolve))
      },
    }
    const call = making.order(order)
    await vi.advanceTimersByTimeAsync(1000)
    expect(await call).toHaveProperty('howFar')
    const its = making.madeAs('rain')
    await settled()
    done('rain')
    expect(await its).toBe('rain')
    expect(await making.join('rain')).toEqual({ made: 'rain' })
  })
})

describe('the end of all making', () => {
  it('is the end of what a call waits for and of what goes on, and nothing is begun after it', async () => {
    const making = new Making(10)
    const [rain, hail, snow] = [new Work('rain'), new Work('hail'), new Work('snow')]
    const told = making.order(rain)
    await vi.advanceTimersByTimeAsync(10)
    expect(await told).toHaveProperty('howFar')
    const waits = making.order(hail)
    await settled()
    hail.begun[0].signal.addEventListener('abort', () => {
      hail.fail(hail.begun[0].signal.reason as Error)
    })
    making.close(new Error('the program was ended'))
    await expect(waits).rejects.toThrow('the program was ended')
    expect(rain.begun[0].signal.reason).toEqual(new Error('the program was ended'))
    await expect(making.order(snow)).rejects.toThrow('the program was ended')
    expect(snow.begun).toEqual([])
  })
})

describe('what goes wrong', () => {
  it('is heard by whoever waits, and is over then', async () => {
    const making = new Making()
    const rain = new Work('rain')
    const calls = [making.order(rain), making.order(rain)]
    await settled()
    rain.fail(new Error('the disk is full'))
    for (const call of calls) await expect(call).rejects.toThrow('the disk is full')
    expect(making.has('rain')).toBe(false)
  })

  it('is heard by the next one who asks, where nobody waited', async () => {
    const making = new Making(1000)
    const rain = new Work('rain')
    const first = making.order(rain)
    await vi.advanceTimersByTimeAsync(1000)
    await first
    rain.fail(new Error('the disk is full'))
    await settled()
    await expect(making.join('rain')).rejects.toThrow('the disk is full')
    expect(await making.join('rain')).toBeUndefined()
  })

  it('is known by the name until somebody has heard it, where nothing is still being made', async () => {
    const making = new Making(1000)
    const [one, two] = [new Work('rain', 'three'), new Work('rain', 'four')]
    const calls = [making.order(one), making.order(two)]
    await vi.advanceTimersByTimeAsync(1000)
    await Promise.all(calls)
    two.fail(new Error('the disk is full'))
    await settled()
    expect(making.failedAs('snow')).toBeUndefined()
    expect(making.failedAs('rain')).toBeUndefined()
    one.finish('three')
    await settled()
    // The one that was begun last failed, and the one before it is there after that.
    expect(await making.madeAs('rain')).toBeUndefined()
    expect(making.failedAs('rain')).toEqual({ why: new Error('the disk is full') })
    await expect(making.join('rain')).rejects.toThrow('the disk is full')
    expect(making.failedAs('rain')).toBeUndefined()
    expect(await making.madeAs('rain')).toBe('three')
  })

  it('leaves what was begun after it there under the name', async () => {
    const making = new Making(1000)
    const [one, two] = [new Work('rain', 'three'), new Work('rain', 'four')]
    const calls = [making.order(one), making.order(two)]
    await vi.advanceTimersByTimeAsync(1000)
    await Promise.all(calls)
    one.fail(new Error('the disk is full'))
    two.finish('four')
    await settled()
    expect(await making.madeAs('rain')).toBe('four')
    expect(making.failedAs('rain')).toBeUndefined()
    await making.join('rain')
    await expect(making.join('rain')).rejects.toThrow('the disk is full')
  })

  it('at once is heard as any other is', async () => {
    const making = new Making()
    const order: Order<string> = {
      ...{ name: 'rain', content: 'rain' },
      make: () => {
        throw new Error('there is no such thing')
      },
    }
    await expect(making.order(order)).rejects.toThrow('there is no such thing')
    expect(making.has('rain')).toBe(false)
  })
})
