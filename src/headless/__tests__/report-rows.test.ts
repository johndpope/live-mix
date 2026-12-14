// A part as it is in the finished file: what was heard of it where it was
// rendered, under its level, its moves, its place between left and right and
// what it steps back for. It has to be what is measured of that part alone.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { bandsOf, BANDS } from '../piece/bands'
import { mixOf } from '../piece/mix'
import { type RenderedPiece, renderPiece } from '../piece/render'
import { gainOf, hear } from '../piece/series'
import { rowsOf } from '../report/rows'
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
const RINGING = {
  seconds: 1,
  takes: () =>
    Promise.resolve([take(1, (sec) => tone(440, 0.1)(sec) * Math.min(1, 20 * (1 - sec)))]),
}
const RING = recording('ring', { ...RINGING, note: 69 })
const KNOCK = recording('knock', RINGING)

const made = async (document: JsonObject): Promise<RenderedPiece> =>
  renderPiece(
    await pieceOf(
      { feel: STRICT, mix: { loudness: -30 }, ...document },
      ...[HISS, CLACK, RING, KNOCK],
    ),
    { sliceMs: 0 },
  )

/** The rows of a part, and what is measured of it when it is alone in the file. */
async function beside(rendered: RenderedPiece, name: string) {
  const rows = rowsOf(rendered).find(({ part }) => part.part.name === name)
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

/** How far two rows of numbers lie apart at most, in dB, where there is anything in the second. */
function apart(one: ArrayLike<number>, other: ArrayLike<number>): number {
  const most = Math.max(...Array.from(other))
  return Array.from({ length: Math.min(one.length, other.length) }, (_, at) =>
    other[at] < most / 1000 ? 0 : Math.abs(10 * Math.log10(one[at] / other[at])),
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
    const [wind, bell] = rowsOf(rendered)
    // Half of the time it is 24 dB softer: that leaves it half its power.
    expect(wind.moved).toBeCloseTo(-3, 0)
    expect(bell.moved).toBeCloseTo(0, 5)
    expect(wind.levelAt(5)).toBeCloseTo(gainOf(-4), 3)
    expect(wind.levelAt(60)).toBeCloseTo(gainOf(-28), 3)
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

  it('makes no sound where nothing was made for it', async () => {
    const silent = recording('none', {
      seconds: 1,
      takes: () => Promise.resolve([take(1, () => 0)]),
    })
    const piece = await pieceOf(
      {
        parts: { a: 'none', b: 'hiss' },
        sections: { A: { bars: 1, play: { a: { steps: 'x...' }, b: { hold: true } } } },
      },
      ...[silent, HISS],
    )
    const [a, b] = rowsOf(await renderPiece(piece, { sliceMs: 0 }))
    expect([a.sounds, b.sounds]).toEqual([false, true])
  })
})
