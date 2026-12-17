// What the line of a part says of its figure, and whether chords go round where
// the drums do. Every piece here is small, and written so that a reader sees in
// its rows what is said of it: a figure that comes again, or strokes that are
// somewhere else in every bar.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { timelineOf } from '../piece/clock'
import { perform, type PlayedPart } from '../piece/perform'
import { type Timeline } from '../piece/timeline'
import { type Remark } from '../report'
import { groovesIn, roundIn } from '../report/groove'
import { FREE, inOrder, MACHINE, noted, RESTS } from './groove-support'
import { bowed, pieceOf, recording, STRICT } from './piece-support'

/** Two bars that go round over a beat, six strokes of them. */
const FIGURE = 'x..x..x......... ..x...x...x.....'
/** Another one, for a chorus or an answer. */
const OTHER = '....x..x..x..... x.....x.....x...'
const SILENT = `${RESTS} ${RESTS}`
/** The tones of one chord. */
const CHORD = ['A3', 'C4', 'E4', 'G4']

/** Chords that somebody recorded, for any piece here to play in pieces. */
const STABS = recording('stabs', {
  seconds: 32,
  loop: { tempo: 120, beats: 64, seconds: 32, hits: true },
})
const PIECES = '8-16 r:8 0-4 r:12 3-11 r:24'

const following = (rhythm: string, more: JsonObject = {}): JsonObject => ({
  ...{ follow: 'chords', rhythm, ...more },
})

/** What a piece has beside its keys and its drums, or in their place. */
interface More {
  readonly parts?: JsonObject
  readonly play?: JsonObject
  readonly section?: JsonObject
  readonly sections?: JsonObject
  readonly piece?: JsonObject
}

/** Sixteen bars of keys over a machine. */
const over = (
  keys: JsonValue,
  { parts, play, section, sections, piece }: More = {},
): JsonObject => ({
  parts: { drums: 'club-kit', keys: 'tine-piano', ...parts },
  sections: {
    A: {
      ...{ bars: 16, chords: 'Am7 | Fmaj7 | Cmaj7 | G6', ...section },
      play: { drums: { steps: MACHINE }, keys, ...play },
    },
    ...sections,
  },
  ...piece,
})

/** Two metres that are not counted in four, with drums that go round in them. */
const IN_SIX_EIGHT: More = {
  section: { meter: '6/8' },
  play: { drums: { steps: { kick: 'x.....x.....', 'closed hat': 'x.x.x.x.x.x.' } } },
}
const IN_FIVE_FOUR: More = {
  section: { meter: '5/4' },
  play: { drums: { steps: { kick: 'x.....x...x...x.....', clap: '....x.......x...x...' } } },
}

/** Sixteen bars of a stroke on every so many sixteenths, over the bar lines. */
const every = (steps: number): string =>
  Array.from({ length: 256 }, (_, step) => (step % steps === 0 ? 'x' : '.')).join('')

/** Seven bars of a cell of five sixteenths, and a turn. */
const TURNED = `${'x.x..'.repeat(23).slice(0, 112)}x.x...x...x.x...`

/** Ten bars, of which these are the first of `FREE` and the others are there once. */
const often = (at: readonly number[]): string =>
  Array.from({ length: 10 }, (_, bar) => FREE[at.includes(bar) ? 0 : bar + 1]).join(' ')

/** Sixteen bars, of which so many are played twice, one of those behind the other. */
const inPairs = (pairs: number): string =>
  FREE.slice(pairs)
    .flatMap((row, n) => (n % 2 === 0 && n < 2 * pairs ? [row, row] : [row]))
    .join(' ')

/** Bars with some of their strokes, by the number each has in its bar. */
const some = (rows: readonly string[], has: (stroke: number, bar: number) => boolean): string =>
  rows
    .map((row, bar) => {
      let stroke = -1
      return row.replace(/x/g, () => (has((stroke += 1), bar) ? 'x' : '.'))
    })
    .join(' ')

/** Sixteen bars with so many strokes in all of them, two in the first of them and one in the others. */
const thinned = (strokes: number): string =>
  some(FREE, (stroke, bar) => stroke < (bar < strokes - FREE.length ? 2 : 1))

/** The figure eight times, of which one hand has a stroke in each bar, another one every time, and the other hand the others. */
const dealt = (isOne: boolean): string =>
  some(`${FIGURE} `.repeat(8).trim().split(' '), (stroke, bar) => {
    const time = bar >> 1
    return isOne === (stroke === (bar % 2 === 0 ? time % 3 : Math.floor(time / 3)))
  })

/** Eight bars over the drums, and so many before them. */
const before = (bars: number): More => ({
  section: { bars: 8 },
  sections: {
    I: { bars, chords: 'Am7', play: { keys: following(FREE.slice(7, 7 + bars).join(' ')) } },
  },
  piece: { form: 'I A' },
})

/** The parts of a document as they are played, on their clock. */
async function playedIn(
  document: JsonObject,
): Promise<{ readonly parts: readonly PlayedPart[]; readonly timeline: Timeline }> {
  const piece = await pieceOf({ feel: STRICT, ...document }, STABS, bowed('whole'))
  const timeline = timelineOf(piece)
  return { parts: perform(piece, timeline), timeline }
}

/** What is said of its chords. */
async function saidOf(document: JsonObject): Promise<Remark[]> {
  const { parts, timeline } = await playedIn(document)
  return groovesIn(parts, timeline).map(({ its }) => its)
}

/** The figure in the line of its keys: how many bars it has, and its row. */
async function lineOf(document: JsonObject): Promise<string | undefined> {
  const { parts, timeline } = await playedIn(document)
  const keys = parts.filter(({ part }) => part.name === 'keys')
  const [figure] = keys.map((played) => roundIn(played, timeline).figure)
  return figure && `${figure.bars}: ${figure.row}`
}

const TOLD: readonly [what: string, document: JsonObject, parts?: readonly string[]][] = [
  ['somewhere else in every bar, as often as a figure would be', over(following(FREE.join(' ')))],
  [
    'where somebody wrote them note by note, each a little late',
    over(noted(FREE.join(' '), CHORD, (beat, _, stroke) => beat + ((stroke * 37) % 40) / 1000)),
  ],
  ['where they are rolled', over(noted(FREE.join(' '), CHORD, (beat, tone) => beat + 0.03 * tone))],
  [
    'where the piece swings',
    over(following(FREE.join(' ')), { piece: { feel: { ...STRICT, swing: 0.62, grid: 0.25 } } }),
  ],
  [
    'in thirds of a beat',
    over(following(FREE.map((row) => row.slice(0, 12)).join(' '), { step: 1 / 3 })),
  ],
  ['in 6/8', over(following(FREE.map((row) => row.slice(0, 12)).join(' ')), IN_SIX_EIGHT)],
  ['in 5/4', over(following(FREE.map((row) => `${row}....`).join(' ')), IN_FIVE_FOUR)],
  ['where a hand performs them', over(following(FREE.join(' ')), { piece: { performing: true } })],
  ['where the tempo rises', over(following(FREE.join(' ')), { section: { tempo: [112, 126] } })],
  [
    'where another part doubles them',
    over(following(FREE.join(' ')), {
      parts: { felt: 'felt-piano' },
      play: { felt: following(FREE.join(' ')) },
    }),
    ['keys', 'felt'],
  ],
  [
    'where two parts share them, and it is neither',
    over(following(FREE.map((row, bar) => (bar % 2 === 0 ? row : RESTS)).join(' ')), {
      parts: { felt: 'felt-piano' },
      play: { felt: following(FREE.map((row, bar) => (bar % 2 === 1 ? row : RESTS)).join(' ')) },
    }),
    ['keys', 'felt'],
  ],
  [
    'where three parts share them, none of which strikes often, beside a recording of more',
    over(following(some(FREE, (stroke) => stroke === 0)), {
      parts: { stabs: 'stabs', felt: 'felt-piano', organ: 'organ' },
      play: {
        stabs: PIECES,
        felt: following(some(FREE, (stroke) => stroke === 1)),
        organ: following(some(FREE, (stroke) => stroke === 2)),
      },
    }),
    ['keys', 'felt', 'organ'],
  ],
  [
    'where each of two hands has two tones of them',
    over(noted(FREE.join(' '), ['A3', 'E4']), {
      parts: { right: 'tine-piano' },
      play: { right: noted(FREE.join(' '), ['C5', 'G5']) },
    }),
    ['keys', 'right'],
  ],
  [
    'beside a hand that has two tones and no more',
    over(following(FREE.join(' ')), {
      parts: { right: 'tine-piano' },
      play: { right: noted(inOrder(5, 3), ['C5', 'G5']) },
    }),
  ],
  [
    'beside others that are struck once in a bar',
    over(following(FREE.join(' ')), {
      parts: { stabs: { sound: 'fm-glass', role: 'chords' } },
      play: { stabs: following(some(FREE, (stroke) => stroke === 0)) },
    }),
  ],
  [
    'where a tune is made of them',
    over(following(FREE.join(' ')), { parts: { keys: { sound: 'tine-piano', role: 'lead' } } }),
  ],
  [
    'over a bass that has a figure, whatever it strikes',
    over(following(FREE.join(' ')), {
      parts: { bass: 'sub-bass' },
      play: { bass: noted(`${FIGURE} `.repeat(8), ['A1', 'E2', 'C3']) },
    }),
  ],
  [
    'under a tune, and under chords that are held',
    over(following(FREE.join(' ')), {
      parts: { tune: { sound: 'tine-piano', role: 'lead' }, pad: 'organ' },
      play: { tune: 'A4:1 C5:.5 E5:2.5', pad: { follow: 'chords' } },
    }),
  ],
  [
    'where they begin before the drums do, for less than half of them',
    over(following(FREE.join(' ')), {
      sections: {
        I: { bars: 8, chords: 'Am7', play: { keys: following(FREE.slice(8).join(' ')) } },
      },
      piece: { form: 'I A' },
    }),
  ],
  [
    'where they have a figure before the drums come in, and lose it there',
    over(following(FREE.slice(0, 12).join(' ')), {
      section: { bars: 12 },
      sections: { I: { bars: 12, chords: 'Am7', play: { keys: following(FIGURE) } } },
      piece: { form: 'I A' },
    }),
  ],
  [
    'where eight bars of them come three times',
    over(following(FREE.slice(0, 8).join(' ')), {
      section: { bars: 8 },
      piece: { form: 'A A A' },
    }),
  ],
]

const NOT_TOLD: readonly [what: string, document: JsonObject][] = [
  ['go round in two bars', over(following(FIGURE))],
  [
    'turn round at the end of every eighth bar',
    over(following(`${FIGURE} ${FIGURE} ${FIGURE} x..x..x......... ..x...x.x.x.x.x.`)),
  ],
  ['answer one figure with another', over(following(`${FIGURE} ${OTHER}`))],
  [
    'have one figure in the verse and another in the chorus',
    over(following(FIGURE), {
      section: { bars: 8 },
      sections: { B: { like: 'A', play: { keys: following(OTHER) } } },
      piece: { form: 'A B A B' },
    }),
  ],
  [
    'have a figure of their own in each of four sections',
    over(following(FIGURE), {
      section: { bars: 4 },
      sections: {
        B: { like: 'A', play: { keys: following(OTHER) } },
        C: { like: 'A', play: { keys: following('x......x..x..... ....x......x..x.') } },
        D: { like: 'A', play: { keys: following('..x..x....x..... ..x....x..x.....') } },
      },
      piece: { form: 'A B C D' },
    }),
  ],
  ['come every three sixteenths, over the bar lines', over(following(every(3)))],
  ['come every five sixteenths, over the bar lines', over(following(every(5)))],
  [
    'have a cell of five sixteenths that each section begins anew, after a turn',
    over(following(TURNED), { section: { bars: 8 }, piece: { form: 'A A' } }),
  ],
  [
    'have a cell of nine sixteenths, in sections that are over before it begins on the one again',
    over(following('x..x.....'.repeat(15).slice(0, 128)), {
      section: { bars: 8 },
      piece: { form: 'A A A' },
    }),
  ],
  [
    'have the strokes of one figure every time, and mostly others in between',
    over(
      following(
        [
          ...[FIGURE, 'x..x..x....x..x. ..x...x...x.....', 'x..x..x......... x.x..xx...x.....'],
          ...['x.xx..x......x.. ..x...x...x....x', 'x..x..x..x...... ..xx..x...x..x..'],
          ...['x..xx.x......... ..x.x.x...x...x.', FIGURE, 'x..x..xx....x... ..x...x.x.x.....'],
        ].join(' '),
      ),
    ),
  ],
  [
    'are dealt out between two parts, another way every time, which have the figure together',
    over(following(dealt(false)), {
      parts: { felt: 'felt-piano' },
      play: { felt: following(dealt(true)) },
    }),
  ],
  [
    'go round where the piece swings',
    over(following(FIGURE), { piece: { feel: { ...STRICT, swing: 0.62, grid: 0.25 } } }),
  ],
  ['go round in thirds of a beat', over(following('x.x..x.x.... ..x..x.x.x..', { step: 1 / 3 }))],
  ['go round in 6/8', over(following('x..x..x.x... ..x..x...x..'), IN_SIX_EIGHT)],
  ['go round in 5/4', over(following('x..x..x...x...x..x..'), IN_FIVE_FOUR)],
  ['go round as a hand performs them', over(following(FIGURE), { piece: { performing: true } })],
  [
    'go round where somebody rolls each of them, never twice at the same speed',
    over(
      noted(
        `${FIGURE} `.repeat(8),
        CHORD,
        (beat, tone, stroke) => beat + (0.01 + (stroke % 4) / 100) * tone,
      ),
    ),
  ],
  [
    'are held while the bass has the figure',
    over(
      { follow: 'chords' },
      { parts: { bass: 'sub-bass' }, play: { bass: { follow: 'bass', rhythm: FIGURE } } },
    ),
  ],
  [
    'are struck once in a bar, wherever that is',
    over(following(some(FREE, (stroke) => stroke === 0))),
  ],
  [
    'are struck once in a bar over the drums, and often before those come in',
    over(following(some(FREE.slice(0, 8), (stroke) => stroke === 0)), before(8)),
  ],
  [
    'change hands between two parts, which have the figure together',
    over(following(`${FIGURE.slice(0, 16)} ${RESTS} ${RESTS} ${FIGURE.slice(17)}`), {
      parts: { felt: 'felt-piano' },
      play: { felt: following(`${RESTS} ${FIGURE.slice(17)} ${FIGURE.slice(0, 16)} ${RESTS}`) },
    }),
  ],
  ['rest every second time', over(following(`${FIGURE} ${SILENT}`))],
  [
    'go round but for one stroke, another one nearly every time',
    over(
      following(
        [
          ...[FIGURE, 'x..x..x...x..... ..x...x...x.....', 'x..x..x......... ..x...x.........'],
          ...['x..x..x......x.. ..x...x...x.....', 'x..x..x......... ......x...x.....'],
          ...['x.....x......... ..x...x...x.....', 'x..x..x......... ..x...x...x..x..'],
          'x..x............ ..x...x...x.....',
        ].join(' '),
      ),
    ),
  ],
  [
    'find their figure once a free beginning is over',
    over(following(`${FREE.slice(0, 6).join(' ')} ${`${FIGURE} `.repeat(5)}`.trim())),
  ],
  [
    'are free where a hand drums, whose kick and snare are somewhere else in every bar too',
    over(following(FREE.join(' ')), {
      play: {
        drums: {
          steps: { kick: inOrder(5, 3), clap: inOrder(7, 6), 'closed hat': 'x.x.x.x.x.x.x.x.' },
        },
      },
    }),
  ],
  [
    'are free where the drums play in one section of three',
    over(following(FREE.join(' ')), {
      sections: { B: { like: 'A', play: { drums: 'off' } } },
      piece: { form: 'B A B' },
    }),
  ],
  ['are free with no drums', over(following(FREE.join(' ')), { play: { drums: 'off' } })],
  [
    'are free over other chords that go round',
    over(following(FREE.join(' ')), {
      parts: { stabs: { sound: 'fm-glass', role: 'chords' } },
      play: { stabs: following(FIGURE) },
    }),
  ],
  [
    'have two tones, under a tune in two voices',
    over(noted(FREE.join(' '), ['A3', 'E4']), {
      parts: { tune: { sound: 'tine-piano', role: 'lead' } },
      play: { tune: noted(FREE.join(' '), ['C5', 'G5']) },
    }),
  ],
  [
    'have two tones, with a single note of another hand beside them',
    over(noted(FREE.join(' '), ['A3', 'E4']), {
      parts: { right: 'tine-piano' },
      play: { right: noted(FREE.join(' '), ['C5']) },
    }),
  ],
  ['are pieces of a recording', over(PIECES, { parts: { keys: 'stabs' } })],
  ['are a tune', over('A4:1 C5:.5 E5:2.5 | D5:1.5 C5:.5 A4:2 | F4:.75 A4:3.25 | B4:2.5 G4:1.5')],
  ['are over in six bars', over(following(FREE.slice(0, 6).join(' ')), { section: { bars: 6 } })],
]

/** Sixteen bars of strokes, so many of them chords of three tones and the others the lowest of those. */
const chordsIn = (count: number): JsonObject => {
  const { notes } = noted(FREE.join(' '), CHORD)
  const strokes = (notes as JsonValue[][]).filter(([, , note]) => note === 'A3')
  return {
    notes: strokes.flatMap(([at], n) =>
      (n % Math.floor(strokes.length / count) === 0 &&
      n / Math.floor(strokes.length / count) < count
        ? ['A3', 'C4', 'E4']
        : ['A3']
      ).map((note) => [at, 0.4, note, 90]),
    ),
  }
}

/** What is said on one side of each limit and not on the other. */
const LIMITS: readonly [what: string, document: JsonObject, other: JsonObject][] = [
  [
    'a rhythm that is in three of their ten bars, and not in four',
    over(following(often([0, 3, 6])), { section: { bars: 10 } }),
    over(following(often([0, 3, 6, 8])), { section: { bars: 10 } }),
  ],
  [
    'bars like the one beside them in six of sixteen, and not in eight',
    over(following(inPairs(3))),
    over(following(inPairs(4))),
  ],
  ['a chord on one stroke in six, and not on fewer', over(chordsIn(8)), over(chordsIn(7))],
  [
    'chords of three tones, and not of two',
    over(noted(FREE.join(' '), CHORD)),
    over(noted(FREE.join(' '), ['A3', 'E4', 'A4'])),
  ],
  [
    'more than three strokes in two bars, and not of three',
    over(following(thinned(25))),
    over(following(thinned(24))),
  ],
  [
    'eight bars, and not seven',
    over(following(FREE.slice(0, 8).join(' ')), { section: { bars: 8 } }),
    over(following(FREE.slice(0, 7).join(' ')), { section: { bars: 7 } }),
  ],
  [
    'half of their bars over the drums, and not of less',
    over(following(FREE.slice(0, 8).join(' ')), before(8)),
    over(following(FREE.slice(0, 8).join(' ')), before(9)),
  ],
]

/** Sixteen bars of keys, on this sound and in this role. */
const alone = (keys: JsonValue, sound: string, role?: string): JsonObject =>
  over(keys, { parts: { keys: { sound, ...(role && { role }) } } })

describe('the line of a part', () => {
  const two = `${FIGURE} `.repeat(8)
  const row = `2: ${FIGURE.replace(' ', '|')}`

  it.each<[what: string, document: JsonObject, figure: string]>([
    ['chords that are struck', alone(following(FIGURE), 'tine-piano'), row],
    ['single notes', alone(noted(two, ['A4']), 'tine-piano'), row],
    ['a tune in chords', alone(following(FIGURE), 'tine-piano', 'lead'), row],
    [
      'strokes as far from each other in one half of a bar',
      alone(following('x..x..x.........'), 'tine-piano'),
      '1: x..x..x.........',
    ],
    [
      'an even stroke that runs on over the bar lines',
      alone(following(every(3)), 'tine-piano'),
      '3: x..x..x..x..x..x|..x..x..x..x..x.|.x..x..x..x..x..',
    ],
    [
      'four strokes in two bars',
      alone(following('x.........x..... ......x.......x.'), 'tine-piano'),
      '2: x.........x.....|......x.......x.',
    ],
  ])('has the figure of %s', async (_, document, figure) => {
    expect(await lineOf(document)).toBe(figure)
  })

  it.each<[what: string, document: JsonObject]>([
    ['chords that never settle', alone(following(FREE.join(' ')), 'tine-piano')],
    ['a figure that comes twice and no more', over(following(FIGURE), { section: { bars: 4 } })],
    ['a tune', alone(noted(two, ['A4']), 'tine-piano', 'lead')],
    ['a voice', alone(noted(two, ['A4']), 'tine-piano', 'voice')],
    ['what lies behind the rest', alone(following(FIGURE), 'tine-piano', 'pad')],
    ['an instrument that grows into its notes', alone(following(FIGURE), 'my-bow', 'keys')],
    ['a drum', alone(noted(two, ['C3']), 'night-drum', 'percussion')],
    ['a pulse', alone(following('x...'), 'tine-piano')],
    ['a pulse off the beat', alone(following('..x.'), 'tine-piano')],
    [
      'three strokes in two bars',
      alone(following('x.........x..... ......x.........'), 'tine-piano'),
    ],
  ])('has none of %s', async (_, document) => {
    expect(await lineOf(document)).toBeUndefined()
  })
})

describe('chords over drums that go round', () => {
  it.each(TOLD)('are told of %s', async (_, document, parts = ['keys']) => {
    expect(await saidOf(document)).toEqual([
      expect.objectContaining({ code: 'no_figure', parts }) as Remark,
    ])
  })

  it.each(NOT_TOLD)('are not told of where they %s', async (_, document) => {
    expect(await saidOf(document)).toEqual([])
  })

  it.each(LIMITS)('are told of %s', async (_, document, other) => {
    expect((await saidOf(document)).map(({ code }) => code)).toEqual(['no_figure'])
    expect(await saidOf(other)).toEqual([])
  })

  it('are told how often their best rhythm comes, and what gives them a figure', async () => {
    const mended =
      'unless the piece tells a story, two bars that fit the drums and keep their rhythm to the end give them one, while notes, layers and a filter change'
    const [most, ...others] = FREE.slice(0, 8)
    const rows = [most, others[0], others[1], most, ...others.slice(2)]
    expect(await saidOf(over(following(rows.join(' ')), { section: { bars: 9 } }))).toEqual([
      {
        code: 'no_figure',
        said: `over drums that go round, the chords of "keys" never settle on a figure, and the rhythm that comes most often, "x.....x...x.....", is in 2 of 9 bars: ${mended}`,
        parts: ['keys'],
      },
    ])
    const [free] = await saidOf(over(following(FREE.join(' '))))
    expect(free.said).toBe(
      `over drums that go round, the chords of "keys" never settle on a figure, and each of their 16 bars has a rhythm of its own: ${mended}`,
    )
    // The same two bars three times, a little apart, with others in between that are there once.
    const pair = FREE.slice(0, 2)
    const long = [2, 4, 6, 8, 10, 12, 14].flatMap((n) => FREE.slice(n, n + 2))
    const two = [...pair, ...long.slice(0, 2), ...pair, ...long.slice(2, 4), ...pair]
    const [told] = await saidOf(
      over(following([...two, ...long.slice(4)].join(' ')), { section: { bars: 20 } }),
    )
    expect(told.said).toContain(
      ', "x.....x...x.....|...x....x....x..", is in 3 of 10 stretches of 2 bars: ',
    )
    // The cell begins anew inside of a section, and nothing of it is there as it was before.
    const [turned] = await saidOf(over(following(TURNED.repeat(2))))
    expect(turned.said).toContain(', "x.x..x.x..x.x..x", is in 4 of 16 bars: ')
  })
})
