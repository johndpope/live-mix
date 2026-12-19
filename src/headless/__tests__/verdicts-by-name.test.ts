// What a person is asked about all of a sound, and where the answer goes. Each
// question has a name in front of it, and what is sent by that is kept for what was
// asked about and for nothing else that the report says. A call that is offered
// beside the questions says nothing that nobody said yet: sent as it stands it
// keeps nothing.

import { rejectedIn } from '../tools/rejections-kept'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { noise } from '../../library/__tests__/fixtures/made-audio'
import { type Claim } from '../listening/questions'
import { saidToIn } from '../listening/said-no'
import { type Moment, type Problem, type Remark, type Report } from '../report'
import { type CueReport, type GameReport, type MusicReport } from '../report/game'
import { type ToolHost } from '../tools/host'
import { makeMusic } from '../tools/make-music'
import { makeReel } from '../tools/make-reel'
import { callTool, type ToolAnswer } from '../tools/tool'
import { trySounds } from '../tools/try-sounds'
import { readAssetsFromSource } from './support'
import { drawsOf } from './talks-support'
import { HARBOUR, part, PIECE, report, talk } from './verdicts-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

// --- A piece of two sections, and a game -------------------------------------------------------------

const NAMES = ['pad', 'bass', 'lead', 'keys']
/** A piece of so many seconds: a verse, and then a chorus that is as long. */
const pieceOf = (seconds: number, names: readonly string[] = NAMES) => ({
  ...PIECE,
  sections: ['verse', 'chorus'].map((name, n) => ({
    ...{ name, bar: n * 4 + 1, bars: 4, startSec: (n * seconds) / 2 },
    ...{ endSec: ((n + 1) * seconds) / 2, notesPerBar: 8, parts: names, loudness: -16 },
    levels: {},
  })),
  parts: names.map(part),
})

/** A report that says these things of one. */
const saying = (seconds: number, says: readonly Claim[], more: Partial<Report> = {}): Report => {
  const its = report('Rain', {
    problems: says.filter((each): each is Problem => 'how' in each),
    remarks: says.filter((each): each is Remark => !('how' in each)),
    ...{ close: [], piece: pieceOf(seconds), ...more },
  })
  return { ...its, whole: { ...its.whole, seconds } }
}

const gone = (who: string): Problem => ({
  ...{ code: 'gone_in_mono', said: `"${who}" is 9 dB softer on one speaker`, parts: [who] },
  how: 'Give it less width',
})
/** What a report only came near to saying. It says nothing of what to do about that. */
const nearly = ({ how: _, ...its }: Problem): Omit<Problem, 'how'> => its
const low = (who: string, at?: readonly Moment[]): Remark => ({
  ...{ code: 'low_thirds', said: `"${who}" plays thirds low down`, parts: [who], at },
})
const covered = (who: string, by: string, at?: readonly Moment[]): Problem => ({
  ...{ code: 'hidden_part', said: `"${who}" is covered by "${by}"`, parts: [who, by], at },
  how: 'Turn it up',
})
const clash = (one: string, other: string, at?: readonly Moment[]): Problem => ({
  ...{ code: 'clash', said: `"${one}" clashes with "${other}"`, parts: [one, other], at },
  how: 'Move one of them',
})
const DRY: Remark = { code: 'dry', said: 'nothing in it stands in a room' }

const RATE = 24_000
const NOISE = [1, 2].map((number) => noise(12, 0.3, number, RATE))
const noiseOf = (seconds: number): PlanarAudio => ({
  channels: NOISE.map((channel) => channel.subarray(0, seconds * RATE)),
  sampleRate: RATE,
})

const cue = (name: string, kind: CueReport['kind']): CueReport => ({
  ...{ name, kind, played: 0, dropped: { priority: 2 } },
})
const music = (to: string, askedSec: number): MusicReport => ({
  ...{ askedSec, to, endedSec: askedSec, beganSec: askedSec + 1, why: 'cut' },
})
const GAME: GameReport = {
  ...{ layers: [], neverIn: [], passages: [], lines: [], missing: [], unasked: [] },
  music: [music('harbour', 0), music('market', 12), music('harbour', 20), music('attic', 30)],
  sounds: [cue('gull', 'sound'), cue('night train', 'line'), cue('door bell', 'sound')],
  silent: ['sounds.door', 'lines.hello'],
  groups: { music: -16, ambience: null, effects: -20, voice: -18, rooms: null },
}
const ofGame = (code: Problem['code'], parts: readonly string[]): Problem => ({
  ...{ code, said: `${parts.join(' and ')}, as it was measured`, parts },
  how: 'As it says',
})

// --- Asked, and answered --------------------------------------------------------------------------------

const MOST_LINES = /^(?<name>[a-z]+(?:_[a-z]+)*(?:: [^?]*?)?): (?<question>[A-Z][^:]*\?)$/
/** The questions about all of a sound in an answer, with the name in front of each. */
const asksIn = ({ text }: ToolAnswer): { readonly name: string; readonly question: string }[] =>
  text.split('\n').flatMap((line) => {
    const { name = '', question = '' } = MOST_LINES.exec(line)?.groups ?? {}
    return question === '' ? [] : [{ name, question }]
  })
const linesOf = (answer: ToolAnswer): string[] =>
  asksIn(answer).map(({ name, question }) => `${name}: ${question}`)

/** What keep_verdict takes of what a person says. */
const SAID = ['said', 'liked', 'wrong', 'fine', 'yes', 'no', 'unsure', 'reject']
/** The calls of keep_verdict in an answer that say something, as they stand there. */
const offeredIn = ({ text }: ToolAnswer): JsonObject[] =>
  [...text.matchAll(/\{"[^{}]*\}/g)]
    .map(([its]) => JSON.parse(its) as JsonObject)
    .filter((its) => Object.keys(its).some((key) => SAID.includes(key)))

/** Somebody who hears one thing after another, and what they are asked of each. */
function listener() {
  const its = talk()
  return {
    ...its,
    /** Keeps it with noise that is as long as its report says. */
    makes: async (says: Report, kind: 'piece' | 'rehearsal' = 'piece'): Promise<string> =>
      (await its.made(says.title, says, { kind, audio: [noiseOf(says.whole.seconds)] })).name,
    asked: (of: string, more: JsonObject = {}): Promise<ToolAnswer> =>
      callTool(makeReel, { of, blind: false, ...more }, its.host),
  }
}

const SENT_BY_NAME = (of: string): string =>
  `A yes goes to "wrong" and a no to "fine", by the name in front of the question: keep_verdict with {"of":"${of}","wrong":["…"],"fine":["…"]}.`
const GONE = (who: string): string =>
  `gone_in_mono: ${who}: Do you miss the ${who} when you play it on one speaker?`
const COVERED = (who: string): string => `Do you find the ${who} hard to hear?`

describe('a question about all of a sound', () => {
  it('has a name of its own where the report says the same of two parts, and each gets its own answer', async () => {
    const { makes, asked, told } = listener()
    const of = await makes(saying(12, [gone('pad'), gone('bass'), DRY]))
    const answer = await asked(of)
    expect(answer.text.split('\n').slice(1)).toEqual([
      GONE('pad'),
      GONE('bass'),
      'dry: Does all of it sound dry to you, as if there were no room around it?',
      SENT_BY_NAME(of),
    ])
    const lines = await told({ of, wrong: ['gone_in_mono: pad'], fine: ['gone_in_mono: bass'] })
    expect(lines).toContain('The report was right about gone_in_mono of "pad".')
    expect(lines).toContain('They did not hear gone_in_mono of "bass", which the report said.')
  })

  it('keeps that name where it is the only one left, so the answer is none to a part that has one', async () => {
    const { makes, asked, told, labels } = listener()
    const of = await makes(saying(12, [gone('pad'), gone('bass')]))
    await told({ of, fine: ['gone_in_mono: pad'] })
    expect(linesOf(await asked(of))).toEqual([GONE('bass')])
    await told({ of, wrong: ['gone_in_mono: bass'] })
    expect(await labels()).toEqual(['+gone_in_mono bass told'])
  })

  it('has a name that what the report only came near to has not', async () => {
    const { makes, asked, told, labels } = listener()
    const of = await makes(saying(12, [gone('pad')], { close: [nearly(gone('bass'))] }))
    expect(linesOf(await asked(of))).toEqual([GONE('pad'), GONE('bass')])
    await told({ of, wrong: ['gone_in_mono: bass'] })
    expect(await labels()).toEqual(['+gone_in_mono bass'])
    expect(linesOf(await asked(of))).toEqual([GONE('pad')])
  })

  it('names the part where the report only came near to it, or a no would be none', async () => {
    const { makes, asked, told } = listener()
    const of = await makes(saying(12, [DRY], { close: [nearly(gone('bass'))] }))
    expect(linesOf(await asked(of)).slice(1)).toEqual([GONE('bass')])
    await told({ of, fine: ['gone_in_mono: bass'] })
    expect(linesOf(await asked(of))).toHaveLength(1)
  })

  it('names the section where they answered it of the same part in another one', async () => {
    const { makes, told, call, labels } = listener()
    const [verse, chorus]: Moment[] = [
      { seconds: 1, lasts: 1, section: 'verse', bar: 1 },
      { seconds: 5, lasts: 1, section: 'chorus', bar: 5 },
    ]
    const says = saying(8, [
      covered('pad', 'bass', [verse]),
      covered('pad', 'lead', [chorus]),
      covered('keys', 'lead', [chorus]),
    ])
    const of = await makes(says)
    await told({ of, liked: ['the rain'] })
    // In both sections it is the same question, and they are asked it once.
    const [pad, keys] = ['pad', 'keys'].map((who) => `hidden_part: ${who}: ${COVERED(who)}`)
    expect(linesOf(await call({}))).toEqual([pad, keys])
    await told({ of, fine: ['hidden_part: pad in the verse', 'hidden_part: keys'] })
    const next = await makes(says)
    await told({ of: next, liked: ['the rain'] })
    expect(linesOf(await call({}))).toEqual([`hidden_part: pad in chorus: ${COVERED('pad')}`])
    await told({ of: next, wrong: ['hidden_part: pad in chorus'] })
    expect(await labels()).toEqual(['+hidden_part pad in chorus told'])
  })

  it('names the part where a section is enough too, since that is said of every part there', async () => {
    const { makes, told, call } = listener()
    const at = (section: string, seconds: number): Moment[] => [{ seconds, lasts: 1, section }]
    const says = saying(8, [
      clash('lead', 'keys', []),
      clash('bass', 'lead', at('verse', 1)),
      clash('pad', 'bass', at('chorus', 5)),
    ])
    const of = await makes(says)
    await told({ of, liked: ['the rain'] })
    expect(asksIn(await call({})).map(({ name }) => name)).toEqual([
      ...['clash: keys', 'clash: bass in verse', 'clash: pad'],
    ])
    // The report says it of the lead too, in all of it. Nobody says yes and no to one thing here.
    const lines = await told({ of, wrong: ['clash: bass in verse'], fine: ['clash: keys'] })
    expect(lines).toContain('The report was right about clash of "bass" in "verse".')
  })

  it('names the section alone of what is of no part', async () => {
    const { makes, told, call, labels } = listener()
    const again = (section: string, seconds: number): Remark => ({
      ...{ code: 'same_again', said: `"${section}" is played 4 times` },
      at: [{ seconds, lasts: 1, section }],
    })
    const says = saying(8, [again('verse', 1), again('chorus', 5)])
    const of = await makes(says)
    await told({ of, liked: ['the rain'] })
    const question = 'Do you hear the same too often in it?'
    expect(linesOf(await call({}))).toEqual([`same_again: ${question}`])
    await told({ of, fine: ['same_again: the verse'] })
    const next = await makes(says)
    await told({ of: next, liked: ['the rain'] })
    expect(linesOf(await call({}))).toEqual([`same_again: chorus: ${question}`])
    await told({ of: next, wrong: ['same_again: chorus'] })
    expect(await labels()).toEqual(['+same_again chorus told'])
  })

  it('is one about two things that no name tells apart', async () => {
    const { makes, asked, told } = listener()
    const of = await makes(
      saying(12, [clash('pad', 'lead'), clash('keys', 'lead'), clash('pad', 'bass')]),
    )
    expect(linesOf(await asked(of))).toEqual([
      'clash: pad: Do the notes of the pad and the lead clash, or do the notes of the pad and the bass clash?',
      'clash: keys: Do the notes of the keys and the lead clash?',
    ])
    await told({ of, wrong: ['clash: pad'] })
    expect(linesOf(await asked(of))).toEqual([
      'clash: keys: Do the notes of the keys and the lead clash?',
    ])
  })

  it('is one about all that has a code where the report knows nobody by a name', async () => {
    const { makes, asked, told } = listener()
    const question =
      'gone_in_mono: Do you miss the pad when you play it on one speaker, or do you miss the bass when you play it on one speaker?'
    // A no by the code alone is none to what it only came near to, and that has no other name.
    const near = { piece: undefined, close: [nearly(gone('bass'))] }
    expect(linesOf(await asked(await makes(saying(12, [gone('pad')], near))))).toEqual([question])
    const of = await makes(saying(12, [gone('pad'), gone('bass')], { piece: undefined }))
    expect(linesOf(await asked(of))).toEqual([question])
    await told({ of, fine: ['gone_in_mono'] })
    expect(linesOf(await asked(of))).toEqual([])
  })

  it('is none about what only a later version of this package says', async () => {
    const { makes, asked } = listener()
    const later = { code: 'glow', said: 'it glows' } as unknown as Remark
    const beside = await asked(await makes(saying(12, [later, DRY])))
    expect(beside.text.split('\n').slice(1)).toEqual([
      'dry: Does all of it sound dry to you, as if there were no room around it?',
      SENT_BY_NAME('rain@1'),
    ])
    // Then there is nothing to answer by a name either.
    const alone = await asked(await makes(saying(12, [later])))
    expect(alone.text).toBe(
      'No place of rain@2 is asked about: glow is true of all of it. Let the person hear the whole of it.',
    )
    const at: Moment[] = [{ seconds: 9, lasts: 1, section: 'chorus', bar: 7 }]
    const { text } = await asked(await makes(saying(12, [later, low('pad', at)])))
    expect(text.split('\n').at(-1)).toBe('True of all of it, so asked about at no place: glow.')
  })

  it('names what a game plays, and each sound, line and piece of music is answered by its name', async () => {
    const { makes, asked, told, labels } = listener()
    const problems = [
      ofGame('silent', GAME.silent),
      ofGame('never_heard', ['gull']),
      ofGame('never_heard', ['night train']),
      ofGame('covered_line', ['hello', 'bye', 'good night', 'watch out']),
      ofGame('cut_music', ['harbour']),
      ofGame('cut_music', ['market']),
    ]
    const of = await makes(
      saying(12, problems, { title: 'Night', piece: undefined, game: GAME }),
      'rehearsal',
    )
    const cut = (name: string) =>
      `cut_music: ${name}: Does the music "${name}" break off before it has come to an end?`
    expect(linesOf(await asked(of))).toEqual([
      'silent: Do you miss "sounds.door" or "lines.hello" in it?',
      'never_heard: gull: Do you miss "gull" in it?',
      'never_heard: night train: Do you miss "night train" in it?',
      'covered_line: Is "hello", "bye", "good night" or another one hard to understand in it?',
      cut('harbour'),
      cut('market'),
    ])
    await told({
      ...{ of, wrong: ['never_heard: night train', 'cut_music: harbour'] },
      fine: ['never_heard: gull', 'cut_music: market', 'covered_line: hello'],
    })
    expect(await labels()).toEqual([
      '+never_heard night train told',
      '+cut_music harbour told',
      '-never_heard gull told',
      '-cut_music market told',
      '-covered_line hello told',
    ])
    expect(linesOf(await asked(of))).toEqual([
      'silent: Do you miss "sounds.door" or "lines.hello" in it?',
    ])
    // What was asked for is a name there also where the report says nothing of it.
    await told({ of, wrong: ['never_heard: the door bell', 'rooms: the attic is dry'] })
    expect(await labels()).toEqual(['+never_heard door bell', '+rooms attic'])
  })
})

// --- The calls that are offered beside it ------------------------------------------------------------

/** Somebody who hears eight bars that make_music made. */
async function player() {
  const its = listener()
  const play = { lead: 'C4 E4 G4 C5 | A4 F4 D4 G4', bass: 'C2:4 | F2:4' }
  const piece: JsonObject = {
    ...{ title: 'Rain', tempo: 120, key: 'C major', form: 'A A A A' },
    parts: { lead: { sound: 'felt-piano' }, bass: { sound: 'sub-bass' } },
    sections: { A: { bars: 2, play } },
  }
  expect((await callTool(makeMusic, { piece }, its.host)).failed).toBeUndefined()
  return its
}

describe('a call that is offered for what they say', () => {
  const [EARLY, LATE]: Moment[] = [
    { seconds: 2, lasts: 1, section: 'verse', bar: 2 },
    { seconds: 9, lasts: 1, section: 'chorus', bar: 7 },
  ]

  /** What answers with such calls before they said anything of it, and how many there are in it. */
  const OFFERS: readonly (readonly [
    what: string,
    count: number,
    answer: (its: ReturnType<typeof listener>) => Promise<ToolAnswer>,
  ])[] = [
    [
      'a reel of several places, and what is true of all of it',
      2,
      async ({ makes, asked }) =>
        asked(await makes(saying(12, [covered('pad', 'bass', [EARLY, LATE]), DRY]))),
    ],
    [
      'a reel of one place, and one question on all of it for each of two parts',
      2,
      async ({ makes, asked }) =>
        asked(await makes(saying(12, [low('pad', [LATE]), gone('pad'), gone('bass')]))),
    ],
    [
      'a piece with nothing to ask about at a place',
      1,
      async ({ makes, asked }) => asked(await makes(saying(12, [DRY]))),
    ],
    [
      'a sound that is too short for a reel',
      1,
      async ({ makes, asked }) => asked(await makes(saying(4, [DRY]))),
    ],
    [
      'a rehearsal',
      1,
      async ({ makes, asked }) => {
        const says = [ofGame('never_heard', ['gull'])]
        const night = saying(12, says, { title: 'Night', piece: undefined, game: GAME })
        return asked(await makes(night, 'rehearsal'))
      },
    ],
    ['sounds side by side', 1, ({ host }) => tried(host, ['felt-piano', 'organ'])],
    ['one sound by itself', 1, ({ host }) => tried(host, ['felt-piano'])],
    [
      'how things stand before they said anything',
      1,
      async ({ makes, call }) => {
        for (const its of [HARBOUR, HARBOUR]) await makes(its)
        return call({})
      },
    ],
  ]
  const tried = (host: ToolHost, sounds: string[]): Promise<ToolAnswer> =>
    callTool(trySounds, { sounds, as: 'chords' }, host)

  it.each(OFFERS)('says nothing in their place, for %s', async (_, count, answer) => {
    const its = listener()
    const answered = await answer(its)
    expect(offeredIn(answered), answered.text).toHaveLength(count)
    await isRefused(its, answered)
  })

  it('says nothing in their place, for a blind reel', async () => {
    const its = await player()
    const answered = await its.asked('rain', { blind: true })
    expect(answered.text).toContain('It is a blind one')
    expect(offeredIn(answered)).toHaveLength(1)
    await isRefused(its, answered)
  })

  /** Sends each call that is offered as it stands there. */
  async function isRefused(
    { host, call, kept }: ReturnType<typeof listener>,
    answered: ToolAnswer,
  ): Promise<void> {
    for (const offered of offeredIn(answered)) {
      const { text, failed } = await call(offered)
      expect(failed, `${JSON.stringify(offered)}\n${text}`).toBe(true)
      expect(await kept(), text).toEqual([])
      expect((await rejectedIn(host)).isAny, text).toBe(false)
      // And it says of what stands there that it is no answer.
      expect(text).toMatch(/"(?:yes|liked|wrong)(?:\[0\])?"/)
    }
  }
})

// --- Drawn ------------------------------------------------------------------------------------------------

/** Names that begin with another one, and that are a word, two names or a code as well. */
const LIKE_OTHERS = ['strings', 'strings low', 'A', 'keys and bells', 'dry']
/** What is asked about each thing that is drawn, where it is asked about by itself. */
const ASKED: Partial<Record<Claim['code'], (one: string, other: string) => string>> = {
  gone_in_mono: (one) => `do you miss the ${one} when you play it on one speaker`,
  low_thirds: (one) => `do the low notes of the ${one} sound muddy`,
  hidden_part: (one) => `do you find the ${one} hard to hear`,
  clash: (one, other) => `do the notes of the ${one} and the ${other} clash`,
  dry: () => 'does all of it sound dry to you',
}

/** One thing that a report says, at one of its times or, without any, of all of the piece. */
interface Said {
  readonly claim: Claim
  readonly at?: Moment
}

/** Whether a question is about that. Its name can say in which sections. */
const isAbout = ({ claim, at }: Said, { name, question }: ReturnType<typeof asksIn>[number]) => {
  const { code, parts: [one = '', other = ''] = [] } = claim
  const sections = ['verse', 'chorus'].filter((each) => name.includes(each))
  return (
    name.startsWith(code) &&
    question.toLowerCase().includes((ASKED[code]?.(one, other) ?? '-').toLowerCase()) &&
    (sections.length === 0 || sections.includes(at?.section ?? ''))
  )
}

/** A report on a piece of so many seconds in which several parts have the same, and some of it twice. `times` gives when. */
function drawnSaying(
  { isSo, oneOf, someOf }: ReturnType<typeof drawsOf>,
  seconds: number,
  times: () => readonly Moment[] | undefined,
): Report {
  const pairs = LIKE_OTHERS.flatMap((one) =>
    LIKE_OTHERS.flatMap((other) => (one === other ? [] : [[one, other] as const])),
  )
  const says: Claim[] = [
    ...someOf(LIKE_OTHERS, 0.4).map(gone),
    ...someOf(LIKE_OTHERS, 0.4).map((who) => low(who, times())),
    ...someOf(pairs, 0.2).map(([who, by]) => covered(who, by, times())),
    ...someOf(pairs, 0.2).map(([one, other]) => clash(one, other, times())),
    ...(isSo(0.3) ? [DRY] : []),
  ]
  const near = nearly(gone(oneOf(LIKE_OTHERS)))
  // Of one part a report does not say that it is so, and that it is nearly so.
  const isNear = isSo(0.3) && !says.some((each) => each.said === near.said)
  return saying(seconds, [...says, ...someOf(says, 0.2).map((each) => ({ ...each }))], {
    ...{ piece: pieceOf(seconds, LIKE_OTHERS), close: isNear ? [near] : [] },
  })
}

/** What a person answers to some of what they are asked, and how each thing that the report says stands then. */
async function answering(
  { told, kept }: ReturnType<typeof listener>,
  { isSo, someOf }: ReturnType<typeof drawsOf>,
  [of, says]: readonly [string, Report],
  asks: ReturnType<typeof asksIn>,
) {
  const all = [...says.problems, ...says.remarks, ...(says.close ?? [])].flatMap(
    (claim): Said[] => {
      const isOfAll = claim.code === 'gone_in_mono' || !claim.at
      return isOfAll ? [{ claim }] : (claim.at ?? []).map((at) => ({ claim, at }))
    },
  )
  const stands = async (): Promise<(boolean | undefined)[]> => {
    const said = saidToIn(of, says, await kept())
    return all.map(({ claim, at }) => {
      const its = said(claim, at)
      return its?.isHere ? its.isYes === true : undefined
    })
  }
  const answered = [...new Set([asks[0], ...someOf(asks, 0.4)])]
  const yes = answered.filter(() => isSo(0.5))
  const no = answered.filter((each) => !yes.includes(each))
  const before = await stands()
  await told({
    of,
    ...(yes.length > 0 && { wrong: yes.map(({ name }) => name) }),
    ...(no.length > 0 && { fine: no.map(({ name }) => name) }),
  })
  const [heard, not] = [yes, no].map((its) =>
    all.map((each) => its.some((ask) => isAbout(each, ask))),
  )
  return {
    ...{ all, answered, stands: await stands() },
    wanted: all.map((_, n) => (heard[n] ? true : not[n] ? false : before[n])),
  }
}

describe('an answer by the name of a question, whatever else the report says', () => {
  it('is kept for what was asked about, and what has none is asked about as before', async () => {
    for (let number = 0; number < 24; number += 1) {
      const draws = drawsOf(number)
      const its = listener()
      const says = drawnSaying(draws, 12, () => undefined)
      const of = await its.makes(says)
      let asks = asksIn(await its.asked(of))
      while (asks.length > 0) {
        const { all, answered, stands, wanted } = await answering(its, draws, [of, says], asks)
        expect(stands, `talk ${number}`).toEqual(wanted)
        // Each thing that is still open is in one of the questions, and in no other.
        const left = asksIn(await its.asked(of))
        expect(left, `talk ${number}`).toEqual(asks.filter((each) => !answered.includes(each)))
        const times = all.map((each) => left.filter((ask) => isAbout(each, ask)).length)
        expect(times).toEqual(stands.map((each) => (each === undefined ? 1 : 0)))
        asks = left
      }
    }
  })

  it('is so of one version after another, where they answered it in one section before', async () => {
    for (let number = 0; number < 24; number += 1) {
      const draws = drawsOf(1000 + number)
      const its = listener()
      const times = (): Moment[] =>
        ['verse', 'chorus'].flatMap((section, n) =>
          draws.isSo(0.6) ? [{ seconds: n * 4 + 1, lasts: 1, section, bar: n * 4 + 1 }] : [],
        )
      const says = drawnSaying(draws, 8, times)
      const [first] = says.problems.filter(({ at = [] }) => at.length > 0)
      const one = await its.makes(says)
      await its.told({
        of: one,
        ...(first
          ? { fine: [`${first.code}: ${first.parts?.[0]} in the ${first.at?.[0].section}`] }
          : { liked: ['the rain'] }),
      })
      let count = 0
      for (let asks = await next(); asks.length > 0; asks = await next()) {
        expect((count += 1)).toBeLessThan(40)
        const of = `rain@${count + 1}`
        const { stands, wanted } = await answering(its, draws, [of, says], asks)
        expect(stands, `talk ${number}`).toEqual(wanted)
      }

      /** Makes it once more, and what {} asks of it then. */
      async function next() {
        const of = await its.makes(says)
        await its.told({ of, liked: ['the rain'] })
        return asksIn(await its.call({}))
      }
    }
  })
})
