// A hidden part whose level is moved, or the level of what covers it: in its
// section or over the whole piece, straight, bent or to and fro. What is named
// has to uncover it and to leave every other bar as it was. Where no change
// can be written that does so, what is said instead has to work as well.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { bandsOf } from '../piece/bands'
import { type PartSound } from '../piece/format'
import { dbOf } from '../piece/series'
import { type Problem } from '../report'
import { barsOf } from '../report/moments'
import { rowsOf } from '../report/rows'
import { recording, take, tone } from './piece-support'
import { type Made, problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A tone that goes on for as long as it is held. */
const hum = (id: string, hz: number): PartSound =>
  recording(
    id,
    { ...{ seconds: 8, note: 60 }, takes: () => Promise.resolve([take(8, tone(hz, 0.2))]) },
    { role: 'pad' },
  )
// A D4 of the second one lies at 208 Hz, beside the C4 of the first, and a D6 two octaves over that.
// The first one is out of tune with it, and the third is not: its C4 is that D4.
const reporter = new Reporter(hum('soft', 200), hum('cover', 185), hum('even', 207.65))

const line = (bars: number, at: (bar: number) => string): string =>
  Array.from({ length: bars }, (_, n) => at(n + 1)).join(' | ')
/** What the second one plays in eight bars, some of them beside the first. */
const near = (...bars: readonly number[]): string =>
  line(8, (bar) => (bars.includes(bar) ? 'D4:4' : 'D6:4'))
const ALL = [1, 2, 3, 4, 5, 6, 7, 8]

/** What moves the levels of the two, over the whole piece or in B. */
type Levels = Partial<Record<'pad' | 'cover', JsonValue>>
interface Moved {
  readonly over?: Levels
  readonly inB?: Levels
}

const named = (levels: Levels): JsonObject =>
  Object.fromEntries(Object.entries(levels).map(([part, to]) => [`${part}.level`, to]))

/**
 * Two hums in all of a piece: A of two bars and B of eight, in some of which
 * the second one covers the first. A bar lasts 1.2 seconds.
 */
function covered(
  bars: readonly number[],
  { over = {}, inB = {} }: Moved = {},
  {
    sections = {},
    ...more
  }: { sections?: JsonObject; [field: string]: JsonValue | undefined } = {},
): JsonObject {
  const part = (sound: string, level: number, to?: JsonValue): JsonObject => ({
    ...{ sound, level },
    ...(to === undefined ? {} : { moves: { level: to } }),
  })
  return {
    tempo: 200,
    parts: { pad: part('soft', -4, over.pad), cover: part('cover', 12, over.cover) },
    sections: {
      A: { bars: 2, play: { pad: line(2, () => 'C4:4'), cover: line(2, () => 'D6:4') } },
      B: {
        ...{ bars: 8, play: { pad: line(8, () => 'C4:4'), cover: near(...bars) } },
        moves: named(inB),
      },
      ...sections,
    },
    form: 'A B',
    ...more,
  }
}

/** Such a piece with levels of its own for the two, and another role for what covers the other. */
const at = (level: number, beside: JsonObject, piece: JsonObject): JsonObject => {
  const { pad, cover } = piece.parts as { pad: JsonObject; cover: JsonObject }
  return { ...piece, parts: { pad: { ...pad, level }, cover: { ...cover, ...beside } } }
}

const STRAIGHT = [-2, 2]
const BENT = { values: [-1, 1], curve: 'ease-in' }
const WAVE = { lfo: 'sine', every: 8, from: -1, to: 1 }
const DRIFT = { ...WAVE, lfo: 'drift' }

const hiddenIn = ({ report }: Made): Problem => {
  const problem = report.problems.find(({ code }) => code === 'hidden_part')
  if (!problem) throw new Error(`nothing is hidden: ${problemsIn(report).join(', ')}`)
  return problem
}

/** Where each level is at each tenth of a second that lies in a bar as a whole, in dB, but for those of some bars. */
function levelsBeside({ rendered }: Made, bars: readonly number[]): number[][] {
  const beside = barsOf(rendered.prepared.timeline).filter(({ number }) => !bars.includes(number))
  return rowsOf(rendered, bandsOf(rendered.audio)).map(({ levelAt }) =>
    beside.flatMap(({ startSec, endSec }) => {
      const [from, to] = [Math.ceil(10 * startSec - 1e-6), Math.floor(10 * endSec + 1e-6)]
      return Array.from({ length: to - from }, (_, n) => dbOf(levelAt(from + n)))
    }),
  )
}

/**
 * What is named for a hidden part, once it was made: nothing is hidden or
 * nearly so any more, but for what is passed over, and beside the bars that
 * were, each level is what it was.
 */
async function answer(
  made: Made,
  bars: readonly number[],
  passedOver: readonly unknown[] = [],
): Promise<Pick<Problem, 'try' | 'how'>> {
  const { try: change, how } = hiddenIn(made)
  if (!change) throw new Error(`no change is named: ${how}`)
  const then = await reporter.changed(made.document, change)
  expect([problemsIn(then.report), then.report.close], JSON.stringify(change)).toEqual([
    [],
    passedOver,
  ])
  const [before, after] = [made, then].map((each) => levelsBeside(each, bars))
  const apart = before.map((levels, part) =>
    Math.max(...levels.map((level, n) => Math.abs(level - after[part][n]))),
  )
  for (const most of apart) expect(most, JSON.stringify(change)).toBeLessThan(0.1)
  return { try: change, ...(how === undefined ? {} : { how }) }
}

type Answer = Pick<Problem, 'try' | 'how'>
const some = expect.any(Number) as unknown as number
const inB = (levels: Levels): Answer => ({ try: { sections: { B: { moves: named(levels) } } } })
/** A level that is held in some bars of B, the third and the fourth if nothing else is said, and what it is beside those and at the ends. */
const held = (
  [first, before, after, last]: readonly number[] = [0, 0, 0, 0],
  [from, to]: readonly number[] = [8, 16],
): JsonValue => [
  ...[
    [0, first],
    [from, before],
    [from, some],
  ],
  ...[
    [to, some],
    [to, after],
    [32, last],
  ],
]
/** What is said where such a change ends what goes over the whole piece. */
const ends = (sections: string, levels: string): string =>
  `In ${sections} that takes the place of what ${levels} over the whole piece`
/** What is near to a problem where one bar of B is left as it is. */
const ONE_BAR = expect.objectContaining({
  said: expect.stringContaining('"pad" is covered for one bar of B'),
}) as unknown
const MAKE_ROOM = 'Make room for it there alone, with a move:'
const WORDS = `${MAKE_ROOM} "pad.level" goes up in those bars, or "cover.level" goes down`
const LONG = '. In a section it takes the place of what'

describe('a part that is hidden in some bars of a section', () => {
  it.each<[string, Moved, Answer]>([
    [
      'goes straight in that section',
      { inB: { cover: [-1, 1] } },
      inB({ cover: held([-1, -0.5, 0, 1]) }),
    ],
    [
      // A tenth of a dB a beat, and eight beats come before B.
      'goes straight over the whole piece',
      { over: { cover: STRAIGHT } },
      {
        ...inB({ cover: held([-1.2, -0.4, 0.4, 2]) }),
        how: ends('B', '"cover.level" does'),
      },
    ],
    ['bends in that section', { inB: { cover: BENT } }, inB({ pad: held() })],
    ['goes to and fro there', { inB: { cover: WAVE } }, inB({ pad: held() })],
    ['goes to and fro over the whole piece', { over: { cover: WAVE } }, inB({ pad: held() })],
  ])(
    'is answered in those alone where the level of what covers it %s',
    async (_, move, answered) => {
      const made = await reporter.of(covered([3, 4], move))
      expect(hiddenIn(made).said).toContain('is covered in 2 bars of B')
      expect(await answer(made, [5, 6])).toEqual(answered)
    },
  )

  it.each<[string, JsonValue, Moved, string | undefined]>([
    [
      'the tempo is another one there',
      150,
      { over: { cover: [-6, 6] } },
      ends('B', '"cover.level" does'),
    ],
    [
      'the tempo changes there',
      [150, 300],
      { over: { cover: [-6, 6] } },
      ends('B', '"cover.level" does'),
    ],
    [
      'it is moved there alone, while the tempo changes',
      [150, 300],
      { inB: { cover: [-6, 6] } },
      undefined,
    ],
  ])('leaves the other bars as they are where %s', async (_, tempo, move, how) => {
    const { B } = covered([3, 4, 5], move).sections as { B: JsonObject }
    const made = await reporter.of(
      covered([], move, { ...{ tempo: 100, form: 'A B A' }, sections: { B: { ...B, tempo } } }),
    )
    expect((await answer(made, [5, 6, 7])).how).toBe(how)
  })

  it('leaves the other bars as they are where a hand bends the beat', async () => {
    // It lingers at the end of each phrase of a tune.
    const tune = line(8, (bar) => (bar % 4 === 0 ? 'C5:2 r:2' : 'E5:1 G5:1 F5:1 D5:1'))
    const { parts, sections, ...piece } = covered(
      [5, 6, 7],
      { over: { cover: [-6, 6] } },
      { performing: { hand: 'piano', bend: 2 }, form: 'A B A' },
    ) as Record<'parts' | 'sections', JsonObject>
    const { A, B } = sections as { A: JsonObject; B: JsonObject }
    const made = await reporter.of({
      ...piece,
      parts: { ...parts, tune: { sound: 'cover', role: 'lead', level: -6 } },
      sections: { A, B: { ...B, play: { ...(B.play as JsonObject), tune } } },
    })
    expect((await answer(made, [7, 8, 9])).how).toBe(ends('B', '"cover.level" does'))
  })

  it('is answered without a bar that is covered only one of the times that section is played', async () => {
    // Fourteen dB down in one bar, which is the fifth of B the first time.
    const once = [
      ...[
        [0, 0],
        [24, 0],
        [24, -14],
      ],
      ...[
        [28, -14],
        [28, 0],
      ],
    ]
    const made = await reporter.of(
      covered([3, 4, 5], { over: { cover: once } }, { form: 'A B A B' }),
    )
    expect(hiddenIn(made).said).toContain('is covered in 3 bars of B')
    expect(await answer(made, [5, 6, 15, 16], [ONE_BAR])).toEqual(inB({ pad: held() }))
  })

  it('is answered so that enough of it is left each time that section is played', async () => {
    // It is eight dB softer up to the middle of the piece, where the second time begins.
    const over = { pad: { values: [-6, 2.4, 2.4], curve: 'steps' }, cover: 4.9 }
    const made = await reporter.of(covered([3, 4], { over }, { form: 'A B A B' }))
    expect(await answer(made, [5, 6, 15, 16])).toEqual({
      ...inB({ cover: held([4.9, 4.9, 4.9, 4.9]) }),
      how: ends('B', '"cover.level" does'),
    })
  })

  it('is answered as ever where the whole gets softer, which changes nothing between its parts', async () => {
    // One of those bars is a tenth over the limit the first time and the last, and a hair under it the other.
    const fades = { form: 'A B A B B', mix: { moves: { level: [0, -3] } } }
    const made = await reporter.of(at(-4, { level: 6.5 }, covered([3, 4], {}, fades)))
    expect(await answer(made, [5, 6, 15, 16, 23, 24])).toEqual(inB({ pad: held() }))
  })

  /** B twice, with a wave that chance draws: in each bar the cover is somewhere else, and the second time once more. */
  const drawn = (seed: number): JsonObject =>
    covered(
      [3, 4, 5],
      { inB: { cover: { lfo: 'random', every: 4, from: -10, to: 0 } } },
      { seed, form: 'A B A B' },
    )

  it('is answered without the one bar that is heard well in one of the waves that chance draws', async () => {
    const made = await reporter.of(drawn(7))
    expect(await answer(made, [6, 7, 16, 17], [ONE_BAR])).toEqual(
      inB({ pad: held(undefined, [12, 20]) }),
    )
  })

  it('is answered in all of its bars where more of them are heard well in one of those waves', async () => {
    // In a new section that is like B chance would have drawn another one.
    const made = await reporter.of(drawn(11))
    expect(await answer(made, [5, 6, 7, 15, 16, 17])).toEqual(
      inB({ pad: held(undefined, [8, 20]) }),
    )
  })

  it('is answered where that section moves the level itself, as it does each time it is played', async () => {
    // In the fifth bar a tenth over the least is left the first time, and a hair under it the second time.
    const over = [
      ...[
        [0, 2],
        [47, 3.9],
      ],
      ...[
        [53, 3.8],
        [79, -2.9],
      ],
    ]
    const piece = covered([], { over: { cover: over } }, { form: 'A B A B A' })
    const { pad, cover } = piece.parts as { pad: JsonObject; cover: JsonObject }
    const alone = line(8, (bar) => ([3, 4, 5].includes(bar) ? 'D4:4' : 'r:4'))
    const made = await reporter.of({
      ...piece,
      parts: { pad, cover: { ...cover, level: 9 } },
      sections: {
        A: { bars: 2, play: { pad: line(2, () => 'C4:4') } },
        B: {
          ...{ bars: 8, tempo: 150, play: { pad: line(8, () => 'C4:4'), cover: alone } },
          moves: named({ cover: [0.2, 0.8, 2.8, -3.5, 0.2, 2.2] }),
        },
      },
    })
    expect(hiddenIn(made).said).toContain('is covered in 3 bars of B')
    const points = expect.any(Array) as unknown as JsonValue
    expect(await answer(made, [5, 6, 7, 15, 16, 17])).toEqual(inB({ cover: points }))
  })

  it('is answered so that a section like that one keeps the long way as it was', async () => {
    // One is like the other, and nothing covers the part there.
    const like = { like: 'B', play: { cover: near() } }
    const made = await reporter.of(
      covered([3, 4], { over: { cover: STRAIGHT } }, { sections: { C: like }, form: 'A B C' }),
    )
    const long = [
      [0, 0.2],
      [32, 2],
    ]
    expect(await answer(made, [5, 6])).toEqual({
      try: {
        sections: {
          B: { moves: named({ cover: held([-1.6, -1.1, -0.7, 0.2]) }) },
          C: { moves: named({ cover: long }) },
        },
      },
      how: ends('B and C', '"cover.level" does'),
    })
  })
})

describe('a part that is hidden in all of a section', () => {
  it.each<[string, Moved, Answer]>([
    ['its own level goes to and fro', { over: { pad: WAVE } }, inB({ cover: some })],
    [
      'the level of what covers it goes straight',
      { over: { cover: STRAIGHT } },
      { ...inB({ cover: some }), how: ends('B', '"cover.level" does') },
    ],
    [
      'the level of what covers it bends',
      { over: { cover: BENT } },
      { ...inB({ cover: some }), how: ends('B', '"cover.level" does') },
    ],
    [
      'both go to and fro',
      { over: { pad: WAVE, cover: WAVE } },
      { ...inB({ cover: some }), how: ends('B', '"cover.level" does') },
    ],
    [
      'the level of what covers it bends in that section',
      { inB: { cover: BENT } },
      inB({ pad: some }),
    ],
  ])('is answered there where %s', async (_, move, answered) => {
    const made = await reporter.of(covered(ALL, move))
    expect(hiddenIn(made).said).toContain('is covered in B')
    expect(await answer(made, [3, 4, 5, 6, 7, 8, 9, 10])).toEqual(answered)
  })

  it('is answered by the one level that can be written, as far as that goes', async () => {
    // What is like that section would have the move of the other one, and what goes on there is a wave.
    const like = { like: 'B', play: { cover: near() } }
    const over = { cover: { ...WAVE, from: 0, to: 2 } }
    const made = await reporter.of(covered(ALL, { over }, { sections: { C: like }, form: 'A B C' }))
    expect(await answer(made, [3, 4, 5, 6, 7, 8, 9, 10])).toEqual({
      try: { sections: { B: { moves: named({ pad: some }) }, C: { moves: named({ pad: 0 }) } } },
    })
  })

  it('is answered with nothing put on the part, which plays in other bars too', async () => {
    // Half as much again as has to be left would take the pad two dB further than a move does.
    const piece = covered(ALL, { inB: { cover: WAVE } })
    const made = await reporter.of(at(-8, { level: 11 }, piece))
    expect(await answer(made, [3, 4, 5, 6, 7, 8, 9, 10])).toEqual(inB({ pad: some }))
  })

  it('is answered by both levels where a move takes neither of them far enough', async () => {
    // Chords are louder by their role, and a move takes the pad no further than to its own.
    const piece = covered(ALL, { over: { cover: STRAIGHT } })
    const made = await reporter.of(at(-12, { role: 'chords', level: 9 }, piece))
    expect(await answer(made, [3, 4, 5, 6, 7, 8, 9, 10])).toEqual({
      ...inB({ pad: 12, cover: some }),
      how: ends('B', '"cover.level" does'),
    })
  })
})

describe('a part that is hidden by what the piece is about', () => {
  /** Four strokes that come again in every bar, or one that is held for as long. */
  const FIGURE = 'D4:0.75 D4:0.75 D4:1 D4:1.5'
  const HELD = 'D4:4'
  const PLACES = [3, 4, 5, 6, 7, 8, 9, 10]

  /** The pad under a cover that plays this in every bar of B, with a role and a level for each. */
  const under = (
    cover: JsonObject,
    bar: string,
    pad: JsonObject = {},
    move: Moved = {},
  ): JsonObject => {
    const { sections, parts, ...piece } = covered([], move) as Record<string, JsonObject>
    const { A, B } = sections as Record<'A' | 'B', JsonObject>
    const play = { ...(B.play as JsonObject), cover: line(8, () => bar) }
    const its = parts as Record<'pad' | 'cover', JsonObject>
    return {
      ...piece,
      parts: { pad: { ...its.pad, level: 0, ...pad }, cover: { ...its.cover, ...cover } },
      sections: { A, B: { ...B, play } },
    }
  }

  it.each<[string, JsonObject, string]>([
    ['leads', { role: 'lead', level: 3 }, HELD],
    ['is sung', { role: 'voice', level: 3 }, HELD],
    ['keeps the figure', { role: 'chords', level: 6 }, FIGURE],
  ])('comes up, and nothing is taken from what covers it where that %s', async (_, cover, bar) => {
    const made = await reporter.of(under(cover, bar))
    expect(hiddenIn(made).said).toContain('most of it lost to "cover"')
    expect(await answer(made, PLACES)).toEqual(inB({ pad: some }))
  })

  it.each<[string, JsonObject, string, JsonObject]>([
    ['holds its chords', { role: 'chords', level: 6 }, HELD, {}],
    ['keeps a figure behind the rest', { role: 'pad', level: 9 }, FIGURE, {}],
    [
      'keeps the figure over a tune',
      { role: 'chords', level: 12 },
      FIGURE,
      { role: 'lead', level: -3 },
    ],
  ])('has what covers it turned back down as ever where that %s', async (_, cover, bar, pad) => {
    const { try: change } = await answer(await reporter.of(under(cover, bar, pad)), PLACES)
    const { moves } = (change?.sections as { B: { moves: JsonObject } }).B
    expect(Object.keys(moves)).toContain('cover.level')
  })

  it('goes back itself where it stands higher than any part is turned up, and that is enough', async () => {
    const made = await reporter.of(under({ role: 'chords', level: 11 }, FIGURE))
    expect(await answer(made, PLACES)).toEqual(inB({ cover: some }))
  })

  it('goes back to that most and no lower where the hidden part has to come up as well', async () => {
    // In its place it would stand as far over the pad as in the case above that hides it.
    const made = await reporter.of(under({ role: 'chords', level: 11 }, FIGURE, { level: -6 }))
    expect(await answer(made, PLACES)).toEqual(inB({ pad: some, cover: -5 }))
  })

  it('goes back further than that where what it hides is a tune, which comes before all else', async () => {
    const tune = { role: 'lead', level: -9 }
    const made = await reporter.of(under({ role: 'chords', level: 11 }, FIGURE, tune))
    const { try: change } = await answer(made, PLACES)
    const { moves } = (change?.sections as { B: { moves: Record<string, number> } }).B
    expect(moves['cover.level']).toBeLessThan(-5)
  })

  it.each<[string, JsonObject, string]>([
    ['leads', { role: 'lead', level: 6 }, HELD],
    ['keeps the figure', { role: 'chords', level: 9 }, FIGURE],
  ])(
    'comes up in its other section as well where a move alone does not bring it far enough beside what %s',
    async (_, cover, bar) => {
      // A move takes the pad no further than to its place.
      const move = { over: { cover: STRAIGHT } }
      const made = await reporter.of(under(cover, bar, { level: -12 }, move))
      const moves = named({ pad: 12, cover: expect.anything() as JsonValue })
      expect(await answer(made, [1, 2, ...PLACES])).toEqual({
        try: { parts: { pad: { level: some } }, sections: { B: { moves } } },
        how: ends('B', '"cover.level" does'),
      })
    },
  )

  it.each<[string, JsonObject, string, string]>([
    ['leads', { role: 'lead', level: 6 }, HELD, 'leads'],
    ['keeps the figure', { role: 'chords', level: 9 }, FIGURE, 'keeps the figure'],
  ])(
    'is to be moved where no level of its own is enough beside what %s',
    async (_, cover, bar, why) => {
      // With its group so far down, all that a part is turned up brings the pad no further than to its place.
      const piece = under(cover, bar, { sound: 'even', group: 'back' })
      const made = await reporter.of({ ...piece, groups: { back: { level: -12 } } })
      const problem = hiddenIn(made)
      expect([problem.try, problem.how]).toEqual([
        undefined,
        `No level of its own makes room for it beside "cover", which ${why}: move "pad" an octave away, or let it rest while "cover" plays`,
      ])
      const higher = { sections: { B: { play: { pad: line(8, () => 'C5:4') } } } }
      expect(problemsIn((await reporter.changed(made.document, higher)).report)).toEqual([])
    },
  )
})

describe('a hidden part for which no change can be written', () => {
  /** What somebody does who is told so: a level that is held in the third bar and in the fourth. */
  const heldAt = (level: number, beside: number): JsonValue => [
    ...[
      [0, beside],
      [8, beside],
      [8, level],
    ],
    ...[
      [16, level],
      [16, beside],
      [32, beside],
    ],
  ]
  const louder = heldAt(10, 0)
  const LOUD = { ...WAVE, from: 4, to: 8 }
  const both = `${LONG} "pad.level" and "cover.level" do over the whole piece`
  const once = `${LONG} "cover.level" does over the whole piece. Not all of those bars are covered each time B is played: write the move in a new section that is like B, and play that where "pad" is covered`
  const inNew = { sections: { C: { like: 'B', moves: named({ pad: louder }) } }, form: 'A B A C' }
  const alike =
    '. B has its moves by "like" and would have that one as well: write there what goes on now'
  /** A piece with sections beside A and B in which the cover comes up at beat 48, after the first B. */
  const comesUp = (sections: JsonObject, form: string): JsonObject => {
    const cover = [
      [0, -14],
      [48, -14],
      [48, -2],
    ]
    return covered([3, 4], { over: { cover } }, { sections, form })
  }
  const bars = { bars: 8, play: { pad: line(8, () => 'C4:4'), cover: near(3, 4) } }

  it.each<[string, JsonObject, string, JsonObject]>([
    [
      'both levels bend in that section',
      covered([3, 4], { inB: { pad: BENT, cover: BENT } }),
      WORDS,
      { sections: { B: { moves: named({ pad: louder }) } } },
    ],
    [
      'both go to and fro over the whole piece',
      covered([3, 4], { over: { pad: WAVE, cover: WAVE } }),
      `${WORDS}${both}`,
      { sections: { B: { moves: named({ pad: louder }) } } },
    ],
    [
      'only one of the two goes far enough',
      covered([3, 4], { over: { pad: WAVE, cover: LOUD } }),
      `${MAKE_ROOM} "cover.level" goes down in those bars${LONG} "cover.level" does over the whole piece`,
      { sections: { B: { moves: named({ cover: heldAt(-14, 4) }) } } },
    ],
    [
      'neither of the two goes far enough alone',
      covered([3, 4], { over: { pad: { ...WAVE, from: -10, to: -8 }, cover: LOUD } }),
      `${MAKE_ROOM} "pad.level" goes up in those bars, and "cover.level" goes down${both}`,
      { sections: { B: { moves: named({ pad: louder, cover: heldAt(-14, 4) }) } } },
    ],
    [
      'both are on another stretch of a long way each time',
      covered([3, 4], { over: { pad: STRAIGHT, cover: STRAIGHT } }, { form: 'A B B' }),
      `${WORDS}${both}`,
      { sections: { B: { moves: named({ pad: louder }) } } },
    ],
    [
      'a section like that one would have the same',
      covered(
        [3, 4],
        { over: { pad: WAVE, cover: WAVE } },
        { sections: { C: { like: 'B', play: { cover: near() } } }, form: 'A B C' },
      ),
      `${WORDS}${both}. C has its moves by "like" and would have that one as well: write there what goes on now`,
      { sections: { B: { moves: named({ pad: louder }) }, C: { moves: named({ pad: WAVE }) } } },
    ],
    [
      'it is heard well the first time that section is played',
      covered([3, 4], { over: { cover: [-30, 4] } }, { form: 'A B A B' }),
      `${WORDS}${once}`,
      inNew,
    ],
    [
      'that is so, and chance draws a wave there',
      covered([3, 4], { over: { cover: [-30, 4] }, inB: { pad: DRIFT } }, { form: 'A B A B' }),
      `${WORDS}${once}`,
      inNew,
    ],
    [
      'so it is in one section, while another is covered each time and a third is like the first',
      comesUp({ C: bars, D: { like: 'B', play: { cover: near() } } }, 'A B A D C B'),
      `${WORDS}${once}`,
      {
        sections: {
          C: { moves: named({ pad: louder }) },
          E: { like: 'B', moves: named({ pad: louder }) },
        },
        form: 'A B A D C E',
      },
    ],
    [
      'so it is in one section, which is like another that is covered each time',
      comesUp({ B: { like: 'C' }, C: bars }, 'A B A C B'),
      `${WORDS}${once}${alike}`,
      {
        sections: {
          B: { moves: named({ pad: 0 }) },
          C: { moves: named({ pad: louder }) },
          D: { like: 'B', moves: named({ pad: louder }) },
        },
        form: 'A B A C D',
      },
    ],
  ])('is told what to write where %s', async (_, document, words, change) => {
    const made = await reporter.of(document)
    const problem = hiddenIn(made)
    expect([problem.try, problem.how]).toEqual([undefined, words])
    const { report } = await reporter.changed(made.document, change)
    expect(problemsIn(report)).toEqual([])
  })
})
