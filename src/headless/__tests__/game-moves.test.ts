// A piece cut into phrases while something moves over the whole of it: a
// filter that opens from the first bar to the last, or an LFO that goes on from
// one section into the next. Each phrase has what is its own of that, so all
// of them after each other are the piece again.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { isAlike } from '../game/goes-on'
import { MAIN } from '../game/layers'
import { withoutShared } from '../game/left-out'
import { type MusicSound, renderMusic, type RenderMusicOptions } from '../game/music'
import { saidOfMusic } from '../game/music-said'
import { planMusic } from '../game/phrases'
import { HeldRenders } from '../piece/held'
import { mixOf } from '../piece/mix'
import { renderPiece } from '../piece/render'
import { gainOf } from '../piece/series'
import { apart, around, RATE, SOUNDS, WIRE } from './game-support'
import { pieceOf, STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RUN = { sampleRate: RATE, sliceMs: 0, held: new HeldRenders() }

/** An instrument that lets its keys go for as long. */
const GLASS = { sound: 'fm-glass', params: { release: 8 } }
/** A room that rings for eight seconds. */
const LARGE = { device: 'hall-reverb', params: { lowDecay: 8, midDecay: 8 } }

/** Bars of two seconds, `a` with four strokes and `b` with two others, that go round. */
const piece = (form: string, more: JsonObject): JsonObject => ({
  ...{ feel: STRICT, loop: true, form },
  sections: {
    a: { bars: 1, play: { bell: 'C5:1 E5:1 G5:1 E5:1' } },
    b: { bars: 1, play: { bell: 'D5:2 F5:2' } },
  },
  ...more,
})

const madeOf = async (
  document: JsonObject,
  layers?: RenderMusicOptions['layers'],
): Promise<MusicSound> =>
  renderMusic(await pieceOf(document, ...SOUNDS, WIRE), { ...RUN, ...(layers && { layers }) })

const mixedOf = async (document: JsonObject): Promise<PlanarAudio> => {
  const { prepared, parts } = await renderPiece(await pieceOf(document, ...SOUNDS, WIRE), RUN)
  return mixOf(prepared, parts, { sliceMs: 0 })
}

/** How far under the piece that is which the phrases of it differ from it by, going round, in dB. */
const offFrom = async (document: JsonObject, { phrases, fileDb }: MusicSound): Promise<number> => {
  const mix = await mixedOf(document)
  return apart(around(phrases, mix.channels[0].length), mix, gainOf(-fileDb))
}

/** How many files a layer has. */
const filesOf = ({ phrases }: MusicSound, layer = MAIN): number =>
  new Set(phrases.map(({ layers }) => layers.get(layer))).size

describe('what moves over a whole piece', () => {
  it('goes on from one phrase to the next, so a section is another sound each time it comes', async () => {
    const document = piece('a a b', {
      parts: {
        bell: { sound: 'bell', effects: ['auto-filter'], moves: { cutoffHz: [200, 6000] } },
      },
    })
    const made = await madeOf(document)
    expect(filesOf(made)).toBe(3)
    expect(made.again).toEqual([made.phrases[1].layers.get(MAIN)])
    expect(await offFrom(document, made)).toBeLessThan(-50)
  })

  it('is one file where an LFO comes round to the same place, and else it is not', async () => {
    const swaying = (every: number): JsonObject =>
      piece('a b a b', {
        parts: {
          bell: { sound: 'bell', moves: { level: { lfo: 'sine', every, from: -18, to: 0 } } },
        },
      })
    // From one `a` to the next it is eight beats.
    const even = await madeOf(swaying(8))
    expect(filesOf(even)).toBe(2)
    expect(even.again).toEqual([])
    expect(await offFrom(swaying(8), even)).toBeLessThan(-50)
    const odd = await madeOf(swaying(16))
    expect(filesOf(odd)).toBe(4)
    expect(await offFrom(swaying(16), odd)).toBeLessThan(-50)
  })

  it('is another file where the wave of an LFO is on its other side, however fast it goes', async () => {
    const document = piece('b a b b a b', {
      ...{ tempo: 96, parts: { keys: 'long-wire' } },
      mix: { moves: { level: { lfo: 'sine', hz: 10, from: -24, to: 0 } } },
      sections: {
        a: { bars: 1, play: { keys: 'C4:4' } },
        b: { bars: 1, meter: '3/4', play: { keys: 'r:3' } },
      },
    })
    // One `a` is three quarters of a round into the wave and the other one quarter. It is half way in both.
    const made = await madeOf(document)
    expect(made.again).toEqual([made.phrases[4].layers.get(MAIN)])
    expect(await offFrom(document, made)).toBeLessThan(-40)
  })

  it('is heard in what rings on after a phrase for as long as that does', async () => {
    const document = piece('a b a b', {
      parts: {
        keys: {
          ...{ sound: 'long-wire', pedal: 'down' },
          // The second `a` is at its twelfth beat, and what it leaves goes down after eight more.
          moves: { level: [0, 20, 21, 24].map((beat, i) => [beat, i === 2 ? -30 : 0]) },
        },
      },
      sections: {
        a: { bars: 1, play: { keys: 'C4:1 r:3' } },
        b: { bars: 2, play: { keys: 'r:4' } },
      },
    })
    const made = await madeOf(document)
    expect(made.again).toEqual([made.phrases[2].layers.get(MAIN)])
    expect(await offFrom(document, made)).toBeLessThan(-40)
  })

  // The second `a` comes after so many bars of `b`, and it is turned up again so many beats from there.
  it.each<[string, bars: number, string, JsonObject, JsonObject, back: number]>([
    ['a string', 2, 'C4:1 r:3', { sound: 'long-wire', pedal: 'down' }, {}, 9],
    // The first of these has rung out by the time that it could be heard again.
    ['a stroke that nothing ends', 4, 'x...............', { sound: 'long-wire' }, {}, 9],
    ['a key that is let go of slowly', 4, 'C4:1 r:3', GLASS, {}, 9],
    ['a room', 2, 'C4:1 r:3', { sound: 'bell', send: { hall: 6 } }, { hall: 'hall-reverb' }, 6],
    ['a large room', 2, 'C4:1 r:3', { sound: 'bell', send: { hall: 6 } }, { hall: LARGE }, 9],
  ])(
    'is heard where %s still rings as it comes back, though it was gone at the end of the phrase',
    async (_, bars, play, keys, spaces, back) => {
      const again = 4 * (1 + bars)
      const [here, gone] = [0, -60]
      const level = [
        ...[
          [0, here],
          [4, here],
          [4, gone],
          [again, gone],
        ],
        ...[
          [again, here],
          [again + 4, here],
          [again + 4, gone],
          [again + back, gone],
          [again + back, here],
          [2 * again, here],
        ],
      ]
      const document = piece('a b a b', {
        ...{ parts: { keys }, spaces, mix: { moves: { level } } },
        sections: { a: { bars: 1, play: { keys: play } }, b: { bars, play: { keys: 'r:4' } } },
      })
      const made = await madeOf(document)
      expect(made.again).toEqual([made.phrases[2].layers.get(MAIN)])
      expect(await offFrom(document, made)).toBeLessThan(-40)
    },
  )

  it('is looked at in two plays of a section only up to where they differ', async () => {
    const wave = (hz: number): JsonObject => ({ level: { lfo: 'sine', hz, from: -6, to: 0 } })
    // Ten minutes in three hundred sections, which is as long as a piece can be.
    const document = piece('a b '.repeat(150).trim(), {
      parts: { bell: { sound: 'bell', moves: wave(5.317) } },
      mix: { moves: wave(6.1) },
    })
    const plan = await planMusic(await pieceOf(document, ...SOUNDS))
    /** How often anything of what moves is read. */
    let reads = 0
    const courses = plan.courses.map((course) => ({
      ...course,
      points: new Proxy(course.points, {
        get: (points, name): unknown => {
          reads += 1
          return Reflect.get(points, name)
        },
      }),
    }))
    const plays = plan.phrases.map((phrase) => ({ phrase, parts: phrase.parts }))
    const heard = { untilSec: 12, parts: new Map<string, number>() }
    let alike = 0
    plays.forEach((one, index) => {
      for (let i = index + 2; i < plays.length; i += 2) {
        if (isAlike(one, plays[i], heard, { ...plan, courses })) alike += 1
      }
      // All of what is heard of them would be hundreds of times as much, and take minutes.
      expect(reads).toBeLessThan(3_000_000)
    })
    expect(alike).toBe(0)
  })

  it('is one file where nothing of it is heard in the layer', async () => {
    const document = piece('a b a b', {
      parts: { bell: 'bell', air: { sound: 'air', moves: { level: [-20, 0] } } },
      sections: {
        a: { bars: 1, play: { bell: 'C5:4', air: { hold: true } } },
        b: { bars: 1, play: { bell: 'D5:4' } },
      },
    })
    const made = await madeOf(document, { wind: { parts: ['air'] } })
    expect(filesOf(made)).toBe(2)
    expect(new Set([0, 2].map((at) => made.phrases[at].layers.get('wind'))).size).toBe(2)
  })

  it('is how hard a part plays what it holds as well', async () => {
    const document = piece('a b a b', {
      parts: { air: { sound: 'air', moves: { dynamics: ['pp', 'ff'] } }, bell: 'bell' },
      sections: {
        a: { bars: 1, play: { air: { hold: true } } },
        b: { bars: 1, play: { bell: 'D5:2 F5:2' } },
      },
    })
    const made = await madeOf(document)
    expect(filesOf(made)).toBe(3)
    expect(await offFrom(document, made)).toBeLessThan(-50)
  })

  it('is as quick in a compiled effect of the mix as it is in the piece', async () => {
    const document = piece('a b', {
      parts: { bell: 'bell' },
      mix: {
        effects: ['auto-filter'],
        moves: { cutoffHz: { lfo: 'sine', hz: 2, from: 200, to: 6000 } },
      },
    })
    // It is told where to be at every tick, and those are not at the same moments in both.
    expect(await offFrom(document, await madeOf(document))).toBeLessThan(-22)
  })

  it('goes on in a space, a group and the mix where the parts are layers of their own', async () => {
    const document = piece('a b', {
      parts: {
        bell: { sound: 'bell', group: 'band', send: { hall: -4 } },
        thud: { sound: 'thud', group: 'band' },
      },
      groups: {
        band: {
          effects: [{ device: 'filter', params: { type: 'Low pass' } }],
          moves: { frequency: [400, 8000], level: [-6, 0] },
        },
      },
      spaces: { hall: { device: 'hall-reverb', moves: { level: [0, -18] } } },
      mix: { moves: { level: { lfo: 'triangle', every: 3, from: -9, to: 0 } } },
      sections: {
        a: { bars: 1, play: { bell: 'C5:1 E5:1 G5:1 E5:1', thud: 'x...x...x...x...' } },
        b: { bars: 1, play: { bell: 'D5:2 F5:2' } },
      },
    })
    const made = await madeOf(document, { beat: { parts: ['thud'] } })
    expect(made.phrases.map(({ layers }) => [...layers.keys()].sort())).toEqual([
      ['beat', MAIN],
      [MAIN],
    ])
    expect(await offFrom(document, made)).toBeLessThan(-50)
  })
})

describe('what moves over a whole piece and goes through what layers can not share', () => {
  const parts = {
    thud: { sound: 'thud', group: 'strip', send: { dirt: -12 } },
    bell: { sound: 'bell', group: 'strip', send: { dirt: -6 } },
  }
  const inLayer = (part: string): string => (part === 'thud' ? 'beat' : MAIN)
  const bareOf = async (more: JsonObject) =>
    withoutShared(
      await pieceOf(
        {
          ...{ parts, form: 'a' },
          sections: { a: { bars: 1, play: { thud: 'x...x...', bell: 'C5:4' } } },
          ...more,
        },
        ...SOUNDS,
      ),
      inLayer,
      { sampleRate: 48_000, sliceMs: 0 },
    )

  it('moves the device it is of, where others before that are gone', async () => {
    const { piece: bare, leftOut } = await bareOf({
      groups: { strip: { effects: ['tape', 'eq3'], moves: { 'eq3.lowGain': [-9, 0] } } },
      spaces: { dirt: { device: 'saturator', moves: { level: [-6, 0] } } },
      mix: { effects: ['compressor', 'eq3'], moves: { 'eq3.highGain': [-9, 0], ratio: [2, 4] } },
    })
    expect(leftOut.map(({ device }) => device)).toEqual(['compressor', 'tape', 'saturator'])
    // The space is gone with its saturator, and what moved it.
    expect(bare.spaces).toEqual([])
    const left = bare.moves.map(({ target }) => target)
    expect(left).toHaveLength(2)
    expect(left).toEqual(
      expect.arrayContaining([
        { kind: 'control', of: 'mix', device: 0, control: 'highGain' },
        { kind: 'control', of: 'strip', device: 0, control: 'lowGain' },
      ]),
    )
  })

  it('has to be asked at both ends of an LFO', async () => {
    const threshold = { lfo: 'sine', every: 2, from: 0, to: -40 }
    const still = { device: 'compressor', params: { threshold: 0, knee: 0 } }
    const of = (moves: JsonObject) =>
      bareOf({
        groups: { strip: {} },
        spaces: { dirt: 'hall-reverb' },
        mix: { effects: [still], moves },
      })
    // One that holds down only what is over full scale has nothing to do.
    expect((await of({})).leftOut).toEqual([])
    expect((await of({ threshold })).leftOut).toHaveLength(1)
  })
})

describe('what is said of what moves over a whole piece', () => {
  const swept = (cutoffHz: JsonObject[string]): JsonObject =>
    piece('a b', {
      parts: { bell: { sound: 'bell', effects: ['auto-filter'], moves: { cutoffHz } } },
    })
  const saidOf = async (document: JsonObject): Promise<string> =>
    saidOfMusic(await pieceOf(document, ...SOUNDS), {}, await madeOf(document)).join(' ')

  it('is that it begins again with each round, where it is somewhere else by then', async () => {
    expect(await saidOf(swept([200, 6000]))).toBe(
      'What moves over the whole piece begins again with each round of it, so "bell.cutoffHz" jumps back where the last phrase goes over into the first. What ends where it begins does not.',
    )
    expect(await saidOf(swept([200, 6000, 200]))).toBe('')
  })

  it('is how long the round of an LFO has to be', async () => {
    const every = (beats: number) => ({ lfo: 'sine', every: beats, from: 200, to: 6000 })
    expect(await saidOf(swept(every(3)))).toContain(
      'jumps back where the last phrase goes over into the first. An LFO does not where its round goes into the 8 beats of the piece.',
    )
    expect(await saidOf(swept(every(4)))).toBe('')
  })
})
