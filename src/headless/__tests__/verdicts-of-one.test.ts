// That something is fine in one piece says nothing of another one, of which they
// called it wrong. It is no lesson for the rest from then on, and of that very
// piece it stands until they say so of that. {} says the same as whoever makes
// it is told, and so does the answer to the word itself.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { heardIn, type Lesson, lessonsOf, lessonsOfOne, wrongIn } from '../listening/lessons'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { callTool } from '../tools/tool'
import { readAssetsFromSource } from './support'
import { randomTalk, saidIn } from './talks-support'
import { markedWorks } from './tools-support'
import { report, studio } from './verdicts-support'
import { soundOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const OWN = 'What they called wrong in this piece before:'
const OTHERS = 'What they called wrong in others, the nearest to this one first:'
const RAIN = 'rainy-window@1'
const SONG = 'gutter-song@1'

/** What an answer says of the pieces that a word leaves as they are. */
const stands = (what: string, works: string, versions: string): string => {
  const [no, it, those] = [
    what.includes(' and ') ? 'they are no lessons' : 'it is no lesson',
    what.includes(' and ') ? 'they stand' : 'it stands',
    works.includes(' and ') ? 'those' : 'that one',
  ]
  return `By that ${no} for other pieces any more: ${what}. Of ${works} ${it}, last said of ${versions}, until they say so of ${those}.`
}

/** The lines of {} on the lessons, with the calls in them. */
async function lessonLines(host: ToolHost): Promise<string[]> {
  const { text } = await callTool(keepVerdict, {}, host)
  const lines = text.split('\n')
  const from = lines.findIndex((line) => /^\d+ lessons? from what they said/.test(line))
  return from < 0 ? [] : lines.slice(from + 1).filter((line) => line.includes('keep_verdict {"of"'))
}

/** Two pieces of two versions each, and a third one. */
async function pieces() {
  const its = studio()
  for (const title of ['Rainy window', 'Gutter song']) {
    for (const version of [1, 2]) await its.made(title, report(title), { document: { version } })
  }
  await its.made('Night ferry')
  return its
}

describe('a word that something is fine in one piece', () => {
  it('leaves what they said of another one, for that one alone, and says both', async () => {
    const { host, hears, before } = await pieces()
    await hears({ of: RAIN, wrong: ['sudden end'] })
    await hears({ of: SONG, wrong: ['sudden_end'] })
    const lines = await hears({ of: 'gutter-song@2', fine: ['sudden_end'] })
    expect(lines).toEqual([
      'Kept for gutter-song@2.',
      'That takes off the lesson from what they said of gutter-song@1: sudden_end.',
      stands('sudden_end', 'rainy-window', RAIN),
    ])
    // It is told so by {}, and of nothing is it said that they no longer call it wrong.
    const off =
      'If they say it is fine now: keep_verdict {"of":"rainy-window@2","fine":["sudden end"]}.'
    const line = `"sudden end" of rainy-window alone, said once of ${RAIN}. ${off}`
    expect(await lessonLines(host)).toEqual([line])
    expect((await hears({})).join()).not.toContain('no longer call wrong')
    // Whoever makes that one again is told it, and nobody else is.
    const told = `- "sudden end" of rainy-window, last said of ${RAIN}, 1 render since`
    expect(await before('Rainy window')).toContain(`${OWN}\n${told}\n`)
    for (const title of ['Gutter song', 'Another']) {
      expect(await before(title)).not.toContain('sudden')
    }
    // It goes by the call that is offered, as every lesson does.
    expect(await hears({ of: 'rainy-window@2', fine: ['sudden end'] })).toEqual([
      'Kept for rainy-window@2.',
      `That takes off the lesson from what they said of ${RAIN}: sudden_end.`,
    ])
    expect(await lessonLines(host)).toEqual([])
    expect((await hears({})).join('\n')).toContain(
      '1 matter they spoke of again and no longer call',
    )
    expect(await before('Rainy window')).not.toContain('sudden')
  })

  it('names each piece that it leaves, and tells which matter is of which', async () => {
    const { hears } = await pieces()
    await hears({ of: RAIN, wrong: ['it drags', 'it sags'] })
    await hears({ of: 'rainy-window@2', wrong: ['it drags'] })
    await hears({ of: SONG, wrong: ['it drags', 'dry'] })
    const lines = await hears({ of: 'night-ferry@1', fine: ['it drags', 'it sags', 'dry'] })
    expect(lines.slice(-3)).toEqual([
      stands('"it drags"', 'rainy-window and gutter-song', `rainy-window@2 and ${SONG}`),
      stands('"it sags"', 'rainy-window', RAIN),
      stands('dry', 'gutter-song', SONG),
    ])
    // What stands of the same ones is told in one line.
    await hears({ of: RAIN, wrong: ['the hats rush', 'the end is odd'] })
    expect(
      (await hears({ of: 'night-ferry@1', fine: ['the hats rush', 'the end is odd'] })).slice(-1),
    ).toEqual([stands('"the hats rush" and "the end is odd"', 'rainy-window', RAIN)])
    // Said once more, there is nothing left that it could take off.
    expect((await hears({ of: 'night-ferry@1', fine: ['the hats rush'] })).join()).not.toContain(
      'By that',
    )
  })

  it('names the version that was made last, whichever of them they spoke of last', async () => {
    const { hears } = await pieces()
    for (const of of ['rainy-window@2', RAIN]) await hears({ of, wrong: ['it drags'] })
    expect((await hears({ of: SONG, fine: ['it drags'] })).at(-1)).toBe(
      stands('"it drags"', 'rainy-window', 'rainy-window@2'),
    )
  })

  it('begins no lesson for others with what is left of the one, and a new word on a third does', async () => {
    const { host, hears, before } = await pieces()
    await hears({ of: RAIN, wrong: ['it drags'] })
    await hears({ of: SONG, fine: ['it drags'] })
    expect(await before('Another')).not.toContain('it drags')
    await hears({ of: 'night-ferry@1', wrong: ['it drags'] })
    expect(await before('Another')).toContain(
      `${OTHERS}\n- "it drags" of night-ferry, last said of night-ferry@1\n`,
    )
    expect((await lessonLines(host)).map((line) => line.split(', said once')[0])).toEqual([
      '"it drags" of night-ferry',
      '"it drags" of rainy-window alone',
    ])
  })

  it('says of a sound that it is of other sounds, and where of a piece it is of a part', async () => {
    const its = await pieces()
    const audio = [soundOf(0)]
    for (const title of ['Door', 'Latch']) {
      await its.made(title, report(title, { piece: undefined }), { kind: 'sound', audio })
    }
    await its.hears({ of: 'door@1', wrong: ['it rings'] })
    expect((await its.hears({ of: 'latch@1', fine: ['it rings'] })).at(-1)).toBe(
      stands('"it rings"', 'door', 'door@1').replace('pieces', 'sounds'),
    )
    await its.hears({ of: RAIN, wrong: ['hidden_part: bass'] })
    await its.hears({ of: SONG, fine: ['hidden_part'] })
    expect((await lessonLines(its.host)).map((line) => line.split(', said once')[0])).toEqual([
      '"it rings" of door alone',
      '"hidden_part: bass" of bass, in rainy-window alone',
    ])
  })

  it('is told of a piece in the folder where that is, and in no other one', async () => {
    const { host, hears } = await pieces()
    const another: ToolHost = { ...host, works: markedWorks('another-folder') }
    const work = { kind: 'piece', title: 'Low tide', report: report('Low tide') } as const
    await another.works.keep({ ...work, document: { count: 1 } }, [soundOf(0)])
    await hears({ of: RAIN, wrong: ['it drags'] })
    expect(await lessonLines(another)).toHaveLength(1)
    vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000)
    const { text } = await callTool(keepVerdict, { of: 'low-tide@1', fine: ['it drags'] }, another)
    expect(text).toContain(stands('"it drags"', 'rainy-window', `${RAIN} in another folder`))
    // Nobody can say here that it is fine in that one, and nothing here is held to it.
    expect(await lessonLines(another)).toEqual([])
    const all = (await callTool(keepVerdict, {}, another)).text
    expect(all).not.toContain('no longer call wrong')
    expect(await lessonLines(host)).toHaveLength(1)
  })

  it('leaves in {} what whoever makes a piece is told of it, and that alone, in any talk', async () => {
    let left = 0
    for (let talk = 1; talk <= 80; talk += 1) {
      const { host } = await randomTalk(talk, 14)
      const said = await saidIn(host)
      const [all, ofOne] = [lessonsOf(said), lessonsOfOne(said)]
      // Under one code alone it is the same thing with that in front and without it.
      const mattersOf = (lessons: readonly Lesson[]): string[] =>
        [
          ...new Set(
            lessons.map(({ matter }) => matter.replace(/^words (?:timing|rooms)/, 'words ')),
          ),
        ].sort()
      for (const { name, kind } of await host.works.all()) {
        if (kind !== 'piece') continue
        const isOfIt = (its: Lesson): boolean =>
          its.kind === undefined && heardIn(its).some(({ of }) => of.startsWith(`${name}@`))
        const overview = [...all, ...ofOne].filter(isOfIt)
        const own = wrongIn(new Set([name]), said)
        expect({ talk, name, all: mattersOf(overview) }).toEqual({
          talk,
          name,
          all: mattersOf(own),
        })
      }
      left += ofOne.length
    }
    expect(left).toBeGreaterThan(10)
  })
})
