// The tool that cuts the seconds which a report is in doubt about into one
// short file: what it answers, what is kept of it, and that nobody can tell the
// places of a blind one apart by anything a model is told.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { decodeWav, encodeWav, type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { noise } from '../../library/__tests__/fixtures/made-audio'
import { FAULTS } from '../faults'
import { inline, type Workers } from '../jobs'
import {
  keepReel,
  readReel,
  type ReelDocument,
  type ReelRecord,
  reelRecord,
  reelsMade,
} from '../listening/kept'
import { BLIND_QUESTION } from '../listening/questions'
import { digestIn } from '../listening/verdicts'
import { bankFinder, checkPiece, HeldRenders } from '../piece'
import { timelineOf } from '../piece/clock'
import { Timeline } from '../piece/timeline'
import {
  type Moment,
  type Problem,
  PROBLEMS,
  type Remark,
  REMARKS,
  type Report,
  reportSound,
} from '../report'
import { trackOf } from '../report/profile'
import { REPORT_FORMAT } from '../report/types'
import { describeSoundsTool } from '../tools/describe-sounds'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { makeMusic } from '../tools/make-music'
import { makeReel } from '../tools/make-reel'
import { Making } from '../tools/making'
import { measureAudio } from '../tools/measure-audio'
import { keepBeside, profileRecord } from '../tools/profiles'
import { callTool, type ToolAnswer, type ToolRun } from '../tools/tool'
import { type Records } from '../tools/records'
import { type KeptWork, type Work } from '../tools/works'
import { readAssetsFromSource } from './support'
import { filed, hostOf, libraryOf } from './tools-support'
import { part, PIECE } from './verdicts-support'
import { workOf } from './works-cases'

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** Draws what is left to chance, the same in each run of these tests. */
const drawAlike = (): unknown =>
  vi.spyOn(Math, 'random').mockImplementation(seededRandom(1, 'what a test draws'))

let host: ToolHost
beforeEach(() => {
  host = hostOf()
  drawAlike()
})
afterEach(() => {
  vi.restoreAllMocks()
})

const call = (args: JsonObject, run: ToolRun = {}): Promise<ToolAnswer> =>
  callTool(makeReel, args, host, run)

/** The answer of a call that made one. */
async function done(args: JsonObject, run: ToolRun = {}): Promise<ToolAnswer> {
  const answer = await call(args, run)
  expect(answer.failed, answer.text).toBeUndefined()
  return answer
}

/** The answer of a call that made none, after which there is none. */
async function refusal(args: JsonObject): Promise<string> {
  const before = await all()
  const { text, failed } = await call(args)
  expect(failed, text).toBe(true)
  expect(await all()).toEqual(before)
  return text
}

/** All that is kept, by name with how many versions it has, and the reels there is a record of. */
async function all(): Promise<unknown> {
  const works = await host.works.all()
  return [
    works.map(({ name, versions }) => `${name} ${versions.length}`).sort(),
    host.records ? (await reelsMade(host.records)).map(({ name }) => name) : [],
  ]
}

async function kept(name: string): Promise<KeptWork> {
  const found = await host.works.open(name)
  if (!('work' in found)) throw new Error(`there is no ${name}`)
  return found.work
}

const soundOf = async (name: string): Promise<PlanarAudio> => (await host.works.audio(name))[0]

const documentOf = async (name: string): Promise<ReelDocument> => {
  const reel = readReel(await kept(name))
  if (!reel) throw new Error(`${name} is no reel`)
  return reel
}

/** What is kept beside what was made. */
function records(): Records {
  if (!host.records) throw new Error('nothing is kept here')
  return host.records
}

const linesOf = ({ text }: ToolAnswer): string[] => text.split('\n')
/** The lines that ask something. */
const asksIn = (answer: ToolAnswer): string[] =>
  linesOf(answer).filter((line) => /^\d\. /.test(line))
const secondsOf = ({ channels: [{ length }], sampleRate }: PlanarAudio): number =>
  length / sampleRate

// --- A piece of three minutes, with a report that was written by hand ---------------------------

/** At half of the usual rate, which is enough to be told apart. */
const RATE = 24_000

/** Noise, another one in each channel, so that a stretch of it is found again. */
const noiseOf = (seconds: number, number = 1, channels = 2): PlanarAudio => ({
  channels: Array.from({ length: channels }, (_, side) => noise(seconds, 0.3, number + side, RATE)),
  sampleRate: RATE,
})

/** Ninety bars of two seconds. */
const LONG: JsonObject = {
  ...{ title: 'Harbour at six', tempo: 120 },
  parts: { pad: { sound: 'organ' }, bass: { sound: 'sub-bass' } },
  sections: { A: { bars: 90, play: { pad: 'C4:4', bass: 'C2:4' } } },
  form: 'A',
}

const from = (seconds: number, lasts = 2): Moment => ({
  ...{ seconds, lasts, section: 'A', bar: Math.floor(seconds / 2) + 1 },
})
const said = 'as it was measured'
const HIDDEN: Problem = {
  ...{ code: 'hidden_part', said, parts: ['pad', 'bass'], at: [from(40), from(100)] },
}
const CROWDED: Problem = {
  ...{ code: 'crowded_low_end', said, parts: ['pad', 'bass'], at: [from(60)] },
}
const LIMITED: Remark = { code: 'limited', said, at: [from(80.4, 0.1)] }
const DRY: Remark = { code: 'dry', said }
const ONE_BAR: Remark = { code: 'one_bar', said, parts: ['bass'], at: [from(120, 8)] }
const THIRDS: Remark = { code: 'low_thirds', said, parts: ['pad'], at: [from(140)] }

/** How what they answer by number is sent on. Nobody has answered yet, so there is no number in it. */
const sentByNumber = (of: string): string =>
  `Then keep what they say, each number in one of these lists: keep_verdict with {"of":"${of}","yes":[],"no":[],"unsure":[]}.`
/** How what they answer about the whole is sent on: by the name in front of each question. */
const sentByName = (of: string): string =>
  `A yes goes to "wrong" and a no to "fine", by the name in front of the question: keep_verdict with {"of":"${of}","wrong":["…"],"fine":["…"]}.`

/** What is asked about the whole of a piece that is dry. */
const dryAsked = (of = 'harbour-at-six@1'): string[] => [
  'dry: Does all of it sound dry to you, as if there were no room around it?',
  sentByName(of),
]

const SOUND = noiseOf(180)
let document: JsonObject

beforeAll(async () => {
  const checked = await checkPiece(LONG, { finder: bankFinder })
  document = checked.document ?? {}
})

/** Keeps the piece with what is said of it. */
async function harbour(
  its: Partial<Pick<Report, 'problems' | 'remarks' | 'close' | 'piece'>> = {},
  sound = SOUND,
): Promise<void> {
  const { report } = workOf('Harbour at six')
  const work: Work = {
    ...{ kind: 'piece', title: 'Harbour at six', document },
    report: {
      ...{ ...report, problems: [HIDDEN, CROWDED], remarks: [LIMITED, DRY, ONE_BAR, THIRDS] },
      ...{ close: [], ...its, whole: { ...report.whole, seconds: 180 } },
    },
  }
  await host.works.keep(work, [sound])
}

/** What is heard in a sound one thing after another, in frames, where silence parts them. */
function heardIn({ channels }: PlanarAudio): [from: number, to: number][] {
  const heard: [number, number][] = []
  for (let i = 0; i < channels[0].length; i += 1) {
    if (channels.every((channel) => Math.abs(channel[i]) < 1e-5)) continue
    const last = heard.at(-1)
    if (last && i - last[1] < 0.05 * RATE) last[1] = i + 1
    else heard.push([i, i + 1])
  }
  return heard
}

// --- What a model is told -------------------------------------------------------------------------

describe('what a model is told of make_reel', () => {
  it('shows calls that are answered where there is what they name', async () => {
    const examples = [...makeReel.description.matchAll(/\{.*?\}(?=\s|$)/gm)].map(
      ([text]) => JSON.parse(text) as JsonObject,
    )
    expect(examples.length).toBeGreaterThan(1)
    await harbour()
    await harbour()
    for (const args of examples) {
      const { text } = await done({ of: 'harbour-at-six@2', ...args })
      expect(text).toMatch(/^reel-of-harbour-at-six@\d is made: .* of harbour-at-six@2, /)
    }
  })
})

// --- A plain one -----------------------------------------------------------------------------------

describe('a reel', () => {
  it('of a piece that lies on one side says that the piece has what answers it', async () => {
    const [left] = SOUND.channels
    const sound = { ...SOUND, channels: [left, new Float32Array(left.length)] }
    const leans = { code: 'one_sided', said, parts: ['pad', 'bass'] } as const
    await harbour({ problems: [HIDDEN, leans] }, sound)
    await done({ of: 'harbour-at-six', blind: false })
    const toldOf = async (args: JsonObject): Promise<readonly Problem[]> => {
      const { data = {} } = await callTool(measureAudio, args, host)
      return (data.report as unknown as Report).problems
    }
    const stretches: readonly JsonObject[] = [{}, { from: 1, to: 4 }]
    for (const stretch of stretches) {
      const [told, ...more] = await toldOf({ of: 'reel-of-harbour-at-six', ...stretch })
      expect(more).toEqual([])
      // The ticks before a place are on both sides.
      expect(told.said).toMatch(
        /^(its right side lies \S+ dB under its left|nothing is on its right side)$/,
      )
      expect(told.how).toBe(
        'What answers it is in the report of harbour-at-six@1, which it was cut from',
      )
    }
    // Where all of the piece evens out, a reel of a few places of it is told of nothing.
    await harbour({ problems: [HIDDEN] }, sound)
    await done({ of: 'harbour-at-six@2', blind: false })
    expect(await toldOf({ of: 'reel-of-harbour-at-six@2' })).toEqual([])
  })

  it('has a place for each thing that is said, the problems first, and a question for each', async () => {
    await harbour()
    const answer = await done({ of: 'harbour-at-six' })
    const { kind, title, report } = await kept('reel-of-harbour-at-six')
    const seconds = secondsOf(await soundOf('reel-of-harbour-at-six'))
    expect(seconds).toBeGreaterThan(20)
    expect(seconds).toBeLessThan(25)
    expect(linesOf(answer)).toEqual([
      `reel-of-harbour-at-six@1 is made: ${seconds.toFixed(1)} s cut out of harbour-at-six@1, in 5 places. As many ticks come before each as its number.`,
      '1. at 0:40 (bar 21): Do you find the pad hard to hear here?',
      '2. at 1:00 (bar 31): Is it muddy down low here, where the pad and the bass play?',
      '3. at 1:20 (bar 41): Do the hits sound pressed flat here?',
      '4. at 2:00 (bar 61): By the time the piece gets here, do you miss a change in the bass?',
      '5. at 2:20 (bar 71): Do the low notes of the pad sound muddy here?',
      `Give the person the file with the questions, and ask for yes, no or cannot tell, by number. A yes agrees with the report. ${sentByNumber('reel-of-harbour-at-six@1')}`,
      'True of all of it, so asked about at no place: dry. Ask about the whole of harbour-at-six@1 as well:',
      ...dryAsked(),
    ])
    const { places, ...its } = await documentOf('reel-of-harbour-at-six@1')
    expect(its).toEqual({
      ...{ title: 'Reel of Harbour at six', of: 'harbour-at-six@1' },
      // Another one can have that name once this one was thrown away.
      cutFrom: { kind: 'piece', digest: digestIn(await kept('harbour-at-six@1')) },
    })
    expect([kind, title]).toEqual(['reel', 'Reel of Harbour at six'])
    expect(places.map(({ code }) => code)).toEqual([
      ...['hidden_part', 'crowded_low_end', 'limited', 'one_bar', 'low_thirds'],
    ])
    // When it is heard, and the seconds that are cut out for it, which begin about a second before.
    expect(places[0]).toMatchObject({ at: HIDDEN.at?.[0], cut: { seconds: 38.9, lasts: 3.6 } })
    // A program is given the same, and what the reel itself measures.
    expect(answer.data).toEqual({ name: 'reel-of-harbour-at-six@1', report, ...its, places })
    expect(report.whole.seconds).toBeCloseTo(seconds, 1)
    expect(report.title).toBe('Reel of Harbour at six')
  })

  it('has as many ticks before each place as its number, and in it what is kept, to the sample', async () => {
    await harbour()
    await done({ of: 'harbour-at-six' })
    const audio = await soundOf('reel-of-harbour-at-six@1')
    const { places } = await documentOf('reel-of-harbour-at-six@1')
    const heard = heardIn(audio)
    const isTick = ([begins, ends]: [number, number]): boolean => ends - begins < 0.05 * RATE
    expect(heard.map((each) => (isTick(each) ? '.' : '-')).join('')).toBe('.-..-...-....-.....-')
    const faded = 0.02 * RATE
    heard
      .filter((each) => !isTick(each))
      .forEach(([, ends], index) => {
        const { seconds = 0, lasts = 0 } = places[index].cut ?? {}
        const length = Math.round(lasts * RATE)
        for (const [side, channel] of audio.channels.entries()) {
          // Its last frames are let out to nothing, so where it ends is known to a few of them.
          const isAt = [0, 1, 2, 3, 4, 5, 6, 7, 8].some((off) => {
            const begins = ends + off - length
            const first = Math.round(seconds * RATE)
            const its = channel.subarray(begins + faded, begins + length - faded)
            return its.every((x, i) => x === SOUND.channels[side][first + faded + i])
          })
          expect(isAt, `number ${index + 1}`).toBe(true)
        }
      })
  })

  it('is as long as was asked, within one place', async () => {
    await harbour()
    for (const [seconds, count] of [
      [8, 1],
      [15, 3],
      [40, 6],
    ]) {
      const { text } = await done({ of: 'harbour-at-six', seconds })
      const [name] = text.split(' ')
      const { places } = await documentOf(name)
      expect(places.length, text).toBe(count)
      const lasts = secondsOf(await soundOf(name))
      expect(lasts).toBeGreaterThan(seconds - 5)
      expect(lasts).toBeLessThanOrEqual(seconds + 0.05)
    }
  })

  it('names what is heard in the place of another, and what there was no room for', async () => {
    const near = { ...LIMITED, at: [from(40.6, 0.1)] }
    const others = { ...THIRDS, parts: ['bass'], at: [from(150)] }
    await harbour({ problems: [HIDDEN], remarks: [near, ONE_BAR, THIRDS, others] })
    const answer = await done({ of: 'harbour-at-six', seconds: 10 })
    expect(asksIn(answer)).toEqual([
      '1. at 0:40 (bar 21): Do you find the pad hard to hear here?',
      '2. at 2:00 (bar 61): By the time the piece gets here, do you miss a change in the bass?',
    ])
    expect(linesOf(answer).slice(-3)).toEqual([
      'Heard in the place of another, and not asked about: limited at 0:41 (bar 21), in number 1.',
      'There was no room for low_thirds of "pad" at 2:20 (bar 71) and low_thirds of "bass" at 2:30 (bar 76).',
      'make_reel with {"of":"harbour-at-six@1","only":["limited","low_thirds"]} asks about what was left out.',
    ])
    // Which it does as it stands there.
    const [, offered = ''] = /^make_reel with (\{.*?\}) asks/m.exec(answer.text) ?? []
    expect(asksIn(await done(JSON.parse(offered) as JsonObject))).toEqual([
      '1. at 0:41 (bar 21): Do the hits sound pressed flat here?',
      '2. at 2:20 (bar 71): Do the low notes of the pad sound muddy here?',
      '3. at 2:30 (bar 76): Do the low notes of the bass sound muddy here?',
    ])
  })

  it('names what is too near to another for a place of its own', async () => {
    // It begins half a second before the end of the first place, which is too little to answer by.
    await harbour({ remarks: [LIMITED, ONE_BAR, { ...THIRDS, at: [from(42)] }] })
    const lines = linesOf(await done({ of: 'harbour-at-six' }))
    expect(lines.slice(-2)).toEqual([
      'Too near to another for a place of its own: low_thirds of "pad" at 0:42 (bar 22), beside number 1.',
      'make_reel with {"of":"harbour-at-six@1","only":["low_thirds"]} asks about what was left out.',
    ])
  })

  it('names what was left out by its section, where that and no part is meant', async () => {
    const again: Remark = { code: 'same_again', said, at: [from(140)] }
    await harbour({ problems: [HIDDEN], remarks: [again] })
    const lines = linesOf(await done({ of: 'harbour-at-six', seconds: 8 }))
    expect(lines).toContain('There was no room for same_again of A at 2:20 (bar 71).')
  })

  it('offers no call for what has no name of its own, and says that it is not all', async () => {
    // It is of the same part in the same section as what is asked about.
    const close = [{ ...HIDDEN, at: [from(40.4, 1)] }]
    await harbour({ problems: [HIDDEN], remarks: [{ ...LIMITED, at: [from(40.6, 0.1)] }], close })
    expect(linesOf(await done({ of: 'harbour-at-six' })).slice(-2)).toEqual([
      'Heard in the place of another, and not asked about: limited at 0:41 (bar 21), in number 1 and hidden_part of "pad" at 0:40 (bar 21), in number 1.',
      'make_reel with {"of":"harbour-at-six@1","only":["limited"]} asks about those that can be asked for alone.',
    ])
  })

  it('says which of its places only came near to a problem, for a person and for a program', async () => {
    const close = [{ code: 'silent_part' as const, said, parts: ['bass'], at: [from(20)] }]
    await harbour({ problems: [], remarks: [THIRDS], close })
    const answer = await done({ of: 'harbour-at-six' })
    expect(asksIn(answer)).toEqual([
      '1. at 2:20 (bar 71): Do the low notes of the pad sound muddy here?',
      '2. at 0:20 (bar 11): Do you find the bass too soft to hear here? (The report only came near to saying so: a yes means that it missed it.)',
    ])
    expect(answer.text).toContain(' A yes agrees with the report at 1. ')
    const { places } = await documentOf('reel-of-harbour-at-six@1')
    expect(places.map(({ code, near }) => [code, near])).toEqual([
      ['low_thirds', undefined],
      ['silent_part', true],
    ])
    expect(places[1].question).toBe('Do you find the bass too soft to hear here?')
    // Where it only came near to all that is asked about, a yes agrees with it nowhere.
    const near = await done({ of: 'harbour-at-six', only: ['silent_part'] })
    expect(asksIn(near)).toHaveLength(1)
    expect(near.text).not.toContain('agrees with the report')
  })

  it('asks about one part alone, where that is named after a code', async () => {
    const other = { ...HIDDEN, parts: ['bass', 'pad'], at: [from(20)] }
    await harbour({ problems: [HIDDEN, other], remarks: [] })
    const asks = async (only: string): Promise<string[]> => [
      ...new Set(
        asksIn(await done({ of: 'harbour-at-six', only: [only] })).map((line) => line.slice(3)),
      ),
    ]
    expect(await asks('hidden_part bass')).toEqual([
      'at 0:20 (bar 11): Do you find the bass hard to hear here?',
    ])
    expect(await asks('hidden_part pad')).toEqual([
      'at 0:40 (bar 21): Do you find the pad hard to hear here?',
      'at 1:40 (bar 51): Do you find the pad hard to hear here?',
    ])
    expect(await refusal({ of: 'harbour-at-six', only: ['hidden_part lead'] })).toBe(
      'The report of harbour-at-six@1 has no hidden_part lead. It has hidden_part pad and hidden_part bass.',
    )
  })

  it('asks about some codes alone', async () => {
    await harbour()
    const answer = await done({ of: 'harbour-at-six', only: ['low_thirds', 'dry'] })
    const [first, ...rest] = linesOf(answer)
    expect(first).toMatch(/, in 1 place\. One tick comes before it\.$/)
    expect(rest).toEqual([
      '1. at 2:20 (bar 71): Do the low notes of the pad sound muddy here?',
      `Give the person the file with the question, and ask for yes, no or cannot tell. A yes agrees with the report. ${sentByNumber('reel-of-harbour-at-six@1')}`,
      'True of all of it, so asked about at no place: dry. Ask about the whole of harbour-at-six@1 as well:',
      ...dryAsked(),
    ])
    // A list of none is no wish for none.
    expect(asksIn(await done({ of: 'harbour-at-six', only: [] }))).toHaveLength(5)
  })

  it('says where its file is, and is another one each time', async () => {
    await harbour()
    const { keep } = host.works
    host.works.keep = async (...its) => {
      const work = await keep(...its)
      return { ...work, files: { audio: [`/out/${work.name}.wav`], document: '/out/a.json' } }
    }
    expect(linesOf(await done({ of: 'harbour-at-six' }))[1]).toBe(
      'file: /out/reel-of-harbour-at-six@1.wav',
    )
    expect(linesOf(await done({ of: 'harbour-at-six' }))[1]).toBe(
      'file: /out/reel-of-harbour-at-six@2.wav',
    )
  })

  it('leaves a record, which says that it is no blind one', async () => {
    await harbour()
    const before = Date.now()
    await done({ of: 'harbour-at-six' })
    const [record] = await reelsMade(records())
    expect(record).toEqual({
      ...{ name: 'reel-of-harbour-at-six@1', of: 'harbour-at-six@1', blind: false },
      when: expect.any(String) as unknown,
    })
    expect(Date.parse(record.when)).toBeGreaterThanOrEqual(before)
    expect(await reelRecord(records(), await kept('reel-of-harbour-at-six@1'))).toEqual(record)
    // Where nothing is kept, a reel is made all the same.
    host = { ...host, records: undefined }
    await done({ of: 'harbour-at-six' })
  })

  it('has nothing said of how it ends, which is where it was cut', async () => {
    await harbour()
    await done({ of: 'harbour-at-six' })
    const { problems, remarks, close = [], whole } = (await kept('reel-of-harbour-at-six')).report
    // Any other sound of that length has an end that is looked at.
    expect(whole.seconds).toBeGreaterThan(12)
    const said = [...problems, ...remarks, ...close].map(({ code }) => code)
    expect(said).not.toContain('sudden_end')
    expect(said).not.toContain('cut_ending')
  })

  it('carries on what is to be said wherever its sound is heard', async () => {
    await harbour()
    const { report, ...work } = await kept('harbour-at-six')
    await host.works.keep({ ...work, report: { ...report, credits: ['A drummer'] } }, [SOUND])
    await done({ of: 'harbour-at-six@2' })
    expect((await kept('reel-of-harbour-at-six')).report.credits).toEqual(['A drummer'])
  })
})

// --- Of something else than a piece ------------------------------------------------------------------

describe('a reel of any other sound', () => {
  /** A sound that begins with silence for so long and stops while it is loud. */
  const stopping = (seconds: number, number: number, silence = 0, sides = 2): PlanarAudio => {
    const { channels, sampleRate } = noiseOf(seconds, number, sides)
    return { channels: channels.map((channel) => channel.fill(0, 0, silence * RATE)), sampleRate }
  }
  const DOOR = [stopping(14, 1), stopping(16, 5, 3)]
  const ENDS = 'It ends here. Does it stop too suddenly?'

  const door = async (): Promise<void> => {
    const { report } = await reportSound('Door', { audio: DOOR[0], round: false })
    const { document } = workOf('Door', 1, 'sound')
    await host.works.keep({ kind: 'sound', title: 'Door', document, report }, DOOR)
  }

  it('is one of something that was made, or of one variation of it', async () => {
    await door()
    const first = await done({ of: 'door' })
    expect(first.text).toMatch(/^reel-of-door@1 is made: .* out of door@1-1, in 1 place\. /)
    expect(asksIn(first)).toEqual([`1. at 14.0 s: ${ENDS}`])
    const second = await done({ of: 'door@1-2' })
    expect(second.text).toMatch(/^reel-of-door@2 is made: .* out of door@1-2, in 2 places\. /)
    expect(asksIn(second)).toEqual([
      ...[`1. at 16.0 s: ${ENDS}`],
      '2. at 0.0 s: It begins with 3 seconds of silence. Is that too long?',
    ])
    // A place at the end goes on to the end, and has no more before it than it has to have.
    const audio = await soundOf('reel-of-door@2')
    const { of, cutFrom, places } = await documentOf('reel-of-door@2')
    const digest = digestIn(await kept('door'))
    expect([of, cutFrom]).toEqual(['door@1-2', { kind: 'sound', digest }])
    expect(places[0].cut).toEqual({ seconds: 13, lasts: 3 })
    const [, place] = heardIn(audio)
    expect(audio.channels[0][place[1] - 1]).toBe(DOOR[1].channels[0].at(-1))
    // Its first frames are let in from nothing.
    expect(3 * RATE - (place[1] - place[0])).toBeLessThan(8)
  })

  it.each(['door@2', 'door@2-2'])(
    'carries on what is to be said wherever that is heard: %s',
    async (of) => {
      await door()
      const { report, ...work } = await kept('door')
      await host.works.keep({ ...work, report: { ...report, credits: ['A carpenter'] } }, DOOR)
      await done({ of })
      expect((await kept('reel-of-door')).report.credits).toEqual(['A carpenter'])
    },
  )

  it('carries on what is to be said wherever a sound of the library is heard', async () => {
    const library = libraryOf({ '/music': [filed('Doors/Heavy door.wav', DOOR[1])] })
    host = hostOf({ library: { ...library, credit: () => 'A carpenter, CC BY 4.0' } })
    const { data } = await done({ of: 'heavy door' })
    const { report } = await kept('reel-of-heavy-door')
    expect(report.credits).toEqual(['A carpenter, CC BY 4.0'])
    expect(data).toMatchObject({ report: { credits: report.credits } })
  })

  it('is asked about by what was said of it when it was made', async () => {
    await door()
    const { report, ...work } = await kept('door')
    // There is no such thing in it once it is measured again.
    const remarks = [{ ...LIMITED, at: [{ seconds: 5, lasts: 2 }] }]
    await host.works.keep({ ...work, report: { ...report, problems: [], remarks } }, DOOR)
    expect(asksIn(await done({ of: 'door@2' }))).toEqual([
      '1. at 5.0 s: Do the hits sound pressed flat here?',
    ])
  })

  it('is asked about its end when that is over, whatever its report calls what is wrong with it', async () => {
    await door()
    const { report, ...work } = await kept('door')
    const at = [{ seconds: 12, lasts: 2 }]
    const says: readonly Partial<Report>[] = [
      { problems: [], remarks: [{ code: 'sudden_end', said, at }] },
      { problems: [{ code: 'cut_ending', said, at }], remarks: [] },
    ]
    for (const each of says) {
      const { name } = await host.works.keep({ ...work, report: { ...report, ...each } }, DOOR)
      expect(asksIn(await done({ of: name }))).toEqual([`1. at 14.0 s: ${ENDS}`])
    }
  })

  it('is one of a sound of the library, and of a file by its place', async () => {
    const sound = filed('Doors/Heavy door.wav', DOOR[1])
    const own = stopping(80, 9, 3, 3)
    const { found } = filed('', { ...own, channels: own.channels.slice(0, 2) })
    host = hostOf({
      library: libraryOf({ '/music': [sound] }),
      hearFile: () => Promise.resolve(found),
      openFile: () => Promise.resolve(own),
    })
    const { text } = await done({ of: 'heavy door' })
    expect(text).toMatch(new RegExp(`^reel-of-heavy-door@1 is made: .* of ${sound.found.id}, `))
    const { id } = sound.found
    expect(await documentOf('reel-of-heavy-door')).toMatchObject({
      ...{ of: id, cutFrom: { kind: 'file', digest: id } },
    })

    const answer = await done({ of: '~/Takes/Long one.wav' })
    expect(linesOf(answer)).toContain('It has the first two of its 3 channels.')
    expect(asksIn(answer)[0]).toBe(`1. at 1:20: ${ENDS}`)
    const audio = await soundOf('reel-of-long-one')
    expect(audio.channels).toHaveLength(2)
    // By that it is known wherever it lies, and by its place whatever lies there.
    expect(await documentOf('reel-of-long-one')).toMatchObject({
      ...{ of: '~/Takes/Long one.wav', cutFrom: { kind: 'file', digest: found.id } },
    })
  })
})

describe('a reel of a file', () => {
  /** A host in which there is one file, whatever it is called. */
  const oneFile = (audio: PlanarAudio): void => {
    const { found } = filed('', { ...audio, channels: audio.channels.slice(0, 2) })
    host = hostOf({
      hearFile: () => Promise.resolve(found),
      openFile: () => Promise.resolve(audio),
    })
  }

  it('says where what it was cut from goes over full scale, which a reel cannot', async () => {
    const loud = noiseOf(20)
    for (const channel of loud.channels) channel.fill(0, 0, 3 * RATE)
    loud.channels[1][19 * RATE] = -1.4
    oneFile(loud)
    const answer = await done({ of: '~/Takes/Loud.wav' })
    expect(asksIn(answer).map((line) => line.slice(0, 15))).toEqual([
      '1. at 20.0 s: I',
      '2. at 0.0 s: It',
    ])
    expect(linesOf(answer)).toContain(
      'What it was cut from goes over full scale in number 1, and what is over is cut off here.',
    )
    loud.channels[1][19 * RATE] = -1
    expect((await done({ of: '~/Takes/Loud.wav' })).text).not.toContain('full scale')
  })

  it('is of the file, also where something that was made here has a name like its place', async () => {
    const audio = noiseOf(20)
    for (const channel of audio.channels) channel.fill(0, 0, 3 * RATE)
    oneFile(audio)
    await host.works.keep(workOf('Takes doors wav', 1, 'sound'), [noiseOf(1)])
    await done({ of: '~/Takes/Doors.wav' })
    expect((await documentOf('reel-of-doors')).cutFrom?.kind).toBe('file')
  })

  it('is none where that is short, and what they say of it is sent nowhere, since nothing is kept of a file', async () => {
    oneFile(noiseOf(4))
    expect(await refusal({ of: '~/Takes/Short.wav' })).toBe(
      '~/Takes/Short.wav is over in 4 s. Let the person hear the whole of it.',
    )
  })

  it('is none where nothing is heard in that, and what they say of it is sent nowhere either', async () => {
    const silence = [0, 1].map(() => new Float32Array(14 * RATE))
    oneFile({ channels: silence, sampleRate: RATE })
    expect(await refusal({ of: '~/Takes/Nothing.wav' })).toBe(
      'No place of ~/Takes/Nothing.wav is asked about: silent is true of all of it. Let the person hear the whole of it.',
    )
  })
})

// --- None ---------------------------------------------------------------------------------------------

describe('no reel is made', () => {
  it('where nothing is said, or nothing that is heard in one place', async () => {
    await harbour({ problems: [], remarks: [] })
    expect(await refusal({ of: 'harbour-at-six@1' })).toBe(
      'The report of harbour-at-six@1 has no problem and no remark, so there is nothing to ask about. Let the person hear the whole of it.',
    )
    await harbour({ problems: [], remarks: [DRY, { code: 'narrow', said }] })
    expect(await refusal({ of: 'harbour-at-six@2' })).toBe(
      [
        'No place of harbour-at-six@2 is asked about: dry and narrow are true of all of it. Let the person hear the whole of it, and ask about that:',
        'dry: Does all of it sound dry to you, as if there were no room around it?',
        'narrow: Does all of it sound narrow to you, as if it came from one spot?',
        sentByName('harbour-at-six@2'),
      ].join('\n'),
    )
    await harbour()
    expect((await refusal({ of: 'harbour-at-six@3', only: ['dry'] })).split('\n')).toEqual([
      'No place of harbour-at-six@3 is asked about: dry is true of all of it. Let the person hear the whole of it, and ask about that:',
      ...dryAsked('harbour-at-six@3'),
    ])
  })

  it('of what the report has no time for, and says what to ask about the whole instead', async () => {
    const lopsided = { code: 'lopsided', said } as const
    await harbour({ problems: [], remarks: [lopsided, { ...THIRDS, at: undefined }] })
    const { report } = await kept('harbour-at-six@1')
    const its = { ...report, whole: { ...report.whole, balance: [0, 0, 0, 0, 0, 9, 8] } }
    await host.works.keep({ kind: 'piece', title: 'Harbour at six', document, report: its }, [
      SOUND,
    ])
    expect(await refusal({ of: 'harbour-at-six@2' })).toBe(
      [
        'No place of harbour-at-six@2 is asked about: lopsided and low_thirds are true of all of it. Let the person hear the whole of it, and ask about that:',
        'lopsided: Does it sound too sharp, or is there too much hiss?',
        'low_thirds: Do the low notes of the pad sound muddy?',
        sentByName('harbour-at-six@2'),
      ].join('\n'),
    )
    // So it does beside places that it asks about.
    await host.works.keep(
      {
        ...{ kind: 'piece', title: 'Harbour at six', document },
        report: { ...its, problems: [HIDDEN] },
      },
      [SOUND],
    )
    expect(linesOf(await done({ of: 'harbour-at-six@3' })).slice(-4, -1)).toEqual([
      'True of all of it, so asked about at no place: lopsided and low_thirds. Ask about the whole of harbour-at-six@3 as well:',
      'lopsided: Does it sound too sharp, or is there too much hiss?',
      'low_thirds: Do the low notes of the pad sound muddy?',
    ])
  })

  it('about a code that its report does not have', async () => {
    await harbour({ remarks: [DRY], close: [{ code: 'far_part', said, at: [from(20)] }] })
    expect(await refusal({ of: 'harbour-at-six', only: ['muddy', 'dry', 'clipped'] })).toBe(
      'The report of harbour-at-six@1 has no muddy or clipped. It has hidden_part, crowded_low_end, dry and far_part.',
    )
    await harbour({ problems: [], remarks: [] })
    expect(await refusal({ of: 'harbour-at-six', only: ['muddy'] })).toMatch(/has no problem and/)
  })

  it('about a section that its report names, and has no time of', async () => {
    const hidden = { ...HIDDEN, sections: ['A', 'B'] }
    await harbour({ problems: [hidden, CROWDED], remarks: [] })
    expect(await refusal({ of: 'harbour-at-six', only: ['hidden_part pad B'] })).toBe(
      'The report of harbour-at-six@1 has no time of hidden_part pad B. It has hidden_part and crowded_low_end.',
    )
    expect(asksIn(await done({ of: 'harbour-at-six', only: ['hidden_part A'] }))).toHaveLength(2)
    expect(await refusal({ of: 'harbour-at-six', only: ['hidden_part C', 'dry'] })).toMatch(
      /^The report of harbour-at-six@1 has no hidden_part C or dry\./,
    )
  })

  it('of a sound that is over in ten seconds', async () => {
    for (const [seconds, title] of [
      [3.5, 'Click'],
      [10, 'Slam'],
    ] as const) {
      const { kind, document, report } = workOf(title, 1, 'sound')
      await host.works.keep({ kind, title, document, report }, [noiseOf(seconds)])
      const name = `${title.toLowerCase()}@1`
      expect(await refusal({ of: name })).toBe(
        `${name} is over in ${seconds} s. Let the person hear the whole of it, and send what they say to keep_verdict with {"of":"${name}","said":"…","wrong":["…"]}.`,
      )
    }
  })

  it('of a reel or a trial, and of what is not there', async () => {
    await harbour()
    await done({ of: 'harbour-at-six' })
    expect(await refusal({ of: 'reel-of-harbour-at-six' })).toBe(
      'reel-of-harbour-at-six@1 is a reel, which a person hears whole. make_reel cuts one out of a piece, a sound or a file.',
    )
    await host.works.keep(workOf('Trial of chords', 1, 'trial'), [noiseOf(20)])
    expect(await refusal({ of: 'trial-of-chords' })).toMatch(/^trial-of-chords@1 is a trial, /)
    expect(await refusal({ of: 'harbour-at-five' })).toBe(
      'There is nothing named "harbour-at-five". Nearest: harbour-at-six, reel-of-harbour-at-six.',
    )
  })
})

// --- A piece that was made here, with its own sound and report ----------------------------------------

/** Eight bars of a hum, with a louder one a half step over it in two of them, from this one on. */
function covered(first: number, more: JsonObject): JsonObject {
  const bars = (at: (bar: number) => string): string =>
    Array.from({ length: 8 }, (_, n) => at(n + 1)).join(' | ')
  const isOver = (bar: number): boolean => bar === first || bar === first + 1
  return {
    bars: 8,
    play: {
      pad: bars((bar) => (isOver(bar) ? 'C4:4' : bar % 2 ? 'E4:4' : 'G4:4')),
      cover: bars((bar) => (isOver(bar) ? 'C#4:4' : 'r:4')),
      ...more,
    },
  }
}

const LEAD = 'C4 D4 E4 F4 | G4 A4 B4 C5 | r:4 | r:4 | G4:2 E4:2 | F4:2 D4:2 | E4:4 | D4:4'
const BASS = 'C2:4 | C2:4 | F2:4 | C2:4 | C2:4 | F2:4 | C2:4 | C2:4'
/** A minute in which a pad is covered now and then, and most of the rest is as it should be. */
const DOUBTED: JsonObject = {
  ...{ title: 'In doubt', tempo: 120, key: 'C major' },
  parts: {
    pad: { sound: 'organ', role: 'pad', level: -4 },
    cover: { sound: 'organ', role: 'chords', level: 12 },
    lead: { sound: 'felt-piano' },
    bass: { sound: 'sub-bass' },
  },
  sections: { A: covered(3, { lead: LEAD }), B: covered(5, { bass: BASS }) },
  form: 'A B A B',
}

const held = new HeldRenders()
let doubted: { readonly work: Work; readonly audio: PlanarAudio }

beforeAll(async () => {
  host = hostOf({ held })
  await callTool(makeMusic, { piece: DOUBTED }, host)
  const { kind, title, document, report } = await kept('in-doubt@1')
  doubted = { work: { kind, title, document, report }, audio: await soundOf('in-doubt@1') }
})

/** Keeps that piece in a host of its own. */
async function inDoubt(over: Partial<ToolHost> = {}, its: Partial<Work> = {}): Promise<void> {
  host = hostOf({ held, ...over })
  await host.works.keep({ ...doubted.work, ...its }, [doubted.audio])
}

describe('a reel of a piece that make_music made', () => {
  it('asks about the bars in which that is heard', async () => {
    await inDoubt()
    const answer = await done({ of: 'in-doubt', only: ['hidden_part'] })
    expect(asksIn(answer).map((line) => line.replace(/^.*?: /, ''))).toEqual(
      Array(3).fill('Do you find the pad hard to hear here?'),
    )
    const { places } = await documentOf('reel-of-in-doubt')
    // The third and the fourth bar of A, and the fifth and the sixth of B, both times each is played.
    const covers = [3, 13, 19, 29].map((bar) => 2 * (bar - 1))
    const isIn = ({ at }: (typeof places)[number], second: number): boolean =>
      at !== undefined && at.seconds < second + 2 && at.seconds + (at.lasts ?? 0) > second + 2
    const counts = covers.map((second) => places.filter((place) => isIn(place, second)).length)
    // A report keeps three times of each thing it says.
    expect(counts.sort()).toEqual([0, 1, 1, 1])
  })

  it('has its bars where somebody plays them, and not where they are written', async () => {
    host = hostOf({ held })
    // Further than a player would go, so that the bars lie well apart from the written ones.
    const performed = { ...DOUBTED, title: 'Performed', performing: { bend: 2, close: 2 } }
    await callTool(makeMusic, { piece: performed }, host)
    await done({ of: 'performed', only: ['hidden_part'] })
    const { places } = await documentOf('reel-of-performed')
    const { piece } = await checkPiece((await kept('performed@1')).document, { finder: bankFinder })
    if (!piece) throw new Error('it has something wrong')
    const written = new Timeline(piece.form, piece.loop)
    const [byHand, byThePage] = [timelineOf(piece), written].map((timeline) =>
      places.map(({ at }) =>
        Math.abs(timeline.secondsAt(4 * ((at?.bar ?? 0) - 1)) - (at?.seconds ?? 0)),
      ),
    )
    // Each begins with the bar it is said to begin in.
    expect(places.map(({ at }) => at?.beat ?? 1)).toEqual([1, 1, 1])
    expect(Math.max(...byHand)).toBeLessThan(0.15)
    expect(Math.max(...byThePage)).toBeGreaterThan(0.5)
  })

  /** What was said of it, as a report from before times were kept has it. */
  const fromBefore = (): Report => {
    const timeless = <Its extends Problem | Remark>(its: Its): Its => ({ ...its, at: undefined })
    const { report } = doubted.work
    return {
      ...{ ...report, close: undefined },
      ...{ problems: report.problems.map(timeless), remarks: report.remarks.map(timeless) },
    }
  }

  it('is measured again where its report is from before times were kept, and that stays as it was', async () => {
    const old = fromBefore()
    await inDoubt({}, { report: old })
    const answer = await done({ of: 'in-doubt' })
    expect(linesOf(answer)[1]).toBe(
      'in-doubt@1 was measured again for it, because its report is from before times were kept.',
    )
    const again = await kept('in-doubt@1')
    expect(again.report).toEqual(old)

    await inDoubt()
    const now = await done({ of: 'in-doubt' })
    expect(asksIn(now)).toEqual(asksIn(answer))
    expect(now.text).not.toContain('measured again')
    // Any other sound is measured as it lies there, and so is a piece with a sound that is not there any more.
    const { document } = doubted.work
    const parts = { ...(document.parts as JsonObject), pad: { sound: 'lib:abcdefghijkl' } }
    const { kind, document: its, report: before } = workOf('Door', 1, 'sound')
    for (const work of [
      { kind, title: 'Door', document: its, report: before },
      { kind: 'piece' as const, title: 'Gone', document: { ...document, parts }, report: old },
    ]) {
      const { name } = await host.works.keep(work, [noiseOf(14)])
      const lies = await done({ of: name })
      expect(linesOf(lies)[1]).toContain(`${name} was measured again for it, `)
      expect(asksIn(lies)).toHaveLength(1)
    }
  })

  it('is read beside the recordings that it goes by, also where its file is measured as it lies there', async () => {
    const { document } = doubted.work
    const parts = { ...(document.parts as JsonObject), pad: { sound: 'lib:abcdefghijkl' } }
    const its = { ...{ kind: 'piece' as const, title: 'Gone' }, document: { ...document, parts } }
    const audio = noiseOf(14)
    const { name } = await host.works.keep({ ...its, report: fromBefore() }, [audio])
    const asked = 'dark: Does all of it sound dark to you, as if from behind a curtain?'
    expect(linesOf(await done({ of: name }))).not.toContain(asked)

    // Something that has far more highs than noise.
    const { whole } = (await reportSound('Gone', { audio })).report
    const balance = whole.balance.map((level, band) => (level ?? 0) + (band < 5 ? 0 : 25))
    const title = 'field notes'
    const tracks = [{ ...trackOf(whole), balance }]
    await records().keep('profiles', title, profileRecord({ title, tracks }))
    await keepBeside({ ...its, name }, title, host)
    expect(linesOf(await done({ of: name }))).toContain(asked)
  })

  it('is asked about by its file alone where it would come out as something else now, or not at all', async () => {
    await inDoubt()
    const { document } = doubted.work
    const parts = { ...(document.parts as JsonObject), pad: { sound: 'lib:abcdefghijkl' } }
    for (const [title, its, why] of [
      [
        'Changed',
        document,
        'it is made once more for that, and does not come out as it was, so something that it plays has changed since\\.',
      ],
      [
        'Gone',
        { ...document, parts },
        'it cannot be made again, because .*lib:abcdefghijkl.*[^.]\\.',
      ],
    ] as const) {
      const report = { ...fromBefore(), credits: ['A drummer', 'A carpenter'] }
      const keep = async (called: string, audio: PlanarAudio): Promise<string> => {
        const work = { ...{ kind: 'piece' as const, title: called }, document: its, report }
        return (await host.works.keep(work, [audio])).name
      }
      const told = (name: string): RegExp =>
        new RegExp(
          `^${name} was measured again for it, because its report is from before times were kept\\. That is of the file alone and of none of its parts: ${why}$`,
        )
      // What lies there is noise, in which no pad is covered, and it stops with no end to it.
      const sound = noiseOf(14)
      const name = await keep(title, sound)
      const answer = await done({ of: name })
      expect(linesOf(answer)[1]).toMatch(told(name))
      expect(asksIn(answer).map((line) => line.replace(/^.*?: /, ''))).toEqual([
        'It ends here. Does it stop too suddenly?',
      ])
      // Whose sounds are in it is known all the same.
      expect((await kept(`reel-of-${name.replace(/@1$/, '')}`)).report.credits).toEqual(
        report.credits,
      )
      // And so is why something is missing that was said before.
      const [missing, again] = (await refusal({ of: name, only: ['hidden_part'] })).split('\n')
      expect(missing).toMatch(/ has no hidden_part\. It has .*cut_ending/)
      expect(again).toMatch(told(name))
      // It is told as well where there is nothing to ask about, since it dies away: by ten dB in each of its last seconds.
      const channels = sound.channels.map((channel) =>
        channel.map((sample, n) => {
          const left = (channel.length - n) / RATE
          return sample * 10 ** (Math.min(0, left - 6) / 2)
        }),
      )
      const ends = await keep(`${title} with an end`, { ...sound, channels })
      const [nothing, ...lines] = (await refusal({ of: ends })).split('\n')
      expect(nothing).toMatch(/^(No place|The report) of .*Let the person hear the whole of it/)
      expect(lines.at(-1)).toMatch(told(ends))
    }
  })

  it('is read beside the recordings that the piece goes by, also where that is of its file alone', async () => {
    const { document } = doubted.work
    const parts = { ...(document.parts as JsonObject), pad: { sound: 'lib:abcdefghijkl' } }
    const work = { ...{ kind: 'piece' as const, title: 'Gone' }, document: { ...document, parts } }
    const audio = noiseOf(14)
    const { name } = await host.works.keep({ ...work, report: fromBefore() }, [audio])
    const itHas = async (): Promise<string> =>
      (await refusal({ of: name, only: ['hidden_part'] })).split('\n')[0]
    expect(await itHas()).not.toContain('narrow')
    // They are like that noise, with twenty dB more at the sides.
    const its = trackOf((await reportSound('Noise', { audio })).report.whole)
    const title = 'Wide rooms'
    const tracks = [{ ...its, width: (its.width ?? 0) + 20 }]
    await records().keep('profiles', title, profileRecord({ title, tracks }))
    await keepBeside(await kept(name), title, host)
    expect(await itHas()).toContain('narrow')
  })
})

describe('the bars of a piece that goes round', () => {
  it('are those that are heard, also after a pickup', async () => {
    host = hostOf({ held })
    // Three quarters of a second come in before the first bar, and are heard at the end of the round.
    const tune = [
      [-1.5, 1.5, 'G4'],
      [0, 4, 'C5'],
      [4, 4, 'E5'],
    ]
    const A = { ...covered(3, { lead: { notes: tune } }), pickup: 1.5 }
    const sections = { A, B: covered(5, { bass: BASS }) }
    const piece = { ...DOUBTED, title: 'Round', loop: true, sections, form: 'A B' }
    await callTool(makeMusic, { piece }, host)
    // What lies over the pad rubs with it and with the bass, and an E over the F of that does as well.
    const { problems } = (await kept('round@1')).report
    expect(problems.map(({ code }) => code)).toEqual(['hidden_part', 'clash', 'clash'])
    await done({ of: 'round', only: ['hidden_part'], blind: false })
    const { places } = await documentOf('reel-of-round')
    expect(places.map(({ at }) => at?.bar).sort()).toEqual([13, 3])
    for (const { at, cut } of places) {
      // A bar begins with each two seconds, and a place just before a beat.
      expect((at?.seconds ?? 0) % 2).toBeLessThan(0.11)
      expect((cut?.seconds ?? 0) % 0.5).toBeCloseTo(0.4, 6)
    }
  })
})

describe('a piece by the place of its file', () => {
  const FILE = '~/Music/in-doubt/in-doubt@1.wav'
  /** As it lies on a disk. */
  const asFile = (audio: PlanarAudio): PlanarAudio => decodeWav(encodeWav(audio, { bitDepth: 16 }))

  it('is asked about as by its name, and has blind ones', async () => {
    const audio = asFile(doubted.audio)
    const { found } = filed('', audio)
    await inDoubt({
      hearFile: () => Promise.resolve(found),
      openFile: () => Promise.resolve(audio),
    })
    const byName = await done({ of: 'in-doubt', blind: false })
    const byFile = await done({ of: FILE, blind: false })
    const again = byFile.text.replaceAll('reel-of-in-doubt@2', 'reel-of-in-doubt@1')
    expect(again).toBe(byName.text)
    expect((await done({ of: FILE, blind: true })).text).toMatch(
      /^reel-of-in-doubt@3 is made: .* cut out of in-doubt@1, in 5 places\./,
    )
  })

  it('is a file like any other once something else lies there', async () => {
    const audio = noiseOf(20)
    for (const channel of audio.channels) channel.fill(0, 0, 3 * RATE)
    const { found } = filed('', audio)
    await inDoubt({
      hearFile: () => Promise.resolve(found),
      openFile: () => Promise.resolve(audio),
    })
    const answer = await done({ of: FILE })
    expect(answer.text).toContain(` cut out of ${FILE}, in 2 places. `)
    expect(asksIn(answer)).toEqual([
      '1. at 20.0 s: It ends here. Does it stop too suddenly?',
      '2. at 0.0 s: It begins with 3 seconds of silence. Is that too long?',
    ])
  })

  it('is a file like any other where what was made has no sound any more: it was moved there', async () => {
    const audio = asFile(doubted.audio)
    const { found } = filed('', audio)
    await inDoubt({
      hearFile: () => Promise.resolve(found),
      openFile: () => Promise.resolve(audio),
    })
    const gone = new Error('in-doubt@1.wav is not there any more')
    vi.spyOn(host.works, 'audio').mockRejectedValue(gone)
    expect((await call({ of: 'in-doubt' })).text).toContain(gone.message)
    const answer = await done({ of: FILE })
    expect(answer.text).toContain(` cut out of ${FILE}, in `)
  })
})

// --- While it is made ---------------------------------------------------------------------------------

describe('while a reel is made', () => {
  it('says how far it is, and the same call again waits for the same one', async () => {
    await inDoubt({ making: new Making(50) })
    const answers: ToolAnswer[] = []
    const args = { of: 'in-doubt', blind: true }
    while (answers.length < 1000 && !answers.at(-1)?.text.includes('is made:')) {
      answers.push(await call(args))
    }
    const [first] = answers
    expect(answers.length).toBeGreaterThan(2)
    expect(first.failed).toBeUndefined()
    expect(first.text).toMatch(
      /^The reel of in-doubt@1 is being made: \d+% is done\. Send the same call again: that waits for it, and answers with it\.$/,
    )
    expect(first.data).toEqual({
      making: 'reel-of-in-doubt',
      done: expect.any(Number) as unknown,
    })
    expect(await all()).toEqual([['in-doubt 1', 'reel-of-in-doubt 1'], ['reel-of-in-doubt@1']])
  })

  it('is another one for a call that asks for something else', async () => {
    await harbour()
    await harbour()
    const answers = await Promise.all([
      done({ of: 'harbour-at-six' }),
      done({ of: 'harbour-at-six@2', seconds: 25 }),
      done({ of: 'harbour-at-six@2', only: ['low_thirds'] }),
      done({ of: 'harbour-at-six@1' }),
    ])
    const [one, same, ...others] = answers.map(({ text }) => text.split(' ')[0])
    expect(same).toBe(one)
    expect(new Set([one, ...others]).size).toBe(3)
    expect(answers.map(({ data }) => data?.of)).toEqual(
      [2, 2, 2, 1].map((version) => `harbour-at-six@${version}`),
    )
  })

  /** Workers that end a call as soon as so many jobs of a kind were begun. */
  const endingAt = (ending: AbortController, job: string, count: number): Workers => {
    let left = count
    return {
      width: 1,
      run: (name, input, run) => {
        if (name === job && (left -= 1) === 0) ending.abort(new Error('enough'))
        return inline.run(name, input, run)
      },
    }
  }

  /** Waits until all is over that was begun: what a call was ended for can go on for a while. */
  const listening = (making: Making): (() => Promise<unknown>) => {
    const begun: Promise<unknown>[] = []
    const order = making.order.bind(making)
    vi.spyOn(making, 'order').mockImplementation((its, run) => {
      const make: typeof its.make = (how) => {
        const work = its.make(how)
        begun.push(work)
        return work
      }
      return order({ ...its, make }, run)
    })
    return () => Promise.allSettled(begun)
  }

  // What is measured last is the reel, and then it is kept.
  it.each([
    ['a plain one', { of: 'in-doubt', blind: false }, 1],
    ['a blind one', { of: 'in-doubt', blind: true }, 1],
    ['a blind one at the last moment', { of: 'in-doubt', blind: true }, 2],
  ])('leaves nothing behind when the call is ended: %s', async (_, args, count) => {
    const ending = new AbortController()
    await inDoubt({ workers: endingAt(ending, 'measure', count) })
    const isOver = listening(host.making)
    await expect(call(args, { signal: ending.signal })).rejects.toThrow('enough')
    expect(await isOver()).toMatchObject([{ status: 'rejected' }])
    expect(await all()).toEqual([['in-doubt 1'], []])
    // And nothing is still being made, which the next call would wait for, or has the name of the next.
    expect((await done(args)).text).toMatch(/^reel-of-in-doubt@1 is made: /)
  })
})

// --- A blind one --------------------------------------------------------------------------------------

const BLIND = { of: 'in-doubt', blind: true }
/** What the records have of a reel. */
const recordOf = async (name: string): Promise<ReelRecord | undefined> =>
  reelRecord(records(), await kept(name))

describe('a blind reel', () => {
  /** A host with a plain reel and three blind ones, the answers that came with those, and all that was told on the way. */
  let shared: ToolHost
  const answers: ToolAnswer[] = []
  const told: { readonly part: number; readonly words: string }[] = []
  const names = [2, 3, 4].map((number) => `reel-of-in-doubt@${number}`)

  beforeAll(async () => {
    drawAlike()
    await inDoubt()
    expect(asksIn(await done({ of: 'in-doubt', blind: false }))).toHaveLength(5)
    const onProgress = (part: number, words: string): void => void told.push({ part, words })
    for (const [index] of names.entries()) {
      answers.push(await done(BLIND, index === 0 ? { onProgress } : {}))
    }
    shared = host
  })

  beforeEach(() => {
    host = shared
  })

  it('says what the person has to be told, and tells no place from another', async () => {
    const seconds = secondsOf(await soundOf(names[0]))
    // As long as a plain one, within a place.
    expect(seconds).toBeGreaterThan(20)
    expect(seconds).toBeLessThan(25)
    for (const [index, name] of names.entries()) {
      const { text, data = {} } = answers[index]
      expect(text.split('\n')).toEqual([
        `${name} is made: ${seconds.toFixed(1)} s cut out of in-doubt@1, in 5 places. As many ticks come before each as its number.`,
        'It is a blind one, as was asked. One place of it was spoilt on purpose, one is where nothing was found, and the report speaks of the others. Tell the person that before they listen.',
        'Ask them the same of each, 1 to 5: Does anything sound wrong to you here?',
        `They can answer with yes, no or cannot tell, and one place at a time. ${sentByNumber(name)} It tells what each place was, and when it is in the piece, once all of them have an answer.`,
      ])
      const { report, ...given } = data
      const document = {
        ...{ title: 'Reel of In doubt', of: 'in-doubt@1', blind: true },
        // What it was cut from is told in any case, and says nothing of a place.
        cutFrom: { kind: 'piece', digest: digestIn(await kept('in-doubt@1')) },
        digest: data.digest,
        places: [1, 2, 3, 4, 5].map((number) => ({ number, question: BLIND_QUESTION })),
      }
      expect(document.digest).toMatch(/^[a-z2-7]{12}$/)
      // Another one can have its name once it was thrown away, and no other has this.
      expect(answers.filter((each) => each.data?.digest === data.digest)).toHaveLength(1)
      expect(given).toEqual({ name, ...document })
      const work = await kept(name)
      expect(work.document).toEqual(document)
      // What is measured of it is told of all of it alone: what is wrong in it would name its seconds.
      expect(report).toEqual({
        ...{ format: REPORT_FORMAT, title: 'Reel of In doubt', problems: [], remarks: [] },
        whole: expect.objectContaining({ channels: 2 }) as unknown,
      })
      expect(work.report).toEqual(report)
    }
  })

  it('is another one each time, and what each place was is in the records alone', async () => {
    const kinds = await Promise.all(names.map(recordOf))
    const everywhere = doubted.work.report.remarks.flatMap(({ at, said }) => (at ? [] : [said]))
    expect(everywhere.length).toBeGreaterThan(2)
    for (const record of kinds) {
      expect(record).toMatchObject({ of: 'in-doubt@1', blind: true, everywhere })
      const { truth = [] } = record ?? {}
      expect(truth.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5])
      expect(truth.map(({ what }) => what).sort()).toEqual([
        ...['clean', 'found', 'found', 'found', 'spoilt'],
      ])
      expect(new Set(truth.map(({ at, cut = at }) => cut.lasts)).size).toBe(1)
    }
    const all = kinds.map((record) =>
      record?.truth?.map(({ what, said, at }) => `${what} ${said} ${at.seconds}`).join(),
    )
    expect(new Set(all).size).toBe(3)
  })

  it('is another one where several are made at the same time, each under its own name', async () => {
    await inDoubt()
    const made = await Promise.all([
      done(BLIND),
      done({ ...BLIND, seconds: 26 }),
      done({ ...BLIND, only: ['hidden_part'] }),
    ])
    const names = made.map(({ text }) => text.split(' ')[0])
    expect([...names].sort()).toEqual([1, 2, 3].map((number) => `reel-of-in-doubt@${number}`))
    const its = await Promise.all(names.map(recordOf))
    expect(its.map((record) => record?.name)).toEqual(names)
    // And there is no other record than those three.
    expect(await reelsMade(records())).toHaveLength(3)
    const spoilt = its.map((record) => record?.truth?.find(({ what }) => what === 'spoilt'))
    expect(new Set(spoilt.map((each) => `${each?.said} at ${each?.at.seconds}`)).size).toBe(3)
  })

  it('is found by the name it got, where another one took the name it was to have', async () => {
    await inDoubt()
    const { keep, ...rest } = records()
    let written = 0
    host = {
      ...host,
      records: {
        ...rest,
        keep: async (...its) => {
          await keep(...its)
          written += 1
          // What was spoilt is written down, and there is no file of it yet.
          if (written === 1) {
            await host.works.keep(workOf('Reel of In doubt', 1, 'reel'), [noiseOf(1)])
          }
        },
      },
    }
    expect((await done(BLIND)).text).toMatch(/^reel-of-in-doubt@2 is made: /)
    expect((await recordOf('reel-of-in-doubt@2'))?.truth).toHaveLength(5)
    expect((await reelsMade(records())).map(({ name }) => name)).toEqual(['reel-of-in-doubt@2'])
  })

  it('is another one once the last was thrown away, and is told apart from that', async () => {
    await inDoubt()
    await done(BLIND)
    const thrown = await recordOf('reel-of-in-doubt@1')
    // Its folder is gone, and what was written down is not.
    const kept = records()
    await inDoubt({ records: kept })
    await done(BLIND)
    const again = await recordOf('reel-of-in-doubt@1')
    expect(again?.truth).toHaveLength(5)
    expect(again?.truth).not.toEqual(thrown?.truth)
    expect(await reelsMade(kept)).toHaveLength(2)
  })

  /** Makes blind ones of some pieces one after another, each with what is drawn for it, and says what was spoilt in each. */
  async function spoiltIn(
    ...made: readonly (readonly [of: string, draw: number])[]
  ): Promise<string[]> {
    const spoilt: string[] = []
    for (const [of, draw] of made) {
      vi.spyOn(Math, 'random').mockReturnValue(draw)
      const { text } = await done({ ...BLIND, of })
      const { truth = [] } = (await recordOf(text.split(' ')[0])) ?? {}
      const { said = '', at } = truth.find(({ what }) => what === 'spoilt') ?? {}
      spoilt.push(`${said} at ${at?.seconds}`)
    }
    return spoilt
  }

  it('is not the one before once more, however it is drawn', async () => {
    await inDoubt()
    // Both are drawn alike.
    const [first, second] = await spoiltIn(['in-doubt', 0.25], ['in-doubt', 0.25])
    expect(second).not.toBe(first)
  })

  it('is not the one before of its own piece, also where one of another was made since', async () => {
    await inDoubt()
    await host.works.keep({ ...doubted.work, title: 'No doubt' }, [doubted.audio])
    const [mine, its] = [['in-doubt', 0.25] as const, ['no-doubt', 0.75] as const]
    const [first, other, second] = await spoiltIn(mine, its, mine)
    expect(other).not.toBe(first)
    expect(second).not.toBe(first)
  })

  it('is another one for the same piece under another name', async () => {
    await inDoubt()
    await host.works.keep({ ...doubted.work, title: 'No doubt' }, [doubted.audio])
    await done(BLIND)
    await done({ ...BLIND, of: 'no-doubt' })
    const [mine, its] = await Promise.all(['reel-of-in-doubt', 'reel-of-no-doubt'].map(recordOf))
    expect(its?.truth).toHaveLength(5)
    expect(its?.truth).not.toEqual(mine?.truth)
  })

  it('is told apart from one of another piece that has its name', async () => {
    // What is made goes to a folder of its own each time, and what is kept beside it to one place.
    const name = 'reel-of-in-doubt@1'
    await inDoubt()
    const first = host
    await done(BLIND)
    const mine = await recordOf(name)
    expect(mine?.truth).toHaveLength(5)

    host = hostOf({ held, records: first.records })
    await callTool(makeMusic, { piece: { ...DOUBTED, form: 'B A' } }, host)
    await done(BLIND)
    const its = await recordOf(name)
    expect(its?.truth).toHaveLength(5)
    expect(its?.truth).not.toEqual(mine?.truth)

    host = first
    expect(await recordOf(name)).toEqual(mine)
  })

  it('is told apart from one that was asked for otherwise', async () => {
    await inDoubt()
    const digests = [answers[0].data?.digest]
    for (const wish of [
      { ...BLIND, seconds: 16 },
      { ...BLIND, only: ['dry'] },
    ]) {
      digests.push((await done(wish)).data?.digest)
    }
    expect(new Set(digests).size).toBe(3)
  })

  it('has nothing in all that is told of it that points at a place', async () => {
    const [name] = names
    // It comes on, and says no more than that it does.
    const parts = told.map(({ part }) => part)
    expect(parts).toEqual([...parts].sort((a, b) => a - b))
    expect(parts.at(-1)).toBeGreaterThan(0.5)
    expect(told.map((each) => each.words)).toEqual([
      ...['reading', 'measuring', 'cutting', 'making it', 'measuring'],
    ])
    const described = await callTool(describeSoundsTool, { sounds: [name] }, host)
    const listed = (await host.works.all()).filter(({ kind }) => kind === 'reel')
    const words = [
      ...told.map((each) => each.words),
      ...[answers[0].text, described.text],
      JSON.stringify([listed, answers[0].data, described.data]),
    ].join('\n')
    const { truth = [] } = (await recordOf(name)) ?? {}
    expect(truth).toHaveLength(5)
    const forbidden = [
      ...[...Object.keys(PROBLEMS), ...Object.keys(REMARKS), ...FAULTS.map((fault) => fault.name)],
      ...['pad', 'cover', 'lead', 'bass'].map((part) => `"${part}"`),
      ...truth.map(({ said: its = '' }) => its),
    ].filter((word) => word.length > 1)
    expect(forbidden.length).toBeGreaterThan(35)
    for (const word of forbidden) expect(words).not.toContain(word)
    const figures = (words.match(/\d+(\.\d+)?/g) ?? []).map(Number)
    const begins = truth
      .flatMap(({ at, cut = at }) => [at.seconds, cut.seconds])
      // The numbers of its places are told, and are no times.
      .filter((seconds) => seconds > truth.length)
    expect(begins.length).toBeGreaterThan(5)
    for (const seconds of begins) expect(figures).not.toContain(seconds)
    expect(words).not.toMatch(/\d:\d\d|\bbar\b|"at"|"section"|"code"/)
  })

  it.each<[string, JsonObject]>([
    ['its name', { of: 'reel-of-in-doubt@4' }],
    ['its only variation', { of: 'reel-of-in-doubt@4-1' }],
    ['the newest', { of: 'reel-of-in-doubt' }],
    ['its title', { of: 'Reel of In doubt' }],
    ['a stretch of it', { of: 'reel-of-in-doubt@4', from: 2, to: 6 }],
    ['the piece beside it', { of: 'in-doubt@1', against: 'reel-of-in-doubt@4' }],
    ['its file', { of: '/out/reel-of-in-doubt/reel-of-in-doubt@4.wav' }],
    ['its file as another system writes it', { of: 'C:\\out\\reel-of-in-doubt@4.WAV' }],
  ])('is not measured by %s', async (_, args) => {
    const audio = await soundOf('reel-of-in-doubt@4')
    const { found } = filed('', audio)
    host = {
      ...shared,
      ...{ hearFile: () => Promise.resolve(found), openFile: () => Promise.resolve(audio) },
    }
    const { text, failed, data } = await callTool(measureAudio, args, host)
    expect(failed, text).toBe(true)
    expect(data).toBeUndefined()
    expect(text).toBe(
      'reel-of-in-doubt@4 is a blind reel, and is not measured: what is wrong in it is for the person to find. Once every place of it has an answer, keep_verdict {"of":"reel-of-in-doubt@4"} tells what each was.',
    )
    // A plain one is, and so is any other file.
    for (const of of ['reel-of-in-doubt@1', '/out/reel-of-in-doubt@1.wav', '/out/other.wav']) {
      expect((await callTool(measureAudio, { of }, host)).failed).toBeUndefined()
    }
  })

  it.each([
    ['its name', 'reel-of-in-doubt@4'],
    ['its title', 'Reel of In doubt'],
    ['its file', '/out/reel-of-in-doubt/reel-of-in-doubt@4.wav'],
  ])('is cut into no other one, which would ask about its seconds, by %s', async (_, of) => {
    const audio = await soundOf('reel-of-in-doubt@4')
    const { found } = filed('', audio)
    host = {
      ...shared,
      ...{ hearFile: () => Promise.resolve(found), openFile: () => Promise.resolve(audio) },
    }
    expect(await refusal({ of })).toBe(
      'reel-of-in-doubt@4 is a reel, which a person hears whole. make_reel cuts one out of a piece, a sound or a file.',
    )
  })

  it('is described by what it asks alone, where a plain one is told of whole', async () => {
    const tell = async (name: string): Promise<string[]> =>
      (await callTool(describeSoundsTool, { sounds: [name] }, host)).text.split('\n')
    const { document, report } = await kept('reel-of-in-doubt@4')
    expect(await tell('reel-of-in-doubt@4')).toEqual([
      `reel-of-in-doubt@4 "Reel of In doubt": a reel that was made here, ${report.whole.seconds.toFixed(1)} s`,
      '- there are versions 1 to 4 of it',
      `- its document: ${JSON.stringify(document)}`,
    ])
    expect(await tell('reel-of-in-doubt@1')).toContain(
      '- what was measured of it: measure_audio with {"of":"reel-of-in-doubt@1"}',
    )
  })
})

describe('a blind reel of something that they turned down', () => {
  it('says so before all else, and nothing of a place', async () => {
    await inDoubt()
    await says({ reject: ['felt-piano'], said: 'no piano' })
    const { text } = await done(BLIND)
    expect(text.split('\n').slice(0, 5)).toEqual([
      'They asked never to hear this again, and it is played all the same:',
      '- parts.lead.sound: felt-piano was rejected ("no piano")',
      expect.stringMatching(/^Take another in its place\. /),
      '',
      expect.stringMatching(/^reel-of-in-doubt@1 is made: .* in 5 places\./),
    ])
  })
})

describe('whether a reel is a blind one', () => {
  /** Makes records of reels, each a minute after the one before, by names that say nothing of that. */
  const made = async (...blind: readonly boolean[]): Promise<void> => {
    for (const { name } of await records().all('reels')) await records().drop('reels', name)
    for (const [index, each] of blind.entries()) {
      const name = `reel-of-${'zyxwv'[index]}@1`
      const when = new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString()
      await keepReel(records(), { name, document: {} }, { name, of: 'x@1', blind: each, when })
    }
  }
  const isBlind = async (args: JsonObject): Promise<boolean> => {
    const { text } = await done(args)
    const { blind = false } = await documentOf(text.split(' ')[0])
    expect(text.includes('It is a blind one, as every fourth is. ')).toBe(blind)
    return blind
  }
  const door = (): Promise<KeptWork> =>
    host.works.keep({ ...workOf('Door', 1, 'sound'), title: 'Door' }, [noiseOf(14)])
  /** The piece with a sound that is not there any more. */
  const gone = (): Promise<KeptWork> => {
    const { document, ...work } = doubted.work
    const parts = { ...(document.parts as JsonObject), pad: { sound: 'lib:abcdefghijkl' } }
    return host.works.keep({ ...work, title: 'Gone', document: { ...document, parts } }, [
      doubted.audio,
    ])
  }

  it('is said by the call, and else every fourth is', async () => {
    await inDoubt()
    const args = { of: 'in-doubt' }
    await made(false, false)
    expect(await isBlind(args)).toBe(false)
    expect(await isBlind(args)).toBe(true)
    expect(await isBlind(args)).toBe(false)
    // By when they were made, and not by their names.
    await made(true, false, false)
    expect(await isBlind(args)).toBe(false)
    expect(await isBlind(args)).toBe(true)
    await made(false, false, false, false)
    expect(await isBlind({ ...args, blind: false })).toBe(false)
    // In twelve seconds there is no room for something to ask about beside its own two places.
    expect(await isBlind({ ...args, seconds: 12 })).toBe(false)
    expect(await isBlind({ ...args, seconds: 16 })).toBe(true)
  })

  it('is no by itself where there can be none, and a plain one is made then', async () => {
    await inDoubt()
    await made(false, false, false)
    await door()
    expect(await isBlind({ of: 'door' })).toBe(false)
    await gone()
    const answer = await done({ of: 'gone', only: ['hidden_part'] })
    expect(answer.text).not.toContain('blind')
    // Its bars are not known then, so a place begins a second before what it asks about, wherever that is.
    const [{ at: [worst] = [] } = {}] = doubted.work.report.problems
    expect(asksIn(answer)[0]).toBe('1. at 0:36 (bar 19): Do you find the pad hard to hear here?')
    const [{ cut }] = (await documentOf('reel-of-gone')).places
    expect(cut?.seconds).toBe((worst?.seconds ?? 0) - 1)
    // What only came near is asked about in a plain one, and in no blind one.
    const { report } = doubted.work
    const [{ code, said, at }] = report.problems
    const near = { ...report, problems: [], remarks: [], close: [{ code, said, at }] }
    await host.works.keep({ ...doubted.work, title: 'Near', report: near }, [doubted.audio])
    expect(await isBlind({ of: 'near' })).toBe(false)
    expect((await done({ of: 'near', only: ['hidden_part'], blind: true })).text).toContain(
      'It is a blind one, as was asked. ',
    )
    await made(false, false, false)
    for (const fault of FAULTS) vi.spyOn(fault, 'plant').mockReturnValue(undefined)
    expect(await isBlind({ of: 'in-doubt' })).toBe(false)
    host = { ...host, records: undefined }
    expect(await isBlind({ of: 'in-doubt' })).toBe(false)
  })

  /** The piece with a report of nothing but what nobody hears in a few seconds who is not told what to compare. */
  const untold = (): Promise<KeptWork> => {
    const { report } = doubted.work
    const its = { ...report, problems: [], close: [] }
    const remarks: readonly Remark[] = [
      // Of two sections, which are two remarks.
      { code: 'same_again', said, at: [from(40)] },
      { code: 'same_again', said, at: [from(60)] },
      { ...ONE_BAR, at: [from(20, 8)] },
      DRY,
    ]
    return host.works.keep({ ...doubted.work, title: 'Untold', report: { ...its, remarks } }, [
      doubted.audio,
    ])
  }

  it('is no by itself where a few seconds show nothing of what is asked about, and the next one is then', async () => {
    await inDoubt()
    await untold()
    await made(false, false, false)
    expect(await isBlind({ of: 'untold' })).toBe(false)
    expect(await isBlind({ of: 'untold' })).toBe(false)
    expect(await isBlind({ of: 'in-doubt', only: ['hidden_part'] })).toBe(true)
  })

  it('is refused where a few seconds show nothing of what is asked for, with what to do instead', async () => {
    await untold()
    const wrong = (codes: string): string =>
      `There is no blind reel of untold@1: in a few seconds nobody hears ${codes} who is not told what to compare. Send it without "blind".`
    const args = { of: 'untold', blind: true }
    expect(await refusal({ ...args, only: ['same_again'] })).toBe(wrong('same_again'))
    expect(await refusal({ ...args, only: ['one_bar bass', 'same_again'] })).toBe(
      wrong('same_again or one_bar'),
    )
    // Beside something else it is left out, and that is true of all of it here.
    const { text } = await done({ ...args, only: ['one_bar', 'dry'] })
    expect(text).toContain(' in 2 places. ')
    expect(text).toContain('It is a blind one, as was asked. ')
    expect(asksIn(await done({ ...args, blind: false, only: ['same_again'] }))).toHaveLength(2)
  })

  it('is refused where one is asked for and there can be none, with the reason', async () => {
    await inDoubt()
    await door()
    await gone()
    expect(await refusal({ of: 'door', blind: true })).toBe(
      'There is no blind reel of door@1: one place of it would be rendered again, which is done with a piece that was made here. Send it without "blind".',
    )
    expect(await refusal({ of: 'gone', blind: true })).toMatch(
      /^There is no blind reel of gone@1: it cannot be made again, because .*lib:abcdefghijkl.*[^.]\. Send it without "blind"\.$/,
    )
    expect(await refusal({ ...BLIND, only: ['muddy'] })).toMatch(/has no muddy\./)
    // Whatever can be done to it changes nothing that is heard.
    for (const fault of FAULTS) {
      vi.spyOn(fault, 'plant').mockImplementation((_, strength, pick) => ({
        ...{ change: {}, said: `nothing, for the ${strength}th and ${pick}th time` },
      }))
    }
    expect(await refusal(BLIND)).toBe(
      'There is no blind reel of in-doubt@1: nothing that is spoilt in it would be heard. Send it without "blind".',
    )
    host = { ...host, records: undefined }
    expect(await refusal(BLIND)).toBe(
      'There is no blind reel of in-doubt@1: which place was spoilt is kept for later, and nothing is kept here. Send it without "blind".',
    )
  })

  it('is no where a recording that the piece plays is another one now, and a plain one is as it was', async () => {
    let file = filed('', noiseOf(4, 1))
    host = hostOf({
      hearFile: () => Promise.resolve(file.found),
      openFile: () => Promise.resolve(file.audio ?? noiseOf(4, 1)),
    })
    const cover = { sound: '~/Takes/Rain.wav', role: 'chords', level: 12 }
    const piece = { ...DOUBTED, parts: { ...(DOUBTED.parts as JsonObject), cover } }
    await callTool(makeMusic, { piece }, host)
    const was = await soundOf('in-doubt@1')
    expect((await done(BLIND)).text).toContain('It is a blind one, as was asked. ')

    file = filed('', noiseOf(4, 5))
    expect(await refusal(BLIND)).toBe(
      'There is no blind reel of in-doubt@1: it is made once more for that, and does not come out as it was, so something that it plays has changed since. Send it without "blind".',
    )
    await made(false, false, false)
    const { text } = await done({ of: 'in-doubt' })
    expect(text).not.toContain('blind')
    const name = text.split(' ')[0]
    // One of them is the end of the piece, which is silent before the place is over.
    const { places } = await documentOf(name)
    const which = places.findIndex(({ code }) => code !== 'sudden_end')
    const { seconds = 0, lasts = 0 } = places[which].cut ?? {}
    const [first, last] = [seconds, seconds + lasts].map((sec) => Math.round(sec * 48_000))
    const its = was.channels[0].subarray(first + 1000, last - 1000)
    const reel = await soundOf(name)
    const heard = heardIn(reel).filter(([from, to]) => to - from > 0.05 * 48_000)
    const place = reel.channels[0].subarray(...heard[which])
    const at = place.indexOf(its[0])
    expect(at).toBeGreaterThan(0)
    expect(its.every((x, i) => place[at + i] === x)).toBe(true)
  })

  it('is told with one full stop after a reason that ends in one', async () => {
    const gone = 'There is no file at "~/Takes/Rain.wav". Look at how it is written.'
    await inDoubt({
      hearFile: () => Promise.reject(new Error(gone)),
      openFile: () => Promise.reject(new Error(gone)),
    })
    const { document } = doubted.work
    const parts = { ...(document.parts as JsonObject), pad: { sound: '~/Takes/Rain.wav' } }
    const work = { ...doubted.work, title: 'Gone', document: { ...document, parts } }
    await host.works.keep(work, [doubted.audio])
    expect(await refusal({ of: 'gone', blind: true })).toMatch(
      /Look at how it is written\. Send it without "blind"\.$/,
    )
  })
})

// --- After they answered something -----------------------------------------------------------------------

const says = async (args: JsonObject): Promise<void> => {
  const { text, failed } = await callTool(keepVerdict, args, host)
  expect(failed, text).toBeUndefined()
}

/** The call that an answer offers for what they answered before. */
const offeredIn = (text: string): JsonObject => {
  const [, offered = ''] =
    /^make_reel with (\{.*?\}) asks about .* all the same\.$/m.exec(text) ?? []
  return JSON.parse(offered) as JsonObject
}

describe('what they said no to', () => {
  const AGAIN = 'Not asked about again, because they said no to'

  it('is not asked about in the next version, and what is left has its room', async () => {
    await harbour()
    await done({ of: 'harbour-at-six' })
    await says({ of: 'reel-of-harbour-at-six@1', no: [2, 5], unsure: [1, 3] })
    await harbour()
    const answer = await done({ of: 'harbour-at-six' })
    expect(linesOf(answer).slice(1)).toEqual([
      '1. at 0:40 (bar 21): Do you find the pad hard to hear here?',
      '2. at 1:20 (bar 41): Do the hits sound pressed flat here?',
      '3. at 2:00 (bar 61): By the time the piece gets here, do you miss a change in the bass?',
      '4. at 1:40 (bar 51): Do you find the pad hard to hear here?',
      `Give the person the file with the questions, and ask for yes, no or cannot tell, by number. A yes agrees with the report. ${sentByNumber('reel-of-harbour-at-six@2')}`,
      `${AGAIN} them in harbour-at-six@1: crowded_low_end of "pad" and "bass" at 1:00 (bar 31) and low_thirds of "pad" at 2:20 (bar 71).`,
      'make_reel with {"of":"harbour-at-six@2","only":["crowded_low_end","low_thirds"]} asks about them all the same.',
      'True of all of it, so asked about at no place: dry. Ask about the whole of harbour-at-six@2 as well:',
      ...dryAsked('harbour-at-six@2'),
    ])
    // Which it does as it stands there, and says of nothing that it is left out.
    const { text } = await done(offeredIn(answer.text))
    expect(text).not.toContain(AGAIN)
    expect(text.match(/^\d\. .*$/gm)).toEqual([
      '1. at 1:00 (bar 31): Is it muddy down low here, where the pad and the bass play?',
      '2. at 2:20 (bar 71): Do the low notes of the pad sound muddy here?',
    ])
  })

  it('is told by the version that they said it of, also where that is of all of it', async () => {
    await harbour({ problems: [CROWDED], remarks: [THIRDS, DRY] })
    await says({ of: 'harbour-at-six@1', fine: ['dry'] })
    await harbour({ problems: [CROWDED], remarks: [THIRDS, DRY] })
    await done({ of: 'harbour-at-six@2' })
    await says({ of: 'reel-of-harbour-at-six@1', no: [2] })
    await harbour({ problems: [CROWDED], remarks: [THIRDS, DRY] })
    const answer = await done({ of: 'harbour-at-six@3' })
    expect(asksIn(answer)).toHaveLength(1)
    expect(linesOf(answer).slice(3)).toEqual([
      `${AGAIN} it in harbour-at-six@2: low_thirds of "pad" at 2:20 (bar 71).`,
      `${AGAIN} it in harbour-at-six@1: dry.`,
      'make_reel with {"of":"harbour-at-six@3","only":["low_thirds","dry"]} asks about them all the same.',
    ])
    expect(linesOf(await done(offeredIn(answer.text))).slice(-2)).toEqual(
      dryAsked('harbour-at-six@3'),
    )
  })

  it('is told by the time that they said it of, where another one is still to be asked about', async () => {
    const hidden = { ...HIDDEN, at: [from(40), { ...from(100), section: 'B' }] }
    const its = { problems: [hidden, CROWDED], remarks: [THIRDS] }
    await harbour(its)
    await done({ of: 'harbour-at-six' })
    await says({ of: 'reel-of-harbour-at-six@1', no: [1, 3] })
    await harbour(its)
    const answer = await done({ of: 'harbour-at-six', seconds: 8 })
    const pad = 'hidden_part of "pad" at 0:40 (bar 21)'
    expect(asksIn(answer)).toEqual([
      '1. at 1:00 (bar 31): Is it muddy down low here, where the pad and the bass play?',
    ])
    expect(linesOf(answer).slice(3)).toEqual([
      'There was no room for hidden_part of "pad" at 1:40 (bar 51).',
      'make_reel with {"of":"harbour-at-six@2","only":["hidden_part"]} asks about what was left out.',
      `${AGAIN} them in harbour-at-six@1: ${pad} and low_thirds of "pad" at 2:20 (bar 71).`,
      'make_reel with {"of":"harbour-at-six@2","only":["low_thirds"]} asks about those that can be asked for alone all the same.',
    ])
    // The call for what was left out asks about that, and not about the time that they said no to.
    const next = await done({ of: 'harbour-at-six@2', only: ['hidden_part'] })
    expect(asksIn(next)).toEqual(['1. at 1:40 (bar 51): Do you find the pad hard to hear here?'])
    expect(linesOf(next).slice(3)).toEqual([`${AGAIN} it in harbour-at-six@1: ${pad}.`])
    // Once they said no to that as well there is nothing else by its name.
    await says({ of: 'reel-of-harbour-at-six@3', no: [1] })
    const last = await done({ of: 'harbour-at-six@2', only: ['hidden_part'], blind: false })
    expect(asksIn(last)).toHaveLength(2)
    expect(last.text).not.toContain(AGAIN)
  })

  it('is asked about last where it is in another section now', async () => {
    const elsewhere = { ...from(20), section: 'B' }
    await harbour({ problems: [HIDDEN], remarks: [ONE_BAR] })
    await done({ of: 'harbour-at-six', seconds: 8 })
    await says({ of: 'reel-of-harbour-at-six@1', no: [1] })
    await harbour({ problems: [{ ...HIDDEN, at: [elsewhere] }], remarks: [ONE_BAR] })
    const answer = await done({ of: 'harbour-at-six' })
    expect(asksIn(answer)).toEqual([
      '1. at 2:00 (bar 61): By the time the piece gets here, do you miss a change in the bass?',
      '2. at 0:20 (bar 11): Do you find the pad hard to hear here?',
    ])
    expect(answer.text).not.toContain(AGAIN)
  })

  it('is asked about all the same where a call names it, and of no other piece it is left out', async () => {
    await harbour({ problems: [CROWDED], remarks: [] })
    await done({ of: 'harbour-at-six' })
    await says({ of: 'reel-of-harbour-at-six@1', no: [1] })
    const named = await done({ of: 'harbour-at-six', only: ['crowded_low_end'] })
    expect(asksIn(named)).toHaveLength(1)
    expect(named.text).not.toContain(AGAIN)
    const { document: its, report } = await kept('harbour-at-six')
    const other = { kind: 'piece' as const, title: 'Harbour at seven', document: its, report }
    await host.works.keep(other, [SOUND])
    expect(asksIn(await done({ of: 'harbour-at-seven' }))).toHaveLength(1)
  })

  it('is asked about in another piece by the same title, such as one that was made in another folder', async () => {
    await harbour({ problems: [CROWDED], remarks: [THIRDS] })
    await done({ of: 'harbour-at-six' })
    await says({ of: 'reel-of-harbour-at-six@1', no: [1, 2] })
    const { document: its, report } = await kept('harbour-at-six')
    // What they say is kept by the person, and what is made by the folder that they are in.
    host = hostOf({ records: records() })
    const other = { ...its, tempo: 121 }
    await host.works.keep({ kind: 'piece', title: 'Harbour at six', document: other, report }, [
      SOUND,
    ])
    const answer = await done({ of: 'harbour-at-six', blind: false })
    expect(asksIn(answer)).toHaveLength(2)
    expect(answer.text).not.toContain(AGAIN)
  })

  it('leaves no reel where that is all there is, which is said with the call that makes one', async () => {
    await harbour({ problems: [CROWDED], remarks: [THIRDS] })
    await done({ of: 'harbour-at-six' })
    await says({ of: 'reel-of-harbour-at-six@1', no: [1, 2] })
    const all = [
      `${AGAIN} them in harbour-at-six@1: crowded_low_end of "pad" and "bass" at 1:00 (bar 31) and low_thirds of "pad" at 2:20 (bar 71).`,
      'make_reel with {"of":"harbour-at-six@1","only":["crowded_low_end","low_thirds"]} asks about them all the same.',
    ]
    const refused = await refusal({ of: 'harbour-at-six' })
    expect(refused.split('\n')).toEqual([
      'The person said no to all that a reel of harbour-at-six@1 can ask about, so there is nothing left for one. Let the person hear the whole of it.',
      ...all,
    ])
    expect(asksIn(await done(offeredIn(refused)))).toHaveLength(2)

    await harbour({ problems: [CROWDED], remarks: [THIRDS, DRY] })
    expect((await refusal({ of: 'harbour-at-six' })).split('\n')).toEqual([
      'No place of harbour-at-six@2 is asked about: dry is true of all of it. Let the person hear the whole of it, and ask about that:',
      ...dryAsked('harbour-at-six@2'),
      ...all.map((line) => line.replace('"harbour-at-six@1"', '"harbour-at-six@2"')),
    ])
  })

  it('offers no call for what has no name of its own beside what is asked about', async () => {
    const other: Problem = { ...HIDDEN, at: [from(20)], parts: ['pad', 'keys'], measured: 0.01 }
    const was: Problem = { ...HIDDEN, at: [from(40)], measured: 0.05, wanted: 0.08 }
    await harbour({ problems: [was], remarks: [THIRDS] })
    await done({ of: 'harbour-at-six' })
    await says({ of: 'reel-of-harbour-at-six@1', no: [1, 2] })
    // The pad is covered by something else as well now, and that by far more.
    const problems = [{ ...other, wanted: 0.08 }, was]
    await harbour({ problems, remarks: [] })
    const answer = await done({ of: 'harbour-at-six' })
    expect(asksIn(answer)).toEqual(['1. at 0:20 (bar 11): Do you find the pad hard to hear here?'])
    expect(linesOf(answer).slice(3)).toEqual([
      `${AGAIN} it in harbour-at-six@1: hidden_part of "pad" at 0:40 (bar 21).`,
    ])
    // It says so where there is a call for another one.
    await harbour({ problems, remarks: [THIRDS] })
    expect(linesOf(await done({ of: 'harbour-at-six' })).slice(3)).toEqual([
      `${AGAIN} them in harbour-at-six@1: hidden_part of "pad" at 0:40 (bar 21) and low_thirds of "pad" at 2:20 (bar 71).`,
      'make_reel with {"of":"harbour-at-six@3","only":["low_thirds"]} asks about those that can be asked for alone all the same.',
    ])
  })

  it('is in no blind one either, of which nothing says so, and none is due once that is all', async () => {
    await inDoubt()
    const { problems, remarks, close = [] } = doubted.work.report
    // What it only came near to is of nobody by its code alone.
    const near = close.map(({ code, parts = [] }) => [code, ...parts.slice(0, 1)].join(': '))
    const codes = [...problems, ...remarks].map(({ code }) => code)
    await says({ of: 'in-doubt@1', fine: [...new Set([...codes, ...near])] })
    await host.works.keep(doubted.work, [doubted.audio])
    const { text } = await done({ ...BLIND, seconds: 60 })
    expect(text).toContain(
      'One place of it was spoilt on purpose, and one is where nothing was found. Tell the person that before they listen.',
    )
    expect(text).not.toMatch(/said no|again/)
    const { truth = [], everywhere } = (await recordOf('reel-of-in-doubt@1')) ?? {}
    expect(truth.map(({ what }) => what).sort()).toEqual(['clean', 'spoilt'])
    // What is true of all of it is told with the truth as before, whatever they said.
    expect(everywhere?.length).toBeGreaterThan(2)

    for (const seconds of [10, 11, 12])
      await done({ of: 'in-doubt@1', only: ['hidden_part'], seconds })
    // The fourth would be a blind one, and there is nothing to put in it.
    expect(await refusal({ of: 'in-doubt' })).toMatch(
      /^The person said no to all that a reel of in-doubt@2 can ask about, /,
    )
  })
})

describe('what they said yes to', () => {
  const AGAIN = 'Not asked about again, because they said'
  const PAD = 'hidden_part of "pad" at 0:40 (bar 21)'
  const LOW = 'low_thirds of "pad" at 2:20 (bar 71)'

  it('is not asked about again, and is told as what waits to be mended', async () => {
    await harbour()
    await done({ of: 'harbour-at-six' })
    await says({ of: 'reel-of-harbour-at-six@1', yes: [1, 5], no: [2], unsure: [3] })
    for (const version of [1, 2]) {
      const of = `harbour-at-six@${version}`
      const answer = await done({ of, blind: false })
      expect(asksIn(answer)).toEqual([
        '1. at 1:20 (bar 41): Do the hits sound pressed flat here?',
        '2. at 2:00 (bar 61): By the time the piece gets here, do you miss a change in the bass?',
      ])
      expect(linesOf(answer).slice(4, 7)).toEqual([
        `${AGAIN} yes to them in harbour-at-six@1: ${PAD} and ${LOW}. Mend them first.`,
        `${AGAIN} no to it in harbour-at-six@1: crowded_low_end of "pad" and "bass" at 1:00 (bar 31).`,
        `make_reel with {"of":"${of}","only":["hidden_part","low_thirds","crowded_low_end"]} asks about them all the same.`,
      ])
      // Which it does as it stands there.
      expect(asksIn(await done({ ...offeredIn(answer.text), blind: false }))).toHaveLength(4)
      await harbour()
    }
  })

  it('is also what they called wrong by its code, of whom they named or of everybody', async () => {
    const bass = { ...THIRDS, parts: ['bass'], at: [from(100)] }
    // Whom their words name is known by the parts of the piece.
    const piece = { ...PIECE, parts: ['pad', 'bass'].map(part) }
    await harbour({ problems: [CROWDED], remarks: [THIRDS, bass, DRY], piece })
    await says({ of: 'harbour-at-six@1', wrong: ['low_thirds: the pad growls', 'dry'] })
    const answer = await done({ of: 'harbour-at-six' })
    expect(asksIn(answer)).toEqual([
      '1. at 1:00 (bar 31): Is it muddy down low here, where the pad and the bass play?',
      '2. at 1:40 (bar 51): Do the low notes of the bass sound muddy here?',
    ])
    expect(linesOf(answer).slice(4)).toEqual([
      `${AGAIN} yes to them in harbour-at-six@1: ${LOW} and dry. Mend them first.`,
      'make_reel with {"of":"harbour-at-six@1","only":["low_thirds pad","dry"]} asks about them all the same.',
    ])
    await says({ of: 'harbour-at-six@1', wrong: ['low_thirds'] })
    expect(asksIn(await done({ of: 'harbour-at-six' }))).toHaveLength(1)
  })

  it('is asked about in the next version once it is nearer by more than most changes make it', async () => {
    const hidden = (measured: number): Problem => ({ ...HIDDEN, measured, wanted: 0.08 })
    await harbour({ problems: [hidden(0.02), CROWDED], remarks: [] })
    await done({ of: 'harbour-at-six' })
    await says({ of: 'reel-of-harbour-at-six@1', yes: [1] })
    const isAsked = async (measured: number): Promise<boolean> => {
      await harbour({ problems: [hidden(measured), CROWDED], remarks: [] })
      const { text } = await done({ of: 'harbour-at-six', blind: false })
      expect(text.includes(`${AGAIN} yes`)).toBe(!text.includes('hard to hear'))
      return text.includes('hard to hear')
    }
    // It lies 6 dB under what it takes, then 9, then 3.1, and then 2.9.
    expect([await isAsked(0.01), await isAsked(0.0392), await isAsked(0.041)]).toEqual([
      ...[false, false, true],
    ])
  })

  it('leaves no reel where that is all there is, which says what they said to each', async () => {
    await harbour({ problems: [CROWDED], remarks: [THIRDS] })
    await done({ of: 'harbour-at-six' })
    await says({ of: 'reel-of-harbour-at-six@1', yes: [1, 2] })
    const low = 'crowded_low_end of "pad" and "bass" at 1:00 (bar 31)'
    const all =
      'The person answered all that a reel of harbour-at-six@1 can ask about, so there is nothing left for one.'
    const again =
      'make_reel with {"of":"harbour-at-six@1","only":["crowded_low_end","low_thirds"]} asks about them all the same.'
    expect((await refusal({ of: 'harbour-at-six' })).split('\n')).toEqual([
      ...[all, `${AGAIN} yes to them in harbour-at-six@1: ${low} and ${LOW}. Mend them first.`],
      again,
    ])
    await says({ of: 'reel-of-harbour-at-six@1', no: [2] })
    expect((await refusal({ of: 'harbour-at-six' })).split('\n')).toEqual([
      ...[all, `${AGAIN} yes to it in harbour-at-six@1: ${low}. Mend it first.`],
      ...[`${AGAIN} no to it in harbour-at-six@1: ${LOW}.`, again],
    ])
  })

  it('is in no blind one either, of which nothing says so', async () => {
    await inDoubt()
    const { problems, remarks, close = [] } = doubted.work.report
    const near = close.map(({ code, parts = [] }) => [code, ...parts.slice(0, 1)].join(': '))
    const codes = [...problems, ...remarks].map(({ code }) => code)
    await says({ of: 'in-doubt@1', wrong: [...new Set([...codes, ...near])] })
    const { text } = await done({ ...BLIND, seconds: 60 })
    expect(text).toContain(
      'One place of it was spoilt on purpose, and one is where nothing was found.',
    )
    expect(text).not.toMatch(/said yes|again|[Mm]end/)
  })
})

describe('what they answered to a reel of a file', () => {
  const HERE = '~/Takes/Holes.wav'
  /** Half a minute that is silent for four seconds from each of these moments on. */
  const holesAt = (...moments: readonly number[]): PlanarAudio => {
    const audio = noiseOf(30)
    for (const channel of audio.channels) {
      for (const at of moments) channel.fill(0, at * RATE, (at + 4) * RATE)
    }
    return audio
  }
  /** Puts this in every place where a file is looked for. */
  const lies = (audio: PlanarAudio): void => {
    const { found } = filed('', audio)
    host = hostOf({
      ...{ records: host.records, works: host.works },
      hearFile: () => Promise.resolve(found),
      openFile: () => Promise.resolve(audio),
    })
  }
  /** What is asked, without the numbers. */
  const placesIn = (answer: ToolAnswer): string[] => asksIn(answer).map((line) => line.slice(3))
  const NOT_AGAIN = (answer: string, at: string, where = HERE): string =>
    `Not asked about again, because they said ${answer} to it in ${where}: silence_inside at ${at}.`

  let early: string
  let late: string
  beforeEach(async () => {
    lies(holesAt(6, 20))
    const asked = placesIn(await done({ of: HERE, blind: false }))
    expect(asked).toHaveLength(2)
    ;[early, late] = asked
  })

  it('is a no to that place of that very file, wherever it lies by now', async () => {
    await says({ of: 'reel-of-holes@1', no: [1], unsure: [2] })
    const again = await done({ of: HERE, blind: false })
    expect(placesIn(again)).toEqual([late])
    expect(linesOf(again)).toContain(NOT_AGAIN('no', '6.1 s'))
    const elsewhere = '~/Music/Rain at night.wav'
    const moved = await done({ of: elsewhere, blind: false })
    expect(placesIn(moved)).toEqual([late])
    expect(linesOf(moved)).toContain(NOT_AGAIN('no', '6.1 s', elsewhere))
    // Another one in its place is asked about all that it has.
    lies(holesAt(6.5, 20))
    expect(placesIn(await done({ of: HERE, blind: false }))).toHaveLength(2)
  })

  it('leaves no reel of it where that is all there is, and the call that is offered makes one', async () => {
    await says({ of: 'reel-of-holes@1', no: [1, 2] })
    const refused = await refusal({ of: HERE })
    expect(refused.split('\n').slice(0, 1)).toEqual([
      `The person said no to all that a reel of ${HERE} can ask about, so there is nothing left for one. Let the person hear the whole of it.`,
    ])
    expect(placesIn(await done(offeredIn(refused)))).toEqual([early, late])
  })

  it('is a yes to that place, which waits to be mended as in a piece', async () => {
    await says({ of: 'reel-of-holes@1', yes: [2] })
    const again = await done({ of: HERE, blind: false })
    expect(placesIn(again)).toEqual([early])
    expect(linesOf(again)).toContain(`${NOT_AGAIN('yes', '20.1 s')} Mend it first.`)
  })

  it('is one to the sound that the library has of that file as well', async () => {
    await says({ of: 'reel-of-holes@1', no: [1] })
    const own = filed('Rain/Holes.wav', holesAt(6, 20))
    host = { ...host, library: libraryOf({ '/music': [own] }) }
    const again = await done({ of: 'holes', blind: false })
    expect(placesIn(again)).toEqual([late])
    expect(linesOf(again)).toContain(NOT_AGAIN('no', '6.1 s', own.found.id))
  })
})

describe('a reel of which nothing can be written down', () => {
  /** Records that can be read and not written. */
  const readOnly = (): Records => ({
    ...records(),
    keep: () => Promise.reject(new Error('"/home/reels" cannot be written.')),
  })

  it('is handed over all the same where it is a plain one, which is said', async () => {
    await inDoubt()
    host = { ...host, records: readOnly() }
    const answer = await done({ of: 'in-doubt', blind: false })
    expect(asksIn(answer)).toHaveLength(5)
    expect(linesOf(answer)[1]).toBe(
      'That it was made is not written down, by which it is known when a blind one is due: "/home/reels" cannot be written.',
    )
    expect(await all()).toEqual([['in-doubt 1', 'reel-of-in-doubt 1'], []])
  })

  it('is refused where it is a blind one, and leaves nothing behind of which nobody could be told', async () => {
    await inDoubt()
    host = { ...host, records: readOnly() }
    expect(await refusal(BLIND)).toBe(
      'There is no blind reel of in-doubt@1: what was spoilt in it cannot be written down. "/home/reels" cannot be written. Send it without "blind".',
    )
    expect(await all()).toEqual([['in-doubt 1'], []])
  })

  it('is a plain one where it was only the turn of a blind one', async () => {
    await inDoubt()
    for (const number of [1, 2, 3])
      await done({ of: 'in-doubt', blind: false, seconds: 8 + number })
    host = { ...host, records: readOnly() }
    const { text } = await done({ of: 'in-doubt' })
    expect(text).toContain('That it was made is not written down')
    expect(text).not.toContain('It is a blind one')
  })

  it('has no record either where its sound cannot be kept', async () => {
    await inDoubt()
    const { works } = host
    const keep = (): Promise<never> => Promise.reject(new Error('the disk is full'))
    host = { ...host, works: { ...works, keep } }
    expect(await refusal(BLIND)).toBe('make_reel failed: the disk is full')
    expect(await all()).toEqual([['in-doubt 1'], []])
  })
})

describe('the places of a blind reel', () => {
  it('are a spoilt and a clean one where nothing else is asked about', async () => {
    await inDoubt()
    const { text } = await done({ ...BLIND, only: ['dry'] })
    expect(text.split('\n').slice(1, 3)).toEqual([
      'It is a blind one, as was asked. One place of it was spoilt on purpose, and one is where nothing was found. Tell the person that before they listen.',
      'Ask them the same of each, 1 to 2: Does anything sound wrong to you here?',
    ])
  })

  it('have one that the report speaks of, where there is room for one', async () => {
    await inDoubt()
    const { text } = await done({ ...BLIND, seconds: 16 })
    expect(text.split('\n').slice(1, 3)).toEqual([
      'It is a blind one, as was asked. One place of it was spoilt on purpose, one is where nothing was found, and the report speaks of the other. Tell the person that before they listen.',
      'Ask them the same of each, 1 to 3: Does anything sound wrong to you here?',
    ])
  })

  it('have no clean one among them where something is said of every bar, and that is said', async () => {
    const over = Array(8).fill('C#4:4').join(' | ')
    const pad = Array(8).fill('C4:4').join(' | ')
    const sections = {
      A: { bars: 8, play: { pad, cover: over, lead: LEAD } },
      B: { bars: 8, play: { pad, cover: over, bass: BASS } },
    }
    await callTool(makeMusic, { piece: { ...DOUBTED, sections, form: 'A B' } }, host)
    const { text } = await done(BLIND)
    expect(text).toContain(
      'One place of it was spoilt on purpose, and the report speaks of the others. Something is said of nearly every bar, so there is none where nothing was found. Tell the person that before they listen.',
    )
    const { truth = [] } = (await recordOf('reel-of-in-doubt@1')) ?? {}
    const kinds = truth.map(({ what }) => what)
    expect(kinds.filter((what) => what !== 'found')).toEqual(['spoilt'])
  })
})
