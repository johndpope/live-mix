// What is said of a piece before it is made into sound: the same as after it,
// but for what has to be measured.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { applyChange } from '../change'
import { outlinePiece, outlineText } from '../report'
import { pieceOf, recording } from './piece-support'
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
  }, 60_000)

  it('has the preset of each instrument, and none for a recording', async () => {
    const bed = recording('bed', { seconds: 2, loop: 'bed' }, { role: 'texture' })
    const warm = { sound: 'ember', preset: 'Warm pad' }
    const parts = { a: 'drum-kit', b: warm, c: 'bed' }
    const play = { a: { steps: { kick: 'X...' } }, b: 'C4:4', c: { hold: true } }
    const { piece } = outlinePiece(
      await pieceOf({ parts, sections: { A: { bars: 1, play } }, form: 'A' }, bed),
    )
    // A kit begins from settings of its own, which none of its presets has.
    expect(piece.parts.map(({ name, preset }) => [name, preset])).toEqual([
      ['a', null],
      ['b', 'Warm pad'],
      ['c', undefined],
    ])
  })

  it('has the preset that an instrument comes with, where none is named', async () => {
    const parts = { a: 'sub-bass', b: { sound: 'sub-bass', preset: 'Soft sub' } }
    const { piece } = outlinePiece(
      await pieceOf({
        ...{ parts, form: 'A' },
        sections: { A: { bars: 1, play: { a: 'C2:4', b: 'C2:4' } } },
      }),
    )
    expect(piece.parts.map(({ preset }) => preset)).toEqual(['Soft sub', 'Soft sub'])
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

  it('says of a loop that is cut how often it is, and that it is the same bar each time', async () => {
    const loop = { tempo: 120, beats: 8, seconds: 4, hits: true }
    const said = async (play: JsonValue): Promise<string> => {
      const song = {
        ...{ tempo: 120, parts: { drums: 'break' } },
        sections: { A: { bars: 12, play: { drums: play } } },
      }
      const piece = await pieceOf(song, recording('break', { seconds: 4, loop }))
      return outlineText(outlinePiece(piece))
    }
    const one = await said('0-4')
    expect(one).toContain('drums | break | drums | 0.0 | 12 pieces | - | 12, all alike')
    expect(one).toContain('"drums" plays the same bar over and over')
    const other = await said('0-4 | 4-6 0-2')
    expect(other).toContain('| 12 pieces | - | 12, 2 different')
    expect(other).not.toContain('over and over')
    // One that is held was never meant to change.
    expect(await said({ hold: true })).not.toContain('over and over')
  })

  it('says that a machine shows in the notes, before any of them is made into sound', async () => {
    const said = async (more: JsonObject): Promise<readonly string[]> => {
      const chords = Array<string>(8).fill('[C4 E4]:2 [D4 F4]:2').join(' | ')
      const song = {
        ...{ tempo: 96, feel: { shape: 0 }, parts: { keys: 'felt-piano' }, ...more },
        sections: { A: { bars: 8, play: { keys: chords } } },
      }
      return outlinePiece(await pieceOf(song)).remarks.map(({ code, parts }) =>
        [code, ...(parts ?? [])].join(' '),
      )
    }
    expect(await said({})).toEqual(['struck_at_once keys', 'one_touch keys'])
    // A hand rolls the chords. How hard they are struck is for whoever writes it.
    expect(await said({ performing: true })).toEqual(['one_touch keys'])
  })

  it('is short for every piece', async () => {
    for (const document of Object.values(CLEAN_PIECES)) {
      const text = outlineText(outlinePiece(await pieceOf({ tempo: 90, ...document })))
      expect(text.length).toBeLessThan(1500)
      expect(text).not.toMatch(/null|NaN|undefined|Infinity/)
    }
  })
})
