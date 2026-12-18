import { describe, expect, it } from 'vitest'

import { asAudioContext, HeadlessBuffer } from '../../headless/context'
import { contextOf } from '../../headless/__tests__/context-support'
import { createLoader, type Loader, type LoaderOptions, soundsOf, type Wanted } from '../loader'
import { createLost } from '../lost'
import { decode, type Shelf, shelf } from './support'

const MB = 2 ** 20

/** The numbers from `first` on, which tell where in a file a stretch was cut. */
const counted = (frames: number, first = 0): Float32Array =>
  Float32Array.from({ length: frames }, (_, i) => first + i)

const whole = (url: string, more: Partial<Wanted> = {}): Wanted => ({
  key: url,
  name: `the sound "${url}"`,
  file: { url },
  ...more,
})

/** Waits until everything that is on its way has come as far as it can. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

interface Made {
  loader: Loader
  files: Shelf
  said: Map<string, string | null>
  time: { now: number }
}

function made(files: Record<string, Float32Array[]>, options: Partial<LoaderOptions> = {}): Made {
  const said = new Map<string, string | null>()
  const time = { now: 0 }
  const from = shelf(files)
  const loader = createLoader({
    base: '',
    load: from.load,
    budgetBytes: 96 * MB,
    lost: createLost(() => time.now),
    tell: (key, sentence) => void said.set(key, sentence),
    ...options,
  })
  loader.use(asAudioContext(contextOf(128, { decode })))
  return { loader, files: from, said, time }
}

const samplesOf = (buffer: AudioBuffer | null | undefined): number[] =>
  buffer ? [...buffer.getChannelData(0)] : []

describe('what a file holds', () => {
  it('is cut to where the sound lies in it', async () => {
    const { loader } = made({ 'a.wav': [counted(100), counted(100, 500)] })
    const file = { url: 'a.wav', start: 10, frames: 4, sampleRate: 48000 }
    const buffer = await loader.load({ ...whole('a.wav'), file })
    expect(samplesOf(buffer)).toEqual([10, 11, 12, 13])
    expect([...(buffer?.getChannelData(1) ?? [])]).toEqual([510, 511, 512, 513])
  })

  it('is cut at the same time in it where the decoder gives another rate', async () => {
    const twice = (): Promise<HeadlessBuffer> =>
      Promise.resolve(
        new HeadlessBuffer({ length: 200, sampleRate: 48000, channels: [counted(200)] }),
      )
    const { loader } = made({ 'a.wav': [counted(100)] })
    loader.use(asAudioContext(contextOf(128, { decode: twice })))
    const file = { url: 'a.wav', start: 10, frames: 3, sampleRate: 24000 }
    const buffer = await loader.load({ ...whole('a.wav'), file })
    expect(samplesOf(buffer)).toEqual([20, 21, 22, 23, 24, 25])
  })

  it('is never longer than the file, whatever was said: that much is not asked of the memory', async () => {
    const { loader } = made({ 'a.wav': [counted(12)] })
    const file = { url: 'a.wav', start: 10, frames: 4, sampleRate: 48000 }
    expect(samplesOf(await loader.load({ ...whole('a.wav'), file }))).toEqual([10, 11])
    expect(loader.bytes).toBe(2 * 4)
  })

  it('is missing where the file ends before it begins, and that is said', async () => {
    const { loader, said } = made({ 'a.wav': [counted(12)] })
    const file = { url: 'a.wav', start: 12, frames: 4, sampleRate: 48000 }
    expect(await loader.load({ ...whole('a.wav'), file })).toBeNull()
    expect(said.get('a.wav')).toMatch(/"a\.wav" could not be had.*from frame 12 on/i)
  })

  it('is taken whole where nothing was said of it', async () => {
    const { loader } = made({ 'a.wav': [counted(5)] })
    expect(samplesOf(await loader.load(whole('a.wav')))).toEqual([0, 1, 2, 3, 4])
  })

  it('is asked for in the folder of the bank, once for all who want it', async () => {
    const { loader, files } = made({ 'sounds/a.wav': [counted(5)] }, { base: 'sounds/' })
    const [one, other] = await Promise.all([
      loader.load(whole('a.wav')),
      loader.load(whole('a.wav')),
    ])
    expect(samplesOf(one)).toHaveLength(5)
    expect(other).toBe(one)
    expect(loader.get(whole('a.wav'))).toBe(one)
    expect(files.asked).toEqual(['sounds/a.wav'])
  })
})

describe('a source', () => {
  it('has a sound for each of its files', () => {
    const file = { start: 0, frames: 4, sampleRate: 48000 }
    const files = [
      { url: 'a.wav', ...file },
      { url: 'b.wav', ...file },
    ]
    expect(soundsOf('sound', 'door', { files }).map((each) => each.file?.url)).toEqual([
      'a.wav',
      'b.wav',
    ])
  })

  it('without files is rendered, each variation by itself, and kept like a file', async () => {
    const rendered: [unknown, number][] = []
    const render: LoaderOptions['render'] = (source, variation) => {
      rendered.push([source.sound, variation])
      return Promise.resolve({ channels: [counted(3, variation * 10)], sampleRate: 48000 })
    }
    const { loader, files } = made({}, { render })
    const sounds = soundsOf('sound', 'door', { sound: 'knock', variations: 2 })
    expect(sounds).toHaveLength(2)
    expect(samplesOf(await loader.load(sounds[0]))).toEqual([0, 1, 2])
    expect(samplesOf(await loader.load(sounds[1]))).toEqual([10, 11, 12])
    expect(samplesOf(await loader.load(sounds[1]))).toEqual([10, 11, 12])
    expect(rendered).toEqual([
      ['knock', 0],
      ['knock', 1],
    ])
    expect(files.asked).toEqual([])
    expect(loader.bytes).toBe(2 * 3 * 4)
  })

  it('without files is missing where nothing renders it', async () => {
    const { loader, said } = made({})
    const [only] = soundsOf('sound', 'door', { sound: 'knock' })
    expect(await loader.load(only)).toBeNull()
    expect(said.get(only.key)).toMatch(/the sound "door".*no file/i)
  })
})

describe('what could not be had', () => {
  it('is said in a sentence that names it, and is not asked for again at once', async () => {
    const { loader, files, said, time } = made({})
    expect(await loader.load(whole('a.wav'))).toBeNull()
    expect(said.get('a.wav')).toMatch(/the sound "a\.wav".*there is no such file/i)
    expect(loader.isLost(whole('a.wav'))).toBe(true)
    time.now = 5
    expect(await loader.load(whole('a.wav'))).toBeNull()
    expect(files.asked).toHaveLength(1)
  })

  it('is asked for again after a while, and taken back when it comes', async () => {
    let there = false
    const { loader, said, time } = made(
      {},
      {
        load: (url) =>
          there ? shelf({ [url]: [counted(3)] }).load(url) : Promise.reject(new Error('gone')),
      },
    )
    await loader.load(whole('a.wav'))
    there = true
    time.now = 60
    expect(loader.isLost(whole('a.wav'))).toBe(false)
    expect(samplesOf(await loader.load(whole('a.wav')))).toEqual([0, 1, 2])
    expect(said.get('a.wav')).toBeNull()
  })

  it('is asked for again at once on another context, whose decoder may read it', async () => {
    const { loader, files, said } = made({ 'a.wav': [counted(3)] })
    const reads = () => Promise.reject(new Error('it is of no kind I know'))
    loader.use(asAudioContext(contextOf(128, { decode: reads })))
    expect(await loader.load(whole('a.wav'))).toBeNull()
    expect(said.get('a.wav')).toMatch(/of no kind/)
    loader.use(asAudioContext(contextOf(128, { decode })))
    expect(samplesOf(await loader.load(whole('a.wav')))).toEqual([0, 1, 2])
    expect(files.asked).toHaveLength(2)
    expect(said.get('a.wav')).toBeNull()
  })

  it('is not a file whose context went while it was on its way: the next one decodes it', async () => {
    let come = (): void => {}
    const coming = new Promise<void>((resolve) => {
      come = resolve
    })
    const { load } = shelf({ 'a.wav': [counted(3)] })
    const { loader } = made({}, { load: (url) => coming.then(() => load(url)) })
    const reads = () => Promise.reject(new Error('this context is closed'))
    loader.use(asAudioContext(contextOf(128, { decode: reads })))
    const loading = loader.load(whole('a.wav'))
    await settled()
    loader.use(asAudioContext(contextOf(128, { decode })))
    come()
    expect(samplesOf(await loading)).toEqual([0, 1, 2])
  })

  it('may be a file that no decoder reads, or one that breaks as it is asked for', async () => {
    const { loader, said } = made(
      {},
      {
        load: (url) => {
          if (url === 'a.wav') return Promise.resolve(new ArrayBuffer(7))
          throw new Error('broken')
        },
      },
    )
    expect(await loader.load(whole('a.wav'))).toBeNull()
    expect(await loader.load(whole('b.wav'))).toBeNull()
    expect([...said.keys()]).toEqual(['a.wav', 'b.wav'])
  })
})

describe('the budget', () => {
  const FRAMES = 100
  const SOUND = FRAMES * 4
  const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
  const files = Object.fromEntries(names.map((name) => [name, [counted(FRAMES)]]))
  const there = (loader: Loader) => names.filter((name) => loader.get(whole(name)))

  it('drops first what was used longest ago', async () => {
    const { loader } = made(files, { budgetBytes: 3 * SOUND })
    for (const name of ['a', 'b', 'c']) await loader.load(whole(name))
    loader.get(whole('a'))
    await loader.load(whole('d'))
    expect(loader.bytes).toBe(3 * SOUND)
    expect(there(loader)).toEqual(['a', 'c', 'd'])
  })

  it('never drops what is kept, until whoever keeps it lets go', async () => {
    const { loader } = made(files, { budgetBytes: 2 * SOUND })
    const first = loader.keep([whole('a')])
    const second = loader.keep([whole('a')])
    for (const name of ['a', 'b', 'c', 'd']) await loader.load(whole(name))
    expect(there(loader)).toEqual(['a', 'd'])
    first()
    first()
    for (const name of ['b', 'c']) await loader.load(whole(name))
    expect(there(loader)).toEqual(['a', 'c'])
    second()
    for (const name of ['b', 'd']) await loader.load(whole(name))
    expect(there(loader)).toEqual(['b', 'd'])
  })

  it('is no more taken by what was kept for a context that is gone', async () => {
    const { loader } = made(files, { budgetBytes: 2 * SOUND })
    loader.keep([whole('a')])
    for (const name of ['a', 'b']) await loader.load(whole(name))
    loader.use(asAudioContext(contextOf(128, { decode })))
    for (const name of ['c', 'd']) await loader.load(whole(name))
    expect(there(loader)).toEqual(['c', 'd'])
  })

  it('is given back whole at the end, and what still comes is not kept', async () => {
    const { loader } = made(files)
    await loader.load(whole('a'))
    const late = loader.load(whole('b'))
    loader.dispose()
    await late
    expect(loader.bytes).toBe(0)
  })

  it('leaves a quarter of itself to the rest where what is kept takes more than all of it', async () => {
    const { loader } = made(files, { budgetBytes: 4 * SOUND })
    const kept = ['a', 'b', 'c', 'd', 'e'].map((name) => whole(name))
    loader.keep(kept)
    for (const each of kept) await loader.load(each)
    for (const name of ['f', 'g']) await loader.load(whole(name))
    expect(there(loader)).toEqual(['a', 'b', 'c', 'd', 'e', 'g'])
  })

  it('has no more than a quarter for spoken lines', async () => {
    const { loader } = made(files, { budgetBytes: 8 * SOUND })
    await loader.load(whole('a'))
    for (const name of ['b', 'c', 'd']) await loader.load(whole(name, { line: true }))
    expect(there(loader)).toEqual(['a', 'c', 'd'])
  })
})

describe('what is loaded ahead', () => {
  /** A loader whose files come one by one when they are told to. */
  const slow = () => {
    const asked: string[] = []
    const answers = new Map<string, () => void>()
    const { loader } = made(
      {},
      {
        load: (url) =>
          new Promise((resolve) => {
            asked.push(url)
            answers.set(
              url,
              () =>
                void shelf({ [url]: [counted(3)] })
                  .load(url)
                  .then(resolve),
            )
          }),
      },
    )
    return { loader, asked, answers }
  }
  const ahead = Array.from({ length: 20 }, (_, i) => whole(`ahead ${i}`))

  it('goes a few at a time, and what is wanted now does not wait for it', async () => {
    const { loader, asked, answers } = slow()
    const all = ahead.map((each) => loader.load(each, 'ahead'))
    await settled()
    const atOnce = asked.length
    expect(atOnce).toBeGreaterThan(1)
    expect(atOnce).toBeLessThan(10)
    void loader.load(whole('now'))
    void loader.load(ahead[19])
    await settled()
    expect(asked.slice(atOnce)).toEqual(['now', 'ahead 19'])
    // One that never answers keeps the rest waiting no longer than its own turn.
    while (answers.size > 1) {
      for (const [url, answer] of answers) {
        if (url === 'ahead 0') continue
        answers.delete(url)
        answer()
      }
      await settled()
    }
    expect(await Promise.all(all.slice(1))).not.toContain(null)
    expect(new Set(asked).size).toBe(asked.length)
  })

  it('goes on with what somebody keeps, and then in the order it was asked for', async () => {
    const { loader, asked, answers } = slow()
    for (const each of ahead) void loader.load(each, 'ahead')
    const letGo = loader.keep(ahead.slice(12, 14))
    await settled()
    const atOnce = asked.length
    for (let i = 0; i < 3; i += 1) {
      answers.get(`ahead ${i}`)?.()
      await settled()
    }
    expect(asked.slice(atOnce)).toEqual(['ahead 12', 'ahead 13', `ahead ${atOnce}`])
    letGo()
  })

  it('is not asked for any more once everything is given back', async () => {
    const { loader, asked, answers } = slow()
    for (const each of ahead) void loader.load(each, 'ahead')
    await settled()
    const atOnce = asked.length
    loader.dispose()
    for (const answer of [...answers.values()]) answer()
    await settled()
    expect(await loader.load(whole('now'))).toBeNull()
    expect(asked).toHaveLength(atOnce)
    expect(loader.bytes).toBe(0)
  })
})
