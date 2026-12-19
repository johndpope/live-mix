// How often a report was right, counted over records that are made by hand
// here, and what that changes in how the next one is told.

import { beforeEach, describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type Label, type Verdict } from '../listening/verdicts'
import { type ProblemCode, type RemarkCode, type Report, reportText, type Score } from '../report'
import { memoryRecords, type Records } from '../tools/records'
import { scoreIn } from './verdicts-support'

let records: Records
beforeEach(() => {
  records = memoryRecords()
})

const day = (number: number): string => new Date(Date.UTC(2026, 11, number)).toISOString()

/** A word on a code that the report said. */
const said = (code: string, heard: boolean, more: Partial<Label> = {}): Label => ({
  ...{ words: code, code, heard, told: true },
  ...more,
})

/** What a person said of a piece. */
const verdict = (of: string, labels: readonly Label[], more: Partial<Verdict> = {}): Verdict => ({
  ...{ form: 1, of, kind: 'piece', title: of, work: of, digest: 'aaaabbbbcccc' },
  ...{ when: day(1), turn: 1, labels },
  ...more,
})

const AT = { seconds: 4, parts: ['bass'] }
const LABEL = said('dry', true, { about: 'bass', section: 'A', number: 1, at: AT })
const TRUTH = { number: 1, what: 'found', at: AT }
const ANSWER = { number: 1, heard: true, truth: TRUTH }
const CHOICE = {
  ...{ number: 1, id: 'organ', preset: 'Soft', name: 'Soft organ', liked: true },
  content: 'lib:aaaabbbbcccc',
}
const REEL = { digest: 'aaaabbbbcccc', places: [1, 2], of: 'rain@1', kind: 'piece' }
const SAID = { code: 'dry', said: 'it is dry', parts: ['bass'], sections: ['A'] }
const NOTE = { part: 'bass', section: 'A' }
const SECTION = { name: 'A', bar: 1, bars: 8 }
const REPORT = {
  ...{ problems: [], remarks: [SAID], close: [SAID], outside: [NOTE], rubbing: [] },
  ...{ sections: [SECTION], bands: ['bass'] },
}
/** A record with all there can be in one, though none has all of it: a trial has no report, and a piece no places. */
const WHOLE = {
  ...{ ...verdict('rain@1', [LABEL]), said: 'so dry', liked: ['the end'] },
  ...{ blind: [ANSWER], unsure: [2], reel: REEL },
  ...{ folder: 'aaaabbbbcccc', was: ['ddddeeeeffff'] },
  ...{ chosen: { as: 'pad', sounds: [CHOICE] }, report: REPORT },
}

let count = 0
/** Keeps verdicts in this order, each under a name of its own. */
async function keep(
  ...verdicts: readonly (Verdict | Readonly<Record<string, unknown>>)[]
): Promise<void> {
  for (const each of verdicts) {
    count += 1
    await records.keep('verdicts', `record ${count}`, each as unknown as JsonObject)
  }
}

const score = (): Promise<Score | undefined> => scoreIn({ records })

describe('how often a report was right', () => {
  it('is not known while nobody has answered', async () => {
    expect(await score()).toBeUndefined()
    expect(await scoreIn({})).toBeUndefined()
  })

  it('is counted for each code, over the works they spoke of', async () => {
    await keep(
      verdict('rain@1', [said('narrow', true), said('dry', false)]),
      verdict('rain@2', [said('narrow', false)]),
      verdict('harbour@1', [said('narrow', true), said('hidden_part', true)]),
    )
    expect(await score()).toEqual({
      narrow: { heard: 2, not: 1 },
      dry: { heard: 0, not: 1 },
      hidden_part: { heard: 1, not: 0 },
    })
  })

  it('counts one work once, by the later word, whichever was kept first', async () => {
    const [first, last] = [
      verdict('rain@1', [said('narrow', true)], { when: day(1) }),
      verdict('rain@1', [said('narrow', false)], { when: day(2) }),
    ]
    await keep(first, last)
    expect(await score()).toEqual({ narrow: { heard: 0, not: 1 } })
    records = memoryRecords()
    await keep(last, first)
    expect(await score()).toEqual({ narrow: { heard: 0, not: 1 } })
  })

  it('takes two of one moment in the order in which they were said', async () => {
    const [first, last] = [
      verdict('rain@1', [said('narrow', false)], { turn: 9 }),
      verdict('rain@1', [said('narrow', true)], { turn: 10 }),
    ]
    await keep(last, first)
    expect(await score()).toEqual({ narrow: { heard: 1, not: 0 } })
  })

  it('leaves an earlier word where the later one is on something else', async () => {
    await keep(
      verdict('rain@1', [said('hidden_part', true, { about: 'bass' }), said('dry', true)]),
      ...['pad', 'Bass', 'bass+'].map((about) =>
        verdict('rain@1', [said('hidden_part', false, { about })], { when: day(2) }),
      ),
    )
    // The bass is still hidden to them, though the others are not.
    expect(await score()).toEqual({
      ...{ hidden_part: { heard: 1, not: 0 }, dry: { heard: 1, not: 0 } },
    })
    await keep(verdict('rain@1', [said('hidden_part', false, { about: 'bass' })], { when: day(3) }))
    expect(await score()).toMatchObject({ hidden_part: { heard: 0, not: 1 } })
  })

  it('takes a word on all of a piece for each part and each place of it', async () => {
    const at = (seconds: number) => ({ at: { seconds }, about: 'bass' })
    await keep(
      verdict('rain@1', [said('hidden_part', true, at(12)), said('hidden_part', false, at(14))]),
    )
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    // What they do not hear in one place, they can still hear in the other.
    await keep(verdict('rain@1', [said('hidden_part', false, at(14))], { when: day(2) }))
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    await keep(verdict('rain@1', [said('hidden_part', false, at(12))], { when: day(3) }))
    expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
    await keep(verdict('rain@1', [said('hidden_part', true)], { when: day(4) }))
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    await keep(verdict('rain@1', [said('hidden_part', true, at(12))], { when: day(5) }))
    await keep(verdict('rain@1', [said('hidden_part', false)], { when: day(6) }))
    expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
    // What is said of one part in one place later on is on it as well.
    await keep(verdict('rain@1', [said('hidden_part', true)], { when: day(7) }))
    await keep(verdict('rain@1', [said('hidden_part', false, at(12))], { when: day(8) }))
    expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
  })

  it.each<[string, number, number, { readonly heard: number; readonly not: number }]>([
    ['begins in the other', 11, 5, { heard: 0, not: 1 }],
    ['goes on into the other', 5, 4, { heard: 0, not: 1 }],
    ['begins where the other ends', 12, 6, { heard: 1, not: 0 }],
    ['ends where the other begins', 4, 4, { heard: 1, not: 0 }],
  ])(
    'takes two places for one where they have a moment in common, as one that %s',
    async (_, seconds, lasts, limited) => {
      const [first, other] = [
        said('limited', true, { at: { seconds: 8, lasts: 4 } }),
        said('limited', false, { at: { seconds, lasts } }),
      ]
      await keep(verdict('rain@1', [first]), verdict('rain@1', [other], { when: day(2) }))
      expect(await score()).toEqual({ limited })
    },
  )

  it('has what they heard in one place, where they did not in another of the same breath', async () => {
    const [one, other] = [said('narrow', true, { number: 1 }), said('narrow', false, { number: 2 })]
    await keep(verdict('rain@1', [one, other]))
    expect(await score()).toEqual({ narrow: { heard: 1, not: 0 } })
  })

  it('counts a document that was changed under one name as another work', async () => {
    await keep(
      verdict('rain@1', [said('narrow', true)]),
      verdict('rain@1', [said('narrow', false)], { digest: 'ddddeeeeffff', when: day(2) }),
    )
    expect(await score()).toEqual({ narrow: { heard: 1, not: 1 } })
  })

  it('has nothing of what no report said, of a trial, and of what is not to count', async () => {
    await keep(
      verdict('rain@1', [
        said('dark', true, { told: false }),
        said('dry', false, { told: false }),
        { words: 'late claps', heard: true, told: false },
        said('narrow', true, { aside: true }),
      ]),
      verdict('trial-of-pads@1', [said('narrow', true)], { kind: 'trial' }),
    )
    expect(await score()).toEqual({})
  })

  it('counts a record that has all there can be in one', async () => {
    await keep(WHOLE)
    expect(await score()).toEqual({ dry: { heard: 1, not: 0 } })
  })

  it.each<[string, Readonly<Record<string, unknown>>]>([
    ['of a later form', { form: 2 }],
    ['of nothing', { of: null }],
    ['of no work', { work: 5 }],
    ['of a folder that is none', { folder: 5 }],
    ['of one that had a mark that is none', { was: ['aaaabbbbcccc', 5] }],
    ['with no date', { when: 5 }],
    ['with no turn', { turn: null }],
    ['with words of theirs that are no text', { said: 5 }],
    ['with something they liked that is no text', { liked: ['the end', 5] }],
    ['with labels that are none', { labels: 'none' }],
    ['with no labels', { labels: undefined }],
    ['with a label that is none', { labels: [5] }],
    ['with a label of no words', { labels: [{ ...LABEL, words: undefined }] }],
    ['with a label that they did not say', { labels: [{ ...LABEL, heard: undefined }] }],
    ['with a label of no report', { labels: [{ ...LABEL, told: undefined }] }],
    ['with a code that is none', { labels: [{ ...LABEL, code: ['dry'] }] }],
    ['with a part that is none', { labels: [{ ...LABEL, about: 5 }] }],
    ['with a section that is none', { labels: [{ ...LABEL, section: 5 }] }],
    ['with a place of no number', { labels: [{ ...LABEL, number: '2' }] }],
    ['with a place that is none', { labels: [{ ...LABEL, at: null }] }],
    ['with a place at no time', { labels: [{ ...LABEL, at: { bar: 5 } }] }],
    ['with parts at a place that are no list', { labels: [{ ...LABEL, at: { ...AT, parts: 5 } }] }],
    ['with notes at a place that are no list', { labels: [{ ...LABEL, at: { ...AT, notes: 5 } }] }],
    ['with a chord at a place that is none', { labels: [{ ...LABEL, at: { ...AT, over: 5 } }] }],
    ['with answers that are none', { blind: 5 }],
    ['with an answer to no place', { blind: [{ ...ANSWER, number: undefined }] }],
    ['with an answer that is neither yes nor no', { blind: [{ ...ANSWER, heard: 'maybe' }] }],
    ['with an answer to nothing there is', { blind: [{ ...ANSWER, truth: 5 }] }],
    ['with an answer at no time', { blind: [{ ...ANSWER, truth: { ...TRUTH, at: {} } }] }],
    ['with places they cannot tell that are none', { unsure: 2 }],
    ['with one of those that is none', { unsure: [2, null] }],
    ['with a reel that is none', { reel: 5 }],
    ['with a reel of no places', { reel: { digest: 'aaaabbbbcccc' } }],
    ['with a reel of no name', { reel: { ...REEL, of: 5 } }],
    ['with a reel of no kind of thing', { reel: { ...REEL, kind: 5 } }],
    ['with choices that are none', { chosen: { as: 'pad', sounds: 5 } }],
    ['with choices for nothing', { chosen: { sounds: [CHOICE] } }],
    ...(['number', 'id', 'name', 'liked'] as const).map((has): [string, JsonObject] => [
      `with a choice that has no ${has}`,
      { chosen: { as: 'pad', sounds: [{ ...CHOICE, [has]: null }] } },
    ]),
    ['with a preset that is none', { chosen: { as: 'pad', sounds: [{ ...CHOICE, preset: 5 }] } }],
    [
      'with a file in which there is nothing',
      { chosen: { as: 'pad', sounds: [{ ...CHOICE, content: 5 }] } },
    ],
    ['with a report that is none', { report: null }],
    ['with a report of no problems', { report: { ...REPORT, problems: undefined } }],
    ['with a report of no remarks', { report: { ...REPORT, remarks: undefined } }],
    ['with problems that are none', { report: { ...REPORT, problems: 5 } }],
    ['with a remark that is none', { report: { ...REPORT, remarks: [null] } }],
    ['with a remark of no code', { report: { ...REPORT, remarks: [{ ...SAID, code: null }] } }],
    ['with a problem of no words', { report: { ...REPORT, problems: [{ ...SAID, said: null }] } }],
    ['with a problem of no parts', { report: { ...REPORT, problems: [{ ...SAID, parts: 5 }] } }],
    [
      'with a problem of figures that are no list',
      { report: { ...REPORT, problems: [{ ...SAID, bySection: 5 }] } },
    ],
    [
      'with a problem of a figure in no section',
      { report: { ...REPORT, problems: [{ ...SAID, bySection: [{ measured: 5 }] }] } },
    ],
    [
      'with a remark at no time',
      { report: { ...REPORT, remarks: [{ ...SAID, at: [{ bar: 5 }] }] } },
    ],
    ['with a note of no part', { report: { ...REPORT, outside: [{ ...NOTE, part: null }] } }],
    ['with a note in no section', { report: { ...REPORT, rubbing: [{ ...NOTE, section: null }] } }],
    ['with something close that is none', { report: { ...REPORT, close: 'dry' } }],
    ['with something close of no words', { report: { ...REPORT, close: [{ code: 'dry' }] } }],
    ['with a section of no bar', { report: { ...REPORT, sections: [{ ...SECTION, bar: null }] } }],
    ['with bands that are no list', { report: { ...REPORT, bands: 'bass' } }],
  ])('passes over a record %s', async (_, wrong) => {
    await keep({ ...WHOLE, ...wrong })
    expect(await score()).toBeUndefined()
    await keep(verdict('rain@1', [said('narrow', true)]))
    expect(await score()).toEqual({ narrow: { heard: 1, not: 0 } })
  })

  it('stops nothing where the records cannot be read', async () => {
    const all = () => Promise.reject(new Error('"verdicts" cannot be read: it is no folder'))
    expect(await scoreIn({ records: { ...records, all } })).toBeUndefined()
  })
})

// --- What it changes ------------------------------------------------------------------------

const REMARKS = {
  narrow: 'the sides lie 20 dB under the middle',
  dry: 'nothing in it stands in a room',
  all_play: 'every part plays in every section',
} as const

/** A report with these remarks, in this order. */
const report = (codes: readonly RemarkCode[], problems: readonly ProblemCode[] = []): Report => ({
  ...{ format: 1, title: 'Rain' },
  problems: problems.map((code) => ({ code, said: `this is ${code}` })),
  remarks: codes.map((code) => ({
    code,
    said: `${(REMARKS as Partial<Record<RemarkCode, string>>)[code] ?? `this is ${code}`}`,
  })),
  whole: {
    ...{ seconds: 8, sampleRate: 48_000, channels: 2, loudness: -16, loudest: -12, peak: -1 },
    ...{ range: 3, width: -9, balance: [], silence: [0, 0] },
  },
})

/** Records in which `heard` works of `of` had it right, and the others not. */
async function answered(code: string, heard: number, of: number): Promise<Score | undefined> {
  await keep(
    ...Array.from({ length: of }, (_, n) => verdict(`${code}@${n + 1}`, [said(code, n < heard)])),
  )
  return score()
}

const remarksIn = (text: string): string[] =>
  text.split('\n').filter((line) => line.startsWith('- '))

describe('a remark in a report', () => {
  const headOf = (text: string): string | undefined =>
    text.split('\n').find((line) => line.startsWith('worth a look'))

  it('has its code over it, by which an answer can name it, in the order they are told in', async () => {
    const codes = ['narrow', 'dry', 'all_play', 'dark'] as const
    const told = report(codes)
    expect(headOf(reportText(told))).toBe('worth a look (narrow, dry and all_play):')
    // The fourth is named under them.
    expect(reportText(told)).toContain('- and 1 more in the report: dark')
    const scored = await answered('narrow', 0, 4)
    expect(headOf(reportText(told, { score: scored }))).toBe(
      'worth a look (dry, all_play and dark):',
    )
    const twice = report(['same_again', 'same_again'])
    expect(headOf(reportText(twice))).toBe('worth a look (same_again):')
  })
})

describe('a remark that they mostly do not hear', () => {
  const codes = ['narrow', 'dry', 'all_play'] as const
  const asItWas = [
    '- the sides lie 20 dB under the middle',
    '- nothing in it stands in a room',
    '- every part plays in every section',
  ]

  it.each([
    [0, 3],
    [2, 5],
    [2, 7],
    [4, 4],
  ])('is told as ever where they heard it %i times in %i', async (heard, of) => {
    const scored = await answered('narrow', heard, of)
    expect(scored).toEqual({ narrow: { heard, not: of - heard } })
    const text = reportText(report(codes), { score: scored })
    expect(remarksIn(text)).toEqual(asItWas)
    expect(text).toBe(reportText(report(codes)))
  })

  it.each([
    [0, 4, 'heard 0 times in 4'],
    [1, 4, 'heard 1 time in 4'],
    [1, 5, 'heard 1 time in 5'],
    [2, 8, 'heard 2 times in 8'],
  ])(
    'comes after the others where they heard it %i times in %i, and says so',
    async (heard, of, told) => {
      const text = reportText(report(codes), { score: await answered('narrow', heard, of) })
      expect(remarksIn(text)).toEqual([asItWas[1], asItWas[2], `${asItWas[0]} (${told})`])
    },
  )

  it('says so as well where only its code is told', async () => {
    const more = ['narrow', 'limited', 'dry', 'dark', 'all_play'] as const
    const text = reportText(report(more), { score: await answered('narrow', 1, 5) })
    expect(remarksIn(text)).toEqual([
      ...['- this is limited', '- nothing in it stands in a room', '- this is dark'],
      '- and 2 more in the report: all_play and narrow (heard 1 time in 5)',
    ])
  })

  it('keeps its place among others of its kind, which all come last', async () => {
    await answered('dry', 0, 4)
    const text = reportText(report(['narrow', 'dry', 'all_play']), {
      score: await answered('narrow', 1, 4),
    })
    expect(remarksIn(text)).toEqual([
      '- every part plays in every section',
      '- the sides lie 20 dB under the middle (heard 1 time in 4)',
      '- nothing in it stands in a room (heard 0 times in 4)',
    ])
  })

  it('is no problem, which keeps its place whatever they hear', async () => {
    const wrong = report([], ['hidden_part', 'far_part'])
    const scored = await answered('hidden_part', 0, 9)
    expect(scored).toEqual({ hidden_part: { heard: 0, not: 9 } })
    expect(reportText(wrong, { score: scored })).toBe(reportText(wrong))
  })
})
