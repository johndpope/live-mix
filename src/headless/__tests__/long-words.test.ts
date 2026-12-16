// A document can hold as many wrong words as somebody likes, and words as
// long. Each of these took from one second to fifty before what is near to a
// word was looked for only where it is told, and in no more than its first
// letters.

import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { nearestNames } from '../names'
import { checkPiece } from '../piece/check'
import { readRecipe } from '../sound'

/** The most that any of them may take, in seconds of work. With nothing else to do, a machine takes a third of it. */
const MOST = 1

/** Seconds of work since `began`, whatever else the machine does meanwhile. */
function worked(began: NodeJS.CpuUsage): number {
  const { user, system } = process.cpuUsage(began)
  return (user + system) / 1e6
}

const random = seededRandom(7, 'wrong words')
const word = (length: number): string =>
  Array.from({ length }, () => String.fromCharCode(97 + Math.floor(random() * 26))).join('')
const words = (count: number, length = 12): string[] =>
  Array.from({ length: count }, () => word(length))
const keys = (count: number, value: unknown, before = '', length = 12): JsonObject =>
  Object.fromEntries(words(count, length).map((each) => [before + each, value])) as JsonObject

/** A piece with nothing wrong in it but what is put there. */
const piece = ({ keys = {}, section = {}, ...over }: Record<string, object> = {}): JsonObject => ({
  ...{ title: 'Long', tempo: 120, parts: { keys: { sound: 'felt-piano', ...keys } } },
  sections: { A: { bars: 1, play: { keys: 'C4:4' }, ...section } },
  ...over,
})

/** What is wrong in a document, and how many there are in all. */
async function wrongIn(document: JsonObject): Promise<{ all: number; seconds: number }> {
  const began = process.cpuUsage()
  const { issues } = await checkPiece(document)
  const wrong = issues.filter(({ kind }) => kind === 'wrong')
  const more = /^and (\d+) more$/.exec(wrong.at(-1)?.message ?? '')
  return { all: wrong.length + (more ? Number(more[1]) - 1 : 0), seconds: worked(began) }
}

describe('a long document', () => {
  it.each<[string, number, (count: number) => JsonObject]>([
    ['fields', 60_000, (count) => piece(keys(count, 1) as Record<string, never>)],
    ['controls', 20_000, (count) => piece({ keys: { params: keys(count, 1) } })],
    ['moves', 20_000, (count) => piece({ section: { moves: keys(count, 1, 'keys.') } })],
  ])('is read in a moment where it holds wrong %s, and they are counted', async (_, count, of) => {
    expect(await wrongIn(piece())).toMatchObject({ all: 0 })
    const { all, seconds } = await wrongIn(of(count))
    expect(all).toBe(count)
    expect(seconds).toBeLessThan(MOST)
  })

  it('is read in a moment where every section is like one that is full of them', async () => {
    const like = Object.fromEntries(words(63, 5).map((name) => [name, { like: 'A' }]))
    const moves = keys(5000, 1)
    const sections = { A: { bars: 1, play: { keys: 'C4:4' }, moves }, ...like }
    const { all, seconds } = await wrongIn(piece({ sections }))
    // What was told of the first is told of none that is like it.
    expect(all).toBe(5000)
    expect(seconds).toBeLessThan(MOST)
  })

  it('is read in a moment where it is a recipe that leaves out layers there are none of', () => {
    for (const off of ['off', null]) {
      const began = process.cpuUsage()
      const { issues } = readRecipe({ from: 'footstep-gravel', layers: keys(190, off, '', 100) })
      expect(issues).toHaveLength(61)
      // Each of them is looked for among the layers there are, and not among the others that are wrong.
      expect(worked(began)).toBeLessThan(MOST / 5)
    }
  })
})

describe('what is near to a long word', () => {
  it('is found in a moment, also among many names and among long ones', () => {
    const long = word(20_000)
    const began = process.cpuUsage()
    expect(nearestNames(long, words(1000))).toEqual([])
    const like = `${long.slice(0, 10_000)} and more`
    expect(nearestNames(long, [word(20_000), like])).toEqual([like])
    expect(worked(began)).toBeLessThan(MOST)
  })
})
