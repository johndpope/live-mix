// The tone check before anything is rendered. What is written is known, what
// was recorded was read, and the keys of an instrument were struck once each:
// held against each other they have to show what a finished piece would.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { issueLine } from '../issues'
import { inline, type Workers } from '../jobs'
import { HeldRenders } from '../piece'
import { checkPiece } from '../piece/check'
import { type PartSound } from '../piece/format'
import { type Problem, type Remark } from '../report'
import {
  beforeLines,
  type HarmonyBefore,
  harmonyBefore,
  worstBefore,
} from '../report/harmony-before'
import { sheetOf } from '../sheet'
import { type MadeTone, soundOf } from './harmony-support'
import { finderOf, recording, STRICT } from './piece-support'
import { CLEAN_PIECES } from './report-pieces'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** What is known of a document before it is rendered. */
async function beforeOf(
  written: JsonObject,
  ...sounds: readonly PartSound[]
): Promise<HarmonyBefore> {
  const { piece, document, issues } = await checkPiece(
    { title: 'A test', tempo: 120, feel: STRICT, ...written },
    { finder: finderOf(...sounds) },
  )
  if (!piece || !document) throw new Error(issues.map(issueLine).join('\n'))
  return harmonyBefore(piece, document, await sheetOf(piece), { workers: inline })
}

const RATE = 48_000
const sound = (tones: readonly MadeTone[], beats: number): PlanarAudio => ({
  channels: soundOf(tones, { beats, rate: RATE }),
  sampleRate: RATE,
})

/** Four bars of D minor in which some parts play. */
const inDMinor = (
  parts: Readonly<Record<string, string>>,
  play: JsonObject,
  more: JsonObject = {},
): JsonObject => ({
  key: 'D minor',
  parts: Object.fromEntries(Object.entries(parts).map(([name, id]) => [name, { sound: id }])),
  sections: { A: { bars: 4, chords: 'Dm | Dm | Dm | Dm', play } },
  ...more,
})

/** A chord of D minor that is struck in every bar, so that it is as loud in each. */
const CHORDS = Array.from({ length: 4 }, () => '[D4 F4 A4]:4').join(' | ')

// Its note is over before that of the piano has died away: how long the two rub is no matter of a limit.
const RUBS = inDMinor(
  { keys: 'tine-piano', voice: 'flute' },
  { keys: CHORDS, voice: 'r:8 Eb4:3 r:5' },
)

/** A loop of two bars at 120 BPM that holds these tones. */
const loopOf = (id: string, tones: readonly MadeTone[]): PartSound =>
  recording(
    id,
    {
      seconds: 4,
      loop: { seconds: 4, tempo: 120, beats: 8, key: null, hits: true },
      takes: () => Promise.resolve([sound(tones, 8)]),
    },
    { role: 'lead' },
  )

/** A sound of three seconds that is struck by keys and is said to be a C4. */
const struckOf = (id: string, tones: readonly MadeTone[]): PartSound =>
  recording(
    id,
    { seconds: 3, note: 60, takes: () => Promise.resolve([sound(tones, 6)]) },
    { role: 'lead' },
  )

describe('what is written', () => {
  it('is told as a finished piece would be: the tones, the place and what would fit', async () => {
    const { problems, written, read } = await beforeOf(RUBS)
    expect(problems).toEqual([
      {
        code: 'clash',
        said: '"voice" rubs with "keys": Eb4 beside D4, a half step apart, for 3 beats in A, bar 3, beat 1 (0:04)',
        parts: ['voice', 'keys'],
        ...{ measured: 1, wanted: 0 },
        // A flute speaks a moment after its key, and what is told is in tenths of a second.
        at: [{ section: 'A', bar: 3, beat: 1, seconds: 4.1, lasts: 1.4, notes: ['Eb4', 'D4'] }],
        sections: ['A'],
        how: 'Write D4 or F4 for Eb4 in A, bar 3, beat 1',
      },
    ])
    expect(written).toEqual(['keys', 'voice'])
    expect(read).toEqual([])
  })

  it('is not told of where it is moved out of hearing', async () => {
    const { parts, sections } = RUBS as { parts: JsonObject; sections: { A: JsonObject } }
    const A = { ...sections.A, moves: { 'voice.level': [-60, -60] } }
    expect((await beforeOf({ ...RUBS, parts, sections: { A } })).problems).toEqual([])
  })

  it('is held against what is still down at the start of a piece that goes round', async () => {
    const document = {
      ...{ loop: true, key: 'D minor' },
      parts: { keys: { sound: 'tine-piano' }, voice: { sound: 'flute' } },
      sections: {
        A: {
          ...{ bars: 2, chords: 'Dm | Dm' },
          // Its E flat is held for three beats over the end, where the next round has begun.
          play: { keys: '[D4 F4 A4]:4 r:4', voice: { notes: [[7, 4, 'Eb4', 100]] } },
        },
      },
    }
    const { problems } = await beforeOf(document)
    // At the start and not at the end, as soon as the flute has spoken.
    expect(problems.map(({ code, at }) => [code, at?.[0].seconds])).toEqual([['clash', 0.1]])
  })

  it('is told by the two notes of one hand that rub, and by none that only pass', async () => {
    const { problems } = await beforeOf({
      key: 'D major',
      parts: { piano: { sound: 'tine-piano' } },
      sections: {
        A: {
          ...{ bars: 2, chords: 'G | Dmaj7' },
          play: {
            piano: {
              notes: [
                // B and C, C sharp and D pass each other, and no chord has the A sharp.
                ...[
                  [0, 4, 'G2', 80],
                  [0, 1, 'B3', 80],
                  [0.8, 0.6, 'C4', 80],
                  [1.3, 0.6, 'C#4', 80],
                ],
                ...[
                  [1.8, 0.7, 'D4', 80],
                  [2, 0.5, 'B4', 90],
                  [2.5, 0.5, 'A#4', 90],
                  [3, 1, 'A4', 90],
                ],
                // Both are of the chord, and one is struck far softer than the other.
                ...[
                  [4, 2, 'C#4', 28],
                  [4, 2, 'D5', 118],
                  [4, 4, 'D2', 90],
                  [4, 4, 'A3', 60],
                ],
              ],
            },
          },
        },
      },
    })
    expect(problems.map(({ said, how }) => [said, how])).toEqual([
      [
        expect.stringMatching(
          /^two notes of "piano" rub: C#4 beside D5, a half step and an octave apart, for (1\.9|2) beats in A, bar 2, beat 1 \(0:02\), though the chord has both$/,
        ),
        'Write D4 or B3 for C#4 in A, bar 2, beat 1',
      ],
    ])
  })

  it.each(['harbour', 'loop'] as const)('is nothing in a clean piece: %s', async (name) => {
    expect((await beforeOf(CLEAN_PIECES[name])).problems).toEqual([])
  })
})

describe('what is recorded', () => {
  it('is told by what was read of it, with how sure that is', async () => {
    const line = loopOf('line', [
      [62, 0, 2],
      [65, 2, 2],
      [63, 4, 2],
      [69, 6, 2],
    ])
    const { problems, written, read } = await beforeOf(
      inDMinor({ keys: 'tine-piano', line: 'line' }, { keys: CHORDS, line: 'hold' }),
      line,
    )
    expect(problems.map(({ code, parts }) => [code, parts])).toEqual([['clash', ['line', 'keys']]])
    expect(problems[0].at?.map(({ bar, beat }) => [bar, beat])).toEqual([
      [2, 1],
      [4, 1],
    ])
    expect(problems[0].how).toBe('Leave out beats 4 to 6 of its recording, or take another one')
    expect(written).toEqual(['keys'])
    expect(read.map(({ part }) => part)).toEqual(['line'])
    expect(read[0].sure).toBeGreaterThan(0.6)
  })

  it('is read as well where it is struck by keys and plays several notes for each', async () => {
    // A D that goes on to an E flat, a beat after its key.
    const riff = struckOf('riff', [
      [60, 0, 1],
      [61, 1, 2],
    ])
    const { problems, read, written, free } = await beforeOf(
      inDMinor({ keys: 'tine-piano', riff: 'riff' }, { keys: CHORDS, riff: 'r:8 D4:4 r:4' }),
      riff,
    )
    expect(problems.map(({ code, parts }) => [code, parts])).toEqual([['clash', ['riff', 'keys']]])
    expect(problems[0].at?.map(({ bar, beat }) => [bar, beat])).toEqual([[3, 2]])
    expect(read.map(({ part }) => part)).toEqual(['riff'])
    expect(written).toEqual(['keys'])
    expect(free).toEqual([])
  })

  it.each([
    ['is let go before the second of them', {}, []],
    ['rings on under a pedal', { pedal: 'bars' }, [[3, 2]]],
  ] as const)('is read for as long as it sounds, where its key %s', async (_, foot, places) => {
    const riff = struckOf('riff', [
      [60, 0, 1],
      [61, 1, 2],
    ])
    const { problems } = await beforeOf(
      {
        ...inDMinor({}, { keys: CHORDS, riff: 'r:8 D4:0.75 r:3.25 r:4' }),
        parts: { keys: { sound: 'tine-piano' }, riff: { sound: 'riff', ...foot } },
      },
      riff,
    )
    const at = problems.flatMap((each) => each.at ?? [])
    expect(at.map(({ bar, beat }) => [bar, beat])).toEqual(places)
  })

  // The loop holds an E flat 2 under its D4, beside the D2 that the bass plays.
  it.each<[title: string, own: JsonObject, codes: string[]]>([
    ['is told of where nothing takes it away', {}, ['clash']],
    [
      'is not where the low cut of an equaliser does',
      { effects: { device: 'ambient-eq', params: { lowCut: 160 } } },
      [],
    ],
    [
      'is not where that of another equaliser does',
      { effects: { device: 'parametric-eq', params: { lowCut: 300 } } },
      [],
    ],
    ['is not where its group is cut off so', { group: 'loops' }, []],
    [
      'is where that is only on its way up from the bottom',
      {
        effects: { device: 'ambient-eq', params: { lowCut: 160 } },
        moves: { lowCut: [20, 20, 160] },
      },
      ['clash'],
    ],
  ])('is held against a bass, and its own lowest note %s', async (_, own, codes) => {
    const low = loopOf('low', [
      [39, 0, 4],
      [62, 0, 4],
      [39, 4, 4],
      [65, 4, 4],
    ])
    const { problems } = await beforeOf(
      {
        ...inDMinor({}, { bass: 'D2:8 | | D2:8 |', low: 'hold' }),
        parts: { bass: { sound: 'sub-bass' }, low: { sound: 'low', ...own } },
        groups: { loops: { effects: { device: 'ambient-eq', params: { lowCut: 160 } } } },
      },
      low,
    )
    expect(problems.map(({ code }) => code)).toEqual(codes)
  })

  it.each([
    ['is left out where the piece is over by then', {}, []],
    ['is heard at the start where the piece goes round', { loop: true }, [[1, 1.5]]],
  ] as const)('is read to the end, and what it plays after that %s', async (_, goes, places) => {
    // The D is struck half a beat before the end, and goes on to its E flat a beat later.
    const riff = struckOf('riff', [
      [60, 0, 1],
      [61, 1, 2],
    ])
    const { problems, read } = await beforeOf(
      {
        ...inDMinor({}, { keys: CHORDS, riff: 'r:15.5 D4:0.5' }, goes),
        parts: { keys: { sound: 'tine-piano' }, riff: { sound: 'riff', pedal: 'down' } },
      },
      riff,
    )
    expect(read.map(({ part }) => part)).toEqual(['riff'])
    const at = problems.flatMap((each) => each.at ?? [])
    expect(at.map(({ bar, beat }) => [bar, beat])).toEqual(places)
  })

  it('is held against the rest as far as the piece goes, where it goes on for longer', async () => {
    // It begins on the third beat of the only bar, with an E flat for two beats. Two more tones come after the end.
    const phrase = recording('phrase', {
      seconds: 3,
      takes: () =>
        Promise.resolve([
          sound(
            [
              [63, 0, 2],
              [69, 2, 2],
              [63, 4, 2],
            ],
            6,
          ),
        ]),
    })
    const play = { keys: '[D4 F4 A4]:4', phrase: '........x.......' }
    const { problems, read } = await beforeOf(
      {
        ...inDMinor({ keys: 'tine-piano', phrase: 'phrase' }, {}),
        sections: { A: { bars: 1, chords: 'Dm', play } },
      },
      phrase,
    )
    expect(read.map(({ part }) => part)).toEqual(['phrase'])
    expect(problems.map(({ code, parts }) => [code, parts])).toEqual([
      ['clash', ['phrase', 'keys']],
    ])
    expect(problems[0].at?.map(({ bar, beat }) => [bar, beat])).toEqual([[1, 3]])
  })
})

describe('what an instrument sounds for its keys', () => {
  const play = { tune: 'D5:4 F5:4 A5:4 D5:4', keys: '[D3 F3 A3]:16' }
  const tune = (id: string): JsonObject => inDMinor({ tune: id, keys: 'tine-piano' }, play)

  it('is told where it is another key', async () => {
    const { problems } = await beforeOf(tune('high'), struckOf('high', [[61, 0, 5]]))
    expect(problems.map(({ code, parts }) => [code, parts?.[0]])).toEqual([
      ['unwritten_notes', 'tune'],
    ])
    expect(problems[0].said).toMatch(
      /^"tune" sounds 1 half step over its keys: (Eb5 where D5|Gb5 where F5|Bb5 where A5) is written$/,
    )
    expect(problems[0].how).toBe(
      'Write the notes of "tune" 1 semitone down, or give it another sound',
    )
  })

  it.each([
    ['a scale, in which that is mostly the one before', -2, 'C5 D5 E5 F5 | G5 A5 B5 C6'],
    ['three keys', 3, 'C5 E5 G5 C5'],
    ['two keys', -5, 'D5:2 G5:2'],
  ])('is told where it is another key of %s', async (_, by, played) => {
    const { problems } = await beforeOf(
      {
        ...{ key: 'C major', parts: { tune: { sound: 'low' } } },
        sections: { A: { bars: 2, chords: 'C | C', play: { tune: played } } },
      },
      struckOf('low', [[60 + by, 0, 5]]),
    )
    expect(problems.map(({ code, measured }) => [code, measured])).toEqual([
      ['unwritten_notes', by],
    ])
  })

  it('is told where it is a second note', async () => {
    const both = struckOf('both', [
      [60, 0, 5],
      [52, 0, 5, { gain: 0.09 }],
    ])
    const { problems } = await beforeOf(tune('both'), both)
    expect(problems.map(({ code, parts }) => [code, parts?.[0]])).toEqual([
      ['unwritten_notes', 'tune'],
    ])
    expect(problems[0].said).toMatch(
      /^"tune" sounds a second note with its keys, 8 half steps under each and /,
    )
  })

  it.each([
    ['the key alone', [[60, 0, 5]]],
    [
      'a partial of a bell, which lies between the keys',
      [
        [60, 0, 5],
        [63.2, 0, 5, { gain: 0.06, partials: 1 }],
      ],
    ],
    // Its start lies 30 cents under the key, and all that is held of it on the key.
    ['a note that it slides into', [[59.7, 0, 5, { slides: [60, 1] }]]],
  ] as const)('is nothing where it is %s', async (_, tones) => {
    const { problems } = await beforeOf(tune('right'), struckOf('right', tones))
    expect(problems).toEqual([])
  })

  it.each([
    ['', 'A', 'D major', 'overtone_clash of bass, voice'],
    // A G that is in no scale around it has to give way, and nothing rubs once it does.
    [', and not where that has to give way itself', 'C#m', 'C# minor', 'tone_outside of voice'],
  ])(
    'is told of an overtone that is as loud as a tone it stands beside%s',
    async (_, chord, key, told) => {
      // The third partial of the C sharp is a G sharp, beside the G that is held.
      const deep = struckOf('deep', [[60, 0, 5, { partials: [1, 3] }]])
      const { problems } = await beforeOf(
        {
          key,
          parts: { bass: { sound: 'deep', role: 'bass' }, voice: { sound: 'flute', level: -8 } },
          sections: {
            A: { bars: 2, chords: `${chord} | ${chord}`, play: { bass: 'C#2:8', voice: 'G3:8' } },
          },
        },
        deep,
      )
      expect(problems.map(({ code, parts }) => `${code} of ${parts?.join(', ')}`)).toEqual([told])
    },
  )

  it.each([
    ['stays', 0, ['clash']],
    ['has died away in a tenth of a second', 200, []],
  ] as const)('is heard for as long as it %s', async (_, dies, codes) => {
    const voice = struckOf('sung', [[60, 0, 5, { dies }]])
    const { problems } = await beforeOf(
      inDMinor({ keys: 'tine-piano', voice: 'sung' }, { keys: CHORDS, voice: 'r:8 Eb4:4 r:4' }),
      voice,
    )
    expect(problems.map(({ code }) => code)).toEqual(codes)
  })

  it('is not guessed where it plays notes of its own under the one key it holds', async () => {
    // What is held there is chimes in the wind, and some seconds pass before they give that away.
    const { problems, free } = await beforeOf(CLEAN_PIECES.glasshouse)
    expect(problems).toEqual([])
    expect(free).toEqual(['rain'])
  })

  it('is heard of each key by itself', async () => {
    // Four cuts take the E flat out with its overtones, and leave the keys that are further off.
    const cuts = [311, 311, 622, 933].map((freq, i) => ({
      ...{ [`band${i + 1}Freq`]: freq, [`band${i + 1}Gain`]: -18, [`band${i + 1}Q`]: 10 },
    }))
    const params: JsonObject = Object.assign({}, ...cuts)
    const voice = 'A3:2 G3:2 | C5:4 | Eb4:4 | A4:4'
    const codesOf = async (effects: JsonObject[]): Promise<string[]> => {
      const parts = {
        keys: { sound: 'tine-piano' },
        voice: { sound: 'flute', level: -22, effects },
      }
      const { problems } = await beforeOf(inDMinor({}, { keys: CHORDS, voice }, { parts }))
      return problems.map(({ code }) => code)
    }
    expect(await codesOf([])).toEqual(['clash'])
    expect(await codesOf([{ device: 'parametric-eq', params }])).toEqual([])
  })

  it('is heard of the keys that may rub before any others, where there are too many for all', async () => {
    // Fourteen keys, of which B3 and C5 are held together. Three cuts take the C5 out.
    const cuts = [523, 523, 1046].map((freq, i) => ({
      ...{ [`band${i + 1}Freq`]: freq, [`band${i + 1}Gain`]: -18, [`band${i + 1}Q`]: 10 },
    }))
    const params: JsonObject = Object.assign({}, ...cuts)
    const keys = 'C3 D3 E3 F3 | G3 A3 C4 D4 | E4 F4 G4 A4 | [B3 C5]:4'
    const codesOf = async (effects: JsonObject[]): Promise<string[]> => {
      const { problems } = await beforeOf({
        ...{ key: 'C major', parts: { keys: { sound: 'tine-piano', effects } } },
        sections: { A: { bars: 4, chords: 'C | C | C | C', play: { keys } } },
      })
      return problems.map(({ code }) => code)
    }
    expect(await codesOf([])).toEqual(['clash_in_part'])
    expect(await codesOf([{ device: 'parametric-eq', params }])).toEqual([])
  })

  it('is asked of the same keys once only', async () => {
    const { piece, document } = await checkPiece(
      { title: 'A test', tempo: 120, feel: STRICT, ...RUBS },
      { finder: finderOf() },
    )
    if (!piece || !document) throw new Error('The piece is not one')
    const jobs: string[] = []
    const workers: Workers = {
      width: 1,
      run: (name, input, run) => {
        jobs.push(name)
        // How loud the keys are is not asked, and nobody needs their sound once it was heard.
        if (name === 'stretch') expect(input).toMatchObject({ onlySound: true })
        else expect(input).toMatchObject({ sides: run?.gives })
        return inline.run(name, input, run)
      },
    }
    const held = new HeldRenders()
    const sheet = await sheetOf(piece)
    const first = await harmonyBefore(piece, document, sheet, { workers, held })
    expect(jobs).toEqual(['stretch', 'tones', 'stretch', 'tones'])
    expect(await harmonyBefore(piece, document, sheet, { workers, held })).toEqual(first)
    expect(jobs).toHaveLength(4)
  })
})

describe('the words for it', () => {
  const NOTHING: HarmonyBefore = {
    problems: [],
    remarks: [],
    told: { notes: [], pedals: [], meant: [], borrowed: [], tuned: new Map() },
    written: [],
    read: [],
    free: [],
    hasDrums: false,
  }

  it('are those of a report, with what is known and what is not', async () => {
    expect(beforeLines(await beforeOf(RUBS))).toEqual([
      '1. clash: "voice" rubs with "keys": Eb4 beside D4, a half step apart, for 3 beats in A, bar 3, beat 1 (0:04)',
      '   Write D4 or F4 for Eb4 in A, bar 3, beat 1',
      '',
      'That is what its notes say before it is rendered: all of them are written. What still rings once they are damped and what a room gives back is only told once it is made.',
    ])
  })

  it('say how sure what was read is, and that nothing was found', () => {
    const read = [
      { part: 'line', sure: 0.84 },
      { part: 'hum', sure: 0.6 },
    ]
    expect(beforeLines({ ...NOTHING, written: ['keys'], read })).toEqual([
      'Its notes go together, as far as that can be told before it is rendered: those of "line" (84% sure) and "hum" (60% sure) were read of their recordings, and all others are written. What still rings once they are damped and what a room gives back is only told once it is made.',
    ])
    expect(beforeLines({ ...NOTHING, read: read.slice(0, 1), free: ['chimes'] })[0]).toMatch(
      /: those of "line" \(84% sure\) were read of its recording\. What still rings once they are damped, what "chimes" makes of its keys and what a room gives back is only told once it is made\.$/,
    )
  })

  it('are those of a finished piece for a recording whose notes nobody could read', async () => {
    const air = recording('air', { seconds: 8 }, { role: 'pad' })
    const rain = recording('rain', { seconds: 8, loop: 'bed' }, { role: 'texture' })
    const made = { as: 'sound effect', ofRecordings: false } as const
    const step = recording('step', { seconds: 1 }, { made })
    const told = async (written: JsonObject): Promise<string[]> =>
      beforeLines(await beforeOf(written, air, rain, step))
    const unread = 'not made out: the notes in "pads", which is a recording.'

    const parts = { keys: 'tine-piano', pads: 'air' }
    expect(await told(inDMinor(parts, { keys: CHORDS, pads: 'D4:16' }))).toEqual([
      expect.stringMatching(
        /^Its notes go together, as far as that can be told before it is rendered: those that are written\. What still rings/,
      ),
      unread,
    ])
    // Where something is wrong with the others that comes first, and these are no less unread.
    const lines = await told(
      inDMinor(
        { ...parts, voice: 'flute' },
        { keys: CHORDS, voice: 'r:8 Eb4:3 r:5', pads: 'D4:16' },
      ),
    )
    expect(lines[0]).toMatch(/^1\. clash: "voice" rubs with "keys"/)
    expect(lines.slice(-2)).toEqual([
      expect.stringMatching(
        /^That is what its notes say before it is rendered: those that are written\. What still rings/,
      ),
      unread,
    ])
    // Alone they have nothing to go with, and it is told all the same.
    const alone = { roof: { hold: true }, hall: 'D4:4' }
    expect(await told(inDMinor({ roof: 'rain', hall: 'step' }, alone))).toEqual([
      'not made out: the notes in "roof" and "hall", which are a recording and a sound effect.',
    ])
  })

  it('tell what was read from what was not', () => {
    const read = [{ part: 'line', sure: 0.84 }]
    const unread = { parts: ['pads'] }
    const [line, last] = beforeLines({ ...NOTHING, written: ['keys'], read, unread })
    expect(line).toContain(
      ': those of "line" (84% sure) were read of its recording, and others are written. What',
    )
    expect(last).toBe('not made out: the notes in "pads", which is a recording.')
  })

  it('leave what a drum rings on to the finished piece', async () => {
    const both = inDMinor(
      { keys: 'tine-piano', drums: 'drum-kit' },
      { keys: CHORDS, drums: { steps: { kick: 'x...' } } },
    )
    const last = beforeLines(await beforeOf(both)).at(-1)
    expect(last).toMatch(
      /: all of them are written\. What still rings once they are damped, what its drums ring on and what a room gives back is only told once it is made\.$/,
    )
  })

  it('are none where nothing has a pitch', () => {
    expect(beforeLines(NOTHING)).toEqual([])
  })

  it('are of the worst for whoever waits, and count nothing that is fine by them', () => {
    const problems = ['C4 beside B3', 'E4 beside F4', 'G4 beside F#4'].map((said): Problem => ({
      code: 'clash',
      said,
      how: 'Write another',
    }))
    const told = (...fine: readonly number[]): string | undefined => {
      const saidNo = (its: Problem | Remark): string | undefined =>
        fine.some((n) => problems[n] === its) ? 'low-lamp@1' : undefined
      return worstBefore({ problems }, { saidNo })
    }
    const first = 'Not all of its notes go together: '
    expect([told(), told(1), told(0, 1), told(0, 1, 2)]).toEqual([
      `${first}C4 beside B3. Write another. 2 more things are wrong with them`,
      `${first}C4 beside B3. Write another. 1 more thing is wrong with them`,
      `${first}G4 beside F#4. Write another`,
      undefined,
    ])
  })
})
