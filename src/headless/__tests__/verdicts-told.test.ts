// What is told of a person's words afterwards: the last line of a report on
// what they heard, everything that was said of one thing, and what {} says of
// all they said and liked.

import { type Liked, tallyOf } from '../listening/tally'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { questionOf } from '../listening/questions'
import { type GameReport, PROBLEMS, type Remark, REMARKS, type Report, UNSEEN } from '../report'
import { besideProfile, trackOf } from '../report/profile'
import { toldBefore } from '../tools/heard'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { type LeftToAsk } from '../tools/left-to-ask'
import { makeMusic } from '../tools/make-music'
import { makeSound } from '../tools/make-sound'
import { measureAudio } from '../tools/measure-audio'
import { memoryWorks } from '../tools/memory-works'
import { scoreText } from '../tools/say-score'
import { callTool, type ToolAnswer } from '../tools/tool'
import { type KeptWork } from '../tools/works'
import { readAssetsFromSource } from './support'
import { hostOf, markedWorks } from './tools-support'
import {
  BLIND,
  HARBOUR,
  hidden,
  NAME,
  NARROW,
  PIECE,
  REEL,
  report,
  talk,
  TRIAL,
} from './verdicts-support'
import { soundOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const nextDay = (): void => {
  vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000)
}

const OF = 'harbour-at-six@1'

// --- The last line of a report -------------------------------------------------------------------------

/** What it says while nobody spoke of it, of something with a problem in its report. */
const NOBODY =
  'This was measured, and nobody has heard it. Answer the problems, in three rounds at most, then ask the person to listen, and say what is left.'

/** What a tool says last of a report, before how a change to it is sent. */
async function lastOf(answer: Promise<ToolAnswer>): Promise<string> {
  const { text, failed } = await answer
  if (failed) throw new Error(text)
  const lines = text.split('\n').filter((line) => !line.startsWith('A change to it is sent as '))
  // It is told once, and nobody is asked to listen to what they have heard.
  expect(
    lines.filter((line) => /nobody has heard|^The person heard/.test(line)).length,
  ).toBeLessThan(2)
  return lines[lines.length - 1]
}

const measured = (of: string, host: ToolHost): Promise<string> =>
  lastOf(callTool(measureAudio, { of }, host))

describe('the last line of a report', () => {
  it('says that they heard it, when, their words, and what was wrong, liked and fine', async () => {
    const { made, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    expect(await measured(OF, host)).toBe(NOBODY)
    await told({
      ...{ of: OF, said: 'Lovely,\n leave it like this', liked: ['all of it'] },
      ...{ wrong: ['hidden_part: bass', 'late claps'], fine: ['narrow'] },
    })
    nextDay()
    expect(await measured(OF, host)).toBe(
      `The person heard this on 2026-12-14 and said "Lovely, leave it like this". Wrong: hidden_part of "bass" and "late claps". They liked "all of it". Fine: narrow. keep_verdict {"of":"${OF}"} tells all they said.`,
    )
  })

  it('names a sound that they liked in a trial, with their words behind it', async () => {
    const { trial, told, host } = talk()
    const { name } = await trial()
    await told({ of: name, liked: ['2: okay, but too bright', '4', 'the tempo'] })
    expect(await measured(name, host)).toContain(
      ' They liked "Upright soft", "Slow glass" ("okay, but too bright") and "the tempo". ',
    )
  })

  it('has their last words, and of the rest what still stands', async () => {
    const { made, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, said: 'too thin', wrong: ['narrow', 'it drags'], liked: ['the end'] })
    nextDay()
    await told({ of: OF, said: 'no, it is good', fine: ['narrow'], wrong: ['the end'] })
    nextDay()
    // This one has no words to tell.
    await told({ of: OF, fine: ['it drags'] })
    expect(await measured(OF, host)).toBe(
      `The person heard this on 2026-12-15 and said "no, it is good". Wrong: "the end". Fine: narrow. keep_verdict {"of":"${OF}"} tells all they said.`,
    )
    // What they hear after all is not fine any more.
    await told({ of: OF, wrong: ['narrow'] })
    expect(await measured(OF, host)).toMatch(/Wrong: "the end" and narrow\. keep_verdict /)
    // Words that take nothing back are nothing that was fine.
    await made(HARBOUR.title, HARBOUR)
    await told({ of: 'harbour-at-six@2', said: 'good', fine: ['it drags', 'timing'] })
    expect(await measured('harbour-at-six@2', host)).toMatch(/ said "good"\. keep_verdict /)
  })

  it.each([
    ['dark', 'dark: the bass', 'dark of "bass"'],
    ['dark: the bass', 'dark', 'dark'],
    ['dark: the bass', 'dark: the bass', 'dark of "bass"'],
  ])('does not tell as fine what they hear by now: %s, and then %s', async (fine, wrong, what) => {
    const { made, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, said: 'good', fine: [fine] })
    expect(await measured(OF, host)).toMatch(/ said "good"\. Fine: dark/)
    await told({ of: OF, wrong: [wrong] })
    expect(await measured(OF, host)).toContain(` said "good". Wrong: ${what}. keep_verdict `)
  })

  it.each([
    ['nothing of them', { said: 'lovely' }, 'whether the notes in "lead" and "strings" fit'],
    [
      'something else of one of them',
      { wrong: ['hidden_part: strings'] },
      'whether the notes in "lead" and "strings" fit',
    ],
    ['that they fit', { fine: ['recorded_notes'] }, undefined],
    ['that they do not', { wrong: ['recorded_notes'] }, undefined],
    [
      'of one part that they do',
      { fine: ['recorded_notes: strings'] },
      'whether the notes in "lead" fit',
    ],
    // Said of all of them, and then of whom it was: the other one's are as unknown as before.
    [
      'whose do not',
      { wrong: ['recorded_notes', 'recorded_notes: strings'] },
      'whether the notes in "lead" fit',
    ],
    // Those of the bass are written, so what they mean is all that is a recording.
    ['whom they clash with', { wrong: ['recorded_notes: clash with the bass'] }, undefined],
  ])(
    'tells no more of the notes in its recordings where they heard it and said %s',
    async (_, said, left) => {
      const { made, told, host } = talk()
      const parts = ['lead', 'strings']
      const its = report(HARBOUR.title, { unseen: [{ code: 'recorded_notes', parts }] })
      const lineOf = async (of: string): Promise<string | undefined> =>
        /^Nobody looked at (.+)\.$/m.exec((await callTool(measureAudio, { of }, host)).text)?.[1]
      const BOTH = 'whether the notes in "lead" and "strings" fit'
      await made(HARBOUR.title, its)
      expect(await lineOf(OF)).toBe(BOTH)
      await told({ of: OF, ...said })
      expect(await lineOf(OF)).toBe(left)
      // It is an answer on that version, and the next one can have others.
      await made(HARBOUR.title, its)
      expect(await lineOf('harbour-at-six@2')).toBe(BOTH)
    },
  )

  it.each(['wrong', 'fine'])(
    'tells no more of what else nobody looked at where they heard it and said it is %s',
    async (how) => {
      const { made, told, host } = talk()
      const unseen = [{ code: 'timing' }, { code: 'one_speaker' }, { code: 'hit_pitch' }] as const
      await made(HARBOUR.title, report(HARBOUR.title, { unseen }))
      const lineOf = async (): Promise<string | undefined> =>
        /^Nobody looked at .+$/m.exec((await callTool(measureAudio, { of: OF }, host)).text)?.[0]
      expect(await lineOf()).toBe(
        'Nobody looked at its timing, its parts in mono or the tuning of its drums and hits.',
      )
      await told({ of: OF, [how]: ['timing', 'hit_pitch: the snare'] })
      expect(await lineOf()).toBe('Nobody looked at its parts in mono.')
    },
  )

  it('is of that very version, and of no other that had its name', async () => {
    const its = talk()
    await its.made(HARBOUR.title, HARBOUR)
    await its.told({ of: OF, said: 'lovely' })
    await its.made(HARBOUR.title, HARBOUR)
    expect(await measured('harbour-at-six@2', its.host)).toBe(NOBODY)
    expect(await measured(OF, its.host)).toMatch(/^The person heard this on 2026-12-14 and said /)
    const later = talk({ ...its.host, works: memoryWorks() })
    await later.made(HARBOUR.title, HARBOUR, { document: { title: 'another one' } })
    expect(await measured(OF, later.host)).toBe(NOBODY)
  })

  it('is no longer than there is room for, and cuts their words behind a whole one', async () => {
    const { made, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    const words = Array.from({ length: 90 }, (_, n) => `word${n}`).join(' ')
    const saidIn = (line: string): string => /said "(.*?)\.\.\."/.exec(line)?.[1] ?? ''
    await told({ of: OF, said: words })
    const told160 = saidIn(await measured(OF, host))
    expect(told160.length).toBeGreaterThan(150)
    expect(told160.length).toBeLessThanOrEqual(160)
    expect(words.startsWith(`${told160} `)).toBe(true)
    const many = Array.from(
      { length: 6 },
      (_, n) => `${n} is odd in the bridge, and more so later on`,
    )
    const liked = many.map((each) => `${each}, but good`)
    await told({ of: OF, wrong: many, liked, fine: ['narrow'] })
    const line = await measured(OF, host)
    expect(line.length).toBeLessThanOrEqual(320)
    expect(words.startsWith(`${saidIn(line)} `)).toBe(true)
    // By itself what was fine would read as if nothing had been wrong.
    expect(line).toMatch(/ and 4 more\. Fine: narrow\. keep_verdict /)
    expect(line).toMatch(/ keep_verdict \{"of":"harbour-at-six@1"\} tells all they said\.$/)
  })

  it('names as many of what was wrong as there is room for, and counts the others', async () => {
    const { made, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({
      of: OF,
      said: 'Nice start. The piano is lovely, but the strings are too loud at the end and the claps come late in the second half',
      wrong: [
        'the strings are too loud at the end',
        'timing: the claps come late in the second half',
        'the bass disappears when the pad comes in',
      ],
      liked: ['the piano'],
    })
    expect(await measured(OF, host)).toBe(
      `The person heard this on 2026-12-14 and said "Nice start. The piano is lovely, but the strings are too loud at the end and the...". Wrong: "the strings are too loud at the end", "timing: the claps come late in the second half" and 1 more. They liked 1 thing. keep_verdict {"of":"${OF}"} tells all they said.`,
    )
    await made(HARBOUR.title, HARBOUR)
    const four = Array.from(
      { length: 4 },
      (_, n) => `${n} is odd in the bridge, and more so later on`,
    )
    await told({ of: 'harbour-at-six@2', said: 'too thin at the end', wrong: four })
    expect(await measured('harbour-at-six@2', host)).toContain(`"${four[2]}" and 1 more. keep_`)
    // A long name leaves less room, and a sign that is written as two takes more.
    const { name } = await made('A song about the harbour at seven in the morning', HARBOUR)
    const signs = '"'.repeat(48)
    await told({ of: name, said: 'a b '.repeat(90), wrong: [`one ${signs}`, `two ${signs}`] })
    expect(await measured(name, host)).toMatch(/ and said ".*\.\.\."\. Wrong: 2 things\. keep_/)
    // Where there is room for one of them alone, that says more than how many there are.
    const next = await made('A song about the harbour at seven in the morning', HARBOUR)
    await told({ of: next.name, said: 'a b '.repeat(90), wrong: four })
    expect(await measured(next.name, host)).toContain(`Wrong: "${four[0]}" and 3 more. keep_`)
  })

  it('has less of their words where that makes room for what was wrong', async () => {
    const { made, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    const said = Array.from({ length: 90 }, (_, n) => `word${n}`).join(' ')
    const wrong = ['the claps come late in the bridge', 'the lamp is dull after bar twelve']
    await told({ of: OF, said, wrong, fine: ['narrow'] })
    const line = await measured(OF, host)
    expect(line).toContain(
      `...". Wrong: "${wrong[0]}" and "${wrong[1]}". Fine: narrow. keep_verdict `,
    )
    expect(line.length).toBeLessThanOrEqual(320)
    expect(line.length).toBeGreaterThan(310)
    // Words that are short leave all the more.
    await made(HARBOUR.title, HARBOUR)
    const many = Array.from({ length: 6 }, (_, n) => `${n} is odd in the bridge, and so later on`)
    await told({ of: 'harbour-at-six@2', said: 'too thin', wrong: many })
    expect(await measured('harbour-at-six@2', host)).toContain(
      `said "too thin". Wrong: "${many[0]}", "${many[1]}", "${many[2]}" and 3 more. keep_verdict `,
    )
  })

  it('has as much in it as there is room for, whatever they said, and never more', async () => {
    const { made, told, host } = talk()
    let number = 0
    const lineOf = async (said: JsonObject): Promise<string> => {
      number += 1
      await made(HARBOUR.title, HARBOUR)
      const of = `harbour-at-six@${number}`
      await told({ of, ...said })
      return measured(of, host)
    }
    const short = 'a b '.repeat(15).trim()
    const many = Array.from({ length: 3 }, (_, n) => `${n}${'x'.repeat(40)}`)
    for (let n = 0; n < 32; n += 1) {
      const wrong = ['x'.repeat(16 + n), 'y'.repeat(40)]
      const long = await lineOf({ said: 'a b '.repeat(90), wrong, fine: ['narrow'] })
      expect(long.length).toBeLessThanOrEqual(320)
      expect(long.length).toBeGreaterThan(317)
      // What is short is there whole, whatever has to give way for that.
      const [one, other] = ['z'.repeat(16 + n), 'y'.repeat(20)]
      const whole = await lineOf({ said: short, wrong: many.slice(1), liked: [one] })
      expect(whole).toContain(` said "${short}".`)
      // Whatever is left out of it is what there is no room for. Three signs of that are for words that are cut.
      const all = [
        [whole, ` They liked "${one}".`, 317],
        [
          await lineOf({ wrong: many, liked: [one, other] }),
          ` They liked "${other}" and "${one}".`,
          320,
        ],
      ] as const
      for (const [line, liked, room] of all) {
        expect(line.length).toBeLessThanOrEqual(320)
        const others = line.replace(/ They liked .*\.(?= keep_verdict )/, '')
        if (!line.includes(liked)) expect(others.length + liked.length).toBeGreaterThan(room)
      }
    }
  })

  it('is no longer where a sign in their words is written as two', async () => {
    const { made, told, host } = talk()
    let number = 0
    for (const words of ['"no" ', String.raw`c:\new\two `]) {
      // What is short is there whole here too.
      const short = words.repeat(words.length > 5 ? 5 : 9).trim()
      for (let n = 0; n < 24; n += 1) {
        for (const said of [words.repeat(40), short]) {
          number += 1
          await made(HARBOUR.title, HARBOUR)
          const of = `harbour-at-six@${number}`
          const wrong = ['x'.repeat(16 + n), 'y'.repeat(40)]
          await told({ of, said, wrong, liked: ['z'.repeat(40)], fine: ['narrow'] })
          const line = await measured(of, host)
          expect(line.length).toBeLessThanOrEqual(320)
          expect(line).toContain(said === short ? ` said ${JSON.stringify(short)}.` : '...". ')
        }
      }
    }
  })

  it('says nothing of what they said where that cannot be found any more', async () => {
    const { made, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, said: 'lovely', wrong: ['narrow'], fine: ['hidden_part: the bass'] })
    const score = { narrow: { heard: 1, not: 0 }, hidden_part: { heard: 0, not: 1 } }
    const { works, records } = host
    expect(await toldBefore(OF, host)).toMatchObject({ score, heard: expect.any(String) as string })
    for (const open of [
      () => Promise.reject(new Error('it is no folder')),
      () => Promise.resolve({ wrong: 'it is not here', near: [] }),
    ]) {
      const without = { works: { ...works, open }, records }
      expect(await toldBefore(OF, without)).toEqual({ score })
      // What is fine by them is known from the report alone.
      const its = await toldBefore(OF, without, { report: HARBOUR, variations: 1 })
      expect([its.heard, its.saidNo?.(HARBOUR.problems[0])]).toEqual([undefined, OF])
    }
  })

  it('comes with what they said is fine in another version, of the same thing in this one', async () => {
    const { made, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, fine: ['narrow', 'hidden_part: the bass', 'one_bar: the hats'] })
    const { name, report: its, variations } = await made(HARBOUR.title, HARBOUR)
    const of = async (work?: Parameters<typeof toldBefore>[2]) => {
      const { saidNo, ...more } = await toldBefore(name, host, work)
      return { ...more, fine: [...its.problems, ...its.remarks].map((each) => saidNo?.(each)) }
    }
    const { score, heard, fine } = await of({ report: its, variations })
    expect([score, heard]).toEqual([expect.any(Object), undefined])
    // It is of the hats and of the claps, and only of one of them they said so.
    expect(fine).toEqual([OF, undefined, OF, undefined])
    // Where nothing of this one is told, as of a stretch of it, nothing is known of that either.
    expect(await toldBefore(name, host)).toEqual({ score })
    // And where nothing of it is fine there is nothing to ask for.
    const clean = { report: report(HARBOUR.title), variations }
    expect(Object.keys(await toldBefore(name, host, clean))).toEqual(['score'])
    // They spoke of this very one by now, and what they said of the other is as true.
    await told({ of: name, said: 'lovely' })
    expect((await of({ report: its, variations })).fine).toEqual([OF, undefined, OF, undefined])
  })

  it('comes with each time of something by itself where they said it of one of them alone', async () => {
    const { made, told, host } = talk()
    const [bridge] = PIECE.sections
    const sections = [bridge, { ...bridge, name: 'chorus', bar: 17, startSec: 40, endSec: 80 }]
    const at = [
      { seconds: 12, section: 'bridge', bar: 5 },
      { seconds: 52, section: 'chorus', bar: 21 },
    ]
    const bySection = at.map(({ section }) => ({ section, measured: 0.05 }))
    const its = report(HARBOUR.title, {
      piece: { ...PIECE, bars: 32, sections },
      problems: [{ ...hidden('bass', 12), at, bySection }],
    })
    await made(HARBOUR.title, its)
    await told({ of: OF, fine: ['hidden_part: the bass in the chorus'] })
    const { name, report: next, variations } = await made(HARBOUR.title, its)
    const { saidNo } = await toldBefore(name, host, { report: next, variations })
    const [bass] = next.problems
    expect([undefined, ...(bass.at ?? [])].map((each) => saidNo?.(bass, each))).toEqual([
      ...[undefined, undefined, OF],
    ])
    const { text } = await callTool(measureAudio, { of: name }, host)
    expect(text).toContain(
      `worst at 0:12 (bar 5) (the person said of ${OF} that this is fine, here at 0:52 (bar 21))\n`,
    )
  })

  it('comes with where they heard it in another version as well, and that is told first', async () => {
    const { made, told, host, reel, blindReel } = talk()
    const [bridge] = PIECE.sections
    const at = [
      { seconds: 12, section: 'bridge', bar: 5 },
      { seconds: 52, section: 'chorus', bar: 21 },
    ]
    const its = report(HARBOUR.title, {
      piece: {
        ...{ ...PIECE, bars: 32 },
        sections: [bridge, { ...bridge, name: 'chorus', bar: 17, startSec: 40, endSec: 80 }],
      },
      remarks: [NARROW, { code: 'low_thirds', said: 'thirds this low blur', parts: ['bass'], at }],
    })
    await made(HARBOUR.title, its)
    const next = await made(HARBOUR.title, its)
    const lines = async (): Promise<string[]> =>
      (await callTool(measureAudio, { of: next.name }, host)).text.split('\n')
    // In a blind reel they do not know what they are asked about, so a yes there says nothing of it.
    const what = { what: 'found', code: 'low_thirds', said: 'thirds this low blur' } as const
    const { name: blind } = await blindReel(
      {
        ...{ name: NAME, of: OF, blind: true, when: '2026-12-14T17:00:00.000Z', everywhere: [] },
        truth: at.map((each, index) => ({ ...what, number: index + 1, at: each })),
      },
      { ...BLIND, places: BLIND.places.slice(0, 2) },
    )
    const before = await lines()
    await told({ of: blind, yes: [1, 2] })
    expect(await lines()).toEqual(before)
    expect((await toldBefore(next.name, host, next)).saidYes).toBeUndefined()

    const question = questionOf(its.remarks[1], at[0], its) ?? ''
    const { name: of } = await reel({
      ...{ title: 'Reel of Harbour at six', of: OF },
      places: at.map((each, index) => ({
        ...{ number: index + 1, question, at: each, code: 'low_thirds' },
      })),
    })
    await told({ of, yes: [1], no: [2] })
    const after = await lines()
    expect(after).toContainEqual(
      expect.stringMatching(/^Harbour at six: no problem found, but look at low_thirds first\. /),
    )
    const from = after.findIndex((line) => line.startsWith('worth a look'))
    expect(after.slice(from, from + 3)).toEqual([
      'worth a look (low_thirds and narrow):',
      `- thirds this low blur (the person heard this in ${OF}, here at 0:12 (bar 5), and said of ${OF} that it is fine, here at 0:52 (bar 21))`,
      `- ${NARROW.said}`,
    ])
    expect(after.at(-1)).toMatch(
      / Answer low_thirds, in three rounds at most, then ask the person /,
    )
  })

  it('leaves open what is in a section as well that has no time in it, until they spoke of that', async () => {
    const { made, told, host } = talk()
    const [bridge] = PIECE.sections
    const names = ['intro', 'verse', 'chorus', 'bridge']
    const sections = names.map((name, index) => ({
      ...{ ...bridge, name, bar: index * 16 + 1 },
      ...{ startSec: index * 40, endSec: (index + 1) * 40 },
    }))
    const at = sections
      .slice(0, 3)
      .map(({ name: section, bar, startSec }) => ({ seconds: startSec, section, bar }))
    const bySection = names.map((section) => ({ section, measured: 0.05 }))
    const its = report(HARBOUR.title, {
      piece: { ...PIECE, bars: 64, sections },
      problems: [{ ...hidden('bass', 0), sections: names, at, bySection }],
    })
    const fine = (name: string) => told({ of: OF, fine: [`hidden_part: the bass in the ${name}`] })
    await made(HARBOUR.title, its)
    for (const name of names.slice(0, 3)) await fine(name)
    const { name } = await made(HARBOUR.title, its)
    const problem = async () => {
      const { text } = await callTool(measureAudio, { of: name }, host)
      return text.split('\n').filter((line) => /hidden_part|change:/.test(line))
    }
    const change = `   change: ${JSON.stringify(its.problems[0].try)}`
    expect(await problem()).toEqual([
      expect.stringMatching(
        / \(the person said of harbour-at-six@1 that this is fine, here at 0:00 \(bar 1\), 0:40 \(bar 17\) and 1:20 \(bar 33\)\)$/,
      ),
      expect.stringContaining(change),
    ])
    await fine('bridge')
    expect(await problem()).toEqual([
      expect.stringMatching(/ \(the person said of harbour-at-six@1 that this is fine\)$/),
    ])
  })

  it.each<readonly [beside: string, lay: (its: Report) => Report]>([
    ['an even mix', (its) => its],
    [
      'recordings',
      (its) =>
        besideProfile(its, {
          title: 'quiet records',
          tracks: [50, 60, 70].map((seconds) =>
            trackOf({ ...its.whole, seconds, balance: [0, 0, 0, 0, 0, 0, 0] }),
          ),
        }),
    ],
  ])('is of the one band that a reel asked them about, beside %s', async (_, lay) => {
    const { made, told, host, reel } = talk()
    const at = { seconds: 8, lasts: 2, section: 'bridge', bar: 5 }
    const its = lay({
      ...report(HARBOUR.title, {
        remarks: [{ code: 'lopsided', said: 'its sub and its air stand out', at: [at] }],
      }),
      whole: { ...HARBOUR.whole, balance: [14, 0, 0, 0, 0, 0, 12] },
    })
    await made(HARBOUR.title, its)
    const question = questionOf(its.remarks[0], at, its) ?? ''
    expect(question).toBe('Does it rumble too much here?')
    const { name: of } = await reel({
      ...{ title: 'Reel of Harbour at six', of: OF },
      places: [{ number: 1, question, at, code: 'lopsided' }],
    })
    await told({ of, no: [1] })
    const { name } = await made(HARBOUR.title, its)
    const lines = async (): Promise<string[]> =>
      (await callTool(measureAudio, { of: name }, host)).text.split('\n')
    const inSub = ' (the person said of harbour-at-six@1 that this is fine in sub)'
    const [sub] = (await lines()).filter((line) => line.includes(' that this is fine'))
    expect(sub).toContain(inSub)
    // Nobody asked them about the air, so it is still to come nearer, and there is still a way to that.
    if (its.profile) {
      expect(sub).toMatch(
        /: outside in sub \+14\.0 and air \+12\.0 dB from the nearest; an EQ that lowers "air" brings it nearer$/,
      )
      expect((await lines()).at(-1)).toContain(' Bring it nearer, in three rounds at most, ')
    }
    // Of the code itself they say it of both.
    await told({ of: OF, fine: ['lopsided'] })
    const [both] = (await lines()).filter((line) => line.includes(' that this is fine'))
    expect(both).toContain(inSub.replace(' in sub', ''))
    expect(both).not.toContain('an EQ that')
    expect((await lines()).at(-1)).toContain(' Ask the person to listen before you change more.')
  })

  it('goes by what they said of the version that was made last, whichever they spoke of last', async () => {
    const { made, told, host } = talk()
    const its = report(HARBOUR.title, { remarks: [NARROW] })
    const [one, two, last] = [
      await made(HARBOUR.title, its),
      await made(HARBOUR.title, its),
      await made(HARBOUR.title, its),
    ]
    const fine = async (): Promise<string | undefined> => {
      const { saidNo } = await toldBefore(last.name, host, { report: last.report, variations: 1 })
      return saidNo?.(NARROW)
    }
    await told({ of: one.name, fine: ['narrow'] })
    expect(await fine()).toBe(one.name)
    await told({ of: two.name, wrong: ['narrow'] })
    expect(await fine()).toBeUndefined()
    await told({ of: one.name, fine: ['narrow'] })
    expect(await fine()).toBeUndefined()
    await told({ of: two.name, fine: ['narrow'] })
    expect(await fine()).toBe(two.name)
  })

  it('says of one that had its number that it was thrown away since', async () => {
    const { made, told, host } = talk(hostOf({ works: markedWorks() }))
    const its = report(HARBOUR.title, { problems: [hidden('bass', 12)], remarks: [NARROW] })
    for (const count of [1, 2]) await made(HARBOUR.title, its, { document: { count } })
    await told({ of: 'harbour-at-six@2', wrong: ['hidden_part'], fine: ['narrow'] })
    // The same folder, in which another second one was made, and a third.
    const later = talk({ ...host, works: markedWorks() })
    const lines = async (of: string): Promise<string> =>
      (await callTool(measureAudio, { of }, later.host)).text
    for (const count of [1, 2, 3]) {
      await later.made(HARBOUR.title, its, { document: { title: HARBOUR.title, is: count } })
    }
    const second = await lines('harbour-at-six@2')
    expect(second).toContain(' (the person heard this in harbour-at-six@2 (thrown away since))')
    expect(second).toContain(
      ' (the person said of harbour-at-six@2 (thrown away since) that this is fine)',
    )
    // No other one can be taken for the one that they heard.
    const third = await lines('harbour-at-six@3')
    expect(third).toContain(' (the person heard this in harbour-at-six@2)')
    expect(third).toContain(' (the person said of harbour-at-six@2 that this is fine)')
  })

  it('says so of one of its variations by the name of that one', async () => {
    const { made, told, host } = talk(hostOf({ works: markedWorks() }))
    const its = report('Steps', { piece: undefined, remarks: [NARROW] })
    const two = { title: 'Steps', variations: 2 }
    await made('Steps', its, { kind: 'sound', document: two, audio: [soundOf(1), soundOf(2)] })
    await told({ of: 'steps@1-1', wrong: ['narrow'] })
    const later = talk({ ...host, works: markedWorks() })
    await later.made('Steps', its, { kind: 'sound', document: { title: 'Steps' } })
    expect((await callTool(measureAudio, { of: 'steps@1' }, later.host)).text).toContain(
      ' (the person heard this in steps@1-1 (thrown away since))',
    )
  })

  it('is of no other piece that has its title, such as one that was made in another folder', async () => {
    const { made, told, host } = talk()
    const fineIn = async ({ name, report: its }: KeptWork, there: ToolHost) => {
      const { saidNo } = await toldBefore(name, there, { report: its, variations: 1 })
      return [...its.problems, NARROW].map((each) => saidNo?.(each))
    }
    const its = report(HARBOUR.title, { problems: HARBOUR.problems, remarks: [NARROW] })
    for (const fine of ['narrow', 'hidden_part: bass', 'hidden_part: strings']) {
      const { name } = await made(HARBOUR.title, its)
      await told({ of: name, fine: [fine] })
    }
    const last = await made(HARBOUR.title, its)
    const all = ['harbour-at-six@2', 'harbour-at-six@3', OF]
    expect(await fineIn(last, host)).toEqual(all)
    // One that was thrown away since was one of its versions all the same.
    const { works } = host
    const open = (name: string) =>
      name === OF ? Promise.resolve({ wrong: 'it is not here', near: [] }) : works.open(name)
    expect(await fineIn(last, { ...host, works: { ...works, open } })).toEqual(all)

    // What they say is kept by the person, and what is made by the folder that they are in.
    const other = talk({ ...host, works: memoryWorks() })
    const makes = (count: number) =>
      other.made(HARBOUR.title, its, { document: { title: 'another one', count } })
    // It has no second and no third version yet, so those that they spoke of are not its own.
    const first = await makes(1)
    expect(await fineIn(first, other.host)).toEqual([undefined, undefined, undefined])
    await other.told({ of: first.name, fine: ['hidden_part: strings'] })
    for (const count of [2, 3]) {
      expect(await fineIn(await makes(count), other.host)).toEqual([undefined, OF, undefined])
    }
  })

  it('has what was said of all of a sound, and of no one variation, where it is of all of it', async () => {
    const { made, told, host } = talk()
    const its = report('Steps', { piece: undefined, remarks: [NARROW] })
    const audio = [1, 2].map((number) => soundOf(number))
    const document: JsonObject = { title: 'Steps', variations: 2 }
    const make = () => made('Steps', its, { kind: 'sound', document, audio })
    const { name, variations } = await make()
    await told({ of: 'steps@1-2', fine: ['narrow'] })
    expect(await toldBefore(name, host, { report: its, variations })).not.toHaveProperty('saidNo')
    await told({ of: 'steps@1', fine: ['narrow'] })
    const next = await make()
    const { saidNo } = await toldBefore(next.name, host, { report: its, variations })
    expect(saidNo?.(NARROW)).toBe('steps@1')
  })

  it('says that they heard places of it alone, where a reel is all they spoke of', async () => {
    const { made, reel, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    await told({ of: NAME, yes: [1] })
    expect(await measured(OF, host)).toBe(
      `The person heard places of this, last in ${NAME} on 2026-12-14, and said nothing of ${OF} itself yet. keep_verdict {"of":"${OF}"} tells all they said.`,
    )
    nextDay()
    await reel()
    await told({ of: 'reel-of-harbour-at-six@2', no: [1] })
    expect(await measured(OF, host)).toMatch(
      /^The person heard places of this, last in reel-of-harbour-at-six@2 on 2026-12-15, /,
    )
    await told({ of: OF, said: 'lovely' })
    expect(await measured(OF, host)).toMatch(
      /^The person heard this on 2026-12-15 and said "lovely"\./,
    )
  })

  it('is of the variation that they heard', async () => {
    const { made, told, host } = talk()
    const document: JsonObject = { title: 'Steps', variations: 3 }
    const audio = [1, 2, 3].map((number) => soundOf(number))
    const its = report('Steps', { piece: undefined })
    await made('Steps', its, { kind: 'sound', document, audio })
    await told({ of: 'steps@1-3', said: 'this one', wrong: ['it clicks'] })
    expect(await measured('steps@1-3', host)).toMatch(
      /^The person heard this on .* "this one"\. Wrong: "it clicks"\./,
    )
    expect(await measured('steps@1', host)).toBe(
      'The person heard steps@1-3 on 2026-12-14, and said nothing of steps@1 itself yet. keep_verdict {"of":"steps@1"} tells all they said.',
    )
    // Of the others it says what it says of anything that they did not hear.
    expect(await measured('steps@1-2', host)).toMatch(
      /^This was measured, and (not heard|nobody has heard it)\./,
    )
    await told({ of: 'steps@1', said: 'all of them', wrong: ['it hums'] })
    await told({ of: 'steps@1-3', said: 'and this one' })
    expect(await measured('steps@1-2', host)).toBe(
      'The person heard steps@1 on 2026-12-14, and said nothing of steps@1-2 itself yet. keep_verdict {"of":"steps@1"} tells all they said.',
    )
    // What they said of one alone is not said of all of them.
    expect(await measured('steps@1', host)).toMatch(/"all of them"\. Wrong: "it hums"\. keep_/)
  })

  it('says what was fine of one variation, also where they heard that on another one', async () => {
    const { made, told, host } = talk()
    const said = 'in variation 2: it is cut off while it sounds'
    const its = report('Steps', { piece: undefined, problems: [{ code: 'cut_ending', said }] })
    const audio = [1, 2, 3].map((number) => soundOf(number))
    const document: JsonObject = { title: 'Steps', variations: 3 }
    await made('Steps', its, { kind: 'sound', document, audio })
    await told({ of: 'steps@1', fine: ['cut_ending'] })
    await told({ of: 'steps@1-2', fine: ['cut_ending'] })
    await told({ of: 'steps@1-3', wrong: ['cut_ending'] })
    expect(await measured('steps@1-2', host)).toContain('. Fine: cut_ending. keep_')
    // Of all of them it was not fine, since one of them has it.
    expect(await measured('steps@1', host)).not.toContain('Fine')
  })

  it('is as it was where what they said cannot be read', async () => {
    const { made, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, said: 'lovely' })
    const { records } = host
    if (!records) throw new Error('there are no records')
    const all = () => Promise.reject(new Error('it is no folder'))
    expect(await measured(OF, { ...host, records: { ...records, all } })).toBe(NOBODY)
    expect(await measured(OF, { ...host, records: undefined })).toBe(NOBODY)
  })

  /** Each tool that makes something, with what it is sent for that and for a change to it. */
  const TOOLS: [string, typeof makeMusic, JsonObject, JsonObject][] = [
    [
      'make_music',
      makeMusic,
      {
        piece: {
          ...{ title: 'Lamp', tempo: 120, key: 'C major', parts: { keys: 'felt-piano' } },
          sections: { A: { bars: 1, play: { keys: 'C4:2 E4:2' } } },
        },
      },
      { tempo: 110 },
    ],
    [
      'make_sound',
      makeSound,
      { sound: { title: 'Lamp', layers: { wood: { kind: 'struck', ring: 0.1, at: 3 } } } },
      { layers: { wood: { ring: 0.2 } } },
    ],
  ]
  it.each(TOOLS)(
    'is told by %s for what is there already, and not for what it makes',
    async (_, tool, first, change) => {
      const { told, host } = talk()
      const make = (args: JsonObject) => lastOf(callTool(tool, args, host))
      const nobody = expect.stringMatching(
        /^This was measured, and nobody has heard it\. /,
      ) as string
      expect(await make(first)).toEqual(nobody)
      await told({ of: 'lamp@1', said: 'Lovely, leave it like this.', liked: ['all of it'] })
      const heard = expect.stringMatching(
        /^The person heard this on 2026-12-14 and said "Lovely, leave it like this\."\. They liked "all of it"\. /,
      ) as string
      expect([await make({ from: 'lamp@1' }), await make(first)]).toEqual([heard, heard])
      expect(await make({ from: 'lamp@1', change })).toEqual(nobody)
    },
  )

  const FINE = ' (the person said of lamp@1 that this is fine)'
  /** What a report has of that, line by line. */
  const fineIn = async (tool: typeof makeMusic, args: JsonObject, host: ToolHost) => {
    const { text, failed } = await callTool(tool, args, host)
    if (failed) throw new Error(text)
    return text.split('\n').filter((line) => line.includes('that this is fine'))
  }

  it.each(TOOLS)(
    'is told by %s with what they said is fine in the version before, behind what is as it was',
    async (_, tool, first, change) => {
      const { told, host } = talk()
      await callTool(tool, first, host)
      const found = await host.works.open('lamp@1')
      const [{ code, said }] = 'work' in found ? found.work.report.remarks : []
      expect(await fineIn(tool, { from: 'lamp@1' }, host)).toEqual([])
      await told({ of: 'lamp@1', fine: [code] })
      for (const [its, args] of [
        [tool, { from: 'lamp@1', change }],
        [tool, { from: 'lamp@2' }],
        [measureAudio, { of: 'lamp@2' }],
      ] as const) {
        const lines = await fineIn(its, args, host)
        // It comes last, so where there is no room for all of them it is told by its code.
        const ends = [`- ${said}${FINE}`, ` ${code}${FINE}`]
        expect([args, lines, ends.some((end) => lines.at(0)?.endsWith(end))]).toEqual([
          ...[args, [expect.any(String)], true],
        ])
      }
    },
  )

  /** Makes a sound that begins too late, in so many variations. */
  const lamp = async (variations: number, host: ToolHost): Promise<void> => {
    const layers = { wood: { kind: 'struck', ring: 0.1, at: 3 } }
    await callTool(makeSound, { sound: { title: 'Lamp', variations, layers } }, host)
  }
  const LATE = `- it begins with 3 seconds of silence${FINE}`

  it('is told of one variation of a sound with what they said of all of it, and of no stretch', async () => {
    const { told, host } = talk()
    await lamp(2, host)
    // Nobody said of the first what they said of the second.
    await told({ of: 'lamp@1-2', fine: ['silence_before'] })
    expect(await fineIn(measureAudio, { of: 'lamp@1' }, host)).toEqual([])
    await told({ of: 'lamp@1', fine: ['silence_before'] })
    expect(await fineIn(measureAudio, { of: 'lamp@1' }, host)).toEqual([LATE])
    expect(await fineIn(measureAudio, { of: 'lamp@1-2' }, host)).toEqual([LATE])
    // A stretch that is all of it is none.
    expect(await fineIn(measureAudio, { of: 'lamp@1', from: 0, to: 60 }, host)).toEqual([LATE])
    // The times of a stretch are counted from where it begins, so nothing is known of those.
    for (const of of ['lamp@1', 'lamp@1-2']) {
      expect(await fineIn(measureAudio, { of, from: 0, to: 3.02 }, host)).toEqual([])
    }
  })

  // The report on several is that of the first, which is what a reel is cut from that names none.
  it.each([1, 2])('is told with a no to a reel of a sound in %s variations', async (count) => {
    const { reel, told, host } = talk()
    await lamp(count, host)
    const question = 'It begins with 3 seconds of silence. Is that too long?'
    const at = { seconds: 0, lasts: 3 }
    const places = [{ number: 1, question, at, code: 'silence_before' as const }]
    await reel({ title: 'Reel of Lamp', of: 'lamp@1', places })
    await told({ of: 'reel-of-lamp@1', no: [1] })
    expect(await fineIn(measureAudio, { of: 'lamp@1' }, host)).toEqual([LATE])
    expect(await fineIn(makeSound, { from: 'lamp@1' }, host)).toEqual([LATE])
  })
})

// --- All that was said of one thing ----------------------------------------------------------------------

describe('"of" and nothing else', () => {
  const LONG =
    'It is lovely, and I would leave all of it exactly as it is now, but for the claps in the bridge.'

  it('tells everything that was said of a piece, whole and each time by itself, and what can be sent', async () => {
    const { made, reel, told, kept } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    await told({
      ...{ of: OF, said: LONG, liked: ['the groove'] },
      ...{ wrong: ['narrow', `timing: ${LONG}`], fine: ['one_bar'] },
    })
    nextDay()
    await told({ of: NAME, yes: [1], no: [2], unsure: [3] })
    const onReel =
      'Yes at: 1 (hidden_part of "bass" at 0:12, bridge, bar 5). No at: 2 (narrow at 3.0 s). They could not tell at: 3.'
    expect(await told({ of: OF })).toEqual([
      `What they said of ${OF} so far, the newest first:`,
      `- 2026-12-15, of ${NAME}: ${onReel}`,
      `- 2026-12-14: "${LONG}" They liked: "the groove". Wrong: "narrow"; "timing: ${LONG}". Fine: "one_bar".`,
      'Send their words in "said", what was wrong in "wrong" and what they liked in "liked".',
    ])
    expect(await told({ of: NAME })).toEqual([
      `What they said of ${NAME} so far, the newest first:`,
      `- 2026-12-15: ${onReel}`,
      'Open is 4: a yes goes to "yes", a no to "no", and one they cannot tell to "unsure".',
    ])
    await told({ of: NAME, yes: [4] })
    expect((await told({ of: NAME })).at(-1)).toBe(
      'Each of its places has an answer, and a later one takes its place.',
    )
    // To ask is to say nothing.
    expect(await kept()).toHaveLength(3)
  })

  it('tells what they chose in a trial, and why', async () => {
    const { trial, told } = talk()
    await trial()
    const of = 'trial-of-chords@1'
    await told({
      ...{ of, said: 'Two and four.', liked: [2, '4: soft and round'] },
      wrong: ['1: too bright', 'all of them are loud'],
    })
    expect(await told({ of })).toEqual([
      `What they said of ${of} so far, the newest first:`,
      '- 2026-12-14: "Two and four." They liked as chords: 2, "Slow glass"; 4, "Upright soft" ("soft and round"). They did not like as chords: 1, "Felt Piano" ("too bright"). Wrong: "all of them are loud".',
      'Send what they liked by its number in "liked", what they did not in "wrong", and their words in "said".',
    ])
  })

  it('tells of a blind reel nothing but numbers and their words, while it is closed', async () => {
    const { made, blindReel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    await told({ of: NAME, said: 'Two is weird.', yes: [2], no: [1] })
    expect(await told({ of: NAME })).toEqual([
      `What they said of ${NAME} so far, the newest first:`,
      '- 2026-12-14: "Two is weird." Yes at: 2. No at: 1.',
      'Of its places 1 and 2 have answers, and 3 is open. What each of them was is told once they all have one, in as many calls as it takes: a yes goes to "yes", a no to "no", and one they cannot tell to "unsure".',
    ])
  })

  it('tells their words on a blind reel where they said them, and not again where it was opened', async () => {
    const { made, blindReel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    await told({ of: NAME, yes: [2], wrong: ['hidden_part'] })
    await told({ of: NAME, yes: [3], no: [1], wrong: ['too loud'] })
    await told({ of: NAME, said: 'I say it again.', wrong: ['hidden_part'] })
    // What each of its places was comes behind that.
    expect((await told({ of: NAME })).slice(1, 4)).toEqual([
      '- 2026-12-14: "I say it again." Wrong: "hidden_part".',
      '- 2026-12-14: Wrong: "too loud". Yes at: 3. No at: 1.',
      '- 2026-12-14: Wrong: "hidden_part". Yes at: 2.',
    ])
  })

  it('tells the words that counted at a place of a blind reel as well', async () => {
    const { made, blindReel, told, labels } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    const said = 'At three I lose the strings.'
    await told({ of: NAME, said, yes: [3], no: [1, 2], wrong: ['hidden_part: strings'] })
    expect(await labels()).toEqual(['+hidden_part strings told'])
    expect((await told({ of: NAME }))[1]).toBe(
      `- 2026-12-14: "${said}" Wrong: "hidden_part: strings". Yes at: 3. No at: 1; 2.`,
    )
  })

  it('tells the words of each of two calls that opened it at one moment where they were said', async () => {
    const { made, blindReel, told, score } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    await told({ of: NAME, wrong: ['far_part'] })
    await Promise.all([
      told({ of: NAME, said: 'one', yes: [3], wrong: ['too loud', 'hidden_part'] }),
      told({ of: NAME, said: 'two', no: [1, 2], wrong: ['dark'] }),
    ])
    const [, last, first, before] = await told({ of: NAME })
    expect([last, first].sort()).toEqual([
      '- 2026-12-14: "one" Wrong: "too loud"; "hidden_part". Yes at: 3.',
      '- 2026-12-14: "two" Wrong: "dark". No at: 1; 2.',
    ])
    expect(before).toBe('- 2026-12-14: Wrong: "far_part".')
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
  })

  it('tells their words on any other reel each time that they said them', async () => {
    const { made, reel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    await told({ of: NAME, wrong: ['too loud'] })
    await told({ of: NAME, no: [2], wrong: ['too loud'] })
    expect((await told({ of: NAME })).slice(1, -1)).toEqual([
      ...[
        '- 2026-12-14: Wrong: "too loud". No at: 2 (narrow at 3.0 s).',
        '- 2026-12-14: Wrong: "too loud".',
      ],
    ])
  })

  it('says of a blind reel whose places nobody knows any more that no answer to it counts', async () => {
    const { reel, told } = talk()
    await reel(BLIND)
    const unknown = 'What each place was is not known here any more, so no answer to it counts.'
    expect(await told({ of: NAME, said: 'two', yes: [2] })).toContain(unknown)
    expect((await told({ of: NAME })).slice(1)).toEqual([
      ...['- 2026-12-14: "two" Yes at: 2.', unknown],
    ])
  })

  it('tells a place of which nobody knows what it asks about by its number alone', async () => {
    const { made, reel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel({ ...REEL, places: [{ number: 1, question: 'Is it good here?' }] })
    await told({ of: NAME, no: [1] })
    expect((await told({ of: NAME }))[1]).toBe('- 2026-12-14: No at: 1.')
  })

  it('has nothing to send for a reel that was changed so that nobody knows what it asks', async () => {
    const its = talk()
    await its.made(HARBOUR.title, HARBOUR)
    await its.reel()
    await its.told({ of: NAME, yes: [1] })
    const later = talk({ ...its.host, works: memoryWorks() })
    const { title } = REEL
    const changed = report(title, { piece: undefined })
    await later.made(title, changed, { kind: 'reel', document: { title, of: OF } })
    expect(await later.told({ of: NAME })).toEqual([
      `What they said of ${NAME} so far, the newest first:`,
      '- 2026-12-14: Yes at: 1 (hidden_part of "bass" at 0:12, bridge, bar 5).',
    ])
  })

  it('tells of one variation what was said of that one, and of all of them what was said of any', async () => {
    const { made, told } = talk()
    const its = report('Steps', { piece: undefined })
    const audio = [1, 2].map((number) => soundOf(number))
    await made('Steps', its, { kind: 'sound', audio })
    await told({ of: 'steps@1-2', said: 'the second' })
    await told({ of: 'steps@1', said: 'both' })
    const all = await told({ of: 'steps@1' })
    expect(all.slice(1, -1)).toEqual([
      ...['- 2026-12-14: "both"', '- 2026-12-14, of steps@1-2: "the second"'],
    ])
    expect((await told({ of: 'steps@1-2' })).slice(0, -1)).toEqual([
      ...['What they said of steps@1-2 so far, the newest first:', '- 2026-12-14: "the second"'],
    ])
  })

  it('is told what to send where nothing was said of it, or only of another one that had its name', async () => {
    const its = talk()
    const nothing = [
      `Nothing was said of ${OF}. Send their words in "said", what was wrong in "wrong" and what they liked in "liked".`,
    ]
    await its.made(HARBOUR.title, HARBOUR)
    expect(await its.told({ of: OF })).toEqual(nothing)
    await its.told({ of: OF, said: 'lovely' })
    const later = talk({ ...its.host, works: memoryWorks() })
    await later.made(HARBOUR.title, HARBOUR, { document: { title: 'another one' } })
    expect(await later.told({ of: OF })).toEqual(nothing)
    // A reel can have had the name of another one too.
    await its.reel()
    await its.told({ of: NAME, no: [1] })
    await later.reel({ ...REEL, places: REEL.places.slice(0, 2) })
    expect(await later.told({ of: NAME })).toEqual([
      `Nothing was said of ${NAME}. Send the numbers of its places in "yes" and "no", those they cannot tell in "unsure", and their words in "said".`,
    ])
  })
})

// --- What they liked ---------------------------------------------------------------------------------------

describe('what they liked, as {} tells it', () => {
  const likedIn = (score: readonly string[]): readonly string[] => {
    const from = score.indexOf('What they liked, the newest first:')
    return from < 0 ? [] : score.slice(from + 1).filter((line) => line.startsWith('- '))
  }

  it('is a sound with what it was heard as, or their words on a piece, the newest first', async () => {
    const { made, trial, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await trial()
    await told({ of: OF, liked: ['the groove', 'the end'] })
    await told({
      of: 'trial-of-chords@1',
      liked: ['2', '4: soft and round', 'both of the glasses'],
    })
    expect(likedIn(await told({}))).toEqual([
      '- "Upright soft", as chords, in trial-of-chords@1: "soft and round"',
      '- "Slow glass", as chords, in trial-of-chords@1',
      '- trial-of-chords@1: "both of the glasses"',
      `- ${OF}: "the end"`,
      `- ${OF}: "the groove"`,
    ])
    // What they say again is there once, and is the newest.
    await told({ of: OF, liked: ['The groove'] })
    const [first, ...others] = likedIn(await told({}))
    expect([first, others.length]).toEqual([`- ${OF}: "The groove"`, 4])
  })

  it('is no more what they say is wrong later on, or do not like in another trial', async () => {
    const { made, trial, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await trial()
    await trial()
    await told({ of: OF, liked: ['the groove', 'the end'] })
    await told({ of: 'trial-of-chords@1', liked: ['2', '3'] })
    await told({ of: OF, wrong: ['The groove!'] })
    await told({ of: 'trial-of-chords@2', wrong: ['2'] })
    expect(likedIn(await told({}))).toEqual([
      ...['- "Bells, low", as chords, in trial-of-chords@1', `- ${OF}: "the end"`],
    ])
  })

  it('is a sound for what it was heard as, whatever they say of it as something else, or of another one', async () => {
    const { trial, told } = talk()
    await trial()
    await trial({ ...TRIAL, title: 'Trial of a bass', as: 'bass' })
    await told({ of: 'trial-of-chords@1', liked: ['2', '3', '4'], wrong: ['1'] })
    await told({ of: 'trial-of-a-bass@1', liked: ['3'], wrong: ['2'] })
    expect(likedIn(await told({}))).toEqual([
      '- "Bells, low", as bass, in trial-of-a-bass@1',
      '- "Upright soft", as chords, in trial-of-chords@1',
      '- "Bells, low", as chords, in trial-of-chords@1',
      '- "Slow glass", as chords, in trial-of-chords@1',
    ])
  })

  it('is one sound where a trial says which preset an instrument is as it comes, and where one does not', async () => {
    const { trial, told } = talk()
    const organ = { number: 1, id: 'organ' }
    await trial({ ...TRIAL, sounds: [{ ...organ, name: 'Reed Organ' }] })
    await trial({
      ...TRIAL,
      sounds: [{ ...organ, preset: 'Harmonium', name: 'Reed Organ: Harmonium' }],
    })
    await told({ of: 'trial-of-chords@1', liked: ['1'] })
    await told({ of: 'trial-of-chords@2', liked: ['1'] })
    expect(likedIn(await told({}))).toEqual([
      '- "Reed Organ: Harmonium", as chords, in trial-of-chords@2',
    ])
    await told({ of: 'trial-of-chords@1', wrong: ['1'] })
    expect(likedIn(await told({}))).toEqual([])
  })

  it('is a dozen at most with the others counted, and has a line before it for what was turned down', async () => {
    const { made, told, kept } = talk()
    await made(HARBOUR.title, HARBOUR)
    const all = Array.from({ length: 15 }, (_, n) => `thing ${n + 1}`)
    await told({ of: OF, liked: all.slice(0, 13) })
    expect(likedIn(await told({})).slice(-2)).toEqual([`- ${OF}: "thing 2"`, '- and 1 more'])
    await told({ of: OF, liked: all, wrong: ['late claps'] })
    const liked = likedIn(await told({}))
    expect(liked).toHaveLength(13)
    expect([liked[0], ...liked.slice(-2)]).toEqual([
      ...[`- ${OF}: "thing 15"`, `- ${OF}: "thing 4"`, '- and 3 more'],
    ])
    const turnedDown = ['They turned down 1 sound:', '- "Click 3"']
    const lines = scoreText(tallyOf(await kept()), turnedDown).split('\n')
    const at = lines.indexOf(turnedDown[0])
    expect(lines[at - 1]).toMatch(/^One is taken off by its very words/)
    expect(lines.slice(at, at + 3)).toEqual([...turnedDown, 'What they liked, the newest first:'])
  })

  it('gives way where there is much else to tell, and all of it is about a page', async () => {
    const { made, told, kept } = talk()
    const long = (n: number): string => `${n} ${'and then it goes on for a while '.repeat(4)}`
    const codes = [...Object.keys(PROBLEMS), ...Object.keys(REMARKS)]
    // Of all there are they hear a third, do not hear a third, and say nothing of the rest.
    const third = (n: number): string[] => codes.filter((_, k) => k % 3 === n % 3)
    const remarks = codes.map((code) => ({ code, said: `this is ${code}` })) as Remark[]
    for (let n = 1; n <= 12; n += 1) {
      const title = `A piece with quite a long name ${n}`
      const { name } = await made(title, report(title, { remarks }))
      const unseen = Object.keys(UNSEEN).map((code) => `${code}: ${long(n)}`)
      const [wrong, liked] = [
        [...third(n), ...unseen],
        [long(n), long(n + 20)],
      ]
      await told({ of: name, liked, wrong, fine: third(n + 1) })
    }
    const liked = likedIn(await told({}))
    // The lessons they left are told before this, and take the room first: what
    // they still call wrong is what the next piece is held to. What is left to ask
    // has its room as well, with the names of the versions to ask it of.
    expect([liked.length, liked.at(-1)]).toEqual([2, '- and 23 more'])
    // Of their words each has a line's worth, up to the end of a word.
    expect(liked[0]).toBe(
      '- a-piece-with-quite-a-long-name-12@1: "32 and then it goes on for a while and then it goes on for a while and..."',
    )
    // There are as many of them as a page has room for, and behind that how many more they are.
    const tally = tallyOf(await kept())
    const withMore = (n: number): string => scoreText(tally, ['x'.repeat(n)])
    const page = 4000 + '- and 12 more'.length
    const left = page - withMore(0).length
    expect([left, left + 1].map((n) => likedIn(withMore(n).split('\n')).length)).toEqual([13, 12])
    for (let n = left; n < left + 1000; n += 10) {
      expect(withMore(n).length).toBeLessThanOrEqual(page)
    }
    // The newest is told all the same where nothing is left of that room.
    expect(likedIn(withMore(4000).split('\n'))).toEqual([liked[0], '- and 23 more'])
  })

  it('leaves all of it about a page, however much was said and with the longest names there are', () => {
    const codes = [...Object.keys(REMARKS), ...Object.keys(PROBLEMS)]
    const of = `${'x'.repeat(48)}@13`
    const words = 'and then it goes on for a while '.repeat(4)
    const many = <T>(its: T): T[] => Array.from({ length: 30 }, () => its)
    const inTen = (all: readonly string[]) => new Map(all.map((code) => [code, 10] as const))
    const choice = (n: number): Liked => ({ of, sound: `${n} ${words}`, as: 'chords', words })
    const half = { heard: 14, not: 14 }
    for (let answered = 0; answered <= codes.length; answered += 1) {
      // Those that were seldom heard have the longest lines, and all of them are named again for what is open.
      const text = scoreText({
        ...{ versions: 130, works: 110, trials: 110, undecided: 10 },
        codes: new Map(
          codes.map((code, n) => {
            const seldom = n < answered
            return [code, { heard: seldom ? 10 : 0, not: seldom ? 90 : 0, open: 10 }]
          }),
        ),
        open: [],
        // Each of them is named with one of three versions.
        left: codes.map((code, n) => ({
          ...{ code, of: `${String(n % 3).repeat(48)}@13`, isInPlace: n % 2 === 0, count: 10 },
          questions: [
            {
              name: `${code}: ${'x'.repeat(24)} in ${'x'.repeat(24)}`,
              question: `Do you miss a change in ${`the ${'x'.repeat(24)}, `.repeat(3)}?`,
            },
          ],
        })),
        ...{ missed: inTen(codes), unseen: inTen(Object.keys(UNSEEN)) },
        complaints: many({ work: of, words }),
        ...{ liked: many(choice(0)), disliked: many(0).map((_, n) => choice(n)) },
        blind: { spoilt: half, clean: half, found: half },
        waiting: many({ of, digest: '', answers: new Map(), open: [1, 2, 3, 4, 5, 6] }),
      })
      expect(text.length).toBeLessThan(4100)
    }
  })
})

// --- What they spoke of --------------------------------------------------------------------------------------

describe('how much they spoke of, as {} tells it', () => {
  it('is counted by versions, which are not taken for so many works', async () => {
    const { made, told, host } = talk()
    for (let version = 1; version <= 5; version += 1) {
      await made(HARBOUR.title, HARBOUR)
      const list = version < 3 ? 'wrong' : 'fine'
      await told({ of: `harbour-at-six@${version}`, [list]: ['narrow'] })
    }
    expect((await told({})).slice(0, 3)).toEqual([
      'They spoke of 5 versions of 1 work.',
      'What the reports said was right 2 of 5 times. Each code counts once for each version:',
      '- narrow: heard 2 times, not heard 3 times',
    ])
    await made('Rain', report('Rain'))
    await told({ of: 'rain@1', said: 'nice' })
    expect((await told({}))[0]).toBe('They spoke of 6 versions of 2 works.')
    // A program is told the same.
    const { data } = await callTool(keepVerdict, {}, host)
    expect(data).toMatchObject({ versions: 6, works: 2 })
  })

  it('has no choice in it where they chose nothing', async () => {
    const { trial, told } = talk()
    await trial()
    await told({ of: 'trial-of-chords@1', said: 'none of them' })
    await told({ of: 'trial-of-chords@1', wrong: ['all of them are too bright'] })
    const notLiked = [
      'What they did not like in trials, the newest first:',
      '- trial-of-chords@1: "all of them are too bright"',
    ]
    expect(await told({})).toEqual(['In 1 trial they chose nothing yet.', ...notLiked])
    await trial()
    await told({ of: 'trial-of-chords@2', wrong: ['2'] })
    expect(await told({})).toEqual([
      'They chose in 1 trial. In 1 trial they chose nothing yet.',
      notLiked[0],
      '- "Slow glass", as chords, in trial-of-chords@2',
      notLiked[1],
    ])
    await told({ of: 'trial-of-chords@1', liked: [3] })
    expect((await told({}))[0]).toBe('They chose in 2 trials.')
  })

  it('takes two trials for two, also where one was thrown away and the other has its name', async () => {
    const its = talk()
    await its.trial()
    await its.told({ of: 'trial-of-chords@1', liked: ['2'] })
    const later = talk({ ...its.host, works: memoryWorks() })
    await later.trial({ ...TRIAL, tempo: 140 })
    await later.told({ of: 'trial-of-chords@1', liked: ['3'] })
    expect((await later.told({}))[0]).toBe('They chose in 2 trials.')
  })

  it('has a line for each of eight codes, and one for all the others', () => {
    const codes = [...Object.keys(REMARKS), ...Object.keys(PROBLEMS)]
    const linesOf = (count: number): string[] => {
      const answers = codes
        .slice(0, count)
        .map((code, n) => [code, { heard: 1, not: 20 - n, open: 0 }] as const)
      const text = scoreText({ ...tallyOf([]), codes: new Map(answers) })
      return text.split('\n').filter((line) => line.startsWith('- '))
    }
    expect(linesOf(8).map((line) => /^- (\w+): heard/.exec(line)?.[1])).toEqual(codes.slice(0, 8))
    expect(linesOf(9)).toEqual([
      ...linesOf(8),
      `- and how often the others were heard: ${codes[8]} 1 of 13`,
    ])
    expect(linesOf(10)[8]).toBe(
      `- and how often the others were heard: ${codes[8]} 1 of 13 and ${codes[9]} 1 of 12`,
    )
    expect(linesOf(20)[8]).toMatch(/: (\w+ 1 of \d+, ){7}\w+ 1 of \d+ and 4 more$/)
  })

  it('names eight of the codes that a report missed, those in most versions first', () => {
    const codes = [...Object.keys(REMARKS), ...Object.keys(PROBLEMS)].slice(0, 10)
    const missed = new Map(codes.map((code, n) => [code, n + 1] as const))
    const [first, ...others] = [...codes].reverse().slice(0, 8)
    const named = [`${first} in 10 versions`, ...others.map((code, n) => `${code} in ${9 - n}`)]
    expect(scoreText({ ...tallyOf([]), missed })).toBe(
      `They heard what the report did not say: ${named.join(', ')} and 2 more.`,
    )
  })

  it('names eight of what has no answer yet, or as many as have room, those in most versions first', () => {
    const codes = [...Object.keys(REMARKS), ...Object.keys(PROBLEMS)].slice(0, 10)
    const asksIn = (of: string): string =>
      scoreText({
        ...tallyOf([]),
        left: codes.map((code, n) => ({ code, of, isInPlace: true, count: n + 1 })),
      })
    const named = [...codes].reverse().map((code, n) => `${code} (${10 - n})`)
    const [first, ...others] = [`${codes[9]} (10 versions)`, ...named.slice(1)]
    const ending = ': make_reel cuts out the seconds to ask about.'
    expect(asksIn('rain@1')).toBe(
      `No answer yet to ${[first, ...others.slice(0, 6)].join(', ')} and ${others[6]} in rain@1 and to 2 more${ending}`,
    )
    const longest = `${'x'.repeat(48)}@13`
    expect(asksIn(longest)).toBe(
      `No answer yet to ${[first, ...others.slice(0, 5)].join(', ')} and ${others[5]} in ${longest} and to 3 more${ending}`,
    )
  })

  it('asks for what is heard in one place with a reel, and for the rest of all of the piece', async () => {
    const { made, told } = talk()
    const remarks: Remark[] = [
      { code: 'limited', said: 'its peaks are held down', at: [{ seconds: 3 }] },
      { code: 'dry', said: 'nothing in it stands in a room' },
    ]
    await made('Rain', report('Rain', { remarks }))
    await told({ of: 'rain@1', said: 'nice' })
    expect((await told({})).slice(-3)).toEqual([
      'No answer yet to limited in rain@1: make_reel cuts out the seconds to ask about.',
      'No answer yet to dry in rain@1, which no place shows by itself. Ask about the whole of it: a yes goes to "wrong" and a no to "fine", by the name in front of the question.',
      'dry: Does all of it sound dry to you, as if there were no room around it?',
    ])
  })

  it('says what to ask of the whole for three of those, those in most versions first', () => {
    const left = [1, 5, 3, 4].map((count) => ({
      ...{ code: `code_${count}`, of: 'rain@1', isInPlace: false, count },
      questions:
        count === 5
          ? ['pad', 'bass'].map((who) => ({ name: `code_5: ${who}`, question: `Is ${who} so?` }))
          : [{ name: `code_${count}`, question: `Is it ${count}?` }],
    }))
    const asked = (its: readonly LeftToAsk[]) =>
      scoreText({ ...tallyOf([]), left: its })
        .split('\n')
        .slice(1)
    expect(asked(left)).toEqual([
      ...['code_5: pad: Is pad so?', 'code_5: bass: Is bass so?', 'code_4: Is it 4?'],
    ])
    expect(asked(left.slice(0, 1))).toEqual(['code_1: Is it 1?'])
    // A code of a later version of live-mix has none.
    expect(asked(left.slice(0, 1).map((each) => ({ ...each, questions: [] })))).toEqual([])
  })

  it('has fewer of those questions where a page has no room for them, once it has no more than the newest of what they liked', () => {
    const liked = [3, 2, 1].map((n) => ({ of: `rain@${n}`, words: `thing ${n}` }))
    const left = [4, 3, 2].map((count) => ({
      ...{ code: `code_${count}`, of: 'rain@1', isInPlace: false, count },
      questions: [{ name: `code_${count}`, question: 'Does all of it sound so to you?' }],
    }))
    const all = Array.from({ length: 200 }, (_, n) => {
      const text = scoreText({ ...tallyOf([]), liked, left }, ['x'.repeat(3500 + n * 2)])
      const [likes, asks] = [/^- rain@/gm, /^code_\d: /gm].map(
        (its) => text.match(its)?.length ?? 0,
      )
      if (asks > 0) expect(text.length).toBeLessThanOrEqual(4000 + '- and 2 more'.length)
      expect(text).toContain('- rain@3: "thing 3"')
      return { likes, asks }
    })
    expect([...new Set(all.map(({ asks }) => asks))]).toEqual([3, 2, 1, 0])
    expect(all.find(({ likes }) => likes === 1)?.asks).toBe(3)
  })

  it('asks for nothing of a version that was thrown away, and counts what they said of it', async () => {
    const rain = report('Rain', { remarks: [NARROW] })
    const hail = { ...rain, title: 'Hail' }
    const snow = report('Snow', { problems: [hidden('bass', 12)] })
    const { made, told, host } = talk()
    for (const its of [rain, hail, snow, snow]) await made(its.title, its)
    await told({ of: 'rain@1', wrong: ['narrow'] })
    for (const of of ['hail@1', 'snow@1', 'snow@2']) await told({ of, said: 'nice' })
    /** The first three lines, the last ones that ask for something, and what a program is told. */
    const heardFrom = async ({ call }: ReturnType<typeof talk>) => {
      const { text, data } = await call({})
      const lines = text.split('\n')
      const asks = lines.filter((line) => line.startsWith('No answer yet'))
      return { counts: lines.slice(0, 3), data, asks }
    }
    const asksFor = (what: string, how = ': make_reel cuts out the seconds to ask about.') =>
      expect.stringContaining(`No answer yet to ${what}${how}`) as string
    const all = await heardFrom(talk(host))
    expect(all.asks).toEqual([asksFor('hidden_part (2 versions) in snow@2')])
    expect(all.counts[2]).toBe('- narrow: heard 1 time, no answer 1 time')
    const cases: readonly (readonly [there: readonly Report[], asks: readonly string[]])[] = [
      [[rain, hail, snow], [asksFor('hidden_part in snow@1')]],
      // What was never answered at all is of nothing that is left.
      [[rain, hail], [asksFor('narrow in hail@1', ', which no place shows by itself.')]],
      [[rain], []],
      [[], []],
    ]
    for (const [there, asks] of cases) {
      const later = talk({ ...host, works: memoryWorks() })
      for (const its of there) await later.made(its.title, its)
      expect(await heardFrom(later)).toEqual({ ...all, asks })
    }
    // Where nobody can say what is there, nothing is taken for thrown away.
    const cannotRead = { ...host.works, all: () => Promise.reject(new Error('it is no folder')) }
    expect(await heardFrom(talk({ ...host, works: cannotRead }))).toEqual(all)
  })
})

// --- What an answer has in it --------------------------------------------------------------------------------

/** What a game did in a rehearsal in which nothing was asked of it. */
const GAME: GameReport = {
  ...{ music: [], layers: [], neverIn: [], passages: [], sounds: [], lines: [] },
  ...{ missing: [], silent: [], unasked: [] },
  groups: { music: null, ambience: null, effects: null, voice: null, rooms: null },
}

describe('the answer to what they said', () => {
  it('has three of their complaints in it, and how many more there are', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    const text = await told({ of: OF, wrong: ['one', 'two', 'three', 'four', 'five'] })
    expect(text[1]).toMatch(/^"one", "two", "three" and 2 more have no code, so they stand under /)
  })

  it('names what the report on a sound can say, where they spoke of one that is no piece', async () => {
    const { made, told } = talk()
    const its: Report = report('Owl', {
      ...{ piece: undefined, remarks: [{ code: 'silence_before', said: 'it begins late' }] },
    })
    await made('Owl', its, { kind: 'sound' })
    const [, first, ...lines] = await told({ of: 'owl@1', wrong: ['harsh'] })
    expect(first).toMatch(/^"harsh" has no code/)
    expect(lines.slice(0, 3)).toEqual([
      '- what the report said: silence_before',
      '- what it did not say: silent, clipped, cut_ending, one_sided, gone_in_mono, lopsided, dark, narrow, silence_inside, sudden_end and over_full_scale',
      '- what a report looks at in part or not at all: material',
    ])
    // What they send in front of it is taken all the same.
    expect(await told({ of: 'owl@1', wrong: ['dry: harsh'] })).toContain(
      'They heard dry, which the report did not say: it missed that.',
    )
  })

  it('names what the report on a rehearsal can say, where they spoke of one', async () => {
    const { made, told } = talk()
    const said = 'while "hello" is spoken the rest is only 4 dB under it'
    await made(
      'Quay',
      report('Quay', {
        ...{ piece: undefined, game: GAME, problems: [{ code: 'covered_line', said }] },
      }),
      { kind: 'rehearsal' },
    )
    const [, first, ...lines] = await told({ of: 'quay@1', wrong: ['harsh'] })
    expect(first).toMatch(/^"harsh" has no code/)
    expect(lines).toEqual([
      '- what the report said: covered_line',
      '- what it did not say: silent, clipped, missing, never_heard, held_down, cut_music, gap_in_music, lopsided, dark, narrow, silence_before, silence_inside, over_full_scale and as_made',
      '- what a report looks at in part or not at all: one_speaker and material',
      'A change that answers what is wrong goes to rehearse_game_audio: {"from": "quay@1", "change": {…}}',
    ])
  })

  it('says of a later sound or rehearsal that was fine that no next one is held to it', async () => {
    for (const [kind, more] of [
      ['sound', {}],
      ['rehearsal', { game: GAME }],
    ] as const) {
      const { made, told } = talk()
      const its: Report = report('Quay', { piece: undefined, ...more })
      for (let n = 0; n < 2; n += 1) await made('Quay', its, { kind })
      await told({ of: 'quay@2', fine: ['narrow'] })
      nextDay()
      // Whoever makes one of these from an older one is told nothing of what they said.
      expect(await told({ of: 'quay@1', wrong: ['narrow'] })).toContain(
        'They called narrow fine in quay@2, which was made later. So the next version is not held to it.',
      )
    }
  })

  it('takes a word for the code of a game where it is said of a rehearsal, and of nothing else', async () => {
    const { made, told, labels } = talk()
    await made(HARBOUR.title, HARBOUR)
    await made('Owl', report('Owl', { piece: undefined }), { kind: 'sound' })
    await made('Quay', report('Quay', { piece: undefined, game: GAME }), { kind: 'rehearsal' })
    const wrong = 'missing: the second half'
    for (const of of [OF, 'owl@1']) {
      await told({ of, wrong: [wrong] })
      expect(await labels()).toEqual([`+"${wrong}"`])
    }
    await told({ of: 'quay@1', wrong: [wrong] })
    expect(await labels()).toEqual(['+missing'])
  })

  it('names what the report on a piece can say, where they spoke of a reel of it', async () => {
    const { made, reel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    const text = await told({ of: NAME, yes: [1], wrong: ['harsh'] })
    expect(text.find((line) => line.startsWith('- what it did not say: '))).toContain('wrong_notes')
  })

  it('finds a sound of a trial by its whole name, also where that has a sign and words in it', async () => {
    const { trial, told } = talk()
    const [first, ...others] = TRIAL.sounds
    await trial({
      ...TRIAL,
      sounds: [
        { ...first, name: 'Keys' },
        { ...others[0], name: 'Keys: soft' },
        ...others.slice(1),
      ],
    })
    const of = 'trial-of-chords@1'
    expect((await told({ of, liked: ['Keys: soft'] }))[1]).toMatch(
      /^They liked 2, "Keys: soft", as /,
    )
    // Behind any other name they are words on it.
    expect((await told({ of, liked: ['Keys: round'] }))[1]).toMatch(/^They liked 1, "Keys", as /)
  })
})
