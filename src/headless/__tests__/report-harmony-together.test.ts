// The notes of a piece of which not all parts sound at one time. Parts that never do are not beside
// each other, and neither is in the harmony that the other is read by.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { issueLine } from '../issues'
import { inline } from '../jobs'
import { HeldRenders } from '../piece'
import { checkPiece } from '../piece/check'
import { type Problem } from '../report'
import { harmonyBefore, wrongTogether } from '../report/harmony-before'
import { sheetOf } from '../sheet'
import { STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const held = new HeldRenders()

/** What is wrong with a piece as a whole, and in each set of its parts. */
async function wrongIn(written: JsonObject, ...sets: readonly (readonly string[])[]) {
  const { piece, document, issues } = await checkPiece({
    ...{ title: 'A test', tempo: 100, feel: STRICT },
    ...written,
  })
  if (!piece || !document) throw new Error(issues.map(issueLine).join('\n'))
  const [sheet, how] = [await sheetOf(piece), { workers: inline, held }]
  const { problems } = await harmonyBefore(piece, document, sheet, how)
  return { whole: problems, each: await wrongTogether(piece, document, sheet, sets, how) }
}
const said = (problems: readonly Problem[]): string[] => problems.map((each) => each.said)

const CALM = {
  piano: 'E4:2 G4:2 | A4:2 E4:2 | F4:2 A4:2 | G4:4',
  pad: '[C4 E4 G4 B4]:4 | [A3 C4 E4 G4]:4 | [F3 A3 C4 E4]:4 | [G3 B3 D4 F4]:4',
}
const STORM = {
  horns: 'Eb4:2 Gb4:2 | Ab4:2 F4:2 | Gb4:2 Bb4:2 | Ab4:4',
  low: 'Eb2:4 | Db2:4 | Eb2:4 | Db2:4',
}
/** A calm in C and a storm in E flat minor, of which nobody wrote a key or a chord. */
const night = (play: JsonObject = {}): JsonObject => ({
  parts: {
    ...{ piano: { sound: 'felt-piano', role: 'lead' }, pad: { sound: 'Warm chorus pad' } },
    ...{ horns: { sound: 'horns', role: 'lead' }, low: { sound: 'string-bass', role: 'bass' } },
  },
  sections: { A: { bars: 4, play: { ...CALM, ...STORM, ...play } } },
})

describe('parts that never sound at one time', () => {
  it('are not held against each other, and each has the harmony of its own', async () => {
    const { whole, each } = await wrongIn(night(), ['piano', 'pad'], ['horns', 'low'])
    expect(whole.length).toBeGreaterThan(1)
    expect(each).toEqual([])
  })

  it('leave a wrong note of one of them to be told, with the note that fits its own harmony', async () => {
    const wrong = night({ piano: 'E4:2 G4:2 | A4:2 E4:2 | F#4:2 A4:2 | G4:4' })
    const { each } = await wrongIn(wrong, ['piano', 'pad'], ['horns', 'low'])
    expect(each).toEqual([
      expect.objectContaining({
        ...{ code: 'clash', parts: ['piano', 'pad'], sections: ['A'] },
        said: expect.stringMatching(
          /^"piano" rubs with "pad": F#4 beside F3, .* in A, bar 3, beat/,
        ),
        how: 'Write F4 or E4 for F#4 in A, bar 3, beat 1',
      }),
    ])
  })
})

describe('all parts of a piece in one set', () => {
  it('are told of as the piece is', async () => {
    const { whole, each } = await wrongIn(night(), ['piano', 'pad', 'horns', 'low'])
    expect(each).toEqual(whole)
  })
})

describe('what is wrong in two sets', () => {
  /** The voice is there always, and rubs with the keys that are too. */
  const piece = (more: JsonObject = {}): JsonObject => ({
    ...{ key: 'D minor', tempo: 120 },
    parts: {
      ...{ keys: { sound: 'tine-piano' }, voice: { sound: 'flute' } },
      ...{ high: { sound: 'Felted glockenspiel' }, low: { sound: 'string-bass' } },
    },
    sections: {
      A: {
        ...{ bars: 4, chords: 'Dm | Dm | Dm | Dm' },
        play: {
          keys: Array.from({ length: 4 }, () => '[D4 F4 A4]:4').join(' | '),
          voice: 'r:8 Eb4:3 r:5',
          ...more,
        },
      },
    },
  })

  it('is told once', async () => {
    const wrong = piece({ high: 'A5:16', low: 'D2:16' })
    const { each } = await wrongIn(wrong, ['keys', 'voice', 'high'], ['keys', 'voice', 'low'])
    expect(said(each)).toEqual([expect.stringContaining('"voice" rubs with "keys": Eb4 beside D4')])
  })

  it('is told before what is not as bad, whichever set has that', async () => {
    const wrong = piece({ low: 'D2:4 | D2:4 | D2:4 | D2:3 r:1', high: 'r:12 Bb4:0.5 r:3.5' })
    const { each } = await wrongIn(wrong, ['keys', 'high'], ['keys', 'voice', 'low'])
    expect(said(each)[0]).toContain('"voice" rubs with "keys"')
  })
})
