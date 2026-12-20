// What a person said, read again on another day: a blind reel that is settled,
// what they heard in it, all that they said of a piece by its name alone, and what
// is open of it where one of its versions is only looked at.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type ReelDocument, type ReelRecord, type ReelTruth } from '../listening/kept'
import { type Label } from '../listening/verdicts'
import { type Moment, type Remark } from '../report'
import { makeMusic } from '../tools/make-music'
import { measureAudio } from '../tools/measure-audio'
import { callTool } from '../tools/tool'
import { readAssetsFromSource } from './support'
import { hostOf, markedWorks } from './tools-support'
import {
  BLIND,
  HARBOUR,
  NAME,
  NARROW,
  PIECE,
  REEL,
  report,
  studio,
  TRIAL,
  TRUTH,
} from './verdicts-support'
import { soundOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const OF = 'harbour-at-six@1'
const OWN = 'What they called wrong in this piece before:'
const TOLD = 'What each of its places was has been told, so no answer to them counts any more:'

/** Harbour at six, and a blind reel of it with as many places as it is told of. */
async function evening({ truth = [], ...record }: ReelRecord = TRUTH) {
  const its = studio()
  await its.made(HARBOUR.title, HARBOUR)
  const places = truth.map(({ number }) => ({ number, question: 'Is something wrong here?' }))
  await its.blindReel({ ...record, truth }, { ...BLIND, places })
  return its
}

// --- What each of its places was ----------------------------------------------------------------------

describe('a blind reel that was told what its places were', () => {
  const [CLEAN, SPOILT, FOUND] = [
    '- 1, at 0:08 in bridge, bar 3: nothing was found in it.',
    '- 2, at 1:12 in bridge, bar 13: it was spoilt on purpose, and is not so in the piece: "lead" is turned down 12 dB.',
    '- 3, at 0:30: the report says hidden_part there: "strings" is covered in bridge.',
  ]
  const REST = [
    'The report says this of all of the piece, so a yes at any place can be about it: the sides lie 20 dB under the middle.',
    `What they say of the piece itself goes with "of": "${OF}".`,
  ]
  const after = (lines: readonly string[]): readonly string[] => lines.slice(lines.indexOf(TOLD))

  it('tells it again on another day, with what they said of each', async () => {
    const { hears, told } = await evening()
    await hears({ of: NAME, yes: [2] })
    // As long as one of them is open none of it is told.
    expect((await told({ of: NAME })).join()).not.toMatch(/spoilt|clean|report|0:08/)
    const settled = await hears({ of: NAME, yes: [3], no: [1] })
    const again = await told({ of: NAME })
    expect(again.slice(0, 3)).toEqual([
      `What they said of ${NAME} so far, the newest first:`,
      ...['- 2026-12-16: Yes at: 3. No at: 1.', '- 2026-12-15: Yes at: 2.'],
    ])
    expect(after(again)).toEqual([
      ...[TOLD, `${CLEAN} They said no.`, `${SPOILT} They said yes, so they heard it.`],
      ...[`${FOUND} They said yes, so they heard something there.`, ...REST],
    ])
    // Those are the lines in which it was told first.
    expect(settled).toEqual(expect.arrayContaining(after(again).slice(1, 5)))
  })

  it('tells it by the call that whoever would measure it is told, and nothing before that', async () => {
    const { host, hears, told } = await evening()
    const { text } = await callTool(measureAudio, { of: NAME }, host)
    const [, sent = '{}'] = /keep_verdict (\{.*\}) tells what each was\.$/.exec(text) ?? []
    const asks = JSON.parse(sent) as JsonObject
    expect((await told(asks)).join()).toMatch(
      /^Nothing was said of reel-of-harbour-at-six@1\. Send /,
    )
    await hears({ of: NAME, yes: [2, 3], no: [1] })
    expect(await told(asks)).toContain(`${CLEAN} They said no.`)
  })

  it('tells it with the answers that count, whatever they say of its places since', async () => {
    const { hears, told } = await evening()
    await hears({ of: NAME, yes: [1], no: [2, 3] })
    const settled = after(await told({ of: NAME }))
    expect(settled).toEqual([
      TOLD,
      `${CLEAN} They said yes: ask what they heard there, and send it with "of": "${OF}".`,
      `${SPOILT} They said no, so they did not hear it.`,
      `${FOUND} They said no.`,
      REST[0],
      'They did not hear what was spoilt, so their no at 3 is no word on what the report says there. A reel that is not blind asks about that by its name.',
      REST[1],
    ])
    await hears({ of: NAME, yes: [2], unsure: [1, 3] })
    expect(after(await told({ of: NAME }))).toEqual(settled)
  })

  it('tells it of one that was answered before it was kept which reel that is', async () => {
    const its = await evening()
    const [clean, spoilt] = TRUTH.truth ?? []
    // The first call told all of it then, so what came after that is none.
    const old = [
      { blind: [{ number: 2, heard: true, truth: spoilt }], unsure: [3] },
      { blind: [{ number: 2, heard: false, truth: spoilt }] },
      { blind: [{ number: 1, heard: true, truth: clean, aside: true }] },
    ]
    for (const [n, said] of old.entries()) {
      const verdict = {
        ...{ form: 1, of: NAME, kind: 'reel', title: BLIND.title, work: OF, labels: [], ...said },
        ...{ when: `2026-12-14T17:0${n}:00.000Z`, turn: n + 1 },
      }
      await its.host.records?.keep('verdicts', `old-${n}`, verdict as unknown as JsonObject)
    }
    expect(after(await its.told({ of: NAME }))).toEqual([
      ...[TOLD, CLEAN, `${SPOILT} They said yes, so they heard it.`],
      ...[`${FOUND} They could not tell.`, ...REST],
    ])
  })
})

// --- What they heard in it --------------------------------------------------------------------------------

describe('what they heard in a blind reel where nothing was spoilt', () => {
  const [CLEAN, SPOILT, theirs] = TRUTH.truth ?? []
  const FOUND: ReelTruth = { ...theirs, at: { seconds: 30, section: 'bridge', bar: 12 } }
  const IN_ALL: ReelRecord = { ...TRUTH, truth: [CLEAN, SPOILT, FOUND] }
  const heard = (at: string, what: string, since = ''): string =>
    `- In a blind reel of ${OF} they heard something wrong at ${at}, where the report says ${what}${since}`
  const AT_FOUND = heard('0:30 (bridge, bar 12)', 'hidden_part')
  const AT_CLEAN = heard('0:08 (bridge, bar 3)', 'nothing')

  /** The lines under what they called wrong in this very piece, as whoever makes it again is told them. */
  const own = async ({ before }: Awaited<ReturnType<typeof evening>>): Promise<string[]> => {
    const text = await before(HARBOUR.title)
    const lines = text.split('\n')
    const from = lines.indexOf(OWN) + 1
    if (from === 0) {
      // Nor is it told in other words, or under another heading.
      expect(text).not.toMatch(/called wrong|something wrong|blind reel/)
      return []
    }
    const all = lines.slice(from)
    return all.slice(
      0,
      all.findIndex((line) => !line.startsWith('- ')),
    )
  }

  it('is told to whoever makes the piece again, and to nobody who makes another', async () => {
    const its = await evening(IN_ALL)
    await its.hears({ of: NAME, yes: [2, 3] })
    // With one of its places open nothing of it is told.
    expect(await own(its)).toEqual([])
    const score = await its.score()
    await its.hears({ of: NAME, yes: [1] })
    expect(await own(its)).toEqual([AT_CLEAN, AT_FOUND])
    expect(await its.before(HARBOUR.title)).toContain(
      'In a blind reel nobody asks what it is that they hear: ask them.',
    )
    expect(await its.before('Rain')).not.toContain('blind reel')
    // It is no lesson, and says nothing of how often the reports are right.
    expect(await its.score()).toEqual(score)
    expect(await its.told({})).toEqual([
      'In blind reels they said yes to what was spoilt 1 time in 1, to what the report speaks of 1 time in 1 and to what was clean 1 time in 1.',
    ])
  })

  it('stands behind their own words, which are told as before', async () => {
    const its = await evening(IN_ALL)
    await its.hears({ of: NAME, yes: [2, 3], no: [1] })
    await its.hears({ of: OF, wrong: ['the claps are late'] })
    expect(await own(its)).toEqual([
      `- "the claps are late" of harbour-at-six, last said of ${OF}`,
      AT_FOUND,
    ])
    const text = await its.before(HARBOUR.title)
    expect(text).toContain('so act on their words. In a blind reel nobody asks what it is')
  })

  it('counts of an ear alone that heard what was spoilt', async () => {
    const its = await evening(IN_ALL)
    await its.hears({ of: NAME, yes: [1, 3], no: [2] })
    expect(await own(its)).toEqual([])
    expect(await its.before(HARBOUR.title)).not.toContain('blind reel')
  })

  it('is told as long as they spoke of no later version, with how many there were', async () => {
    const its = await evening(IN_ALL)
    await its.hears({ of: NAME, yes: [2, 3], no: [1] })
    await its.made(HARBOUR.title, HARBOUR)
    expect(await own(its)).toEqual([`${AT_FOUND}, 1 render since`])
    await its.hears({ of: 'harbour-at-six@2', said: 'Better.' })
    expect(await own(its)).toEqual([])
  })

  it('is not told where they answer that reel once they spoke of a later version', async () => {
    const its = await evening(IN_ALL)
    await its.made(HARBOUR.title, HARBOUR)
    await its.hears({ of: 'harbour-at-six@2', said: 'Better.' })
    await its.hears({ of: NAME, yes: [2, 3], no: [1] })
    expect(await own(its)).toEqual([])
  })

  it('goes by what they said last of the same place', async () => {
    const its = await evening(IN_ALL)
    await its.hears({ of: NAME, yes: [2, 3], no: [1] })
    // The fourth place of this one asks about what the report says there.
    await its.reel()
    await its.hears({ of: 'reel-of-harbour-at-six@2', no: [4] })
    expect(await own(its)).toEqual([])
    await its.blindReel({ ...IN_ALL, name: 'reel-of-harbour-at-six@3' })
    await its.hears({ of: 'reel-of-harbour-at-six@3', yes: [2, 3], no: [1] })
    expect(await own(its)).toEqual([AT_FOUND])
    await its.blindReel({ ...IN_ALL, name: 'reel-of-harbour-at-six@4' })
    await its.hears({ of: 'reel-of-harbour-at-six@4', yes: [2], no: [1, 3] })
    expect(await own(its)).toEqual([])
  })

  it('is told once where they said it in their own words as well', async () => {
    const its = await evening(IN_ALL)
    await its.hears({
      of: NAME,
      yes: [2, 3],
      no: [1],
      wrong: ['hidden_part: the strings are gone'],
    })
    expect(await own(its)).toEqual([
      `- hidden_part of strings, last said of ${OF} in a reel, at 0:30 (bridge, bar 12)`,
    ])
  })

  it.each([
    [[], '1 more such place'],
    [[40], '2 more such places'],
  ])('names two places at most, the newest first, and counts the others', async (more, others) => {
    const at = (seconds: number): ReelTruth => ({ number: 0, what: 'clean', at: { seconds } })
    const all = [at(8), SPOILT, FOUND, at(75), ...more.map(at)]
    const its = await evening({
      ...TRUTH,
      truth: all.map((place, n) => ({ ...place, number: n + 1 })),
    })
    await its.hears({ of: NAME, yes: [2, 4] })
    await its.hears({ of: NAME, yes: [1, 3, ...more.map(() => all.length)] })
    expect(await own(its)).toEqual([heard('8.0 s', 'nothing'), AT_FOUND, `- and ${others}`])
  })

  it('is of the piece in this folder, and of no other one that has its title', async () => {
    const first = await evening(IN_ALL)
    await first.hears({ of: NAME, yes: [2, 3], no: [1] })
    const its = studio({ ...first.host, works: markedWorks('another-folder') })
    await its.made(HARBOUR.title, HARBOUR, { document: { title: HARBOUR.title, is: 'another' } })
    expect(await its.before(HARBOUR.title)).not.toContain('blind reel')
  })

  it('says that there is something where nobody knows any more what the report called it', async () => {
    const its = await evening({ ...TRUTH, truth: [CLEAN, SPOILT, { ...FOUND, code: undefined }] })
    await its.hears({ of: NAME, yes: [2, 3], no: [1] })
    expect(await own(its)).toEqual([heard('0:30 (bridge, bar 12)', 'something')])
  })
})

// --- Where in the piece it was --------------------------------------------------------------------------

describe('what they answered at a place of a reel', () => {
  const [VERSE, CHORUS, LATER]: readonly Moment[] = [
    { seconds: 12, section: 'verse', bar: 5 },
    { seconds: 22, section: 'chorus', bar: 9 },
    { seconds: 27, section: 'chorus', bar: 11 },
  ]
  const LOW: Remark = {
    ...{ code: 'low_thirds', said: '"strings" plays thirds or less', parts: ['strings'] },
    at: [VERSE, CHORUS, LATER],
  }
  const [bridge] = PIECE.sections
  const sections = ['intro', 'verse', 'chorus'].map((name, n) => ({
    ...{ ...bridge, name, bar: 1 + 4 * n, bars: 4 },
    ...{ startSec: 10 * n, endSec: 10 * (n + 1) },
  }))
  const SONG = report(HARBOUR.title, { remarks: [LOW], piece: { ...PIECE, sections } })
  const question = 'Do the low notes of the strings sound muddy here?'
  const reelOf = (of: string, places: readonly Moment[]): ReelDocument => ({
    ...{ title: REEL.title, of },
    places: places.map((at, n) => ({ number: n + 1, question, code: 'low_thirds', at })),
  })

  /** A piece in which one thing is said of three places, and a reel that asks about each. */
  async function song() {
    const its = studio()
    await its.made(HARBOUR.title, SONG)
    await its.reel(reelOf(OF, [VERSE, CHORUS, LATER]))
    const own = async (): Promise<string[]> =>
      (await its.before(HARBOUR.title))
        .split('\n')
        .filter((line) => line.startsWith('- low_thirds'))
    return { ...its, own }
  }

  const said = (where: string, of = OF): string =>
    `- low_thirds of strings, last said of ${of} in a reel, at ${where}`

  it('is told with that place, to whoever makes the piece again and to whoever asks', async () => {
    const { hears, told, own, lessons, made } = await song()
    await hears({ of: NAME, yes: [1], no: [2] })
    expect(await own()).toEqual([said('0:12 (verse, bar 5)')])
    expect(await lessons()).toEqual([
      'low_thirds of strings, said once in a reel, at 0:12 (verse, bar 5).',
    ])
    const answers =
      'Yes at: 1 (low_thirds of "strings" at 0:12, verse, bar 5). No at: 2 (low_thirds of "strings" at 0:22, chorus, bar 9).'
    expect(await told({ of: OF })).toContain(`- 2026-12-15, of ${NAME}: ${answers}`)
    expect(await told({ of: NAME })).toContain(`- 2026-12-15: ${answers}`)
    await made(HARBOUR.title, SONG)
    expect(await told({ of: 'harbour-at-six' })).toEqual(
      expect.arrayContaining([
        `${said('0:12 (verse, bar 5)')}, 1 render since`,
        `- 2026-12-15, of ${NAME}, cut from ${OF}: ${answers}`,
      ]),
    )
  })

  it('is one line with two of the places where it was several, and counts the others', async () => {
    const { hears, own, lessons } = await song()
    await hears({ of: NAME, yes: [3], no: [1, 2] })
    await hears({ of: NAME, yes: [1] })
    expect(await own()).toEqual([said('0:12 (verse, bar 5) and 0:27 (chorus, bar 11)')])
    await hears({ of: NAME, yes: [2] })
    const all = '0:12 (verse, bar 5), 0:22 (chorus, bar 9) and 1 more'
    expect(await own()).toEqual([said(all)])
    expect(await lessons()).toEqual([
      `low_thirds of strings, said 3 times, last in a reel, at ${all}.`,
    ])
    await hears({ of: NAME, no: [1] })
    expect(await own()).toEqual([said('0:22 (chorus, bar 9) and 0:27 (chorus, bar 11)')])
  })

  it('has the places of the version it was last said of, and none where they said it in words', async () => {
    const { hears, own, lessons, made, reel } = await song()
    await hears({ of: NAME, yes: [1, 3] })
    await made(HARBOUR.title, SONG)
    await reel(reelOf('harbour-at-six@2', [CHORUS]))
    await hears({ of: 'reel-of-harbour-at-six@2', yes: [1] })
    // In the chorus they heard it again. What they heard in the verse of the first one stands beside that.
    expect(await own()).toEqual([
      said('0:22 (chorus, bar 9)', 'harbour-at-six@2'),
      `${said('0:12 (verse, bar 5)')}, 1 render since`,
    ])
    expect(await lessons()).toEqual([
      'low_thirds of strings, said of 2 versions, last in a reel, at 0:22 (chorus, bar 9).',
    ])
    await hears({ of: 'harbour-at-six@2', wrong: ['low_thirds: the strings growl'] })
    expect((await own()).join()).not.toContain('0:22')
  })

  it('is told as before where the record kept no place', async () => {
    const { host, hears, told, own, lessons } = await song()
    await hears({ of: NAME, yes: [1], no: [2] })
    const [{ name, record }] = (await host.records?.all('verdicts')) ?? []
    const labels = (record.labels as unknown as Label[]).map((its) => ({ ...its, at: undefined }))
    await host.records?.keep('verdicts', name, { ...record, labels } as unknown as JsonObject)
    expect(await own()).toEqual([`- low_thirds of strings, last said of ${OF} in a reel`])
    expect(await lessons()).toEqual(['low_thirds of strings, said once in a reel.'])
    expect(await told({ of: OF })).toContain(
      `- 2026-12-15, of ${NAME}: Yes at: 1 (low_thirds of "strings"). No at: 2 (low_thirds of "strings").`,
    )
  })

  it('is a time alone in a sound, which has no bars', async () => {
    const { made, reel, hears, told, lessons } = studio()
    const at = [{ seconds: 1.3 }]
    const door = report('Door', { piece: undefined, remarks: [{ ...NARROW, at }] })
    await made('Door', door, { kind: 'sound' })
    await reel({
      ...{ title: 'Reel of Door', of: 'door@1' },
      places: [{ number: 1, question: 'Is it narrow here?', code: 'narrow', at: at[0] }],
    })
    await hears({ of: 'reel-of-door@1', yes: [1] })
    expect(await lessons()).toEqual(['narrow of door, said once in a reel, at 1.3 s.'])
    expect((await told({ of: 'door@1' }))[1]).toMatch(/: Yes at: 1 \(narrow at 1\.3 s\)\.$/)
  })

  it('is the end of what they heard where it is about that, as a report has it, and has no bar then', async () => {
    const at: Moment = { seconds: 11, lasts: 2, section: 'chorus', bar: 5 }
    const END: Remark = { code: 'sudden_end', said: 'it stops all at once', at: [at] }
    const question = 'Does it stop too suddenly?'
    const [clean, spoilt] = TRUTH.truth ?? []
    const found: ReelTruth = { number: 3, what: 'found', code: 'sudden_end', at }
    const its = await evening({ ...TRUTH, truth: [clean, spoilt, found] })
    const { hears, told, lessons, made, reel, blindReel } = its
    await hears({ of: NAME, yes: [2, 3], no: [1] })
    const own = async (): Promise<string[]> =>
      (await its.before(HARBOUR.title)).split('\n').filter((line) => /^- .* at 0:1/.test(line))
    expect(await own()).toEqual([
      `- In a blind reel of ${OF} they heard something wrong at 0:13, where the report says sudden_end`,
    ])
    expect((await told({ of: OF }))[1]).toContain(
      'Yes at: 2 (spoilt on purpose); 3 (sudden_end at 0:13).',
    )
    expect(await told({ of: NAME })).toContain(
      '- 3, at 0:13: the report says sudden_end there. They said yes, so they heard something there.',
    )
    // One that is not blind, of the next version.
    const [of, name] = ['harbour-at-six@2', 'reel-of-harbour-at-six@2']
    await made(HARBOUR.title, report(HARBOUR.title, { remarks: [END] }))
    await reel({ title: REEL.title, of, places: [{ number: 1, question, code: 'sudden_end', at }] })
    await hears({ of: name, yes: [1] })
    expect(await own()).toEqual([
      `- sudden_end of harbour-at-six, last said of ${of} in a reel, at 0:13`,
    ])
    expect(await lessons()).toEqual(['sudden_end of harbour-at-six, said once in a reel, at 0:13.'])
    expect((await told({ of: name }))[1]).toMatch(/: Yes at: 1 \(sudden_end at 0:13\)\.$/)
    // A sound has no bars, and tenths of a second.
    const short = { ...at, section: undefined, bar: undefined, seconds: 1.3 }
    const door = report('Door', { piece: undefined, remarks: [{ ...END, at: [short] }] })
    await made('Door', door, { kind: 'sound' })
    await blindReel(
      {
        ...TRUTH,
        name: 'reel-of-door@1',
        of: 'door@1',
        truth: [{ ...found, number: 1, at: short }],
      },
      {
        title: 'Reel of Door',
        of: 'door@1',
        blind: true,
        places: [{ number: 1, question: 'Is something wrong here?' }],
      },
    )
    await hears({ of: 'reel-of-door@1', no: [1] })
    expect((await told({ of: 'door@1' }))[1]).toContain('No at: 1 (sudden_end at 3.3 s).')
    expect((await told({ of: 'reel-of-door@1' })).join('\n')).toContain(
      '- 1, at 3.3 s: the report says sudden_end there.',
    )
  })

  it('is told of a blind reel as well once that is settled, and of none before', async () => {
    const { hears, told, made } = await evening()
    const linesOf = async (of: string): Promise<string[]> =>
      (await told({ of })).filter((line) => /^- 2026-12-1[56], /.test(line))
    await hears({ of: NAME, yes: [2] })
    expect(await linesOf(OF)).toEqual([`- 2026-12-15, of ${NAME}: Yes at: 2.`])
    await hears({ of: NAME, yes: [3], no: [1] })
    const answers = [
      'Yes at: 3 (hidden_part at 30.0 s). No at: 1 (clean at 0:08, bridge, bar 3).',
      'Yes at: 2 (spoilt on purpose).',
    ]
    expect(await linesOf(OF)).toEqual([
      `- 2026-12-16, of ${NAME}: ${answers[0]}`,
      `- 2026-12-15, of ${NAME}: ${answers[1]}`,
    ])
    await made(HARBOUR.title, HARBOUR)
    expect(await linesOf('harbour-at-six')).toEqual([
      `- 2026-12-16, of ${NAME}, cut from ${OF}: ${answers[0]}`,
      `- 2026-12-15, of ${NAME}, cut from ${OF}: ${answers[1]}`,
    ])
  })
})

// --- All they said of a piece ---------------------------------------------------------------------------------

const HARBOURS = 'harbour-at-six'
const SO_FAR = `What they said of ${HARBOURS} so far, the newest first:`
const ALONE = 'One version in "of" tells all they said of that one, with nothing cut short.'
const UNSAID = `Nothing was said of "${HARBOURS}". "${HARBOURS}" has several versions: harbour-at-six@2 and ${OF}. Say which one they heard.`

/** Harbour at six in some versions, of each of which something can be said. */
async function versions(count: number) {
  const its = studio()
  for (let n = 0; n < count; n += 1) await its.made(HARBOUR.title, HARBOUR)
  return its
}

describe('the name of a piece with nothing else', () => {
  it('tells what they said of every version and in every reel, below what is open of it', async () => {
    const { hears, told, reel } = await versions(3)
    await hears({ of: OF, said: 'Nice, but late.', wrong: ['the claps are late'], liked: ['it'] })
    await reel()
    await hears({ of: NAME, yes: [2] })
    await hears({ of: 'harbour-at-six@2', said: 'Too dull now.', wrong: ['the lead is dull'] })
    await hears({ of: 'harbour-at-six@2', fine: ['the claps are late'] })
    const all = [
      'Nothing was said of harbour-at-six@3 yet.',
      OWN,
      '- "the lead is dull" of harbour-at-six, last said of harbour-at-six@2, 1 render since',
      '- narrow of harbour-at-six, last said of harbour-at-six@1 in a reel, at 3.0 s, not said again of harbour-at-six@2, 2 renders since',
      'Not said again means they were silent on it, and not that it is mended. A render since may not have it any more: look at what is different there before you change anything for it. Only their own word takes one off.',
      SO_FAR,
      '- 2026-12-18, of harbour-at-six@2: Fine: "the claps are late".',
      '- 2026-12-17, of harbour-at-six@2: "Too dull now." Wrong: "the lead is dull".',
      `- 2026-12-16, of ${NAME}, cut from ${OF}: Yes at: 2 (narrow at 3.0 s).`,
      `- 2026-12-15, of ${OF}: "Nice, but late." They liked: "it". Wrong: "the claps are late".`,
    ]
    expect(await told({ of: HARBOURS })).toEqual(all)
    expect(await told({ of: 'Harbour at six' })).toEqual(all)
    // A version of which nothing was said yet leads to the same.
    expect(await told({ of: 'harbour-at-six@3' })).toEqual(all)
    // One of which something was is told alone.
    expect((await told({ of: 'harbour-at-six@2' }))[0]).toBe(
      'What they said of harbour-at-six@2 so far, the newest first:',
    )
  })

  it('tells it without more where nothing is open and the newest was spoken of', async () => {
    const { hears, told } = await versions(2)
    await hears({ of: OF, said: 'Lovely.' })
    await hears({ of: 'harbour-at-six@2', said: 'Lovelier.' })
    expect(await told({ of: HARBOURS })).toEqual([
      SO_FAR,
      '- 2026-12-16, of harbour-at-six@2: "Lovelier."',
      `- 2026-12-15, of ${OF}: "Lovely."`,
    ])
  })

  it('tells first what stands also where it has one version alone', async () => {
    const { hears, told } = await versions(1)
    await hears({ of: OF, said: 'Nice, but late.', wrong: ['the claps are late'] })
    const own = [
      `What they said of ${OF} so far, the newest first:`,
      '- 2026-12-15: "Nice, but late." Wrong: "the claps are late".',
      'Send their words in "said", what was wrong in "wrong" and what they liked in "liked".',
    ]
    expect(await told({ of: HARBOURS })).toEqual([
      ...[OWN, `- "the claps are late" of ${HARBOURS}, last said of ${OF}`],
      ...['Only their own word takes one off.', ...own],
    ])
    // That version by its name has what they said of it, and no more.
    expect(await told({ of: OF })).toEqual(own)
  })

  it('has to say which one they heard where something is said with it', async () => {
    const { hears, turnedDown } = await versions(2)
    await hears({ of: OF, said: 'Lovely.' })
    const which = `"${HARBOURS}" has several versions: harbour-at-six@2 and ${OF}. Say which one they heard.`
    const more: readonly JsonObject[] = [{ said: 'And now?' }, { yes: [1] }, { fine: ['dark'] }]
    for (const said of more) {
      expect((await turnedDown({ of: HARBOURS, ...said }))[0]).toBe(which)
    }
  })

  it('is told that nothing was said, with what it leads to, as long as nothing was of any of them', async () => {
    const { made, told } = await versions(2)
    expect(await told({ of: HARBOURS })).toEqual([UNSAID])
    await made('Rain')
    expect((await told({ of: 'rain' }))[0]).toMatch(/^Nothing was said of rain@1\. Send /)
  })

  it('cuts long words, counts what has no room, and says how all of it is told', async () => {
    const { hears, told } = await versions(9)
    const LONG = 'and then the claps come in a little after the beat '.repeat(8).trim()
    for (let n = 1; n <= 9; n += 1) {
      await hears({ of: `harbour-at-six@${n}`, said: `This is ${n}, ${LONG}` })
      await hears({ of: `harbour-at-six@${n}`, said: `And of ${n}: ${LONG}` })
    }
    const all = await told({ of: HARBOURS })
    expect(all.join('\n').length).toBeLessThan(4200)
    expect(all.join('\n').length).toBeGreaterThan(3600)
    const lines = all.filter((line) => line.startsWith('- 202'))
    expect(lines[0]).toMatch(/^- 2027-01-01, of harbour-at-six@9: "And of 9: .{170,195}\.\.\."$/)
    // The newest that there is room for, one after another.
    const each = [9, 8, 7, 6, 5, 4, 3, 2, 1].flatMap((n) => [`${n}: "And`, `${n}: "This`])
    expect(lines.map((line) => /@(\d: "\w+)/.exec(line)?.[1])).toEqual(each.slice(0, lines.length))
    expect(all.slice(-2)).toEqual([`- and ${18 - lines.length} more, of ${OF}`, ALONE])
    // The one alone has all of it.
    expect((await told({ of: OF })).join('\n')).toContain(`"This is 1, ${LONG}"`)
  })

  it('says how all of it is told also where their words alone were cut', async () => {
    const { hears, told } = await versions(2)
    await hears({ of: OF, said: 'Lovely.' })
    await hears({ of: 'harbour-at-six@2', said: 'and on it goes '.repeat(20) })
    const [, long, ...others] = await told({ of: HARBOURS })
    expect(long).toMatch(/\.\.\."$/)
    expect(others).toEqual([`- 2026-12-15, of ${OF}: "Lovely."`, ALONE])
  })

  it('has no more room with what still stands above it', async () => {
    const { hears, told } = await versions(9)
    const LONG = 'and then the claps come in a little after the beat '.repeat(4).trim()
    for (let n = 1; n <= 9; n += 1) {
      await hears({ of: `harbour-at-six@${n}`, wrong: [`in take ${n} ${LONG}`] })
    }
    const all = await told({ of: HARBOURS })
    const from = all.indexOf(SO_FAR)
    expect(all.slice(0, from).join('\n').length).toBeGreaterThan(1500)
    expect(all.join('\n').length).toBeLessThan(4200)
    expect(all.slice(from + 1).filter((line) => line.startsWith('- 202')).length).toBeGreaterThan(5)
  })

  it('tells what they said last also where that alone has no room', async () => {
    const { hears, told } = await versions(2)
    await hears({ of: OF, said: 'Lovely.' })
    const wrong = Array.from({ length: 24 }, (_, n) => `bar ${n} ${'drags on '.repeat(30)}`.trim())
    await hears({ of: 'harbour-at-six@2', wrong })
    const all = await told({ of: HARBOURS })
    const [last] = all.slice(all.indexOf(SO_FAR) + 1)
    expect(last.match(/"bar \d+ [^"]*\.\.\."/g)).toHaveLength(24)
    expect(last.length).toBeGreaterThan(4000)
    expect(all.slice(-2)).toEqual([`- and 1 more, of ${OF}`, ALONE])
  })

  it('names every version that has no room, and the title once for those that follow one another', async () => {
    const { hears, told, made } = await versions(8)
    await made(`${HARBOUR.title} 2`)
    for (let n = 1; n <= 7; n += 1) {
      await hears({ of: `harbour-at-six@${n}`, said: `This is ${n}.` })
      if (n === 2) await hears({ of: 'harbour-at-six-2@1', said: 'The second.' })
    }
    const wrong = Array.from({ length: 24 }, (_, n) => `bar ${n} ${'drags on '.repeat(30)}`.trim())
    await hears({ of: 'harbour-at-six@8', wrong })
    const left = '- and 8 more, of harbour-at-six@7, @6, @5, @4, @3, harbour-at-six-2@1, '
    expect((await told({ of: HARBOURS })).slice(-2)).toEqual([
      `${left}harbour-at-six@2 and @1`,
      ALONE,
    ])
  })

  it('tells what they said of a version that was thrown away, and of no other piece', async () => {
    const works = markedWorks()
    const first = studio(hostOf({ works }))
    await first.made(HARBOUR.title, HARBOUR)
    await first.hears({ of: OF, said: 'The first.' })
    // The same folder after all in it was thrown away, and something else was made by that title.
    const its = studio({ ...first.host, works: markedWorks() })
    await its.made(HARBOUR.title, HARBOUR, { document: { title: HARBOUR.title, is: 'new' } })
    await its.made('Rain')
    await its.hears({ of: 'rain@1', said: 'Wet.' })
    const gone = [SO_FAR, `- 2026-12-15, of ${OF} (thrown away since): "The first."`]
    expect(await its.told({ of: HARBOURS })).toEqual([`Nothing was said of ${OF} yet.`, ...gone])
    await its.hears({ of: OF, said: 'The new one.' })
    expect(await its.told({ of: HARBOURS })).toEqual([
      ...[SO_FAR, `- 2026-12-17, of ${OF}: "The new one."`],
      gone[1],
    ])
    // Nor is one in another folder this one.
    const other = studio({ ...first.host, works: markedWorks('another-folder') })
    await other.made(HARBOUR.title, HARBOUR, { document: { title: HARBOUR.title, is: 'other' } })
    await other.made(HARBOUR.title, HARBOUR, { document: { title: HARBOUR.title, is: 'later' } })
    expect(await other.told({ of: HARBOURS })).toEqual([UNSAID])
  })

  it('leads to what they said of one version also where that is not here any more', async () => {
    const first = await versions(2)
    const later = 'harbour-at-six@2'
    await first.reel({ ...REEL, of: later })
    await first.hears({ of: later, wrong: ['the lead is dull'] })
    await first.hears({ of: NAME, no: [2] })
    const all = [
      `What they said of ${later} (thrown away since) so far, the newest first:`,
      `- 2026-12-16, of ${NAME}, cut from ${later} (thrown away since): No at: 2 (narrow at 3.0 s).`,
      '- 2026-12-15: Wrong: "the lead is dull".',
    ]
    // The same folder with nothing in it any more, and then with one version of something of that title.
    const its = studio({ ...first.host, works: markedWorks() })
    expect(await its.told({ of: later })).toEqual(all)
    await its.made(HARBOUR.title, HARBOUR, { document: { title: HARBOUR.title, is: 'new' } })
    expect(await its.told({ of: later })).toEqual(all)
    // Nothing can be kept of it, and what nothing was said of is not there.
    const missing = `"${HARBOURS}" has no version 2. It has version 1. Nearest: ${OF}.`
    expect(await its.turnedDown({ of: later, said: 'And now?' })).toEqual([missing])
    expect((await its.call({ of: 'harbour-at-six@3' })).text).toBe(
      `Nothing was said of "harbour-at-six@3". "${HARBOURS}" has no version 3. It has version 1. Nearest: ${OF}.`,
    )
    // In another folder it is told as well, and nobody says there that it was thrown away.
    const other = studio({ ...first.host, works: markedWorks('another-folder') })
    const since = ' (thrown away since)'
    expect(await other.told({ of: later })).toEqual([
      `${later} is not in this folder.`,
      ...all.map((line) => line.replaceAll(since, '')),
    ])
    expect(await other.turnedDown({ of: later, said: 'And now?' })).toEqual([
      `There is nothing named "${later}": nothing has been made yet.`,
    ])
  })

  it('tells all of that whole, however much it is', async () => {
    const first = await versions(1)
    const words = [1, 2, 3].map((n) => `${n} ${'and on it goes '.repeat(120).trim()}`)
    for (const said of words) await first.hears({ of: OF, said })
    const its = studio({ ...first.host, works: markedWorks() })
    const [, ...lines] = await its.told({ of: OF })
    expect(lines).toEqual(words.map((said, n) => `- 2026-12-1${5 + n}: "${said}"`).reverse())
  })

  it('tells the same once all versions of it were thrown away', async () => {
    const first = await versions(2)
    await first.hears({ of: OF, said: 'Late.', wrong: ['the claps are late'] })
    await first.hears({ of: 'harbour-at-six@2', wrong: ['the lead is dull'] })
    await first.reel()
    await first.hears({ of: NAME, no: [2] })
    const its = studio({ ...first.host, works: markedWorks() })
    const lines = (since: string, ...more: readonly string[]): readonly string[] => [
      OWN,
      `- "the lead is dull" of ${HARBOURS}, last said of harbour-at-six@2${since}`,
      `- "the claps are late" of ${HARBOURS}, last said of ${OF}, not said again of harbour-at-six@2${since}`,
      ...more,
      SO_FAR,
      `- 2026-12-17, of ${NAME}, cut from ${OF} (thrown away since): No at: 2 (narrow at 3.0 s).`,
      '- 2026-12-16, of harbour-at-six@2 (thrown away since): Wrong: "the lead is dull".',
      `- 2026-12-15, of ${OF} (thrown away since): "Late." Wrong: "the claps are late".`,
    ]
    const SILENT = 'Not said again means they were silent on it, and not that it is mended.'
    const ONLY = 'Only their own word takes one off.'
    const all = lines('', `${SILENT} ${ONLY}`)
    for (const of of [HARBOURS, 'Harbour at six']) expect(await its.told({ of })).toEqual(all)
    expect(await its.told({ of: 'reel-of-harbour-at-six' })).toEqual([
      'What they said of reel-of-harbour-at-six so far, the newest first:',
      `- 2026-12-17, of ${NAME}, cut from ${OF} (thrown away since): No at: 2 (narrow at 3.0 s).`,
    ])
    // Nothing can be kept of it, and what nobody spoke of by that very name is not there.
    const missing = /^There is nothing named/
    expect((await its.turnedDown({ of: HARBOURS, said: 'And now?' }))[0]).toMatch(missing)
    for (const of of ['harbour-at-six-2', 'Rain', 'harbour']) {
      expect((await its.call({ of })).text).toBe(
        `Nothing was said of "${of}". There is nothing named "${of}": nothing has been made yet.`,
      )
    }
    // A later one of the same title under another name changes nothing in that.
    await its.made('Harbour at six 3', HARBOUR)
    const LOOK =
      'A render since may not have it any more: look at what is different there before you change anything for it.'
    expect(await its.told({ of: HARBOURS })).toEqual(
      lines(', 1 render since', `${SILENT} ${LOOK} ${ONLY}`),
    )
    // What they called fine in any of them stands no more.
    await first.hears({ of: 'harbour-at-six@2', fine: ['the claps are late'] })
    const now = await its.told({ of: HARBOURS })
    expect(now.slice(0, now.indexOf(SO_FAR))).toEqual([
      ...[
        OWN,
        `- "the lead is dull" of ${HARBOURS}, last said of harbour-at-six@2, 1 render since`,
      ],
      `${LOOK} ${ONLY}`,
    ])
  })

  it('tells what they said of the one here and of the one that had its number before', async () => {
    const first = await versions(2)
    const [later, LONG] = ['harbour-at-six@2', 'and on it goes '.repeat(20).trim()]
    await first.hears({ of: OF, liked: ['the lead'] })
    await first.hears({ of: later, said: LONG, wrong: ['the claps are late'] })
    // The same folder after the second was thrown away and another one was made.
    const its = studio({ ...first.host, works: markedWorks() })
    await its.made(HARBOUR.title, HARBOUR, { document: { title: HARBOUR.title, count: 1 } })
    await its.made(HARBOUR.title, HARBOUR, { document: { title: HARBOUR.title, is: 'new' } })
    const gone = [
      `What they said of ${later} (thrown away since) so far, the newest first:`,
      `- 2026-12-16: "${LONG}" Wrong: "the claps are late".`,
    ]
    // Nothing was said of the one here, so what they said of the others stands above that.
    expect(await its.told({ of: later })).toEqual([
      `Nothing was said of ${later} yet.`,
      ...[OWN, `- "the claps are late" of ${HARBOURS}, last said of ${later}, 1 render since`],
      expect.stringMatching(/^A render since .* Only their own word takes one off\.$/),
      ...[SO_FAR, `- 2026-12-15, of ${OF}: They liked: "the lead".`, ...gone],
    ])
    await its.hears({ of: later, said: 'The new one.' })
    expect(await its.told({ of: later })).toEqual([
      `What they said of ${later} so far, the newest first:`,
      '- 2026-12-17: "The new one."',
      'Send their words in "said", what was wrong in "wrong" and what they liked in "liked".',
      ...gone,
    ])
    // The name of the piece has both in one list, and the words cut short.
    expect((await its.told({ of: HARBOURS })).slice(-5)).toEqual([
      ...[SO_FAR, `- 2026-12-17, of ${later}: "The new one."`],
      expect.stringMatching(/^- 2026-12-16, of harbour-at-six@2 \(thrown away since\): .*\.\.\." /),
      ...[`- 2026-12-15, of ${OF}: They liked: "the lead".`, ALONE],
    ])
  })

  it('tells it also where what had that number was of another kind', async () => {
    const first = studio()
    await first.made('Rain', report('Rain', { piece: undefined }), { kind: 'sound' })
    await first.hears({ of: 'rain@1', said: 'Wet.' })
    const its = studio({ ...first.host, works: markedWorks() })
    await its.made('Rain', report('Rain'), { document: { title: 'Rain', is: 'new' } })
    expect(await its.told({ of: 'rain@1' })).toEqual([
      'Nothing was said of rain@1 yet.',
      'What they said of rain@1 (thrown away since) so far, the newest first:',
      '- 2026-12-15: "Wet."',
    ])
  })

  it('tells of a blind reel that was thrown away what its places were, once that was told', async () => {
    const first = await evening()
    const gone = (): Promise<string[]> =>
      studio({ ...first.host, works: markedWorks() }).told({ of: NAME })
    const head = `What they said of ${NAME} (thrown away since) so far, the newest first:`
    const from = `, cut from ${OF} (thrown away since)`
    await first.hears({ of: NAME, yes: [2] })
    expect(await gone()).toEqual([head, `- 2026-12-15${from}: Yes at: 2.`])
    await first.hears({ of: NAME, yes: [3], no: [1] })
    expect(await gone()).toEqual([
      head,
      `- 2026-12-16${from}: Yes at: 3 (hidden_part at 30.0 s). No at: 1 (clean at 0:08, bridge, bar 3).`,
      `- 2026-12-15${from}: Yes at: 2 (spoilt on purpose).`,
    ])
  })

  it('tells what a blind reel was answered, and nothing of what its places are before that is told', async () => {
    const { hears, told, made } = await evening()
    await made(HARBOUR.title, HARBOUR)
    await hears({ of: NAME, yes: [2] })
    expect(await told({ of: HARBOURS })).toEqual([
      ...['Nothing was said of harbour-at-six@2 yet.', SO_FAR],
      `- 2026-12-15, of ${NAME}, cut from ${OF}: Yes at: 2.`,
    ])
  })
})

describe('the name of what is no piece with nothing else', () => {
  it('tells the same of a sound, a trial and the reels of something', async () => {
    const { hears, told, made, trial, reel } = await versions(1)
    const audio = [1, 2].map((number) => soundOf(number))
    for (let n = 0; n < 2; n += 1) {
      await made('Steps', report('Steps', { piece: undefined }), { kind: 'sound', audio })
      await trial(TRIAL)
      await reel({ ...REEL, places: REEL.places.slice(n) })
    }
    await hears({ of: 'steps@1-2', wrong: ['it clicks'] })
    await hears({ of: 'trial-of-chords@2', liked: ['1'] })
    await hears({ of: NAME, no: [1] })
    await hears({ of: 'reel-of-harbour-at-six@2', no: [2] })
    expect(await told({ of: 'steps' })).toEqual([
      'Nothing was said of steps@2 yet.',
      'What they said of steps so far, the newest first:',
      '- 2026-12-15, of steps@1-2: Wrong: "it clicks".',
    ])
    // So does another variation, of which nothing was.
    expect((await told({ of: 'steps@1-1' })).slice(0, 2)).toEqual([
      'Nothing was said of steps@1-1 yet.',
      'What they said of steps so far, the newest first:',
    ])
    expect(await told({ of: 'trial-of-chords' })).toEqual([
      'What they said of trial-of-chords so far, the newest first:',
      '- 2026-12-16, of trial-of-chords@2: They liked as chords: 1, "Felt Piano".',
    ])
    expect(await told({ of: 'reel-of-harbour-at-six' })).toEqual([
      'What they said of reel-of-harbour-at-six so far, the newest first:',
      `- 2026-12-18, of reel-of-harbour-at-six@2, cut from ${OF}: No at: 2 (narrow at 3.0 s).`,
      `- 2026-12-17, of ${NAME}, cut from ${OF}: No at: 1 (hidden_part of "bass" at 0:12, bridge, bar 5).`,
    ])
  })

  it('tells of both where a piece and a sound have one title', async () => {
    const { hears, told, made } = studio()
    await made('Rain', report('Rain', { piece: undefined }), { kind: 'sound' })
    await made('Rain')
    await hears({ of: 'rain@1', said: 'The drops.' })
    await hears({ of: 'rain-2@1', wrong: ['it drags'] })
    const all = [
      OWN,
      '- "it drags" of rain, last said of rain-2@1',
      'Only their own word takes one off.',
      'What they said of rain so far, the newest first:',
      '- 2026-12-16, of rain-2@1: Wrong: "it drags".',
      '- 2026-12-15, of rain@1: "The drops."',
    ]
    expect(await told({ of: 'Rain' })).toEqual(all)
  })
})

it('says of a file and of a sound of the library that a reel of it goes by its own name', async () => {
  const { call, hears, told, reel } = studio()
  const digest = 'lib:aaaabbbbcccc'
  for (const of of ['/home/ada/Their song.wav', digest]) {
    const { name } = await reel({ ...REEL, title: 'A reel', of, cutFrom: { kind: 'file', digest } })
    await hears({ of: name, no: [1] })
    // It can lie there as it did, so nobody says that it is gone.
    const { text, failed } = await call({ of })
    expect(failed).toBe(true)
    expect(text).toMatch(/^"of" is something that was made here, by its name/)
    expect((await told({ of: name }))[0]).toBe(
      `What they said of ${name} so far, the newest first:`,
    )
  }
})

// --- A version that is only looked at ---------------------------------------------------------------------------

describe('a version of a piece that is only looked at', () => {
  const PLAIN = report('Harbour at six')
  const ASKS = 'nobody has heard it. Ask the person to listen before you change more.'
  const FIRST =
    'nobody has heard it. See that what they called wrong before is mended, then ask the person to listen.'

  async function played(count: number, its = PLAIN) {
    const all = studio()
    for (let n = 0; n < count; n += 1) await all.made(HARBOUR.title, its)
    const look = async (of = HARBOURS): Promise<string[]> => {
      const { text } = await callTool(makeMusic, { from: of }, all.host)
      return text.split('\n')
    }
    const measured = async (args: JsonObject = { of: HARBOURS }): Promise<string[]> => {
      const { text } = await callTool(measureAudio, args, all.host)
      return text.split('\n')
    }
    return { ...all, look, measured }
  }
  /** What stands before the report. */
  const above = (lines: readonly string[]): string[] => {
    const from = lines.findIndex((line) => line.startsWith('What they '))
    return from < 0
      ? []
      : lines.slice(
          from,
          lines.findIndex((line) => line.startsWith('Harbour at six: ')),
        )
  }

  it('tells what they called wrong in the piece and stand by, and ends with that', async () => {
    const { hears, look, measured } = await played(2)
    const plain = [await look(), await measured()]
    for (const lines of plain) {
      expect(above(lines)).toEqual([])
      expect(lines.at(-1)).toContain(ASKS)
    }
    await hears({ of: OF, said: 'Hm.', wrong: ['the claps are late'], liked: ['the bass'] })
    const open = [
      OWN,
      `- "the claps are late" of harbour-at-six, last said of ${OF}, 1 render since`,
      'Nothing here measures what has no figure beside it, so act on their words. A render since may not have it any more: look at what is different there before you change anything for it. Only their own word takes one off. keep_verdict with a name in "of" tells all they said of it.',
      '',
    ]
    for (const [n, lines] of [await look(), await measured()].entries()) {
      expect(above(lines)).toEqual(open)
      expect(lines.at(-1)).toContain(FIRST)
      // All else is as it was.
      const [from] = [lines.indexOf(OWN)]
      const rest = [...lines.slice(0, from), ...lines.slice(from + open.length)]
      expect(rest.slice(0, -1).join('\n').trim().replace(/\n\n+/g, '\n')).toBe(
        plain[n].slice(0, -1).join('\n').trim().replace(/\n\n+/g, '\n'),
      )
    }
  })

  it('ends with that as well where something in it is worth a look', async () => {
    const dry = { remarks: [{ code: 'dry', said: 'it is dry' }] } as const
    const { hears, look } = await played(2, report('Harbour at six', dry))
    expect((await look()).at(-1)).toContain('Ask the person to listen, and say what is above.')
    await hears({ of: OF, said: 'Hm.', wrong: ['the claps are late'] })
    expect((await look()).at(-1)).toContain(FIRST)
  })

  it('is told what was said of that very version in the last line alone', async () => {
    const { hears, look, measured } = await played(2)
    await hears({ of: OF, wrong: ['the claps are late'] })
    await hears({ of: 'harbour-at-six@2', wrong: ['the lead is dull'] })
    for (const lines of [await look(), await measured()]) {
      expect(above(lines).slice(0, 2)).toEqual([
        OWN,
        `- "the claps are late" of harbour-at-six, last said of ${OF}, not said again of harbour-at-six@2, 1 render since`,
      ])
      expect(lines.join('\n').split('the lead is dull').length).toBe(2)
      expect(lines.at(-1)).toMatch(
        /^The person heard this on 2026-12-16\. Wrong: "the lead is dull"\./,
      )
    }
    // Of the one before nothing else is open but what was said of a later one.
    const [, line] = above(await look(OF))
    expect(line).toMatch(/^- "the lead is dull" of harbour-at-six, last said of harbour-at-six@2/)
  })

  it.each<[string, JsonObject, number]>([
    ['four short ones', { wrong: ['it is dull', 'it drags', 'it hums', 'the end is silly'] }, 4],
    ['five of them', { wrong: ['it is dull', 'it drags', 'it hums', 'it ends', 'it clicks'] }, 3],
    [
      'three long ones',
      {
        said: 'Nice start, but the strings are too loud at the end and the claps are late.',
        wrong: [1, 2, 3].map((n) => `${n} is odd in the bridge, and more so later on`),
      },
      2,
    ],
    [
      'five of them, beside four things that they liked',
      {
        wrong: ['it is dull', 'it drags', 'it hums', 'it ends', 'it clicks'],
        liked: ['a', 'b', 'c', 'd'],
      },
      3,
    ],
    // Each part of one entry is a thing by itself in that line.
    ['two parts in one', { wrong: ['it is dull', 'it drags', 'hidden_part: bass, lead'] }, 3],
    ['one that it names in part', { wrong: ['it hums', 'a', 'b', 'hidden_part: bass, lead'] }, 3],
    ['the same with one part', { wrong: ['it hums', 'a', 'hidden_part: bass, lead', 'b'] }, 2],
  ])('is told above what its last line only counts, of %s', async (_, said, named) => {
    const { hears, look, measured } = await played(1)
    await hears({ of: OF, ...said })
    const left = (said.wrong as string[]).slice(named)
    for (const lines of [await look(), await measured()]) {
      const told = above(lines).filter((line) => line.startsWith('- '))
      expect(told.map((line) => /^- "(.*?)" of /.exec(line)?.[1])).toEqual(left)
      expect(above(lines).slice(0, 1)).toEqual(left.length > 0 ? [OWN] : [])
    }
  })

  it('is told above all of it where its last line says no more than how much that is', async () => {
    const { made, hears, look } = await played(0)
    const title = 'A song about the harbour at seven in the morning'
    const { name } = await made(title, report(title))
    const wrong = ['one', 'two'].map((word) => `${word} ${'"'.repeat(48)}`)
    await hears({ of: name, said: 'a b '.repeat(90), wrong })
    const lines = await look(name)
    expect(lines.at(-1)).toContain('Wrong: 2 things.')
    expect(lines.filter((line) => /^- "(one|two) .* last said of /.test(line))).toHaveLength(2)
  })

  it('is told once what they said of it and of one that was made later', async () => {
    const { hears, look, measured } = await played(2)
    for (const of of [OF, 'harbour-at-six@2']) await hears({ of, wrong: ['the claps are late'] })
    for (const lines of [await look(OF), await measured({ of: OF })]) {
      expect(above(lines)).toEqual([])
      expect(lines.at(-1)).toContain('Wrong: "the claps are late".')
    }
  })

  it('is told above what they said of its name where nobody knows any more which one had that then', async () => {
    const { host, hears, look, measured } = await played(1)
    await hears({ of: OF, wrong: ['the claps are late'] })
    // As words are kept that came with the answers to a reel whose piece was gone.
    const unknown = ({ digest: _, ...rest }: JsonObject): JsonObject => rest
    for (const { name, record } of (await host.records?.all('verdicts')) ?? []) {
      await host.records?.keep('verdicts', name, unknown(record))
    }
    for (const lines of [await look(OF), await measured({ of: OF })]) {
      expect(above(lines)[1]).toBe(`- "the claps are late" of harbour-at-six, last said of ${OF}`)
      expect(lines.at(-1)).not.toContain('the claps are late')
    }
  })

  it('is told above what was said of another one that had its number, which that line does not say', async () => {
    const first = await played(1)
    await first.hears({ of: OF, wrong: ['the claps are late'] })
    // The same folder, in which that one was thrown away and another one made.
    const its = studio({ ...first.host, works: markedWorks() })
    await its.made(HARBOUR.title, PLAIN, { document: { title: HARBOUR.title, is: 'new' } })
    const { text } = await callTool(makeMusic, { from: HARBOURS }, its.host)
    expect(above(text.split('\n'))[1]).toBe(
      `- "the claps are late" of harbour-at-six, last said of ${OF}, 1 render since`,
    )
    expect(text).toContain('nobody has heard it.')
  })

  it('is told what they said yes to in a reel of it, which its last line does not say', async () => {
    const remarks = [{ ...NARROW, at: [{ seconds: 3 }] }]
    const { hears, look, reel } = await played(1, report(HARBOUR.title, { remarks }))
    await reel({ ...REEL, places: [REEL.places[1]] })
    await hears({ of: NAME, yes: [2] })
    const lines = await look()
    expect(above(lines)[1]).toBe(
      `- narrow of harbour-at-six, last said of ${OF} in a reel, at 3.0 s`,
    )
    expect(lines.at(-1)).toMatch(
      /^The person heard places of this, last in reel-of-harbour-at-six@1 /,
    )
  })

  it('is told their words that came with the answers to a reel of it, which its last line does not say either', async () => {
    const remarks = [{ ...NARROW, at: [{ seconds: 3 }] }]
    const { hears, look, measured, reel } = await played(1, report(HARBOUR.title, { remarks }))
    await reel({ ...REEL, places: [REEL.places[1]] })
    await hears({ of: NAME, no: [2], wrong: ['the claps are late'] })
    const last = `last said of ${OF}`
    for (const lines of [await look(), await measured()]) {
      expect(above(lines)[1]).toBe(`- "the claps are late" of harbour-at-six, ${last}`)
      expect(lines.at(-1)).toContain('said nothing of harbour-at-six@1 itself yet')
    }
    // Said again of the version by its own name it is in that line, and is told once.
    await hears({ of: OF, wrong: ['the claps are late'] })
    for (const lines of [await look(), await measured()]) {
      expect(above(lines)).toEqual([])
      expect(lines.at(-1)).toContain('Wrong: "the claps are late".')
    }
  })

  it('is told of their words how those are to be taken only where it has any', async () => {
    const { hears, look, measured, blindReel } = await played(1)
    await blindReel()
    await hears({ of: NAME, yes: [1, 2], no: [3] })
    for (const lines of [await look(), await measured()]) {
      expect(above(lines)).toEqual([
        OWN,
        `- In a blind reel of ${OF} they heard something wrong at 0:08 (bridge, bar 3), where the report says nothing`,
        'In a blind reel nobody asks what it is that they hear: ask them. Only their own word takes one off. keep_verdict with a name in "of" tells all they said of it.',
        '',
      ])
    }
  })

  it('names the piece as what to ask for where they said it of several versions', async () => {
    const { hears, look } = await played(3)
    await hears({ of: OF, wrong: ['the claps are late'] })
    await hears({ of: 'harbour-at-six@2', wrong: ['the lead is dull'] })
    expect(above(await look()).at(-2)).toContain(
      'keep_verdict with a name in "of", such as "harbour-at-six", tells all they said of it.',
    )
  })

  it('still ends with the problems of its report where it has any', async () => {
    const { hears, look } = await played(2, HARBOUR)
    await hears({ of: OF, wrong: ['the claps are late'] })
    const lines = await look()
    expect(above(lines)[0]).toBe(OWN)
    expect(lines.at(-1)).toMatch(
      /nobody has heard it\. Answer the problems, in three rounds at most/,
    )
  })

  it('is told nothing of what is of other pieces, of trials or of a stretch', async () => {
    const { made, hears, look, measured, trial } = await played(2)
    await made('Rain')
    await trial()
    await hears({ of: 'rain@1', wrong: ['it drags'], liked: ['the drops'] })
    await hears({ of: 'trial-of-chords@1', wrong: ['1'] })
    await hears({ of: OF, liked: ['the bass'] })
    for (const lines of [await look(), await measured()]) {
      expect(above(lines)).toEqual([])
      expect(lines.at(-1)).toContain(ASKS)
    }
    await hears({ of: OF, wrong: ['the claps are late'] })
    const stretch = await measured({ of: HARBOURS, from: 0, to: 0.05 })
    expect(stretch.join()).not.toContain('What they called wrong')
  })
})
