// What {} says has no answer yet. Whoever reads that goes to make_reel with the
// version it names, so the two are held against each other here: what one of them
// calls open the other one asks about, and what one of them leaves out so does the
// other.

import { tallyOf } from '../listening/tally'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { noise } from '../../library/__tests__/fixtures/made-audio'
import { type ReelPlace, type ReelTruth } from '../listening/kept'
import { BLIND_QUESTION } from '../listening/questions'
import { choose } from '../listening/reel'
import { saidToIn } from '../listening/said-no'
import { type Moment, type Problem, type Remark, type Report, reportSound } from '../report'
import { trackOf } from '../report/profile'
import { saidOfVersions } from '../tools/heard'
import { makeReel } from '../tools/make-reel'
import { keepBeside, profileRecord } from '../tools/profiles'
import { callTool } from '../tools/tool'
import { nameOfTitle } from '../tools/works'
import { drawsOf, saidIn } from './talks-support'
import { NARROW, part, PIECE, report, studio, verdictsOrNone } from './verdicts-support'

vi.setConfig({ testTimeout: 60_000 })
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

// --- A piece of two sections, a bar of which lasts two seconds -------------------------------------

const SECONDS = 32
const NAMES = ['pad', 'bass', 'lead', 'keys']
const SECTIONS = ['verse', 'chorus'].map((name, n) => ({
  ...{ name, bar: n * 8 + 1, bars: 8, startSec: n * 16, endSec: (n + 1) * 16, notesPerBar: 8 },
  ...{ parts: NAMES, loudness: -16, levels: {} },
}))

const inBar = (bar: number, more: Partial<Moment> = {}): Moment => ({
  ...{ seconds: (bar - 1) * 2, lasts: 2, section: SECTIONS[bar < 9 ? 0 : 1].name, bar },
  ...more,
})

/** A report on it that says these things. */
const saying = (
  title: string,
  says: readonly (Problem | Remark)[],
  whole: Partial<Report['whole']> = {},
): Report => {
  const its = report(title, {
    problems: says.filter((each): each is Problem => 'how' in each),
    remarks: says.filter((each): each is Remark => !('how' in each)),
    close: [],
    piece: { ...PIECE, sections: SECTIONS, parts: NAMES.map(part) },
  })
  return { ...its, whole: { ...its.whole, seconds: SECONDS, ...whole } }
}

const low = (who: string, ...bars: readonly number[]): Remark => ({
  ...{ code: 'low_thirds', said: `"${who}" plays thirds low down`, parts: [who] },
  at: bars.map((bar) => inBar(bar)),
})
const PEDAL: Remark = {
  ...{ code: 'muddy_pedal', said: '"keys" holds low notes on', parts: ['keys'] },
  at: [inBar(10)],
}
const DRY: Remark = { code: 'dry', said: 'nothing in it stands in a room' }

/** Noise of so many seconds, at half of the usual rate. */
const RATE = 24_000
const noiseOf = (seconds: number, number = 1): PlanarAudio => ({
  channels: [0, 1].map((side) => noise(seconds, 0.3, number + side, RATE)),
  sampleRate: RATE,
})
const SOUND = noiseOf(SECONDS)

// --- The two tools ------------------------------------------------------------------------------------

/** What they are told by {} of what has no answer yet. */
const openIn = async ({ told }: Pick<ReturnType<typeof studio>, 'told'>): Promise<string[]> =>
  (await told({})).filter((line) => line.startsWith('No answer yet'))

const PLACES = ': make_reel cuts out the seconds to ask about.'
const WHOLE =
  ', which no place shows by itself. Ask about the whole of it: a yes goes to "wrong" and a no to "fine", by the name in front of the question.'

/** The questions of the reel that make_reel cuts out of something, or what it says where it cuts none. */
async function askedOf(of: string, { host }: ReturnType<typeof studio>): Promise<string[]> {
  const { text, failed } = await callTool(makeReel, { of, blind: false }, host)
  const lines = text.split('\n')
  return failed ? lines.slice(0, 1) : lines.filter((line) => /^\d\. /.test(line))
}

/** Somebody who hears pieces of so many seconds, each with a sound of its own to cut a reel out of. */
function listener() {
  const its = studio()
  return {
    ...its,
    makes: async (title: string, says: Report, audio = [SOUND]): Promise<string> =>
      (await its.made(title, says, { audio, ...(!says.piece && { kind: 'sound' }) })).name,
    /** Makes a blind reel of the first version of a piece, each place of which is one of these. */
    makesBlind: async (title: string, truth: readonly Omit<ReelTruth, 'number'>[]) => {
      const of = `${nameOfTitle(title, 'piece')}@1`
      const { name } = await its.blindReel(
        {
          ...{ name: `reel-of-${of}`, of, blind: true, when: '2026-12-14T17:00:00.000Z' },
          truth: truth.map((each, n) => ({ number: n + 1, ...each })),
        },
        {
          ...{ title: `Reel of ${title}`, of, blind: true },
          places: truth.map((_, n) => ({ number: n + 1, question: BLIND_QUESTION })),
        },
      )
      return name
    },
  }
}

const CLEAN: Omit<ReelTruth, 'number'> = { what: 'clean', at: inBar(3) }
const SPOILT: Omit<ReelTruth, 'number'> = {
  ...{ what: 'spoilt', at: inBar(14), said: '"lead" is turned down 12 dB' },
  ...{ fault: 'turned_down', strength: 12, unit: 'dB' },
}

describe('what {} says has no answer yet', () => {
  it('is what a reel asks about, once they answered a blind one as well', async () => {
    const found = { what: 'found', at: inBar(10), code: PEDAL.code, said: PEDAL.said } as const
    const talks: readonly (readonly [answers: JsonObject, open: string[], asked: RegExp])[] = [
      [
        { no: [1, 2], yes: [3] },
        [],
        /^The person said no to all that a reel of rainy-window@1 can ask/,
      ],
      // Where they did not hear what was spoilt their no is no word on the pedal.
      [
        { no: [1, 2, 3] },
        [`No answer yet to muddy_pedal in rainy-window@1${PLACES}`],
        /^1\. at 0:18 .* Do the low notes of the keys ring on for too long here\?$/,
      ],
    ]
    for (const [answers, open, asked] of talks) {
      const its = listener()
      const of = await its.makes('Rainy window', saying('Rainy window', [PEDAL]))
      const blind = await its.makesBlind('Rainy window', [CLEAN, found, SPOILT])
      await its.hears({ of, liked: ['the rain'] })
      await its.hears({ of: blind, ...answers })
      expect(await openIn(its)).toEqual(open)
      expect(await askedOf(of, its)).toEqual([expect.stringMatching(asked)])
    }
  })

  it('names the newest version of a piece that has it, and in how many it is', async () => {
    const its = listener()
    const [first, second] = [low('lead', 5), PEDAL]
    await its.makes('Rain', saying('Rain', [first, second, DRY]))
    await its.makes('Rain', saying('Rain', [first, DRY]))
    await its.makes('Snow', saying('Snow', [DRY]))
    await its.makes('Snow', saying('Snow', [low('keys', 5)]))
    // The one they spoke of last is not the one that was made last.
    for (const of of ['rain@2', 'rain@1']) await its.hears({ of, liked: ['the rain'] })
    expect(await openIn(its)).toEqual([
      `No answer yet to low_thirds (2 versions) in rain@2 and to muddy_pedal in rain@1${PLACES}`,
      `No answer yet to dry (2 versions) in rain@2${WHOLE}`,
    ])
    expect(await askedOf('rain@2', its)).toEqual([
      expect.stringContaining('Do the low notes of the lead sound muddy here?'),
    ])
    // Of two pieces it is the one that they spoke of last.
    for (const of of ['snow@1', 'snow@2']) await its.hears({ of, liked: ['the snow'] })
    expect(await openIn(its)).toEqual([
      `No answer yet to low_thirds (3 versions) in snow@2 and to muddy_pedal in rain@1${PLACES}`,
      `No answer yet to dry (3 versions) in snow@1${WHOLE}`,
    ])
    // What they answered there is left in the other piece alone.
    await its.hears({ of: 'snow@2', fine: ['low_thirds'] })
    await its.hears({ of: 'rain@1', fine: ['muddy_pedal'] })
    await its.hears({ of: 'snow@1', fine: ['dry'] })
    expect(await openIn(its)).toEqual([
      `No answer yet to low_thirds (2 versions) in rain@2${PLACES}`,
      `No answer yet to dry (2 versions) in rain@2${WHOLE}`,
    ])
  })

  it('names of two pieces the one they spoke of last, also where that was an answer to a blind reel', async () => {
    const its = listener()
    for (const title of ['Rain', 'Snow']) {
      await its.hears({ of: await its.makes(title, saying(title, [DRY])), liked: ['it'] })
    }
    const isOpen = (of: string): string[] => [`No answer yet to dry (2 versions) in ${of}${WHOLE}`]
    expect(await openIn(its)).toEqual(isOpen('snow@1'))
    await its.hears({ of: await its.makesBlind('Rain', [CLEAN, SPOILT]), no: [1], yes: [2] })
    expect(await openIn(its)).toEqual(isOpen('rain@1'))
  })

  it.each<[string, readonly Remark[], number, RegExp, string]>([
    [
      'of a sound that is over before a reel is cut from it',
      [low('lead', 3)],
      8,
      /^rain@1 is over in 8 s\. Let the person hear the whole of it/,
      'Do the low notes of the lead sound muddy?',
    ],
    [
      'where it is true of all of it, whatever time the report has for it',
      [{ ...NARROW, at: [inBar(3)] }],
      SECONDS,
      /^No place of rain@1 is asked about: narrow is true of all of it/,
      'Does all of it sound narrow to you, as if it came from one spot?',
    ],
    [
      'where this report has no time for it, whatever another one has',
      [{ ...low('lead'), at: undefined }],
      SECONDS,
      /^No place of rain@1 is asked about: low_thirds is true of all of it/,
      'Do the low notes of the lead sound muddy?',
    ],
  ])('is asked of the whole %s', async (_, says, seconds, asked, question) => {
    const its = listener()
    await its.makes('Rain', saying('Rain', says, { seconds }), [noiseOf(seconds)])
    // Another piece has it in one place, and they answered that.
    const snow = await its.makes('Snow', saying('Snow', [low('keys', 5), PEDAL]))
    await its.hears({ of: snow, fine: ['low_thirds', 'muddy_pedal'] })
    await its.hears({ of: 'rain@1', liked: ['the rain'] })
    expect(await openIn(its)).toEqual([`No answer yet to ${says[0].code} in rain@1${WHOLE}`])
    expect((await its.told({})).at(-1)).toBe(`${says[0].code}: ${question}`)
    expect(await askedOf('rain@1', its)).toEqual([expect.stringMatching(asked)])
  })

  it('has a question for each part that has it, and for none that they answered', async () => {
    const its = listener()
    const even = (who: string): Remark => ({
      ...{ code: 'one_touch', said: `"${who}" is about as loud all along`, parts: [who] },
    })
    const rain = saying('Rain', ['keys', 'lead', 'keys'].map(even))
    const asks = async (): Promise<string[]> =>
      (await its.told({})).filter((line) => line.startsWith('one_touch: '))
    const about = (who: string) =>
      `one_touch: ${who}: Do the notes of the ${who} sound too even to you, all about as loud?`
    await its.hears({ of: await its.makes('Rain', rain), liked: ['the rain'] })
    expect(await asks()).toEqual(['keys', 'lead'].map(about))
    await its.hears({ of: 'rain@1', fine: ['one_touch: the keys'] })
    await its.hears({ of: await its.makes('Rain', rain), liked: ['the rain'] })
    expect(await asks()).toEqual([about('lead')])
  })

  it('is asked of the whole where they answered every place that there is for that code', async () => {
    const its = listener()
    const lead = low('lead', 5)
    await its.makes('Rain', saying('Rain', [lead]))
    await its.hears({ of: 'rain@1', fine: ['low_thirds'] })
    // By now the keys have them as well, and the report has no time for those.
    await its.makes('Rain', saying('Rain', [lead, { ...low('keys'), at: undefined }]))
    await its.hears({ of: 'rain@2', liked: ['the rain'] })
    expect(await openIn(its)).toEqual([`No answer yet to low_thirds in rain@2${WHOLE}`])
    expect(await askedOf('rain@2', its)).toEqual([
      expect.stringMatching(/^No place of rain@2 is asked about: low_thirds is true of all of it/),
    ])
  })

  it('names the variation of a sound that they heard and have no answer to', async () => {
    const its = listener()
    const audio = [1, 2, 3].map((number) => noiseOf(12, number))
    const { report: measured } = await reportSound('Rain', { audio: audio[0] })
    // It stops with no end to it, in each of them.
    const of = await its.makes('Rain', measured, audio)
    await its.hears({ of: `${of}-2`, liked: ['the drops'] })
    const isOpen = (name: string): string[] => [`No answer yet to cut_ending in ${name}${PLACES}`]
    const asked = [expect.stringContaining('It ends here. Does it stop too suddenly?')]
    expect(await openIn(its)).toEqual(isOpen('rain@1-2'))
    expect(await askedOf('rain@1-2', its)).toEqual(asked)
    await its.hears({ of: `${of}-3`, liked: ['the drops'] })
    expect(await openIn(its)).toEqual(isOpen('rain@1-3'))
    // What they say to one of them is no word on the other.
    await its.hears({ of: `${of}-3`, fine: ['cut_ending'] })
    expect(await openIn(its)).toEqual([])
    expect(await askedOf('rain@1-3', its)).toEqual([
      expect.stringContaining('The person said no to all that a reel of rain@1-3 can ask about'),
    ])
  })

  it('holds each variation of a sound against what is said of that one', async () => {
    const its = listener()
    /** Noise as loud as this at each of its seconds. */
    const shaped = (number: number, loud: (sec: number) => number): PlanarAudio => {
      const { channels, sampleRate } = noiseOf(12, number)
      const at = (each: number, n: number) => each * loud(n / sampleRate)
      return { channels: channels.map((all) => all.map(at)), sampleRate }
    }
    // The first begins with nothing and dies away, and the second stops all at once.
    const audio = [
      shaped(1, (sec) => (sec < 2 ? 0 : Math.max(0, 11 - sec) / 9)),
      shaped(2, () => 1),
    ]
    const { report: measured } = await reportSound('Rain', { audio: audio[0] })
    const of = await its.makes('Rain', measured, audio)
    for (const each of [of, `${of}-2`]) await its.hears({ of: each, liked: ['the drops'] })
    expect(await openIn(its)).toEqual([
      `No answer yet to silence_before in rain@1 and to cut_ending in rain@1-2${PLACES}`,
    ])
    // Of one that nobody knows a report on nothing is said, and it is not held against that on the first.
    const { records } = its.host
    const [{ name, record }] = ((await records?.all('verdicts')) ?? []).filter(
      (each) => each.record.of === `${of}-2`,
    )
    await records?.keep('verdicts', name, { ...record, report: undefined } as unknown as JsonObject)
    const first = `No answer yet to silence_before in rain@1${PLACES}`
    expect(await openIn(its)).toEqual([first])
    await records?.keep('verdicts', name, record)
    // Each of them goes with what they say of that very one.
    expect(await its.hears({ of: `${of}-2`, fine: ['cut_ending'] })).toContain(
      'They did not hear cut_ending, which the report said.',
    )
    expect(await openIn(its)).toEqual([first])
    await its.hears({ of, fine: ['silence_before'] })
    expect(await openIn(its)).toEqual([])
  })

  it('goes by what is said of it beside the recordings that the piece goes by now', async () => {
    const its = listener()
    const { records, works } = its.host
    const balance = [-9, 2, 0, -3, -8, -20, -30]
    const says: readonly Remark[] = [
      { code: 'limited', said: 'its peaks are held down', at: [inBar(5)] },
      { code: 'dark', said: 'there is little over 4 kHz' },
    ]
    const itself = saying('Rain', says, { balance })
    const of = await its.makes('Rain', itself)
    await its.hears({ of, liked: ['the rain'] })
    expect(await openIn(its)).toEqual([
      `No answer yet to limited in rain@1${PLACES}`,
      `No answer yet to dark in rain@1${WHOLE}`,
    ])
    // Three recordings that are as dark, and whose peaks lie nearer to the rest.
    const title = 'field notes'
    const tracks = [-1, 0, 1].map((by) => ({
      ...{ ...trackOf(itself.whole), overLoudness: 6 + by / 10 },
      balance: balance.map((level) => level + by),
    }))
    await records?.keep('profiles', title, profileRecord({ title, tracks }))
    /** Has a version go by them from now on. */
    const beside = async (name: string): Promise<void> => {
      const found = await works.open(name)
      if ('work' in found) await keepBeside(found.work, title, its.host)
    }
    await beside(of)
    expect(await openIn(its)).toEqual([`No answer yet to limited in rain@1${PLACES}`])
    await its.hears({ of, liked: ['the drops'] })
    expect(await openIn(its)).toEqual([`No answer yet to limited and too_peaky in rain@1${PLACES}`])
    // Both of them are heard in the same bar, so each is asked about by its name.
    for (const code of ['limited', 'too_peaky']) {
      const { text } = await callTool(makeReel, { of, only: [code], blind: false }, its.host)
      await its.hears({ of: text.split(' ')[0], no: [1] })
    }
    expect(await openIn(its)).toEqual([])
    // Nor is it asked about in the next version, which is told beside them as well.
    await beside(await its.makes('Rain', itself))
    await its.hears({ of: 'rain@2', liked: ['the rain'] })
    expect(await openIn(its)).toEqual([])
    expect(await askedOf('rain@2', its)).toEqual([
      expect.stringContaining('The person said no to all that a reel of rain@2 can ask about'),
    ])
  })
})

// --- Talks that nobody held ---------------------------------------------------------------------------

/** What has no answer yet by one code, as {} says it. */
interface Open {
  readonly code: string
  readonly of: string
  readonly count: number
  readonly isInPlace: boolean
}

/** The same out of its lines, and how many more codes it counts there. */
function readIn(lines: readonly string[]): { readonly open: readonly Open[]; more: number } {
  let more = 0
  const open = lines.flatMap((line) => {
    const isInPlace = line.endsWith(PLACES)
    const [, all = ''] = /^No answer yet to (.*?)(?:: make_reel|, which no place)/.exec(line) ?? []
    return all.split(/(?:,| and) to /).flatMap((each): Open[] => {
      const [, codes, of] = /^(.*) in (\S+)$/.exec(each) ?? []
      if (codes === undefined) more += Number.parseInt(each, 10)
      return (codes ?? '').split(/, | and /).flatMap((its) => {
        const [, code, count = '1'] = /^(\w+)(?: \((\d+)(?: versions)?\))?$/.exec(its) ?? []
        return code === undefined ? [] : [{ code, of, count: Number(count), isInPlace }]
      })
    })
  })
  return { open, more }
}

/**
 * A talk on two pieces that are made again and again. Most of what a report says
 * of one is there in the next version as well, as far off as before or not. They
 * answer reels as make_reel cuts them, some of them blind, and say things in words.
 */
async function talkOn(talk: number) {
  const its = studio()
  const { isSo, oneOf, someOf } = drawsOf(talk)
  const made: { readonly name: string; readonly says: Report }[] = []
  const make = async (title: string): Promise<void> => {
    const at = (bars: readonly number[]): Moment[] =>
      someOf(bars, 0.7).map((bar) => inBar(bar, { lasts: oneOf([2, 5]) }))
    const says: readonly (Problem | Remark)[] = [
      {
        ...{ code: 'hidden_part', said: '"pad" is covered', parts: ['pad', 'bass'], how: 'Up' },
        ...{ measured: oneOf([0.01, 0.05]), wanted: 0.08, at: at([3, 11]) },
      },
      { ...low('lead'), at: at([2, 12]) },
      { ...PEDAL, at: at([6, 14]) },
      { code: 'one_bar', said: 'it is one bar', parts: ['keys'], at: at([7]) },
      { code: 'silence_inside', said: 'there is nothing', at: at([13]) },
      { code: 'lopsided', said: 'one band is far over', at: at([5, 10]) },
      { ...NARROW, at: at([4]) },
      DRY,
      { code: 'dark', said: 'there is little over 4 kHz' },
    ]
    const balance = [-9, oneOf([6, 11]), 2, 0, -3, 8, -9]
    const itself = saying(title, someOf(says, 0.7), { balance, width: oneOf([-20, -30]) })
    made.push({ name: (await its.made(title, itself)).name, says: itself })
  }
  /** What a reel of one of them asks about now, by what is said of that and what they answered. */
  const choiceOf = async ({ name, says }: (typeof made)[number]) => {
    const { records, works } = its.host
    const verdicts = await saidOfVersions(name, await verdictsOrNone({ records }), works)
    const saidTo = saidToIn(name, says, verdicts)
    return choose(says, { seconds: SECONDS }, { seconds: 25, saidTo })
  }
  /** Those of some places that they say yes to, and no, and those where they cannot tell. */
  const answersTo = (numbers: readonly number[]) => {
    const yes = someOf(numbers, 0.4)
    const no = someOf(numbers, 0.7).filter((number) => !yes.includes(number))
    return { yes, no, unsure: numbers.filter((number) => ![...yes, ...no].includes(number)) }
  }
  const answer = async (heard: (typeof made)[number]): Promise<JsonObject> => {
    const { asked } = await choiceOf(heard)
    const reel = { title: `Reel of ${heard.says.title}`, of: heard.name }
    if (isSo(0.6)) {
      const places = asked.map(({ claim, at, question }, n): ReelPlace => ({
        ...{ number: n + 1, question, at, code: claim.code },
      }))
      const { name: of } = await its.reel({ ...reel, places })
      return { of, ...answersTo(places.map(({ number }) => number)) }
    }
    const truth: readonly ReelTruth[] = [
      { number: 1, what: 'spoilt', at: inBar(9), said: 'it is spoilt' },
      ...asked.slice(0, 3).map(({ claim: { code, said }, at }, n): ReelTruth => ({
        ...{ number: n + 2, what: 'found', at, code, said },
      })),
    ]
    const places = truth.map(({ number }) => ({ number, question: BLIND_QUESTION }))
    const record = { ...{ name: reel.title, of: heard.name }, when: new Date().toISOString() }
    const { name: of } = await its.blindReel(
      { ...record, blind: true, truth },
      { ...reel, blind: true, places },
    )
    const { yes, no, unsure } = answersTo(truth.slice(1).map(({ number }) => number))
    return isSo(0.7) ? { of, yes: [1, ...yes], no, unsure } : { of, yes, no: [1, ...no], unsure }
  }
  const say = async (): Promise<JsonObject> => {
    const heard = oneOf(made)
    if (isSo(0.6)) return answer(heard)
    const codes = [...heard.says.problems, ...heard.says.remarks].map(({ code }) => code)
    const list = oneOf(['wrong', 'fine', 'liked'])
    return { of: heard.name, [list]: list === 'liked' ? ['it'] : someOf(codes, 0.4) }
  }
  for (const title of ['Rain', 'Snow']) await make(title)
  for (let left = oneOf([2, 4, 6, 8]); left > 0; left -= 1) {
    if (isSo(0.5)) await make(oneOf(['Rain', 'Snow']))
    await its.hears(await say()).catch(() => [])
  }
  return { ...its, made, choiceOf }
}

describe('what {} says has no answer yet, in talks that nobody held', () => {
  it('is what a reel of that version asks about, and nothing that is left is kept back', async () => {
    const seen = { inPlaces: 0, ofAll: 0, answered: 0, several: 0 }
    for (let talk = 1; talk <= 200; talk += 1) {
      const its = await talkOn(talk)
      const { open, codes } = tallyOf(await saidIn(its.host))
      const left: (Omit<Open, 'count'> & { readonly turn: number })[] = []
      for (const { of, codes: unsaid, turns } of open) {
        const heard = its.made.find(({ name }) => name === of)
        if (!heard) throw new Error(`there is no ${of}`)
        const { asked, left: out, ofAll } = await its.choiceOf(heard)
        const [places, all] = [[...asked, ...out].map(({ claim }) => claim), ofAll].map((those) =>
          those.map(({ code }) => code as string),
        )
        const turn = Math.max(...turns.map((each) => each.turn))
        for (const code of unsaid) {
          const isInPlace = places.includes(code)
          if (isInPlace || all.includes(code)) left.push({ code, of, isInPlace, turn })
          else seen.answered += 1
        }
      }
      // What has no answer at all comes before what has none in some versions alone.
      const isAnswered = ({ code }: { readonly code: string }): boolean => {
        const { heard = 0, not = 0 } = codes.get(code) ?? {}
        return heard + not > 0
      }
      const never = left.filter((each) => !isAnswered(each))
      const asked = never.length > 0 ? never : left
      const wanted = [...new Set(asked.map(({ code }) => code))].map((code): Open => {
        const those = asked.filter((each) => each.code === code)
        const newest = those.filter(({ of }) => {
          const [title, version] = of.split('@')
          return those.every(
            ({ of: other }) =>
              !other.startsWith(`${title}@`) || Number(other.split('@')[1]) <= Number(version),
          )
        })
        const [{ of, isInPlace }] = newest.sort((a, b) => b.turn - a.turn)
        return { code, of, count: those.length, isInPlace }
      })
      const told = readIn(await openIn(its))
      const inTurn = (all: readonly Open[]): readonly Open[] =>
        [...all].sort((a, b) => (a.code < b.code ? -1 : 1))
      if (told.more === 0) expect(inTurn(told.open), `talk ${talk}`).toEqual(inTurn(wanted))
      else {
        expect(wanted, `talk ${talk}`).toEqual(expect.arrayContaining([...told.open]))
        expect(told.open.length + told.more).toBe(wanted.length)
      }
      seen.inPlaces += told.open.filter(({ isInPlace }) => isInPlace).length
      seen.ofAll += told.open.filter(({ isInPlace }) => !isInPlace).length
      seen.several += told.open.filter(({ count }) => count > 1).length
    }
    // There is enough of each to tell them apart.
    expect(Math.min(...Object.values(seen)), JSON.stringify(seen)).toBeGreaterThan(50)
  })
})
