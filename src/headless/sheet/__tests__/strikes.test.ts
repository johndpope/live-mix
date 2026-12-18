import { afterAll, beforeAll, describe, expect, test } from 'vitest'

import { type JsonObject } from '../../../core/json'
import { setAssetReader } from '../../../dsp/assets'
import { pieceOf, recording, STRICT } from '../../__tests__/piece-support'
import { readAssetsFromSource } from '../../__tests__/support'
import { inline } from '../../jobs'
import { type PartSound } from '../../piece'
import { perform } from '../../piece/perform'
import { Timeline } from '../../piece/timeline'
import { strikesOf } from '../strikes'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** What is asked for the one part of a piece. */
async function asked(
  part: JsonObject,
  play: JsonObject | string,
  ...sounds: readonly PartSound[]
): Promise<ReturnType<typeof strikesOf>> {
  const piece = await pieceOf(
    { feel: STRICT, parts: { a: part }, sections: { A: { bars: 4, play: { a: play } } } },
    ...sounds,
  )
  const [played] = perform(piece, new Timeline(piece.form, piece.loop))
  return strikesOf(played, { workers: inline, seed: 1 })
}

describe('the keys that are struck', () => {
  test('are those that a part plays, each once', async () => {
    const strikes = await asked({ sound: 'organ' }, 'C4:1 E4 G4 E4 | [C4 G4]:4')
    expect(strikes.map(({ key }) => key)).toEqual([60, 64, 67])
    expect(new Set(strikes.map(({ ask }) => ask.key)).size).toBe(3)
  })

  test('are the held ones too', async () => {
    const strikes = await asked({ sound: 'organ' }, { hold: ['C3', 'G3'] })
    expect(strikes.map(({ key }) => key)).toEqual([48, 55])
  })

  test('are no more than twelve, from the lowest to the highest', async () => {
    const all = Array.from({ length: 31 }, (_, i) => 40 + i)
    const strikes = await asked(
      { sound: 'organ' },
      { notes: all.map((note, i) => [i / 8, 0.125, note, 90]) },
    )
    const keys = strikes.map(({ key }) => key)
    expect(keys).toHaveLength(12)
    expect(keys[0]).toBe(40)
    expect(keys[11]).toBe(70)
    const apart = keys.slice(1).map((key, i) => key - keys[i])
    expect(Math.max(...apart)).toBeLessThanOrEqual(3)
  })

  test('are none of a kit, and none of a recording', async () => {
    expect(await asked({ sound: 'drum-kit' }, { kick: 'x... x...' })).toEqual([])
    const own = recording('mine', { seconds: 1, note: 60 }, { range: [36, 84] })
    expect(await asked({ sound: 'mine' }, 'C4', own)).toEqual([])
  })

  test('are the same thing wherever they are played, and another through other effects', async () => {
    const [plain] = await asked({ sound: 'organ' }, 'C4')
    const [later] = await asked({ sound: 'organ', level: -4, pan: 0.3 }, 'r:2 C4')
    const [driven] = await asked({ sound: 'organ', effects: ['analog-drive'] }, 'C4')
    expect(later.ask.key).toBe(plain.ask.key)
    expect(driven.ask.key).not.toBe(plain.ask.key)
  })
})

describe('what a key sounds', () => {
  const tonesOf = async (part: JsonObject, play: string): Promise<number[]> => {
    const [{ ask }] = await asked(part, play)
    const { tones } = await ask.find()
    return tones.map(({ semitones }) => Math.round(semitones))
  }

  test('is its own note, for most', async () => {
    expect(await tonesOf({ sound: 'felt-piano' }, 'E4')).toEqual([0])
  })

  test('comes with its key and with how often it is struck', async () => {
    const [{ ask }] = await asked({ sound: 'felt-piano' }, 'E4')
    expect(await ask.find()).toMatchObject({ key: 64, strokes: 1, tones: [{ late: 0 }] })
  })

  test('is one stroke where it is bowed, though its loudness comes and goes', async () => {
    const strikes = await asked({ sound: 'bowed-string' }, 'C5:1 D5 D#5 F5')
    const strokes = await Promise.all(strikes.map(async ({ ask }) => (await ask.find()).strokes))
    expect(strokes).toEqual([1, 1, 1, 1])
  })

  test('is what an effect of the part makes of it', async () => {
    const up = { device: 'pitch-shifter', params: { pitchA: 7, mix: 1 } }
    expect(await tonesOf({ sound: 'felt-piano', effects: [up] }, 'E4')).toEqual([7])
  })
})
