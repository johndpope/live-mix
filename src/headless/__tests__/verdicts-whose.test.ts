// Whose a word is: of which folder, and of which kind of thing. A name alone
// does not say it, since a sound can have the name of a piece, and a piece in
// another folder the name of this one.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type SpokenOf } from '../listening/spoken-of'
import { digestIn, type Verdict } from '../listening/verdicts'
import { hereIn, whose } from '../listening/whose'
import { toldBefore } from '../tools/heard'
import {
  type FoundWork,
  type KeptWork,
  type ListedWork,
  type WorkKind,
  type Works,
} from '../tools/works'
import { readAssetsFromSource } from './support'
import { markedWorks } from './tools-support'
import { HARBOUR, inShort, NAME, NARROW, REEL, report, studio, talk } from './verdicts-support'
import { workOf } from './works-cases'

beforeAll(readAssetsFromSource)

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
  ...[versionOf('tick', 2, 'sound'), versionOf('reel-of-rain', 2, 'reel')],
]

/** The folder, with what was asked of it. */
function folder({
  hasMark = true,
  isClosed = false,
  mark = () => Promise.resolve(HERE),
}: Partial<Record<'hasMark' | 'isClosed', boolean> & Pick<Works, 'mark'>> = {}) {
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
    ...(hasMark && { mark }),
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
/** It is of this folder and there no more, where they spoke of its versions out of turn. */
const isThrownAway: SpokenOf = { kind: 'piece', isThrownAway: true }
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
      [on('rain@1', { digest: 'other' }), on('rain@1', { digest: 'third', folder: THERE })],
      [isUnknown, isThere],
    ],
    [
      'is this one for all that was said of a title in a folder that came here',
      [
        on('rain@2', { digest: 'gone', folder: THERE }),
        on('rain@7', { folder: THERE }),
        on('rain@3', { digest: third, folder: THERE }),
        // One that was begun beside it has a number of its own in the name.
        on('rain-2@1', { digest: 'gone', folder: THERE }),
        // Of another title in it nobody knows that.
        on('snow@1', { digest: 'other', folder: THERE }),
      ],
      [isThrownAway, isThrownAway, isHere, isHere, isThere],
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
        on('rain@2', { digest: 'a sound', kind: 'sound' }),
      ],
      [isThere, { kind: 'sound', elsewhere: '' }],
    ],
    [
      'is this one for a finished file where the reel that they heard of it was thrown away here',
      [onReel('/somewhere/rain.wav'), onReel('/somewhere/rain.wav', { of: 'reel-of-rain@3' })],
      [{ kind: 'file' }, { kind: 'file', elsewhere: '' }],
    ],
    [
      'goes by the name where nobody knows what they heard',
      [on('rain@1'), on('rain@2'), on('rain@4')],
      [isHere, isHere, isUnknown],
    ],
    ['is another one where nothing here has the name', [on('snow@1')], [isUnknown]],
    [
      'is the only other one in which they spoke of its title, where nothing else says which',
      [on('rain@4'), on('rain@1', { folder: THERE }), on('snow@4')],
      [isThere, isThere, isUnknown],
    ],
    [
      'is not known where they did so in two of them, or heard something else under its number there',
      [
        ...[on('snow@1'), on('snow@2', { folder: THERE }), on('snow@2', { folder: 'a-third' })],
        ...[on('fog@1', { digest: 'gone' }), on('fog@1', { digest: 'other', folder: THERE })],
      ],
      [isUnknown, isThere, { kind: 'piece', elsewhere: 'a-third' }, isUnknown, isThere],
    ],
    [
      'is one for a piece and its copy, by what they said there or heard in both',
      [
        ...[on('snow@1', { digest: 'first', folder: THERE }), on('snow@2', { folder: THERE })],
        ...[
          on('snow@1', { digest: 'first', folder: 'a-copy' }),
          on('snow@3', { folder: 'a-copy' }),
        ],
        // Of another title in the copy nobody knows that.
        on('fog@1', { folder: 'a-copy' }),
      ],
      [isThere, isThere, isThere, isThere, { kind: 'piece', elsewhere: 'a-copy' }],
    ],
    [
      'is one before it was moved and since, where a word says which mark it had',
      [
        ...[on('snow@1', { folder: THERE }), on('snow@2', { folder: 'moved', was: [THERE] })],
        // That is said of its own title alone.
        on('fog@1', { folder: THERE }),
        on('fog@2', { folder: 'moved' }),
      ],
      [isThere, isThere, isThere, { kind: 'piece', elsewhere: 'moved' }],
    ],
    [
      'is this one for what was thrown away in a folder that came here, by whatever else is from there',
      [
        on('rain@2', { digest: 'gone', folder: THERE }),
        on('tick@2', { digest: digestOf('tick@2'), kind: 'sound', folder: THERE }),
        // Of a title that has not come as far here it cannot have been.
        on('fog@1', { digest: 'gone', folder: THERE }),
      ],
      [isHere, { kind: 'sound' }, isThere],
    ],
    [
      'is this one for that also where another word says which mark this folder had',
      [
        on('rain@2', { digest: 'gone', folder: THERE }),
        on('tick@1', { kind: 'sound', folder: HERE, was: [THERE] }),
      ],
      [isHere, { kind: 'sound' }],
    ],
    [
      'is this one for that also where the folder had one more place before that',
      [
        on('rain@2', { digest: 'gone', folder: 'first-of-all' }),
        on('rain@2', { digest: 'gone too', folder: THERE, was: ['first-of-all'] }),
        on('tick@2', { digest: digestOf('tick@2'), kind: 'sound', folder: THERE }),
      ],
      [isThrownAway, isThrownAway, { kind: 'sound' }],
    ],
    [
      'is another one for all of it where a part of it cannot have been thrown away here',
      [
        on('rain@2', { digest: 'gone', folder: THERE }),
        // Something else has that number here.
        on('rain@1', { digest: 'other', folder: THERE }),
        on('tick@2', { digest: digestOf('tick@2'), kind: 'sound', folder: THERE }),
      ],
      [isThere, isThere, { kind: 'sound' }],
    ],
    [
      'is this one where another verdict on the very same thing says so',
      [on('rain@1', { digest: 'gone' }), on('rain@1', { digest: 'gone', folder: HERE })],
      [isHere, isHere],
    ],
    [
      'is another one where another verdict on the very same thing says that',
      [
        on('rain@2', { digest: 'gone' }),
        on('rain@2', { digest: 'gone', folder: THERE }),
        // Of what they said of one more that had its name nobody knows it.
        on('rain@2', { digest: 'gone as well' }),
      ],
      [isThere, isThere, isHere],
    ],
  ])('%s', async (_what, verdicts, expected) => {
    expect(await whatOf(verdicts)).toEqual(expected)
  })

  it('goes by what is here alone where nothing tells the folder from any other', async () => {
    const gone = on('rain@2', { digest: 'gone', folder: HERE })
    const all = [on('rain@1', { digest: first }), gone, on('rain@4')]
    expect(await whatOf(all)).toEqual([isHere, isHere, isUnknown])
    const isMarked: SpokenOf = { kind: 'piece', elsewhere: HERE }
    const those = [isHere, isMarked, isMarked]
    expect(await whatOf(all, folder({ hasMark: false }))).toEqual(those)
    // As where what should tell it fails.
    expect(await whatOf(all, folder({ mark: () => Promise.reject(new Error('gone')) }))).toEqual(
      those,
    )
  })

  it('is taken for this one where that cannot be read and nobody knows another', async () => {
    const all = [on('rain@1', { digest: 'gone' }), on('snow@4'), on('rain@1', { folder: THERE })]
    expect(await whatOf(all, folder({ isClosed: true }))).toEqual([isHere, isHere, isThere])
  })

  it('has it no more where a version was thrown away, which is said where they spoke of an older one after it', async () => {
    const own = { folder: HERE }
    const gone = { ...own, digest: 'gone' }
    const snow = [on('snow@1', gone), on('snow@2', gone)]
    const inTurn = [on('rain@1', { ...own, digest: first }), on('rain@2', gone)]
    const later = [on('rain@3', gone), on('rain@3', { ...own, digest: third })]
    const [asked, isGone] = [folder(), [isThrownAway, isThrownAway]]
    // Nothing is opened where they spoke of each as it was made. What is of another folder is no older one of this.
    const before = [...snow, ...inTurn, inTurn[1], on('rain@1', { folder: THERE })]
    expect(await whatOf(before, asked)).toEqual([isHere, isHere, isHere, isHere, isHere, isThere])
    expect(asked.asked).toEqual(['all'])
    // Its number was given again, or they went back to an older one.
    expect(await whatOf([...snow, ...later], asked)).toEqual([isHere, isHere, isThrownAway, isHere])
    expect(asked.asked).toEqual(['all', 'rain@3'])
    const back = [...inTurn].reverse()
    expect(await whatOf([...snow, ...back], asked)).toEqual([isHere, isHere, isThrownAway, isHere])
    expect(await whatOf([on('rain@2', own), on('rain@1', own)])).toEqual([isThrownAway, isHere])
    // What is in hand is asked about in any case, with all that has its title.
    const inHand = async (name: string) =>
      (await whose([...snow, ...inTurn], folder().here, name)).map(({ on: its }) => its)
    expect(await inHand('rain@1')).toEqual([isHere, isHere, isHere, isThrownAway])
    expect(await inHand('snow-2@1')).toEqual([...isGone, isHere, isHere])
    // Where the folder cannot be read nobody knows it.
    const closed = await whatOf([...back, ...later], folder({ isClosed: true }))
    expect(closed).toEqual([isHere, isHere, isHere, isHere])
    // Nor of one that is there and that cannot be read.
    const { here } = folder()
    const unread = { ...folder(), here: { ...here, digests: () => Promise.resolve(new Map()) } }
    expect(await whatOf(later, unread)).toEqual([isHere, isHere])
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

  it('is looked for in all that they heard, and in no more than some of it at a time', async () => {
    const all = Array.from({ length: 70 }, (_, n) => versionOf(`rain${n}`, 1, 'piece'))
    let [now, most] = [0, 0]
    const works = {
      all: () => Promise.resolve(all.map((its) => ({ ...its, name: its.title, versions: [1] }))),
      open: async (name: string): Promise<FoundWork> => {
        most = Math.max(most, (now += 1))
        await Promise.resolve()
        now -= 1
        const work = all.find((each) => each.name === name)
        return work ? { work } : { wrong: 'nothing', near: [] }
      },
    }
    // Another one has its name here, which only its document tells.
    const others = all.map(({ name }) => on(name, { digest: 'other' }))
    const its = { asked: [], here: hereIn(works) }
    expect(await whatOf(others, its)).toEqual(others.map(() => isUnknown))
    expect(most).toBeLessThanOrEqual(32)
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
      [onReel('tick@2', { digest: tick }), onReel('tick@1'), onReel('tick@1', { folder: HERE })],
      ['sound', 'sound', 'sound'],
    ],
    [
      'is not that of what has its name here where it is of another folder',
      [onReel('tick@1', { folder: THERE })],
      ['piece'],
    ],
    [
      'is that of what is here also where its folder had another place',
      [
        onReel('tick@1', { folder: THERE }),
        on('tick@2', { digest: tick, kind: 'sound', folder: THERE }),
      ],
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
  it('is never kept, also where what a call comes to is worked out once more in its turn', async () => {
    const { made, blindReel, told, kept } = studio()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    // Neither of the two has read the other as it comes, and the second answers what the first left open.
    await Promise.all([
      ...[told({ of: NAME, yes: [3], wrong: ['hidden_part: strings'] })],
      told({ of: NAME, no: [1, 2] }),
    ])
    const all = await kept()
    expect(all.map(({ labels }) => inShort(labels))).toEqual([
      ['+hidden_part strings told aside'],
      ['+hidden_part strings told'],
    ])
    for (const each of all) expect(each).not.toHaveProperty('on')
    expect(all.map(({ folder: mark }) => mark)).toEqual([HERE, HERE])
  })
})

// --- In several folders ----------------------------------------------------------------------------

const DULL = 'it is dull'
const DROPS = 'the drops'
const OWN = 'What they called wrong in this piece before:'
const ELSEWHERE = 'What they called wrong in a piece of this title that was made in another folder:'
const LIKED = 'What they liked in this piece, to be kept:'

/** What is told under a head, line by line. */
const under = (text: string, head: string): string[] => {
  const [, its = ''] = text.split(`${head}\n`)
  const told = /^(?:- .*\n?)*/.exec(its)?.[0] ?? ''
  return told.split('\n').flatMap((line) => (line === '' ? [] : [line.slice(2)]))
}

describe('pieces of one title in several folders', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  /** One person with a folder for each of these marks, which has nothing in it yet. */
  const foldersOf = (...marks: string[]) => {
    const { host } = studio()
    return marks.map((mark) => studio({ ...host, works: markedWorks(mark) }))
  }
  /** The same with a piece "Rain" in each, which is no other one's. */
  async function rainIn(...marks: string[]) {
    const all = foldersOf(...marks)
    for (const [n, { made }] of all.entries()) {
      const document = { title: 'Rain', in: marks[n] }
      await made('Rain', report('Rain', { remarks: [NARROW] }), { document })
    }
    return all
  }
  const said = (words: string): string =>
    `"${words}" of rain, last said of rain@1 in another folder`

  it('have each their own word on what the reports on all of them say', async () => {
    const [one, two, here] = await rainIn('one', 'two', HERE)
    await one.hears({ of: 'rain@1', wrong: ['narrow'] })
    // That a report is wrong about one of them is no word on another one.
    await two.hears({ of: 'rain@1', fine: ['narrow'] })
    expect(under(await here.before(), ELSEWHERE)).toEqual([said('narrow')])
  })

  it('are told of once where they said the same of two of the others, and twice where one was heard again', async () => {
    const [one, two, here] = await rainIn('one', 'two', HERE)
    for (const { hears } of [one, two]) {
      await hears({ of: 'rain@1', wrong: [DULL], liked: [DROPS] })
    }
    expect(under(await here.before(), ELSEWHERE)).toEqual([said(DULL)])
    const score = (await here.told({})).join('\n')
    const [complaints, likings] = [
      'What nothing looks for, in their words, the newest first:',
      'What they liked, the newest first:',
    ].map((head) => under(score, head))
    expect(complaints).toEqual([`rain@1 in another folder: "${DULL}"`])
    expect(likings).toEqual([`rain@1 in another folder: "${DROPS}"`])
    await one.made('Rain')
    await one.hears({ of: 'rain@2', said: 'nice' })
    const since = `${said(DULL)}, not said again of rain@2 there`
    expect(under(await here.before(), ELSEWHERE)).toEqual([said(DULL), since])
  })

  it('have what was not said again of a later version told last, however new it is', async () => {
    const [one, two, here] = await rainIn('one', 'two', HERE)
    await one.hears({ of: 'rain@1', wrong: [DULL] })
    await two.hears({ of: 'rain@1', wrong: [DROPS] })
    await two.made('Rain')
    await two.hears({ of: 'rain@2', said: 'nice' })
    expect(under(await here.before(), ELSEWHERE)).toEqual([
      said(DULL),
      `${said(DROPS)}, not said again of rain@2 there`,
    ])
  })

  it('are asked about and taken back each in its own folder, which is said where one is in another', async () => {
    const [there, here] = await rainIn(THERE, HERE)
    const tells = 'keep_verdict with a name in "of" tells all they said of it'
    await here.hears({ of: 'rain@1', wrong: [DULL] })
    expect(await here.before()).toContain(`${tells}.`)
    await there.hears({ of: 'rain@1', wrong: ['it is thin'] })
    expect(await here.before()).toContain(`${tells}, where that is in this folder.`)
    expect((await here.told({})).join('\n')).toContain('One in another folder is taken off there.')
  })

  it('have one lesson where the same is wrong in two of them, which is taken off here where one of them is', async () => {
    const [there, here] = await rainIn(THERE, HERE)
    for (const { hears } of [here, there]) await hears({ of: 'rain@1', wrong: [DULL] })
    expect(await here.told({})).toContain(
      `"${DULL}" anywhere in a piece, said of 2 pieces. If they say it is fine now: keep_verdict {"of":"rain@1","fine":["${DULL}"]}.`,
    )
    await here.hears({ of: 'rain@1', fine: [DULL] })
    expect(await here.lessons()).toEqual([])
  })

  it('have that taken off of each apart where they like in the one what they called wrong in both', async () => {
    const [there, here] = await rainIn(THERE, HERE)
    for (const { hears } of [there, here]) await hears({ of: 'rain@1', wrong: [DROPS] })
    await here.made('Rain')
    // What they like in one piece says nothing of another one.
    expect(await here.hears({ of: 'rain@2', liked: [DROPS] })).toContain(
      `That takes off the lesson from what they said of rain@1: "${DROPS}".`,
    )
    const text = await here.before()
    expect([under(text, OWN), under(text, ELSEWHERE)]).toEqual([[], [said(DROPS)]])
  })

  it('are told of with where a later one is, by its name where nothing before that says it', async () => {
    const [there, here] = foldersOf(THERE, HERE)
    await here.made('Rain')
    await here.hears({ of: 'rain@1', wrong: [DULL] })
    await there.made('Fog')
    await there.hears({ of: 'fog@1', wrong: [DULL] })
    await there.made('Fog')
    await there.hears({ of: 'fog@2', said: 'nice' })
    const both = `"${DULL}" anywhere in a piece, said of 2 pieces`
    expect(await here.lessons()).toEqual([`${both}, not said again of fog@2 in another folder.`])
    expect(await here.before('Snow')).toContain(
      `- ${both}, last said of fog@1 in another folder, not said again of fog@2 there\n`,
    )
  })

  it('are liked for the same thing each, and that is told once of the piece itself', async () => {
    const [there, here] = await rainIn(THERE, HERE)
    for (const { hears } of [there, here]) await hears({ of: 'rain@1', liked: [DROPS] })
    expect((await here.told({})).join('\n')).toContain(
      `- rain@1: "${DROPS}"\n- rain@1 in another folder: "${DROPS}"`,
    )
    const text = await here.before()
    expect(text).toContain(`What they liked in this piece, to be kept:\n- rain@1: "${DROPS}"\n`)
    expect(text).not.toContain('in another folder')
  })

  it('are two also where nobody knows any more which one was heard', async () => {
    const [one, two, here] = foldersOf('one', 'two', HERE)
    // Reels from before one said what it was cut from, of pieces that were thrown away.
    for (const { reel } of [one, two]) await reel()
    await one.hears({ of: NAME, yes: [1], wrong: [DULL] })
    await two.hears({ of: NAME, no: [1] })
    for (const verdict of await here.kept()) expect(verdict).not.toHaveProperty('digest')
    expect(await here.score()).toEqual({ hidden_part: { heard: 1, not: 1 } })
    expect(await here.told({})).toContain('They spoke of 2 works.')
    await here.made(HARBOUR.title, HARBOUR)
    expect(await here.lessons()).toContain(
      `"${DULL}" of harbour-at-six, said once. What is called harbour-at-six@1 here is not the one they heard.`,
    )
  })

  it('are that also where the one here has another number, since a sound has its title', async () => {
    const [there, here] = foldersOf(THERE, HERE)
    await there.made('Slow tide 3', undefined, { document: { title: 'Slow tide 3', in: THERE } })
    await there.hears({ of: 'slow-tide-3@1', wrong: [DULL] })
    await here.made('Slow tide 3', report('Slow tide 3'), { kind: 'sound' })
    expect((await here.made('Slow tide 3')).name).toBe('slow-tide-3-2@1')
    expect(under(await here.before('Slow tide 3'), ELSEWHERE)).toEqual([
      `"${DULL}" of slow-tide, last said of slow-tide-3@1 in another folder`,
    ])
  })

  it('are not known by the parts of the one that is here', async () => {
    const [there, here] = await rainIn(THERE, HERE)
    // The second version has the very parts of the piece in hand.
    const parts = { keys: 'felt-piano' }
    await here.made('Rain', undefined, { document: { title: 'Rain', parts } })
    await here.made('Snow')
    await there.hears({ of: 'rain@1', liked: [DROPS] })
    await here.hears({ of: 'snow@1', liked: ['the start'] })
    // So neither is any nearer than the other, and what was said last comes first.
    const others = ['snow@1: "the start"', `rain@1 in another folder: "${DROPS}"`]
    expect(under(await here.before('Fog'), 'What they liked in others:')).toEqual(others)
  })
})

// --- Of which kind ---------------------------------------------------------------------------------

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
      await hears({ of: name, wrong: [DULL], liked: [DROPS] })
      for (const title of ['Rain', 'Snow']) {
        const text = await before(title)
        expect(text).not.toContain(DULL)
        expect(text).not.toContain(DROPS)
      }
      expect(await lessons()).toEqual([saidOnce(DULL, 'rain')])
    },
  )

  it.each<WorkKind>(['sound', 'rehearsal'])(
    'have words of their own also in another folder than the piece: a %s',
    async (kind) => {
      const { host, made, hears } = studio()
      await made('Rain', report('Rain'), { kind })
      await hears({ of: 'rain@1', wrong: [DULL], liked: [DROPS] })
      const other = studio({ ...host, works: markedWorks(THERE) })
      for (let versions = 0; versions < 2; versions += 1) {
        const text = await other.before('Rain')
        expect(text).not.toContain(DULL)
        expect(text).not.toContain(DROPS)
        await other.made('Rain')
      }
    },
  )

  it.each<readonly [WorkKind, WorkKind]>([
    ['piece', 'sound'],
    ['sound', 'piece'],
  ])(
    'have codes of their own: what nothing looks for in a %s is not read by those of a %s',
    async (kind, other) => {
      const { made, hears, lessons } = studio()
      for (const [title, its, words] of [
        ['Rain', kind, 'material: too harsh'],
        ['Door', other, 'rooms: too harsh'],
        ['Snow', kind, 'too harsh'],
      ] as const) {
        const { name } = await made(title, report(title), { kind: its })
        await hears({ of: name, wrong: [words] })
      }
      // Said without a code, it is under the one that they had given it in things of that kind.
      expect(await lessons()).toEqual([
        `"too harsh" anywhere in a ${kind}, said of 2 ${kind}s.`,
        saidOnce('rooms: too harsh', 'door'),
      ])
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
    // That of the one sound is fine leaves the other one, and is no word on a rehearsal.
    await hears({ of: 'tock@1', fine: [DULL] })
    expect(await lessons()).toEqual([saidOnce(DULL, 'run'), saidOnce(DULL, 'tick alone')])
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

  it('are two works also where the name of the one went to the other', async () => {
    const first = studio()
    await first.made('Rain', HARBOUR, { kind: 'sound' })
    await first.hears({ of: 'rain@1', wrong: [DULL] })
    // The same folder, with nothing in it any more.
    const { made, hears, told } = studio({ ...first.host, works: markedWorks() })
    expect((await made('Rain', HARBOUR, { document: { title: 'Rain' } })).name).toBe('rain@1')
    await hears({ of: 'rain@1', wrong: [DULL] })
    expect((await told({}))[0]).toBe('They spoke of 2 works.')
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

  it('are the one that was made, where the other is a draft that has the name', async () => {
    const { host, made, told, turnedDown } = studio()
    await host.works.draft({ kind: 'sound', title: 'Rain', document: { title: 'Rain' } })
    const said = { wrong: [DULL] }
    const isDraft =
      'rain@draft is a draft, which nobody has heard. Make it, and keep what they say of the version it becomes.'
    expect(await turnedDown({ of: 'Rain', ...said })).toEqual([isDraft])
    await made('Rain')
    expect((await told({ of: 'Rain', ...said }))[0]).toBe(
      'Kept for rain-2@1, the only version there is.',
    )
    // With its version it is a name and no title, also where something has a title that reads like it.
    await made('Rain draft')
    expect(await turnedDown({ of: 'rain@draft', ...said })).toEqual([isDraft])
    await made('Rain', report('Rain'), { kind: 'rehearsal' })
    expect(await turnedDown({ of: 'Rain', ...said })).toEqual([
      '"Rain" can be a piece, rain-2@1, or a rehearsal, rain-3@1. Say which one they heard.',
    ])
  })

  it('leave the piece one with those before it in its title, also where a sound has the next number of that', async () => {
    const { made, hears, before } = studio()
    await made('Slow tide')
    await hears({ of: 'slow-tide@1', wrong: ['the end is odd'], liked: ['the melody'] })
    await made('Slow tide 2')
    await hears({ of: 'slow-tide-2@1', wrong: ['it drags'], liked: ['the groove'] })
    await made('Slow tide 3', report('Slow tide 3'), { kind: 'sound' })
    const told = async (): Promise<readonly string[][]> => {
      const text = await before('Slow tide 3')
      expect(text).not.toContain(' in others')
      return [under(text, OWN), under(text, LIKED)]
    }
    const drags = '"it drags" of slow-tide, last said of slow-tide-2@1'
    const odd =
      '"the end is odd" of slow-tide, last said of slow-tide@1, not said again of slow-tide-2@1, 1 render since'
    const liked = ['slow-tide-2@1: "the groove"', 'slow-tide@1: "the melody"']
    expect(await told()).toEqual([[drags, odd], liked])
    // It has another name than its title gives it, and is none of the others for that.
    expect((await made('Slow tide 3')).name).toBe('slow-tide-3-2@1')
    expect(await told()).toEqual([[drags, odd], liked])
    // What they take back on it is off, as on any later version.
    const said = { wrong: ['too bright'], fine: ['it drags'], liked: ['the start'] }
    await hears({ of: 'slow-tide-3-2@1', ...said })
    expect(await told()).toEqual([
      ['"too bright" of slow-tide-3, last said of slow-tide-3-2@1', odd],
      ['slow-tide-3-2@1: "the start"', ...liked],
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
