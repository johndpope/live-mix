import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { type GameBank } from '../types'
import { fileOf, gameOf, tone, toneDb } from './support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const FILES = { 'calm.wav': tone(330, 6, 0.1), 'found.wav': tone(1500, 1.5, 0.1) }

const BANK: Omit<GameBank, 'format'> = {
  music: {
    calm: {
      phrases: [
        { section: 'A', seconds: 6, files: { main: fileOf('calm.wav', FILES['calm.wav']) } },
      ],
    },
  },
  stings: { found: { level: -6, files: [fileOf('found.wav', FILES['found.wav'])] } },
}

describe('a sting', () => {
  it('is as loud as it is set, and puts the music 9 dB back where it says nothing of that', async () => {
    const { audio, at, render } = await gameOf(5.5, BANK, { files: FILES })
    audio.music('calm')
    at(4, (game) => game.sting('found'))
    const [heard] = await render()
    expect(toneDb(heard, 330, 3.5, 4)).toBeCloseTo(-20, 0)
    expect(toneDb(heard, 1500, 4.1, 5.5)).toBeCloseTo(-20 - 6, 1)
    expect(toneDb(heard, 330, 4.8, 5.5)).toBeCloseTo(-20 - 9, 0)
  })

  it('that is asked for with another is laid over it, and the music stays back for both', async () => {
    const short = tone(900, 0.3, 0.1)
    const { audio, at, render, events } = await gameOf(
      6,
      {
        ...BANK,
        stings: { ...BANK.stings, short: { under: 3, files: [fileOf('short.wav', short)] } },
      },
      { files: { ...FILES, 'short.wav': short } },
    )
    audio.music('calm')
    at(3, (game) => {
      game.sting('found')
      game.sting('short')
    })
    const [heard] = await render()
    const told = events.filter(({ what }) => what === 'sting').map(({ name }) => name)
    expect(told).toEqual(['found', 'short'])
    expect(toneDb(heard, 1500, 3.1, 3.3)).toBeCloseTo(-20 - 6, 0)
    expect(toneDb(heard, 900, 3.1, 3.3)).toBeCloseTo(-20, 0)
    expect(toneDb(heard, 330, 3.9, 4.5)).toBeCloseTo(-20 - 9, 0)
  })

  it('is one of its variations, and never the same twice in a row', async () => {
    const takes = [900, 1300, 1900].map((hz) => tone(hz, 0.3, 0.1))
    const { at, render } = await gameOf(
      6,
      { stings: { found: { files: takes.map((take, i) => fileOf(`${i}`, take)) } } },
      { files: Object.fromEntries(takes.map((take, i) => [i, take])) },
    )
    const times = [1, 2, 3, 4, 5]
    for (const time of times) at(time, (game) => game.sting('found'))
    const [heard] = await render()
    const which = times.map((time) => {
      const levels = [900, 1300, 1900].map((hz) => toneDb(heard, hz, time + 0.1, time + 0.3))
      const loudest = Math.max(...levels)
      expect(loudest).toBeGreaterThan(-25)
      return levels.indexOf(loudest)
    })
    which.slice(1).forEach((each, i) => expect(each).not.toBe(which[i]))
  })

  it('whose file is not there yet is dropped, and is there when it is asked for again', async () => {
    const names = { music: ['calm'] }
    const { audio, at, render } = await gameOf(4, BANK, { files: FILES, names })
    at(0.5, (game) => game.sting('found'))
    at(2, (game) => game.sting('found'))
    const [heard] = await render()
    expect(toneDb(heard, 1500, 0.5, 2)).toBeLessThan(-90)
    expect(toneDb(heard, 1500, 2.1, 3.5)).toBeCloseTo(-20 - 6, 1)
    expect(audio.state()).toMatchObject({
      played: { found: 1 },
      dropped: { found: { missing: 1 } },
    })
  })

  it('that is asked for while nothing is heard is dropped, and does not come later', async () => {
    const { audio, at, render } = await gameOf(3, BANK, { files: FILES })
    at(0.5, (game) => game.mute(true))
    at(1, (game) => game.sting('found'))
    at(1.2, (game) => game.mute(false))
    const [heard] = await render()
    expect(toneDb(heard, 1500, 1.5, 3)).toBeLessThan(-90)
    expect(audio.state()).toMatchObject({ played: {}, dropped: { found: { silent: 1 } } })
  })
})
