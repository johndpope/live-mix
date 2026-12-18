// How loud all of a piece comes to the effects of its mix where it says that
// itself. It is made without them first, heard, and then goes through them.
// But for how hard they are met, that is to be found nowhere: everything
// lies and moves as it does in a mix that is made in one go.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { issueLine } from '../issues'
import { checkPiece, type CheckedPiece } from '../piece/check'
import { HeldRenders } from '../piece/held'
import { type RenderedPiece, renderPiece, type RenderPieceOptions } from '../piece/render'
import { dbOf, loudnessOf } from '../piece/series'
import { rowsOf } from '../report/rows'
import { bandsOf } from '../piece/bands'
import { apart, RATE, SOUNDS } from './game-support'
import { pieceOf, STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const PARTS = {
  thud: { sound: 'thud', send: { hall: -6 } },
  air: { sound: 'air', group: 'far' },
  bell: { sound: 'bell', group: 'far' },
}
/** Strokes, a pad and a tune, with nothing that moves. */
const STILL: JsonObject = {
  ...{
    feel: STRICT,
    parts: PARTS,
    groups: { far: { level: -2 } },
    spaces: { hall: 'plate-reverb' },
  },
  sections: {
    quiet: {
      bars: 1,
      play: { thud: 'x...x...x...x..x', air: { hold: true }, bell: 'C5:2 E5:1 G5:1' },
    },
    busy: {
      bars: 1,
      play: { thud: 'x.x.x...x.x.x...', air: { hold: true }, bell: 'D5:1 F5:1 A5:1 F5:1' },
    },
  },
  form: 'quiet busy',
}
/** The same far down, on the way of a part, of its group and of the whole. */
const DOWN: JsonObject = {
  ...STILL,
  parts: { ...PARTS, thud: { ...PARTS.thud, moves: { level: -9 } } },
  groups: { far: { level: -2, moves: { level: -8 } } },
}

/** What several pieces here have in common is made once. */
const RUN = { sampleRate: RATE, sliceMs: 0, held: new HeldRenders() }

const madeOf = async (
  document: JsonObject,
  mix: JsonObject,
  options: RenderPieceOptions = RUN,
): Promise<RenderedPiece> => renderPiece(await pieceOf({ ...document, mix }, ...SOUNDS), options)

/** What a piece comes to its effects with: they are one that leaves it as it is, and no peak is held down. */
const came = async (document: JsonObject, mix: JsonObject): Promise<number> => {
  const { loudness, gainDb } = await madeOf(document, {
    ...{ loudness: -30, effects: ['utility'] },
    ...mix,
  })
  return loudness - gainDb
}

describe('how loud a mix comes to its effects', () => {
  it.each([false, true])(
    'is what it says in "into", whatever moves its levels, where it goes round: %s',
    async (loop) => {
      const moves = { level: -3 }
      const [still, down] = [STILL, DOWN].map((each) => ({ ...each, loop }))
      // Where nothing is said of it, it is near that only for one that nothing moves.
      expect(Math.abs((await came(still, {})) + 20)).toBeLessThan(1)
      expect(await came(down, { moves })).toBeLessThan(-26)
      expect(await came(down, { moves, into: -20 })).toBeCloseTo(-20, 1)
      expect(await came(down, { moves, into: -26 })).toBeCloseTo(-26, 1)
      expect(await came(still, { into: -20 })).toBeCloseTo(-20, 1)
    },
  )

  it('is that with what its spaces give back and with what its groups do', async () => {
    const spaces = { hall: { device: 'plate-reverb', level: 6 } }
    expect(await came({ ...STILL, spaces }, {})).toBeGreaterThan(-18.5)
    expect(await came({ ...STILL, spaces }, { into: -20 })).toBeCloseTo(-20, 1)
    const effects = [{ device: 'compressor', params: { threshold: -50, ratio: 10 } }]
    const groups = { far: { effects } }
    expect(await came({ ...STILL, groups }, { into: -20 })).toBeCloseTo(-20, 1)
  })

  it('is that of one round, and not of what is heard before it for the tails of its end', async () => {
    const play = { air: { hold: true } }
    const document = {
      ...{ feel: STRICT, loop: true, form: 'soft loud', parts: { air: 'air' } },
      sections: {
        soft: { bars: 8, play, moves: { 'air.level': -10 } },
        loud: { bars: 4, play },
      },
    }
    expect(await came(document, { into: -20 })).toBeCloseTo(-20, 1)
  })

  it('stays as it is where nothing in it is loud enough to be heard', async () => {
    const parts = { bell: { sound: 'bell', moves: { level: -60 } } }
    const sections = { quiet: { bars: 1, play: { bell: 'C5:4' } } }
    const document = { ...{ feel: STRICT, form: 'quiet' }, parts, sections }
    expect((await madeOf(document, { effects: ['utility'], into: -20 })).up).toBe(1)
    // And where it comes to none.
    expect((await madeOf(STILL, { into: -40 })).up).toBe(1)
  })

  it('is brought in where it is out of reach, and does nothing where there are no effects', async () => {
    const read = (mix: JsonObject): Promise<CheckedPiece> =>
      checkPiece({
        ...{ title: 'A test', tempo: 120, seed: 1, parts: { keys: { sound: 'felt-piano' } } },
        ...{ sections: { A: { bars: 1, play: { keys: 'D4:4' } } }, mix },
      })
    const { piece, issues } = await read({ effects: ['tape'], into: -60 })
    expect(issues.map(issueLine)).toEqual([
      'mix.into: how loud it comes to its effects, in LUFS, goes from -40 to -6: -60 was brought to -40',
    ])
    expect(piece?.mix.into).toBe(-40)
    expect((await read({ effects: ['tape'] })).piece?.mix).not.toHaveProperty('into')
    const none = 'mix.into: does nothing: the mix has no effects to come to'
    expect((await read({ into: -20 })).issues.map(issueLine)).toEqual([none])
    expect((await read({ effects: [], into: -20 })).issues.map(issueLine)).toEqual([none])
    // One that could not be read is all there is to say.
    const { issues: wrong } = await read({ effects: ['tapeworm'], into: -20 })
    expect(wrong.map(({ kind, path }) => [kind, path])).toEqual([['wrong', 'mix.effects[0]']])
  })
})

describe('a mix that is made without its effects first', () => {
  it.each([false, true])(
    'is as it is in one go where it comes there as loud, where it goes round: %s',
    async (loop) => {
      const effects: JsonObject[] = [
        { device: 'ambient-eq', params: { body: -4 } },
        { device: 'compressor', params: { threshold: -24, ratio: 4 } },
        { device: 'saturator', params: { driveDb: 6 } },
      ]
      const presence = { lfo: 'sine', hz: 6, from: -9, to: 9 }
      const moves = { level: [-12, 0], 'compressor.threshold': [-24, -40] }
      const mix = { effects, moves: { ...moves, 'ambient-eq.presence': presence } }
      const document = { ...DOWN, loop }
      const { up } = await madeOf(document, { ...mix, into: -20 })
      expect(up).toBeGreaterThan(1.5)
      const there = await madeOf(document, { ...mix, into: -20 - dbOf(up) })
      expect(there.up).toBeCloseTo(1, 6)
      const { audio } = await madeOf(document, mix)
      expect(apart(there.audio, audio)).toBeLessThan(-100)
    },
  )

  it('has parts of which is said how loud they are in the file', async () => {
    const parts = { bell: 'bell' }
    const sections = { quiet: { bars: 1, play: { bell: 'C5:1 E5:1 G5:2' } } }
    const document = { ...{ feel: STRICT, form: 'quiet' }, parts, sections }
    const rendered = await madeOf(document, { loudness: -24, effects: ['utility'], into: -34 })
    const [{ power }] = rowsOf(rendered, bandsOf(rendered.audio))
    expect(loudnessOf(power)).toBeCloseTo(-24, 0)
  })

  it('tells how far it is, from nothing to all of it', async () => {
    const told: number[] = []
    const onProgress: RenderPieceOptions['onProgress'] = ({ done }) => told.push(done)
    const mix = { effects: ['compressor'], into: -20 }
    await madeOf(STILL, mix, { ...RUN, sliceMs: 1, onProgress })
    expect(told).toEqual([...told].sort((a, b) => a - b))
    expect(told.at(-1)).toBeCloseTo(1, 6)
  })
})
