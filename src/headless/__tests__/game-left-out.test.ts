// What layers can not share. Two sounds through a compressor together are
// not what they are through it apart, so where the parts of two layers meet
// in one it has to go, and whoever asked has to be told of it.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { withoutShared } from '../game/left-out'
import { type Piece } from '../piece/format'
import { SOUNDS } from './game-support'
import { pieceOf } from './piece-support'
import { readAssetsFromSource } from './support'

// Each device is heard three times over, which takes its time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RUN = { sampleRate: 48_000, sliceMs: 0 }

/** A kick and a tune in one group and in one hall, and noise beside them. */
const DRIVEN: JsonObject = {
  parts: {
    thud: { sound: 'thud', group: 'strip', send: { hall: -12 } },
    bell: { sound: 'bell', group: 'strip', send: { hall: -6 } },
    air: 'air',
  },
  groups: { strip: { effects: ['tape', 'eq3'] } },
  spaces: { hall: { device: 'hall-reverb', effects: ['saturator'] } },
  mix: { effects: ['compressor', 'eq3'] },
  sections: {
    a: {
      bars: 1,
      play: { thud: 'x...x...x...x...', bell: 'C5:4', air: { hold: true } },
      moves: { 'mix.eq3.lowGain': [-3, 0], 'mix.ratio': [2, 4], 'strip.eq3.highGain': [0, 2] },
    },
  },
  form: 'a',
}

/** Each part in the layer named for it, and all others in `main`. */
const layered =
  (...parts: string[]) =>
  (part: string): string =>
    parts.includes(part) ? part : 'main'

const namesOf = ({ mix, groups, spaces }: Piece): Record<string, string[]> => ({
  mix: mix.effects.map(({ deviceId }) => deviceId),
  ...Object.fromEntries(
    groups.map(({ name, effects }) => [name, effects.map(({ deviceId }) => deviceId)]),
  ),
  ...Object.fromEntries(
    spaces.map(({ name, devices }) => [name, devices.map(({ deviceId }) => deviceId)]),
  ),
})

describe('what layers share', () => {
  it('is left out where it works by level, and named with the place it had', async () => {
    const piece = await pieceOf(DRIVEN, ...SOUNDS)
    const { piece: bare, leftOut } = await withoutShared(piece, layered('thud'), RUN)
    expect(leftOut).toEqual([
      { device: 'compressor', where: 'mix' },
      { device: 'tape', where: 'group', of: 'strip' },
      { device: 'saturator', where: 'space', of: 'hall' },
    ])
    expect(namesOf(bare)).toEqual({ mix: ['eq3'], strip: ['eq3'], hall: ['hall-reverb'] })
    // What moved an equalizer still moves it, where it stands now.
    expect(bare.form[0].moves.map(({ target }) => target)).toEqual([
      { kind: 'control', of: 'mix', device: 0, control: 'lowGain' },
      { kind: 'control', of: 'strip', device: 0, control: 'highGain' },
    ])
  })

  it('leaves what moves over the whole piece with its device as well', async () => {
    const moves = { ratio: 3, level: [-6, 0], 'eq3.midGain': -2 }
    const mix = { effects: ['compressor', 'eq3'], moves }
    const piece = await pieceOf({ ...DRIVEN, mix }, ...SOUNDS)
    const { piece: bare } = await withoutShared(piece, layered('thud'), RUN)
    expect(bare.moves.map(({ target }) => target)).toEqual([
      { kind: 'level', of: 'mix' },
      { kind: 'control', of: 'mix', device: 0, control: 'midGain' },
    ])
  })

  it('stays where one layer has all the parts that go through it', async () => {
    const piece = await pieceOf(DRIVEN, ...SOUNDS)
    const { piece: bare, leftOut } = await withoutShared(piece, layered('air'), RUN)
    expect(leftOut).toEqual([{ device: 'compressor', where: 'mix' }])
    expect(namesOf(bare)).toEqual({
      ...{ mix: ['eq3'], strip: ['tape', 'eq3'] },
      hall: ['hall-reverb', 'saturator'],
    })
  })

  it('is nothing in a piece with no layers', async () => {
    const piece = await pieceOf(DRIVEN, ...SOUNDS)
    expect(await withoutShared(piece, layered(), RUN)).toEqual({ piece, leftOut: [], apart: [] })
  })

  it('takes a space along that has nothing else in it, with what is sent there', async () => {
    const piece = await pieceOf(
      {
        ...DRIVEN,
        ...{ groups: { strip: {} }, mix: {} },
        spaces: { hall: 'saturator' },
        sections: {
          a: {
            ...{ bars: 1, play: { thud: 'x...x...x...x...', bell: 'C5:4' } },
            moves: { 'hall.level': [-6, 0], 'bell.level': [-6, 0] },
          },
        },
      },
      ...SOUNDS,
    )
    const { piece: bare, leftOut } = await withoutShared(piece, layered('thud'), RUN)
    expect(leftOut).toEqual([{ device: 'saturator', where: 'space', of: 'hall' }])
    expect(bare.spaces).toEqual([])
    expect(bare.parts.map(({ sends }) => sends.size)).toEqual([0, 0, 0])
    expect(bare.form[0].moves.map(({ target }) => target.of)).toEqual(['bell'])
  })

  it('is asked as the piece has it set, also where a section or the whole of it moves it', async () => {
    const still = { device: 'compressor', params: { threshold: 0, knee: 0 } }
    const of = async (moves: JsonObject, long: JsonObject = {}) =>
      withoutShared(
        await pieceOf(
          {
            ...{ parts: { thud: 'thud', bell: 'bell' }, form: 'a' },
            mix: { effects: [still], moves: long },
            sections: { a: { bars: 1, play: { thud: 'x...', bell: 'C5:4' }, moves } },
          },
          ...SOUNDS,
        ),
        layered('thud'),
        RUN,
      )
    // One that holds down only what is over full scale has nothing to do.
    expect((await of({})).leftOut).toEqual([])
    expect((await of({ 'mix.threshold': [0, -40, 0] })).leftOut).toHaveLength(1)
    expect((await of({}, { threshold: -40 })).leftOut).toHaveLength(1)
  })

  it('is a room all the same: each layer has one of its own, which is told', async () => {
    const piece = await pieceOf(
      {
        parts: {
          thud: { sound: 'thud', send: { hall: -12 } },
          bell: { sound: 'bell', send: { hall: -6 } },
        },
        ...{ spaces: { hall: 'spring-reverb' }, form: 'a' },
        sections: { a: { bars: 1, play: { thud: 'x...', bell: 'C5:4' } } },
      },
      ...SOUNDS,
    )
    const { piece: bare, leftOut, apart } = await withoutShared(piece, layered('thud'), RUN)
    expect(leftOut).toEqual([])
    expect(apart).toEqual([{ device: 'spring-reverb', where: 'space', of: 'hall' }])
    expect(namesOf(bare)).toMatchObject({ hall: ['spring-reverb'] })
  })
})
