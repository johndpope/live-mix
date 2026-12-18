// How a document says that a part is pedalled: for all of the piece, for a
// section, by words and by marks. What a foot makes of it is in
// `piece-foot.test.ts`.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type Issue } from '../issues'
import { changePiece } from '../piece/change'
import { checkPiece } from '../piece/check'
import { type Piece } from '../piece/format'
import { type Pedalling } from '../piece/pedal'
import { finderOf, pieceOf, recording } from './piece-support'

const NOTES = { keys: 'C2:1 G2:1 E3:1 G3:1 | F2:1 C3:1 A3:1 C4:1' }

/** A piece of one piano, of two bars, with this pedal and whatever else is said. */
const piano = (pedal: JsonValue | undefined, more: JsonObject = {}): JsonObject => ({
  parts: { keys: { sound: 'felt-piano', ...(pedal === undefined ? {} : { pedal }) } },
  sections: { A: { bars: 2, play: NOTES } },
  ...more,
})

/** The same with the pedal said by its section. */
const inSection = (pedal: JsonValue, more: JsonObject = {}): JsonObject =>
  piano(undefined, { sections: { A: { bars: 2, play: NOTES, pedal: { keys: pedal } } }, ...more })

const pedalOf = async (document: JsonObject): Promise<Pedalling | undefined> =>
  (await pieceOf(document)).parts[0].pedal

const issuesOf = async (document: JsonObject): Promise<readonly Issue[]> =>
  (await checkPiece({ title: 'A test', tempo: 120, ...document })).issues

const every = (change: Pedalling['change'], depth = 1): Pedalling => ({ change, depth })

describe('what a part says of its pedal', () => {
  it.each<[string, JsonValue, Pedalling]>([
    ['off', 'off', every('off')],
    ['down', 'down', every('down')],
    ['with the chords', 'chords', every('chords')],
    ['once a bar', 'bars', every('bars')],
    ['on each beat', 'beats', every(1)],
    ['every so many beats', 1.5, every(1.5)],
    ['how often, and how far down', { change: 'chords', depth: 0.5 }, every('chords', 0.5)],
    ['a number in a map', { change: 2, depth: 0.25 }, every(2, 0.25)],
  ])('can be %s', async (_, pedal, read) => {
    expect(await pedalOf(piano(pedal))).toEqual(read)
    expect(await issuesOf(piano(pedal))).toEqual([])
  })

  it('is nothing where it says nothing', async () => {
    const piece = await pieceOf(piano(undefined))
    expect(piece.parts[0].pedal).toBeUndefined()
    expect(piece.form[0].pedals).toBeUndefined()
  })

  it('can be marks, a beat for each change', async () => {
    const lifts = (beat: number, depth = 1) => ({ beat, depth, lifts: true })
    expect(await pedalOf(piano([0, 4, 6]))).toEqual(every([lifts(0), lifts(4), lifts(6)]))
    expect(await pedalOf(piano({ change: [0, 4], depth: 0.5 }))).toEqual(
      every([lifts(0, 0.5), lifts(4, 0.5)], 0.5),
    )
  })

  it('can be marks with how far down it goes, each standing until the next', async () => {
    expect(
      await pedalOf(
        piano([
          [0, 0.5],
          [3.5, 0],
          [4, 1],
          [6, 'change'],
        ]),
      ),
    ).toEqual(
      every([
        { beat: 0, depth: 0.5, lifts: false },
        { beat: 3.5, depth: 0, lifts: false },
        { beat: 4, depth: 1, lifts: false },
        { beat: 6, depth: 1, lifts: true },
      ]),
    )
  })

  it('goes down again as far as it was where a mark says "change", and all the way where it was up', async () => {
    const depths = async (...marks: JsonValue[]): Promise<number[]> => {
      const change = (await pedalOf(piano(marks)))?.change
      return Array.isArray(change) ? change.map(({ depth }: { depth: number }) => depth) : []
    }
    expect(await depths([0, 0.5], [4, 'change'])).toEqual([0.5, 0.5])
    expect(await depths([0, 0.5], [2, 0], [4, 'change'])).toEqual([0.5, 0, 1])
  })

  it('is a change where it goes up and down on one beat', async () => {
    expect(
      await pedalOf(
        piano([
          [0, 1],
          [4, 0],
          [4, 0.75],
        ]),
      ),
    ).toEqual(
      every([
        { beat: 0, depth: 1, lifts: false },
        { beat: 4, depth: 0.75, lifts: true },
      ]),
    )
  })
})

describe('words from elsewhere', () => {
  it.each<[JsonValue, Pedalling, RegExp]>([
    [true, every('chords'), /true was read as "chords".*"down" is never up/],
    ['on', every('chords'), /"on" was read as "chords"/],
    ['legato', every('chords'), /"legato" was read as "chords"/],
    ['Harmony', every('chords'), /"Harmony" was read as "chords"/],
    ['hold', every('down'), /"hold" was read as "down"/],
    [false, every('off'), /false was read as "off"/],
    ['none', every('off'), /"none" was read as "off"/],
    ['bar', every('bars'), /"bar" was read as "bars"/],
    ['half', every('chords', 0.5), /"half" was read as \{"change": "chords", "depth": 0.5\}/],
    [{ depth: 0.5 }, every('chords', 0.5), /says no "change".*"chords"/],
  ])('%j is read, and it is said as what', async (pedal, read, said) => {
    expect(await pedalOf(piano(pedal))).toEqual(read)
    const issues = await issuesOf(piano(pedal))
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ kind: 'mended', message: expect.stringMatching(said) })
    expect(issues[0].path).toMatch(/^parts\.keys\.pedal/)
  })

  it.each<[Pedalling['change'], JsonValue[]]>([
    ['chords', [true, 'on', 'yes', 'auto', 'normal', 'legato', 'syncopated', 'chord', 'changes']],
    ['down', ['full', 'hold', 'held', 'sustain', 'always', 'wash']],
    ['off', [false, 0, 'up', 'none', 'no', 'dry']],
    ['bars', ['bar', 'measure', 'measures', 'every bar']],
    [1, ['beat', 'quarters', 'every beat']],
  ])('are read as %j where they mean that', async (change, words) => {
    for (const word of words) {
      expect([word, await pedalOf(piano(word))]).toEqual([word, every(change)])
    }
  })

  it.each<[string, readonly number[], readonly number[], RegExp]>([
    [
      'as a controller sends them',
      [127, 1, 64],
      [1, 1 / 127, 64 / 127],
      /shares of 127, 127 as 1:/,
    ],
    ['as percent, like every share', [100, 0, 50], [1, 0, 0.5], /as percent, 100 as 1:/],
    ['as percent, and no others', [1, 0, 40], [1, 0, 0.4], /as percent, 40 as 0\.4:/],
  ])('reads depths over 1 %s', async (_, written, read, said) => {
    const marks: JsonValue = written.map((depth, i) => [2 * i, depth])
    const change = (await pedalOf(piano(marks)))?.change
    expect(Array.isArray(change) && change.map(({ depth }: { depth: number }) => depth)).toEqual(
      read,
    )
    expect(await issuesOf(piano(marks))).toMatchObject([
      { kind: 'mended', path: 'parts.keys.pedal', message: expect.stringMatching(said) },
    ])
  })
})

describe('how far down a pedal goes', () => {
  /** What that is read as, and what is said of it. */
  const read = async (depth: JsonValue): Promise<readonly [number?, string?]> => {
    const document = piano({ change: 'bars', depth })
    return [(await pedalOf(document))?.depth, (await issuesOf(document))[0]?.message]
  }

  it('can be said in a word, and it is said as what that is read', async () => {
    expect(await read('half')).toEqual([0.5, '"half" was read as 0.5'])
    expect(await read('down')).toEqual([1, '"down" was read as 1'])
    expect(await read('up')).toEqual([0, '"up" was read as 0'])
    expect(await read('on')).toEqual([1, '"on" was read as 1'])
    expect(await read('quarter')).toEqual([0.25, '"quarter" was read as 0.25'])
    expect(await read(true)).toEqual([1, 'true was read as 1'])
    expect(await read(false)).toEqual([0, 'false was read as 0'])
  })

  it('is from 0 to 1, and is brought there', async () => {
    expect(await read(1.5)).toEqual([
      1,
      expect.stringMatching(/from 0 to 1: 1\.5 was brought to 1/),
    ])
    expect(await read(-0.5)).toEqual([
      0,
      expect.stringMatching(/from 0 to 1: -0\.5 was brought to 0/),
    ])
  })
})

describe('what is no pedal', () => {
  it.each<[string, JsonValue, RegExp]>([
    ['a word nobody knows', 'sometimes', /"sometimes" is no way to use a pedal/],
    ['too many times a beat', 0.1, /is 0\.1, and .*from 0\.5 to 32/],
    ['a number of a controller', 127, /is 127, and .*from 0\.5 to 32/],
    ['nothing at all', [], /is a list of 0/],
    ['a map with another key', { every: 'bars' }, /there is no "every" here/],
    ['a mark that is no mark', [0, { at: 4 }], /is an object, where .*\[4, 0\.5\]/],
    ['a mark of three', [[0, 1, 2]], /is a list of 3, where .*\[4, 0\.5\]/],
    ['marks that go back in time', [0, 4, 2], /stands on beat 2, and the mark before it on 4/],
    ['how far down it goes, as a word', [[0, 'deep']], /is "deep", where .*from 0 to 1/],
    [
      'more marks than there can be',
      Array.from({ length: 257 }, (_, i) => i / 100),
      /257 marks.*256/,
    ],
  ])('is %s', async (_, pedal, said) => {
    const issues = await issuesOf(piano(pedal))
    expect(issues.filter(({ kind }) => kind === 'wrong')).toHaveLength(1)
    expect(issues[0].message).toMatch(said)
  })

  it('names the nearest word there is', async () => {
    const [issue] = await issuesOf(piano('chrods'))
    expect(issue).toMatchObject({ kind: 'wrong', path: 'parts.keys.pedal', near: ['chords'] })
  })

  it('is a mark after the end of its section', async () => {
    const [issue] = await issuesOf(inSection([0, 9]))
    expect(issue).toMatchObject({ kind: 'wrong', path: 'sections.A.pedal.keys[1]' })
    expect(issue.message).toMatch(/is 9, and .*from 0 to 8/)
  })
})

describe('a pedal under another name, or in another place', () => {
  const said = async (more: JsonObject, part: JsonObject = {}, section: JsonObject = {}) =>
    (
      await issuesOf({
        parts: { tines: { sound: 'tine-piano', ...part } },
        sections: { A: { bars: 1, play: { tines: 'C4:4' }, ...section } },
        ...more,
      })
    ).map(({ kind, path, message }) => [kind, path, message])

  it.each(['sustain', 'damper', 'CC64', 'sustain pedal'])('is told from "%s"', async (field) => {
    expect(await said({}, { [field]: 'bars' })).toEqual([
      [
        ...['wrong', `parts.tines.${field}`],
        'the sustain pedal stands in "pedal", as in "pedal": "chords"',
      ],
    ])
    expect(await said({}, {}, { [field]: { tines: 'bars' } })).toEqual([
      [
        ...['wrong', `sections.A.${field}`],
        'the sustain pedal stands in "pedal", as in "pedal": {"tines": "chords"}',
      ],
    ])
  })

  it.each(['pedal', 'sustain'])('is told where it stands, from "%s" of a piece', async (field) => {
    expect(await said({ [field]: 'bars' })).toEqual([
      [
        ...['wrong', field],
        'the sustain pedal stands on the part that uses it, as in "parts": {"tines": {"pedal": "chords"}}, or in a section',
      ],
    ])
  })

  it.each<[string, JsonObject]>([
    ['notes', { notes: 'C4:4' }],
    ['a way to follow the chords', { follow: 'chords' }],
  ])('is told where it stands, from beside %s', async (_, play) => {
    const sections = { A: { bars: 1, chords: 'C', play: { tines: { ...play, pedal: 'bars' } } } }
    expect(await said({ sections })).toEqual([
      [
        ...['wrong', 'sections.A.play.tines.pedal'],
        'the sustain pedal stands on its part, as in "pedal": "chords", or in the section beside "play"',
      ],
    ])
  })

  it('is not told from the name of a part', async () => {
    const parts = { pedal: 'organ' }
    const sections = { A: { bars: 1, play: { pedal: 'C2:4' } } }
    expect(await said({ parts, sections })).toEqual([])
    const [[, , message]] = await said({ parts, sections, pedal: { sound: 'organ' } })
    expect(message).toMatch(/is one of the parts, which stand in "parts"/)
  })
})

describe('what a section says of the pedal', () => {
  const pedalsOf = (piece: Piece): (Pedalling | undefined)[] =>
    piece.form.map(({ pedals }) => pedals?.get('keys'))

  it('stands for its own length', async () => {
    const sections = {
      A: { bars: 2, play: NOTES },
      B: { bars: 2, play: NOTES, pedal: { keys: 'bars' } },
    }
    const piece = await pieceOf(piano('chords', { sections, form: 'A B A' }))
    expect(pedalsOf(piece)).toEqual([undefined, every('bars'), undefined])
    expect(piece.parts[0].pedal).toEqual(every('chords'))
  })

  it('is taken over by a section that is like it, but for the parts that one names', async () => {
    const parts = { keys: 'felt-piano', tines: 'tine-piano' }
    const play = { keys: 'C4:4', tines: 'E4:4' }
    const sections = {
      A: { bars: 1, play, pedal: { keys: 'bars', tines: 'down' } },
      B: { like: 'A', pedal: { tines: 'off' } },
    }
    const piece = await pieceOf({ parts, sections, form: 'A B' })
    expect(piece.form.map(({ pedals }) => [...(pedals ?? [])])).toEqual([
      [
        ['keys', every('bars')],
        ['tines', every('down')],
      ],
      [
        ['keys', every('bars')],
        ['tines', every('off')],
      ],
    ])
  })

  it('names a part that there is', async () => {
    const sections = { A: { bars: 2, play: NOTES, pedal: { kyes: 'bars' } } }
    expect(await issuesOf(piano(undefined, { sections }))).toMatchObject([
      {
        ...{ kind: 'wrong', path: 'sections.A.pedal.kyes', near: ['keys'] },
        message: 'there is no part "kyes"',
      },
    ])
  })

  it('names its part, also where there is only one', async () => {
    const sections = { A: { bars: 2, play: NOTES, pedal: 'bars' } }
    const [issue] = await issuesOf(piano(undefined, { sections }))
    expect(issue).toMatchObject({ kind: 'wrong', path: 'sections.A.pedal' })
    expect(issue.message).toMatch(/as in \{"keys": "bars"\}/)
  })
})

describe('a part that no pedal can do anything for', () => {
  const kit = { drums: 'drum-kit' }
  const loop = recording('loop', { seconds: 2, loop: 'bed' })
  const bell = recording('bell', { seconds: 4, note: 60 })
  const toldOf = async (document: JsonObject): Promise<readonly Issue[]> =>
    (
      await checkPiece(
        { title: 'A test', tempo: 120, ...document },
        { finder: finderOf(loop, bell) },
      )
    ).issues

  it('is a kit, and it is said', async () => {
    const parts = { drums: { sound: kit.drums, pedal: 'chords' } }
    const sections = { A: { bars: 1, play: { drums: { steps: { kick: 'x...x...x...x...' } } } } }
    expect(await toldOf({ parts, sections })).toMatchObject([
      { kind: 'mended', path: 'parts.drums.pedal', message: expect.stringMatching(/kit/) },
    ])
  })

  it('is a recording that is held, also where a section says it', async () => {
    const parts = { rain: { sound: 'loop' } }
    const sections = { A: { bars: 1, play: { rain: { hold: true } }, pedal: { rain: 'bars' } } }
    expect(await toldOf({ parts, sections })).toMatchObject([
      {
        kind: 'mended',
        path: 'sections.A.pedal.rain',
        message: 'does nothing: a recording that is held or cut has no pedal',
      },
    ])
  })

  it('is not a recording that is played by notes', async () => {
    const parts = { bell: { sound: 'bell', pedal: 'bars' } }
    const sections = { A: { bars: 1, play: { bell: 'C4:1 E4:1 G4:1 C5:1' } } }
    expect(await toldOf({ parts, sections })).toEqual([])
  })

  it('is nothing to say where it is off', async () => {
    const parts = { drums: { sound: kit.drums, pedal: 'off' } }
    const sections = { A: { bars: 1, play: { drums: { steps: { kick: 'x...x...x...x...' } } } } }
    expect(await toldOf({ parts, sections })).toEqual([])
  })
})

describe('what else is said of a pedal', () => {
  it('is that the marks of a part count from the start of each section', async () => {
    const [issue, ...more] = await issuesOf(piano([0, 4, 8, 12]))
    expect(more).toEqual([])
    expect(issue).toMatchObject({ kind: 'mended', path: 'parts.keys.pedal' })
    expect(issue.message).toMatch(/beat 12.*start of each section/)
  })

  it('is that no mark goes by the usual depth, where each of them says its own', async () => {
    const own: JsonValue = [
      [0, 1],
      [4, 0],
    ]
    expect(await issuesOf(piano({ change: own, depth: 0.5 }))).toMatchObject([
      {
        ...{ kind: 'mended', path: 'parts.keys.pedal.depth' },
        message: expect.stringMatching(/not used, since each of its marks says how far/),
      },
    ])
    expect(await issuesOf(piano({ change: [...own, [6, 'change']], depth: 0.5 }))).toEqual([])
    expect(await issuesOf(piano({ change: [0, 4], depth: 0.5 }))).toEqual([])
  })

  it('is that it takes the place of a control that is moved by hand', async () => {
    const sections = { A: { bars: 2, play: NOTES, moves: { 'keys.sustain': [0, 1] } } }
    const [issue, ...more] = await issuesOf(piano('bars', { sections }))
    expect(more).toEqual([])
    expect(issue).toMatchObject({ kind: 'mended', path: 'parts.keys.pedal' })
    expect(issue.message).toMatch(/"sustain".*"moves"/)
  })

  it('is that it takes the place of one that moves over the whole piece', async () => {
    const keys = { sound: 'felt-piano', pedal: 'bars', moves: { sustain: [0, 1] } }
    expect(await issuesOf(piano(undefined, { parts: { keys } }))).toMatchObject([
      {
        ...{ kind: 'mended', path: 'parts.keys.pedal' },
        message: expect.stringMatching(/its control "sustain" .*"moves" set it/),
      },
    ])
  })

  it('is that it takes the place of one that is set, and not where that is as it comes', async () => {
    const toldOf = (more: JsonObject): Promise<readonly Issue[]> =>
      issuesOf(piano('bars', { parts: { keys: { sound: 'felt-piano', pedal: 'bars', ...more } } }))
    const told = [{ kind: 'mended', message: expect.stringMatching(/"sustain".*"params".*preset/) }]
    expect(await toldOf({ params: { sustain: 1 } })).toMatchObject(told)
    expect(await toldOf({ preset: 'Pedal down' })).toMatchObject(told)
    expect(await toldOf({ preset: 'Close and creaky' })).toEqual([])
  })
})

describe('a change to a piece', () => {
  it('can give a part a pedal, and take it away', async () => {
    const given = changePiece(piano(undefined), { parts: { keys: { pedal: 'bars' } } }).document
    expect(await pedalOf(given)).toEqual(every('bars'))
    const taken = changePiece(given, { parts: { keys: { pedal: null } } }).document
    expect(await pedalOf(taken)).toBeUndefined()
  })
})
