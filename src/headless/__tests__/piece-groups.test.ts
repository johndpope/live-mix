// Parts that go through the same effects as one sound. What those make of how
// loud the group is has to be taken back, so that what is heard of them is
// what they make of its sound. All that its parts do, they do as before.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { measure } from '../../analysis'
import { ParamLane } from '../../core/automation/ParamLane'
import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { peakOf } from '../../dsp/patch-render'
import { applyChange } from '../change'
import { inline, type Workers } from '../jobs'
import { waysOf } from '../piece/groups'
import { HeldRenders } from '../piece/held'
import { mixOf, type SoundingPart } from '../piece/mix'
import { prepare } from '../piece/prepare'
import { type RenderedPiece, renderPiece, type RenderPieceOptions } from '../piece/render'
import { dbOf, hear } from '../piece/series'
import { hiss, pieceOf, recording, STRICT, take, tone } from './piece-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** Half of the usual rate does: what a group comes to has nothing to do with it. */
const RATE = 24_000

/** Something that is struck and dies away over half a second. */
const struck = (id: string, at: (sec: number) => number, back: number) => {
  const dying = (sec: number): number => at(sec) * Math.exp(-back * sec) * (1 - 2 * sec)
  const takes = () => Promise.resolve([take(0.5, dying)])
  return recording(id, { seconds: 0.5, takes }, { role: 'percussion' })
}
const SOUNDS = [
  struck('thud', tone(60, 0.6), 9),
  struck('burst', hiss(0.5), 10),
  struck('nothing', () => 0, 10),
  recording(
    'hiss',
    { seconds: 6, loop: 'bed', takes: () => Promise.resolve([take(6, hiss(0.2))]) },
    { role: 'texture' },
  ),
]

/** Two drums in a group, and a wind that is in none. Two bars of 120 are four seconds. */
const BAND: JsonObject = {
  feel: STRICT,
  parts: {
    kick: { sound: 'thud', group: 'drums' },
    snare: { sound: 'burst', group: 'drums' },
    wind: 'hiss',
  },
  groups: { drums: {} },
  sections: {
    A: {
      bars: 2,
      play: { kick: 'x...x...x...x...', snare: '..x...x...x...x.', wind: { hold: true } },
    },
  },
}
const DRUMS = ['kick', 'snare']
/** Both of them play one thing: they come to 6 dB more than one, and not to the 3 dB of two that do not. */
const ALIKE = {
  parts: { snare: { sound: 'thud' } },
  sections: { A: { play: { snare: 'x...x...x...x...' } } },
}
/** Values from 0 to 1, evenly: more than the ways in which the effects of a group are tried. */
const MANY = Array.from({ length: 40 }, (_, n) => n / 39)
/** Of what is struck once it gives back more in the seconds after that than at once. */
const RINGING = { device: 'delay', params: { timeSec: 1.2, feedback: 0.8, mix: 0.8 } }
/** It leaves next to nothing of how much louder one thing is than another. */
const HARD = { device: 'compressor', params: { threshold: -40, ratio: 12, attack: 0.01 } }

const band = (...changes: readonly JsonObject[]): JsonObject =>
  changes.reduce((before, change) => applyChange(before, change) as JsonObject, BAND)
/** The band with effects for its drums. */
const through = (effects: JsonValue, ...changes: readonly JsonObject[]): JsonObject =>
  band({ groups: { drums: { effects } } }, ...changes)
/** The same band with no group in it. */
const free = (...changes: readonly JsonObject[]): JsonObject =>
  band({ parts: { kick: { group: null }, snare: { group: null } }, groups: null }, ...changes)

/** A wind in a group, for three bars, with something that moves in the second. */
const windy = (effects: JsonValue, moves: JsonObject, change: JsonObject = {}): JsonObject =>
  applyChange(
    {
      feel: STRICT,
      parts: { wind: { sound: 'hiss', group: 'air' } },
      groups: { air: { effects } },
      sections: { A: { bars: 1, play: { wind: { hold: true } } }, B: { like: 'A', moves } },
      form: 'A B A',
    },
    change,
  ) as JsonObject

/** What was made for one piece is there for the next, as it is for a person who changes one. */
const held = new HeldRenders()
const made = async (
  document: JsonObject,
  options: RenderPieceOptions = { held },
): Promise<RenderedPiece> =>
  renderPiece(await pieceOf(document, ...SOUNDS), { sampleRate: RATE, sliceMs: 0, ...options })

/** Some parts of a piece as they are in its mix, before the whole of it is finished. */
const only = (
  { prepared, parts }: RenderedPiece,
  names: readonly string[],
  change: (part: SoundingPart) => SoundingPart = (part) => part,
): Promise<PlanarAudio> =>
  mixOf(
    prepared,
    parts.map((part) => (names.includes(part.part.name) ? change(part) : { ...part, sounds: [] })),
    { sliceMs: 0 },
  )

const drums = new Map<string, Promise<PlanarAudio>>()
/** The drums of a piece as they are in its mix, made once for all who ask. */
const drumsIn = (document: JsonObject): Promise<PlanarAudio> => {
  const key = JSON.stringify(document)
  const asked = drums.get(key) ?? made(document).then((piece) => only(piece, DRUMS))
  drums.set(key, asked)
  return asked
}

/** A part whose group comes out of its effects with nothing taken back. */
const untouched = (part: SoundingPart): SoundingPart => backAt((into) => 1 / into, part)
/** A part whose group comes out of its effects at a gain that follows from the one it goes in at. */
const backAt = (gain: (into: number) => number, part: SoundingPart): SoundingPart =>
  part.within
    ? { ...part, within: { ...part.within, back: { base: gain(part.within.into), points: [] } } }
    : part

const unsent = (part: SoundingPart): SoundingPart => ({
  ...part,
  part: { ...part.part, sends: new Map() },
})

const loudness = ({ channels, sampleRate }: PlanarAudio): number =>
  measure(channels, sampleRate).integratedLufs ?? -Infinity
const peak = ({ channels }: PlanarAudio): number => dbOf(peakOf(channels))

/** How much of a sound there is from one second to another, as the ear weighs it, in dB. */
const amountOf = (audio: PlanarAudio, fromSec = 0, toSec = Infinity): number =>
  10 *
  Math.log10(
    hear(audio)
      .power.subarray(10 * fromSec, 10 * toSec)
      .reduce((sum, power) => sum + power, 0),
  )

/** How loud the left of a sound is in each hundredth of a second, in dB. */
const shortly = ({ channels: [left] }: PlanarAudio): number[] =>
  Array.from({ length: Math.floor((100 * left.length) / RATE) }, (_, n) =>
    dbOf(Math.hypot(...left.subarray((n * RATE) / 100, ((n + 1) * RATE) / 100))),
  )

const minus = (a: PlanarAudio, b: PlanarAudio): PlanarAudio => ({
  sampleRate: RATE,
  channels: a.channels.map((channel, side) =>
    channel.map((x, i) => x - (b.channels[side][i] ?? 0)),
  ),
})

/** The most that two sounds lie apart in the four seconds of the band, in dB under full scale. */
const apart = (a: PlanarAudio, b: PlanarAudio): number =>
  dbOf(peakOf(minus(a, b).channels.map((channel) => channel.subarray(0, 4 * RATE))))

/** How many frames a sound comes after another that it is most like, of the fifty before it and after it. */
function lateBy({ channels: [late] }: PlanarAudio, { channels: [sound] }: PlanarAudio): number {
  const alike = (by: number): number =>
    sound.reduce((sum, x, i) => sum + x * (late[i + by] ?? 0), 0)
  const lags = Array.from({ length: 101 }, (_, i) => i - 50)
  return lags.reduce((best, by) => (alike(by) > alike(best) ? by : best))
}

describe('how loud a group is', () => {
  it.each([
    [
      'a compressor that takes 10 dB off its peaks',
      { device: 'compressor', params: { threshold: -20, ratio: 12, knee: 0, attack: 0.0005 } },
      { peaks: -10 },
    ],
    [
      'a saturator that makes it 12 dB louder',
      { device: 'saturator', params: { driveDb: 15 } },
      { all: 12 },
    ],
    [
      'an equaliser that takes its lows away',
      { device: 'parametric-eq', params: { lowCut: 600 } },
      { all: -4 },
    ],
  ])('is the same with %s', async (_, effect, does: { peaks?: number; all?: number }) => {
    const plain = await drumsIn(band())
    const treated = await made(through([effect]))
    const alone = await only(treated, DRUMS, untouched)
    const { peaks, all } = does
    if (peaks !== undefined) expect(Math.abs(peak(alone) - peak(plain) - peaks)).toBeLessThan(2)
    if (all !== undefined) expect(Math.abs(loudness(alone) - loudness(plain) - all)).toBeLessThan(2)

    const sounds = await only(treated, DRUMS)
    expect(Math.abs(loudness(sounds) - loudness(plain))).toBeLessThan(0.2)
    if (peaks !== undefined) {
      expect(peak(sounds) - loudness(sounds)).toBeLessThan(peak(plain) - loudness(plain) - 2)
    }
  })

  it('is the same where it is the loudest, however long it is soft before', async () => {
    // Seven bars are soft and three are loud: fourteen seconds, and six.
    const soft = { 'kick.level': -20, 'snare.level': -20 }
    const form = {
      sections: {
        A: { bars: 7, moves: soft },
        B: { like: 'A', bars: 3, moves: { 'kick.level': 0, 'snare.level': 0 } },
      },
      form: 'A B',
    }
    const before = await drumsIn(band(form))
    const after = await drumsIn(through([HARD], form))
    expect(Math.abs(amountOf(after, 15, 20) - amountOf(before, 15, 20))).toBeLessThan(1)
    // What is soft is held down by it less, so it comes up beside what is loud.
    expect(amountOf(after, 4, 13) - amountOf(before, 4, 13)).toBeGreaterThan(3)
  })

  it('is the same where it is the loudest over the join of a piece that loops', async () => {
    // Six seconds before it and six after it, and ten that are softer.
    const softer = { 'kick.level': -12, 'snare.level': -12 }
    const round = {
      loop: true,
      sections: { A: { bars: 3 }, B: { like: 'A', bars: 5, moves: softer } },
      form: 'A B A',
    }
    const before = await drumsIn(band(round))
    const after = await drumsIn(through([HARD], round))
    for (const [from, to] of [
      [1, 6],
      [17, 22],
    ]) {
      expect(Math.abs(amountOf(after, from, to) - amountOf(before, from, to))).toBeLessThan(0.5)
    }
  })

  it('is the same from the first stroke of a piece on, though a compressor begins shut', async () => {
    const idle = { device: 'compressor', params: { threshold: 0 } }
    const [before, after] = [await drumsIn(band()), await drumsIn(through([idle]))].map(shortly)
    for (const [n, db] of before.slice(0, 40).entries()) {
      expect(Math.abs(after[n] - db)).toBeLessThan(0.1)
    }
  })

  it('is the same where its parts play alike, and are louder together for it', async () => {
    const before = await drumsIn(band(ALIKE))
    const after = await drumsIn(through([HARD], ALIKE))
    expect(Math.abs(loudness(after) - loudness(before))).toBeLessThan(0.2)
  })

  it.each([
    [
      'in which they take long to come to rest',
      ...[6, { device: 'ambient-comp', params: { threshold: -45, attack: 5000, release: 20 } }],
    ],
    [
      'in which they ring on until it comes back',
      ...[1, { device: 'delay', params: { timeSec: 1.2, feedback: 0.9, mix: 1 } }],
    ],
  ] as const)('is the same in a round %s', async (_, bars, effect) => {
    const round = { loop: true, sections: { A: { bars } } }
    const before = amountOf(await drumsIn(band(round)))
    const treated = await made(through([effect], round))
    expect(Math.abs(amountOf(await only(treated, DRUMS, untouched)) - before)).toBeGreaterThan(2)
    expect(Math.abs(amountOf(await only(treated, DRUMS)) - before)).toBeLessThan(0.3)
  })

  it.each([
    // At 123 beats a minute it begins nearer to the end of a tenth of a second than to its start.
    ['in a piece that loops', { loop: true, form: 'A B', tempo: 123 }],
    ['in a round of five seconds', { loop: true, form: 'B', tempo: 48 }],
    ['in a piece that ends', { form: 'A B' }],
  ])('is the same where it is struck once and rings on, %s', async (_, how) => {
    const rare = {
      ...how,
      sections: {
        A: { bars: 7, play: { kick: null, snare: null } },
        B: { like: 'A', bars: 1, play: { kick: 'x...............' } },
      },
    }
    const before = await drumsIn(band(rare))
    const after = await drumsIn(through([RINGING], rare))
    expect(Math.abs(amountOf(after) - amountOf(before))).toBeLessThan(0.5)
  })

  it('is the same in the twelve seconds in which it is the loudest, and rings on after them', async () => {
    const [soft, full] = [-20, 0].map((level) => ({ 'kick.level': level, 'snare.level': level }))
    const form = {
      sections: { A: { bars: 2, moves: soft }, B: { like: 'A', bars: 6, moves: full } },
      form: 'A B A',
    }
    const before = await drumsIn(band(form))
    const after = await drumsIn(through([RINGING], form))
    expect(Math.abs(amountOf(after, 4, 16) - amountOf(before, 4, 16))).toBeLessThan(0.3)
  })

  it('is the same in a short piece as a whole, with what rings on after it', async () => {
    // Each stroke of the four seconds comes back once when all of them are over.
    const echo = { device: 'delay', params: { timeSec: 4, feedback: 0, mix: 0.8 } }
    const after = amountOf(await drumsIn(through([echo])))
    expect(Math.abs(after - amountOf(await drumsIn(band())))).toBeLessThan(0.1)
  })

  it('has its effects meet it at one loudness, whatever it plays and its level says', async () => {
    /** How loud a group comes out of effects that do nothing, with nothing taken back behind them. */
    const meets = async (change: JsonObject, level = 0): Promise<number> => {
      const piece = await made(through(['utility'], { groups: { drums: { level } } }, change))
      const asItMet = await only(piece, DRUMS, (part) => backAt(() => 1, part))
      return loudness(asItMet) - level
    }
    expect(await meets({})).toBeCloseTo(-20, 1)
    expect(await meets({}, -15)).toBeCloseTo(-20, 1)
    const softer = { parts: { wind: { sound: 'hiss', level: 12 }, snare: { level: -30 } } }
    expect(await meets(softer)).toBeCloseTo(-20, 1)
    expect(await meets(ALIKE)).toBeCloseTo(-20, 1)
    // A hard stroke near the end, which is what is tried, and something softer at the start.
    const ends = {
      parts: { kick: { level: -10 } },
      sections: {
        A: { bars: 6, play: { kick: null, snare: null } },
        B: { like: 'A', bars: 1, play: { kick: 'x...x...x...x...' } },
        C: { like: 'A', bars: 1, play: { snare: '........x.......' } },
      },
      form: 'B A C',
    }
    expect(await meets({ ...ends, loop: true })).toBeCloseTo(-20, 1)
    expect(await meets(ends)).toBeCloseTo(-20, 1)
  })

  /** The band in three bars, with effects for its drums, of which some controls are moved in the second. */
  const inThree = (
    effects: JsonValue,
    moves: Readonly<Record<string, JsonValue>>,
    ...changes: readonly JsonObject[]
  ): JsonObject => {
    const moved = Object.entries(moves).map(([name, to]) => [`drums.${name}`, to])
    const B = { like: 'A', bars: 1, moves: Object.fromEntries(moved) as JsonObject }
    return through(effects, { sections: { A: { bars: 1 }, B }, form: 'A B A' }, ...changes)
  }
  /** How much louder each of those bars is than it is with no effects, in dB. */
  const louderIn = async (document: JsonObject): Promise<number[]> => {
    const before = await drumsIn(inThree([], {}))
    const after = await drumsIn(document)
    return [0, 2, 4].map((sec) => amountOf(after, sec, sec + 2) - amountOf(before, sec, sec + 2))
  }
  const clean = { device: 'saturator', params: { driveDb: 0 } }
  const squeezed = { device: 'compressor', params: { threshold: -30, ratio: 4 } }
  const loose = { device: 'compressor', params: { threshold: 0, ratio: 4 } }

  it.each<[string, JsonValue, Record<string, JsonValue>, JsonObject]>([
    ['one of them drives it harder', [clean], { 'saturator.driveDb': 24 }, {}],
    [
      'all of them drive it harder than it is set to be',
      [clean],
      { 'saturator.driveDb': 24 },
      { sections: { A: { moves: { 'drums.saturator.driveDb': 12 } } } },
    ],
    [
      'a compressor has it and one drives it harder behind that',
      [squeezed, clean],
      { 'saturator.driveDb': 24 },
      {},
    ],
    ['a compressor lets go of it in one', [squeezed], { 'compressor.threshold': 0 }, {}],
    ['a compressor takes hold of it in one', [loose], { 'compressor.threshold': -30 }, {}],
    [
      'a compressor takes hold of it in all of them, though it is set not to',
      [loose],
      { 'compressor.threshold': -30 },
      { sections: { A: { moves: { 'drums.compressor.threshold': -30 } } } },
    ],
    [
      'two effects let go of it at once in one',
      [
        { device: 'utility', params: { gainDb: -3 } },
        { device: 'saturator', params: { driveDb: 0, outputDb: -3 } },
      ],
      { 'utility.gainDb': 0, 'saturator.outputDb': 0 },
      {},
    ],
  ])('is the same in every section where %s', async (_, effects, moves, change) => {
    for (const louder of await louderIn(inThree(effects, moves, change))) {
      expect(Math.abs(louder)).toBeLessThan(0.5)
    }
  })

  /** How much louder a wind is for the effects of its group in each hundredth of a second, in dB. */
  const windLouder = async (document: JsonObject): Promise<number[]> => {
    const piece = await made(document)
    const alone = shortly(await only(piece, ['wind'], (part) => ({ ...part, within: undefined })))
    return shortly(await only(piece, ['wind'])).map((db, n) => db - alone[n])
  }

  it.each(['A B', 'B A'])(
    'is the same from the first beat of a section on, and no louder before it, where a control jumps: %s',
    async (form) => {
      // A beat of 97 lies between the moments at which a device is told of it.
      const round = { loop: true, tempo: 97, form }
      const louder = await windLouder(windy([clean], { 'air.saturator.driveDb': 24 }, round))
      for (const db of louder) expect(db).toBeLessThan(1)
      const second = Math.ceil((100 * 4 * 60) / 97)
      for (const db of [...louder.slice(0, 50), ...louder.slice(second, second + 50)]) {
        expect(db).toBeGreaterThan(-1)
      }
    },
  )

  it.each([
    ['a long way at once', clean, 'saturator.driveDb', [0, 36]],
    ['a long way, and makes nothing but a gain', squeezed, 'compressor.makeupDb', [0, 24]],
    [
      'through more places than are tried',
      clean,
      'saturator.driveDb',
      MANY.map((share) => 24 * share),
    ],
  ])('is the same all the way where a control goes %s', async (_, effect, control, values) => {
    const louder = await windLouder(windy([effect], { [`air.${control}`]: values }, { form: 'B' }))
    for (const db of louder.slice(0, 190)) expect(Math.abs(db)).toBeLessThan(1.5)
  })

  it('is heard where a filter is that is like it, and not far from it in octaves', async () => {
    const cutoffHz = MANY.map((share) => 16_000 * (1 / 256) ** share)
    const opened = windy([{ device: 'auto-filter', params: { cutoffHz: 16_000 } }], {
      'air.auto-filter.cutoffHz': cutoffHz,
    })
    const { groups, courses } = prepare(await pieceOf(opened, ...SOUNDS), RATE)
    const { ways, turns } = waysOf(groups[0], courses)
    expect(ways).toHaveLength(17)
    // Seventeen over eight octaves are half of one apart.
    for (const { timeSec, way } of turns) {
      const tried = Number(ways[way][0].params?.cutoffHz)
      const is = new ParamLane({ breakpoints: courses[0].points }).valueAt(timeSec)
      expect(Math.abs(Math.log2(tried / is))).toBeLessThan(0.3)
    }
  })

  it('is heard where each of two controls is as it is there, whatever they are counted in', async () => {
    const { groups, courses } = prepare(
      await pieceOf(
        windy([clean], {
          'air.saturator.driveDb': MANY.map((share) => 24 * share),
          'air.saturator.mix': MANY.map((_, n) => n % 2),
        }),
        ...SOUNDS,
      ),
      RATE,
    )
    const { ways, turns } = waysOf(groups[0], courses)
    const [driveDb, mix] = ['driveDb', 'mix'].map((control) => {
      const course = courses.find(({ target }) => 'control' in target && target.control === control)
      return new ParamLane({ breakpoints: course?.points ?? [] })
    })
    // Of 17 ways some eight are left for the 24 dB, with the one control as it is.
    for (const { timeSec, way } of turns) {
      const { params = {} } = ways[way][0]
      expect(params.mix).toBeCloseTo(mix.valueAt(timeSec), 4)
      expect(Math.abs(Number(params.driveDb) - driveDb.valueAt(timeSec))).toBeLessThan(3)
    }
  })

  it('is heard on the way too where a control goes far, and once in each place', async () => {
    const there = windy([clean], { 'air.saturator.driveDb': [0, 24, 12] }, { form: 'B' })
    const { groups, courses } = prepare(await pieceOf(there, ...SOUNDS), RATE)
    const { ways } = waysOf(groups[0], courses)
    const tried = ways.map(([{ params }]) => Number(params?.driveDb))
    expect(tried.sort((a, b) => a - b)).toEqual([0, 6, 12, 15, 18, 21, 24])
  })

  it('is the same before it moves, however much more is let through on the way', async () => {
    const effects = [{ device: 'utility', params: { gainDb: -24 } }, loose]
    // Together the two take 24 dB off it where they turn, and 11 halfway between.
    const moves = {
      'air.utility.gainDb': [-24, -48, -48],
      'air.compressor.makeupDb': [0, 24, 24],
    }
    const louder = await windLouder(windy(effects, moves))
    for (const db of louder.slice(0, 190)) expect(Math.abs(db)).toBeLessThan(0.5)
  })

  it('is the same where the same control of another group moves', async () => {
    const air = {
      parts: { wind: { sound: 'hiss', group: 'air' } },
      groups: { air: { effects: [clean] } },
    }
    const louder = await windLouder(inThree([clean], { 'saturator.driveDb': 24 }, air))
    for (const db of louder.slice(0, 590)) expect(Math.abs(db)).toBeLessThan(0.5)
  })

  it('is heard to open where a gate that shuts it does', async () => {
    const shut = { device: 'gate', params: { threshold: 0, range: -24 } }
    // It takes 24 dB off it, of which 6 are made up.
    const [closed, open] = await louderIn(inThree([shut], { 'gate.threshold': -80 }))
    expect(closed).toBeCloseTo(-18, 0)
    expect(Math.abs(open)).toBeLessThan(0.2)
  })

  it('stays soft where its effects let next to nothing through, and the rest plays on', async () => {
    const turned = (gainDb: number): Promise<RenderedPiece> =>
      made(through([{ device: 'utility', params: { gainDb } }]))
    // It is turned up by 24 dB and no more.
    const plain = loudness(await drumsIn(band()))
    expect(loudness(await only(await turned(-40), DRUMS)) - plain).toBeCloseTo(-16, 1)
    const silent = await turned(-60)
    expect(loudness(await only(silent, DRUMS))).toBe(-Infinity)
    expect(loudness(silent.audio)).toBeCloseTo(-14, 0)
  })

  it('is silent where all that its parts play is, and the rest plays on', async () => {
    const nothing = { parts: { kick: { sound: 'nothing' }, snare: { sound: 'nothing' } } }
    const piece = await made(through([HARD], nothing))
    expect(loudness(await only(piece, DRUMS))).toBe(-Infinity)
    expect(loudness(piece.audio)).toBeCloseTo(-14, 0)
  })
})

describe('the parts of a group', () => {
  it('are to the sample what they are without it, where it has no effects', async () => {
    const solo = { parts: { snare: null }, sections: { A: { play: { snare: null } } } }
    expect(apart((await made(band(solo))).audio, (await made(free(solo))).audio)).toBeLessThan(-120)

    // Two that do all that a part can, and a level of the group that each of them could have itself.
    const busy = {
      parts: { snare: { send: { hall: -12 }, duck: { by: 'kick', down: 12 } } },
      spaces: { hall: 'hall-reverb' },
      sections: { A: { moves: { 'kick.level': [-20, 0], 'snare.pan': [-1, 1] } } },
      // What the whole goes through does another thing to it when it is louder.
      mix: { effects: ['saturator'] },
    }
    const within = await made(band(busy, { groups: { drums: { level: -4 } } }))
    const lower = { parts: { kick: { level: -4 }, snare: { level: -4 } } }
    expect(apart(within.audio, (await made(free(busy, lower))).audio)).toBeLessThan(-120)
  })

  it('are in time with those of another and with one in none, where effects are late', async () => {
    const still = { drive: 0, wow: 0, flutter: 0, age: 0, hiss: 0, bump: 0 }
    const beat = '....x...........'
    const piece = await made({
      feel: STRICT,
      parts: {
        taped: { sound: 'burst', group: 'tape' },
        limited: { sound: 'burst', group: 'limiter' },
        alone: 'burst',
      },
      // One holds back what goes through it by 415 samples, and the other by 77.
      groups: {
        tape: { effects: [{ device: 'tape', params: still }] },
        limiter: { effects: ['ambient-limiter'] },
      },
      sections: { A: { bars: 1, play: { taped: beat, limited: beat, alone: beat } } },
    })
    const [taped, limited, alone] = await Promise.all(
      ['taped', 'limited', 'alone'].map((name) => only(piece, [name])),
    )
    expect(alone.channels[0].findIndex((x) => x !== 0)).toBe(RATE / 2)
    expect(lateBy(limited, alone)).toBe(0)
    // What comes off this tape lies between two samples.
    expect(Math.abs(lateBy(taped, alone))).toBeLessThanOrEqual(1)
  })

  it('ring on in its effects when all of them are over', async () => {
    const secondsOf = async (document: JsonObject): Promise<number> =>
      (await drumsIn(document)).channels[0].length / RATE
    // The last stroke is a quarter of a second before the end, and lasts for half a second.
    expect(await secondsOf(band())).toBeLessThan(4.3)
    expect(await secondsOf(through(['tape-echo']))).toBeGreaterThan(5)
  })

  it('have a space they are sent to as far under them as without it', async () => {
    const sent = { parts: { kick: { send: { hall: -12 } } }, spaces: { hall: 'hall-reverb' } }
    /** What a space gives back of the kick, and the kick without it. */
    const heard = async (piece: RenderedPiece): Promise<PlanarAudio[]> => {
      const dry = await only(piece, ['kick'], unsent)
      return [minus(await only(piece, ['kick']), dry), dry]
    }
    const [hall, kick] = await heard(await made(free(sent)))
    expect(Math.abs(amountOf(hall) - amountOf(kick) + 12)).toBeLessThan(1)
    const [within, taped] = await heard(await made(through(['tape'], sent)))
    expect(apart(within, hall)).toBeLessThan(-80)
    // A group that is turned down takes what its parts send along.
    const soft = await made(through(['tape'], sent, { groups: { drums: { level: -12 } } }))
    const [lower, under] = await heard(soft)
    expect(amountOf(lower) - amountOf(under)).toBeCloseTo(amountOf(within) - amountOf(taped), 1)
  })
})

describe('what moves in a group', () => {
  /** How many dB a sound is over another in each tenth of a second in which there is something. */
  const over = (after: PlanarAudio, before: PlanarAudio): [sec: number, db: number][] => {
    const [a, b] = [hear(after).power, hear(before).power]
    return [...b.keys()].flatMap((n) =>
      b[n] > 1e-6 ? [[(n + 0.5) / 10, 10 * Math.log10(a[n] / b[n])] as [number, number]] : [],
    )
  }

  it('is all that is in it where its level moves, and its effects do to it what they did', async () => {
    const hard = [{ device: 'compressor', params: { threshold: -30, ratio: 8 } }]
    const still = await made(through(hard))
    const rising = { sections: { A: { moves: { 'drums.level': [-20, 0] } } } }
    const moved = await made(through(hard, rising))
    for (const name of DRUMS) {
      const rows = over(await only(moved, [name]), await only(still, [name]))
      expect(rows.length).toBeGreaterThan(20)
      // From 20 dB down to none in four seconds, and then it stays there.
      for (const [sec, db] of rows) {
        expect(Math.abs(db - Math.min(0, 5 * sec - 20))).toBeLessThan(0.4)
      }
    }
    const winds = [await only(moved, ['wind']), await only(still, ['wind'])]
    expect(apart(winds[0], winds[1])).toBeLessThan(-120)
  })

  it('is a control of one of its effects while it plays', async () => {
    const opening = { sections: { A: { moves: { 'drums.utility.gainDb': [-24, 0] } } } }
    const rows = over(await drumsIn(through(['utility'], opening)), await drumsIn(band()))
    const [first, ...later] = rows.map(([, db]) => db)
    // Of the 24 dB that it holds back at first, 6 are made up.
    expect(Math.abs(first + 18)).toBeLessThan(2)
    expect(Math.abs(later[later.length - 1])).toBeLessThan(0.1)
    // It rises all the way, for the four seconds of the piece.
    const rising = later.slice(0, 30)
    for (const [n, db] of rising.entries()) expect(db).toBeGreaterThan(rising[n - 1] ?? first)
  })

  it('is heard on its beat, however late the effects of the group are', async () => {
    // The first of them hands a wind on a tenth of a second late. All that can move goes down
    // with the second bar, at two seconds, by 20 dB each, and comes up again with the third. Of
    // what an effect of the group takes away 6 dB are made up.
    const moves = {
      ...{ 'air.level': -20, 'air.utility.gainDb': -20 },
      ...{ 'mix.level': -20, 'mix.utility.gainDb': -20 },
    }
    const document = windy(['warp', 'utility'], moves, { mix: { effects: ['utility'] } })
    const loud = shortly(await only(await made(document), ['wind']))
    /** It is `db` from where the middle of the first bar is, from one hundredth of a second to another. */
    const isAt = (db: number, from: number, to: number): void => {
      for (const each of loud.slice(from, to)) {
        expect(Math.abs(each - loud[100] - db)).toBeLessThan(2)
      }
    }
    isAt(0, 180, 199)
    isAt(-74, 200, 220)
    isAt(-74, 380, 399)
    isAt(0, 400, 420)
  })

  it('goes round with no step at the join of a piece that loops', async () => {
    const sweep = { lfoAmount: 80, lfoRateHz: 0.37, cutoffHz: 300, resonance: 2 }
    const piece = await made({
      loop: true,
      parts: { organ: { sound: 'organ', role: 'bass', group: 'low' } },
      groups: { low: { effects: [{ device: 'auto-filter', params: sweep }] } },
      sections: { A: { bars: 2, play: { organ: { hold: 'A2' } } } },
    })
    const { channels } = await only(piece, ['organ'])
    expect(channels[0].length).toBe(4 * RATE)
    for (const channel of channels) {
      const steps = channel.subarray(1).map((x, i) => Math.abs(x - channel[i]))
      const most = steps.reduce((sum, step) => Math.max(sum, step), 0)
      expect(Math.abs(channel[0] - channel[channel.length - 1])).toBeLessThan(most)
    }
  })
})

describe('a group that is changed', () => {
  it('has its effects made anew, and none of its parts', async () => {
    const kept = new HeldRenders()
    let asked = 0
    const workers: Workers = {
      width: 1,
      run: (...call) => {
        asked += 1
        return inline.run(...call)
      },
    }
    const jobsFor = async (document: JsonObject): Promise<number> => {
      asked = 0
      await made(document, { held: kept, workers })
      return asked
    }
    // Three parts, and what the saturator makes of two of them.
    expect(await jobsFor(through(['saturator']))).toBe(4)
    expect(await jobsFor(through(['saturator', 'utility']))).toBe(1)
    expect(await jobsFor(through(['saturator'], { parts: { kick: { level: -6 } } }))).toBe(1)
    // Also where as much goes in as before, and on the other side.
    for (const pan of [-1, 1]) {
      expect(await jobsFor(through(['saturator'], { parts: { kick: { pan } } }))).toBe(1)
    }
    // Its effects meet it as they did, however loud it is in the mix.
    expect(await jobsFor(through(['saturator'], { groups: { drums: { level: -6 } } }))).toBe(0)
    const beside = {
      parts: { wind: { sound: 'hiss', level: -6 } },
      sections: { A: { moves: { 'mix.level': [-20, 0] } } },
    }
    expect(await jobsFor(through(['saturator'], beside))).toBe(0)
    expect(await jobsFor(band())).toBe(0)

    // Where a control moves, they are made anew for each place it turns at, and for three on a
    // long way from one to the next.
    const driven = (...values: number[]): JsonObject =>
      through(['saturator'], { sections: { A: { moves: { 'drums.saturator.driveDb': values } } } })
    expect(await jobsFor(driven(0, 6, 12))).toBe(9)
    expect(await jobsFor(driven(0, 6, 18))).toBe(2)
    // One that jumps from section to section stands in two places only.
    const jumping = (moves: JsonObject): JsonObject =>
      through(['saturator'], { sections: { B: { like: 'A', moves } }, form: 'A B A' })
    await jobsFor(jumping({}))
    expect(await jobsFor(jumping({ 'drums.saturator.driveDb': 24 }))).toBe(2)
  })

  it('is told of on the way as the parts are, up to all of it', async () => {
    const told: number[] = []
    const moving = { sections: { A: { moves: { 'drums.saturator.driveDb': [0, 12] } } } }
    await made(through(['saturator'], moving), {
      sliceMs: 1,
      onProgress: ({ done }) => told.push(done),
    })
    expect(told).toEqual([...told].sort((a, b) => a - b))
    expect(told.at(-1)).toBeCloseTo(1, 6)
  })
})
