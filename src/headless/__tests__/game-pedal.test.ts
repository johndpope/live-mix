// A piece cut into phrases while a foot is on the pedal. What was struck in a
// section rings on into the one that follows, until the pedal comes up there.
// So how long the tail of a phrase is depends on what comes after it, and how
// it is heard on all that is done to it there.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { downAlready } from '../game/goes-on'
import { MAIN } from '../game/layers'
import { type MusicSound, type PhraseSound, renderMusic } from '../game/music'
import { planMusic } from '../game/phrases'
import { thingsOf } from '../game/things'
import { inline } from '../jobs'
import { timelineOf } from '../piece/clock'
import { type PartSound } from '../piece/format'
import { HeldRenders } from '../piece/held'
import { struckOn } from '../piece/make'
import { mixOf } from '../piece/mix'
import { type PlayedPart } from '../piece/perform'
import { prepare } from '../piece/prepare'
import { renderPiece } from '../piece/render'
import { gainOf } from '../piece/series'
import { apart, around, inARow, RATE, THUD } from './game-support'
import { bowed, pieceOf, recording, STRICT, take } from './piece-support'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RUN = { sampleRate: RATE, sliceMs: 0, held: new HeldRenders() }

/** A string that was recorded for six seconds, and rings for all of them where nothing damps it: middle C. */
const stringOf = (id: string, falls: number): PartSound =>
  recording(
    id,
    {
      ...{ seconds: 6, note: 60 },
      takes: () =>
        Promise.resolve([
          take(6, (sec) => 0.5 * Math.sin(2 * Math.PI * 261.6256 * sec) * Math.exp(-falls * sec)),
        ]),
    },
    { role: 'chords' },
  )
const STRING = stringOf('string', 0.5)
/** One of which nothing is heard after two of them. */
const DULL = stringOf('dull-string', 3)
const ALL = [STRING, DULL, THUD, bowed('whole')]

/** Bars of two seconds for one part that uses the pedal. */
const piece = (form: string, keys: JsonObject, more: JsonObject = {}): JsonObject => ({
  ...{ feel: STRICT, loop: true, form, parts: { keys } },
  sections: {
    a: { bars: 1, play: { keys: 'C4:1 E4:1 r:2' } },
    b: { bars: 1, play: { keys: 'F4:1 A4:1 r:2' } },
    c: { bars: 1, play: { keys: 'G4:1 B4:1 r:2' }, pedal: { keys: 'bars' } },
  },
  ...more,
})

const madeOf = async (document: JsonObject): Promise<MusicSound> =>
  renderMusic(await pieceOf(document, ...ALL), RUN)

const mixedOf = async (document: JsonObject): Promise<PlanarAudio> => {
  const { prepared, parts } = await renderPiece(await pieceOf(document, ...ALL), RUN)
  return mixOf(prepared, parts, { sliceMs: 0 })
}

const soundOf = ({ layers }: PhraseSound): PlanarAudio =>
  layers.get(MAIN) ?? { channels: [new Float32Array(0)], sampleRate: RATE }
const filesOf = ({ phrases }: MusicSound): number => new Set(phrases.map(soundOf)).size
/** How far under the piece that is which the phrases of it differ from it by, going round, in dB. */
const offFrom = async (document: JsonObject, { phrases, fileDb }: MusicSound): Promise<number> => {
  const mix = await mixedOf(document)
  return apart(around(phrases, mix.channels[0].length), mix, gainOf(-fileDb))
}
/** How long each phrase goes on after its end, in seconds. */
const tailsOf = ({ phrases }: MusicSound): number[] =>
  phrases.map((each) => soundOf(each).channels[0].length / RATE - each.seconds)

describe('strings that ring on under a pedal', () => {
  it('are damped where the next phrase changes it, which is not the same each time', async () => {
    const document = piece('a b a c', { sound: 'string', pedal: 'down' })
    const made = await madeOf(document)
    // Before `b` the pedal stays down, and before `c` it comes up.
    expect(filesOf(made)).toBe(4)
    const [first, , before, last] = tailsOf(made)
    expect(first).toBeGreaterThan(2)
    expect(before).toBeLessThan(0.5)
    expect(last).toBeLessThan(0.5)
    expect(await offFrom(document, made)).toBeLessThan(-40)
  })

  it('are one file where what comes after them is another section and damps them at the same time', async () => {
    const made = await madeOf(piece('a b a c', { sound: 'string', pedal: 'bars' }))
    expect(filesOf(made)).toBe(3)
  })

  /** Two plays of `a` with eight seconds of rest after each, in the first of which something is done. */
  const resting = (doing: JsonObject, keys: JsonObject, more: JsonObject = {}): JsonObject => {
    const rests = { bars: 4, play: { keys: 'r:4' } }
    return piece(
      'a b a c',
      { sound: 'string', pedal: 'down', ...keys },
      {
        sections: {
          a: { bars: 1, play: { keys: 'C4:1 E4:1 r:2' } },
          ...{ b: { ...rests, ...doing }, c: rests },
        },
        ...more,
      },
    )
  }

  it.each<[string, JsonObject, JsonObject, JsonObject?]>([
    ['turns the part down', { moves: { 'keys.level': -18 } }, {}],
    [
      'turns its group down',
      { moves: { 'band.level': [[2, -18]] } },
      { group: 'band' },
      { groups: { band: {} } },
    ],
    [
      'closes the room it is in',
      { moves: { 'hall.level': -24 } },
      { send: { hall: 0 } },
      { spaces: { hall: 'hall-reverb' } },
    ],
    [
      'closes a filter of the mix',
      { moves: { 'mix.frequency': 100 } },
      {},
      { mix: { effects: [{ device: 'filter', params: { type: 'Low pass', frequency: 8000 } }] } },
    ],
  ])('are another file where what comes after them %s', async (_, doing, keys, more) => {
    const document = resting(doing, keys, more)
    const made = await madeOf(document)
    const [first, , second] = made.phrases.map(soundOf)
    expect(second).not.toBe(first)
    expect(made.again).toEqual([second])
    expect(await offFrom(document, made)).toBeLessThan(-40)
  })

  it('are another file where the part steps back after them for strokes that come there once', async () => {
    const document = resting({ play: { keys: 'r:4', thud: 'x...x...x...x...' } }, {})
    const { keys } = document.parts as JsonObject
    const duck = { by: 'thud', down: 18, back: 1 }
    const parts = { keys: { ...(keys as JsonObject), duck }, thud: 'thud' }
    const made = await madeOf({ ...document, parts })
    expect(made.again).toEqual([soundOf(made.phrases[2])])
    expect(await offFrom({ ...document, parts }, made)).toBeLessThan(-40)
  })

  it('are another file where that is turned down which a foot lets go of soon after them', async () => {
    const pedal = {
      keys: [
        [0, 1],
        [0.3, 0],
      ],
    }
    const rests = { bars: 1, play: { keys: 'r:4' }, pedal }
    const sections = {
      a: { bars: 1, play: { keys: 'C4:1 E4:3' } },
      ...{ b: { ...rests, moves: { 'keys.level': -18 } }, c: rests },
    }
    const document = piece('a b a c', { sound: 'string', pedal: 'down' }, { sections })
    const made = await madeOf(document)
    expect(made.again).toEqual([soundOf(made.phrases[2])])
    expect(await offFrom(document, made)).toBeLessThan(-40)
  })

  it('are another file where the part itself plays on softer after them', async () => {
    const play = { keys: 'r:2 G4:2 | r:4' }
    const after = { ...{ bars: 2, play }, moves: { 'keys.dynamics': 'pp' } }
    const more = (b: JsonObject): JsonObject => ({
      sections: { ...{ a: { bars: 1, play: { keys: 'C4:1 E4:3' } } }, b, c: { bars: 2, play } },
    })
    const bow = { sound: 'my-bow', pedal: 'down' }
    // How loud a bow plays is all in its swell, and that is one for all of its strings.
    const made = await madeOf(piece('a b a c', bow, more(after)))
    expect(made.again).toEqual([soundOf(made.phrases[2])])
    expect((await madeOf(piece('a b a c', bow, more({ bars: 2, play })))).again).toEqual([])
  })

  it('are one file where what comes after them does something once they have ended', async () => {
    const damped = resting({ moves: { 'keys.level': -18 } }, { pedal: 'bars' })
    expect((await madeOf(damped)).again).toEqual([])
    // The string was recorded for six seconds, and goes down seven after the first of it.
    const late = { moves: { 'keys.level': [0, 0, 0, -18] } }
    expect((await madeOf(resting(late, {}))).again).toEqual([])
    // The key is struck again after four seconds and then after six. Nothing is heard of it by then.
    const sections = {
      a: { bars: 1, play: { keys: 'C4:1 E4:1 r:2' } },
      b: { bars: 1, play: { keys: 'r:4' } },
    }
    const dull = piece('a b a b b', { sound: 'dull-string', pedal: 'down' }, { sections })
    expect((await madeOf(dull)).again).toEqual([])
  })

  it('are heard with the pedal of their own section where the notes of two are the same', async () => {
    const play = { keys: 'C4:1 E4:1 G4:1 r:1' }
    const sections = {
      a: { bars: 1, play, pedal: { keys: 'bars' } },
      b: { bars: 1, play, pedal: { keys: 'beats' } },
    }
    const document = piece('a b', { sound: 'string' }, { sections })
    const made = await madeOf(document)
    expect(filesOf(made)).toBe(2)
    expect(await offFrom(document, made)).toBeLessThan(-40)
  })

  it('are damped at the end of a piece that has one, once a game goes on into its start', async () => {
    const document = piece('a b', { sound: 'string', pedal: 'down' }, { loop: false })
    const made = await madeOf(document)
    const [first, last] = tailsOf(made)
    expect(first).toBeGreaterThan(2)
    expect(last).toBeLessThan(0.5)
    // Until it is over it is what it was.
    const mix = await mixedOf(document)
    const whole = { ...mix, channels: mix.channels.map((each) => each.subarray(0, 4 * RATE)) }
    expect(apart(inARow(made.phrases, 4 * RATE), whole, gainOf(-made.fileDb))).toBeLessThan(-40)
    // What rings on after its last bar is not in the game, so it counts for nothing in how loud it is.
    expect(Math.abs(made.changedDb)).toBeLessThan(0.05)
    expect(made.phrases.map(({ louderDb }) => Math.abs(louderDb) < 0.05)).toEqual([true, true])
    expect(Math.abs(made.partsDb.get('keys') ?? NaN)).toBeLessThan(0.05)
  })

  it('give way to the same strokes as in the piece where an instrument has no more, however hard a hand strikes them', async () => {
    // A tine-piano has twenty. How hard these are struck is not how hard their player means them.
    const line = Array.from({ length: 32 }, (_, i) => {
      const step = (11 * i) % 32
      return `${'CDEFGAB'[step % 7]}${2 + Math.floor(step / 7)}:0.5@${35 + ((37 * i) % 80)}`
    })
    const document = {
      ...piece('a', { sound: 'tine-piano', pedal: 'down' }, { loop: false, performing: true }),
      sections: { a: { bars: 4, play: { keys: line.join(' ') } } },
    }
    const written = await pieceOf(document)
    // At the tempo at which a game has it, which slows down for no end.
    const [{ played }] = prepare(written, RATE, timelineOf(written, true)).parts
    const open = RUN.held.open()
    const strikes = struckOn(RATE, { open, workers: inline, run: { sliceMs: 0 } })
    const { played: all, seconds } = await planMusic(written, strikes).finally(() => open.close())
    const hard = ({ notes }: PlayedPart): number[] => notes.map(({ gain }) => gain)
    expect(hard(all[0])).not.toEqual(hard(played))
    const endsOf = ({ notes }: PlayedPart): number[] =>
      notes.map(({ atSec, durSec, ringsSec = durSec }) => atSec + ringsSec)
    const [ends, its] = [endsOf(all[0]), endsOf(played)]
    // What rings until its last bar is over is damped there in a game, which goes on into the first.
    const before = its.flatMap((end, i) => (end < seconds ? [i] : []))
    expect(before).toHaveLength(12)
    for (const i of before) expect(ends[i]).toBeCloseTo(its[i], 3)
  })
})

describe('an instrument that has a pedal of its own', () => {
  it('is heard with it, as in the piece', async () => {
    const document = piece('a b', { sound: 'felt-piano', pedal: 'bars' })
    const made = await madeOf(document)
    const mix = await mixedOf(document)
    // No two of its strokes are the same, so it is never as near as another is.
    const round = around(made.phrases, mix.channels[0].length)
    expect(apart(round, mix, gainOf(-made.fileDb))).toBeLessThan(-12)
  })

  it('is one file each time a section comes, where its pedal stays down all the way', async () => {
    const keys = { sound: 'felt-piano', pedal: 'down' }
    expect((await madeOf(piece('a b a b', keys))).again).toEqual([])
    // Before `c` it comes up.
    expect((await madeOf(piece('a b a c', keys))).again).toHaveLength(1)
    // Here it does so after eight seconds and after sixteen, when nothing but its noise is heard of it.
    const rest = { bars: 4, play: { keys: 'r:4' } }
    const sections = {
      ...{ a: { bars: 1, play: { keys: 'C6:1 r:3' } }, b: rest },
      c: { bars: 1, play: { keys: 'r:4' }, pedal: { keys: 'bars' } },
    }
    const othersWith = async (pedalNoise: number) => {
      const its = { ...keys, params: { pedalNoise } }
      return (await madeOf(piece('a b c a b b c', its, { sections }))).again
    }
    expect(await othersWith(0)).toEqual([])
    expect(await othersWith(1)).toHaveLength(1)
  })

  /** How far the noise of its pedal takes the second of two phrases from what that is without, in dB. */
  const noiseIn = async (play: string, more: JsonObject, params?: JsonObject): Promise<number> => {
    const sections = { a: { bars: play.split('|').length, play: { keys: play } } }
    const madeWith = async (pedalNoise: number) => {
      const keys = { sound: 'felt-piano', params: { ...params, pedalNoise }, ...more }
      const { phrases, fileDb } = await madeOf(piece('a a', keys, { sections }))
      return { audio: soundOf(phrases[1]), fileDb }
    }
    const [none, all] = [await madeWith(0), await madeWith(1)]
    return apart(all.audio, none.audio, gainOf(none.fileDb - all.fileDb))
  }

  it.each<[string, string, JsonObject, JsonObject?]>([
    ['a foot has down', 'r:2 C4:1 r:1', { pedal: 'down' }],
    ['a foot has down, with a range', 'C4:1 r:3', { pedal: 'down', range: 20 }],
    ['a foot and its settings have down', 'C4:1 r:3', { pedal: 'down' }, { sustain: 1 }],
    ['the piece has down', 'C4:1 r:3', { moves: { sustain: [1, 1] } }],
  ])(
    'makes no noise with a pedal that %s from before its phrase on',
    async (_, play, more, params) => expect(await noiseIn(play, more, params)).toBeLessThan(-50),
  )

  it('makes the noise of one that goes down in its phrase, also after a long rest', async () => {
    expect(await noiseIn('C4:1 r:3', { pedal: 'bars' })).toBeGreaterThan(-30)
    // By the last bar its strings have died away, so what comes there is rendered apart.
    const rested = `C4:1 r:3 | ${'r:4 | '.repeat(6)}C4:4`
    const pedal = [0, 29].map((beat, depth) => [beat, depth])
    expect(await noiseIn(rested, { pedal })).toBeGreaterThan(-30)
  })

  it('is left as it was where no foot is on it and nothing moves it over the whole piece', async () => {
    const document = piece('a', { sound: 'felt-piano', params: { sustain: 1 } })
    const { played, courses } = await planMusic(await pieceOf(document))
    expect(downAlready(played[0], courses, [])).toEqual([played[0], courses])
  })

  it('is over with its phrase, whatever the foot does in the next', async () => {
    const document = piece('a b', { sound: 'felt-piano', pedal: 'bars' })
    const b = { bars: 4, play: { keys: 'F4:1 r:3 | A4:1 r:3 | F4:1 r:3 | A4:1 r:3' } }
    const { a } = document.sections as JsonObject
    const [first] = tailsOf(await madeOf({ ...document, sections: { a, b } }))
    expect(first).toBeLessThan(2)
  })
})

describe('a sting under a pedal', () => {
  it('is told of where that has it ring for long, since the music stays back for it', async () => {
    const saidWith = async (pedal?: JsonValue): Promise<readonly string[]> => {
      const its = {
        ...{ feel: STRICT, tempo: 240, form: 'a' },
        parts: { keys: { sound: 'tine-piano', ...(pedal !== undefined && { pedal }) } },
        sections: { a: { bars: 1, play: { keys: 'C5:4' } } },
      }
      const { things } = await thingsOf({ format: 1, stings: { won: { piece: its } } }, hostOf())
      return (await things[0].make()).said
    }
    expect(await saidWith('chords')).toEqual([
      expect.stringMatching(/^It rings on for \d\.\d s after its last bar, and the music stays/),
    ])
    expect(await saidWith([0, [4, 0]])).toEqual([])
    expect(await saidWith()).toEqual([])
  })
})
