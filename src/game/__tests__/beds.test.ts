import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { RATE } from '../../headless/__tests__/context-support'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { type GameBank } from '../types'
import { fileOf, gameOf, peakDb, shelf, tone, toneDb } from './support'

// Seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const FILES = {
  'wind.wav': tone(440, 1, 0.1),
  'water.wav': tone(700, 1, 0.1),
  'drip.wav': tone(2000, 0.1, 0.1),
}
const file = (url: keyof typeof FILES) => fileOf(url, FILES[url])

const BANK: Omit<GameBank, 'format'> = {
  dials: { storm: 0 },
  sounds: { drip: { files: [file('drip.wav')] } },
  ambience: {
    street: { beds: { wind: { files: [file('wind.wav')] } } },
    cave: { beds: { water: { level: -6, files: [file('water.wav')] } } },
    cliff: { beds: { wind: { dial: 'storm', files: [file('wind.wav')] } } },
    tunnel: { now_and_then: { drip: { every: [0.5, 0.5] } } },
    well: { now_and_then: { drip: { every: [0.5, 0.5], level: -12 } } },
  },
}

describe('an ambience', () => {
  it('goes over into the next in four seconds, at the level of each, and then is gone', async () => {
    const { audio, at, render } = await gameOf(14, BANK, {
      files: FILES,
      names: { ambience: ['street', 'cave'] },
    })
    audio.ambience('street')
    at(4, (game) => game.ambience('cave'))
    const [heard] = await render()
    // It comes in as it goes: an approach with a third of the four seconds for its time constant.
    const left = (seconds: number): number => 20 * Math.log10(Math.exp((-3 * seconds) / 4))
    expect(toneDb(heard, 440, 3.8, 4)).toBeCloseTo(20 * Math.log10(0.1 * (1 - Math.exp(-2.9))), 0)
    expect(toneDb(heard, 440, 4.9, 5.1)).toBeCloseTo(-20 + left(1), 0)
    expect(toneDb(heard, 440, 7.9, 8.1)).toBeCloseTo(-20 + left(4), 0)
    expect(toneDb(heard, 700, 4.1, 4.3)).toBeLessThan(-26 - 12)
    expect(toneDb(heard, 700, 8.5, 9.5)).toBeCloseTo(-26, 0)
    expect(toneDb(heard, 440, 13.6, 14)).toBeLessThan(-120)
  })

  it('that is come back to on the way out of it comes back from where it was', async () => {
    const { audio, at, render } = await gameOf(14.5, BANK, {
      files: FILES,
      names: { ambience: ['street'] },
    })
    audio.ambience('street')
    at(4, (game) => game.ambience(null))
    at(5, (game) => game.ambience('street'))
    const [heard] = await render()
    // A second of the way out leaves less than half of it.
    expect(toneDb(heard, 440, 4.95, 5.05)).toBeLessThan(-20 - 6)
    expect(toneDb(heard, 440, 5, 5.3)).toBeGreaterThan(-20 - 8)
    expect(toneDb(heard, 440, 8.5, 9)).toBeCloseTo(-20, 0)
    // It would have been gone by now.
    expect(toneDb(heard, 440, 14, 14.5)).toBeCloseTo(-20, 0)
  })

  it('is as loud as its dial has it: none at 0, and the square of where it stands', async () => {
    const { audio, at, render } = await gameOf(12, BANK, {
      files: FILES,
      names: { ambience: ['cliff'] },
    })
    audio.ambience('cliff')
    at(3, (game) => game.dial('storm', 0.5))
    at(8, (game) => game.dial('storm', 0))
    const [heard] = await render()
    expect(peakDb(heard, 0, 3)).toBeLessThan(-100)
    expect(toneDb(heard, 440, 7.5, 8)).toBeCloseTo(-20 - 12.04, 0)
    expect(toneDb(heard, 440, 11.5, 12)).toBeLessThan(-70)
  })

  it('has the sound of the one before at once where the two share it, however much came in between', async () => {
    const names = Array.from({ length: 8 }, (_, i) => `other${i}`)
    const wind = FILES['wind.wav']
    const { load, asked } = shelf(
      Object.fromEntries(['wind', ...names].map((name) => [`${name}.wav`, [wind]])),
    )
    const { audio, at, render } = await gameOf(
      3,
      {
        ...BANK,
        sounds: Object.fromEntries(
          names.map((name) => [name, { files: [fileOf(`${name}.wav`, wind)] }]),
        ),
      },
      // There is room for it and for two of the others.
      { load, names: { ambience: ['street'] }, budgetBytes: 3 * wind.length * 4 },
    )
    audio.ambience('street')
    names.forEach((name, i) => at(0.5 + i / 5, (game) => game.play(name)))
    at(2.5, (game) => game.ambience('cliff'))
    await render()
    expect([...asked].sort()).toEqual([...names.map((name) => `${name}.wav`), 'wind.wav'])
  })

  it('has its own bed, also where the two names say the same as those of another', async () => {
    const { audio, render } = await gameOf(
      4,
      {
        ambience: {
          'old wall': { beds: { wind: { sound: 'low' } } },
          old: { beds: { 'wall wind': { sound: 'high' } } },
        },
      },
      {
        names: { ambience: ['old wall', 'old'] },
        render: ({ sound }) =>
          Promise.resolve({
            channels: [tone(sound === 'low' ? 440 : 700, 1, 0.1)],
            sampleRate: RATE,
          }),
        worklets: false,
      },
    )
    audio.ambience('old')
    const [heard] = await render()
    expect(toneDb(heard, 700, 3, 4)).toBeGreaterThan(-22)
    expect(toneDb(heard, 440, 3, 4)).toBeLessThan(-80)
  })

  it('has the sounds that come by themselves at the level it gives them', async () => {
    const { audio, render } = await gameOf(3, BANK, {
      files: FILES,
      names: { ambience: ['well'] },
    })
    audio.ambience('well')
    const [heard] = await render()
    expect(peakDb(heard, 0.5, 3)).toBeCloseTo(-20 - 12, 0)
  })

  it('has the sounds that come by themselves turned down with it', async () => {
    const { audio, at, render } = await gameOf(6, BANK, {
      files: FILES,
      names: { ambience: ['tunnel'] },
    })
    audio.ambience('tunnel')
    at(3, (game) => game.volume('ambience', 0))
    const [heard] = await render()
    expect(peakDb(heard, 1, 3)).toBeGreaterThan(-21)
    expect(peakDb(heard, 3.5, 6)).toBeLessThan(-60)
    expect(audio.state().played.drip).toBeGreaterThan(8)
  })
})
