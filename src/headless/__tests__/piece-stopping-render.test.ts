// Drums that end each other, as they are heard: the open hat is gone within
// 30 ms of the closed one, without a click, and is whole where none follows.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { prepare } from '../piece/prepare'
import { renderPiece } from '../piece/render'
import { drawnOf } from '../report/drawn'
import { apart, RATE } from './context-support'
import {
  barOf,
  CLOSED,
  ENDED,
  HATS,
  hear,
  heardIn,
  HZ,
  type Kit,
  kitOf,
  levelOver,
  OPEN,
  pieceWith,
  pitchAt,
  PLAIN,
  RINGS_SEC,
  steady,
} from './kit-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const BEAT = 0.5
const steps = (rows: Readonly<Record<string, string>>): JsonObject => ({ steps: rows })

const OPENS = 'x...............'
const CLOSES = '....x...........'
/** The open hat on the first beat and the closed one on the second. */
const BOTH = steps({ 'open hat': OPENS, hat: CLOSES })
const NOTES = [
  [0, 0.25, OPEN, 90],
  [1, 0.25, CLOSED, 90],
]

/** The same kit, with nothing in its names that says which drums they are. */
const doors = (): Promise<Kit> =>
  kitOf(
    ENDED.map((words) => `pitch_keytrack=0 ${words}`),
    HATS.map(({ audio }, i) => ({ audio, path: `Doors/Door ${'ABCD'[i]}.wav` })),
    'Old Doors',
  )

/** How far the open hat has come down at a second, from what it was right before the closed one was struck at another. */
const fallen = (x: Float32Array, struckSec: number, sec: number): number =>
  pitchAt(x, HZ[OPEN], sec) - pitchAt(x, HZ[OPEN], struckSec - 0.005)

describe('an open hat that a closed one ends', () => {
  it.each<[string, JsonObject | JsonObject[], JsonObject, (() => Promise<Kit>)?]>([
    ['in steps', BOTH, {}],
    ['in notes', { notes: NOTES }, {}],
    ['where the part lets go over 4 s', BOTH, { part: { params: { release: 4 } } }],
    ['where a kit has no names of drums, and lets go over 4 s', { notes: NOTES }, {}, doors],
    ['where it is held', [{ hold: 'A#2' }, steps({ hat: CLOSES })], {}],
  ])('is 40 dB down after 30 ms, %s', async (_, play, over, kitFor = kitOf) => {
    const kit = await kitFor()
    const { left } = await hear(barOf(kit, play as JsonObject, over), kit)
    expect(pitchAt(left, HZ[OPEN], BEAT - 0.005)).toBeGreaterThan(-30)
    expect(fallen(left, BEAT, BEAT + 0.032)).toBeLessThan(-40)
    // And not at once, which would be a click: it takes 8 ms at the least to go.
    expect(fallen(left, BEAT, BEAT + 0.006)).toBeGreaterThan(-25)
  })

  it('is so where the release of the part is on its way to somewhere', async () => {
    const kit = await kitOf()
    const { parts, sections } = barOf(kit, BOTH) as {
      parts: JsonObject
      sections: { A: JsonObject }
    }
    const moves = { 'kit.release': [1, 6] }
    const { left } = await hear({ parts, sections: { A: { ...sections.A, moves } } }, kit)
    expect(fallen(left, BEAT, BEAT + 0.032)).toBeLessThan(-40)
  })

  it('is so in two parts, over the end of a section and round the end of a loop', async () => {
    const kit = await kitOf()
    const parts = { one: { sound: kit.id }, two: { sound: kit.id } }
    const last = '............x...'
    const document = {
      ...{ parts, form: 'A B', loop: true },
      sections: {
        A: { bars: 1, play: { one: steps({ 'open hat': last }) } },
        B: {
          bars: 1,
          play: { one: steps({ 'open hat': last }), two: steps({ hat: OPENS }) },
        },
      },
    }
    const { one } = await heardIn(prepare(await pieceWith(document, kit), RATE))
    // The one of the first bar is ended in the second, and that of the second when it comes round to there.
    expect(fallen(one.left, 4 * BEAT, 4 * BEAT + 0.032)).toBeLessThan(-40)
    expect(pitchAt(one.left, HZ[OPEN], 0.1)).toBeGreaterThan(-30)
  })

  it.each<[string, JsonObject, string]>([
    ['it was held to there', { A: { hold: 'A#2' }, B: steps({ hat: OPENS }) }, ''],
    [
      'one before it still goes round',
      { A: steps({ 'open hat': 'x...........x...' }), B: steps({ hat: OPENS }) },
      'loop_mode=loop_continuous loop_start=48000 loop_end=95999',
    ],
  ])('is so where %s, in a part that takes 4 s to let go', async (_, plays, round) => {
    const kit = await kitOf([...ENDED.slice(0, 3), `${ENDED[3]} ${round}`])
    const document = {
      parts: { kit: { sound: kit.id, params: { release: 4 } } },
      sections: Object.fromEntries(
        Object.entries(plays).map(([name, play]) => [name, { bars: 1, play: { kit: play } }]),
      ),
      form: 'A B',
    }
    const { left } = await hear(document, kit)
    expect(pitchAt(left, HZ[OPEN], 4 * BEAT - 0.005)).toBeGreaterThan(-30)
    expect(fallen(left, 4 * BEAT, 4 * BEAT + 0.032)).toBeLessThan(-40)
  })

  it('takes with it every layer and every take of the drum', async () => {
    const [kick, closed, pedal] = HATS
    const opens = [1000, 1300, 1600, 700].map((hz, i) => steady(`Dusty/Hat Open ${i}.wav`, hz, 3))
    const open = `key=${OPEN} group=2 off_by=1`
    const kit = await kitOf(
      [
        ...ENDED.slice(0, 3),
        // Two that are taken in turn where it is struck hard, one where it is not, and one under all of them.
        `${open} lovel=80 seq_length=2 seq_position=1`,
        `${open} lovel=80 seq_length=2 seq_position=2`,
        `${open} hivel=79`,
        open,
      ],
      [kick, closed, pedal, ...opens],
    )
    const strokes = [1000, 1300, 1600].map((hz, i) => ({
      hz,
      beat: i,
      velocity: [110, 110, 40][i],
    }))
    const notes = strokes.flatMap(({ beat, velocity }) => [
      [beat, 0.25, OPEN, velocity],
      [beat + 0.5, 0.25, CLOSED, 90],
    ])
    const { left } = await hear(barOf(kit, { notes }), kit)
    for (const { hz, beat } of strokes) {
      const endSec = (beat + 0.5) * BEAT
      for (const each of [hz, 700]) {
        const was = pitchAt(left, each, endSec - 0.01, 0.01)
        expect(was).toBeGreaterThan(-40)
        expect(pitchAt(left, each, endSec + 0.035, 0.01) - was).toBeLessThan(-40)
      }
    }
  })

  it('goes as slowly as its file says, and no faster than the sampler can', async () => {
    const goesIn = async (seconds: number): Promise<Float32Array> => {
      const open = `key=${OPEN} group=2 off_by=1 off_mode=time off_time=${seconds}`
      const kit = await kitOf([...ENDED.slice(0, 3), open])
      return (await hear(barOf(kit, BOTH), kit)).left
    }
    // By 60 dB in that time, as everything of the sampler goes.
    const slow = await goesIn(0.2)
    expect(fallen(slow, BEAT, BEAT + 0.05)).toBeCloseTo(-15, 0)
    expect(fallen(slow, BEAT, BEAT + 0.1)).toBeCloseTo(-30, 0)
    // That is 10 ms at the least, whatever the file says.
    const [least, less] = [await goesIn(0.01), await goesIn(0.001)]
    expect(fallen(least, BEAT, BEAT + 0.005)).toBeGreaterThan(-35)
    expect(fallen(least, BEAT, BEAT + 0.005)).toBeLessThan(-25)
    expect(apart(least, less)).toBe(0)
  })

  it('is drawn in the report for as long as it is heard, where its key is no drum by name', async () => {
    const kit = await doors()
    const lasts = async (notes: JsonValue): Promise<number | undefined> => {
      const rendered = await renderPiece(await pieceWith(barOf(kit, { notes }), kit))
      const [{ notes: shown }] = drawnOf(rendered, new Float32Array()).lanes
      return shown.find(({ note }) => note === OPEN)?.durSec
    }
    expect(await lasts(NOTES)).toBeCloseTo(BEAT, 6)
    expect(await lasts(NOTES.slice(0, 1))).toBeCloseTo(RINGS_SEC, 6)
  })

  it('leaves its echo as it was', async () => {
    const kit = await kitOf()
    const effects = [{ device: 'analog-delay', params: { time: 300, mix: 0.5 } }]
    const [dry, wet] = [
      await hear(barOf(kit, BOTH), kit),
      await hear(barOf(kit, BOTH, { part: { effects } }), kit),
    ]
    expect(pitchAt(dry.left, HZ[OPEN], BEAT + 0.15, 0.02)).toBeLessThan(-80)
    expect(pitchAt(wet.left, HZ[OPEN], BEAT + 0.15, 0.02)).toBeGreaterThan(-40)
  })
})

describe('the end of a drum that another one ends', () => {
  it('has no click: next to nothing comes over 6 kHz that is not there without the other one', async () => {
    const kit = await kitOf()
    const [both, first, second] = await Promise.all(
      [BOTH, steps({ 'open hat': OPENS }), steps({ hat: CLOSES })].map(async (play) =>
        hear(barOf(kit, play), kit),
      ),
    )
    // What the end of the open hat makes of it, without the one that ends it.
    const change = both.left.map((x, i) => x - (second.left[i] ?? 0) - (first.left[i] ?? 0))
    const loud = pitchAt(first.left, HZ[OPEN], BEAT)
    expect(levelOver(change, 6000, BEAT, 0.002) - loud).toBeLessThan(-55)
    // Cut off at once it would be a click of more than that by far.
    const cut = first.left.map((x, i) => (i < BEAT * RATE + 9 ? 0 : -x))
    expect(levelOver(cut, 6000, BEAT, 0.002) - loud).toBeGreaterThan(-35)
  })
})

describe('a drum of such a kit that nothing ends', () => {
  it('is heard whole, as in a kit that says nothing of it', async () => {
    const [kit, plain] = [await kitOf(), await kitOf(PLAIN)]
    const alone = steps({ 'open hat': OPENS })
    const [one, other] = [
      await hear(barOf(kit, alone), kit),
      await hear(barOf(plain, alone), plain),
    ]
    const lasts = 3 * RATE
    expect(apart(one.left.subarray(0, lasts), other.left.subarray(0, lasts))).toBeLessThan(1e-6)
    expect(pitchAt(one.left, HZ[OPEN], 2.98)).toBeGreaterThan(-30)
  })

  it('is what it was to the last bit where no other can stop it', async () => {
    const [kit, plain] = [await kitOf(), await kitOf(PLAIN)]
    const rows = steps({ kick: 'x..x..x.', hat: '..x.x...' })
    const [one, other] = [await hear(barOf(kit, rows), kit), await hear(barOf(plain, rows), plain)]
    expect(apart(one.left, other.left)).toBe(0)
  })
})
