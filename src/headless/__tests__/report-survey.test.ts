// How often a report stays silent of a fault, as docs/report.md has it. The
// table there is written by planting every fault in every piece with nothing
// wrong, at every strength:
//   SURVEY=write npx vitest run src/headless/__tests__/report-survey.test.ts
// Without the variable the table is held to the list of faults, and to a small
// part of the survey.

import { readFileSync, writeFileSync } from 'node:fs'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { type Fault, FAULTS } from '../faults'
import { CLEAN_PIECES } from './report-pieces'
import {
  type Answer,
  type Answered,
  answerTo,
  PAGE,
  pageWith,
  SIGNS,
  survey,
  type Told,
  textOf,
} from './report-survey'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

const page = (): string => readFileSync(PAGE, 'utf8')

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

describe.runIf(process.env.SURVEY === 'write')('the survey', () => {
  it('is run whole and written into the docs', async () => {
    const answered = await survey(new Reporter())
    // The page is read only now, so that what was written in it meanwhile stays.
    writeFileSync(PAGE, await pageWith(page(), textOf(answered)))
  }, 7_200_000)
})

/** A fault that is planted in no piece here: only its name and what is said of it count. */
const faultOf = (name: string, raises: Fault['raises']): Fault => ({
  ...{ name, said: `what ${name} does`, of: 'whole', unit: 'dB', strengths: [1, 2, 3, 4], raises },
  plant: () => undefined,
})
const covered = faultOf('covered', ['hidden_part', 'dark'])
const odd = faultOf('odd', [])

describe('what a report makes of a fault', () => {
  const nothing: Told = { problems: [], remarks: [] }
  const hidden = (part: string): Told => ({
    problems: [{ code: 'hidden_part', said: 'it is covered', parts: [part, 'pad'] }],
    remarks: [],
  })
  const remarks = (...all: readonly Told['remarks'][number][]): Told => ({
    problems: [],
    remarks: all,
  })
  const dark = { code: 'dark', said: 'there is little over 4 kHz' } as const
  const again = (section: string) => ({
    code: 'same_again' as const,
    said: `"${section}" is played 3 times`,
  })

  it('is its name where a code that looks for it is new', () => {
    expect(answerTo(covered, nothing, hidden('keys'))).toEqual({
      ...{ answer: 'named', news: ['hidden_part'] },
    })
    expect(answerTo(covered, nothing, remarks(again('A'), dark))).toEqual({
      ...{ answer: 'named', news: ['same_again', 'dark'] },
    })
  })

  it('names a code that is new of two parts once', () => {
    const [keys, bass] = ['keys', 'bass'].map(hidden)
    const both = { ...nothing, problems: [...keys.problems, ...bass.problems] }
    expect(answerTo(covered, nothing, both).news).toEqual(['hidden_part'])
  })

  it('is its name where the code was there of another part only', () => {
    expect(answerTo(covered, hidden('bass'), hidden('keys')).answer).toBe('named')
    expect(answerTo(covered, hidden('keys'), hidden('keys'))).toEqual({
      ...{ answer: 'before', news: [] },
    })
  })

  it('is something else where only another code is new, or the same one of another section', () => {
    expect(answerTo(covered, remarks(dark), remarks(dark, again('A')))).toEqual({
      ...{ answer: 'else', news: ['same_again'] },
    })
    expect(answerTo(covered, remarks(again('A')), remarks(again('A'), again('B')))).toEqual({
      ...{ answer: 'else', news: ['same_again'] },
    })
  })

  it('is nothing where nothing is new, also when something is said no more', () => {
    expect(answerTo(covered, remarks(again('A')), remarks(again('A'))).answer).toBe('nothing')
    expect(answerTo(covered, remarks(dark, again('A')), nothing)).toEqual({
      ...{ answer: 'nothing', news: [] },
    })
  })

  it('is never the name of one that nothing looks for', () => {
    expect(answerTo(odd, nothing, remarks(dark)).answer).toBe('else')
    expect(answerTo(odd, nothing, nothing).answer).toBe('nothing')
  })
})

describe('the survey in words', () => {
  /** What came of a fault in a piece, from its weakest strength to its strongest. */
  const row = (
    piece: string,
    fault: Fault,
    ...answers: readonly (readonly [Answered['answer'], ...Answered['news']])[]
  ): Answered[] =>
    answers.map(([answer, ...news], at) => ({
      ...{ piece, fault, strength: fault.strengths[at], answer, news },
    }))
  const ANSWERED = [
    ...row(
      ...(['one', covered] as const),
      ...([['nothing'], ['named', 'hidden_part'], ['named', 'dark'], ['named', 'dark']] as const),
    ),
    ...row(
      ...(['one', odd] as const),
      ...([['else', 'limited', 'one_loudness'], ['nothing'], ['nothing'], ['nothing']] as const),
    ),
    ...row(
      ...(['two', covered] as const),
      ...([['before'], ['before'], ['before'], ['named', 'hidden_part', 'dark']] as const),
    ),
    ...row(
      ...(['two', odd] as const),
      ...([['nothing'], ['nothing'], ['nothing'], ['nowhere']] as const),
    ),
    ...row(
      ...(['three', covered] as const),
      ...([
        ['else', 'one_loudness'],
        ['named', 'hidden_part'],
      ] as const),
      ...([
        ['named', 'dark'],
        ['named', 'dark'],
      ] as const),
    ),
  ]

  it('counts what was said, and shows from where on each code speaks', () => {
    expect(textOf(ANSWERED).trim().split('\n')).toEqual([
      'Of 19 faults that were planted the report missed 11, which is 58 in 100.',
      '',
      '| What the report says of a fault | Faults | Missed |',
      '| --- | --: | --: |',
      '| What it is | 7 | 0 |',
      '| Something else that is new | 1 | 0 |',
      '| Nothing new, and it said the same of the piece without the fault | 3 | 3 |',
      '| Nothing new | 1 | 1 |',
      '| No code looks for it | 7 | 7 |',
      '| All | 19 | 11 |',
      '',
      'In how many pieces the report says what the fault is, at each strength. A fault that fits nowhere in a piece was not planted in it.',
      '',
      '| Fault | What is done | Looked for by | Weakest | Second | Third | Strongest | Missed |',
      '| --- | --- | --- | --- | --- | --- | --- | --: |',
      '| `covered` | what covered does (dB) | `hidden_part`, `dark` | 1: 0 of 3 | 2: 2 of 3 | 3: 2 of 3 | 4: 3 of 3 | 4 of 12 |',
      '| `odd` | what odd does (dB) | nothing | 1: 0 of 2 | 2: 0 of 2 | 3: 0 of 2 | 4: 0 of 1 | 7 of 7 |',
      '',
      'Where each code begins to speak: the weakest strength at which it is said of any piece, and the one from which on it is said of half of them and of all of them.',
      '',
      '| Code | Fault | Counted in | Speaks first at | In half of the pieces from | In all of them from |',
      '| --- | --- | --- | --: | --: | --: |',
      '| `hidden_part` | `covered` | dB | 2 | never | never |',
      '| `dark` | `covered` | dB | 3 | 3 | 4 |',
      '',
      'Each fault in each piece, from its weakest strength to its strongest. `x`: the report says what the fault is. `o`: it says something else that is new. `=`: it says nothing new, and said what the fault is of the piece without it. `.`: it says nothing new. `-`: the fault fits nowhere.',
      '',
      '| Fault | one | two | three |',
      '| --- | --- | --- | --- |',
      '| `covered` | . x x x | = = = x | o x x x |',
      '| `odd` | o . . . | . . . - |  |',
      '',
      'What is new where the report says something else. One fault can bring more than one of them.',
      '',
      '| What else is new | Faults |',
      '| --- | --: |',
      '| `one_loudness` | 2 |',
      '| `limited` | 1 |',
    ])
  })
})

describe('the page about the report', () => {
  /** The tables between its two marks, row by row, each with its head and without the line under that. */
  const tablesOf = (text: string): string[][][] => {
    const [, survey = ''] = text.split(/<!-- survey:(?:start|end) -->/)
    const tables = survey.split(/\n\s*\n/).filter((part) => part.includes('|'))
    return tables.map((table) => {
      const rows = table.trim().split('\n')
      const cells = rows.map((row) => row.split('|').slice(1, -1))
      return cells.filter((_, at) => at !== 1).map((row) => row.map((cell) => cell.trim()))
    })
  }
  const marked = (text: string): string => `<!-- survey:start -->${text}<!-- survey:end -->`
  const inTicks = (name: string): string => `\`${name}\``
  const pieces = Object.keys(CLEAN_PIECES)
  /** The answers that its signs stand for, fault by fault and piece by piece. */
  const answersOn = (text: string): Map<string, (Answer | undefined)[]> => {
    const signs = Object.entries(SIGNS) as [Answer, string][]
    const [head, ...rows] = tablesOf(text)[3] ?? [[]]
    return new Map(
      rows.flatMap(([fault, ...cells]) =>
        cells.map((cell, at) => [
          `${fault} in ${head[at + 1]}`,
          cell.split(' ').map((sign) => signs.find(([, each]) => each === sign)?.[0]),
        ]),
      ),
    )
  }

  it('has a row for every fault with every strength, and for no other', () => {
    const [, byStrength = [], , byPiece = []] = tablesOf(page())
    expect(
      byStrength
        .slice(1)
        .map(([name, , , ...cells]) => [
          name,
          ...cells.slice(0, 4).map((cell) => cell.split(':')[0]),
        ]),
    ).toEqual(FAULTS.map(({ name, strengths }) => [inTicks(name), ...strengths.map(String)]))
    expect(byPiece.map(([name]) => name)).toEqual([
      'Fault',
      ...FAULTS.map(({ name }) => inTicks(name)),
    ])
    expect(byPiece[0]).toEqual(['Fault', ...pieces])
    for (const [, answers] of answersOn(page())) {
      expect(answers).toHaveLength(4)
      expect(answers).not.toContain(undefined)
    }
  })

  it('says of each fault what looks for it, and counts one that nothing looks for as missed', () => {
    const [, byStrength = [], byCode = []] = tablesOf(page())
    expect(byStrength.slice(1).map(([name, , by]) => [name, by])).toEqual(
      FAULTS.map(({ name, raises }) => [
        inTicks(name),
        raises.length > 0 ? raises.map(inTicks).join(', ') : 'nothing',
      ]),
    )
    const unseen = byStrength.filter(([, , by]) => by === 'nothing')
    expect(unseen.map(([name]) => name)).toEqual(['`late`', '`rest`'])
    for (const row of unseen) {
      const [missed, of] = (row.at(-1) ?? '').split(' of ')
      expect(Number(missed)).toBeGreaterThan(0)
      expect(missed).toBe(of)
    }
    expect(byCode.slice(1).map(([code, fault]) => [code, fault])).toEqual(
      FAULTS.flatMap(({ name, raises }) => raises.map((code) => [inTicks(code), inTicks(name)])),
    )
  })

  it('says of the weakest and the strongest faults in one piece what a report says of them', async () => {
    const answers = answersOn(page())
    const some = await survey(
      new Reporter(),
      (piece, { strengths }, strength) =>
        piece === 'waltz' && [strengths[0], strengths[3]].includes(strength),
    )
    expect(some).toHaveLength(2 * FAULTS.length)
    expect(some.map(({ answer }) => answer)).toEqual(expect.arrayContaining(['named', 'nothing']))
    for (const { piece, fault, strength, answer } of some) {
      const there = answers.get(`${inTicks(fault.name)} in ${piece}`)
      expect(
        `${fault.name} ${strength}: ${there?.[fault.strengths.indexOf(strength)]}`,
        'write the page again with SURVEY=write',
      ).toBe(`${fault.name} ${strength}: ${answer}`)
    }
  }, 120_000)

  it('has it between its two marks, and stays as it is around them', async () => {
    const [before, , after] = page().split(/(?<=<!-- survey:start -->)|(?=<!-- survey:end -->)/)
    expect(await pageWith(page(), 'It says:\n\n| a | b |\n| - | -: |\n| 1 | 2 |\n')).toBe(
      `${before}\n\nIt says:\n\n| a   |   b |\n| --- | --: |\n| 1   |   2 |\n\n${after}`,
    )
    for (const without of ['a page\n', page().replace('<!-- survey:end -->', '')]) {
      await expect(pageWith(without, '')).rejects.toThrow('no <!-- survey:start --> with an')
    }
  })

  it('counts what its signs show', () => {
    const answers = answersOn(page())
    const answered = pieces.flatMap((piece) =>
      FAULTS.flatMap((fault) =>
        fault.strengths.map((strength, at): Answered => ({
          ...{ piece, fault, strength, news: [] },
          answer: answers.get(`${inTicks(fault.name)} in ${piece}`)?.[at] ?? 'nowhere',
        })),
      ),
    )
    const text = textOf(answered)
    const [counts, byStrength, , byPiece] = tablesOf(marked(text))
    expect(page()).toContain(text.slice(0, text.indexOf('\n')))
    const [countsThere, byStrengthThere, , byPieceThere] = tablesOf(page())
    expect(countsThere).toEqual(counts)
    expect(byStrengthThere).toEqual(byStrength)
    expect(byPieceThere).toEqual(byPiece)
  })
})
