// Whose a word is: of which folder, and of which kind of thing. A name alone
// does not say it, since a sound can have the name of a piece, and a piece in
// another folder the name of this one.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type SpokenOf } from '../listening/spoken-of'
import { digestIn, type Verdict } from '../listening/verdicts'
import { hereIn, whose } from '../listening/whose'
import { toldBefore } from '../tools/heard'
import { type FoundWork, type KeptWork, type ListedWork, type WorkKind } from '../tools/works'
import { markedWorks } from './tools-support'
import { HARBOUR, inShort, NAME, NARROW, REEL, report, studio, talk } from './verdicts-support'
import { workOf } from './works-cases'

// --- Of which folder -------------------------------------------------------------------------------

/** The mark of the folder that is asked about, and that of another one. */
const [HERE, THERE] = ['this-folder', 'another-one']

/** A version of something, which is another document for each number. */
const versionOf = (name: string, number: number, kind: WorkKind): KeptWork => ({
  ...{ ...workOf(name, number, kind), name: `${name}@${number}`, when: '', variations: 1 },
  ...{ seconds: 1, hasPicture: false },
})

/** What is in the folder: a piece of which the second version was thrown away, a sound, and a reel. */
const FOLDER = [
  ...[versionOf('rain', 1, 'piece'), versionOf('rain', 3, 'piece')],
  ...[versionOf('tick', 2, 'sound'), versionOf('reel-of-rain', 1, 'reel')],
]

/** The folder, with what was asked of it. */
function folder({ hasMark = true, isClosed = false } = {}) {
  const asked: string[] = []
  const list = (): ListedWork[] => {
    const all = new Map<string, ListedWork>()
    for (const { name: version, kind, title, document } of FOLDER) {
      const [name, number] = version.split('@')
      const versions = [...(all.get(name)?.versions ?? []), Number(number)]
      all.set(name, { name, kind, title, versions, document })
    }
    return [...all.values()]
  }
  const works = {
    all: () => {
      asked.push('all')
      return isClosed ? Promise.reject(new Error('it is no folder')) : Promise.resolve(list())
    },
    open: (name: string) => {
      asked.push(name)
      const work = FOLDER.find((each) => each.name === name)
      return Promise.resolve<FoundWork>(work ? { work } : { wrong: 'nothing', near: [] })
    },
    ...(hasMark && { mark: () => Promise.resolve(HERE) }),
  }
  return { asked, here: hereIn(works) }
}

const digestOf = (name: string): string | undefined => {
  const work = FOLDER.find((each) => each.name === name)
  return work && digestIn(work)
}

/** A verdict on a piece, of which nothing is known but its name and what is said here. */
const on = (work: string, its: Partial<Verdict> = {}): Verdict => ({
  ...{ form: 1, of: work, kind: 'piece', title: work, work, when: '', turn: 1, labels: [] },
  ...its,
})

/** An answer to a reel. */
const onReel = (work: string, its: Partial<Verdict> = {}): Verdict =>
  on(work, { of: 'reel-of-rain@1', kind: 'reel', reel: { digest: '', places: [] }, ...its })

const whatOf = async (
  verdicts: readonly Verdict[],
  { here } = folder(),
): Promise<(SpokenOf | undefined)[]> => (await whose(verdicts, here)).map(({ on: its }) => its)

const isHere: SpokenOf = { kind: 'piece' }
const isThere: SpokenOf = { kind: 'piece', elsewhere: THERE }
/** It is not of this folder, and nobody knows of which it is. */
const isUnknown: SpokenOf = { kind: 'piece', elsewhere: '' }

describe('the folder that a verdict is of', () => {
  const [first, third] = [digestOf('rain@1'), digestOf('rain@3')]
  it.each<readonly [string, readonly Verdict[], readonly SpokenOf[]]>([
    [
      'is this one where it has its mark, whatever became of the version',
      [on('rain@1', { digest: 'gone', folder: HERE }), on('snow@4', { folder: HERE })],
      [isHere, isHere],
    ],
    [
      'is this one where what they heard is what is here, whatever its mark',
      [on('rain@1', { digest: first }), on('rain@3', { digest: third, folder: THERE })],
      [isHere, isHere],
    ],
    [
      'is another one where something else is here under that number',
      [on('rain@1', { digest: 'other' }), on('rain@1', { digest: 'other', folder: THERE })],
      [isUnknown, isThere],
    ],
    [
      'is this one for all that was said of a title in a folder that came here',
      [
        on('rain@2', { digest: 'gone', folder: THERE }),
        on('rain@7', { folder: THERE }),
        on('rain@3', { digest: third, folder: THERE }),
        // Of another title in it nobody knows that.
        on('snow@1', { digest: 'other', folder: THERE }),
      ],
      [isHere, isHere, isHere, isThere],
    ],
    [
      'is taken for this one where the number was come to here and is there no more',
      [on('rain@2', { digest: 'gone' }), on('rain@4', { digest: 'gone' })],
      [isHere, isUnknown],
    ],
    [
      'is not where that is of another folder, or of something of another kind',
      [
        on('rain@2', { digest: 'gone', folder: THERE }),
        on('rain@2', { digest: 'gone', kind: 'sound' }),
      ],
      [isThere, { kind: 'sound', elsewhere: '' }],
    ],
    [
      'goes by the name where nobody knows what they heard',
      [on('rain@1'), on('rain@2'), on('rain@4'), on('rain@1', { folder: THERE })],
      [isHere, isHere, isUnknown, isThere],
    ],
    ['is another one where nothing here has the name', [on('snow@1')], [isUnknown]],
    [
      'is this one where another verdict on the very same thing says so',
      [on('rain@1', { digest: 'gone' }), on('rain@1', { digest: 'gone', folder: HERE })],
      [isHere, isHere],
    ],
  ])('%s', async (_what, verdicts, expected) => {
    expect(await whatOf(verdicts)).toEqual(expected)
  })

  it('goes by what is here alone where nothing tells the folder from any other', async () => {
    const gone = on('rain@2', { digest: 'gone', folder: HERE })
    const all = [on('rain@1', { digest: first }), gone, on('rain@4')]
    expect(await whatOf(all)).toEqual([isHere, isHere, isUnknown])
    expect(await whatOf(all, folder({ hasMark: false }))).toEqual([
      ...[isHere, { kind: 'piece', elsewhere: HERE }, isUnknown],
    ])
  })

  it('is taken for this one where that cannot be read and nobody knows another', async () => {
    const all = [on('rain@1', { digest: 'gone' }), on('snow@4'), on('rain@1', { folder: THERE })]
    expect(await whatOf(all, folder({ isClosed: true }))).toEqual([isHere, isHere, isThere])
  })

  it('is asked of what is here once, and of nothing that has its mark', async () => {
    const own = on('rain@1', { digest: 'gone', folder: HERE })
    const { asked, here } = folder()
    await whose([own], here)
    expect(asked).toEqual([])
    const others = [on('rain@1', { digest: first }), on('rain@2', { digest: 'gone' }), on('tick@2')]
    for (const all of [others, [own, ...others, ...others]]) await whose(all, here)
    expect(asked).toEqual(['all', 'rain@1'])
  })
})

describe('the kind of thing that a verdict is on', () => {
  const tick = digestOf('tick@2')
  it.each<readonly [string, readonly Verdict[], readonly SpokenOf['kind'][]]>([
    [
      'is that of what the reel says that it was cut from',
      [
        onReel('tick@1', { reel: { digest: '', places: [], kind: 'sound' } }),
        onReel('rain@1', { reel: { digest: '', places: [], kind: 'rehearsal' } }),
      ],
      ['sound', 'rehearsal'],
    ],
    [
      'is that of what is here where a reel does not say it',
      [onReel('tick@2', { digest: tick }), onReel('tick@1')],
      ['sound', 'sound'],
    ],
    [
      'is what another verdict on the very same thing says',
      [
        onReel('snow@1', { digest: 'heard' }),
        on('snow@1', { digest: 'heard', kind: 'sound' }),
        onReel('snow@1', { digest: 'another' }),
      ],
      ['sound', 'sound', 'piece'],
    ],
    [
      'is a file, or a sound of the library, where it has no version',
      [onReel('/somewhere/rain.wav'), onReel('lib:aaaaaaaaaaaa')],
      ['file', 'file'],
    ],
    ['is a piece where nobody knows', [onReel('snow@1')], ['piece']],
  ])('%s', async (_what, verdicts, expected) => {
    expect((await whatOf(verdicts)).map((its) => its?.kind)).toEqual(expected)
  })
})

describe('what a verdict is on', () => {
  it('is never kept, also where one that was kept is written again', async () => {
    const { made, blindReel, told, kept } = studio()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    // Neither of the two has read the other, so what the words come to is written once both are there.
    await Promise.all([
      ...[told({ of: NAME, yes: [3], wrong: ['hidden_part: strings'] })],
      told({ of: NAME, no: [1, 2] }),
    ])
    const all = await kept()
    expect(all.flatMap(({ labels }) => inShort(labels))).toEqual(['+hidden_part strings told'])
    for (const each of all) expect(each).not.toHaveProperty('on')
    expect(all.map(({ folder: mark }) => mark)).toEqual([HERE, HERE])
  })
})

// --- Of which kind ---------------------------------------------------------------------------------

const DULL = 'it is dull'
/** What a lesson says of one thing: where it was said, and that it was once. */
const saidOnce = (words: string, of: string): string => `"${words}" of ${of}, said once.`

describe('a sound, a rehearsal and a piece of one title', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each<WorkKind>(['sound', 'rehearsal'])(
    'have words of their own: what was said of a %s is told to nobody who makes a piece',
    async (kind) => {
      const { made, hears, before, lessons } = studio()
      const { name } = await made('Rain', report('Rain'), { kind })
      await hears({ of: name, wrong: [DULL], liked: ['the drops'] })
      for (const title of ['Rain', 'Snow']) {
        const text = await before(title)
        expect(text).not.toContain(DULL)
        expect(text).not.toContain('the drops')
      }
      expect(await lessons()).toEqual([saidOnce(DULL, 'rain')])
    },
  )

  it('bear nothing out for one another, and take nothing back', async () => {
    const { made, hears, before, lessons } = studio()
    const names: string[] = []
    for (const [title, kind] of [
      ['Rain', 'piece'],
      ['Tick', 'sound'],
      ['Run', 'rehearsal'],
    ] as const) {
      const { name } = await made(title, report(title), { kind })
      names.push(name)
      await hears({ of: name, wrong: [DULL] })
    }
    const three = [saidOnce(DULL, 'run'), saidOnce(DULL, 'tick'), saidOnce(DULL, 'rain')]
    expect((await lessons()).sort()).toEqual([...three].sort())
    // Said again of another sound, it holds for sounds alone.
    await made('Tock', report('Tock'), { kind: 'sound' })
    await hears({ of: 'tock@1', wrong: [DULL] })
    expect(await lessons()).toContain(`"${DULL}" anywhere in a sound, said of 2 sounds.`)
    expect(await before('Snow')).toContain(`- "${DULL}" of rain, last said of rain@1\n`)
    // And that it is fine in the piece is said of the piece alone.
    const lines = await hears({ of: names[0], fine: [DULL] })
    expect(lines.join('\n')).not.toMatch(/lesson|tick|run/)
    expect(await before('Snow')).not.toContain(DULL)
    expect(await lessons()).toHaveLength(2)
    await hears({ of: 'tock@1', fine: [DULL] })
    expect(await lessons()).toEqual([saidOnce(DULL, 'run')])
  })

  it('are told apart also where they were heard in a reel', async () => {
    const { made, reel, hears, before, lessons, kept } = studio()
    await made('Rain', HARBOUR, { kind: 'sound' })
    const { name } = await reel({ ...REEL, title: 'A reel of rain', of: 'rain@1' })
    await hears({ of: name, wrong: [DULL] })
    expect((await kept()).map(({ reel: its }) => its?.kind)).toEqual(['sound'])
    expect(await before()).not.toContain(DULL)
    expect(await lessons()).toEqual([saidOnce(DULL, 'rain')])
  })

  it('are told apart also where the one was thrown away, and its name went to the other', async () => {
    const first = studio()
    const its = report('Rain', { remarks: [NARROW] })
    await first.made('Rain', its, { kind: 'sound' })
    await first.hears({ of: 'rain@1', fine: ['narrow'], wrong: [DULL] })
    const fineIn = async (kind: WorkKind): Promise<string | undefined> => {
      // The same folder, with nothing in it any more.
      const { host, made } = studio({ ...first.host, works: markedWorks() })
      const work = await made('Rain', its, { kind })
      expect(work.name).toBe('rain@1')
      const { saidNo } = await toldBefore(work.name, host, work)
      return saidNo?.(NARROW)
    }
    expect(await fineIn('sound')).toBe('rain@1')
    expect(await fineIn('piece')).toBeUndefined()
  })

  it('are asked apart where nobody says which of them they heard', async () => {
    const { made, told, hears, turnedDown, kept } = studio()
    await made('Rain', report('Rain'), { kind: 'sound' })
    const said = { wrong: [DULL] }
    // While there is one, its title is enough.
    expect((await told({ of: 'Rain', ...said }))[0]).toBe(
      'Kept for rain@1, the only version there is.',
    )
    for (let versions = 0; versions < 2; versions += 1) await made('Rain')
    const either = 'a sound, rain@1, or a piece, rain-2@2 and rain-2@1'
    for (const of of ['Rain', 'rain']) {
      expect(await turnedDown({ of, ...said })).toEqual([
        `"${of}" can be ${either}. Say which one they heard.`,
      ])
    }
    // What has a name of its own is one thing.
    expect(await turnedDown({ of: 'rain-2', ...said })).toEqual([
      '"rain-2" has several versions: rain-2@2 and rain-2@1. Say which one they heard.',
    ])
    await made('Rain', report('Rain'), { kind: 'rehearsal' })
    expect((await told({ of: 'rain-3', ...said }))[0]).toBe(
      'Kept for rain-3@1, the only version there is.',
    )
    expect((await hears({ of: 'rain@1', ...said }))[0]).toBe('Kept for rain@1.')
    expect((await kept()).map(({ of }) => of)).toEqual(['rain@1', 'rain-3@1', 'rain@1'])
    expect(await turnedDown({ of: 'Rain', ...said })).toEqual([
      `"Rain" can be ${either.replace(' or', '')}, or a rehearsal, rain-3@1. Say which one they heard.`,
    ])
  })

  it('have their own words also where the title of the piece ends in a number', async () => {
    const { made, hears, before } = studio()
    const own = 'What they called wrong in this piece before:\n- '
    await made('Slow tide 3', report('Slow tide 3'), { kind: 'sound' })
    await made('Slow tide 3')
    await hears({ of: 'slow-tide-3-2@1', wrong: [DULL], liked: ['the drops'] })
    const text = await before('Slow tide 3')
    expect(text).toContain(
      `${own}"${DULL}" of slow-tide-3, last said of slow-tide-3-2@1\nWhat they liked in this piece, to be kept:\n- slow-tide-3-2@1: "the drops"\n`,
    )
    expect(text).not.toContain('in others')
    // One of another title is another one.
    expect(await before('Slow tide 5')).not.toContain(own)
  })

  it('are two works, also where they are in two folders', async () => {
    const { host, made, hears } = studio()
    await made('Rain', report('Rain'), { kind: 'sound' })
    await hears({ of: 'rain@1', said: 'nice' })
    const other = talk({ ...host, works: markedWorks(THERE) })
    await other.made('Rain', report('Rain'), { document: { title: 'Rain', of: 'the other one' } })
    await other.told({ of: 'rain@1', said: 'nice' })
    expect(await hears({})).toContain('They spoke of 2 works.')
  })
})
