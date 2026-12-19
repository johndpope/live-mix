// What whoever goes on from one version is told of what they said of another one.
// Versions are not all made from the last: somebody goes back to an older one, and
// makes two from the same. What was changed in a version is in those alone that
// were made from it. So what a line says of the renders since goes by what each
// was changed from, and not by when it was made.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { keepVerdict } from '../tools/keep-verdict'
import { makeMusic } from '../tools/make-music'
import { measureAudio } from '../tools/measure-audio'
import { digestOfDocument } from '../tools/records'
import { callTool, type HeadlessTool } from '../tools/tool'
import { type FoundWork } from '../tools/works'
import { readAssetsFromSource } from './support'
import { hostOf, markedWorks } from './tools-support'
import { BLIND, HARBOUR, NAME, REEL, report, studio, TRUTH } from './verdicts-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const OWN = 'What they called wrong in this piece before:'
const APART = 'which this one is not made from'
/** What is said once below the lines, where one of them has what it explains. */
const NOT_IN_IT = 'What was changed after a version that this one is not made from is not in it.'
const MAY_NOT = 'A render since may not have it any more: '

const TITLE = 'Harbour at six'
const at = (version: number, name = 'harbour-at-six'): string => `${name}@${version}`

/** A piece as it is kept once it was read. Its tempo tells it from any other. */
const pieceOf = (tempo: number, title = TITLE): JsonObject => ({
  ...{ format: 1, seed: 1, title, tempo, parts: { keys: { sound: 'felt-piano' } } },
  sections: { A: { bars: 1, play: { keys: 'C4:4' } } },
})

/**
 * Versions of one piece in the order in which they were made, each with the one
 * that it was changed from, or 0 where it was written whole. All of them are there
 * before anybody hears one. The first is at this tempo, and each at another one.
 */
async function versionsFrom(from: readonly number[], its = studio(), tempo = 60) {
  for (const [n, version] of from.entries()) {
    const more = version === 0 ? {} : { from: at(version) }
    await its.made(TITLE, report(TITLE), { document: pieceOf(tempo + n), ...more })
  }
  const answer = async (tool: HeadlessTool, args: JsonObject): Promise<string[]> => {
    const { text, failed } = await callTool(tool, args, its.host)
    if (failed) throw new Error(text)
    return text.split('\n')
  }
  /** The lines on this piece with what stands below them, for whoever makes the next one from a version. */
  const nextFrom = async (version: string, change: JsonObject = { tempo: 200 }) => {
    const lines = await answer(makeMusic, { from: version, change, check: true })
    const first = lines.indexOf(OWN) + 1
    if (first === 0) return { own: [], below: '' }
    const last = lines.findIndex((line, n) => n >= first && !line.startsWith('- '))
    return { own: lines.slice(first, last), below: lines[last] }
  }
  return { ...its, its, answer, nextFrom }
}

/** Ten versions, each from the one before. The next is from the first again, and two are from the twelfth. */
const EVENING = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 1, 10, 12, 12, 14]

describe('the renders since they said something of a version', () => {
  const BORING = '- "the bass is boring" of harbour-at-six, last said of harbour-at-six@10'
  const SOFT = '- "the kick is soft" of harbour-at-six, last said of harbour-at-six@14'
  const SILENT = ', not said again of harbour-at-six@14'

  const evening = async () => {
    const its = await versionsFrom(EVENING)
    await its.hears({ of: at(10), wrong: ['the bass is boring'] })
    await its.hears({ of: at(14), wrong: ['the kick is soft'] })
    return its
  }

  it('are those on the way to the one that the next is made from', async () => {
    const { nextFrom } = await evening()
    expect((await nextFrom(at(14))).own).toEqual([SOFT, `${BORING}${SILENT}, 2 renders since`])
    expect((await nextFrom(at(15))).own).toEqual([
      `${SOFT}, 1 render since`,
      `${BORING}${SILENT}, 3 renders since`,
    ])
    // Another one was made from the twelfth as well, and what is in that is not in this one.
    expect((await nextFrom(at(12))).own).toEqual([
      `${BORING}${SILENT}, 1 render since`,
      `${SOFT}, ${APART}`,
    ])
  })

  it('are counted from one that was written whole as from the one before it', async () => {
    const { nextFrom, hears } = await versionsFrom([0, 1, 1, 0])
    await hears({ of: at(1), wrong: ['the bass is boring'] })
    await hears({ of: at(2), wrong: ['the kick is soft'] })
    const said = 'of harbour-at-six, last said of harbour-at-six'
    expect((await nextFrom(at(4))).own).toEqual([
      `- "the bass is boring" ${said}@1, not said again of harbour-at-six@2, 2 renders since`,
      `- "the kick is soft" ${said}@2, ${APART}`,
    ])
  })

  it('are none where the next is made from that very version, whatever was made of it since', async () => {
    const { nextFrom, hears } = await versionsFrom([0, 1, 1])
    await hears({ of: at(1), wrong: ['the last chord is late'] })
    const { own, below } = await nextFrom(at(1))
    expect(own).toEqual([
      '- "the last chord is late" of harbour-at-six, last said of harbour-at-six@1',
    ])
    expect(below).not.toMatch(/since|made from/)
  })

  it('are not told of a version that the next is not made from, which is said in their place', async () => {
    const { nextFrom } = await evening()
    for (const older of [1, 9, 11]) {
      const { own, below } = await nextFrom(at(older))
      expect(own).toEqual([`${SOFT}, ${APART}`, `${BORING}, ${APART}${SILENT}`])
      expect(below.split(NOT_IN_IT)).toHaveLength(2)
      expect(below).not.toContain(MAY_NOT)
    }
  })

  it('are explained only where a line has them, and so is what the next is not made from', async () => {
    const { nextFrom } = await evening()
    const both = (await nextFrom(at(13))).below
    expect([both.includes(NOT_IN_IT), both.includes(MAY_NOT)]).toEqual([true, true])
    const counted = (await nextFrom(at(15))).below
    expect([counted.includes(NOT_IN_IT), counted.includes(MAY_NOT)]).toEqual([false, true])
  })

  it('are the same to whoever looks at a version, measures it, or asks what they said of it', async () => {
    const { answer, nextFrom } = await evening()
    for (const version of [at(1), at(12), at(15)]) {
      const { own } = await nextFrom(version)
      expect(await answer(makeMusic, { from: version })).toEqual(expect.arrayContaining(own))
      expect(await answer(measureAudio, { of: version })).toEqual(expect.arrayContaining(own))
      expect(await answer(keepVerdict, { of: version })).toEqual(expect.arrayContaining(own))
    }
  })

  it('are counted for a draft and for a whole one from the version that these go on from', async () => {
    const { answer, nextFrom, before } = await evening()
    const { own } = await nextFrom(at(12))
    await answer(makeMusic, { from: at(12), change: { tempo: 90 }, check: true })
    expect((await nextFrom('harbour-at-six@draft')).own).toEqual(own)
    const piece = pieceOf(90)
    const beside = await answer(makeMusic, { from: at(12), piece, check: true })
    expect(beside).toEqual(expect.arrayContaining(own))
    // Whoever sends one with nothing beside it has the newest in front of them.
    expect((await before(TITLE)).split('\n')).toEqual(
      expect.arrayContaining((await nextFrom(at(15))).own),
    )
  })

  it('are those made later to whoever asks by the title alone, which starts from none of them', async () => {
    const { hears, told, made } = await versionsFrom([0, 1, 1])
    await hears({ of: at(1), wrong: ['the bass is boring'] })
    await hears({ of: at(2), wrong: ['the kick is soft'] })
    const [said, silent] = ['of harbour-at-six, last said of harbour-at-six', 'not said again of']
    const ofTitle = await told({ of: 'harbour-at-six' })
    expect(ofTitle.slice(0, 4)).toEqual([
      ...['Nothing was said of harbour-at-six@3 yet.', OWN],
      `- "the kick is soft" ${said}@2, 1 render since`,
      `- "the bass is boring" ${said}@1, ${silent} harbour-at-six@2, 2 renders since`,
    ])
    expect(ofTitle.join(' ')).not.toMatch(/made from/)
    // By the name of the third it is on none that this one is made from.
    expect((await told({ of: at(3) })).join(' ')).toContain(`${said}@2, ${APART}`)
    // One of a set of numbered titles is in the same list, whichever of them is asked for.
    for (const title of ['Slow tide', 'Slow tide 2']) {
      await made(title, report(title), { document: pieceOf(90, title) })
    }
    await hears({ of: 'slow-tide-2@1', wrong: ['the end is silly'] })
    const line = '- "the end is silly" of slow-tide, last said of slow-tide-2@1'
    expect(await told({ of: 'slow-tide' })).toContain(line)
    expect(await told({ of: 'slow-tide@1' })).toContain(`${line}, ${APART}`)
  })

  it('are told of a place in a blind reel as well, behind the version that it was cut from', async () => {
    const { nextFrom, hears, blindReel } = await versionsFrom([0, 1, 1])
    await blindReel({ ...TRUTH, of: at(2) }, { ...BLIND, of: at(2) })
    await hears({ of: NAME, yes: [2, 3], no: [1] })
    const place = 'they heard something wrong at 30.0 s, where the report says hidden_part'
    const [reel, from] = [
      `- In a blind reel of ${at(2)}`,
      async (n: number) => (await nextFrom(at(n))).own,
    ]
    expect(await from(2)).toEqual([`${reel} ${place}`])
    expect(await from(3)).toEqual([`${reel}, ${APART}, ${place}`])
    expect((await nextFrom(at(3))).below).toContain(NOT_IN_IT)
  })
})

describe('what they said both of a version on the way and of a later one', () => {
  const LATE = 'the claps are late'
  const line = (last: number, what = `"${LATE}" of harbour-at-six`): string =>
    `- ${what}, last said of ${at(last)}`
  /** What stands behind that where the next is made from an earlier one that they had said it of. */
  const before = (earlier: number): string => `, ${APART}, and before that of ${at(earlier)}`
  /** What to ask for, where that is all of its versions. */
  const NAMED = 'keep_verdict with a name in "of", such as "harbour-at-six", tells all'

  it('is told of both, with the renders since the one that the next is made from', async () => {
    const { nextFrom, hears } = await versionsFrom([0, 1, 1, 3])
    for (const version of [1, 2]) await hears({ of: at(version), wrong: [LATE] })
    expect((await nextFrom(at(1))).own).toEqual([`${line(2)}${before(1)}`])
    expect((await nextFrom(at(3))).own).toEqual([`${line(2)}${before(1)}, 1 render since`])
    expect((await nextFrom(at(4))).own).toEqual([`${line(2)}${before(1)}, 2 renders since`])
    // The name of the piece leads to what was said of each of the two.
    const { below } = await nextFrom(at(3))
    for (const said of [NOT_IN_IT, MAY_NOT, NAMED]) expect(below).toContain(said)
  })

  it('is told of the last one alone where the next is made from that', async () => {
    const { nextFrom, hears } = await versionsFrom([0, 1, 2])
    for (const version of [1, 2]) await hears({ of: at(version), wrong: [LATE] })
    expect((await nextFrom(at(2))).own).toEqual([line(2)])
    const { own, below } = await nextFrom(at(3))
    expect(own).toEqual([`${line(2)}, 1 render since`])
    expect(below).not.toContain('such as')
  })

  it('is told of two of them at most, and of one where the next is made from none', async () => {
    const { nextFrom, hears } = await versionsFrom([0, 1, 2, 3, 3, 0, 5])
    const first = await versionsFrom([0, 1, 1, 1])
    for (const version of [1, 2, 3, 4]) await hears({ of: at(version), wrong: [LATE] })
    expect((await nextFrom(at(7))).own).toEqual([`${line(4)}${before(3)}, 2 renders since`])
    for (const version of [2, 3]) await first.hears({ of: at(version), wrong: [LATE] })
    for (const version of [1, 4]) {
      const { own, below } = await first.nextFrom(at(version))
      expect(own).toEqual([`${line(3)}, ${APART}`])
      expect(below).not.toContain('such as')
    }
  })

  it('is told of both also where the later one is of another title in a set', async () => {
    const { made, hears, nextFrom } = await versionsFrom([])
    for (const [title, from] of [['Slow tide'], ['Slow tide 2', 'slow-tide@1']]) {
      await made(title, report(title), { document: pieceOf(90, title), from })
    }
    for (const of of ['slow-tide@1', 'slow-tide-2@1']) await hears({ of, wrong: [LATE] })
    expect((await nextFrom('slow-tide@1')).own).toEqual([
      `- "${LATE}" of slow-tide, last said of slow-tide-2@1, ${APART}, and before that of slow-tide@1`,
    ])
  })

  it('is told with where it was in a reel of the later one, behind what is said of that', async () => {
    const { made, nextFrom, hears, reel } = await versionsFrom([])
    for (const [n, from] of [undefined, at(1), at(1)].entries()) {
      await made(TITLE, HARBOUR, { document: pieceOf(60 + n), from })
    }
    for (const version of [1, 2]) {
      const { name } = await reel({ ...REEL, of: at(version) })
      await hears({ of: name, yes: [1] })
    }
    const inReel = `${line(2, 'hidden_part of bass')}, ${APART}, in a reel, at 0:12 (bridge, bar 5)`
    expect((await nextFrom(at(1))).own).toEqual([`${inReel}, and before that of ${at(1)}`])
    await hears({ of: NAME, no: [1] })
    expect((await nextFrom(at(3))).own).toEqual([`${inReel}, in ${at(1)} they called it fine`])
  })

  it('is told of the earlier one for as long as it stands there', async () => {
    const { nextFrom, hears } = await versionsFrom([0, 1])
    for (const version of [1, 2]) await hears({ of: at(version), wrong: [LATE] })
    await hears({ of: at(1), fine: [LATE] })
    const fine = `in ${at(1)} they called it fine`
    expect((await nextFrom(at(1))).own).toEqual([`${line(2)}, ${APART}, ${fine}`])
  })

  it('is told in their better words where they put it so of the later one', async () => {
    const { nextFrom, hears, before: whole } = await versionsFrom([0, 1, 1])
    await hears({ of: at(1), wrong: [LATE] })
    await hears({ of: at(2), wrong: [`timing: ${LATE}`] })
    const better = line(2, `"timing: ${LATE}" of claps`)
    expect((await nextFrom(at(1))).own).toEqual([`${better}${before(1)}`])
    // One that is written whole has the newest before it, and that was made from the first as well.
    const both = `${better}${before(1)}, 1 render since`
    expect((await nextFrom(at(3))).own).toEqual([both])
    expect((await whole(TITLE)).split('\n')).toContain(both)
    await hears({ of: at(1), fine: [LATE] })
    expect((await nextFrom(at(1))).own[0]).not.toContain('before that')
  })
})

describe('what they took back of a version that the next one is not made from', () => {
  const CLAPS = 'the claps are late'
  const LATE = `- "${CLAPS}" of harbour-at-six, last said of ${at(1)}`
  const fineIn = (version: number): string => `, in ${at(version)} they called it fine`

  it('stands for what is made from the one that they had said it of, which that one has right', async () => {
    const { nextFrom, hears, answer } = await versionsFrom([0, 1, 1, 2, 3])
    const from = async (version: number) => (await nextFrom(at(version))).own
    await hears({ of: at(1), wrong: [CLAPS] })
    await hears({ of: at(2), fine: [CLAPS] })
    const third = `${LATE}${fineIn(2)}, 1 render since`
    expect(await from(1)).toEqual([`${LATE}${fineIn(2)}`])
    expect(await from(3)).toEqual([third])
    expect(await from(5)).toEqual([`${LATE}${fineIn(2)}, 2 renders since`])
    expect(await answer(makeMusic, { from: at(3) })).toContain(third)
    expect(await answer(measureAudio, { of: at(3) })).toContain(third)
    for (const version of [2, 4]) expect(await from(version)).toEqual([])
    // Once they call it fine on the way to it nothing stands.
    await hears({ of: at(3), fine: [CLAPS] })
    for (const version of [3, 5]) expect(await from(version)).toEqual([])
    expect(await from(1)).toEqual([`${LATE}${fineIn(3)}`])
  })

  it('is taken off by a word on that one, which is not told that it answers nothing', async () => {
    for (const [wrong, list, fine] of [
      [CLAPS, 'fine', CLAPS],
      ['hidden_part: bass', 'fine', 'hidden_part'],
      ['the ending', 'liked', 'the ending'],
    ]) {
      const { nextFrom, hears, answer } = await versionsFrom([0, 1, 1])
      await hears({ of: at(1), wrong: [wrong] })
      await hears({ of: at(2), [list]: [wrong] })
      expect((await nextFrom(at(3))).own).toHaveLength(1)
      expect(await answer(keepVerdict, { of: at(3), fine: [fine] })).toEqual([`Kept for ${at(3)}.`])
      expect((await nextFrom(at(3))).own).toEqual([])
    }
  })
})

describe('what they said of a title in a set, for what is made from one of its versions', () => {
  const [FIRST, LATER, NEXT] = ['slow-tide@1', 'slow-tide@2', 'slow-tide-2@1']
  const LATE = '"the claps are late" of slow-tide, last said of'

  /** Two that were made from the first: the second version of its title, and the next title of the set. */
  async function set() {
    const { its, answer } = await versionsFrom([])
    for (const [n, title] of ['Slow tide', 'Slow tide', 'Slow tide 2'].entries()) {
      const more = n === 0 ? {} : { from: FIRST }
      await its.made(title, report(title), { document: pieceOf(60 + n, title), ...more })
    }
    const told = async (from: string): Promise<string[]> => {
      const lines = await answer(makeMusic, { from, change: { tempo: 200 }, check: true })
      return lines.filter((line) => /^- .*slow-tide/.test(line))
    }
    return { ...its, told }
  }

  it('is wrong there as well, whatever they call fine in a later version of that title', async () => {
    const { hears, told } = await set()
    await hears({ of: FIRST, wrong: ['the claps are late'] })
    await hears({ of: LATER, fine: ['the claps are late'] })
    const line = `- ${LATE} ${FIRST}, in ${LATER} they called it fine`
    expect(await told(FIRST)).toEqual([line])
    expect(await told(NEXT)).toEqual([`${line}, 1 render since`])
    expect(await told(LATER)).toEqual([])
  })

  it('is to be kept there as well, whatever they call wrong in a later version of that title', async () => {
    const { hears, told } = await set()
    await hears({ of: FIRST, liked: ['the claps are late'] })
    await hears({ of: LATER, wrong: ['the claps are late'] })
    const liked = `- ${FIRST}: "the claps are late"`
    for (const from of [FIRST, NEXT]) {
      expect(await told(from)).toEqual([`- ${LATE} ${LATER}, ${APART}`, liked])
    }
    expect(await told(LATER)).toEqual([`- ${LATE} ${LATER}`])
  })
})

describe('what they heard in a blind reel of a version', () => {
  const LATE = `- "the claps are late" of harbour-at-six, last said of ${at(2)}`
  const place = (version: number, aside = ''): string =>
    `- In a blind reel of ${at(version)}${aside} they heard something wrong at 30.0 s, where the report says hidden_part`

  it('stands for what is made from that, whatever they said since of one that this has nothing of', async () => {
    const { nextFrom, hears, blindReel, answer, told } = await versionsFrom([0, 1, 1])
    await blindReel()
    await hears({ of: NAME, yes: [2, 3], no: [1] })
    await hears({ of: at(2), wrong: ['the claps are late'] })
    expect((await nextFrom(at(1))).own).toEqual([`${LATE}, ${APART}`, place(1)])
    expect((await nextFrom(at(3))).own).toEqual([
      ...[`${LATE}, ${APART}`, `${place(1)}, 1 render since`],
    ])
    expect(await answer(makeMusic, { from: at(1) })).toContain(place(1))
    expect(await answer(measureAudio, { of: at(1) })).toContain(place(1))
    // What they said of one that is made from it says how that is by now.
    expect((await nextFrom(at(2))).own).toEqual([LATE])
    expect((await told({ of: 'harbour-at-six' })).join(' ')).not.toContain('blind reel of')
    await hears({ of: at(3), said: 'Better.' })
    expect((await nextFrom(at(3))).own.join(' ')).not.toContain('blind reel')
    expect((await nextFrom(at(1))).own).toContain(place(1))
  })

  it('stands beside what they said of an older one, for what is made from that', async () => {
    const { nextFrom, hears, blindReel } = await versionsFrom([0, 1])
    await blindReel({ ...TRUTH, of: at(2) }, { ...BLIND, of: at(2) })
    await hears({ of: NAME, yes: [2, 3], no: [1] })
    await hears({ of: at(1), said: 'Lovely.' })
    expect((await nextFrom(at(1))).own).toEqual([place(2, `, ${APART},`)])
    // What they heard in that one itself stands before it.
    const name = 'reel-of-harbour-at-six@2'
    await blindReel({ ...TRUTH, name })
    await hears({ of: name, yes: [2, 3], no: [1] })
    expect((await nextFrom(at(1))).own).toEqual([place(1), place(2, `, ${APART},`)])
    // What is made from the later one has that as the last of all, and once.
    expect((await nextFrom(at(2))).own).toEqual([place(2)])
  })
})

describe('what they called wrong in more versions than there is room for', () => {
  const NAMES = ['bass', 'kick', 'choir', 'piano', 'snare', 'flute', 'harp', 'organ']
  const things = NAMES.map((name) => `the ${name} is odd`)
  const DULL = 'it is dull'

  it('is told first of what the next one is made from', async () => {
    const { nextFrom, hears } = await versionsFrom([0, 1])
    await hears({ of: at(1), wrong: [DULL, 'the end is silly'] })
    await hears({ of: at(2), wrong: [...things, DULL] })
    const own = (await nextFrom(at(1))).own.map((line) => line.replace(/ of .*, last said/, ''))
    expect(own).toEqual([
      `- "${DULL}" of ${at(2)}, ${APART}, and before that of ${at(1)}`,
      `- "the end is silly" of ${at(1)}, not said again of ${at(2)}`,
      ...things.slice(0, 6).map((words) => `- "${words}" of ${at(2)}, ${APART}`),
      '- and 2 more',
    ])
  })
})

describe('what they liked in a version', () => {
  /** What whoever makes the next one from a version is told of that. */
  const likedFrom = async (
    { answer }: Awaited<ReturnType<typeof versionsFrom>>,
    version: string,
  ): Promise<string[]> => {
    const lines = await answer(makeMusic, { from: version, change: { tempo: 200 }, check: true })
    const first = lines.indexOf('What they liked in this piece, to be kept:') + 1
    const last = lines.findIndex((line, n) => n >= first && !line.startsWith('- '))
    return first === 0 ? [] : lines.slice(first, last)
  }

  it('is told with that where the next one is not made from it, behind what is in this one', async () => {
    const its = await versionsFrom([0, 1, 1])
    await its.hears({ of: at(1), liked: ['the bass'] })
    await its.hears({ of: at(2), liked: ['the new ending'] })
    const [bass, ending] = [`- ${at(1)}: "the bass"`, `- ${at(2)}: "the new ending"`]
    expect(await likedFrom(its, at(2))).toEqual([ending, bass])
    for (const version of [at(1), at(3)]) {
      expect(await likedFrom(its, version)).toEqual([
        ...[bass, `- ${at(2)}, ${APART}: "the new ending"`],
      ])
    }
    // Said of both in the same words it is told of the one that this is made from.
    await its.hears({ of: at(2), liked: ['the bass'] })
    expect(await likedFrom(its, at(1))).toEqual([bass, `- ${at(2)}, ${APART}: "the new ending"`])
    // It stands behind that also where it was the first thing that they said.
    const other = await versionsFrom([0, 1, 1])
    await other.hears({ of: at(2), liked: ['the new ending'] })
    await other.hears({ of: at(1), liked: ['the bass'] })
    expect(await likedFrom(other, at(1))).toEqual([bass, `- ${at(2)}, ${APART}: "the new ending"`])
  })

  it('is told as one that was thrown away, also where what has its number counts as made from it', async () => {
    const { host, hears } = await versionsFrom([0, 1, 1, 3])
    await hears({ of: at(2), liked: ['the bells'] })
    await hears({ of: at(3), liked: ['the bass'] })
    await hears({ of: at(4), liked: ['the new ending'] })
    const bells = `- ${at(2)}, ${APART}: "the bells"`
    const ending = `- ${at(4)} (thrown away since)`
    for (const [from, lines] of [
      // One that was written whole counts as made from what had its number before it.
      [0, [`${ending}: "the new ending"`, bells]],
      [3, [bells, `${ending}, ${APART}: "the new ending"`]],
    ] as const) {
      const { its } = await versionsFrom([0, 1, 1], studio({ ...host, works: markedWorks() }))
      const now = await versionsFrom([from, 4], its, 90)
      for (const version of [at(4), at(5)]) {
        expect(await likedFrom(now, version)).toEqual([`- ${at(3)}: "the bass"`, ...lines])
      }
    }
  })

  it('is to be kept in what is made from it, whatever they call wrong in one that this has nothing of', async () => {
    const its = await versionsFrom([0, 1, 1])
    await its.hears({ of: at(1), liked: ['the slow start'] })
    await its.hears({ of: at(2), wrong: ['the slow start'] })
    for (const version of [at(1), at(3)]) {
      expect(await likedFrom(its, version)).toEqual([`- ${at(1)}: "the slow start"`])
    }
    expect(await likedFrom(its, at(2))).toEqual([])
  })
})

describe('what a change comes to that was made already', () => {
  const [DULL, LATE] = ['it is dull', 'the claps are late']
  /** The change that made the second version of the first, sent once more. */
  const AGAIN = { from: at(1), change: { tempo: 61 } }
  const SAME = `It is the same as ${at(2)}, so nothing was made.`
  const lineOf = (words: string, version: number): string =>
    `- "${words}" of harbour-at-six, last said of ${at(version)}`

  it('is told with what stands of that, and not as of what it was made from', async () => {
    const { answer, hears } = await versionsFrom([0, 1])
    await hears({ of: at(1), wrong: [DULL], liked: ['the start'] })
    await hears({ of: at(2), fine: [DULL], wrong: [LATE] })
    await answer(makeMusic, { ...AGAIN, check: true })
    const looked = await answer(makeMusic, { from: at(2) })
    // The draft that a check has kept is that same change.
    for (const args of [AGAIN, { from: 'harbour-at-six@draft' }]) {
      const lines = await answer(makeMusic, args)
      expect(lines[0]).toBe(SAME)
      expect(lines.at(-1)).toContain(`Wrong: "${LATE}".`)
      expect(lines.slice(1)).toEqual(looked.slice(1))
    }
  })

  it('has what they said of the one before with the render since', async () => {
    const { answer, hears } = await versionsFrom([0, 1])
    await hears({ of: at(1), wrong: [DULL] })
    const lines = await answer(makeMusic, AGAIN)
    expect(lines).toContain(`${lineOf(DULL, 1)}, 1 render since`)
    expect(lines).toEqual([SAME, ...(await answer(makeMusic, { from: at(2) })).slice(1)])
  })

  it('has what they said of other pieces as before', async () => {
    const { answer, hears, made } = await versionsFrom([0, 1])
    await made('Rain')
    await hears({ of: 'rain@1', wrong: ['it drags'], liked: ['the drops'] })
    await hears({ of: at(1), wrong: [DULL], liked: ['the start'] })
    const lines = await answer(makeMusic, AGAIN)
    const from = lines.indexOf(OWN)
    expect(lines.slice(from, from + 6)).toEqual([
      OWN,
      `${lineOf(DULL, 1)}, 1 render since`,
      'What they called wrong in others, the nearest to this one first:',
      '- "it drags" of rain, last said of rain@1',
      'What they liked in others:',
      '- rain@1: "the drops"',
    ])
    expect(lines[from + 6]).toContain(MAY_NOT)
    // How all of that is to be taken is said once.
    expect(lines.join(' ').split('Only their own word takes one off.')).toHaveLength(2)
    // They called the start of the first fine, and nothing is to be kept of what is not changed.
    expect(lines.join(' ')).not.toContain('to be kept')
  })
})

describe('what they said of a version that was thrown away, whose number was given again', () => {
  const line = `- "the claps are late" of harbour-at-six, last said of ${at(2)}`

  /** The same folder after that, with those that were made since. */
  const madeAgain = async (...from: readonly number[]) => {
    const { host, hears, blindReel } = await versionsFrom([0, 1])
    const cutFrom = { kind: 'piece', digest: digestOfDocument(pieceOf(61)) } as const
    await blindReel({ ...TRUTH, of: at(2) }, { ...BLIND, of: at(2), cutFrom })
    await hears({ of: NAME, yes: [1, 2], no: [3] })
    await hears({ of: at(2), wrong: ['the claps are late'] })
    const { its } = await versionsFrom([0], studio({ ...host, works: markedWorks() }))
    return versionsFrom(from, its, 90)
  }

  it('is on none that this one is made from where the one that has it says what it is from', async () => {
    const { nextFrom, told } = await madeAgain(1, 2)
    const gone = ` (thrown away since), ${APART}`
    for (const version of [2, 3, 1]) {
      const { own, below } = await nextFrom(at(version))
      expect(own).toEqual([
        `${line}${gone}`,
        `- In a blind reel of ${at(2)}${gone}, they heard something wrong at 0:08 (bridge, bar 3), where the report says nothing`,
      ])
      expect(below).toContain(NOT_IN_IT)
      expect(below).not.toContain(MAY_NOT)
    }
    // Whoever asks by the title alone starts from none, and the two were made after it.
    expect(await told({ of: 'harbour-at-six' })).toContain(`${line}, 2 renders since`)
  })

  it.each([
    ['was written whole', 0],
    ['was made from that one', 2],
  ])('is on one before this where the one that has it %s', async (_, from) => {
    const { nextFrom } = await madeAgain(from, 2)
    expect((await nextFrom(at(2))).own[0]).toBe(`${line}, 1 render since`)
    expect((await nextFrom(at(3))).own[0]).toBe(`${line}, 2 renders since`)
  })

  it('takes nothing off that stands of the one before it, where the one that has it is from that', async () => {
    const { host, hears } = await versionsFrom([0, 1])
    await hears({ of: at(1), wrong: ['it is dull'] })
    await hears({ of: at(2), fine: ['it is dull'] })
    const { its } = await versionsFrom([0], studio({ ...host, works: markedWorks() }))
    const { nextFrom } = await versionsFrom([1], its, 90)
    expect((await nextFrom(at(2))).own).toEqual([
      `- "it is dull" of harbour-at-six, last said of ${at(1)}, 1 render since`,
    ])
  })

  it('is told from the one that has it by now, also in the answer that gives it that number', async () => {
    const { host, hears } = await versionsFrom([0, 1])
    await hears({ of: at(1), wrong: ['it is dull'] })
    await hears({ of: at(2), wrong: ['the claps are late'], liked: ['the bells'] })
    const { answer } = await versionsFrom([0], studio({ ...host, works: markedWorks() }))
    /** What is told of both, and of what they liked. `gone` stands behind the name of the second one. */
    const toldOf = (gone: string, since = ''): string[] => [
      `- "it is dull" of harbour-at-six, last said of ${at(1)}, not said again of ${at(2)}${gone}${since}`,
      `${line}${gone}, ${APART}`,
    ]
    const liked = (gone: string): string => `- ${at(2)}${gone}, ${APART}: "the bells"`
    const change = { from: at(1), change: { tempo: 90 } }
    const said = async (args: JsonObject, tool: HeadlessTool = makeMusic): Promise<string[]> =>
      (await answer(tool, args)).filter((each) => /^- ("|harbour)/.test(each))
    // While nothing has the number, that one is meant and no other.
    expect(await said({ ...change, check: true })).toEqual([...toldOf(''), liked('')])
    const gone = ' (thrown away since)'
    expect(await said(change)).toEqual([...toldOf(gone), liked(gone)])
    for (const [tool, args] of [
      [makeMusic, { from: at(2) }],
      [measureAudio, { of: at(2) }],
    ] as const) {
      expect(await said(args, tool)).toEqual(toldOf(gone, ', 1 render since'))
    }
    expect(await said({ ...change, check: true })).toEqual([...toldOf(gone), liked(gone)])
  })

  it('is told so where nothing of its title is left, and that is written whole once more', async () => {
    const { host, hears, blindReel } = await versionsFrom([0])
    const cutFrom = { kind: 'piece', digest: digestOfDocument(pieceOf(60)) } as const
    await blindReel(TRUTH, { ...BLIND, cutFrom })
    await hears({ of: NAME, yes: [2, 3], no: [1] })
    await hears({ of: at(1), wrong: ['the claps are late'], liked: ['the bells'] })
    const { answer } = await versionsFrom([], studio({ ...host, works: markedWorks() }))
    const said = async (args: JsonObject): Promise<string[]> =>
      (await answer(makeMusic, args)).filter((each) => /^- ("|harbour|In a blind)/.test(each))
    /** What is told of that one, with this behind its name, or this behind the line. */
    const wrong = (gone = '', since = ''): string[] => [
      `- "the claps are late" of harbour-at-six, last said of ${at(1)}${gone}${since}`,
      `- In a blind reel of ${at(1)}${gone}${gone && ','} they heard something wrong at 30.0 s, where the report says hidden_part${since}`,
    ]
    const liked = (gone = ''): string => `- ${at(1)}${gone}: "the bells"`
    const piece = pieceOf(90)
    const gone = ' (thrown away since)'
    expect(await said({ piece, check: true })).toEqual([...wrong(), liked()])
    expect(await said({ piece })).toEqual([...wrong(gone), liked(gone)])
    // From then on the render since tells the two apart.
    expect(await said({ from: at(1) })).toEqual(wrong('', ', 1 render since'))
  })

  it('is told so in a set of numbered titles, each of which has a first version', async () => {
    const [first, second] = ['slow-tide@1', 'slow-tide-2@1']
    const make = (
      { made }: ReturnType<typeof studio>,
      title: string,
      tempo: number,
      from?: string,
    ) => made(title, report(title), { document: pieceOf(tempo, title), from })
    const its = studio()
    await make(its, 'Slow tide', 60)
    await make(its, 'Slow tide 2', 61, first)
    await its.hears({ of: second, wrong: ['the claps are late'] })
    // The same folder with the second one thrown away.
    const now = studio({ ...its.host, works: markedWorks() })
    await make(now, 'Slow tide', 60)
    const change = { title: 'Slow tide 2', tempo: 90 }
    const { text } = await callTool(makeMusic, { from: first, change }, now.host)
    expect(text).toContain(`${second} is made.`)
    expect(text).toContain(`, last said of ${second} (thrown away since), ${APART}`)
  })
})

describe('the way to a version', () => {
  const DULL = 'it is dull'
  const LINE = (version: string, series = 'harbour-at-six'): string =>
    `- "${DULL}" of ${series}, last said of ${version}`

  /** The same studio, in which some versions were thrown away, and how often each was opened. */
  const withGone = (...versions: readonly number[]) => {
    const works = markedWorks()
    const opened: string[] = []
    const gone = new Set(versions.map((version) => at(version)))
    const isGone = (name: string): boolean => gone.has(name)
    const its = {
      ...works,
      all: async () =>
        (await works.all()).map((each) => ({
          ...each,
          versions: each.versions.filter((version) => !isGone(`${each.name}@${version}`)),
        })),
      open: (name: string): Promise<FoundWork> => {
        opened.push(name)
        return isGone(name) ? Promise.resolve({ wrong: 'it is gone', near: [] }) : works.open(name)
      },
    }
    return { opened, gone, its: studio(hostOf({ works: its })) }
  }

  it('goes on by the numbers from where one is not here any more', async () => {
    // The fourth is from the third, which is gone, and the sixth from the first.
    const { its } = withGone(3)
    const { nextFrom, hears } = await versionsFrom([0, 1, 1, 3, 4, 1], its)
    const lineOf = async (version: number): Promise<string[]> => {
      await hears({ of: at(version), wrong: [DULL] })
      const { own } = await nextFrom(at(5))
      await hears({ of: at(version), fine: [DULL] })
      return own
    }
    expect(await lineOf(1)).toEqual([`${LINE(at(1))}, 3 renders since`])
    expect(await lineOf(2)).toEqual([`${LINE(at(2))}, 2 renders since`])
    expect(await lineOf(6)).toEqual([`${LINE(at(6))}, ${APART}`])
  })

  it('begins for a draft at what that was begun from, also where this is not here any more', async () => {
    const { its, gone } = withGone()
    const { nextFrom, hears, answer, host } = await versionsFrom([0, 1], its)
    const LATE = 'the claps are late'
    await hears({ of: at(1), wrong: [DULL] })
    await hears({ of: at(2), wrong: [LATE] })
    const own = (since = ''): string[] => [
      `${LINE(at(1))}, not said again of ${at(2)}${since}`,
      `- "${LATE}" of harbour-at-six, last said of ${at(2)}, ${APART}`,
    ]
    expect((await nextFrom(at(1))).own).toEqual(own())
    gone.add(at(1))
    // A change to the draft is a draft of the same.
    for (const tempo of [91, 92]) {
      expect((await nextFrom('harbour-at-six@draft', { tempo })).own).toEqual(own())
    }
    const made = await answer(makeMusic, { from: 'harbour-at-six@draft' })
    expect(made).toEqual(expect.arrayContaining(own()))
    const found = await host.works.open(at(3))
    expect('work' in found && found.work.from).toBe(at(1))
    expect((await nextFrom(at(3))).own).toEqual(own(', 1 render since'))
  })

  it('leads through pieces of other titles, and by the numbers in the titles of a set', async () => {
    const { made, hears, answer } = await versionsFrom([0, 1])
    const make = (title: string, from?: string) =>
      made(title, report(title), { document: pieceOf(90, title), from })
    await make('Slow tide')
    await make('Slow tide 2')
    await make('Slow tide 2')
    await make('Slow tide 3', 'slow-tide-2@1')
    await make('Slow tide 4', at(2))
    const own = async (from: string, title?: string): Promise<string[]> => {
      const change = { tempo: 200, ...(title !== undefined && { title }) }
      const lines = await answer(makeMusic, { from, change, check: true })
      return lines.filter((line) => line.startsWith(`- "${DULL}"`))
    }
    const line = LINE('slow-tide-2@1', 'slow-tide')
    await hears({ of: 'slow-tide-2@1', wrong: [DULL] })
    // The third was made from the first of the second, and the second one of that is not in it.
    expect(await own('slow-tide-3@1')).toEqual([`${line}, 1 render since`])
    expect(await own('slow-tide-2@2')).toEqual([`${line}, 1 render since`])
    // One that was made from a piece of another title is from none of these, and so is what is called so by now.
    expect(await own('slow-tide-4@1')).toEqual([`${line}, ${APART}`])
    expect(await own(at(2), 'Slow tide 5')).toEqual([`${line}, ${APART}`])
    await hears({ of: 'slow-tide-2@1', fine: [DULL] })
    await hears({ of: 'slow-tide@1', wrong: [DULL] })
    // The first of a title was made after those with a lower number, and by whom nobody wrote down.
    expect(await own('slow-tide-2@1')).toEqual([
      `${LINE('slow-tide@1', 'slow-tide')}, 1 render since`,
    ])
    expect(await own('slow-tide-3@1')).toEqual([
      `${LINE('slow-tide@1', 'slow-tide')}, 2 renders since`,
    ])
  })

  it('goes on by the numbers where one of another title is not here any more', async () => {
    const { its } = withGone(2)
    const { made, hears, answer } = await versionsFrom([0, 1], its)
    const title = 'Slow tide'
    for (const from of [undefined, at(2)]) {
      await made(title, report(title), { document: pieceOf(90, title), from })
    }
    await hears({ of: 'slow-tide@1', wrong: [DULL] })
    // What is gone may have been made from the first of these itself.
    const args = { from: 'slow-tide@2', change: { tempo: 200 }, check: true }
    expect(await answer(makeMusic, args)).toContain(
      `${LINE('slow-tide@1', 'slow-tide')}, 1 render since`,
    )
  })

  it('has nothing on it that was made after one on it, also from one of another title that is gone', async () => {
    const { its } = withGone(1)
    const { made, hears, answer } = await versionsFrom([0], its)
    const title = 'Slow tide'
    for (const from of [at(1), 'slow-tide@1', 'slow-tide@1', 'slow-tide@3']) {
      await made(title, report(title), { document: pieceOf(90, title), from })
    }
    const own = async (from: string): Promise<string[]> => {
      const args = { from, change: { tempo: 200 }, check: true }
      const lines = await answer(makeMusic, args)
      return lines.filter((line) => line.startsWith(`- "${DULL}"`))
    }
    await hears({ of: 'slow-tide@2', wrong: [DULL] })
    const line = LINE('slow-tide@2', 'slow-tide')
    for (const from of ['slow-tide@1', 'slow-tide@3', 'slow-tide@4']) {
      expect(await own(from)).toEqual([`${line}, ${APART}`])
    }
    expect(await own('slow-tide@2')).toEqual([line])
  })

  it('is not known for one of a set that has another name than its title gives it', async () => {
    const { made, hears, answer } = await versionsFrom([])
    const make = (title: string, kind: 'piece' | 'sound' = 'piece') =>
      made(title, report(title), { document: pieceOf(90, title), kind })
    await make('Slow tide 2')
    await make('Slow tide 3', 'sound')
    const { name } = await make('Slow tide 3')
    expect(name).toBe('slow-tide-3-2@1')
    await hears({ of: 'slow-tide-2@1', wrong: [DULL] })
    // It was written whole, and the number in its name says nothing of the one before it.
    const lines = await answer(makeMusic, { from: name, change: { tempo: 200 }, check: true })
    expect(lines).toContain(LINE('slow-tide-2@1', 'slow-tide'))
  })

  it('is looked up only where they said something of this piece, and opens each on it once', async () => {
    const { its, opened } = withGone()
    const { hears, nextFrom, made } = await versionsFrom(EVENING, its)
    await made('Rain')
    await hears({ of: 'rain@1', wrong: [DULL] })
    const openedBy = async (version: number): Promise<string[]> => {
      opened.length = 0
      await nextFrom(at(version))
      return opened.filter((name) => name.startsWith('harbour'))
    }
    const plain = await openedBy(12)
    await hears({ of: at(12), liked: ['the start'] })
    const liked = await openedBy(12)
    await hears({ of: at(11), wrong: [DULL] })
    const added = await openedBy(12)
    // What they liked is told with nothing opened for it but the version that they spoke of. What
    // stands behind the outline is looked up by itself, as of the one that is made next.
    const behind = [at(16), at(12)]
    expect(liked.slice(plain.length).sort()).toEqual([at(12), ...behind].sort())
    const way = [12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((version) => at(version))
    expect(added.slice(plain.length).sort()).toEqual([...way, at(11), ...behind, at(11)].sort())
  })

  it('ends where one names a later one that was made from it', async () => {
    const { nextFrom, hears } = await versionsFrom([0, 3, 2])
    await hears({ of: at(1), wrong: [DULL] })
    expect((await nextFrom(at(3))).own).toEqual([`${LINE(at(1))}, 2 renders since`])
  })
})
