import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { HeadlessBuffer } from '../../headless/context'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { createGameAudio, type GameAudio } from '../game-audio'
import { type GameBank } from '../types'
import { live } from './page-support'
import { encoded, fileOf, shelf, tone } from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))
afterEach(() => {
  vi.useRealTimers()
})

const CLICK = tone(500, 0.2, 0.2)
const BANK: GameBank = {
  format: 1,
  sounds: { click: { files: [fileOf('click.wav', CLICK)] } },
}

describe('getting ready', () => {
  const never = () => new Promise<ArrayBuffer>(() => {})

  it('takes five seconds at most, whatever does not come', async () => {
    vi.useFakeTimers()
    const { seen, clock } = live()
    const audio = createGameAudio({ bank: BANK, context: () => seen, clock, load: never })
    const ready = vi.fn()
    void audio.prepare().then(ready)
    void audio.prepare({ sounds: ['click'] }).then(ready)
    await vi.advanceTimersByTimeAsync(4900)
    expect(ready).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(100)
    expect(ready).toHaveBeenCalledTimes(2)
    // And the press that comes then finds the rest as it should be.
    audio.wake()
    expect(audio.state().running).toBe('running')
  })

  it('keeps nobody waiting once the game has ended its sound', async () => {
    vi.useFakeTimers()
    const { seen, clock } = live()
    const audio = createGameAudio({ bank: BANK, context: () => seen, clock, load: never })
    const ready = vi.fn()
    void audio.prepare().then(ready)
    await vi.advanceTimersByTimeAsync(10)
    void audio.dispose()
    await vi.advanceTimersByTimeAsync(1)
    expect(ready).toHaveBeenCalled()
  })

  it('fills a quarter of the budget with sounds nobody asked for yet, and no more', async () => {
    const names = Array.from({ length: 40 }, (_, i) => `sound${i}`)
    const { load, asked } = shelf(Object.fromEntries(names.map((name) => [`${name}.wav`, [CLICK]])))
    const { seen, clock } = live()
    const audio = createGameAudio({
      bank: {
        format: 1,
        sounds: Object.fromEntries(
          names.map((name) => [name, { files: [fileOf(`${name}.wav`, CLICK)] }]),
        ),
      },
      ...{ context: () => seen, clock, load },
      budgetBytes: names.length * CLICK.length * 4,
    })
    await audio.prepare()
    // Four are loaded at once, so three may be on their way when the tenth is there.
    expect(asked.length).toBeGreaterThanOrEqual(10)
    expect(asked.length).toBeLessThanOrEqual(13)
    expect(audio.state().bytes).toBe(asked.length * CLICK.length * 4)
  })

  it('asks for four of them at once', async () => {
    vi.useFakeTimers()
    const asked: string[] = []
    const { seen, clock } = live()
    const sounds = Object.fromEntries(
      ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => [name, { files: [fileOf(name, CLICK)] }]),
    )
    const load = (url: string): Promise<ArrayBuffer> => {
      asked.push(url)
      return never()
    }
    const audio = createGameAudio({ bank: { format: 1, sounds }, context: () => seen, clock, load })
    void audio.prepare()
    await vi.advanceTimersByTimeAsync(100)
    expect(asked).toEqual(['a', 'b', 'c', 'd'])
    void audio.dispose()
  })

  it('makes the rooms one after the other, for as long as somebody waits for it', async () => {
    vi.useFakeTimers()
    let made = 0
    const { seen, clock } = live({
      other: {
        /** On a slow machine, where a room takes three seconds. */
        createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
          made += 1
          vi.advanceTimersByTime(3000)
          return new HeadlessBuffer({ numberOfChannels, length, sampleRate })
        },
      },
    })
    const rooms = { hall: { space: 'hall' }, box: { space: 'box' }, cave: { space: 'cave' } }
    const audio = createGameAudio({ bank: { format: 1, rooms }, context: () => seen, clock })
    const ready = vi.fn()
    void audio.prepare().then(ready)
    await vi.advanceTimersByTimeAsync(100)
    expect(ready).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(made).toBe(2)
  })

  it('makes the rooms that are asked for by name, and none of them again', async () => {
    const lengths: number[] = []
    const { seen, clock } = live({
      other: {
        createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
          lengths.push(length)
          return new HeadlessBuffer({ numberOfChannels, length, sampleRate })
        },
      },
    })
    const rooms = { hall: { space: 'hall' }, box: { space: 'box' }, cave: { space: 'cave' } }
    const audio = createGameAudio({ bank: { format: 1, rooms }, context: () => seen, clock })
    await audio.prepare({ rooms: ['cave', 'attic'] })
    expect(lengths).toHaveLength(1)
    expect(audio.state().missing).toContain('The bank has no room called "attic".')
    await audio.prepare({ rooms: ['box', 'cave'] })
    expect(lengths).toHaveLength(2)
    expect(lengths[1]).toBeLessThan(lengths[0])
    audio.wake()
    audio.room('cave')
    expect(lengths).toHaveLength(2)
  })

  it('asks for nothing more once the game has ended its sound, though that still fades', async () => {
    vi.useFakeTimers()
    const asked: string[] = []
    const comes: (() => void)[] = []
    const { seen, clock } = live()
    const sounds = Object.fromEntries(
      Array.from({ length: 12 }, (_, i) => [`s${i}`, { files: [fileOf(`s${i}.wav`, CLICK)] }]),
    )
    const phrases = Array.from({ length: 12 }, (_, i) => ({
      ...{ section: 'A', seconds: 1 },
      files: { main: fileOf(`m${i}.wav`, CLICK) },
    }))
    const audio = createGameAudio({
      bank: { format: 1, sounds, music: { long: { phrases } } },
      ...{ context: () => seen, clock },
      load(url) {
        asked.push(url)
        return new Promise((resolve) => {
          comes.push(() => resolve(encoded(CLICK)))
        })
      },
    })
    void audio.prepare()
    audio.wake()
    await vi.advanceTimersByTimeAsync(10)
    const before = asked.length
    void audio.dispose()
    for (const come of comes) come()
    await vi.advanceTimersByTimeAsync(20)
    expect(before).toBeGreaterThan(4)
    expect(asked).toHaveLength(before)
  })

  it('has what is asked for by name, and by itself what a game begins with', async () => {
    const file = (url: string) => fileOf(url, CLICK)
    const music = (url: string) => ({
      phrases: [{ section: 'A', seconds: 1, files: { main: file(url) } }],
    })
    const all = {
      format: 1,
      sounds: {
        one: { files: [file('one-a.wav'), file('one-b.wav')] },
        two: { files: [file('two.wav')] },
      },
      music: { first: music('first.wav'), second: music('second.wav') },
      ambience: {
        street: {
          beds: { wind: { files: [file('wind.wav')] } },
          now_and_then: { two: { every: [1, 2] } },
        },
        cave: { beds: { drip: { files: [file('drip.wav')] } } },
      },
      stings: { found: { files: [file('found.wav')] } },
      lines: { hello: { file: 'hello.wav' } },
    }
    const askedBy = async (act: (audio: GameAudio) => Promise<void>): Promise<string[]> => {
      const { load, asked } = shelf({})
      const { seen, clock } = live()
      await act(createGameAudio({ bank: all, context: () => seen, clock, load, base: 'sound/' }))
      return asked.map((url) => url.replace('sound/', '').replace('.wav', '')).sort()
    }
    expect(await askedBy((audio) => audio.prepare())).toEqual([
      'first',
      'found',
      'one-a',
      'one-b',
      'two',
      'wind',
    ])
    expect(
      await askedBy((audio) => {
        audio.music('second')
        audio.ambience('cave')
        return audio.prepare()
      }),
    ).toEqual(['drip', 'found', 'one-a', 'one-b', 'second', 'two'])
    expect(
      await askedBy((audio) =>
        audio.prepare({
          sounds: ['one'],
          music: ['second'],
          lines: ['hello'],
          ambience: ['street'],
        }),
      ),
    ).toEqual(['hello', 'one-a', 'one-b', 'second', 'two', 'wind'])
    expect(await askedBy((audio) => audio.prepare({ stings: ['found'] }))).toEqual(['found'])
  })
})
