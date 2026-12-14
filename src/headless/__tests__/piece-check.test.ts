import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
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
    expect(piece?.mix).toMatchObject({ loudness: -16, peak: -1, effects: [] })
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

  it('follows chords where there are none', async () => {
    expect(await told(changed({ sections: { A: { chords: null } } }))).toEqual([
      'wrong: sections.A.play.bass: follows the chords, and the section has none: "chords": "Dm9 | G7"',
    ])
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
      'wrong: sections.A.moves.key.level: "key" is no part and no space, and a move is named by one and what moves, as in "keys.level". Nearest: keys.',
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
    const document = applyChange(playing({ motif: 'call', hold: 0.25 }), {
      motifs: { call: 'D2:1 A2:1' },
    })
    expect(await told(document)).toEqual([])
    const [line] = (await read(document)).form[0].lines.get('bass') ?? []
    expect(line).toMatchObject({ notes: [{ beats: 0.25 }, { beats: 0.25 }] })
  })

  it('is no note that is held beside others', async () => {
    expect(await told(playing({ notes: 'D2:4', hold: 'D2' }))).toEqual([
      'wrong: sections.A.play.bass: says "notes" and "hold" at once, and each is a thing of its own: what sounds together is a list of them',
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
  const loop = (tempo: number): PartSound =>
    recording('break', {
      seconds: 480 / tempo,
      loop: { seconds: 480 / tempo, tempo, beats: 8, key: { root: 0, mode: 'minor' }, hits: true },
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

  it('is refused where it cannot be brought to the piece', async () => {
    expect(await told(song(true), loop(70))).toEqual([
      expect.stringMatching(
        /^wrong: sections\.A\.play\.a: "break" does not fit: .* from 75 to 125 BPM would fit$/,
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
      'mended: form: does not name "A", so that is not heard',
      'mended: parts.keys.duck: clap in "drums" never strikes, so there is nothing to make room for',
      'mended: parts.bass.duck: kick in "drums" never strikes, so there is nothing to make room for',
      'mended: parts.drums: is played by no section, so it is not heard',
      'mended: spaces.hall: no part is sent to it, so it is not heard. A part is with "send": {"hall": -12}',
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

  it('keeps a space that is written short as one a change can be made to', async () => {
    const { document } = await checkPiece(changed({ spaces: { hall: 'plate-reverb' } }))
    expect(document).toMatchObject({ spaces: { hall: { device: 'plate-reverb' } } })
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
