// A page that shows how loud its sound is, and a rehearsal that measures it,
// hear each of the four groups by itself. What they hear has to be what is
// heard: after the volumes, and while the rest steps back for a voice.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { fileOf, gameOf, tone, toneDb } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const [MUSIC, WIND, KNOCK, VOICE] = [300, 5200, 1500, 440]
const FILES = {
  'calm.wav': tone(MUSIC, 2, 0.1),
  'wind.wav': tone(WIND, 2, 0.1),
  'knock.wav': tone(KNOCK, 0.3, 0.1),
  'hello.wav': tone(VOICE, 3, 0.1),
}
const file = (url: keyof typeof FILES) => fileOf(url, FILES[url])

const BANK = {
  sounds: { knock: { placed: true, files: [file('knock.wav')] } },
  music: { calm: { phrases: [{ section: 'A', seconds: 2, files: { main: file('calm.wav') } }] } },
  ambience: { night: { beds: { wind: { files: [file('wind.wav')] } } } },
  rooms: { hall: { space: 'hall' } },
  lines: { hello: { files: [file('hello.wav')], level: 0 } },
}

const GROUPS = ['music', 'ambience', 'effects', 'voice', 'rooms'] as const
type Group = (typeof GROUPS)[number]

describe('what measures the mix of a game', () => {
  it('hears each group by itself as it is heard, and what the rooms give back', async () => {
    const meters = new Map<Group, AnalyserNode>()
    const { audio, at, render } = await gameOf(11, BANK, {
      files: FILES,
      meters(context) {
        // What nothing listens to is not worked through here, as it is in a browser.
        const unheard = context.createGain()
        unheard.gain.value = 0
        unheard.connect(context.destination)
        for (const group of GROUPS) {
          const meter = context.createAnalyser()
          meter.connect(unheard)
          meters.set(group, meter)
        }
        return Object.fromEntries(meters)
      },
    })
    /** How loud each of the four tones is in a group just now, in dB. */
    const heardIn = (group: Group): Record<string, number> => {
      const samples = new Float32Array(2048)
      meters.get(group)?.getFloatTimeDomainData(samples)
      const level = (hz: number): number => toneDb(samples, hz, 0, samples.length / 48_000)
      return {
        music: level(MUSIC),
        ambience: level(WIND),
        effects: level(KNOCK),
        voice: level(VOICE),
      }
    }
    const looks: Record<Group, Record<string, number>>[] = []
    const look = (): void => {
      const all = GROUPS.map((group) => [group, heardIn(group)])
      looks.push(Object.fromEntries(all) as Record<Group, Record<string, number>>)
    }
    at(0, (game) => {
      game.music('calm')
      game.ambience('night')
      game.room('hall')
    })
    // By then the wind has come in, which takes it a few seconds.
    at(6.9, (game) => game.play('knock'))
    at(7.05, look)
    at(7.5, (game) => game.say('hello'))
    at(9.5, look)
    at(9.6, (game) => game.volume('music', 0.5))
    at(10.2, look)
    await render()
    expect(audio.state().missing).toEqual([])

    const [before, during, lower] = looks
    const [here, gone] = [-40, -80]
    for (const group of ['music', 'ambience', 'effects'] as const) {
      for (const [tone, level] of Object.entries(before[group])) {
        if (tone === group) expect(level).toBeGreaterThan(here)
        else expect(level).toBeLessThan(gone)
      }
    }
    // The knock stands in the hall, and nothing has been said yet.
    expect(before.rooms.effects).toBeGreaterThan(gone)
    for (const level of Object.values(before.voice)) expect(level).toBeLessThan(gone)
    expect(during.voice.voice).toBeGreaterThan(here)
    expect(during.music.music - before.music.music).toBeCloseTo(-9, 0)
    expect(during.ambience.ambience - before.ambience.ambience).toBeCloseTo(-6, 0)
    // A volume of a half is heard as a quarter.
    expect(lower.music.music - during.music.music).toBeCloseTo(-12, 0)
  })
})
