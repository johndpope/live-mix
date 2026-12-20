// A stretch of a rehearsal. Whoever cuts one out of a long script goes by what
// is heard in it, so it has to be the same seconds of the whole, down to the
// place in a held sound and in the music. And it is there to be waited for less
// long, so nothing is made that is over by then.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { readStretch } from '../game/stretch'
import { GAME_RATE } from '../game/thing'
import { reportText } from '../report'
import { STRICT } from './piece-support'
import { withFiles } from './game-support'
import { type Cues, FILES, pure, rehearsed, type Rehearsed, toned } from './rehearse-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** Two bars a second long, one of them low and the other high: which of them sounds tells the place in it. */
const tune = (low: string, high: string): JsonObject => ({
  ...{ feel: STRICT, tempo: 240, form: 'a b', loop: true, spaces: {} },
  parts: { low, high },
  sections: {
    a: { bars: 1, play: { low: 'x...............' } },
    b: { bars: 1, play: { high: 'x...............' } },
  },
})

const HELD = { held: true, placed: true }
const round = (pitch: number): JsonObject =>
  // A tone that wavers is another one at each place of its loop.
  toned(pitch, {
    loop: true,
    seconds: 3,
    layers: { a: { kind: 'tone', pitch: [pitch, pitch * 1.5] } },
  })

const BANK: JsonObject = {
  dials: { danger: 0 },
  sounds: {
    step: { sound: toned(1500), level: -14, placed: true },
    clap: { sound: toned(900), level: -14 },
    fire: { sound: round(400), level: -20, ...HELD },
    mill: { sound: round(130), level: -20, ...HELD },
    drip: { sound: toned(2600), level: -20 },
  },
  music: {
    village: { piece: tune('./low.wav', './high.wav') },
    chase: { piece: tune('./chase.wav', './high.wav') },
  },
  ambience: {
    day: { beds: { wind: { sound: round(3100), level: -40 } } },
    night: {
      beds: { wind: { sound: round(5200), level: -40 } },
      now_and_then: { drip: { every: [0.7, 1.9] } },
    },
  },
  rooms: { hall: { space: 'hall' } },
  stings: { found: { sound: toned(660) } },
  lines: { welcome: { file: './welcome.wav' } },
}

const SCRIPT: JsonObject[] = [
  { at: 0, music: 'village', ambience: 'day' },
  { at: 1, hold: 'mill', until: 9 },
  { at: 2, play: 'clap', every: 0.7, until: 12 },
  { at: 3, hold: 'fire', x: [-1, 1], distance: [1, 6] },
  { at: 5, say: 'welcome' },
  { at: 7, sting: 'found' },
  { at: 10, music: 'chase', ambience: 'night' },
  { at: 14, play: 'step', every: 0.4, until: 60, x: [-1, 1], distance: 2, strength: [0.4, 1] },
  { at: 30, room: 'hall' },
  { at: 62, play: 'clap' },
]
const [FROM, TO] = [54.3, 58]

const cut = ({ channels }: PlanarAudio, from: number, to: number): Float32Array[] => {
  const [first, end] = [from, to].map((sec) => Math.round(sec * GAME_RATE))
  return channels.map((channel) => channel.subarray(first, end))
}
const power = (channels: readonly Float32Array[]): number =>
  channels.reduce((sum, each) => sum + each.reduce((all, sample) => all + sample ** 2, 0), 0)

/** How far a stretch lies from the same seconds of the whole, in dB under them, but for its two ends: it is let in and out there. */
function apart(whole: Rehearsed, stretch: Rehearsed, from: number, to: number): number {
  const its = cut(stretch.audio, 0.01, to - from - 0.01)
  const same = cut(whole.audio, from + 0.01, to - 0.01)
  const rest = its.map((channel, side) => channel.map((sample, i) => sample - same[side][i]))
  expect(power(same)).toBeGreaterThan(1)
  return 10 * Math.log10(power(rest) / power(same))
}

describe('a stretch of a script', () => {
  let whole: Rehearsed
  let stretch: Rehearsed
  beforeAll(async () => {
    whole = await rehearsed(BANK, { script: SCRIPT, seconds: 64 }, FILES)
    stretch = await rehearsed(BANK, { script: SCRIPT, seconds: 64, stretch: [FROM, TO] }, FILES)
  }, 240_000)

  it('is the same seconds of the whole, with what lasts from before in its place', () => {
    expect(stretch.audio.channels.map(({ length }) => length / GAME_RATE)).toEqual([3.7, 3.7])
    expect(apart(whole, stretch, FROM, TO)).toBeLessThan(-80)
  })

  it('has nothing made that is over by then, and reads the line, which may have waited', () => {
    expect(whole.made).toHaveLength(11)
    expect(stretch.made).toEqual([
      ...['ambience.night.beds.wind', 'lines.welcome', 'music.chase'],
      ...['sounds.drip', 'sounds.fire', 'sounds.step'],
    ])
  })

  it('tells what is heard in it, by the seconds of the script', () => {
    const { game, report } = stretch
    expect(game.stretch).toEqual([FROM, TO])
    expect(game.music).toEqual([whole.game.music.find(({ to }) => to === 'chase')])
    const heard = (name: string) => game.sounds.find((each) => each.name === name)?.played
    // Of the steps 9 come in it, and one more has not died away as it begins. The fire burns since 3 s.
    expect(heard('step')).toBeGreaterThanOrEqual(9)
    expect(heard('step')).toBeLessThanOrEqual(10)
    expect(heard('fire')).toBe(1)
    expect(['mill', 'clap', 'found', 'welcome'].map(heard)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ])
    expect([game.unasked, game.neverIn, game.missing]).toEqual([[], [], []])
    expect(game.passages).toMatchObject([{ music: 'chase', seconds: 3.7 }])
    // What goes round is where it is in the whole.
    expect(game.rounds?.map(({ name }) => name)).toEqual(['fire', 'wind'])
    expect(game.rounds).toEqual(
      whole.game.rounds?.filter(({ toSec }) => toSec > FROM).map((its) => ({ ...its, toSec: TO })),
    )
    for (const group of ['music', 'ambience', 'effects'] as const) {
      expect(game.groups[group], group).not.toBeNull()
    }
    expect(game.groups.voice).toBeNull()
    expect(reportText(report)).toContain(
      `heard is the script from ${FROM} to ${TO} s, and the file begins at ${FROM}.`,
    )
    expect(whole.game).not.toHaveProperty('stretch')
  })

  it('has what a big room still gives back of a sound that is over by then', async () => {
    const bank: JsonObject = {
      sounds: { horn: { sound: toned(500, { seconds: 2 }), placed: true } },
      rooms: { dome: { space: { decaySec: 12 } } },
    }
    const its: Cues = {
      script: [
        { at: 0, room: 'dome' },
        { at: 7, play: 'horn' },
      ],
      seconds: 17,
    }
    // The horn is over six and a half seconds before, and that is about half of what the room rings.
    const [whole, stretch] = [
      await rehearsed(bank, its),
      await rehearsed(bank, { ...its, stretch: [15.5, 17] }),
    ]
    expect(apart(whole, stretch, 15.5, 17)).toBeLessThan(-80)
  }, 240_000)
})

describe('what goes on for longer than most, or was counted long before a stretch', () => {
  const several = { sound: toned(2600, { vary: 1 }), variations: 5, level: -14 }
  const MORE: JsonObject = {
    sounds: {
      drip: several,
      train: { sound: toned(330, { seconds: 50 }), level: -20 },
      gull: { sound: './gull.wav', level: -20 },
      knock: { sound: toned(1900), level: -14 },
    },
    ambience: {
      day: {
        beds: { wind: { sound: round(3100), level: -40 } },
        now_and_then: { drip: { every: [0.7, 1.9] }, gull: { every: [6, 7] } },
      },
      night: { now_and_then: { drip: { every: [0.4, 0.9] } } },
    },
    lines: { first: { file: './first.wav' }, second: { file: './second.wav' } },
  }
  const LONG = withFiles({
    './gull.wav': pure(610, 47, 0.2),
    ...{ './first.wav': pure(1000, 20, 0.2), './second.wav': pure(1100, 20, 0.2) },
  })
  const cues: Cues = {
    script: [
      { at: 0, ambience: 'day' },
      { at: 1, play: 'train' },
      { at: 3, play: 'drip', every: 1, until: 6 },
      { at: 4, play: 'knock' },
      { at: 8, ambience: 'night' },
      ...[10, 10.5].map((at, n) => ({ at, say: ['first', 'second'][n] })),
    ],
    seconds: 53,
  }

  it('is in it as in the whole', async () => {
    const whole = await rehearsed(MORE, cues, LONG)
    const stretch = await rehearsed(MORE, { ...cues, stretch: [47, 50] }, LONG)
    // The second line was asked for at 10.5 s and waited for the first. A gull of the day began before 8.
    expect(stretch.game.lines).toMatchObject([{ name: 'second', askedSec: 10.5 }])
    const { sounds } = stretch.game
    expect(sounds.map(({ name }) => name)).toEqual(['drip', 'train', 'gull', 'second'])
    // Which of the drips comes goes by how many came by day, and of those the script played.
    expect(apart(whole, stretch, 47, 50)).toBeLessThan(-80)
    // What is over is not made: a bed of the day, and a knock.
    const over = ['ambience.day.beds.wind', 'sounds.knock']
    expect(whole.made.filter((path) => !stretch.made.includes(path))).toEqual(over)
  }, 240_000)
})

describe('an ambience that is left in a long time', () => {
  it('is in a stretch for as long as it is heard', async () => {
    const bank = { ambience: { day: { beds: { wind: { sound: round(3100), level: -14 } } } } }
    const script: JsonObject[] = [
      { at: 0, ambience: 'day' },
      { at: 5, ambience: null, over: 30 },
    ]
    const whole = await rehearsed(bank, { script, seconds: 48 }, FILES)
    const stretch = await rehearsed(bank, { script, seconds: 48, stretch: [43, 46] }, FILES)
    expect(apart(whole, stretch, 43, 46)).toBeLessThan(-80)
  })
})

describe('what comes about once a stretch is over', () => {
  const layers = {
    calm: { parts: ['low'], when: { danger: [0, 0.5] } },
    hunt: { parts: ['high'], when: { danger: 0.5 } },
  }
  // Each of the two has a stroke in both sections, so no dial leaves a hole in them.
  const play = { low: 'x...............', high: 'x...............' }
  const sections = { a: { bars: 1, play }, b: { bars: 1, play } }
  const bank: JsonObject = {
    dials: { danger: 0 },
    music: {
      village: { piece: { ...tune('./low.wav', './high.wav'), sections }, layers },
      chase: { piece: tune('./chase.wav', './high.wav') },
    },
  }
  /** What is worth a look of it. */
  const lookAt = async (cues: Cues): Promise<string[]> =>
    (await rehearsed(bank, cues, FILES)).report.remarks.flatMap(({ code, said }) =>
      code === 'as_made' ? [said] : [],
    )

  it('is music that it was too short for, told with the stretch that has it', async () => {
    const script: JsonObject[] = [
      { at: 0, music: 'village' },
      { at: 4, music: 'chase' },
    ]
    const never =
      'music.chase: It was asked for at 4 s and never came, since the stretch was over first.'
    expect(await lookAt({ script, seconds: 30, stretch: [3, 5] })).toEqual([
      `${never} With "stretch": [3, 17] it is heard.`,
    ])
    // The script itself is over by then.
    expect(await lookAt({ script, seconds: 5, stretch: [3, 5] })).toEqual([
      `${never} With "seconds": 17 and "stretch": [3, 17] it is heard.`,
    ])
    expect(await lookAt({ script, seconds: 30, stretch: [3, 17] })).toEqual([])
  })

  it('is a layer that was still in, told with the stretch that has it leave', async () => {
    const script: JsonObject[] = [
      { at: 0, music: 'village' },
      { at: 3, dial: { danger: 1 } },
      { at: 8, dial: { danger: 0 } },
    ]
    expect(await lookAt({ script, seconds: 30, stretch: [7, 8.5] })).toEqual([
      'music.village.layers.hunt: The dial "danger" let it go at 8 s, and it was still in when the stretch was over. With "stretch": [7, 24] it is heard to leave.',
    ])
    expect(await lookAt({ script, seconds: 30, stretch: [7, 24] })).toEqual([])
  })
})

describe('which stretch is asked for', () => {
  it('is said by where it begins and ends, or only by where it begins', () => {
    expect(readStretch([14, 18], 64)).toEqual({ value: { from: 14, to: 18 }, issues: [] })
    for (const from of [[14], 14]) {
      expect(readStretch(from, 64)).toEqual({ value: { from: 14, to: 64 }, issues: [] })
    }
    for (const all of [undefined, [0], [0, 64]]) {
      expect(readStretch(all, 64)).toEqual({ value: undefined, issues: [] })
    }
  })

  it('ends where the script does, and is told what is wrong with it', () => {
    const message = 'ends at 90, and the rehearsal is over at 64, so it ends there'
    expect(readStretch([60, 90], 64)).toEqual({
      value: { from: 60, to: 64 },
      issues: [{ kind: 'mended', path: 'stretch', message }],
    })
    const wrong = (asked: unknown) => {
      const { value, issues } = readStretch(asked, 64)
      expect(value).toBeUndefined()
      return issues.map(({ kind, path, message: said }) => `${kind} ${path} ${said}`)
    }
    expect(wrong([64])).toEqual([
      'wrong stretch begins at 64, and the rehearsal is over at 64: [0] has all of it heard',
    ])
    expect(wrong([18, 14])).toEqual([
      'wrong stretch goes from 18 to 14: the first is where it begins',
    ])
    expect(wrong([14, 'soon'])[0]).toMatch(/^wrong stretch\[1\] is "soon", where a time in seconds/)
    expect(wrong([1, 2, 3])[0]).toMatch(/^wrong stretch holds 3 numbers/)
  })
})
