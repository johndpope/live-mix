// What a bake ships, as a game plays it: with the engine of `src/game`, the
// bank as it lies in the folder and the files beside it, and nothing else. Each
// thing in the banks here is a tone of its own, so that it can be told from all
// others in what is heard.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { describeStockWasmDevice } from '../../dsp'
import { setAssetReader } from '../../dsp/assets'
import { type GameBank } from '../../game'
import { gameOf, type Rehearsed, tone, toneDb } from '../../game/__tests__/support'
import { SINE } from '../../game/__tests__/music-support'
import { NODE_DEVICES } from '../../index'
import { renderPiece } from '../piece/render'
import { bakeGameAudio } from '../tools/bake-game-audio'
import { callTool } from '../tools/tool'
import { heldGames, loaderOf, UNPACKED, withFiles } from './game-support'
import { pieceOf, STRICT } from './piece-support'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

/** What a game runs at. */
const RATE = 48_000

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A file that holds a tone. */
const pure = (hz: number, seconds: number, gain: number): PlanarAudio => ({
  channels: [tone(hz, seconds, gain)],
  sampleRate: RATE,
})

/** A recipe of a tone that is over after half a second, or that goes round. */
const toned = (pitch: number, more: JsonObject = {}): JsonObject => ({
  ...{ title: 'Tone', seconds: 0.5, layers: { tone: { kind: 'tone', pitch } } },
  ...more,
})

/** Bakes a bank called Harbour, and has a game play what lies in its folder then. */
async function shipped(
  seconds: number,
  bank: JsonObject,
  files: Parameters<typeof withFiles>[0] = {},
): Promise<Rehearsed> {
  const held = heldGames(UNPACKED)
  const host = hostOf({ games: held.games, ...withFiles(files) })
  const { text, failed } = await callTool(bakeGameAudio, { bank }, host)
  if (failed) throw new Error(text)
  const written = JSON.parse(String(held.files.get('harbour/bank.json'))) as GameBank
  return gameOf(seconds, written, {
    base: 'harbour/',
    load: loaderOf(held.files),
    // As the answer of a bake says it.
    device: (id) => describeStockWasmDevice(id) ?? NODE_DEVICES.find((each) => each.id === id),
  })
}

describe('a baked bank in a game', () => {
  it('has all that is asked for in it, and what was not asked for is not heard', async () => {
    const { at, render, audio } = await shipped(
      16,
      {
        ...{ title: 'Harbour', dials: { danger: 0 } },
        sounds: {
          door: { sound: toned(1500), level: -20 },
          gate: { sound: toned(1800), level: -20 },
          motor: { sound: toned(2200, { loop: true }), level: -20, held: true },
        },
        music: {
          village: {
            piece: {
              ...{ feel: STRICT, tempo: 120, form: 'a', loop: true, spaces: {} },
              parts: { low: './low.wav', high: './high.wav' },
              sections: {
                a: { bars: 1, play: { low: 'x...............', high: 'x...............' } },
              },
            },
            layers: { high: { parts: ['high'], when: { danger: 0.5 } } },
          },
        },
        stings: { won: { sound: toned(3100), level: -20 } },
        ambience: { night: { beds: { wind: { sound: toned(5200, { loop: true }), level: -20 } } } },
        lines: { welcome: { file: './welcome.wav' } },
      },
      {
        // Each fills its bar, which is two seconds.
        ...{ './low.wav': pure(300, 2, 0.3), './high.wav': pure(700, 2, 0.3) },
        './welcome.wav': pure(440, 2, 0.2),
      },
    )
    at(0, (game) => {
      game.music('village')
      game.ambience('night')
    })
    at(3, (game) => game.play('door'))
    at(4, (game) => game.play('gate'))
    for (const time of [5, 5.5, 6]) at(time, (game) => game.hold('motor', 'boat'))
    at(6.5, (game) => game.letGo('motor', 'boat'))
    at(7, (game) => game.dial('danger', 1))
    at(11, (game) => game.say('welcome'))
    at(14, (game) => game.sting('won'))
    const [heard] = await render()
    expect(audio.state()).toMatchObject({ missing: [], dropped: {} })

    const [LOW, HIGH, WIND, VOICE] = [300, 700, 5200, 440]
    const level = (hz: number, from: number, to = from + 0.5) => toneDb(heard, hz, from, to)
    // Each where it was asked for, and nowhere else.
    const times = Array.from({ length: 31 }, (_, half) => half / 2)
    const heardAt = (hz: number) => times.filter((time) => level(hz, time) > -50)
    expect(heardAt(1500)).toEqual([3])
    expect(heardAt(1800)).toEqual([4])
    expect(heardAt(2200).slice(0, 3)).toEqual([5, 5.5, 6])
    expect(heardAt(3100)).toEqual([14])
    expect(heardAt(VOICE)).toEqual([11, 11.5, 12, 12.5, 13])
    expect([heardAt(LOW), heardAt(WIND)]).toEqual([times, times])
    // The layer comes in where a phrase begins, once the dial is there.
    expect(heardAt(HIGH)[0] % 2).toBe(0)
    expect(heardAt(HIGH)).toEqual(times.slice(times.indexOf(heardAt(HIGH)[0])))
    // What is under a line steps back for it.
    expect(level(LOW, 12) - level(LOW, 9)).toBeCloseTo(-9, 0)
    expect(level(WIND, 12) - level(WIND, 9)).toBeCloseTo(-6, 0)
  })

  it('has its music as loud as the piece is, with the same notes at the same times when it is live', async () => {
    const { params } = SINE
    const piece = {
      ...{ feel: STRICT, tempo: 120, form: 'a b', loop: true, spaces: {} },
      parts: {
        low: { sound: 'fm-bass', params },
        tune: { sound: 'fm-bass', params, level: -4 },
      },
      sections: {
        a: { bars: 1, play: { low: 'C3:4', tune: 'C5:1 E5:1 G5:2' } },
        b: { bars: 1, play: { low: 'F3:4', tune: 'r:1 A5:3' } },
      },
    } as JsonObject
    const played: Float32Array[] = []
    for (const live of [false, true]) {
      const music = { village: { piece, live } }
      const { at, render } = await shipped(6, { title: 'Harbour', music })
      at(0, (game) => game.music('village'))
      played.push((await render())[0])
    }
    const { audio } = await renderPiece(await pieceOf(piece), { sampleRate: RATE, sliceMs: 0 })

    // When each note is struck and how long it is held, from when the music has come
    // in. The piece goes round after four seconds.
    const notes = [
      { note: 53, at: 2, seconds: 2 },
      { note: 81, at: 2.5, seconds: 1.5 },
      { note: 48, at: 4, seconds: 1.9 },
      { note: 72, at: 4, seconds: 0.5 },
      { note: 76, at: 4.5, seconds: 0.5 },
      { note: 79, at: 5, seconds: 0.9 },
    ]
    for (const { note, at, seconds } of notes) {
      const hz = 440 * 2 ** ((note - 69) / 12)
      const levelOf = (samples: Float32Array, from: number) =>
        toneDb(samples, hz, from + 0.05, from + seconds)
      const written = levelOf(audio.channels[0], at % 4)
      for (const samples of played) {
        // It begins at the engine's first look, which is after a twentieth of a second.
        const from = at + 0.05
        const level = levelOf(samples, from)
        expect(Math.abs(level - written)).toBeLessThan(0.1)
        // Half of a note is in a stretch that has its middle where the note begins.
        const half = (time: number) => toneDb(samples, hz, time - 0.02, time + 0.02) - level
        expect(half(from - 0.01)).toBeLessThan(-6)
        expect(half(from + 0.01)).toBeGreaterThan(-6)
      }
    }
  })
})
