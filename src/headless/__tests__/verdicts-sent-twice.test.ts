// A program sends a call again where its answer was lost, and a model repeats
// itself. What a person said once is then kept and counted once, and the answer
// is the one that was lost.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { BALANCE_BANDS } from '../report'
import { trackOf } from '../report/profile'
import { keepVerdict } from '../tools/keep-verdict'
import { asTold, keepBeside, profileRecord } from '../tools/profiles'
import { memoryRecords, type RecordKind, type Records } from '../tools/records'
import { callTool } from '../tools/tool'
import { markedWorks } from './tools-support'
import { BLIND, HARBOUR, NAME, REEL, report, studio } from './verdicts-support'
import { soundOf } from './works-cases'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const OF = 'harbour-at-six@1'
const TRIED = 'trial-of-chords@1'

/** Somebody who has heard a piece, places of it by their numbers, and a few sounds one after another. */
async function heard() {
  const its = studio()
  await its.made(HARBOUR.title, HARBOUR)
  await its.reel()
  await its.trial()
  /** The same call twice, so many milliseconds after each other. */
  const twice = async (args: JsonObject, after = 1000): Promise<[string[], string[]]> => {
    const first = await its.told(args)
    vi.setSystemTime(Date.now() + after)
    return [first, await its.told(args)]
  }
  return { ...its, twice }
}

/** Several calls, none of which waits for the answer to another. Each comes a millisecond later: what is the same to the millisecond is one record by chance. */
const atOnce = (
  { told }: Pick<ReturnType<typeof studio>, 'told'>,
  ...calls: readonly JsonObject[]
): Promise<string[][]> =>
  Promise.all(
    calls.map((args) => {
      vi.setSystemTime(Date.now() + 1)
      return told(args)
    }),
  )

/** Records that can say which there are without a look into any, as those on a disk can. `all` is asked in the place of theirs. */
const listing = (records: Records, all: Records['all'] = records.all): Records => ({
  ...records,
  list: async (kind) => (await records.all(kind)).map(({ name }) => name),
  all,
})

/** What they can say in one call. */
const CALLS: readonly [string, JsonObject][] = [
  ['of a piece', { of: OF, said: 'mind the claps', liked: ['the groove'], wrong: ['late claps'] }],
  ['with a code that the report had', { of: OF, wrong: ['hidden_part: bass'], fine: ['narrow'] }],
  ['with nothing but their words', { of: OF, said: 'nice' }],
  ['on the places of a reel', { of: NAME, yes: [1], no: [2], unsure: [3] }],
  ['on a reel, in words', { of: NAME, wrong: ['it is dull'] }],
  ['on what was tried', { of: TRIED, liked: ['2: like rain'], wrong: ['4', 'all too soft'] }],
]

describe('the same call twice in a row', () => {
  it.each(CALLS)('is one, and has one answer: %s', async (_, args) => {
    const { twice, kept, score } = await heard()
    const [first, second] = await twice(args)
    expect(await kept()).toHaveLength(1)
    expect(second).toEqual(first)
    const once = await heard()
    await once.told(args)
    expect(await score()).toEqual(await once.score())
  })

  it('is said once', async () => {
    const { twice, lessons } = await heard()
    await twice({ of: OF, said: 'the claps come late', wrong: ['late claps'] })
    expect(await lessons()).toEqual(['"late claps" of harbour-at-six, said once.'])
  })

  it('takes back what it took back the first time, and says so again', async () => {
    const { hears, twice, kept } = await heard()
    await hears({ of: OF, wrong: ['late claps'] })
    const [first, second] = await twice({ of: OF, fine: ['late claps'] })
    expect(first).toContain('That takes back what they said before: "late claps".')
    expect(second).toEqual(first)
    expect(await kept()).toHaveLength(2)
  })

  it('tells once more what the places of a blind reel were, and counts their answers once', async () => {
    const its = studio()
    await its.made(HARBOUR.title, HARBOUR)
    await its.blindReel(undefined, BLIND)
    await its.told({ of: NAME, no: [1], wrong: ['it hums'] })
    const args = { of: NAME, yes: [2, 3], wrong: ['hidden_part: strings'] }
    const first = await its.told(args)
    expect(first.join('\n')).toContain('spoilt')
    const [before, score] = [await its.kept(), await its.score()]
    expect(await its.told(args)).toEqual(first)
    expect(await its.kept()).toEqual(before)
    expect(await its.score()).toEqual(score)
  })

  it('is one where something was said of another thing meanwhile', async () => {
    const { made, told, kept } = await heard()
    await made('Rain')
    const args = { of: OF, wrong: ['late claps'] }
    for (const each of [args, { of: 'rain@1', said: 'nice' }, args]) await told(each)
    expect((await kept()).map(({ of }) => of)).toEqual([OF, 'rain@1'])
  })

  it('is one where something was said of what has its name in another folder meanwhile', async () => {
    const { host, told, kept } = await heard()
    const there = studio({ ...host, works: markedWorks('another-one') })
    await there.made(HARBOUR.title, HARBOUR, { document: { title: HARBOUR.title } })
    const args = { of: OF, wrong: ['late claps'] }
    for (const tell of [told, there.told, told]) await tell(args)
    expect((await kept()).map(({ folder }) => folder)).toEqual(['this-folder', 'another-one'])
  })

  /** The folder of what somebody bounced, with a path that is longer than any name of a work. */
  const FOLDER = `/home/ada/${'Bounces for the label/'.repeat(4)}`
  const [ONE, TWO] = ['lib:aaaabbbbcccc', 'lib:ddddeeeeffff']
  it.each<[string, readonly [string, string][], number]>([
    [
      'one where another file of the same folder was heard meanwhile',
      [
        ['First.wav', ONE],
        ['Second.wav', TWO],
      ],
      2,
    ],
    [
      'one where another file was heard meanwhile that lay at its place',
      [
        ['Mix.wav', ONE],
        ['Mix.wav', TWO],
      ],
      2,
    ],
    [
      'said again where they spoke of the same file at another place meanwhile',
      [
        ['Mix.wav', ONE],
        ['Mix 2.wav', ONE],
      ],
      3,
    ],
  ])('is %s', async (_, files, count) => {
    const { reel, told, kept } = studio()
    for (const [n, [file, digest]] of files.entries()) {
      const cutFrom = { kind: 'file', digest } as const
      await reel({ ...REEL, title: `Reel ${'ab'[n]}`, of: `${FOLDER}${file}`, cutFrom })
    }
    const [one, other] = ['reel-a@1', 'reel-b@1'].map((of) => ({ of, yes: [1] }))
    for (const each of [one, other, one]) await told(each)
    expect(await kept()).toHaveLength(count)
  })

  it('is one where its report was told beside recordings meanwhile', async () => {
    const { host, made, told, kept } = studio()
    const whole = { ...HARBOUR.whole, balance: BALANCE_BANDS.map(() => 0) }
    const rain = await made('Rain', report('Rain', { whole }))
    const args = { of: 'rain@1', said: 'nice' }
    await told(args)
    const [title, tracks] = ['Late nights', [-12, -10].map((loudness) => ({ ...whole, loudness }))]
    await host.records?.keep(
      'profiles',
      title,
      profileRecord({ title, tracks: tracks.map(trackOf) }),
    )
    await keepBeside(rain, title, host)
    expect((await asTold(rain, host)).profile?.title).toBe(title)
    await told(args)
    expect(await kept()).toHaveLength(1)
  })

  it('is one within twenty seconds, and two from there on', async () => {
    const args = { of: OF, wrong: ['late claps'] }
    const close = await heard()
    await close.twice(args, 19_999)
    expect(await close.kept()).toHaveLength(1)
    const later = await heard()
    await later.twice(args, 20_000)
    expect(await later.kept()).toHaveLength(2)
    // A clock that was set back says no more than one that goes on.
    for (const [after, count] of [
      [-5000, 1],
      [-60_000, 2],
    ]) {
      const back = await heard()
      await back.twice(args, after)
      expect(await back.kept()).toHaveLength(count)
    }
  })
})

describe('two calls of one moment, neither of which waits for the other', () => {
  it.each(CALLS)('are one where they say the same, and have one answer: %s', async (_, args) => {
    const [both, once] = [await heard(), await heard()]
    const answers = await atOnce(both, args, args)
    expect(await both.kept()).toHaveLength(1)
    const alone = await once.told(args)
    expect(answers).toEqual([alone, alone])
    expect(await both.score()).toEqual(await once.score())
  })

  it('come one after the other where they say something else, and the second knows of the first', async () => {
    const { told, kept, lessons } = await heard()
    const calls = ['wrong', 'fine'].map((list) => ({ of: OF, [list]: ['late claps'] }))
    const [, second] = await atOnce({ told }, ...calls)
    expect(second).toContain('That takes back what they said before: "late claps".')
    expect((await kept()).map(({ turn }) => turn)).toEqual([1, 2])
    expect(await lessons()).toEqual([])
  })

  it('come one after the other also where the first is kept while the second reads what there was', async () => {
    const { host, told, kept } = await heard()
    const { records = memoryRecords() } = host
    let first: Promise<string[]> | undefined
    const slow = listing(records, async (kind) => {
      const all = await records.all(kind)
      await (first ??= told({ of: OF, wrong: ['late claps'] }))
      return all
    })
    const answer = await studio({ ...host, records: slow }).told({ of: OF, fine: ['late claps'] })
    expect(answer).toContain('That takes back what they said before: "late claps".')
    expect((await kept()).map(({ turn }) => turn)).toEqual([1, 2])
  })

  it('are one where the first was given up before its turn came, however long it was until the second', async () => {
    const { host, told, kept } = await heard()
    const args = { of: OF, wrong: ['late claps'] }
    const givenUp = new AbortController()
    const first = callTool(keepVerdict, args, host, { signal: givenUp.signal })
    givenUp.abort(new Error('enough'))
    vi.setSystemTime(Date.now() + 60_000)
    await Promise.all([expect(first).rejects.toThrow('enough'), told(args)])
    expect(await kept()).toHaveLength(1)
  })

  it('leave what they said of a blind reel as it is where one comes after the other', async () => {
    const reel = async () => {
      const its = studio()
      await its.made(HARBOUR.title, HARBOUR)
      await its.blindReel(undefined, BLIND)
      return its
    }
    const calls: readonly JsonObject[] = [
      { of: NAME, yes: [3], wrong: ['hidden_part: strings', 'far_part: lead'] },
      { of: NAME, no: [1, 2], wrong: ['late claps'] },
    ]
    const [both, inTurn] = [await reel(), await reel()]
    const answers = await atOnce(both, ...calls)
    const one = await inTurn.told(calls[0])
    expect(answers).toEqual([one, await inTurn.told(calls[1])])
    const said = async ({ kept }: Pick<typeof both, 'kept'>) =>
      (await kept()).map(({ turn, labels, blind }) => ({ turn, labels, blind }))
    expect(await said(both)).toEqual(await said(inTurn))
  })
})

describe('a call that nobody says anything beside', () => {
  it('reads all that was said before once', async () => {
    const { host } = await heard()
    const { records = memoryRecords() } = host
    const read: RecordKind[] = []
    const counted = listing(records, (kind) => {
      read.push(kind)
      return records.all(kind)
    })
    await studio({ ...host, records: counted }).told({ of: OF, wrong: ['late claps'] })
    expect(read.filter((kind) => kind === 'verdicts')).toHaveLength(1)
  })
})

describe('two calls that are not the same', () => {
  const SAID = { of: OF, said: 'hm', liked: ['the groove'], wrong: ['late claps'] }
  const PLACES = { of: NAME, yes: [1], no: [2], unsure: [3] }

  it.each<[string, JsonObject, JsonObject]>([
    ['in what they said', SAID, { ...SAID, said: 'well' }],
    ['in what they liked', SAID, { ...SAID, liked: ['the groove', 'the end'] }],
    ['in what was wrong', SAID, { ...SAID, wrong: ['late claps', 'the hats'] }],
    [
      'in whether it was wrong or fine',
      { of: OF, wrong: ['narrow'] },
      { of: OF, fine: ['narrow'] },
    ],
    ['in which places have a yes', PLACES, { ...PLACES, yes: [1, 4] }],
    ['in whether they heard it there', { of: NAME, yes: [1] }, { of: NAME, no: [1] }],
    ['in where they cannot tell', PLACES, { ...PLACES, unsure: [3, 4] }],
    ['in which sound they liked', { of: TRIED, liked: ['2'] }, { of: TRIED, liked: ['3'] }],
    ['in whether they liked it', { of: TRIED, liked: ['2'] }, { of: TRIED, wrong: ['2'] }],
  ])('are two: %s', async (_, one, other) => {
    const { told, kept } = await heard()
    await told(one)
    await told(other)
    expect(await kept()).toHaveLength(2)
  })

  it('are two where they are of two variations of a sound', async () => {
    const { made, told, kept } = await heard()
    await made('Steps', undefined, { kind: 'sound', audio: [soundOf(0), soundOf(1)] })
    for (const of of ['steps@1-1', 'steps@1-2']) await told({ of, wrong: ['too sharp'] })
    expect(await kept()).toHaveLength(2)
  })

  it('are three where they said the opposite in between', async () => {
    const { told, kept, score } = await heard()
    for (const list of ['wrong', 'fine', 'wrong']) await told({ of: OF, [list]: ['narrow'] })
    expect(await kept()).toHaveLength(3)
    expect(await score()).toEqual({ narrow: { heard: 1, not: 0 } })
  })

  it('are three where they said the opposite of its next version in between', async () => {
    const { made, told, kept } = await heard()
    await made(HARBOUR.title, HARBOUR)
    const fine = { of: OF, fine: ['narrow'] }
    for (const each of [fine, { of: 'harbour-at-six@2', wrong: ['narrow'] }, fine]) await told(each)
    expect(await kept()).toHaveLength(3)
  })

  it('are three where that was said of the piece, and not of its reel', async () => {
    const { told, kept, score } = await heard()
    const yes = { of: NAME, yes: [2] }
    for (const each of [yes, { of: OF, fine: ['narrow'] }, yes]) await told(each)
    expect(await kept()).toHaveLength(3)
    expect(await score()).toEqual({ narrow: { heard: 1, not: 0 } })
  })

  it('are two where another reel has the name by now, and the same numbers', async () => {
    const its = await heard()
    await its.told({ of: NAME, yes: [1] })
    const other = studio({ ...its.host, works: studio().host.works })
    await other.made(HARBOUR.title, HARBOUR, { document: { title: HARBOUR.title, count: 1 } })
    await other.reel({ ...REEL, places: [...REEL.places].slice(0, 2) })
    await other.told({ of: NAME, yes: [1] })
    expect(await its.kept()).toHaveLength(2)
  })
})
