// A bank played from a script, with no game and no browser. Whoever wrote the
// two hears nothing, so what is held here is that the sound is the one a game
// would make, and that what is said of it is what happened.

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { SINE } from '../../game/__tests__/music-support'
import { onset, rmsDb, toneDb } from '../../game/__tests__/support'
import { applyChange } from '../change'
import { makeThings } from '../game/make-things'
import { readied } from '../game/play-script'
import { inTime } from '../game/rehearse'
import { GAME_RATE, type Thing, type ThingKind } from '../game/thing'
import { inline } from '../jobs'
import { hear, loudnessOf } from '../piece/series'
import { reportText } from '../report'
import { STRICT } from './piece-support'
import {
  CHASE,
  type Cues,
  FILES,
  HIGH,
  LOW,
  pure,
  rehearsed,
  STEP,
  toned,
  VOICE,
  WIND,
} from './rehearse-support'
import { type OfAGame } from './report-claims'
import { readAssetsFromSource } from './support'
import { filed, libraryOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** All of a sound, as it is in memory. The runner takes ten seconds to compare as many numbers one by one. */
const bytesOf = ({ channels }: PlanarAudio): Buffer =>
  Buffer.concat(
    channels.map(({ buffer, byteOffset, byteLength }) =>
      Buffer.from(buffer, byteOffset, byteLength),
    ),
  )

/** How loud a sound is between two of its seconds, in LUFS. */
const loudnessIn = ({ channels, sampleRate }: PlanarAudio, from: number, to: number): number => {
  const cut = channels.map((channel) => channel.slice(from * sampleRate, to * sampleRate))
  return loudnessOf(hear({ channels: cut, sampleRate }).power)
}

const pieceOf = (parts: JsonObject): JsonObject => ({
  ...{ feel: STRICT, tempo: 240, form: 'a', loop: true, spaces: {}, parts },
  sections: {
    a: {
      bars: 1,
      play: Object.fromEntries(Object.keys(parts).map((name) => [name, 'x...............'])),
    },
  },
})

/** The bank of a harbour in which somebody walks, is spoken to, and is found out. */
const HARBOUR: JsonObject = {
  dials: { danger: 0 },
  sounds: { step: { sound: toned(STEP), level: -14, gap: 0.4, placed: true } },
  music: {
    village: {
      piece: pieceOf({ low: './low.wav', high: './high.wav' }),
      layers: { tune: { parts: ['high'], when: { danger: 0.5 } } },
    },
    chase: { piece: pieceOf({ chase: './chase.wav' }) },
  },
  ambience: { night: { beds: { wind: { sound: toned(WIND, { loop: true }), level: -40 } } } },
  rooms: { hall: { space: 'hall' } },
  lines: { welcome: { file: './welcome.wav' } },
}

const PLAYED: Cues = {
  seconds: 40,
  script: [
    { at: 0, music: 'village', ambience: 'night' },
    { at: 2, play: 'step', every: 0.25, until: 4, x: [-1, 1], distance: 2 },
    { at: 8, dial: { danger: 1 } },
    { at: 15, say: 'welcome' },
    { at: 20, music: 'chase' },
    { at: 26, room: 'hall' },
    { at: 28, play: 'step' },
    { at: 36, music: null },
  ],
}

describe('a rehearsal', () => {
  let first: Awaited<ReturnType<typeof rehearsed>>
  beforeAll(async () => {
    first = await rehearsed(HARBOUR, PLAYED, FILES)
  }, 60_000)

  const heard = (hz: number, from: number, to = from + 0.5): number =>
    toneDb(first.audio.channels[0], hz, from, to)

  it('is as long as the script is, in two channels at the rate of a game', () => {
    const { channels, sampleRate } = first.audio
    expect([sampleRate, ...channels.map(({ length }) => length / GAME_RATE)]).toEqual([
      GAME_RATE,
      40,
      40,
    ])
    expect(first.report).toMatchObject({ title: 'Harbour', whole: { seconds: 40, channels: 2 } })
  })

  it('says when the music changed and why then, and it is heard there', () => {
    // A game looks ten times a second, and what begins is put 50 ms ahead. Every bar is a phrase. A wish
    // counts after 0.8 s, then the phrase at hand is played to its end, and there are 1.2 s between two.
    const near = (sec: number) => expect.closeTo(sec, 1) as number
    expect(first.game.music).toEqual([
      { askedSec: 0, to: 'village', endedSec: null, beganSec: near(0.15), why: 'free' },
      { askedSec: 20, to: 'chase', endedSec: near(21.15), beganSec: near(22.35), why: 'phrase' },
      { askedSec: 36, to: null, endedSec: near(37.35), beganSec: null, why: 'phrase' },
    ])
    expect(heard(LOW, 19)).toBeGreaterThan(-30)
    expect(heard(LOW, 25)).toBeLessThan(-60)
    expect(heard(CHASE, 21)).toBeLessThan(-60)
    expect(heard(CHASE, 25)).toBeGreaterThan(-30)
    expect(heard(CHASE, 39.4)).toBeLessThan(heard(CHASE, 35) - 30)
  })

  it('says when a layer came and went, and it is heard in between', () => {
    // The dial passes the mark 0.7 s after it was turned, and the next phrase that is fixed then comes in with it.
    const { layers } = first.game
    expect(layers).toHaveLength(1)
    const [{ fromSec, toSec, ...its }] = layers
    expect(its).toEqual({ music: 'village', layer: 'tune', swellSec: 1.5 })
    expect(fromSec).toBeGreaterThan(8.7)
    expect(fromSec).toBeLessThan(10.8)
    expect(toSec).toBeCloseTo(21.15, 1)
    expect(heard(HIGH, fromSec - 0.6)).toBeLessThan(-70)
    expect(heard(HIGH, fromSec + 0.2)).toBeGreaterThan(-40)
  })

  it('says how loud the music was with each set of its layers, where nobody spoke', () => {
    const { passages, layers } = first.game
    const [{ fromSec }] = layers
    // The line is spoken from 15.1 to 17.1, and the wind and the steps are far softer than the music.
    const alone = [
      { music: 'village', layers: [], from: 4.5, to: 7.5 },
      { music: 'village', layers: ['tune'], from: fromSec + 2, to: 15 },
      { music: 'chase', layers: [], from: 24.5, to: 27.5 },
    ]
    expect(passages.map(({ music, layers: its, sectionSec }) => [music, its, sectionSec])).toEqual(
      alone.map(({ music, layers: its }) => [music, its, [1, 1]]),
    )
    // Nothing new comes once each section of the form was played.
    expect(passages.map(({ roundSec }) => roundSec)).toEqual([1, 1, 1])
    for (const [index, { from, to }] of alone.entries()) {
      const { loudness } = passages[index]
      expect(Math.abs((loudness ?? 0) - loudnessIn(first.audio, from, to))).toBeLessThan(0.2)
    }
    const [before, after] = passages.map(({ seconds }) => seconds)
    expect(before).toBeCloseTo(fromSec - 0.15, 0)
    expect(before + after).toBeCloseTo(21, 0)
  })

  it('says how many of each sound played, and how many were dropped and why', () => {
    // Every 0.25 s from 2 to 4 is 8 of them, and with 0.4 s between two each second one is too soon.
    expect(first.game.sounds).toEqual([
      { name: 'step', kind: 'sound', played: 5, dropped: { gap: 4 } },
      { name: 'welcome', kind: 'line', played: 1, dropped: {} },
    ])
    const steps = [2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75].map((at) => heard(STEP, at, at + 0.1))
    expect(steps.map((level) => level > -60)).toEqual([1, 0, 1, 0, 1, 0, 1, 0].map(Boolean))
  })

  it('says how far under a line the rest was while it was spoken', () => {
    const [line, ...others] = first.game.lines
    expect(others).toEqual([])
    expect(line).toMatchObject({ name: 'welcome', askedSec: 15 })
    expect(line.fromSec).toBeCloseTo(15.1, 1)
    expect(line.toSec - line.fromSec).toBeCloseTo(2, 1)
    // The voice is one tone, and so is each of the two parts of the music under it. The wind is far softer.
    const power = (hz: number) => 10 ** (heard(hz, 15.6, 16.6) / 10)
    const under = 10 * Math.log10(power(VOICE) / (power(LOW) + power(HIGH)))
    expect(Math.abs((line.underDb ?? 0) - under)).toBeLessThan(1)
    expect(Math.abs((line.under.music ?? 0) - under)).toBeLessThan(1)
    expect(line.under.ambience).toBeGreaterThan(under + 10)
    // Nothing else is heard then.
    expect(line.under).not.toHaveProperty('effects')
  })

  it('says how loud each group is and what the rooms give back', () => {
    const { groups } = first.game
    // A line is brought to -19 LUFS. Of the stretches of 400 ms in which its two seconds are heard, 17 lie in it,
    // and three at each end have a quarter, a half and three quarters of it.
    const line = -19 + 10 * Math.log10((17 + 3) / (17 + 6))
    expect(Math.abs((groups.voice ?? 0) - line)).toBeLessThan(0.2)
    for (const group of ['music', 'ambience', 'effects'] as const) {
      expect(groups[group]).toBeGreaterThan(-60)
    }
    // One step in the hall is all that is heard of it.
    expect(groups.rooms).toBeLessThan(groups.effects ?? 0)
    expect(heard(STEP, 28.2, 28.6)).toBeGreaterThan(heard(STEP, 3.65, 3.75) + 10)
  })

  it('is wrong where the rest is too near to a line, and the change it is told with puts that right', async () => {
    const [problem, ...others] = first.report.problems
    expect(others).toEqual([])
    expect(problem).toMatchObject({ code: 'covered_line', parts: ['welcome'] })
    const script: JsonObject[] = [
      { at: 0, music: 'village', ambience: 'night', dial: { danger: 1 } },
      { at: 4, say: 'welcome' },
    ]
    const right = { ...HARBOUR, ...problem.try }
    const { report, game } = await rehearsed(right, { script, seconds: 7 }, FILES)
    expect(report.problems).toEqual([])
    expect(game.layers).toEqual([expect.objectContaining({ layer: 'tune' })])
    expect(game.lines[0].underDb).toBeGreaterThanOrEqual(10)
    expect(game.lines[0].underDb).toBeLessThan(11)
  })

  it('is the same to the last bit when it is played again', async () => {
    const again = await rehearsed(HARBOUR, PLAYED, FILES)
    expect(Buffer.compare(bytesOf(again.audio), bytesOf(first.audio))).toBe(0)
    expect(again.report).toEqual(first.report)
  })
})

describe('a change of music', () => {
  it('is told with why it came when it did, or did not come', async () => {
    const bank = {
      music: {
        // One phrase of 30 seconds, and one of a second.
        long: {
          piece: {
            ...pieceOf({ low: './low.wav' }),
            sections: { a: { bars: 30, play: { low: 'x...............' } } },
          },
        },
        short: { piece: pieceOf({ high: './high.wav' }) },
        band: { player: 'band' },
      },
    }
    const script: JsonObject[] = [
      { at: 0, music: 'long' },
      { at: 3, music: 'short' },
      { at: 3.5, music: 'long' },
      { at: 3.6, music: 'long' },
      { at: 4, music: 'short' },
      { at: 30, music: 'band' },
      { at: 36.75, music: 'long' },
    ]
    const { audio, game } = await rehearsed(bank, { script, seconds: 38 }, FILES)
    const near = (sec: number) => expect.closeTo(sec, 1) as number
    expect(game.music).toEqual([
      { askedSec: 0, to: 'long', endedSec: null, beganSec: near(0.15), why: 'free' },
      { askedSec: 3, to: 'short', endedSec: null, beganSec: null, why: 'replaced' },
      { askedSec: 3.5, to: 'long', endedSec: null, beganSec: null, why: 'same' },
      // It counts after 0.8 s and waits for 22 s. There are 1.2 s between two.
      { askedSec: 4, to: 'short', endedSec: near(26.85), beganSec: near(28.05), why: 'cut' },
      { askedSec: 30, to: 'band', endedSec: near(31.05), beganSec: null, why: 'missing' },
      { askedSec: 36.75, to: 'long', endedSec: null, beganSec: near(36.85), why: 'free' },
    ])
    // It is not to be put right in the bank, and nobody has to look for it there.
    expect(game.missing).toEqual([
      'The music "band" cannot be played: the code of the game plays it, and a rehearsal has none of that.',
    ])
    const heard = (hz: number, from: number) => toneDb(audio.channels[0], hz, from, from + 0.5)
    expect(heard(LOW, 26)).toBeGreaterThan(-30)
    expect(heard(LOW, 30)).toBeLessThan(-60)
    expect(heard(HIGH, 30)).toBeGreaterThan(-30)
  })
})

describe('a change of music that is on its way', () => {
  // A bar is a phrase and a second long. The first begins at 0.15, so one ends at 3.15, at 4.15 and at 5.15.
  const bank = {
    music: {
      low: { piece: pieceOf({ low: './low.wav' }) },
      high: { piece: pieceOf({ high: './high.wav' }) },
    },
  }
  /** What is told of all that is asked for after the first. */
  const changes = async (seconds: number, ...asked: JsonObject[]) => {
    const script = [{ at: 0, music: 'low' }, ...asked]
    return (await rehearsed(bank, { script, seconds }, FILES)).game.music.slice(1)
  }
  const near = (sec: number) => expect.closeTo(sec, 1) as number

  it('when the rehearsal is over is told as far as it came', async () => {
    expect(await changes(5, { at: 4, music: null })).toEqual([
      { askedSec: 4, to: null, endedSec: null, beganSec: null, why: 'over' },
    ])
    expect(await changes(5, { at: 3, music: 'high' })).toEqual([
      { askedSec: 3, to: 'high', endedSec: near(4.15), beganSec: null, why: 'over' },
    ])
    // What is asked for at 3 waits for what begins at 4.35, and not for what ends at 3.15.
    expect(await changes(5, { at: 2, music: 'high' }, { at: 3, music: 'low' })).toEqual([
      { askedSec: 2, to: 'high', endedSec: near(3.15), beganSec: near(4.35), why: 'phrase' },
      { askedSec: 3, to: 'low', endedSec: null, beganSec: null, why: 'over' },
    ])
  })

  it('is worth a look where it never came, with how long the rehearsal has to be for it', async () => {
    const lookAt = async (seconds: number): Promise<string[]> => {
      const script = [
        { at: 0, music: 'low' },
        { at: 4, music: 'high' },
      ]
      const { report } = await rehearsed(bank, { script, seconds }, FILES)
      return report.remarks.flatMap(({ code, said }) => (code === 'as_made' ? [said] : []))
    }
    expect(await lookAt(5)).toEqual([
      'music.high: It was asked for at 4 s and never came, since the rehearsal was over first. With "seconds": 17 beside the script it is heard.',
    ])
    expect(await lookAt(17)).toEqual([])
  })

  it('is to be asked for earlier where no rehearsal is long enough for it', () => {
    expect(inTime(590)).toBe('With "seconds": 600 beside the script')
    expect(inTime(591)).toBe('Earlier in the script, which lasts 600 s at the most,')
    const stretch = { from: 580, to: 585 }
    expect(inTime(590, { seconds: 590, stretch })).toBe(
      'With "seconds": 600 and "stretch": [580, 600]',
    )
    expect(inTime(591, { seconds: 600, stretch })).toBe(
      'Earlier in the script, which lasts 600 s at the most,',
    )
  })

  it('is waited for by what is asked for then', async () => {
    const [none, high] = await changes(6, { at: 2, music: null }, { at: 3, music: 'high' })
    expect(none).toMatchObject({ to: null, endedSec: near(3.15), why: 'phrase' })
    // After the rest of 1.2 s between two, when the game next looks.
    expect(high).toMatchObject({ to: 'high', endedSec: near(3.15), why: 'phrase' })
    expect(high.beganSec).toBeGreaterThan(4.34)
    expect(high.beganSec).toBeLessThan(4.46)
  })
})

describe('music that goes round', () => {
  it('is told with how long all of it lasts, each section as often and as fast as it is played', async () => {
    const { sections, ...its } = pieceOf({ low: './low.wav' })
    // A bar at 240 BPM lasts for a second, and one at 120 for two.
    const slow = { like: 'a', tempo: 120 }
    const music = {
      low: { piece: { ...its, sections: { ...(sections as JsonObject), b: slow }, form: 'a*3 b' } },
      // All of it was heard once the first of the two is over.
      high: { piece: { ...pieceOf({ high: './high.wav' }), form: 'a a' } },
    }
    const script = [
      { at: 0, music: 'low' },
      { at: 3, music: 'high' },
    ]
    const { game } = await rehearsed({ music }, { script, seconds: 8 }, FILES)
    expect(game.passages.map((its) => [its.music, its.sectionSec, its.roundSec])).toEqual([
      ['low', [1, 2], 5],
      ['high', [1, 1], 1],
    ])
  })

  it('is told of with what is to be put right in the bank, once, and not as a remark', async () => {
    const music = { low: { piece: pieceOf({ low: './low.wav' }) } }
    const cues = { script: [{ at: 0, music: 'low' }], seconds: 2 }
    const { game, report } = await rehearsed({ music, mix: { music: -10 } }, cues, FILES)
    expect(game.toMend?.map(({ said }) => said.split(/[:.] /).slice(0, 2))).toEqual([
      ['music.low', 'Nothing new comes in it after 1 s'],
      [
        'mix',
        'Nobody speaks in this game, and the music is 10 dB under the rest as if somebody did',
      ],
    ])
    expect(report.remarks.filter(({ said }) => /nothing new|nobody speaks/i.test(said))).toEqual([])
  })
})

describe('a change with a time of its own', () => {
  // A bar is a phrase and a second long, and four of them are one.
  const long = {
    ...pieceOf({ low: './low.wav' }),
    sections: {
      a: {
        bars: 4,
        play: { low: 'x...............x...............x...............x...............' },
      },
    },
  }
  const bank = {
    music: { low: { piece: long }, high: { piece: pieceOf({ high: './high.wav' }) } },
  }
  const near = (sec: number) => expect.closeTo(sec, 2) as number
  const played = (seconds: number, ...asked: JsonObject[]) =>
    rehearsed(bank, { script: [{ at: 0, music: 'low' }, ...asked], seconds }, FILES)

  it('is told with when what played began to go, and is nothing to put right', async () => {
    const { audio, game, report } = await played(
      9,
      { at: 2.5, music: 'high', over: 1 },
      { at: 6.25, music: null, over: 0 },
    )
    expect(game.music.slice(1)).toEqual([
      { askedSec: 2.5, to: 'high', endedSec: 2.5, beganSec: 3.5, why: 'given' },
      { askedSec: 6.25, to: null, endedSec: 6.25, beganSec: null, why: 'given' },
    ])
    const heard = (hz: number, from: number) => toneDb(audio.channels[0], hz, from, from + 0.2)
    expect(heard(LOW, 3.2)).toBeLessThan(heard(LOW, 2.2) - 6)
    expect(heard(LOW, 3.6)).toBeLessThan(-80)
    expect(heard(HIGH, 3.2)).toBeLessThan(-80)
    expect(heard(HIGH, 3.6)).toBeGreaterThan(-30)
    expect(rmsDb(audio.channels[0], 6.27, 9)).toBeLessThan(-80)
    expect(report.problems.map(({ code }) => code)).not.toContain('cut_music')
    expect(reportText(report)).toContain('it was given a time of its own')
  })

  it('is one with a time of its own also where the same is said again without, in the same moment', async () => {
    const again = { at: 2.5, music: 'high' }
    const { game } = await played(5, { at: 2.5, music: 'high', over: 1 }, again)
    expect(game.music.slice(1)).toEqual([
      { askedSec: 2.5, to: 'high', endedSec: 2.5, beganSec: 3.5, why: 'given' },
    ])
  })

  it('of the ambience is there before the next turn of the engine', async () => {
    const night = { beds: { wind: { sound: toned(WIND, { loop: true }) } } }
    // The engine looks at what is wished for at 2.5 s and at 2.6 s.
    const script = [{ at: 2.53, ambience: 'night', over: 0 }]
    const { audio } = await rehearsed({ ambience: { night } }, { script, seconds: 4 }, FILES)
    const heard = (from: number, to: number) => toneDb(audio.channels[0], WIND, from, to)
    expect(heard(2.55, 2.59)).toBeGreaterThan(heard(3, 3.5) - 1)
  })

  it('that comes sooner than the one that was fixed already is told as it came', async () => {
    // The phrase ends at 4.15, and the next one would begin at 5.35. That is told from 3.3 on.
    const { game } = await played(8, { at: 2.5, music: 'high' }, { at: 4, music: 'high', over: 0 })
    expect(game.music.slice(1)).toEqual([
      { askedSec: 2.5, to: 'high', endedSec: 4, beganSec: near(4.05), why: 'given' },
    ])
    // Counted in tenths of a second.
    expect(game.passages.map(({ music, seconds }) => [music, seconds])).toEqual([
      ['low', 3.8],
      ['high', 4],
    ])
  })
})

describe('how loud the music was', () => {
  it('is told of where no sting lies over it, and where there is enough of it to tell', async () => {
    const bank = {
      music: {
        village: { piece: pieceOf({ low: './low.wav' }) },
        chase: { piece: pieceOf({ chase: './chase.wav' }) },
      },
      stings: { won: { sound: toned(CHASE, { seconds: 2 }), level: 6 } },
    }
    const script: JsonObject[] = [
      { at: 0, music: 'village' },
      { at: 4, sting: 'won' },
      { at: 10, music: 'chase' },
    ]
    const { game, audio } = await rehearsed(bank, { script, seconds: 13.3 }, FILES)
    const [village, chase, ...others] = game.passages
    expect(others).toEqual([])
    const [quiet, over] = [loudnessIn(audio, 2.2, 3.9), loudnessIn(audio, 4.1, 5.9)]
    expect(Math.abs(over - quiet)).toBeGreaterThan(2)
    expect(Math.abs((village.loudness ?? 0) - quiet)).toBeLessThan(0.2)
    expect(chase).toMatchObject({ music: 'chase', loudness: null })
    expect(chase.seconds).toBeLessThan(1.5)
  })
})

describe('two layers of which one goes where the other comes', () => {
  const layers = {
    calm: { parts: ['low'], when: { danger: [0, 0.5] } },
    chase: { parts: ['high'], when: { danger: 0.5 } },
  }
  // A phrase of 0.97 s, so that no change comes at a whole tenth of a second.
  const piece = { ...pieceOf({ low: './low.wav', high: './high.wav' }), tempo: 247 }
  const bank = { dials: { danger: 0 }, music: { village: { piece, layers } } }
  const script: JsonObject[] = [
    { at: 0, music: 'village' },
    { at: 3, dial: { danger: 1 } },
    { at: 8, dial: { danger: 0 } },
  ]

  it('are told of as two sets, with nothing in between where neither is in', async () => {
    const { game } = await rehearsed(bank, { script, seconds: 13 }, FILES)
    expect(game.passages.map(({ layers: its }) => its)).toEqual([['calm'], ['chase']])
    const whole = game.passages.reduce((sum, { seconds }) => sum + seconds, 0)
    expect(Math.abs(whole - (13 - (game.music[0].beganSec ?? 0)))).toBeLessThan(0.11)
  })

  it('are worth a look where one was let go too late to leave, with how long that takes', async () => {
    const lookAt = async (seconds: number, cues = script): Promise<string[]> => {
      const { report } = await rehearsed(bank, { script: cues, seconds }, FILES)
      return report.remarks.flatMap(({ code, said }) => (code === 'as_made' ? [said] : []))
    }
    expect(await lookAt(8.5)).toEqual([
      'music.village.layers.chase: The dial "danger" let it go at 8 s, and it was still in when the rehearsal was over. With "seconds": 24 beside the script it is heard to leave.',
    ])
    expect(await lookAt(24)).toEqual([])
    // With the danger still there at the end it is meant to be in.
    expect(await lookAt(8.5, script.slice(0, 2))).toEqual([])
  })
})

describe('a layer that no dial brings in', () => {
  it('is told of as one that never came, where its music played', async () => {
    const layers = { ground: { parts: ['low'] }, tune: { parts: ['high'], when: { danger: 0.5 } } }
    const music = { piece: pieceOf({ low: './low.wav', high: './high.wav' }), layers }
    const bank = { dials: { danger: 0 }, music: { village: music, chase: music } }
    const script = [
      { at: 0, music: 'village' },
      { at: 1.5, music: 'chase' },
    ]
    const { game } = await rehearsed(bank, { script, seconds: 2 }, FILES)
    expect(game.layers).toEqual([
      { music: 'village', layer: 'ground', fromSec: expect.closeTo(0.15, 1) as number, toSec: 2 },
    ])
    expect(game.neverIn).toEqual(['music.village.layers.tune'])
  })

  it('is told of so too where it was to come with a phrase that never came', async () => {
    const layers = { tune: { parts: ['high'], when: { danger: 0.5 } } }
    const village = { piece: pieceOf({ low: './low.wav', high: './high.wav' }), layers }
    const bank = { dials: { danger: 0 }, music: { village } }
    const script: JsonObject[] = [
      { at: 0, music: 'village' },
      { at: 1, dial: { danger: 1 } },
    ]
    const toTheEnd = await rehearsed(bank, { script, seconds: 5 }, FILES)
    expect(toTheEnd.game.layers).toEqual([
      expect.objectContaining({ layer: 'tune', fromSec: expect.closeTo(3.15, 1), toSec: 5 }),
    ])
    // Here the music is over by then. Who comes in at the next phrase is told before that is known.
    const over = [...script, { at: 2, music: null }]
    const { game } = await rehearsed(bank, { script: over, seconds: 5 }, FILES)
    expect([game.layers, game.neverIn]).toEqual([[], ['music.village.layers.tune']])
  })
})

describe('how long a layer takes to come in', () => {
  it('is told of one that comes later than its music, where that is played from files', async () => {
    const { params = {} } = SINE
    const piece = {
      ...{ feel: STRICT, tempo: 240, form: 'a', loop: true, spaces: {} },
      parts: { low: { sound: 'fm-bass', params }, high: { sound: 'fm-bass', params } },
      sections: { a: { bars: 1, play: { low: 'C3:4', high: 'C5:4' } } },
    }
    const layers = {
      ground: { parts: ['low'], swell: 3 },
      tune: { parts: ['high'], when: { danger: 0.5 }, swell: 3 },
    }
    const script: JsonObject[] = [
      { at: 0, music: 'village' },
      { at: 1, dial: { danger: 1 } },
    ]
    const [files, notes] = await Promise.all(
      [false, true].map(async (live) => {
        const bank = { dials: { danger: 0 }, music: { village: { piece, layers, live } } }
        const { game } = await rehearsed(bank, { script, seconds: 5 })
        return game.layers.map(({ layer, swellSec }) => [layer, swellSec])
      }),
    )
    expect(files).toEqual([
      ['ground', undefined],
      ['tune', 3],
    ])
    expect(notes).toEqual([
      ['ground', undefined],
      ['tune', undefined],
    ])
  })
})

describe('music that is played live', () => {
  it('has the same notes at the same times as the files of it', async () => {
    const { params = {} } = SINE
    const piece = {
      ...{ feel: STRICT, tempo: 120, form: 'a', loop: true, spaces: {} },
      parts: { tune: { sound: 'fm-bass', params } },
      sections: { a: { bars: 1, play: { tune: 'C5:1 E5:1 G5:2' } } },
    }
    const script: JsonObject[] = [{ at: 0, music: 'village' }]
    const played = await Promise.all(
      [false, true].map((live) =>
        rehearsed({ music: { village: { piece, live } } }, { script, seconds: 5 }),
      ),
    )
    expect(played[1].game.music).toEqual(played[0].game.music)
    const from = played[0].game.music[0].beganSec ?? 0
    const notes = [
      { note: 72, at: 2 },
      { note: 76, at: 2.5 },
      { note: 79, at: 3 },
    ]
    for (const { note, at } of notes) {
      const hz = 440 * 2 ** ((note - 69) / 12)
      const levels = played.map(({ audio: { channels } }) =>
        toneDb(channels[0], hz, from + at + 0.05, from + at + 0.45),
      )
      expect(Math.abs(levels[0] - levels[1])).toBeLessThan(0.2)
      for (const { audio } of played) {
        const before = toneDb(audio.channels[0], hz, from + at - 0.2, from + at - 0.02)
        expect(before).toBeLessThan(levels[0] - 30)
      }
    }
  })
})

describe('what is asked for in a rehearsal', () => {
  it('is made, and nothing else of the bank is', async () => {
    const asked: string[] = []
    const { openFile } = FILES
    const host = {
      ...FILES,
      openFile: (place: string) => {
        asked.push(place)
        return openFile(place)
      },
    }
    const bank = {
      sounds: {
        ...{ low: { sound: './low.wav' }, high: { sound: './high.wav' } },
        owl: { sound: './welcome.wav' },
      },
      ambience: {
        night: {
          beds: { chase: { sound: './chase.wav' } },
          now_and_then: { owl: { every: [1, 2] } },
        },
        day: { now_and_then: { high: { every: [1, 2] } } },
      },
    }
    const script: JsonObject[] = [
      { at: 0, play: 'low' },
      { at: 0.5, ambience: 'day' },
    ]
    const { game, report } = await rehearsed(bank, { script, seconds: 4 }, host)
    expect([...new Set(asked)].sort()).toEqual(['./high.wav', './low.wav'])
    expect(game.sounds.map(({ name }) => name)).toEqual(['low', 'high'])
    expect(game.unasked).toEqual(['sounds.owl', 'ambience.night'])
    // The owl of a night that nobody asked for is not missed.
    expect([game.missing, report.problems]).toEqual([[], []])
  })

  it('is told with when it was heard, where an ambience calls it by itself', async () => {
    const bank = {
      sounds: { step: { sound: toned(LOW) }, owl: { sound: toned(2400) } },
      ambience: { day: { now_and_then: { owl: { every: [1, 2] } } } },
    }
    const script: JsonObject[] = [{ at: 0, play: 'step', ambience: 'day' }]
    const { audio, game } = await rehearsed(bank, { script, seconds: 7 })
    const [step, owl] = game.sounds
    // When a step comes is in the script.
    expect(step).toEqual({ name: 'step', kind: 'sound', played: 1, dropped: {} })
    expect(owl.played).toBeGreaterThanOrEqual(3)
    expect(owl.atSec).toHaveLength(owl.played)
    for (const at of owl.atSec ?? []) {
      const [before, then] = [at - 0.12, at].map((from) =>
        toneDb(audio.channels[0], 2400, from, from + 0.1),
      )
      expect(then).toBeGreaterThan(before + 20)
    }
  })

  it('is its own sound, also where its name is like that of a variation of another', async () => {
    const bank = {
      sounds: { tone: { sound: toned(LOW), variations: 2 }, tone_2: { sound: toned(2400) } },
    }
    const script: JsonObject[] = [
      { at: 0, play: 'tone_2' },
      // One is never heard twice in a row, so these are both of them.
      { at: 1, play: 'tone', every: 0.5, until: 2 },
    ]
    const { audio } = await rehearsed(bank, { script, seconds: 2 })
    const over = (from: number): number =>
      toneDb(audio.channels[0], 2400, from, from + 0.1) -
      toneDb(audio.channels[0], LOW, from, from + 0.1)
    expect(over(0)).toBeGreaterThan(20)
    for (const from of [1, 1.5]) expect(over(from)).toBeLessThan(-20)
  })

  it('and cannot be made is said with its place in the bank', async () => {
    const host = { ...FILES, openFile: () => Promise.reject(new Error('The disk is gone.')) }
    const bank = { sounds: { low: { sound: './low.wav' } } }
    const played = rehearsed(bank, { script: [{ at: 0, play: 'low' }], seconds: 1 }, host)
    await expect(played).rejects.toThrow('sounds.low could not be made: The disk is gone.')
  })

  it('and was recorded by somebody else is said with what its licence asks for', async () => {
    const door = filed('doors/Old door.wav', pure(400, 0.3, 0.1))
    const library = { ...libraryOf({ '/mine': [door] }), credit: () => 'Doors by Ada, CC BY 4.0' }
    const bank = { sounds: { door: { sound: door.found.id } } }
    const script: JsonObject[] = [{ at: 0, play: 'door' }]
    const { report } = await rehearsed(bank, { script, seconds: 1 }, { library })
    expect(report.credits).toEqual(['Doors by Ada, CC BY 4.0'])
  })
})

// All other problems and remarks have their rows in report-claims.ts.
describe('what is only said of a rehearsal', () => {
  type Played = Cues & { readonly bank: JsonObject }
  /** A rehearsal in which it is so, and what is another in it once that was put right. */
  type Row = readonly [its: Played, right: Partial<Played>]

  const step = { step: { sound: toned(STEP) } }
  const hello = (file: string): JsonObject => ({ sounds: step, lines: { hello: { file } } })
  const names = ['ada', 'bea', 'cleo', 'dora', 'elsa', 'fay', 'gus']
  const lines = Object.fromEntries(names.map((name) => [name, { file: './welcome.wav' }]))
  /** Music of one phrase of so many seconds, and music that it can go over to. */
  const music = (bars: number): JsonObject => {
    const sections = { a: { bars, play: { low: 'x...............' } } }
    return {
      village: { piece: { ...pieceOf({ low: './low.wav' }), sections } },
      chase: { piece: pieceOf({ chase: './chase.wav' }) },
    }
  }
  /** Music that goes round two sections, with one part in the calm and another in the danger. */
  const watch = (calm: JsonObject, danger: JsonObject): JsonObject => {
    const piece = { ...pieceOf({ low: './low.wav', high: './high.wav' }), form: 'calm danger' }
    const sections = { calm: { bars: 4, play: calm }, danger: { bars: 4, play: danger } }
    const layers = {
      still: { parts: ['low'], when: { danger: [0, 0.5] } },
      alarm: { parts: ['high'], when: { danger: 0.5 } },
    }
    return { dials: { danger: 0 }, music: { village: { piece: { ...piece, sections }, layers } } }
  }
  const [low, high] = [{ low: 'x...............' }, { high: 'x...............' }]
  const drill = (more: JsonObject): JsonObject => ({
    sounds: { drill: { sound: toned(600, more), held: true } },
  })
  const village = { at: 0, music: 'village' }

  const ROWS: Readonly<Record<OfAGame, Row>> = {
    missing: [
      {
        ...{ bank: hello('./hello.wav'), seconds: 4 },
        script: [
          { at: 0, say: 'hello' },
          { at: 3, play: 'step' },
        ],
      },
      { bank: hello('./welcome.wav') },
    ],
    // No more than six wait for their turn.
    never_heard: [
      { bank: { lines }, script: names.map((say) => ({ at: 0, say })), seconds: 3 },
      { script: names.slice(1).map((say) => ({ at: 0, say })) },
    ],
    covered_line: [
      { bank: { music: music(1), lines }, script: [village, { at: 1, say: 'ada' }], seconds: 4 },
      { bank: { music: music(1), lines, mix: { music: -12 } } },
    ],
    // Each is brought to its own peak by the bank, and the end leaves none over -1 dBTP.
    held_down: [
      {
        bank: { sounds: { boom: { sound: toned(200), level: 12 } } },
        ...{ script: [{ at: 0.5, play: 'boom' }], seconds: 2 },
      },
      { bank: { sounds: { boom: { sound: toned(200), level: 3 } } } },
    ],
    // What is asked for after 3 s waits for 22 s.
    cut_music: [
      { bank: { music: music(30) }, script: [village, { at: 3, music: 'chase' }], seconds: 28 },
      { bank: { music: music(2) } },
    ],
    // A section for the calm and one for the danger go round whatever the dial says.
    gap_in_music: [
      {
        ...{ bank: watch(low, high), seconds: 20 },
        script: [village, { at: 1, dial: { danger: 1 } }],
      },
      { bank: watch({ ...low, ...high }, { ...low, ...high }) },
    ],
    as_made: [
      { bank: drill({}), script: [{ at: 0, hold: 'drill', until: 1 }], seconds: 2 },
      { bank: drill({ loop: true }) },
    ],
  }

  it.each(Object.entries(ROWS))('is %s, and is not once that was put right', async (code, row) => {
    const [its, right] = row
    const saidOf = async ({
      bank,
      ...cues
    }: Played): Promise<Record<'wrong' | 'more', string[]>> => {
      const { problems, remarks } = (await rehearsed(bank, cues, FILES)).report
      return { wrong: problems.map((each) => each.code), more: remarks.map((each) => each.code) }
    }
    const [before, after] = [await saidOf(its), await saidOf({ ...its, ...right })]
    if (code === 'as_made') {
      expect(before.more).toContain(code)
      expect(after.more).not.toContain(code)
    }
    expect(before.wrong).toEqual(code === 'as_made' ? [] : [code])
    expect(after.wrong).toEqual([])
  })

  it('is a break that a dial leaves, and no hole that its script never turned to, which is numbered', async () => {
    const holed = watch(low, { ...low, ...high })
    const toldOf = async (bank: JsonObject, ...cues: JsonObject[]) => {
      const { problems, remarks, game } = (
        await rehearsed(bank, { script: [village, ...cues], seconds: 20 }, FILES)
      ).report
      const holes = (all: readonly { readonly said: string }[] = []): string[] =>
        all.map(({ said }) => said).filter((said) => /with "danger" at /i.test(said))
      return [problems, game?.toMend, remarks].map(holes)
    }
    const hole = 'with "danger" at 1 its section "calm" is silent, for 4 of every 8 s'
    expect(await toldOf(holed)).toEqual([[], [`music.village: W${hole.slice(1)}.`], []])
    expect(await toldOf(holed, { at: 1, dial: { danger: 1 } })).toEqual([
      [expect.stringContaining(`the music "village" has a hole: ${hole}, from `)],
      ...[[], []],
    ])
    // The horn of the danger rests in the calm, where a tone of its layer plays on, 8 dB softer.
    const piece = {
      parts: { high: { sound: './high.wav', level: -8 }, horn: './chase.wav' },
      sections: { danger: { play: { horn: 'x...............' } } },
    }
    const layers = { alarm: { parts: ['high', 'horn'] } }
    const both = watch({ ...low, ...high }, { ...low, ...high })
    const broken = applyChange(both, { music: { village: { piece, layers } } }) as JsonObject
    const look =
      'music.village: With "danger" at 1 its section "calm" is 9 dB softer than "danger", for 4 of every 8 s: only "alarm" is heard there. That is fine as a break. Else write notes for "horn" in "calm".'
    for (const cues of [[], [{ at: 1, dial: { danger: 1 } }]]) {
      expect(await toldOf(broken, ...cues)).toEqual([[], [], [look]])
    }
  })
})

describe('the end of a game', () => {
  const boom = (level: number): JsonObject => ({ sound: toned(200), level })

  it('says how far it held the peaks down, when, and what was loud then', async () => {
    const script: JsonObject[] = [
      { at: 0, hold: 'hum', until: 6 },
      { at: 1, play: 'boom' },
      // One that is a second behind a stronger one is told with it, and not by itself.
      { at: 2, play: 'thud' },
      { at: 4, play: 'thud' },
    ]
    const bank = (over: number): JsonObject => ({
      sounds: {
        ...{ boom: boom(over), thud: boom(over - 3) },
        hum: { ...boom(-50), sound: toned(90, { loop: true }), held: true },
      },
    })
    // What is far under the ceiling comes out as high as it is.
    const free = await rehearsed(bank(-9), { script, seconds: 6 })
    expect(free.game.heldDown).toEqual({ ceiling: -1, seconds: 0, moments: [] })
    const over = Number(free.report.whole.peak) + 9 + 10 + 1

    const { game, report } = await rehearsed(bank(10), { script, seconds: 6 })
    expect(report.whole.peak).toBeCloseTo(-1, 1)
    const { moments = [], seconds } = game.heldDown ?? {}
    expect(moments).toEqual([
      { sec: 1, db: expect.closeTo(over, 0), loud: [{ group: 'effects', names: ['boom', 'hum'] }] },
      {
        sec: 4,
        db: expect.closeTo(over - 3, 0),
        loud: [{ group: 'effects', names: ['thud', 'hum'] }],
      },
    ])
    // Three of a tenth of a second each, and no two of them in one.
    expect(seconds).toBeGreaterThanOrEqual(0.3)
    expect(seconds).toBeLessThanOrEqual(0.6)

    const lower = await rehearsed({ ...bank(10), mix: { ceiling: -3 } }, { script, seconds: 6 })
    expect(lower.report.whole.peak).toBeCloseTo(-3, 1)
    expect(lower.game.heldDown?.ceiling).toBe(-3)
    expect(lower.game.heldDown?.moments[0].db).toBeCloseTo(over + 2, 0)
    expect(reportText(lower.report)).toContain('none comes out over -3 dBTP')
  })

  it('names the ambience that a sound came with by itself, and the music with its layers', async () => {
    const loud = async (bank: JsonObject, cue: JsonObject) => {
      const { game } = await rehearsed(bank, { script: [{ at: 0, ...cue }], seconds: 3 }, FILES)
      return game.heldDown?.moments[0]?.loud
    }
    const quay = { beds: {}, now_and_then: { gull: { every: [0.5, 0.5] } } }
    const bank = { sounds: { gull: boom(8) }, ambience: { quay } }
    expect(await loud(bank, { ambience: 'quay' })).toEqual([
      { group: 'ambience', names: ['gull', 'quay'] },
    ])
    const piece = pieceOf({ low: './low.wav', high: './high.wav' })
    const village = { piece, level: 16, layers: { bright: { parts: ['high'] } } }
    expect(await loud({ music: { village } }, { music: 'village' })).toEqual([
      { group: 'music', names: expect.arrayContaining(['village', 'bright of village']) },
    ])
  })
})

describe('what is held', () => {
  it('is heard for as long as the script holds it, where it is by then', async () => {
    const bank = {
      sounds: { motor: { sound: toned(600, { loop: true }), held: true, placed: true } },
    }
    const script: JsonObject[] = [{ at: 1, hold: 'motor', until: 4, x: [-1, 1] }]
    const { audio, game } = await rehearsed(bank, { script, seconds: 6 })
    const [left, right] = audio.channels
    expect(onset(left, 0)).toBeCloseTo(1, 1)
    const side = (from: number) => rmsDb(left, from, from + 0.3) - rmsDb(right, from, from + 0.3)
    expect(side(1.2)).toBeGreaterThan(3)
    expect(side(3.6)).toBeLessThan(-3)
    expect(rmsDb(left, 5.5, 6)).toBeLessThan(-80)
    expect(game.sounds).toEqual([{ name: 'motor', kind: 'sound', played: 1, dropped: {} }])
  })

  it('stands on the side where it is, and nothing is said of that', async () => {
    const bank = {
      sounds: { motor: { sound: toned(600, { loop: true }), held: true, placed: true } },
    }
    const script: JsonObject[] = [{ at: 0, hold: 'motor', until: 2, x: -5 }]
    const { report } = await rehearsed(bank, { script, seconds: 2 })
    expect(report.whole.lean).toBeLessThan(-6)
    expect(report.problems).toEqual([])
  })

  it('and does not go round is told of', async () => {
    const bank = { sounds: { drill: { sound: toned(600), held: true } } }
    const script: JsonObject[] = [{ at: 0, hold: 'drill', until: 1 }]
    const { report } = await rehearsed(bank, { script, seconds: 2 })
    const said = report.remarks.map((remark) => remark.said)
    expect(said).toEqual([
      expect.stringMatching(/^sounds\.drill: It is held and does not go round/),
    ])
  })
})

describe('a game that is muted or stands still', () => {
  it('is silent for as long, and what is asked for then is told as not heard', async () => {
    const bank = { sounds: { step: { sound: toned(STEP) } } }
    const script: JsonObject[] = [
      // At each half of a second, and so twice in each of the two silences.
      { at: 0, play: 'step', every: 0.5, until: 5 },
      { at: 0.8, mute: true },
      { at: 1.8, mute: false },
      { at: 2.8, pause: true },
      { at: 3.8, resume: true },
    ]
    const { audio, game } = await rehearsed(bank, { script, seconds: 5 })
    expect(game.sounds).toEqual([
      { name: 'step', kind: 'sound', played: 6, dropped: { silent: 4 } },
    ])
    const levels = [0, 1, 2, 3, 4].map((from) =>
      toneDb(audio.channels[0], STEP, from + 0.5, from + 0.6),
    )
    expect(levels.map((level) => level > -60)).toEqual([true, false, true, false, true])
  })
})

describe('a game that makes ready', () => {
  afterEach(() => vi.useRealTimers())

  it('is waited for again for as long as it gives up before all of it is there', async () => {
    vi.useFakeTimers()
    const waits = [5000, 5000, 20]
    const prepare = vi.fn(() => new Promise<void>((done) => setTimeout(done, waits.shift())))
    const isReady = vi.fn()
    void readied(prepare).then(isReady)
    await vi.advanceTimersByTimeAsync(10_010)
    expect(prepare).toHaveBeenCalledTimes(3)
    expect(isReady).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(20)
    expect(isReady).toHaveBeenCalledOnce()
  })
})

describe('a game whose things are being made', () => {
  it('says which piece of music it is at, which takes longer than all the rest', async () => {
    const thing = (path: string, kind: ThingKind): Thing => ({
      ...{ path, kind, names: [], goesOn: false, content: null, uses: [] },
      make: () => Promise.resolve({ sounds: [], baked: () => ({}), said: [] }),
    })
    const things = [
      ...[thing('music.calm', 'music'), thing('sounds.step', 'sound')],
      ...[thing('ambience.sea.beds.wind', 'bed'), thing('music.storm', 'music')],
    ]
    const told: string[] = []
    const onProgress = (_: number, said: string): number => told.push(said)
    await makeThings(things, { workers: inline, onProgress }, () => undefined)
    expect(told).toEqual([
      ...['0 of 4 things made', '1 of 4 things made', '2 of 4 things made, now music.calm'],
      ...['3 of 4 things made, now music.storm', '4 of 4 things made'],
    ])
  })
})
