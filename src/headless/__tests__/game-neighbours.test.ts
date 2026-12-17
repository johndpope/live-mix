// Two plays of a section with others around it. A note that is written past
// its end is moved by the section that follows, and strokes of the one before
// or of a pickup have a part step back in it. Where that is not the same each
// time, the section is another file.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { MAIN } from '../game/layers'
import { type MusicSound, renderMusic } from '../game/music'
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

const madeOf = async (document: JsonObject): Promise<MusicSound> =>
  renderMusic(await pieceOf(document, ...SOUNDS, WIRE), {
    ...RUN,
    layers: { beat: { parts: ['thud'] } },
  })

const mixedOf = async (document: JsonObject): Promise<PlanarAudio> => {
  const { prepared, parts } = await renderPiece(await pieceOf(document, ...SOUNDS, WIRE), RUN)
  return mixOf(prepared, parts, { sliceMs: 0 })
}

/** How far under the piece that is which the phrases of it differ from it by, going round, in dB. */
const offFrom = async (document: JsonObject, { phrases, fileDb }: MusicSound): Promise<number> => {
  const mix = await mixedOf(document)
  return apart(around(phrases, mix.channels[0].length), mix, gainOf(-fileDb))
}

/** Bars of two seconds that go round: `a` comes with `b` after it and with `c`. */
const piece = (parts: JsonObject, sections: JsonObject, more: JsonObject = {}): JsonObject => ({
  ...{ feel: STRICT, loop: true, form: 'a b a c', parts, sections },
  ...more,
})

describe('a note that is written past the end of its section', () => {
  /** One that begins in `a`, with so many beats, and what `b` does while it goes on. */
  const over = (beats: number, doing: JsonObject, wire: JsonObject = {}, more: JsonObject = {}) => {
    const rests = { bars: 2, play: { thud: 'x...............' } }
    return piece(
      { wire: { sound: 'long-wire', ...wire }, thud: 'thud' },
      {
        a: { bars: 1, play: { wire: { notes: [[0, beats, 'C4']] } } },
        ...{ b: { ...rests, ...doing }, c: rests },
      },
      more,
    )
  }
  const low = { device: 'filter', params: { type: 'Low pass', frequency: 8000 } }

  it.each<[string, JsonObject, JsonObject?, JsonObject?]>([
    ['turns the part down', { moves: { 'wire.level': -18 } }],
    [
      'turns its group down',
      { moves: { 'band.level': -18 } },
      { group: 'band' },
      { groups: { band: {} } },
    ],
    [
      'opens the room it is in',
      { moves: { 'hall.level': [-24, 12] } },
      { send: { hall: 0 } },
      { spaces: { hall: 'hall-reverb' } },
    ],
    [
      'closes a filter of the mix',
      { moves: { 'mix.frequency': 100 } },
      {},
      { mix: { effects: [low] } },
    ],
    [
      'has the part step back',
      { play: { thud: 'x...x...x...x...' } },
      { duck: { by: 'thud', down: 18, back: 1 } },
    ],
  ])('is another file where the section after it %s', async (_, doing, wire, more) => {
    const document = over(8, doing, wire, more)
    const made = await madeOf(document)
    expect(made.again).toEqual([made.phrases[2].layers.get(MAIN)])
    expect(await offFrom(document, made)).toBeLessThan(-40)
  })

  it('is one file where nothing is done to it until it has ended', async () => {
    const late = {
      moves: {
        'wire.level': [
          [0, 0],
          [4, 0],
          [4, -18],
        ],
      },
    }
    expect((await madeOf(over(8, late))).again).toEqual([])
    expect((await madeOf(over(9, late))).again).toHaveLength(1)
    // What a room has left of a section is moved as it was the first time.
    const room = [{ send: { hall: 0 } }, { spaces: { hall: 'hall-reverb' } }] as const
    expect((await madeOf(over(4, { moves: { 'hall.level': -24 } }, ...room))).again).toEqual([])
    // A drum is written until its next stroke, and this one is over long before the end of its bar.
    const strokes = piece(
      { kit: 'club-kit' },
      {
        a: { bars: 1, play: { kit: { steps: { kick: 'x...............' } } } },
        ...{ b: { bars: 1, play: {}, moves: { 'kit.level': -18 } }, c: { bars: 1, play: {} } },
      },
    )
    expect((await madeOf(strokes)).again).toEqual([])
  })
})

describe('a part that steps back for another one', () => {
  /** A held tone that does so in each section for strokes in a layer of their own. */
  const steps = (
    strokes: Readonly<Record<string, JsonObject>>,
    back: number,
    form = 'a b a c',
  ): JsonObject =>
    piece(
      { wire: { sound: 'long-wire', duck: { by: 'thud', down: 12, back } }, thud: 'thud' },
      Object.fromEntries(
        Object.entries(strokes).map(([name, { thud, ...more }]) => [
          name,
          { bars: 1, play: { wire: 'C4:4', ...(thud !== undefined && { thud }) }, ...more },
        ]),
      ),
      { form },
    )

  it('is another file where the section after it has a pickup with strokes in it', async () => {
    const thud = { notes: [-2, -1, 0].map((beat) => [beat, 1, 'C2']) }
    const document = steps({ a: {}, b: { pickup: 2, thud }, c: {} }, 1)
    const made = await madeOf(document)
    expect(made.again).toEqual([made.phrases[2].layers.get(MAIN)])
    expect(await offFrom(document, made)).toBeLessThan(-40)
  })

  // In the second of these the section with the stroke is the last one of the round before.
  it.each(['a b a c', 'a c a b'])(
    'is another file where it is still on its way back from a stroke of the section before, in %s',
    async (form) => {
      const strokes = { b: { thud: 'x.............x.' }, c: { thud: 'x...............' } }
      const document = steps({ a: {}, ...strokes }, 2, form)
      const made = await madeOf(document)
      expect(made.again).toEqual([made.phrases[2].layers.get(MAIN)])
      expect(await offFrom(document, made)).toBeLessThan(-40)
    },
  )

  it('is one file where it has come back by then, or steps back again as the section begins', async () => {
    const back = steps({ a: {}, b: { thud: 'x...........x...' }, c: { thud: 'x...' } }, 1)
    expect((await madeOf(back)).again).toEqual([])
    const again = { a: { thud: 'x...' }, b: { thud: 'x.............x.' }, c: { thud: 'x...' } }
    const document = steps(again, 2)
    const made = await madeOf(document)
    expect(made.again).toEqual([])
    expect(await offFrom(document, made)).toBeLessThan(-40)
  })
})
