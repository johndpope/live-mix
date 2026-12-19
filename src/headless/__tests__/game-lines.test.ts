// The spoken lines of a rehearsal: how far under each of them the rest was, what
// covered it, and what became of one that was asked for and not heard.
// A player who does not understand a line has missed a part of the game, and
// whoever wrote the bank hears none of it.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { onset } from '../../game/__tests__/support'
import { GAME_RATE } from '../game/thing'
import { withFiles } from './game-support'
import { CHASE, FILES, LOW, pure, rehearsed, STEP, toned, VOICE, WIND } from './rehearse-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

describe('a line', () => {
  it('has under it what the rooms give back, and not what they give back of itself', async () => {
    const bank = {
      sounds: { step: { sound: toned(STEP), placed: true } },
      rooms: { hall: { space: 'hall' } },
      lines: { welcome: { file: './welcome.wav' } },
    }
    const script: JsonObject[] = [
      { at: 0, room: 'hall' },
      { at: 1, say: 'welcome', x: 0.5, distance: 3 },
      { at: 5, play: 'step', distance: 3 },
      // The step is over by then, and the hall still rings.
      { at: 5.1, say: 'welcome' },
    ]
    const { game } = await rehearsed(bank, { script, seconds: 8 }, FILES)
    expect(game.lines.map(({ under }) => Object.keys(under))).toEqual([[], ['effects']])
  })

  it('has nothing under it where that is too soft for anybody to hear', async () => {
    const wind = { sound: toned(WIND, { loop: true }), level: -60 }
    const bank = {
      ...{ mix: { ambience: -24 }, ambience: { night: { beds: { wind } } } },
      lines: { welcome: { file: './welcome.wav' } },
    }
    const script: JsonObject[] = [
      { at: 0, ambience: 'night' },
      { at: 1, say: 'welcome' },
    ]
    const { game } = await rehearsed(bank, { script, seconds: 4 }, FILES)
    expect(game.lines).toEqual([expect.objectContaining({ underDb: null, under: {} })])
  })

  it('is told with when it was asked for, and not with an asking that came to nothing', async () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
    const lines = Object.fromEntries(names.map((name) => [name, { file: './word.wav' }]))
    const script: JsonObject[] = [
      // Six wait at most, so there is no place for the last of them.
      ...names.map((say) => ({ at: 1, say })),
      // It waits already, and is not asked for twice.
      { at: 2, say: 'f' },
      { at: 7, say: 'g' },
      // What is hushed waits no longer.
      ...[
        { at: 8, say: 'a' },
        { at: 8, say: 'b' },
        { at: 8.3, hush: true },
      ],
      { at: 10, say: 'b' },
    ]
    const host = withFiles({ './word.wav': pure(VOICE, 0.3, 0.1) })
    const { game } = await rehearsed({ lines }, { script, seconds: 12 }, host)
    expect(game.lines.map(({ name, askedSec }) => `${name} at ${askedSec}`)).toEqual([
      ...['a at 1', 'b at 1', 'c at 1', 'd at 1', 'e at 1', 'f at 1'],
      ...['g at 7', 'a at 8', 'b at 10'],
    ])
  })

  it('is told with the effects and the stings that were heard while it was spoken', async () => {
    const host = withFiles({
      './welcome.wav': pure(VOICE, 2, 0.2),
      './bell.wav': pure(LOW, 3, 0.1),
      './horn.wav': pure(CHASE, 2, 0.1),
    })
    const bank = {
      sounds: {
        ...{ step: { sound: toned(STEP) }, bell: { sound: './bell.wav' } },
        motor: { sound: toned(600, { loop: true }), held: true },
      },
      stings: { won: { sound: './horn.wav' }, lost: { sound: './horn.wav' } },
      lines: { welcome: { file: './welcome.wav' } },
    }
    const script: JsonObject[] = [
      // The motor runs on into the line, and the bell and the horn still sound. The steps are over, or still to come.
      { at: 0, hold: 'motor', until: 3 },
      { at: 0.5, play: 'step', sting: 'won' },
      { at: 1, play: 'bell' },
      { at: 2, say: 'welcome' },
      { at: 5, play: 'step', sting: 'lost' },
      { at: 8, say: 'welcome' },
    ]
    const { game } = await rehearsed(bank, { script, seconds: 11 }, host)
    expect(game.lines.map(({ effects }) => effects)).toEqual([['bell', 'motor'], []])
    expect(game.lines.map(({ stings }) => stings)).toEqual([['won'], []])
  })

  it('that waited too long for its turn is dropped as a line, also where a sound has its name', async () => {
    const host = withFiles({
      './long.wav': pure(VOICE, 32, 0.1),
      './bell.wav': pure(LOW, 0.2, 0.1),
    })
    const bank = {
      sounds: { bell: { sound: './bell.wav' } },
      lines: { long: { file: './long.wav' }, bell: { file: './bell.wav' } },
    }
    const script: JsonObject[] = [
      { at: 0, say: 'long', play: 'bell' },
      { at: 1, say: 'bell' },
    ]
    const { game } = await rehearsed(bank, { script, seconds: 32 }, host)
    expect(game.sounds).toEqual([
      { name: 'bell', kind: 'sound', played: 1, dropped: {} },
      { name: 'long', kind: 'line', played: 1, dropped: {} },
      { name: 'bell', kind: 'line', played: 0, dropped: { late: 1 } },
    ])
  })
})

describe('what is silent', () => {
  it('is wrong where a game asks for it, and nothing is said to be under it', async () => {
    const nothing = { channels: [new Float32Array(GAME_RATE)], sampleRate: GAME_RATE }
    const host = withFiles({ './low.wav': pure(LOW, 1, 0.3), './nothing.wav': nothing })
    const bank = {
      sounds: { low: { sound: './low.wav' }, door: { sound: './nothing.wav' } },
      lines: { hello: { file: './nothing.wav' } },
    }
    const script: JsonObject[] = [{ at: 0, play: 'low', say: 'hello' }]
    const { game, report } = await rehearsed(bank, { script, seconds: 2 }, host)
    expect(report.problems.map(({ code, parts }) => [code, parts])).toEqual([
      ['silent', ['lines.hello']],
    ])
    // It is said once, and not among what is worth a look as well.
    expect(report.remarks.map(({ said }) => said).join()).not.toContain('lines.hello')
    expect(game.lines).toEqual([])
    expect(game.sounds).toContainEqual({ name: 'hello', kind: 'line', played: 1, dropped: {} })
  })
})

describe('a line that nobody has recorded yet', () => {
  it('is missing, and the rest is played', async () => {
    const bank = {
      ...{ sounds: { low: { sound: './low.wav' } } },
      lines: { hello: { file: './hello.wav' } },
    }
    const script: JsonObject[] = [{ at: 0.5, say: 'hello', play: 'low' }]
    const { game, report, audio } = await rehearsed(bank, { script, seconds: 4 }, FILES)
    expect(game.missing).toEqual([
      'The line "hello" could not be had: its file ./hello.wav could not be read (There is no file "./hello.wav").',
    ])
    expect(game.sounds).toContainEqual({
      ...{ name: 'hello', kind: 'line', played: 0, dropped: { missing: 1 } },
    })
    expect(report.problems.map(({ code }) => code)).toContain('missing')
    expect(onset(audio.channels[0], 0)).toBeCloseTo(0.5, 1)
  })
})
