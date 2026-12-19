// What is made of a person's words: what they liked, turned down and called wrong
// in the pieces before, as whoever makes the next one is told it, and as {} tells
// it. The newest word on a thing is the one that is told. All of it is sent to
// the tool as a model sends it.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type TrialDocument } from '../listening/kept'
import { type ToolHost } from '../tools/host'
import { makeMusic } from '../tools/make-music'
import { digestOfDocument } from '../tools/records'
import { callTool } from '../tools/tool'
import { DISK, instrumentIn, PACKS } from './rejections-support'
import { readAssetsFromSource } from './support'
import { hostOf, libraryOf, markedWorks } from './tools-support'
import { HARBOUR, NAME, REEL, report, studio, TRIAL } from './verdicts-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const OWN = 'What they called wrong in this piece before:'
const KEPT = 'What they liked in this piece, to be kept:'
const LIKED = 'What they liked in others:'
/** The heads under which {} tells it. */
const ALL_LIKED = 'What they liked, the newest first:'
const NOT_LIKED = 'What they did not like in trials, the newest first:'
const NEVER = 'What they never want to hear again, the newest first:'

/** The lines under one head of an answer. */
const under = (text: string, head: string): string[] => {
  const [, after = ''] = text.split(`${head}\n`)
  const lines = after.split('\n')
  return lines.slice(
    0,
    lines.findIndex((line) => !line.startsWith('- ')),
  )
}

// --- Two versions of one piece ----------------------------------------------------------------------

describe('what they say of a version once they spoke of one that was made later', () => {
  const [FIRST, SECOND, THIRD] = [1, 2, 3].map((version) => `harbour-at-six@${version}`)
  const BASS = 'hidden_part: bass'
  /** All of them are made before anybody hears one, so the last of them is the newest. */
  const stands = (of: string, what: string, fine = BASS): string =>
    `What they called wrong in ${of}, which ${of.includes(' and ') ? 'were' : 'was'} made later, still stands: ${what}. If they mean the piece as a whole, send this as well: ${JSON.stringify({ of: THIRD, fine: [fine] })}.`
  const right = (of: string, what: string): string =>
    `They called ${what} fine in ${of}, which was made later. So the next version is held to it only where it is made from an older one.`

  /** Three versions of a piece, and somebody who hears one of them each evening. */
  async function evenings() {
    const its = studio()
    for (const version of [1, 2, 3]) {
      const sections = { A: { bars: version, play: { keys: 'C4:4' } } }
      const document = { title: HARBOUR.title, tempo: 240, parts: { keys: 'felt-piano' }, sections }
      await its.made(HARBOUR.title, HARBOUR, { document })
    }
    const from = async (name: string, change: JsonObject = { tempo: 200 }): Promise<string> =>
      (await callTool(makeMusic, { from: name, change, check: true }, its.host)).text
    return {
      ...{ ...its, from },
      own: async () => under(await its.before(HARBOUR.title), OWN),
      ownFrom: async (name: string) => under(await from(name), OWN),
    }
  }

  it('takes nothing off that one, says so with its name, and is told beside what stands there', async () => {
    const { hears, own } = await evenings()
    await hears({ of: SECOND, wrong: [BASS, 'the claps are late'] })
    const before = await own()
    expect(await hears({ of: FIRST, fine: [BASS] })).toEqual([
      `Kept for ${FIRST}.`,
      'They did not hear hidden_part of "bass", which the report said.',
      stands(SECOND, 'hidden_part of "bass"'),
    ])
    expect(await own()).toEqual([
      `- "${BASS}" of bass, last said of ${SECOND}, in ${FIRST} they called it fine, 1 render since`,
      `- "the claps are late" of harbour-at-six, last said of ${SECOND}, 1 render since`,
    ])
    expect(before).toEqual((await own()).map((line) => line.replace(/, in \S+ they.* fine/, '')))
    // Sent as it says it is off, and nothing is left to be told of the first one.
    expect(await hears({ of: THIRD, fine: [BASS] })).toEqual([
      `Kept for ${THIRD}.`,
      'They did not hear hidden_part of "bass", which the report said.',
      `That takes off the lesson from what they said of ${SECOND}: hidden_part of "bass".`,
    ])
    expect(await own()).toHaveLength(1)
  })

  it('is told of so in their own words too, and of the last of several that it takes nothing off', async () => {
    const { hears, own } = await evenings()
    const LATE = 'the claps are late'
    // They go by the order in which they were made, and not by that in which they were heard.
    for (const of of [THIRD, SECOND]) await hears({ of, wrong: [LATE] })
    const [, ...lines] = await hears({ of: FIRST, fine: [LATE], liked: ['the slow start'] })
    expect(lines).toEqual([stands(`${SECOND} and ${THIRD}`, `"${LATE}"`, LATE)])
    expect(await own()).toEqual([
      `- "${LATE}" of harbour-at-six, last said of ${THIRD}, in ${FIRST} they called it fine`,
    ])
    // So it is where they like it there, and the one that was made last before it is named.
    const [, line] = await hears({ of: SECOND, liked: [LATE] })
    expect(line).toBe(`That takes back what they said before: "${LATE}".`)
    expect(await own()).toEqual([
      `- "${LATE}" of harbour-at-six, last said of ${THIRD}, in ${SECOND} they called it fine`,
    ])
  })

  it('brings nothing back that they called fine in the later one, and says so', async () => {
    const { hears, own, told, reel } = await evenings()
    await hears({ of: SECOND, fine: [BASS, 'narrow'] })
    expect(await hears({ of: FIRST, wrong: [BASS] })).toEqual([
      `Kept for ${FIRST}.`,
      'The report was right about hidden_part of "bass".',
      right(SECOND, 'hidden_part of "bass"'),
      expect.stringContaining('A change that answers what is wrong goes to make_music'),
    ])
    expect(await own()).toEqual([])
    // An answer to a reel of the first one is on that one as well.
    await reel()
    expect(await hears({ of: NAME, yes: [2] })).toContain(right(SECOND, 'narrow (place 2)'))
    expect(await own()).toEqual([])
    // It is kept with what they heard, and counted.
    expect((await told({ of: FIRST })).join()).toContain(`Wrong: "${BASS}"`)
    expect(await told({})).toContain('- narrow: heard 1 time, not heard 1 time')
  })

  it('says none of it where they told the two apart in one message, or it was of the later one', async () => {
    const { hears, told, own } = await evenings()
    const said = 'the bass is gone in the second, and it was fine in the first'
    await hears({ of: SECOND, wrong: [BASS], said })
    const lines = [
      `Kept for ${FIRST}.`,
      'They did not hear hidden_part of "bass", which the report said.',
    ]
    expect(await told({ of: FIRST, fine: [BASS], said })).toEqual(lines)
    expect(await own()).toEqual([`- "${BASS}" of bass, last said of ${SECOND}, 1 render since`])
    // They spoke of each in turn: the one before was fine when they heard this one.
    await hears({ of: THIRD, wrong: [BASS] })
    expect(await own()).toEqual([`- "${BASS}" of bass, last said of ${THIRD}`])
  })

  it('says none of it where one message tells the two apart, also of what was said before that', async () => {
    const { hears, told } = await evenings()
    await hears({ of: SECOND, wrong: [BASS] })
    let said = 'something is still gone in the second, and the bass was fine in the first'
    await hears({ of: SECOND, wrong: ['hidden_part'], said })
    expect((await told({ of: FIRST, fine: [BASS], said })).join()).not.toContain('made later')
    // Where that is of somebody else, what they had said of this one stands and is told.
    said = 'the strings are gone in the second, and the bass was fine in the first'
    await hears({ of: SECOND, wrong: ['hidden_part: strings'], said })
    expect(await told({ of: FIRST, fine: [BASS], said })).toContain(
      stands(SECOND, 'hidden_part of "bass"'),
    )
    await hears({ of: SECOND, fine: ['hidden_part'] })
    said = 'the bass is there in the second, and it was gone in the first'
    await hears({ of: SECOND, fine: [BASS], said })
    expect((await told({ of: FIRST, wrong: [BASS], said })).join()).not.toContain('made later')
  })

  it('says nothing of one in between where one message tells the first from the last', async () => {
    const { hears, told } = await evenings()
    for (const of of [SECOND, THIRD]) await hears({ of, wrong: [BASS] })
    const said = 'the bass is still gone in the third, and it was fine in the first'
    await hears({ of: THIRD, wrong: [BASS], said })
    expect((await told({ of: FIRST, fine: [BASS], said })).join()).not.toContain('made later')
  })

  it('still names one that was made after both that one message has as fine', async () => {
    const { hears, told } = await evenings()
    await hears({ of: THIRD, wrong: [BASS] })
    const said = 'the bass was fine in the first one, and in the second'
    await hears({ of: SECOND, fine: [BASS], said })
    expect(await told({ of: FIRST, fine: [BASS], said })).toContain(
      stands(THIRD, 'hidden_part of "bass"'),
    )
  })

  it('says nothing of the later one that had it right where one after that has it wrong again', async () => {
    const { hears, own } = await evenings()
    await hears({ of: SECOND, fine: [BASS] })
    await hears({ of: THIRD, wrong: [BASS] })
    expect((await hears({ of: FIRST, wrong: [BASS] })).join()).not.toContain('they called')
    expect(await own()).toEqual([`- "${BASS}" of bass, last said of ${THIRD}`])
  })

  it('says nothing of the later one that they called fine and wrong since, also at one place', async () => {
    const { hears, own, reel } = await evenings()
    await hears({ of: SECOND, fine: ['narrow'] })
    await hears({ of: SECOND, wrong: ['narrow'] })
    const at = { seconds: 3, section: 'bridge', bar: 2 }
    await reel({ ...REEL, places: [{ ...REEL.places[1], number: 1, at }] })
    expect((await hears({ of: NAME, yes: [1] })).join()).not.toContain('made later')
    expect((await own())[0]).toContain(`last said of ${SECOND}`)
  })

  it('says nothing of it either where they heard it there since at one of its places', async () => {
    const { made, hears, reel } = studio()
    const at = [{ seconds: 3 }, { seconds: 33 }]
    const remarks = HARBOUR.remarks.map((its) => (its.code === 'narrow' ? { ...its, at } : its))
    for (const version of [1, 2]) {
      const document = { title: HARBOUR.title, version }
      await made(HARBOUR.title, { ...HARBOUR, remarks }, { document })
    }
    await hears({ of: SECOND, fine: ['narrow'] })
    await reel({ ...REEL, of: SECOND })
    await hears({ of: NAME, yes: [2] })
    expect((await hears({ of: FIRST, wrong: ['narrow'] })).join()).not.toContain('made later')
  })

  it('brings nothing back of whoever it is where the later one is fine by a code alone', async () => {
    const { hears, own } = await evenings()
    await hears({ of: SECOND, fine: ['hidden_part'] })
    // No report says it of that one, and the code alone is on it all the same.
    expect(await hears({ of: FIRST, wrong: ['hidden_part: lead'] })).toContain(
      right(SECOND, 'hidden_part of "lead"'),
    )
    expect(await own()).toEqual([])
  })

  it('names the one that was made last of those that had it right, whichever they spoke of last', async () => {
    const { hears, own } = await evenings()
    await hears({ of: THIRD, wrong: [BASS] })
    for (const of of [SECOND, FIRST]) await hears({ of, fine: [BASS] })
    expect(await own()).toEqual([
      `- "${BASS}" of bass, last said of ${THIRD}, in ${SECOND} they called it fine`,
    ])
  })

  it('counts for what is made from that very one, whatever they called fine in a later one', async () => {
    const { hears, own, ownFrom } = await evenings()
    const [LATE, CODED] = ['the claps are late', 'timing: the claps are late']
    await hears({ of: SECOND, fine: [BASS, LATE] })
    await hears({ of: FIRST, wrong: [BASS, LATE] })
    const last = `last said of ${FIRST}, in ${SECOND} they called it fine`
    const both = [`- "${BASS}" of bass, ${last}`, `- "${LATE}" of harbour-at-six, ${last}`]
    expect(await ownFrom(FIRST)).toEqual(both)
    for (const later of [SECOND, THIRD, 'harbour-at-six']) expect(await ownFrom(later)).toEqual([])
    expect(await own()).toEqual([])
    // It is no other where they put it better of a later one, and where they call it wrong in that one.
    await hears({ of: SECOND, wrong: [CODED] })
    expect(await ownFrom(FIRST)).toEqual([
      `- "${CODED}" of claps, last said of ${SECOND}, which this one is not made from, and before that of ${FIRST}`,
      both[0],
    ])
    await hears({ of: SECOND, fine: [CODED] })
    expect(await ownFrom(FIRST)).toEqual(both)
    // They take it back of that very one with a word on that one alone.
    await hears({ of: FIRST, fine: [BASS, LATE] })
    expect(await ownFrom(FIRST)).toEqual([])
  })

  it('counts so where they spoke of each in turn as well, and for one between the two', async () => {
    const { hears, from, own, ownFrom } = await evenings()
    await hears({ of: FIRST, wrong: [BASS] })
    await hears({ of: SECOND, liked: ['the slow start'] })
    await hears({ of: THIRD, fine: [BASS] })
    const line = `- "${BASS}" of bass, last said of ${FIRST}, not said again of ${SECOND}, in ${THIRD} they called it fine`
    expect(await ownFrom(FIRST)).toEqual([line])
    expect(await ownFrom(SECOND)).toEqual([`${line}, 1 render since`])
    expect([...(await ownFrom(THIRD)), ...(await own())]).toEqual([])
    // A draft of a change to it is made from it as well.
    expect(await from(FIRST, { tempo: 'quick' })).toContain('Nothing was made')
    expect(await ownFrom('harbour-at-six@draft')).toEqual([line])
    // Under another title it is another piece, and what they said of that is not said of this one.
    expect(await from(FIRST, { title: 'Rain' })).not.toContain(OWN)
  })

  it('names nothing as right of which a part is still wrong', async () => {
    const { hears, own } = await evenings()
    await hears({ of: SECOND, wrong: ['hidden_part'] })
    await hears({ of: FIRST, fine: ['hidden_part: strings'] })
    expect(await own()).toEqual([
      `- "hidden_part" of bass and strings, last said of ${SECOND}, 1 render since`,
    ])
    await hears({ of: FIRST, fine: [BASS] })
    expect((await own())[0]).toContain(`in ${FIRST} they called it fine`)
  })
})

describe('what they say of the pieces of a set, each of which has a number in its title', () => {
  const BASS = 'hidden_part: bass'

  it('is not older than what they said of one with a higher number', async () => {
    const { made, hears, before } = studio()
    const make = (number: number) =>
      made(`Study ${number}`, report(`Study ${number}`, { problems: HARBOUR.problems }))
    for (const number of [1, 2, 3, 4]) await make(number)
    await hears({ of: 'study-4@1', fine: [BASS], wrong: ['the bells'] })
    await hears({ of: 'study-1@1', wrong: [BASS] })
    await make(1)
    const lines = await hears({ of: 'study-1@2', wrong: [BASS], liked: ['the bells'] })
    expect(lines.join('\n')).not.toContain('made later')
    const text = await before('Study 1')
    expect(under(text, OWN)).toEqual([`- "${BASS}" of bass, last said of study-1@2`])
    expect(under(text, KEPT)).toEqual(['- study-1@2: "the bells"'])
  })

  it('stands where one message has it wrong in one and fine in another, and is not called silence', async () => {
    const { made, hears, told, before } = studio()
    for (const title of ['Study 1', 'Study 2']) {
      await made(title, report(title, { problems: HARBOUR.problems }))
    }
    const said = 'the bass is gone in the first, and it is fine in the second'
    await hears({ of: 'study-1@1', wrong: [BASS], said })
    await told({ of: 'study-2@1', fine: [BASS], said })
    expect(under(await before('Study 1'), OWN)).toEqual([
      `- "${BASS}" of bass, last said of study-1@1`,
    ])
  })
})

describe('what they liked in one version', () => {
  const [FIRST, SECOND, THIRD] = [1, 2, 3].map((version) => `harbour-at-six@${version}`)

  it('is not to be kept once they call the very same wrong in one that was made later', async () => {
    const its = studio()
    for (const version of [1, 2, 3]) {
      await its.made(HARBOUR.title, HARBOUR, { document: { title: HARBOUR.title, version } })
    }
    const { hears, told, before } = its
    /** The likings that the next version is told, and those that another piece is told. */
    const liked = async (): Promise<string[][]> => [
      under(await before(HARBOUR.title), KEPT),
      under(await before('Rain'), LIKED),
    ]
    const [hush, start] = [`- ${FIRST}: "the hush"`, `- ${FIRST}: "the slow start"`]
    await hears({ of: FIRST, liked: ['the slow start', 'the hush'] })
    expect(await liked()).toEqual([
      [hush, start],
      [hush, start],
    ])
    await hears({ of: SECOND, wrong: ['The hush!', 'timing: the slow start'] })
    expect(await liked()).toEqual([[start], [start]])
    expect((await told({ of: FIRST })).join()).toContain('"the hush"')
    // So it is once that has its code in front, as the answer asks for.
    await hears({ of: SECOND, wrong: ['material: the hush'] })
    expect(await liked()).toEqual([[start], [start]])
    // Said of the older one after that, it is as it was: the later one counts.
    await hears({ of: FIRST, liked: ['the hush'] })
    expect(await liked()).toEqual([[start], [start]])
    await hears({ of: THIRD, liked: ['the hush'] })
    expect(await liked()).toEqual([
      [`- ${THIRD}: "the hush"`, start],
      [`- ${THIRD}: "the hush"`, start],
    ])
  })

  it('is to be kept in what is made from that very one, whatever they called wrong in a later one', async () => {
    const its = studio()
    for (const bars of [1, 2]) {
      const sections = { A: { bars, play: { keys: 'C4:4' } } }
      const document = { title: HARBOUR.title, tempo: 240, parts: { keys: 'felt-piano' }, sections }
      await its.made(HARBOUR.title, HARBOUR, { document })
    }
    const kept = async (from: string): Promise<string[]> => {
      const next = { from, change: { tempo: 200 }, check: true }
      return under((await callTool(makeMusic, next, its.host)).text, KEPT)
    }
    await its.hears({ of: FIRST, liked: ['the hush'] })
    await its.hears({ of: SECOND, wrong: ['the hush'] })
    expect(await kept(FIRST)).toEqual([`- ${FIRST}: "the hush"`])
    expect(await kept(SECOND)).toEqual([])
    await its.hears({ of: FIRST, wrong: ['the hush'] })
    expect(await kept(FIRST)).toEqual([])
  })

  it('is told again once they take back what they called wrong', async () => {
    const its = studio()
    for (const version of [1, 2]) {
      await its.made(HARBOUR.title, HARBOUR, { document: { title: HARBOUR.title, version } })
    }
    await its.hears({ of: FIRST, liked: ['the hush'] })
    await its.hears({ of: SECOND, wrong: ['the hush'] })
    expect(await its.before(HARBOUR.title)).not.toContain(KEPT)
    await its.hears({ of: SECOND, fine: ['the hush'] })
    expect(under(await its.before(HARBOUR.title), KEPT)).toEqual([`- ${FIRST}: "the hush"`])
  })
})

// --- The sounds of a trial ----------------------------------------------------------------------------

/** What a trial has of each sound, and how it is told once they spoke of it. */
const OF = 'trial-of-chords@1'
const inTrial = (name: string, words?: string, of = OF): string =>
  `"${name}", as chords, in ${of}${words === undefined ? '' : `: "${words}"`}`

/** The likings that the next piece is told, and those that {} tells. */
const likings = async ({ before, told }: ReturnType<typeof studio>): Promise<string[][]> => [
  under(await before(), LIKED),
  under(`${(await told({})).join('\n')}\n`, ALL_LIKED),
]

describe('a sound that they liked in a trial, and never want to hear again', () => {
  const [PIANO, GLASS] = [`- ${inTrial('Felt Piano', 'warm')}`, `- ${inTrial('Slow glass')}`]

  it('is told as liked to nobody, until it is offered again', async () => {
    const its = studio()
    const { trial, hears, told } = its
    await trial()
    await hears({ of: OF, liked: ['1: warm', '2'] })
    expect(await likings(its)).toEqual([
      [GLASS, PIANO],
      [GLASS, PIANO],
    ])
    await hears({ reject: ['felt-piano'], said: 'never again' })
    expect(await likings(its)).toEqual([[GLASS], [GLASS]])
    expect(under(`${(await told({})).join('\n')}\n`, NEVER)).toHaveLength(1)
    // It is kept all the same, as they said it.
    expect((await told({ of: OF })).join()).toContain('1, "Felt Piano" ("warm")')
    await hears({ allow: ['felt-piano'] })
    expect(await likings(its)).toEqual([
      [GLASS, PIANO],
      [GLASS, PIANO],
    ])
  })

  /** Sounds of a person's own, some of which lie in one folder, and an instrument with one of its presets. */
  async function ownTrial(): Promise<{ readonly host: ToolHost; readonly trial: TrialDocument }> {
    const library = libraryOf({ [PACKS]: DISK[PACKS] })
    const { hits } = await library.search({ limit: Infinity })
    const idOf = (name: string): string =>
      hits.find(({ entry }) => entry.name === name)?.entry.id ?? `no ${name}`
    const keys = await instrumentIn(library, 'Piano')
    const sounds = [
      { id: 'felt-piano', preset: 'Felt', name: 'Felt Piano: Felt' },
      { id: 'felt-piano', preset: 'Hall', name: 'Felt Piano: Hall' },
      { id: idOf('Kick 1'), name: 'Kick 1' },
      { id: idOf('Kick 2'), name: 'Kick 2' },
      { id: idOf('Kick Round'), name: 'Kick Round' },
      { id: keys, name: 'Piano' },
    ].map((its, index) => ({ number: index + 1, ...its }))
    return { host: hostOf({ library, works: markedWorks() }), trial: { ...TRIAL, sounds } }
  }

  it.each<readonly [string, readonly JsonObject[], readonly number[]]>([
    [
      'an instrument with all of its presets',
      [{ reject: ['felt-piano'], whole: 'instrument' }],
      [3, 4, 5, 6],
    ],
    ['an instrument as it comes, which is one of them', [{ reject: ['1'] }], [2, 3, 4, 5, 6]],
    ['its series', [{ of: OF, reject: ['3'], whole: 'series' }], [1, 2, 5, 6]],
    ['its folder', [{ of: OF, reject: ['3'], whole: 'folder' }], [1, 2, 6]],
    [
      'its folder but for one that may be offered again',
      [
        { of: OF, reject: ['3'], whole: 'folder' },
        { of: OF, allow: ['5'] },
      ],
      [1, 2, 5, 6],
    ],
    ['an instrument of their own', [{ of: OF, reject: ['6'] }], [1, 2, 3, 4, 5]],
  ])('is looked up as a part of a piece is, by %s', async (_, calls, left) => {
    const { host, trial } = await ownTrial()
    const its = studio(host)
    await its.trial(trial)
    await its.hears({ of: OF, liked: trial.sounds.map(({ number }) => String(number)) })
    for (const call of calls) await its.hears({ of: OF, ...call })
    const [, all] = await likings(its)
    const names = trial.sounds.filter(({ number }) => left.includes(number)).map(({ name }) => name)
    expect(all).toEqual(names.reverse().map((name) => `- ${inTrial(name)}`))
    const [next] = await likings(its)
    expect(next.slice(0, 3)).toEqual(all.slice(0, 3))
  })

  it('is looked up once for all of them', async () => {
    const its = studio()
    const { trial, hears, told, before, host } = its
    await trial()
    await hears({ reject: ['sub-bass'] })
    const reads = vi.spyOn(host.records ?? expect.fail(), 'all')
    const looksIn = async (tell: () => Promise<unknown>): Promise<number> => {
      reads.mockClear()
      await tell()
      return reads.mock.calls.filter(([kind]) => kind === 'rejections').length
    }
    await hears({ of: OF, liked: ['1'] })
    const [one, all] = [await looksIn(before), await looksIn(() => told({}))]
    await hears({ of: OF, liked: ['1', '2', '3', '4'] })
    expect([await looksIn(before), await looksIn(() => told({}))]).toEqual([one, all])
    expect(all).toBe(1)
  })
})

describe('the answer to a liking of a sound that they never wanted to hear again', () => {
  const plays = 'A part plays it with {"sound":"felt-piano"}.'
  const liked = 'They liked 1, "Felt Piano", as chords.'

  it('says that it stays out and why, and how it is offered again', async () => {
    const { trial, hears, told } = studio()
    await trial()
    await hears({ reject: ['felt-piano'], said: 'never again' })
    expect(await hears({ of: OF, said: 'oh, the first is lovely', liked: ['1', '2'] })).toEqual([
      `Kept for ${OF}.`,
      `${liked} It was rejected ("never again"), and is still left out. Only if they say that it may come back does keep_verdict {"allow":["felt-piano"]} offer it again.`,
      'They liked 2, "Slow glass", as chords. A part plays it with {"sound":"dyad","preset":"Slow glass"}.',
    ])
    // A liking does not lift it.
    expect(under(`${(await told({})).join('\n')}\n`, NEVER)).toHaveLength(1)
    await hears({ allow: ['felt-piano'] })
    expect((await hears({ of: OF, liked: ['1'] }))[1]).toBe(`${liked} ${plays}`)
  })

  it('goes by what is so once the whole call is kept', async () => {
    const { trial, hears } = studio()
    await trial()
    await hears({ of: OF, liked: ['1'] })
    // What they liked before and turn down now needs no word on that.
    const [, ...lines] = await hears({ of: OF, said: 'too much of it', reject: ['felt-piano'] })
    expect(lines.join()).not.toContain('liked')
    const [, first] = await hears({ of: OF, liked: ['1'], allow: ['felt-piano'] })
    expect(first).toBe(`${liked} ${plays}`)
  })

  it('says that what they did not like is still offered only where some of it is', async () => {
    const { trial, hears } = studio()
    await trial()
    await hears({ reject: ['felt-piano'], said: 'never again' })
    const lines = [`Kept for ${OF}.`, 'They did not like 1, "Felt Piano", as chords.']
    expect(await hears({ of: OF, wrong: ['1'] })).toEqual(lines)
    expect(await hears({ of: OF, wrong: ['1', '2'] })).toEqual([
      ...lines,
      'They did not like 2, "Slow glass", as chords.',
      'What they did not like is still offered: "reject" is for what they never want again.',
    ])
  })

  it('says of one that a model turned down that the person did not, and how that is taken back', async () => {
    const library = libraryOf({ [PACKS]: DISK[PACKS] })
    const [{ entry }] = (await library.search({ named: 'Dumpster', limit: 1 })).hits
    await library.correct(entry.id, { by: 'model', rejected: 'a lot of noise' })
    const its = studio(hostOf({ library, works: markedWorks() }))
    await its.trial({ ...TRIAL, sounds: [{ number: 1, id: entry.id, name: 'Dumpster' }] })
    expect(await its.hears({ of: OF, liked: ['1'] })).toEqual([
      `Kept for ${OF}.`,
      `They liked 1, "Dumpster", as chords. It was rejected (a model said "a lot of noise"), and is still left out. label_sound {"sound":"${entry.id}","rejected":null} takes that back.`,
    ])
    // It is not among what they never want to hear again, and the piece would play what is left out.
    expect(await likings(its)).toEqual([[], [`- ${inTrial('Dumpster')}`]])
  })
})

describe('what they did not like in a trial', () => {
  const [PIANO, BELLS] = [inTrial('Felt Piano', 'a funeral'), inTrial('Bells, low')]
  const disliked = async ({ told }: ReturnType<typeof studio>): Promise<string[]> =>
    under(`${(await told({})).join('\n')}\n`, NOT_LIKED)

  it('is told by {} beside what they liked, with their words on all of it', async () => {
    const its = studio()
    await its.trial()
    await its.hears({ of: OF, liked: ['2'], wrong: ['3', '1: a funeral', 'they all wobble'] })
    expect(await disliked(its)).toEqual([`- ${PIANO}`, `- ${BELLS}`, `- ${OF}: "they all wobble"`])
    // The last word on each counts, in whichever trial that is said.
    await its.trial({ ...TRIAL, sounds: TRIAL.sounds.slice(0, 1) })
    await its.hears({ of: 'trial-of-chords@2', liked: ['1'] })
    await its.hears({ of: OF, liked: ['They all wobble!'] })
    expect(await disliked(its)).toEqual([`- ${BELLS}`])
    // One that they never want to hear again stands under that, and not here as well.
    await its.hears({ of: OF, wrong: ['1: a funeral'] })
    await its.hears({ reject: ['felt-piano'] })
    expect(await disliked(its)).toEqual([`- ${BELLS}`])
  })

  it('is told to whoever makes a piece in which a part plays that very sound as the same', async () => {
    const { trial, hears, before } = studio()
    await trial()
    await trial({ ...TRIAL, title: 'Trial of a bass', as: 'bass' })
    await hears({ of: OF, liked: ['2'], wrong: ['1: a funeral'] })
    await hears({ of: 'trial-of-a-bass@1', wrong: ['1: too thin'] })
    const line = `They did not like ${PIANO}`
    const text = await before()
    expect(text).toContain(`\n${line}\n${LIKED}\n- ${inTrial('Slow glass')}\n`)
    expect(text).not.toContain('too thin')
    // An instrument as it comes is one of its presets, and none of the others.
    const keys = (over: JsonObject): JsonObject => ({ keys: { sound: 'felt-piano', ...over } })
    expect(await before('Rain', keys({ preset: 'Felt' }))).toContain(line)
    expect(await before('Rain', keys({ preset: 'Hall' }))).not.toContain('did not like')
    expect(await before('Rain', keys({ role: 'pad' }))).not.toContain('did not like')
    const beside = { ...keys({ role: 'pad' }), chords: { sound: 'organ', role: 'chords' } }
    expect(await before('Rain', beside)).not.toContain('did not like')
    expect(await before('Rain', keys({ role: 'bass' }))).toContain('too thin')
    // It is no rejection. Once it is one, that is told in its place.
    expect(text).not.toContain('never to hear')
    await hears({ reject: ['felt-piano'], said: 'never again' })
    const after = await before()
    expect(after).toContain('They asked never to hear this again')
    expect(after).not.toContain('did not like')
  })

  it('is told of three at most, the newest first, and how many more there are', async () => {
    const its = studio()
    const { trial, hears, before } = its
    const names = ['Felt', 'Bare', 'Intimate', 'Hall', 'Lean']
    const presets = names.map((preset, n) => ({ number: n + 1, id: 'felt-piano', preset }))
    await trial({ ...TRIAL, sounds: presets.map((its) => ({ ...its, name: its.preset })) })
    for (const number of ['1', '2', '3', '4', '5']) await hears({ of: OF, wrong: [number] })
    const parts = Object.fromEntries(
      names.map((preset, n) => [`keys${n}`, { sound: 'felt-piano', preset, role: 'chords' }]),
    )
    const lines = (await before('Rain', parts)).split('\n')
    const from = lines.findIndex((line) => line.startsWith('They did not like'))
    const newest = ['Lean', 'Hall', 'Intimate'].map((name) => inTrial(name))
    expect(lines.slice(from, from + 5)).toEqual([
      ...newest.map((each) => `They did not like ${each}`),
      '- and 2 more',
      '',
    ])
    expect(await disliked(its)).toEqual([...newest.map((each) => `- ${each}`), '- and 2 more'])
  })
})

describe('what they said of something made here, of which another one has the name by now', () => {
  it('is of the one that they heard', async () => {
    const its = studio()
    const { name, document } = await its.made('Door', report('Door'), { kind: 'sound' })
    const digests = [digestOfDocument(document), 'of one that was thrown away']
    const sounds = digests.map((digest, n) => ({
      ...{ number: n + 1, id: name, digest, name: `Door ${n + 1}` },
    }))
    await its.trial({ ...TRIAL, as: 'effect', sounds })
    const inAny = ({ number }: { number: number }) =>
      inTrial(`Door ${number}`).replace('chords', 'effect')
    const [here, gone] = sounds.map(inAny)
    /** What whoever makes a piece is told in which a part plays the one that is here. */
    const next = (): Promise<string> =>
      its.before('Rain', { door: { sound: name, role: 'effect' } })
    const disliked = async (): Promise<string[]> =>
      (await next()).split('\n').filter((line) => line.startsWith('They did not like'))
    await its.hears({ of: OF, wrong: ['2'] })
    expect(await disliked()).toEqual([])
    await its.hears({ of: OF, wrong: ['1'] })
    expect(await disliked()).toEqual([`They did not like ${here}`])
    await its.hears({ of: OF, liked: ['1', '2'] })
    // A word on the one is none on the other.
    expect((await likings(its))[1]).toEqual([`- ${gone}`, `- ${here}`])
    await its.hears({ reject: [name] })
    expect((await likings(its))[1]).toEqual([`- ${gone}`])
    expect(under(await next(), LIKED)).toEqual([`- ${gone}`])
  })
})

describe('what they liked in a blind reel', () => {
  it('is told to nobody who makes a piece, since the place can be the one that was spoilt', async () => {
    const { made, blindReel, reel, hears, told, before } = studio()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    await hears({ of: NAME, liked: ['the lead far away'], yes: [3], no: [1] })
    const nobody = async (): Promise<void> => {
      expect(await before(HARBOUR.title)).not.toContain('What they liked')
      expect(await before()).not.toContain('What they liked')
    }
    await nobody()
    await hears({ of: NAME, no: [2] })
    await nobody()
    expect(under(`${(await told({})).join('\n')}\n`, ALL_LIKED)).toEqual([
      `- ${NAME}: "the lead far away"`,
    ])
    // One that is not blind has nothing in it that is not so in the piece.
    await reel()
    await hears({ of: 'reel-of-harbour-at-six@2', liked: ['the way it opens'] })
    expect(under(await before(HARBOUR.title), KEPT)).toEqual([
      '- reel-of-harbour-at-six@2: "the way it opens"',
    ])
  })
})
