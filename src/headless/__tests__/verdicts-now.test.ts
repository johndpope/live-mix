// "It is fine now" is a word on what they hear now. So the call that is offered
// for it names the newest version that is here: said of the one they called wrong
// it would be an answer to the report on that, and turn a yes round into a no.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { heardIn, knownIn, type Lesson } from '../listening/lessons'
import { digestIn } from '../listening/verdicts'
import { listed } from '../names'
import { quoted } from '../say'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { callTool } from '../tools/tool'
import { inSeries, readWorkName, wholeOf } from '../tools/works'
import {
  asideOf,
  drawsOf,
  lessonsIn,
  NUMBERED,
  OF_FEW,
  randomTalk,
  rightIn,
  saidIn,
} from './talks-support'
import { hostOf, markedWorks } from './tools-support'
import { HARBOUR, hidden, NAME, PIECE, REEL, report, studio } from './verdicts-support'
import { soundOf } from './works-cases'

vi.setConfig({ testTimeout: 120_000 })
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const DAY = 24 * 60 * 60 * 1000

/** Harbour at six as it is kept, but for its document. */
const HARBOUR_WORK = { kind: 'piece', title: HARBOUR.title, report: HARBOUR } as const

/** A call as a line of an answer has it, or undefined where it has none. */
const offeredIn = (line: string): JsonObject | undefined => {
  const [, call] = /keep_verdict (\{.*?\})(?:[.,\s]|$)/.exec(line) ?? []
  return call === undefined ? undefined : (JSON.parse(call) as JsonObject)
}

/** The lines on the lessons that {} tells. */
async function linesIn(host: ToolHost): Promise<string[]> {
  const { text } = await callTool(keepVerdict, {}, host)
  const lines = text.split('\n')
  const from = lines.findIndex((line) => /^\d+ lessons? from what they said/.test(line))
  return from < 0 ? [] : lines.slice(from + 1).filter((line) => offeredIn(line) !== undefined)
}

/** The version here that was made last of what something was said of last. Titles that differ by a number are of one piece. */
async function newestOf(lesson: Lesson, { works }: ToolHost): Promise<string | undefined> {
  const { series } = inSeries(lesson.versions.at(-1) ?? '')
  const { kind = 'piece' } = lesson
  const its = (await works.all()).find(
    (each) => each.kind === kind && inSeries(each.name).series === series,
  )
  return its && `${its.name}@${its.versions.at(-1)}`
}

/** Each matter that some lessons are about, with each piece that it stands of. */
const mattersIn = (lessons: readonly Lesson[]): string[] =>
  lessons
    .flatMap((its) => knownIn(its).map((work) => JSON.stringify([its.matter, work])))
    .filter((each, n, all) => all.indexOf(each) === n)
    .sort()

describe('the call that is offered for what they say is fine now', () => {
  it('takes off that lesson of that piece and no other one in any talk, and answers no report on anybody else', async () => {
    let sent = 0
    for (let talk = 1; talk <= 90; talk += 1) {
      // Of one piece they say much of the same few parts.
      const [pieces, words] =
        talk > 60 ? [[HARBOUR.title], OF_FEW] : [talk > 30 ? NUMBERED : undefined]
      const { host } = await randomTalk(talk, 9, pieces, words)
      const lessons = await lessonsIn(host)
      const right = await rightIn(host)
      for (const [n, line] of (await linesIn(host)).entries()) {
        const call = offeredIn(line) ?? {}
        const lesson = lessons[n]
        const newest = await newestOf(lesson, host)
        const aside = await asideOf(host)
        vi.setSystemTime(Date.now() + DAY)
        const { text, failed } = await callTool(keepVerdict, call, aside)
        const { series } = inSeries(newest ?? '')
        const isThat = (work: string): boolean =>
          work === series || work.includes(JSON.stringify(series))
        const isIt = (each: string): boolean => {
          const [matter, work] = JSON.parse(each) as [string, string]
          return matter === lesson.matter && isThat(work)
        }
        // Said of whom they named alone it leaves what they said there of nobody. What holds of that piece
        // alone is a lesson of its own.
        const leavesSome =
          heardIn(lesson).some(({ hasMore }) => hasMore) &&
          JSON.stringify(call.fine) !== JSON.stringify([lesson.code])
        const isTwo = lessons.some(
          (its) => its !== lesson && its.matter === lesson.matter && knownIn(its).some(isThat),
        )
        const left = mattersIn(await lessonsIn(aside)).filter(
          (each) => !((leavesSome || isTwo) && isIt(each)),
        )
        const labels = (await saidIn(aside)).at(-1)?.labels ?? []
        const [, also = ''] = /a no to its report on (.*) as well\.$/.exec(line) ?? []
        const { scope } = lesson
        const named = scope.of === 'sections' ? scope.sections : lesson.parts
        const came = {
          ...{ talk, line, failed, of: readWorkName(`${call.of as string}`) },
          left,
          right: await rightIn(aside),
          // Whom the report says it of that nobody named, and of whom nothing was told either.
          others: labels.flatMap(({ told, about = '' }) =>
            told && !named.includes(about) && !also.includes(JSON.stringify(about)) ? [about] : [],
          ),
        }
        // Where they called it wrong in the newest one, that is the one that is fine by now.
        const isOfThat = lesson.versions.map(wholeOf).includes(newest ?? '')
        const { variation } = came.of
        expect(came, text).toEqual({
          ...{ talk, line, failed: undefined, others: came.others.filter((its) => its === '') },
          of: { ...readWorkName(newest ?? ''), ...(variation !== undefined && { variation }) },
          left: mattersIn(lessons).filter((each) => !isIt(each)),
          right: isOfThat ? came.right : right,
        })
        sent += 1
      }
    }
    expect(sent).toBeGreaterThan(100)
  })

  const FIRST = 'harbour-at-six@1'
  const BASS = 'hidden_part: bass'
  const NO_BASS = { ...PIECE, parts: PIECE.parts.filter(({ name }) => name !== 'bass') }
  const WITH_VERSE = {
    ...PIECE,
    sections: [...PIECE.sections, { ...PIECE.sections[0], name: 'verse' }],
  }
  const call = (of: string, fine: string): string =>
    `If they say it is fine now: keep_verdict ${JSON.stringify({ of, fine: [fine] })}.`

  /** Harbour at six in so many versions, each with what the report says of the first. */
  async function harbour(versions = 3, says = HARBOUR) {
    const its = studio()
    for (let version = 1; version <= versions; version += 1) await its.made(HARBOUR.title, says)
    return its
  }

  it('is of the newest version, also of one that nobody spoke of, beside the one they heard', async () => {
    const { host, hears, made } = await harbour(1)
    await hears({ of: FIRST, wrong: [BASS] })
    expect(await linesIn(host)).toEqual([`"${BASS}" of bass, said once. ${call(FIRST, BASS)}`])
    for (const version of [2, 3]) {
      await made(HARBOUR.title, HARBOUR)
      expect(await linesIn(host)).toEqual([
        `"${BASS}" of bass, said once of ${FIRST}. ${call(`harbour-at-six@${version}`, BASS)}`,
      ])
    }
    await hears({ of: 'harbour-at-six@2', wrong: ['hidden_part: strings'] })
    expect(await linesIn(host)).toEqual([
      `hidden_part of bass and strings, said of 2 versions, last of harbour-at-six@2 as "hidden_part: strings". ${call('harbour-at-six@3', 'hidden_part: bass and strings')}`,
    ])
  })

  it('is of the newest version of the piece for a yes to a reel of an older one', async () => {
    const { host, hears, reel } = await harbour()
    await reel()
    await hears({ of: NAME, yes: [1] })
    expect(await linesIn(host)).toEqual([
      `hidden_part of bass, said once of ${FIRST} in a reel, at 0:12 (bridge, bar 5). ${call('harbour-at-six@3', BASS)}`,
    ])
  })

  it('is of the title that it was last said of, and of its very variation where that is still made', async () => {
    const { host, hears, made } = await harbour(2)
    for (let version = 1; version < 3; version += 1) await made('Low tide')
    for (const of of ['low-tide@1', FIRST]) await hears({ of, wrong: ['it drags'] })
    expect(await linesIn(host)).toEqual([
      `"it drags" anywhere in a piece, said of 2 pieces, last of ${FIRST}. ${call('harbour-at-six@2', 'it drags')}`,
    ])
    const steps = report('Steps', { piece: undefined })
    const sound = (many: number) =>
      made('Steps', steps, {
        kind: 'sound',
        audio: Array.from({ length: many }, (_, n) => soundOf(n)),
      })
    await sound(3)
    await hears({ of: 'steps@1-3', wrong: ['it rings'] })
    await sound(3)
    expect((await linesIn(host))[1]).toBe(
      `"it rings" of steps, said once of steps@1-3. ${call('steps@2-3', 'it rings')}`,
    )
    // With two of them there is no third one any more.
    await sound(2)
    expect((await linesIn(host))[1]).toContain(call('steps@3', 'it rings'))
    // What was said of two of them is taken off of neither alone.
    await hears({ of: 'steps@2-1', wrong: ['it rings'] })
    await sound(3)
    expect((await linesIn(host))[1]).toContain(call('steps@4', 'it rings'))
  })

  /** Harbour at six once more, with a report that says nothing but this. */
  const saying = (...problems: readonly ReturnType<typeof hidden>[]) =>
    report(HARBOUR.title, { problems })
  const STRINGS = 'hidden_part: strings'

  it('names whom it is of, so that it is no answer to what the report says of somebody else', async () => {
    const { host, hears, made, labels } = await harbour(1)
    await hears({ of: FIRST, wrong: ['hidden_part'] })
    await made(HARBOUR.title, saying(hidden('strings', 30)))
    // The first report had said it of two, and this is of both.
    const [both] = await linesIn(host)
    expect(both).toContain(call('harbour-at-six@2', 'hidden_part: bass and strings'))
    await hears({ of: FIRST, wrong: [BASS] })
    await hears({ of: FIRST, fine: [STRINGS] })
    const right = await rightIn(host)
    const [line] = await linesIn(host)
    expect(line).toContain(call('harbour-at-six@2', BASS))
    expect(await hears(offeredIn(line) ?? {})).toEqual([
      'Kept for harbour-at-six@2.',
      `That takes off the lesson from what they said of ${FIRST}: hidden_part of "bass".`,
    ])
    expect(await labels()).toEqual(['-hidden_part bass'])
    expect([await linesIn(host), await rightIn(host)]).toEqual([[], right])
  })

  it('takes a code alone with it that they said another time of those it names, and no words of their own', async () => {
    const { host, hears, made } = await harbour(1)
    await hears({ of: FIRST, wrong: [BASS] })
    await made(HARBOUR.title, saying())
    await hears({ of: 'harbour-at-six@2', wrong: ['hidden_part'] })
    await made(HARBOUR.title, saying(hidden('strings', 30)))
    const [line] = await linesIn(host)
    expect(line).toBe(
      `hidden_part of bass, said of 2 versions, last of harbour-at-six@2. ${call('harbour-at-six@3', BASS)}`,
    )
    await hears(offeredIn(line) ?? {})
    expect(await linesIn(host)).toEqual([])
    // Said again since then it is of nobody whom they named.
    await hears({ of: 'harbour-at-six@2', wrong: ['hidden_part'] })
    expect(await linesIn(host)).toEqual([])
    await made(HARBOUR.title, saying())
    await hears({ of: 'harbour-at-six@4', wrong: ['hidden_part'] })
    await hears({ of: 'harbour-at-six@4', fine: [BASS] })
    expect(await linesIn(host)).toEqual([
      `"hidden_part" of harbour-at-six, said once. ${call('harbour-at-six@4', 'hidden_part')}`,
    ])
    // Words that name somebody nobody knows are not of the bass for sure.
    await hears({ of: 'harbour-at-six@4', wrong: [BASS] })
    await hears({ of: 'harbour-at-six@4', wrong: ['hidden_part: the pluck'] })
    await hears({ of: 'harbour-at-six@4', fine: [BASS] })
    expect((await linesIn(host)).join()).toContain('"hidden_part: the pluck" of harbour-at-six')
  })

  it('is the code alone where some of their words for it name nobody, as long as that answers no report on anybody else', async () => {
    const { host, hears, made } = await harbour(1)
    const words = "hidden_part: you can't hear it"
    await hears({ of: FIRST, wrong: [BASS] })
    await made(HARBOUR.title, saying())
    await hears({ of: 'harbour-at-six@2', wrong: [words] })
    const lineOf = (last: string, its: string): string =>
      `hidden_part of bass, said of 2 versions, last ${last}as "${words}". ${its}`
    const [all] = await linesIn(host)
    expect(all).toBe(lineOf('', call('harbour-at-six@2', 'hidden_part')))
    const aside = await asideOf(host)
    await callTool(keepVerdict, offeredIn(all) ?? {}, aside)
    expect(await linesIn(aside)).toEqual([])
    // Else it is of the bass alone, and what is left is told by itself from then on.
    await made(HARBOUR.title, saying(hidden('strings', 30)))
    const [some] = await linesIn(host)
    expect(some).toBe(lineOf('of harbour-at-six@2 ', call('harbour-at-six@3', BASS)))
    await hears(offeredIn(some) ?? {})
    const [left, ...more] = await linesIn(host)
    expect(left).toContain(`"${words}" of harbour-at-six, said once of harbour-at-six@2`)
    expect(left).toContain(call('harbour-at-six@3', "you can't hear it"))
    expect(more).toEqual([])
  })

  it('has their words where all of it was said in those, though they name nobody any more', async () => {
    const { host, hears, made } = await harbour(1)
    const words = 'hidden_part: the bass drowns'
    await hears({ of: FIRST, wrong: [words] })
    const parts = PIECE.parts.map((its) => (its.name === 'bass' ? { ...its, name: 'low' } : its))
    await made(HARBOUR.title, { ...saying(), piece: { ...PIECE, parts } })
    await hears({ of: 'harbour-at-six@2', wrong: [words] })
    const [line] = await linesIn(host)
    expect(line).toContain(call('harbour-at-six@2', words))
    await hears(offeredIn(line) ?? {})
    expect(await linesIn(host)).toEqual([])
  })

  it('says whom else it answers where they named nobody', async () => {
    const { host, hears, made } = await harbour(1, saying())
    await hears({ of: FIRST, wrong: ['hidden_part'] })
    const line = `"hidden_part" of harbour-at-six, said once of ${FIRST}.`
    await made(HARBOUR.title, saying())
    expect(await linesIn(host)).toEqual([`${line} ${call('harbour-at-six@2', 'hidden_part')}`])
    await made(HARBOUR.title, saying(hidden('strings', 30), hidden('bass', 12)))
    const third = call('harbour-at-six@3', 'hidden_part').slice(0, -1)
    const also = ', which is a no to its report on "strings" and "bass" as well'
    expect(await linesIn(host)).toEqual([`${line} ${third}${also}.`])
    // An answer that names what can be meant says so too.
    expect((await hears({ of: FIRST, fine: ['it is all there'] })).at(-1)).toBe(
      `If this is what they mean, send it: {"of":"harbour-at-six@3","fine":["hidden_part"]}${also}.`,
    )
  })

  it('names of two pieces whom they named in the one that it is of', async () => {
    const { host, hears, made } = await harbour(1)
    await made('Low tide', report('Low tide', { problems: [hidden('strings', 30)] }))
    await hears({ of: 'low-tide@1', wrong: ['hidden_part'] })
    vi.setSystemTime(Date.now() + DAY)
    await hears({ of: FIRST, wrong: [BASS] })
    await made(HARBOUR.title, HARBOUR)
    const [line] = await linesIn(host)
    expect(line).toContain('hidden_part of strings and bass, said of 2 pieces')
    expect(line).toContain(call('harbour-at-six@2', BASS))
    vi.setSystemTime(Date.now() + DAY)
    await hears(offeredIn(line) ?? {})
    expect(await linesIn(host)).toEqual([
      `"hidden_part" of strings, said once. ${call('low-tide@1', STRINGS)}`,
    ])
  })

  it('names the sections where they named no part', async () => {
    const [bridge] = PIECE.sections
    const sections = [bridge, { ...bridge, name: 'last verse' }]
    const { host, hears } = await harbour(2, { ...saying(), piece: { ...PIECE, sections } })
    await hears({ of: FIRST, wrong: ['narrow: in the bridge'] })
    await hears({ of: 'harbour-at-six@2', wrong: ['narrow: the last verse'] })
    const [line] = await linesIn(host)
    expect(line).toContain(call('harbour-at-six@2', 'narrow: bridge and last verse'))
    await hears(offeredIn(line) ?? {})
    expect(await linesIn(host)).toEqual([])
  })

  it('has their words without the code where the newest report would turn them down', async () => {
    const { host, hears, made, told, labels } = await harbour(1, report(HARBOUR.title))
    const words = "hidden_part: you can't hear it"
    await hears({ of: FIRST, wrong: [words] })
    await made(HARBOUR.title, HARBOUR)
    const [line] = await linesIn(host)
    expect(line).toContain(call('harbour-at-six@2', "you can't hear it"))
    await expect(told({ of: 'harbour-at-six@2', fine: [words] })).rejects.toThrow('names no part')
    await hears(offeredIn(line) ?? {})
    expect(await linesIn(host)).toEqual([])
    expect(await labels()).toEqual([`-"you can't hear it"`])
  })

  it('has the code alone where no more than a name stands behind it that nobody has by now', async () => {
    const parts = PIECE.parts.map((its) => (its.name === 'bass' ? { ...its, name: 'low' } : its))
    const alone = call('harbour-at-six@2', 'hidden_part').slice(0, -1)
    for (const name of ['bass', 'the bass']) {
      const { host, hears, made } = await harbour(1)
      await hears({ of: FIRST, wrong: [`hidden_part: ${name}`, `timing: ${name}`] })
      await made(HARBOUR.title, { ...saying(hidden('low', 12)), piece: { ...PIECE, parts } })
      const line = (await linesIn(host)).find((its) => its.startsWith('"hidden_part'))
      expect(line).toContain(`${alone}, which is a no to its report on "low" as well.`)
      // What they said of that one under another code is none of it.
      await hears(offeredIn(line ?? '') ?? {})
      expect((await lessonsIn(host)).map(({ words }) => words)).toEqual([`timing: ${name}`])
    }
  })

  it('is the code alone where one of several whom it is of is not in it any more', async () => {
    for (const [first, wrong, piece, code] of [
      [HARBOUR, ['hidden_part'], NO_BASS, 'hidden_part'],
      [
        { ...saying(), piece: WITH_VERSE },
        ['narrow: in the bridge', 'narrow: the verse'],
        PIECE,
        'narrow',
      ],
    ] as const) {
      const { host, hears, made } = await harbour(1, first)
      for (const words of wrong) await hears({ of: FIRST, wrong: [words] })
      await made(HARBOUR.title, { ...saying(), piece })
      const [line, ...others] = await linesIn(host)
      expect(line).toContain(call('harbour-at-six@2', code))
      expect(others).toEqual([])
      await hears(offeredIn(line) ?? {})
      expect(await linesIn(host)).toEqual([])
    }
  })

  it('leaves what they said of others under that code, though nobody has its name by now', async () => {
    for (const [first, wrong, piece] of [
      [HARBOUR, ['hidden_part: the bass', STRINGS], NO_BASS],
      [{ ...saying(), piece: WITH_VERSE }, ['narrow: the verse', 'narrow: the bridge'], PIECE],
    ] as const) {
      const { host, hears, made } = await harbour(1, first)
      await hears({ of: FIRST, wrong: [...wrong] })
      await made(HARBOUR.title, { ...saying(), piece })
      const lines = await hears({ of: FIRST, fine: ['it is all there'] })
      const calls = wrong.map((words) => JSON.stringify({ of: 'harbour-at-six@2', fine: [words] }))
      for (const [n, its] of calls.entries()) {
        expect(lines).toContain(`- ${its}`)
        const aside = await asideOf(host)
        vi.setSystemTime(Date.now() + DAY)
        await callTool(keepVerdict, JSON.parse(its) as JsonObject, aside)
        expect((await lessonsIn(aside)).map(({ words }) => words)).toEqual([wrong[1 - n]])
      }
    }
    // A code alone has no words of theirs in it, also where it had been the bass alone that it was of.
    const { host, hears, made } = await harbour(1, saying(hidden('bass', 12)))
    await hears({ of: FIRST, wrong: ['hidden_part'] })
    await made(HARBOUR.title, saying(hidden('strings', 30)))
    await hears({ of: 'harbour-at-six@2', wrong: [STRINGS] })
    await made(HARBOUR.title, { ...saying(), piece: NO_BASS })
    await hears({ of: 'harbour-at-six@3', fine: ['hidden_part'] })
    expect(await linesIn(host)).toEqual([])
  })

  it('takes off what they said of that one again in a version that has nobody of that name, and no more', async () => {
    const { host, hears, made, told } = await harbour(1)
    await hears({ of: FIRST, wrong: [BASS, STRINGS] })
    await made(HARBOUR.title, { ...saying(), piece: NO_BASS })
    await hears({ of: 'harbour-at-six@2', wrong: [BASS] })
    expect(await hears({ of: 'harbour-at-six@2', fine: [BASS] })).toContain(
      'That takes back what they said before: hidden_part.',
    )
    expect((await lessonsIn(host)).map(({ words }) => words)).toEqual([STRINGS])
    expect((await told({})).join(' ')).not.toContain('They heard what the report did not say')
  })

  it('stays off once somebody has that name again', async () => {
    const { host, hears, made } = await harbour(1)
    await hears({ of: FIRST, wrong: [STRINGS] })
    await made(HARBOUR.title, { ...saying(), piece: NO_BASS })
    // Nobody was called wrong in these words, so they say no more than their code does.
    await hears({ of: 'harbour-at-six@2', fine: ['hidden_part: the bass'] })
    expect(await linesIn(host)).toEqual([])
    await made(HARBOUR.title, HARBOUR)
    await hears({ of: 'harbour-at-six@3', wrong: ['hidden_part: the bass'] })
    expect((await lessonsIn(host)).map(({ words }) => words)).toEqual(['hidden_part: the bass'])
  })

  it('goes on to the title that was made last where two differ by a number', async () => {
    const { host, hears, made, told } = studio()
    const remarks = [{ code: 'dry', said: 'nothing in it stands in a room' }] as const
    await made('Slow tide', report('Slow tide', { remarks }))
    await hears({ of: 'slow-tide@1', wrong: ['dry'] })
    await made('Slow tide 2', report('Slow tide 2'))
    const line = '"dry" of slow-tide, said once of slow-tide@1.'
    expect(await linesIn(host)).toEqual([`${line} ${call('slow-tide-2@1', 'dry')}`])
    // The first of them made again after the second is the one that they hear now, and none that was only written.
    await made('Slow tide', report('Slow tide'))
    await host.works.draft({ kind: 'piece', title: 'Slow tide 3', document: {} })
    const [again] = await linesIn(host)
    expect(again).toBe(`${line} ${call('slow-tide@2', 'dry')}`)
    const right = await rightIn(host)
    vi.setSystemTime(Date.now() + DAY)
    await hears({ of: 'slow-tide-2@1', wrong: ['it drags'] })
    await hears(offeredIn(again) ?? {})
    expect(await rightIn(host)).toBe(right)
    expect(await linesIn(host)).toEqual([
      `"it drags" of slow-tide, said once of slow-tide-2@1. ${call('slow-tide@2', 'it drags')}`,
    ])
    vi.setSystemTime(Date.now() + DAY)
    await hears({ of: 'slow-tide@2', fine: ['it drags'] })
    // By the title it is as {} tells it, and whoever goes on from that version is told what is in it.
    const WRONG = 'What they called wrong in this piece before:'
    for (const of of ['slow-tide-2', 'slow-tide']) expect(await told({ of })).not.toContain(WRONG)
    expect(await linesIn(host)).toEqual([])
  })

  it('says of longer words which version takes them and which one tells them whole', async () => {
    const { host, hears, told } = await harbour(1)
    const words = `the end is odd ${'and odd '.repeat(9)}still`
    await hears({ of: FIRST, wrong: [words] })
    const last = async (): Promise<string | undefined> =>
      (await told({})).find((line) => line.includes('It is taken off by its very words'))
    expect(await last()).toMatch(
      /said once\. It is taken off by its very words in "fine", with harbour-at-six@1 in "of"\.$/,
    )
    await host.works.keep({ ...HARBOUR_WORK, document: { count: 2 } }, [soundOf(0)])
    expect(await last()).toMatch(
      /said once of harbour-at-six@1\. It is taken off by its very words in "fine", with harbour-at-six@2 in "of"\. harbour-at-six@1 in "of" and nothing else tells them whole\.$/,
    )
  })

  it('is of what is here by now where the version they heard was thrown away', async () => {
    const { host, hears } = await harbour(2)
    await hears({ of: 'harbour-at-six@2', wrong: [BASS] })
    // The same folder with nothing left of it but one that was made since.
    const later: ToolHost = { ...host, works: markedWorks() }
    const [gone] = (await callTool(keepVerdict, {}, later)).text
      .split('\n')
      .filter((line) => line.startsWith(`"${BASS}"`))
    expect(gone).toContain('harbour-at-six@2 is not in this folder.')
    await later.works.keep({ ...HARBOUR_WORK, document: { count: 'another' } }, [soundOf(0)])
    expect(await linesIn(later)).toEqual([
      `"${BASS}" of bass, said once of harbour-at-six@2. ${call(FIRST, BASS)}`,
    ])
    vi.setSystemTime(Date.now() + DAY)
    await callTool(keepVerdict, { of: FIRST, fine: [BASS] }, later)
    expect(await linesIn(later)).toEqual([])
  })

  it('is of none that is here for what is of another folder, whatever has its title', async () => {
    const { host, hears } = await harbour(1)
    await hears({ of: FIRST, wrong: [BASS] })
    const another: ToolHost = { ...host, works: markedWorks('another-folder') }
    await another.works.keep({ ...HARBOUR_WORK, document: { count: 'another' } }, [soundOf(0)])
    const { text } = await callTool(keepVerdict, {}, another)
    expect(text).toContain(
      `What is called ${FIRST} here is not the one they heard. If they say it is fine now: keep_verdict {"of":"${FIRST}","fine":["${BASS}"]} in the folder of that one.`,
    )
  })
})

// --- Two complaints on one part ---------------------------------------------------------------------

describe('one of two complaints on one part under a code that nothing looks for', () => {
  const [FIRST, SECOND] = [1, 2].map((version) => `harbour-at-six@${version}`)
  const [LATE, RUSH] = ['timing: the claps are late', 'timing: the claps rush in the bridge']

  /** Somebody who called some things wrong in one version, and others in the next one. */
  async function saidOfTwo(first: string[], second: string[]) {
    const its = studio()
    for (const [of, wrong] of [[FIRST, first] as const, [SECOND, second] as const]) {
      await its.made(HARBOUR.title, HARBOUR)
      if (wrong.length > 0) await its.hears({ of, wrong })
    }
    return its
  }
  const left = async (host: ToolHost): Promise<string[]> =>
    (await lessonsIn(host)).map(({ words = '' }) => words).sort()

  it('goes alone by the call that is offered for it, whichever version each of them is of', async () => {
    const inTheBridge = [
      'timing: the claps come late in the bridge',
      'timing: the bass rushes in the bridge',
    ]
    for (const [first, second] of [
      [[LATE], [RUSH]],
      [['timing: the bridge drags'], inTheBridge],
    ]) {
      const { host } = await saidOfTwo(first, second)
      const all = [...first, ...second].sort()
      expect(await left(host)).toEqual(all)
      for (const line of await linesIn(host)) {
        const said = offeredIn(line) ?? {}
        const aside = await asideOf(host)
        vi.setSystemTime(Date.now() + DAY)
        const { text } = await callTool(keepVerdict, said, aside)
        const others = all.filter((words) => !line.startsWith(`"${words}"`))
        expect(await left(aside), text).toEqual(others)
        // What stands is told of in all that {} says.
        const { text: every } = await callTool(keepVerdict, {}, aside)
        for (const words of others) expect(every).toMatch(new RegExp(`^- \\S+: "${words}"$`, 'm'))
      }
    }
  })

  it('goes alone by the same call in the two other answers that give it', async () => {
    const { host, hears } = await saidOfTwo([LATE], [RUSH])
    const now = JSON.stringify({ of: SECOND, fine: [LATE] })
    expect((await hears({ of: SECOND, fine: ['no longer late'] })).join()).toContain(
      `If this is what they mean, send it: ${now}.`,
    )
    const first = { of: FIRST, wrong: [LATE] }
    // However much more they say of the first one, what they called wrong there is that alone.
    for (const fine of [LATE, 'timing: the claps', 'timing']) {
      const aside = studio(await asideOf(host))
      expect((await aside.hears({ of: FIRST, fine: [fine] })).join()).toContain(
        ` send ${JSON.stringify(first)} to put their first word right again, and then ${now}.`,
      )
      await aside.hears(first)
      expect(await left(aside.host)).toEqual([LATE, RUSH])
      expect(await aside.hears({ of: SECOND, fine: [LATE] })).toEqual([
        `Kept for ${SECOND}.`,
        `That takes off the lesson from what they said of ${FIRST}: "${LATE}".`,
      ])
      expect(await left(aside.host)).toEqual([RUSH])
    }
  })

  it('goes by words that are of a complaint on another piece as by any on whom it is of', async () => {
    const { host, hears, made } = await saidOfTwo([], [RUSH])
    await made('Rain', report('Rain'))
    await hears({ of: 'rain@1', wrong: [LATE] })
    expect(await hears({ of: SECOND, fine: [LATE] })).toContain(
      `That takes back what they said before: "${RUSH}".`,
    )
    expect(await left(host)).toEqual([LATE])
    // So it is in how often each of these came up, which is counted by itself.
    expect((await hears({})).join()).toContain(' they spoke of timing in 1 version: ')
  })

  it('is told of as what is still there, once the other one is off', async () => {
    const { hears } = await saidOfTwo([LATE], [RUSH])
    await hears({ of: SECOND, fine: [LATE] })
    expect((await hears({ of: SECOND, fine: ['timing: the bass'] })).at(-1)).toBe(
      `Under what nothing looks for there is still "${RUSH}". The very words of one in "fine" take it off.`,
    )
    expect(await hears({ of: SECOND, fine: ['timing: the claps'] })).toContain(
      `That takes back what they said before: "${RUSH}".`,
    )
  })

  it('can be fine by now in the very message that has the other one in it', async () => {
    const { host, hears, turnedDown, reel } = await saidOfTwo([], [])
    // It need not be the first thing that they said.
    for (const said of [{ liked: ['the pads'] }, { wrong: [LATE] }]) {
      await hears({ of: FIRST, ...said })
    }
    // By a reel of that version it is the same.
    await reel({ ...REEL, of: SECOND })
    for (const of of [SECOND, NAME]) {
      const aside = studio(await asideOf(host))
      await aside.hears({ of, wrong: [RUSH], fine: [LATE] })
      expect(await left(aside.host)).toEqual([RUSH])
    }
    // Words that are of neither are on both, so they cannot stand beside one of them.
    expect(await turnedDown({ of: SECOND, wrong: [RUSH], fine: ['timing: the claps'] })).toEqual([
      'timing of "claps" in "bridge" is in it as heard and as not heard. Send one of the two.',
    ])
    await hears({ of: SECOND, wrong: [RUSH] })
    await hears({ of: SECOND, fine: ['timing: the claps are tight now'] })
    expect(await left(host)).toEqual([])
  })

  it('stays gone where the words that took it off are said of something wrong later on', async () => {
    const { host, hears } = await saidOfTwo([LATE], [])
    for (const of of [FIRST, SECOND]) {
      const aside = studio(await asideOf(host))
      await aside.hears({ of, fine: ['timing: the claps'] })
      await aside.hears({ of: SECOND, wrong: ['timing: the claps'] })
      expect(await left(aside.host)).toEqual(['timing: the claps'])
    }
    expect(await hears({ of: SECOND, fine: ['timing: the claps'] })).toContain(
      `That takes off the lesson from what they said of ${FIRST}: "${LATE}".`,
    )
  })
})

// --- Said of an older one all the same --------------------------------------------------------------

describe('a word that something is fine in an older version', () => {
  const FIRST = 'harbour-at-six@1'
  const LAST = 'harbour-at-six@3'
  const BASS = 'hidden_part: bass'
  const NOT_HEARD = 'They did not hear hidden_part of "bass", which the report said.'
  const turned = (
    how: string,
    fine: string,
    first: JsonObject,
    where = first.of === FIRST ? 'there' : `in ${FIRST}`,
  ): string =>
    `They had ${how}, and by this they did not hear it ${where}. If they mean that it is gone by now, send ${JSON.stringify(first)} to put their first word right again, and then ${JSON.stringify({ of: LAST, fine: [fine] })}.`

  async function harbour(versions = 3, host?: ToolHost) {
    const its = studio(host)
    for (let version = 1; version <= versions; version += 1) {
      await its.made(HARBOUR.title, HARBOUR)
    }
    return its
  }

  it('is kept, and says that it turns a yes round, how it is said of the newest one, and how that yes stands again', async () => {
    const { host, hears, reel, labels } = await harbour()
    await reel()
    await hears({ of: NAME, yes: [1], no: [2] })
    const right = await rightIn(host)
    const first = { of: NAME, yes: [1] }
    expect(await hears({ of: FIRST, fine: [BASS] })).toEqual([
      `Kept for ${FIRST}.`,
      NOT_HEARD,
      turned(`said yes to hidden_part of "bass" (place 1) in ${NAME}`, BASS, first),
    ])
    expect(await labels()).toEqual(['-hidden_part bass told'])
    expect(await rightIn(host)).toBe(right - 1)
    // Sent as it says, the lesson is off and the report was right about the first one.
    for (const said of [first, { of: LAST, fine: [BASS] }]) await hears(said)
    expect(await rightIn(host)).toBe(right)
    expect(await linesIn(host)).toEqual([])
  })

  it('says the same of what they called wrong, in a call with their very words', async () => {
    const { hears, reel } = await harbour()
    await hears({ of: FIRST, wrong: [BASS] })
    const how = (what: string): string => `called ${what} wrong in ${FIRST}`
    const bass = how('hidden_part of "bass"')
    expect(await hears({ of: FIRST, fine: ['hidden_part'] })).toContain(
      turned(bass, BASS, { of: FIRST, wrong: [BASS] }),
    )
    await hears({ of: FIRST, wrong: ['the claps are late'] })
    expect(await hears({ of: FIRST, fine: ['The claps are late.'] })).toEqual([
      `Kept for ${FIRST}.`,
      'That takes back what they said before: "the claps are late".',
      turned(how('"the claps are late"'), 'the claps are late', {
        ...{ of: FIRST, wrong: ['the claps are late'] },
      }),
    ])
    // Of a reel of it, it is on that version as well.
    await reel()
    await hears({ of: FIRST, wrong: [BASS] })
    expect(await hears({ of: NAME, fine: [BASS] })).toContain(
      turned(bass, BASS, { of: FIRST, wrong: [BASS] }),
    )
  })

  it('sends a code that stood alone as it was, with all that they said beside it', async () => {
    const { host, hears, labels } = await harbour()
    // Behind that code these words would be two more codes, and be turned down.
    const said = 'the claps drag, it is dark and it is dry'
    const first = { of: FIRST, wrong: ['timing'], said }
    await hears(first)
    const kept = await labels()
    expect(await hears({ of: FIRST, fine: ['timing'] })).toContain(
      turned(`called "timing: ${said}" wrong in ${FIRST}`, `timing: ${said}`, first),
    )
    await hears(first)
    expect(await labels()).toEqual(kept)
    // Now that they are words of theirs they are not, and take that off.
    const aside = studio(await asideOf(host))
    await aside.hears({ of: LAST, fine: [`timing: ${said}`] })
    expect(await linesIn(aside.host)).toEqual([])
    // What they said another time has a call of its own, or their words would stand behind both codes.
    const other = { of: FIRST, wrong: ['material'], said: 'it crackles' }
    await hears(other)
    expect((await hears({ of: FIRST, fine: ['timing', 'material'] })).at(-1)).toContain(
      ` send ${JSON.stringify(first)} and ${JSON.stringify(other)} to put their first words right`,
    )
  })

  it('sends each of their first words, however many one entry turns round', async () => {
    const { host, hears } = await harbour()
    const all = ['drags', 'rushes', 'stumbles', 'limps', 'slurs'].map((how) => ({
      ...{ of: FIRST, wrong: ['timing'], said: `It ${how}.` },
    }))
    for (const first of all) await hears(first)
    const before = await linesIn(host)
    expect(before).toHaveLength(all.length)
    const [line = ''] = (await hears({ of: FIRST, fine: ['timing'] })).slice(-1)
    expect(line).toContain(` send ${listed(all.map((first) => JSON.stringify(first)))} to put`)
    for (const first of all) await hears(first)
    expect(await linesIn(host)).toEqual(before)
  })

  it('sends their first word before the one on the newest, since of titles that differ by a number the last word counts', async () => {
    // On another day, right behind that answer, or both at once some time after it.
    for (const waits of [
      [DAY, DAY],
      [5_000, 5_000],
      [60_000, 5_000],
    ]) {
      const { host, hears, told, made } = studio()
      for (const title of ['Slow tide', 'Slow tide 3']) await made(title, HARBOUR)
      await hears({ of: 'slow-tide@1', wrong: [BASS] })
      const right = await rightIn(host)
      const [line = ''] = (await hears({ of: 'slow-tide@1', fine: [BASS] })).slice(-1)
      const calls = [...line.matchAll(/\{"of".*?\]\}/g)].map(
        ([call]) => JSON.parse(call) as JsonObject,
      )
      expect(calls).toEqual([
        { of: 'slow-tide@1', wrong: [BASS] },
        { of: 'slow-tide-3@1', fine: [BASS] },
      ])
      for (const [n, said] of calls.entries()) {
        vi.setSystemTime(Date.now() + waits[n])
        await told(said)
      }
      expect(await rightIn(host)).toBe(right)
      expect(await linesIn(host)).toEqual([])
    }
  })

  it('says it of the newest one with whom they had named, and else with whom its report says it of', async () => {
    const { host, made, hears } = studio()
    const says = (...names: readonly string[]) =>
      made('Rain', report('Rain', { problems: names.map((name) => hidden(name, 12)) }))
    await says()
    /** How the answer ends once they said some things of the first one, and then that the code of those is fine there. */
    const endOf = async (...wrong: readonly string[]): Promise<string | undefined> => {
      for (const its of wrong) await hears({ of: 'rain@1', wrong: [its] })
      const [code = ''] = (wrong[0] ?? '').split(':')
      const [line = ''] = (await hears({ of: 'rain@1', fine: [code] })).slice(-1)
      return line.split(' right again, and then ')[1]
    }
    const sent = (of: string, ...fine: readonly string[]): string => JSON.stringify({ of, fine })
    await says()
    // A bass and a bridge are not the bass in the bridge.
    const both = [BASS, 'hidden_part: in the bridge']
    expect(await endOf(...both)).toBe(`${sent('rain@2', ...both)}.`)
    await says('strings')
    const right = await rightIn(host)
    expect(await endOf('hidden_part: the bass')).toBe(`${sent('rain@3', 'hidden_part: the bass')}.`)
    expect(await endOf('narrow: in the bridge')).toBe(`${sent('rain@3', 'narrow: in the bridge')}.`)
    expect(await rightIn(host)).toBe(right)
    const also = ', which is a no to its report on "strings" as well.'
    expect(await endOf('hidden_part')).toBe(`${sent('rain@3', 'hidden_part')}${also}`)
    // With a name for one of the two, the other one would stay without that.
    expect(await endOf(BASS, 'hidden_part')).toBe(`${sent('rain@3', BASS, 'hidden_part')}${also}`)
  })

  it('says it of the newest one in words that its report does not turn down', async () => {
    const { host, made, hears } = studio()
    await made('Rain')
    await made('Rain', report('Rain', { problems: [hidden('strings', 12)] }))
    const first = { of: 'rain@1', wrong: ['hidden_part: the pluck'] }
    await hears(first)
    // That report has the code of the strings, and knows of no pluck.
    const now = { of: 'rain@2', fine: ['the pluck'] }
    expect((await hears({ of: 'rain@1', fine: first.wrong })).at(-1)).toContain(
      ` send ${JSON.stringify(first)} to put their first word right again, and then ${JSON.stringify(now)}.`,
    )
    for (const said of [first, now]) await hears(said)
    expect(await linesIn(host)).toEqual([])
  })

  it('names no version here for a reel of another piece of that title', async () => {
    // Nothing tells this folder from any other. In one that has a mark the piece was thrown away here.
    const { host, hears, reel, made } = studio(hostOf())
    for (let version = 1; version < 4; version += 1) await made(HARBOUR.title, HARBOUR)
    await reel({ ...REEL, cutFrom: { kind: 'piece', digest: 'aaaabbbbcccc' } })
    await hears({ of: NAME, wrong: ['it drags'] })
    const lines = await hears({ of: NAME, fine: ['it drags'] })
    expect(lines).toContain('That takes back what they said before: "it drags".')
    expect(lines.join()).not.toContain(LAST)
    expect(await linesIn(host)).toEqual([])
  })

  it('names each call that they said some of it in, and speaks of several as several', async () => {
    const { hears, reel } = await harbour()
    await reel()
    await hears({ of: NAME, yes: [1] })
    await hears({ of: FIRST, wrong: ['hidden_part: strings', 'narrow'] })
    const lines = await hears({ of: FIRST, fine: ['hidden_part'] })
    const calls = [
      { of: NAME, yes: [1] },
      { of: FIRST, wrong: ['hidden_part: strings'] },
    ].map((each) => JSON.stringify(each))
    expect(lines).toContain(
      `They had called hidden_part of "bass" (place 1) and hidden_part of "strings" wrong in ${NAME} and ${FIRST}, and by this they did not hear them in ${FIRST}. If they mean that they are gone by now, send ${calls.join(' and ')} to put their first words right again, and then {"of":"${LAST}","fine":["hidden_part: bass","hidden_part: strings"]}.`,
    )
  })

  it('says once what they said twice, and sends it once', async () => {
    const { hears, reel } = await harbour()
    await reel()
    const yes = { of: NAME, yes: [1] }
    for (const said of [yes, { ...yes, wrong: ['it drags'] }]) await hears(said)
    for (const wrong of [[BASS], ['narrow', BASS]]) await hears({ of: FIRST, wrong })
    const lines = await hears({ of: FIRST, fine: ['hidden_part', 'it drags', 'narrow'] })
    const calls = [
      { ...yes, wrong: ['it drags'] },
      { of: FIRST, wrong: [BASS, 'narrow'] },
    ].map((each) => JSON.stringify(each))
    expect(lines.at(-1)).toContain(` wrong in ${NAME} and ${FIRST}, and by this they did`)
    expect(lines.at(-1)).toContain(` send ${calls.join(' and ')} to put their first words right`)
  })

  it('sends a yes again as a word on that version once the reel was thrown away, whatever has its name since', async () => {
    const { host, hears, reel } = await harbour()
    await reel()
    const right = await rightIn(host)
    await hears({ of: NAME, yes: [1], wrong: ['it drags'] })
    // The same folder without that reel, and then with another one of its name.
    const later = await harbour(3, { ...host, works: markedWorks() })
    const said = 'said yes to hidden_part of "bass" (place 1)'
    const again = { of: FIRST, wrong: [BASS] }
    expect((await later.hears({ of: FIRST, fine: [BASS] })).at(-1)).toBe(
      turned(`${said} in ${NAME}`, BASS, again, `in ${FIRST}`),
    )
    await later.hears(again)
    expect(await rightIn(host)).toBe(right + 1)
    await later.reel({ ...REEL, places: REEL.places.slice(1) })
    expect((await later.hears({ of: FIRST, fine: [BASS, 'it drags'] })).at(-1)).toContain(
      ` send ${JSON.stringify({ of: FIRST, wrong: [BASS, 'it drags'] })} to put their first words right`,
    )
  })

  it('sends it as a word on the reel that they speak of where that version is gone as well', async () => {
    const { host, hears, reel } = await harbour()
    await reel()
    await hears({ of: NAME, yes: [1] })
    const found = await host.works.open(FIRST)
    if (!('work' in found)) throw new Error('It is not here.')
    // Nothing is left of all that but another reel of it, beside two that were made since.
    const later = studio({ ...host, works: markedWorks() })
    for (const is of ['new', 'newer'])
      await later.made(HARBOUR.title, HARBOUR, { document: { is } })
    const cutFrom = { kind: 'piece', digest: digestIn(found.work) } as const
    await later.reel({ ...REEL, cutFrom, places: REEL.places.slice(0, 2) })
    expect((await later.hears({ of: NAME, fine: ['hidden_part'] })).at(-1)).toContain(
      ` send ${JSON.stringify({ of: NAME, wrong: [BASS] })} to put their first word right`,
    )
  })

  it('sends what counted of a blind reel as a word on that version, since no answer to it does once it was told', async () => {
    const { host, hears, blindReel } = await harbour()
    await blindReel()
    const strings = 'hidden_part: strings'
    await hears({ of: NAME, yes: [3], no: [1, 2], wrong: [strings] })
    const right = await rightIn(host)
    const how = `said yes to hidden_part of "strings" (place 3) in ${NAME}`
    const again = { of: FIRST, wrong: [strings] }
    expect((await hears({ of: FIRST, fine: [strings] })).at(-1)).toBe(
      turned(how, strings, again, `in ${FIRST}`),
    )
    expect(await rightIn(host)).toBe(right - 1)
    await hears(again)
    expect(await rightIn(host)).toBe(right)
    // So is one from before it was kept which reel that was.
    const known = (await saidIn(host)).find(({ blind }) => blind)
    const old = JSON.stringify({ ...known, reel: undefined })
    const later = await harbour()
    await later.blindReel()
    await later.host.records?.keep('verdicts', 'old', JSON.parse(old) as JsonObject)
    expect((await later.hears({ of: FIRST, fine: [strings] })).at(-1)).toContain(
      ` send ${JSON.stringify(again)} to put their first word right`,
    )
  })

  it('says nothing of it where that is the newest one, or it turns nothing round', async () => {
    const { hears, reel, made } = await harbour(1)
    await reel()
    await hears({ of: NAME, yes: [1, 2] })
    const quiet = async (said: JsonObject): Promise<void> =>
      expect((await hears(said)).join()).not.toContain('by now')
    await quiet({ of: FIRST, fine: [BASS] })
    await hears({ of: NAME, yes: [1] })
    await made(HARBOUR.title, HARBOUR)
    // They look at that place again, and it is that place alone that they speak of.
    await quiet({ of: NAME, no: [1] })
    await quiet({ of: FIRST, fine: ['hidden_part: strings'] })
    // What they like in it they hear there.
    await hears({ of: FIRST, wrong: ['the slow start'] })
    await quiet({ of: FIRST, liked: ['the slow start'] })
  })
})

describe('what they called wrong in a later version than the one they call fine', () => {
  const [FIRST, SECOND, THIRD] = [1, 2, 3].map((version) => `harbour-at-six@${version}`)
  const BASS = 'hidden_part: bass'
  const LONG = `the end is odd ${'and odd '.repeat(9)}still`

  /** Harbour at six in three versions, each with a report that says of these parts that they are covered. */
  async function harbour(...hiding: readonly (readonly string[])[]) {
    const its = studio()
    for (const names of hiding) {
      const problems = names.map((name) => hidden(name, 12))
      await its.made(HARBOUR.title, report(HARBOUR.title, { problems }))
    }
    return its
  }
  const stands = (what: string): string =>
    `What they called wrong in ${SECOND}, which was made later, still stands: ${what}. If they mean the piece as a whole, send`

  it('is taken off of the newest one with the call that is told, which leaves their answers as they were', async () => {
    const { host, hears } = await harbour(['bass'], ['bass'], ['bass'])
    await hears({ of: SECOND, wrong: [BASS] })
    const right = await rightIn(host)
    const call = { of: THIRD, fine: [BASS] }
    expect((await hears({ of: FIRST, fine: [BASS] })).at(-1)).toBe(
      `${stands('hidden_part of "bass"')} this as well: ${JSON.stringify(call)}.`,
    )
    await hears(call)
    expect(await rightIn(host)).toBe(right)
    expect(await linesIn(host)).toEqual([])
  })

  it('goes by whom it is of, so that it is no answer to what the newest report says of somebody else', async () => {
    const { host, hears, labels } = await harbour(['bass'], ['bass'], ['strings'])
    // As they had said it, that would be a no to what the third one says of the strings.
    await hears({ of: SECOND, wrong: ['hidden_part'] })
    const call = { of: THIRD, fine: [BASS] }
    expect((await hears({ of: FIRST, fine: ['hidden_part'] })).at(-1)).toBe(
      `${stands('hidden_part of "bass"')} this as well: ${JSON.stringify(call)}.`,
    )
    const right = await rightIn(host)
    await hears(call)
    expect(await labels()).toEqual(['-hidden_part bass'])
    expect(await rightIn(host)).toBe(right)
    expect(await linesIn(host)).toEqual([])
  })

  it('says whom else that is a no to where they had named nobody', async () => {
    const { hears } = await harbour([], [], ['strings', 'bass'])
    await hears({ of: SECOND, wrong: ['hidden_part'] })
    expect((await hears({ of: FIRST, fine: ['hidden_part'] })).at(-1)).toBe(
      `${stands('hidden_part')} this as well: {"of":"${THIRD}","fine":["hidden_part"]}, which is a no to its report on "strings" and "bass" as well.`,
    )
  })

  it('is one call for all of it, and none of what they said of others', async () => {
    const { host, hears } = await harbour([], [], [])
    const [late, both] = ['timing: the claps come late', 'timing: the bass and the claps drag']
    await hears({ of: SECOND, wrong: [late, both, 'timing: the hats rush', 'too long'] })
    await hears({ of: THIRD, wrong: ['Too long!'] })
    const lines = await hears({ of: FIRST, fine: ['timing: the claps', 'too long'] })
    // The words that are on the bass as well would take that off with the claps.
    const call = { of: THIRD, fine: [late, 'timing: claps', 'too long'] }
    expect(lines.at(-1)).toContain(` send this as well: ${JSON.stringify(call)}.`)
    await hears(call)
    expect(await linesIn(host)).toEqual([
      expect.stringContaining(`"${both}" of bass`),
      expect.stringContaining('"timing: the hats rush" of hats'),
    ])
  })

  it.each([
    ['the verse and the chorus', 'the verse', 'verse', '"chorus"'],
    [
      'claps in the verse and chorus',
      'claps in the verse',
      'claps in verse',
      '"claps" in "chorus"',
    ],
  ])('names one of the places alone where no more is fine: %s', async (both, fine, now, left) => {
    const { hears, made } = studio()
    const sections = ['verse', 'chorus'].map((name) => ({ ...PIECE.sections[0], name }))
    for (let version = 1; version <= 3; version += 1) {
      await made(HARBOUR.title, report(HARBOUR.title, { piece: { ...PIECE, sections } }))
    }
    await hears({ of: SECOND, wrong: [`timing: ${both}`] })
    const call = { of: THIRD, fine: [`timing: ${now}`] }
    expect((await hears({ of: FIRST, fine: [`timing: ${fine}`] })).at(-1)).toContain(
      ` send this as well: ${JSON.stringify(call)}.`,
    )
    const rest = ` The rest of that still stands: timing of ${left}.`
    expect((await hears(call)).join()).toContain(rest)
  })

  /** The same three, with no bass in the newest one. */
  async function withoutBass() {
    const its = studio()
    const without = PIECE.parts.filter(({ name }) => name !== 'bass')
    for (const parts of [PIECE.parts, PIECE.parts, without]) {
      await its.made(HARBOUR.title, report(HARBOUR.title, { piece: { ...PIECE, parts } }))
    }
    return its
  }

  it('has no call for one of two whom the newest one has not, since their words are on the other as well', async () => {
    const its = await withoutBass()
    const both = 'timing: the bass and the claps drag'
    await its.hears({ of: SECOND, wrong: [both] })
    expect((await its.hears({ of: FIRST, fine: ['timing: the bass'] })).at(-1)).toBe(
      `What they called wrong in ${SECOND}, which was made later, still stands: "${both}".`,
    )
    // Said of the one they had called wrong, it says how that stands again and no more.
    expect((await its.hears({ of: SECOND, fine: ['timing: the bass'] })).at(-1)).toMatch(
      / send \{"of":"harbour-at-six@2","wrong":\[".*"\]\} to put their first word right again\.$/,
    )
  })

  it('has the very words of what is of that one alone, also beside those', async () => {
    const { hears } = await withoutBass()
    const [both, one] = ['timing: the bass and the claps drag', 'timing: bass']
    await hears({ of: SECOND, wrong: [both, one] })
    const call = { of: THIRD, fine: [one] }
    expect((await hears({ of: FIRST, fine: ['timing: the bass'] })).at(-1)).toBe(
      `${stands(`"${both}" and "${one}"`)} this as well: ${JSON.stringify(call)}.`,
    )
  })

  it('names what tells their words whole where those are too long for a call', async () => {
    const { host, hears } = await harbour([], [], [])
    await hears({ of: SECOND, wrong: [LONG] })
    const whole = `${SECOND} in "of" and nothing else tells them whole.`
    expect((await hears({ of: FIRST, fine: [LONG] })).at(-1)).toBe(
      `${stands(quoted(LONG))} its very words in "fine" with "of": "${THIRD}" as well. ${whole}`,
    )
    await hears({ of: SECOND, wrong: ['too long'] })
    expect((await hears({ of: FIRST, fine: [LONG, 'too long'] })).at(-1)).toBe(
      `${stands(`${quoted(LONG)} and "too long"`)} their very words in "fine" with "of": "${THIRD}" as well. ${whole}`,
    )
    // A short one stands here whole, so nothing is said of the version that it is of.
    await hears({ of: THIRD, wrong: ['too loud'] })
    const lines = await hears({ of: FIRST, fine: [LONG, 'too loud'] })
    expect(lines.at(-1)).toContain(` with "of": "${THIRD}" as well. ${whole}`)
    await hears({ of: THIRD, fine: [LONG, 'too long', 'too loud'] })
    expect(await linesIn(host)).toEqual([])
  })

  it('is gone in any talk once the call was sent that is told with it, which nothing turns down', async () => {
    const their = /^What they called wrong in .* still stands: .*$/gm
    let sent = 0
    for (let talk = 1; talk <= 40; talk += 1) {
      const { host } = await randomTalk(talk, 9, [HARBOUR.title], OF_FEW)
      const words = drawsOf(talk).someOf([...OF_FEW, 'timing', 'hidden_part', 'narrow'], 0.4)
      for (const [of, fine] of [
        ...words.map((its) => [FIRST, its]),
        ...['dark', 'silence_before', 'too harsh'].map((its) => ['footstep@1-2', its]),
      ]) {
        const aside = await asideOf(host)
        const say = async (said: JsonObject): Promise<string> => {
          vi.setSystemTime(Date.now() + DAY)
          return (await callTool(keepVerdict, said, aside)).text
        }
        const text = await say({ of, fine: [fine] })
        for (const line of text.match(their) ?? []) {
          const [, call = '{}'] = / send this as well: (\{.*?\})(?:\.$|, which)/.exec(line) ?? []
          expect(await say(JSON.parse(call) as JsonObject), line).toMatch(/^Kept for /)
          sent += 1
        }
        expect((await say({ of, fine: [fine] })).match(their), text).toBeNull()
      }
    }
    expect(sent).toBeGreaterThan(50)
  })

  it('has no call where it is of a piece of another folder, whatever has its title here', async () => {
    const { hears, reel, made } = studio(hostOf())
    for (let version = 1; version <= 3; version += 1) await made(HARBOUR.title, HARBOUR)
    await reel({ ...REEL, cutFrom: { kind: 'piece', digest: 'aaaabbbbcccc' } })
    await reel({ ...REEL, of: SECOND, cutFrom: { kind: 'piece', digest: 'ddddeeeeffff' } })
    await hears({ of: 'reel-of-harbour-at-six@2', wrong: ['it drags'] })
    expect((await hears({ of: NAME, fine: ['it drags'] })).at(-1)).toBe(
      `What they called wrong in ${SECOND} in another folder, which was made later, still stands: "it drags".`,
    )
  })

  it('goes for all variations of a sound with a word on the newest version of it', async () => {
    const its = studio()
    const audio = [soundOf(0), soundOf(1)]
    for (const problems of [
      [],
      [{ code: 'cut_ending', said: 'it ends while it sounds', how: 'x' } as const],
    ]) {
      await its.made('Steps', report('Steps', { piece: undefined, problems }), {
        ...{ kind: 'sound', audio },
      })
    }
    const stands = (what: string): string =>
      `What they called wrong in every variation still stands: ${what}. If they mean all of them by now, send`
    await its.hears({ of: 'steps@1', wrong: ['it rings'] })
    const call = { of: 'steps@2', fine: ['it rings'] }
    expect((await its.hears({ of: 'steps@1-2', fine: ['it rings'] })).at(-1)).toBe(
      `${stands('"it rings"')} this as well: ${JSON.stringify(call)}.`,
    )
    await its.hears(call)
    expect(await linesIn(its.host)).toEqual([])
    await its.hears({ of: 'steps@1', wrong: [LONG] })
    expect((await its.hears({ of: 'steps@1-2', fine: [LONG] })).at(-1)).toBe(
      `${stands(quoted(LONG))} its very words in "fine" with "of": "steps@2" as well. steps@1 in "of" and nothing else tells them whole.`,
    )
  })
})

// --- What nothing looks for ---------------------------------------------------------------------------

describe('what nothing looks for, as {} tells it', () => {
  const HEAD = 'What nothing looks for, in their words, the newest first:'
  const HOW =
    'One is taken off by its very words in "fine", with the newest version of that title in "of". The name in front of it in "of" alone tells them whole. One with no version here stays.'

  /** What stands under that head, up to how one is taken off. */
  async function complaints(host: ToolHost): Promise<string[]> {
    const lines = (await callTool(keepVerdict, {}, host)).text.split('\n')
    const from = lines.indexOf(HEAD)
    return from < 0 ? [] : lines.slice(from + 1, lines.indexOf(HOW) + 1)
  }

  it('has none that they called fine in a version made since, and says how many those are', async () => {
    const { host, hears, made } = studio()
    for (let version = 1; version < 3; version += 1) await made(HARBOUR.title, HARBOUR)
    await hears({
      of: 'harbour-at-six@1',
      wrong: ['it drags', 'the claps are late', 'the hats rush'],
    })
    await hears({ of: 'harbour-at-six@2', wrong: ['the hats rush'] })
    await hears({ of: 'harbour-at-six@2', fine: ['it drags'] })
    const lines = [
      '- harbour-at-six@2: "the hats rush"',
      '- harbour-at-six@1: "the claps are late"',
      '- harbour-at-six@1: "the hats rush"',
    ]
    expect(await complaints(host)).toEqual([...lines, '1 other they called fine since.', HOW])
    await hears({ of: 'harbour-at-six@2', fine: ['the hats rush'] })
    expect(await complaints(host)).toEqual([lines[1], '2 others they called fine since.', HOW])
    // Said again of the newest one it stands again, for that one.
    await hears({ of: 'harbour-at-six@2', wrong: ['it drags'] })
    expect((await complaints(host))[0]).toBe('- harbour-at-six@2: "it drags"')
    await hears({ of: 'harbour-at-six@2', fine: ['it drags', 'the claps are late'] })
    expect(await complaints(host)).toEqual([])
  })

  it('counts among those neither what a report looks for nor what they called wrong once more', async () => {
    const { host, hears, made } = studio()
    for (let version = 1; version < 4; version += 1) await made(HARBOUR.title, HARBOUR)
    const fine = ['it drags', 'hidden_part: bass']
    await hears({ of: 'harbour-at-six@1', wrong: [...fine, 'late claps'] })
    await hears({ of: 'harbour-at-six@2', fine })
    await hears({ of: 'harbour-at-six@3', wrong: ['it drags'] })
    expect(await complaints(host)).toEqual([
      '- harbour-at-six@3: "it drags"',
      '- harbour-at-six@1: "late claps"',
      HOW,
    ])
  })

  it('goes in any talk as it says there, with its very words of the newest version', async () => {
    let sent = 0
    for (let talk = 1; talk <= 40; talk += 1) {
      const { host } = await randomTalk(talk)
      const lines = (await complaints(host)).filter((line) => /^- \S+@/.test(line))
      const works = await host.works.all()
      for (const line of lines) {
        const [, name, words] = /^- (\S+)@\S+: "(.*)"$/.exec(line) ?? []
        const versions = works.find((its) => its.name === name)?.versions ?? []
        const aside = await asideOf(host)
        vi.setSystemTime(Date.now() + DAY)
        await callTool(keepVerdict, { of: `${name}@${versions.at(-1)}`, fine: [words] }, aside)
        // Under one code alone it is the same thing with that in front and without it.
        const bare = (its: string): string => its.replace(/"(?:timing|rooms|material): /, '"')
        const isThat = (its: string): boolean =>
          its.startsWith(`- ${name}@`) && bare(its).endsWith(bare(`"${words}"`))
        const left = (await complaints(aside)).filter((its) => its.startsWith('- '))
        expect({ talk, line, left: left.filter(isThat) }).toEqual({ talk, line, left: [] })
        // With more of them than have a line each those behind come forward.
        expect(left).toEqual(expect.arrayContaining(lines.filter((its) => !isThat(its))))
        sent += 1
      }
    }
    expect(sent).toBeGreaterThan(40)
  })
})

// --- What they no longer call wrong --------------------------------------------------------------------

describe('what they spoke of again and no longer call wrong, as {} tells it', () => {
  /** The line on it, or undefined where there is none. */
  async function settled(host: ToolHost): Promise<string | undefined> {
    const lines = (await callTool(keepVerdict, {}, host)).text.split('\n')
    return lines.find((line) => line.includes('no longer call wrong'))
  }

  it('is named in their words, the newest first, by the version that tells them whole', async () => {
    const { host, hears, made } = studio()
    for (let version = 1; version < 4; version += 1) await made(HARBOUR.title, HARBOUR)
    const long = 'the shaker comes in too late in the second verse and in the last one'
    await hears({ of: 'harbour-at-six@1', wrong: ['narrow', long] })
    expect(await settled(host)).toBe(undefined)
    await hears({ of: 'harbour-at-six@2', wrong: ['the bass is a bit sleepy'], fine: [long] })
    expect(await settled(host)).toBe(
      '1 matter they spoke of again and no longer call wrong: "the shaker comes in too late in the second verse..." (harbour-at-six@1).',
    )
    await hears({ of: 'harbour-at-six@3', fine: ['the bass is a bit sleepy'] })
    expect(await settled(host)).toBe(
      '2 matters they spoke of again and no longer call wrong: "the bass is a bit sleepy" (harbour-at-six@2) and "the shaker comes in too late in the second verse..." (harbour-at-six@1).',
    )
    expect((await hears({ of: 'harbour-at-six@1' })).join('\n')).toContain(long)
    // Said again it is wrong again, and no other one is.
    await hears({ of: 'harbour-at-six@3', wrong: ['the bass is a bit sleepy'] })
    expect(await settled(host)).toMatch(/^1 matter .*: "the shaker [^:]*$/)
  })

  it('is said by its code and of whom it is where they had said yes to it in a reel', async () => {
    const { host, hears, made, reel } = studio()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    await hears({ of: NAME, yes: [1] })
    await made(HARBOUR.title, HARBOUR)
    await hears({ of: 'harbour-at-six@2', fine: ['hidden_part: the bass'] })
    expect(await settled(host)).toBe(
      '1 matter they spoke of again and no longer call wrong: hidden_part of bass (harbour-at-six@1).',
    )
  })
})
