import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { HeadlessBuffer } from '../../headless/context'
import { HeadlessNode } from '../../headless/context/node'
import { BufferSourceNode } from '../../headless/context/nodes/sources'
import { noise, RATE } from '../../headless/__tests__/context-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { createGameAudio } from '../game-audio'
import { type GameEvent } from '../types'
import { inStep, live } from './page-support'
import { encoded, fileOf, gameOf, peakDb, rmsDb, tone, toneDb } from './support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('a game that hands in nothing but its bank', () => {
  it('plays on the context of its page, with files it fetches and a clock of its own', async () => {
    vi.useFakeTimers()
    const page = live()
    const click = tone(500, 0.2, 0.2)
    const asked: string[] = []
    vi.stubGlobal('AudioContext', function () {
      return page.seen
    })
    vi.stubGlobal('fetch', (url: string) => {
      asked.push(url)
      const isThere = url === 'sound/click.wav'
      return Promise.resolve(
        new Response(isThere ? encoded(click) : 'no such page', { status: isThere ? 200 : 404 }),
      )
    })
    const events: GameEvent[] = []
    const audio = createGameAudio({
      bank: {
        format: 1,
        sounds: {
          click: { files: [fileOf('click.wav', click)] },
          gone: { files: [fileOf('gone.wav', click)] },
          hum: { held: true, files: [fileOf('click.wav', click)] },
        },
      },
      base: 'sound/',
      onEvent: (event) => void events.push(event),
    })
    await audio.prepare()
    expect(asked.sort()).toEqual(['sound/click.wav', 'sound/gone.wav'])
    expect(audio.state().missing.join()).toMatch(
      /"gone" could not be had: its file gone\.wav could not be read \(the server answered 404\)/,
    )

    page.at(0.5, () => audio.wake())
    // Nobody says another word of it, so it is for the clock to find that it is over.
    page.at(1, () => audio.hold('hum', 'engine'))
    page.at(4, () => audio.play('click'))
    const [heard] = await inStep(page)
    const told = ['played hum', 'held hum', 'let go hum', 'played click']
    expect(events.map(({ what, name }) => `${what} ${name}`)).toEqual(told)
    expect(events[2].at).toBeGreaterThanOrEqual(2.6)
    expect(events[2].at).toBeLessThan(2.8)
    expect(peakDb(heard, 1.5, 2.5)).toBeGreaterThan(-20)
    expect(peakDb(heard, 3.1, 3.9)).toBeLessThan(-90)
    expect(peakDb(heard, 4, 4.2)).toBeGreaterThan(-15)

    const over = audio.dispose()
    await vi.advanceTimersByTimeAsync(200)
    await over
    expect(vi.getTimerCount()).toBe(0)
  })

  it('holds 96 MB of decoded sound', async () => {
    const samples = new Float32Array(3 * 2 ** 20)
    const channels = [samples, samples]
    const of24Mb = new HeadlessBuffer({ length: samples.length, sampleRate: RATE, channels })
    const { seen } = live({ other: { decodeAudioData: () => Promise.resolve(of24Mb) } })
    const sounds = ['a', 'b', 'c', 'd', 'e', 'f']
    const audio = createGameAudio({
      bank: {
        format: 1,
        sounds: Object.fromEntries(
          sounds.map((name) => [name, { files: [fileOf(name, samples)] }]),
        ),
      },
      context: () => seen,
      load: () => Promise.resolve(new ArrayBuffer(0)),
    })
    await audio.prepare({ sounds })
    expect(audio.state().bytes).toBe(96 * 2 ** 20)
    await audio.dispose()
  })
})

describe('what a game sets', () => {
  /** What a setting reads that was never saved. */
  const { never } = JSON.parse('{}') as Record<string, number>

  it('a dial takes from nothing to all, and what is no number leaves it where it was', () => {
    const audio = createGameAudio({ bank: { format: 1, dials: { danger: 0.5 } } })
    for (const [set, stands] of [
      [Number.NaN, 0.5],
      [never, 0.5],
      [7, 1],
      [0.3, 0.3],
      [-2, 0],
    ]) {
      audio.dial('danger', set)
      expect(audio.state().dials).toEqual({ danger: stands })
    }
  })

  it('a volume takes from nothing to all, and what is no number leaves it where it was', async () => {
    const click = tone(500, 0.2, 0.05)
    const { audio, at, render } = await gameOf(
      3,
      { sounds: { click: { files: [fileOf('click.wav', click)] } } },
      { files: { 'click.wav': click }, before: (game) => game.volume('all', never) },
    )
    for (const [time, value] of [
      [0, 1],
      [0.7, 4],
      [1.4, Number.NaN],
      [2.1, -1],
    ]) {
      at(time, (game) => game.volume('effects', value))
      at(time + 0.4, (game) => game.play('click'))
    }
    const [heard] = await render()
    const levels = [0.4, 1.1, 1.8, 2.5].map((time) => toneDb(heard, 500, time + 0.02, time + 0.18))
    for (const level of levels.slice(0, 3)) expect(level).toBeCloseTo(20 * Math.log10(0.05), 1)
    expect(levels[3]).toBeLessThan(-80)
    expect(audio.state().missing).toEqual([])
  })

  it('before anything is made for it holds from the first moment on', async () => {
    const [music, bed, knock] = [tone(220, 5, 0.1), tone(440, 1, 0.1), tone(1500, 0.1, 0.3)]
    const { at, render } = await gameOf(
      5,
      {
        music: {
          calm: {
            phrases: [{ section: 'A', seconds: 5, files: { main: fileOf('calm.wav', music) } }],
          },
        },
        ambience: { street: { beds: { wind: { files: [fileOf('wind.wav', bed)] } } } },
        rooms: { hall: { space: 'hall' } },
        sounds: { knock: { placed: true, files: [fileOf('knock.wav', knock)] } },
      },
      {
        files: { 'calm.wav': music, 'wind.wav': bed, 'knock.wav': knock },
        before(game) {
          game.music('calm')
          game.ambience('street')
          game.room('hall')
          game.volume('music', 0.5)
          // What is to be heard at once is not.
          game.play('knock')
          game.sting('knock')
          game.say('knock')
          expect(game.state()).toMatchObject({
            ...{ music: { wished: 'calm' }, ambience: 'street', room: 'hall' },
            dropped: { knock: { silent: 3 } },
          })
        },
      },
    )
    at(4, (game) => game.play('knock', { x: 0 }))
    const [heard] = await render()
    // A volume is heard as its square.
    expect(toneDb(heard, 220, 3.5, 4)).toBeCloseTo(-20 - 12, 0)
    expect(toneDb(heard, 440, 3.5, 4)).toBeGreaterThan(-21)
    expect(toneDb(heard, 1500, 4.15, 4.4)).toBeGreaterThan(-60)
  })
})

describe('a game that begins again', () => {
  it('hears no more of what was said and held, and its ambience begins anew as well', async () => {
    const [word, hum, drip] = [tone(1000, 3, 0.3), tone(440, 0.3, 0.2), tone(2500, 0.05, 0.1)]
    const { audio, at, render, events } = await gameOf(
      9,
      {
        sounds: {
          hum: { held: true, files: [fileOf('hum.wav', hum)] },
          drip: { files: [fileOf('drip.wav', drip)] },
        },
        lines: { one: { file: 'word.wav' }, other: { file: 'word.wav' } },
        ambience: { street: { now_and_then: { drip: { every: [3, 3] } } } },
      },
      {
        files: { 'word.wav': word, 'hum.wav': hum, 'drip.wav': drip },
        names: { sounds: ['hum'], ambience: ['street'], lines: ['one', 'other'] },
      },
    )
    audio.ambience('street')
    at(3, (game) => {
      game.say('one')
      game.say('other')
    })
    for (const time of [3.5, 4, 4.4]) at(time, (game) => game.hold('hum', 'engine'))
    at(4.5, (game) => game.reset())
    at(5, (game) => expect(game.state()).toMatchObject({ saying: null, waiting: [] }))
    const [heard] = await render()
    expect(toneDb(heard, 1000, 3.5, 4.5)).toBeGreaterThan(-25)
    expect(toneDb(heard, 440, 4, 4.5)).toBeGreaterThan(-20)
    expect(toneDb(heard, 1000, 5, 9)).toBeLessThan(-70)
    expect(toneDb(heard, 440, 5, 9)).toBeLessThan(-70)
    // By its own clock it would have come every three seconds. Begun again it comes as long after as the first did.
    const drips = events.filter(({ name }) => name === 'drip').map(({ at: time }) => time)
    const next = drips.find((time) => time > 4.5) ?? Infinity
    expect(next - 4.5).toBeCloseTo(drips[0], 1)
  })
})

describe('what is over', () => {
  it('is taken down, whatever it was, and its sound makes room for another', async () => {
    const short = tone(440, 0.4, 0.1)
    const long = tone(220, 2.5, 0.1)
    const kinds = ['cue', 'hum', 'sting', 'line', 'bed', 'music']
    const files = (kind: string) => ({ files: [fileOf(kind, short)] })
    const { mock } = vi.spyOn(HeadlessNode.prototype, 'connect')
    /** How many nodes go into another one. */
    const standing = (): number => {
      const nodes = new Set(mock.contexts as HeadlessNode[])
      return [...nodes].filter(({ outputs }) => outputs.some(({ readers }) => readers.size > 0))
        .length
    }
    const [begun, stopped, ended] = (['start', 'stop', 'dispatchEvent'] as const).map(
      (what) => vi.spyOn(BufferSourceNode.prototype, what).mock,
    )
    /** How many sources a browser holds on to, each with all of its sound, whatever they go into or not. */
    const playing = (): number => {
      const over = new Set([...stopped.contexts, ...ended.contexts])
      return begun.contexts.filter((source) => !over.has(source)).length
    }
    const { audio, at, render, events } = await gameOf(
      13,
      {
        sounds: {
          cue: files('cue'),
          hum: { held: true, ...files('hum') },
          long: { files: [fileOf('long', long)] },
        },
        stings: { sting: files('sting') },
        lines: { line: { file: 'line' } },
        ambience: { street: { beds: { bed: files('bed') } } },
        music: {
          calm: {
            phrases: [{ section: 'A', seconds: 0.4, files: { main: fileOf('music', short) } }],
          },
        },
        rooms: { box: { space: 'box' } },
      },
      {
        files: { ...Object.fromEntries(kinds.map((kind) => [kind, short])), long },
        names: { sounds: ['cue', 'hum'], stings: ['sting'], lines: ['line'], ambience: ['street'] },
        // All of the short ones have a place in it, or the long one.
        budgetBytes: 4 * long.length,
        // With them the ducking has a source of its own for each line, which a browser lets go by itself.
        worklets: false,
      },
    )
    const before = standing()
    audio.ambience('street')
    audio.room('box')
    audio.music('calm')
    at(1.5, (game) => {
      game.play('cue')
      game.hold('hum', 'it')
      game.sting('sting')
      game.say('line')
    })
    // While they sound nothing takes their place.
    at(1.6, (game) => {
      expect(standing()).toBeGreaterThan(before + kinds.length)
      expect(playing()).toBeGreaterThanOrEqual(kinds.length)
      game.play('long')
    })
    for (const time of [1.7, 1.75, 1.8, 1.85]) {
      at(time, (game) => expect(game.state().bytes).toBe(4 * kinds.length * short.length))
    }
    at(2, (game) => {
      game.ambience(null)
      game.room(null)
      game.music(null)
    })
    at(12.5, (game) => game.play('long'))
    await render()
    const began = events.filter(({ what }) => what !== 'dropped').map(({ name }) => name)
    expect(new Set(began)).toEqual(
      new Set(['street', 'box', 'calm', 'cue', 'hum', 'sting', 'line']),
    )
    expect(standing()).toBe(before)
    expect(playing()).toBe(0)
    expect(audio.state().bytes).toBe(4 * long.length)
    audio.room('box')
    await audio.dispose()
    expect(standing()).toBe(0)
  })
})

describe('a game that answers what it is told', () => {
  const word = tone(1000, 0.5, 0.3)
  const named = Array.from({ length: 8 }, (_, i) => `line${i + 1}`)
  const bank = { lines: Object.fromEntries(named.map((name) => [name, { file: 'word.wav' }])) }
  const files = { 'word.wav': word }

  it('is told once that a line is over, also where it hushes the rest then', async () => {
    const told: string[] = []
    const game = await gameOf(4, bank, {
      files,
      names: { lines: ['line1', 'line2'] },
      onEvent({ what, name }) {
        told.push(`${what} ${name}`)
        if (what === 'line over') game.audio.hush()
      },
    })
    game.at(0.5, (audio) => {
      audio.say('line1')
      audio.say('line2')
    })
    await game.render()
    expect(told).toEqual(['line line1', 'line over line1'])
  })

  it('that it is heard, and hushes it then, hears no more of it from that moment on', async () => {
    const events: GameEvent[] = []
    const game = await gameOf(3, bank, {
      files: { 'word.wav': tone(1000, 2, 0.3) },
      names: { lines: ['line1'] },
      onEvent(event) {
        events.push(event)
        if (event.what === 'line') game.audio.hush()
      },
    })
    game.at(0.5, (audio) => audio.say('line1'))
    await game.render()
    // It begins at 0.6, which is told at the next stop, 0.05 s later. One that is hushed fades for 0.4 s.
    expect(events).toEqual([
      { what: 'line', name: 'line1', at: expect.closeTo(0.6, 2) as number },
      { what: 'line over', name: 'line1', at: expect.closeTo(0.65 + 0.4, 2) as number },
    ])
  })

  it('has a line said that had no place, when it asks for it again', async () => {
    const told: string[] = []
    const game = await gameOf(9, bank, {
      files,
      names: { lines: named },
      onEvent({ what, name }) {
        told.push(`${what} ${name}`)
        if (what === 'dropped') game.audio.say(name)
      },
    })
    // Six wait at most, so the eighth and the seventh have no place as long as none of them was said.
    game.at(0.5, (audio) => {
      for (const name of named.slice(0, 7)) audio.say(name)
    })
    await game.render()
    const said = told.filter((each) => each.startsWith('line line'))
    expect(said).toEqual(named.slice(0, 7).map((name) => `line ${name}`))
  })

  it('is told of a room and an ambience once, however often it says where it is', async () => {
    const places = { rooms: { hall: { space: 'hall' }, street: {} }, ambience: { wind: {} } }
    const { at, render, events } = await gameOf(2, places)
    for (let time = 0.1; time < 1.9; time += 0.1) {
      at(time, (audio) => {
        audio.room(time < 1 ? 'hall' : 'street')
        audio.ambience('wind')
      })
    }
    await render()
    const told = events.map(({ what, name }) => `${what} ${name}`)
    expect(told).toEqual(['room hall', 'ambience wind', 'room street'])
  })
})

describe('a room', () => {
  const knock = noise(3, 960).map((sample) => sample / 4)
  const bank = {
    sounds: {
      placed: { placed: true, files: [fileOf('knock.wav', knock)] },
      nowhere: { files: [fileOf('knock.wav', knock)] },
    },
    rooms: { hall: { space: 'hall' }, box: { space: 'box', wet: -20 } },
  }

  it('is heard around what is placed and not around what is not, and rings out when it is left', async () => {
    const { audio, at, render, events } = await gameOf(12, bank, { files: { 'knock.wav': knock } })
    audio.room('hall')
    at(0.5, (game) => game.play('placed', { x: 0 }))
    at(4.5, (game) => game.play('nowhere'))
    at(6, (game) => game.play('placed', { x: 0 }))
    at(6.05, (game) => game.room('box'))
    const [heard] = await render()

    const ring = (time: number): number => rmsDb(heard, time + 0.4, time + 0.8)
    expect(ring(0.5)).toBeGreaterThan(-60)
    expect(peakDb(heard, 4.53, 5.9)).toBeLessThan(-60)
    expect(rmsDb(heard, 4.53, 5.9)).toBeLessThan(ring(0.5) - 20)
    // It was left a moment after the second knock, and what it was given by then rings on.
    expect(ring(6)).toBeCloseTo(ring(0.5), 0)
    expect(audio.state().room).toBe('box')
    expect(events.filter(({ what }) => what === 'room').map(({ name }) => name)).toEqual([
      'hall',
      'box',
    ])
  })
})
