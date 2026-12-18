import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { asAudioContext, createMockContext } from '../../testing'
import { createGameAudio } from '../game-audio'
import { type GameBank } from '../types'
import { everyCall, live } from './page-support'
import { fileOf, gameOf, inTurn, onset, peakDb, shelf, tone, toneDb } from './support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const CLICK = tone(500, 0.2, 0.2)
const FILES = { 'click.wav': CLICK }
const BANK: GameBank = {
  format: 1,
  sounds: { click: { files: [fileOf('click.wav', CLICK)] } },
}

describe('where something is missing', () => {
  const words = inTurn(0.2, tone(1000, 2, 0.3), 0.2)
  const hum = tone(220, 4, 0.1)
  const bank = {
    ...BANK,
    music: {
      calm: { phrases: [{ section: 'A', seconds: 4, files: { main: fileOf('hum.wav', hum) } }] },
    },
    lines: { hello: { file: 'hello.wav' } },
  }

  it('the sound plays with no worklets, turns the music down under a voice, and says so', async () => {
    const { audio, at, render } = await gameOf(9, bank, {
      files: { ...FILES, 'hum.wav': hum, 'hello.wav': words },
      names: { sounds: ['click'], music: ['calm'], lines: ['hello'] },
      worklets: false,
    })
    audio.music('calm')
    at(4, (game) => game.say('hello'))
    at(8, (game) => game.play('click'))
    const [heard] = await render()
    expect(toneDb(heard, 220, 5, 6) - toneDb(heard, 220, 3, 4)).toBeCloseTo(-9, 0)
    expect(toneDb(heard, 220, 8.5, 9) - toneDb(heard, 220, 3, 4)).toBeCloseTo(0, 0)
    expect(peakDb(heard, 8, 8.2)).toBeGreaterThan(-16)
    expect(audio.state().missing).toEqual([expect.stringMatching(/without audio worklets/)])
  })

  it('a file that is not there is said, and what is there plays', async () => {
    const { audio, at, render } = await gameOf(
      3,
      { ...bank, sounds: { ...BANK.sounds, gone: { files: [fileOf('gone.wav', CLICK)] } } },
      { files: FILES },
    )
    audio.music('calm')
    at(1, (game) => game.play('gone'))
    at(1, (game) => game.say('hello'))
    at(2, (game) => game.play('click'))
    const [heard] = await render()
    expect(onset(heard, 0)).toBeCloseTo(2, 1)
    expect(audio.state()).toMatchObject({
      music: { playing: null, wished: 'calm' },
      dropped: { gone: { missing: 1 }, hello: { missing: 1 } },
    })
    const missing = audio.state().missing.join('\n')
    expect(missing).toMatch(
      /The sound "gone" could not be had: its file gone\.wav could not be read/,
    )
    expect(missing).toMatch(/The music "calm" could not be had/)
    expect(missing).toMatch(/The line "hello" could not be had/)
  })

  it('music that is asked for again after a while is still said by its name', async () => {
    const half: GameBank['music'] = {
      calm: {
        phrases: ['gone.wav', 'hum.wav'].map((url) => ({
          ...{ section: 'A', seconds: 4 },
          files: { main: fileOf(url, hum) },
        })),
      },
    }
    const { audio, render } = await gameOf(
      35,
      { music: half },
      { files: { 'hum.wav': hum }, names: { music: ['calm'] }, worklets: false },
    )
    audio.music('calm')
    await render()
    expect(audio.state().missing.filter((each) => each.includes('gone.wav'))).toEqual([
      expect.stringMatching(/^The music "calm" could not be had: its file gone\.wav/),
    ])
  })

  it('what could not be had is asked for again after a while, though the sound stood still for all of it', async () => {
    vi.useFakeTimers()
    try {
      let made = 0
      const { load, asked } = shelf({})
      const { seen } = live()
      const audio = createGameAudio({
        bank: { ...BANK, music: { own: { player: 'own' } } },
        ...{ context: () => seen, load },
        players: {
          own() {
            made += 1
            throw new Error('it has no strings')
          },
        },
      })
      const names = { sounds: ['click'], music: ['own'] }
      await audio.prepare(names)
      await vi.advanceTimersByTimeAsync(25_000)
      await audio.prepare(names)
      expect([seen.currentTime, asked.length, made]).toEqual([0, 1, 1])
      await vi.advanceTimersByTimeAsync(10_000)
      await audio.prepare(names)
      expect([seen.currentTime, asked.length, made]).toEqual([0, 2, 2])
      void audio.dispose()
    } finally {
      vi.useRealTimers()
    }
  })

  it('a bank that is full of mistakes plays what can be read of it', async () => {
    const { audio, at, render } = await gameOf(
      3,
      {
        sounds: { ...BANK.sounds, odd: { files: 'odd.wav', gap: -1 } },
        ambience: { street: { beds: 7 } },
        colour: 'blue',
      } as never,
      { files: FILES },
    )
    audio.ambience('street')
    at(1, (game) => game.play('odd'))
    at(2, (game) => game.play('click'))
    const [heard] = await render()
    expect(onset(heard, 0)).toBeCloseTo(2, 1)
    const missing = audio.state().missing.join('\n')
    for (const part of [/sounds\.odd\.files/, /sounds\.odd\.gap/, /ambience\.street/, /colour/]) {
      expect(missing).toMatch(part)
    }
    expect(missing).toMatch(/The bank has no sound called "odd"/)
  })

  it('a name the bank does not have is said, whatever it was given as, and is a wish for none', async () => {
    const { audio, at, render } = await gameOf(2, bank, {
      names: { sounds: ['n1'], stings: ['n2'], music: ['n3'], lines: ['n4'], ambience: ['n5'] },
    })
    audio.music('calm')
    at(1, (game) => {
      game.play('n6')
      game.hold('n7', 'it')
      game.sting('n8')
      game.say('n9')
      game.dial('n10', 1)
      game.music('n11')
      game.ambience('n12')
      game.room('n13')
    })
    await render()
    const kinds = ['sound', 'sting', 'music', 'line', 'ambience', 'sound', 'sound', 'sting', 'line']
    const said = [...kinds, 'dial', 'music', 'ambience', 'room'].map(
      (kind, i) => `The bank has no ${kind} called "n${i + 1}".`,
    )
    const { missing, ...state } = audio.state()
    expect(missing.filter((each) => each.startsWith('The bank'))).toEqual(said)
    expect(missing.filter((each) => /"n\d/.test(each))).toEqual(said)
    expect(state).toMatchObject({ music: { wished: null }, ambience: null, room: null })
    const once = { missing: 1 }
    expect(state.dropped).toEqual({ n6: once, n7: once, n8: once, n9: once })
  })

  const NO_BANKS: [unknown][] = [[undefined], [null], ['a bank'], [4], [[]]]
  it.each(NO_BANKS)('%j is no bank, and the game goes on', async (none) => {
    const { seen, clock } = live()
    const audio = createGameAudio({ bank: none, context: () => seen, clock })
    await audio.prepare()
    audio.wake()
    everyCall(audio)
    expect(audio.state().running).toBe('running')
    expect(audio.state().missing[0]).toMatch(/bank/)
  })

  it('a game that is made with nothing at all goes on as well, and is told that it has no bank', () => {
    for (const nothing of [undefined, null]) {
      const audio = createGameAudio(nothing as never)
      everyCall(audio)
      expect(audio.state().missing[0]).toMatch(/is nothing, where a bank is meant/)
    }
  })

  it('every call does nothing in a place with no audio at all, and says so', async () => {
    const audio = createGameAudio({ bank })
    expect(audio.state().running).toBe('unavailable')
    await audio.prepare()
    audio.wake()
    everyCall(audio)
    await audio.prepare({
      sounds: ['click'],
      music: ['calm'],
      lines: ['hello'],
      ambience: ['street'],
    })
    expect(audio.state()).toMatchObject({
      running: 'unavailable',
      music: { playing: null, section: null, layers: [], sting: null },
      saying: null,
      played: {},
      bytes: 0,
    })
    await audio.dispose()
    everyCall(audio)
    expect(audio.state().running).toBe('over')
  })

  it('a context that cannot be made is said, and the next press tries again', async () => {
    const page = live()
    let makes = 0
    const audio = createGameAudio({
      bank: BANK,
      context() {
        makes += 1
        if (makes < 3) throw new Error('there is no device to play on')
        return page.seen
      },
      clock: page.clock,
      load: shelf({ 'click.wav': [CLICK] }).load,
    })
    await audio.prepare()
    audio.wake()
    expect(audio.state()).toMatchObject({
      running: 'unavailable',
      missing: [expect.stringMatching(/there is no device to play on/)],
    })
    audio.wake()
    expect(audio.state().running).toBe('running')
    expect(audio.state().missing.join()).not.toMatch(/no device/)
  })

  it('a context that nothing can be built on is closed again, and the next press tries another', async () => {
    const [bare, page] = [live({ other: { createGain: undefined } }), live()]
    const contexts = [bare.seen, page.seen]
    const audio = createGameAudio({
      bank: BANK,
      context: () => contexts.shift() ?? page.seen,
      clock: page.clock,
      load: shelf({ 'click.wav': [CLICK] }).load,
    })
    await audio.prepare()
    expect(bare.asked.closes).toBe(1)
    expect(audio.state()).toMatchObject({
      running: 'unavailable',
      missing: [expect.stringMatching(/There is no sound.*createGain/)],
    })
    audio.wake()
    expect(audio.state().running).toBe('running')
    expect(audio.state().missing.join()).not.toMatch(/There is no sound/)
  })

  it('a context that tells nobody how it stands is closed at the end like any other', async () => {
    const context = createMockContext()
    const runs = new Set<() => void>()
    const audio = createGameAudio({
      bank: BANK,
      context: () => asAudioContext(context),
      clock: {
        now: () => context.currentTime,
        every(_, run) {
          runs.add(run)
          return () => runs.delete(run)
        },
      },
      load: shelf({ 'click.wav': [CLICK] }).load,
    })
    await audio.prepare()
    audio.wake()
    everyCall(audio)
    expect(runs.size).toBeGreaterThan(0)
    await audio.dispose()
    expect([context.state, runs.size]).toEqual(['closed', 0])
    expect(audio.state()).toMatchObject({ running: 'over', bytes: 0 })
  })

  it('what the game hands in and what fails there never reaches the game', async () => {
    const { audio, at, render } = await gameOf(
      3,
      { ...bank, music: { own: { player: 'own' } } },
      {
        files: FILES,
        names: { sounds: ['click'], music: ['own'] },
        players: {
          own: () => {
            throw new Error('it has no strings')
          },
        },
        onEvent() {
          throw new Error('nobody listens')
        },
      },
    )
    audio.music('own')
    at(1, (game) => game.play('click'))
    const [heard] = await render()
    expect(onset(heard, 0)).toBeCloseTo(1, 1)
    const missing = audio.state().missing.join('\n')
    expect(missing).toMatch(/it has no strings/)
    expect(missing).toMatch(/nobody listens/)
  })
})
