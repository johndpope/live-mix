// A change with a time of its own: a door that falls shut, a light that goes
// out, music that stops dead. What is held here is that it comes when it is
// said, in the time that is said and with no click, and that whatever is said
// without one goes as it always did.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { RATE } from '../../headless/__tests__/context-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { type BankMusic, type GameBank, type GameEvent } from '../types'
import { fileOf, gameOf, peakDb, tone, toneDb } from './support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

// 3 s after a game began the calm one is at the top of its wave, so that to cut it there is a step.
const [CALM, STORM, WIND, WATER, STEP] = [335, 700, 440, 1000, 2000]
const FILES = {
  // Each is as long as its phrase, and has one loudness from its first moment to its last.
  'calm.wav': tone(CALM, 4, 0.1),
  'storm.wav': tone(STORM, 4, 0.1),
  'wind.wav': tone(WIND, 1, 0.1),
  'water.wav': tone(WATER, 1, 0.1),
  'step.wav': tone(STEP, 0.05, 0.3),
}
const file = (url: keyof typeof FILES) => fileOf(url, FILES[url])
const piece = (url: keyof typeof FILES): BankMusic => ({
  phrases: [{ section: 'A', seconds: 4, files: { main: file(url) } }],
})

const BANK: Omit<GameBank, 'format'> = {
  sounds: { step: { files: [file('step.wav')], placed: true } },
  music: { calm: piece('calm.wav'), storm: piece('storm.wav') },
  ambience: {
    street: { beds: { wind: { files: [file('wind.wav')] } } },
    cave: { beds: { water: { files: [file('water.wav')] } } },
  },
  rooms: { hall: { space: 'hall' }, cellar: { muffle: 1 } },
}
const NAMES = { music: ['calm', 'storm'], ambience: ['street', 'cave'], sounds: ['step'] }
const game = (seconds: number) => gameOf(seconds, BANK, { files: FILES, names: NAMES })

const told = (what: GameEvent['what'], events: readonly GameEvent[]): [string, string][] =>
  events.filter((each) => each.what === what).map(({ name, at }) => [name, at.toFixed(2)])

/** The steepest step from one sample to the next between two seconds: a click is far steeper than a tone. */
function steepest(channel: Float32Array, from: number, to: number): number {
  let most = 0
  for (let i = Math.round(from * RATE); i < to * RATE; i += 1) {
    most = Math.max(most, Math.abs(channel[i + 1] - channel[i]))
  }
  return most
}

describe('music with a time of its own', () => {
  it('stops dead, and with no click', async () => {
    const { audio, at, render, events } = await game(4)
    audio.music('calm')
    at(3, (its) => its.music(null, { over: 0 }))
    const [heard] = await render()
    expect(toneDb(heard, CALM, 2.5, 2.98)).toBeCloseTo(-20, 0)
    expect(peakDb(heard, 3.02, 4)).toBeLessThan(-100)
    expect(steepest(heard, 2.98, 3.03)).toBeLessThan(1.1 * steepest(heard, 2.5, 2.9))
    expect(told('music over', events)).toEqual([['calm', '3.00']])
  })

  it('goes in so many seconds, and what comes after it begins then, as loud as it is', async () => {
    const { audio, at, render, events } = await game(6)
    audio.music('calm')
    at(2.5, (its) => its.music('storm', { over: 1 }))
    const [heard] = await render()
    // In a straight line, so that half of it is left on half of the way.
    expect(toneDb(heard, CALM, 2.95, 3.05)).toBeCloseTo(-26, 0)
    expect(toneDb(heard, CALM, 3.55, 6)).toBeLessThan(-80)
    expect(told('music', events)).toEqual([
      ['calm', '0.05'],
      ['storm', '3.50'],
    ])
    expect(peakDb(heard, 3.51, 3.52)).toBeGreaterThan(-22)
    expect(toneDb(heard, STORM, 3.52, 3.7)).toBeCloseTo(-20, 0)
  })

  it('goes on until then with its next phrase', async () => {
    const { audio, at, render } = await game(6)
    audio.music('calm')
    // The phrase ends at 4.05, in the middle of the way.
    at(3.5, (its) => its.music(null, { over: 2 }))
    const [heard] = await render()
    expect(toneDb(heard, CALM, 4.45, 4.55)).toBeCloseTo(-26, 0)
    expect(peakDb(heard, 5.52, 6)).toBeLessThan(-100)
  })

  it('is let go sooner where that was asked for before, and waited for the end of its phrase', async () => {
    // The end of the phrase at 4.05 is waited for at first, and from 1.8 on it is fixed.
    for (const sooner of [1.4, 2.5]) {
      const { audio, at, render, events } = await game(6)
      audio.music('calm')
      at(1, (its) => its.music('storm'))
      at(sooner, (its) => its.music('storm', { over: 0 }))
      const [heard] = await render()
      expect(toneDb(heard, CALM, sooner + 0.02, 6)).toBeLessThan(-60)
      const its = told('music', events)
      expect(its.at(-1)).toEqual(['storm', (sooner + 0.05).toFixed(2)])
      expect(toneDb(heard, STORM, sooner + 0.07, sooner + 1)).toBeCloseTo(-20, 0)
    }
  })

  it('is told of once where it is let go of twice', async () => {
    // The first time it waits for the end of its phrase, which from 1.8 on is fixed and told.
    for (const [again, over] of [
      [1.4, '1.40'],
      [2.5, '4.05'],
    ] as const) {
      const { audio, at, render, events } = await game(6)
      audio.music('calm')
      at(1, (its) => its.music(null))
      at(again, (its) => its.music(null, { over: 0 }))
      const [heard] = await render()
      expect(peakDb(heard, again + 0.02, 6)).toBeLessThan(-100)
      expect(told('music over', events)).toEqual([['calm', over]])
    }
  })

  it('is said with every picture, and comes once', async () => {
    const { audio, at, render, events } = await game(5)
    audio.music('calm')
    for (let tenth = 20; tenth < 45; tenth += 1) {
      at(tenth / 10, (its) => its.music('storm', { over: 0.5 }))
    }
    const [heard] = await render()
    expect(told('music', events)).toEqual([
      ['calm', '0.05'],
      ['storm', '2.50'],
    ])
    expect(toneDb(heard, STORM, 2.6, 5)).toBeCloseTo(-20, 0)
  })

  it('comes at once out of silence, and at once where the one before it is gone', async () => {
    const { audio, at, render, events } = await game(4)
    audio.music('calm', { over: 3 })
    at(1, (its) => its.music(null, { over: 0 }))
    at(1.5, (its) => its.music('storm', { over: 0 }))
    const [heard] = await render()
    expect(told('music', events)).toEqual([
      ['calm', '0.05'],
      ['storm', '1.55'],
    ])
    expect(toneDb(heard, CALM, 0.1, 0.9)).toBeCloseTo(-20, 0)
  })

  it('is gone at once also where its phrase is over and it is on its way out', async () => {
    // The phrase is over at 3.05, and the file rings on for a second.
    const calm = piece('calm.wav')
    const phrases = calm.phrases?.map((phrase) => ({ ...phrase, seconds: 3 }))
    const bank = { music: { calm: { ...calm, phrases }, storm: piece('storm.wav') } }
    for (const name of [null, 'storm']) {
      const { audio, at, render, events } = await gameOf(6, bank, { files: FILES, names: NAMES })
      audio.music('calm')
      at(1, (its) => its.music(null))
      at(3.4, (its) => its.music(name, { over: 0 }))
      const [heard] = await render()
      expect(toneDb(heard, CALM, 3.3, 3.4)).toBeGreaterThan(-30)
      expect(toneDb(heard, CALM, 3.42, 3.6)).toBeLessThan(-60)
      // It was over with its phrase, and that is told once.
      expect(told('music over', events)).toEqual([['calm', '3.05']])
      expect(told('music', events).slice(1)).toEqual(name === null ? [] : [[name, '3.45']])
    }
  })

  it('goes as it does by itself where that is sooner', async () => {
    const { audio, at, render, events } = await game(8)
    audio.music('calm')
    at(1, (its) => its.music(null))
    at(3, (its) => its.music(null, { over: 4 }))
    const [heard] = await render()
    expect(toneDb(heard, CALM, 3.8, 4)).toBeCloseTo(-20, 0)
    expect(told('music over', events)).toEqual([['calm', '4.05']])
  })

  it('that is no number is none, and nothing fails for it', async () => {
    const { audio, at, render, events } = await game(6)
    audio.music('calm')
    at(1, (its) => its.music(null, { over: Number.NaN }))
    await render()
    expect(told('music over', events)).toEqual([['calm', '4.05']])
  })

  it('is asked for with nothing in the place of its time by a game that has no types', async () => {
    const { audio, at, render, events } = await game(6)
    audio.music('calm')
    const nothing = null as unknown as undefined
    at(1, (its) => {
      expect(() => its.music(null, nothing)).not.toThrow()
      expect(() => its.room('hall', nothing)).not.toThrow()
    })
    await render()
    expect(told('music over', events)).toEqual([['calm', '4.05']])
  })
})

describe('an ambience with a time of its own', () => {
  it('is another at once, or in so many seconds', async () => {
    const changed = async (over: number): Promise<Float32Array> => {
      const { audio, at, render } = await game(8)
      audio.ambience('street')
      at(5, (its) => its.ambience('cave', { over }))
      const [heard] = await render()
      return heard
    }
    const atOnce = await changed(0)
    expect(toneDb(atOnce, WIND, 4.5, 5)).toBeCloseTo(-20, 0)
    expect(toneDb(atOnce, WIND, 5.05, 8)).toBeLessThan(-80)
    expect(toneDb(atOnce, WATER, 5.05, 5.3)).toBeCloseTo(-20, 0)
    expect(steepest(atOnce, 4.98, 5.04)).toBeLessThan(2 * steepest(atOnce, 6, 6.5))
    const inOne = await changed(1)
    // After its time an approach is as good as there, and after seven thirds of it the other one is gone.
    expect(toneDb(inOne, WATER, 5.9, 6.1)).toBeCloseTo(-20.5, 0)
    expect(toneDb(inOne, WIND, 5.45, 5.55)).toBeCloseTo(-20 - 13, 0)
    expect(toneDb(inOne, WIND, 7.5, 8)).toBeLessThan(-80)
  })
})

describe('a change at once in the middle of another one', () => {
  it('leaves nothing of an ambience that was still on its way out', async () => {
    for (const over of [undefined, 30]) {
      const { audio, at, render } = await game(6)
      audio.ambience('street')
      at(2, (its) => its.ambience('cave', over === undefined ? undefined : { over }))
      at(3, (its) => its.ambience(null, { over: 0 }))
      const [heard] = await render()
      expect(toneDb(heard, WIND, 2.8, 3)).toBeGreaterThan(-30)
      expect(peakDb(heard, 3.05, 6)).toBeLessThan(-75)
    }
  })

  it('takes an ambience back that was still on its way out', async () => {
    const { audio, at, render } = await game(6)
    audio.ambience('street')
    at(2, (its) => its.ambience('cave'))
    at(3, (its) => its.ambience('street', { over: 0 }))
    const [heard] = await render()
    expect(toneDb(heard, WIND, 3.05, 6)).toBeCloseTo(-20, 0)
    expect(toneDb(heard, WATER, 3.05, 6)).toBeLessThan(-80)
  })

  it('leaves one that goes sooner by itself as it is', async () => {
    const wind = async (over?: number): Promise<number> => {
      const { audio, at, render } = await game(6)
      audio.ambience('street')
      at(2, (its) => its.ambience('cave', { over: 1 }))
      if (over !== undefined) at(2.5, (its) => its.ambience(null, { over }))
      const [heard] = await render()
      return toneDb(heard, WIND, 2.9, 3.1)
    }
    expect(await wind(30)).toBeCloseTo(await wind(), 1)
  })

  it('leaves nothing in a room that was still on its way out', async () => {
    for (const over of [undefined, 30]) {
      const { audio, at, render } = await game(6)
      audio.room('hall')
      at(1, (its) => its.room('cellar', over === undefined ? undefined : { over }))
      at(2, (its) => its.room(null, { over: 0 }))
      at(2.1, (its) => its.play('step', { x: 0, distance: 1 }))
      const [heard] = await render()
      expect(peakDb(heard, 2.1, 2.16)).toBeGreaterThan(-30)
      expect(peakDb(heard, 2.2, 2.6)).toBeLessThan(-80)
    }
  })
})

describe('a room with a time of its own', () => {
  const steppedAt = async (times: readonly number[], over?: number): Promise<Float32Array> => {
    const { audio, at, render } = await game(8)
    audio.room('hall')
    at(1, (its) => its.room(null, over === undefined ? undefined : { over }))
    for (const time of times) at(time, (its) => its.play('step', { x: 0, distance: 1 }))
    const [heard] = await render()
    return heard
  }

  it('is left at once', async () => {
    // What was said in it before rings out, and nothing after it is heard in it.
    const heard = await steppedAt([1.1], 0)
    expect(peakDb(heard, 1.2, 1.6)).toBeLessThan(-80)
    expect(peakDb(await steppedAt([0.9], 0), 1.2, 1.6)).toBeGreaterThan(-60)
    expect(peakDb(await steppedAt([1.1]), 1.2, 1.6)).toBeGreaterThan(-60)
  })

  it('is left in so many seconds', async () => {
    expect(peakDb(await steppedAt([2], 2), 2.1, 2.5)).toBeGreaterThan(-60)
    expect(peakDb(await steppedAt([3.1], 2), 3.2, 3.6)).toBeLessThan(-80)
  })

  it('shuts its walls in that time', async () => {
    const outside = async (over?: number): Promise<Float32Array> => {
      const { audio, at, render } = await game(9)
      audio.ambience('street')
      at(5, (its) => its.room('cellar', over === undefined ? undefined : { over }))
      const [heard] = await render()
      return heard
    }
    const [atOnce, usual] = [await outside(0), await outside()]
    // Of what is outside next to nothing comes through, and with no word of it that takes four seconds.
    const shut = toneDb(usual, WIND, 8.8, 9)
    expect(shut).toBeLessThan(-35)
    expect(toneDb(atOnce, WIND, 5.05, 5.25)).toBeLessThan(shut + 3)
    expect(toneDb(usual, WIND, 5.05, 5.25)).toBeGreaterThan(-23)
  })
})
