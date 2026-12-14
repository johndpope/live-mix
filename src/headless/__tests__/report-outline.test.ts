// What is said of a piece before it is made into sound: the same as after it,
// but for what has to be measured.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { applyChange } from '../change'
import { outlinePiece, outlineText } from '../report'
import { pieceOf } from './piece-support'
import { CLEAN_PIECES } from './report-pieces'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const TUNE: JsonObject = {
  title: 'A tune',
  tempo: 96,
  key: 'C major',
  parts: { keys: { sound: 'felt-piano', level: -2 }, bass: 'string-bass', rest: 'flute' },
  sections: {
    A: { bars: 2, play: { keys: 'C4:2 F#4:2 | E4:4', bass: { hold: 'C2' } } },
    B: { like: 'A', bars: 1, play: { bass: 'off', keys: 'G4:4' } },
  },
  form: 'A B A',
}

describe('the outline of a piece', () => {
  it('is what its report says that nothing has to be heard for', async () => {
    const { report, rendered } = await new Reporter().of(TUNE)
    const { title, seconds, piece } = outlinePiece(rendered.prepared.piece)
    expect({ title, seconds }).toEqual({ title: 'A tune', seconds: 12.5 })
    expect(report.piece).toMatchObject(piece)
    expect(piece.sections.map(({ name, bar, parts }) => [name, bar, parts])).toEqual([
      ['A', 1, ['keys', 'bass']],
      ['B', 3, ['keys']],
      ['A', 4, ['keys', 'bass']],
    ])
    expect(piece.parts.map(({ name, notes, bars }) => [name, notes, bars])).toEqual([
      ['keys', 7, 5],
      ['bass', 0, 4],
    ])
  })

  it('has a part as far from its place as its own level and that of its group put it', async () => {
    const grouped = { ...TUNE, groups: { low: { level: -4 } } }
    const { piece } = outlinePiece(
      await pieceOf(
        applyChange(grouped, {
          parts: { keys: { group: 'low' }, bass: { sound: 'string-bass', group: 'low' } },
        }) as JsonObject,
      ),
    )
    expect(piece.parts.map(({ name, level }) => [name, level])).toEqual([
      ['keys', -6],
      ['bass', -4],
    ])
  })

  it('says as text who plays what and when, with what is most likely a slip', async () => {
    const text = outlineText(outlinePiece(await pieceOf(TUNE)))
    expect(text.split('\n')).toEqual([
      'A tune: 12.5 s, 5 bars, 96 BPM, C major',
      '',
      'section | bars | starts | notes a bar | plays',
      'A | 2 | bar 1 (0:00) and bar 4 (0:08) | 1.5 | all',
      'B | 1 | bar 3 (0:05) | 1.0 | keys',
      '',
      'part | sound | role | level | notes | what | bars',
      'keys | felt-piano | chords | -2.0 | 7 | C4 to G4 | 5, 3 different',
      'bass | string-bass | bass | 0.0 | held | C2 | 4, all alike',
      '',
      'worth a look, by taste:',
      '- one note is outside both the chord and the key: F#4 ("keys" in A, bar 1, beat 3, 2 times)',
    ])
  })

  it('is short for every piece', async () => {
    for (const document of Object.values(CLEAN_PIECES)) {
      const text = outlineText(outlinePiece(await pieceOf({ tempo: 90, ...document })))
      expect(text.length).toBeLessThan(1500)
      expect(text).not.toMatch(/null|NaN|undefined|Infinity/)
    }
  })
})
