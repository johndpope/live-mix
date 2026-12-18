import { describe, expect, test } from 'vitest'

import { readKey } from '../../music'
import { sheetText } from '../text'
import { type SheetNote, type SheetPart, type SheetReading, type SheetStroke } from '../types'
import { note, part, section, sheet } from './support'

const read = (beat: number, beats: number, pitch: number, more: Partial<SheetNote> = {}) =>
  note(beat, beats, pitch, { from: { is: 'read', place: beat }, ...more })
const made = (beat: number, beats: number, pitch: number) =>
  note(beat, beats, pitch, { from: { is: 'made', key: pitch, beat } })
const stroke = (beat: number, drum: string): SheetStroke => ({
  ...{ beat, beats: 0.25, atSec: beat / 2, durSec: 0.1, drum, key: 36, strength: 0.72, sure: 1 },
  from: { is: 'written', key: 36, beat },
})
const reading = (more: Partial<SheetReading> = {}): SheetReading => ({
  ...{ kind: 'line', sure: 0.72, key: null, cents: 0, moved: [0], back: false },
  ...more,
})
const named = (name: string, sound: string, more: Partial<SheetPart>): SheetPart =>
  part({ name, sound: { id: name, name: sound }, ...more })

const keys = named('keys', 'Piano', { notes: [note(0, 4, 60), note(4, 4, 64)] })
const voice = named('voice', 'Low voice', {
  ...{ sure: 0.72, reading: reading({ moved: [5], cents: 14 }) },
  notes: [read(0, 4, 57.14), read(4, 4, 60.14)],
})

/** The line on a part, by its name. */
const lineOf = (its: SheetPart): string | undefined =>
  sheetText(sheet({ parts: [its] }))
    .split('\n')
    .find((line) => line.startsWith(`${its.name} (`))

describe('a sheet in words', () => {
  test('says how long it is and lays its parts under each other', () => {
    const chords = [
      { beat: 0, beats: 4, symbol: 'Am' },
      { beat: 4, beats: 4, symbol: 'C' },
    ]
    const whole = sheet({
      sections: [section({ key: readKey('A minor'), chords })],
      parts: [keys, voice],
    })
    expect(sheetText(whole)).toBe(
      [
        '"Two bars" is 0:04 long: 2 bars at 120 BPM in A minor.',
        '',
        'keys (Piano): written, 2 notes, C4 to E4.',
        'voice (Low voice): read in its recording, 72 percent sure. One note at a time: 2 notes, A3 to C4. It is moved by +5 semitones. Its notes are 14 cents high.',
        '',
        'A, bars 1 to 2',
        'chords as written: Am | C',
        'keys: C4:4 | E4:4',
        'voice: A3:4 | C4:4',
      ].join('\n'),
    )
  })

  test('says that a row comes again, that something is not sure and that a note is off, where that is so', () => {
    expect(sheetText(sheet({ parts: [keys] }))).not.toMatch(/comes again|sound together/)
    const again = named('keys', 'Piano', { notes: [note(0, 4, 60), note(4, 4, 60)] })
    expect(sheetText(sheet({ parts: [again] }))).toContain(
      'A row that is shorter than its section comes again.',
    )
    const odd = named('voice', 'Low voice', {
      reading: reading(),
      notes: [read(0, 4, 57, { sure: 0.3 }), read(4, 2, 60), read(6, 2, 62.4)],
    })
    const text = sheetText(sheet({ parts: [odd] }))
    expect(text).toContain('voice: A3?:4 | C4:2 D4+40:2')
    expect(text).toContain('A ? is behind what is less than 60 percent sure.')
    expect(text).toContain('A number behind a note is how many cents it is off.')
  })

  test('says which row begins with a note of the section before, which is not struck there', () => {
    const sections = [section(), section({ name: 'B', bar: 3, beat: 8 })]
    // C4 is struck a bar before B and goes on in it, under an E4 that is struck there.
    const pad = named('pad', 'Choir', { notes: [note(4, 8, 60), note(8, 4, 64), note(12, 4, 65)] })
    const text = sheetText(sheet({ beats: 16, seconds: 8, sections, parts: [pad] }))
    expect(text.split('\n\n').slice(2)).toEqual([
      'Rows of one part sound together. A row with (goes on) begins with a note that was struck in the section before and still sounds.',
      ['A, bars 1 to 2', 'pad: r:4 | C4:4'].join('\n'),
      ['B, bars 3 to 4', 'pad: E4:4 | F4:4', 'pad (goes on): C4:4 | r:4'].join('\n'),
    ])
  })

  test('tells a section that comes again by the bars it was in before, with what is new in it', () => {
    const sections = [
      section(),
      section({ name: 'B', bar: 3, beat: 8 }),
      section({ bar: 5, beat: 16 }),
      section({ bar: 7, beat: 24 }),
    ]
    const twice = [0, 16, 24].flatMap((from) => [note(from, 4, 60), note(from + 4, 4, 64)])
    const other = [note(0, 8, 48), note(16, 8, 48)]
    const text = sheetText(
      sheet({
        ...{ beats: 32, seconds: 16, sections },
        parts: [named('keys', 'Piano', { notes: twice }), named('bass', 'Bass', { notes: other })],
      }),
    )
    expect(text.split('\n\n').slice(2)).toEqual([
      ['A, bars 1 to 2', 'keys: C4:4 | E4:4', 'bass: C3:8'].join('\n'),
      ['B, bars 3 to 4', 'Nothing is played.'].join('\n'),
      'A, bars 5 to 6: as in bars 1 to 2.',
      ['A, bars 7 to 8: as in bars 1 to 2, but', 'bass: rests'].join('\n'),
    ])
  })

  test('says how its bars are counted where they are not four quarters, and of each section where they differ', () => {
    const inSixths = { beats: 6, beatsPerBar: 3, countedIn: 8 }
    const alike = [section(inSixths), section({ ...inSixths, name: 'B', bar: 3, beat: 6 })]
    const text = sheetText(sheet({ beats: 12, sections: alike, parts: [keys] }))
    expect(text).toContain('4 bars of 6/8 at 120 BPM')
    expect(text).toContain('B, bars 3 to 4\n')
    const mixed = [section(), section({ ...inSixths, name: 'B', bar: 3, beat: 8 })]
    const other = sheetText(sheet({ beats: 14, sections: mixed, parts: [keys] }))
    expect(other).toContain('4 bars at 120 BPM')
    expect(other).toContain('A, bars 1 to 2, in 4/4\n')
    expect(other).toContain('B, bars 3 to 4, in 6/8\n')
  })

  test('says the tempo and the key of a section where they are not those of the piece', () => {
    const sections = [
      section({ key: readKey('A minor') }),
      section({ name: 'B', bar: 3, beat: 8, tempo: [120, 90], key: readKey('C minor') }),
    ]
    const text = sheetText(sheet({ beats: 16, sections, parts: [keys] }))
    expect(text).toContain('B, bars 3 to 4, from 120 to 90 BPM, in C minor')
    expect(text).toContain('A, bars 1 to 2, in A minor')
    expect(text).toContain('4 bars at 120 to 90 BPM')
  })
})

describe('a part alone', () => {
  const sections = [
    section(),
    section({ name: 'B', bar: 3, beat: 8 }),
    section({ bar: 5, beat: 16 }),
  ]
  const last = named('keys', 'Piano', { notes: [note(16, 8, 60)] })

  test('is told where it plays, and where it rests', () => {
    const whole = sheet({ beats: 24, sections, parts: [last] })
    expect(sheetText(whole, { part: 'keys' }).split('\n\n').slice(1)).toEqual([
      'keys (Piano): written, 1 note, C4. It rests in bars 1 to 4.',
      ['A, bars 5 to 6', 'keys: C4:8'].join('\n'),
    ])
  })

  test('is not said to rest where it plays what cannot be told', () => {
    const rain = named('rain', 'Rain', { reading: reading({ kind: 'nothing', sure: 0.9 }) })
    const whole = sheet({ beats: 24, sections, parts: [last, rain] })
    expect(sheetText(whole, { part: 'rain' }).split('\n\n').slice(1)).toEqual([
      'rain (Rain): read in its recording. No notes, chords or strokes can be told of what it plays.',
    ])
    // Nor is it said of a bar that nothing is played in it.
    expect(sheetText(whole)).not.toContain('Nothing is played')
    expect(sheetText(whole)).toContain(
      'B, bars 3 to 4\nNo notes, chords or strokes can be told here.',
    )
    expect(sheetText({ ...whole, parts: [last] })).toContain('B, bars 3 to 4\nNothing is played.')
  })

  test('is told where it plays before the first bar and nowhere else', () => {
    const upbeat = named('fill', 'Piano', { notes: [note(-1, 0.5, 72), note(-0.5, 0.5, 74)] })
    const whole = sheet({ ...{ pickup: 1, beats: 24, sections }, parts: [last, upbeat] })
    const row = 'A, bars 1 to 2\nfill: C5:0.5 D5:0.5 | r:4'
    expect(sheetText(whole)).toContain(row)
    expect(sheetText(whole, { part: 'fill' })).toContain(row)
    expect(sheetText(whole, { part: 'fill' })).toContain('It rests in bars 3 to 6.')
    // The section A has it in its first bars, and the piano in its last.
    expect(sheetText(whole, { section: 'A' })).not.toContain('Without a row')
  })

  test('that is one drum has its name and no other', () => {
    const kick = named('low', 'A kick', { strokes: [stroke(0, 'kick'), stroke(4, 'kick')] })
    expect(sheetText(sheet({ parts: [kick] }))).toContain('\nlow: x... .... .... ....')
    const both = named('low', 'A kit', { strokes: [stroke(0, 'kick'), stroke(4, 'snare')] })
    expect(sheetText(sheet({ parts: [both] }))).toContain('\nlow kick: x... .... .... .... |')
  })
})

describe('a section alone', () => {
  const sections = [section(), section({ name: 'B', bar: 3, beat: 8 })]
  const whole = sheet({
    ...{ beats: 16, seconds: 8, sections },
    parts: [
      named('keys', 'Piano', { notes: [note(0, 8, 60), note(8, 8, 64)] }),
      named('bass', 'Bass', { notes: [note(0, 8, 36)] }),
      named('rain', 'Rain', { reading: reading({ kind: 'nothing' }) }),
    ],
  })

  test('is told with the parts that have a row in it, and with the names of the others', () => {
    expect(sheetText(whole, { section: 'B' }).split('\n\n').slice(1)).toEqual([
      ['keys (Piano): written, 2 notes, C4 to E4.', 'Without a row here: bass and rain.'].join(
        '\n',
      ),
      ['B, bars 3 to 4', 'keys: E4:8'].join('\n'),
    ])
    expect(sheetText(whole, { section: 'A' })).toContain(
      '\nbass (Bass): written, 1 note, C2.\nWithout a row here: rain.\n',
    )
    expect(sheetText(whole)).not.toContain('Without a row')
    expect(sheetText(whole, { part: 'keys', section: 'A' })).not.toContain('Without a row')
  })
})

describe('a part in words', () => {
  test('is made of the chords where it follows them', () => {
    const bass = named('bass', 'String bass', { notes: [made(0, 4, 38), made(4, 4, 36)] })
    expect(lineOf(bass)).toBe('bass (String bass): made of the chords, 2 notes, C2 to D2.')
  })

  test('is made by its instrument where that makes notes of its own', () => {
    const notes = [made(0, 4, 60), made(0.5, 4, 64)]
    expect(lineOf(named('a', 'Harp', { notes, makesNotes: true }))).toBe(
      'a (Harp): its instrument makes notes of its own out of what is written, 2 notes, C4 to E4.',
    )
  })

  test('is its drums on a kit', () => {
    const strokes = [stroke(0, 'kick'), stroke(2, 'kick'), stroke(1, 'snare')]
    expect(lineOf(named('kit', 'Dusty kit', { strokes }))).toBe(
      'kit (Dusty kit): written, 3 strokes: 2 of kick and 1 of snare.',
    )
  })

  test('says what its keys sound that is not their note, and once that the others sound theirs', () => {
    const own = { semitones: 0, strength: 1, sure: 1, late: 0, lost: 0 }
    const [low, itself] = [{ ...own, semitones: -12 }, own].map((tone, i) =>
      named(`part ${i}`, 'Organ', {
        ...{ notes: [note(0, 8, 48)], struck: [{ key: 60, tones: [tone], strokes: 1 }] },
      }),
    )
    const others = 'Keys of which nothing is said sound their own note alone, struck once.'
    expect(lineOf(low)).toContain('Its key C4 sounds C3, 12 semitones under its own.')
    expect(lineOf(itself)).not.toContain('Its key')
    expect(sheetText(sheet({ parts: [low, itself] }))).toContain(others)
    expect(sheetText(sheet({ parts: [low] }))).not.toContain(others)
  })

  test('of chords is told by their names, and note by note where it is asked for alone', () => {
    const chord = { ...{ symbol: 'C', root: 0, bass: 0, tones: [0, 4, 7], cents: 0, strength: 1 } }
    const pad = named('pad', 'Choir', {
      reading: reading({ kind: 'chords', sure: 0.9 }),
      chords: [{ ...chord, ...{ beat: 0, beats: 8, atSec: 0, durSec: 4, sure: 1, place: 0 } }],
      notes: [read(0, 8, 48), read(0, 8, 64)],
    })
    const whole = sheet({ parts: [pad, keys] })
    expect(lineOf(pad)).toBe(
      'pad (Choir): read in its recording, 90 percent sure. Several notes at once: 1 chord, 2 notes, C3 to E4.',
    )
    expect(sheetText(whole)).toContain('pad chords: C | %')
    expect(sheetText(whole)).not.toContain('pad: [C3 E4]:8')
    const leftOut =
      'A part with a row of chords has its notes left out here, also where it says N.C. Ask for that part alone to have them.'
    expect(sheetText(whole)).toContain(leftOut)
    const alone = sheetText(whole, { part: 'pad' })
    expect(alone).toContain('pad: [C3 E4]:8')
    expect(alone).not.toContain('keys')
    expect(alone).not.toContain(leftOut)
    expect(sheetText(sheet({ parts: [{ ...pad, notes: [] }] }))).not.toContain(leftOut)
  })

  test('says what plays nothing that can be told, and what goes backwards', () => {
    expect(lineOf(named('air', 'Wind', { reading: reading({ kind: 'nothing', sure: 0.9 }) }))).toBe(
      'air (Wind): read in its recording. No notes, chords or strokes can be told of what it plays.',
    )
    const back = { ...voice, reading: reading({ back: true, moved: [0, -2.5] }) }
    expect(lineOf(back)).toContain(
      'It is moved by 0 and -2.5 semitones. Some of it goes backwards.',
    )
  })

  test('says what a drum rings on, and has no row for it', () => {
    const strokes = [stroke(0, 'block'), stroke(4, 'block')]
    const wood = named('wood', 'Small block', {
      ...{ reading: reading(), strokes },
      notes: [read(0, 0.2, 75.04), read(4, 0.2, 75.04)],
    })
    expect(lineOf(wood)).toBe(
      'wood (Small block): written, 2 strokes: 2 of block. It rings on D#5.',
    )
    const rows = sheetText(sheet({ parts: [wood] })).split('\n')
    expect(rows.filter((row) => row.startsWith('wood') && !row.includes('('))).toEqual([
      'wood: x... .... .... ....',
    ])
    const low = [43, 47, 50].map((pitch) => read(0, 2, pitch - 0.3))
    const flat = reading({ cents: -30 })
    expect(lineOf({ ...wood, reading: flat, notes: [...low, ...low] })).toContain(
      'It rings on G2, B2 and D3. Its notes are 30 cents low.',
    )
    const many = [36, 38, 40, 41, 43].map((pitch) => read(0, 1, pitch))
    expect(lineOf({ ...wood, notes: many })).toContain('It rings on 5 notes, C2 to G2.')
  })

  test('says that a sound is struck as one note and plays several', () => {
    const lick = named('lick', 'A pluck', {
      reading: reading({ aStroke: 5 }),
      notes: [60, 62, 64, 65, 67].map((pitch, i) => read(i / 4, 0.25, pitch)),
    })
    expect(lineOf(lick)).toContain('It is struck as one note, and each stroke plays 5 notes.')
    const stab = named('stab', 'A piano', {
      ...{ reading: reading({ kind: 'chords', aStroke: 2 }), notes: [read(0, 1, 48)] },
    })
    expect(lineOf(stab)).toContain('It is struck as one note, and each stroke plays 2 chords.')
  })

  test('that is struck is told as what is written for it', () => {
    const pluck = named('pluck', 'A pluck', {
      ...{ reading: reading({ moved: [0, 4] }), notes: [note(0, 4, 60), note(4, 4, 64)] },
      struck: [
        { key: 60, tones: [{ semitones: 0, strength: 1, sure: 1, late: 0, lost: 0 }], strokes: 1 },
      ],
    })
    expect(lineOf(pluck)).toBe('pluck (A pluck): written, 2 notes, C4 to E4.')
  })
})

describe('a long sheet', () => {
  const many = sheet({
    sections: ['A', 'B', 'C', 'D'].map((name, i) => section({ name, bar: 2 * i + 1, beat: 8 * i })),
    parts: ['one', 'two', 'three'].map((name, i) =>
      named(name, 'Piano', {
        notes: Array.from({ length: 128 }, (_, n) => note(n / 4, 0.25, 40 + ((n * (i + 5)) % 37))),
      }),
    ),
  })

  test('is as long as it may be, and says what is left out', () => {
    const text = sheetText(many, { most: 2000 })
    expect(text.length).toBeLessThanOrEqual(2000)
    expect(text.length).toBeGreaterThan(1400)
    expect(text).toMatch(/\nThere is no room here for (.*B.*)C and D\. Ask for one section/)
    expect(sheetText(many, { most: 100_000 })).not.toContain('no room')
  })

  test('is told whole where it just fits', () => {
    // The last rows of it are short, and there is no need for the sentence on what is left out.
    const [one, ...others] = many.parts
    const held = others.map((part) => ({ ...part, notes: [note(24, 8, 60)] }))
    const ends = { ...many, parts: [{ ...one, notes: one.notes.slice(0, 96) }, ...held] }
    const whole = sheetText(ends, { most: 100_000 })
    expect(whole).toMatch(/\nD, bars 7 to 8\ntwo: C4:8\nthree: C4:8$/)
    expect(sheetText(ends, { most: whole.length })).toBe(whole)
    expect(sheetText(ends, { most: whole.length - 1 })).toMatch(/no room here for C and D\. Ask/)
  })

  test('has a section that is as one before it where the next is left out', () => {
    const fast = Array.from({ length: 32 }, (_, n) => note(16 + n / 4, 0.25, 48 + (n % 7)))
    const its = sheet({
      sections: ['A', 'A', 'B'].map((name, i) => section({ name, bar: 2 * i + 1, beat: 8 * i })),
      parts: [part({ notes: [note(0, 8, 60), note(8, 8, 60), ...fast] })],
    })
    const { length } = sheetText(its)
    expect(sheetText(its, { most: length - 1 })).toMatch(
      /\nA, bars 3 to 4: as in bars 1 to 2\.\n\nThere is no room here for B\./,
    )
  })

  test('says what is left out where its parts take all of the room', () => {
    const text = sheetText(many, { most: 240 })
    expect(text.length).toBeLessThanOrEqual(240)
    expect(text).toMatch(/\n\nThere is no room here for A, B, C and D\. Ask for .* by its name\.$/)
  })

  test('says what to ask for, which is not what was asked for', () => {
    const next = (asked: { part?: string; section?: string }): string | undefined =>
      /There is no room here for [^.]+\.(.*)$/.exec(sheetText(many, { ...asked, most: 300 }))?.[1]
    expect(next({})).toBe(' Ask for one section or for one part by its name.')
    expect(next({ section: 'C' })).toBe(' Ask for one part of it by its name.')
    expect(next({ part: 'two' })).toBe(' Ask for one section of it by its name.')
    expect(next({ part: 'two', section: 'C' })).toBe('')
  })

  test('is told of one section or one part alone', () => {
    const one = sheetText(many, { section: 'C' })
    expect(one).toContain('C, bars 5 to 6')
    expect(one).not.toContain('A, bars')
    const part = sheetText(many, { part: 'two', section: 'D' })
    expect(part).toContain('D, bars 7 to 8')
    expect(part).not.toMatch(/^(one|three)/m)
  })
})
