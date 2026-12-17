// Whether a rhythm goes round: which bars of it come again, and how often. The
// rows are written here by hand, so what has to be counted in them can be
// counted by eye.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { timelineOf } from '../piece/clock'
import { type PartSound } from '../piece/format'
import { perform } from '../piece/perform'
import { figureOf, goesRound } from '../report/figure'
import { type FigureOutline } from '../report/types'
import { pieceOf, recording, STRICT } from './piece-support'

/** Two bars of seven strokes, and the same with another one before they come round. */
const TWO = 'x..x..x...x..... ..x...x...x.....'
const TURN = 'x..x..x...x..... ..x...x...x...x.'

/** The figure that the parts of a document play together, which is one part here. */
async function figureIn(document: JsonObject, ...sounds: readonly PartSound[]) {
  const piece = await pieceOf({ feel: STRICT, ...document }, ...sounds)
  const timeline = timelineOf(piece)
  return figureOf(perform(piece, timeline), timeline)
}

/** Chords that a part strikes in a rhythm, over eight bars unless it says otherwise. */
const chords = (rhythm: string, section: JsonObject = {}, play: JsonObject = {}): JsonObject => ({
  parts: { keys: 'tine-piano' },
  sections: {
    A: {
      ...{ bars: 8, chords: 'Am7 | Fmaj7 | Cmaj7 | G6', ...section },
      play: { keys: { follow: 'chords', rhythm, ...play } },
    },
  },
})

/** One note for each `x` of a row, as somebody writes it note by note: so many ms off its sixteenth, each its own. */
const noted = (row: string, off: (index: number) => number): JsonValue[] =>
  [...row.replace(/ /g, '')].flatMap((sign, step) =>
    // At 120 beats a minute a beat is half a second.
    sign === 'x' ? [[step / 4 + (2 * off(step)) / 1000, 0.25, 'C4', 90]] : [],
  )

const said = ({ bars, row, stretches, same, near }: FigureOutline): string =>
  `${bars}: ${row} ${same} (${near}) of ${stretches}`

describe('the figure of a part', () => {
  it('is what comes again, in so many of the stretches that the part plays in', async () => {
    expect(await figureIn(chords(TWO))).toEqual({
      ...{ bars: 2, row: 'x..x..x...x.....|..x...x...x.....' },
      ...{ stretches: 4, same: 4, near: 4, again: 4 },
    })
  })

  it('is still there where another stroke turns it round at the end of eight bars', async () => {
    const figure = await figureIn(chords(`${TWO} ${TWO} ${TWO} ${TURN}`, { bars: 16 }))
    expect(figure).toMatchObject({ bars: 2, stretches: 8, same: 6, near: 8 })
  })

  it.each<[what: string, rhythm: string, figure: string]>([
    ['one bar', 'x..x..x.', '1: x..x..x.x..x..x. 8 (8) of 8'],
    [
      'one bar, where the fourth is another one each time and comes later than eight bars',
      'x..x..x......... x..x..x......... x..x..x......... x..x............ ' +
        'x..x..x......... x..x..x......... x..x..x......... ..x...x...x.....',
      '1: x..x..x......... 6 (7) of 8',
    ],
    [
      'four, where one answers the other',
      `${TWO} x.....x..x...... x.....x..x..x...`,
      '4: x..x..x...x.....|..x...x...x.....|x.....x..x......|x.....x..x..x... 2 (2) of 2',
    ],
    [
      'three, for three sixteenths that run on over the bar lines',
      [...Array(128).keys()].map((step) => (step % 3 === 0 ? 'x' : '.')).join(''),
      '3: x..x..x..x..x..x|..x..x..x..x..x.|.x..x..x..x..x.. 3 (3) of 3',
    ],
    [
      'five, for five sixteenths that do so',
      [...Array(128).keys()].map((step) => (step % 5 === 0 ? 'x' : '.')).join(''),
      '5: x....x....x....x|....x....x....x.|...x....x....x..|..x....x....x...|.x....x....x.... 2 (2) of 2',
    ],
  ])('is the shortest that says it best: %s', async (_, rhythm, figure) => {
    const found = await figureIn(chords(rhythm))
    expect(found && said(found)).toBe(figure)
  })

  it.each([
    ...[7, 9, 11, 13, 15].map((cell) => [cell, cell]),
    // Five beats, and ten.
    ...[20, 40].map((cell) => [cell, 5]),
  ])(
    'is as long as a cell of %s sixteenths takes to begin on the one again: %s bars',
    async (cell, bars) => {
      const steps = [...Array(256).keys()].map((step) => ([0, 4].includes(step % cell) ? 'x' : '.'))
      const figure = await figureIn(chords(steps.join(''), { bars: 16 }))
      const stretches = Math.ceil(16 / bars)
      expect(figure).toMatchObject({ bars, stretches, same: stretches })
      expect(figure?.row.replace(/\|/g, '')).toBe(steps.slice(0, 16 * bars).join(''))
    },
  )

  it('is of four bars where those come again and the last of them is the first', async () => {
    const [first, second, third] = ['x..x..x...x.....', '..x...x...x.....', 'x.....x..x......']
    const rhythm = [first, second, third, first].join(' ')
    const { sections, ...song } = chords(rhythm, { bars: 4 })
    const figure = await figureIn({ ...song, sections, form: 'A A A' })
    expect(figure).toMatchObject({ bars: 4, stretches: 3, same: 3 })
  })

  it('is the one of each section where every one has its own, though they all begin alike', async () => {
    const [first, ...seconds] = [
      ...['x..x..x.........', '..x...x...x.....', 'x......x.....x..', '....x..x..x..x..'],
      '.x....x....x...x',
    ]
    const { parts, sections } = chords(`${first} ${seconds[0]}`, { bars: 4 })
    const { A } = sections as { A: JsonObject }
    const others = seconds.slice(1).map((second, n): [string, JsonObject] => {
      const keys = { follow: 'chords', rhythm: `${first} ${second}` }
      return ['BCD'[n], { ...A, play: { keys } }]
    })
    const song = { parts, sections: { A, ...Object.fromEntries(others) }, form: 'A B C D' }
    // Half of its bars are the first one, and each figure is there twice.
    expect(await figureIn(song)).toMatchObject({ bars: 2, stretches: 8, same: 2, again: 8 })
  })

  it('has a stroke more or less each time where a hand plays it so, and is the plain one all the while', async () => {
    const rows = [
      ...['x..x..x...x.....', 'x..x..x.........', 'x..x..x...x..x..', 'x.....x...x.....'],
      ...['x..x..x...x.....', 'x..xx.x...x.....', 'x..x......x.....', '...x..x...x.....'],
    ]
    const figure = await figureIn(chords(rows.join(' ')))
    expect(figure).toMatchObject({ bars: 1, row: rows[0], stretches: 8, same: 2, near: 8 })
    expect(figure && goesRound(figure)).toBe(true)
  })

  it('is the one that most of the others are near to, where no two are alike', async () => {
    const plain = 'x..x..x...x.....'
    const rows = [
      ...['x..x..x.........', 'x..x..x...x..x..', 'x.....x...x.....', plain],
      ...['x..xx.x...x.....', 'x..x......x.....', '...x..x...x.....', 'x..x..x...x...x.'],
    ]
    const figure = await figureIn(chords(rows.join(' ')))
    expect(figure).toMatchObject({ bars: 1, row: plain, stretches: 8, same: 1, near: 8 })
  })

  it('has not come back where one of its strokes lies somewhere else', async () => {
    const rows = [
      ...['x..x..x...x.....', 'x..x..x....x....', 'x...x.x...x.....', '.x.x..x...x.....'],
      ...['x..x...x..x.....', 'x..x..x.....x...', 'x..x.x....x.....', '..xx..x...x.....'],
    ]
    const figure = await figureIn(chords(rows.join(' ')))
    expect(figure).toMatchObject({ bars: 1, stretches: 8, same: 1, near: 1 })
  })

  it('has more in between where a hand adds to it, up to half as many strokes as its own', async () => {
    // Seven strokes, seven with three more, seven, and seven with four more.
    const rows = [
      TWO,
      'x.xx..x...x...x. ..x.x.x...x.....',
      TWO,
      'xx.x..x.x.x..... .xx...x...x..x..',
    ]
    const figure = await figureIn(chords(rows.join(' ')))
    expect(figure).toMatchObject({ bars: 2, stretches: 4, same: 2, near: 3 })
    expect(figure && goesRound(figure)).toBe(true)
    // Two strokes and then six. The fifth bar has two more than the first, which is as many again.
    const ends = `${'x.....x......... x..x..x..x..x.x. '.repeat(2)}x..x..x..x......`
    expect(await figureIn(chords(ends, { bars: 5 }))).toMatchObject({
      ...{ bars: 2, stretches: 3, same: 2, near: 2 },
    })
  })

  it('is no verse, whose five bars come again at once', async () => {
    const verse = [
      ...['x.....x...x.....', '...x....x....x..', '..x..x.......x..', 'x......x.....x..'],
      '....x..x...x....',
    ]
    const figure = await figureIn(chords(`${verse.join(' ')} `.repeat(3).trim(), { bars: 15 }))
    expect(figure).toMatchObject({ bars: 1, stretches: 15, same: 3 })
    // Nor where each is a section that ends as it began: the first bar of four is not all of them.
    const { parts, sections } = chords([...verse.slice(0, 4), verse[0]].join(' '), { bars: 5 })
    const round = await figureIn({ parts, sections, form: 'A A A' })
    expect(round).toMatchObject({ bars: 1, stretches: 15, same: 6 })
  })

  it('has as many bars as it says, where all that comes again is the last bar of each section', async () => {
    const free = [
      ...['x.....x...x.....', '...x....x....x..', '..x..x.......x..', 'x......x.....x..'],
      ...['....x..x...x....', 'x..x.......x....', '..x......x..x...', '.x....x...x.....'],
    ]
    const [last] = TWO.split(' ')
    const { parts } = chords(last)
    const sections = [...'ABCD'].map((name, n) => {
      const rhythm = [...free.slice(2 * n, 2 * n + 2), last].join(' ')
      return [name, { bars: 3, chords: 'Am7', play: { keys: { follow: 'chords', rhythm } } }]
    })
    const song = { parts, sections: Object.fromEntries(sections) as JsonObject, form: 'A B C D' }
    expect(await figureIn(song)).toMatchObject({ bars: 1, row: last, stretches: 12, same: 4 })
  })

  it('is no verse, whose eight bars only come again after eight others', async () => {
    const verse = [
      ...['x.....x...x.....', '...x....x....x..', '..x..x.......x..', 'x......x.....x..'],
      ...['....x..x...x....', 'x..x.......x....', '..x......x..x...', '.x....x...x.....'],
    ]
    const figure = await figureIn(chords(`${verse.join(' ')} `.repeat(3).trim(), { bars: 24 }))
    // Each of its bars is there three times, and each of the others in between is another one.
    expect(figure).toMatchObject({ bars: 1, stretches: 24, same: 3 })
    expect(figure && goesRound(figure)).toBe(false)
  })

  it('is counted where the part plays, and not where it rests', async () => {
    const figure = await figureIn(chords(`${TWO} ${'.'.repeat(32)}`))
    expect(figure).toMatchObject({ bars: 2, stretches: 2, same: 2 })
  })

  it('is counted in some of the bars alone, and in what stands in a stretch with one of them', async () => {
    const piece = await pieceOf({ feel: STRICT, ...chords(TWO) })
    const timeline = timelineOf(piece)
    const parts = perform(piece, timeline)
    expect(figureOf(parts, timeline, new Set([2, 3]))).toMatchObject({ bars: 2, stretches: 2 })
    expect(figureOf(parts, timeline, new Set())).toBeUndefined()
  })

  it('is told of what never comes again too: a bar of it, once', async () => {
    const free = 'x.....x..x...... ...x....x....x.. ..x..x.......x.. x......x...x....'
    expect(await figureIn(chords(free, { bars: 4 }))).toMatchObject({
      bars: 1,
      stretches: 4,
      same: 1,
    })
  })

  it('has no strokes in what is held, and none in a piece of a recording', async () => {
    const held = {
      parts: { a: 'drone' },
      sections: { A: { bars: 8, play: { a: { hold: 'C2' } } } },
    }
    expect(await figureIn(held)).toBeUndefined()
    const loop = { tempo: 120, beats: 8, seconds: 4, hits: true }
    const cut = { parts: { a: 'break' }, sections: { A: { bars: 8, play: { a: '0-2 r:2' } } } }
    expect(await figureIn(cut, recording('break', { seconds: 4, loop }))).toBeUndefined()
  })
})

describe('a figure', () => {
  const its = (more: Partial<FigureOutline>): FigureOutline => ({
    ...{ bars: 1, row: 'x..x..x...x.....', stretches: 8, same: 1, near: 1, again: 0 },
    ...more,
  })

  it.each<[what: string, more: Partial<FigureOutline>, isTold: boolean]>([
    ['is the very same in more than half of it', { same: 5, near: 5 }, true],
    ['is that in half of it', { same: 4, near: 4 }, false],
    ['is that of the bar beside it in more than half of it', { same: 3, near: 3, again: 5 }, true],
    ['is there but for one stroke in three quarters of it', { near: 6 }, true],
    ['is there but for one stroke in less than that', { same: 2, near: 5 }, false],
    ['is there once, in all that there is', { stretches: 1 }, false],
  ])('goes round or not where it %s', (_, more, isTold) => {
    expect(goesRound(its(more))).toBe(isTold)
  })
})

describe('a stroke lies where a listener counts it', () => {
  const its = async (document: JsonObject): Promise<string | undefined> => {
    const figure = await figureIn(document)
    return figure && said(figure)
  }
  const PLAIN = '2: x..x..x...x.....|..x...x...x..... 4 (4) of 4'
  /** As much as a hand can be early or late, in ms: another way each time, and never before the first beat. */
  const off = (step: number): number => (step === 0 ? 12 : ((step * 37) % 61) - 30)

  it('whether a hand is early or late there, by how much a hand can be', async () => {
    const notes = noted(TWO.repeat(4).replace(/ /g, ''), off)
    const late = {
      parts: { keys: 'tine-piano' },
      sections: { A: { bars: 8, play: { keys: { notes } } } },
    }
    expect(await its(late)).toBe(PLAIN)
  })

  it('where a hand is behind the beat all the while, and strays there', async () => {
    // From 34 to 74 ms late, where a sixteenth lasts 125.
    const notes = noted(TWO.repeat(4).replace(/ /g, ''), (step) => 34 + ((step * 37) % 41))
    const behind = {
      parts: { keys: 'tine-piano' },
      sections: { A: { bars: 8, play: { keys: { notes } } } },
    }
    expect(await its(behind)).toBe(PLAIN)
    // A twelfth of a beat late, the sixteenth behind each beat lies on a third of it.
    const row = '.x..xx...x..xx..'
    const third = noted(row.repeat(8), () => 500 / 12)
    const near = {
      parts: { keys: 'tine-piano' },
      sections: { A: { bars: 8, play: { keys: { notes: third } } } },
    }
    expect(await its(near)).toBe(`1: ${row} 8 (8) of 8`)
  })

  it.each<[what: string, more: JsonObject]>([
    ['it swings', { feel: { ...STRICT, swing: 0.62, grid: 0.25 } }],
    ['it lies behind the beat and strays', { feel: { ...STRICT, late: 30, loose: 1 } }],
    ['a hand performs it', { performing: true }],
  ])('where %s', async (_, more) => {
    expect(await its({ ...chords(TWO), ...more })).toBe(PLAIN)
  })

  it('where the tempo moves', async () => {
    expect(await its(chords(TWO, { tempo: [96, 140] }))).toBe(PLAIN)
  })

  it('in thirds of a beat, where that is how it swings', async () => {
    const thirds = chords('x.x..x x..x.. x.x..x ......', {}, { step: 1 / 3 })
    expect(await its(thirds)).toBe('2: x.x..xx..x..|x.x..x...... 4 (4) of 4')
    // As a player has it who writes down what was played: a little less than a third late.
    const notes = [0, 1.63, 2, 3.65, 4, 5.62, 6].flatMap((beat) =>
      [0, 8, 16, 24].map((round) => [round + beat, 0.25, 'C4', 90]),
    )
    const written = {
      parts: { keys: 'tine-piano' },
      sections: { A: { bars: 8, play: { keys: { notes } } } },
    }
    expect(await its(written)).toBe('2: x....xx....x|x....xx..... 4 (4) of 4')
  })

  it('on the later of two steps where it is halfway between them, in every bar', async () => {
    // Thirds of a beat, and one stroke on the sixth of a beat before the last of them.
    const notes = [0, 2 / 3, 1, 5 / 3, 2, 2 + 1 / 6, 3, 11 / 3].flatMap((beat) =>
      Array.from({ length: 8 }, (_, bar) => [4 * bar + beat, 0.1, 'C4', 90]),
    )
    const document = {
      parts: { keys: 'tine-piano' },
      sections: { A: { bars: 8, play: { keys: { notes } } } },
    }
    expect(await its(document)).toBe('1: x.xx.xxx.x.x 8 (8) of 8')
  })

  it.each([2, 3, 5])(
    'in sixteenths where it strikes on the beat alone, late in %s ways by turns, which is as near to thirds',
    async (turns) => {
      // By up to 20 ms, where the errors of rounding speak for thirds.
      const notes = noted(
        'x...x...x...x...'.repeat(8),
        (step) => (24 / turns) * ((step / 4) % turns),
      )
      const document = {
        parts: { keys: 'tine-piano' },
        sections: { A: { bars: 8, play: { keys: { notes } } } },
      }
      expect(await its(document)).toBe('1: x...x...x...x... 8 (8) of 8')
    },
  )

  it.each<[meter: string, rhythm: string, figure: string]>([
    ['6/8', 'x..x..x.x...', '1: x..x..x.x... 8 (8) of 8'],
    ['7/8', 'x..x..x...x...', '1: x..x..x...x... 8 (8) of 8'],
    ['5/4', 'x..x..x...x...x..x..', '1: x..x..x...x...x..x.. 8 (8) of 8'],
  ])('in the bars of %s', async (meter, rhythm, figure) => {
    expect(await its(chords(rhythm, { meter, chords: 'Am7' }))).toBe(figure)
  })

  it('in the bar it is in, where the metre changes', async () => {
    const { parts, sections } = chords('x..x..x...x.....', { bars: 4 })
    // The first half of the others, and a bar by itself.
    const B = { bars: 1, meter: '2/4', play: { keys: 'C4:.75 C4 C4:.5' } }
    const both = { parts, sections: { ...(sections as JsonObject), B }, form: 'A B A' }
    expect(await figureIn(both)).toMatchObject({
      ...{ bars: 1, row: 'x..x..x...x.....' },
      ...{ stretches: 9, same: 8, near: 8 },
    })
    // Behind a bar of three beats and a half every third of a beat lies half of one further on.
    const thirds = chords('x.x..x x..x.. x.x..x ......', { bars: 4 }, { step: 1 / 3 })
    const odd = { bars: 1, meter: '7/8', play: { keys: 'C4:3.5' } }
    const behind = { ...thirds, sections: { ...(thirds.sections as JsonObject), odd } }
    expect(await its({ ...behind, form: 'A odd A' })).toBe(
      '2: x.x..xx..x..|x.x..x...... 4 (4) of 5',
    )
  })

  it('once, for the notes of a chord that a hand rolls', async () => {
    // Four strings in 60 ms, which are 0.12 beats.
    const strum = (beat: number): JsonValue[] =>
      ['C3', 'G3', 'C4', 'E4'].map((note, i) => [beat + 0.04 * i, 0.5, note, 90])
    const notes = [0, 0.75, 1.5, 4.5, 5.5].flatMap((beat) =>
      [0, 8, 16, 24].flatMap((at) => strum(at + beat)),
    )
    const strummed = {
      parts: { keys: 'tine-piano' },
      sections: { A: { bars: 8, play: { keys: { notes } } } },
    }
    expect(await its(strummed)).toBe('2: x..x..x.........|..x...x......... 4 (4) of 4')
  })

  it('once, for a chord that is rolled into the beat for almost as long as a step, and twice for two', async () => {
    // A sixteenth at 170 beats a minute lasts 88 ms.
    const fast = async (notes: JsonValue[]): Promise<string | undefined> =>
      its({
        ...{ tempo: 170, parts: { keys: 'tine-piano' } },
        sections: { A: { bars: 8, play: { keys: { notes } } } },
      })
    const beats = (ms: number): number => (ms / 60_000) * 170
    const bars = Array.from({ length: 8 }, (_, bar) => 4 * bar)
    // One from 60 ms before its beat to 6 ms after it, and one from 20 ms before to 46 after.
    // The notes between them are on theirs, and so is the hand as a whole.
    const rolled = bars.flatMap((at) => [
      ...[0, 2].map((on) => [at + on, 0.2, 'C4', 90]),
      ...['C3', 'G3', 'C4', 'E4'].flatMap((note, i) => [
        [at + 1 + beats(22 * i - 60), 0.2, note, 90],
        [at + 3 + beats(22 * i - 20), 0.2, note, 90],
      ]),
    ])
    expect(await fast(rolled)).toBe('1: x...x...x...x... 8 (8) of 8')
    const twice = bars.flatMap((at) => [0, 0.25].map((on) => [at + on, 0.2, 'C4', 90]))
    expect(await fast(twice)).toBe('1: xx.............. 8 (8) of 8')
    // Eight notes in a beat, each 44 ms behind the one before it, are no chord.
    const run = bars.flatMap((at) =>
      Array.from({ length: 8 }, (_, n) => [at + n / 8, 0.1, 'C4', 90]),
    )
    expect(await fast(run)).toBe('1: xxxx............ 8 (8) of 8')
  })
})

describe('parts that share a figure', () => {
  it('have it together, whoever strikes what of it', async () => {
    const part = (rhythm: string): JsonObject => ({ follow: 'chords', rhythm })
    // They change places in every second bar, so neither has it by itself.
    const [one, other] = ['x..x..x...x.....', '................']
    const document = {
      parts: { left: 'tine-piano', right: 'felt-piano' },
      sections: {
        A: {
          ...{ bars: 8, chords: 'Am7 | Fmaj7' },
          play: {
            left: part(`${one}|${other}|${other}|${one}|${one}|${one}|${other}|${other}`),
            right: part(`${other}|${one}|${one}|${other}|${other}|${other}|${one}|${one}`),
          },
        },
      },
    }
    expect(await figureIn(document)).toMatchObject({ bars: 1, stretches: 8, same: 8 })
  })
})
