import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { asAudioContext } from '../../headless/context'
import { contextOf, RATE } from '../../headless/__tests__/context-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { createGameAudio, type GameAudio } from '../game-audio'
import { type GameBank, type GameEvent, type MakePlayer } from '../types'
import { humming } from './music-support'
import { everyCall, inStep, live, pageOf } from './page-support'
import {
  decode,
  encoded,
  fileOf,
  gameOf,
  onset,
  peakDb,
  rehearsal,
  seenAs,
  shelf,
  tone,
} from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const CLICK = tone(500, 0.2, 0.2)
const FILES = { 'click.wav': CLICK }
const BANK: GameBank = {
  format: 1,
  sounds: { click: { files: [fileOf('click.wav', CLICK)] } },
  music: {
    calm: { phrases: [{ section: 'A', seconds: 1, files: { main: fileOf('calm.wav', CLICK) } }] },
  },
}

describe('a cue while nothing is heard', () => {
  it('is dropped and is not heard later: before the first press, muted and paused', async () => {
    const context = contextOf(6 * RATE, { decode })
    const { clock, at, render } = rehearsal(context)
    const audio = createGameAudio({
      bank: BANK,
      context: () => seenAs(context, { audioWorklet: undefined }),
      clock,
      load: shelf({ 'click.wav': [CLICK] }).load,
    })
    audio.play('click')
    await audio.prepare()
    audio.play('click')
    expect(audio.state()).toMatchObject({ running: 'waiting', dropped: { click: { silent: 2 } } })
    at(0.5, () => audio.wake())
    at(1, () => audio.mute(true))
    at(1.5, () => audio.play('click'))
    at(2, () => audio.mute(false))
    at(2.5, () => audio.pause())
    at(3, () => {
      audio.play('click')
      expect(audio.state().running).toBe('paused')
    })
    at(3.5, () => audio.resume())
    at(5, () => audio.play('click'))
    const [heard] = await render()
    expect(peakDb(heard, 0, 5)).toBeLessThan(-90)
    expect(onset(heard, 0)).toBeCloseTo(5, 1)
    expect(audio.state()).toMatchObject({
      running: 'running',
      played: { click: 1 },
      dropped: { click: { silent: 4 } },
    })
  })

  it('is dropped while the page is out of sight, and the context rests until it is seen again', async () => {
    vi.useFakeTimers()
    const { show } = pageOf()
    const page = live()
    const { seen, clock, at, asked, state } = page
    const audio = createGameAudio({
      bank: BANK,
      context: () => seen,
      clock,
      load: shelf({ 'click.wav': [CLICK] }).load,
    })
    await audio.prepare()
    at(0.5, () => audio.wake())
    at(1, () => show(false))
    at(1.5, () => {
      expect(state()).toBe('suspended')
      audio.play('click')
      expect(audio.state().running).toBe('paused')
    })
    at(2, () => show(true))
    at(4, () => audio.play('click'))
    const [heard] = await inStep(page)
    expect(onset(heard, 0)).toBeCloseTo(4, 1)
    // It is held still before the first press as well.
    expect(asked).toMatchObject({ suspends: 2, resumes: 2 })
    expect(audio.state()).toMatchObject({
      running: 'running',
      played: { click: 1 },
      dropped: { click: { silent: 1 } },
    })
  })

  it('the mix has a tenth of a second to shut before its context stands still', async () => {
    vi.useFakeTimers()
    const { show } = pageOf()
    const { seen, clock, state } = live()
    const audio = createGameAudio({ bank: BANK, context: () => seen, clock })
    audio.wake()
    show(false)
    await vi.advanceTimersByTimeAsync(100)
    expect(state()).toBe('running')
    await vi.advanceTimersByTimeAsync(100)
    expect(state()).toBe('suspended')
  })

  it('a page that is seen again before its context stands still goes on sounding', async () => {
    vi.useFakeTimers()
    const { show } = pageOf()
    const { seen, clock, state } = live()
    const audio = createGameAudio({ bank: BANK, context: () => seen, clock })
    audio.wake()
    show(false)
    await vi.advanceTimersByTimeAsync(100)
    show(true)
    await vi.advanceTimersByTimeAsync(200)
    expect(state()).toBe('running')
    // So does one that had two reasons to rest, of which the second came a little later.
    show(false)
    audio.pause()
    await vi.advanceTimersByTimeAsync(100)
    show(true)
    audio.resume()
    await vi.advanceTimersByTimeAsync(200)
    expect(state()).toBe('running')
  })

  it('a context that was told to stand still and has not yet is asked to run again all the same', async () => {
    vi.useFakeTimers()
    const { show } = pageOf()
    const page = live({ other: { suspend: () => new Promise(() => {}) } })
    const audio = createGameAudio({ bank: BANK, context: () => page.seen, clock: page.clock })
    audio.wake()
    show(false)
    await vi.advanceTimersByTimeAsync(200)
    expect(page.state()).toBe('running')
    expect(page.asked.resumes).toBe(1)
    show(true)
    expect(page.asked.resumes).toBe(2)
  })

  it('what sounds already is not heard while the game is muted, and has gone on when it is again', async () => {
    const long = tone(500, 4, 0.2)
    const { at, render } = await gameOf(
      4.5,
      { sounds: { long: { files: [fileOf('long.wav', long)] } } },
      { files: { 'long.wav': long } },
    )
    at(0.2, (game) => game.play('long'))
    at(1, (game) => game.mute(true))
    at(2.5, (game) => game.mute(false))
    const [heard] = await render()
    expect(peakDb(heard, 0.5, 1)).toBeCloseTo(-14, 0)
    expect(peakDb(heard, 2, 2.5)).toBeLessThan(-90)
    expect(peakDb(heard, 3.7, 4.2)).toBeCloseTo(-14, 0)
  })

  it('what sounds comes and goes at a pace of its own, for whatever reason it does', async () => {
    vi.useFakeTimers()
    const { show } = pageOf()
    const page = live()
    const long = tone(500, 4.5, 0.2)
    const audio = createGameAudio({
      bank: { format: 1, sounds: { long: { files: [fileOf('long.wav', long)] } } },
      context: () => page.seen,
      clock: page.clock,
      load: shelf({ 'long.wav': [long] }).load,
    })
    await audio.prepare()
    page.at(0.2, () => {
      audio.wake()
      audio.play('long')
    })
    page.at(1, () => audio.mute(true))
    page.at(1.6, () => audio.mute(false))
    page.at(3, () => show(false))
    page.at(3.5, () => show(true))
    page.at(4.3, () => void audio.dispose())
    const [heard] = await inStep(page)

    /** The share of it that is heard, over five of its swings. */
    const left = (time: number): number => {
      const swings = heard.subarray(Math.round(time * RATE), Math.round((time + 0.01) * RATE))
      return (
        (swings.reduce((sum, sample) => sum + Math.abs(sample), 0) / swings.length / 0.4) * Math.PI
      )
    }
    // Two looks at an approach, so far apart, say what its time constant is.
    const going = (time: number, apart: number): number =>
      apart / Math.log(left(time) / left(time + apart))
    const coming = (time: number, apart: number): number =>
      apart / Math.log((1 - left(time)) / (1 - left(time + apart)))
    expect(coming(0.22, 0.02)).toBeCloseTo(0.02, 3)
    expect(going(1.05, 0.07)).toBeCloseTo(0.07, 3)
    expect(coming(1.75, 0.25)).toBeCloseTo(0.25, 2)
    expect(going(3.03, 0.03)).toBeCloseTo(0.03, 3)
    expect(coming(3.6, 0.12)).toBeCloseTo(0.12, 2)
    expect(going(4.32, 0.02)).toBeCloseTo(0.02, 3)
  })

  it('a render is heard whole, whether the page it is made on is seen or not', async () => {
    const { show } = pageOf()
    const { at, render } = await gameOf(2, { sounds: BANK.sounds }, { files: FILES })
    at(0.5, () => show(false))
    at(1, (game) => game.play('click'))
    const [heard] = await render()
    expect(onset(heard, 0)).toBeCloseTo(1, 1)
  })
})

describe('the first press', () => {
  const gameOn = (contexts: (() => BaseAudioContext)[], clock = live().clock): GameAudio =>
    createGameAudio({
      bank: BANK,
      context: () => {
        const next = contexts.shift()
        if (!next) throw new Error('there is no device to play on')
        return next()
      },
      clock,
      load: shelf({ 'click.wav': [CLICK] }).load,
    })

  it('finds everything made, on a context that was held still until then', async () => {
    const page = live({ born: 'running' })
    const audio = gameOn([() => page.seen], page.clock)
    await audio.prepare()
    expect(page.state()).toBe('suspended')
    expect(audio.state()).toMatchObject({ running: 'waiting' })
    expect(audio.state().bytes).toBe(CLICK.length * 4)
    audio.wake()
    expect(page.state()).toBe('running')
    expect(audio.state().running).toBe('running')
    await audio.prepare()
    expect(page.asked).toEqual({ resumes: 1, suspends: 1, closes: 0 })
  })

  it('lets the mix out a moment later where what joins it late is still on its way, and no later', async () => {
    vi.useFakeTimers()
    const page = live({ other: { audioWorklet: { addModule: () => new Promise(() => {}) } } })
    const audio = gameOn([() => page.seen], page.clock)
    void audio.prepare({ sounds: ['click'] })
    page.at(0.5, () => audio.wake())
    // A game may say at once that it is not muted.
    page.at(0.55, () => audio.mute(false))
    // It takes a fifth of a second, and a third is how long the mix waits.
    page.at(0.6, () => audio.play('click'))
    page.at(1, () => audio.play('click'))
    const [heard] = await inStep(page)
    expect(audio.state().played).toEqual({ click: 2 })
    expect(onset(heard, 0)).toBeCloseTo(1, 1)
  })

  it('finds the dials where they were set before it: nobody heard them anywhere else', async () => {
    const page = live()
    const audio = createGameAudio({
      bank: { format: 1, dials: { danger: 0.2, night: 0 } },
      context: () => page.seen,
      clock: page.clock,
    })
    await audio.prepare()
    audio.dial('danger', 1)
    expect(audio.state().dials).toEqual({ danger: 1, night: 0 })
    audio.wake()
    audio.dial('night', 1)
    expect(audio.state().dials).toEqual({ danger: 1, night: 0 })
  })

  it('that a browser does not count is asked again on the same context, and the next time on a new one', async () => {
    vi.useFakeTimers()
    const [stuck, fresh] = [live({ refuses: 3 }), live()]
    const audio = gameOn([() => stuck.seen, () => fresh.seen])
    await audio.prepare()
    audio.wake()
    await vi.advanceTimersByTimeAsync(1600)
    expect(audio.state().running).toBe('waiting')
    audio.play('click')
    audio.wake()
    await vi.advanceTimersByTimeAsync(100)
    audio.wake()
    await vi.advanceTimersByTimeAsync(1500)
    expect(stuck.asked).toMatchObject({ resumes: 3, closes: 0 })
    audio.wake()
    await vi.advanceTimersByTimeAsync(10)
    expect(stuck.asked.closes).toBe(1)
    expect(audio.state().running).toBe('running')
    audio.play('click')
    expect(audio.state()).toMatchObject({ played: { click: 1 }, dropped: { click: { silent: 1 } } })
  })

  it('is followed by others all the time, and a context that does not come is given up all the same', async () => {
    vi.useFakeTimers()
    const [stuck, fresh] = [live({ refuses: Infinity }), live()]
    const audio = gameOn([() => stuck.seen, () => fresh.seen])
    for (let press = 0; press < 12; press += 1) {
      audio.wake()
      await vi.advanceTimersByTimeAsync(400)
    }
    expect(stuck.asked.closes).toBe(1)
    expect(audio.state().running).toBe('running')
  })

  it('is followed by others, and none of them has a game run that is paused', async () => {
    vi.useFakeTimers()
    const page = live()
    const audio = gameOn([() => page.seen], page.clock)
    audio.wake()
    // Some games say with every picture they draw that they are paused.
    for (let picture = 0; picture < 4; picture += 1) {
      audio.pause()
      await vi.advanceTimersByTimeAsync(50)
    }
    for (let press = 0; press < 3; press += 1) audio.wake()
    expect(page.state()).toBe('suspended')
    expect(page.asked.resumes).toBe(1)
    audio.resume()
    expect(page.state()).toBe('running')
  })

  it('counts while the game is paused as well: a browser lets the sound run for nothing else', async () => {
    const page = live()
    const audio = gameOn([() => page.seen], page.clock)
    audio.pause()
    audio.wake()
    expect(page.asked.resumes).toBe(1)
    expect(page.state()).toBe('suspended')
    audio.resume()
    expect(page.state()).toBe('running')
  })

  it('after the context was lost while it ran makes a new one, with the wishes of the game', async () => {
    vi.useFakeTimers()
    const { show } = pageOf()
    const [lost, fresh] = [live(), live()]
    const audio = gameOn([() => lost.seen, () => fresh.seen])
    audio.wake()
    audio.music('calm')
    show(false)
    await vi.advanceTimersByTimeAsync(200)
    // The page comes back and the context does not.
    lost.refuse()
    show(true)
    await vi.advanceTimersByTimeAsync(1600)
    expect(audio.state().running).toBe('waiting')
    audio.wake()
    await vi.advanceTimersByTimeAsync(10)
    expect(audio.state()).toMatchObject({ running: 'running', music: { wished: 'calm' } })
    expect(lost.asked.closes).toBe(1)
  })

  describe('that has a new context made', () => {
    /** A game whose first context never comes. After a dozen presses it is on its second. */
    const pressing = (own: MakePlayer) => {
      vi.useFakeTimers()
      const contexts = [live({ refuses: Infinity }).seen]
      const runs = new Set<() => void>()
      let time = 0
      const audio = createGameAudio({
        bank: { format: 1, music: { own: { player: 'own' } } },
        context: () => contexts.shift() ?? live().seen,
        clock: {
          now: () => time,
          every(_, run) {
            runs.add(run)
            return () => runs.delete(run)
          },
        },
        players: { own },
      })
      audio.music('own')
      const press = async (times: number): Promise<void> => {
        for (let i = 0; i < times; i += 1) {
          audio.wake()
          for (const run of [...runs]) run()
          await vi.advanceTimersByTimeAsync(400)
          time += 0.4
        }
      }
      return { audio, press, missing: () => audio.state().missing.join('\n') }
    }

    it('says no more of music that could not be had on the one before, once it plays', async () => {
      let makes = 0
      const { audio, press, missing } = pressing((stage) => {
        makes += 1
        if (makes === 1) throw new Error('it has no strings')
        return humming()(stage)
      })
      await press(1)
      expect(missing()).toMatch(/it has no strings/)
      await press(15)
      expect(audio.state()).toMatchObject({ running: 'running', music: { playing: 'own' } })
      expect(missing()).not.toMatch(/it has no strings/)
    })

    it('misses nothing of what was still on its way on the one before', async () => {
      const coming: (() => void)[] = []
      const { press, missing } = pressing(async (stage) => {
        await new Promise<void>((resolve) => coming.push(resolve))
        // There is nothing to put it on once its engine is gone.
        stage.engine.addBus('own')
        return humming()(stage)
      })
      await press(15)
      expect(coming).toHaveLength(2)
      coming[0]()
      await vi.advanceTimersByTimeAsync(10)
      expect(missing()).not.toMatch(/"own"/)
    })
  })

  it('that has a new context made says no more of the worklets the one before did not load', async () => {
    vi.useFakeTimers()
    const audioWorklet = { addModule: () => Promise.reject(new Error('the network is away')) }
    const stuck = live({ refuses: Infinity, other: { audioWorklet } })
    const fresh = asAudioContext(contextOf(RATE, { decode }))
    const audio = gameOn([() => stuck.seen, () => fresh])
    await audio.prepare()
    expect(audio.state().missing.join()).toMatch(/without audio worklets.*the network is away/)
    for (let press = 0; press < 12; press += 1) {
      audio.wake()
      await vi.advanceTimersByTimeAsync(400)
    }
    await audio.prepare()
    expect(audio.state()).toMatchObject({ running: 'running' })
    expect(audio.state().missing.join()).not.toMatch(/worklets/)
  })

  it('finds the same context where the page had only gone away before that came', async () => {
    vi.useFakeTimers()
    const { show } = pageOf()
    const [page, fresh] = [live(), live()]
    const audio = gameOn([() => page.seen, () => fresh.seen])
    audio.wake()
    show(false)
    await vi.advanceTimersByTimeAsync(200)
    // It is seen for a moment, too short for the context to come, and is away for longer than that is waited for.
    page.refuse()
    show(true)
    await vi.advanceTimersByTimeAsync(100)
    show(false)
    await vi.advanceTimersByTimeAsync(3000)
    show(true)
    audio.wake()
    expect(page.asked.closes).toBe(0)
  })

  it('while the page goes out of sight does not let it play there', async () => {
    const { show } = pageOf()
    const page = live({ refuses: 1 })
    const audio = gameOn([() => page.seen], page.clock)
    await audio.prepare()
    audio.wake()
    show(false)
    // The browser answers the press only now.
    await page.become('running')
    expect(page.state()).toBe('suspended')
    show(true)
    expect(page.state()).toBe('running')
  })

  it('on a page that was seen again before it does not come from that', async () => {
    const { show } = pageOf()
    const page = live()
    const audio = gameOn([() => page.seen], page.clock)
    await audio.prepare()
    show(false)
    show(true)
    audio.pause()
    audio.resume()
    expect(page.state()).toBe('suspended')
    expect(page.asked.resumes).toBe(0)
    expect(audio.state().running).toBe('waiting')
  })
})

describe('the end', () => {
  it('fades what sounds, closes the context and leaves nothing running', async () => {
    vi.useFakeTimers()
    const page = live()
    const { heard } = pageOf()
    const runs = new Set<() => void>()
    const events: GameEvent[] = []
    const audio = createGameAudio({
      bank: BANK,
      context: () => page.seen,
      clock: {
        now: page.clock.now,
        every(_, run) {
          runs.add(run)
          return () => runs.delete(run)
        },
      },
      load: () => Promise.resolve(encoded(CLICK)),
      onEvent: (event) => void events.push(event),
    })
    await audio.prepare()
    audio.wake()
    audio.play('click')
    expect(runs.size).toBeGreaterThan(0)
    const over = audio.dispose()
    expect(audio.state().running).toBe('over')
    expect(page.asked.closes).toBe(0)
    await vi.advanceTimersByTimeAsync(200)
    await over
    expect(page.asked.closes).toBe(1)
    expect([runs.size, heard.size, page.heard.size, vi.getTimerCount()]).toEqual([0, 0, 0, 0])
    everyCall(audio)
    await audio.dispose()
    expect(events).toHaveLength(1)
    expect(audio.state()).toMatchObject({ running: 'over', played: { click: 1 }, bytes: 0 })
  })

  it('waits for nothing where the context never came', async () => {
    vi.useFakeTimers()
    const page = live({ refuses: Infinity })
    const audio = createGameAudio({ bank: BANK, context: () => page.seen, clock: page.clock })
    audio.wake()
    await audio.dispose()
    expect(page.asked.closes).toBe(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
