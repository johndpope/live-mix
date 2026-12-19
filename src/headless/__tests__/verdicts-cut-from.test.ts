// What somebody heard in a reel or in a trial is the very thing that was in it:
// that version of a piece, and that recording. Another one can have its name by
// now, or lie at its place, and what they said is none of that one's.

import { notLikedIn } from '../listening/tally'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { asDocument, type ReelDocument, type TrialDocument } from '../listening/kept'
import { digestIn } from '../listening/verdicts'
import { saidOfVersions } from '../tools/heard'
import { measureAudio } from '../tools/measure-audio'
import { callTool } from '../tools/tool'
import { type WorkKind } from '../tools/works'
import { hostOf, markedWorks } from './tools-support'
import {
  BLIND,
  HARBOUR,
  hidden,
  NAME,
  NARROW,
  REEL,
  report,
  studio,
  TRUTH,
  verdictsOrNone,
} from './verdicts-support'
import { soundOf } from './works-cases'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const OF = 'harbour-at-six@1'
const DULL = 'it is dull'

/** The same person and the same folder, once all that was made in it was thrown away. */
const emptied = ({ host }: ReturnType<typeof studio>) => studio({ ...host, works: markedWorks() })

/** What {} tells, in one text. */
const allOf = async ({ told }: ReturnType<typeof studio>): Promise<string> =>
  (await told({})).join('\n')

// --- What was made here ---------------------------------------------------------------------------

describe('a reel that says what it was cut from', () => {
  /** Harbour at six, which was thrown away since, with what a reel of it says that it was cut from. */
  async function thrownAway(kind: WorkKind = 'piece') {
    const first = studio()
    const { document } = await first.made(HARBOUR.title, HARBOUR, { kind })
    const digest = digestIn({ name: OF, document })
    return { its: emptied(first), digest, cutFrom: { kind, digest } }
  }

  /** The same, and another one that has its name by now: its claps are covered where the bass was. */
  async function madeAnew() {
    const all = await thrownAway()
    const problems = [hidden('claps', 14), hidden('claps', 31)]
    const other = report(HARBOUR.title, { problems, remarks: HARBOUR.remarks })
    await all.its.made(other.title, other, { document: { title: other.title, is: 'another' } })
    return all
  }

  const NOT_HERE = `Kept for ${NAME}, which was cut from ${OF}. No report of that is here, so none is kept beside it.`
  const TOLD = 'What each of its places was has been told, so no answer to them counts any more:'
  const ANEW = `What is called ${OF} here was made since, and is not what they heard. So this counts for the one that they did.`

  it('is answered for that one where another one has its name now', async () => {
    const { its, digest, cutFrom } = await madeAnew()
    await its.reel({ ...REEL, cutFrom })
    expect(await its.told({ of: NAME, yes: [1], no: [2, 3, 4] })).toEqual([
      ...[NOT_HERE, ANEW, 'The report was right about hidden_part (place 1).'],
      'They did not hear narrow (place 2), far_part (place 3) and hidden_part (place 4), which the report said.',
    ])
    const [verdict] = await its.kept()
    expect(verdict).toMatchObject({ work: OF, digest, reel: { of: OF, kind: 'piece' } })
    expect(verdict).not.toHaveProperty('report')
    expect(await its.score()).toEqual({
      ...{ hidden_part: { heard: 1, not: 0 }, narrow: { heard: 0, not: 1 } },
      far_part: { heard: 0, not: 1 },
    })
    // Nobody has heard the other one, nor any place of it.
    const { text } = await callTool(measureAudio, { of: OF }, its.host)
    expect(text).not.toContain('The person heard')
    expect(await its.told({ of: NAME })).toContain(
      'Each of its places has an answer, and a later one takes its place.',
    )
  })

  it('takes off what they said of a version before that one, also where another has its number now', async () => {
    const first = studio()
    const makesTwo = async (its: typeof first, is: number) => {
      await its.made(HARBOUR.title, HARBOUR, { document: { is } })
      return its.made(HARBOUR.title, HARBOUR, { document: { is: is + 1 } })
    }
    const { name, document } = await makesTwo(first, 0)
    await first.hears({ of: OF, wrong: [DULL] })
    const its = emptied(first)
    await makesTwo(its, 2)
    const cutFrom = { kind: 'piece', digest: digestIn({ name, document }) } as const
    await its.reel({ ...REEL, of: name, cutFrom })
    const text = await its.told({ of: NAME, fine: [DULL] })
    expect(text[1]).toContain(`What is called ${name} here was made since`)
    expect(text.at(-1)).toBe(`That takes off the lesson from what they said of ${OF}: "${DULL}".`)
  })

  it('is that where it is a blind one, and offers no call that would be on the other one', async () => {
    const { its, digest, cutFrom } = await madeAnew()
    await its.blindReel(TRUTH, { ...BLIND, cutFrom })
    // That something was made since says nothing of any place.
    expect((await its.told({ of: NAME, yes: [1] })).slice(0, 2)).toEqual([NOT_HERE, ANEW])
    const text = await its.told({ of: NAME, yes: [3], no: [2], wrong: ['hidden_part'] })
    expect(text.slice(0, 2)).toEqual([NOT_HERE, ANEW])
    expect(text).toContain('The report was right about hidden_part (place 3).')
    const last = (await its.kept()).at(-1)
    expect(last).toMatchObject({ work: OF, digest, reel: { kind: 'piece' } })
    expect(last).not.toHaveProperty('report')
    const again = await its.told({ of: NAME })
    expect(again).toContain(TOLD)
    expect(again.join()).not.toContain('goes with "of"')
  })

  it('leads to the piece itself where that is here', async () => {
    const its = studio()
    const { document } = await its.made(HARBOUR.title, HARBOUR)
    const digest = digestIn({ name: OF, document })
    await its.blindReel(TRUTH, { ...BLIND, cutFrom: { kind: 'piece', digest } })
    await its.told({ of: NAME, yes: [1, 3], no: [2] })
    const again = await its.told({ of: NAME })
    expect(again).toContain(TOLD)
    expect(again.at(-1)).toBe(`What they say of the piece itself goes with "of": "${OF}".`)
  })

  it('is of the piece that is here where that says nothing any more of what it asks about', async () => {
    const its = studio()
    const { document } = await its.made(HARBOUR.title, report(HARBOUR.title, { remarks: [NARROW] }))
    const cutFrom = { kind: 'piece', digest: digestIn({ name: OF, document }) } as const
    await its.reel({ ...REEL, places: REEL.places.slice(0, 1), cutFrom })
    expect((await its.told({ of: NAME, yes: [1] })).slice(0, 2)).toEqual([
      ...[`Kept for ${NAME}, which was cut from ${OF}.`],
      'The report was right about hidden_part (place 1).',
    ])
    expect((await its.kept())[0].report?.remarks).toEqual([NARROW])
  })

  it('is another one than what has its name and asks the same about another piece', async () => {
    const first = studio()
    const cutFrom = async (its: typeof first, is: number) => {
      const { document } = await its.made(HARBOUR.title, HARBOUR, { document: { is } })
      return { kind: 'piece', digest: digestIn({ name: OF, document }) } as const
    }
    await first.reel({ ...REEL, cutFrom: await cutFrom(first, 0) })
    await first.hears({ of: NAME, yes: [1, 3], no: [2, 4], said: 'gone there' })
    // One in another folder, and one in this folder once the first was thrown away, of which it
    // is still told what they said.
    const gone = [
      `What they said of ${NAME} (thrown away since) so far, the newest first:`,
      expect.stringContaining(`, cut from ${OF} (thrown away since): "gone there" Yes at: 1`),
    ]
    for (const [works, before] of [
      [markedWorks('another-folder'), []],
      [markedWorks(), gone],
    ] as const) {
      const its = studio({ ...first.host, works })
      await its.reel({ ...REEL, cutFrom: await cutFrom(its, 1 + before.length) })
      const [nothing, ...others] = await its.told({ of: NAME })
      expect(nothing).toMatch(
        before.length > 0
          ? /^Nothing was said of reel-of-harbour-at-six@1 yet\.$/
          : /^Nothing was said of reel-of-harbour-at-six@1\. Send the numbers of its places in "yes"/,
      )
      expect(others).toEqual(before)
      await its.hears({ of: NAME, no: [1], said: 'still there' })
      expect(await its.told({ of: NAME })).toEqual([
        `What they said of ${NAME} so far, the newest first:`,
        expect.stringMatching(
          /^- \S+: "still there" No at: 1 \(hidden_part of "bass" at 0:12, bridge, bar 5\)\.$/,
        ),
        'Open are 2, 3 and 4: a yes goes to "yes", a no to "no", and one they cannot tell to "unsure".',
        ...before,
      ])
    }
  })

  it('says of what kind that was, and which one, also where nothing has its name any more', async () => {
    const { its, digest, cutFrom } = await thrownAway('sound')
    await its.reel({ ...REEL, cutFrom })
    await its.hears({ of: NAME, wrong: [DULL] })
    expect((await its.kept())[0]).toMatchObject({ digest, reel: { kind: 'sound' } })
    expect(await its.lessons()).toEqual([
      `"${DULL}" of harbour-at-six, said once. ${OF} is not in this folder.`,
    ])
    expect(await its.before(HARBOUR.title)).not.toContain(DULL)
  })

  it('is on one work with what was said before that was thrown away, of whichever variation', async () => {
    const first = studio()
    const audio = [soundOf(0), soundOf(1)]
    const { document } = await first.made('Door', HARBOUR, { kind: 'sound', audio })
    const cutFrom = { kind: 'sound', digest: digestIn({ name: 'door@1', document }) } as const
    await first.reel({ ...REEL, of: 'door@1-2', cutFrom })
    await first.hears({ of: NAME, yes: [1] })
    const its = emptied(first)
    // By its name, and by that of the very one, they are found again.
    for (const of of ['door@1', 'door@1-2'])
      expect((await its.told({ of })).join()).toContain(': Yes at: 1 (hidden_part at 0:12')
    expect((await its.call({ of: 'door@1-1' })).text).toContain('nothing named "door@1-1"')
    await its.reel({ ...REEL, of: 'door@1-2', cutFrom })
    await its.hears({ of: NAME, no: [1] })
    expect(await its.score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
  })

  it('is told below what has the name of that by now, where the reel does not say which one it was', async () => {
    const its = studio()
    await its.reel()
    await its.hears({ of: NAME, yes: [1] })
    expect((await its.kept())[0]).not.toHaveProperty('digest')
    await its.made(HARBOUR.title, HARBOUR)
    const gone = [
      `What they said of ${OF} (thrown away since) so far, the newest first:`,
      `- 2026-12-15, of ${NAME}, cut from ${OF} (thrown away since): Yes at: 1 (hidden_part at 0:12, bridge, bar 5).`,
    ]
    const told = await its.told({ of: OF })
    expect([told[0], ...told.slice(-2)]).toEqual([`Nothing was said of ${OF} yet.`, ...gone])
    await its.hears({ of: OF, said: 'The new one.' })
    expect((await its.told({ of: OF })).slice(-2)).toEqual(gone)
  })

  it.each<[string, Pick<ReelDocument, 'cutFrom'>]>([
    ['which says what that was', { cutFrom: { kind: 'piece', digest: 'aaaabbbbcccc' } }],
    ['from before one did', {}],
  ])(
    'offers no call for a piece that is not here, once it was told: a blind one %s',
    async (_, more) => {
      const its = studio()
      await its.blindReel(TRUTH, { ...BLIND, ...more })
      await its.told({ of: NAME, yes: [1, 3], no: [2] })
      const again = await its.told({ of: NAME })
      expect(again).toContain(TOLD)
      expect(again.join()).not.toContain('goes with "of"')
    },
  )

  it.each<[string, unknown]>([
    ['in no form that can be read', 'harbour-at-six'],
    ['with something else for its kind', { kind: 5, digest: 'aaaabbbbcccc' }],
    ['with something else for what was in it', { kind: 'piece', digest: ['a', 'b'] }],
  ])('goes by the name where its document says it %s', async (_, cutFrom) => {
    const its = studio()
    await its.made(HARBOUR.title, HARBOUR)
    const document = { ...asDocument(REEL), cutFrom } as JsonObject
    await its.made(REEL.title, report(REEL.title), { kind: 'reel', document })
    expect(await its.told({ of: NAME, yes: [1] })).toContain(
      'The report was right about hidden_part of "bass" (place 1).',
    )
    expect((await its.kept())[0].reel?.kind).toBe('piece')
  })
})

// --- A file, and a sound of the library ---------------------------------------------------------------

describe('what was said at a reel of a file', () => {
  const FILE = '/home/ada/Records/Their song.wav'
  const [ONE, TWO] = ['lib:aaaabbbbcccc', 'lib:ddddeeeeffff']
  /** The name of the reel with this number. */
  const reelOf = (number: number): string => `reel-of-their-song@${number}`
  /** A reel of what lies at a place, which says what that was, or is from before it did. */
  const cutOf = (of: string, digest?: string): ReelDocument => ({
    ...{ ...REEL, title: 'Reel of Their song', of },
    ...(digest !== undefined && { cutFrom: { kind: 'file', digest } }),
  })

  it.each<[string, ReelDocument]>([
    ['a file', cutOf(FILE, ONE)],
    ['a file, from before a reel said what it was cut from', cutOf(FILE)],
    ['a sound of the library', cutOf(ONE, ONE)],
    ['a sound of the library, from before that', cutOf(ONE)],
  ])('is no lesson for what is made here, and is found by the reel: %s', async (_, document) => {
    const its = studio()
    await its.reel(document)
    const of = reelOf(1)
    await its.hears({ of, yes: [1], no: [2], wrong: ['it hums'], liked: ['the ending'] })
    expect(await its.before('Snow')).not.toMatch(/hums|ending|hidden_part|song|lib/)
    const all = await allOf(its)
    expect(all).toContain(`:\n- ${of}: "it hums"\n`)
    expect(all).not.toMatch(/lesson|Records|lib/)
    // It says as much as any other how often a report is right.
    expect(await its.score()).toEqual({
      ...{ hidden_part: { heard: 1, not: 0 }, narrow: { heard: 0, not: 1 } },
    })
    await its.hears({ of, fine: ['it hums'] })
    expect(await allOf(its)).not.toContain('it hums')
  })

  it('is told of each reel by itself, also where both are of one file', async () => {
    const its = studio()
    for (const number of [1, 2]) {
      await its.reel(cutOf(FILE, ONE))
      await its.hears({ of: reelOf(number), wrong: [`it hums ${number}`] })
    }
    expect(await allOf(its)).toContain(`- ${reelOf(2)}: "it hums 2"\n- ${reelOf(1)}: "it hums 1"\n`)
  })

  it('is told of the reel in each folder, where they heard the same file in two', async () => {
    const one = studio(hostOf({ works: markedWorks('one') }))
    const two = studio({ ...one.host, works: markedWorks('two') })
    for (const [n, its] of [one, two].entries()) {
      // One that asked the very same of it would be the very same reel.
      await its.reel({ ...cutOf(FILE, ONE), places: REEL.places.slice(n) })
      await its.hears({ of: reelOf(1), wrong: [`it hums ${n + 1}`] })
    }
    const all = await allOf(two)
    expect(all).toMatch(/^They spoke of 1 work\.\n/)
    expect(all).toContain(
      `:\n- ${reelOf(1)}: "it hums 2"\n- ${reelOf(1)} in another folder: "it hums 1"\n`,
    )
  })

  it('is of the folder that has the reel, also where nobody knows in which one it was said', async () => {
    const one = studio(hostOf())
    const two = studio({ ...one.host, works: markedWorks() })
    await one.reel(cutOf(FILE, ONE))
    await one.hears({ of: reelOf(1), wrong: ['it hums'] })
    expect((await one.kept())[0]).not.toHaveProperty('folder')
    expect(await allOf(one)).toContain(`:\n- ${reelOf(1)}: "it hums"\n`)
    expect(await allOf(two)).toContain(`:\n- ${reelOf(1)} in another folder: "it hums"\n`)
  })

  it.each<[string, string | undefined]>([
    ['which says what that was', ONE],
    ['from before a reel said that', undefined],
  ])(
    'is of the folder that has the reel, also where that has another name by now: one %s',
    async (_, digest) => {
      const { host, reel, hears } = studio(hostOf({ works: markedWorks('before') }))
      await reel(cutOf(FILE, digest))
      await hears({ of: reelOf(1), wrong: ['it hums'], liked: ['the ending'] })
      const lines = (where = ''): string[] => [
        ...[`- ${reelOf(1)}${where}: "it hums"`, `- ${reelOf(1)}${where}: "the ending"`],
      ]
      const moved = studio({
        ...host,
        works: { ...host.works, mark: () => Promise.resolve('since') },
      })
      const all = await moved.told({})
      expect(all.filter((line) => line.startsWith('- reel-'))).toEqual(lines())
      // One that asks the same of another file has its name in another folder.
      const other = studio({ ...host, works: markedWorks('another-one') })
      await other.reel(cutOf(FILE, TWO))
      const there = await other.told({})
      expect(there.filter((line) => line.startsWith('- reel-'))).toEqual(
        lines(' in another folder'),
      )
    },
  )

  it('is on that very file, and not on another one that lies at its place by now', async () => {
    const its = studio()
    await its.reel(cutOf('./mix.wav', ONE))
    await its.hears({ of: reelOf(1), yes: [1] })
    await its.reel(cutOf('./mix.wav', TWO))
    await its.hears({ of: reelOf(2), no: [1] })
    expect(await its.score()).toEqual({ hidden_part: { heard: 1, not: 1 } })
    expect(await allOf(its)).toMatch(/^They spoke of 2 works\.\n/)
    // The same one is that wherever it lies.
    await its.reel(cutOf(FILE, ONE))
    await its.hears({ of: reelOf(3), no: [1] })
    expect(await its.score()).toEqual({ hidden_part: { heard: 0, not: 2 } })
    expect(await allOf(its)).toMatch(/^They spoke of 2 works\.\n/)
  })

  it('is on another one for another place where nobody knows what was in them, however long that is', async () => {
    const its = studio()
    const folder = '/home/ada/A folder with a long name/And another one in it'
    for (const [n, file] of ['First song.wav', 'Second song.wav', 'First song.wav'].entries()) {
      await its.reel(cutOf(`${folder}/${file}`))
      await its.hears({ of: reelOf(n + 1), yes: [1] })
    }
    expect(await allOf(its)).toMatch(/^They spoke of 2 works\.\n/)
    expect(await its.score()).toEqual({ hidden_part: { heard: 2, not: 0 } })
  })

  it.each([
    [FILE, 'Their song.wav'],
    ['C:\\Records\\Their song.wav', 'Their song.wav'],
    [ONE, ONE],
  ])('is told by the name of the file: %s', async (of, called) => {
    const its = studio()
    await its.reel(cutOf(of, ONE))
    const [line] = await its.told({ of: reelOf(1), yes: [1] })
    expect(line).toBe(
      `Kept for ${reelOf(1)}, which was cut from ${called}. No report of that is here, so none is kept beside it.`,
    )
  })

  describe.each([
    ['its place', 'Mix wav', './mix.wav'],
    ['its place, which reads as one variation of that', 'Mix', './mix@1-2'],
  ])('where something that was made here has a name like %s', (_, title, place) => {
    it('is on the file', async () => {
      const its = studio()
      await its.made(title, HARBOUR)
      await its.reel(cutOf(place, ONE))
      const [, line] = await its.told({ of: reelOf(1), yes: [1] })
      expect(line).toBe('The report was right about hidden_part (place 1).')
      for (const all of [await its.kept(), await verdictsOrNone(its.host)]) {
        expect(all).toMatchObject([{ work: place, digest: ONE, reel: { of: place } }])
      }
    })

    it('is on none of the versions of that, also where nobody can say of which kind it is', async () => {
      const its = studio()
      const { name } = await its.made(title, HARBOUR)
      await its.reel(cutOf(place, ONE))
      await its.hears({ of: reelOf(1), no: [1] })
      const { works } = its.host
      const open = () => Promise.reject(new Error('it cannot be read'))
      for (const each of [works, { ...works, open }]) {
        expect(await saidOfVersions(name, await its.kept(), each)).toEqual([])
      }
    })
  })
})

// --- A sound of a trial ---------------------------------------------------------------------------------

describe('what was said of a file in a trial', () => {
  const [ONE, TWO] = ['lib:aaaabbbbcccc', 'lib:ddddeeeeffff']
  const trialOf = (content?: string, id = './take.wav'): TrialDocument => ({
    ...{ title: 'Trial of pads', as: 'pad' },
    sounds: [{ number: 1, id, ...(content !== undefined && { content }), name: 'take' }],
  })
  const LIKED = '- "take", as pad, in trial-of-pads@1: "like warm bread"'
  /** What is told once they did not like it any more: that alone. */
  const NOT_ANY_MORE =
    'They chose in 2 trials.\nWhat they did not like in trials, the newest first:\n- "take", as pad, in trial-of-pads@2: "harsh"'

  /** Tries what lies at a place, and says that they like it or do not. */
  async function hear(
    its: ReturnType<typeof studio>,
    trial: TrialDocument,
    said: JsonObject,
  ): Promise<void> {
    const { name } = await its.trial(trial)
    await its.hears({ of: name, ...said })
  }
  const notLiked = async ({ kept }: ReturnType<typeof studio>): Promise<string[]> =>
    notLikedIn(await kept()).map(({ of }) => of)

  it('is on that very file, and not on another one that lies at its place by now', async () => {
    const its = studio()
    await hear(its, trialOf(ONE), { liked: ['1: like warm bread'] })
    await hear(its, trialOf(TWO), { wrong: ['1: harsh'] })
    expect((await its.kept())[0].chosen?.sounds[0].content).toBe(ONE)
    expect(await allOf(its)).toContain(LIKED)
    expect(await notLiked(its)).toEqual(['trial-of-pads@2'])
    // Liked now, the first is what it was, and the other one is not taken back by that.
    await hear(its, trialOf(ONE), { liked: ['1'] })
    expect(await notLiked(its)).toEqual(['trial-of-pads@2'])
  })

  it.each([
    ['lies in another place by now', trialOf(ONE, '/home/ada/take.wav')],
    ['is a sound of the library by now', trialOf(undefined, ONE)],
  ])('is on that file where it %s', async (_, trial) => {
    const its = studio()
    await hear(its, trialOf(ONE), { liked: ['1: like warm bread'] })
    await hear(its, trial, { wrong: ['1: harsh'] })
    expect(await allOf(its)).toBe(NOT_ANY_MORE)
    await hear(its, trialOf(ONE), { liked: ['1'] })
    expect(await notLiked(its)).toEqual([])
  })

  it('goes by the place where it was kept before what was in it', async () => {
    const its = studio()
    await hear(its, trialOf(), { liked: ['1: like warm bread'] })
    expect(await allOf(its)).toContain(LIKED)
    await hear(its, trialOf(ONE), { wrong: ['1: harsh'] })
    expect(await allOf(its)).toBe(NOT_ANY_MORE)
    // And the other way round.
    const other = studio()
    await hear(other, trialOf(), { wrong: ['1: harsh'] })
    await hear(other, trialOf(ONE), { liked: ['1'] })
    expect(await notLiked(other)).toEqual([])
  })

  it.each([
    ['that is another one than this', 'another-one', ' in another folder'],
    // It can have been thrown away as well, and then it is in none.
    ['nobody knows that', undefined, ''],
  ])(
    'is told of what is offered again, and of what they liked, with the folder of the trial where %s',
    async (_, mark, where) => {
      const { host, trial, hears, told } = studio()
      const { name } = await trial()
      await hears({ of: name, wrong: ['1'], liked: ['4'], reject: ['1'] })
      for (const { name: kept, record } of (await host.records?.all('verdicts')) ?? []) {
        // What is undefined is not written.
        const its = JSON.parse(JSON.stringify({ ...record, folder: mark })) as JsonObject
        await host.records?.keep('verdicts', kept, its)
      }
      const there = studio({ ...host, works: markedWorks() })
      expect((await there.told({})).at(-1)).toBe(
        `- "Upright soft", as chords, in trial-of-chords@1${where}`,
      )
      expect((await there.told({ allow: ['felt-piano'] })).at(-1)).toBe(
        `What they said against number 1 of trial-of-chords@1${where} stays.`,
      )
      // In the folder of the trial there is something to send.
      expect((await told({ allow: ['felt-piano'] })).at(-1)).toContain('stays until they like it')
    },
  )
})
