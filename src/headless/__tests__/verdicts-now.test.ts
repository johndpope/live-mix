// "It is fine now" is a word on what they hear now. So the call that is offered
// for it names the newest version that is here: said of the one they called wrong
// it would be an answer to the report on that, and turn a yes round into a no.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { knownIn, type Lesson } from '../listening/lessons'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { callTool } from '../tools/tool'
import { inSeries, readWorkName } from '../tools/works'
import { asideOf, lessonKey, lessonsIn, randomTalk, rightIn } from './talks-support'
import { hostOf, markedWorks } from './tools-support'
import { HARBOUR, NAME, REEL, report, studio } from './verdicts-support'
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
  const [, call] = /keep_verdict (\{.*?\})(?:[.\s]|$)/.exec(line) ?? []
  return call === undefined ? undefined : (JSON.parse(call) as JsonObject)
}

/** The lines on the lessons that {} tells. */
async function linesIn(host: ToolHost): Promise<string[]> {
  const { text } = await callTool(keepVerdict, {}, host)
  const lines = text.split('\n')
  const from = lines.findIndex((line) => /^\d+ lessons? from what they said/.test(line))
  return from < 0 ? [] : lines.slice(from + 1).filter((line) => offeredIn(line) !== undefined)
}

/** The number of the newest version here of what something was said of last. */
async function newestOf(lesson: Lesson, { works }: ToolHost): Promise<number | undefined> {
  const { name } = readWorkName(lesson.versions.at(-1) ?? '')
  return (await works.all()).find((its) => its.name === name)?.versions.at(-1)
}

describe('the call that is offered for what they say is fine now', () => {
  it('takes off that lesson of that piece and no other one in any talk, and turns no answer round', async () => {
    let sent = 0
    for (let talk = 1; talk <= 40; talk += 1) {
      const { host } = await randomTalk(talk)
      const lessons = await lessonsIn(host)
      const right = await rightIn(host)
      for (const [n, line] of (await linesIn(host)).entries()) {
        const call = offeredIn(line) ?? {}
        const lesson = lessons[n]
        const version = await newestOf(lesson, host)
        const aside = await asideOf(host)
        vi.setSystemTime(Date.now() + DAY)
        const { text, failed } = await callTool(keepVerdict, call, aside)
        const came = {
          ...{ talk, line, failed, version: readWorkName(`${call.of as string}`).version },
          left: (await lessonsIn(aside)).map(lessonKey),
          right: await rightIn(aside),
        }
        // Where they called it wrong in the newest one, that is the one that is fine by now.
        const isOfThat = lesson.versions.some((of) => readWorkName(of).version === version)
        // Of a piece that this call is not on it stands, of that one alone.
        const { series } = inSeries(`${call.of as string}`)
        const ofOthers = (lesson.works.length < 2 ? [] : knownIn(lesson))
          .filter((work) => work !== series)
          .map((work) => lessonKey({ ...lesson, known: [work], isOfOne: true }))
        expect({ ...came, left: came.left.sort() }, text).toEqual({
          ...{ talk, line, failed: undefined, version },
          left: [...lessons.filter((its) => its !== lesson).map(lessonKey), ...ofOthers].sort(),
          right: isOfThat ? came.right : right,
        })
        sent += 1
      }
    }
    expect(sent).toBeGreaterThan(60)
  })

  const FIRST = 'harbour-at-six@1'
  const BASS = 'hidden_part: bass'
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
      `hidden_part of bass and strings, said of 2 versions, last of harbour-at-six@2 as "hidden_part: strings". ${call('harbour-at-six@3', 'hidden_part')}`,
    ])
  })

  it('is of the newest version of the piece for a yes to a reel of an older one', async () => {
    const { host, hears, reel } = await harbour()
    await reel()
    await hears({ of: NAME, yes: [1] })
    expect(await linesIn(host)).toEqual([
      `hidden_part of bass, said once of ${FIRST} in a reel, at 0:12 (bridge, bar 5). ${call('harbour-at-six@3', 'hidden_part')}`,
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

  it('has the code alone where the newest report would turn their words down', async () => {
    const { host, hears, made, told } = await harbour(1, report(HARBOUR.title))
    const words = "hidden_part: you can't hear it"
    await hears({ of: FIRST, wrong: [words] })
    await made(HARBOUR.title, HARBOUR)
    const [line] = await linesIn(host)
    expect(line).toContain(call('harbour-at-six@2', 'hidden_part'))
    await expect(told({ of: 'harbour-at-six@2', fine: [words] })).rejects.toThrow('names no part')
    await hears(offeredIn(line) ?? {})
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

// --- Said of an older one all the same --------------------------------------------------------------

describe('a word that something is fine in an older version', () => {
  const FIRST = 'harbour-at-six@1'
  const LAST = 'harbour-at-six@3'
  const BASS = 'hidden_part: bass'
  const NOT_HEARD = 'They did not hear hidden_part of "bass", which the report said.'
  const turned = (how: string, fine: string, first: JsonObject): string =>
    `They had ${how}, and by this they did not hear it ${first.of === FIRST ? 'there' : `in ${FIRST}`}. If they mean that it is gone by now, send ${JSON.stringify({ of: LAST, fine: [fine] })}, and ${JSON.stringify(first)} to put their first word right again.`

  async function harbour(versions = 3) {
    const its = studio()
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
    for (const said of [{ of: LAST, fine: [BASS] }, first]) await hears(said)
    expect(await rightIn(host)).toBe(right)
    expect(await linesIn(host)).toEqual([])
  })

  it('says the same of what they called wrong, in a call with their very words', async () => {
    const { hears, reel } = await harbour()
    await hears({ of: FIRST, wrong: [BASS] })
    const how = (what: string): string => `called ${what} wrong in ${FIRST}`
    const bass = how('hidden_part of "bass"')
    expect(await hears({ of: FIRST, fine: ['hidden_part'] })).toContain(
      turned(bass, 'hidden_part', { of: FIRST, wrong: [BASS] }),
    )
    await hears({ of: FIRST, wrong: ['the claps are late'] })
    expect(await hears({ of: FIRST, fine: ['The claps are late.'] })).toEqual([
      `Kept for ${FIRST}.`,
      'That takes back what they said before: "the claps are late".',
      turned(how('"the claps are late"'), 'The claps are late.', {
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
    const { hears, labels } = await harbour()
    // Behind that code these words would be two more codes, and be turned down.
    const said = 'the claps drag, it is dark and it is dry'
    const first = { of: FIRST, wrong: ['timing'], said }
    await hears(first)
    const kept = await labels()
    expect(await hears({ of: FIRST, fine: ['timing'] })).toContain(
      turned(`called "timing: ${said}" wrong in ${FIRST}`, 'timing', first),
    )
    await hears(first)
    expect(await labels()).toEqual(kept)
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
      `They had called hidden_part of "bass" (place 1) and hidden_part of "strings" wrong in ${NAME} and ${FIRST}, and by this they did not hear them in ${FIRST}. If they mean that they are gone by now, send {"of":"${LAST}","fine":["hidden_part"]}, and ${calls.join(' and ')} to put their first words right again.`,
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
  it('is taken off of the newest one, which is named, and leaves their answers as they were', async () => {
    const its = studio()
    for (let version = 1; version < 4; version += 1) await its.made(HARBOUR.title, HARBOUR)
    await its.hears({ of: 'harbour-at-six@2', wrong: ['hidden_part: bass'] })
    const right = await rightIn(its.host)
    const lines = await its.hears({ of: 'harbour-at-six@1', fine: ['hidden_part: bass'] })
    expect(lines.at(-1)).toBe(
      'What they called wrong in harbour-at-six@2, which was made later, still stands: hidden_part of "bass". If they mean the piece as a whole, send it in "fine" with "of": "harbour-at-six@3" as well.',
    )
    await its.hears({ of: 'harbour-at-six@3', fine: ['hidden_part: bass'] })
    expect(await rightIn(its.host)).toBe(right)
    expect(await linesIn(its.host)).toEqual([])
  })

  it('goes for all variations of a sound with a word on the newest version of it', async () => {
    const its = studio()
    const steps = report('Steps', { piece: undefined })
    const audio = [soundOf(0), soundOf(1)]
    for (let version = 1; version < 3; version += 1) {
      await its.made('Steps', steps, { kind: 'sound', audio })
    }
    await its.hears({ of: 'steps@1', wrong: ['it rings'] })
    expect((await its.hears({ of: 'steps@1-2', fine: ['it rings'] })).at(-1)).toBe(
      'What they called wrong in every variation still stands: "it rings". If they mean all of them by now, send it in "fine" with "of": "steps@2" as well.',
    )
    await its.hears({ of: 'steps@2', fine: ['it rings'] })
    expect(await linesIn(its.host)).toEqual([])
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
