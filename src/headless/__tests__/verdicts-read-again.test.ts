// What a person said, read again on another day: a blind reel that is settled,
// and what they heard in it, as whoever makes the piece again is told that.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type ReelRecord, type ReelTruth } from '../listening/kept'
import { readAssetsFromSource } from './support'
import { markedWorks } from './tools-support'
import { BLIND, HARBOUR, NAME, studio, TRUTH } from './verdicts-support'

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
    const lines = (await before(HARBOUR.title)).split('\n')
    const from = lines.indexOf(OWN) + 1
    if (from === 0) return []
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
    expect(await its.lessons()).toEqual([])
    expect((await its.told({})).join()).not.toMatch(/lesson|hidden_part/)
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
    expect(await own(its)).toEqual([`- hidden_part of strings, last said of ${OF} in a reel`])
  })

  it('names two places at most, the newest first, and counts the others', async () => {
    const at = (seconds: number): ReelTruth => ({ number: 0, what: 'clean', at: { seconds } })
    const its = await evening({
      ...TRUTH,
      truth: [at(8), SPOILT, FOUND, at(75)].map((place, n) => ({ ...place, number: n + 1 })),
    })
    await its.hears({ of: NAME, yes: [2, 4] })
    await its.hears({ of: NAME, yes: [1, 3] })
    expect(await own(its)).toEqual([
      ...[heard('8.0 s', 'nothing'), AT_FOUND, '- and 1 more such place'],
    ])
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
