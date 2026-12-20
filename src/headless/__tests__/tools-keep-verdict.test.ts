// What a person says of what they heard, as a model passes it on: which words
// count for the report and which do not, what is turned down, and what the
// model is told of it.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import {
  asDocument,
  keepReel,
  type ReelDocument,
  type ReelRecord,
  type ReelTruth,
  type TrialSound,
} from '../listening/kept'
import { type Label, type Verdict } from '../listening/verdicts'
import { listed } from '../names'
import {
  canSay,
  outlinePiece,
  type PieceReport,
  type Problem,
  PROBLEMS,
  type Remark,
  REMARKS,
  type Report,
  UNSEEN,
} from '../report'
import { quotedUpTo } from '../say'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { makeMusic } from '../tools/make-music'
import { measureAudio } from '../tools/measure-audio'
import { memoryWorks } from '../tools/memory-works'
import { asTold } from '../tools/profiles'
import { digestOf, memoryRecords, recordOf } from '../tools/records'
import { readRejections, type ReadRejections } from '../tools/rejections'
import { callTool, type ToolAnswer } from '../tools/tool'
import { type KeptWork, type Work, type WorkKind } from '../tools/works'
import { pieceOf } from './piece-support'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'
import {
  BLIND,
  HARBOUR,
  hidden,
  inShort,
  lessonLines,
  NAME,
  NARROW,
  part,
  PIECE,
  REEL,
  report,
  scoreIn,
  TRIAL,
  TRUTH,
} from './verdicts-support'
import { soundOf } from './works-cases'

vi.mock('../tools/profiles', { spy: true })
vi.mock('../tools/rejections', { spy: true })
vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const NOW = '2026-12-15T17:00:00.000Z'

let host: ToolHost
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) })
  host = hostOf()
})
afterEach(() => {
  vi.useRealTimers()
  vi.mocked(asTold).mockReset()
  vi.mocked(readRejections).mockReset()
})

// --- What is spoken of -------------------------------------------------------------------------

let count = 0
/** Keeps something that was made, the next version of its title. */
const made = (
  title: string,
  its: Report = report(title),
  kind: WorkKind = 'piece',
  document: JsonObject = { title, count: (count += 1) },
  variations = 1,
): Promise<KeptWork> => {
  const work: Work = { kind, title, document, report: its }
  return host.works.keep(
    work,
    Array.from({ length: variations }, (_, n) => soundOf(n)),
  )
}

/** Harbour at six, as its only version. */
const harbour = (): Promise<KeptWork> => made('Harbour at six', HARBOUR)

// --- What comes of it ----------------------------------------------------------------------------

const call = (said: JsonObject): Promise<ToolAnswer> => callTool(keepVerdict, said, host)

/** What the model is told, where it is kept. */
async function told(said: JsonObject): Promise<string> {
  const { text, failed } = await call(said)
  if (failed) throw new Error(text)
  return text
}

/** What is said against it, one line for each, where nothing is kept. */
async function wrong(said: JsonObject): Promise<string[]> {
  const before = (await kept()).length
  const { text, failed } = await call(said)
  expect(failed).toBe(true)
  expect(await kept()).toHaveLength(before)
  const [first, ...lines] = text.split('\n')
  expect(first).toBe('Nothing was kept:')
  return lines.map((line) => line.replace(/^- /, ''))
}

async function kept(): Promise<Verdict[]> {
  const all = (await host.records?.all('verdicts')) ?? []
  return all.map(({ record }) => record as unknown as Verdict).sort((a, b) => a.turn - b.turn)
}

const labels = async (): Promise<readonly Label[]> => (await kept()).at(-1)?.labels ?? []

// --- A piece --------------------------------------------------------------------------------------

describe('what a person said of a piece', () => {
  it('is kept whole, beside a copy of what the report said of that version', async () => {
    const work = await harbour()
    await call({
      ...{ of: 'harbour-at-six@1', said: 'nice, but the claps come late', liked: ['the groove'] },
      ...{ wrong: ['late claps', 'hidden_part: bass'], fine: ['narrow'] },
    })
    const all = (await host.records?.all('verdicts')) ?? []
    expect(all).toHaveLength(1)
    const [{ name, record }] = all
    expect(name.startsWith(`${recordOf(work)} ${NOW} `)).toBe(true)
    expect(record).toEqual({
      ...{ form: 1, of: 'harbour-at-six@1', kind: 'piece', title: 'Harbour at six' },
      ...{ work: 'harbour-at-six@1', digest: recordOf(work).split(' ')[1], when: NOW, turn: 1 },
      ...{ said: 'nice, but the claps come late', liked: ['the groove'] },
      labels: [
        { words: 'late claps', heard: true, told: false },
        { words: 'hidden_part: bass', code: 'hidden_part', about: 'bass', heard: true, told: true },
        { words: 'narrow', code: 'narrow', heard: false, told: true },
      ],
      report: {
        // What was offered against it is left out, and all that it rests on is there.
        problems: [
          {
            ...{ code: 'hidden_part', said: '"bass" is covered in bridge' },
            ...{ parts: ['bass', 'strings low'], measured: 0.05, wanted: 0.07 },
            at: [{ seconds: 12, section: 'bridge', bar: 5 }],
          },
          {
            ...{ code: 'hidden_part', said: '"strings" is covered in bridge' },
            ...{ parts: ['strings', 'strings low'], measured: 0.05, wanted: 0.07 },
            at: [{ seconds: 30, section: 'bridge', bar: 5 }],
          },
        ],
        remarks: HARBOUR.remarks,
        ...{ close: HARBOUR.close, unseen: [{ code: 'timing' }], limited: 2.4, overLoudness: 14.2 },
        sections: [{ name: 'bridge', bar: 1, bars: 16 }],
        whole: HARBOUR.whole,
      },
    })
  })

  it('is kept with who made the report and what it was told beside, where that is known', async () => {
    const work = await harbour()
    const open = async () => ({ work: { ...work, liveMix: '9.8.7' } })
    host = { ...host, works: { ...host.works, open } }
    // Of the recordings a report can say more than their name, and that is all that is kept.
    const profile = { title: 'late nights', of: 3, balance: [], outside: [], near: [] }
    vi.mocked(asTold).mockResolvedValue({ ...HARBOUR, profile })
    await call({ of: 'harbour-at-six@1', said: 'nice' })
    expect((await kept())[0].report).toMatchObject({ liveMix: '9.8.7', profile: 'late nights' })
  })

  it('is kept with the bands that the report named, where it says that some are far over', async () => {
    const lopsided: Remark = { code: 'lopsided', said: 'some bands are far over' }
    const bandsOf = async (balance: readonly number[], ...remarks: readonly Remark[]) => {
      const its = report('Rain', { remarks })
      const { name } = await made('Rain', { ...its, whole: { ...its.whole, balance } })
      await call({ of: name, said: 'nice' })
      return (await kept()).at(-1)?.report?.bands
    }
    expect(await bandsOf([14, 0, 0, 0, 0, 0, 12], lopsided)).toEqual(['sub', 'air'])
    expect(await bandsOf([14, 0, 0, 0, 0, 0, 12], NARROW)).toBeUndefined()
    // It was told by another limit than the one of now. The strongest is the one that a reel asks about.
    expect(await bandsOf([0, 5, 0, 0, 0, 0, 4], lopsided)).toEqual(['bass'])
  })

  it('is held against the report as it was told, which is another one beside recordings', async () => {
    await harbour()
    await reel()
    // Beside them it is dark, and as narrow as they are.
    const remarks: Remark[] = [
      { code: 'dark', said: 'its highs lie 4 dB under what "late nights" spans' },
    ]
    vi.mocked(asTold).mockResolvedValue({ ...HARBOUR, remarks })
    const text = await told({ of: 'harbour-at-six@1', wrong: ['dark', 'late'], fine: ['narrow'] })
    expect(inShort(await labels())).toEqual(['+dark told', '+"late"', '-narrow'])
    expect(text).toContain('\n- what the report said: hidden_part and dark\n')
    expect((await kept())[0].report?.remarks).toEqual(remarks)
    // The reel was cut from what it was told without them.
    await call({ of: NAME, no: [2], fine: ['dark'] })
    expect(inShort(await labels())).toEqual(['-dark told', '-narrow told'])
    expect((await kept())[1].report?.remarks).toEqual(remarks)
  })

  it('takes back what they heard of the report also where that does not say it any more, and says so', async () => {
    await harbour()
    await call({ of: 'harbour-at-six@1', wrong: ['narrow'] })
    vi.mocked(asTold).mockResolvedValue({ ...HARBOUR, remarks: [] })
    expect(await told({ of: 'harbour-at-six@1', fine: ['narrow'] })).toBe(
      'Kept for harbour-at-six@1.\nThat takes back what they said before: narrow.',
    )
  })

  it('is on a reel that asks what the report says with recordings beside it, or without', async () => {
    await harbour()
    const [narrow] = REEL.places.slice(1)
    const [question, at] = ['Is it dark here?', { seconds: 3 }]
    await reel({ ...REEL, places: [{ number: 1, question, code: 'dark', at }] })
    await reel({ ...REEL, places: [narrow] })
    const dark: Remark = { code: 'dark', said: 'its highs lie 4 dB under them', at: [at] }
    vi.mocked(asTold).mockResolvedValue({ ...HARBOUR, problems: [], remarks: [dark] })
    expect(await told({ of: NAME, yes: [1] })).toContain(
      'The report was right about dark (place 1).',
    )
    expect(await told({ of: 'reel-of-harbour-at-six@2', no: [2] })).toContain(
      'They did not hear narrow (place 2), which the report said.',
    )
  })

  it('is kept without recordings that it was once read beside and that are not there any more', async () => {
    const work = await harbour()
    await host.records?.keep('beside', recordOf(work), { profile: 'late nights' })
    await call({ of: 'harbour-at-six@1', said: 'nice' })
    expect((await kept())[0].report).not.toHaveProperty('profile')
  })

  it('is answered with the version it is kept for, and with what follows from it', async () => {
    const said = ['hidden_part', 'narrow', 'one_bar']
    const others = [...Object.keys(PROBLEMS), ...Object.keys(REMARKS)].filter(
      (code) => canSay('piece', code) && !said.includes(code),
    )
    await harbour()
    const text = await told({
      ...{ of: 'harbour-at-six@1', said: 'nice, but the claps come late' },
      ...{ wrong: ['late claps', 'hidden_part: bass', 'dark'], fine: ['narrow', 'dry'] },
    })
    expect(text.split('\n')).toEqual([
      'Kept for harbour-at-six@1.',
      'The report was right about hidden_part of "bass".',
      'They heard dark, which the report did not say: it missed that.',
      'They did not hear narrow, which the report said.',
      'The report did not say dry, so there is nothing to answer in that.',
      '"late claps" has no code, so it stands under what nothing looks for. Where one of these is meant, send it again with that in front, as in "timing: late claps":',
      '- what the report said: hidden_part, narrow and one_bar',
      `- what it did not say: ${listed(others)}`,
      `- what a report looks at in part or not at all: ${listed(Object.keys(UNSEEN))}`,
      'A change that answers what is wrong goes to make_music: {"from": "harbour-at-six@1", "change": {…}}',
    ])
  })

  it('is answered once for each thing, however often it is in it', async () => {
    await harbour()
    const wrongs = ['narrow', 'too narrow', 'dark', 'dry', 'timing: hats', 'timing: claps']
    const text = await told({ of: 'harbour-at-six@1', wrong: wrongs })
    expect(text.split('\n').slice(1)).toEqual([
      'The report was right about narrow.',
      'They heard dark and dry, which the report did not say: it missed them.',
      'Nothing looks for timing yet. What they said is kept in their words: "timing: hats" and "timing: claps".',
      expect.stringMatching(/^A change that answers what is wrong goes to make_music: /),
    ])
  })

  it('is answered without the codes of a report that has none', async () => {
    await made('Rain')
    const text = await told({ of: 'rain@1', wrong: ['late claps'], fine: ['the groove'] })
    expect(text.split('\n').slice(1)).toEqual([
      expect.stringMatching(
        /^"late claps" has no code, so it stands under what nothing looks for\. /,
      ),
      expect.stringMatching(/^- what it did not say: silent, .+ and [a-z_]+$/),
      expect.stringMatching(/^- what a report looks at in part or not at all: recorded_notes, /),
      '"the groove" in "fine" is no code of a report, so it answers nothing. The report has no code in it. What they liked goes into "liked".',
      expect.stringMatching(/^A change that answers what is wrong goes to make_music: /),
    ])
  })

  it('is answered with the whole name of the piece where that is to be sent again', async () => {
    const { name } = await made('A song about the harbour at seven in the morning', HARBOUR)
    expect(name).toHaveLength(50)
    expect(await told({ of: name, wrong: ['narrow'] })).toContain(
      `make_music: {"from": "${name}", "change": {…}}`,
    )
    const work = await reel({ ...BLIND, of: name })
    if (host.records) await keepReel(host.records, work, TRUTH)
    const text = await told({ of: work.name, yes: [1, 2, 3], wrong: ['an odd tail'] })
    expect(text).toContain(`ask what they heard there, and send it with "of": "${name}".`)
    expect(text).toContain(`If they say it of the piece itself, send it with "of": "${name}".`)
  })

  it('stands under what nothing looks for, where the report has no word for it', async () => {
    await harbour()
    await call({ of: 'harbour-at-six@1', said: 'the claps are late', wrong: ['late claps'] })
    const text = await told({})
    expect(text).toContain(
      'What nothing looks for, in their words, the newest first:\n- harbour-at-six@1: "late claps"',
    )
  })

  it.each<[string, readonly (readonly string[])[]]>([
    ['later', [['The lead is gone'], ['far_part: the lead is gone']]],
    ['before', [['far_part: the lead is gone'], ['the lead is gone!']]],
    ['in one breath', [['the lead is gone', 'far_part - the lead is gone']]],
    [
      'where a sign is all it lacked',
      [['far part the lead is gone'], ['far_part: the lead is gone']],
    ],
  ])('stands under a code alone where one was put in front of it %s', async (_, calls) => {
    await harbour()
    let last = ''
    for (const said of calls) {
      last = await told({ of: 'harbour-at-six@1', wrong: [...said, 'the end'] })
    }
    expect(last).toContain('\n"the end" has no code, so it stands under what nothing looks for.')
    const score = await told({})
    expect(score).toContain('They heard what the report did not say: far_part in 1 version.')
    expect(score).toMatch(/\n- harbour-at-six@1: "the end"\n(?!- harbour)/)
    // It is no complaint of its own here. A lesson of it still quotes their words.
    expect(score).not.toMatch(/- harbour-at-six@1: "[^"]*lead is gone/)
  })

  it('stands where the same was fine before, and no more once it is fine', async () => {
    await harbour()
    const all: JsonObject[] = [{ fine: ['timing: late claps'] }, { wrong: ['late claps'] }]
    for (const said of all) await call({ of: 'harbour-at-six@1', ...said })
    expect(await told({})).toContain('\n- harbour-at-six@1: "late claps"\n')
    await call({ of: 'harbour-at-six@1', fine: ['timing: late claps'] })
    // It is named once more, as what they no longer call wrong.
    const claps = (await told({})).split('\n').filter((line) => line.includes('claps'))
    expect(claps).toEqual([
      '1 matter they spoke of again and no longer call wrong: "late claps" (harbour-at-six@1).',
    ])
  })

  it('stands beside other words with a code, and beside those on another work', async () => {
    await harbour()
    await harbour()
    await call({ of: 'harbour-at-six@1', wrong: ['the lead is gone', 'the lead'] })
    await call({ of: 'harbour-at-six@1', wrong: ['far_part: the lead goes', 'timing: is gone'] })
    await call({ of: 'harbour-at-six@2', wrong: ['far_part: the lead is gone'] })
    // Two that lie under one code are two complaints, though one of them names nobody.
    await call({ of: 'harbour-at-six@1', wrong: ['timing: the bass drags'] })
    const score = await told({})
    for (const words of ['the lead is gone', 'the lead', 'timing: is gone']) {
      expect(score).toContain(`- harbour-at-six@1: "${words}"`)
    }
  })

  it('can be a sign alone where it was kept before, which is not every other sign', async () => {
    await harbour()
    await call({ of: 'harbour-at-six@1', wrong: ['the lead is gone', 'first', 'second', 'third'] })
    const signs = new Map([
      ['first', '?!'],
      ['second', '\u{1F44E}'],
      ['third', '\u{1F634}'],
    ])
    const [{ name, record }] = (await host.records?.all('verdicts')) ?? []
    const labels = (record.labels as unknown as Label[]).map((label) => ({
      ...label,
      words: signs.get(label.words) ?? label.words,
    }))
    await host.records?.keep('verdicts', name, { ...record, labels } as unknown as JsonObject)
    const left = async (): Promise<string[]> =>
      (await told({}))
        .split('\n')
        .flatMap((line) => /^- harbour-at-six@1: "(.+)"$/.exec(line)?.[1] ?? [])
    expect((await left()).sort()).toEqual(['the lead is gone', ...signs.values()].sort())
    // Nothing is kept of one any more, and what was is taken back by the very same.
    await call({ of: 'harbour-at-six@1', fine: ['\u{1F44E}'] })
    expect((await left()).sort()).toEqual(['the lead is gone', '?!', '\u{1F634}'].sort())
  })

  it('is right, missed or a complaint where it was wrong, by what the report said', async () => {
    await harbour()
    await call({ of: 'harbour-at-six@1', wrong: ['narrow', 'dark', 'too long', 'timing'] })
    expect(inShort(await labels())).toEqual(['+narrow told', '+dark', '+"too long"', '+timing'])
  })

  it('is not heard, or answers nothing, where it was fine', async () => {
    await harbour()
    const text = await told({ of: 'harbour-at-six@1', fine: ['narrow', 'dark', 'the groove'] })
    expect(inShort(await labels())).toEqual(['-narrow told', '-dark', '-"the groove"'])
    expect(text).toContain(
      '"the groove" in "fine" is no code of a report, so it answers nothing. The report said hidden_part, narrow and one_bar. What they liked goes into "liked".',
    )
    expect(text).not.toContain('make_music')
    expect(await scoreIn(host)).toEqual({ narrow: { heard: 0, not: 1 } })
    // Nobody heard those two, so the report missed nothing and nobody complained.
    expect(await told({})).not.toMatch(/dark|groove/)
  })

  it('is missed once in a version, of however many of its parts', async () => {
    await harbour()
    await call({ of: 'harbour-at-six@1', wrong: ['hidden_part: lead', 'hidden_part: hats'] })
    await call({ of: 'harbour-at-six@1', wrong: ['timing: hats', 'timing: claps'] })
    const score = await told({})
    expect(score).toContain('They heard what the report did not say: hidden_part in 1 version.')
    expect(score).toContain('they spoke of timing in 1 version:')
  })

  it.each(['hidden_part', 'hidden part', 'Hidden-Part', 'hidden parts', ' HIDDEN_PARTS '])(
    'is read as the code it names: %s, of each part that the report says it of',
    async (words) => {
      await harbour()
      await call({ of: 'harbour-at-six@1', wrong: [words] })
      expect(inShort(await labels())).toEqual([
        ...['+hidden_part bass told', '+hidden_part strings told'],
      ])
    },
  )

  it.each([
    'hidden_part: bass',
    'hidden_part "bass"',
    'hidden_part bass',
    'hidden part: the Bass is gone',
    'hidden_part (bass)',
    'hidden_part:\nthe bass',
    'hidden_part: the bass under the strings low',
  ])('is read with the part it names, which is not the other one: %s', async (words) => {
    await harbour()
    await call({ of: 'harbour-at-six@1', wrong: [words] })
    expect(inShort(await labels())).toEqual(['+hidden_part bass told'])
    expect((await labels())[0].words).toBe(words)
  })

  it('means the longer name where one is in the other, and that is a part the report did not name', async () => {
    await harbour()
    const text = await told({ of: 'harbour-at-six@1', wrong: ['hidden_part: strings low'] })
    expect(inShort(await labels())).toEqual(['+hidden_part strings low'])
    expect(text).toContain(
      'They heard hidden_part of "strings low", which the report did not say: it missed that.',
    )
  })

  it.each([[['pad', 'pad+', 'Keys', 'keys']], [['keys', 'Keys', 'pad+', 'pad']]])(
    'is of the part that is written as it is, where another has the same letters: %j',
    async (names) => {
      const its = { problems: [hidden('pad', 3), hidden('keys', 9)], piece: PIECE }
      await made('Rain', report('Rain', { ...its, piece: { ...PIECE, parts: names.map(part) } }))
      const wrongs = ['pad', 'pad+', 'keys', 'Keys'].map((name) => `hidden_part: ${name}`)
      await call({ of: 'rain@1', wrong: wrongs })
      expect(inShort(await labels())).toEqual([
        ...['+hidden_part pad told', '+hidden_part pad+'],
        ...['+hidden_part keys told', '+hidden_part Keys'],
      ])
      // What is said of one of them later is not said of the other.
      await call({ of: 'rain@1', fine: ['hidden_part: pad+', 'hidden_part: Keys'] })
      expect(await scoreIn(host)).toEqual({ hidden_part: { heard: 1, not: 0 } })
    },
  )

  it('is of every name that a remark begins with, and of those it has no room for', async () => {
    const many = (said: string): Report => report('Many', { remarks: [{ code: 'one_bar', said }] })
    await harbour()
    await call({ of: 'harbour-at-six@1', wrong: ['one_bar'] })
    expect(inShort(await labels())).toEqual(['+one_bar hats told', '+one_bar claps told'])
    await call({ of: 'harbour-at-six@1', fine: ['one_bar: lead'] })
    expect(inShort(await labels())).toEqual(['-one_bar lead'])
    await made('Many', many('"a", "b", "c", "d" and 2 more play the same bar each over and over'))
    await call({ of: 'many@1', wrong: ['one_bar: lead'] })
    expect(inShort(await labels())).toEqual(['+one_bar lead told'])
  })

  it('is of two parts that are in each other’s way, whichever is named, and not of one that covers another', async () => {
    const crowded = (name: string): Problem => ({
      ...{ code: 'crowded_low_end', said: `"${name}" is as strong as "bass"` },
      parts: [name, 'bass'],
    })
    const covered: Problem = { code: 'hidden_part', said: '"lead" is covered by "strings"' }
    const problems = [
      crowded('strings'),
      crowded('claps'),
      { ...covered, parts: ['lead', 'strings'] },
    ]
    await made('Rain', report('Rain', { problems }))
    const wrongs = ['crowded_low_end: the bass', 'crowded_low_end: claps', 'hidden_part: strings']
    await call({ of: 'rain@1', wrong: wrongs })
    expect(inShort(await labels())).toEqual([
      ...['+crowded_low_end strings told', '+crowded_low_end claps told'],
      ...['+crowded_low_end claps told', '+hidden_part strings'],
    ])
  })

  it('is read with the section it names, for whatever the report says it of there', async () => {
    const [verse] = PIECE.sections
    // One of them is called as a part is, and the part is meant before it.
    const sections = ['A', 'B', 'the end', 'Bass'].map((name) => ({ ...verse, name }))
    const at = [{ seconds: 12, section: 'A' }, { seconds: 90 }]
    const problems: Problem[] = [
      { code: 'hidden_part', said: '"bass" is covered', parts: ['bass'], at },
      { code: 'far_part', said: '"lead" is far away', parts: ['lead'] },
      { code: 'empty_section', said: '"the end" is mostly silent', sections: ['the end'] },
    ]
    const remarks: Remark[] = [
      { code: 'same_again', said: '"A" is played 3 times and is written once' },
      { code: 'one_bar', said: '"hats" play the same bar', at: [{ seconds: 90, section: 'B' }] },
      { code: 'wrong_notes', said: 'one note is outside the key: F4 ("keys" in A, bar 1, beat 4)' },
      { code: 'low_thirds', said: '"claps" play thirds low down' },
    ]
    const outside = [
      { part: 'lead', section: 'A', bar: 1, beat: 4, note: 'F4', times: 1, over: null },
    ]
    const piece = { ...PIECE, sections, outside }
    await made('Rain', report('Rain', { problems, remarks, piece }))
    const wrongs = [
      ...['hidden_part in A', 'hidden_part: the bass, in B', 'hidden_part: B', 'far_part in B'],
      ...['empty_section: the end', 'empty_section: A', 'hidden_part: lead in A'],
      'hidden_part: the Bass',
      ...['same_again: A', 'same_again: B', 'one_bar in B', 'one_bar in A'],
      ...['wrong_notes in A', 'wrong_notes in B', 'low_thirds in B'],
    ]
    await call({ of: 'rain@1', wrong: wrongs })
    expect(inShort(await labels())).toEqual([
      ...['+hidden_part bass in A told', '+hidden_part bass in B', '+hidden_part B'],
      ...['+far_part lead in B told', '+empty_section the end told', '+empty_section A'],
      ...['+hidden_part lead in A', '+hidden_part bass told'],
      ...['+same_again A told', '+same_again B', '+one_bar hats in B told'],
      ...['+one_bar A', '+wrong_notes lead in A told', '+wrong_notes B'],
      '+low_thirds claps in B told',
    ])
    // A letter by itself is a section only as that is written.
    expect(await wrong({ of: 'rain@1', wrong: ['hidden_part: a bit too soft'] })).toEqual([
      'The report says hidden_part of "bass", and what stands behind it in "wrong" names no part or section. Name the one they mean, "hidden_part: bass", or send "hidden_part" alone for all that the report says of it.',
    ])
  })

  it('is of whoever the words of a report name, as those are written today', async () => {
    const outline = outlinePiece(
      await pieceOf({
        ...{ tempo: 96, key: 'C major' },
        parts: { keys: 'felt-piano', tines: 'tine-piano', flute: 'flute' },
        sections: {
          'part one': {
            ...{ bars: 4, chords: 'C' },
            play: {
              keys: '[C2 E2]:4 | F#4:2 G4:2 | C4:4 | E4:4',
              tines: '[C4 E4]:4',
              flute: 'F4:4 | G4:4 | E4:4 | G4:4',
            },
          },
        },
        form: ['part one', 'part one', 'part one'],
      }),
    )
    const piece = { ...PIECE, ...outline.piece } as PieceReport
    await made('Tune', report('Tune', { remarks: outline.remarks, piece }))
    const codes = ['wrong note', 'rubbing_notes', 'low third', 'same_again', 'one_bar']
    await call({ of: 'tune@1', wrong: codes })
    expect(inShort(await labels())).toEqual([
      ...['+wrong_notes keys told', '+rubbing_notes flute told', '+low_thirds keys told'],
      ...['+same_again part one told', '+one_bar tines told'],
    ])
    await call({ of: 'tune@1', fine: ['wrong_notes in part one', 'low_thirds: flute'] })
    expect(inShort(await labels())).toEqual([
      ...['-wrong_notes keys in part one told', '-low_thirds flute'],
    ])
  })

  it('is of a part and a section with any name they can have, though the words of a report have it on one line', async () => {
    const names = ['4', "le piano d'été", 'low  end', 'R&B_keys +', 'クリック']
    const [end, play] = ['the  very end', Object.fromEntries(names.map((name) => [name, 'C4:4']))]
    const outline = outlinePiece(
      await pieceOf({
        ...{ tempo: 96, key: 'C major' },
        parts: Object.fromEntries(names.map((name) => [name, 'felt-piano'])),
        sections: { [end]: { bars: 4, play } },
        form: [end, end, end],
      }),
    )
    const piece = { ...PIECE, ...outline.piece } as PieceReport
    await made('Tune', report('Tune', { remarks: outline.remarks, piece }))
    await call({ of: 'tune@1', wrong: ['one_bar', 'same_again'] })
    const about = async () => (await labels()).map((label) => [label.about, label.told])
    expect(await about()).toEqual([...names, end].map((name) => [name, true]))
    const each = [...names.map((name) => `one_bar: ${name}`), 'same_again: the very end']
    await call({ of: 'tune@1', wrong: each })
    expect(await about()).toEqual([...names, end].map((name) => [name, true]))
  })

  it('is read by a code that only this report has', async () => {
    const later = { code: 'off_beat', said: '"bass" is late', parts: ['bass'] }
    await made('Rain', report('Rain', { problems: [later as unknown as Problem] }))
    await call({ of: 'rain@1', wrong: ['off_beat: bass', 'off beat'] })
    expect(inShort(await labels())).toEqual(['+off_beat bass told', '+off_beat bass told'])
  })

  it('is right about the whole of it, whatever part is named beside', async () => {
    await harbour()
    await call({ of: 'harbour-at-six@1', wrong: ['narrow: the lead'] })
    expect(inShort(await labels())).toEqual(['+narrow lead told'])
  })

  it.each([
    ...['narrow', 'too narrow', 'Too  narrow!', 'narrow: all of it', 'narrow, and flat', 'narrow?'],
    ...[
      'narrow - all of it',
      'narrow — all of it',
      'narrow (very)',
      'narrow; very',
      'narrow "here"',
    ],
  ])('is a code of one word where that stands alone: %s', async (words) => {
    await harbour()
    await call({ of: 'harbour-at-six@1', wrong: [words] })
    expect(inShort(await labels())).toEqual(['+narrow told'])
  })

  it('is no code where it only begins with the same word', async () => {
    await harbour()
    const words = [
      'narrow-minded lead',
      'dry vocals',
      'clean guitar is too loud',
      'one bar too long',
      'darkness',
      'late_claps',
      'one_barred_window',
      '3 notes at once',
    ]
    await call({ of: 'harbour-at-six@1', wrong: words })
    expect(inShort(await labels())).toEqual(words.map((each) => `+"${each}"`))
  })

  it('can be given under what a report does not look at, with their words', async () => {
    await harbour()
    const text = await told({ of: 'harbour-at-six@1', wrong: ['timing: late claps'] })
    expect(await labels()).toEqual([
      { words: 'timing: late claps', code: 'timing', about: 'claps', heard: true, told: false },
    ])
    expect(text).toContain(
      'Nothing looks for timing yet. What they said is kept in their words: "timing: late claps".',
    )
    expect(await told({})).toContain('- harbour-at-six@1: "timing: late claps"')
  })

  it('asks for more where their words are all there is, since those cannot be counted', async () => {
    await harbour()
    await made('Rain')
    await made('Footstep', report('Footstep', { piece: undefined }), 'sound')
    const alone =
      'Their words alone cannot be counted. Where they say what is wrong, send that in "wrong" as well'
    expect(await told({ of: 'harbour-at-six@1', said: 'the bass is gone' })).toBe(
      `Kept for harbour-at-six@1.\n${alone}, and in "fine" what the report said and they did not hear, of hidden_part, narrow and one_bar.`,
    )
    for (const of of ['rain@1', 'footstep@1']) {
      expect(await told({ of, said: 'lovely' })).toBe(`Kept for ${of}.\n${alone}.`)
    }
    // It was heard, and the score says so.
    expect(await told({})).toContain('They spoke of 3 works.')
  })

  it('is kept as liked, which is no answer to the report', async () => {
    await harbour()
    expect(await told({ of: 'harbour-at-six@1', liked: ['the groove', 'the end'] })).toBe(
      'Kept for harbour-at-six@1.',
    )
    expect(await kept()).toMatchObject([{ liked: ['the groove', 'the end'], labels: [] }])
    expect(await scoreIn(host)).toEqual({})
  })

  it('is kept twice where they spoke twice, and the later word on each thing counts', async () => {
    await harbour()
    await call({ of: 'harbour-at-six@1', said: 'too narrow', wrong: ['narrow', 'late claps'] })
    await call({ of: 'harbour-at-six@1', said: 'no, it is fine', fine: ['narrow'] })
    expect((await kept()).map(({ said, turn }) => [said, turn])).toEqual([
      ...[
        ['too narrow', 1],
        ['no, it is fine', 2],
      ],
    ])
    expect(await scoreIn(host)).toEqual({ narrow: { heard: 0, not: 1 } })
    expect(await told({})).toContain('- harbour-at-six@1: "late claps"')
  })

  it('is kept as the next one also where one before it was thrown away', async () => {
    await harbour()
    for (const said of ['one', 'two']) await call({ of: 'harbour-at-six@1', said })
    const all = (await host.records?.all('verdicts')) ?? []
    const { name = '' } = all.find(({ record }) => record.said === 'one') ?? {}
    await host.records?.drop('verdicts', name)
    await call({ of: 'harbour-at-six@1', said: 'three' })
    expect((await kept()).map(({ said, turn }) => `${said} ${turn}`)).toEqual(['two 2', 'three 3'])
  })

  it('is kept as it was said, however long it is and whatever signs are in it, and told cut', async () => {
    await harbour()
    const words = `"We said:\n\t'no'" ${'la '.repeat(1700)}\\ end`
    expect(words.length).toBeGreaterThan(5000)
    const text = await told({ of: 'harbour-at-six@1', said: words, wrong: [words] })
    expect((await kept())[0]).toMatchObject({ said: words, labels: [{ words }] })
    // No longer than the answer to three letters, but for the start of the words themselves.
    const short = await told({ of: 'harbour-at-six@1', said: 'odd', wrong: ['odd'] })
    expect(text.length - short.length).toBeLessThan(60)
    const score = await told({})
    expect(score).toContain(
      `- harbour-at-six@1: "\\"We said: 'no'\\" la la la la la la la la la la..."`,
    )
    // Their words are cut to a line, and the lesson of them writes no call out,
    // since a call with cut words in it would take nothing off.
    const [long, ofThem] = score.split('\n').filter((line) => line.includes("We said: 'no'"))
    expect([long.length, ofThem.length].map((all) => all < 200)).toEqual([true, true])
    expect(ofThem).toMatch(
      /la\.\.\." of harbour-at-six, said once\. It is taken off by its very words in "fine", with harbour-at-six@1 in "of"\.$/,
    )
    expect(ofThem).not.toContain('keep_verdict {')
  })
})

describe('words that are turned down', () => {
  it('are a code that is written wrong, which would else be kept as a complaint', async () => {
    await harbour()
    expect(await wrong({ of: 'harbour-at-six@1', wrong: ['hiden_part: bass'] })).toEqual([
      '"hiden_part" in "wrong" is no code of a report. Was "hidden_part" meant? If not, say it in other words.',
    ])
    expect(await wrong({ of: 'harbour-at-six@1', fine: ['Hiden_Parts'] })).toEqual([
      '"Hiden_Parts" in "fine" is no code of a report. Was "hidden_part" meant? If not, say it in other words.',
    ])
  })

  it('are not those that begin with a part or a section that is called much like a code', async () => {
    const [verse] = PIECE.sections
    const piece = {
      ...PIECE,
      parts: [part('one_bass')],
      sections: [{ ...verse, name: 'far_past' }],
    }
    await made('Rain', report('Rain', { piece }))
    const wrongs = ['one_bass is too loud', 'far_past drags']
    await call({ of: 'rain@1', wrong: wrongs })
    expect(inShort(await labels())).toEqual(wrongs.map((each) => `+"${each}"`))
  })

  it.each(['my secret words', 'the bassoon', 'the dog'])(
    'are a code with words behind it that name nobody it was said of: %s',
    async (words) => {
      await harbour()
      expect(await wrong({ of: 'harbour-at-six@1', fine: [`hidden_part: ${words}`] })).toEqual([
        'The report says hidden_part of "bass" and "strings", and what stands behind it in "fine" names no part or section. Name the one they mean, "hidden_part: bass", or send "hidden_part" alone for all that the report says of it.',
      ])
    },
  )

  it('are answered with a name that can be sent as it stands there, however long it is', async () => {
    const long = 'the strings that hold the last chord for so long'
    const its = { problems: [hidden(long, 3)], piece: { ...PIECE, parts: [part(long)] } }
    await made('Rain', report('Rain', its))
    const [asks] = await wrong({ of: 'rain@1', wrong: ['hidden_part: those'] })
    const [, name = ''] = /Name the one they mean, "([^"]+)"/.exec(asks) ?? []
    await call({ of: 'rain@1', wrong: [name] })
    expect(inShort(await labels())).toEqual([`+hidden_part ${long} told`])
  })

  it('are wrong and fine at once', async () => {
    await harbour()
    const both = { wrong: ['hidden_part', 'late claps'], fine: ['hidden_part: bass', 'Late claps'] }
    expect(await wrong({ of: 'harbour-at-six@1', ...both })).toEqual([
      'hidden_part of "bass" is in it as heard and as not heard. Send one of the two.',
      'The same words are in "wrong" and in "fine". Send them in one of the two.',
    ])
  })

  it.each<[string, () => Promise<unknown>]>([
    ['harbour-at-six@1', harbour],
    [NAME, () => harbour().then(() => reel())],
    ['trial-of-chords@1', () => trial()],
  ])('are signs alone, which are no word on anything of %s', async (of, make) => {
    await make()
    const saysNothing = (list: string): string =>
      `An entry of "${list}" has no letter and no number in it, so there is nothing to keep of it. Send it in words, or leave it out.`
    for (const signs of ['...', '!?', ' — ', '"…"']) {
      expect(await wrong({ of, wrong: [signs] })).toEqual([saysNothing('wrong')])
      expect(await wrong({ of, liked: [signs] })).toEqual([saysNothing('liked')])
    }
    // All of the call is to be sent again, and what is wrong with a list is said once.
    expect(await wrong({ of, said: 'hm', wrong: ['...', '!?'], liked: ['!'] })).toEqual([
      saysNothing('liked'),
      saysNothing('wrong'),
    ])
    // Their own words are kept as they were said, and a letter of any script is one.
    expect(await told({ of, said: '...', wrong: ['\u592a\u6696'] })).toMatch(/^Kept for /)
  })

  it('are a number where there is nothing to count', async () => {
    await harbour()
    const all: JsonObject[] = [{ wrong: ['2', 'narrow'] }, { wrong: ['2.'] }, { fine: ['#12'] }]
    for (const said of all) {
      expect(await wrong({ of: 'harbour-at-six@1', ...said })).toEqual([
        '"wrong" and "fine" take codes of the report and words, and no numbers. The places of a reel go to "yes" and "no".',
      ])
    }
  })

  it('are never told again in what turns them down, and neither are they in an error', async () => {
    await harbour()
    const mine = 'nobody is to read this'
    const text = [
      ...(await wrong({ of: 'harbour-at-six@9', said: mine, wrong: [mine], liked: [mine] })),
      ...(await wrong({ of: 'harbour-at-six@1', said: mine, wrong: [mine, `dry_: ${mine}`, '7'] })),
      ...(await wrong({ of: 'harbour-at-six@1', wrong: [`hidden_part: ${mine}`], yes: [1] })),
    ]
    host = {
      ...host,
      records: {
        ...memoryRecords(),
        keep: () => Promise.reject(new Error('"verdicts" cannot be written')),
      },
    }
    const { text: failure, failed } = await call({
      of: 'harbour-at-six@1',
      said: mine,
      wrong: [mine],
    })
    expect(failed).toBe(true)
    expect(failure).toBe('keep_verdict failed: "verdicts" cannot be written')
    expect(text.join()).not.toContain('nobody')
  })
})

// --- Which version ----------------------------------------------------------------------------------

describe('what a verdict is of', () => {
  it('is a version that is there, or nothing is kept', async () => {
    await harbour()
    await harbour()
    expect(await wrong({ of: 'harbour-at-six@9', said: 'nice' })).toEqual([
      '"harbour-at-six" has no version 9. It has versions 1 and 2. Nearest: harbour-at-six@2, harbour-at-six@1.',
    ])
    expect(await wrong({ of: 'harbor-at-six@1', said: 'nice' })).toEqual([
      'There is nothing named "harbor-at-six@1". Nearest: harbour-at-six.',
    ])
  })

  it('is said with its number where there are several, and is kept for the only one', async () => {
    await harbour()
    expect(await told({ of: 'Harbour at six', liked: ['it'] })).toBe(
      'Kept for harbour-at-six@1, the only version there is.',
    )
    expect((await kept())[0]).toMatchObject({ of: 'harbour-at-six@1', liked: ['it'] })
    await harbour()
    expect(await wrong({ of: 'harbour-at-six', said: 'nice' })).toEqual([
      '"harbour-at-six" has several versions: harbour-at-six@2 and harbour-at-six@1. Say which one they heard.',
    ])
    await harbour()
    expect(await wrong({ of: 'harbour-at-six', said: 'nice' })).toEqual([
      '"harbour-at-six" has several versions: harbour-at-six@3, harbour-at-six@2 and harbour-at-six@1. Say which one they heard.',
    ])
  })

  it('is said with its number where only the last one is left', async () => {
    await harbour()
    const { works } = host
    const last = await harbour()
    const all = async () =>
      (await works.all()).map((each) => ({ ...each, versions: each.versions.slice(-1) }))
    host = { ...host, works: { ...works, all } }
    expect(await told({ of: 'harbour-at-six', liked: ['it'] })).toBe(
      `Kept for ${last.name}, the only version there is.`,
    )
  })

  it('is nothing that nobody can have heard, and nothing that was not made here', async () => {
    await host.works.draft({ kind: 'piece', title: 'Rain', document: {} })
    expect(await wrong({ of: 'rain@draft', said: 'nice' })).toEqual([
      'rain@draft is a draft, which nobody has heard. Make it, and keep what they say of the version it becomes.',
    ])
    const mine =
      '"of" is something that was made here, by its name, such as "harbour-at-six@2". A file and a sound of the library are none of these: "reject" takes a sound that is not to be offered again.'
    for (const of of ['/home/me/song.wav', '/home/me/songs', 'song.flac', 'lib:aaaabbbbcccc']) {
      expect(await wrong({ of, said: 'nice' })).toEqual([mine])
    }
  })

  it('is one of several variations, where they said which', async () => {
    await made('Footstep', report('Footstep', { piece: undefined }), 'sound', { number: 1 }, 3)
    const text = await told({ of: 'footstep@1-2', wrong: ['too bright'] })
    expect(text).toContain('Kept for footstep@1-2.\n')
    // A change goes to all of its variations.
    expect(text).toContain(
      '\nA change that answers what is wrong goes to make_sound: {"from": "footstep@1", "change": {…}}',
    )
    expect((await kept())[0]).toMatchObject({ of: 'footstep@1-2', work: 'footstep@1' })
    expect((await kept())[0].report).not.toHaveProperty('limited')
    await made('Door', report('Door', { piece: undefined }), 'sound')
    expect(await told({ of: 'door@1-1', liked: ['it'] })).toBe('Kept for door@1.')
    expect(await wrong({ of: 'footstep@1-9', said: 'nice' })).toEqual([
      '"footstep@1" has no variation 9. It has 3. Nearest: footstep@1-3, footstep@1-2, footstep@1-1.',
    ])
  })

  it('is another work where its document was changed under the same name', async () => {
    const [first, second] = [{ tempo: 90 }, { tempo: 120 }]
    const names: string[] = []
    for (const document of [first, second]) {
      host = { ...host, works: memoryWorks() }
      names.push(recordOf(await made('Harbour at six', HARBOUR, 'piece', document)))
      await call({ of: 'harbour-at-six@1', wrong: ['narrow'] })
    }
    const all = (await host.records?.all('verdicts')) ?? []
    expect(all).toHaveLength(2)
    for (const name of names) {
      expect(all.filter((each) => each.name.startsWith(`${name} `))).toHaveLength(1)
    }
    expect(await scoreIn(host)).toEqual({ narrow: { heard: 2, not: 0 } })
  })
})

// --- A reel -------------------------------------------------------------------------------------------

const reel = (its: ReelDocument = REEL): Promise<KeptWork> =>
  made(its.title, report(its.title, { piece: undefined }), 'reel', asDocument(its))

describe('the answers to a reel', () => {
  it('are words on what the report says at each place, and when that is', async () => {
    const piece = await harbour()
    await reel()
    const text = await told({ of: NAME, said: 'the first, yes', yes: [1], no: [2, 4] })
    expect((await kept())[0]).toMatchObject({
      ...{ of: NAME, kind: 'reel', title: 'Reel of Harbour at six', said: 'the first, yes' },
      ...{ work: 'harbour-at-six@1', digest: recordOf(piece).split(' ')[1] },
      labels: [
        {
          ...{ number: 1, words: 'Is the bass gone here?', code: 'hidden_part', about: 'bass' },
          ...{ at: { seconds: 12, section: 'bridge', bar: 5 }, heard: true, told: true },
        },
        { number: 2, code: 'narrow', at: { seconds: 3 }, heard: false, told: true },
        { number: 4, code: 'hidden_part', about: 'strings', heard: false, told: true },
      ],
      report: { problems: [{ code: 'hidden_part' }, { code: 'hidden_part' }] },
    })
    expect((await kept())[0]).not.toHaveProperty('blind')
    expect(text.split('\n')).toEqual([
      `Kept for ${NAME}, which was cut from harbour-at-six@1.`,
      'The report was right about hidden_part of "bass" (place 1).',
      'They did not hear narrow (place 2) and hidden_part of "strings" (place 4), which the report said.',
      '3 has no answer yet: one they cannot tell goes to "unsure".',
      'A change that answers what is wrong goes to make_music: {"from": "harbour-at-six@1", "change": {…}}',
    ])
    expect(await scoreIn(host)).toEqual({
      ...{ hidden_part: { heard: 1, not: 0 }, narrow: { heard: 0, not: 1 } },
    })
  })

  it('are to what the report said that it was cut from, also where it does not have that code any more', async () => {
    await made('Harbour at six', report('Harbour at six', { remarks: [NARROW] }))
    await reel()
    await call({ of: NAME, yes: [1], no: [2, 4] })
    expect(inShort(await labels())).toEqual([
      ...['+hidden_part told', '-narrow told', '-hidden_part told'],
    ])
    expect(await scoreIn(host)).toEqual({
      ...{ hidden_part: { heard: 1, not: 0 }, narrow: { heard: 0, not: 1 } },
    })
  })

  it('are against its limits where it only came near to it and they heard it', async () => {
    await harbour()
    await reel()
    await call({ of: NAME, yes: [3] })
    expect(inShort(await labels())).toEqual(['+far_part lead'])
    expect((await told({ of: NAME, no: [3] })).split('\n').slice(1)).toEqual([
      'They did not hear far_part of "lead" (place 3), and the report did not say it.',
      'That takes back what they said before: far_part of "lead" (place 3).',
      '1, 2 and 4 have no answer yet: one they cannot tell goes to "unsure".',
    ])
    expect(inShort(await labels())).toEqual(['-far_part lead'])
    expect(await scoreIn(host)).toEqual({})
  })

  it('go with what else they say of the piece', async () => {
    await harbour()
    await reel()
    const all = { yes: [2], wrong: ['one_bar: hats', 'late claps'], liked: ['it all'] }
    expect(await told({ of: NAME, ...all })).toContain(
      '\n- what the report said: hidden_part, narrow and one_bar\n',
    )
    expect((await kept())[0]).toMatchObject({ liked: ['it all'] })
    expect(inShort(await labels())).toEqual([
      ...['+one_bar hats told', '+"late claps"', '+narrow told'],
    ])
    expect(await wrong({ of: NAME, yes: [2], fine: ['narrow'] })).toEqual([
      'narrow (place 2) is in it as heard and as not heard. Send one of the two.',
    ])
  })

  it('are turned down with words against one of them, also where another place asks for that code', async () => {
    await harbour()
    await reel()
    // Its first and its last place both ask about a hidden part, and the report tells of whom.
    expect(await wrong({ of: NAME, yes: [1], fine: ['hidden_part: bass'] })).toEqual([
      'hidden_part of "bass" (place 1) is in it as heard and as not heard. Send one of the two.',
    ])
    expect(await wrong({ of: NAME, no: [4], wrong: ['hidden_part: strings'] })).toEqual([
      'hidden_part of "strings" is in it as heard and as not heard. Send one of the two.',
    ])
  })

  it('are on whoever the report says it of nearest to the time that is asked about', async () => {
    const at = (...all: readonly number[]) => ({ at: all.map((seconds) => ({ seconds })) })
    const note = { section: 'bridge', bar: 1, beat: 4, note: 'F4', times: 1, over: null }
    const its = report('Harbour at six', {
      problems: [
        { ...hidden('bass', 0), ...at(12, 100) },
        { ...hidden('strings', 0), ...at(30) },
      ],
      close: [{ ...hidden('hats', 0), ...at(100) }],
      remarks: [
        { code: 'wrong_notes', said: '2 notes are outside the key', ...at(50) },
        { code: 'one_bar', said: '"hats" and "claps" play the same bar', ...at(60) },
      ],
      // Two notes of one part.
      piece: { ...PIECE, outside: [1, 2].map((bar) => ({ ...note, part: 'lead', bar })) },
    })
    await made('Harbour at six', its)
    const asked = [
      ...(['hidden_part', 'hidden_part', 'hidden_part'] as const),
      ...(['wrong_notes', 'one_bar'] as const),
    ]
    const places = [13, 28, 99, 50, 60].map((seconds, n) => ({
      ...{ number: n + 1, code: asked[n], question: 'Is it?', at: { seconds } },
    }))
    await reel({ ...REEL, places })
    await call({ of: NAME, yes: [1, 2, 3, 4, 5] })
    expect(inShort(await labels())).toEqual([
      ...['+hidden_part bass told', '+hidden_part strings told', '+hidden_part bass told'],
      ...['+wrong_notes lead told', '+one_bar told'],
    ])
  })

  it('are on whoever the question names, where the report says it of two at about one time', async () => {
    const names = ['bass', 'bass+', 'strings', 'strings low']
    const problems = [14, 12, 13, 12].map((seconds, n) => hidden(names[n], seconds))
    await made('Harbour at six', report('Harbour at six', { problems }))
    // A place begins a little before what it asks about.
    const places = names.map((name, n) => ({
      ...{ number: n + 1, code: 'hidden_part' as const, at: { seconds: 11.9, lasts: 4 } },
      question: `Do you find the ${name} hard to hear here?`,
    }))
    await reel({ ...REEL, places })
    await call({ of: NAME, yes: [1], no: [2, 3, 4] })
    expect(inShort(await labels())).toEqual([
      ...['+hidden_part bass told', '-hidden_part bass+ told'],
      ...['-hidden_part strings told', '-hidden_part strings low told'],
    ])
  })

  it('are kept and count for nothing at a place that does not say what it asks about', async () => {
    await harbour()
    await reel({ ...REEL, places: [{ number: 1, question: 'Is it?' }] })
    await call({ of: NAME, yes: [1] })
    expect(inShort(await labels())).toEqual(['+"Is it?" aside'])
    expect(await told({})).not.toContain('Is it?')
  })

  it('can differ between two places that ask about one thing', async () => {
    await harbour()
    const places = [1, 2].map((number) => ({
      ...{ number, question: 'Is it narrow here?', code: 'narrow' as const },
    }))
    await reel({ ...REEL, places })
    await call({ of: NAME, yes: [1], no: [2] })
    expect(inShort(await labels())).toEqual(['+narrow told', '-narrow told'])
    expect(await scoreIn(host)).toEqual({ narrow: { heard: 1, not: 0 } })
  })

  it('are asked for where they said something else of it', async () => {
    await harbour()
    await reel()
    expect(await told({ of: NAME, said: 'hm' })).toBe(
      `Kept for ${NAME}, which was cut from harbour-at-six@1.\nNone of its places has an answer in that. It has 1 to 4: a yes goes to "yes", a no to "no", and one they cannot tell to "unsure".`,
    )
  })

  it('are to places that it has, each in one of the two', async () => {
    await harbour()
    await reel()
    expect(await wrong({ of: NAME, yes: [1, 2, 7, 0, 7], no: [2, 8], said: 'x' })).toEqual([
      `${NAME} has no place 7, 0 and 8. It has 1 to 4.`,
      '2 is in "yes" and in "no". Send it in one of the two.',
    ])
    for (const [count, has] of [
      [1, '1'],
      [2, '1 and 2'],
    ] as const) {
      const { name } = await reel({ ...REEL, places: REEL.places.slice(0, count) })
      expect(await wrong({ of: name, no: [9] })).toEqual([`${name} has no place 9. It has ${has}.`])
    }
  })

  it('are to a reel and to nothing else', async () => {
    await harbour()
    await trial()
    await made('Footstep', report('Footstep', { piece: undefined }), 'sound', { number: 1 }, 3)
    expect(await wrong({ of: 'footstep@1-2', yes: [1] })).toEqual([
      '"yes", "no" and "unsure" answer the places of a reel, and footstep@1-2 is a sound. What was wrong with it goes to "wrong", and a code that was not to "fine".',
    ])
    expect(await wrong({ of: 'harbour-at-six@1', yes: [1] })).toEqual([
      '"yes", "no" and "unsure" answer the places of a reel, and harbour-at-six@1 is a piece. What was wrong with it goes to "wrong", and a code that was not to "fine".',
    ])
    expect(await wrong({ of: 'trial-of-chords@1', no: [1] })).toEqual([
      '"yes", "no" and "unsure" answer the places of a reel, and trial-of-chords@1 is a trial. It has 1 to 4. What they liked goes to "liked" by its number, and what they did not to "wrong".',
    ])
  })

  it('are still counted where the piece is not here any more, or was never made here', async () => {
    const song = { ...REEL, title: 'Reel of a song', of: '/home/me/song.wav' }
    await reel(song)
    expect(await told({ of: 'reel-of-a-song@1', yes: [1] })).toContain(
      'Kept for reel-of-a-song@1, which was cut from song.wav. No report of that is here, so none is kept beside it.\n',
    )
    expect(await scoreIn(host)).toEqual({ hidden_part: { heard: 1, not: 0 } })
    host = hostOf()
    await reel()
    expect(await told({ of: NAME, yes: [1], no: [2] })).toContain(
      `Kept for ${NAME}, which was cut from harbour-at-six@1. No report of that is here, so none is kept beside it.\n`,
    )
    const [its] = await kept()
    expect(its).toMatchObject({ work: 'harbour-at-six@1' })
    expect(its).not.toHaveProperty('digest')
    expect(its).not.toHaveProperty('report')
    expect(await scoreIn(host)).toEqual({
      ...{ hidden_part: { heard: 1, not: 0 }, narrow: { heard: 0, not: 1 } },
    })
  })

  it('are on the same work as what was said of the piece while it was here', async () => {
    for (const document of [{ tempo: 90 }, { tempo: 120 }]) {
      host = { ...host, works: memoryWorks() }
      await made('Harbour at six', HARBOUR, 'piece', document)
      await call({ of: 'harbour-at-six@1', wrong: ['narrow'] })
    }
    host = { ...host, works: memoryWorks() }
    await reel()
    vi.advanceTimersByTime(1000)
    await call({ of: NAME, no: [2] })
    // Nobody can say which of the two it was cut from, and the last one is the likelier.
    expect(await scoreIn(host)).toEqual({ narrow: { heard: 1, not: 1 } })
    expect(await told({})).toContain('They spoke of 2 versions of 1 work.')
  })

  it('leave what else is said of a piece that is gone uncounted, and say so', async () => {
    await reel()
    const text = await told({
      ...{ of: NAME, no: [2] },
      ...{ wrong: ['dark', 'hidden_part', 'late claps'], fine: ['dry', 'the groove'] },
    })
    expect(text.split('\n').slice(1)).toEqual([
      'The report was right about hidden_part.',
      'They did not hear narrow (place 2), which the report said.',
      '"late claps" has no code, so it stands under what nothing looks for. Where one of these is meant, send it again with that in front, as in "timing: late claps":',
      expect.stringMatching(/^- what a report can say: silent, .+, hidden_part, .+ and [a-z_]+$/),
      '- what a report looks at in part or not at all: recorded_notes, timing, one_speaker, rooms, hit_pitch and material',
      '"the groove" in "fine" is no code of a report, so it answers nothing. What they liked goes into "liked".',
      '1, 3 and 4 have no answer yet: one they cannot tell goes to "unsure".',
      'Whether the report said dark and dry is not known any more, so they do not count.',
    ])
    expect(await scoreIn(host)).toEqual({
      ...{ hidden_part: { heard: 1, not: 0 }, narrow: { heard: 0, not: 1 } },
    })
    expect(await told({})).not.toContain('dark')
    expect(await told({ of: NAME, wrong: ['dark'] })).toContain(
      'Whether the report said dark is not known any more, so that does not count.',
    )
  })

  it('are nothing where a person changed what it asks', async () => {
    await harbour()
    await made('Reel of Harbour at six', report('Reel'), 'reel', { of: 'harbour-at-six@1' })
    expect(await wrong({ of: NAME, yes: [1] })).toEqual([
      `What ${NAME} asks cannot be read any more: its document was changed. make_reel makes another.`,
    ])
  })
})

// --- A blind reel -----------------------------------------------------------------------------------------

/** A blind reel of Harbour at six, with what each of its places was. */
async function blindReel(truth: ReelRecord = TRUTH, piece = HARBOUR): Promise<void> {
  await made('Harbour at six', piece)
  const work = await reel(BLIND)
  if (host.records) await keepReel(host.records, work, truth)
}

describe('the answers to a blind reel', () => {
  it('are kept first, and then it is told what each place was, when, and whether they heard it', async () => {
    await blindReel()
    const text = await told({ of: NAME, said: 'only the second', yes: [2], no: [1, 3] })
    expect(text.split('\n')).toEqual([
      `Kept for ${NAME}, which was cut from harbour-at-six@1.`,
      'Now it can be told what each place was:',
      '- 1, at 0:08 in bridge, bar 3: nothing was found in it. They said no.',
      '- 2, at 1:12 in bridge, bar 13: it was spoilt on purpose, and is not so in the piece: "lead" is turned down 12 dB. They said yes, so they heard it.',
      '- 3, at 0:30: the report says hidden_part there: "strings" is covered in bridge. They said no, so they did not hear it.',
      'The report says this of all of the piece, so a yes at any place can be about it: the sides lie 20 dB under the middle.',
      'Tell the person which place was spoilt on purpose.',
    ])
    expect((await kept())[0].blind).toEqual([
      { number: 1, heard: false, truth: TRUTH.truth?.[0] },
      { number: 2, heard: true, truth: TRUTH.truth?.[1] },
      { number: 3, heard: false, truth: TRUTH.truth?.[2] },
    ])
  })

  it('say that they heard something where the report speaks of a place, and not that it was that', async () => {
    await blindReel()
    const text = await told({ of: NAME, yes: [2, 3], no: [1] })
    expect(text).toContain('"lead" is turned down 12 dB. They said yes, so they heard it.')
    expect(text).toContain(
      '"strings" is covered in bridge. They said yes, so they heard something there.',
    )
  })

  it('say of a no elsewhere that it is no word on the piece where they did not hear what was spoilt', async () => {
    const idle = (at: string): string =>
      `They did not hear what was spoilt, so their no at ${at} is no word on what the report says there. A reel that is not blind asks about that by its name.`
    const [clean, spoilt, strings] = TRUTH.truth ?? []
    const bass = { ...strings, number: 4, at: { seconds: 12 }, said: '"bass" is covered in bridge' }
    const places = [...BLIND.places, { ...BLIND.places[0], number: 4 }]
    /** What is told of each place that the report speaks of, and after all of them. */
    const toldOf = async (said: JsonObject): Promise<readonly string[]> => {
      host = hostOf()
      await made('Harbour at six', HARBOUR)
      const work = await reel({ ...BLIND, places })
      if (host.records)
        await keepReel(host.records, work, { ...TRUTH, truth: [clean, spoilt, strings, bass] })
      const lines = (await told({ of: NAME, ...said })).split('\n')
      return [
        ...lines.slice(4, 6).map((line) => line.replace(/^.*bridge\. /, '')),
        ...lines.slice(6),
      ]
    }
    const [everywhere, last] = [
      'The report says this of all of the piece, so a yes at any place can be about it: the sides lie 20 dB under the middle.',
      'Tell the person which place was spoilt on purpose.',
    ]
    const no = 'They said no, so they did not hear it.'
    expect(await toldOf({ yes: [2], no: [1, 3, 4] })).toEqual([no, no, everywhere, last])
    const others = ['They said no.', 'They said no.', everywhere]
    expect(await toldOf({ no: [1, 2, 3, 4] })).toEqual([...others, idle('3 and 4'), last])
    expect(await toldOf({ unsure: [2], no: [1, 3, 4] })).toEqual([...others, idle('3 and 4'), last])
    const heard = 'They said yes, so they heard something there.'
    expect(await toldOf({ yes: [1, 3], no: [2, 4] })).toEqual([
      ...[heard, 'They said no.', everywhere, idle('4'), last],
    ])
    expect(await toldOf({ yes: [3, 4], no: [1, 2] })).toEqual([heard, heard, everywhere, last])
  })

  it('say of what nobody hears in a few seconds that these cannot show it, and leave it uncounted', async () => {
    const [clean, spoilt, found] = TRUTH.truth ?? []
    const ends = { ...found, code: 'sudden_end', said: 'it stops' } as const
    await blindReel({ ...TRUTH, truth: [clean, spoilt, ends] })
    const text = await told({ of: NAME, no: [1, 2, 3] })
    expect(text).toContain(
      ': the report says sudden_end there: it stops. They said no, and a few seconds cannot show that.\n',
    )
    expect(text).not.toContain('is no word on what')
    expect(await told({})).toBe(
      'In blind reels they said yes to what was spoilt 0 times in 1 and to what was clean 0 times in 1.',
    )
  })

  it('are counted by themselves, and are no word on the piece', async () => {
    await blindReel()
    await call({ of: NAME, yes: [1, 2, 3] })
    expect((await kept())[0].labels).toEqual([])
    expect(await scoreIn(host)).toEqual({})
    expect(await told({})).toBe(
      'In blind reels they said yes to what was spoilt 1 time in 1, to what the report speaks of 1 time in 1 and to what was clean 1 time in 1.',
    )
  })

  it('say how strong it was, also where the words of it do not', async () => {
    const [clean, spoilt] = TRUTH.truth ?? []
    await blindReel({ ...TRUTH, truth: [clean, { ...spoilt, said: '"lead" is turned down' }] })
    expect(await told({ of: NAME, yes: [2], no: [1] })).toContain(
      '"lead" is turned down (12 dB). They said yes',
    )
  })

  it('are told of nothing that was spoilt where nothing was', async () => {
    const [clean, , found] = TRUTH.truth ?? []
    await blindReel({ ...TRUTH, truth: [clean, found] })
    const text = await told({ of: NAME, yes: [3], no: [1] })
    expect(text).toContain('- 3, at 0:30: the report says hidden_part there')
    expect(text).not.toContain('spoilt')
  })

  it('ask for what they heard in a place in which nothing was found', async () => {
    await blindReel()
    expect(await told({ of: NAME, yes: [1, 2], no: [3] })).toContain(
      '- 1, at 0:08 in bridge, bar 3: nothing was found in it. They said yes: ask what they heard there, and send it with "of": "harbour-at-six@1".',
    )
  })

  it('are told all at once, so a place they said nothing of is waited for', async () => {
    await blindReel()
    const first = await told({ of: NAME, yes: [2] })
    expect(first.split('\n').slice(1)).toEqual([
      'Of its places 2 has an answer, and 1 and 3 are open. What each of them was is told once they all have one, in as many calls as it takes: a yes goes to "yes", a no to "no", and one they cannot tell to "unsure".',
    ])
    expect(await told({ of: NAME, no: [1, 3] })).toContain(
      '- 2, at 1:12 in bridge, bar 13: it was spoilt on purpose, and is not so in the piece: "lead" is turned down 12 dB. They said yes, so they heard it.',
    )
    expect(await told({})).toBe(
      'In blind reels they said yes to what was spoilt 1 time in 1, to what the report speaks of 0 times in 1 and to what was clean 0 times in 1.',
    )
  })

  it('are kept and not counted once it was told what each place was', async () => {
    await blindReel()
    await call({ of: NAME, yes: [2], no: [1, 3] })
    const again = await told({ of: NAME, no: [2], yes: [3], wrong: ['hidden_part', 'late claps'] })
    expect(again).toContain(
      '\nIt was told before what each place was, so these answers are kept and do not count:\n',
    )
    expect(again).toContain('- 2, at 1:12 in bridge, bar 13: it was spoilt on purpose')
    const all = await kept()
    expect(all).toHaveLength(2)
    expect(all[0].blind?.some(({ aside }) => aside)).toBe(false)
    expect(all[1].blind?.every(({ aside }) => aside)).toBe(true)
    expect(all[1].labels.every(({ aside }) => aside)).toBe(true)
    expect(await scoreIn(host)).toEqual({})
    const score = await told({})
    expect(score).toContain('to what was spoilt 1 time in 1')
    expect(score).not.toContain('late claps')
    // They knew by then what was spoilt, so nothing follows from what they did not hear.
    expect(await told({ of: NAME, no: [2, 3] })).not.toContain('is no word on what')
  })

  it('count once for each place, by the last before it is told, also where two calls come at one moment', async () => {
    await blindReel()
    const first = call({ of: NAME, yes: [2, 3] })
    vi.advanceTimersByTime(1)
    await Promise.all([first, call({ of: NAME, no: [1, 2] })])
    // Neither came after it was told, so what the first one left out counts as well.
    const answers = (await kept()).flatMap(({ blind = [] }) => blind)
    expect(answers.map(({ number }) => number).sort()).toEqual([1, 2, 2, 3])
    expect(answers.some(({ aside }) => aside)).toBe(false)
    expect(await told({})).toBe(
      'In blind reels they said yes to what was spoilt 0 times in 1, to what the report speaks of 1 time in 1 and to what was clean 0 times in 1.',
    )
  })

  it('are the first to a reel that has the name of one that was thrown away', async () => {
    await blindReel()
    await call({ of: NAME, yes: [2], no: [1, 3] })
    // The folder was emptied. What is made in it next has the same names, and asks the same.
    host = { ...host, works: memoryWorks() }
    const [clean, spoilt, found] = TRUTH.truth ?? []
    const truth = [{ ...spoilt, number: 1 }, { ...clean, number: 2 }, found]
    await blindReel({ ...TRUTH, truth })
    expect(await told({ of: NAME, yes: [1], no: [2, 3] })).toContain('Now it can be told')
    expect(await told({})).toContain('to what was spoilt 2 times in 2')
    expect(await told({ of: NAME, yes: [2] })).toContain('It was told before what each place was')
  })

  it('are the first to each reel, whatever was told of the one before', async () => {
    await blindReel()
    await call({ of: NAME, yes: [2], no: [1, 3] })
    const next = await reel(BLIND)
    if (host.records) await keepReel(host.records, next, { ...TRUTH, name: next.name })
    expect(next.name).toBe('reel-of-harbour-at-six@2')
    expect(await told({ of: next.name, yes: [2], no: [1, 3] })).toContain('Now it can be told')
    expect(await told({})).toContain('to what was spoilt 2 times in 2')
  })

  it('count for a code where their own words name it and they answered its place alike', async () => {
    await blindReel()
    const text = await told({ of: NAME, yes: [2, 3], no: [1], wrong: ['hidden part'] })
    expect(await labels()).toEqual([
      {
        ...{ words: 'hidden part', code: 'hidden_part', about: 'strings', number: 3 },
        ...{ at: { seconds: 30 }, heard: true, told: true },
      },
    ])
    expect(text).toContain('The report was right about hidden_part of "strings" (place 3).')
    expect(await scoreIn(host)).toEqual({ hidden_part: { heard: 1, not: 0 } })
  })

  it('leave the other words uncounted where one of them counts', async () => {
    await blindReel()
    const wrongs = ['hidden part', 'an odd tail', 'dark']
    const text = await told({ of: NAME, yes: [2, 3], no: [1], wrong: wrongs })
    expect(inShort(await labels())).toEqual([
      ...['+hidden_part strings told', '+"an odd tail" aside', '+dark aside'],
    ])
    expect(text).toContain(
      '\n"an odd tail" and "dark" do not count for harbour-at-six@1, because a place of this reel can be spoilt. If they say them of the piece itself, send them with "of": "harbour-at-six@1".',
    )
  })

  it('count for a code that several parts have there, whichever of them they name', async () => {
    const [clean] = TRUTH.truth ?? []
    const at = { seconds: 50 }
    await blindReel({ ...TRUTH, truth: [clean, { number: 2, what: 'found', at, code: 'one_bar' }] })
    await call({ of: NAME, yes: [2], no: [1], wrong: ['one_bar: hats'] })
    expect(inShort(await labels())).toEqual(['+one_bar told'])
  })

  it.each<[string, Partial<ReelTruth>]>([
    ['its words name', { at: { seconds: 11.9 }, said: '"strings" is covered in bridge by "bass"' }],
    ['is nearest in time, where it has no words', { at: { seconds: 13.2 } }],
  ])('count for the one that %s, of two that the report speaks of there', async (_, its) => {
    const [clean] = TRUTH.truth ?? []
    const found = { number: 2, what: 'found', code: 'hidden_part', at: { seconds: 0 } } as const
    const problems = [hidden('bass', 12), hidden('strings', 13)]
    await blindReel({ ...TRUTH, truth: [clean, { ...found, ...its }] }, { ...HARBOUR, problems })
    await call({ of: NAME, yes: [2], no: [1], wrong: ['hidden_part'] })
    expect(inShort(await labels())).toEqual(['+hidden_part strings told'])
  })

  it.each<[string, JsonObject]>([
    ['they name another part', { yes: [3], no: [1, 2], wrong: ['hidden_part: bass'] }],
    ['they said no there', { yes: [2], no: [1, 3], wrong: ['hidden_part'] }],
    ['the report says it elsewhere', { yes: [3], no: [1, 2], wrong: ['narrow'] }],
    ['they said yes there, and call it fine', { yes: [3], no: [1, 2], fine: ['hidden_part'] }],
    ['the report says elsewhere what they call fine', { yes: [3], no: [1, 2], fine: ['narrow'] }],
    ['it is no code', { yes: [2], no: [1, 3], wrong: ['an odd tail'] }],
  ])('leave words that count for nothing where %s', async (_, said) => {
    await blindReel()
    const text = await told({ of: NAME, ...said })
    expect((await labels()).length).toBeGreaterThan(0)
    expect((await labels()).every(({ aside }) => aside)).toBe(true)
    expect(text).toContain(
      'does not count for harbour-at-six@1, because a place of this reel can be spoilt. If they say it of the piece itself, send it with "of": "harbour-at-six@1".',
    )
    // What nobody heard in the piece itself is nothing to change there.
    expect(text).not.toContain('make_music')
    expect(await scoreIn(host)).toEqual({})
    expect(await told({})).not.toContain('odd tail')
  })

  it('are not kept with words that say both of one thing, or with a code that is written wrong', async () => {
    await blindReel()
    const all = { of: NAME, yes: [3], no: [1, 2] }
    expect(await wrong({ ...all, wrong: ['hidden_part'], fine: ['hidden part'] })).toEqual([
      'hidden_part is in it as heard and as not heard. Send one of the two.',
    ])
    expect(await wrong({ ...all, wrong: ['hiden_part'] })).toEqual([
      '"hiden_part" in "wrong" is no code of a report. Was "hidden_part" meant? If not, say it in other words.',
    ])
    // Nothing was told by that, so it is still their first answer.
    expect(await told(all)).toContain('Now it can be told')
  })

  it('are waited for: words without a number bring out nothing', async () => {
    await blindReel()
    expect(await told({ of: NAME, said: 'I heard nothing odd' })).toBe(
      `Kept for ${NAME}, which was cut from harbour-at-six@1.\nNone of its places has an answer yet: 1, 2 and 3 are open. What each of them was is told once they all have one, in as many calls as it takes: a yes goes to "yes", a no to "no", and one they cannot tell to "unsure".`,
    )
    // Neither does a code of the report, which could be what was spoilt.
    const text = await told({ of: NAME, wrong: ['hidden_part'] })
    expect((await labels()).length).toBeGreaterThan(0)
    expect((await labels()).every(({ aside }) => aside)).toBe(true)
    expect(text.split('\n').slice(2)).toEqual([
      'What they say of it in words is held against its places then as well.',
    ])
    expect(await scoreIn(host)).toEqual({})
    // It is still the first answer.
    await call({ of: NAME, yes: [2], no: [1, 3] })
    expect(await told({})).toContain('to what was spoilt 1 time in 1')
  })

  it('are waited for no longer once it was told what each place was', async () => {
    await blindReel()
    await call({ of: NAME, yes: [2], no: [1, 3] })
    expect(await told({ of: NAME, said: 'I knew it' })).toBe(
      `Kept for ${NAME}, which was cut from harbour-at-six@1.`,
    )
  })

  it('are the first where nobody could say what each place was when they were given before', async () => {
    await blindReel()
    const { records } = host
    const get = () => Promise.reject(new Error('it was cut off'))
    if (records) host = { ...host, records: { ...records, get } }
    await call({ of: NAME, yes: [2], no: [1, 3] })
    host = { ...host, records }
    expect(await told({ of: NAME, yes: [2], no: [1, 3] })).toContain('Now it can be told')
    expect(await told({})).toContain('to what was spoilt 1 time in 1')
  })

  it.each<[string, () => Promise<void>, why?: string]>([
    ['is not there', async () => undefined],
    [
      'has none of its places',
      async () => {
        const found = await host.works.open(NAME)
        const its = { ...TRUTH, truth: undefined }
        if (host.records && 'work' in found) await keepReel(host.records, found.work, its)
      },
    ],
    [
      'was changed so that it says nothing of them',
      async () => {
        const found = await host.works.open(NAME)
        const its = { ...TRUTH, truth: [null, null, null] } as unknown as ReelRecord
        if (host.records && 'work' in found) await keepReel(host.records, found.work, its)
      },
    ],
    [
      'cannot be read',
      async () => {
        const { records } = host
        const get = () => Promise.reject(new Error('It was cut off. Mend it.'))
        if (records) host = { ...host, records: { ...records, get } }
      },
      ' It was cut off. Mend it.',
    ],
  ])(
    'are kept and count for nothing where what is known of the reel %s',
    async (_, lose, why = '') => {
      await harbour()
      await reel(BLIND)
      await lose()
      const unknown = `What each place was is not known here any more, so no answer to it counts.${why}`
      expect(await told({ of: NAME, yes: [2], no: [1] })).toBe(
        `Kept for ${NAME}, which was cut from harbour-at-six@1.\n${unknown}`,
      )
      expect((await told({ of: NAME })).split('\n').at(-1)).toBe(unknown)
      expect((await kept())[0].blind).toEqual([
        ...[
          { number: 1, heard: false },
          { number: 2, heard: true },
        ],
      ])
      expect(await told({})).not.toContain('In blind reels')
    },
  )

  it('are said to be in none of the counts for as long as what its places were cannot be read', async () => {
    await blindReel()
    const { records, works } = host
    const get = () => Promise.reject(new Error('It was cut off. Mend it.'))
    const cutOff = records && { ...records, get }
    host = { ...host, records: cutOff }
    await call({ of: NAME, unsure: [1, 2, 3] })
    // Of what they cannot tell there is nothing to count.
    expect(await told({})).toMatch(/^Nothing was answered yet\./)
    await call({ of: NAME, yes: [2], no: [1, 3] })
    const lost = '1 blind reel they answered does not count here: It was cut off. Mend it.'
    expect(await told({})).toBe(lost)
    await call({ of: 'harbour-at-six@1', said: 'nice' })
    expect((await told({})).split('\n').slice(0, 2)).toEqual([lost, 'They spoke of 1 work.'])
    // One that was thrown away cannot be asked again, and one that cannot be opened stops nothing.
    for (const open of [memoryWorks().open, () => Promise.reject(new Error('It is closed.'))]) {
      host = { ...host, works: { ...works, open } }
      expect((await told({})).split('\n')[0]).toBe('They spoke of 1 work.')
    }
    // Once it can be read, what they answered is to be sent again.
    host = { ...host, works, records }
    const answers = { of: NAME, yes: [2], no: [1, 3] }
    expect((await told({})).split('\n')[0]).toBe(
      `1 blind reel they answered does not count here: what each place was could not be read when they answered, and can be now. Send this again: ${JSON.stringify(answers)}`,
    )
    // From then on it counts, whatever becomes of what was known.
    await call(answers)
    expect(await told({})).not.toContain('does not count')
    host = { ...host, records: cutOff }
    expect(await told({})).toContain('to what was spoilt 1 time in 1')
    expect(await told({})).not.toContain('does not count')
  })
})

// --- A trial ---------------------------------------------------------------------------------------------------

const trial = (): Promise<KeptWork> =>
  made(TRIAL.title, report(TRIAL.title, { piece: undefined }), 'trial', asDocument(TRIAL))

describe('a choice in a trial', () => {
  it('is kept by the sound and its preset, for what it was heard as', async () => {
    await trial()
    const text = await told({
      ...{ of: 'trial-of-chords@1', said: 'the second! not the piano' },
      ...{ liked: ['2', 'Upright soft'], wrong: ['1: too bright'] },
    })
    const [its] = await kept()
    expect(its.chosen).toEqual({
      as: 'chords',
      sounds: [
        { number: 2, id: 'dyad', preset: 'Slow glass', name: 'Slow glass', liked: true },
        { number: 4, id: 'lib:aaaabbbbcccc', name: 'Upright soft', liked: true },
        { number: 1, id: 'felt-piano', name: 'Felt Piano', liked: false, words: 'too bright' },
      ],
    })
    expect(its).toMatchObject({ of: 'trial-of-chords@1', kind: 'trial', labels: [] })
    expect(its).not.toHaveProperty('report')
    expect(its).not.toHaveProperty('liked')
    expect(text.split('\n')).toEqual([
      'Kept for trial-of-chords@1.',
      'They liked 2, "Slow glass", as chords. A part plays it with {"sound":"dyad","preset":"Slow glass"}.',
      'They liked 4, "Upright soft", as chords. A part plays it with {"sound":"lib:aaaabbbbcccc"}.',
      'They did not like 1, "Felt Piano", as chords.',
      'What they did not like is still offered: "reject" is for what they never want again.',
    ])
  })

  it.each<[string, number, string | undefined]>([
    ['2', 2, undefined],
    ['#2', 2, undefined],
    ['2.', 2, undefined],
    ['2: so soft', 2, 'so soft'],
    ['2 - so soft', 2, 'so soft'],
    ['2, so soft', 2, 'so soft'],
    ['2. so soft', 2, 'so soft'],
    ['slow GLASS', 2, undefined],
    ['Slow glass: so soft', 2, 'so soft'],
    ['Low bells', 3, undefined],
    ['Bells, low', 3, undefined],
    ['felt-piano', 1, undefined],
    ['lib:aaaabbbbcccc: so soft', 4, 'so soft'],
  ])('is of the sound that is named: %s', async (text, number, words) => {
    await trial()
    await call({ of: 'trial-of-chords@1', liked: [text] })
    const [{ chosen }] = await kept()
    expect(chosen?.sounds.map((its) => [its.number, its.words])).toEqual([[number, words]])
  })

  it.each<[text: string, number: number, words: string | undefined]>([
    ['01', 3, undefined],
    ['03: too thin', 1, 'too thin'],
    // None is called so.
    ['02', 2, undefined],
    // It has no seventh.
    ['07', 4, undefined],
    // Without a zero it is a number, also where one is called so.
    ['1', 1, undefined],
  ])('is of the sound that has a name of digits like that: %s', async (text, number, words) => {
    const names = ['03', 'Low bells', '01', '07', '1']
    const sounds = names.map((name, i) => ({ number: i + 1, id: name, name }))
    const document = asDocument({ ...TRIAL, sounds })
    await made(TRIAL.title, report(TRIAL.title, { piece: undefined }), 'trial', document)
    await call({ of: 'trial-of-chords@1', liked: [text] })
    const [{ chosen }] = await kept()
    expect(chosen?.sounds.map((its) => [its.number, its.words])).toEqual([[number, words]])
  })

  describe('of an instrument with its presets', () => {
    const [HARMONIUM, PIPES] = ['Harmonium', 'Church pipes'].map((preset, index) => ({
      ...{ number: index + 1, id: 'organ', preset, name: `Reed Organ: ${preset}` },
    }))
    /** The same as a trial that was kept before may have it. */
    const PLAIN = { number: 1, id: 'organ', name: 'Reed Organ' }
    const tried = (...sounds: TrialSound[]): Promise<KeptWork> => {
      const document = asDocument({ ...TRIAL, sounds })
      return made(TRIAL.title, report(TRIAL.title, { piece: undefined }), 'trial', document)
    }

    it.each<[text: string, sounds: TrialSound[], words: string | undefined]>([
      ['Reed Organ: so soft', [HARMONIUM], 'so soft'],
      ['organ: Harmonium', [HARMONIUM, PIPES], undefined],
      ['Reed Organ: Harmonium', [HARMONIUM, PIPES], undefined],
      ['Reed Organ', [PLAIN, PIPES], undefined],
    ])('is of the first one: %s', async (text, sounds, words) => {
      await tried(...sounds)
      await call({ of: 'trial-of-chords@1', liked: [text] })
      const [{ chosen }] = await kept()
      expect(chosen?.sounds.map((its) => [its.number, its.words])).toEqual([[1, words]])
    })

    it('is by number where the title is that of two', async () => {
      await tried(HARMONIUM, PIPES)
      expect(await wrong({ of: 'trial-of-chords@1', liked: ['Reed Organ'] })).toEqual([
        '1 and 2 of trial-of-chords@1 go by one name. Send the one they mean by its number.',
      ])
    })
  })

  it('is kept in their words where they name no number, and says nothing of a report', async () => {
    await trial()
    const said = { liked: ['2, 3', '2.5'], wrong: ['dark'] }
    expect(await told({ of: 'trial-of-chords@1', ...said })).toBe(
      'Kept for trial-of-chords@1.\n"2, 3", "2.5" and "dark" name none of its sounds, and are kept in their words. A sound is named by its number, 1 to 4: "2", or "2: too bright".',
    )
    expect((await kept())[0]).toMatchObject({ liked: ['2, 3', '2.5'], chosen: { sounds: [] } })
    expect(inShort(await labels())).toEqual(['+"dark"'])
    expect(await scoreIn(host)).toEqual({})
    expect((await told({})).split('\n')).toEqual([
      'In 1 trial they chose nothing yet.',
      'What they did not like in trials, the newest first:',
      '- trial-of-chords@1: "dark"',
      'What they liked, the newest first:',
      '- trial-of-chords@1: "2.5"',
      '- trial-of-chords@1: "2, 3"',
    ])
  })

  it('is asked for where they said something else of it, and nothing of a sound', async () => {
    await trial()
    const asks =
      'None of its sounds was chosen in that. It has 1 to 4. What they liked goes to "liked" by its number, and what they did not to "wrong".'
    expect(await told({ of: 'trial-of-chords@1', said: 'the second one' })).toBe(
      `Kept for trial-of-chords@1.\n${asks}`,
    )
    vi.mocked(readRejections).mockResolvedValue({
      said: ['Gone.'],
      keep: () => Promise.resolve([]),
    })
    expect(await told({ of: 'trial-of-chords@1', said: 'not the first', reject: ['1'] })).toBe(
      'Kept for trial-of-chords@1.\nGone.',
    )
  })

  it('is of a number that it has, and liked or not', async () => {
    await trial()
    expect(await wrong({ of: 'trial-of-chords@1', liked: ['2', '12'], wrong: ['2', '8'] })).toEqual(
      [
        'trial-of-chords@1 has no number 12 and 8. It has 1 to 4.',
        '2 is in "liked" and in "wrong". Send it in one of the two.',
      ],
    )
  })

  it.each([
    ['2', '2: too bright', 'but too bright'],
    ['Slow glass: okay', '2: too bright', 'okay, but too bright'],
    // Where their words have a but already they stay as they are.
    ['2', '2: Okay. But too bright', 'Okay. But too bright'],
    ['2: okay', '2: but too bright', 'okay, but too bright'],
    ['2: okay, but too bright', '2: too bright', 'okay, but too bright'],
    ['2: okay, but too bright', '2', 'okay, but too bright'],
  ])('is liked with a but behind it where it is in both: %s, and %s', async (yes, no, both) => {
    await trial()
    const of = 'trial-of-chords@1'
    const liked = [`2: ${both}`]
    expect(await wrong({ of, liked: [yes, '4'], wrong: [no, '4'] })).toEqual([
      '2 is in "liked" and in "wrong". Send it in one of the two.',
      `4 is in "liked" and in "wrong". Send it in one of the two. One that is fine but for something goes into "liked" with their words behind the number: "liked":${JSON.stringify(liked)}.`,
    ])
    await call({ of, liked })
    const [{ chosen }] = await kept()
    expect(chosen?.sounds).toMatchObject([{ number: 2, liked: true, words: both }])
  })

  it('is by number where two of its sounds go by one name', async () => {
    await trial()
    expect(
      await wrong({ of: 'trial-of-chords@1', liked: ['dyad'], wrong: ['Dyad: harsh'] }),
    ).toEqual([
      '2 and 3 of trial-of-chords@1 go by one name. Send the one they mean by its number.',
    ])
  })

  it('is offered with a but only where it is known which sound they mean', async () => {
    await trial()
    const both = { liked: ['dyad: okay', '4: okay'], wrong: ['Dyad: harsh', '4: too dark'] }
    expect((await wrong({ of: 'trial-of-chords@1', ...both })).at(-1)).toMatch(
      / behind the number: "liked":\["4: okay, but too dark"\]\.$/,
    )
  })

  it('has no codes to answer, since each sound is heard for itself', async () => {
    await trial()
    expect(await wrong({ of: 'trial-of-chords@1', liked: ['2'], fine: ['dry'] })).toEqual([
      '"fine" takes codes of a report, and in a trial there are none to answer. What they liked goes to "liked" by its number, and what they did not to "wrong".',
    ])
  })

  it('is not liked and never wanted again at once', async () => {
    await trial()
    vi.mocked(readRejections).mockResolvedValue({ said: [], keep: () => Promise.resolve([]) })
    const both = { liked: ['Slow glass'], reject: ['2'] }
    expect(await wrong({ of: 'trial-of-chords@1', ...both })).toEqual([
      '2 is in "liked" and in "reject". Send it in one of the two.',
    ])
  })

  it('is nothing where a person changed what was tried', async () => {
    await made(TRIAL.title, report('Trial'), 'trial', { as: 'chords' })
    expect(await wrong({ of: 'trial-of-chords@1', liked: ['2'] })).toEqual([
      'What was tried in trial-of-chords@1 cannot be read any more: its document was changed. try_sounds makes another.',
    ])
  })
})

// --- What is not to be offered again ---------------------------------------------------------------------------

describe('what is not to be offered again', () => {
  /** What the other half of the tool makes of it, which is somebody else's to test. */
  const answerWith = (read: ReadRejections): void => {
    vi.mocked(readRejections).mockResolvedValue(read)
  }

  it('is handed on with what they said, when and of what, and what comes of it is told', async () => {
    const work = await trial()
    const keep = vi.fn(async () => {
      // It is kept before the verdict: one that is sent again after an error leaves nothing twice.
      expect(await kept()).toEqual([])
      return ['The library was not told.']
    })
    answerWith({ said: ['"Felt Piano" is not offered any more.'], keep })
    const text = await told({
      ...{ of: 'trial-of-chords@1', said: 'never again', liked: ['2'], wrong: ['4'] },
      ...{ reject: ['1', ' '], whole: 'instrument', allow: ['Low bells'] },
    })
    expect(vi.mocked(readRejections).mock.lastCall?.[0]).toEqual({
      ...{ reject: ['1'], whole: 'instrument', allow: ['Low bells'] },
      ...{ of: work, said: 'never again', when: NOW },
      ...{ liked: ['2'], more: { wrong: ['4'] } },
    })
    expect(keep).toHaveBeenCalledOnce()
    // Whoever sends "reject" knows of it, and is not told how to use it.
    expect(text.split('\n')).toEqual([
      'Kept for trial-of-chords@1.',
      expect.stringMatching(/^They liked 2, "Slow glass"/),
      'They did not like 4, "Upright soft", as chords.',
      '"Felt Piano" is not offered any more.',
      'The library was not told.',
    ])
    expect(await kept()).toHaveLength(1)
  })

  it('needs no work, and has their words as its reason', async () => {
    const keep = vi.fn(() => Promise.resolve([]))
    answerWith({ said: ['"Click 3" is not offered any more.'], keep })
    expect(await told({ reject: ['Click 3'], said: 'it hurts' })).toBe(
      '"Click 3" is not offered any more.',
    )
    expect(vi.mocked(readRejections).mock.lastCall?.[0]).toEqual({
      ...{ reject: ['Click 3'], said: 'it hurts', when: NOW },
    })
    expect(keep).toHaveBeenCalledOnce()
    expect(await kept()).toEqual([])
  })

  it('has no place for their words where it takes something back, and says so', async () => {
    answerWith({ said: ['"Click 3" is offered again.'], keep: () => Promise.resolve([]) })
    expect(await told({ allow: ['Click 3'], said: 'it was my speaker' })).toBe(
      '"Click 3" is offered again.\n"said" was not kept: it is kept with what they heard, by its name in "of", or as the reason of a "reject".',
    )
    expect(await kept()).toEqual([])
    await harbour()
    await call({ of: 'harbour-at-six@1', allow: ['Click 3'], said: 'it was my speaker' })
    expect(await kept()).toMatchObject([{ said: 'it was my speaker' }])
  })

  it.each<JsonObject>([{ reject: ['Click 3'] }, { allow: ['Click 3'] }])(
    'is all that a call needs to have in it: %j',
    async (said) => {
      answerWith({ said: ['It is as they want it.'], keep: () => Promise.resolve([]) })
      expect(await told(said)).toBe('It is as they want it.')
      await trial()
      expect(await told({ of: 'trial-of-chords@1', ...said })).toBe('It is as they want it.')
    },
  )

  it('is no verdict where nothing else is said of the work', async () => {
    await trial()
    answerWith({ said: ['It is not offered any more.'], keep: () => Promise.resolve([]) })
    expect(await told({ of: 'trial-of-chords@1', reject: ['1'] })).toBe(
      'It is not offered any more.',
    )
    expect(await kept()).toEqual([])
  })

  it('is kept with all the rest or not at all', async () => {
    await trial()
    const keep = vi.fn(() => Promise.resolve([]))
    answerWith({ wrong: ['there is no sound called "Klick"'] })
    expect(
      await wrong({ of: 'trial-of-chords@1', said: 'never', liked: ['9'], reject: ['Klick'] }),
    ).toEqual([
      'trial-of-chords@1 has no number 9. It has 1 to 4.',
      'there is no sound called "Klick"',
    ])
    answerWith({ said: ['It is not offered any more.'], keep })
    expect(await wrong({ of: 'trial-of-chords@1', liked: ['9'], reject: ['1'] })).toHaveLength(1)
    expect(await wrong({ of: 'trial-of-chords@7', reject: ['1'] })).toHaveLength(1)
    expect(keep).not.toHaveBeenCalled()
  })

  it('is looked for only where what they heard was found, by its number and by its name', async () => {
    await trial()
    vi.mocked(readRejections).mockImplementation(({ reject = [], whole, allow = [] }) =>
      Promise.resolve({
        wrong: [
          ...(whole !== undefined && reject.length === 0 ? ['nothing goes with nothing'] : []),
          ...[...reject, ...allow].map((each) => `there is no sound called "${each}"`),
        ],
      }),
    )
    const of = 'trial-of-chords@7'
    const gone: unknown = expect.stringMatching(/^"trial-of-chords" has no version 7\. /)
    // Of what they heard it can be the right name, whatever else is called so or is not.
    expect(await wrong({ of, reject: ['1', 'Klick'], allow: ['2', 'Klack'] })).toEqual([gone])
    expect(await wrong({ of, reject: ['#1', 'Klick'], whole: 'instrument' })).toEqual([gone])
    expect(await wrong({ of: 'trial-of-chords@1', reject: ['Klick'] })).toEqual([
      'there is no sound called "Klick"',
    ])
  })

  it('goes with all of a kind only where something is named', async () => {
    answerWith({ said: [], keep: () => Promise.resolve([]) })
    const all: JsonObject[] = [{ whole: 'folder' }, { whole: 'folder', allow: ['Kicks'] }]
    for (const said of all) {
      expect(await wrong(said)).toEqual([
        '"whole" says how much goes with what is in "reject", and that is empty.',
      ])
    }
  })
})

// --- What is sent ------------------------------------------------------------------------------------------------

describe('a call', () => {
  it('says what was heard, with anything that was said of it', async () => {
    await harbour()
    const needs = '"of" is missing: say what they heard by its name, such as "harbour-at-six@2".'
    const all: JsonObject[] = [
      { said: 'nice' },
      { liked: ['it'] },
      { wrong: ['dark'] },
      { no: [1] },
    ]
    for (const said of all) {
      expect(await wrong(said)).toEqual([needs])
    }
    // With "whole" it is no question any more.
    expect(await wrong({ of: 'harbour-at-six@1', whole: 'folder' })).toEqual([
      expect.stringMatching(/^Nothing was said of harbour-at-six@1\. Send /),
      '"whole" says how much goes with what is in "reject", and that is empty.',
    ])
    // Nor is one that was sent as it is shown, before anything was filled in.
    const unfilled: JsonObject[] = [{ yes: [], no: [], unsure: [] }, { said: '' }]
    for (const none of unfilled) {
      expect(await wrong({ of: 'harbour-at-six@1', ...none })).toEqual([
        expect.stringMatching(/^Nothing was said of harbour-at-six@1\. Send /),
      ])
      expect(await wrong({ of: 'rain@1', ...none })).toEqual([
        'There is nothing named "rain@1". There is: harbour-at-six.',
      ])
    }
    // What they said of it before is told all the same.
    const { text } = await call({ of: 'harbour-at-six@1', said: 'nice' })
    expect(text).toMatch(/^Kept for harbour-at-six@1/)
    expect(await told({ of: 'harbour-at-six@1', yes: [], no: [], unsure: [] })).toBe(
      await told({ of: 'harbour-at-six@1' }),
    )
  })

  it('with a name alone is a question, and is told that nothing was said of that', async () => {
    await harbour()
    await reel()
    await trial()
    const all = {
      'harbour-at-six@1':
        'Send their words in "said", what was wrong in "wrong" and what they liked in "liked".',
      [NAME]:
        'Send the numbers of its places in "yes" and "no", those they cannot tell in "unsure", and their words in "said".',
      'trial-of-chords@1':
        'Send what they liked by its number in "liked", what they did not in "wrong", and their words in "said".',
    }
    for (const [of, send] of Object.entries(all)) {
      expect(await told({ of })).toBe(`Nothing was said of ${of}. ${send}`)
    }
    await harbour()
    expect(await told({ of: 'Harbour at six' })).toBe(
      'Nothing was said of "Harbour at six". "harbour-at-six" has several versions: harbour-at-six@2 and harbour-at-six@1. Say which one they heard.',
    )
  })

  it('with a name alone that leads nowhere is told so, and no trial is offered for a piece', async () => {
    const asked = async (of: string): Promise<string> => {
      const { text, failed } = await call({ of })
      expect(failed).toBe(true)
      return text
    }
    const nothing = (of: string, near = ''): string =>
      `Nothing was said of "${of}". There is nothing named "${of}".${near}`
    await trial()
    for (const of of ['harbour-at-six@1', 'Harbour at six', NAME]) {
      expect(await asked(of)).toBe(nothing(of))
    }
    // Nor where something is said of it.
    expect(await wrong({ of: 'harbour-at-six@1', said: 'nice' })).toEqual([
      'There is nothing named "harbour-at-six@1".',
    ])
    // What is only written otherwise is the trial, and one piece can be meant by another one.
    expect(await asked('trail-of-chords@1')).toBe(
      nothing('trail-of-chords@1', ' Nearest: trial-of-chords.'),
    )
    await harbour()
    expect(await asked('rain@1')).toBe(nothing('rain@1', ' There is: harbour-at-six.'))
    expect(await asked('reel-of-rain')).toBe(nothing('reel-of-rain'))
    await host.works.draft({ kind: 'piece', title: 'Rain', document: {} })
    expect(await asked('Rain')).toBe(
      'Nothing was said of "Rain". rain@draft is a draft, which nobody has heard. Make it, and keep what they say of the version it becomes.',
    )
  })

  it('has no more in it than what is in its lists and its words', async () => {
    const empty = {
      said: ' ',
      liked: [],
      wrong: ['', ' '],
      fine: [],
      yes: [],
      no: [],
      reject: [''],
    }
    expect(await told({ ...empty, of: '' })).toBe(await told({}))
    await harbour()
    await call({ of: 'harbour-at-six@1', wrong: ['', ' narrow ', 'narrow'], said: '' })
    expect((await kept())[0]).not.toHaveProperty('said')
    expect(inShort(await labels())).toEqual(['+narrow told'])
  })

  it('keeps nothing, and says so, where there is no place for it', async () => {
    await harbour()
    host = { ...host, records: undefined }
    const all: JsonObject[] = [{ of: 'harbour-at-six@1', said: 'nice' }, { reject: ['1'] }, {}]
    for (const said of all) {
      const { text, failed } = await call(said)
      expect(failed).toBe(true)
      expect(text).toBe(
        'Nothing that a person says can be kept here, so nothing was. Tell them so, and go by what they said for as long as this talk lasts.',
      )
    }
  })
})

// --- The score ----------------------------------------------------------------------------------------------------

describe('the score', () => {
  it('says that nothing was answered yet, and how to begin', async () => {
    expect(await told({})).toBe(
      'Nothing was answered yet. Let the person hear something that was made, and keep what they say of it: {"of":"…","said":"…","wrong":["…"]}. make_reel cuts out the seconds to ask about.',
    )
  })

  it('tells what they heard of what the reports said, what they missed, and what nothing looks for', async () => {
    const remarks = (...codes: readonly Remark['code'][]): Report =>
      report('x', { remarks: codes.map((code) => ({ code, said: `this is ${code}` })) })
    const works: readonly (readonly [title: string, its: Report, ...said: JsonObject[]])[] = [
      ['A', HARBOUR, { wrong: ['hidden_part'], fine: ['narrow'] }],
      ['B', HARBOUR, { wrong: ['hidden_part', 'timing: late claps'], fine: ['narrow'] }],
      ['C', remarks('narrow', 'dry'), { fine: ['narrow'], wrong: ['dark'] }],
      ['D', remarks('narrow', 'dry'), { fine: ['narrow'], wrong: ['timing: the bass drags'] }],
      ['E', remarks('narrow', 'dry'), { wrong: ['narrow', 'dark', 'the end is odd'] }],
      ['F', HARBOUR, { fine: ['hidden_part'] }, { wrong: ['hit_pitch: the kick is off'] }],
      ['G', remarks(), { said: 'lovely' }],
    ]
    for (const [title, its, ...all] of works) {
      const { name } = await made(title, its)
      for (const said of all) {
        // Each is a message of its own: what comes within seconds is more of the same one.
        vi.advanceTimersByTime(60_000)
        await call({ of: name, ...said })
      }
    }
    await trial()
    await call({ of: 'trial-of-chords@1', liked: ['2'] })
    expect((await told({})).split('\n')).toEqual([
      'They spoke of 7 works, and chose in 1 trial.',
      'What the reports said was right 3 of 8 times. Each code counts once for each version:',
      '- narrow: heard 1 time, not heard 4 times, no answer 1 time. It is told after the other remarks now. Beside recordings it stays in the line on them, with this count',
      '- hidden_part: heard 2 times, not heard 1 time',
      'They heard what the report did not say: dark in 2 versions.',
      'What nothing looks for, in their words, the newest first:',
      '- f@1: "hit_pitch: the kick is off"',
      '- e@1: "the end is odd"',
      '- d@1: "timing: the bass drags"',
      '- b@1: "timing: late claps"',
      'One is taken off by its very words in "fine", with the newest version of that title in "of". The name in front of it in "of" alone tells them whole. One with no version here stays.',
      'Of what a report does not look at they spoke of timing in 2 versions and hit_pitch in 1: a look at timing would have caught most.',
      '7 lessons from what they said and stand by:',
      // That the report of F is wrong is no word on A and B.
      '"hidden_part" of bass and strings, said of 2 pieces. If they say it is fine now: keep_verdict {"of":"b@1","fine":["hidden_part: bass and strings"]}.',
      '"dark" anywhere in a piece, said of 2 pieces. If they say it is fine now: keep_verdict {"of":"e@1","fine":["dark"]}.',
      // Two complaints under one code that nothing looks for are two.
      '"timing: late claps" of claps, said once. If they say it is fine now: keep_verdict {"of":"b@1","fine":["timing: late claps"]}.',
      '"timing: the bass drags" of bass, said once. If they say it is fine now: keep_verdict {"of":"d@1","fine":["timing: the bass drags"]}.',
      '"narrow" of e, said once. If they say it is fine now: keep_verdict {"of":"e@1","fine":["narrow"]}.',
      '"the end is odd" of e, said once. If they say it is fine now: keep_verdict {"of":"e@1","fine":["the end is odd"]}.',
      'and 1 more',
      '5 lessons with no later word at all.',
      'What they liked, the newest first:',
      '- "Slow glass", as chords, in trial-of-chords@1',
      'No answer yet to one_bar (3 versions) in f@1 and to dry (3) in e@1, which no place shows by itself. Ask about the whole of it: a yes goes to "wrong" and a no to "fine", by the name in front of the question.',
      'one_bar: Do you miss a change in a part?',
      'dry: Does all of it sound dry to you, as if there were no room around it?',
    ])
  })

  it('counts a matter they no longer call wrong, and holds it as a lesson no more', async () => {
    await harbour()
    const { name } = await made('Low tide')
    await call({ of: 'harbour-at-six@1', wrong: ['the end is odd'] })
    expect(await told({})).toContain('"the end is odd" of harbour-at-six, said once')
    // Of another piece it is no word on this one, which it is still a lesson of.
    vi.advanceTimersByTime(60_000)
    await call({ of: name, fine: ['the end is odd'] })
    expect(await told({})).toContain('"the end is odd" of harbour-at-six alone, said once')
    await call({ of: 'harbour-at-six@1', fine: ['the end is odd'] })
    const score = await told({})
    expect(score).not.toContain('from what they said and stand by')
    expect(score).toContain(
      '1 matter they spoke of again and no longer call wrong: "the end is odd" (harbour-at-six@1).',
    )
  })

  /** The lessons as they are told, each with the call that stands in it. */
  const lessons = async (): Promise<{ readonly line: string; readonly sent?: JsonObject }[]> =>
    lessonLines((await told({})).split('\n')).map((line) => {
      const [, sent] = /keep_verdict (\{.*\})\.$/.exec(line) ?? []
      return { line, ...(sent !== undefined && { sent: JSON.parse(sent) as JsonObject }) }
    })

  it('has in each lesson the call that takes it off, and takes off no other one', async () => {
    await harbour()
    await reel()
    await made('Steps', undefined, 'sound', undefined, 4)
    const { name } = await made('Low tide')
    const said: JsonObject[] = [
      { of: NAME, yes: [1] },
      { of: name, wrong: ['timing: late claps', 'timing: the bass drags'] },
      { of: 'steps@1-2', wrong: ['it rings'] },
      { of: 'steps@1-3', wrong: ['too sharp'] },
      { of: 'steps@1-4', wrong: ['too sharp'] },
    ]
    for (const all of said) await told(all)
    const before = await lessons()
    expect(before.map(({ line }) => line)).toEqual([
      'hidden_part of bass, said once in a reel, at 0:12 (bridge, bar 5). If they say it is fine now: keep_verdict {"of":"harbour-at-six@1","fine":["hidden_part: bass"]}.',
      '"timing: late claps" of claps, said once. If they say it is fine now: keep_verdict {"of":"low-tide@1","fine":["timing: late claps"]}.',
      '"timing: the bass drags" of bass, said once. If they say it is fine now: keep_verdict {"of":"low-tide@1","fine":["timing: the bass drags"]}.',
      '"it rings" of steps, said once. If they say it is fine now: keep_verdict {"of":"steps@1-2","fine":["it rings"]}.',
      '"too sharp" of steps, said 2 times. If they say it is fine now: keep_verdict {"of":"steps@1","fine":["too sharp"]}.',
    ])
    const left = before.map(({ line }) => line)
    for (const { line, sent } of before) {
      await told(sent ?? {})
      left.splice(left.indexOf(line), 1)
      expect((await lessons()).map((its) => its.line)).toEqual(left)
    }
  })

  it('has a call that is taken as it stands also where all they said is kept behind a code', async () => {
    await harbour()
    await reel()
    const { name: tide } = await made('Low tide')
    const [said, words] = ['the claps are late, and dark', 'timing: the claps are late, and dark']
    // Of nothing that was kept it is an entry with two codes in it.
    expect(await wrong({ of: tide, fine: [words] })).toHaveLength(1)
    // What is taken off with a word on another piece is left of this one alone.
    const forAll = async (): Promise<unknown[]> =>
      (await lessons()).filter(({ line }) => !line.includes('harbour-at-six alone, '))
    for (const of of ['harbour-at-six@1', NAME, tide]) {
      await call({ of: 'harbour-at-six@1', wrong: ['timing'], said })
      const [{ sent }] = await lessons()
      expect(sent).toEqual({ of: 'harbour-at-six@1', fine: [words] })
      vi.advanceTimersByTime(60_000)
      await told({ ...sent, of })
      expect([await forAll(), await lessons()]).toEqual([
        [],
        of === tide ? [expect.anything()] : [],
      ])
      vi.advanceTimersByTime(60_000)
    }
    expect(await wrong({ of: tide, wrong: [words] })).toHaveLength(1)
    // So it is without the capital and the full stop that they wrote.
    await call({ of: 'harbour-at-six@1', wrong: ['timing'], said: 'The hats are early, and dry.' })
    vi.advanceTimersByTime(60_000)
    await told({ of: tide, fine: ['timing: the hats are early, and dry'] })
    expect(await forAll()).toEqual([])
  })

  it('says how one goes that is not in this folder: in its own, and for others by a word on another', async () => {
    await harbour()
    const long = `the end is odd ${'and odd '.repeat(9)}still`
    const wrongs = ['hidden_part: bass', long]
    await call({ of: 'harbour-at-six@1', wrong: wrongs })
    const itsOwn = host
    const another: ToolHost = { ...host, works: memoryWorks() }
    host = another
    const lines = (await lessons()).map(({ line }) => line)
    const inIts = (fine: string): string =>
      `said once. harbour-at-six@1 is not in this folder. If they say it is fine now: keep_verdict {"of":"harbour-at-six@1","fine":["${fine}"]} in the folder it is in. The same in "fine" of another piece can end it for all but this one.`
    expect(lines).toEqual([
      `"hidden_part: bass" of bass, ${inIts('hidden_part: bass')}`,
      `${quotedUpTo(long, 72)} of harbour-at-six, ${inIts(long)}`,
    ])
    const calls = lines.map(
      (line) => JSON.parse(/keep_verdict (\{.*\})/.exec(line)?.[1] ?? '{}') as JsonObject,
    )
    // It is turned down in this one. What they say of a piece that is here ends it for all but its own.
    expect(await wrong(calls[1])).toHaveLength(1)
    const { name } = await made('Low tide')
    vi.advanceTimersByTime(60_000)
    const { text } = await call({ of: name, fine: ['hidden_part', long] })
    expect(text).toContain('By that they are no lessons for other pieces any more')
    expect(text).toContain('Of harbour-at-six they stand')
    // What nothing looks for is still told there, and nothing of how it goes.
    const named = (await told({})).split('\n').filter((line) => line.includes('harbour-at-six'))
    expect(named).toEqual([
      expect.stringMatching(/^- harbour-at-six@1 in another folder: "the end is odd [^"]*"$/),
    ])
    vi.advanceTimersByTime(60_000)
    host = itsOwn
    await call({ of: 'harbour-at-six@1', wrong: wrongs })
    host = another
    expect(await lessons()).toHaveLength(2)
    host = itsOwn
    for (const sent of calls) await told(sent)
    expect(await lessons()).toEqual([])
  })

  it('says of a remark that it is told last now, and of no problem', async () => {
    for (const title of ['One', 'Two', 'Three', 'Four']) {
      const { name } = await made(title, HARBOUR)
      await call({ of: name, fine: ['hidden_part', 'narrow', 'one_bar'] })
    }
    const lines = (await told({})).split('\n')
    const never = 'heard 0 times, not heard 4 times'
    expect(lines).toContain(`- hidden_part: ${never}`)
    expect(lines).toContain(`- one_bar: ${never}. It is told after the other remarks now`)
    // This one is part of the line on recordings, where there are some.
    expect(lines).toContain(
      `- narrow: ${never}. It is told after the other remarks now. Beside recordings it stays in the line on them, with this count`,
    )
  })

  it('names each thing that would have caught as much as any', async () => {
    await harbour()
    await call({ of: 'harbour-at-six@1', wrong: ['timing: late', 'rooms: two of them'] })
    expect(await told({})).toContain(
      'Of what a report does not look at they spoke of timing in 1 version and rooms in 1: a look at timing or rooms would have caught most.',
    )
  })

  it('asks for what has an answer in one piece and none in another, and for nothing else', async () => {
    const its = report('Rain', { remarks: [NARROW, { code: 'dry', said: 'it is dry' }] })
    await made('Rain', its)
    await made('Hail', { ...its, title: 'Hail' })
    await made('Snow', report('Snow', { problems: [hidden('bass', 12)] }))
    await call({ of: 'rain@1', wrong: ['narrow', 'dry'] })
    expect(await told({})).not.toContain('No answer yet')
    await call({ of: 'hail@1', wrong: ['narrow'] })
    const lines = (await told({})).split('\n')
    expect(lines).toContain('- dry: heard 1 time, no answer 1 time')
    expect(lines.at(-2)).toMatch(/^No answer yet to dry in hail@1, which no place shows/)
    // What was never answered at all is asked for before that.
    await call({ of: 'snow@1', liked: ['the end'] })
    expect((await told({})).split('\n').at(-1)).toBe(
      'No answer yet to hidden_part in snow@1: make_reel cuts out the seconds to ask about.',
    )
  })

  it.each([
    ['no', 'fine', 'heard 0 times, not heard 1 time'],
    ['yes', 'wrong', 'heard 1 time'],
  ])(
    'asks for nothing that they said %s to in another version, as no reel does',
    async (_, to, counted) => {
      const low: Remark = {
        ...{ code: 'low_thirds', said: '"keys" plays thirds low down', parts: ['keys'] },
        at: [{ seconds: 12, lasts: 1, section: 'verse', bar: 5 }],
      }
      const its = report('Rain', { remarks: [low, { code: 'dry', said: 'it is dry' }] })
      await made('Rain', its)
      await made('Rain', its)
      await call({ of: 'rain@1', [to]: ['low_thirds', 'dry'] })
      await call({ of: 'rain@2', said: 'much better', liked: ['the end'] })
      const text = await told({})
      expect(text).not.toContain('No answer yet')
      // How often they heard it is as it was: of that version they said nothing.
      for (const code of ['low_thirds', 'dry']) {
        expect(text).toContain(`- ${code}: ${counted}, no answer 1 time`)
      }
      // Of another piece it is asked all the same.
      await made('Snow', its)
      await call({ of: 'snow@1', liked: ['the end'] })
      const asked = (await told({})).split('\n').filter((line) => line.startsWith('No answer yet'))
      expect(asked).toEqual([
        'No answer yet to low_thirds in snow@1: make_reel cuts out the seconds to ask about.',
        'No answer yet to dry in snow@1, which no place shows by itself. Ask about the whole of it: a yes goes to "wrong" and a no to "fine", by the name in front of the question.',
      ])
    },
  )

  it('names each that waits for an answer, those in most versions first', async () => {
    const codes = ['dark', 'dry', 'clean', 'narrow', 'one_bar', 'all_play', 'same_again', 'limited']
    for (const most of [2, 8]) {
      const remarks = codes.slice(-most).map((code) => ({ code, said: `this is ${code}` }))
      await made('Rain', report('Rain', { remarks: remarks as Remark[] }))
      await call({ of: `rain@${most === 2 ? 1 : 2}`, said: 'nice' })
    }
    expect(await told({})).toContain(
      '\nNo answer yet to same_again (2 versions), limited (2), dark, dry, clean, narrow, one_bar and all_play in rain@2, which no place shows',
    )
  })

  it('is the same for a program, without the words of the person', async () => {
    await blindReel()
    await call({ of: 'harbour-at-six@1', wrong: ['hidden_part', 'timing: mine', 'mine'] })
    await call({ of: NAME, yes: [2], no: [1, 3] })
    const { data } = await call({})
    expect(data).toEqual({
      ...{ versions: 1, works: 1, trials: 0 },
      codes: {
        hidden_part: { heard: 1, not: 0, open: 0 },
        narrow: { heard: 0, not: 0, open: 1 },
        one_bar: { heard: 0, not: 0, open: 1 },
      },
      ...{ missed: {}, unseen: { timing: 1 } },
      blind: {
        ...{ spoilt: { heard: 1, not: 0 }, clean: { heard: 0, not: 1 } },
        found: { heard: 0, not: 1 },
      },
    })
    expect(JSON.stringify(data)).not.toContain('mine')
  })

  it('tells the newest of many complaints, and how many more there are', async () => {
    await harbour()
    for (let n = 1; n <= 9; n += 1) {
      await call({ of: 'harbour-at-six@1', wrong: [`odd ${n}`] })
      if (n === 6) expect(await told({})).toMatch(/"odd 1"\nOne is taken off/)
      if (n === 7) expect(await told({})).toMatch(/"odd 2"\n- and 1 more\nOne is taken off/)
    }
    // Said again it is no other one.
    await call({ of: 'harbour-at-six@1', wrong: ['Odd 9!'] })
    const lines = (await told({})).split('\n')
    const from = lines.findIndex((line) => line.startsWith('What nothing looks for'))
    expect(lines.slice(from + 1, from + 8)).toEqual([
      ...['"Odd 9!"', '"odd 8"', '"odd 7"', '"odd 6"', '"odd 5"', '"odd 4"'].map(
        (words) => `- harbour-at-six@1: ${words}`,
      ),
      '- and 3 more',
    ])
  })

  it('says what of it cannot be read before the rest, and also where nothing can', async () => {
    await harbour()
    await host.records?.keep('verdicts', 'odd', { form: 2, labels: 'none' })
    const odd =
      '1 thing they said does not count here: "odd" was written by a newer live-mix, and this one would not understand it. Update this one, or name another folder in LIVE_MIX_HOME.'
    expect(await told({})).toBe(odd)
    await call({ of: 'harbour-at-six@1', wrong: ['narrow'] })
    const lines = (await told({})).split('\n')
    expect(lines[0]).toBe(odd)
    expect(lines).toContain('- narrow: heard 1 time')
    const { records } = host
    const all = (kind: string) => Promise.reject(new Error(`"${kind}" is no folder. Look at it.`))
    if (records) host = { ...host, records: { ...records, all } }
    expect((await told({})).split('\n')).toEqual([
      'What they said before does not count here: "verdicts" is no folder. Look at it.',
      'The rejections that were kept do not count here, so what was turned down may come up again: "rejections" is no folder. Look at it.',
    ])
  })
})

describe('the reports that are told afterwards', () => {
  it('say how often such a remark was heard, once four works have an answer to it', async () => {
    const tune = (title: string): JsonObject => ({
      piece: {
        ...{ title, tempo: 120, key: 'C major', parts: { keys: 'felt-piano' } },
        sections: { A: { bars: 1, play: { keys: 'C4:2 E4:2' } } },
      },
    })
    const remarksOf = async (answer: Promise<ToolAnswer>): Promise<string[]> => {
      const { text, failed } = await answer
      if (failed) throw new Error(text)
      const lines = text.split('\n')
      const from = lines.findIndex((line) => line.startsWith('worth a look'))
      return lines.slice(from, lines.indexOf('', from))
    }
    const make = (title: string): Promise<ToolAnswer> => callTool(makeMusic, tune(title), host)

    const before = await remarksOf(make('One'))
    expect(before).toEqual([
      'worth a look (lopsided, dry and clean):',
      expect.stringMatching(/^- it has far more low mids/),
      expect.stringMatching(/^- nothing in it stands in a room/),
      expect.stringMatching(/^- it is as clean as it was made/),
      '- and 1 more in the report: narrow',
    ])
    await call({ of: 'one@1', fine: ['lopsided'] })
    for (const title of ['Two', 'Three', 'Four']) {
      expect(await remarksOf(make(title))).toEqual(before)
      await call({ of: `${title.toLowerCase()}@1`, fine: ['lopsided'] })
    }
    const after = [
      'worth a look (dry, clean and narrow):',
      ...before.slice(2, 4),
      expect.stringMatching(/^- the sides lie .* dB under the middle/) as string,
      '- and 1 more in the report: lopsided (heard 0 times in 4)',
    ]
    expect(await remarksOf(make('Five'))).toEqual(after)
    // One that was made before is told again in the same way, with what they said of that very one.
    expect(await remarksOf(callTool(measureAudio, { of: 'one@1' }, host))).toEqual([
      ...after.slice(0, -1),
      `${String(after.at(-1))} (the person said of one@1 that this is fine)`,
    ])
    // The report itself is as it was: what is measured does not move by it.
    const found = await host.works.open('five@1')
    expect('work' in found && found.work.report.remarks[0].code).toBe('lopsided')
  })
})

describe('the name of a record', () => {
  it('is another one each time, also for two calls of one moment', async () => {
    await harbour()
    await Promise.all([
      call({ of: 'harbour-at-six@1', said: 'one' }),
      call({ of: 'harbour-at-six@1', said: 'two' }),
    ])
    const all = (await host.records?.all('verdicts')) ?? []
    expect(all.map(({ record }) => record.said).sort()).toEqual(['one', 'two'])
    // The last part tells them apart, and is no word of theirs.
    for (const { name } of all) expect(name.split(' ').at(-1)).toMatch(/^[a-z0-9]{12}$/)
    expect(digestOf('one')).toMatch(/^[a-z0-9]{12}$/)
  })
})
