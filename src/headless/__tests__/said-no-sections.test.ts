// What a report says of several sections has one figure: that of the worst of
// them, that of all of their places, or that over all of the piece. A person who
// is asked about one of the sections hears that one. So what they said of it is
// held against what was measured there, before and by now.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type Problem, type Report, type SectionReport } from '../report'
import { inBar, listener, remarkAt, says, SECTIONS, wrongAt, wrongIn } from './said-no-support'

type Code = Problem['code']

/** What was measured of a thing in each section that it is in. */
interface Each {
  readonly A?: number
  readonly B?: number
}

const barOf = (section: string): number => (section === 'A' ? 2 : 10)

/** A report that says a thing of these sections, with the figure that all of it has. One from before has no other. */
function told(
  code: Code,
  each: Each,
  { measured: ofAll, wanted = 0, ...more }: Partial<Problem>,
  isBefore = false,
): Report {
  const all = Object.entries(each)
  const sections = all.map(([section]) => section)
  const measured = all.length > 1 ? ofAll : all[0][1]
  const said = `${code} in ${sections.join(' and ')}: ${measured} where ${wanted} is wanted`
  const bySection = all.map(([section, its]) => ({ section, measured: its }))
  return says({
    problems: [
      wrongAt(
        code,
        sections.map((section) => inBar(barOf(section))),
        {
          ...{ said, sections, measured, wanted },
          ...(all.length > 1 && !isBefore && { bySection }),
          ...more,
        },
      ),
    ],
  })
}

/** What stands for each section of a next version after these answers to a first one, by number. */
async function after(
  answers: JsonObject,
  was: Report,
  ...now: readonly Report[]
): Promise<readonly (readonly string[])[]> {
  const { hears, left } = listener()
  await hears(was, answers)
  return Promise.all(now.map((each) => left(each)))
}

/** What stands after these words on the first one. */
async function afterWords(
  words: JsonObject,
  was: Report,
  ...now: readonly Report[]
): Promise<readonly (readonly string[])[]> {
  const { hears, tell, left } = listener()
  await hears(was)
  await tell(words)
  return Promise.all(now.map((each) => left(each)))
}

/** By how a figure comes out of its sections: hardly wrong in one of them, over 3 dB further off in one, and what both together have. */
const KINDS: readonly [code: Code, near: number, far: number, both: number, wanted: number][] = [
  // That of the worst: the share that is left of a part, how far a chord rings over the next, the cents.
  ['hidden_part', 0.06, 0.012, 0.012, 0.07],
  ['chord_rings_on', 2, 8, 8, 0],
  ['out_of_tune', 15, 40, 40, 0],
  // How many places there are.
  ['clash', 4, 9, 13, 0],
  ['clash_in_part', 4, 9, 13, 0],
  ['overtone_clash', 4, 9, 13, 0],
  ['tone_outside', 4, 9, 13, 0],
  // What is measured over all of the piece.
  ['silent_part', -47, -55, -49, -45],
  ['far_part', -16, -24, -19, -15],
]

describe('what they said of one section of several', () => {
  it.each(KINDS)('is held against what was measured there: %s', async (code, near, far, ...its) => {
    const [measured, wanted] = its
    const of = (each: Each): Report => told(code, each, { measured, wanted })
    const was = of({ A: far, B: near })
    const next = [of({ A: near, B: far }), of({ B: far }), of({ B: near }), was]
    expect(await after({ no: [2] }, was, ...next)).toEqual([
      // One like it that is no further off is asked about last.
      ...[['else@1', 'ask'], ['ask'], ['no@1']],
      ['ask', 'no@1'],
    ])
    expect(await after({ yes: [1, 2] }, was, ...next)).toEqual([
      ...[['ask', 'yes@1'], ['yes@1'], ['yes@1']],
      ['yes@1', 'yes@1'],
    ])
  })

  it('goes by the least that has to be left of a part in there as well', async () => {
    const least = (inB: number): Report => {
      const { problems } = told(
        'hidden_part',
        { A: 0.03, B: 0.03 },
        { measured: 0.03, wanted: 0.04 },
      )
      const bySection = [
        { section: 'A', measured: 0.03 },
        { section: 'B', measured: 0.03, wanted: inB },
      ]
      return says({ problems: [{ ...problems[0], bySection }] })
    }
    const next = [least(0.09), least(0.045)]
    expect(await after({ no: [1, 2] }, least(0.04), ...next)).toEqual([
      ['no@1', 'ask'],
      ['no@1', 'no@1'],
    ])
    expect(await after({ yes: [1, 2] }, least(0.09), least(0.04))).toEqual([['yes@1', 'ask']])
  })

  it('goes by how far over its limit it is, though a section by itself can lie under that', async () => {
    const of = (B: number): Report =>
      told('silent_part', { A: -50, B }, { measured: -47, wanted: -45 })
    expect(await after({ no: [2] }, of(-44), of(-46.9), of(-47.1))).toEqual([
      ...[
        ['ask', 'no@1'],
        ['ask', 'ask'],
      ],
    ])
  })

  it('goes by the hole of that section', async () => {
    const holes = (each: Each): Report => {
      const all = Object.keys(each)
      return says(
        {
          remarks: [
            remarkAt(
              'hollow',
              all.map((name) => inBar(barOf(name))),
              { sections: all },
            ),
          ],
        },
        SECTIONS.map((its): SectionReport => {
          const deep = its.name === 'A' ? each.A : each.B
          return deep === undefined ? its : { ...its, hole: { deep, bar: 1, beat: 2 } }
        }),
      )
    }
    const was = holes({ A: 16, B: 9 })
    const next = [holes({ B: 16 }), holes({ B: 10 }), holes({ A: 9, B: 16 })]
    expect(await after({ no: [2] }, was, ...next)).toEqual([['ask'], ['no@1'], ['else@1', 'ask']])
    expect(await after({ yes: [1, 2] }, was, ...next)).toEqual([
      ...[['yes@1'], ['yes@1'], ['ask', 'yes@1']],
    ])
  })

  it.each<[code: Code, was: number, as: number, further: number, wanted: number]>([
    ['crowded_low_end', -1, -1.5, 2.5, -3],
    ['loudness_missed', -16, -16.5, -20, -14],
  ])('is held against the one figure of %s, which is of all of them', async (code, ...its) => {
    const [measured, as, further, wanted] = its
    const of = (figure: number): Report =>
      told(code, { A: figure, B: figure }, { measured: figure, wanted }, true)
    expect(await after({ no: [2] }, of(measured), of(as), of(further))).toEqual([
      ...[
        ['else@1', 'no@1'],
        ['ask', 'ask'],
      ],
    ])
    expect(await after({ yes: [2] }, of(further), of(further), of(measured))).toEqual([
      ...[
        ['ask', 'yes@1'],
        ['ask', 'ask'],
      ],
    ])
  })
})

describe('what they said of a report from before, which has one figure', () => {
  const [near, far] = [0.06, 0.012]
  const of = (each: Each, isBefore = false): Report =>
    told('hidden_part', each, { measured: far, wanted: 0.07 }, isBefore)
  const was = of({ A: far, B: near }, true)

  it('is held against that in the section that is told first, and in no other one', async () => {
    const next = [of({ A: far }), of({ B: near }), of({ A: far, B: near })]
    // A no to a place of which nobody knows how it was is asked for once more.
    expect(await after({ no: [1] }, was, ...next)).toEqual([
      ...[['no@1'], ['else@1'], ['no@1', 'else@1']],
    ])
    expect(await after({ no: [2] }, was, ...next)).toEqual([['ask'], ['ask'], ['ask', 'ask']])
    // And a yes holds there until something is known.
    expect(await after({ yes: [1, 2] }, was, ...next)).toEqual([
      ...[['yes@1'], ['yes@1'], ['yes@1', 'yes@1']],
    ])
    // So it is with a version from before that is asked about by now.
    const its = of({ A: far, B: near })
    expect(await after({ no: [2] }, its, of({ A: near, B: far }, true))).toEqual([['ask', 'ask']])
  })

  it('stands in the very version that it was said of', async () => {
    const { hears, left } = listener()
    await hears(was, { no: [1, 2] })
    expect(await left(was, 'harbour-at-six@1')).toEqual(['no@1', 'no@1'])
    // Of a next one the same words do not say that it is so in the second of them.
    expect(await left(was)).toEqual(['no@1', 'ask'])
  })
})

describe('what they said in words', () => {
  const [near, far] = [0.06, 0.012]
  const of = (each: Each, measured = far): Report =>
    told('hidden_part', each, { measured, wanted: 0.07 })
  const was = of({ A: far, B: near })

  it('is held against what was measured in the section that they named', async () => {
    const next = [of({ B: near }), of({ B: far })]
    expect(await afterWords({ fine: ['hidden_part: voice in B'] }, was, ...next)).toEqual([
      ...[['no@1'], ['ask']],
    ])
    expect(await afterWords({ wrong: ['hidden_part: voice in A'] }, was, of({ A: near }))).toEqual([
      ['ask'],
    ])
  })

  it('is held against the figure of all of it where it is a no to all of it', async () => {
    const next = [of({ A: near, B: far }), of({ B: far }), of({ B: 0.005 })]
    expect(await afterWords({ fine: ['hidden_part: voice'] }, was, ...next)).toEqual([
      ...[['no@1', 'no@1'], ['no@1'], ['ask']],
    ])
  })

  it('stands as a yes to all of it wherever that is as it was', async () => {
    const next = [of({ B: near }), of({ A: near, B: near }, near)]
    expect(await afterWords({ wrong: ['hidden_part: voice'] }, was, ...next)).toEqual([
      ...[['yes@1'], ['ask', 'yes@1']],
    ])
  })
})

describe('what they said of notes that do not go together', () => {
  const clash = (...at: readonly (readonly [bar: number, notes: string])[]): Report =>
    says({
      problems: [
        wrongAt(
          'clash',
          at.map(([bar, notes]) => inBar(bar, { notes: notes.split(' ') })),
          { measured: at.length, wanted: 0 },
        ),
      ],
    })
  const [ONE, OTHER] = ['Eb4 D4', 'C#5 D4']

  it('is held against how often those are heard, where the report has the time of each', async () => {
    // Mended is what was wrong with other notes, and what is new is none of theirs.
    expect(await after({ yes: [1, 2] }, clash([2, ONE], [4, OTHER]), clash([2, ONE]))).toEqual([
      ['yes@1'],
    ])
    expect(await after({ no: [1] }, clash([2, ONE]), clash([2, ONE], [4, OTHER]))).toEqual([
      ['no@1', 'ask'],
    ])
    // Twice as often in that section is further off, and once more in another one is not.
    const next = [clash([2, ONE], [4, ONE]), clash([2, ONE], [12, ONE])]
    expect(await after({ no: [1] }, clash([2, ONE]), ...next)).toEqual([
      ['ask', 'ask'],
      ['no@1', 'else@1'],
    ])
    expect(await after({ yes: [1, 2] }, next[0], clash([2, ONE]))).toEqual([['ask']])
  })
})

describe('what a model is told of the next version', () => {
  const [near, far] = [0.06, 0.012]
  const of = (each: Each): Report => told('hidden_part', each, { measured: far, wanted: 0.07 })
  const was = of({ A: far, B: near })

  it('is not that they called fine what is further off in there than it was', async () => {
    const { hears, asks, next, shown } = listener()
    await hears(was, { yes: [1], no: [2] })
    const now = of({ B: far })
    expect(await asks(now)).toEqual([10])
    await next(now)
    expect(wrongIn(await shown())).toEqual([
      '1. hidden_part: hidden_part in B: 0.012 where 0.07 is wanted, at 0:18 (bar 10)',
    ])
  })

  it('is that they heard what is there as it was, where only another section was mended', async () => {
    const { hears, asks, next, shown } = listener()
    await hears(was, { yes: [1, 2] })
    const now = of({ B: near })
    expect(await asks(now)).toEqual([])
    await next(now)
    expect(wrongIn(await shown())).toEqual([
      '1. hidden_part: hidden_part in B: 0.06 where 0.07 is wanted, at 0:18 (bar 10) (the person heard this in harbour-at-six@1, here at 0:18 (bar 10))',
    ])
  })

  it('has the time that it is heard at by now, and above it stands when they heard it then', async () => {
    const { hears, next, shown } = listener()
    await hears(of({ B: near }), { yes: [1] })
    const [A, B] = SECTIONS
    const form = [
      ...[A, { ...A, bar: 9, startSec: 16, endSec: 32 }],
      { ...B, bar: 17, startSec: 32, endSec: 48 },
    ]
    await next(says({ problems: [wrongAt('hidden_part', [inBar(18)])] }, form))
    const lines = await shown()
    expect(lines).toContain(
      '- hidden_part of voice, last said of harbour-at-six@1 in a reel, at 0:18 (B, bar 10), 1 render since',
    )
    expect(wrongIn(lines)).toEqual([
      '1. hidden_part: as it was measured, at 0:34 (bar 18) (the person heard this in harbour-at-six@1, here at 0:34 (bar 18))',
    ])
  })
})
