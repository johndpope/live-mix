// Sixty requests as a maker types them, asked of a library that was made up for it. For
// each it is held how many of the first five are what was asked for. A change that helps
// one request and spoils another is seen here, and so is one that only moves things about.

import { describe, expect, it, vi } from 'vitest'
import { findSoundsTool } from '../tools/find-sounds'
import { foldersOf } from '../tools/named'
import { takesOf } from '../tools/takes'
import { callTool } from '../tools/tool'
import { ASKED, type Asked, bedOf, markOf } from './bed-support'
import { hostOf, libraryOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })

const FIRST = 5
const { disk, truthOf } = bedOf()
const library = libraryOf(disk)
const host = hostOf({ library })
const folderIn = foldersOf(library)

interface Told {
  readonly mark: 'yes' | 'half' | 'no'
  /** Which sound it is a take of: the same for two takes of one. */
  readonly sound: string
}

/** What the first five are of what was asked for, the best first. */
async function toldOf(asked: Asked): Promise<readonly Told[]> {
  const { text } = asked
  const answer = await callTool(findSoundsTool, { text, from: 'library', limit: FIRST }, host)
  const { library: hits } = answer.data as unknown as { library: readonly { id: string }[] }
  return hits.flatMap(({ id }) => {
    const entry = library.get(id)
    if (entry === undefined) return []
    return [{ mark: markOf(asked, truthOf(entry)), sound: takesOf(folderIn(entry), entry.name) }]
  })
}

/** How many of the places the sound has that has most of them. */
const mostOf = (told: readonly Told[]): number =>
  Math.max(0, ...told.map(({ sound }) => told.filter((one) => one.sound === sound).length))

/**
 * How many of the first five are right at least, for each request in its order. Of the takes of
 * one sound more than two stand among them only where nothing else fits as well.
 */
const LEAST: readonly number[] = [
  // Single drums.
  ...[5, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 3],
  // Loops.
  ...[5, 4, 5, 5, 5, 5, 3, 3, 5, 5, 5, 2],
  // What is played.
  ...[2, 5, 4, 1, 5, 2, 3, 3, 4, 3, 4, 0, 5, 0],
  // What is made with a synth.
  ...[5, 4, 4, 4, 5, 4, 4, 4],
  // Voices.
  ...[5, 1, 4, 4, 1],
  // Places, doings and effects.
  ...[3, 5, 4, 4, 5, 5, 3, 5, 5],
]

describe('sixty requests to a library that was made up for them', () => {
  it('knows what each of its entries is', async () => {
    const all = (await library.search({ limit: Infinity })).hits.map(({ entry }) => entry)
    expect(all.length).toBeGreaterThan(600)
    expect(all.filter((entry) => truthOf(entry) === '').map(({ name }) => name)).toEqual([])
    expect(LEAST).toHaveLength(ASKED.length)
  })

  it('has what was asked for among the first five of each, as often as is written here', async () => {
    const less: string[] = []
    const all = { yes: 0, sounds: 0, first: 0, any: 0, crowded: 0 }
    for (const [i, asked] of ASKED.entries()) {
      const told = await toldOf(asked)
      const right = told.filter(({ mark }) => mark === 'yes')
      if (right.length < LEAST[i]) less.push(`${asked.text}: ${right.length} of ${LEAST[i]}`)
      all.yes += right.length
      all.sounds += new Set(right.map(({ sound }) => sound)).size
      if (told.at(0)?.mark === 'yes') all.first += 1
      if (right.length > 0) all.any += 1
      if (mostOf(told) > 2) all.crowded += 1
    }
    expect(less).toEqual([])
    expect(all.yes).toBeGreaterThanOrEqual(238)
    expect(all.first).toBeGreaterThanOrEqual(58)
    expect(all.any).toBeGreaterThanOrEqual(58)
    // Five takes of one kick are right five times and are one kick to choose from. So where another
    // is nearly as much what was asked for it has the place of a third take: two right ones less,
    // four answers less that one sound fills, and as many different sounds that are right.
    expect(all.sounds).toBeGreaterThanOrEqual(127)
    expect(all.crowded).toBeLessThanOrEqual(32)
  })
})
