// A part as it is in the finished file: what was heard of it where it was
// rendered, under its level, its moves, its place between left and right and
// what it steps back for. It has to be what is measured of that part alone.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { bandsOf, BANDS } from '../piece/bands'
import { mixOf } from '../piece/mix'
import { type RenderedPiece, renderPiece } from '../piece/render'
import { gainOf, hear, loudnessOf } from '../piece/series'
import { weighed } from '../report/ear'
import { type PartRows, rowsOf, withItsSpaces } from '../report/rows'
import { NOT_HEARD, rounded } from '../report/say'
import { click, hiss, pieceOf, recording, STRICT, take, tone } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const HISS = recording(
  'hiss',
  { seconds: 6, loop: 'bed', takes: () => Promise.resolve([take(6, hiss(0.05))]) },
  { role: 'texture' },
)
const CLACK = recording(
  'clack',
  { seconds: 0.01, takes: () => Promise.resolve([take(0.01, click(0.1))]) },
  { role: 'percussion' },
)
/** A tone of a second with an end to it: at its own note, and as something that is struck. */
const ringing = (gain: number) => ({
  seconds: 1,
  takes: () =>
    Promise.resolve([take(1, (sec) => tone(440, gain)(sec) * Math.min(1, 20 * (1 - sec)))]),
})
const RING = recording('ring', { ...ringing(0.1), note: 69 })
const KNOCK = recording('knock', ringing(0.1))
/** The first of them turned over: where the two meet, the one takes away from the other. */
const TURNED = recording('turned', { ...ringing(-0.1), note: 69 })
/** Less than half a second of noise with an end to it. A tone would be louder or softer by how it meets what comes back of it. */
const PUFF = recording(
  'puff',
  {
    seconds: 0.4,
    takes: () => {
      const noise = hiss(0.2)
      return Promise.resolve([take(0.4, (sec) => noise() * Math.min(1, 20 * (0.4 - sec)))])
    },
  },
  { role: 'percussion' },
)
/** An echo that gives back nothing for more than a second. */
const LATE = { device: 'tape-echo', preset: 'Long dark trail' }
/** One that gives it back after three seconds, and half as high once more after six. */
const SLOW = {
  device: 'delay',
  params: { timeSec: 3.2, feedback: 0.5, damping: 20_000, mix: 0.5 },
}
const LOUDER = { device: 'utility', params: { gainDb: 9 } }
/** Whatever goes into it comes out about as loud. */
const LEVELS = { device: 'generations', params: { hiss: 0 } }

const made = async (document: JsonObject, sampleRate?: number): Promise<RenderedPiece> =>
  renderPiece(
    await pieceOf(
      { feel: STRICT, mix: { loudness: -30 }, ...document },
      ...[HISS, CLACK, RING, KNOCK, TURNED, PUFF],
    ),
    { sliceMs: 0, sampleRate },
  )

const rowsIn = (rendered: RenderedPiece): PartRows[] => rowsOf(rendered, bandsOf(rendered.audio))

/** The rows of a part, and what is measured of it when it is alone in the file. */
async function beside(rendered: RenderedPiece, name: string) {
  const rows = rowsIn(rendered).find(({ part }) => part.part.name === name)
  if (!rows) throw new Error(`no part is named ${name}`)
  const alone = await mixOf(
    rendered.prepared,
    rendered.parts.map((part) => (part.part.name === name ? part : { ...part, sounds: [] })),
    { sliceMs: 0 },
  )
  const gain = gainOf(rendered.gainDb)
  const audio = {
    ...alone,
    channels: alone.channels.map((channel) => channel.map((x) => x * gain)),
  }
  return { rows, power: hear(audio).power, bands: bandsOf(audio) }
}

/** A low part and a softer high one, each with a tone in every bar, behind these effects over the whole. */
const lowAndBell = (...effects: JsonValue[]): Promise<RenderedPiece> =>
  made({
    parts: { low: 'ring', bell: { sound: 'ring', level: -6 } },
    sections: {
      A: {
        bars: 4,
        play: { low: 'A2:4 | D3:4 | E3:4 | A2:4', bell: 'A4:4 | D5:4 | B4:4 | A4:4' },
      },
    },
    mix: { loudness: -30, effects },
  })

/** How far two rows of numbers lie apart at most, in dB, where the second is no more than so far under its most. */
function apart(one: ArrayLike<number>, other: ArrayLike<number>, under = 30): number {
  const least = Math.max(...Array.from(other)) * 10 ** (-under / 10)
  return Array.from({ length: Math.min(one.length, other.length) }, (_, at) =>
    other[at] < least ? 0 : Math.abs(10 * Math.log10(one[at] / other[at])),
  ).reduce((furthest, each) => Math.max(furthest, each), 0)
}

/** How strong each band is over the whole of it. */
const spreadOf = (bands: Float32Array): number[] =>
  Array.from({ length: BANDS }, (_, band) =>
    bands.reduce((sum, power, at) => (at % BANDS === band ? sum + power : sum), 0),
  )
const all = (power: ArrayLike<number>): number[] => [
  Array.from(power).reduce((sum, each) => sum + each, 0),
]
/** How strong it is in each tenth of a second, as the ear weighs it. */
const inTime = (bands: Float32Array): number[] =>
  Array.from({ length: bands.length / BANDS }, (_, row) => weighed(bands, row))
const withWet = ({ bands, wet }: PartRows): Float32Array =>
  bands.map((power, at) => power + wet[at])

describe('a part in the finished piece', () => {
  it('is as loud as it is measured alone, with its moves and its place', async () => {
    const rendered = await made({
      parts: {
        wind: { sound: 'hiss', level: -3, pan: 0.5 },
        bell: { sound: 'ring', pan: -1 },
      },
      sections: {
        A: {
          bars: 4,
          play: { wind: { hold: true }, bell: 'A4:2 A4:2 | r:4 | A4:4 | r:4' },
          moves: { 'wind.level': [-20, 0], 'wind.pan': [-1, 1], 'mix.level': [0, -10] },
        },
      },
    })
    for (const name of ['wind', 'bell']) {
      const { rows, power, bands } = await beside(rendered, name)
      expect(rows.sounds).toBe(true)
      expect(apart(rows.power, power), name).toBeLessThan(0.6)
      expect(apart(spreadOf(rows.bands), spreadOf(bands)), name).toBeLessThan(0.6)
    }
  })

  it('is as loud as it is measured alone where the mix steps in the midst of a tenth of a second', async () => {
    // At this tempo two bars are over 34 hundredths into one. The wind is held over that, and the bell comes in there.
    const wind = { hold: true }
    const rendered = await made({
      ...{ tempo: 122, parts: { wind: 'hiss', bell: 'ring' }, form: 'A B' },
      sections: {
        A: { bars: 2, play: { wind } },
        B: { bars: 2, play: { wind, bell: 'A4:8' }, moves: { 'mix.level': -40 } },
      },
    })
    for (const name of ['wind', 'bell']) {
      const { rows, power } = await beside(rendered, name)
      expect(apart(all(rows.power), all(power)), name).toBeLessThan(1)
      expect(apart(rows.power.slice(39, 40), power.slice(39, 40)), name).toBeLessThan(3)
    }
  })

  it('steps back for the strokes of another one, and is said to', async () => {
    const rendered = await made({
      parts: {
        wind: { sound: 'hiss', duck: { by: 'clacks', down: 20, back: 1 } },
        clacks: 'clack',
      },
      sections: {
        A: { bars: 2, play: { wind: { hold: true }, clacks: { steps: 'x...x...x...x...' } } },
      },
    })
    const { rows, power } = await beside(rendered, 'wind')
    // It falls in a few thousandths of a second, which one row of ten in a second cannot follow.
    expect(apart(rows.power, power)).toBeLessThan(2.5)
    expect(apart(all(rows.power), all(power))).toBeLessThan(0.3)
    expect(rows.moved).toBeCloseTo(0, 5)
    expect(rows.ducked).toBeLessThan(-4)
    expect(rows.ducked).toBeGreaterThan(-10)
  })

  it('is as loud as ever where what it steps back for never strikes', async () => {
    const rendered = await made({
      parts: {
        wind: { sound: 'hiss', duck: { by: 'clacks', down: 20, back: 1 } },
        clacks: 'clack',
      },
      sections: { A: { bars: 2, play: { wind: { hold: true } } } },
    })
    const { rows, power } = await beside(rendered, 'wind')
    expect(apart(rows.power, power)).toBeLessThan(0.6)
    expect(rows.ducked).toBeCloseTo(0, 5)
  })

  it('tells what its moves took from what its level did', async () => {
    const rendered = await made({
      parts: { wind: { sound: 'hiss', level: -4 }, bell: 'ring' },
      sections: {
        A: { bars: 2, play: { wind: { hold: true }, bell: 'A4:4 | A4:4' } },
        B: { like: 'A', moves: { 'wind.level': -24 } },
      },
      form: 'A B',
    })
    const [wind, bell] = rowsIn(rendered)
    // Half of the time it is 24 dB softer: that leaves it half its power.
    expect(wind.moved).toBeCloseTo(-3, 0)
    expect(bell.moved).toBeCloseTo(0, 5)
    expect(wind.levelAt(5)).toBeCloseTo(gainOf(-4), 3)
    expect(wind.levelAt(60)).toBeCloseTo(gainOf(-28), 3)
  })

  it('knows what its moves and stepping back take of it together, also where each does so in turn', async () => {
    const rendered = await made({
      parts: {
        wind: { sound: 'hiss', level: -4, duck: { by: 'clacks', down: 30, back: 4 } },
        clacks: { sound: 'clack', level: -3 },
      },
      sections: {
        A: { bars: 2, play: { wind: { hold: true } }, moves: { 'wind.level': -24 } },
        B: { bars: 2, play: { wind: { hold: true }, clacks: { steps: 'x...x...x...x...' } } },
      },
      form: 'A B',
    })
    const { rows, power } = await beside(rendered, 'wind')
    expect(apart(all(rows.power), all(power))).toBeLessThan(0.3)
    // By itself each takes half its power, since it leaves it alone for the other half.
    expect(rows.moved).toBeCloseTo(-3, 0)
    expect(rows.ducked).toBeCloseTo(-3, 0)
    const half = Math.floor(rows.made.length / 2)
    const [ofMoves, ofDucking] = [rows.takenIn(0, half), rows.takenIn(half, 2 * half)]
    expect(ofMoves).toBeCloseTo(24, 0)
    expect(ofDucking).toBeGreaterThan(20)
    const left = (10 ** (-ofMoves / 10) + 10 ** (-ofDucking / 10)) / 2
    expect(rows.takenIn(0, 2 * half)).toBeCloseTo(-10 * Math.log10(left), 0)
    // And nothing is taken from one that rests all along.
    const clacks = rowsIn(rendered)[1]
    expect(Math.max(...clacks.made.subarray(0, 10))).toBe(0)
    expect(clacks.takenIn(0, 10)).toBeCloseTo(0, 5)
  })

  it('goes up and down with its group, which is counted among its moves and not in its level', async () => {
    const rendered = await made({
      parts: {
        wind: { sound: 'hiss', level: -3, group: 'air' },
        bell: 'ring',
      },
      groups: { air: { effects: ['utility'], level: -5 } },
      sections: {
        A: { bars: 2, play: { wind: { hold: true }, bell: 'A4:4 | A4:4' } },
        B: { like: 'A', moves: { 'air.level': -24 } },
      },
      form: 'A B',
    })
    const { rows, power } = await beside(rendered, 'wind')
    expect(apart(rows.power, power)).toBeLessThan(0.6)
    expect(rows.moved).toBeCloseTo(-3, 0)
    expect([rows.levelAt(5), rows.levelAt(60)]).toEqual([gainOf(-3), gainOf(-3)])
  })

  it.each<[string, JsonValue, JsonObject[]]>([
    ['at once', 'hall-reverb', []],
    ['late', LATE, []],
    ['late, and turned up with the whole', LATE, [LOUDER]],
  ])(
    'is given back by a space when that does, here %s, and by none it is not sent to',
    async (_, space, effects) => {
      const strokes = { steps: 'x......x........|................' }
      const rendered = await made({
        parts: { puff: { sound: 'puff', send: { space: -3 } }, wind: 'hiss' },
        spaces: { space },
        sections: { A: { bars: 2, play: { puff: strokes, wind: { hold: true } } } },
        mix: { loudness: -30, effects },
      })
      const { rows, bands } = await beside(rendered, 'puff')
      expect(apart(inTime(withWet(rows)), inTime(bands), 10)).toBeLessThan(1)
      expect(Math.max(...rowsIn(rendered)[1].wet)).toBe(0)
    },
  )

  it('is given back as loud as the space and the whole are by then', async () => {
    const rendered = await made({
      parts: { puff: { sound: 'puff', send: { echo: 0 } }, wind: 'hiss' },
      spaces: { echo: { ...LATE, level: 3 } },
      sections: {
        A: { bars: 1, play: { puff: { steps: '............x...' }, wind: { hold: true } } },
        B: {
          ...{ bars: 1, play: { wind: { hold: true } } },
          moves: { 'echo.level': -6, 'mix.level': -9 },
        },
      },
      form: 'A B',
    })
    const { rows, bands } = await beside(rendered, 'puff')
    // It is struck in the first two seconds, and comes back in the next two.
    const next = (each: Float32Array): number[] => inTime(each).slice(20)
    expect(apart(next(withWet(rows)), next(bands), 10)).toBeLessThan(1)
  })

  it('is given back no louder where the mix steps up in the midst of a tenth of a second', async () => {
    // At this tempo two bars are over 67 hundredths into one.
    const wind = { hold: true }
    const rendered = await made({
      ...{ tempo: 121, parts: { wind: { sound: 'hiss', send: { hall: 0 } } } },
      ...{ spaces: { hall: 'hall-reverb' }, form: 'A B' },
      sections: {
        A: { bars: 2, play: { wind }, moves: { 'mix.level': -40 } },
        B: { bars: 2, play: { wind } },
      },
    })
    const { rows, bands } = await beside(rendered, 'wind')
    expect(apart(all(inTime(withWet(rows))), all(inTime(bands)))).toBeLessThan(1)
  })

  /** Tones that are each held in a hall which gives back as much as it is sent, and what is in the file. */
  const inHall = async (...notes: readonly string[]) => {
    const bells = <T>(of: (note: string) => T): Record<string, T> =>
      Object.fromEntries(notes.map((note, n) => [`bell ${n + 1}`, of(note)]))
    const beats = [0, 1, 2, 3, 4, 5]
    const rendered = await made({
      parts: bells(() => ({ sound: 'ring', role: 'pad', send: { hall: 0 } })),
      spaces: { hall: 'hall-reverb' },
      sections: {
        A: { bars: 2, play: bells((note) => ({ notes: beats.map((beat) => [beat, 2, note]) })) },
      },
    })
    const file = bandsOf(rendered.audio)
    /** What is told of all of them if the file had so many times as much in it. */
    const told = (times: number): Float32Array => {
      const rows = rowsOf(
        rendered,
        file.map((power) => power * times),
      ).map(withWet)
      return file.map((_, at) => rows.reduce((sum, each) => sum + each[at], 0))
    }
    return { file, told }
  }

  it.each([
    ['louder', 'F#5'],
    ['softer', 'A3'],
  ])('is %s where a tone meets what a space gives back of it, as here', async (_, note) => {
    const { file, told } = await inHall(note)
    // The two by themselves are up to 1.7 dB off here.
    expect(apart(inTime(told(1)), inTime(file), 10)).toBeLessThan(0.6)
  })

  it('comes with the other one to what is in the file where two parts in one band do that', async () => {
    const { file, told } = await inHall('A3', 'G#3')
    expect(apart(inTime(told(1)), inTime(file), 10)).toBeLessThan(0.2)
  })

  it('has no more than half of what the two could make of each other from what no part explains', async () => {
    const { told } = await inHall('F#5')
    const [most, least] = [told(100), told(0)]
    // By themselves the two come to what lies in the middle.
    const parts = Array.from(most, (each, at) => each / ((each + least[at]) / 2)).filter(
      Number.isFinite,
    )
    // Alike and in step they could make 3 dB of it, and out of step nothing at all.
    expect(Math.max(...parts)).toBeGreaterThan(1.45)
    expect(Math.max(...parts)).toBeLessThan(1.501)
  })

  it.each([
    // The mix is brought to its loudness behind it, so the file has none of this gain.
    ['turns all of it up', LOUDER],
    [
      'lifts the band that a part lies in',
      { device: 'parametric-eq', params: { band1Freq: 440, band1Gain: 12 } },
    ],
  ])('is as loud as it is measured alone where an effect over the whole %s', async (_, effect) => {
    const rendered = await made({
      parts: { wind: 'hiss', bell: { sound: 'ring', level: -12 } },
      sections: { A: { bars: 2, play: { wind: { hold: true }, bell: 'A4:4 | A4:4' } } },
      mix: { loudness: -30, effects: [effect] },
    })
    for (const name of ['wind', 'bell']) {
      const { rows, power, bands } = await beside(rendered, name)
      expect(apart(all(rows.power), all(power)), name).toBeLessThan(1.2)
      expect(apart(spreadOf(rows.bands), spreadOf(bands)), name).toBeLessThan(1.2)
    }
  })

  it.each<[string, JsonValue]>([
    ['a reverb', 'plate-reverb'],
    ['an echo', LATE],
    ['a slow echo', SLOW],
  ])(
    'has what %s over the whole gives back of it, and nothing of what it gives back of another',
    async (_, effect) => {
      // The soft one is struck while the loud one is still given back.
      const play = { puff: { steps: 'x.......x.......' }, soft: { steps: '....x.......x...' } }
      const rendered = await made({
        parts: { puff: 'puff', soft: { sound: 'puff', level: -30 } },
        sections: { A: { bars: 2, play } },
        mix: { loudness: -30, effects: [effect] },
      })
      for (const name of ['puff', 'soft']) {
        const { rows, power, bands } = await beside(rendered, name)
        expect(apart(all(rows.power), all(power)), name).toBeLessThan(1)
        // What comes back can lie on the edge between two rows, and is told of in one of them.
        expect(apart(inTime(withWet(rows)), inTime(bands), 10), name).toBeLessThan(2.5)
        expect(apart(spreadOf(withWet(rows)), spreadOf(bands), 20), name).toBeLessThan(2)
      }
    },
  )

  it('is told of in the file alone where it is heard in that, also beside one that is not', async () => {
    // The file is over before the second section, so nothing is said of what the level does there.
    const play = { bell: 'A4:4 | A4:4' }
    const rendered = await made({
      parts: { bell: 'ring', lost: { sound: 'ring', level: -60 } },
      sections: {
        A: { bars: 2, play },
        B: {
          ...{ bars: 2, play: { ...play, lost: 'A4:4 | A4:4' } },
          moves: { 'bell.level': -20, 'mix.level': -60 },
        },
      },
      form: 'A B',
    })
    const [bell] = rowsIn(rendered)
    expect(Math.abs(bell.moved)).toBeLessThan(0.1)
    // At the limit of what is heard it is no other. That is told in tenths of a dB.
    const limit = rounded(loudnessOf(bell.power)) + NOT_HEARD
    expect(rowsIn({ ...rendered, loudness: limit + 0.04 })[0].moved).toBe(bell.moved)
  })

  it('is told of in the file alone where it is heard in that for what a space gives back of it', async () => {
    const play = { bell: 'A4:4 | A4:4', far: 'A4:4 | A4:4' }
    const rendered = await made({
      parts: { bell: 'ring', far: { sound: 'ring', level: -40, send: { echo: 12 } } },
      spaces: { echo: { device: 'delay', params: { feedback: 0, mix: 1 }, level: 12 } },
      sections: {
        A: { bars: 2, play },
        B: { bars: 2, play, moves: { 'far.level': -20, 'mix.level': -60 } },
      },
      form: 'A B',
    })
    const [, far] = rowsIn(rendered)
    expect(rendered.loudness - loudnessOf(far.power)).toBeGreaterThan(NOT_HEARD)
    expect(Math.abs(far.moved)).toBeLessThan(0.1)
  })

  it.each<[string, JsonValue[]]>([
    ['nothing', []],
    ['an echo in its place', [{ device: 'delay', params: { timeSec: 0.3, feedback: 0, mix: 1 } }]],
  ])('has what its spaces give back of it once, with %s over the whole', async (_, effects) => {
    const rendered = await made({
      parts: { bell: { sound: 'ring', send: { echo: -6 } } },
      // It comes once the bell is over, so that the two meet nowhere.
      spaces: { echo: { device: 'delay', params: { timeSec: 1.2, feedback: 0, mix: 1 } } },
      sections: { A: { bars: 2, play: { bell: 'A4:4 | r:4' } } },
      mix: { loudness: -30, effects },
    })
    const { rows, power } = await beside(rendered, 'bell')
    expect(apart(all(withItsSpaces(rows).power), all(power))).toBeLessThan(0.3)
  })

  it('is no softer with what its spaces give back of it, and is as it is where it is sent to none', async () => {
    const wind = { hold: true }
    const rendered = await made({
      parts: { wind: { sound: 'hiss', send: { hall: -40 } }, dry: 'hiss' },
      spaces: { hall: 'hall-reverb' },
      sections: { A: { bars: 2, play: { wind, dry: wind } } },
    })
    const [sent, dry] = rowsIn(rendered)
    // Some of a hiss lies over the highest band.
    expect(loudnessOf(sent.power.map((_, row) => weighed(sent.bands, row)))).toBeLessThan(
      loudnessOf(sent.power) - 1,
    )
    expect(loudnessOf(withItsSpaces(sent).power)).toBeCloseTo(loudnessOf(sent.power), 1)
    expect(withItsSpaces(dry)).toBe(dry)
  })

  it('has in all what an echo over the whole gives back of it, in the place where it is struck', async () => {
    const late = { device: 'delay', params: { timeSec: 1, feedback: 0, mix: 1 } }
    const rendered = await made({
      parts: { puff: 'puff' },
      sections: { A: { bars: 1, play: { puff: { steps: 'x...............' } } } },
      mix: { loudness: -30, effects: [late] },
    })
    const [{ inAll = new Float32Array() }] = rowsIn(rendered)
    const struck = all(inAll.slice(0, 5 * BANDS))
    expect(apart(struck, all(bandsOf(rendered.audio)))).toBeLessThan(1)
  })

  it('knows how loud it would be without the effects of its group, of the mix, or of both', async () => {
    const shut = { device: 'filter', params: { type: 'Low pass', frequency: 220 } }
    const through = (group: JsonValue[], mix: JsonValue[]): Promise<RenderedPiece> =>
      made({
        parts: {
          low: { sound: 'ring', group: 'both' },
          bell: { sound: 'ring', level: -6, group: 'both' },
          // Nothing of this one is in the file, and nor would it be without the effects of the others.
          wind: { sound: 'hiss', group: 'off' },
        },
        groups: {
          both: { effects: group },
          off: { effects: [{ device: 'utility', params: { gainDb: -80 } }] },
        },
        sections: {
          A: { bars: 2, play: { low: 'A2:4 | D3:4', bell: 'A4:4 | D5:4', wind: { hold: true } } },
        },
        mix: { loudness: -30, effects: mix },
      })
    const rendered = await through([shut], [shut])
    const without = {
      group: await through(['utility'], [shut]),
      mix: await through([shut], []),
      both: await through(['utility'], []),
    }
    const told = rowsIn(rendered)
    for (const effects of ['group', 'mix', 'both'] as const) {
      const is = rowsIn(without[effects]).map(({ power }) => loudnessOf(power))
      const wouldBe = told.map(({ powerWithout }) => loudnessOf(powerWithout(effects)))
      expect(wouldBe[0], `low without ${effects}`).toBeCloseTo(is[0], 0)
      expect(wouldBe[1], `bell without ${effects}`).toBeCloseTo(is[1], 0)
      // Each of the two filters takes some of the bell.
      expect(wouldBe[1], `bell without ${effects}`).toBeGreaterThan(loudnessOf(told[1].power) + 6)
      // Where there are none, it is as it is.
      const [, bell] = rowsIn(without.both)
      expect(loudnessOf(bell.powerWithout(effects))).toBeCloseTo(loudnessOf(bell.power), 2)
    }
  })

  it('meets what an echo over the whole gives back of it', async () => {
    // The echo comes after 220 rounds of the tone, so the two are in step while both sound.
    const echo = { device: 'delay', params: { timeSec: 0.5, feedback: 0, mix: 0.5 } }
    const rendered = await made({
      parts: { bell: 'ring' },
      sections: { A: { bars: 2, play: { bell: 'A4:4 | A4:4' } } },
      mix: { loudness: -30, effects: [echo] },
    })
    const { rows, bands } = await beside(rendered, 'bell')
    const both = (of: Float32Array): number[] => all(of.slice(5 * BANDS, 10 * BANDS))
    expect(apart(both(withWet(rows)), both(bands))).toBeLessThan(2)
  })

  it('is let through as what is soft is, where it begins once the file has ended', async () => {
    // What holds the puffs of the first section back lets the late one through.
    const holds = { threshold: -30, knee: 0, ratio: 8, attack: 0.001, release: 0.05 }
    const rendered = await made({
      parts: { puff: 'puff', late: { sound: 'puff', level: -30 } },
      sections: {
        A: { bars: 2, play: { puff: { steps: 'x...x...' } } },
        B: { bars: 2, play: { late: { steps: '........x.......' } }, moves: { 'mix.level': -60 } },
      },
      form: 'A B',
      mix: { loudness: -30, effects: [{ device: 'compressor', params: holds }] },
    })
    const { rows, bands } = await beside(rendered, 'late')
    expect(apart(all(withWet(rows)), all(bands))).toBeLessThan(1)
  })

  it.each([
    ['is heard', 0],
    ['is not heard', -60],
  ])(
    'has what comes back of it after the join of a piece that loops where it %s',
    async (_, at) => {
      const late = { device: 'delay', params: { timeSec: 3, feedback: 0, mix: 1 } }
      const rendered = await made({
        // It is struck at 2.1 seconds of 2.4, and comes back at 0.3 of the next round but one.
        ...{ loop: true, tempo: 100 },
        parts: { puff: { sound: 'puff', level: at }, wind: { sound: 'hiss', level: 12 } },
        sections: {
          A: { bars: 1, play: { puff: { steps: '..............x.' }, wind: { hold: true } } },
        },
        mix: { loudness: -30, effects: [late] },
      })
      const { rows, bands } = await beside(rendered, 'puff')
      expect(apart(inTime(withWet(rows)), inTime(bands), 10)).toBeLessThan(2.5)
    },
  )

  it.each<[string, number, JsonValue[], JsonValue[]?]>([
    ['an effect over the whole puts', -30, []],
    [
      'one puts that follows another which holds back only what is louder',
      -60,
      [{ device: 'compressor', params: { threshold: -8, knee: 0 } }],
    ],
    ['one puts that fills where all else is silent', -40, []],
    [
      'one puts that hides what a soft sound has up high, behind another which holds back only what is louder',
      -45,
      [{ device: 'compressor', params: { threshold: -8, knee: 0 } }],
    ],
    [
      'one puts that is turned down a lot behind it, with all else,',
      -30,
      [],
      [{ device: 'utility', params: { gainDb: -24 } }],
    ],
  ])('has nothing of what %s out by itself', async (_, level, before, after = []) => {
    const under = async (effects: JsonValue[]): Promise<number[]> => {
      const rendered = await made({
        parts: { puff: 'puff', wind: { sound: 'hiss', level: -30 } },
        sections: { A: { bars: 2, play: { puff: { steps: 'x...x...' }, wind: { hold: true } } } },
        mix: { loudness: -30, effects },
      })
      // The noise is of the file, and so all else in it is turned up by less.
      const turnedUp = gainOf(rendered.gainDb) ** 2
      return rowsIn(rendered).map(({ power }) => all(power)[0] / turnedUp)
    }
    const noise = { device: 'noise-floor', params: { level } }
    const [has, bare] = [await under([...before, noise, ...after]), await under(after)]
    expect(apart(has, bare, 60)).toBeLessThan(0.3)
  })

  it('is as loud as it was where it meets another out of step, under a noise that hides all that is soft', async () => {
    const asked = async (effects: JsonValue[]): Promise<number[]> => {
      const rendered = await made({
        parts: { bell: 'ring', twin: { sound: 'turned', level: -6 } },
        sections: { A: { bars: 2, play: { bell: 'A4:4 | A4:4', twin: 'A4:4 | A4:4' } } },
        mix: { loudness: -30, effects },
      })
      const turnedUp = gainOf(rendered.gainDb) ** 2
      return rowsIn(rendered).map(({ power }) => all(power)[0] / turnedUp)
    }
    const noise = { device: 'noise-floor', params: { level: -24 } }
    expect(apart(await asked([noise]), await asked([]))).toBeLessThan(0.3)
  })

  it('is as good as gone where an effect over the whole shuts for what is soft, under a noise of another', async () => {
    const left = async (effects: JsonValue[]): Promise<number> => {
      const rendered = await made({
        parts: { puff: 'puff', late: { sound: 'puff', level: -20 } },
        sections: {
          A: { bars: 1, play: { puff: { steps: 'x...x...' } } },
          B: { bars: 1, play: { late: { steps: '........x...x...' } } },
        },
        form: 'A B',
        mix: { loudness: -30, effects },
      })
      return all(rowsIn(rendered)[1].power)[0] / gainOf(rendered.gainDb) ** 2
    }
    const shuts = { device: 'gate', params: { threshold: -26, range: -90 } }
    const noise = { device: 'noise-floor', params: { level: -72 } }
    expect((await left([shuts, noise])) / (await left([]))).toBeLessThan(0.01)
  })

  it('has nothing of what an effect over the whole makes of another in its place', async () => {
    const rendered = await made({
      parts: { low: 'ring', soft: { sound: 'ring', level: -40 } },
      sections: { A: { bars: 2, play: { low: 'A2:4 | A2:4', soft: 'E4:2 E4:2 | E4:2 E4:2' } } },
      mix: { loudness: -30, effects: [{ device: 'saturator', params: { driveDb: 18 } }] },
    })
    // The third tone that is made of the low A is that E, and 15 dB louder.
    const { rows, power } = await beside(rendered, 'soft')
    expect(apart(all(rows.power), all(power))).toBeLessThan(1)
  })

  /** Of a short noise each gives next to nothing back, or nothing at all. */
  const GIVES_NO_NOISE_BACK: [string, JsonValue][] = [
    ['waits for a tone to last', { device: 'common-tones', preset: 'Only what stays' }],
    ['takes hold of a moment and plays it on', { device: 'glitch', preset: 'Stuck' }],
    ['lets it through in pulses', { device: 'pulses', preset: 'Hard chop' }],
    ['swells in with it', 'swell'],
    ['puts a tone of its own in its place', { device: 'sine-shadow', preset: 'Shadow alone' }],
  ]

  it.each(GIVES_NO_NOISE_BACK)(
    'is about as loud as it is measured alone behind an effect over the whole that %s',
    async (_, effect) => {
      const rendered = await lowAndBell(effect)
      for (const name of ['low', 'bell']) {
        const { rows, power } = await beside(rendered, name)
        expect(Math.abs(loudnessOf(rows.power) - loudnessOf(power)), name).toBeLessThan(1.5)
        // Nothing is known to come back later, so all that there is of it is what is heard at once.
        expect(apart(all(rows.inAll ?? []), all(rows.bands)), name).toBeLessThan(0.5)
      }
    },
  )

  // What the others let through of the first noise is too soft to wake the one behind them.
  it.each(GIVES_NO_NOISE_BACK.slice(0, 3))(
    'has nothing of a noise that another one puts out behind an effect over the whole that %s',
    async (_, effect) => {
      const [has, bare] = [
        await lowAndBell(effect, { device: 'noise-floor', params: { level: -30 } }),
        await lowAndBell(effect),
      ].map((rendered) =>
        rowsIn(rendered).map(({ power }) => all(power)[0] / gainOf(rendered.gainDb) ** 2),
      )
      expect(apart(has, bare)).toBeLessThan(0.3)
    },
  )

  it('is as loud as it is measured alone where a fifth of all goes through such an effect', async () => {
    const stays = { device: 'common-tones', preset: 'Only what stays', params: { mix: 0.2 } }
    const rendered = await lowAndBell(stays)
    for (const name of ['low', 'bell']) {
      const { rows, power } = await beside(rendered, name)
      expect(Math.abs(loudnessOf(rows.power) - loudnessOf(power)), name).toBeLessThan(0.5)
    }
  })

  it('is as loud as what comes back of it behind such an effect, of which another is gone', async () => {
    const struck = 'A4:.25 r:.75 D5:.25 r:.75 G5:.25 r:.75 C5:.25 r:.75'
    const rendered = await made({
      parts: { low: 'ring', tick: { sound: 'ring', level: 4 } },
      sections: {
        A: {
          bars: 4,
          play: {
            low: 'A2:4 | D3:4 | E3:4 | A2:4',
            tick: [struck, struck, struck, struck].join(' | '),
          },
        },
      },
      mix: { loudness: -30, effects: [{ device: 'common-tones', preset: 'Only what stays' }] },
    })
    // The low one lasts, and the other never does.
    for (const name of ['low', 'tick']) {
      const { rows, power, bands } = await beside(rendered, name)
      expect(Math.abs(loudnessOf(rows.power) - loudnessOf(power)), name).toBeLessThan(2)
      expect(apart(all(rows.bands), all(bands)), name).toBeLessThan(2.5)
      expect(apart(all(rows.inAll ?? []), all(bands)), name).toBeLessThan(2.5)
    }
  })

  it.each<[string, number, JsonValue, number]>([
    [
      'a reverb over the whole rings on without an end',
      -30,
      { device: 'plate-reverb', preset: 'Endless wash' },
      1.5,
    ],
    [
      'an effect over the whole puts octaves of all else where only it plays',
      -30,
      { device: 'sustainer', preset: 'Shimmer cloud' },
      5,
    ],
    [
      'an effect over the whole stacks other tones on all that is held',
      -12,
      { device: 'sustainer', preset: 'Stacked harmony' },
      3.4,
    ],
  ])('is no louder than so where it is soft and %s', async (_, level, effect, most) => {
    const play = {
      chords:
        '[A3 C4 E4 A4]:1 r:3 | [A3 C4 F4 A4]:1 r:3 | [G3 C4 E4 G4]:1 r:3 | [G3 B3 D4 G4]:1 r:3',
      bass: 'A1:1 r:3 | F1:1 r:3 | C2:1 r:3 | G1:1 r:3',
      tune: 'r:1.5 A4:.5 C5:1 E4:1 | r:1.5 A4:.5 F4:1 C5:1 | r:1.5 G4:.5 E4:1 C5:1 | r:1.5 G4:.5 B4:1 D4:1',
      bell: 'r:2 E5:1 r:1 | r:2 C5:1 r:1 | r:2 G5:1 r:1 | r:2 D5:1 r:1',
    }
    const rendered = await made({
      tempo: 72,
      parts: {
        chords: { sound: 'organ', role: 'chords' },
        bass: 'string-bass',
        tune: { sound: 'flute', role: 'lead', level },
        bell: { sound: 'mallets', role: 'bell', level },
      },
      sections: { A: { bars: 4, play } },
      mix: { loudness: -30, effects: [effect] },
    })
    for (const name of ['tune', 'bell']) {
      const { rows, power } = await beside(rendered, name)
      expect(Math.abs(loudnessOf(rows.power) - loudnessOf(power)), name).toBeLessThan(most)
    }
  })

  it.each([
    ['lifts the sides of over its middle', { device: 'stereo-widener', preset: 'Wide' }],
    ['takes the sides of away', { device: 'utility', params: { width: 0 } }],
  ])(
    'is as loud as it is measured alone on one side of a mix that an effect %s',
    async (_, effect) => {
      const rendered = await made({
        parts: { low: 'ring', bell: { sound: 'ring', pan: -1 } },
        sections: { A: { bars: 2, play: { low: 'A2:4 | A2:4', bell: 'A4:4 | A4:4' } } },
        mix: { loudness: -30, effects: [effect] },
      })
      for (const name of ['low', 'bell']) {
        const { rows, power } = await beside(rendered, name)
        expect(apart(all(rows.power), all(power)), name).toBeLessThan(1)
      }
    },
  )

  it('is held back by an effect over the whole for as long as another is loud, and no longer', async () => {
    const holds = { threshold: -30, knee: 0, ratio: 8, attack: 0.001, release: 0.05 }
    const bar = 'A4:1 A4:1 A4:1 A4:1'
    const rendered = await made({
      parts: { low: 'ring', bell: { sound: 'ring', level: -14, send: { hall: 0 } } },
      spaces: { hall: 'hall-reverb' },
      sections: { A: { bars: 2, play: { low: 'A2:4 | r:4', bell: `${bar} | ${bar}` } } },
      mix: { loudness: -30, effects: [{ device: 'compressor', params: holds }] },
    })
    const [told, file] = [withWet(rowsIn(rendered)[1]), bandsOf(rendered.audio)]
    // The low one lies two octaves under the bell, so what the file has in its band is all its own.
    const own = spreadOf(told)
    const band = own.indexOf(Math.max(...own))
    for (const [from, to] of [
      [0, 18],
      [22, 40],
    ]) {
      const inBar = (of: Float32Array): number[] => [
        spreadOf(of.slice(from * BANDS, to * BANDS))[band],
      ]
      expect(apart(inBar(told), inBar(file)), `${from}`).toBeLessThan(1)
    }
  })

  it.each<[string, JsonValue, number]>([
    ['two parts meet in step, and come to more than the two', 'ring', -30],
    ['two meet out of step, and come to less', { sound: 'turned', level: -20 }, -30],
    ['a limiter holds all of it down', 'ring', -3],
  ])('is what it was behind an effect that changes nothing where %s', async (_, twin, loudness) => {
    const asked = async (effects: JsonValue[]): Promise<PartRows[]> =>
      rowsIn(
        await made({
          parts: { bell: 'ring', twin, wind: { sound: 'hiss', send: { hall: -6 } } },
          spaces: { hall: 'hall-reverb' },
          sections: {
            A: {
              bars: 2,
              play: { ...{ bell: 'A4:4 | A4:4', twin: 'A4:4 | A4:4' }, wind: { hold: true } },
            },
          },
          mix: { loudness, peak: -12, effects },
        }),
      )
    const still = { device: 'utility', params: { gainDb: 0 } }
    const [bare, behind] = [await asked([]), await asked([still])]
    for (const [n, rows] of behind.entries()) {
      expect(apart(rows.power, bare[n].power)).toBeLessThan(0.05)
      expect(apart(withWet(rows), withWet(bare[n]))).toBeLessThan(0.05)
    }
  })

  it.each<[string, JsonValue, JsonObject]>([
    ['holds all of it at a level of its own', LEVELS, { loudness: -30 }],
    ['holds all of it at a level of its own, under a limiter', LEVELS, { loudness: -3, peak: -12 }],
    ['plays all of it at half speed', 'half-speed', { loudness: -30 }],
  ])(
    'is about as loud as it is measured alone where an effect over the whole %s',
    async (_, effect, mix) => {
      const play = { low: 'A2:4 | D3:4 | E3:4 | A2:4', bell: 'A4:4 | D5:4 | B4:4 | A4:4' }
      const through = (effects: JsonValue[]): Promise<RenderedPiece> =>
        made({
          parts: { low: 'ring', bell: { sound: 'ring', level: -6 } },
          sections: { A: { bars: 4, play } },
          mix: { ...mix, effects },
        })
      const [rendered, without] = [await through([effect]), rowsIn(await through([]))]
      for (const [n, name] of ['low', 'bell'].entries()) {
        const { rows, power } = await beside(rendered, name)
        expect(Math.abs(loudnessOf(rows.power) - loudnessOf(power)), name).toBeLessThan(3.5)
        // Without that effect the piece comes to its loudness all the same.
        const wouldBe = loudnessOf(rows.powerWithout('mix'))
        expect(Math.abs(wouldBe - loudnessOf(without[n].power)), name).toBeLessThan(4)
        // What comes through at once is a share of all that is heard of it, and is held to no more.
        for (const [row, heard] of rows.power.entries()) {
          const atOnce = rows.gainAt(row) * rows.made[row]
          expect(atOnce, `${name} at ${row}`).toBeLessThanOrEqual(1.15 * heard)
        }
      }
    },
  )

  it('is not known where the piece was made only for its sound behind an effect over the whole', async () => {
    const soundOf = async (effects: JsonValue[]): Promise<RenderedPiece> => {
      const { prepared } = await made({
        parts: { puff: 'puff' },
        sections: { A: { bars: 1, play: { puff: { steps: 'x...x...' } } } },
        mix: { loudness: -30, effects },
      })
      return renderPiece(prepared.piece, { sliceMs: 0, onlySound: true })
    }
    const sound = await soundOf(['plate-reverb'])
    expect(() => rowsIn(sound)).toThrow('is not known of a piece made only for its sound')
    // With no such effect all of it shows in the file.
    expect(rowsIn(await soundOf([]))).toHaveLength(1)
  })

  it('is told of where nothing of the whole is heard', async () => {
    const rendered = await made({
      parts: { puff: 'puff' },
      sections: {
        A: { bars: 1, play: { puff: { steps: 'x...x...' } }, moves: { 'mix.level': -60 } },
      },
      mix: { loudness: -30, effects: [{ device: 'utility', params: { gainDb: 0 } }] },
    })
    expect(rendered.loudness).toBe(-Infinity)
    expect(Math.max(...rowsIn(rendered)[0].power)).toBeGreaterThan(0)
  })

  it('is told what is made of most of it at once, and not of what is lifted in one narrow place', async () => {
    const lift = {
      device: 'parametric-eq',
      params: Object.fromEntries(
        [1, 2, 3, 4].flatMap((band) => [
          [`band${band}Freq`, 8400],
          [`band${band}Gain`, 12],
          [`band${band}Q`, 10],
        ]),
      ),
    }
    /** In dB beside its level and that of the piece: of most of it and of all of it where it begins, and of most of it three seconds later. */
    const madeOf = async (effects: JsonValue[], group: JsonValue[] = []): Promise<number[]> => {
      const rendered = await made({
        parts: { puff: { sound: 'puff', group: 'all' } },
        groups: { all: { effects: group } },
        sections: { A: { bars: 3, play: { puff: { steps: 'x...............' } } } },
        mix: { loudness: -30, effects },
      })
      const [{ gainAt, power, made: before, part }] = rowsIn(rendered)
      const levels = rendered.gainDb + 20 * Math.log10(rendered.up * part.gain) + part.part.level
      return [gainAt(0), power[0] / before[0], gainAt(33)].map((by) => 10 * Math.log10(by) - levels)
    }
    const [plain, loud] = await madeOf([])
    expect(plain).toBeCloseTo(0, 1)
    expect(loud).toBeCloseTo(plain, 5)
    const [lifted, whole] = await madeOf([lift])
    expect(Math.abs(lifted)).toBeLessThan(1)
    expect(whole).toBeGreaterThan(20)
    const [louder] = await madeOf([LOUDER, lift])
    expect(louder - lifted).toBeCloseTo(9, 1)
    // A group is brought back to its loudness behind its effects, and most of it is that much softer.
    const [most, all] = await madeOf([], [lift])
    expect(all - most).toBeCloseTo(whole - lifted, -1)
    // The half of it goes through at once, and what comes back in the third second is of the first one.
    const [half, , later] = await madeOf([SLOW])
    expect(half).toBeCloseTo(-6, 0)
    expect(later).toBeLessThan(1)
  })

  it('follows an effect over the whole that moves', async () => {
    const play = { wind: { hold: true }, bell: 'A4:4 | A4:4' }
    const rendered = await made({
      parts: { wind: 'hiss', bell: 'ring' },
      mix: { loudness: -30, effects: [{ device: 'filter', params: { type: 'Low pass' } }] },
      sections: {
        A: { bars: 2, play, moves: { 'mix.frequency': 400 } },
        B: { like: 'A', moves: { 'mix.frequency': [400, 12000] } },
      },
      form: 'A B',
    })
    const { rows, bands } = await beside(rendered, 'wind')
    for (const [from, to] of [
      [0, 40],
      [45, 55],
      [55, 65],
      [70, 78],
    ]) {
      const within = (of: Float32Array): number[] => spreadOf(of.slice(from * BANDS, to * BANDS))
      expect(apart(within(rows.bands), within(bands), 20), `${from}`).toBeLessThan(3)
    }
  })

  it.each<[string, JsonValue, JsonObject]>([
    [
      'shuts on its way through all of its bands',
      { device: 'filter', params: { type: 'Low pass' } },
      { 'mix.frequency': [16_000, 60] },
    ],
    ['comes up from nothing', 'utility', { 'mix.gainDb': [-60, 0] }],
    [
      'comes up behind what holds it together',
      { device: 'compressor', params: { threshold: 0, ratio: 1, knee: 0 } },
      { 'mix.makeupDb': [0, 24] },
    ],
  ])(
    'has in each of its bands what is measured of it alone while an effect over the whole %s',
    async (_, effect, moves) => {
      const rendered = await made({
        parts: { wind: 'hiss' },
        sections: { A: { bars: 4, play: { wind: { hold: true } }, moves } },
        mix: { loudness: -40, effects: [effect] },
      })
      const { rows, bands } = await beside(rendered, 'wind')
      expect(apart(spreadOf(withWet(rows)), spreadOf(bands), 40)).toBeLessThan(0.5)
    },
  )

  it('follows an echo over the whole that goes and comes again', async () => {
    // One is struck before the first bar, and what is struck last sounds on past the end of the last.
    const bar = 'C4:1 C4:1 C4:1 C4:0.75 C4:0.25'
    const rendered = await made({
      parts: { puff: 'puff' },
      sections: {
        A: { bars: 1, pickup: 1, play: { puff: `C4:1 | ${bar}` } },
        B: { bars: 4, play: { puff: bar }, moves: { 'mix.mix': [0.25, 0, 1] } },
      },
      form: 'A B',
      mix: {
        loudness: -30,
        effects: [{ device: 'delay', params: { timeSec: 0.2, feedback: 0, mix: 0.25 } }],
      },
    })
    const { rows, bands } = await beside(rendered, 'puff')
    expect(apart(inTime(withWet(rows)), inTime(bands), 15)).toBeLessThan(2.5)
  })

  it('follows an effect over the whole that goes round by itself once in a second', async () => {
    const round = { device: 'phaser', params: { rate: 1, mix: 1 } }
    const rendered = await made({
      parts: { wind: 'hiss' },
      sections: { A: { bars: 2, play: { wind: { hold: true } } } },
      mix: { loudness: -30, effects: [round] },
    })
    const [wind] = rowsIn(rendered)
    expect(apart(withWet(wind), bandsOf(rendered.audio), 20)).toBeLessThan(4)
  })

  it.each([
    [
      'lift the band that it lies in',
      { device: 'parametric-eq', params: { band1Freq: 494, band1Gain: 12 } },
    ],
    ['take most of it away', { device: 'filter', params: { type: 'High pass', frequency: 1500 } }],
  ])('is as loud as it is measured alone where the effects of its group %s', async (_, effect) => {
    // The two bells meet in step, and come to more together than their powers do.
    const bell = { sound: 'ring', level: -6, group: 'all' }
    const rendered = await made({
      parts: { wind: { sound: 'hiss', group: 'all' }, bell, twin: bell, puff: 'puff' },
      groups: { all: { effects: [effect] } },
      sections: {
        A: {
          bars: 2,
          play: {
            ...{ wind: { hold: true }, puff: { steps: 'x...x...' } },
            ...{ bell: 'B4:4 | B4:4', twin: 'B4:4 | B4:4' },
          },
        },
      },
    })
    for (const name of ['wind', 'bell', 'puff']) {
      const { rows, power, bands } = await beside(rendered, name)
      expect(apart(all(rows.power), all(power)), name).toBeLessThan(1.2)
      expect(apart(spreadOf(rows.bands), spreadOf(bands), 20), name).toBeLessThan(1.2)
    }
  })

  it('is so where the effects of its group ring on over the join of a piece that loops', async () => {
    // What is struck in one round is heard in the next one but one.
    const late = { device: 'delay', params: { timeSec: 3, feedback: 0, mix: 1 } }
    const rendered = await made({
      loop: true,
      parts: { puff: { sound: 'puff', group: 'late' }, wind: 'hiss' },
      groups: { late: { effects: [late] } },
      sections: {
        A: { bars: 1, play: { puff: { steps: '............x...' }, wind: { hold: true } } },
      },
    })
    const { rows, power } = await beside(rendered, 'puff')
    expect(apart(all(rows.power), all(power))).toBeLessThan(1.2)
  })

  it('is so behind the effects of its group in a file with nothing in its highest bands', async () => {
    const filter = { device: 'filter', params: { type: 'Low pass', frequency: 1000 } }
    const rendered = await made(
      {
        parts: { wind: { sound: 'hiss', group: 'dull' } },
        groups: { dull: { effects: [filter] } },
        sections: { A: { bars: 1, play: { wind: { hold: true } } } },
      },
      16_000,
    )
    const { rows, power } = await beside(rendered, 'wind')
    expect(apart(all(rows.power), all(power))).toBeLessThan(1.2)
  })

  it('follows the effects of its group where a section moves them', async () => {
    const rendered = await made({
      parts: { wind: { sound: 'hiss', group: 'dull' }, bell: 'ring' },
      groups: { dull: { effects: [{ device: 'filter', params: { type: 'Low pass' } }] } },
      sections: {
        A: {
          ...{ bars: 2, play: { wind: { hold: true }, bell: 'A4:4 | A4:4' } },
          moves: { 'dull.frequency': 400 },
        },
        B: { like: 'A', moves: { 'dull.frequency': [400, 12000] } },
      },
      form: 'A B',
    })
    const { rows, bands } = await beside(rendered, 'wind')
    // Its highs, from 2.8 kHz on: next to nothing of them in the first two bars, and more and more after that.
    const highs = (each: Float32Array): number[] =>
      Array.from({ length: each.length / BANDS }, (_, row) =>
        each.subarray(row * BANDS + 17, (row + 1) * BANDS).reduce((sum, power) => sum + power, 0),
      )
    const [said, truly] = [highs(rows.bands), highs(bands)]
    for (const [from, to] of [
      [0, 30],
      [45, 55],
      [55, 65],
      [70, 78],
    ]) {
      const within = (of: number[]): number[] => all(of.slice(from, to))
      expect(apart(within(said), within(truly)), `${from}`).toBeLessThan(3)
    }
  })

  it.each([
    ['High pass', 100, 3000],
    ['Low pass', 8000, 200],
  ])(
    'follows a filter over its group that goes there and back within a second: %s',
    async (type, from, to) => {
      const rendered = await made({
        parts: { wind: { sound: 'hiss', group: 'beat' }, bell: { sound: 'ring', group: 'beat' } },
        groups: { beat: { effects: [{ device: 'filter', params: { type } }] } },
        sections: {
          A: {
            ...{ bars: 2, play: { wind: { hold: true }, bell: 'A4:2 A4:2 | A4:2 A4:2' } },
            moves: { 'beat.frequency': { lfo: 'triangle', every: 2, from, to } },
          },
        },
      })
      for (const name of ['wind', 'bell']) {
        const { rows, power, bands } = await beside(rendered, name)
        expect(apart(all(rows.power), all(power)), name).toBeLessThan(1)
        expect(apart(spreadOf(rows.bands), spreadOf(bands), 20), name).toBeLessThan(1.5)
      }
    },
  )

  it('is given back by a space as it was before the effects of its group', async () => {
    const rendered = await made({
      parts: { puff: { sound: 'puff', send: { hall: 0 }, group: 'dull' } },
      groups: {
        dull: { effects: [{ device: 'filter', params: { type: 'Low pass', frequency: 300 } }] },
      },
      spaces: { hall: 'hall-reverb' },
      sections: { A: { bars: 2, play: { puff: { steps: 'x.......x.......' } } } },
    })
    const { rows, bands } = await beside(rendered, 'puff')
    expect(apart(spreadOf(withWet(rows)), spreadOf(bands), 20)).toBeLessThan(3)
  })

  it('is no louder for what the effects of its group add to what others play in it', async () => {
    // Those are heard where the group is the loudest: in the bars in which the bell is alone in it.
    const drive = { device: 'saturator', params: { driveDb: 12, mix: 0.2 } }
    const rendered = await made({
      parts: { bell: { sound: 'ring', group: 'hot' }, wind: { sound: 'hiss', group: 'hot' } },
      groups: { hot: { effects: [drive] } },
      sections: {
        A: { bars: 8, play: { bell: Array<string>(8).fill('A4:1 A4:1 A4:1 A4:1').join(' | ') } },
        B: { bars: 1, play: { wind: { hold: true } }, moves: { 'wind.level': -20 } },
      },
      form: 'A B',
    })
    const { rows, bands } = await beside(rendered, 'wind')
    expect(apart(spreadOf(rows.bands), spreadOf(bands), 20)).toBeLessThan(3)
  })

  it('comes round over the join of a piece that loops', async () => {
    const rendered = await made({
      loop: true,
      parts: { knock: 'knock', wind: 'hiss' },
      sections: {
        A: { bars: 1, play: { knock: { steps: '..............x.' }, wind: { hold: true } } },
      },
    })
    const { rows, power } = await beside(rendered, 'knock')
    expect(rows.power).toHaveLength(20)
    // It is struck a quarter of a second before the end, and rings on for three at the start.
    expect(rows.power[2]).toBeGreaterThan(0)
    expect(apart(all(rows.power), all(power))).toBeLessThan(0.3)
  })

  it('is given back at the start of a piece that loops where it is struck at the end, and of no other', async () => {
    const struck = (more: JsonObject): Promise<RenderedPiece> =>
      made({
        parts: { puff: { sound: 'puff', send: { echo: 0 } }, wind: 'hiss' },
        spaces: { echo: LATE },
        sections: {
          A: { bars: 1, play: { puff: { steps: '............x...' }, wind: { hold: true } } },
        },
        ...more,
      })
    const { rows, bands } = await beside(await struck({ loop: true }), 'puff')
    expect(apart(inTime(withWet(rows)), inTime(bands), 10)).toBeLessThan(1)
    expect(Math.max(...inTime(rows.wet).slice(8, 12))).toBeGreaterThan(0)
    // One that fades out is over with its last bar, before the echo comes.
    const [puff] = rowsIn(await struck({ mix: { loudness: -30, fadeOut: 1 } }))
    expect(puff.wet).toHaveLength(20 * BANDS)
    expect(Math.max(...inTime(puff.wet).slice(0, 12))).toBe(0)
  })

  it('makes no sound where next to nothing was made for it, and one where that is only soft', async () => {
    const silent = recording('none', {
      seconds: 1,
      takes: () => Promise.resolve([take(1, () => 0)]),
    })
    /** The hiss, turned down by so much, once or more often. */
    const turnedDown = (...by: readonly number[]): JsonObject => ({
      sound: 'hiss',
      effects: by.map((gainDb) => ({ device: 'utility', params: { gainDb } })),
    })
    const parts = {
      ...{ none: 'none', hiss: 'hiss' },
      ...{ soft: turnedDown(-50), least: turnedDown(-50, -20) },
    }
    const playing = { none: { steps: 'x...' }, hiss: { hold: true } }
    const piece = await pieceOf(
      {
        parts,
        sections: {
          A: { bars: 1, play: { ...playing, soft: { hold: true }, least: { hold: true } } },
        },
      },
      ...[silent, HISS],
    )
    const rows = rowsIn(await renderPiece(piece, { sliceMs: 0 }))
    expect(rows.map(({ part, sounds }) => [part.part.name, sounds])).toEqual([
      ['none', false],
      ['hiss', true],
      ['soft', true],
      ['least', false],
    ])
  })
})
