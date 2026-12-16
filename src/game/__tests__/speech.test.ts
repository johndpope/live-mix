import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { RATE } from '../../headless/__tests__/context-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { encoded, fileOf, gameOf, inTurn, onset, peakDb, tone, toneDb } from './support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

describe('a line', () => {
  const words = inTurn(0.5, tone(1000, 1, 0.5), 0.6, tone(1000, 1, 0.5), 0.5)
  /** Somebody who thinks for three seconds in the middle. */
  const slow = inTurn(0.5, tone(1000, 0.5, 0.5), 3, tone(1000, 0.5, 0.5), 0.5)
  const music = tone(220, 6, 0.1)
  const bed = tone(440, 1, 0.1)
  const bank = {
    music: {
      calm: {
        phrases: [{ section: 'A', seconds: 6, files: { main: fileOf('calm.wav', music) } }],
      },
    },
    ambience: { street: { beds: { wind: { files: [fileOf('wind.wav', bed)] } } } },
    lines: {
      hello: { file: 'hello.wav', who: 'one' },
      quiet: { file: 'quiet.wav', who: 'another' },
      slow: { file: 'slow.wav' },
      never: { file: 'never.wav' },
    },
  }
  const files = {
    'calm.wav': music,
    'wind.wav': bed,
    'hello.wav': words,
    'slow.wav': slow,
    'quiet.wav': words.map((sample) => sample / 10),
  }

  it('turns the music down by 9 dB and the ambience by 6, through a pause in it, and lets them back', async () => {
    const names = { music: ['calm'], ambience: ['street'], lines: ['hello'] }
    const { audio, at, render, events } = await gameOf(13, bank, { files, names })
    audio.music('calm')
    audio.ambience('street')
    at(6, (game) => game.say('hello'))
    const [heard] = await render()

    const before = { music: toneDb(heard, 220, 5, 5.9), bed: toneDb(heard, 440, 5, 5.9) }
    expect(before.music).toBeCloseTo(-20, 0)
    // The line begins 0.1 s after it was asked for, with 0.06 s of the silence before its first word. Its
    // first second is over at 7.16, the pause in it at 7.76 and its last word at 8.76.
    expect(
      onset(
        heard.map((sample, i) => (i < 6 * RATE ? 0 : sample)),
        6,
      ),
    ).toBeLessThan(6.2)
    expect(toneDb(heard, 1000, 6.05, 6.12)).toBeLessThan(-60)
    expect(toneDb(heard, 1000, 6.3, 7.1)).toBeGreaterThan(-25)
    for (const [from, to] of [
      [6.4, 7.1],
      [7.3, 7.7],
      [7.9, 8.7],
    ]) {
      expect(toneDb(heard, 220, from, to) - before.music).toBeCloseTo(-9, 0)
      expect(toneDb(heard, 440, from, to) - before.bed).toBeCloseTo(-6, 0)
    }
    expect(toneDb(heard, 220, 11.5, 12) - before.music).toBeCloseTo(0, 0)
    expect(toneDb(heard, 440, 11.5, 12) - before.bed).toBeCloseTo(0, 0)
    expect(
      events
        .filter(({ what }) => what.startsWith('line'))
        .map(({ what, at: time }) => [what, time.toFixed(1)]),
    ).toEqual([
      ['line', '6.1'],
      ['line over', '8.9'],
    ])
  })

  it('has the rest down before its first word and through a long pause, and no longer than it is said', async () => {
    const heardWith = async (hushed: boolean): Promise<(from: number, to: number) => number> => {
      const { audio, at, render } = await gameOf(
        8.6,
        { music: bank.music, lines: bank.lines },
        { files, names: { music: ['calm'], lines: ['slow'] } },
      )
      audio.music('calm')
      at(2, (game) => game.say('slow'))
      if (hushed) at(3.5, (game) => game.hush())
      const [heard] = await render()
      // By itself the music is at -20 dB.
      return (from, to) => toneDb(heard, 220, from, to) + 20
    }
    // It begins at 2.1 and its first word at 2.16. The pause is from 2.66 to 5.66, and the last word is over at 6.16.
    const said = await heardWith(false)
    expect(said(2.11, 2.16)).toBeLessThan(-6)
    expect(said(5, 5.6)).toBeCloseTo(-9, 0)
    expect(said(8.2, 8.6)).toBeGreaterThan(-1)
    const hushed = await heardWith(true)
    expect(hushed(3, 3.5)).toBeCloseTo(-9, 0)
    expect(hushed(5, 5.6)).toBeGreaterThan(-1)
  })

  it('is as loud as every other, however it was recorded', async () => {
    const names = { lines: ['hello', 'quiet'] }
    const { at, render, audio } = await gameOf(8, bank, { files, names })
    at(0.5, (game) => {
      game.say('hello')
      game.say('quiet')
    })
    at(1, () => {
      expect(audio.state().saying).toBe('hello')
      expect(audio.state().waiting).toEqual(['quiet'])
    })
    const [heard] = await render()
    // A sine that is heard on both sides is as many LUFS as its peak has dB, or nearly.
    const loud = toneDb(heard, 1000, 0.8, 1.5)
    expect(loud).toBeGreaterThan(-20)
    expect(loud).toBeLessThan(-18)
    // The first one is over at 3.41, and 0.6 s after it somebody else answers.
    expect(peakDb(heard, 3.45, 4)).toBeLessThan(-60)
    expect(toneDb(heard, 1000, 4.3, 5)).toBeCloseTo(loud, 1)
    expect(audio.state().played).toEqual({ hello: 1, quiet: 1 })
  })

  it('stands where the game says, and is never so far away that nobody understands it', async () => {
    const { at, render } = await gameOf(
      5.5,
      { lines: bank.lines },
      { files, names: { lines: ['hello'] } },
    )
    at(0.5, (game) => game.say('hello', { x: 1, distance: 16 }))
    at(4, (game) => game.say('hello'))
    const [left, right] = await render()
    const of = (samples: Float32Array, asked: number): number =>
      toneDb(samples, 1000, asked + 0.3, asked + 1.1)
    // Where the game says nothing of it, it is in the middle.
    const plain = of(left, 4)
    expect(of(right, 4)).toBeCloseTo(plain, 2)
    // The edge of the picture is 0.6 of the way over, and distance takes 6 dB of a voice at most.
    const turn = (0.4 * Math.PI) / 2
    expect(of(left, 0.5) - plain).toBeCloseTo(-6 + 20 * Math.log10(Math.sin(turn)), 1)
    expect(of(right, 0.5) - plain).toBeCloseTo(-6 + 20 * Math.log10(1 + Math.cos(turn)), 1)
  })

  it('stands where its speaker does where the game says only that a wall is between', async () => {
    const word = tone(1000, 0.5, 0.5)
    const by = (who: string) => ({ who, file: 'word.wav', level: 0 })
    const { at, render } = await gameOf(
      5,
      { lines: { ask: by('one'), thank: by('one'), answer: by('another') } },
      { files: { 'word.wav': word }, names: { lines: ['ask', 'thank', 'answer'] } },
    )
    at(0.5, (game) => game.say('ask', { behind: true }))
    at(2, (game) => game.say('thank', { behind: true }))
    at(3.5, (game) => game.say('answer', { behind: true }))
    const [left, right] = await render()
    const [ask, thank, answer] = [0.5, 2, 3.5].map((asked) => {
      const [l, r] = [left, right].map((side) => toneDb(side, 1000, asked + 0.2, asked + 0.5))
      return l - r
    })
    expect(Math.abs(ask)).toBeGreaterThan(1)
    expect(thank).toBeCloseTo(ask, 2)
    expect(Math.abs(answer - ask)).toBeGreaterThan(1)
  })

  it('is cut out of a recording, so it comes over 4 ms and goes over 12', async () => {
    const steady = new Float32Array(RATE).fill(0.4)
    const { at, render } = await gameOf(
      2.5,
      { lines: { hello: { file: 'steady.wav', level: 0 } } },
      { files: { 'steady.wav': steady }, names: { lines: ['hello'] } },
    )
    at(0.5, (game) => game.say('hello'))
    const [heard] = await render()
    /** The largest step from one sample to the next in a tenth of a second. */
    const step = (from: number): number => {
      const first = Math.round(from * RATE)
      const there = heard.subarray(first, first + RATE / 10)
      return Math.max(...there.map((sample, i) => Math.abs(sample - heard[first + i - 1])))
    }
    expect(step(0.55)).toBeCloseTo(0.4 / (0.004 * RATE), 4)
    expect(step(1.55)).toBeCloseTo(0.4 / (0.012 * RATE), 4)
  })

  it('whose file never comes is let go after a while, and nothing was turned down for it', async () => {
    const never = { ...files, 'never.wav': music }
    const { audio, at, render, events } = await gameOf(8, bank, {
      names: { music: ['calm'] },
      load: (url) =>
        url === 'never.wav'
          ? new Promise(() => {})
          : Promise.resolve(encoded(never[url as keyof typeof never])),
    })
    audio.music('calm')
    at(3, (game) => game.say('never'))
    at(5, () => expect(audio.state().waiting).toEqual(['never']))
    const [heard] = await render()
    const before = toneDb(heard, 220, 2, 3)
    for (const time of [3.2, 4, 5, 6]) {
      expect(toneDb(heard, 220, time, time + 1)).toBeGreaterThan(before - 0.2)
    }
    const dropped = events.filter(({ what }) => what === 'dropped')
    expect(dropped).toEqual([expect.objectContaining({ name: 'never', why: 'missing' })])
    expect(dropped[0].at).toBeGreaterThanOrEqual(5.5)
    expect(dropped[0].at).toBeLessThan(5.7)
    expect(audio.state()).toMatchObject({ waiting: [], dropped: { never: { missing: 1 } } })
  })

  it('whose file is not to be had is let go at once, and the next one is said', async () => {
    const names = { lines: ['hello'] }
    const { at, render, events } = await gameOf(4, { lines: bank.lines }, { files, names })
    at(0.5, (game) => {
      game.say('never')
      game.say('hello')
    })
    await render()
    expect(events.map(({ what, name }) => `${what} ${name}`)).toEqual([
      'dropped never',
      'line hello',
      'line over hello',
    ])
    // One that does not answer is waited for until 3.
    expect(events[1].at).toBeLessThan(2)
  })

  it('is kept in memory while it waits and while it is said, and all others take a quarter of it', async () => {
    const take = tone(800, 0.3, 0.3)
    const bytes = 4 * take.length
    const lines = {
      ...{ a: { file: 'a.wav' }, b: { files: [fileOf('b.wav', take)] } },
      ...{ c: { file: 'c.wav' }, d: { files: [fileOf('d.wav', take)] } },
    }
    const { audio, at, render } = await gameOf(
      5,
      { lines },
      {
        files: Object.fromEntries(Object.keys(lines).map((name) => [`${name}.wav`, take])),
        names: { lines: ['a', 'b', 'c', 'd'] },
        budgetBytes: 4 * bytes,
      },
    )
    expect(audio.state().bytes).toBe(bytes)
    at(0.5, (game) => {
      for (const name of ['a', 'b', 'c']) game.say(name)
    })
    const held: Record<string, number> = {}
    for (let time = 0.55; time < 5; time += 0.05) {
      at(time, (game) => {
        const { saying, bytes: now } = game.state()
        if (saying) held[saying] = now
      })
    }
    await render()
    // What is said is let go when it is over. The last one stays: there is room for one that nobody keeps.
    expect(held).toEqual({ a: 3 * bytes, b: 2 * bytes, c: bytes })
    expect(audio.state()).toMatchObject({ played: { a: 1, b: 1, c: 1 }, bytes })
  })

  it('that is urgent takes the word, and the one it took it from before it began is said after it', async () => {
    const { at, render, events } = await gameOf(
      9,
      { lines: bank.lines },
      { files, names: { lines: ['hello', 'quiet'] } },
    )
    // It begins a tenth of a second after it was asked for, and the other comes before that.
    at(1, (game) => game.say('hello'))
    at(1.05, (game) => game.say('quiet', { urgent: true }))
    const heard = await render()
    expect(events.map(({ what, name }) => `${what} ${name}`)).toEqual([
      'line quiet',
      'line over quiet',
      'line hello',
      'line over hello',
    ])
    expect(peakDb(heard[0], 4.5, 8)).toBeGreaterThan(-25)
  })

  it('that is hushed is gone in less than half a second, with what waited', async () => {
    const { at, render, audio } = await gameOf(5, bank, {
      files,
      names: { lines: ['hello', 'quiet'] },
    })
    at(0.5, (game) => {
      game.say('hello')
      game.say('quiet')
    })
    at(1.2, (game) => game.hush())
    const [heard] = await render()
    expect(peakDb(heard, 1, 1.2)).toBeGreaterThan(-25)
    expect(peakDb(heard, 1.65, 5)).toBeLessThan(-70)
    expect(audio.state()).toMatchObject({ saying: null, waiting: [], played: { hello: 1 } })
  })

  it('is at the level the bank gives it where it gives one', async () => {
    const own = { own: { file: 'hello.wav', level: -20 } }
    const { at, render } = await gameOf(2, { lines: own }, { files, names: { lines: ['own'] } })
    at(0.5, (game) => game.say('own'))
    const [heard] = await render()
    // It was recorded at half of full scale.
    expect(toneDb(heard, 1000, 0.8, 1.5)).toBeCloseTo(-6 - 20, 1)
  })

  it('that was recorded more than once is not said the same way twice in a row', async () => {
    const takes = [800, 1200, 1700].map((hz) => tone(hz, 0.5, 0.3))
    const recorded = takes.map((take, i) => fileOf(`take${i}.wav`, take))
    const { at, render } = await gameOf(
      6,
      { lines: { hello: { files: recorded } } },
      {
        files: Object.fromEntries(takes.map((take, i) => [`take${i}.wav`, take])),
        names: { lines: ['hello'] },
      },
    )
    const times = [0.5, 1.8, 3.1, 4.4]
    for (const time of times) at(time, (game) => game.say('hello'))
    const [heard] = await render()
    const which = times.map((time) => {
      const levels = [800, 1200, 1700].map((hz) => toneDb(heard, hz, time + 0.15, time + 0.55))
      expect(Math.max(...levels)).toBeGreaterThan(-25)
      return levels.indexOf(Math.max(...levels))
    })
    which.slice(1).forEach((each, i) => expect(each).not.toBe(which[i]))
  })

  it('that was recorded more than once is said for as long as one of its recordings can be had', async () => {
    const take = tone(800, 0.5, 0.3)
    const { audio, at, render } = await gameOf(
      7,
      { lines: { hello: { files: [fileOf('gone.wav', take), fileOf('here.wav', take)] } } },
      { files: { 'here.wav': take }, names: { lines: ['hello'] } },
    )
    const times = [0.5, 2, 3.5, 5]
    for (const time of times) at(time, (game) => game.say('hello'))
    const [heard] = await render()
    for (const time of times)
      expect(toneDb(heard, 800, time + 0.2, time + 0.5)).toBeGreaterThan(-25)
    expect(audio.state()).toMatchObject({ played: { hello: 4 }, dropped: {} })
  })

  it('that is asked for again with another recording waits for that one, whichever comes first', async () => {
    const come = new Map<string, () => void>()
    const takes = new Map([800, 1200].map((hz) => [`${hz}.wav`, tone(hz, 0.5, 0.3)]))
    const { audio, at, render } = await gameOf(
      6,
      { lines: { hello: { files: [...takes].map(([url, take]) => fileOf(url, take)) } } },
      {
        names: {},
        load: (url) =>
          new Promise((resolve) => {
            come.set(url, () => resolve(encoded(takes.get(url) ?? new Float32Array(1))))
          }),
      },
    )
    const comes = (which: number) => () => [...come.values()][which]()
    at(0.5, (game) => game.say('hello'))
    // It was let go at 3.
    at(3.2, (game) => game.say('hello'))
    at(3.4, comes(0))
    at(3.8, comes(1))
    const [heard] = await render()
    const [first, second] = [...come.keys()].map((url) => Number.parseInt(url, 10))
    expect(toneDb(heard, first, 3.4, 6)).toBeLessThan(-60)
    expect(toneDb(heard, second, 4.1, 4.4)).toBeGreaterThan(-25)
    expect(audio.state()).toMatchObject({
      played: { hello: 1 },
      dropped: { hello: { missing: 1 } },
    })
  })

  it('that had no place among those that wait can be asked for again at once', async () => {
    const take = tone(800, 0.3, 0.3)
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
    const { audio, at, render, events } = await gameOf(
      3,
      { lines: Object.fromEntries(names.map((name) => [name, { file: 'take.wav' }])) },
      { files: { 'take.wav': take }, names: { lines: ['a'] } },
    )
    at(0.5, (game) => {
      for (const name of names.slice(0, 6)) game.say(name)
      game.say('g', { urgent: true })
      game.say('a', { urgent: true })
    })
    await render()
    expect(audio.state().dropped).toEqual({ a: { priority: 1 }, b: { priority: 1 } })
    const said = events.filter(({ what }) => what === 'line').map(({ name }) => name)
    expect(said.slice(0, 3)).toEqual(['g', 'a', 'c'])
  })

  it('that is asked for while nothing is heard is dropped, and is not said later', async () => {
    const { audio, at, render } = await gameOf(
      4,
      { lines: bank.lines },
      { files, names: { lines: ['hello'] } },
    )
    at(0.5, (game) => game.mute(true))
    at(1, (game) => game.say('hello'))
    at(1.2, (game) => game.mute(false))
    const [heard] = await render()
    expect(peakDb(heard, 0, 4)).toBeLessThan(-90)
    expect(audio.state()).toMatchObject({ played: {}, dropped: { hello: { silent: 1 } } })
  })
})
