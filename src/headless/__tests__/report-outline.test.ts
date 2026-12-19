// What is said of a piece before it is made into sound: the same as after it,
// but for what has to be measured.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { applyChange } from '../change'
import { MIX_PRESETS } from '../piece'
import { outlinePiece, outlineText } from '../report'
import { pieceOf, recording } from './piece-support'
import { CLEAN_PIECES } from './report-pieces'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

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

/** The cells of what is said of each part of a piece, one line for each. */
async function linesOf(document: JsonObject): Promise<readonly (readonly string[])[]> {
  const lines = outlineText(outlinePiece(await pieceOf(document))).split('\n')
  const from = lines.findIndex((line) => line.startsWith('part |')) + 1
  return lines.slice(from, lines.indexOf('', from)).map((line) => line.split(' | '))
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
      'keys | felt-piano: Felt | chords | -2.0 | 7 | C4 to G4 | 5, 3 different',
      'bass | string-bass: Warm fingers | bass | 0.0 | held | C2 | 4, all alike',
      '',
      'worth a look:',
      '- one note is outside both the chord and the key: F#4 ("keys" in A, bar 1, beat 3, 2 times)',
    ])
  })

  it('says what the whole goes through: a ready chain by its name, with what is turned in it', async () => {
    // What moves in a part is said of that part, and not of the mix.
    const keys = { sound: 'felt-piano', effects: ['tape'], moves: { 'tape.drive': 0.2 } }
    const song = { ...TUNE, parts: { ...(TUNE.parts as JsonObject), keys } }
    const outlined = async (mix: JsonObject): Promise<ReturnType<typeof outlinePiece>> =>
      outlinePiece(await pieceOf({ ...song, mix }))
    const line = async (mix: JsonObject): Promise<string | undefined> => {
      const [, second] = outlineText(await outlined(mix)).split('\n')
      return second === '' ? undefined : second
    }
    expect((await outlined({ fadeOut: 2, moves: { level: -2 } })).piece.through).toBeUndefined()
    expect(await line({ loudness: -20 })).toBeUndefined()
    const preset = 'House and garage'
    expect(await line({ preset })).toBe(
      'mix: the chain "House and garage", for -14 LUFS and no peak over -4 dBTP',
    )
    // It is known by its effects alone, and not by the loudness and the peak it came with.
    const knobs = { level: -2, 'ambient-eq.air': 3, driveDb: [9] }
    const ways = { 'tape.drive': [0.1, 0.4], width: { lfo: 'sine', every: 8, from: 0.4, to: 0.6 } }
    const turned = { preset, loudness: -18, peak: -2, moves: { ...knobs, ...ways } }
    expect((await outlined(turned)).piece.through).toEqual({
      chain: preset,
      effects: ['ambient-eq', 'compressor', 'tape', 'stereo-widener', 'saturator'],
      turned: {
        ...{ 'ambient-eq.air': 3, 'saturator.driveDb': 9 },
        ...{ 'tape.drive': null, 'stereo-widener.width': null },
      },
      inSections: [],
    })
    expect(await line(turned)).toBe(
      'mix: the chain "House and garage", with ambient-eq.air at 3 (1 in the chain), saturator.driveDb at 9 (12 in the chain), tape.drive that moves and stereo-widener.width that moves, for -18 LUFS and no peak over -2 dBTP',
    )
  })

  it('says how loud it comes there, unless that is as the chain has it', async () => {
    const said = async (mix: JsonObject): Promise<[into: unknown, line: string]> => {
      const outline = outlinePiece(await pieceOf({ ...TUNE, mix }))
      return [outline.piece.through?.into, outlineText(outline).split('\n')[1]]
    }
    const preset = 'House and garage'
    expect((await said({ preset, into: -20 }))[0]).toBeUndefined()
    expect(await said({ preset, into: -26, moves: { 'tape.drive': 0.1 } })).toEqual([
      -26,
      'mix: the chain "House and garage", with "into" at -26 and tape.drive at 0.1 (0.25 in the chain), for -14 LUFS and no peak over -4 dBTP',
    ])
    const [, , , { mix: chain }] = MIX_PRESETS
    const { into, ...others } = chain
    expect(await said(others)).toEqual([
      null,
      'mix: the chain "House and garage", with no "into", for -14 LUFS and no peak over -4 dBTP',
    ])
    expect(await said({ effects: ['tape'], into })).toEqual([
      -20,
      'mix: tape, with "into" at -20, for -14 LUFS and no peak over -1 dBTP',
    ])
    expect((await said({ effects: ['tape'] }))[0]).toBeUndefined()
  })

  it('says what sections turn in it for themselves, each once', async () => {
    const own = { 'mix.level': -1, 'keys.level': -2, 'mix.stereo-widener.width': 0.6 }
    const { A, B } = TUNE.sections as { A: JsonObject; B: JsonObject }
    const sections = {
      A: { ...A, moves: own },
      B: { ...B, moves: { 'mix.width': 0.4, 'mix.ambient-eq.air': [0, 3] } },
    }
    const mix = { preset: 'Slow and wide', moves: { 'ambient-eq.air': 1 } }
    const outline = outlinePiece(await pieceOf({ ...TUNE, sections, mix }))
    expect(outline.piece.through).toMatchObject({
      turned: { 'ambient-eq.air': 1 },
      inSections: ['stereo-widener.width', 'ambient-eq.air'],
    })
    expect(outlineText(outline).split('\n')[1]).toBe(
      'mix: the chain "Slow and wide", with ambient-eq.air at 1 (2.5 in the chain) where no section turns it and stereo-widener.width that sections turn, for -14 LUFS and no peak over -1 dBTP',
    )
  })

  it('names the effects of a mix that is no ready chain, also where one number tells it from one', async () => {
    const line = async (mix: JsonObject): Promise<string> =>
      outlineText(outlinePiece(await pieceOf({ ...TUNE, mix }))).split('\n')[1]
    const [{ mix: chain }] = MIX_PRESETS
    const [tone, ...others] = chain.effects
    const air = { ...tone, params: { ...(tone.params as JsonObject), air: 0 } }
    expect(await line({ ...chain, effects: [air, ...others] })).toBe(
      'mix: ambient-eq, compressor, tape and stereo-widener, with "into" at -20, for -14 LUFS and no peak over -1 dBTP',
    )
    const effects = ['compressor', 'compressor', 'tape']
    expect(await line({ effects, moves: { 'compressor 2.ratio': 3 } })).toMatch(
      /^mix: compressor, compressor and tape, with compressor 2\.ratio at 3, for /,
    )
    expect(await line({ effects: Array.from({ length: 10 }, () => 'tape') })).toMatch(
      /^mix: (tape, ){7}tape and 2 more, for /,
    )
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

  it('says of a part that its rhythm goes round, however many of its bars are different', async () => {
    const follow = (rhythm: string, chords = 'chords'): JsonObject => ({ follow: chords, rhythm })
    const song = {
      parts: {
        ...{ drums: 'club-kit', keys: 'tine-piano', bass: 'sub-bass', pad: 'organ' },
        ...{ pulse: 'felt-piano', tune: { sound: 'tine-piano', role: 'lead' } },
      },
      sections: {
        A: {
          ...{ bars: 16, chords: 'Am7 | Fmaj7 | Cmaj7 | G6' },
          play: {
            drums: { steps: { kick: 'x...', 'closed hat': '..x.' } },
            keys: follow('x..x..x......... ..x...x...x.....'),
            bass: follow('x.....x...x.....', 'bass'),
            // One that lies behind, one on every beat, and a tune, which is told another way each time.
            pad: { follow: 'chords' },
            pulse: follow('x...'),
            tune: 'A4:1 C5:.5 E5:2.5 | D5:1 C5:.5 A4:2.5 | F4:1 A4:.5 C5:2.5',
          },
        },
      },
    }
    const said = (await linesOf(song)).map((cells) => [cells[0], cells.at(-1)])
    expect(said).toEqual([
      ['drums', '16, all alike'],
      ['keys', '16, 4 different, 2-bar figure'],
      ['bass', '16, 4 different, 1-bar figure'],
      ['pad', '16, 4 different'],
      ['pulse', '16, 4 different'],
      ['tune', '16, 3 different'],
    ])
  })

  it('says so of a figure from the third time on that it comes', async () => {
    const said = async (bars: number): Promise<string | undefined> => {
      const keys = { follow: 'chords', rhythm: 'x..x..x......... ..x...x...x.....' }
      const chords = ['Am7', 'Fmaj7', 'Cmaj7', 'G6', 'Em7'].slice(0, bars).join(' | ')
      const [cells] = await linesOf({
        parts: { keys: 'tine-piano' },
        sections: { A: { bars, chords, play: { keys } } },
      })
      return cells.at(-1)
    }
    expect(await said(4)).toBe('4, 4 different')
    expect(await said(5)).toBe('5, 5 different, 2-bar figure')
  })

  it('says that chords never settle over drums that go round, before any of it is made into sound', async () => {
    const free = [
      ...['x.....x...x.....', '...x....x....x..', '..x..x.......x..', 'x......x.....x..'],
      ...['....x..x...x....', 'x..x.......x....', '..x......x..x...', '.x....x...x.....'],
    ]
    const said = async (rhythm: string): Promise<readonly string[]> => {
      const song = {
        parts: { drums: 'club-kit', keys: 'tine-piano' },
        sections: {
          A: {
            ...{ bars: 8, chords: 'Am7 | Fmaj7' },
            play: {
              drums: { steps: { kick: 'x...', 'closed hat': '..x.' } },
              keys: { follow: 'chords', rhythm },
            },
          },
        },
      }
      return outlinePiece(await pieceOf(song)).remarks.map(({ code }) => code)
    }
    expect(await said(free.join(' '))).toContain('no_figure')
    expect(await said(free.slice(0, 2).join(' '))).not.toContain('no_figure')
  })

  it('is short for every piece', async () => {
    for (const document of Object.values(CLEAN_PIECES)) {
      const text = outlineText(outlinePiece(await pieceOf({ tempo: 90, ...document })))
      expect(text.length).toBeLessThan(1500)
      expect(text).not.toMatch(/null|NaN|undefined|Infinity/)
    }
  })
})
