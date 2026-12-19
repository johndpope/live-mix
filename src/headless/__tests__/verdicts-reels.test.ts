// What comes of the answers to a reel: of one they cannot give, of a blind reel
// that stays closed until each of its places has one, of a place that the
// report only came near to, and of a reel whose piece is gone or is another one
// by now.

import { afterEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type ReelDocument, type ReelRecord, type ReelTruth } from '../listening/kept'
import { type Verdict } from '../listening/verdicts'
import { type Moment, type Problem, type Remark, type RemarkCode, type Report } from '../report'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { makeMusic } from '../tools/make-music'
import { measureAudio } from '../tools/measure-audio'
import { memoryWorks } from '../tools/memory-works'
import { callTool, type HeadlessTool } from '../tools/tool'
import { BLIND, HARBOUR, hidden, NAME, NARROW, REEL, report, talk, TRUTH } from './verdicts-support'

const OF = 'harbour-at-six@1'

/** Where each of the three answers goes, as every line on open places says it. */
const WHERE = 'a yes goes to "yes", a no to "no", and one they cannot tell to "unsure".'

// --- Neither yes nor no --------------------------------------------------------------------------------

describe('a place where they cannot tell', () => {
  it('is kept as that, and counts for nothing and against nothing', async () => {
    const { made, reel, told, kept, labels, score } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    const text = await told({ of: NAME, said: 'Three? No idea.', yes: [1], unsure: [2, 4, 2] })
    expect(text).toContain(
      'They could not tell at 2 and 4, which counts for nothing and against nothing.',
    )
    expect(text).toContain('3 has no answer yet: one they cannot tell goes to "unsure".')
    expect((await kept())[0].unsure).toEqual([2, 4])
    expect(await labels()).toEqual(['+hidden_part bass told'])
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    await told({ of: NAME, said: 'And the third?' })
    expect((await kept())[1]).not.toHaveProperty('unsure')
  })

  it('takes back the answer they gave to it before, and gives way to a later one', async () => {
    const { made, reel, told, score } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    await told({ of: NAME, no: [2, 4] })
    expect(await score()).toEqual({
      ...{ narrow: { heard: 0, not: 1 }, hidden_part: { heard: 0, not: 1 } },
    })
    // The third has no answer that could be taken back.
    expect(await told({ of: NAME, unsure: [2, 3] })).toContain(
      'They could not tell at 2 and 3, which counts for nothing and against nothing. What they answered at 2 before counts no more.',
    )
    expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
    expect((await told({ of: NAME, unsure: [2] })).join()).not.toContain('counts no more')
    await told({ of: NAME, yes: [2] })
    expect(await score()).toMatchObject({ narrow: { heard: 1, not: 0 } })
  })

  it('takes nothing back where what they answered never counted', async () => {
    const { made, reel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    // Without a code nobody knows what it asks about.
    await reel({ ...REEL, places: [{ number: 1, question: 'Is it good here?' }] })
    const kept = `Kept for ${NAME}, which was cut from ${OF}.`
    expect(await told({ of: NAME, yes: [1] })).toEqual([kept])
    expect((await told({ of: NAME, unsure: [1] })).join()).not.toContain('counts no more')
  })

  it('is asked for in each reel by itself', async () => {
    const { made, reel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    await reel({ ...REEL, places: REEL.places.slice(0, 2) })
    await told({ of: NAME, yes: [1] })
    const other = 'reel-of-harbour-at-six@2'
    expect(await told({ of: other, unsure: [2] })).toContain(
      '1 has no answer yet: one they cannot tell goes to "unsure".',
    )
    expect((await told({ of: other, unsure: [1] })).join()).not.toContain('counts no more')
  })

  it('is that of its own reel alone, and leaves what they said of the piece', async () => {
    const { made, reel, told, score } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    await reel({ ...REEL, places: [REEL.places[1]].map((place) => ({ ...place, number: 1 })) })
    await told({ of: OF, wrong: ['narrow'] })
    await told({ of: NAME, no: [2] })
    // The same place of the piece is number 1 there, and 2 is no place of it.
    await told({ of: 'reel-of-harbour-at-six@2', unsure: [1] })
    expect(await score()).toEqual({ narrow: { heard: 0, not: 1 } })
    await told({ of: NAME, unsure: [2] })
    expect(await score()).toEqual({ narrow: { heard: 1, not: 0 } })
  })

  it('takes back no answer to a reel that was thrown away and had its name', async () => {
    const its = talk()
    await its.made(HARBOUR.title, HARBOUR)
    await its.reel()
    await its.told({ of: NAME, no: [2] })
    const next = talk({ ...its.host, works: memoryWorks() })
    await next.made(HARBOUR.title, HARBOUR)
    await next.reel({ ...REEL, places: REEL.places.slice(0, 2).reverse() })
    await next.told({ of: NAME, unsure: [2] })
    expect(await next.score()).toEqual({ narrow: { heard: 0, not: 1 } })
  })

  it('is in no other list, and is one that the reel has', async () => {
    const { made, reel, turnedDown } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    expect(await turnedDown({ of: NAME, yes: [1], no: [2], unsure: [1, 2, 9] })).toEqual([
      `${NAME} has no place 9. It has 1 to 4.`,
      '1 is in "yes" and in "unsure". Send it in one of the two.',
      '2 is in "no" and in "unsure". Send it in one of the two.',
    ])
  })

  it('is asked for where some have no answer, once, and never as a no', async () => {
    const { made, reel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    const first = await told({ of: NAME, said: 'The first is bad, the second is fine.' })
    expect(first[1]).toBe(`None of its places has an answer in that. It has 1 to 4: ${WHERE}`)
    const some = await told({ of: NAME, yes: [1], no: [2] })
    expect(some.at(-2)).toBe('3 and 4 have no answer yet: one they cannot tell goes to "unsure".')
    const then = await told({ of: NAME, said: 'And the others?' })
    expect(then[1]).toBe(`None of its places has an answer in that. Open are 3 and 4: ${WHERE}`)
    const last = await told({ of: NAME, unsure: [3], yes: [4] })
    expect(last.join()).not.toMatch(/no answer yet|Open are|None of/)
    const all = await told({ of: NAME, said: 'The first is fine after all.' })
    expect(all[1]).toBe(
      `None of its places has an answer in that. Each has one from before, and a later one takes its place: ${WHERE}`,
    )
    for (const line of [...first, ...some, ...then, ...last, ...all]) {
      expect(line).not.toMatch(/others to "no"|the rest to "no"/)
    }
  })
})

// --- Which places an answer is on ------------------------------------------------------------------------

/** What Harbour at six says where the bass is hidden at these moments. */
const hiddenAt = (at: readonly Moment[]): Report => ({
  ...HARBOUR,
  problems: [{ ...hidden('bass', 12), at }],
})

it.each<[string, readonly Moment[]]>([
  ['one that begins where the first ends', [12, 14].map((seconds) => ({ seconds, lasts: 2 }))],
  ['one half a second later, where neither has a length', [{ seconds: 12 }, { seconds: 12.5 }]],
])(
  'a no at the second of two places leaves what they said of the piece, which is heard at the first: %s',
  async (_, moments) => {
    const { made, reel, told, score } = talk()
    await made(HARBOUR.title, hiddenAt(moments))
    // It asks by the name of the code, and is still about no more than that place.
    const ask = { question: 'Hidden part?', code: 'hidden_part' } as const
    await reel({ ...REEL, places: moments.map((at, n) => ({ ...ask, number: n + 1, at })) })
    await told({ of: OF, wrong: ['hidden_part: bass'] })
    await told({ of: NAME, no: [2] })
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    await told({ of: NAME, no: [1] })
    expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
  },
)

it('a no at a place that has no moment is on what it asks about, and not on all that is under its code', async () => {
  const { made, reel, told, score } = talk()
  await made(HARBOUR.title, HARBOUR)
  await reel({ ...REEL, places: [{ number: 1, question: 'Hidden part?', code: 'hidden_part' }] })
  await told({ of: OF, wrong: ['hidden_part: the hats'] })
  await told({ of: NAME, no: [1] })
  expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
  expect((await told({})).join()).toContain('did not say: hidden_part in 1 version')
})

it('a no at a place with two moments in it is on both of them', async () => {
  const { made, reel, told, score } = talk()
  await made(HARBOUR.title, hiddenAt([{ seconds: 12 }, { seconds: 14 }]))
  await reel({ ...REEL, places: [{ ...REEL.places[0], at: { seconds: 11, lasts: 5 } }] })
  await told({ of: OF, wrong: ['hidden_part: bass'] })
  await told({ of: NAME, no: [1] })
  expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
})

it.each<[string, Moment | undefined]>([
  ['at a time', { seconds: 4 }],
  ['at none', undefined],
])(
  'a yes at a place that is of several is taken back once each of those is fine: %s',
  async (_, at) => {
    const { made, reel, told, labels, score } = talk()
    const said = '"hats" and "claps" play the same bar each over and over'
    const again = { code: 'one_bar', said, ...(at && { at: [at] }) } as const
    await made(HARBOUR.title, { ...HARBOUR, remarks: [again] })
    const question = 'Is it the same all the time?'
    await reel({ ...REEL, places: [{ number: 1, question, code: 'one_bar', ...(at && { at }) }] })
    await told({ of: NAME, yes: [1] })
    expect(await labels()).toEqual(['+one_bar told'])
    await told({ of: OF, fine: ['one_bar: hats'] })
    expect(await score()).toEqual({ one_bar: { heard: 1, not: 0 } })
    await told({ of: OF, fine: ['one_bar: claps'] })
    expect(await score()).toEqual({ one_bar: { heard: 0, not: 1 } })
  },
)

it('an answer to a place that begins before what it asks about is on what is nearest to it', async () => {
  const { made, reel, told, score } = talk()
  await made(HARBOUR.title, hiddenAt([{ seconds: 12 }, { seconds: 30 }]))
  const places = [10.5, 12, 28.5].map((seconds, n) => ({
    ...{ ...REEL.places[0], number: n + 1, at: { seconds } },
  }))
  await reel({ ...REEL, places })
  await told({ of: OF, wrong: ['hidden_part: bass'] })
  await told({ of: NAME, no: [1, 2] })
  expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
  await told({ of: NAME, no: [3] })
  expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
})

it('an answer to a place in the middle of what it asks about is on that, though another begins nearer', async () => {
  const { made, reel, told, score } = talk()
  await made(HARBOUR.title, hiddenAt([{ seconds: 4, lasts: 20 }, { seconds: 26 }]))
  const places = [22, 26].map((seconds, n) => ({
    ...{ ...REEL.places[0], number: n + 1, at: { seconds } },
  }))
  await reel({ ...REEL, places })
  await told({ of: OF, wrong: ['hidden_part: bass'] })
  await told({ of: NAME, no: [1] })
  expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
  await told({ of: NAME, no: [2] })
  expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
})

it('what a reel asks is no word of theirs, and a complaint in the same words stands beside the answer', async () => {
  const { made, reel, told } = talk()
  await made(HARBOUR.title, HARBOUR)
  await reel()
  await told({ of: OF, wrong: ['the bass gone here'] })
  for (const answer of ['no', 'yes']) {
    await told({ of: NAME, [answer]: [1] })
    expect(await told({})).toContain(`- ${OF}: "the bass gone here"`)
  }
})

it('words that the report on its piece leaves open are asked about in a reel that is not blind', async () => {
  const { made, reel, turnedDown } = talk()
  await made(HARBOUR.title, HARBOUR)
  await reel()
  const [asked, ...others] = await turnedDown({
    of: NAME,
    wrong: ['hidden_part: too much'],
    yes: [1],
  })
  expect(asked).toMatch(/^The report says hidden_part of "bass" and "strings", and what stands /)
  expect(others).toEqual([])
})

it('a no is on what was heard before, also where another reel begins that place at another moment', async () => {
  const { made, reel, told, score } = talk()
  // The bass is hidden at 12 seconds, and in a section for which the report has no room for a moment.
  const problem = { ...hidden('bass', 12), sections: ['bridge', 'coda'] }
  await made(HARBOUR.title, { ...HARBOUR, problems: [problem] })
  const [bass] = REEL.places
  for (const seconds of [10.5, 11]) {
    await reel({ ...REEL, places: [{ ...bass, at: { seconds } }] })
  }
  await told({ of: NAME, yes: [1] })
  expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
  await told({ of: 'reel-of-harbour-at-six@2', no: [1] })
  expect(await score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
})

// --- A blind reel ----------------------------------------------------------------------------------------

describe('a blind reel', () => {
  afterEach(() => {
    vi.useRealTimers()
  })
  const [CLEAN, SPOILT, FOUND] = TRUTH.truth ?? []

  /** Keeps what was said of it as a call did before it stayed closed: with nothing on which reel that was. */
  const keepOld = async (
    { records }: ToolHost,
    turn: number,
    its: Partial<Verdict>,
  ): Promise<void> => {
    const old: Verdict = {
      ...{ form: 1, of: NAME, kind: 'reel', title: BLIND.title, work: OF, turn },
      ...{ when: `2026-12-14T17:00:0${turn}.000Z`, labels: [], ...its },
    }
    await records?.keep('verdicts', `an old one ${turn}`, old as unknown as JsonObject)
  }

  it('stays closed until each of its places has an answer, over as many calls as it takes', async () => {
    const { made, blindReel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    const kept = `Kept for ${NAME}, which was cut from ${OF}.`
    const how = `What each of them was is told once they all have one, in as many calls as it takes: ${WHERE}`
    const words = 'Two is weird. Did not get to the others yet.'
    expect(await told({ of: NAME, said: words, yes: [2] })).toEqual([
      ...[kept, `Of its places 2 has an answer, and 1 and 3 are open. ${how}`],
    ])
    expect(await told({ of: NAME, unsure: [1] })).toEqual([
      ...[kept, `Of its places 1 and 2 have answers, and 3 is open. ${how}`],
    ])
    expect(await told({ of: NAME, said: 'The third later.' })).toEqual([
      ...[kept, `Of its places 1 and 2 have answers, and 3 is open. ${how}`],
    ])
    const last = await told({ of: NAME, no: [3] })
    expect(last[1]).toBe('Now it can be told what each place was:')
    expect(last.slice(2, 5).map((line) => line.replace(/: .*\. (?=They)/, ': '))).toEqual([
      '- 1, at 0:08 in bridge, bar 3: They could not tell.',
      '- 2, at 1:12 in bridge, bar 13: They said yes, so they heard it.',
      '- 3, at 0:30: They said no, so they did not hear it.',
    ])
  })

  it('gives away nothing of what its places are while it is closed', async () => {
    const { made, blindReel, told, call } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    const before = (await call({})).data
    const said = { yes: [2, 3], wrong: ['hidden_part: strings', 'far_part: lead', 'it hums'] }
    const all = [
      ...(await told({ of: NAME, ...said })),
      ...(await told({ of: NAME })),
      ...(await told({})),
    ].filter((line) => !line.startsWith('- 20'))
    for (const line of all) {
      expect(line).not.toMatch(/spoilt|clean|turned down|the report|0:|1:12|count for/)
    }
    expect(all).toContain('What they say of it in words is held against its places then as well.')
    expect(all).toContain(
      `A blind reel counts once each of its places has an answer. Still open: ${NAME} at 1.`,
    )
    expect(all.join()).not.toContain('In blind reels')
    // A program that reads the counts is told as little.
    expect((await call({})).data).toEqual(before)
  })

  it('gives away as little where one that had its name was told and thrown away', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
    /** All ways to read what they said, with an answer to two places of the open one, which has these. */
    const readings = async (truth: readonly ReelTruth[]): Promise<string[]> => {
      const first = talk()
      await first.made(HARBOUR.title, HARBOUR)
      await first.blindReel()
      await first.told({ of: NAME, yes: [2], no: [1, 3] })
      // The folder is empty now, and the same piece and another reel of it are made anew.
      const { made, blindReel, host } = talk({ ...first.host, works: memoryWorks() })
      await made(HARBOUR.title, HARBOUR)
      const places = truth.map((its, n) => ({ ...its, number: n + 1 }))
      await blindReel({ ...TRUTH, truth: places, when: new Date().toISOString() })
      const all: string[] = []
      const read = async (tool: HeadlessTool, args: JsonObject): Promise<void> => {
        all.push((await callTool(tool, args, host)).text)
      }
      await read(keepVerdict, { of: NAME, yes: [1], no: [2] })
      for (const of of ['harbour-at-six', OF, NAME]) await read(keepVerdict, { of })
      await read(keepVerdict, {})
      for (const of of [OF, NAME]) await read(measureAudio, { of })
      await read(makeMusic, { from: OF })
      return all
    }
    const one = await readings([SPOILT, CLEAN, FOUND])
    expect(one[1]).toContain('Yes at: 1. No at: 2.')
    expect(one[1]).toContain('Yes at: 2 (spoilt on purpose). No at: 1 (clean ')
    // With other places it says the same to the letter.
    expect(await readings([FOUND, SPOILT, CLEAN])).toEqual(one)
  })

  describe('with words on what a report can say', () => {
    /** A reel of two places. The first was found in a report that says nothing that is wrong, or more than that. */
    const begin = async (its: Report) => {
      const all = talk()
      await all.made(HARBOUR.title, its)
      const found: ReelTruth = {
        ...{ number: 1, what: 'found', code: 'narrow', said: NARROW.said, at: { seconds: 3 } },
      }
      const places = BLIND.places.slice(0, 2)
      await all.blindReel({ ...TRUTH, truth: [found, SPOILT] }, { ...BLIND, places })
      return all
    }
    const REPORTS = [{ ...HARBOUR, problems: [] }, HARBOUR]

    it.each([
      'hidden_part: too much',
      'hidden_part, and the claps come late',
      'hidden_part: the claps are fine but the bass is gone',
    ])('asks nothing about them, since that would tell what it says: %s', async (words) => {
      for (const its of REPORTS) {
        const { told, score } = await begin(its)
        expect((await told({ of: NAME, wrong: [words] })).slice(1)).toEqual([
          `None of its places has an answer yet: 1 and 2 are open. What each of them was is told once they all have one, in as many calls as it takes: ${WHERE}`,
          'What they say of it in words is held against its places then as well.',
        ])
        const last = await told({ of: NAME, yes: [1, 2], fine: [words] })
        expect(last.at(-1)).toContain('" does not count for harbour-at-six@1, because a place of ')
        expect(await score()).toEqual({})
      }
    })

    it('asks about those that they leave out only where something is fine, by itself alone', async () => {
      const words = ['hidden_part: everything except the strings']
      for (const its of REPORTS) {
        const { told, turnedDown } = await begin(its)
        expect((await told({ of: NAME, wrong: words })).slice(2)).toEqual([
          'What they say of it in words is held against its places then as well.',
        ])
        expect(await turnedDown({ of: NAME, fine: words })).toEqual([
          'hidden_part in "fine" would take in "strings", of which it says the contrary. Send an entry for each part or section that is fine, by its name.',
        ])
      }
    })

    it.each<[JsonObject, readonly string[]]>([
      [{ wrong: ['hidden_part'], fine: ['hidden_part'] }, ['hidden_part']],
      [{ wrong: ['hidden_part: claps'], fine: ['hidden_part'] }, ['hidden_part of "claps"']],
      // It can be there and not be the bass.
      [{ wrong: ['hidden_part'], fine: ['hidden_part: bass'] }, []],
    ])('turns down what is against each other by itself alone: %j', async (said, those) => {
      for (const its of REPORTS) {
        const { call } = await begin(its)
        const { text, failed = false } = await call({ of: NAME, ...said })
        expect(failed).toBe(those.length > 0)
        expect(text.split('\n').filter((line) => line.includes('as heard and as not'))).toEqual(
          those.map((one) => `- ${one} is in it as heard and as not heard. Send one of the two.`),
        )
      }
    })
  })

  it('holds words that were said while it was closed against its places once it is told', async () => {
    const { made, blindReel, told, score, kept } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    await told({ of: NAME, yes: [3], wrong: ['hidden_part: strings', 'far_part: lead'] })
    expect((await kept())[0].labels.every(({ aside }) => aside)).toBe(true)
    expect(await score()).toEqual({})
    const text = await told({ of: NAME, no: [1, 2] })
    expect(text).toContain('The report was right about hidden_part of "strings" (place 3).')
    expect(text.at(-2)).toMatch(/^"far_part: lead" does not count for harbour-at-six@1, because /)
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    // What they are not sure of any more once it was told takes nothing back.
    await told({ of: NAME, unsure: [3] })
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
  })

  it('is not waited for any more where it was thrown away itself', async () => {
    const { made, blindReel, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    await told({ of: NAME, yes: [2] })
    const isOpen = `A blind reel counts once each of its places has an answer. Still open: ${NAME} at 1 and 3.`
    expect(await told({})).toEqual([isOpen])
    const { works } = host
    const cannotRead = { ...works, open: () => Promise.reject(new Error('it is no folder')) }
    expect(await talk({ ...host, works: cannotRead }).told({})).toEqual([isOpen])
    const later = talk({ ...host, works: memoryWorks() })
    expect((await later.told({})).join()).not.toContain('Still open')
  })

  it('is not waited for any more where another one has its name now', async () => {
    const { made, blindReel, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    await told({ of: NAME, yes: [2] })
    const later = talk({ ...host, works: memoryWorks() })
    await later.made(HARBOUR.title, HARBOUR)
    await later.blindReel({ ...TRUTH, truth: TRUTH.truth?.slice(1) })
    expect((await later.told({})).join()).not.toContain('Still open')
    await later.told({ of: NAME, no: [2] })
    expect(await later.told({})).toEqual([
      `A blind reel counts once each of its places has an answer. Still open: ${NAME} at 3.`,
    ])
  })

  it('is told by the last that is kept of two calls that answer all of it at one moment', async () => {
    const { made, blindReel, told, score, kept } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    const wrong = ['hidden_part: strings', 'far_part: lead']
    const both = await Promise.all([
      ...[told({ of: NAME, yes: [3], wrong }), told({ of: NAME, no: [1, 2] })],
    ])
    const text = both.find((lines) => lines[1] === 'Now it can be told what each place was:') ?? []
    expect(text.slice(2, 5).map((line) => line.replace(/: .*\. (?=They)/, ': '))).toEqual([
      '- 1, at 0:08 in bridge, bar 3: They said no.',
      '- 2, at 1:12 in bridge, bar 13: They said no, so they did not hear it.',
      '- 3, at 0:30: They said yes, so they heard something there.',
    ])
    // Their words are held against its places as they are where the calls come one after the other.
    expect(text).toContain('The report was right about hidden_part of "strings" (place 3).')
    expect(text.join()).toContain('"far_part: lead" does not count for harbour-at-six@1, because ')
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    expect((await kept()).map(({ reel }) => reel?.isTold)).toEqual([undefined, undefined])
    expect(await told({ of: NAME })).toContainEqual(expect.stringMatching(/ has been told, so /))
  })

  it('leaves all that was said of anything else as it was where two calls at one moment open it', async () => {
    const its = talk()
    await its.made(HARBOUR.title, HARBOUR)
    await its.told({ of: OF, wrong: ['hidden_part: strings', 'late claps'] })
    // One with other places had its name before.
    await its.blindReel({ ...TRUTH, truth: TRUTH.truth?.slice(1) })
    await its.told({ of: NAME, yes: [2, 3], wrong: ['hidden_part'] })
    const before = await its.kept()
    const { made, blindReel, told, kept } = talk({ ...its.host, works: memoryWorks() })
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    const both = await Promise.all([
      ...[told({ of: NAME, yes: [3], wrong: ['narrow'] }), told({ of: NAME, no: [1, 2] })],
    ])
    const text = both.find((lines) => lines[1] === 'Now it can be told what each place was:') ?? []
    expect(text[2]).toMatch(/^- 1, .* They said no\.$/)
    expect((await kept()).slice(0, before.length)).toEqual(before)
  })

  it('stays closed for two calls at one moment that leave a place open between them', async () => {
    const { made, blindReel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    const both = await Promise.all([
      ...[told({ of: NAME, yes: [3], wrong: ['hidden_part'] }), told({ of: NAME, no: [1] })],
    ])
    for (const [, line] of both) expect(line).toMatch(/^Of its places .* What each of them was is /)
    expect(both.join()).not.toMatch(/spoilt|clean|the report/)
    expect((await told({ of: NAME, no: [2] }))[1]).toBe('Now it can be told what each place was:')
  })

  it('takes the last answer to each place before it is told, and none after that', async () => {
    const { made, blindReel, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    await told({ of: NAME, yes: [2, 1] })
    await told({ of: NAME, no: [2], unsure: [1] })
    await told({ of: NAME, no: [1], unsure: [3] })
    const counted =
      'In blind reels they said yes to what was spoilt 0 times in 1 and to what was clean 0 times in 1.'
    expect(await told({})).toContain(counted)
    const [, head, ...lines] = await told({ of: NAME, yes: [2], no: [1], unsure: [3] })
    expect(head).toBe(
      'It was told before what each place was, so these answers are kept and do not count:',
    )
    // Each is told with what they say of it now.
    expect(lines.slice(0, 3).map((line) => line.replace(/^- (\d).*\. (?=They)/, '$1: '))).toEqual([
      ...['1: They said no.', '2: They said yes.', '3: They could not tell.'],
    ])
    expect(await told({})).toContain(counted)
    // Of a place that they say nothing of now there is nothing to tell but what it was.
    const [, , ...some] = await told({ of: NAME, yes: [2] })
    expect(some.slice(0, 3).map((line) => /They .*$/.exec(line)?.[0])).toEqual([
      ...[undefined, 'They said yes.', undefined],
    ])
    expect(await told({ of: NAME })).toEqual(
      expect.arrayContaining([
        'What each of its places was has been told, so no answer to them counts any more:',
        `What they say of the piece itself goes with "of": "${OF}".`,
      ]),
    )
  })

  it('that was answered before it stayed closed is told already, and counts as it did', async () => {
    const { made, blindReel, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    // The first with an answer in it was told what all of them were, and words alone were not.
    await keepOld(host, 1, { said: 'odd', blind: [] })
    const [head, odd, closed] = await told({ of: NAME })
    expect([head, odd]).toEqual([
      ...[`What they said of ${NAME} so far, the newest first:`, '- 2026-12-14: "odd"'],
    ])
    expect(closed).toMatch(/^None of its places has an answer yet: /)
    await keepOld(host, 2, { blind: [{ number: 2, heard: true, truth: SPOILT }] })
    // Of two that came at once it was the first to a place that counted, and none that came later.
    await keepOld(host, 3, { blind: [{ number: 2, heard: false, truth: SPOILT }] })
    await keepOld(host, 4, { blind: [{ number: 1, heard: true, truth: CLEAN, aside: true }] })
    const counted = 'In blind reels they said yes to what was spoilt 1 time in 1.'
    expect(await told({})).toEqual([counted])
    // Whoever reads it again is told what each place was, though nothing says of which reel it is.
    const from = `- 2026-12-14, of ${NAME}, cut from ${OF} (thrown away since): `
    expect((await told({ of: OF })).slice(-4, -1)).toEqual([
      `${from}Yes at: 1 (clean at 0:08, bridge, bar 3).`,
      ...['No', 'Yes'].map((said) => `${from}${said} at: 2 (spoilt on purpose).`),
    ])
    const late: readonly JsonObject[] = [
      { yes: [1, 3], no: [2] },
      ...[{ unsure: [1, 2, 3] }, { unsure: [2] }],
    ]
    for (const each of late) {
      expect((await told({ of: NAME, ...each }))[1]).toMatch(/^It was told before /)
      // Neither does it count, nor does the reel wait for anything.
      expect(await told({})).toEqual([counted])
    }
  })

  it.each<[string, Partial<Verdict>]>([
    [
      'another one with the same places was told',
      { of: 'reel-of-harbour-at-six@2', blind: [{ number: 2, heard: true, truth: SPOILT }] },
    ],
    [
      'one was told that had its name and one of its places',
      {
        blind: [
          { number: 2, heard: true, truth: SPOILT },
          { number: 1, heard: true, truth: { ...CLEAN, at: { seconds: 20 } } },
        ],
      },
    ],
  ])('stays closed where %s', async (_, its) => {
    const { made, blindReel, told, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    await keepOld(host, 1, its)
    expect((await told({ of: NAME, yes: [2] }))[1]).toMatch(
      /^Of its places 2 has an answer, and 1 and 3 are open\. /,
    )
    // It was known what the places of that one were, so nobody is to send those answers for this one.
    expect((await told({})).join()).not.toContain('Send this again')
  })

  it('is told with no words from before it stayed closed, which can be on another one', async () => {
    const { made, blindReel, told, labels, host } = talk()
    await made(HARBOUR.title, HARBOUR)
    await blindReel()
    const strings = { words: 'hidden_part: strings', code: 'hidden_part', about: 'strings' }
    await keepOld(host, 1, {
      ...{ said: 'odd', blind: [] },
      labels: [{ ...strings, heard: true, told: true, aside: true }],
    })
    await told({ of: NAME, yes: [3], no: [1, 2] })
    expect(await labels()).toEqual([])
  })

  it('counts a yes for a code only where their words name that one', async () => {
    const { made, blindReel, told, labels, score } = talk()
    const limited: Remark = {
      ...{ code: 'limited', said: 'the peaks are held down by 9 dB', at: [{ seconds: 4 }] },
    }
    await made(HARBOUR.title, { ...HARBOUR, remarks: [limited, NARROW] })
    const truth: ReelRecord['truth'] = [
      { number: 1, what: 'found', at: { seconds: 4 }, code: 'limited', said: limited.said },
      { ...CLEAN, number: 2 },
    ]
    await blindReel({ ...TRUTH, truth }, { ...BLIND, places: BLIND.places.slice(0, 2) })
    const text = await told({ of: NAME, yes: [1], no: [2], wrong: ['narrow'] })
    expect(text.join()).not.toContain('The report was right about')
    expect(await labels()).toEqual(['+narrow told aside'])
    expect(await score()).toEqual({})
  })

  it('counts none for the piece at the place that was spoilt, whatever that is called', async () => {
    const { made, blindReel, told, labels, score } = talk()
    await made(HARBOUR.title, HARBOUR)
    // The report says it of the strings there, and here it is what was done to it.
    const at = { seconds: 30 }
    const truth: ReelRecord['truth'] = [CLEAN, { ...SPOILT, at, code: 'hidden_part' }]
    await blindReel({ ...TRUTH, truth }, { ...BLIND, places: BLIND.places.slice(0, 2) })
    await told({ of: NAME, yes: [2], no: [1], wrong: ['hidden_part: strings'] })
    expect(await labels()).toEqual(['+hidden_part strings told aside'])
    expect(await score()).toEqual({})
  })
})

// --- What the report only came near to -------------------------------------------------------------------

describe('a yes at a place that the report only came near to', () => {
  const MISSED = 'They heard what the report did not say: far_part in 1 version.'

  it('is something that it missed, and nothing it was right about', async () => {
    const { made, reel, told, score } = talk()
    await made(HARBOUR.title, HARBOUR)
    await reel()
    expect(await told({ of: NAME, yes: [3] })).toContain(
      'They heard far_part of "lead" (place 3), which the report did not say: it missed that.',
    )
    expect(await score()).toEqual({})
    const counts = await told({})
    expect(counts).toContain(MISSED)
    expect(counts.join()).not.toContain('What the reports said was right')
  })

  it('is that also where the report says the same of somebody else, and is not of them', async () => {
    const { made, reel, told } = talk()
    // Of what it came near to it has nothing, as those that were made before that was kept.
    await made(HARBOUR.title, { ...HARBOUR, close: undefined })
    const place = { ...REEL.places[3], question: 'Is the lead gone here?', near: true as const }
    await reel({ ...REEL, places: [place] })
    expect(await told({ of: NAME, yes: [4] })).toContain(
      'They heard hidden_part (place 4), which the report did not say: it missed that.',
    )
  })

  it('is that in a blind reel too, where their words name it', async () => {
    const { made, blindReel, told, score } = talk()
    await made(HARBOUR.title, HARBOUR)
    const [clean, spoilt, found] = TRUTH.truth ?? []
    const near = { code: 'far_part', said: '"lead" is far away', at: { seconds: 20 } } as const
    await blindReel({ ...TRUTH, truth: [clean, spoilt, { ...found, ...near }] })
    expect(await told({ of: NAME, yes: [2, 3], no: [1], wrong: ['far_part: lead'] })).toContain(
      'They heard far_part of "lead" (place 3), which the report did not say: it missed that.',
    )
    expect(await score()).toEqual({})
    expect(await told({})).toContain(MISSED)
  })
})

// --- The piece it was cut from ---------------------------------------------------------------------------

describe('a reel whose piece was thrown away', () => {
  /** What is said of a reel where the same records are there, and of the works nothing but what is made now. */
  const later = ({ host }: ReturnType<typeof talk>) => talk({ ...host, works: memoryWorks() })

  it('counts nothing for the report at a place that it only came near to', async () => {
    const { reel, told, labels, score } = later(talk())
    // What it came near to at the first of them it said at the last one.
    const places = REEL.places.map((place) =>
      [1, 3].includes(place.number) ? { ...place, near: true as const } : place,
    )
    await reel({ ...REEL, places })
    const text = await told({ of: NAME, yes: [1, 3, 4] })
    expect(text).toContain('The report was right about hidden_part (place 4).')
    expect(text).toContain(
      'They heard hidden_part (place 1) and far_part (place 3), which the report did not say: it missed them.',
    )
    expect(await labels()).toEqual(['+hidden_part', '+far_part', '+hidden_part told'])
    expect(await score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    // Neither is it something that the report said where they say it in words.
    await told({ of: NAME, wrong: ['far_part', 'hidden_part'] })
    expect(await labels()).toEqual(['+far_part aside', '+hidden_part told'])
  })

  it.each<[string, ReelDocument | undefined, Partial<Problem>?]>([
    ['a plain one', REEL],
    ['a blind one', undefined],
    [
      'one with something else at the same time',
      REEL,
      { code: 'empty_section', at: [{ seconds: 12 }] },
    ],
  ])('counts for nothing where another one has its name now: %s', async (_, plain, there) => {
    const its = later(talk())
    const claps = hidden('claps', 35)
    const problems = [claps, ...(there ? [{ ...claps, ...there }] : [])]
    const other = report(HARBOUR.title, { problems })
    await its.made(other.title, other)
    if (plain) await its.reel(plain)
    else await its.blindReel()
    const text = await its.told({ of: NAME, yes: [1, 3], no: [2], wrong: ['hidden_part: claps'] })
    expect(text[0]).toBe(
      `Kept for ${NAME}, which was cut from ${OF}. No report of that is here, so none is kept beside it.`,
    )
    expect(text.join()).not.toMatch(/was right about|it missed|They did not hear/)
    if (plain) {
      expect(text[1]).toBe(
        `What is called ${OF} now is another piece: its report says nothing of what this reel asks about. So this is kept, and does not count.`,
      )
    }
    const [verdict] = await its.kept()
    expect([verdict.report, verdict.digest]).toEqual([undefined, undefined])
    expect(await its.score()).toEqual({})
    const counts = (await its.told({})).join('\n')
    expect(counts).not.toContain('They heard what the report did not say')
    // What they say of the other one by its own name is another matter.
    expect(await its.told({ of: OF, wrong: ['hidden_part'] })).toContain(
      'The report was right about hidden_part of "claps".',
    )
    expect(await its.score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
  })

  it('is told of what they say of a blind one, and nobody is sent to a piece that is not there', async () => {
    const { blindReel, told } = later(talk())
    await blindReel()
    const text = await told({ of: NAME, yes: [1, 3], no: [2], wrong: ['dry', 'it hums'] })
    expect(text[2]).toMatch(/ They said yes\.$/)
    expect(text).toContain(
      '"dry" and "it hums" do not count for the piece, because a place of this reel can be spoilt.',
    )
    expect(text.join()).not.toMatch(/send|make_music/)
  })

  it('has no more to say of words in "fine" where another one has its name now', async () => {
    const { made, reel, told } = later(talk())
    await made(HARBOUR.title, report(HARBOUR.title, { remarks: [NARROW] }))
    await reel({ ...REEL, places: REEL.places.slice(0, 1) })
    await told({ of: OF, wrong: ['late claps'] })
    // Of the other one they stand under what nothing looks for, and there they are not taken off by this.
    const [, isOther, ...more] = await told({ of: NAME, yes: [1], fine: ['late claps', 'timing'] })
    expect(isOther).toMatch(/^What is called harbour-at-six@1 now is another piece: /)
    expect(more).toEqual([])
    expect(await told({})).toContain(`- ${OF}: "late claps"`)
  })

  it('keeps such words as they were said, and not as a complaint that has a "the" more', async () => {
    const first = talk()
    await first.made(HARBOUR.title, HARBOUR)
    await first.told({ of: OF, wrong: ['the claps are late'] })
    const { made, reel, told, kept } = later(first)
    await made(HARBOUR.title, report(HARBOUR.title, { remarks: [NARROW] }))
    await reel({ ...REEL, places: REEL.places.slice(0, 1) })
    await told({ of: NAME, fine: ['claps are late'] })
    expect((await kept()).at(-1)?.labels).toEqual([
      expect.objectContaining({ words: 'claps are late', heard: false, aside: true }),
    ])
  })

  it('has nothing to say there of what still stands of the piece that it was cut from', async () => {
    const first = talk()
    await first.made(HARBOUR.title, HARBOUR)
    await first.told({ of: OF, wrong: ['hidden_part', 'late claps'] })
    const { made, reel, told } = later(first)
    await made(HARBOUR.title, report(HARBOUR.title, { remarks: [NARROW] }))
    await reel({ ...REEL, places: REEL.places.slice(0, 1) })
    expect(await told({ of: NAME, yes: [1], fine: ['the end'], liked: ['the groove'] })).toEqual([
      expect.stringMatching(/^Kept for reel-of-harbour-at-six@1, /),
      expect.stringMatching(/^What is called harbour-at-six@1 now is another piece: /),
    ])
  })

  it('says what they heard before still stands, and names a way to take it back only where that works', async () => {
    const first = talk()
    await first.made(HARBOUR.title, HARBOUR)
    await first.told({ of: OF, wrong: ['dark', 'late claps'] })
    const { reel, told } = later(first)
    await reel()
    const text = await told({ of: NAME, fine: ['the end'] })
    expect(text.slice(2)).toEqual([
      expect.stringMatching(/^"the end" in "fine" is no code of a report, so it answers nothing\./),
      'Under what nothing looks for there is still "late claps". The very words of one in "fine" take it off.',
      'What they heard before still stands: dark.',
    ])
    expect(await told({ of: NAME, fine: ['late claps'] })).toContain(
      'That takes back what they said before: "late claps".',
    )
    // Nobody knows any more whether the report said that code, so it takes nothing back.
    expect((await told({ of: NAME, fine: ['dark'] })).slice(2)).toEqual([
      'Whether the report said dark is not known any more, so that does not count.',
    ])
    expect(await told({})).toContain('They heard what the report did not say: dark in 1 version.')
  })

  it('is answered in words as well where one of its places does not say what it asks about', async () => {
    const { reel, told, labels } = later(talk())
    await reel({ ...REEL, places: [REEL.places[0], { number: 2, question: 'Is it good here?' }] })
    await told({ of: NAME, yes: [1], no: [2], wrong: ['it hums', 'hidden_part'] })
    expect(await labels()).toEqual([
      ...['+"it hums"', '+hidden_part told', '+hidden_part told', '-"Is it good here?" aside'],
    ])
  })

  // Its first and its last place both ask about a hidden part, and of whom is not known any more.
  it.each<[JsonObject, readonly string[]]>([
    [{ yes: [1], no: [4], wrong: ['hidden_part: bass'] }, ['+', '+', '-']],
    [{ yes: [1], no: [4], fine: ['hidden_part: strings'] }, ['-', '+', '-']],
    [{ no: [4], wrong: ['hidden_part: bass'] }, ['+', '-']],
    [
      { yes: [4], no: [1], wrong: ['hidden_part: strings'], fine: ['hidden_part: bass'] },
      ['+', '-', '-', '+'],
    ],
  ])('is answered with words that one of its places can be of: %j', async (said, all) => {
    const { reel, told, labels } = later(talk())
    await reel()
    await told({ of: NAME, ...said })
    expect(await labels()).toEqual(all.map((is) => `${is}hidden_part told`))
  })

  it('is answered with such words also where a place on something else has that answer too', async () => {
    const { reel, told, labels } = later(talk())
    await reel()
    await told({ of: NAME, yes: [1, 2], fine: ['hidden_part: strings'] })
    expect(await labels()).toEqual(['-hidden_part told', '+hidden_part told', '+narrow told'])
  })

  it.each([
    ['both of them', false],
    ['the later one', true],
  ])('takes no word on one part for one on another, thrown away before %s', async (_, isHere) => {
    const first = talk()
    const next = later(first)
    if (isHere) await first.made(HARBOUR.title, HARBOUR)
    for (const { reel } of [first, next]) await reel()
    await (isHere ? first : next).told({ of: NAME, wrong: ['hidden_part: strings'] })
    await next.told({ of: NAME, fine: ['hidden_part: bass'] })
    expect(await next.score()).toEqual({ hidden_part: { heard: 1, not: 0 } })
    await next.told({ of: NAME, fine: ['hidden_part: the strings'] })
    expect(await next.score()).toEqual({ hidden_part: { heard: 0, not: 1 } })
  })

  it.each<[string, boolean, JsonObject, readonly string[]]>([
    ['a blind one', false, { yes: [1] }, ['+hidden_part told aside', '-hidden_part told aside']],
    [
      'where another one has its name now',
      true,
      { yes: [4], no: [1] },
      ['+', '-', '-', '+'].map((is) => `${is}hidden_part aside`),
    ],
  ])('is answered with words on two parts that count for nothing: %s', async (...row) => {
    const [, isOther, numbers, all] = row
    const { made, reel, blindReel, told, labels } = later(talk())
    const other = report(HARBOUR.title, { problems: [hidden('hats', 50)] })
    if (isOther) await made(other.title, other)
    await (isOther ? reel() : blindReel())
    const [wrong, fine] = [['hidden_part: strings'], ['hidden_part: bass']]
    await told({ of: NAME, ...numbers, wrong, fine })
    expect(await labels()).toEqual(all)
  })

  it.each<[JsonObject, string]>([
    [{ yes: [1], no: [4], wrong: ['hidden_part'] }, 'hidden_part'],
    [{ yes: [1], no: [4], fine: ['hidden_part'] }, 'hidden_part (place 1)'],
    [{ no: [1, 4], wrong: ['hidden_part: bass'] }, 'hidden_part'],
    [
      { yes: [1], no: [4], wrong: ['hidden_part: bass'], fine: ['hidden_part: bass'] },
      'hidden_part',
    ],
    [{ wrong: ['hidden_part: the bass'], fine: ['hidden_part: bass'] }, 'hidden_part'],
    [{ wrong: ['hidden_part: bass'], fine: ['hidden_part: the bass'] }, 'hidden_part'],
    [{ no: [2], wrong: ['narrow: flat as a board'] }, 'narrow'],
  ])('takes no words that are against each place they can be of: %j', async (said, what) => {
    const { reel, turnedDown } = later(talk())
    await reel()
    expect(await turnedDown({ of: NAME, ...said })).toEqual([
      `${what} is in it as heard and as not heard. Send one of the two.`,
    ])
  })

  it('counts where the same one was made again under its name', async () => {
    const its = later(talk())
    await its.made(HARBOUR.title, HARBOUR)
    await its.reel()
    expect(await its.told({ of: NAME, yes: [1] })).toContain(
      'The report was right about hidden_part of "bass" (place 1).',
    )
  })
})

// --- What the report does not say any more ---------------------------------------------------------------

describe('a reel that asks about what the report on its piece does not say any more', () => {
  /** As the report is told once the piece goes by other recordings than when the reel was cut from it. */
  const now = report(HARBOUR.title, { problems: HARBOUR.problems, close: HARBOUR.close })
  const [bass, , lead] = REEL.places
  const asksFor = (code: RemarkCode, number: number): ReelDocument['places'][number] => ({
    ...{ number, code, question: `Is it ${code} here?`, at: { seconds: number * 10 } },
  })
  const CHANGE = expect.stringMatching(/^A change that answers what is wrong goes to make_music: /)

  it('is answered on what the report said that it was cut from', async () => {
    const { made, reel, told, kept, score } = talk()
    await made(HARBOUR.title, now)
    await reel({ ...REEL, places: [asksFor('dark', 1), asksFor('lopsided', 2)] })
    expect(await told({ of: NAME, yes: [1], no: [2] })).toEqual([
      `Kept for ${NAME}, which was cut from ${OF}.`,
      'The report was right about dark (place 1).',
      'They did not hear lopsided (place 2), which the report said.',
      CHANGE,
    ])
    const [{ work, digest, report: beside }] = await kept()
    expect([work, typeof digest, beside?.problems.length]).toEqual([OF, 'string', 2])
    expect(await score()).toEqual({
      ...{ dark: { heard: 1, not: 0 }, lopsided: { heard: 0, not: 1 } },
    })
  })

  it('is that where it asks about what is still said as well, and where they say it in words', async () => {
    const { made, reel, told, labels } = talk()
    await made(HARBOUR.title, now)
    await reel({ ...REEL, places: [bass, asksFor('dark', 2), asksFor('lopsided', 3)] })
    const text = await told({
      of: NAME,
      yes: [1, 2],
      wrong: ['dark', 'it hums'],
      fine: ['lopsided'],
    })
    expect(await labels()).toEqual([
      ...['+dark told', '+"it hums"', '-lopsided told', '+hidden_part bass told', '+dark told'],
    ])
    expect(text).toContain('- what the report said: hidden_part, dark and lopsided')
  })

  it('is on none of what it says at a place that it only came near to', async () => {
    const { made, reel, told, labels } = talk()
    await made(HARBOUR.title, { ...now, close: undefined })
    await reel({ ...REEL, places: [bass, { ...lead, near: true }] })
    expect(await told({ of: NAME, yes: [3] })).toContain(
      'They heard far_part (place 3), which the report did not say: it missed that.',
    )
    expect(await labels()).toEqual(['+far_part'])
  })

  it('is that in a blind one too, where their words name it', async () => {
    const { made, blindReel, told, score } = talk()
    await made(HARBOUR.title, now)
    const [clean, spoilt, found] = TRUTH.truth ?? []
    const dark = { code: 'dark', said: 'its highs lie 4 dB under them' } as const
    await blindReel({ ...TRUTH, truth: [clean, spoilt, { ...found, ...dark }] })
    expect(await told({ of: NAME, yes: [2, 3], no: [1], wrong: ['dark'] })).toContain(
      'The report was right about dark (place 3).',
    )
    expect(await score()).toEqual({ dark: { heard: 1, not: 0 } })
  })
})
