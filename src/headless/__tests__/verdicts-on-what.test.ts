// What a word is on, and what lies right beside that and is none of it: one
// variation of a sound and not the others, one band of a balance and not the
// one that the report tells of, and what was spoilt in a reel and not what the
// report has in the same seconds.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { noise } from '../../library/__tests__/fixtures/made-audio'
import { readReel, type ReelDocument, type ReelTruth } from '../listening/kept'
import { type Verdict } from '../listening/verdicts'
import { type Report, reportSound } from '../report'
import { makeReel } from '../tools/make-reel'
import { measureAudio } from '../tools/measure-audio'
import { callTool } from '../tools/tool'
import { markedWorks } from './tools-support'
import {
  BLIND,
  HARBOUR,
  NAME,
  part,
  PIECE,
  studio,
  talk,
  TRUTH,
  verdictsOrNone,
} from './verdicts-support'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

// --- One variation of a sound ----------------------------------------------------------------------------

describe('an answer to a reel of one variation of a sound', () => {
  type Studio = ReturnType<typeof studio>
  const RATE = 8000

  /** Noise of so many seconds, another one for each number, with something done to each side of it. */
  const hiss = (
    seconds: number,
    seed: number,
    make: (side: Float32Array) => Float32Array = (side) => side,
  ): PlanarAudio => ({
    channels: [seed, seed + 1].map((each) => make(noise(seconds, 0.3, each, RATE))),
    sampleRate: RATE,
  })
  /** It is so loud that it is cut off flat. */
  const flat = (seconds: number, seed: number): PlanarAudio =>
    hiss(seconds, seed, (side) => side.map((x) => Math.max(-1, Math.min(1, 20 * x))))
  /** It dies away in its last seconds, and over full scale are only the clicks in the middle of it. */
  const dying = (seconds: number, seed: number, clicks = 0): PlanarAudio =>
    hiss(seconds, seed, (side) =>
      side.map((x, i) => {
        const [sec, left] = [i / RATE, seconds - i / RATE]
        const isClick = i % RATE < 2 && sec >= 5 && sec < 5 + clicks
        return isClick ? 2.2 : x * Math.exp(Math.min(0, left - 6))
      }),
    )

  /** Keeps a sound in some variations, with the report on the first of them as its own. */
  async function sound(
    { made }: Studio,
    title: string,
    audio: readonly PlanarAudio[],
  ): Promise<void> {
    const { report: its } = await reportSound(title, { audio: audio[0], round: false })
    const document: JsonObject = { title, variations: audio.length }
    await made(title, its, { kind: 'sound', document, audio })
  }
  /** Cuts a reel out of one of them. */
  const cut = ({ host }: Studio, of: string, ...only: readonly string[]) =>
    callTool(makeReel, { of, blind: false, ...(only.length > 0 && { only }) }, host)
  /** The name of one that was cut. */
  async function reelOf(its: Studio, of: string, ...only: readonly string[]): Promise<string> {
    const { text, failed } = await cut(its, of, ...only)
    if (failed) throw new Error(text)
    return text.split(' ')[0]
  }
  const documentOf = async ({ host }: Studio, name: string): Promise<ReelDocument> => {
    const found = await host.works.open(name)
    const reel = 'work' in found ? readReel(found.work) : undefined
    if (!reel) throw new Error(`${name} is no reel`)
    return reel
  }

  it('takes nothing back of what they said of another one', async () => {
    const its = studio()
    await sound(its, 'Door', [hiss(14, 1), hiss(16, 5)])
    await its.hears({ of: 'door@1-1', wrong: ['cut_ending'] })
    const other = await reelOf(its, 'door@1-2')
    expect(await its.hears({ of: other, no: [1] })).toEqual([
      `Kept for ${other}, which was cut from door@1-2.`,
      'They did not hear cut_ending (place 1), which the report said.',
    ])
    expect(await its.score()).toEqual({ cut_ending: { heard: 1, not: 0 } })
    expect(await its.lessons()).toEqual(['"cut_ending" of door, said once.'])
    // The same of that very one does, which no reel asks again unless it is named.
    const own = await reelOf(its, 'door@1-1', 'cut_ending')
    await its.hears({ of: own, no: [1] })
    expect(await its.score()).toEqual({ cut_ending: { heard: 0, not: 1 } })
    expect(await its.lessons()).toEqual([])
  })

  it('is told under the name of that one where nothing looks for what they say', async () => {
    const its = studio()
    await sound(its, 'Door', [hiss(14, 1), hiss(16, 5)])
    await its.hears({ of: await reelOf(its, 'door@1-2'), wrong: ['it rattles'] })
    const line = '- door@1-2: "it rattles"'
    const all = await its.told({})
    expect(all).toContain(line)
    // So does the call that takes it off again.
    expect(all.join('\n')).toContain('keep_verdict {"of":"door@1-2","fine":["it rattles"]}')
    await its.hears({ of: 'door@1-1', fine: ['it rattles'] })
    expect(await its.told({})).toContain(line)
    await its.hears({ of: 'door@1-2', fine: ['it rattles'] })
    expect((await its.told({})).filter((each) => each.includes('it rattles"'))).toEqual([
      '1 matter they spoke of again and no longer call wrong: "it rattles" (door@1-2).',
    ])
  })

  it('is held against the report on that one, which is kept beside it', async () => {
    const its = studio()
    await sound(its, 'Wind', [hiss(14, 1), hiss(14, 5), flat(14, 9)])
    const third = await reelOf(its, 'wind@1-3', 'cut_ending')
    expect(await its.hears({ of: third, wrong: ['clipped'], no: [1] })).toEqual([
      `Kept for ${third}, which was cut from wind@1-3.`,
      'The report was right about clipped.',
      'They did not hear cut_ending (place 1), which the report said.',
      'A change that answers what is wrong goes to make_sound: {"from": "wind@1", "change": {…}}',
    ])
    expect(await its.score()).toMatchObject({ clipped: { heard: 1, not: 0 } })
    // The first says nothing of that kind, and an answer to a reel of it is held against that.
    const first = await reelOf(its, 'wind@1-1')
    expect(await its.hears({ of: first, wrong: ['clipped'] })).toContain(
      'They heard clipped, which the report did not say: it missed that.',
    )
    const said = (await its.kept()).map(({ report: kept }) =>
      kept?.problems.map(({ code }) => code).sort(),
    )
    expect(said).toEqual([['clipped', 'cut_ending'], ['cut_ending']])
  })

  it('is kept with no report once the file of that one is gone, and not with that on the first', async () => {
    const before = studio()
    await sound(before, 'Fire', [hiss(14, 1), hiss(16, 5)])
    const of = await reelOf(before, 'fire@1-2')
    const { works } = before.host
    const audio: typeof works.audio = (name) =>
      name === 'fire@1-2' ? Promise.reject(new Error('its file is gone')) : works.audio(name)
    const its = studio({ ...before.host, works: { ...works, audio } })
    expect(await its.hears({ of, no: [1] })).toEqual([
      `Kept for ${of}, which was cut from fire@1-2. No report of that is here, so none is kept beside it.`,
      'They did not hear cut_ending (place 1), which the report said.',
    ])
    const [kept] = await its.kept()
    expect(kept.reel?.of).toBe('fire@1-2')
    expect(kept).not.toHaveProperty('report')
  })

  it('counts for it also where a reel does not say which one of its name that was', async () => {
    const its = studio()
    // Both stop while they are loud, and seven seconds lie between that and that.
    await sound(its, 'Door', [hiss(14, 1), hiss(21, 5)])
    const { cutFrom, ...before } = await documentOf(its, await reelOf(its, 'door@1-2'))
    expect(cutFrom?.kind).toBe('sound')
    const { name } = await its.reel(before)
    expect(await its.hears({ of: name, no: [1] })).toEqual([
      `Kept for ${name}, which was cut from door@1-2.`,
      'They did not hear cut_ending (place 1), which the report said.',
    ])
    expect(await its.score()).toEqual({ cut_ending: { heard: 0, not: 1 } })
  })

  it('leaves nothing to ask of it, however much further off that is than in the first', async () => {
    const answers: ((its: Studio) => Promise<JsonObject>)[] = [
      async (its) => ({ of: await reelOf(its, 'rain@1-3'), no: [1] }),
      () => Promise.resolve({ of: 'rain@1-3', fine: ['over_full_scale'] }),
    ]
    for (const answer of answers) {
      const its = studio()
      await sound(its, 'Rain', [dying(14, 1), dying(14, 5), dying(14, 9, 2)])
      expect((await cut(its, 'rain@1-3')).text).toContain('1. at 6.0 s: Does it crackle')
      await its.hears(await answer(its))
      const { text, failed } = await cut(its, 'rain@1-3')
      expect([failed, text.split('\n')[0]]).toEqual([
        true,
        'The person said no to all that a reel of rain@1-3 can ask about, so there is nothing left for one. Let the person hear the whole of it.',
      ])
    }
  })

  it('is asked for once, and of each that has no answer yet', async () => {
    const its = studio()
    await sound(its, 'Door', [hiss(14, 1), hiss(16, 5)])
    await its.hears({ of: await reelOf(its, 'door@1-2'), no: [1] })
    const asked = async (of: string): Promise<string> => (await cut(its, of)).text.split('\n')[0]
    expect(await asked('door@1-2')).toBe(
      'The person said no to all that a reel of door@1-2 can ask about, so there is nothing left for one. Let the person hear the whole of it.',
    )
    const { text } = await callTool(measureAudio, { of: 'door@1-2' }, its.host)
    expect(text).toContain('(the person said of door@1-2 that this is fine)')
    // The next version of that one is asked about no more either, and the first of them still is.
    await sound(its, 'Door', [hiss(14, 1), hiss(16, 5)])
    expect(await asked('door@2-2')).toContain('The person said no to all that a reel of door@2-2')
    for (const first of ['door@1-1', 'door@2-1']) {
      expect(await asked(first)).toMatch(/^reel-of-door@\d is made/)
    }
  })

  it('counts before what they had called wrong in all of them, which answers for each other one', async () => {
    const its = studio()
    await sound(its, 'Door', [hiss(14, 1), hiss(16, 5)])
    await sound(its, 'Door', [hiss(14, 1), hiss(16, 5)])
    await its.hears({ of: 'door@1', wrong: ['cut_ending'] })
    const refused = async (of: string) => {
      const { text, failed } = await cut(its, of)
      return failed && text.split('\n').slice(0, 2)
    }
    const yesTo = (of: string, at: string) => [
      `The person answered all that a reel of ${of} can ask about, so there is nothing left for one.`,
      `Not asked about again, because they said yes to it in door@1: cut_ending at ${at} s. Mend it first.`,
    ]
    for (const [of, at] of [
      ['door@1-1', '14.0'],
      ['door@1-2', '16.0'],
      ['door@2-2', '16.0'],
    ]) {
      expect(await refused(of)).toEqual(yesTo(of, at))
    }
    await its.hears({ of: await reelOf(its, 'door@1-2', 'cut_ending'), no: [1] })
    for (const of of ['door@1-2', 'door@2-2']) {
      expect(await refused(of)).toEqual([
        `The person said no to all that a reel of ${of} can ask about, so there is nothing left for one. Let the person hear the whole of it.`,
        'Not asked about again, because they said no to it in door@1-2: cut_ending at 16.0 s.',
      ])
    }
    expect(await refused('door@2-1')).toEqual(yesTo('door@2-1', '14.0'))
  })

  it('takes nothing off of what they said of all of them, in that version or in one before it, and says so', async () => {
    const its = studio()
    await sound(its, 'Door', [hiss(14, 1), hiss(16, 5)])
    await its.hears({ of: 'door@1', wrong: ['cut_ending', 'it rattles'] })
    const stands = (what: string, of: string, ...fine: readonly string[]): string =>
      `What they called wrong in every variation still stands: ${what}. If they mean all of them by now, send this as well: ${JSON.stringify({ of, fine })}.`
    // Another variation has an end of its own, so no second of it is one of the first.
    const one = await reelOf(its, 'door@1-2', 'cut_ending')
    const first = await its.hears({ of: one, no: [1] })
    expect(first).toContain(stands('cut_ending', 'door@1', 'cut_ending'))
    await sound(its, 'Door', [hiss(14, 1), hiss(16, 5)])
    const other = await reelOf(its, 'door@2-1', 'cut_ending')
    const next = await its.hears({ of: other, no: [1], fine: ['it rattles'] })
    const both = ['cut_ending', 'it rattles']
    expect(next).toContain(stands('cut_ending and "it rattles"', 'door@2', ...both))
    expect(next.join('\n')).not.toContain('answers nothing')
    expect(await its.lessons()).toHaveLength(2)
    await its.hears({ of: 'door@2', fine: both })
    expect(await its.lessons()).toEqual([])
  })

  it('is told to whoever measures that one, and to nobody who measures another', async () => {
    const its = studio()
    await sound(its, 'Rain', [dying(14, 1), dying(14, 5), dying(14, 9, 2)])
    const name = await reelOf(its, 'rain@1-3')
    await its.hears({ of: name, yes: [1] })
    const measured = async (of: string): Promise<string | undefined> => {
      const { text } = await callTool(measureAudio, { of }, its.host)
      return text.split('\n').at(-1)
    }
    const heard = (of: string): string =>
      `The person heard places of this, last in ${name} on 2026-12-15, and said nothing of ${of} itself yet. keep_verdict {"of":"rain@1"} tells all they said.`
    expect(await measured('rain@1-3')).toBe(heard('rain@1-3'))
    expect(await measured('rain@1')).toBe(heard('rain@1'))
    expect(await measured('rain@1-2')).toMatch(/^This was measured, and nobody has heard it\. /)
    // And whoever asks for all that was said of it is told of that too.
    const all = 'What they said of rain@1-3 so far, the newest first:'
    expect((await its.told({ of: 'rain@1-3' })).slice(0, 2)).toEqual([
      ...[all, `- 2026-12-15, of ${name}: Yes at: 1 (over_full_scale at 6.0 s).`],
    ])
    // Of one that nothing was said of it is said that there is more of the others.
    expect(await its.told({ of: 'rain@1-2' })).toEqual([
      ...['Nothing was said of rain@1-2 yet.', 'What they said of rain so far, the newest first:'],
      `- 2026-12-15, of ${name}, cut from rain@1-3: Yes at: 1 (over_full_scale at 6.0 s).`,
    ])
  })

  describe('once the sound was thrown away', () => {
    const UNHEARD = { over_full_scale: { heard: 0, not: 1 } }

    /** Somebody said yes to a reel of its third variation, and the sound was thrown away since. */
    async function thrownAway(change: (reel: ReelDocument) => ReelDocument = (reel) => reel) {
      const first = studio()
      await sound(first, 'Rain', [dying(14, 1), dying(14, 5), dying(14, 9, 2)])
      const reel = change(await documentOf(first, await reelOf(first, 'rain@1-3')))
      const { name } = await first.reel(reel)
      await first.hears({ of: name, yes: [1] })
      const [{ digest }] = await first.kept()
      const its = studio({ ...first.host, works: markedWorks() })
      for (let n = 0; n < 2; n += 1) await its.reel(reel)
      return { its, name, digest }
    }

    it('takes the place of the one before, under the name and the digest that it had', async () => {
      const { its, name, digest } = await thrownAway()
      await its.hears({ of: name, no: [1] })
      expect(await its.score()).toEqual(UNHEARD)
      expect((await its.told({}))[0]).toBe('They spoke of 1 work.')
      expect(await its.lessons()).toEqual([])
      const [before, now] = await its.kept()
      expect(digest).toEqual(expect.any(String))
      expect([before, now].map(({ work, digest, reel }) => [work, digest, reel?.of])).toEqual([
        ...[
          ['rain@1', digest, 'rain@1-3'],
          ['rain@1', digest, 'rain@1-3'],
        ],
      ])
    })

    it('does so where the reel does not say which one of its name that was', async () => {
      const { its, name } = await thrownAway(({ cutFrom: _, ...reel }) => reel)
      await its.hears({ of: name, no: [1] })
      expect(await its.score()).toEqual(UNHEARD)
      const [, now] = await its.kept()
      expect(now).toMatchObject({ work: 'rain@1', reel: { of: 'rain@1-3' } })
      expect(now).not.toHaveProperty('digest')
    })

    it('does so where it was kept under the name of that variation', async () => {
      const { its, name } = await thrownAway()
      await its.hears({ of: name, no: [1] })
      const [, now] = await its.kept()
      const { records } = its.host
      const all = (await records?.all('verdicts')) ?? []
      const last = all.find(({ record }) => record.turn === now.turn)
      const old: Verdict = { ...now, work: 'rain@1-3', digest: undefined }
      await records?.keep('verdicts', last?.name ?? '', old as unknown as JsonObject)
      const [, read] = await verdictsOrNone(its.host)
      expect(read).toMatchObject({ work: 'rain@1', reel: { of: 'rain@1-3' } })
      expect(await its.score()).toEqual(UNHEARD)
      expect((await its.told({}))[0]).toBe('They spoke of 1 work.')
    })

    it.each([
      ['nothing has its name', []],
      ['another one has it', [hiss(15, 7), hiss(16, 9), hiss(14, 3)]],
    ])('names no way to take back what they said of all of them where %s', async (_, next) => {
      const first = studio()
      await sound(first, 'Door', [hiss(14, 1), hiss(16, 5)])
      await first.hears({ of: 'door@1', wrong: ['cut_ending'] })
      const reel = await documentOf(first, await reelOf(first, 'door@1-2', 'cut_ending'))
      const its = studio({ ...first.host, works: markedWorks() })
      if (next.length > 0) await sound(its, 'Door', next)
      const { name } = await its.reel(reel)
      const stands = 'What they called wrong in every variation still stands: '
      const lines = await its.hears({ of: name, no: [1] })
      expect(lines.filter((line) => line.startsWith(stands))).toEqual([`${stands}cut_ending.`])
    })
  })
})

// --- One band of a balance -------------------------------------------------------------------------------

describe('words on the balance that name a band', () => {
  const OF = 'harbour-at-six@1'
  const FAR_MORE = 'it has far more of that than an even mix'
  /** A piece in which some bands lie so far over an even mix, in the order that a report has them. */
  const withBands = (...balance: readonly number[]): Report => {
    const { whole, ...its } = HARBOUR
    const remarks = [{ code: 'lopsided' as const, said: FAR_MORE, at: [{ seconds: 12 }] }]
    return { ...its, problems: [], remarks, close: [], whole: { ...whole, balance } }
  }
  const MIDS = withBands(-9, 0, 1, 12, 0, -3, -9)
  const ENDS = withBands(12, 0, 1, 0, 0, -3, 11)
  const IS_MIDS = 'The report says lopsided of "mids".'

  const begin = async (its: Report) => {
    const all = talk()
    await all.made(its.title, its)
    return all
  }

  it('is what the report missed where that tells of another one, and the answer says of which', async () => {
    // It has a part of that name as well, and here that is the band.
    const renamed = MIDS.piece?.parts.map((its) =>
      its.name === 'bass' ? { ...its, name: 'Bass' } : its,
    )
    const piece = MIDS.piece && { ...MIDS.piece, parts: renamed ?? [] }
    for (const [words, band, its] of [
      ['lopsided: too much bass', 'bass', MIDS],
      ['lopsided: too much Bass', 'bass', { ...MIDS, piece }],
      ['lopsided: the bass is too loud', 'bass', MIDS],
      ['lopsided, far too much air', 'air', MIDS],
      ['lopsided: low mids', 'low mids', MIDS],
      // A part that they name beside it is where they hear that, and the report tells of no part.
      ['lopsided: the strings have too much bass', 'bass', MIDS],
      ['lopsided: too much bass in the strings', 'bass', MIDS],
      ['lopsided: the claps and the bass', 'bass', MIDS],
      ['lopsided: the strings, too much air', 'air', MIDS],
      ['lopsided: bass, from the strings', 'bass', MIDS],
    ] as const) {
      const { told, score } = await begin(its)
      const text = await told({ of: OF, wrong: [words] })
      expect(text.slice(1, 3)).toEqual([
        `They heard lopsided of "${band}", which the report did not say: it missed that.`,
        IS_MIDS,
      ])
      expect(await score()).toEqual({})
      expect(await told({})).toContain(
        'They heard what the report did not say: lopsided in 1 version.',
      )
    }
  })

  it('is on what the report says where that tells of it, and where they name no band', async () => {
    const guitar = { ...PIECE, parts: [...PIECE.parts, part('bass guitar')] }
    for (const [words, what] of [
      ['lopsided: too much of the mids', 'lopsided of "mids"'],
      ['lopsided: in the bridge the strings are all mids', 'lopsided of "mids" in "bridge"'],
      ['lopsided', 'lopsided'],
      ['lopsided: too boomy', 'lopsided'],
      ['lopsided: the claps', 'lopsided of "claps"'],
      ['lopsided: the claps, and not the bass', 'lopsided of "claps"'],
      ['lopsided: the bass guitar', 'lopsided of "bass guitar"'],
    ]) {
      const { told, score } = await begin({ ...MIDS, piece: guitar })
      const text = await told({ of: OF, wrong: [words] })
      expect(text[1]).toBe(`The report was right about ${what}.`)
      expect(text).not.toContain(IS_MIDS)
      expect(await score()).toEqual({ lopsided: { heard: 1, not: 0 } })
    }
  })

  it('is in a place that is called like a band, where another band is said to be in it', async () => {
    const piece = { ...PIECE, sections: [{ ...PIECE.sections[0], name: 'air' }] }
    const { told } = await begin({ ...MIDS, piece })
    const text = await told({ of: OF, wrong: ['lopsided: too much of the mids in the air'] })
    expect(text[1]).toBe('The report was right about lopsided of "mids" in "air".')
  })

  it('is no answer to what the report says of another one', async () => {
    const { told, score } = await begin(MIDS)
    expect(await told({ of: OF, fine: ['lopsided: the bass'] })).toEqual([
      `Kept for ${OF}.`,
      'The report did not say lopsided of "bass", so there is nothing to answer in that.',
      IS_MIDS,
    ])
    expect(await score()).toEqual({})
    expect(await told({ of: OF, fine: ['lopsided: the mids'] })).toContain(
      'They did not hear lopsided of "mids", which the report said.',
    )
    expect(await score()).toEqual({ lopsided: { heard: 0, not: 1 } })
  })

  it('takes back what they said of all the bands where that is the only one, and else not', async () => {
    for (const [its, left] of [
      [MIDS, { heard: 0, not: 1 }],
      [ENDS, { heard: 1, not: 0 }],
    ] as const) {
      const { told, score } = await begin(its)
      await told({ of: OF, wrong: ['lopsided'] })
      await told({ of: OF, fine: [its === MIDS ? 'lopsided: mids' : 'lopsided: air'] })
      expect(await score()).toEqual({ lopsided: left })
    }
  })

  it('is fine in the last of two that were made later where each of them has one of the bands right', async () => {
    const { made, hears } = studio()
    const [first, second, third] = [1, 2, 3].map((version) => `harbour-at-six@${version}`)
    for (const version of [1, 2, 3]) {
      await made(ENDS.title, ENDS, { document: { title: ENDS.title, version } })
    }
    await hears({ of: second, fine: ['lopsided: sub'] })
    await hears({ of: third, fine: ['lopsided: air'] })
    expect(await hears({ of: first, wrong: ['lopsided'] })).toContain(
      `They called lopsided fine in ${third}, which was made later. So the next version is held to it only where it is made from an older one.`,
    )
  })

  it('is asked about in the one of two that they left open', async () => {
    const { told, host } = await begin(ENDS)
    await told({ of: OF, fine: ['lopsided: the air'] })
    const measured = async (): Promise<string> =>
      (await callTool(measureAudio, { of: OF }, host)).text
    expect(await measured()).toContain(`(the person said of ${OF} that this is fine in air)`)
    await told({ of: OF, fine: ['lopsided: the sub'] })
    expect(await measured()).toContain(`(the person said of ${OF} that this is fine)`)
  })

  it('is the same with the answers to a reel', async () => {
    const { told, reel } = await begin(MIDS)
    const at = { seconds: 12 }
    const places = [{ number: 1, question: 'Is it narrow?', code: 'narrow' as const, at }]
    await reel({ title: 'Reel of Harbour at six', of: OF, places })
    const text = await told({ of: NAME, no: [1], wrong: ['lopsided: too much bass'] })
    expect(text).toContain(IS_MIDS)
  })

  it('takes back a yes at a place of a reel where that asked about it, which is the strongest', async () => {
    const at = { seconds: 11 }
    const places = [{ number: 1, question: 'Does it rumble?', code: 'lopsided' as const, at }]
    for (const [band, left] of [
      ['sub', { heard: 0, not: 1 }],
      ['air', { heard: 1, not: 0 }],
    ] as const) {
      const { told, reel, score } = await begin(ENDS)
      await reel({ title: 'Reel of Harbour at six', of: OF, places })
      await told({ of: NAME, yes: [1] })
      await told({ of: OF, fine: [`lopsided: the ${band}`] })
      expect(await score()).toEqual({ lopsided: left })
    }
  })

  it('counts for nothing in a blind reel, where that has a place of another one', async () => {
    const [clean, spoilt, found] = TRUTH.truth ?? []
    const its = { ...found, code: 'lopsided' as const, said: FAR_MORE, at: { seconds: 12 } }
    for (const [words, comes] of [
      ['lopsided: too much bass', '"lopsided: too much bass" does not count for harbour-at-six@1,'],
      ['lopsided: too much of the mids', 'The report was right about lopsided (place 3).'],
    ]) {
      const { told, blindReel } = await begin(MIDS)
      await blindReel({ ...TRUTH, truth: [clean, spoilt, its] }, BLIND)
      const text = await told({ of: NAME, yes: [2, 3], no: [1], wrong: [words] })
      expect(text.find((line) => line.startsWith(comes))).toBeDefined()
    }
  })

  it('is a lesson of all of the piece, and not of a part that is called like it', async () => {
    const its = studio()
    await its.made(MIDS.title, MIDS)
    await its.hears({ of: OF, wrong: ['lopsided: the bass is too loud'] })
    expect(await its.lessons()).toEqual([
      '"lopsided: the bass is too loud" of harbour-at-six, said once.',
    ])
  })
})

// --- What was spoilt --------------------------------------------------------------------------------------

describe('a place that was spoilt where the report has something as well', () => {
  const OF = 'harbour-at-six@1'
  const [clean, spoilt, strings] = TRUTH.truth ?? []
  const found: ReelTruth = { ...strings, at: { seconds: 30, section: 'bridge', bar: 5 } }

  /** Somebody who is asked to answer a blind reel of three places. */
  const begin = async (more: Partial<ReelTruth> = { saidThere: ['hidden_part'] }) => {
    const all = talk()
    await all.made(HARBOUR.title, HARBOUR)
    await all.blindReel({ ...TRUTH, truth: [clean, { ...spoilt, ...more }, found] }, BLIND)
    return all
  }
  /** What is told of each place, from where it says what they said of it. */
  const answersIn = (lines: readonly string[]): (string | undefined)[] =>
    lines
      .filter((line) => /^- \d, at /.test(line))
      .map((line) => /They (?!heard).*$/.exec(line)?.[0])
  const LEFT_OPEN =
    'Their yes at 2 does not show that they heard what was spoilt, so their no at 3 is no word on what the report says there. A reel that is not blind asks about that by its name.'

  it('can be what a yes there is about, which says nothing of their ear', async () => {
    const { told } = await begin()
    const text = await told({ of: NAME, yes: [2, 3], no: [1] })
    expect(answersIn(text)).toEqual([
      'They said no.',
      'They said yes. The report says hidden_part there as well, so it can be about that.',
      'They said yes, so they heard something there.',
    ])
    expect(text).not.toContain(LEFT_OPEN)
    expect(await told({})).toContain(
      'In blind reels they said yes to what the report speaks of 1 time in 1 and to what was clean 0 times in 1.',
    )
  })

  it('leaves a no at the other places as no word on those', async () => {
    const { told, host } = await begin()
    const text = await told({ of: NAME, yes: [2], no: [1, 3] })
    expect(answersIn(text)[2]).toBe('They said no.')
    expect(text).toContain(LEFT_OPEN)
    const measured = async (): Promise<string> =>
      (await callTool(measureAudio, { of: OF }, host)).text
    expect(await measured()).not.toContain('the person said of')
    // The same answers where nothing else is said of it are a no to what the report says.
    const other = await begin({})
    const lines = await other.told({ of: NAME, yes: [2], no: [1, 3] })
    expect(answersIn(lines).slice(1)).toEqual([
      'They said yes, so they heard it.',
      'They said no, so they did not hear it.',
    ])
    expect((await callTool(measureAudio, { of: OF }, other.host)).text).toContain(
      'the person said of',
    )
  })

  it('counts against them where they say no to it', async () => {
    const { told } = await begin()
    const text = await told({ of: NAME, no: [1, 2, 3] })
    expect(answersIn(text)[1]).toBe('They said no, so they did not hear it.')
    expect(await told({})).toContain(
      'In blind reels they said yes to what was spoilt 0 times in 1, to what the report speaks of 0 times in 1 and to what was clean 0 times in 1.',
    )
  })

  it('is what they heard where a few seconds show nothing of what the report has there', async () => {
    const { told } = await begin({ saidThere: ['one_bar'] })
    const text = await told({ of: NAME, yes: [2], no: [1, 3] })
    expect(answersIn(text)[1]).toBe('They said yes, so they heard it.')
    expect((await told({})).join('\n')).toContain('yes to what was spoilt 1 time in 1')
  })
})
