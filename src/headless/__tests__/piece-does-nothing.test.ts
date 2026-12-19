// What is told of a setting that does nothing, though it was written to do
// something: a compressor whose knee is so wide that it hardly takes anything,
// and a space whose own level is so low that no move of it opens it.

import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'

const PIECE: JsonObject = {
  ...{ title: 'A test', tempo: 84, key: 'D minor' },
  parts: { keys: { sound: 'tine-piano' } },
  sections: { A: { bars: 2, play: { keys: 'D4:8' } }, B: { bars: 2, play: { keys: 'D4:8' } } },
  form: 'A B',
}

const told = async (...changes: readonly JsonObject[]): Promise<string[]> => {
  const document = changes.reduce<JsonValue>((all, each) => applyChange(all, each), PIECE)
  const { piece, issues } = await checkPiece(document)
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  return issues.filter(({ usual }) => !usual).map(issueLine)
}

describe('a compressor of which nothing is said of the knee', () => {
  const pressed = (params: JsonObject, more: JsonObject = {}): JsonObject => ({
    parts: { keys: { effects: [{ device: 'compressor', params, ...more }] } },
  })

  it('is told where it takes next to nothing, with how much a narrow one takes', async () => {
    expect(await told(pressed({ threshold: -18, ratio: 1.5 }))).toEqual([
      'parts.keys.effects[0].params: takes 0.2 dB off a peak at -6 dB: where no "knee" is written it is 30 dB, ' +
        'and the compressor comes in that slowly. With "knee": 6 it takes 3 dB there',
    ])
    expect(await told(pressed({ threshold: -20, ratio: 3 }))).toHaveLength(1)
  })

  it('is silent where a knee is written, or is one of a preset', async () => {
    for (const knee of [0, 6, 30]) {
      expect(await told(pressed({ threshold: -18, ratio: 1.5, knee }))).toEqual([])
    }
    expect(await told(pressed({ threshold: -18, ratio: 1.5 }, { preset: 'Gentle' }))).toEqual([])
  })

  it('is silent where it takes something all the same, or was not to take anything there', async () => {
    expect(await told(pressed({ threshold: -30, ratio: 6 }))).toEqual([])
    // It lets nearly everything pass, whatever its knee is.
    expect(await told(pressed({ threshold: -18, ratio: 1 }))).toEqual([])
    expect(await told(pressed({ threshold: -3, ratio: 4 }))).toEqual([])
  })

  it('is told wherever effects stand', async () => {
    const effects = [{ device: 'compressor', params: { threshold: -18, ratio: 2 } }]
    const [ofMix, ofGroup] = [
      await told({ mix: { effects } }),
      await told({ parts: { keys: { group: 'all' } }, groups: { all: { effects } } }),
    ]
    expect(ofMix).toEqual([expect.stringMatching(/^mix\.effects\[0\]\.params: takes 0\.4 dB off/)])
    expect(ofGroup).toEqual([expect.stringMatching(/^groups\.all\.effects\[0\]\.params: takes /)])
  })
})

describe('a space that no move opens', () => {
  const hall = (level: number, moves: JsonObject, more: JsonObject = {}): JsonObject => ({
    parts: { keys: { send: { hall: -6 } } },
    spaces: { hall: { device: 'hall-reverb', level } },
    sections: { B: { moves } },
    ...more,
  })

  it('is told by its own level, from which a move of it counts', async () => {
    expect(await told(hall(-60, { 'hall.level': [-60, 0] }))).toEqual([
      'spaces.hall.level: is -60 dB, and a move of its level counts from there: at 0, the highest it goes, "hall" is still at -60 dB, and next to nothing of it is heard. ' +
        'Write "level": 0 here, and its moves say how loud it is',
    ])
  })

  it('is silent where it is heard at one place, or nothing moves it', async () => {
    expect(await told(hall(0, { 'hall.level': [-60, 0] }))).toEqual([])
    expect(await told(hall(-30, { 'hall.level': [-20, 0] }))).toEqual([])
    expect(await told(hall(-60, {}))).toEqual([])
    const both = hall(-46, { 'hall.level': [-60, 0] })
    expect(await told(both)).toHaveLength(1)
    expect(await told(both, { sections: { A: { moves: { 'hall.level': 12 } } } })).toEqual([])
  })

  it('is silent where it is heard while its level swings', async () => {
    const swinging = (to: number): JsonObject => ({ lfo: 'sine', every: 4, from: -60, to })
    expect(await told(hall(-46, { 'hall.level': swinging(12) }))).toEqual([])
    expect(await told(hall(-46, { 'hall.level': swinging(0) }))).toHaveLength(1)
  })

  it('is silent where a move shuts it that is heard elsewhere', async () => {
    expect(await told(hall(0, { 'hall.level': -80 }))).toEqual([])
    expect(await told(hall(-30, { 'hall.level': [-20, -80] }))).toEqual([])
  })

  it('counts a move over the whole piece as well', async () => {
    const moves = {
      level: [
        [0, -60],
        [8, 0],
      ],
    }
    const over = (level: number): JsonObject => ({
      parts: { keys: { send: { hall: -6 } } },
      spaces: { hall: { device: 'hall-reverb', level, moves } },
    })
    expect(await told(over(-60))).toHaveLength(1)
    expect(await told(over(0))).toEqual([])
  })
})
