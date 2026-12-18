import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { type BankMusic, type MakePlayer, type MusicPlayer } from '../types'
import { device, humming, partOf } from './music-support'
import { fileOf, gameOf, shelf, tone, toneDb } from './support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

describe('a piece of music', () => {
  it('that has files and notes is played from its files, and from its notes where it is to be live', async () => {
    const baked = tone(330, 2, 0.1)
    const played = async (live: boolean): Promise<{ files: number; notes: number }> => {
      const both: BankMusic = {
        live,
        parts: { low: partOf() },
        phrases: [
          {
            section: 'A',
            seconds: 2,
            files: { main: fileOf('a.wav', baked) },
            notes: { low: [{ at: 0, seconds: 1.8, note: 57, velocity: 1 }] },
          },
        ],
      }
      const { audio, render } = await gameOf(
        4,
        { music: { calm: both } },
        { files: { 'a.wav': baked }, device },
      )
      audio.music('calm')
      const [heard] = await render()
      return { files: toneDb(heard, 330, 2.2, 3.7), notes: toneDb(heard, 220, 2.2, 3.7) }
    }
    const [fromFiles, live] = [await played(false), await played(true)]
    expect(fromFiles.files).toBeGreaterThan(-22)
    expect(fromFiles.notes).toBeLessThan(-60)
    expect(live.notes).toBeGreaterThan(-25)
    expect(live.files).toBeLessThan(-60)
  })

  it('that comes back has the layers its dials ask for then, and not those it left with', async () => {
    const { audio, at, render } = await gameOf(
      7,
      {
        dials: { danger: 1 },
        music: { own: { player: 'own', layers: { more: { when: { danger: 0.5 } } } } },
      },
      { names: { music: ['own'] }, players: { own: humming() }, worklets: false },
    )
    audio.music('own')
    at(1, (game) => {
      expect(game.state().music.layers).toEqual(['more'])
      game.music(null)
      // It is too little for the layer to come, and would be enough for it to stay.
      game.dial('danger', 0.48)
    })
    at(5.5, (game) => game.music('own'))
    await render()
    expect(audio.state().music).toMatchObject({ playing: 'own', layers: [] })
  })

  it('that was wished for in passing is kept for a while, and given back when many came after it', async () => {
    const [made, gone]: string[][] = [[], []]
    const own: MakePlayer = ({ name }) => {
      made.push(name)
      return {
        ...{ begin: () => {}, schedule: () => {}, phraseEnd: () => null, end: () => {} },
        dispose: () => void gone.push(name),
      }
    }
    const passing = Array.from({ length: 12 }, (_, i) => `piece${i}`)
    const { audio, at, render } = await gameOf(
      5,
      { music: Object.fromEntries(['calm', ...passing].map((name) => [name, { player: 'own' }])) },
      { names: { music: ['calm'] }, players: { own }, worklets: false },
    )
    audio.music('calm')
    // None of these wishes holds for long enough to count.
    passing.forEach((name, i) => at(1 + i / 5, (game) => game.music(name)))
    at(3.5, (game) => game.music('calm'))
    at(3.8, (game) => game.music('piece11'))
    at(4, (game) => game.music('calm'))
    await render()
    expect(made).toEqual(['calm', ...passing])
    expect(gone.length).toBeGreaterThan(5)
    expect(gone.length).toBeLessThan(11)
    expect(gone).toEqual(passing.slice(0, gone.length))
  })

  it('is told what comes a second ahead, and is given back once it has faded', async () => {
    const told = new Map<number, number>()
    let [ended, gone] = [Number.NaN, Number.NaN]
    const own: MakePlayer = ({ engine: { context } }) => ({
      begin: () => {},
      schedule: (until) => void told.set(context.currentTime, until),
      phraseEnd: (time) => Math.floor(time) + 1,
      end(when) {
        ended = when
      },
      dispose() {
        gone = context.currentTime
      },
    })
    const { audio, at, render } = await gameOf(
      7,
      { music: { own: { player: 'own' } } },
      { names: { music: ['own'] }, players: { own }, worklets: false },
    )
    audio.music('own')
    at(1, (game) => game.music(null))
    await render()
    expect(told.size).toBeGreaterThan(10)
    // A page that stands still for less than that is not heard.
    for (const [time, until] of told) expect(until - time).toBeCloseTo(1, 6)
    // After seven of its time constants of 0.45 s it is 60 dB down.
    expect(gone - ended).toBeGreaterThanOrEqual(7 * 0.45)
    expect(gone - ended).toBeLessThan(7 * 0.45 + 0.2)
  })

  it('is told everything up to its end, however long before that was fixed', async () => {
    const told = new Map<number, { until: number; layers: string[] }>()
    let ended = Number.NaN
    const own: MakePlayer = ({ engine: { context } }) => ({
      begin: () => {},
      schedule: (until, { layers }) =>
        void told.set(context.currentTime, { until, layers: [...layers] }),
      // It knows where its phrase ends only shortly before. Until then its layers are asked for every eight seconds.
      phraseEnd: (time) => (time < 6 ? null : 8.4),
      end(when) {
        ended = when
      },
      dispose: () => {},
    })
    const { audio, at, render, events } = await gameOf(
      9,
      {
        dials: { danger: 1 },
        music: { own: { player: 'own', layers: { more: { when: { danger: 0.5 } } } } },
      },
      { names: { music: ['own'] }, players: { own }, worklets: false },
    )
    audio.music('own')
    at(5, (game) => game.music(null))
    await render()
    expect(ended).toBe(8.4)
    for (const [time, { until, layers }] of told) {
      expect(until).toBeCloseTo(Math.min(time + 1, 8.4), 6)
      expect(layers).toEqual(['more'])
    }
    expect([...told.values()].at(-1)?.until).toBe(8.4)
    // The layer that came once stays until the end.
    expect(events.filter(({ what }) => what.startsWith('layer'))).toHaveLength(1)
  })

  it('that plays has no second player made for it where it is asked for by name', async () => {
    let made = 0
    const own: MakePlayer = (stage) => {
      made += 1
      return humming()(stage)
    }
    const { audio, at, render } = await gameOf(
      2,
      { music: { own: { player: 'own' } } },
      { names: { music: ['own'] }, players: { own }, worklets: false },
    )
    audio.music('own')
    at(1, (game) => void game.prepare({ music: ['own'] }))
    await render()
    expect(made).toBe(1)
  })

  it('whose player comes when nobody wants it any more gives it back at once', async () => {
    let arrive = (): void => {}
    const gone: string[] = []
    const own: MakePlayer = ({ name }) => {
      const player = {
        ...{ begin: () => {}, schedule: () => {}, phraseEnd: () => null, end: () => {} },
        dispose: () => void gone.push(name),
      }
      if (name !== 'slow') return player
      return new Promise((resolve) => {
        arrive = () => resolve(player)
      })
    }
    // Four of those that have not begun are kept, and these are five.
    const music = ['slow', 'one', 'two', 'three', 'four']
    const { audio } = await gameOf(
      1,
      { music: Object.fromEntries(music.map((name) => [name, { player: 'own' }])) },
      { names: {}, players: { own }, worklets: false },
    )
    const ready = audio.prepare({ music })
    expect(gone).toEqual([])
    arrive()
    await ready
    expect(gone).toEqual(['slow'])
  })

  it('whose player cannot be given back, or was none, is said, and nothing fails for it', async () => {
    const own: MakePlayer = async ({ name }) => {
      await Promise.resolve()
      if (name === 'none') return undefined as unknown as MusicPlayer
      return {
        ...{ begin: () => {}, schedule: () => {}, phraseEnd: () => null, end: () => {} },
        dispose() {
          throw new Error('it is stuck')
        },
      }
    }
    const music = ['slow', 'one', 'two', 'three', 'four', 'none']
    const { audio, render } = await gameOf(
      1,
      { music: Object.fromEntries(music.map((name) => [name, { player: 'own' }])) },
      { names: {}, players: { own }, worklets: false },
    )
    for (const name of music) audio.music(name)
    await audio.prepare({ music })
    await render()
    const said = audio.state().missing.join(' ')
    expect(said).toContain('it is stuck')
    expect(said).toMatch(/the music "none" cannot be played/i)
    expect(audio.state().music.playing).toBeNull()
  })

  it('whose player is made in the middle of a render begins at the same time however long that takes', async () => {
    const beginsAfter = async (turns: number): Promise<number | undefined> => {
      const own: MakePlayer = async (stage) => {
        for (let turn = 0; turn < turns; turn += 1) {
          await new Promise((resolve) => setTimeout(resolve, 0))
        }
        return humming()(stage)
      }
      const { at, render, events } = await gameOf(
        3,
        { music: { own: { player: 'own' } } },
        { names: {}, players: { own }, worklets: false },
      )
      at(1, (game) => game.music('own'))
      await render()
      return events.find(({ what }) => what === 'music')?.at
    }
    const atOnce = await beginsAfter(0)
    expect(atOnce).toBeCloseTo(1.1, 1)
    expect(await beginsAfter(100)).toBe(atOnce)
  })
})

describe('the files of a piece', () => {
  const sound = tone(300, 1, 0.05)
  const others = Array.from({ length: 8 }, (_, i) => `other${i}`)
  const urls = ['a', 'b', 'c', 'd', ...others].map((name) => `${name}.wav`)
  const piece = (seconds: number, ...files: string[]): BankMusic => ({
    phrases: files.map((url) => ({ section: 'A', seconds, files: { main: fileOf(url, sound) } })),
  })

  /**
   * The music at the end, and what was asked for until then. There is room for two
   * pieces, and eight other sounds come after the wish for the second. At `back`
   * the game wishes for the first again.
   */
  const played = async (calm: BankMusic, seconds: number, back = Infinity) => {
    const { load, asked } = shelf(Object.fromEntries(urls.map((url) => [url, [sound]])))
    const { audio, at, render } = await gameOf(
      seconds,
      {
        sounds: Object.fromEntries(
          others.map((name) => [name, { files: [fileOf(`${name}.wav`, sound)] }]),
        ),
        music: { calm, next: piece(1, 'c.wav', 'd.wav') },
      },
      {
        ...{ load, names: { music: ['calm'] }, worklets: false },
        budgetBytes: 4 * sound.length * 4,
      },
    )
    audio.music('calm')
    at(1, (game) => game.music('next'))
    others.forEach((name, i) => at(1.1 + i / 10, (game) => game.play(name)))
    at(back, (game) => game.music('calm'))
    await render()
    return { playing: audio.state().music.playing, asked: [...asked].sort() }
  }

  it('come with its first phrase at once, and of the rest a few at a time', async () => {
    const asked: string[] = []
    const long = Array.from({ length: 12 }, (_, i) => `long${i}.wav`)
    const { audio } = await gameOf(
      1,
      { music: { long: piece(1, ...long), calm: piece(1, 'a.wav', 'b.wav') } },
      {
        ...{ names: {}, worklets: false },
        load(url) {
          asked.push(url)
          return new Promise(() => {})
        },
      },
    )
    const settled = () => new Promise((resolve) => setTimeout(resolve, 0))
    audio.music('long')
    await settled()
    expect(asked).toEqual(long.slice(0, 5))
    // Nothing of it has come, and the next one does not wait for that.
    audio.music('calm')
    await settled()
    expect(asked).toEqual([...long.slice(0, 5), 'a.wav'])
  })

  it('come before those that were only made ready', async () => {
    const asked: string[] = []
    const answers = new Map<string, () => void>()
    const { load } = shelf(Object.fromEntries(urls.map((url) => [url, [sound]])))
    const { audio } = await gameOf(
      1,
      {
        music: {
          later: piece(1, ...others.map((name) => `${name}.wav`)),
          calm: piece(1, 'a.wav', 'b.wav'),
        },
      },
      {
        ...{ names: {}, worklets: false },
        load: (url) =>
          new Promise((resolve) => {
            asked.push(url)
            answers.set(url, () => resolve(load(url)))
          }),
      },
    )
    const settled = () => new Promise((resolve) => setTimeout(resolve, 0))
    void audio.prepare({ music: ['later'] })
    await settled()
    audio.music('calm')
    await settled()
    const atOnce = asked.length
    expect(asked.at(-1)).toBe('a.wav')
    answers.get('other1.wav')?.()
    await settled()
    answers.get('other2.wav')?.()
    await settled()
    expect(asked.slice(atOnce)).toEqual(['b.wav', 'other5.wav'])
  })

  it('that plays stay in memory while another is wished for', async () => {
    const long = piece(6, 'a.wav', 'b.wav')
    expect(await played(long, 3, 2.5)).toEqual({ playing: 'calm', asked: urls })
  })

  it('that is wished for stay in memory until it is its turn', async () => {
    const short = piece(3, 'a.wav', 'b.wav')
    expect(await played(short, 5.5)).toEqual({ playing: 'next', asked: urls })
  })
})
