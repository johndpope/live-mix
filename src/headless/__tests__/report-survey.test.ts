// How often a report stays silent of a fault, as docs/report.md has it. What is
// there between two marks is written by planting every fault in every piece with
// nothing wrong, at every strength:
//   SURVEY=write npx vitest run src/headless/__tests__/report-survey.test.ts
// What came of each is kept beside this file. Without the variable every figure
// of the page is held to that, and that to the list of faults and to a small
// part of the survey.

import { readFileSync, writeFileSync } from 'node:fs'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { type Fault, FAULTS } from '../faults'
import { wrongNote } from '../faults/notes'
import { turnedUp } from '../faults/parts'
import { BANDS, tilt } from '../faults/whole'
import { CLEAN_PIECES } from './report-pieces'
import {
  type Answered,
  answerTo,
  KEPT,
  keptOf,
  PAGE,
  pageWith,
  placesOf,
  readKept,
  survey,
  textOf,
  type Told,
  type Tried,
} from './report-survey'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

const page = (): string => readFileSync(PAGE, 'utf8')

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

describe.runIf(process.env.SURVEY === 'write')('the survey', () => {
  it('is run whole, kept, and written into the docs', async () => {
    const answered = await survey(new Reporter())
    writeFileSync(KEPT, keptOf(answered))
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

  it('is nothing where a remark names the same part and another change', () => {
    const wet = (part: string, change: string) => ({
      code: 'wet' as const,
      said: `most of it is "${part}" in "hall": {"spaces":{"hall":{${change}}}} takes it away`,
    })
    const [shorter, softer] = ['"params":{"lowDecay":1.2}', '"level":-11']
    const loud = faultOf('loud', ['wet'])
    const before = remarks(wet('keys', shorter))
    expect(answerTo(loud, before, remarks(wet('keys', softer)))).toEqual({
      ...{ answer: 'before', news: [] },
    })
    expect(answerTo(loud, before, remarks(wet('pad', shorter))).answer).toBe('named')
  })

  it('is never the name of one that nothing looks for', () => {
    expect(answerTo(odd, nothing, remarks(dark)).answer).toBe('else')
    expect(answerTo(odd, nothing, nothing).answer).toBe('nothing')
  })
})

describe('the survey in words', () => {
  /** What came of a fault at a place of a piece, from its weakest strength to its strongest. */
  const row = (
    piece: string,
    fault: Fault,
    place: string,
    ...answers: readonly (readonly [Answered['answer'], ...Answered['news']])[]
  ): Answered[] =>
    answers.map(([answer, ...news], at) => ({
      ...{ piece, fault, place, strength: fault.strengths[at], answer, news },
    }))
  const HIDDEN = ['named', 'hidden_part'] as const
  const DARK = ['named', 'dark'] as const
  const BOTH = ['named', 'hidden_part', 'dark'] as const
  const LOPSIDED = ['named', 'lopsided'] as const
  // Of five places a code is said at one, at two, at three, at four and at all of them.
  const ANSWERED = [
    ...row('one', covered, 'keys', HIDDEN, HIDDEN, [...BOTH, 'same_again'], BOTH),
    ...row('one', covered, 'bass', ['before'], DARK, DARK, BOTH),
    ...row('one', tilt, 'bass', ['nothing'], LOPSIDED, LOPSIDED, LOPSIDED),
    ...row('one', tilt, 'highs', ['nothing'], ['nothing'], ['nothing'], ['nothing']),
    ...row(
      'one',
      odd,
      '',
      ['else', 'limited', 'one_loudness'],
      ['nothing'],
      ['nothing'],
      ['nothing'],
    ),
    ...row('two', covered, 'keys', ['nothing'], HIDDEN, HIDDEN, BOTH),
    ...row('two', covered, 'pad', ['else', 'one_loudness'], DARK, HIDDEN, BOTH),
    ...row('two', covered, 'lead', ['nothing'], DARK, HIDDEN, BOTH),
    ...row('two', tilt, 'bass', ['nothing'], ['else', 'narrow'], ['nothing'], LOPSIDED),
    ...row('two', tilt, 'highs', ['nothing'], ['nothing'], ['else', 'one_loudness'], ['before']),
    ...row('two', odd, '', ['nothing'], ['nothing'], ['nothing'], ['nowhere']),
  ]

  it('counts what was said, and shows from where on each code speaks', () => {
    expect(textOf(ANSWERED).trim().split('\n')).toEqual([
      'Of 43 faults that were planted the report missed 20, which is 47 in 100.',
      '',
      '| What the report says of a fault | Faults | Missed |',
      '| --- | --: | --: |',
      '| What it is | 20 | 0 |',
      '| Something else that is new | 3 | 0 |',
      '| Nothing new, and it said the same of the piece without the fault | 2 | 2 |',
      '| Nothing new | 11 | 11 |',
      '| No code looks for it | 7 | 7 |',
      '| All | 43 | 20 |',
      '',
      'At how many of the places where it was planted the report says what the fault is, at each strength. `covered`, `tilt` are planted at each place that they fit: each part, each section or each band. The others are planted once in a piece: at its first place in the first piece, at its second in the second and so on, or at the next one that they fit. Another part, note, chord or moment of a piece may be told of from another strength on.',
      '',
      '| Fault | What is done | Looked for by | Weakest | Second | Third | Strongest | Missed |',
      '| --- | --- | --- | --- | --- | --- | --- | --: |',
      '| `covered` | what covered does (dB) | `hidden_part`, `dark` | 1: 1 of 5 | 2: 5 of 5 | 3: 5 of 5 | 4: 5 of 5 | 3 of 20 |',
      '| `tilt`, bass | one band of the whole lifted over the others (dB) | `lopsided` | 3: 0 of 2 | 6: 1 of 2 | 9: 1 of 2 | 12: 2 of 2 | 3 of 8 |',
      '| `tilt`, highs | one band of the whole lifted over the others (dB) | `lopsided` | 3: 0 of 2 | 6: 0 of 2 | 9: 0 of 2 | 12: 0 of 2 | 7 of 8 |',
      '| `odd` | what odd does (dB) | nothing | 1: 0 of 2 | 2: 0 of 2 | 3: 0 of 2 | 4: 0 of 1 | 7 of 7 |',
      '',
      'Where each code begins to speak: the weakest strength at which it is said at any of those places, and the one from which on it is said at half of them and at all of them.',
      '',
      '| Code | Fault | Counted in | Speaks first at | At half of them from | At all of them from |',
      '| --- | --- | --- | --: | --: | --: |',
      '| `hidden_part` | `covered` | dB | 1 | 3 | 4 |',
      '| `dark` | `covered` | dB | 2 | 4 | 4 |',
      '| `lopsided` | `tilt`, bass | dB | 6 | 6 | 12 |',
      '| `lopsided` | `tilt`, highs | dB | never | never | never |',
      '',
      'Each fault in each piece, from its weakest strength to its strongest. Where each part or each section has its turn it has four signs of its own, in the order in which the piece names them. `x`: the report says what the fault is. `o`: it says something else that is new. `=`: it says nothing new, and said what the fault is of the piece without it. `.`: it says nothing new. `-`: the fault fits nowhere.',
      '',
      '| Fault | one | two |',
      '| --- | --- | --- |',
      '| `covered` | xxxx =xxx | .xxx oxxx .xxx |',
      '| `tilt`, bass | .xxx | .o.x |',
      '| `tilt`, highs | .... | ..o= |',
      '| `odd` | o... | ...- |',
      '',
      'What is new where the report says something else. One fault can bring more than one of them.',
      '',
      '| What else is new | Faults |',
      '| --- | --: |',
      '| `one_loudness` | 3 |',
      '| `limited` | 1 |',
      '| `narrow` | 1 |',
    ])
  })

  it('is kept with a line for each place, and is the same when it is read again', () => {
    const faults = [covered, tilt, odd]
    const kept = keptOf(ANSWERED)
    expect(kept).toContain('\none | covered | bass | = | x dark | x dark | x hidden_part dark\n')
    expect(kept).toContain('\ntwo | odd |  | . | . | . | -\n')
    expect(readKept(kept, faults)).toEqual(ANSWERED)
    expect(() => readKept('one | nothing like it | bass | . | . | . | .', faults)).toThrow(
      'no fault',
    )
    expect(() => readKept('one | covered | bass | . | . | .', faults)).toThrow('no fault')
    expect(() => readKept('one | covered | bass | . | . | . | ?', faults)).toThrow('no sign')
  })
})

describe('the page about the report', () => {
  const kept = (): Answered[] => readKept(readFileSync(KEPT, 'utf8'))
  const AGAIN = 'write the page again with SURVEY=write'
  const inWords = ({ piece, fault, place, strength }: Tried): string =>
    [fault.name, strength, 'in', piece, place].join(' ').trim()
  const said = (each: Answered): string => `${inWords(each)}: ${each.answer} ${each.news.join()}`

  it('rests on every fault at each of its places in every piece, at every strength', () => {
    const all = Object.entries(CLEAN_PIECES).flatMap(([piece, document]) =>
      FAULTS.flatMap((fault) =>
        placesOf(fault, document).flatMap((place) =>
          fault.strengths.map((strength) => inWords({ piece, fault, place, strength })),
        ),
      ),
    )
    expect(kept().map(inWords), AGAIN).toEqual(all)
  })

  it('has no figure but those that follow from what is kept', async () => {
    expect(await pageWith(page(), textOf(kept())), AGAIN).toBe(page())
  })

  it('says of the weakest and the strongest faults in one piece what a report says of them', async () => {
    const isWanted = ({ piece, fault, place, strength }: Tried): boolean =>
      piece === 'waltz'
        ? ['', 'harp', 'A', 'low mids'].includes(place) &&
          [fault.strengths[0], fault.strengths[3]].includes(strength)
        : // It is too loud to be turned up so far, and the part that comes next has a turn of its own.
          piece === 'loop' && fault === turnedUp && place === 'sea' && strength === 12
    const reporter = new Reporter()
    const planted = vi.spyOn(reporter, 'changed')
    const some = await survey(reporter, isWanted)
    expect(some).toHaveLength(2 * FAULTS.length + 1)
    expect(some.map(({ answer }) => answer)).toEqual(expect.arrayContaining(['named', 'nothing']))
    expect(kept().filter(isWanted).map(said), AGAIN).toEqual(some.map(said))
    // It is the fourth of the pieces, so what is planted once is planted at its fourth place.
    const clean = await reporter.of(CLEAN_PIECES.waltz)
    const [first, fourth] = [0, 3].map((pick) => wrongNote.plant(clean, 0.25, pick)?.change)
    const changes = planted.mock.calls.map(([, change]) => change)
    expect(changes).toContainEqual(fourth)
    expect(changes).not.toContainEqual(first)
  }, 600_000)

  it('says in each piece at which strength a part begins to be told as hidden', async () => {
    // What moves first when a detector or a level does lies on both sides of there. In each piece the last such place.
    const around = Object.keys(CLEAN_PIECES).flatMap((piece) => {
      const own = kept().filter((each) => each.piece === piece)
      const isTold = ({ answer, news }: Answered): boolean =>
        answer === 'named' && news.includes('hidden_part')
      const begins = own.map((each, at) => {
        const weaker = at > 0 ? own[at - 1] : each
        const isSame = weaker.fault === each.fault && weaker.place === each.place
        return isSame && weaker.answer !== 'nowhere' && !isTold(weaker) && isTold(each)
      })
      const last = begins.lastIndexOf(true)
      return last < 0 ? [] : own.slice(last - 1, last + 1)
    })
    // There is one in each of them but the one that has a single part.
    expect(new Set(around.map(({ piece }) => piece)).size).toBe(
      Object.keys(CLEAN_PIECES).length - 1,
    )
    const wanted = around.map(inWords)
    const some = await survey(new Reporter(), (each) => wanted.includes(inWords(each)))
    expect(around.map(said), AGAIN).toEqual(some.map(said))
  }, 600_000)

  it('names the bands that it says nothing of when they are lifted', () => {
    const told = kept().filter(({ fault, answer }) => fault === tilt && answer === 'named')
    const bands = new Set(told.map(({ place }) => place))
    const unseen = BANDS.map(([name]) => name).filter((name) => !bands.has(name))
    expect(unseen.length).toBeGreaterThan(0)
    expect(page().replace(/\s+/g, ' ')).toContain(
      `Lifted by 12 dB, neither the ${unseen.join(' nor the ')} is told of`,
    )
  })

  it('has it between its two marks, and stays as it is around them', async () => {
    const [before, , after] = page().split(/(?<=<!-- survey:start -->)|(?=<!-- survey:end -->)/)
    expect(await pageWith(page(), 'It says:\n\n| a | b |\n| - | -: |\n| 1 | 2 |\n')).toBe(
      `${before}\n\nIt says:\n\n| a   |   b |\n| --- | --: |\n| 1   |   2 |\n\n${after}`,
    )
    for (const without of ['a page\n', page().replace('<!-- survey:end -->', '')]) {
      await expect(pageWith(without, '')).rejects.toThrow('no <!-- survey:start --> with an')
    }
  })
})
