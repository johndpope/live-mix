import { describe, expect, it } from 'vitest'
import { type BarShape, type LaidWord, type Reading, readWords, VELOCITY } from '../music'
import { type Cutting, holdsSpan, inOneWord, spanWords } from '../piece/spans'

/** Eight beats in four seconds. */
const BREAK: Cutting = { name: '"break"', seconds: 4, perSecond: 2, loop: true }
/** Twenty seconds of playing with no beat, in a piece at 90. */
const FLUTE: Cutting = { name: '"flute"', seconds: 20, perSecond: 1.5, loop: false }

type Piece = [from: number, to: number | undefined, beat: number, beats: number, loose?: true]

/** What a text says: the pieces it is read into, and what is said of it. */
function read(
  text: string,
  cutting: Cutting,
  shape: Omit<BarShape, 'bars'> & { bars?: number } = { beatsPerBar: 4, bars: 2 },
): { pieces: Piece[]; said: string; reading: Reading<LaidWord[]> } {
  const { words, spans, said } = spanWords(cutting)
  const reading = readWords(text, shape, words)
  return {
    reading,
    pieces: reading.value.map(({ note, beat, beats, loose }) => {
      const { from, to } = spans[note]
      return loose ? [from, to, beat, beats, true] : [from, to, beat, beats]
    }),
    said: [...reading.issues.map(({ message }) => message), ...said].join('\n'),
  }
}

describe('the pieces of a loop', () => {
  it('are each as long as the beats they hold, one after the other', () => {
    expect(read('0-4 0-2 2-4', BREAK)).toMatchObject({
      pieces: [
        [0, 4, 0, 4],
        [0, 2, 4, 2],
        [2, 4, 6, 2],
      ],
      said: '',
    })
  })

  it('go backwards where they end before they begin, and go by parts of a beat', () => {
    expect(read('4-2 1/2-1.5 .5-1 r | 0-4', BREAK)).toMatchObject({
      pieces: [
        [4, 2, 0, 2],
        [0.5, 1.5, 2, 1],
        [0.5, 1, 3, 0.5],
        [0, 4, 4, 4],
      ],
      said: expect.stringContaining('holds 4.5 beats where 4 fit') as string,
    })
  })

  it.each(['-', '–', '—', '..', '...', '…'])('are written with %j from place to place', (to) => {
    const { pieces, said } = read(`4${to}8 0.5${to}0.75:4`, BREAK)
    expect(pieces).toEqual([
      [4, 8, 0, 4],
      [0.5, 0.75, 4, 4],
    ])
    expect(said).toBe('')
  })

  it('have a length of their own where one is written, for that one alone', () => {
    const { pieces, said } = read('0-4:1 4-8:1 0-1 r | 0-2:3 6-8:1', BREAK)
    expect(said).toBe('')
    expect(pieces).toEqual([
      [0, 4, 0, 1],
      [4, 8, 1, 1],
      [0, 1, 2, 1],
      [0, 2, 4, 3],
      [6, 8, 7, 1],
    ])
  })

  it('go on from a place alone for a beat, or for the length after it', () => {
    expect(read('0 0 2:2 | 4:4', BREAK)).toMatchObject({
      pieces: [
        [0, undefined, 0, 1],
        [0, undefined, 1, 1],
        [2, undefined, 2, 2],
        [4, undefined, 4, 4],
      ],
      said: '',
    })
  })

  it('are in groups, at levels and after a pickup as notes are, and fill their section', () => {
    const { reading, pieces, said } = read('6-8 | (0-1@40 2-3@f)*2', BREAK, {
      ...{ beatsPerBar: 4, bars: 2, pickup: 2 },
    })
    expect(pieces).toEqual([
      [6, 8, -2, 2],
      ...[0, 2, 4, 6].flatMap((beat): Piece[] => [
        [0, 1, beat, 1],
        [2, 3, beat + 1, 1],
      ]),
    ])
    expect(reading.value.slice(0, 3).map(({ velocity }) => velocity)).toEqual([
      VELOCITY.plain,
      40 / 127,
      96 / 127,
    ])
    expect(said).toContain('1 bar repeats to fill 2')
  })

  it('have silence between them where a rest is written, by any of its signs', () => {
    const { pieces, said } = read('0-1 r:2 2-3 | 0-2 - 2-3', BREAK)
    expect(pieces.map(([from, , beat]) => [from, beat])).toEqual([
      [0, 0],
      [2, 3],
      [0, 4],
      [2, 7],
    ])
    expect(said).toBe('"-" was read as a rest, which is written r')
  })

  it('are told by seconds too, with the sign at one end or at both', () => {
    expect(read('1s-2s 1-2s 2-4', BREAK).pieces).toEqual([
      [2, 4, 0, 2],
      [2, 4, 2, 2],
      [2, 4, 4, 2],
    ])
  })

  it('go round the end of the loop, which is said once', () => {
    const { pieces, said } = read('6-10 12-14 14-16', BREAK)
    expect(pieces).toEqual([
      [6, 10, 0, 4],
      [12, 14, 4, 2],
      [14, 16, 6, 2],
    ])
    expect(said).toBe(
      '"6-10" goes past the end of "break", which holds 8 beats, and goes round there',
    )
    expect(read('0-8', BREAK).said).toBe('')
    expect(read('10-6', BREAK).said).toContain('"10-6" goes past the end')
    expect(read('9:4', BREAK).said).toContain('"9" goes past the end')
    // One that goes round once from a little further in is all of the loop, as it was meant.
    expect(read('.06-8.06', BREAK).said).toBe('')
    expect(read('.06-8.16', BREAK).said).toContain('goes past the end')
  })

  it('are as long as they are written where they have no section to fill', () => {
    const { pieces, said } = read('0-1 2-3:.5', BREAK, { beatsPerBar: 4 })
    expect(pieces).toEqual([
      [0, 1, 0, 1],
      [2, 3, 1, 0.5],
    ])
    expect(said).toBe('')
  })

  it('are written as text, and as nothing else', () => {
    const { issues } = readWords(['0-4'], { beatsPerBar: 4, bars: 2 }, spanWords(BREAK).words)
    expect(issues.map(({ message }) => message)).toEqual([
      'a list of 1 stands where pieces should: they are text as in "0-4 4-8"',
    ])
  })

  it.each([
    [
      '0-4 reversed r2',
      '"reversed" is no piece of "break": 0-4 is the one from beat 0 to beat 4 of it, 4-0 the same backwards, and r:2 a rest of two beats',
    ],
    ['0-4 1/0', '"1/0" is no piece of "break"'],
    ['3-3 r:3', '"3-3" has no length: it ends where it begins'],
    ['0-4 99999999999999999999', '"99999999999999999999" is no piece of "break"'],
    ['0-4 x 2', '"x 2" stands alone, and belongs right after a group, as in (0-4 4-8)*2'],
    ['0-4 * 2', '"* 2" stands alone, and belongs right after a group, as in (0-4 4-8)*2'],
    ['x 0-4', '"x" is no piece of "break"'],
    ['0-4~ 4-8', 'a piece that goes on is written as one, as in 0-8'],
    ['0-4 4-8*2', 'only a group can, as in (0-4 4-8)*2'],
    ['0-4 :2', '":2" stands alone, and belongs right after a piece, as in 0-4:2'],
    ['0-4 @80', 'belongs right after a piece, as in 0-4@80'],
    ['0-4:0', 'has a length that is no number of beats over 0, as in 0-4:1.5 or 0-4:1/3'],
    ['0-4@900', 'as in 0-4@80 or 0-4@mf'],
    ['0-4:2:3', 'cannot be read to its end: after a piece stand its length and how hard it is'],
    ['0-6 | 0-4', 'holds 6 beats where 4 fit: "0-6", and a piece takes the beats it holds'],
    ['', 'holds no pieces, so nothing is played'],
  ])('says what is the matter with %j', (text, message) => {
    expect(read(text, BREAK).said).toContain(message)
  })

  it.each([
    [
      '0-4 ~ 4-8',
      'the ~ of "~" is a tie, which is for notes: a piece that goes on is written as one, as in 0-8',
    ],
    [
      '0-4~@50 4-8',
      'the ~ of "0-4~@50" is a tie, which is for notes: a piece that goes on is written as one, as in 0-8',
    ],
    [
      '(0-4 4-8):2',
      '"):2" ends a group: after it stands * and how often it is played, 1 to 64, as in (0-4 4-8)*2',
    ],
  ])('have neither ties nor chords, and none is offered for %j', (text, message) => {
    expect(read(text, BREAK).said).toBe(message)
  })

  it.each([
    ['[0-4, 4-8] [0-2]', '"[0-4, 4-8]" is written as a chord is'],
    ['[[0,4],[4,8]]', '"[" is written as a chord is'],
    ['0-4], [4-8]', 'a ] closes no ['],
  ])('stand in no brackets, which is said once of %j', (text, message) => {
    expect(read(text, BREAK).said).toBe(
      `${message}: pieces one after the other are written without any, as in 0-4 4-8, and those that sound together are rows of their own in a list, as in ["0-4", "4-8"]`,
    )
  })
})

describe('the pieces of a recording with no beat', () => {
  it('are in seconds, take whole beats and last for as long as they do', () => {
    // Three seconds are four and a half beats, and one is one and a half.
    expect(read('1.5s-4.5s 6s-7s', FLUTE)).toMatchObject({
      pieces: [
        [1.5, 4.5, 0, 5, true],
        [6, 7, 5, 2, true],
      ],
      said: expect.stringContaining('holds 7 beats, so a rest of 1 was added') as string,
    })
  })

  it('take no beat more where they last for whole ones, as near as seconds say it', () => {
    // Two seconds between these two are three beats and a few parts in a million billion.
    expect(read('2.4s-4.4s 5s-6s:1', FLUTE).pieces).toMatchObject([
      [2.4, 4.4, 0, 3, true],
      [5, 6, 3, 1],
      [2.4, 4.4, 4, 3, true],
      [5, 6, 7, 1],
    ])
  })

  it('may last longer than the section where they are the last of it', () => {
    const { pieces, said } = read('0s-2s 10s-20s', FLUTE)
    expect(pieces.map(([from, to, beat]) => [from, to, beat])).toEqual([
      [0, 2, 0],
      [10, 20, 3],
    ])
    expect(said).toBe('')
  })

  it('are too many where one of them would begin after the section', () => {
    // Six seconds are nine beats, where there are eight.
    const { pieces, said } = read('0s-6s 6s-7s', FLUTE)
    expect(pieces).toEqual([])
    expect(said).toBe('holds 11 beats, which is 3 bars where the section has 2')
  })

  it('are let go at the end of the section where they come again and have no room there', () => {
    // Six seconds are nine beats, which are three bars and leave one for the second time.
    const { pieces, said } = read('0s-6s', FLUTE, { beatsPerBar: 4, bars: 4 })
    expect(pieces).toEqual([
      [0, 6, 0, 9, true],
      [0, 6, 12, 4],
    ])
    expect(said).toBe('3 bars repeat to fill 4, the last time cut off after 1')
    // Those that are over by then last for as long as they do.
    const last = read('0s-2s | 10s-16s', FLUTE, { beatsPerBar: 4, bars: 5 }).pieces
    expect(last.map(([, , beat, beats, loose]) => [beat, beats, loose])).toEqual([
      [0, 3, true],
      [4, 9, true],
      [16, 3, true],
    ])
  })

  it('take as many bars as they need where they stand alone between bar lines', () => {
    const { pieces, said } = read('0s-3s | 4s-5s', FLUTE, { beatsPerBar: 4, bars: 3 })
    expect(pieces.map(([from, , beat]) => [from, beat])).toEqual([
      [0, 0],
      [4, 8],
    ])
    expect(said).toBe('')
  })

  it('leave a bar empty that they go on through', () => {
    const shape = { beatsPerBar: 4, bars: 3 }
    // Three seconds are four and a half beats, so the first goes on into the second bar.
    const filled = read('0s-3s | | 4s-5s', FLUTE, shape)
    expect(filled).toMatchObject(read('0s-3s | 4s-5s', FLUTE, shape))
    expect(filled.said).toBe('')
    expect(read('0s-1s | | 4s-5s', FLUTE).said).toBe(
      'holds 3 bars where the section has 2, and an empty one is a rest, unless the piece before it is long enough to fill it, as in 1.5s-4s:8 | |',
    )
  })

  it('are let go where a length is written, and go on from a place alone', () => {
    expect(read('0s-10s:2 12.5s:6', FLUTE)).toMatchObject({
      pieces: [
        [0, 10, 0, 2],
        [12.5, undefined, 2, 6],
      ],
      said: '',
    })
  })

  it.each([
    ['0-4', '"0-4" counts beats, and "flute" has none: in seconds it is written 0s-4s'],
    ['12', '"12" counts beats, and "flute" has none: in seconds it is written 12s'],
    ['18s-21s', '"18s-21s" goes past the end: "flute" is 20 s long'],
    ['18s-20.1s', '"18s-20.1s" goes past the end: "flute" is 20 s long'],
    ['21s:2', '"21s" begins after the end: "flute" is 20 s long'],
    ['20s', '"20s" begins after the end: "flute" is 20 s long'],
    ['4s-21s:2', '"4s-21s" goes past the end'],
    [
      'verse',
      '"verse" is no piece of "flute": 1.5s-4s is the one from 1.5 to 4 seconds into it, 4s-1.5s the same backwards, and r:2 a rest of two beats',
    ],
  ])('says what is the matter with %j', (text, message) => {
    expect(read(text, FLUTE).said).toContain(message)
  })

  it('may be told to end a hair after the recording does', () => {
    expect(read('18s-20.04s', FLUTE).said).not.toContain('past the end')
  })
})

describe('a text that stands alone', () => {
  it.each([
    ...['0-4', '0-4 4-8', 'r 2-4:1', '(0-4)*2', '1.5s-4s', '4–0@80', '0..4', '| 1/2-1 |'],
    'C4 0-4',
  ])('holds a piece in %j', (text) => expect(holdsSpan(text)).toBe(true))

  it.each(['1.5s', 'r 2s:4', '0s - 4s', '0 s to 4 s', '(3sec@80)*2', '500ms-900ms', '2 Seconds'])(
    'holds a piece in %j, since no note is counted in seconds',
    (text) => expect(holdsSpan(text)).toBe(true),
  )

  it.each([
    'C4 D4',
    '60 64 67',
    'C-1:4',
    'x.x.',
    '0 4',
    'r:2',
    'A4-B4',
    '-4',
    '60 - 62',
    '2 steps',
    'C4:1s D4',
    'r:1s C4',
    '(E4:500ms)*2',
  ])('holds none in %j', (text) => expect(holdsSpan(text)).toBe(false))

  it.each(['0', '"0-4"', 'bar 1', 'kick', '-4', 'all', '[0, 4]', 'r Am', 'b0-4', 'rewind'])(
    'is meant as the pieces of a loop in %j, which plays no note',
    (text) => {
      expect(holdsSpan(text, true)).toBe(true)
      expect(holdsSpan(text)).toBe(false)
    },
  )

  it.each(['C4', 'c4:2 r', '[C4 E4]:2@80', 'r F#3', '(Bb2~)', 'r', 'r:4 | rest:2 r', '- - _', ''])(
    'is meant as none of a loop in %j, which names a note or nothing',
    (text) => expect(holdsSpan(text, true)).toBe(false),
  )

  it('is read with each piece in one word, which is said once', () => {
    expect(inOneWord('0 - 4 4 – 8:2 | 1.5s to 2s')).toEqual({
      text: '0-4 4-8:2 | 1.5s-2s',
      said: '"0 - 4" was read as 0-4, from one place to the other: a rest is written r',
    })
    // A line between two of them is a rest, and stays one.
    expect(inOneWord('0-4 - 4-8')).toEqual({ text: '0-4 - 4-8' })
    expect(inOneWord('0–4:2 4..8@80')).toEqual({ text: '0–4:2 4..8@80' })
  })

  it.each([
    ['0 -4', '0-4'],
    ['4- 0', '4-0'],
    ['2to4', '2-4'],
    ['0 s-2 s', '0s-2s'],
    ['0s – 2.5 sec', '0s-2.5s'],
    ['1 second to 2 seconds', '1s-2s'],
    ['0 .. 1/2 secs', '0-1/2s'],
  ])('has %j in one word, whatever is apart in it', (text, word) => {
    expect(inOneWord(`(${text}:2)*2`)).toEqual({
      text: `(${word}:2)*2`,
      said: `${JSON.stringify(text)} was read as ${word}, from one place to the other: a rest is written r`,
    })
  })
})
