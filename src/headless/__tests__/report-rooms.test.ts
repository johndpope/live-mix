// How loud the rooms of a piece are beside what is played, and what of it still
// comes half a second later. It is told from how each part was tried in its
// rooms and from a knock on each of them, so here it is held against the sound: a
// tenth of a second of noise is struck every two seconds, once with a room and
// once without, and what the two differ by is what the room gave back. Then it is
// struck without a rest, and stops half a second before it is listened to.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { gainOf, hear } from '../piece/series'
import { type RenderedPiece, renderPiece } from '../piece/render'
import { reportPiece } from '../report'
import { type RoomReport } from '../report/types'
import { heardPiece } from '../report/heard'
import { measureSound } from '../report/measure'
import { aroundOf, type Around, besidePlayed, type GivenBack, roomsSaid } from '../report/rooms'
import { hiss, recording, STRICT, take, tone } from './piece-support'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

// --- Out of rows ----------------------------------------------------------------------

const ROWS = 40
const steady = (power: number): Float64Array => new Float64Array(ROWS).fill(power)

/** What a room gives back that is the same in each tenth of a second. */
const back = (part: string, all: Float64Array, late: Float64Array): GivenBack => ({
  ...{ space: 'room', part, all, late },
  anew: () => back(part, all, late),
})
const around = (played: Float64Array, ...rooms: readonly GivenBack[]): Around => ({
  ...{ played, rooms, echoes: [], round: false },
})

describe('how loud the rooms are, out of tenths of a second', () => {
  it('has all that comes back and what is late of it, beside what is played', () => {
    const all = around(steady(1), back('keys', steady(0.05), steady(0.001)))
    expect(roomsSaid(all)).toEqual({ all: -13, late: -30, space: 'room', part: 'keys' })
  })

  it('is a mean of moments in dB, so that one stretch that is drowned does not rule the rest', () => {
    const late = steady(0.001).fill(1, 30)
    const beside = besidePlayed(around(steady(1)), [back('keys', late, late)])
    // A quarter of it is at 0 dB and the rest at -30. As a sum it would be -6 dB.
    expect(beside?.late).toBeCloseTo((-30 * 27 + 0 * 10) / 40, -1)
  })

  it('counts no moment for less than -40 dB or more than 20', () => {
    const [gone, over] = [steady(1e-9), steady(1)]
    expect(roomsSaid(around(steady(1), back('keys', gone, gone)))?.late).toBe(-40)
    // Something is struck once, and then there is nothing but the room.
    const once = new Float64Array(ROWS)
    once[0] = 1
    expect(roomsSaid(around(once, back('keys', over, over)), 10)?.late).toBe(20)
  })

  it('takes a rest for no softer than 70 dB beside the loudest, so that it still says how soft the room is', () => {
    const once = new Float64Array(ROWS).fill(1, 0, 4)
    // What comes back at once is 20 dB under what was played, and what is late 60 dB.
    const its = around(once, back('keys', steady(0.01), steady(1e-6)))
    expect(roomsSaid(its, 10)?.late).toBeCloseTo(10, 0)
  })

  it('leaves out what is 30 dB softer than the loudest of it', () => {
    const played = steady(1).fill(1e-4, 20)
    const late = steady(0.01).fill(1e-4, 20)
    // In the soft half the room is as loud as what is played there.
    expect(roomsSaid(around(played, back('keys', late, late)))?.late).toBeCloseTo(-20, 0)
    expect(roomsSaid(around(played, back('keys', late, late)), 24)).toBeUndefined()
  })

  it('names the part that gives most of what is late, and not of all', () => {
    const [much, little] = [steady(0.5), steady(0.01)]
    const both = around(steady(1), back('stabs', much, little), back('bells', little, steady(0.02)))
    expect(roomsSaid(both)?.part).toBe('bells')
  })
})

// --- Against the sound ----------------------------------------------------------------

const burst = hiss(0.5)
/** Eight beats of 120 a minute, each a tone of its own that lasts until the next. */
const SCALE = recording('scale', {
  seconds: 4,
  loop: { seconds: 4, tempo: 120, beats: 8, hits: false },
  takes: () => Promise.resolve([take(4, (sec) => tone(220 + 55 * Math.floor(2 * sec), 0.3)(sec))]),
})
const reporter = new Reporter(
  recording('knock', { seconds: 0.1, takes: () => Promise.resolve([take(0.1, burst)]) }),
  SCALE,
)

/** A tenth of a second of noise every 2.1 seconds, seven beats of 200 a minute, sent to some spaces. */
const knocks = (spaces: JsonObject, send: JsonObject, moves: JsonObject = {}): JsonObject => ({
  ...{ tempo: 200, meter: '7/4', feel: STRICT, mix: { loudness: -30 } },
  parts: { knock: { sound: 'knock', role: 'effect', send } },
  spaces,
  sections: { A: { bars: 6, play: { knock: 'C4:1 r:6' }, moves } },
})
/** How many tenths of a second lie from one to the next. */
const EVERY = 21

/** The sound of a piece as loud as its parts were put together, before the whole was turned up. */
const unturned = ({ audio, gainDb }: RenderedPiece): PlanarAudio => ({
  ...audio,
  channels: audio.channels.map((channel) => channel.map((each) => each / gainOf(gainDb))),
})

const sum = (of: ArrayLike<number>, from: number, to: number): number =>
  Array.from(of)
    .slice(from, to)
    .reduce((all, each) => all + each, 0)
const inDb = (power: number): number => 10 * Math.log10(power)

/**
 * What comes back from half a second after a stroke until the next one, beside
 * that stroke, in dB: in the sound itself, and by the figure of the report. It is
 * the fourth stroke, by which the room has filled.
 */
async function lateOf(
  spaces: JsonObject,
  send: JsonObject,
  moves: JsonObject = {},
): Promise<[heard: number, said: number]> {
  const [bare, made] = [
    await reporter.of(knocks({}, {}, moves)),
    await reporter.of(knocks(spaces, send, moves)),
  ].map((each) => ({ ...each, sound: unturned(each.rendered) }))
  const room = {
    ...made.sound,
    channels: made.sound.channels.map((channel, at) =>
      channel.map((each, n) => each - (bare.sound.channels[at][n] ?? 0)),
    ),
  }
  const [from, to] = [3 * EVERY + 5, 4 * EVERY]
  const stroke = sum(hear(bare.sound).power, 3 * EVERY, 3 * EVERY + 3)
  const measures = measureSound({ audio: made.rendered.audio, closely: true })
  const { played, rooms } = aroundOf(heardPiece(made.rendered, made.document, measures))
  const said = rooms.reduce((all, { late }) => all + sum(late, from, to), 0)
  return [
    inDb(sum(hear(room).power, from, to) / stroke),
    inDb(said / sum(played, 3 * EVERY, 3 * EVERY + 3)),
  ]
}

const plate = (decay: number): JsonObject => ({ device: 'plate-reverb', params: { decay } })
const hall = (params: JsonObject): JsonObject => ({ device: 'hall-reverb', params })

describe('what a room gives back half a second after a short note, and later', () => {
  it.each<[string, JsonObject, JsonObject]>([
    ['a short room', { room: { device: 'expanse', params: { decay: 0.8 } } }, { room: -10 }],
    ['a long room', { room: { device: 'expanse', params: { decay: 6 } } }, { room: -10 }],
    ...[0, 0.3, 0.5, 0.7, 0.85, 1].map((decay): [string, JsonObject, JsonObject] => [
      `a plate at ${decay}`,
      { room: plate(decay) },
      { room: -10 },
    ]),
    [
      'a hall that waits for 100 ms',
      { room: hall({ preDelay: 100, lowDecay: 2, midDecay: 2 }) },
      { room: -8 },
    ],
    [
      'a hall with a delay before it',
      { room: { device: 'delay', params: { time: 0.2, feedback: 0.2 }, effects: ['hall-reverb'] } },
      { room: -10 },
    ],
    [
      'two rooms at once',
      { small: plate(0.3), large: hall({ lowDecay: 3, midDecay: 3 }) },
      { small: -8, large: -14 },
    ],
  ])('is as the sound has it: %s', async (_, spaces, send) => {
    const [heard, said] = await lateOf(spaces, send)
    expect(Math.abs(said - heard)).toBeLessThan(1)
  })

  it('is as the sound has it where the whole is silenced within that note and is back while the room still rings', async () => {
    // It falls 0.05 s into the fourth note, and comes back 0.6 s later.
    const still: JsonValue = [
      [21.17, 0],
      [21.17, -80],
      [23.17, -80],
      [23.17, 0],
    ]
    const [heard, said] = await lateOf({ room: plate(0.7) }, { room: -10 }, { 'mix.level': still })
    expect(Math.abs(said - heard)).toBeLessThan(1)
  })
})

describe('what a room gives back of a part that never rests', () => {
  /** A tenth of a second of noise on each sixteenth of 150 beats a minute, for so many bars, and then for two more or not. */
  const rolling = (room: JsonObject, bars: number, goesOn: boolean): JsonObject => ({
    ...{ tempo: 150, feel: STRICT, mix: { loudness: -30 }, form: 'A B' },
    parts: { knock: { sound: 'knock', role: 'effect', send: { room: -10 } } },
    spaces: { room },
    sections: {
      A: { bars, play: { knock: { steps: 'x'.repeat(16) } } },
      B: { bars: 2, play: goesOn ? { knock: { steps: 'x'.repeat(16) } } : {} },
    },
  })
  /** How far what is said to be late is from what is heard half a second after the last stroke of so many bars, in dB. */
  const offAfter = async (room: JsonObject, bars: number): Promise<number> => {
    const last = 16 * bars - 1
    const of = async (goesOn: boolean) => {
      const { rendered, document } = await reporter.of(rolling(room, bars, goesOn))
      const measures = measureSound({ audio: rendered.audio, closely: true })
      const { played, rooms } = aroundOf(heardPiece(rendered, document, measures))
      return { rendered, said: rooms[0].late[last + 5] / played[last], stroke: played[last] }
    }
    const [{ said }, stops] = [await of(true), await of(false)]
    return inDb(said) - inDb(hear(stops.rendered.audio).power[last + 5] / stops.stroke)
  }

  // What comes back of one stroke is heard under all that follow, so nobody hears how old it is.
  // By what was heard alone the first three came out 9 to 16 dB too loud.
  it.each<[string, JsonObject]>([
    // What this one gives back swings by 4 dB, so it is a mean over three places.
    ['a room of 1.2 s', { device: 'fdn-reverb', params: { decay: 1.2 } }],
    ['a plate', plate(0.4)],
    ['a hall', hall({ lowDecay: 1.8, midDecay: 1.5 })],
    ['a room that rings for five seconds', { device: 'expanse', params: { decay: 5 } }],
  ])('is as late as in the sound, where it stops half a second before: %s', async (_, room) => {
    const off: number[] = []
    for (const bars of [3, 4, 5]) off.push(await offAfter(room, bars))
    expect(Math.abs(off.reduce((all, each) => all + each, 0) / off.length)).toBeLessThan(1.5)
  })
})

describe('what a room gives back of the end of a piece that goes round', () => {
  it('is as the sound has it, at the start of the piece', async () => {
    /** Two seconds with one stroke, three tenths before their end. */
    const last = {
      ...knocks({ room: plate(0.5) }, { room: -10 }),
      sections: { A: { bars: 1, play: { knock: 'r:6 C4:1' } } },
    }
    const madeOf = async (piece: JsonObject): Promise<[heard: number, said: number]> => {
      const { rendered, document } = await reporter.of(piece)
      const measures = measureSound({ audio: rendered.audio, closely: true })
      const { rooms } = aroundOf(heardPiece(rendered, document, measures))
      // From half a second after the stroke until it comes again there is nothing but the room.
      const [from, to] = [2, 17]
      return [sum(measures.power, from, to), sum(rooms[0].late, from, to)]
    }
    const [heard, said] = await madeOf({ ...last, loop: true })
    expect(Math.abs(inDb(said / heard))).toBeLessThan(1)
    expect(await madeOf(last)).toEqual([0, 0])
  })
})

// --- What is a room, and what is late ----------------------------------------------------

/** Four bars of short chords, with some spaces that they are sent to. */
const stabs = (spaces: JsonObject, send: JsonObject): JsonObject => ({
  ...{ tempo: 96, key: 'C minor', feel: STRICT, spaces },
  parts: { stabs: { sound: 'fm-glass', role: 'chords', send } },
  sections: { A: { bars: 4, play: { stabs: '[C4 Eb4 G4] r [C4 Eb4 G4] r' } } },
})
const roomsOf = async (piece: JsonObject): Promise<RoomReport | undefined> =>
  (await reporter.of(piece)).report.piece?.rooms

describe('what counts as a room', () => {
  const PLATE = plate(0.7)

  it('is told for the piece and for each section, with the space and the part that give most of it', async () => {
    const { report } = await reporter.of({
      ...stabs({ room: PLATE }, { room: -10 }),
      form: 'A B',
      sections: {
        A: { bars: 2, play: { stabs: '[C4 Eb4 G4] r [C4 Eb4 G4] r' } },
        B: { bars: 2, play: { stabs: '[C4 Eb4 G4]:4' }, moves: { 'room.level': -20 } },
      },
    })
    const [a, b] = (report.piece?.sections ?? []).map(({ rooms }) => rooms)
    expect(report.piece?.rooms).toMatchObject({ space: 'room', part: 'stabs' })
    expect(a?.late).toBeGreaterThan((b?.late ?? 0) + 10)
  })

  it('gets a part as it is before the effects of its group, whatever those take from it', async () => {
    /** Chords over a low note, in one group. How loud they are behind that, and how loud their room is, in dB. */
    const behind = async (effects: JsonValue): Promise<[played: number, late: number]> => {
      const { parts, sections, ...song } = stabs({ room: PLATE }, { room: -10 })
      const { A } = sections as { A: { bars: number; play: JsonObject } }
      const { rendered, document } = await reporter.of({
        ...{ ...song, groups: { band: { effects } } },
        parts: {
          stabs: { ...((parts as JsonObject).stabs as JsonObject), group: 'band' },
          low: { sound: 'sub-bass', group: 'band' },
        },
        sections: { A: { ...A, play: { ...A.play, low: 'C2:16' } } },
      })
      const measures = measureSound({ audio: rendered.audio, closely: true })
      const heard = heardPiece(rendered, document, measures)
      const [{ late }] = aroundOf(heard).rooms
      const [{ power }] = heard.masking.parts
      const up = gainOf(rendered.gainDb) ** 2
      return [inDb(sum(power, 0, 100) / up), inDb(sum(late, 0, 100) / up)]
    }
    const [open, shut] = [
      await behind([]),
      await behind([{ device: 'auto-filter', params: { type: 'Lowpass', cutoffHz: 120 } }]),
    ]
    expect(open[0] - shut[0]).toBeGreaterThan(6)
    expect(Math.abs(open[1] - shut[1])).toBeLessThan(0.5)
  })

  it('is not told of a piece that was made only for its sound', async () => {
    const { rendered, document } = await reporter.of(stabs({ room: PLATE }, { room: -10 }))
    const { piece } = rendered.prepared
    const sound = await renderPiece(piece, { sliceMs: 0, onlySound: true })
    expect(sound.audio).toEqual(rendered.audio)
    await expect(reportPiece(sound, document)).rejects.toThrow(
      'how long its spaces ring is not known of a piece made only for its sound',
    )
  })

  it('is no echo, and nothing is told of a piece that has nothing else', async () => {
    expect(await roomsOf(stabs({ echo: 'tape-echo' }, { echo: -6 }))).toBeUndefined()
    const [alone, both] = [
      await roomsOf(stabs({ room: PLATE }, { room: -10 })),
      await roomsOf(stabs({ room: PLATE, echo: 'tape-echo' }, { room: -10, echo: -6 })),
    ]
    expect(both).toEqual(alone)
  })

  it('is no second way for the same sound: what comes out of one is played at once', async () => {
    const DRIVEN = { device: 'low-bitrate', effects: ['compressor'] }
    expect(await roomsOf(stabs({ driven: DRIVEN }, { driven: 0 }))).toBeUndefined()
    const [alone, both] = [
      await roomsOf(stabs({ room: PLATE }, { room: -10 })),
      await roomsOf(stabs({ room: PLATE, driven: DRIVEN }, { room: -10, driven: 0 })),
    ]
    // Twice as much is played beside the same room.
    expect((alone?.all ?? 0) - (both?.all ?? 0)).toBeGreaterThan(2)
    expect((alone?.all ?? 0) - (both?.all ?? 0)).toBeLessThan(4)
  })
})

describe('what comes back of a sound that is held', () => {
  /** Eight bars of four seconds, all of them held. */
  const held = (parts: JsonObject, play: JsonObject, room: JsonObject): JsonObject => ({
    ...{ tempo: 60, key: 'C major', parts, spaces: { room } },
    sections: { A: { bars: 8, chords: 'C | C | Am | Am | F | F | G | G', play } },
  })
  const send = { room: -8 }
  const CHORDS = { follow: 'chords' }

  it.each<[string, JsonObject]>([
    [
      'an organ whose chords last eight seconds in a hall',
      held({ organ: { sound: 'organ', role: 'pad', send } }, { organ: CHORDS }, hall({})),
    ],
    [
      'one drone in a room that rings for 20 s',
      held(
        { low: { sound: 'drone', role: 'pad', send } },
        { low: 'C3:32' },
        { device: 'expanse', params: { decay: 20 } },
      ),
    ],
  ])('is not late while the note is held: %s', async (_, piece) => {
    const { report } = await reporter.of(piece)
    const { all = 0, late = 0 } = report.piece?.rooms ?? {}
    expect(all).toBeGreaterThan(-10)
    expect(late).toBeLessThan(-33)
  })

  it('is late where a recording plays, since nothing says when what is in it changes', async () => {
    const its = await roomsOf({
      ...{ tempo: 120, feel: STRICT, spaces: { room: hall({}) } },
      parts: { tune: { sound: SCALE.id, send } },
      sections: { A: { bars: 4, play: { tune: { cut: '0-4 | 4-8 | 0-4 | 4-8' } } } },
    })
    expect(its?.late).toBeGreaterThan(-20)
  })

  it('is late where the next chord comes, and where the sound has died away under its key', async () => {
    const often = { chords: 'C | Am | F | G | C | Am | F | G' }
    const choir = held(
      { choir: { sound: 'choir', send } },
      { choir: CHORDS },
      { device: 'haze', params: { decay: 12 } },
    )
    const [changes, struck] = [
      await roomsOf({
        ...choir,
        sections: { A: { bars: 8, ...often, play: { choir: CHORDS } } },
      }),
      await roomsOf(held({ piano: { sound: 'felt-piano', send } }, { piano: CHORDS }, hall({}))),
    ]
    expect(changes?.late).toBeGreaterThan(-24)
    expect(struck?.late).toBeGreaterThan(-20)
  })
})
