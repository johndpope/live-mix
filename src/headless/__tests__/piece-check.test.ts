import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { type LoopFacts } from '../../library/fit'
import { applyChange } from '../change'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { type PartSound, type Piece } from '../piece/format'
import { finderOf, recording } from './piece-support'

/** The piece of the guide, which has nothing wrong with it. */
const HARBOUR: JsonObject = {
  title: 'Harbour at six',
  tempo: 84,
  key: 'D minor',
  parts: {
    keys: { sound: 'felt-piano', preset: 'Close and creaky', send: { hall: -12 } },
    bass: { sound: 'string-bass', level: -1 },
    drums: { sound: 'drum-kit', preset: 'Brushed' },
  },
  spaces: { hall: { device: 'hall-reverb', preset: 'Dark hall' } },
  sections: {
    A: {
      bars: 4,
      chords: 'Dm9 | Bbmaj7 | F6 | C6/9',
      play: {
        keys: 'D4:1 F4:0.5 A4:0.5 C5:2 | D5:1.5 C5:0.5 A4:2 | [F4 A4 D5]:4 | r:1 G4:1 A4:2',
        bass: { follow: 'bass' },
        drums: {
          steps: { kick: 'x.....x.x.......|'.repeat(4), snare: '....x.......x...|'.repeat(4) },
        },
      },
    },
    B: { like: 'A', chords: 'Gm9 | Dm9 | Bbmaj7 | A7', play: { drums: 'off' } },
  },
  form: 'A A B A',
}

const HARBOUR_A = (HARBOUR.sections as Record<string, JsonObject>).A

const changed = (change: JsonObject): JsonValue => applyChange(HARBOUR, change)

/** What a document is told, each as one line. */
const told = async (document: JsonValue, ...sounds: readonly PartSound[]): Promise<string[]> =>
  (await checkPiece(document, { finder: finderOf(...sounds) })).issues.map(
    (issue) => `${issue.kind}: ${issueLine(issue)}`,
  )

/** The piece a document comes to. */
async function read(document: JsonValue): Promise<Piece> {
  const { piece, issues } = await checkPiece(document)
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  return piece
}

describe('a piece with nothing wrong', () => {
  it('is read with nothing to say, and every default in its place', async () => {
    const { piece, issues, document } = await checkPiece(HARBOUR)
    expect(issues).toEqual([])
    expect(piece?.form.map(({ name }) => name)).toEqual(['A', 'A', 'B', 'A'])
    expect(piece?.parts.map(({ name, role, level }) => [name, role, level])).toEqual([
      ['keys', 'chords', 0],
      ['bass', 'bass', -1],
      ['drums', 'drums', 0],
    ])
    expect(piece?.mix).toMatchObject({ loudness: -14, peak: -1, effects: [] })
    expect(document).toEqual({ format: 1, ...HARBOUR, seed: 1 })
  })

  it('reads its kept document to the same piece, with nothing left to say', async () => {
    const first = await checkPiece(changed({ title: null, seed: null, form: null }))
    expect(first.issues.length).toBeGreaterThan(0)
    const again = await checkPiece(first.document)
    expect(JSON.stringify(again.piece)).toBe(JSON.stringify(first.piece))
    expect(again.document).toEqual(first.document)
  })
})

// What a model gets wrong, and exactly what it is told. The guide shows these.
describe('a piece with a slip in it', () => {
  it('is told of two mistakes at once, each with its place and what is nearest', async () => {
    expect(
      await told(
        changed({
          parts: { bass: { preset: 'Rond' } },
          sections: {
            A: { play: { keys: 'D4:1 F4:1 A4:2 | D5:4 | [F4 A4 D5]:4 C5:1 | r:1 G4:1 A4:2' } },
          },
        }),
      ),
    ).toEqual([
      'wrong: parts.bass.preset: string-bass has no preset "Rond". Nearest: Round upright, Let it ring, Long wooden ring.',
      'wrong: sections.A.play.keys, bar 3: holds 5 beats where 4 fit: "[F4 A4 D5]:4 C5:1"',
    ])
  })

  it('has a drum pattern of one bar, which fills four', async () => {
    const document = changed({
      sections: { A: { play: { drums: { steps: { kick: 'x...x...x...x...', snare: null } } } } },
    })
    expect(await told(document)).toEqual([
      'mended: sections.A.play.drums.steps: 1 bar of kick repeats to fill 4',
    ])
    const { form } = await read(document)
    const [line] = form[0].lines.get('drums') ?? []
    expect(line?.kind === 'notes' && line.notes.map(({ beat }) => beat)).toEqual(
      Array.from({ length: 16 }, (_, beat) => beat),
    )
  })

  it('has a part, a space or a section at the top, where none of them stands', async () => {
    const own = { bass: { level: -3 }, hall: { level: -6 }, B: { bars: 2 } }
    const [none, ...said] = await told(changed({ valueOf: 1, ...own }))
    expect(none).toMatch(/^wrong: valueOf: there is no "valueOf" here/)
    expect(said).toEqual([
      'wrong: bass: is one of the parts, which stand in "parts", as in {"parts": {"bass": {…}}}',
      'wrong: hall: is one of the spaces, which stand in "spaces", as in {"spaces": {"hall": {…}}}',
      'wrong: B: is one of the sections, which stand in "sections", as in {"sections": {"B": {…}}}',
    ])
  })

  it('has what a part plays beside "play"', async () => {
    const beside = { bass: 'D2:4 | Bb1:4', hall: 'D4:4' }
    const [bass, hall, ...more] = await told(changed({ sections: { B: beside } }))
    expect(bass).toBe(
      'wrong: sections.B.bass: is the name of a part, and what a part plays stands in "play", as in {"play": {"bass": …}}',
    )
    expect(hall).toMatch(/^wrong: sections\.B\.hall: there is no "hall" here, where /)
    expect(more).toEqual([])
    // So it is for a part that has a mistake of its own.
    const unread = changed({ parts: { bass: { sound: 'no such one' } }, sections: { B: beside } })
    expect((await told(unread)).join()).toContain('sections.B.bass: is the name of a part')
  })

  it('names an instrument there is not', async () => {
    expect(await told(changed({ parts: { keys: { sound: 'felt-paino', preset: null } } }))).toEqual(
      [
        'wrong: parts.keys.sound: there is no instrument and no preset "felt-paino". Nearest: felt-piano, Close felt piano, Felt magnet piano.',
      ],
    )
  })

  it('asks a kit for a drum that it lacks', async () => {
    expect(
      await told(
        changed({
          sections: {
            A: { play: { drums: { steps: { cowbell: 'x...', kick: null, snare: null } } } },
          },
        }),
      ),
    ).toEqual([
      'wrong: sections.A.play.drums.steps.cowbell: "Drum Kit" has no "cowbell". It has kick, sub, snare, brush, rim, closed hat, shaker, open hat, clap, low tom, tick and high tom, and club-kit has one',
      'mended: sections.A.play.drums.steps: 1 bar of cowbell repeats to fill 4',
    ])
  })

  it('names a drum over the steps of one sound, which has no rows by such names', async () => {
    const steps = { ride: 'x... x...' }
    const struck = (sound: string, play: JsonValue): Promise<string[]> => {
      const piece = { title: 'A test', parts: { ride: sound }, sections: { A: { bars: 1, play } } }
      return told(piece, recording('one stroke', { seconds: 3 }))
    }
    // A note that is offered for it would play it lower than it is.
    expect(await struck('one stroke', { ride: { steps } })).toContain(
      'wrong: sections.A.play.ride.steps.ride: "one stroke" is one sound and no drum kit, so its steps are one text, as in "steps": "x..."',
    )
    expect(await struck('one stroke', { ride: { steps: steps.ride } })).not.toContainEqual(
      expect.stringContaining('wrong'),
    )
    expect(await struck('felt-piano', { ride: { steps } })).toContain(
      'wrong: sections.A.play.ride.steps.ride: "Felt Piano" is no drum kit, so each row is named by the note it plays, as in "C3"',
    )
  })

  it('has a chord that is none', async () => {
    expect(await told(changed({ sections: { A: { chords: 'Dm9 | Hmaj7 | F6 | C6/9' } } }))).toEqual(
      [expect.stringMatching(/^wrong: sections\.A\.chords, bar 2: "Hmaj7" is no chord/)],
    )
  })

  it('sends to a space that was never written', async () => {
    expect(await told(changed({ spaces: null }))).toEqual([
      'wrong: parts.keys.send.hall: there is no space "hall": spaces are written at the top, as in "spaces": {"hall": {"device": "hall-reverb"}}',
    ])
  })

  it('plays a part that was taken away', async () => {
    expect(await told(changed({ parts: { bass: null } }))).toEqual([
      'wrong: sections.A.play.bass: there is no part "bass". Nearest: keys, drums.',
    ])
  })

  it('has a motif that goes on where its section ends, whatever sum the beats came from', async () => {
    const document = changed({
      motifs: { run: '(C4:2/3 D4 E4)*8 G5:4' },
      sections: { A: { play: { keys: { motif: 'run' } } }, B: null },
      form: 'A',
    })
    const { piece, issues } = await checkPiece(document)
    expect(issues.map(issueLine)).toEqual([
      'sections.A.play.keys: goes on past the end of the section, where it is cut off after 16 beats',
    ])
    const [line] = piece?.form[0].lines.get('keys') ?? []
    expect(line?.kind === 'notes' && line.notes.some(({ note }) => note === 79)).toBe(false)
  })

  it('follows chords where there are none', async () => {
    expect(await told(changed({ sections: { A: { chords: null } } }))).toEqual([
      'wrong: sections.A.play.bass: follows the chords, and the section has none: "chords": "Dm9 | G7"',
    ])
  })

  it('follows chords in a range that has no note of some of them', async () => {
    const within = (follow: string, range: JsonValue): JsonValue =>
      changed({ sections: { A: { play: { bass: { follow, range } } }, B: null }, form: 'A' })
    expect(await told(within('bass', ['A#1', 'D2']))).toEqual([
      'mended: sections.A.play.bass.range: nothing is played on F6, with no bass note from A#1 to D2',
    ])
    expect(await told(within('chords', ['D#2', 'E2']))).toEqual([
      'mended: sections.A.play.bass.range: nothing is played on Bbmaj7 and F6, with no note from D#2 to E2',
    ])
    expect(await told(within('bass', ['A1', 'A2']))).toEqual([])
  })

  it('moves a control that is not there', async () => {
    expect(
      await told(
        changed({
          parts: { keys: { effects: ['auto-filter'] } },
          sections: {
            A: { moves: { 'keys.auto-filter.cutof': [400, 4000], 'key.level': [-12, 0] } },
          },
        }),
      ),
    ).toEqual([
      expect.stringMatching(
        /^wrong: sections\.A\.moves\.keys\.auto-filter\.cutof: auto-filter has no control "cutof".* Nearest: cutoffHz/,
      ),
      'wrong: sections.A.moves.key.level: "key" is no part, no space and no group, and a move is named by one and what moves, as in "keys.level". Nearest: keys.',
    ])
  })

  it('moves from beat to beat and gives a beat that cannot be', async () => {
    const A = (moves: JsonObject): JsonValue => changed({ sections: { A: { moves } } })
    const level = (value: JsonValue): JsonValue => A({ 'keys.level': value })
    expect(
      await told(
        level([
          [0, -20],
          [16, 0],
        ]),
      ),
    ).toEqual([])
    expect(
      await told(
        level([
          [0, -20],
          [17, 0],
        ]),
      ),
    ).toEqual([
      'wrong: sections.A.moves.keys.level[1][0]: is 17, and a beat of the section goes from 0 to 16',
    ])
    expect(
      await told(
        level([
          [8, -20],
          [4, 0],
        ]),
      ),
    ).toEqual([
      'wrong: sections.A.moves.keys.level[1]: stands on beat 4, and the value before it on 8: they go on in time',
    ])
    expect(await told(level([[0, -20], -6]))).toEqual([
      'wrong: sections.A.moves.keys.level[1]: is -6, where a beat and a value are meant, as in [8, -6]: each value has its beat, or none has and they stand evenly from start to end',
    ])
    expect(await told(level([[0, -20, 4]]))).toEqual([
      expect.stringMatching(
        /^wrong: sections\.A\.moves\.keys\.level\[0\]: is .*where a beat and a value/,
      ),
    ])
  })

  it('names no section in its form, or one that is not there', async () => {
    expect(await told(changed({ form: 'A A C A' }))).toEqual([
      'wrong: form: there is no section "C"',
    ])
  })
})

// The words a model reaches for first, where only one thing can be meant.
describe('a way to play that is called something else', () => {
  it.each([
    ['pad', 'chords'],
    ['Arpeggio', 'arp'],
    ['bass line', 'bass'],
  ])('is read as the one there is: %s', async (word, style) => {
    const document = changed({ sections: { A: { play: { bass: { follow: word } } } } })
    expect(await told(document)).toEqual([
      `mended: sections.A.play.bass.follow: "${word}" was read as "${style}"`,
    ])
    const [line] = (await read(document)).form[0].lines.get('bass') ?? []
    expect(line).toMatchObject({ kind: 'follow', options: { style } })
  })

  it('is nothing else where a space stands beside it', async () => {
    const document = changed({ sections: { A: { play: { bass: { follow: 'bass ' } } } } })
    expect(await told(document)).toEqual([])
    const [line] = (await read(document)).form[0].lines.get('bass') ?? []
    expect(line).toMatchObject({ kind: 'follow', options: { style: 'bass' } })
  })

  it('is read where it stands alone', async () => {
    const document = changed({ sections: { A: { play: { bass: 'bass', keys: 'hold' } } } })
    expect(await told(document)).toEqual([
      'mended: sections.A.play.keys: "hold" was read as {"hold": true}',
      'mended: sections.A.play.keys.hold: D3 is held, the first note of D minor',
      'mended: sections.A.play.bass: "bass" was read as {"follow": "bass"}',
    ])
    const { lines } = (await read(document)).form[0]
    expect(lines.get('bass')).toMatchObject([{ kind: 'follow', options: { style: 'bass' } }])
    expect(lines.get('keys')).toEqual([{ kind: 'hold', notes: [50] }])
  })
})

describe('how long notes last', () => {
  /** The piece with nothing but `play` for its bass. */
  const playing = (play: JsonObject): JsonValue =>
    applyChange(changed({ sections: { A: { play: { bass: null } } } }), {
      sections: { A: { play: { bass: play } } },
    })
  const played = async (play: JsonObject): Promise<unknown> => {
    const document = playing(play)
    expect(await told(document)).toEqual([])
    const [line] = (await read(document)).form[0].lines.get('bass') ?? []
    return line
  }

  it('is said as a share of their time, beside what they are', async () => {
    const follows = await played({ follow: 'bass', hold: 0.5 })
    expect(follows).toMatchObject({ kind: 'follow', options: { hold: 0.5 } })
    const notes = 'D2:1 F2:2 r:1 | D2:4 | D2:4 | D2:4'
    const written = { kind: 'notes', notes: [{ beat: 0 }, { beat: 1 }, {}, {}, {}] }
    const short = [{ beats: 0.5 }, { beats: 1 }, { beats: 2 }, { beats: 2 }, { beats: 2 }]
    expect(await played({ notes, hold: 0.5 })).toMatchObject({ ...written, notes: short })
    const tied = [{ beats: 1.25 }, { beats: 2.5 }, { beats: 5 }, { beats: 5 }, { beats: 5 }]
    expect(await played({ notes, hold: 1.25 })).toMatchObject({ ...written, notes: tied })
    const steps = { D2: 'x.x.|'.repeat(4) }
    expect(await played({ steps, step: 1, hold: 0.5 })).toMatchObject({
      notes: Array.from({ length: 8 }, () => ({ beats: 0.5 })),
    })
  })

  it('is said of a motif as well', async () => {
    const document = applyChange(playing({ motif: 'call', at: 0, hold: 0.25 }), {
      motifs: { call: 'D2:1 A2:1' },
    })
    expect(await told(document)).toEqual([])
    const [line] = (await read(document)).form[0].lines.get('bass') ?? []
    expect(line).toMatchObject({ notes: [{ beats: 0.25 }, { beats: 0.25 }] })
  })

  it('is said of what is written as steps and is none, where a step lasts nothing', async () => {
    const steps = (its: JsonObject): JsonValue =>
      changed({ sections: { A: { play: { keys: its } }, B: null }, form: 'A' })
    const written = 'C4:1 E4:1 G4:2 | r:4 | r:4 | r:4'
    const lengths = async (document: JsonValue): Promise<number[]> => {
      const { piece } = await checkPiece(document)
      const [line] = piece?.form[0].lines.get('keys') ?? []
      return line?.kind === 'notes' ? line.notes.map(({ beats }) => beats) : []
    }
    expect(await lengths(steps({ steps: written }))).toEqual([1, 1, 2])
    expect(await lengths(steps({ steps: written, hold: 0.5 }))).toEqual([0.5, 0.5, 1])
    expect(await told(steps({ steps: written, step: 0.5 }))).toEqual([
      'mended: sections.A.play.keys.step: is how long a step lasts, and there are none here, so it is left out',
    ])
  })

  it.each([2, 1.8, '1.6'])('is brought to the most there can be: %j', async (hold) => {
    const document = playing({ notes: 'D2:4 | D2:4 | D2:4 | D2:4', hold })
    expect(await told(document)).toEqual([
      `mended: sections.A.play.bass.hold: the share of its time a note lasts goes from 0.05 to 1.5: ${hold} was brought to 1.5`,
    ])
    const [line] = (await read(document)).form[0].lines.get('bass') ?? []
    expect(line).toMatchObject({ notes: Array.from({ length: 4 }, () => ({ beats: 6 })) })
  })

  it.each(['D2', 50, true, 'legato', '104%'])(
    'is a number beside notes, and what is held beside them stands in a list: %j',
    async (hold) => {
      expect(await told(playing({ notes: 'D2:4', hold }))).toEqual([
        'wrong: sections.A.play.bass: says "notes" and "hold" at once, and each is a thing of its own: what sounds together is a list of them. How long notes last is a number in "hold", 1 for all of their time and 1.5 at most',
      ])
    },
  )

  it.each([1.04, 2, 0.5, '1.04'])('holds nothing by itself: %j', async (hold) => {
    expect(await told(playing({ hold }))).toEqual([
      `wrong: sections.A.play.bass.hold: is ${JSON.stringify(hold)}, which says how long notes last, and there are none here: a note that is held is written as in "D3"`,
    ])
  })

  it('is a note by itself from the lowest there is to be heard', async () => {
    expect(await played({ hold: 12 })).toEqual({ kind: 'hold', notes: [12] })
  })

  it('is not spoken of where two other things are said at once', async () => {
    expect(await told(playing({ notes: 'D2:4', follow: 'bass' }))).toEqual([
      'wrong: sections.A.play.bass: says "notes" and "follow" at once, and each is a thing of its own: what sounds together is a list of them',
    ])
  })
})

describe('how hard a part plays', () => {
  const moving = (value: JsonValue, of = 'keys'): JsonValue =>
    changed({ sections: { A: { moves: { [`${of}.dynamics`]: value } } } })
  const moved = async (value: JsonValue): Promise<unknown> => {
    const [move] = (await read(moving(value))).form[0].moves
    expect(move.target).toEqual({ kind: 'dynamics', of: 'keys' })
    return move
  }

  it('is said in marks, in numbers, or in both, with beats or with none', async () => {
    for (const [value, values] of [
      ['mf', [80]],
      [
        ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'],
        [16, 33, 49, 64, 80, 96, 112, 127],
      ],
      [
        [20, '100', 'f'],
        [20, 100, 96],
      ],
    ] as const) {
      expect(await told(moving(value as JsonValue))).toEqual([])
      expect(await moved(value as JsonValue)).toMatchObject({ values })
    }
    const inBeats: JsonValue = [
      [0, 'p'],
      [12, 'ff'],
      [16, 60],
    ]
    expect(await told(moving(inBeats))).toEqual([])
    expect(await moved(inBeats)).toMatchObject({ values: [49, 112, 60], beats: [0, 12, 16] })
  })

  it('may be said in shares of full, where no number is over 1', async () => {
    const said =
      'mended: sections.A.moves.keys.dynamics: numbers up to 1 were read as shares of full: it goes from 1 to 127'
    for (const value of [
      [0.5, 1],
      [
        [0, 0.5],
        [16, 1],
      ],
    ]) {
      expect(await told(moving(value))).toEqual([said])
      expect(await moved(value)).toMatchObject({ values: [63.5, 127] })
    }
    expect(await moved([1, 127])).toMatchObject({ values: [1, 127] })
  })

  it('is brought to what there is where a number is past either end of it', async () => {
    const brought =
      'how hard it plays, as a mark from "ppp" to "fff" or as a number, goes from 1 to 127'
    expect(await told(moving([140, 0]))).toEqual([
      `mended: sections.A.moves.keys.dynamics[0]: ${brought}: 140 was brought to 127`,
      `mended: sections.A.moves.keys.dynamics[1]: ${brought}: 0 was brought to 1`,
    ])
    expect(await moved([140, 0])).toMatchObject({ values: [127, 1] })
  })

  it.each(['loud', 'FF', 'sfz', 'toString', '', null, true, { from: 'p', to: 'f' }])(
    'is refused where it is neither, with what would be right: %j',
    async (value) => {
      expect(await told(moving(['p', value] as JsonValue))).toEqual([
        expect.stringMatching(
          /^wrong: sections\.A\.moves\.keys\.dynamics\[1\]: is .*, where how hard it plays, as a mark from "ppp" to "fff" or as a number, is meant, from 1 to 127$/,
        ),
      ])
    },
  )

  it('is something a part has, and no space, no mix and no part that is not there', async () => {
    expect(await told(moving('f', 'hall'))).toEqual([
      'wrong: sections.A.moves.hall.dynamics: hall has nothing that moves called "dynamics". It has level and hall-reverb.…',
    ])
    expect(await told(moving('f', 'mix'))).toEqual([
      'wrong: sections.A.moves.mix.dynamics: mix has nothing that moves called "dynamics". It has level',
    ])
    expect(await told(moving('f', 'oboe'))).toEqual([
      'wrong: sections.A.moves.oboe.dynamics: "oboe" is no part, no space and no group, and a move is named by one and what moves, as in "keys.level"',
    ])
  })

  it('is told where its name is another', async () => {
    const spelled = changed({ sections: { A: { moves: { 'keys.dynamic': ['p', 'f'] } } } })
    expect(await told(spelled)).toEqual([
      expect.stringMatching(
        /^wrong: sections\.A\.moves\.keys\.dynamic: keys has nothing that moves called "dynamic"\. It has level, pan, dynamics.* Nearest: dynamics/,
      ),
    ])
  })
})

describe('a group of parts', () => {
  const GLUE: JsonObject = { device: 'ambient-comp', preset: 'Glue' }
  /** The piece with its bass and its drums in a group called `rhythm`. */
  const grouped = (rhythm: JsonValue, more: JsonObject = {}): JsonValue =>
    applyChange(
      changed({
        groups: { rhythm },
        parts: { bass: { group: 'rhythm' }, drums: { group: 'rhythm' } },
      }),
      more,
    )

  it('is read with its effects, its level and the parts that are in it', async () => {
    const document = grouped({ effects: [GLUE, 'tape'], level: 1 })
    const { piece, issues, document: kept } = await checkPiece(document)
    expect(issues).toEqual([])
    expect(piece?.groups).toEqual([
      {
        name: 'rhythm',
        effects: [{ deviceId: 'ambient-comp', preset: 'Glue' }, { deviceId: 'tape' }],
        level: 1,
      },
    ])
    expect(piece?.parts.map(({ name, group }) => [name, group])).toEqual([
      ['keys', undefined],
      ['bass', 'rhythm'],
      ['drums', 'rhythm'],
    ])
    expect(kept).toMatchObject(document as JsonObject)
  })

  it('can have nothing on it, and be moved all the same', async () => {
    const { groups, form } = await read(
      grouped({}, { sections: { A: { moves: { 'rhythm.level': [-20, 0] } } } }),
    )
    expect(groups).toEqual([{ name: 'rhythm', effects: [], level: 0 }])
    expect(form[0].moves).toEqual([{ target: { kind: 'level', of: 'rhythm' }, values: [-20, 0] }])
    expect((await read(HARBOUR)).groups).toEqual([])
  })

  it('has its effects moved as those of a space and of the mix are', async () => {
    const moves = { 'rhythm.tape.drive': [0.2, 0.8], 'rhythm.ratio': 4, 'rhythm.tape 2.drive': 1 }
    const document = grouped({ effects: [GLUE, 'tape', 'tape'] }, { sections: { A: { moves } } })
    expect(await told(document)).toEqual([])
    expect((await read(document)).form[0].moves.map(({ target }) => target)).toEqual([
      { kind: 'control', of: 'rhythm', device: 1, control: 'drive' },
      { kind: 'control', of: 'rhythm', device: 0, control: 'ratio' },
      { kind: 'control', of: 'rhythm', device: 2, control: 'drive' },
    ])
  })

  it('is told of all that is wrong with it at once, and with the rest', async () => {
    const document = changed({
      groups: {
        bass: { effects: ['tap'] },
        hall: {},
        mix: {},
        rhythm: { effects: ['tape'], level: 20, pan: 1 },
        air: ['tape'],
      },
      parts: {
        keys: { group: ['rhythm'], send: { hal: -12 } },
        drums: { group: 'rythm' },
      },
      sections: { A: { moves: { 'rhythm.tape.drve': [0, 1], 'rhythm.pan': 1, 'air.level': -6 } } },
    })
    expect(await told(document)).toEqual([
      expect.stringMatching(
        /^wrong: groups\.bass\.effects\[0\]: there is no effect "tap"\. Nearest: tape/,
      ),
      'wrong: groups.rhythm.pan: there is no "pan" here, where effects, level and moves can stand',
      'wrong: groups.air: is a list of 1, where a group, as in {"effects": ["tape"]}, is meant, written as an object',
      'wrong: parts.keys.group: is a list of 1, where the name of one group is meant',
      'wrong: parts.keys.send.hal: there is no space "hal". Nearest: hall.',
      'wrong: parts.drums.group: there is no group "rythm". Nearest: rhythm.',
      'wrong: groups.bass: is the name of a part as well, and a move could mean either',
      'wrong: groups.hall: is the name of a space as well, and a move could mean either',
      'wrong: groups.mix: "mix" is the whole, and names no group',
      expect.stringMatching(
        /^wrong: sections\.A\.moves\.rhythm\.tape\.drve: tape has no control "drve"\..* Nearest: drive\.$/,
      ),
      'wrong: sections.A.moves.rhythm.pan: rhythm has nothing that moves called "pan". It has level and tape.…',
      'mended: groups.rhythm.level: a level in dB goes from -40 to 12: 20 was brought to 12',
    ])
  })

  it('cannot be called as a part is, though nothing else is right with that part', async () => {
    const lines = await told(
      changed({ groups: { keys: {} }, parts: { keys: { sound: 'felt-paino', preset: null } } }),
    )
    expect(lines).toEqual([
      expect.stringMatching(/^wrong: parts\.keys\.sound: there is no instrument/),
      'wrong: groups.keys: is the name of a part as well, and a move could mean either',
    ])
  })

  it('does not name its parts: each of them names it', async () => {
    const document = grouped({ parts: ['bass', 'drums'], effects: ['tape'] })
    expect(await told(document)).toEqual([
      'wrong: groups.rhythm.parts: a group does not name its parts: each of them names the group, as in "parts": {"bass": {"group": "rhythm"}}',
    ])
  })

  it('has to be written for a part to be in it', async () => {
    expect(await told(changed({ parts: { drums: { group: 'rhythm' } } }))).toEqual([
      'wrong: parts.drums.group: there is no group "rhythm": groups are written at the top, as in "groups": {"rhythm": {"effects": ["tape"]}}',
    ])
  })

  it('is left out where no part is in it, and the piece goes on', async () => {
    const document = grouped(
      { effects: ['tape'] },
      { groups: { air: { effects: ['tape'] } }, sections: { A: { moves: { 'air.level': -6 } } } },
    )
    expect(await told(document)).toEqual([
      'mended: groups.air: no part is in it, so it is left out. A part is in it with "group": "air"',
    ])
  })
})

describe('a sound with ends', () => {
  const bottle = recording('bottle', { seconds: 2, note: 72 }, { range: [60, 84] })
  const within = (range: unknown): JsonObject => ({
    title: 'A test',
    tempo: 84,
    parts: { a: 'bottle' },
    sections: {
      A: { chords: 'Dm | F', bars: 2, play: { a: { follow: 'arp', range } } } as JsonObject,
    },
  })

  it('follows chords in what is left of the range it is given', async () => {
    const { piece, issues } = await checkPiece(within(['C3', 'C5']), { finder: finderOf(bottle) })
    expect(issues.map(issueLine)).toEqual([
      'sections.A.play.a.range: "bottle" has C4 to C6, so it goes from C4 to C5',
    ])
    const [line] = piece?.form[0].lines.get('a') ?? []
    expect(line).toMatchObject({ options: { low: 60, high: 72 } })
  })

  it('is told where nothing of it is left', async () => {
    expect(await told(within(['C2', 'C3']), bottle)).toEqual([
      'wrong: sections.A.play.a.range: goes from C2 to C3, and "bottle" has C4 to C6',
    ])
  })
})

describe('a loop that is held', () => {
  const C_MINOR = { root: 0, mode: 'minor' } as const
  const loop = (tempo: number, more: Partial<LoopFacts> = {}): PartSound =>
    recording('break', {
      seconds: 480 / tempo,
      loop: { seconds: 480 / tempo, tempo, beats: 8, key: C_MINOR, hits: true, ...more },
    })
  const song = (hold: unknown, more: JsonObject = {}): JsonObject => ({
    title: 'A test',
    tempo: 100,
    parts: { a: 'break' },
    sections: { A: { bars: 2, play: { a: { hold } }, ...more } as JsonObject },
  })

  it('is told what is done to it, and nothing where it fits as it is', async () => {
    expect(await told(song(true), loop(100))).toEqual([])
    expect(await told(song(true), loop(110))).toEqual([
      'mended: sections.A.play.a: "break" is a loop: it holds 8 beats at 110 BPM and is cut at its hits to play at 100',
    ])
  })

  it('is told that its pitch is left where nobody knows its key, and nothing of a beat', async () => {
    const [drums, unknown] = [loop(100, { key: null }), loop(100, { key: undefined })]
    const inMinor = { ...song(true), key: 'D minor' }
    expect(await told(inMinor, unknown)).toEqual([
      'mended: sections.A.play.a: "break" is a loop: it holds 8 beats at 100 BPM and is played as it is; its key is not known for sure, so its pitch is left',
    ])
    // Drums have no key, and a piece that names none has nothing to bring a loop to.
    expect(await told(inMinor, drums)).toEqual([])
    expect(await told(song(true), unknown)).toEqual([])
  })

  it('is refused where it cannot be brought to the piece', async () => {
    expect(await told(song(true), loop(70))).toEqual([
      expect.stringMatching(
        /^wrong: .*\.a: "break" does not fit: .* from 75 to 125 BPM would fit\. \{"cut": "0-8", "speed": 0\.71\} plays it$/,
      ),
    ])
    expect(await told(song(true, { tempo: [100, 110] }), loop(100))).toEqual([
      'wrong: sections.A.play.a: "break" is a loop, which keeps one tempo, and here it goes from 100 to 110',
    ])
  })

  it('keeps its own pitch, whatever note is named', async () => {
    const document = song('A3')
    expect(await told(document, loop(100))).toEqual([
      'mended: sections.A.play.a.hold: "break" is a loop, which follows the key of the piece and no note, so that is left out',
    ])
  })
})

describe('a key no document can use', () => {
  it.each(['__proto__', 'constructor', 'prototype'])('is refused at any depth: %s', async (key) => {
    const deep = JSON.parse(
      `{"parts": {"keys": {"params": {"${key}": {"polluted": true}}}}}`,
    ) as JsonValue
    const { piece, document, issues } = await checkPiece(deep)
    expect(piece).toBeNull()
    expect(document).toBeNull()
    expect(issues.map(issueLine)).toEqual([
      `parts.keys.params.${key}: is a key no document can use`,
    ])
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})

describe('a document that goes thousands of lists or objects deep', () => {
  it('is refused in words, wherever that is', async () => {
    const lists = JSON.parse('['.repeat(20_000) + ']'.repeat(20_000)) as JsonValue
    const objects = JSON.parse('{"a":'.repeat(20_000) + '1' + '}'.repeat(20_000)) as JsonValue
    const why = 'holds more than 100 lists and objects in one another: no piece does'
    for (const [deep, path] of [
      [lists, '[0][0][0][0][0]'],
      [{ ...HARBOUR, title: lists }, 'title[0][0][0][0]'],
      [{ ...HARBOUR, parts: objects }, 'parts.a.a.a.a'],
    ] as const) {
      const { piece, document, issues } = await checkPiece(deep)
      expect({ piece, document }).toEqual({ piece: null, document: null })
      expect(issues.map(issueLine)).toEqual([`${path}: ${why}`])
    }
  })
})

describe('a section like another', () => {
  it('plays the parts of the other over its own chords', async () => {
    const { form } = await read(HARBOUR)
    const [a, , b] = form
    expect(b.lines.get('keys')).toEqual(a.lines.get('keys'))
    expect(b.chords.map(({ chord }) => chord?.symbol)).toEqual(['Gm9', 'Dm9', 'Bbmaj7', 'A7'])
    expect(b.lines.has('drums')).toBe(false)
  })

  it('brings a part back with null in a change, and rests it with null in a whole piece', async () => {
    const back = await read(changed({ sections: { B: { play: { drums: null } } } }))
    expect(back.form[2].lines.has('drums')).toBe(true)

    const whole = structuredClone(HARBOUR)
    ;(whole.sections as Record<string, { play: JsonObject }>).A.play.drums = null
    const { piece, issues, document } = await checkPiece(whole)
    expect(issues.map(issueLine)).toEqual([
      'sections.A.play.drums: null was read as "off"',
      'parts.drums: is played by no section, so it is not heard',
    ])
    expect(piece?.form[0].lines.has('drums')).toBe(false)
    expect(document).toMatchObject({ sections: { A: { play: { drums: 'off' } } } })
  })

  it('is told of what it took over only where that is new', async () => {
    const short = { play: { keys: 'D4:4 | C5:5' } }
    const lines = await told(
      changed({ sections: { A: short, B: { bars: 8, chords: null, play: null } } }),
    )
    expect(lines).toEqual([
      'wrong: sections.A.play.keys, bar 2: holds 5 beats where 4 fit: "C5:5", and a note goes on into the next bar as in C4:4~ | C4:1',
      'mended: sections.A.play.keys: 2 bars repeat to fill 4',
      'mended: sections.B.chords: as A has it, 4 bars of chords repeat to fill 8',
      'mended: sections.B.play.keys: as A has it, 2 bars repeat to fill 8',
      'mended: sections.B.play.drums.steps: as A has it, 4 bars of kick and snare repeat to fill 8',
    ])
  })

  it('cannot go round in a ring, or be like one that is not there', async () => {
    const ring = changed({ sections: { A: { like: 'B' } } })
    expect((await told(ring)).filter((line) => line.includes('ring'))).toHaveLength(1)
    expect(await told(changed({ sections: { B: { like: 'C' } } }))).toContain(
      'wrong: sections.B.like: there is no section "C". Nearest: A.',
    )
  })
})

describe('the whole of it', () => {
  it('refuses a piece with no parts, no sections or an empty form in words', async () => {
    expect(await told({ title: 'Nothing' })).toEqual([
      'wrong: parts: are missing, and a piece has one at least: "keys": {"sound": "felt-piano"}',
      'wrong: sections: are missing, and a piece has one at least: "A": {"bars": 4, "play": {…}}',
      'mended: tempo: is missing, so it is 100 beats per minute',
    ])
    expect(await told(changed({ form: '' }))).toEqual(['wrong: form: names no section'])
    expect(await told('a tune')).toEqual([
      'wrong: is "a tune", where a piece is meant, written as an object',
    ])
  })

  it('refuses a piece that is too long, with how long it is', async () => {
    expect(await told(changed({ form: 'A*100' }))).toEqual([
      'wrong: form: comes to 1143 seconds, and 600 is the longest a piece can be',
    ])
  })

  it('says by how little it is too long, and which sections have nothing to play', async () => {
    const sections = { A: { bars: 150, tempo: 59.97, play: { bass: 'D2:4' } } }
    expect(await told(changed({ sections: null, form: 'A' }))).toContain(
      'wrong: sections: are missing, and a piece has one at least: "A": {"bars": 4, "play": {…}}',
    )
    const document = { ...HARBOUR, sections, form: 'A' }
    const [line] = (await told(document)).filter((each) => each.startsWith('wrong'))
    expect(line).toMatch(/^wrong: form: comes to 600\.3\d* seconds, and 600 is the longest/)
    const empty = { ...HARBOUR, sections: { A: { bars: 1 }, B: HARBOUR_A } }
    expect(await told({ ...empty, form: 'A' })).toContain(
      'wrong: sections: have nothing to play in any that the form names',
    )
    expect(await told({ ...empty, sections: { A: { bars: 1 } }, form: 'A' })).toContain(
      'wrong: sections: have nothing to play in any of them',
    )
  })

  it('says what of it will not be heard', async () => {
    const document = changed({
      parts: {
        keys: { send: null, duck: { by: 'drums', voice: 'clap' } },
        bass: { duck: 'kick' },
      },
      sections: { A: { play: { bass: { follow: 'bass', range: ['C#2', 'D#2'] } } } },
      form: 'B',
    })
    expect(await told(document)).toEqual([
      'mended: sections.A.play.bass.range: nothing is played on Bbmaj7, F6 and C6/9, with no bass note from C#2 to D#2',
      'mended: sections.B.play.bass.range: as A has it, nothing is played on Gm9, Bbmaj7 and A7, with no bass note from C#2 to D#2',
      'mended: form: does not name "A", so that is not heard',
      'mended: parts.keys.duck: clap in "drums" never strikes, so there is nothing to make room for',
      'mended: parts.bass.duck: kick in "drums" never strikes, so there is nothing to make room for',
      'mended: parts.drums: is played by no section that the form names, so it is not heard',
      'mended: spaces.hall: no part is sent to it, so it is not heard. A part is with "send": {"hall": -12}',
    ])
    // Of several that a part makes room for, the one that never strikes.
    expect(await told(changed({ parts: { keys: { duck: ['bass', 'clap'] } } }))).toEqual([
      'mended: parts.keys.duck: clap in "drums" never strikes, so there is nothing to make room for',
    ])
    const silent = changed({
      sections: {
        A: { play: { bass: { follow: 'bass', range: ['C#2', 'D2'] } }, chords: 'F | Bb | F | C' },
      },
      form: 'A',
    })
    expect(await told(silent)).toContain(
      'mended: parts.bass: comes to no note at all in what it plays, so it is not heard',
    )
  })

  it('says once of each thing in it that it is there for nothing', async () => {
    const answer: JsonValue = [{ motif: 'answer', up: 2 }, { hold: 'D4' }]
    const document = changed({
      parts: { voices: { sound: 'choir', send: { room: -6 } } },
      spaces: { room: 'plate-reverb', attic: 'hall-reverb' },
      groups: { air: { effects: ['tape'] } },
      motifs: { call: 'D4:1 F4:1', answer: 'A4:2', end: 'D4:4', idle: 'C4:4', 'late one': 'E4:4' },
      sections: {
        A: { play: { keys: { motif: 'call', at: 0 } } },
        B: { play: { keys: answer } },
        C: { like: 'A', play: { keys: { motif: 'end', at: 0 } } },
        D: { like: 'C' },
      },
      form: 'A A B A',
    })
    expect(await told(document)).toEqual([
      'mended: form: does not name "C" and "D", so that is not heard',
      'mended: motifs.idle: no part plays it, so it is not heard. A part does with {"motif": "idle"}',
      'mended: motifs.late one: no part plays it, so it is not heard. A part does with {"motif": "late one"}',
      'mended: parts.voices: is played by no section, so it is not heard',
      'mended: groups.air: no part is in it, so it is left out. A part is in it with "group": "air"',
      'mended: spaces.room: no part that is heard is sent to it, so it is not heard',
      'mended: spaces.attic: no part is sent to it, so it is not heard. A part is with "send": {"attic": -12}',
    ])
  })

  it('says nothing of a motif that nothing plays where a slip may be why', async () => {
    const document = changed({
      motifs: { call: 'D4:1 F4:1' },
      sections: { A: { play: { keys: { motif: 'cal' } } } },
    })
    expect(await told(document)).toEqual([
      'wrong: sections.A.play.keys.motif: there is no motif "cal". Nearest: call.',
    ])
  })

  it('names what is not there as it is written, with a space at an end of it', async () => {
    const A = { play: { 'keys ': 'D4:4', keys: { motif: 'call ' } }, pedal: { ' keys': 'bars' } }
    const B = { bars: 4, like: 'A ' }
    expect(await told(changed({ motifs: { call: 'D4:1' }, sections: { A, B } }))).toEqual([
      'wrong: sections.B.like: there is no section "A ". Nearest: A.',
      'wrong: sections.A.play.keys.motif: there is no motif "call ". Nearest: call.',
      'wrong: sections.A.play.keys : there is no part "keys ". Nearest: keys.',
      'wrong: sections.A.pedal. keys: there is no part " keys". Nearest: keys.',
    ])
  })

  it('refuses one whose parts together sound for longer than can be held', async () => {
    const names = Array.from({ length: 12 }, (_, index) => `pad ${index}`)
    const document: JsonObject = {
      title: 'A wall',
      tempo: 60,
      parts: Object.fromEntries(names.map((name) => [name, 'drone'])),
      sections: {
        A: { bars: 135, play: Object.fromEntries(names.map((name) => [name, { hold: 'D3' }])) },
      },
    }
    expect(await told(document)).toEqual([
      'wrong: parts: sound for 110 minutes when the time of each is added up, and 90 is the most there can be: fewer parts, or parts that rest',
    ])
  })

  it('takes one that goes round in less than half a second', async () => {
    const document: JsonObject = {
      ...{ title: 'A tick', tempo: 100, loop: true, parts: { bell: 'mallets' } },
      sections: { A: { bars: 1, meter: '1/8', play: { bell: { notes: [[0, 0.5, 'C5']] } } } },
    }
    expect(await told(document)).toEqual([])
  })

  it('keeps a space that is written short as one a change can be made to', async () => {
    const { document } = await checkPiece(changed({ spaces: { hall: 'plate-reverb' } }))
    expect(document).toMatchObject({ spaces: { hall: { device: 'plate-reverb' } } })
  })

  it('lets a room or an echo give back nothing else, but where the document says how much', async () => {
    const mixesOf = async (space: JsonValue) => {
      const { spaces } = await read(
        changed({ spaces: { hall: null, room: space }, parts: { keys: { send: 'room' } } }),
      )
      return spaces[0].devices.map(({ deviceId, params }) => [deviceId, params?.mix])
    }
    const hall = (params?: JsonObject): JsonObject => ({
      ...{ device: 'hall-reverb', ...(params && { params }) },
    })
    const echo = (params?: JsonObject): JsonObject => ({
      ...{ device: 'tape-echo', ...(params && { params }) },
    })
    expect(await mixesOf('hall-reverb')).toEqual([['hall-reverb', 1]])
    expect(await mixesOf(echo())).toEqual([['tape-echo', 1]])
    // The last of them, and what is written of the space itself holds for all of it.
    expect(await mixesOf({ ...echo(), effects: [hall()] })).toEqual([
      ['tape-echo', undefined],
      ['hall-reverb', 1],
    ])
    expect(await mixesOf({ ...echo({ mix: 0.5 }), effects: [hall()] })).toEqual([
      ['tape-echo', 0.5],
      ['hall-reverb', undefined],
    ])
    // However it is spelled, and on whichever of them it stands.
    expect(await mixesOf(hall({ Mix: 0.3 }))).toEqual([['hall-reverb', 0.3]])
    expect(await mixesOf({ ...echo(), effects: [hall({ mix: 0.3 })] })).toEqual([
      ['tape-echo', 1],
      ['hall-reverb', 0.3],
    ])
    expect(await mixesOf({ ...hall(), effects: [echo({ mix: 0.3 })] })).toEqual([
      ['hall-reverb', 1],
      ['tape-echo', 0.3],
    ])
    expect(await mixesOf({ device: 'chorus', effects: [hall({ mix: 0.3 })] })).toEqual([
      ['chorus', undefined],
      ['hall-reverb', 0.3],
    ])
  })

  it('tells a section with a count for a name from a section that is played so often', async () => {
    const formOf = async (form: JsonValue, ...names: readonly string[]) => {
      const sections = Object.fromEntries(names.map((name) => [name, HARBOUR_A]))
      const { piece, issues } = await checkPiece({ ...HARBOUR, sections, form })
      const said = issues.map(issueLine)
      return said.length > 0 ? said : piece?.form.map(({ name }) => name).join(' ')
    }
    expect(await formOf('A X2 A', 'A', 'X2')).toBe('A X2 A')
    expect(await formOf('X2 A x2', 'A', 'X2')).toBe('X2 A A')
    expect(await formOf('A x2 B', 'A', 'B')).toBe('A A B')
    expect(await formOf('A X2 B', 'A', 'B')).toBe('A A B')
    expect(await formOf('AX2 B', 'A', 'B')).toBe('A A B')
    expect(await formOf('A X20 X2', 'A', 'X2')).toBe(`${'A '.repeat(20)}X2`)
    expect(await formOf('A x 2', 'A', 'x')).toEqual([
      'form: does not name "x", so that is not heard',
    ])
  })

  it('reads a form in the ways one is written', async () => {
    const form = async (written: JsonValue): Promise<string> =>
      (await read(changed({ form: written }))).form.map(({ name }) => name).join('')
    expect(await form('A*2 B A')).toBe('AABA')
    expect(await form('A x2, B - A')).toBe('AABA')
    expect(await form(['A*2', 'B', 'A'])).toBe('AABA')
    expect(await form('AABA')).toBe('AABA')
    expect(await told(changed({ form: 'AABA' }))).toEqual([
      'mended: form: "AABA" was read as A A B A',
    ])
  })
})
