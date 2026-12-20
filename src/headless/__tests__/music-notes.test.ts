import { describe, expect, it } from 'vitest'
import { stops } from '../issues'
import { readNoteList } from '../music/note-list'
import { readNotes, readPhrase } from '../music/notes'
import { type BarShape, type BeatNote, type Reading, VELOCITY } from '../music/types'

/** A section of so many bars of 4/4, or of another bar. */
const section = (bars: number, beatsPerBar = 4, pickup?: number): BarShape => ({
  beatsPerBar,
  bars,
  ...(pickup === undefined ? {} : { pickup }),
})

/** Notes as `[note, beat, beats]`, to a billionth of a beat. */
const laid = ({ value }: Reading<BeatNote[]>): [number, number, number][] => {
  const round = (beats: number): number => Math.round(beats * 1e9) / 1e9
  return value.map(({ note, beat, beats }) => [note, round(beat), round(beats)])
}

const said = ({ issues }: Reading<unknown>): string => issues.map((i) => i.message).join('\n')

describe('notes written as text', () => {
  it('reads notes, a rest, a chord and how hard it is played, in beats', () => {
    // A bar of three after a pickup of one and a half.
    const reading = readNotes('D4:1 F4:0.5 | r:1 [D4 F4 A4]:2@80', section(1, 3, 1.5))
    expect(reading.issues).toEqual([])
    expect(laid(reading)).toEqual([
      [62, -1.5, 1],
      [65, -0.5, 0.5],
      [62, 1, 2],
      [65, 1, 2],
      [69, 1, 2],
    ])
    expect(reading.value.map(({ velocity }) => velocity)).toEqual([
      VELOCITY.plain,
      VELOCITY.plain,
      ...[80 / 127, 80 / 127, 80 / 127],
    ])
  })

  it('reads notes by name in any case and by number, set apart by spaces, commas or lines', () => {
    const reading = readNotes('c4, F♯4:1\nBb3:1 60:1', section(1))
    expect(reading.issues).toEqual([])
    expect(laid(reading)).toEqual([
      [60, 0, 1],
      [66, 1, 1],
      [58, 2, 1],
      [60, 3, 1],
    ])
  })

  it('takes a length that is left out from the one written last, and 1 at the start', () => {
    const reading = readNotes('C4 D4:0.5 E4 [F4 A4] r:1 G4 | r:2 A4', section(2, 4.5))
    expect(reading.issues.map(({ bar }) => bar)).toEqual([2])
    expect(laid(reading)).toEqual([
      [60, 0, 1],
      [62, 1, 0.5],
      [64, 1.5, 0.5],
      [65, 2, 0.5],
      [69, 2, 0.5],
      [67, 3.5, 1],
      [69, 6.5, 2],
    ])
  })

  it('reads thirds, and bars them', () => {
    const reading = readNotes('(C4:1/3 D4 E4)*2 F4:2 | C4:2/3 D4 E4 F4:.5 G4:1.5', section(2))
    expect(reading.issues).toEqual([])
    const third = Math.round(1e9 / 3) / 1e9
    expect(laid(reading).slice(0, 4)).toEqual([
      [60, 0, third],
      [62, third, third],
      [64, Math.round(2e9 / 3) / 1e9, third],
      [60, 1, third],
    ])
    // The second bar begins on its line, whatever the thirds before it added up to.
    expect(reading.value[7].beat).toBe(4)
    expect(reading.value[11]).toMatchObject({ note: 67, beats: 1.5 })
  })

  it('plays a note as hard as it says, for that note alone', () => {
    const { value } = readNotes('C4@127 D4 E4:1@1 F4', section(1), { velocity: 0.5 })
    expect(value.map(({ velocity }) => velocity)).toEqual([1, 0.5, 1 / 127, 0.5])
  })

  it.each([
    ['ppp', 16],
    ['pp', 33],
    ['p', 49],
    ['mp', 64],
    ['mf', 80],
    ['f', 96],
    ['ff', 112],
    ['fff', 127],
  ])('plays a note, a chord and a note that is tied as hard as a mark says: %s', (mark, level) => {
    const text = `C4@${mark} [D4 F4]:1@${mark} (E4@${mark}:1~ E4:0.5 G4:0.5)*1`
    const reading = readNotes(text, section(1), { velocity: 0.5 })
    expect(reading.issues).toEqual([])
    const [c, d, f, e, g] = reading.value
    for (const { velocity } of [c, d, f, e]) expect(velocity * 127).toBeCloseTo(level, 9)
    expect(e.beats).toBe(1.5)
    expect(g.velocity).toBe(0.5)
  })

  it('ties a note to the same note in the next item, across a bar line too', () => {
    expect(laid(readNotes('D4:4~ | D4:2 r:2', section(2)))).toEqual([[62, 0, 6]])
    expect(laid(readNotes('D4:4~ | D4:4~ | D4:4', section(3)))).toEqual([[62, 0, 12]])
    expect(laid(readNotes('D4:2~D4:2', section(1)))).toEqual([[62, 0, 4]])
    // Of a chord, the notes that come again are held and the others are struck.
    const chords = readNotes('[D4 F4]:2~ [D4 G4]:2', section(1))
    expect(chords.issues).toEqual([])
    expect(laid(chords)).toEqual([
      [62, 0, 4],
      [65, 0, 2],
      [67, 2, 2],
    ])
    // A tie out of one time round a group into the next.
    expect(laid(readNotes('(D4:1~)*3 D4', section(1)))).toEqual([[62, 0, 4]])
    // It is struck once, as hard as it says where it begins.
    const struck = readNotes('D4:2@100~ D4:2@50', section(1)).value
    expect(struck.map(({ velocity }) => velocity)).toEqual([100 / 127])
  })

  it('says of a tie with nothing to join that it was left out', () => {
    for (const text of ['D4:2~ E4:2', 'D4:2~ r:2', 'r:2 D4:2~']) {
      const reading = readNotes(text, section(1))
      expect(
        reading.issues.map(({ kind, bar }) => [kind, bar]),
        text,
      ).toEqual([['mended', 1]])
      expect(said(reading)).toContain('~')
      expect(reading.value[0], text).toMatchObject({ note: 62, beats: 2 })
    }
  })

  it('says of a tie at the end of what is written that a note ends there, and what to do', () => {
    const ofSection = 'its section. Let it end there, or write this section and the next as one'
    const ofText =
      'the text it is written in. Let it end there, or write what comes after it in the same text'
    const cases: [reading: Reading<unknown>, tied: string, what: string][] = [
      [readNotes('D4:4 | D4:2 E4:2~', section(2)), 'E4:2~', ofSection],
      [readNotes('D4:2 [E4 G4]:2@82~', section(1)), '[E4 G4]:2@82~', ofSection],
      [readNotes('D4:1 | D4:4~', section(1, 4, 1)), 'D4:4~', ofSection],
      // It comes again right after, or something else is there: neither is what it goes on with.
      [readNotes('D4:2 E4:2~', section(2)), 'E4:2~', ofText],
      [readNotes('D4:2 E4:1~', section(1)), 'E4:1~', ofText],
      [readNotes('D4:4 | E4:1~', section(2)), 'E4:1~', ofText],
      [readPhrase('D4:4 | E4:4~', 4), 'E4:4~', ofText],
    ]
    for (const [reading, tied, what] of cases) {
      const lines = said(reading).split('\n')
      expect(lines.filter((line) => line.includes('~ of'))).toEqual([
        `the ~ of "${tied}" was left out: a note ends with ${what}`,
      ])
    }
    // Where something else comes after it, that is what there is to say, and of a rest as well.
    for (const [text, tied, names] of [
      ['D4:2~ E4:2', 'D4:2~', 'D4'],
      ['D4:2~ r:2', 'D4:2~', 'D4'],
      ['D4:2 r:2~', 'r:2~', 'note'],
    ]) {
      expect(said(readNotes(text, section(1))), text).toBe(
        `the ~ of "${tied}" has no ${names} after it to join, and was left out`,
      )
    }
  })

  it('reads what stands behind the sign of a tie as if it stood before it, and says how it is written', () => {
    const meant: readonly [written: string, as: string, next: string][] = [
      ['E4:2~@92', 'E4:2@92~', 'E4:2'],
      ['E4@92~:2', 'E4@92:2~', 'E4:2'],
      ['E4~:2@92', 'E4:2@92~', 'E4:2'],
      ['E4~:2~@92~', 'E4:2@92~', 'E4:2'],
      ['E4:2~@f', 'E4:2@f~', 'E4:2'],
      ['[E4@60 G4]:2~@90', '[E4@60 G4]:2@90~', '[E4 G4]:2'],
    ]
    for (const [written, as, next] of meant) {
      const reading = readNotes(`${written} ${next}`, section(1))
      expect(reading.value, written).toEqual(readNotes(`${as} ${next}`, section(1)).value)
      expect(reading.value[0], written).toMatchObject({ note: 64, beat: 0, beats: 4 })
      const message = `"${written}" was read as ${as}: the ~ of a tie is written last, behind the length and how hard it is`
      expect(reading.issues, written).toEqual([{ kind: 'mended', bar: 1, message }])
    }
    // It is said once, however often it stands there.
    const twice = readNotes('E4:1~@92 E4 G4~@92 G4', section(1))
    expect(laid(twice)).toEqual([
      [64, 0, 2],
      [67, 2, 2],
    ])
    expect(twice.issues).toHaveLength(1)
  })

  it('refuses two lengths around the sign of a tie in one line, with what was written', () => {
    for (const text of ['E4:2~:4', 'E4@80~:2@92', '[E4 G4]:2~:2']) {
      const { issues } = readNotes(text, section(1))
      expect(issues, text).toEqual([
        expect.objectContaining({
          kind: 'wrong',
          message: expect.stringContaining(`"${text}" cannot be read to its end`),
        }),
      ])
    }
    // Inside the brackets of a chord it is no tie that ends anything.
    expect(said(readNotes('[E4~@50 G4]:4', section(1)))).toMatch(
      /^"\[E4~@50 G4\]:4" says how long inside the bracket/,
    )
  })

  it('plays a group as often as it says, with bar lines and groups in it', () => {
    expect(laid(readNotes('(D4:1 E4:1)*2', section(1))).map(([note]) => note)).toEqual([
      62, 64, 62, 64,
    ])
    const nested = readNotes('((C4:1 D4:1)*2 | E4:4)*2 | G4:4', section(5))
    expect(nested.issues).toEqual([])
    expect(laid(nested)).toEqual([
      ...[0, 8].flatMap((from) => [
        [60, from, 1],
        [62, from + 1, 1],
        [60, from + 2, 1],
        [62, from + 3, 1],
        [64, from + 4, 4],
      ]),
      [67, 16, 4],
    ])
    // The length that is left out is the one written before it, not the one played before it.
    expect(laid(readNotes('(C4 D4:0.5)*2 r:1', section(1))).map(([, , beats]) => beats)).toEqual([
      1, 0.5, 1, 0.5,
    ])
  })
})

describe('the bars of a text', () => {
  it('may not hold too many beats', () => {
    const reading = readNotes('C4:4 | D4:4 | E4:2 F4:3 | G4:4', section(4))
    expect(reading.issues).toHaveLength(1)
    expect(reading.issues[0]).toMatchObject({ kind: 'wrong', bar: 3 })
    expect(reading.issues[0].message).toMatch(/5 beats where 4 fit/)
    expect(reading.issues[0].message).toContain('E4:2 F4:3')
    // A note that is longer than its bar is told how one goes on into the next, and a rest is not.
    const [note, rest] = readNotes('C2:5 | r:5', section(4, 3)).issues
    expect(note.message).toMatch(/5 beats where 3 fit.*C4:3~ \| C4:1/)
    expect(rest.message).toMatch(/5 beats where 3 fit/)
    for (const { message } of [reading.issues[0], rest]) expect(message).not.toContain('~')
  })

  it('say what a note without a length lasts, where all of them fit once they are given one', () => {
    for (const [text, length, beats] of [
      ['(A4 E5 A5 E5)*4', '0.25', 4],
      ['A4 r E5 [C4 E4] A5 E5', '0.5', 3],
      ['(D4 E4 F4)*4', '1/3', 4],
    ] as const) {
      const says = `, since a note without a length lasts a beat: with ":${length}" behind the first, which the others take over, all `
      const [issue] = readNotes(`${text} | r:${beats}`, section(2, beats)).issues
      expect(issue.message).toContain(`"${text}"${says}`)
      // So it does of a section of one bar, which has no bar line.
      expect(readNotes(text, section(1, beats)).issues[0].message).toContain(`has 1${says}`)
      // It is so.
      const right = text.replace(/[A-G]\d/, (first) => `${first}:${length}`)
      expect(readNotes(right, section(1, beats)).issues).toEqual([])
    }
    // Five of them fit in no even way, and who wrote a length for each meant that.
    for (const text of ['A4 E5 A5 E5 A5', '(A4:1 E5:1 A5:1 E5:1)*2']) {
      const [{ message }] = readNotes(`${text} | r:4`, section(2)).issues
      expect(message).toMatch(/where 4 fit: "[^"]+"$/)
    }
  })

  it('may be several, held through by one note, one chord or one rest alone', () => {
    const reading = readNotes('C4:8 | r:8 | [D4 F4]:12 | E4:4', section(8))
    expect(reading.issues).toEqual([])
    expect(laid(reading)).toEqual([
      [60, 0, 8],
      [62, 16, 12],
      [65, 16, 12],
      [64, 28, 4],
    ])
    // They count as the bars they are: what is too much for the section, and what repeats to fill it.
    expect(said(readNotes('C4:8 | D4:4', section(2)))).toContain('3 bars')
    const twice = readNotes('C4:8 | D4:4', section(6))
    expect(laid(twice).map(([, at]) => at)).toEqual([0, 8, 12, 20])
    expect(readNotes('C4:6 | D4:3', section(3, 3)).issues).toEqual([])
    // Beside another note it is a slip, as two that were meant to be struck together are, and so is half a bar.
    for (const [text, holds] of [
      ['D2:4 D3:4 | E4:4', '8 beats where 4 fit'],
      ['D2:6 | E4:4', '6 beats where 4 fit'],
    ]) {
      const [issue] = readNotes(text, section(3)).issues
      expect(issue).toMatchObject({ kind: 'wrong', bar: 1 })
      expect(issue.message).toContain(holds)
    }
  })

  it('are filled with a rest when they hold too few, and that is said', () => {
    const reading = readNotes('C4:4 | D4:3 | E4:4', section(3))
    expect(reading.issues).toHaveLength(1)
    expect(reading.issues[0]).toMatchObject({ kind: 'mended', bar: 2 })
    expect(reading.issues[0].message).toMatch(/3 beats.*4/)
    // Nothing here was meant as a third.
    expect(reading.issues[0].message).not.toContain('1/3')
    expect(laid(reading)).toEqual([
      [60, 0, 4],
      [62, 4, 3],
      [64, 8, 4],
    ])
  })

  it('are said to hold what they were counted to, where a third was written as a decimal', () => {
    // Six times 0.6667 is 4.0002, and twelve times 0.3333 is 3.9996.
    const over = readNotes('C4:0.6667 D4 E4 F4 G4 A4 | C4:4', section(2))
    expect(over.issues.map(({ kind, bar }) => [kind, bar])).toEqual([['wrong', 1]])
    expect(said(over)).toMatch(/4\.0002 beats where 4 fit.*1\/3/)
    const under = readNotes(`C4:0.3333 ${'D4 '.repeat(11)}| C4:4`, section(2))
    expect(under.issues.map(({ kind, bar }) => [kind, bar])).toEqual([['mended', 1]])
    expect(said(under)).toMatch(/3\.9996 beats where 4 fit, so a rest of 0\.0004 .*1\/3/)
    expect(said(readNotes('(C4:0.6667)*6', section(1)))).toMatch(/4\.0002 beats.*2 bars.*1/)
    // The nearest to four beats that is still refused, and the furthest that is not.
    expect(said(readNotes('C4:4.0000011 | D4:4', section(2)))).toContain('4.000001 beats where 4')
    expect(readNotes('C4:4.0000009 | D4:4', section(2)).issues).toEqual([])
  })

  it('are counted as they are written, also where a group repeats them', () => {
    const { issues } = readNotes('(C4:4 | D4:5 |)*2 E4:4 | F4:3', section(6))
    expect(issues.map(({ kind, bar }) => [kind, bar])).toEqual([
      ['wrong', 2],
      ['mended', 4],
    ])
  })

  it('may be empty, and a line at either end or doubled bounds no bar', () => {
    const reading = readNotes('| C4:4 || D4:4 | | E4:4 |', section(4))
    expect(reading.issues).toEqual([])
    expect(laid(reading)).toEqual([
      [60, 0, 4],
      [62, 4, 4],
      [64, 12, 4],
    ])
    expect(readNotes('C4:4|D4:4', section(2))).toEqual(readNotes('C4:4 | D4:4', section(2)))
    // A group that ends on a line, and a line after it, are one line.
    expect(laid(readNotes('(C4:4 |)*2 | D4:4', section(3)))).toEqual([
      [60, 0, 4],
      [60, 4, 4],
      [62, 8, 4],
    ])
  })

  it('may be left empty where what stands before them fills them', () => {
    const alone = readNotes('G1:8 | |', section(2))
    expect(alone).toEqual(readNotes('G1:8', section(2)))
    expect(alone.issues).toEqual([])
    expect(laid(alone)).toEqual([[31, 0, 8]])
    // A note of three bars, one of one, and a chord of two, with a bar left empty for each more.
    const more = readNotes('G1:12 | | | D2:4 | [E2 G2]:8 | |', section(6))
    expect(more.issues).toEqual([])
    expect(laid(more)).toEqual([
      [31, 0, 12],
      [38, 12, 4],
      [40, 16, 8],
      [43, 16, 8],
    ])
    // The same in a group, and after a rest of two bars.
    expect(readNotes('(G1:8 | |)*2', section(4))).toEqual(readNotes('G1:8 | G1:8', section(4)))
    expect(readNotes('r:8 | | G1:4', section(3))).toEqual(readNotes('r:8 | G1:4', section(3)))
  })

  it('are rests where there is room for them, also after a note that is longer than its bar', () => {
    const fits = readNotes('G1:8 | | D2:4', section(4))
    expect(fits.issues).toEqual([])
    expect(laid(fits)).toEqual([
      [31, 0, 8],
      [38, 12, 4],
    ])
    const again = readNotes('G1:8 | |', section(4))
    expect(laid(again)).toEqual([
      [31, 0, 8],
      [31, 12, 4],
    ])
    expect(said(again)).toBe(
      '3 bars with the empty one repeat to fill 4, the last time cut off after 1',
    )
    expect(said(readNotes('G1:12 | | |', section(6)))).toBe(
      '5 bars with the empty ones repeat to fill 6, the last time cut off after 1',
    )
    expect(said(readNotes('C4:4 | | D4:4', section(4)))).toBe(
      '3 bars repeat to fill 4, the last time cut off after 1',
    )
  })

  it('are told what they are where there are too many with the empty ones', () => {
    const said = (text: string, shape: BarShape): string =>
      readNotes(text, shape)
        .issues.map(({ kind, message }) => `${kind}: ${message}`)
        .join('\n')
    expect(said('C4:4 | | D4:4', section(2))).toBe(
      'wrong: holds 3 bars where the section has 2, and an empty one is a rest, unless the note before it is long enough to fill it, as in C4:8 | |',
    )
    // The one that the note fills is not counted, and the other is one too many.
    expect(said('G1:6 | | |', section(2, 3))).toBe(
      'wrong: holds 3 bars where the section has 2, and an empty one is a rest, unless the note before it is long enough to fill it, as in C4:6 | |',
    )
    expect(said('G1:8 | | D2:4', section(2))).toBe('wrong: holds 3 bars where the section has 2')
  })

  it('may stand on lines of text that each begin and end with a bar line', () => {
    for (const between of ['|\n|', ' |\n| ', '| \r\n\r\n  | ', '||\n|']) {
      const reading = readNotes(`| C4:4 | D4:4${between}E4:4 | F4:4 |`, section(4))
      expect(reading.issues, JSON.stringify(between)).toEqual([])
      expect(laid(reading), JSON.stringify(between)).toEqual([
        [60, 0, 4],
        [62, 4, 4],
        [64, 8, 4],
        [65, 12, 4],
      ])
    }
    // A line may begin with an empty bar, as any other may be empty.
    expect(laid(readNotes('| C4:4 |\n| | D4:4 |', section(3)))).toEqual([
      [60, 0, 4],
      [62, 8, 4],
    ])
  })

  it('of 7/8 land three and a half beats apart, after a pickup that ends at the section', () => {
    const reading = readNotes(
      'A3:0.5 B3:0.5 | C4:2 D4:1.5 | E4:3.5 | F4:0.5 G4:3',
      section(3, 3.5, 1),
    )
    expect(reading.issues).toEqual([])
    expect(laid(reading)).toEqual([
      [57, -1, 0.5],
      [59, -0.5, 0.5],
      [60, 0, 2],
      [62, 2, 1.5],
      [64, 3.5, 3.5],
      [65, 7, 0.5],
      [67, 7.5, 3],
    ])
  })

  it('make a pickup of the first one only when it holds no more than the pickup', () => {
    // Three quarters of a beat before the section, of a pickup of one.
    expect(laid(readNotes('C4:0.75 | D4:4', section(1, 4, 1)))).toEqual([
      [60, -0.75, 0.75],
      [62, 0, 4],
    ])
    const long = readNotes('C4:2 | D4:4', section(2, 4, 1))
    expect(long.issues.map(({ kind, bar }) => [kind, bar])).toEqual([['mended', 1]])
    expect(laid(long)).toEqual([
      [60, 0, 2],
      [62, 4, 4],
    ])
  })

  it('repeat to fill the section, without the pickup, and that is said once', () => {
    const reading = readNotes('G3:1~ | G3:4 | A3:4', section(8, 4, 1))
    expect(reading.issues).toHaveLength(1)
    expect(reading.issues[0].kind).toBe('mended')
    expect(reading.issues[0].message).toMatch(/2 bars repeat to fill 8/)
    // The tie holds the first bar's note from the pickup on; the later times it is struck.
    expect(laid(reading)).toEqual([
      [55, -1, 5],
      [57, 4, 4],
      ...[8, 16, 24].flatMap((from) => [
        [55, from, 4],
        [57, from + 4, 4],
      ]),
    ])
  })

  it('are cut off at the end of the section when they do not go in evenly', () => {
    const reading = readNotes('C4:4 | D4:4~ | D4:4', section(5))
    expect(reading.issues).toHaveLength(1)
    expect(said(reading)).toMatch(/3 bars repeat to fill 5, .*cut off after 2$/)
    // A bar can be missing there, so it is told with all that matters, and not as what is usual.
    expect(reading.issues[0]).not.toHaveProperty('usual')
    expect(laid(reading)).toEqual([
      [60, 0, 4],
      [62, 4, 8],
      [60, 12, 4],
      [62, 16, 4],
    ])
  })

  it('may not be more than the section has', () => {
    const reading = readNotes('C4:4 | D4:4 | E4:4', section(2))
    expect(reading.issues).toHaveLength(1)
    expect(reading.issues[0].kind).toBe('wrong')
    expect(reading.issues[0].message).toMatch(/3 bars.*2/)
    const run = readNotes('(C4:1 D4:1)*5', section(2))
    expect(run.issues.map(({ kind }) => kind)).toEqual(['wrong'])
    expect(said(run)).toMatch(/10 beats.*3 bars.*2/)
  })

  it('are left out of a run, which goes up to whole bars', () => {
    const reading = readNotes('C4:3 D4:3', section(4))
    expect(reading.issues.map(({ kind }) => kind)).toEqual(['mended', 'mended'])
    expect(said(reading)).toMatch(/6 beats/)
    expect(said(reading)).toMatch(/2 bars repeat to fill 4/)
    expect(laid(reading)).toEqual([
      [60, 0, 3],
      [62, 3, 3],
      [60, 8, 3],
      [62, 11, 3],
    ])
    expect(readNotes('C4:3 D4:5', section(2)).issues).toEqual([])
  })
})

describe('a slip with one sensible reading', () => {
  it('is mended and said: another sign for a rest', () => {
    for (const sign of ['rest', 'R', 'z', '-', '.', '_']) {
      const reading = readNotes(`C4:1 ${sign}:1 D4:1 ${sign}:1`, section(1))
      expect(
        reading.issues.map(({ kind, bar }) => [kind, bar]),
        sign,
      ).toEqual([['mended', 1]])
      expect(said(reading)).toContain(`"${sign}"`)
      expect(laid(reading), sign).toEqual([
        [60, 0, 1],
        [62, 2, 1],
      ])
    }
  })

  it('is mended and said: how hard as a share of full', () => {
    const reading = readNotes('C4:1@0.8 D4:1@1.0 E4:1@.5 F4:1@64', section(1))
    expect(reading.issues.map(({ kind }) => kind)).toEqual(['mended'])
    expect(said(reading)).toMatch(/@0\.8.*127/)
    expect(reading.value.map(({ velocity }) => velocity)).toEqual([0.8, 1, 0.5, 64 / 127])
  })

  it('is read as it stands and said: a number that was likelier meant for a length', () => {
    for (const [text, notes, number] of [
      ['C4:1,5 D4:2', [60, 5, 62], '5'],
      ['C4:1,25 D4:2', [60, 25, 62], '25'],
      ['[C4 E4]:1,75 D4:2', [60, 64, 75, 62], '75'],
      ['r:1,75 D4:2', [75, 62], '75'],
      ['C4 2 D4 1', [60, 2, 62, 1], '2'],
      ['[0 4 7]:4', [0, 4, 7], '0'],
    ] as const) {
      const reading = readNotes(text, section(1))
      expect(
        reading.value.map(({ note }) => note),
        text,
      ).toEqual(notes)
      expect(
        reading.issues.map(({ kind }) => kind),
        text,
      ).toEqual(['mended'])
      expect(said(reading), text).toContain(`"${number}" was read as a note`)
    }
    // Whoever writes notes as numbers means them.
    for (const text of ['60:1,62,64:2', '60:1,r:1,62:2', '36 38 36 38', 'C4:1, 62 64 65'])
      expect(readNotes(text, section(1)).issues, text).toEqual([])
  })
})

describe('what cannot be read', () => {
  it('is wrong, with the nearest note', () => {
    const near: Record<string, string> = {
      D: 'D4',
      'F#': 'F#4',
      H4: 'B4',
      h3: 'B3',
      C10: 'C9',
      'G#9': 'G#8',
      'Cb-1': 'Cb0',
      D$4: 'D4',
      e5x: 'E5',
      '4C': 'C4',
      '*A3': 'A3',
      // With nothing to tell the octave by, the one in the middle.
      Dm: 'D4',
      // A flat written as a capital is a flat, and no other note.
      EB4: 'Eb4',
      BB3: 'Bb3',
      // A note and something more is that note, whatever number stands after it.
      'C4-1': 'C4',
      'C4/4': 'C4',
      C4E4G4: 'C4',
      'F#3b4': 'F#3',
      // A sharp or a flat on the wrong side of the octave.
      'C4#': 'C#4',
      B3b: 'Bb3',
      'E4♭': 'E♭4',
    }
    for (const [word, nearest] of Object.entries(near)) {
      const { issues } = readNotes(`C4:4 | ${word}:4`, section(2))
      expect(issues, word).toHaveLength(1)
      expect(issues[0], word).toMatchObject({ kind: 'wrong', bar: 2 })
      expect(issues[0].message, word).toContain(`"${word}"`)
      expect(issues[0].near?.[0], word).toBe(nearest)
    }
    expect(said(readNotes('D:4', section(1)))).toMatch(/needs its octave, as in D4/)
  })

  it('is said to be outside the notes there are only when it is', () => {
    for (const word of ['EB4', 'C#b4', 'Cxx4', 'H4', '60.5']) {
      expect(said(readNotes(`${word}:4`, section(1))), word).toMatch(/is no note/)
    }
    for (const word of ['C10', 'G#9', 'Cb-1', 'C-2', '128', '-1']) {
      expect(said(readNotes(`${word}:4`, section(1))), word).toMatch(/outside.*C-1 to G9/)
    }
  })

  it('is answered with how what was meant is written', () => {
    const answers: Record<string, string> = {
      // Notes struck together, set in the brackets of a group.
      '(E4 G4):4': '[C4 E4]:2',
      '(E4:4 G4)@80': '[C4 E4]:2',
      '(E4:4)~': '[C4 E4]:2',
      '(E4:4)x2': '(C4:1 D4:1)*2',
      // What belongs to a note, with a space before it.
      'E4 :4': 'C4:2',
      'E4:4 @80': 'C4@80',
      'E4:4 ~': 'C4:2~',
      // Several notes in one word.
      'C4+E4+G4:4': '[C4 E4]:2',
      'C4/E4:4': '[C4 E4]:2',
      'C4E4:4': '[C4 E4]:2',
      'C4-E4:4': '[C4 E4]:2',
      'C4_E4:4': '[C4 E4]:2',
      // The signs between which bars are repeated elsewhere, and how often something is played.
      '|: E4:4 :|': '(C4:4 | D4:4)*2',
      '(E4:2 G4:2) x2': '(C4:1 D4:1)*2',
      'E4:1 ×4': '(C4:1 D4:1)*2',
      'E4:1 *4': '(C4:1 D4:1)*2',
      '(E4:2 G4:2) x 2': '"x 2" stands alone, and belongs right after a group',
      'E4:1 * 4': '"* 4" stands alone, and belongs right after a group',
      'E4:1 X 16': '"X 16" stands alone, and belongs right after a group',
      // A row of strokes, which is no group of anything.
      'x . x .': '"x" is no note',
      // Other words for a rest.
      'E4:2 r2': 'r:1',
      'E4:2 pause:2': 'r:1',
      'E4:2 N.C.:2': 'r:1',
    }
    for (const [text, right] of Object.entries(answers)) {
      const reading = readNotes(text, section(2))
      expect(stops(reading.issues), text).toBe(true)
      expect(said(reading), text).toContain(right)
    }
    // In the brackets of a chord no length stands after a note, so nothing of that is said.
    expect(said(readNotes('[C4/2 E4]:4', section(1)))).toMatch(/^"C4\/2" is no note/)
    // A wave is how some write a rest.
    expect(said(readNotes('C4:2 ~ ~', section(1)))).toMatch(/rest is written r/)
  })

  it('is wrong where a length or a level stands in a bracket, whose number would be a note', () => {
    // Read apart, each of them would fill its bar, with a MIDI note 1 or 80 that nobody wrote.
    for (const text of [
      ...['C4(1) E4(1)', 'C4[1] E4[1]', 'C4:1(80) E4:1(80)', 'C4:1[80] E4:1[80]'],
      ...['[C4 E4](1) [D4 F4](1)', '[C4 E4]:1(80) [D4 F4]:1[80]', 'C4(q) E4(1/2)'],
    ]) {
      const { value, issues } = readNotes(text, section(1))
      expect(value, text).toEqual([])
      expect(
        issues.map(({ kind }) => kind),
        text,
      ).toEqual(['wrong', 'wrong'])
      for (const { message } of issues) expect(message, text).toContain('as in C4:2@80')
    }
    // A bracket with more than one thing in it is a group or a chord of its own.
    expect(readNotes('C4:2(D4:1 E4:1)', section(1)).issues).toEqual([])
    expect(readNotes('[C4 E4]:2[D4 F4]:2', section(1)).issues).toEqual([])
  })

  it('is answered with a group where a note, a chord or a rest says how often it is played', () => {
    const groups: Record<string, string> = {
      'C4:1*4': '(C4:1)*4',
      'C4*4': '(C4)*4',
      'C4:0.5@80*8': '(C4:0.5@80)*8',
      '[C4 E4]:1*4': '([C4 E4]:1)*4',
      '[C4 E4]*4': '([C4 E4])*4',
      'r:1*4': '(r:1)*4',
      'C4:1x4': '(C4:1)*4',
      'C4:1×4': '(C4:1)*4',
    }
    for (const [text, group] of Object.entries(groups)) {
      const { issues } = readNotes(`${text} | D4:5`, section(2))
      expect(
        issues.map(({ kind, bar }) => [kind, bar]),
        text,
      ).toEqual([
        ['wrong', 1],
        ['wrong', 2],
      ])
      expect(issues[0].message, text).toContain(JSON.stringify(text))
      expect(issues[0].near, text).toEqual([group])
      // What it is answered with is a bar that can be read.
      expect(readNotes(group, section(1)).issues, group).toEqual([])
    }
  })

  it('is all that is said where nobody can tell how long the text was meant to be', () => {
    for (const text of ['C4:1*4', 'C4:x D4', 'C4 ?']) {
      const { value, issues } = readNotes(text, section(2))
      expect(value, text).toEqual([])
      expect(
        issues.map(({ kind }) => kind),
        text,
      ).toEqual(['wrong'])
    }
  })

  it('leaves the bars after a length nobody can read uncounted, until one is written again', () => {
    // Eighths, all of them: with beats in their place the second bar would hold eight.
    const eighths = 'D4 E4 F4 G4 A4 B4 C5'
    for (const first of [
      'C4:8n',
      'C4:1/2:1',
      '[C4:0.5 E4:0.5]',
      'C4(0.5)',
      '[C4 E4](0.5)',
      'C4 :0.5',
    ]) {
      const { issues } = readNotes(`${first} ${eighths} | C4 ${eighths} | C4:5`, section(3))
      expect(
        issues.map(({ kind, bar }) => [kind, bar]),
        first,
      ).toEqual([
        ['wrong', 1],
        ['wrong', 3],
      ])
    }
    // A word that is no note says nothing of a length.
    const word = readNotes(`C4:0.5 hello ${eighths} | C4 ${eighths} D4`, section(2))
    expect(word.issues.map(({ bar }) => bar)).toEqual([1, 2])
  })

  it('is near to nothing when it is a word', () => {
    for (const word of [
      ...['hello', 'world', 'Chorus', 'piano', 'forte', 'Bar', 'end', 'fade', 'J4', '?', '999'],
    ]) {
      const { issues } = readNotes(`${word}:4`, section(1))
      expect(issues, word).toHaveLength(1)
      expect(issues[0].near, word).toBeUndefined()
    }
  })

  it('is wrong and quoted when nothing is near', () => {
    for (const text of [
      ...['hello', '128:4', 'C4:0', 'C4:-1', 'C4:x', 'C4:', 'C4:1/0', 'C4:1:2', 'C4@0', 'C4@128'],
      ...['C4@1.5', 'C4@x', '[]', '[C4:2 E4:2]', '[C4 r]:4', '[C4 E4]x', ':2', '~', '%'],
      ...['C4:2->E4:2', 'C4:1-E4:1', 'C4@x@y'],
    ]) {
      const { issues } = readNotes(text, section(4))
      expect(issues.filter(({ kind }) => kind === 'wrong').length, text).toBe(1)
      expect(issues[0].message, text).toContain(JSON.stringify(text.split(' ')[0]).slice(1, 3))
    }
  })

  it('is told which marks there are where it has one that is none', () => {
    for (const mark of ['loud', 'sfz', 'pppp', 'fp', 'FF', 'toString']) {
      for (const text of [`C4:4@${mark}`, `[C4 E4]:4@${mark}`]) {
        expect(readNotes(text, section(1)).issues).toEqual([
          {
            kind: 'wrong',
            bar: 1,
            message: `"${text}" has a level that is no whole number from 1 to 127 and no mark from ppp to fff, as in C4@80 or C4@mf`,
          },
        ])
      }
    }
  })

  it('is wrong where a bracket has no other half or a group no count it can have', () => {
    for (const text of [
      ...['(C4:4', 'C4:4)', '[C4 E4:4', 'C4]:4', '(C4:1)*0', '(C4:1)*65', '(C4:1)*', '(C4:1)x2'],
      ...['(C4:1):2', '(C4:1)*2.5'],
    ]) {
      const { issues } = readNotes(text, section(64))
      expect(stops(issues), text).toBe(true)
      expect(issues[0].message.length, text).toBeGreaterThan(15)
      expect(issues[0].bar, text).toBe(1)
    }
  })

  it('is all said at once, each with its bar', () => {
    const { issues } = readNotes('C4:4 | D:2 H4:2 | E4:5 | F4:3 | G4:4@200', section(5))
    expect(issues.map(({ kind, bar }) => [kind, bar])).toEqual([
      ['wrong', 2],
      ['wrong', 2],
      ['wrong', 3],
      ['wrong', 5],
      ['mended', 4],
    ])
  })

  it('is all said at once where a group is broken as well', () => {
    const after = '| E4:5 | F4:3 | H4:4'
    for (const text of ['(C4:1 D4:1)x2', '(C4:4', 'C4:4)', 'C4:1)*4', '((C4:1)*2)*65']) {
      const { value, issues } = readNotes(`${text} ${after}`, section(4))
      expect(value, text).toEqual([])
      expect(
        issues.map(({ kind, bar }) => [kind, bar]),
        text,
      ).toEqual([
        ['wrong', 1],
        ['wrong', 2],
        ['wrong', 4],
      ])
      expect(said({ value, issues }), text).toMatch(/5 beats where 4 fit/)
    }
    // Chords in the brackets of a group: nobody can tell how long that bar was meant to be.
    const chords = readNotes('(C4 E4 G4):1 (D4 F4 A4):3 | E4:5', section(2))
    expect(chords.issues.map(({ kind, bar }) => [kind, bar])).toEqual([
      ['wrong', 1],
      ['wrong', 1],
      ['wrong', 2],
    ])
    // Without a bar line there is no bar to count, and a run may be longer than one.
    expect(readNotes('(C4:3 D4:3)x2', section(4)).issues).toHaveLength(1)
  })

  it('is listed twenty at a time at most, and the last says how many more there are', () => {
    const { issues } = readNotes(Array.from({ length: 30 }, () => 'D:4').join(' | '), section(30))
    expect(issues).toHaveLength(20)
    expect(issues[19].message).toContain('11 more')
    // What is wrong comes before what was mended, so it is never among those left out unsaid.
    const short = Array.from({ length: 30 }, () => 'D4:3').join(' | ')
    const mixed = readNotes(`${short} | D:4`, section(31)).issues
    expect(mixed).toHaveLength(20)
    expect(mixed[0]).toMatchObject({ kind: 'wrong', bar: 31 })
    expect(mixed[19]).toMatchObject({ kind: 'mended' })
    expect(issues[19].kind).toBe('wrong')
  })

  it('is answered in words when it is no text', () => {
    for (const given of [60, null, undefined, {}, ['C4:1'], true]) {
      const { value, issues } = readNotes(given as string, section(1))
      expect(value).toEqual([])
      expect(stops(issues)).toBe(true)
      expect(issues[0].message).toContain('C4')
    }
  })

  it('says that a text with nothing in it plays nothing', () => {
    for (const text of ['', ' \n ', '()']) {
      const { value, issues } = readNotes(text, section(2))
      expect(value).toEqual([])
      expect(issues.map(({ kind }) => kind)).toEqual(['mended'])
    }
    // Bars of rest are written, and nothing to mend.
    expect(readNotes('| | |', section(2))).toEqual({ value: [], issues: [] })
  })
})

describe('how much a text can grow to', () => {
  const nest = (depth: number, inside: string, after = ''): string =>
    '('.repeat(depth) + inside + `)${after}`.repeat(depth)

  it('is groups eight deep, sixty-four times and 20,000 notes', () => {
    expect(readNotes(nest(8, 'C4:4'), section(1)).issues).toEqual([])
    expect(stops(readNotes(nest(9, 'C4:4'), section(1)).issues)).toBe(true)
    expect(readNotes('((C4:1/16)*64)*64', section(64)).value).toHaveLength(4096)
    const many = readNotes('(((C4:1/64)*64)*64)*8', section(128))
    expect(many.issues.map(({ kind }) => kind)).toEqual(['wrong'])
    expect(said(many)).toContain('20,000')
    expect(many.value).toEqual([])
  })

  it('is refused at once when it is too much', () => {
    const began = process.cpuUsage()
    for (const text of [
      nest(8, 'C4', '*64'),
      nest(8, 'r', '*64'),
      nest(8, '|', '*64'),
      nest(8, '', '*64'),
      nest(50_000, 'C4', '*64'),
      '('.repeat(100_000),
      ')'.repeat(100_000),
      '['.repeat(100_000),
      '((C4)*64)*64 '.repeat(8000),
      'C4:4 | '.repeat(15_000),
      `[${'C4 '.repeat(33_000)}]`,
      'x'.repeat(100_000),
      '1'.repeat(100_000),
      `C4:${'9'.repeat(100_000)}`,
      '| '.repeat(50_000),
      ' '.repeat(100_000),
      'D4:3~ | '.repeat(12_000),
    ]) {
      const { value, issues } = readNotes(text, section(8))
      expect(issues.length).toBeLessThanOrEqual(20)
      expect(value.length).toBeLessThanOrEqual(20_000)
    }
    // What this process worked, whatever else the machine was doing.
    const { user, system } = process.cpuUsage(began)
    expect((user + system) / 1e6).toBeLessThan(2)
  })

  it('holds for what a section repeats', () => {
    const dense = readNotes('((C4:1/64)*64)*4', section(400))
    expect(dense.issues.map(({ kind }) => kind)).toEqual(['wrong'])
    expect(said(dense)).toContain('20,000')
  })
})

describe('notes with no place in a section yet', () => {
  it('are as long as their notes and rests, and nothing is added or repeated', () => {
    const { value, issues } = readPhrase('r:0.5 D4:1 [F4 A4]:1.5@80 r:2', 4)
    expect(issues).toEqual([])
    expect(value.beats).toBe(5)
    expect(value.notes.map(({ beat, beats, note }) => [beat, beats, note])).toEqual([
      [0.5, 1, 62],
      [1.5, 1.5, 65],
      [1.5, 1.5, 69],
    ])
  })

  it('go up to whole bars where they are written in bars, each held to its beats', () => {
    const { value, issues } = readPhrase('D4:2 E4:1 | F4:3~ | F4:1', 3)
    expect(value.beats).toBe(9)
    expect(value.notes.map(({ beat, beats }) => [beat, beats])).toEqual([
      [0, 2],
      [2, 1],
      [3, 4],
    ])
    expect(issues).toEqual([
      {
        kind: 'mended',
        bar: 3,
        message: 'holds 1 beat where 3 fit, so a rest of 2 was added at its end: "F4:1"',
      },
    ])
    const long = readPhrase('D4:2 E4:2 | F4:3', 3).issues
    expect(long.map(({ kind, bar }) => [kind, bar])).toEqual([['wrong', 1]])
    // A note that is held through two bars is two of them.
    expect(readPhrase('D4:6 | F4:3', 3)).toMatchObject({ issues: [], value: { beats: 9 } })
  })

  it('rest in a bar that is left empty, and are told so where a note before it could fill it', () => {
    // Two bars of a note and one of rest, and the same again: there is no section to say that it is too long.
    const { value, issues } = readPhrase('G1:8 | | D2:8 | |', 4)
    expect(value.beats).toBe(24)
    expect(value.notes.map(({ beat, beats }) => [beat, beats])).toEqual([
      [0, 8],
      [12, 8],
    ])
    expect(issues).toEqual([
      {
        kind: 'mended',
        message:
          'comes to 6 bars, as an empty one is a rest here, also after a note that could fill it: with those left out it comes to 4',
      },
    ])
    // No note before these is long enough to fill them.
    expect(readPhrase('G1:4 | | D2:4', 4)).toMatchObject({ issues: [], value: { beats: 12 } })
  })

  it('say what cannot be read, and are none where a bracket is broken or there is no text', () => {
    const none = { notes: [], beats: 0 }
    const broken = readPhrase('(D4:1 E4:1', 4)
    expect(broken.value).toEqual(none)
    expect(broken.issues.map(({ kind }) => kind)).toEqual(['wrong'])
    expect(readPhrase('', 4)).toEqual({
      value: none,
      issues: [{ kind: 'mended', message: 'holds no notes, so nothing is played' }],
    })
    const given = readPhrase(7 as unknown as string, 4)
    expect(given.value).toEqual(none)
    expect(given.issues[0].message).toContain('7 stands where notes should')
    expect(readPhrase('H4:1', 4).issues[0]).toMatchObject({ kind: 'wrong', bar: 1 })
  })
})

describe('an exact list of notes', () => {
  it('reads entries as lists and as objects, once and in order of time', () => {
    const reading = readNoteList(
      [
        [2, 0.5, 'F#4', 100],
        { at: 0, beats: 1.5, note: 60 },
        { at: 3.5, beats: 8, note: 'Bb3', velocity: 127 },
        [2, 1, '48'],
      ],
      section(1),
    )
    expect(reading.issues).toEqual([])
    expect(reading.value).toEqual([
      { beat: 0, beats: 1.5, note: 60, velocity: VELOCITY.plain },
      { beat: 2, beats: 0.5, note: 66, velocity: 100 / 127 },
      { beat: 2, beats: 1, note: 48, velocity: VELOCITY.plain },
      // It rings past the end of the section, and no bar is repeated.
      { beat: 3.5, beats: 8, note: 58, velocity: 1 },
    ])
    expect(readNoteList([[0, 1, 60]], section(8)).value).toHaveLength(1)
  })

  it('lists each mistake with the number of its entry', () => {
    const { issues } = readNoteList(
      [
        [0, 1, 60],
        [16, 1, 60],
        [-1, 1, 60],
        [0, 0, 60],
        [0, '1', 60],
        [null, 1, 60],
        [0, 1, 'D'],
        [0, 1, 128],
        [0, 1, 60.5],
        [0, 1, 60, 0],
        [0, 1],
        { at: 0, beats: 1, note: 60, velocty: 90 },
        { at: 0, note: 60 },
        'C4:1',
        null,
      ],
      section(4),
    )
    expect(issues.every(({ kind }) => kind === 'wrong')).toBe(true)
    expect(issues.map(({ message }) => Number(/entry (\d+)/.exec(message)?.[1]))).toEqual([
      2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    ])
    // Who counts the first beat as 1 puts the last one here.
    expect(issues[0].message).toMatch(/beat 16.*ends at 16.*from 0/)
    expect(issues[5].near).toEqual(['D4'])
    expect(issues[10].near?.[0]).toBe('velocity')
  })

  it('may begin in a pickup, and no sooner', () => {
    expect(readNoteList([[-1, 1, 60]], section(1, 4, 1)).issues).toEqual([])
    expect(stops(readNoteList([[-1.5, 1, 60]], section(1, 4, 1)).issues)).toBe(true)
  })

  it('has what begins less than a hundredth of a beat before it begin with it, and says so once', () => {
    const { value, issues } = readNoteList(
      [
        [-0.003, 1, 60],
        [-0.009, 1, 64],
        [2, 1, 62],
      ],
      section(1),
    )
    expect(value.map(({ beat }) => beat)).toEqual([0, 0, 2])
    expect(issues.map(({ kind, message }) => [kind, message])).toEqual([
      [
        'mended',
        'what begins less than 0.01 beats before the section was taken to begin with it: 2 notes',
      ],
    ])
    const early = readNoteList([[-1.003, 1, 60]], section(1, 4, 1))
    expect(early.value.map(({ beat }) => beat)).toEqual([-1])
    expect(stops(readNoteList([[-0.01, 1, 60]], section(1)).issues)).toBe(true)
  })

  it('mends a share of full, and takes 1 for full beside one', () => {
    const reading = readNoteList(
      [
        [0, 1, 60, 0.5],
        [1, 1, 60, 1],
      ],
      section(1),
    )
    expect(reading.issues.map(({ kind }) => kind)).toEqual(['mended'])
    expect(reading.value.map(({ velocity }) => velocity)).toEqual([0.5, 1])
  })

  it('takes 1 for the softest where no share stands beside it, and says so once', () => {
    const softest = [
      {
        kind: 'mended',
        message: 'a velocity of 1 was read as the softest there is, 1 of 127: for full write 127',
      },
    ]
    const ones = readNoteList(
      [0, 1, 2].map((at) => [at, 1, 60, 1]),
      section(1),
    )
    expect(ones.value.map(({ velocity }) => velocity)).toEqual([1 / 127, 1 / 127, 1 / 127])
    expect(ones.issues).toEqual(softest)
    const among = readNoteList(
      [[0, 1, 60, 90], { at: 1, beats: 1, note: 60, velocity: 1 }],
      section(1),
    )
    expect(among.value.map(({ velocity }) => velocity)).toEqual([90 / 127, 1 / 127])
    expect(among.issues).toEqual(softest)
    expect(readNoteList([[0, 1, 60, 127]], section(1)).issues).toEqual([])
    expect(readNoteList([[0, 1, 60, 2]], section(1)).issues).toEqual([])
  })

  it('answers in words when it is no list', () => {
    for (const given of ['C4:1', 7, null, undefined, {}]) {
      const { value, issues } = readNoteList(given, section(1))
      expect(value).toEqual([])
      expect(stops(issues)).toBe(true)
    }
    expect(stops(readNoteList(Array(20_001).fill([0, 1, 60]), section(1)).issues)).toBe(true)
  })
})
