// Who made the loudest moments of a rehearsal, and where in its round a thing
// stood that goes round. Each file here has a stroke at one place of it, so what
// the report says of that place is held against when the stroke is heard.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { type GameBank } from '../../game/types'
import { type RoundReport } from '../report/game'
import { playScript } from '../game/play-script'
import { roundsIn } from '../game/rounds'
import { readScript } from '../game/script'
import { GAME_RATE } from '../game/thing'
import { standsAt } from '../report/game-words'
import { withFiles } from './game-support'
import { FILES, HIGH, LOW, pure, rehearsed, STEP, toned } from './rehearse-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const [SEA_SEC, SEA_AT] = [1.7, 0.9]
const [MILL_SEC, MILL_AT] = [1.1, 0.3]

/** A tone nobody hears for so many seconds, with a stroke of a twentieth of a second in it. */
function struck(seconds: number, at: number): PlanarAudio {
  const { channels, sampleRate } = pure(LOW, seconds, 0.004)
  const [quiet] = channels
  const [stroke] = pure(HIGH, 0.05, 0.5).channels
  stroke.forEach((sample, i) => (quiet[Math.round(at * sampleRate) + i] += sample))
  return { channels, sampleRate }
}

const STRUCK = withFiles({
  './sea.wav': struck(SEA_SEC, SEA_AT),
  './mill.wav': struck(MILL_SEC, MILL_AT),
})

/** When the strokes in a sound begin, in seconds. */
function strokesIn({ channels: [left], sampleRate }: PlanarAudio): number[] {
  const times: number[] = []
  let last = -Infinity
  left.forEach((sample, i) => {
    if (Math.abs(sample) < 0.02) return
    if (i - last > 0.02 * sampleRate) times.push(i / sampleRate)
    last = i
  })
  return times
}

/** How far from a place in its file what goes round is at a time, in seconds. */
const offBy = (round: RoundReport, sec: number, place: number): number =>
  Math.abs(standsAt(round, sec) - place)

describe('what goes round in a rehearsal', () => {
  const quay = { beds: { sea: { sound: './sea.wav' } } }

  it('is told with when its file is at its start, for a bed from the turn on that it begins with', async () => {
    const script: JsonObject[] = [
      { at: 0.35, ambience: 'quay' },
      { at: 6, ambience: null },
    ]
    const { audio, game } = await rehearsed({ ambience: { quay } }, { script, seconds: 7 }, STRUCK)
    const { rounds = [] } = game
    expect(rounds).toEqual([
      { name: 'sea', ambience: 'quay', fromSec: 0.4, toSec: 6, roundSec: SEA_SEC, startSec: 0.4 },
    ])
    const strokes = strokesIn(audio)
    expect(strokes.length).toBeGreaterThanOrEqual(3)
    for (const sec of strokes) expect(offBy(rounds[0], sec, SEA_AT), String(sec)).toBeLessThan(0.02)
  })

  it('goes on where its ambience comes back before it is gone, and begins anew after that', async () => {
    const script: JsonObject[] = [
      { at: 0, ambience: 'quay' },
      { at: 3, ambience: null },
      { at: 6, ambience: 'quay' },
      { at: 8, ambience: null },
      { at: 19, ambience: 'quay' },
    ]
    const { audio, game } = await rehearsed({ ambience: { quay } }, { script, seconds: 24 }, STRUCK)
    const { rounds = [] } = game
    expect(rounds).toMatchObject([
      { fromSec: 0.1, toSec: 8, startSec: 0.1 },
      { fromSec: 19, toSec: 24, startSec: 19 },
    ])
    const strokes = strokesIn(audio)
    expect(strokes.filter((sec) => sec > 6 && sec < 8)).not.toEqual([])
    expect(strokes.filter((sec) => sec > 19)).not.toEqual([])
    for (const sec of strokes) {
      expect(offBy(rounds[sec < 19 ? 0 : 1], sec, SEA_AT), String(sec)).toBeLessThan(0.02)
    }
  })

  it('begins anew where a change at once left nothing of it, also of one from before the last', async () => {
    const mill = { beds: { wheel: { sound: './mill.wav' } } }
    const script: JsonObject[] = [
      { at: 0, ambience: 'quay' },
      { at: 3, ambience: 'mill' },
      { at: 4, ambience: null, over: 0 },
      // With a time of its own it begins with the call, and not with the next turn of the engine.
      { at: 5.03, ambience: 'quay', over: 0 },
    ]
    const bank = { ambience: { quay, mill } }
    const { audio, game } = await rehearsed(bank, { script, seconds: 12 }, STRUCK)
    const { rounds = [] } = game
    expect(rounds).toMatchObject([
      { ambience: 'quay', fromSec: 0.1, toSec: 3 },
      { ambience: 'mill', fromSec: 3, toSec: 4 },
      { ambience: 'quay', fromSec: 5.03, toSec: 12, startSec: 5.03 },
    ])
    const strokes = strokesIn(audio).filter((sec) => sec > 6)
    expect(strokes.length).toBeGreaterThanOrEqual(3)
    for (const sec of strokes) expect(offBy(rounds[2], sec, SEA_AT), String(sec)).toBeLessThan(0.02)
  })

  it('is each thing that is held by itself, which begins somewhere in its file', async () => {
    const script: JsonObject[] = [
      { at: 1.23, hold: 'mill', until: 7 },
      { at: 2, hold: 'mill', id: 'the other', until: 5 },
    ]
    const bank = { sounds: { mill: { sound: './mill.wav', held: true } } }
    const { audio, game } = await rehearsed(bank, { script, seconds: 8 }, STRUCK)
    const { rounds = [] } = game
    expect(rounds.map(({ fromSec, toSec, roundSec }) => [fromSec, toSec, roundSec])).toEqual([
      [expect.closeTo(1.23, 1), expect.closeTo(7, 1), MILL_SEC],
      [expect.closeTo(2, 1), expect.closeTo(5, 1), MILL_SEC],
    ])
    expect(rounds.map((each) => 'ambience' in each)).toEqual([false, false])
    const [one, other] = rounds
    expect(offBy(one, other.startSec, 0)).toBeGreaterThan(0.1)
    const strokes = strokesIn(audio)
    const of = (round: RoundReport) => strokes.filter((sec) => offBy(round, sec, MILL_AT) < 0.02)
    expect(of(one).length).toBeGreaterThanOrEqual(4)
    expect(of(other).length).toBeGreaterThanOrEqual(2)
    expect(strokes).toHaveLength(of(one).length + of(other).length)
  })

  it('is that variation of a held sound that came, each as long as its own file', async () => {
    const lengths = [1.1, 1.7, 0.9]
    const files = lengths.map((seconds, n) => {
      const frames = Math.round(seconds * GAME_RATE)
      return { url: `mill ${n}`, start: 0, frames, sampleRate: GAME_RATE }
    })
    const bank: GameBank = { format: 1, sounds: { mill: { held: true, files } } }
    const cues = [1, 6, 11, 16].map((at) => ({ at, hold: 'mill', until: at + 4 }))
    const { value: script } = readScript({ script: cues, seconds: 21 }, bank)
    if (!script) throw new Error('the script cannot be read')
    const { audio, events } = await playScript({
      ...{ bank, script, names: { sounds: ['mill'] } },
      files: new Map(files.map(({ url }, n) => [url, struck(lengths[n], MILL_AT)])),
    })
    const rounds = roundsIn({ told: events, calls: script.calls, made: bank, seconds: 21 })
    expect(rounds.map(({ variation = 0 }) => lengths[variation - 1])).toEqual(
      rounds.map(({ roundSec }) => roundSec),
    )
    expect(new Set(rounds.map(({ variation }) => variation)).size).toBe(3)
    const strokes = strokesIn(audio)
    for (const round of rounds) {
      const its = strokes.filter((sec) => sec > round.fromSec && sec < round.toSec)
      expect(its.length).toBeGreaterThanOrEqual(2)
      for (const sec of its) expect(offBy(round, sec, MILL_AT), String(sec)).toBeLessThan(0.02)
    }
  })
})

describe('the loudest moments of a rehearsal', () => {
  const bank: JsonObject = {
    dials: { storm: 0 },
    sounds: { step: { sound: toned(STEP), level: 4 } },
    ambience: {
      night: {
        beds: {
          low: { sound: './low.wav', level: -20 },
          high: { sound: './high.wav', level: -6, dial: 'storm' },
        },
      },
    },
  }
  const script: JsonObject[] = [
    { at: 0, ambience: 'night' },
    { at: 5, dial: { storm: 1 } },
    { at: 11, play: 'step' },
  ]

  it('are told with who made each, and of the beds with those that are turned up then', async () => {
    const { game, report } = await rehearsed(bank, { script, seconds: 13 }, FILES)
    const [first, ...others] = game.loudest ?? []
    expect(first.lufs).toBeCloseTo(Number(report.whole.momentary), 0)
    expect(first.loud).toEqual([{ group: 'effects', names: ['step'] }])
    // The four tenths of a second that it fills best.
    expect(first.sec).toBeGreaterThanOrEqual(10.7)
    expect(first.sec).toBeLessThanOrEqual(11)
    expect(others).toHaveLength(2)
    for (const { sec, lufs, loud } of others) {
      expect(sec).toBeGreaterThan(5)
      expect(lufs).toBeLessThan(first.lufs)
      expect(loud).toEqual([{ group: 'ambience', names: ['high of night'] }])
    }

    const early = await rehearsed(bank, { script, seconds: 13, stretch: [2, 4.5] }, FILES)
    const { loudest = [] } = early.game
    expect(loudest).not.toEqual([])
    for (const { sec, loud } of loudest) {
      expect(sec).toBeGreaterThanOrEqual(2)
      expect(sec).toBeLessThan(4.5)
      expect(loud).toEqual([{ group: 'ambience', names: ['low of night'] }])
    }
  })
})
