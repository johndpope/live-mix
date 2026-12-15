import { describe, expect, it } from 'vitest'
import {
  CHORD_COLOURS,
  chordName,
  chordTakes,
  chordTones,
  FACTORY_MODES,
  type FactoryMode,
  keyChord,
} from '../../dsp/factory/key'
import { stops } from '../issues'
import { barsOfChords, nearestChords, readChord, readChords } from '../music/chords'
import { type BarShape, type Reading, type TimedChord } from '../music/types'

/** Semitones above C, worked out by hand: 3 and 4 are the thirds, 7 the fifth, 14 the ninth. */
const TONES: Record<string, number[]> = {
  C: [0, 4, 7],
  Cmaj: [0, 4, 7],
  CM: [0, 4, 7],
  Cm: [0, 3, 7],
  Cmin: [0, 3, 7],
  Cmi: [0, 3, 7],
  'C-': [0, 3, 7],
  Cdim: [0, 3, 6],
  'C°': [0, 3, 6],
  Co: [0, 3, 6],
  Caug: [0, 4, 8],
  'C+': [0, 4, 8],
  C5: [0, 7],
  Csus2: [0, 2, 7],
  Csus4: [0, 5, 7],
  Csus: [0, 5, 7],
  C6: [0, 4, 7, 9],
  Cm6: [0, 3, 7, 9],
  'C6/9': [0, 4, 7, 9, 14],
  C69: [0, 4, 7, 9, 14],
  'Cm6/9': [0, 3, 7, 9, 14],
  C7: [0, 4, 7, 10],
  Cdom: [0, 4, 7, 10],
  Cdom7: [0, 4, 7, 10],
  Cdom9: [0, 4, 7, 10, 14],
  Cmaj7: [0, 4, 7, 11],
  CM7: [0, 4, 7, 11],
  Cma7: [0, 4, 7, 11],
  CΔ: [0, 4, 7, 11],
  CΔ7: [0, 4, 7, 11],
  'C△7': [0, 4, 7, 11],
  Cm7: [0, 3, 7, 10],
  'C-7': [0, 3, 7, 10],
  CmMaj7: [0, 3, 7, 11],
  'Cm(maj7)': [0, 3, 7, 11],
  CmM7: [0, 3, 7, 11],
  Cm7b5: [0, 3, 6, 10],
  Cø: [0, 3, 6, 10],
  Cø7: [0, 3, 6, 10],
  Cdim7: [0, 3, 6, 9],
  'C°7': [0, 3, 6, 9],
  Caug7: [0, 4, 8, 10],
  'C+7': [0, 4, 8, 10],
  'C7#5': [0, 4, 8, 10],
  'C+5': [0, 4, 8],
  'C7♯5': [0, 4, 8, 10],
  C7b5: [0, 4, 6, 10],
  C7sus4: [0, 5, 7, 10],
  C7sus: [0, 5, 7, 10],
  C9: [0, 4, 7, 10, 14],
  Cmaj9: [0, 4, 7, 11, 14],
  CΔ9: [0, 4, 7, 11, 14],
  Cm9: [0, 3, 7, 10, 14],
  C9sus4: [0, 5, 7, 10, 14],
  Cadd9: [0, 4, 7, 14],
  Cadd2: [0, 4, 7, 14],
  Cmadd9: [0, 3, 7, 14],
  Cadd11: [0, 4, 7, 17],
  // The third would be a semitone and an octave under the eleventh, so it stays out.
  C11: [0, 7, 10, 14, 17],
  Cm11: [0, 3, 7, 10, 14, 17],
  'Cmaj7#11': [0, 4, 7, 11, 18],
  'C9#11': [0, 4, 7, 10, 14, 18],
  // A thirteenth is played without its eleventh.
  C13: [0, 4, 7, 10, 14, 21],
  Cm13: [0, 3, 7, 10, 14, 21],
  Cmaj13: [0, 4, 7, 11, 14, 21],
  C7b9: [0, 4, 7, 10, 13],
  'C7#9': [0, 4, 7, 10, 15],
  'C7b9#9': [0, 4, 7, 10, 13, 15],
  'C7#11': [0, 4, 7, 10, 18],
  C7b13: [0, 4, 7, 10, 20],
  'C7(b9,#11)': [0, 4, 7, 10, 13, 18],
  'C7(♯11 ♭9)': [0, 4, 7, 10, 13, 18],
  'C7b13#9': [0, 4, 7, 10, 15, 20],
  C7b5b9: [0, 4, 6, 10, 13],
  'C7#5#9': [0, 4, 8, 10, 15],
  C13b9: [0, 4, 7, 10, 13, 21],
  Cm9b5: [0, 3, 6, 10, 14],
  'Cmaj7#5': [0, 4, 8, 11],
  C7sus4b9: [0, 5, 7, 10, 13],
  C7alt: [0, 4, 8, 10, 15],
  Calt: [0, 4, 8, 10, 15],
  Cno3: [0, 7],
  C7no5: [0, 4, 10],
  'C9(omit5)': [0, 4, 10, 14],
  'Cmaj9(no3)': [0, 7, 11, 14],
  'Cm7(11)': [0, 3, 7, 10, 17],
}

const FOUR: BarShape = { beatsPerBar: 4, bars: 4 }

/** A progression as `[symbol or null, beat, beats]`. */
const laid = (reading: Reading<TimedChord[]>): [string | null, number, number][] =>
  reading.value.map(({ chord, beat, beats }) => [chord?.symbol ?? null, beat, beats])

describe('a chord symbol', () => {
  it('gives the tones it stands for', () => {
    expect(Object.keys(TONES).length).toBeGreaterThan(40)
    for (const [symbol, tones] of Object.entries(TONES)) {
      expect(readChord(symbol), symbol).toEqual({ symbol, root: 0, tones, bass: 0 })
    }
  })

  it('gives the right pitch classes and bass on any root', () => {
    const classes = (symbol: string): number[] | undefined => {
      const chord = readChord(symbol)
      return chord?.tones.map((tone) => (chord.root + tone) % 12)
    }
    // Spelled out: D F A C E, F# A C E and so on.
    expect(classes('Dm9')).toEqual([2, 5, 9, 0, 4])
    expect(classes('F#m7b5')).toEqual([6, 9, 0, 4])
    expect(classes('Bb13')).toEqual([10, 2, 5, 8, 0, 7])
    expect(classes('C6/9')).toEqual([0, 4, 7, 9, 2])
    expect(classes('Gsus4')).toEqual([7, 0, 2])
    expect(classes('E7#9')).toEqual([4, 8, 11, 2, 7])
    expect(classes('A/C#')).toEqual([9, 1, 4])
    expect(classes('E♭maj7')).toEqual([3, 7, 10, 2])
    expect(classes('Bb5')).toEqual([10, 5])
    expect(classes('Cb')).toEqual([11, 3, 6])
  })

  it('takes a bass after a slash, and never the 9 of 6/9', () => {
    const bass = { 'A/C#': 1, 'Dm9/C': 0, 'F/G': 7, 'C6/9': 0, 'C6/9/E': 4, Dm9: 2, 'G7/B♭': 10 }
    for (const [symbol, note] of Object.entries(bass)) {
      expect(readChord(symbol)?.bass, symbol).toBe(note)
    }
  })

  it('reads every name the library writes as the chord it was written for', () => {
    for (const mode of Object.keys(FACTORY_MODES) as FactoryMode[]) {
      for (let place = 0; place < 84; place += 1) {
        const chord = keyChord({ root: place % 12, mode }, Math.floor(place / 12))
        for (const colour of CHORD_COLOURS.filter((name) => chordTakes(chord, name))) {
          const name = chordName(chord, colour)
          const read = readChord(name)
          const wanted = new Set(chordTones(chord, colour).map((tone) => (chord.root + tone) % 12))
          expect(read?.root, name).toBe(chord.root)
          expect(new Set(read?.tones.map((tone) => (chord.root + tone) % 12)), name).toEqual(wanted)
        }
      }
    }
  })

  it('is nothing else', () => {
    for (const symbol of [
      ...['', 'H7', 'dm7', 'C4', 'C2', 'Cfoo', 'Cmm', 'C7b10', 'C713', 'D4:1', '7', 'm7'],
      ...['C/', 'C/H', 'C//E', 'C7/9', '/C', 'N.C.', '%', '-', 'constructor'],
    ]) {
      expect(readChord(symbol), symbol).toBeUndefined()
    }
  })
})

describe('the chords nearest to a symbol that cannot be read', () => {
  it('can all be read, and the likeliest comes first', () => {
    const first: Record<string, string> = {
      H7: 'B7',
      dm7: 'Dm7',
      Fmja7: 'Fmaj7',
      Cmaj77: 'Cmaj7',
      'Dm9x/C': 'Dm9/C',
      Bbmm7: 'Bbm7',
      Gsus47: 'Gsus4',
      'Am/g': 'Am/G',
      'Em/H': 'Em/B',
      EB7: 'Eb7',
      'Cm/EB': 'Cm/Eb',
      'Csus4 add': 'Csus4',
    }
    for (const [asked, nearest] of Object.entries(first)) {
      const near = nearestChords(asked)
      expect(near[0], asked).toBe(nearest)
      expect(near.length, asked).toBeLessThanOrEqual(3)
      for (const symbol of near) expect(readChord(symbol), symbol).toBeDefined()
    }
    // A word that is no chord at all is near to none, whatever letter it begins with.
    for (const word of ['xylophone', 'Bridge', 'Bass', 'Cdominant7', '']) {
      expect(nearestChords(word), word).toEqual([])
    }
    // What is no text is near to none, as it is no chord.
    for (const given of [7, null, undefined, {}, ['Dm9']]) {
      expect(readChord(given as string)).toBeUndefined()
      expect(nearestChords(given as string)).toEqual([])
    }
  })
})

describe('a progression', () => {
  it('gives each bar its chord', () => {
    const reading = readChords('Dm9 | Bbmaj7 | F6 | C6/9', FOUR)
    expect(laid(reading)).toEqual([
      ['Dm9', 0, 4],
      ['Bbmaj7', 4, 4],
      ['F6', 8, 4],
      ['C6/9', 12, 4],
    ])
    expect(reading.issues).toEqual([])
    expect(readChords('| Dm9 | Bbmaj7 | F6 | C6/9 |', FOUR)).toEqual(reading)
    expect(readChords(' Dm9 || Bbmaj7 |\nF6 | C6/9', FOUR)).toEqual(reading)
    // On lines of text that each begin and end with a bar line.
    expect(readChords('| Dm9 | Bbmaj7 |\n| F6 | C6/9 |\n', FOUR)).toEqual(reading)
    expect(readChords(['Dm9', 'Bbmaj7', 'F6', 'C6/9'], FOUR)).toEqual(reading)
  })

  it('shares a bar evenly, and gives a chord with a length that length', () => {
    const two = { beatsPerBar: 4, bars: 2 }
    expect(laid(readChords('Dm7 G7 | Cmaj7', two))).toEqual([
      ['Dm7', 0, 2],
      ['G7', 2, 2],
      ['Cmaj7', 4, 4],
    ])
    const uneven = readChords('Dm7:3 G7 | C:1 Am:1/2 F, G7(b9, #11)', two)
    expect(uneven.issues).toEqual([])
    expect(laid(uneven)).toEqual([
      ['Dm7', 0, 3],
      ['G7', 3, 1],
      ['C', 4, 1],
      ['Am', 5, 0.5],
      ['F', 5.5, 1.25],
      ['G7(b9, #11)', 6.75, 1.25],
    ])
    // The comma before an altered note belongs to its chord, and any other is as good as a space.
    expect(laid(readChords('C7b9,#11 F | G,Am', two))).toEqual([
      ['C7b9,#11', 0, 2],
      ['F', 2, 2],
      ['G', 4, 2],
      ['Am', 6, 2],
    ])
  })

  it('refuses lengths that go over the bar, and lets the last chord last when they fall short', () => {
    const over = readChords('C | Dm7:3 G7:2 | F | C', FOUR)
    expect(over.issues).toHaveLength(1)
    expect(over.issues[0]).toMatchObject({ kind: 'wrong', bar: 2 })
    expect(over.issues[0].message).toMatch(/5 beats.*4$/)
    // A chord that is longer than its bar is told how one goes on into the next.
    const long = readChords('Dm7 | C:8 | F', FOUR)
    expect(long.issues[0]).toMatchObject({ kind: 'wrong', bar: 2 })
    expect(long.issues[0].message).toMatch(/8 beats where the bar has 4.*Dm9 \| %/)
    const none = readChords('Dm7:4 G7 | C | F | C', FOUR)
    expect(none.issues).toHaveLength(1)
    expect(none.issues[0]).toMatchObject({ kind: 'wrong', bar: 1 })
    expect(none.issues[0].message).toContain('G7')
    const short = readChords('C | Dm7:2 G7:1 | F | C', FOUR)
    expect(short.issues).toHaveLength(1)
    expect(short.issues[0]).toMatchObject({ kind: 'mended', bar: 2 })
    expect(short.issues[0].message).toContain('G7')
    expect(laid(short).slice(1, 3)).toEqual([
      ['Dm7', 4, 2],
      ['G7', 6, 2],
    ])
  })

  it('says lengths as they add up, where a third was written as a decimal', () => {
    // Three times 1.3334 is 4.0002, and three times 1.3333 is 3.9999.
    const over = readChords('C:1.3334 F:1.3334 G:1.3334 | C | F | C', FOUR)
    expect(over.issues.map(({ kind, bar }) => [kind, bar])).toEqual([['wrong', 1]])
    expect(over.issues[0].message).toMatch(/4\.0002 beats where the bar has 4/)
    const under = readChords('C:1.3333 F:1.3333 G:1.3333 | C | F | C', FOUR)
    expect(under.issues.map(({ kind, bar }) => [kind, bar])).toEqual([['mended', 1]])
    expect(under.issues[0].message).toMatch(/3\.9999 beats where.*"G" lasts 0\.0001 longer/)
    expect(readChords('C:4/3 F:4/3 G:4/3 | C | F | C', FOUR).issues).toEqual([])
  })

  it('gives each chord a bar in a text with no bar line', () => {
    expect(laid(readChords('Dm7 G7, Cmaj7\nA7', FOUR))).toEqual([
      ['Dm7', 0, 4],
      ['G7', 4, 4],
      ['Cmaj7', 8, 4],
      ['A7', 12, 4],
    ])
    expect(laid(readChords('| Dm7 G7 |', { beatsPerBar: 4, bars: 1 }))).toEqual([
      ['Dm7', 0, 2],
      ['G7', 2, 2],
    ])
  })

  it('lets a chord go on for %, and strikes one that is written again', () => {
    const on = readChords('Dm9 | % | G7 | G7', FOUR)
    expect(on.issues).toEqual([])
    expect(laid(on)).toEqual([
      ['Dm9', 0, 8],
      ['G7', 8, 4],
      ['G7', 12, 4],
    ])
    const first = readChords('% | Dm9 | G7 | C', FOUR)
    expect(first.issues).toHaveLength(1)
    expect(first.issues[0]).toMatchObject({ kind: 'wrong', bar: 1 })
    const beside = readChords('Dm9 | G7 % | G7 | C', FOUR)
    expect(beside.issues).toHaveLength(1)
    expect(beside.issues[0]).toMatchObject({ kind: 'wrong', bar: 2 })
  })

  it('has stretches with no chord', () => {
    const reading = readChords('N.C. | Dm9 - | NC:1 G7 | r', FOUR)
    expect(reading.issues).toEqual([])
    expect(laid(reading)).toEqual([
      [null, 0, 4],
      ['Dm9', 4, 2],
      [null, 6, 2],
      [null, 8, 1],
      ['G7', 9, 3],
      [null, 12, 4],
    ])
    const small = readChords('n.c. | nc | N.C | C', FOUR)
    expect(small.issues).toEqual([])
    expect(laid(small).map(([symbol]) => symbol)).toEqual([null, null, null, 'C'])
  })

  it('lets a chord go on over a bar with nothing in it, and says so', () => {
    const empty = readChords('Dm9 | | G7 | C', FOUR)
    expect(empty.issues.map(({ kind, bar }) => [kind, bar])).toEqual([['mended', 2]])
    expect(empty.issues[0].message).toMatch(/empty.*chord before goes on/)
    expect(laid(empty)).toEqual([
      ['Dm9', 0, 8],
      ['G7', 8, 4],
      ['C', 12, 4],
    ])
    // Before the first chord there is none to go on.
    const first = readChords(['', 'Dm9', 'G7', 'C'], FOUR)
    expect(first.issues.map(({ kind, bar }) => [kind, bar])).toEqual([['mended', 1]])
    expect(first.issues[0].message).toMatch(/empty.*no chord/)
    expect(laid(first)[0]).toEqual([null, 0, 4])
    // Where there are too many, what the empty one is stands beside it.
    expect(readChords('Dm9 | | G7', { beatsPerBar: 4, bars: 2 }).issues).toEqual([
      { kind: 'wrong', message: '3 bars of chords stand where the section has 2' },
      { kind: 'mended', bar: 2, message: 'is empty, so the chord before goes on' },
    ])
  })

  it('repeats to fill its section and says so once', () => {
    const reading = readChords('Dm9 | G7', { beatsPerBar: 4, bars: 8 })
    expect(reading.value.map(({ beat }) => beat)).toEqual([0, 4, 8, 12, 16, 20, 24, 28])
    expect(reading.value.map(({ chord }) => chord?.root)).toEqual([2, 7, 2, 7, 2, 7, 2, 7])
    expect(reading.issues).toHaveLength(1)
    expect(reading.issues[0].kind).toBe('mended')
    expect(reading.issues[0].message).toMatch(/2 bars.*repeat to fill 8/)
  })

  it('refuses more bars than the section has, with both counts', () => {
    const reading = readChords('C | F | G | C | Am', FOUR)
    expect(reading.issues).toHaveLength(1)
    expect(reading.issues[0].kind).toBe('wrong')
    expect(reading.issues[0].message).toMatch(/5 bars.*4$/)
    // Four chords that were meant for one bar: what is missing is the line that says so.
    const one = { beatsPerBar: 4, bars: 1 }
    const { issues } = readChords('Dm7 G7 Cmaj7 A7', one)
    expect(issues).toHaveLength(1)
    expect(issues[0].message).toMatch(/4 bars.*1, .*each chord.*a bar.*\|/)
    expect(readChords('Dm7 G7 Cmaj7 A7 |', one).issues).toEqual([])
  })

  it('lists every symbol that cannot be read, with its bar and the nearest', () => {
    const { issues } = readChords('Dm9 | H7 | G7 | Fmja7 C', FOUR)
    expect(issues).toHaveLength(2)
    expect(issues[0]).toMatchObject({ kind: 'wrong', bar: 2 })
    expect(issues[0].message).toContain('"H7"')
    expect(issues[0].near?.[0]).toBe('B7')
    expect(issues[1]).toMatchObject({ kind: 'wrong', bar: 4 })
    expect(issues[1].near?.[0]).toBe('Fmaj7')
  })

  it('says how the length of a chord is written, where it stood in a bracket or alone', () => {
    for (const text of ['Dm7(2) G7(2)', 'Dm7[2] G7[2]', 'Dm7 2 G7 2', 'Dm7*2 G7*2']) {
      const { issues } = readChords(`${text} | C | F | C`, FOUR)
      expect(
        issues.map(({ kind, bar }) => [kind, bar]),
        text,
      ).toEqual([
        ['wrong', 1],
        ['wrong', 1],
      ])
      for (const { message } of issues) expect(message, text).toContain('as in Dm9:2')
    }
  })

  it('says how a bar with no chord is written, where another word for one was', () => {
    for (const word of ['rest', 'R', 'z', '_', 'none']) {
      const { issues } = readChords(`Dm9 | ${word} | G7 | C`, FOUR)
      expect(issues.map(({ kind, bar }) => [kind, bar])).toEqual([['wrong', 2]])
      expect(issues[0].message, word).toContain('N.C.')
    }
  })

  it('begins at the first bar of a section that has a pickup, and follows an odd bar', () => {
    const odd: BarShape = { beatsPerBar: 3.5, bars: 3, pickup: 1 }
    expect(laid(readChords('Em | C G | D', odd))).toEqual([
      ['Em', 0, 3.5],
      ['C', 3.5, 1.75],
      ['G', 5.25, 1.75],
      ['D', 7, 3.5],
    ])
  })

  it('is refused when it comes to more than 20,000 chords', () => {
    const long: BarShape = { beatsPerBar: 4, bars: 64 }
    // 320 chords in each of 64 bars are over it, and 300 are under it.
    const dense = readChords(['C G '.repeat(160)], long)
    expect(dense.value).toEqual([])
    expect(dense.issues[0].kind).toBe('wrong')
    expect(dense.issues[0].message).toContain('20,000')
    expect(readChords(['C G '.repeat(150)], long).value).toHaveLength(19_200)
  })

  it('says so when there is no chord in it', () => {
    for (const text of ['', ' \n', []]) {
      const { value, issues } = readChords(text, FOUR)
      expect(value).toEqual([])
      expect(issues.map(({ kind }) => kind)).toEqual(['mended'])
    }
  })

  it('says what it took a dash between chords for, which many write to set them apart', () => {
    const dashed = readChords('C - G - Am', { beatsPerBar: 4, bars: 5 })
    expect(laid(dashed)).toEqual([
      ['C', 0, 4],
      [null, 4, 4],
      ['G', 8, 4],
      [null, 12, 4],
      ['Am', 16, 4],
    ])
    expect(dashed.issues).toHaveLength(1)
    expect(dashed.issues[0].kind).toBe('mended')
    expect(dashed.issues[0].message).toMatch(/"-".*no chord.*\|/)
    // Between bar lines it can be nothing else.
    expect(readChords('C | - | G | Am', FOUR).issues).toEqual([])
  })

  it('answers once, with what was written, for a length with no chord before it', () => {
    const { issues } = readChords('Dm9 | :2 | G7 | C', FOUR)
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ kind: 'wrong', bar: 2 })
    expect(issues[0].message).toContain('":2"')
  })

  it('answers in words when it is handed something else', () => {
    const odd: unknown[] = [7, null, undefined, {}, ['Dm9', 7], [['Dm9']], { toString: 1 }]
    for (const given of odd) {
      const { issues } = readChords(given as string, FOUR)
      expect(stops(issues)).toBe(true)
      expect(issues[0].message.length).toBeGreaterThan(20)
    }
  })

  it('can be asked how many bars it is written for, before a section has any', () => {
    expect(barsOfChords('Dm9 | Bb C | % |')).toBe(3)
    expect(barsOfChords('Dm9 G7')).toBe(2)
    expect(barsOfChords(['Dm9', 'G7 | C'])).toBe(3)
    for (const none of ['', undefined, 7, ['Dm9', 7], null]) expect(barsOfChords(none)).toBe(0)
  })
})
