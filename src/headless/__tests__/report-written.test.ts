// What two versions of a piece say of what their parts play, of a pedal, of how
// much louder harder is and of what moves. Nearly all of it is read from their
// documents, so but for one test both have the same report here, and nothing but
// that is told.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { applyChange } from '../change'
import { issueLine } from '../issues'
import { changePiece } from '../piece/change'
import { checkPiece } from '../piece/check'
import { type PartSound } from '../piece/format'
import { type Compared, compareReports, type PieceReport, type Report } from '../report'
import { finderOf, recording, STRICT, take, tone } from './piece-support'
import { type Made, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A sound that is played by notes. */
const struck = (id: string, hz: number): PartSound =>
  recording(id, {
    ...{ seconds: 1, note: 60 },
    takes: () => Promise.resolve([take(1, tone(hz, 0.2))]),
  })
const SOUNDS = [
  ...[struck('keys', 262), struck('pad', 440), struck('flute', 1760)],
  recording('kit', { seconds: 1 }, { drums: { kick: 36, snare: 38, 'closed hat': 42, boom: 50 } }),
  recording('loop', { seconds: 16, loop: { seconds: 16, beats: 32, hits: false } }),
  recording('speech', { seconds: 20 }),
]
/** What is said where nothing at all is another. */
const SAME = ['nothing in it is different']

const PIECE: JsonObject = {
  feel: STRICT,
  spaces: { hall: 'hall-reverb' },
  groups: { all: { effects: ['ambient-eq'] } },
  parts: {
    keys: { sound: 'keys', group: 'all' },
    pad: { sound: 'pad', effects: ['auto-filter'], send: { hall: -12 } },
    flute: 'flute',
  },
  sections: {
    A: { bars: 1, play: { keys: 'C3:4', pad: 'C4:4', flute: 'C5:4' } },
    B: { like: 'A' },
    C: { like: 'A', moves: { 'flute.level': 0 } },
  },
  form: 'A B C',
  mix: { effects: ['tape'] },
}

/** A document as it is kept. One that could not be made shows nothing here. */
async function kept(document: JsonObject): Promise<JsonObject> {
  const checked = await checkPiece(
    { title: 'A test', ...document },
    { finder: finderOf(...SOUNDS) },
  )
  if (!checked.piece || !checked.document) throw new Error(checked.issues.map(issueLine).join('\n'))
  return checked.document
}

/** The piece with a change put into it. */
const withIn = async (change: JsonObject): Promise<JsonObject> =>
  kept(changePiece(await kept(PIECE), change).document)

/** Two versions: the piece with `before` put into it, and that with `change` put into it. */
async function versions(change: JsonObject, before: JsonObject): Promise<[JsonObject, JsonObject]> {
  const was = await withIn(before)
  return [was, await kept(changePiece(was, change).document)]
}

/** Of the same parts and the same sections, with nothing on them. */
let report: Report
let piece: PieceReport
beforeAll(async () => {
  const { sections, form } = PIECE
  const parts = { keys: 'keys', pad: 'pad', flute: 'flute' }
  const made = await new Reporter(...SOUNDS).of({ parts, sections, form })
  if (!made.report.piece) throw new Error('there is no piece in the report')
  ;[report, piece] = [made.report, made.report.piece]
})

/** What is said of a change to the piece, or to that after a change `before`. */
const since = async (change: JsonObject, before: JsonObject = {}): Promise<string[]> =>
  compareReports(report, report, 'since', await versions(change, before))

/** What is said where the piece has one change in it, and before had another in place of that. */
const instead = async (change: JsonObject, before: JsonObject): Promise<string[]> =>
  compareReports(report, report, 'since', [await withIn(before), await withIn(change)])

/** A part of the piece with some more in it, and a section of it. */
const part = (name: string, more: JsonObject): JsonObject => ({ parts: { [name]: more } })
const section = (name: string, more: JsonObject): JsonObject => ({ sections: { [name]: more } })

describe('what two versions of a piece write', () => {
  it('is told by the fields it stands in, where there are no better words for it', async () => {
    expect(await since({})).toEqual(SAME)
    const others = { parts: { pad: { level: -3 }, keys: { pan: 0.2 } }, mix: { loudness: -20 } }
    expect(await since({ title: 'Another', ...others })).toEqual([
      'changed: "keys" (pan), "pad" (level) and the mix (loudness)',
    ])
  })

  it('is told of no report whose document is not at hand', () => {
    expect(compareReports(report, report)).toEqual([])
  })
})

describe('what the parts of two versions play', () => {
  /** What the keys play in A, and in B and in C, which are like it. */
  const plays = (play: JsonValue): JsonObject => section('A', { play: { keys: play } })
  /** What is said where they play that, and before something else. */
  const played = (is: JsonValue, was: JsonValue, more: JsonObject = {}): Promise<string[]> =>
    instead(changed(more, plays(is)), changed(more, plays(was)))
  /** Two changes as one. Neither is a piece, whose names a change to it is read against. */
  const changed = (one: JsonObject, other: JsonObject): JsonObject =>
    applyChange(one, other) as JsonObject
  const OTHER = ['"keys" plays something else']

  it('is told where its notes are others, as many as they are and wherever they lie', async () => {
    const others = ['E3:2 C3:2', 'C3:1 E3:3', 'C3:2 E3:1 r:1', 'C3:2 r:.5 E3:1.5']
    for (const other of [...others, 'C3:2.01 E3:1.99']) {
      expect(await played(other, 'C3:2 E3:2'), other).toEqual(OTHER)
    }
    expect(await played('C3:4', 'off')).toEqual(OTHER)
    expect(await played({ hold: 'D3' }, { hold: 'C3' })).toEqual(OTHER)
  })

  it('is told with the sections it is in, where that is not wherever it plays', async () => {
    const [inA, inB] = ['A', 'B'].map((name) => section(name, { play: { keys: 'D3:4' } }))
    expect(await since(inB)).toEqual(['"keys" plays something else (in B)'])
    expect(await since(inA)).toEqual(OTHER)
    expect(await since(inA, inB)).toEqual(['"keys" plays something else (in A and C)'])
    const rests = section('C', { play: { keys: 'off' } })
    expect(await since(rests)).toEqual(['"keys" plays something else (in C)'])
    // It plays nothing in C before and after.
    expect(await since(inA, rests)).toEqual(OTHER)
  })

  it('is told of several parts at once, each with its own sections where those are others', async () => {
    const two = { play: { keys: 'D3:4', pad: 'D4:4' } }
    expect(await since(section('A', two))).toEqual(['"keys" and "pad" play something else'])
    expect(await since(section('B', two))).toEqual(['"keys" and "pad" play something else (in B)'])
    const each = {
      sections: {
        A: { play: { flute: 'D5:4' } },
        B: { play: { keys: 'D3:4' } },
        C: { play: { pad: 'D4:4' } },
      },
    }
    expect(await since(each)).toEqual([
      '"keys" (in B), "pad" (in C) and "flute" play something else',
    ])
  })

  it('is told to be harder or softer, where that is all that is another', async () => {
    expect(await played('C3:4@100', 'C3:4')).toEqual(['"keys" plays harder or softer'])
    expect(await played('D3:4@100', 'C3:4')).toEqual(OTHER)
    const softer = section('B', { play: { keys: { notes: 'C3:4', velocity: 0.4 } } })
    expect(await since(softer)).toEqual(['"keys" plays harder or softer (in B)'])
    expect(await since(changed(plays('D3:4'), softer))).toEqual([
      '"keys" plays something else (in A and C)',
      '"keys" plays harder or softer (in B)',
    ])
  })

  it('is the same in another spelling', async () => {
    const same: [JsonValue, JsonValue][] = [
      ['C3:4', { notes: 'C3:4' }],
      ['C3:4', ['C3:4']],
      ['C#3:4', 'Db3:4'],
      ['C3:4@80', 'C3:4@mf'],
      ['C3:4@80', { notes: 'C3:4', velocity: 80 }],
      [
        { notes: 'C3:4', velocity: 0.5 },
        { notes: 'C3:4', velocity: 63.5 },
      ],
      ['(C3:1 D3:1)*2', 'C3:1 D3:1 C3:1 D3:1'],
      ['C3:1/3 D3:1/3 E3:1/3 r:3', 'C3:.33333 D3:.33333 E3:.33334 r:3'],
      ['C3:1/3 D3:1/3 E3:1/3 r:3', 'C3:.333 D3:.333 E3:.334 r:3'],
      ['C3:1/3 D3:1/3 E3:1/3 r:3', 'C3:.33 D3:.33 E3:.34 r:3'],
      [
        { notes: 'C3:1/3 D3:1/3 E3:1/3 r:3', hold: 0.5 },
        { notes: 'C3:.33 D3:.33 E3:.34 r:3', hold: 0.5 },
      ],
      ['[C3 E3]:4', ['E3:4', 'C3:4']],
      ['hold', { hold: true }],
      ['x...x...', { steps: 'x...x...' }],
      ['x...x...', { steps: 'x.x.', step: 0.5 }],
      [{ steps: { 'C#3': 'x...' } }, { steps: { Db3: 'x...' } }],
      ['chords', { follow: 'chords', voices: 4 }],
      ['theme', { motif: 'theme', at: 0 }],
    ]
    const more = { motifs: { theme: 'C3:4' }, sections: { A: { chords: 'Dm7' } } }
    for (const [one, other] of same) {
      const both = [played(one, other, more), played(other, one, more)]
      expect(await Promise.all(both), JSON.stringify(other)).toEqual([SAME, SAME])
    }
  })

  it('is told by its field where it says something else and that is no other note', async () => {
    // A hand makes one phrase of notes that are given their time and let go early, and two of these.
    expect(await played({ notes: 'C3:2 E3:2', hold: 0.5 }, 'C3:1 r:1 E3:1 r:1')).toEqual([
      'changed: section A (play)',
    ])
    // B has what A has, and now it says so itself.
    expect(await since(section('B', { play: { keys: 'C3:4' } }))).toEqual([
      'changed: section B (play)',
    ])
  })

  it('is another where the chords, the motif, the key or the seed that it goes by is', async () => {
    const chords = (chords: string): JsonObject => section('A', { chords })
    const follows = changed(chords('Dm7'), plays('chords'))
    expect(await since(chords('G7'), follows)).toEqual([
      ...OTHER,
      'also changed: section A (chords)',
    ])
    expect(await since(chords('Dmin7'), follows)).toEqual(['changed: section A (chords)'])

    const theme = (theme: string): JsonObject => ({ motifs: { theme } })
    expect(await since(theme('D3:4'), changed(theme('C3:4'), plays('theme')))).toEqual(OTHER)
    // Nobody plays it here.
    expect(await since(theme('D3:4'), theme('C3:4'))).toEqual(['changed: the piece (motifs)'])

    // An instrument holds the first note of the key, and a recording itself.
    const holds = (sound: string): JsonObject =>
      changed(part('keys', { sound }), changed(plays({ hold: true }), { key: 'D minor' }))
    expect(await since({ key: 'E minor' }, holds('organ'))).toEqual(OTHER)

    const draws = changed(chords('Dm9'), plays({ follow: 'arp', order: 'random', every: 0.25 }))
    expect(await since({ seed: 7 }, draws)).toEqual([...OTHER, 'also changed: the piece (seed)'])
    expect(await since({ seed: 7 }, follows)).toEqual(['changed: the piece (seed)'])
  })

  it('is read for a kit by its drums, whatever they are called', async () => {
    const row = 'x...x...'
    for (const sound of ['kit', 'drum-kit']) {
      const kit = part('keys', { sound })
      const steps = (rows: JsonObject): JsonObject => ({ steps: rows })
      const beat = steps({ kick: row, 'closed hat': '..x...x.' })
      expect(await played(steps({ BD: row, hh: '..x...x.' }), beat, kit), sound).toEqual(SAME)
      expect(await played(steps({ snare: row, hh: '..x...x.' }), beat, kit), sound).toEqual(OTHER)
      const own = part('keys', { sound: 'kit' })
      expect(await played(steps({ Boom: row }), steps({ boom: row }), own)).toEqual(SAME)
      // A drum rings out, however long the step is that it is struck on.
      const wide = { steps: { kick: 'x.x.' }, step: 0.5 }
      expect(await played(wide, steps({ kick: row }), kit), sound).toEqual(SAME)
    }
    // The drums of a kit that comes with the package lie on notes that are known.
    const stock = part('keys', { sound: 'drum-kit' })
    expect(await played('(C4)*4', { steps: { kick: row } }, stock)).toEqual(SAME)
  })

  it('is read for a recording by the pieces it is cut into, at whatever tempo', async () => {
    const loop = part('keys', { sound: 'loop' })
    expect(await played({ cut: '24-28', speed: 1 }, '24-28', loop)).toEqual(SAME)
    expect(await played('r:.33 0-1:.33 r:3.34', 'r:1/3 0-1:1/3 r:10/3', loop)).toEqual(SAME)
    const others: JsonValue[] = [
      ...['4-0', '4-8', '0-2 0-2'],
      { cut: '0-4', speed: 0.5 },
      { cut: '0-4', semitones: 2 },
    ]
    for (const other of others) {
      expect(await played(other, '0-4', loop), JSON.stringify(other)).toEqual(OTHER)
    }
    expect(await played('0-4:3 r:1', '0-4:2 r:2', loop)).toEqual(OTHER)
    const speech = part('keys', { sound: 'speech' })
    expect(await played('1.5s-3s', { cut: '1.5s-3s' }, speech)).toEqual(SAME)
    expect(await played('1.5s-2.5s', '1.5s-3s', speech)).toEqual(OTHER)
    for (const [sound, cut] of [
      ['loop', '0-2 r:1 4-5'],
      ['speech', '1s-2.5s 4s-5s'],
    ]) {
      const cuts = changed(part('keys', { sound }), plays(cut))
      expect(await since({ tempo: 110 }, cuts), sound).toEqual(['changed: the piece (tempo)'])
    }
  })

  it('is read in the meter of the piece, and for a section with all that it is like', async () => {
    const three = changed(
      { meter: '3/4', motifs: { theme: 'C3:3 | D3:3' } },
      section('A', { bars: 2, play: { pad: null, flute: null } }),
    )
    for (const same of ['C3:3 D3:3', 'theme']) {
      expect(await played(same, 'C3:3 | D3:3', three), same).toEqual(SAME)
    }
  })

  it('goes by its text where what is written can be read for nothing that is known here', async () => {
    // A kit whose rows stand by themselves is told to be one by its sound alone.
    const kit = part('keys', { sound: 'kit' })
    const more = changed(kit, section('A', { bars: 1 }))
    expect(await played({ kick: 'x...' }, { kick: 'x...' }, more)).toEqual(SAME)
    expect(await played({ kick: 'x.x.' }, { kick: 'x...' }, more)).toEqual(OTHER)
  })
})

describe('the pedal of two versions', () => {
  const pedal = (value: JsonValue): JsonObject => part('keys', { pedal: value })

  it('is told where it came, went and is another one', async () => {
    expect(await since(pedal('chords'))).toEqual(['a pedal now for "keys"'])
    expect(await since(pedal(null), pedal('chords'))).toEqual(['no pedal any more for "keys"'])
    expect(await since(pedal('off'), pedal('chords'))).toEqual(['no pedal any more for "keys"'])
    for (const other of ['bars', 2, [0, 2], { change: 'chords', depth: 0.5 }]) {
      expect(await since(pedal(other), pedal('chords'))).toEqual(['another pedal for "keys"'])
    }
  })

  it('is the same one in other words', async () => {
    expect(await since(pedal('off'))).toEqual(SAME)
    const same: JsonValue[] = [{ change: 'chords' }, { change: 'chords', depth: 1 }, 'legato']
    for (const other of same) {
      expect(await since(pedal(other), pedal('chords'))).toEqual(SAME)
    }
  })

  it('is the same one where it comes up on the same beats and goes as far down', async () => {
    const reporter = new Reporter(...SOUNDS)
    /** A harmony in each bar of A and B, with a pedal and one of its own in B. In C the keys rest. */
    const made = (pedal: JsonValue, inB?: JsonValue): Promise<Made> =>
      reporter.of({
        parts: { keys: { sound: 'keys', pedal }, flute: 'flute' },
        sections: {
          A: { bars: 2, play: { keys: 'C3:4 | F3:4' } },
          B: { like: 'A', ...(inB === undefined ? {} : { pedal: { keys: inB } }) },
          C: { bars: 1, play: { flute: 'C5:4' } },
        },
        form: 'A B C',
      })
    const said = async (was: JsonValue, ...is: [JsonValue, JsonValue?]): Promise<string[]> => {
      const [before, after] = await Promise.all([made(was), made(...is)])
      const documents = [before.document, after.document] as const
      const all = compareReports(before.report, after.report, 'since', documents)
      return all.filter((each) => each.includes('pedal'))
    }
    // It is no other pedal, and what it goes by is another field.
    const named = ['changed: "keys" (pedal)']
    for (const same of ['bars', 4, { change: 'bars', depth: 1 }]) {
      expect(await said('chords', same), JSON.stringify(same)).toEqual(named)
      expect(await said(same, 'chords'), JSON.stringify(same)).toEqual(named)
    }
    expect(await said('chords', 2)).toEqual(['another pedal for "keys" (in A and B)'])
    expect(await said('chords', 'bars', 2)).toEqual([
      'another pedal for "keys" (in B)',
      'also changed: "keys" (pedal)',
    ])
    const half = { change: 'bars', depth: 0.5 }
    expect(await said('chords', half)).toEqual(['another pedal for "keys" (in A and B)'])
    // Told to on its beats, a foot goes down again in C as well.
    expect(await said('chords', [0, 4])).toEqual(['another pedal for "keys" (in C)'])
    // It is as far down only until the second change.
    expect(await said('chords', [0, [4, 0], [4, 0.5]])).toEqual(['another pedal for "keys"'])
    // Neither comes up in A, where one of them goes down only on the third beat.
    expect(await said('down', [[2, 1]])).toEqual(['another pedal for "keys"'])
  })

  it('is told with the sections it is of, where it is not of all of them', async () => {
    const inB = (value: string): JsonObject => section('B', { pedal: { keys: value } })
    expect(await since(inB('bars'))).toEqual(['a pedal now for "keys" (in B)'])
    expect(await since(inB('bars'), pedal('chords'))).toEqual(['another pedal for "keys" (in B)'])
    expect(await since(inB('off'), pedal('chords'))).toEqual([
      'no pedal any more for "keys" (in B)',
    ])
    // B and C are like A, and have it from there.
    const inA = section('A', { pedal: { keys: 'bars' } })
    expect(await since(inA)).toEqual(['a pedal now for "keys"'])
    expect(await since(inA, inB('bars'))).toEqual(['a pedal now for "keys" (in A and C)'])
    // The part says it for all of them, and one of them had it before.
    expect(await since(pedal('bars'), inB('bars'))).toEqual(['a pedal now for "keys" (in A and C)'])
  })

  it('is told of each thing that became of it', async () => {
    const both = section('B', { pedal: { keys: 'off', pad: 'down' } })
    expect(await since(both, pedal('chords'))).toEqual([
      'no pedal any more for "keys" (in B)',
      'a pedal now for "pad" (in B)',
    ])
  })
})

describe('how much louder harder is in two versions', () => {
  const range = (more: JsonObject): JsonObject => part('flute', more)

  it('is told in dB, or as it comes', async () => {
    expect(await since(range({ range: 24 }))).toEqual([
      'from pp to ff: "flute" 24 dB (before as it comes)',
    ])
    expect(await since(range({ range: 30 }), range({ range: 24 }))).toEqual([
      'from pp to ff: "flute" 30 dB (before 24 dB)',
    ])
    expect(await since(range({ range: null }), range({ range: 24 }))).toEqual([
      'from pp to ff: "flute" as it comes (before 24 dB)',
    ])
    const two = { parts: { flute: { range: 24 }, keys: { range: 18.5 } } }
    expect(await since(two)).toEqual([
      'from pp to ff: "keys" 18.5 dB (before as it comes) and "flute" 24 dB (before as it comes)',
    ])
  })

  it('is the same by another name', async () => {
    const renamed = range({ range: null, dynamicRange: 24 })
    expect(await since(renamed, range({ range: 24 }))).toEqual(SAME)
  })
})

describe('what moves in two versions', () => {
  it.each<[string, (moves: JsonObject | null) => JsonObject, string, string]>([
    ['a part', (moves) => part('pad', { moves }), 'level', '"pad.level"'],
    ['a filter of a part', (moves) => part('pad', { moves }), 'cutoffHz', '"pad.cutoffHz"'],
    ['a group', (moves) => ({ groups: { all: { moves } } }), 'level', '"all.level"'],
    ['a space', (moves) => ({ spaces: { hall: { moves } } }), 'level', '"hall.level"'],
    ['the mix', (moves) => ({ mix: { moves } }), 'level', '"mix.level"'],
    ['the tape of the mix', (moves) => ({ mix: { moves } }), 'tape.drive', '"mix.tape.drive"'],
  ])('is told of %s over the whole piece', async (_, of, control, name) => {
    const [from, to] = control === 'cutoffHz' ? [400, 4000] : [0, 1]
    const moves = of({ [control]: [from, to] })
    expect(await since(moves)).toEqual([`moves now: ${name} (over the whole piece)`])
    expect(await since(of(null), moves)).toEqual([
      `moves no longer: ${name} (over the whole piece)`,
    ])
    expect(await since(of({ [control]: [to, from] }), moves)).toEqual([
      `moves in another way: ${name} (over the whole piece)`,
    ])
  })

  it('is told of the sections it moves in, and of those that are like them', async () => {
    const up = { 'pad.level': [-12, 0] }
    const down = { 'pad.level': [0, -12] }
    const [inA, inB] = ['A', 'B'].map((name) => section(name, { moves: up }))
    expect(await since(inB)).toEqual(['moves now: "pad.level" (in B)'])
    expect(await since(inA)).toEqual(['moves now: "pad.level" (in A, B and C)'])
    expect(await since(inA, inB)).toEqual(['moves now: "pad.level" (in A and C)'])
    expect(await since(section('C', { moves: down }), inA)).toEqual([
      'moves in another way: "pad.level" (in C)',
    ])
    expect(await since(section('B', { moves: null }), inB)).toEqual([
      'moves no longer: "pad.level" (in B)',
    ])
    // What C moves itself is still there, and the piece has it in no other section.
    expect(await since({ mix: { moves: { level: [-3, 0] } }, ...inB })).toEqual([
      'moves now: "mix.level" (over the whole piece) and "pad.level" (in B)',
    ])
  })

  it('is told where it went from the sections to the whole piece', async () => {
    const up = [-12, 0]
    const inAll = section('A', { moves: { 'pad.level': up } })
    const long = {
      ...part('pad', { moves: { level: up } }),
      ...section('A', { moves: { 'pad.level': null } }),
    }
    expect(await since(long, inAll)).toEqual([
      'moves now: "pad.level" (over the whole piece)',
      'moves no longer: "pad.level" (in A, B and C)',
    ])
  })

  it('is told with how it goes, where that is no straight way', async () => {
    const wave = { lfo: 'sine', every: 2, from: -9, to: 0 }
    const inB = (way: JsonValue): JsonObject => section('B', { moves: { 'pad.level': way } })
    const said = (way: JsonValue, before?: JsonValue): Promise<string[]> =>
      instead(inB(way), before === undefined ? {} : inB(before))
    expect(await said(wave)).toEqual(['moves now: "pad.level" (in waves, in B)'])
    const curved: JsonValue[] = [
      { values: [-12, 0], curve: 'ease-in' },
      [
        [0, -12, 'ease-out'],
        [4, 0],
      ],
    ]
    for (const way of curved) {
      expect(await said(way)).toEqual(['moves now: "pad.level" (on a curve, in B)'])
    }
    expect(await said({ values: [-12, -6, 0], curve: 'steps' })).toEqual([
      'moves now: "pad.level" (in steps, in B)',
    ])
    // After the last value there is nothing that a curve could bend.
    const straight: JsonValue[] = [
      [
        [0, -12, 'linear'],
        [4, 0, 'ease-in'],
      ],
      { values: [-12], curve: 'ease-in' },
    ]
    for (const way of straight) {
      expect(await said(way)).toEqual(['moves now: "pad.level" (in B)'])
    }
    // From one kind of way to another that is told, and within one kind only that it is another.
    expect(await said(wave, [-12, 0])).toEqual([
      'moves in another way: "pad.level" (in waves, in B)',
    ])
    expect(await said([-12, 0], wave)).toEqual([
      'moves in another way: "pad.level" (straight, in B)',
    ])
    const others: JsonObject[] = [{ every: 1 }, { from: -6 }, { lfo: 'square' }, { phase: 0.5 }]
    for (const other of others) {
      expect(await said({ ...wave, ...other }, wave)).toEqual([
        'moves in another way: "pad.level" (in B)',
      ])
    }
    expect(await since(part('pad', { moves: { level: wave } }))).toEqual([
      'moves now: "pad.level" (in waves, over the whole piece)',
    ])
  })

  it('is the same way in other words', async () => {
    const wave = { lfo: 'sine', every: 2, from: -9, to: 0 }
    const same: [JsonValue, JsonValue][] = [
      [-6, [-6]],
      [[-12, 0], { values: [-12, 0] }],
      [[-12, 0], { values: [-12, 0], curve: 'linear' }],
      // In dB that is a straight way.
      [[-12, 0], { values: [-12, 0], curve: 'exponential' }],
      [[-12, 0], { from: -12, to: 0 }],
      // The two ends of an LFO that was taken away say nothing beside values.
      [[-12, 0], { from: -3, to: 3, values: [-12, 0] }],
      [
        [
          [0, -12],
          [4, 0],
        ],
        [
          { beat: 0, value: -12 },
          { beat: 4, value: 0 },
        ],
      ],
      [wave, { shape: 'sin', period: 2, min: -9, max: 0, lfo: true }],
      [wave, { ...wave, phase: 0, fade: 0 }],
    ]
    for (const [one, other] of same) {
      const long = (way: JsonValue): JsonObject => part('pad', { moves: { level: way } })
      const both = [instead(long(other), long(one)), instead(long(one), long(other))]
      expect(await Promise.all(both), JSON.stringify(other)).toEqual([SAME, SAME])
    }
  })

  it('is the same control under another spelling', async () => {
    const renamed = part('pad', { moves: { level: null, 'pad.level': [-12, 0] } })
    expect(await since(renamed, part('pad', { moves: { level: [-12, 0] } }))).toEqual(SAME)
    const [ours, other] = ['pad.auto-filter.cutoffHz', 'pad.Auto Filter.cutoffHz']
    const filter = section('B', { moves: { [ours]: null, [other]: [400, 4000] } })
    expect(await since(filter, section('B', { moves: { [ours]: [400, 4000] } }))).toEqual(SAME)
  })

  it('is told of six of them, and how many more there are', async () => {
    const all = {
      parts: Object.fromEntries(
        ['keys', 'pad', 'flute'].map((name) => [
          name,
          { moves: { level: [-6, 0], pan: [0, 0.2], dynamics: ['p', 'f'] } },
        ]),
      ),
    }
    const [now] = await since(all)
    expect(now).toMatch(/^moves now: ("\w+\.\w+" \(over the whole piece\), ){5}"/)
    expect(now).toMatch(/ and 3 more$/)
  })
})

describe('two versions that are not of the same parts and sections', () => {
  const only = (names: readonly string[], sections = ['A', 'B', 'C']): Report => ({
    ...report,
    piece: {
      ...piece,
      parts: piece.parts.filter(({ name }) => names.includes(name)),
      sections: piece.sections.filter(({ name }) => sections.includes(name)),
    },
  })

  it('have a new part with all that it has', async () => {
    const pad = { pedal: 'down', range: 24, moves: { level: [-12, 0] } }
    const [was, is] = await versions({ parts: { pad } }, {})
    const [none, all] = [only(['keys', 'flute']), only(['keys', 'flute', 'pad'])]
    const parts = { keys: { sound: 'keys', group: 'all' }, flute: { sound: 'flute' } }
    const without = { ...was, parts }
    expect(compareReports(none, all, 'since', [without, is])).toEqual(['"pad" new'])
    expect(compareReports(all, none, 'since', [is, without])).toEqual(['"pad" gone'])
  })

  it('are told apart in the sections that both of them play', async () => {
    const inC = section('C', { moves: { 'pad.level': [-12, 0] }, pedal: { keys: 'bars' } })
    const documents = await versions(inC, {})
    const both = ['keys', 'pad', 'flute']
    // Of one that only one of the two plays its fields are named, and not what they do.
    expect(compareReports(only(both, ['A', 'B']), only(both), 'since', documents)).toEqual([
      ...['its form A, B and C, before A and B', 'also changed: section C (moves, pedal)'],
    ])
  })
})

describe('a piece that is set beside another', () => {
  it('has what only one of them has here alone, or there alone', async () => {
    const more = {
      parts: { keys: { pedal: 'bars' }, flute: { range: 24 }, pad: { moves: { level: [-6, 0] } } },
    }
    const documents = await versions(more, {})
    const beside = (how: Compared, [a, b] = documents): string[] =>
      compareReports(report, report, how, [a, b])
    expect(beside('beside')).toEqual([
      'a pedal here alone for "keys"',
      'from pp to ff: "flute" 24 dB (there as it comes)',
      'moves here alone: "pad.level" (over the whole piece)',
    ])
    expect(beside('beside', [documents[1], documents[0]])).toEqual([
      'a pedal there alone for "keys"',
      'from pp to ff: "flute" as it comes (there 24 dB)',
      'moves there alone: "pad.level" (over the whole piece)',
    ])
  })
})

describe('a part whose pedal, range or move is another', () => {
  /** The piece with parts that are so much louder or softer. */
  const louder = (by: Readonly<Record<string, number>>): Report => ({
    ...report,
    piece: {
      ...piece,
      parts: piece.parts.flatMap((each) =>
        each.name in by ? [{ ...each, loudness: (each.loudness ?? 0) + by[each.name] }] : [],
      ),
    },
  })

  it.each<[string, JsonObject]>([
    ['pedal', part('keys', { pedal: 'down' })],
    ['pedal in a section', section('A', { pedal: { keys: 'down' } })],
    ['range', part('keys', { range: 24 })],
    ['move', part('keys', { moves: { level: [-12, 0] } })],
    ['move in a section', section('A', { moves: { 'keys.level': [-12, 0] } })],
    ['group that moves', { groups: { all: { moves: { level: [-12, 0] } } } }],
  ])('is the one that has moved against the others: its %s', async (_, change) => {
    // The whole was brought back to where it was, which took the other part further than this one.
    const [was, is] = [louder({ keys: 0, flute: 0 }), louder({ keys: 0.4, flute: -2 })]
    const [, ...figures] = compareReports(was, is, 'since', await versions(change, {}))
    expect(figures).toEqual([
      '"keys" +2.4 dB against the rest',
      'the rest -2.0 dB against the whole',
    ])
  })
})
