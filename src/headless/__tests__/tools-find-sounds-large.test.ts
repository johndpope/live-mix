// A library of thousands of sounds, of which many lie right in the folder that was named.
// To ask a library which folders it has is to look at each of them on its disk and to
// count what is in it. So however many sounds there are, that is asked as often as where
// there are few.

import { describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { findSoundsTool } from '../tools/find-sounds'
import { soundFoldersTool } from '../tools/sound-folders'
import { type Lying, lyingOf } from '../tools/spread'
import { moreTakes } from '../tools/takes-more'
import { callTool, type HeadlessTool } from '../tools/tool'
import { type Filed, hostOf, libraryOf, listed } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })

/** So many kicks right in the folder that was named, a series for each letter. */
const kicks = (count: number): Filed[] =>
  Array.from({ length: count }, (_, i) =>
    listed(`Kick ${'ABCDEFGH'[i % 8]} ${1 + Math.floor(i / 8)}.wav`, { number: i, seconds: 0.4 }),
  )

/** How often a call asks a library with so many sounds which folders it has. */
async function asksWith(count: number, tool: HeadlessTool, args: JsonObject): Promise<number> {
  let asks = 0
  const its = libraryOf({ '/sounds': kicks(count) })
  const folders = () => {
    asks += 1
    return its.folders()
  }
  const answer = await callTool(tool, args, hostOf({ library: { ...its, folders } }))
  if (answer.failed) throw new Error(answer.text)
  return asks
}

describe('many series in one folder', () => {
  it('have that looked through once for all of them', async () => {
    const library = libraryOf({
      '/sounds': Array.from({ length: 240 }, (_, i) =>
        listed(`Hits/Kick ${'ABCDEFGH'[i % 8]}${'KLMNO'[i % 5]}ow ${1 + i}.wav`, {
          ...{ number: i, seconds: 0.4 },
        }),
      ),
    })
    const { hits } = await library.search({ text: 'kick', limit: Infinity })
    const lying = lyingOf(library, hits)
    const told = [...new Map(hits.map((hit) => [lying.get(hit)?.takes, hit])).values()]
    expect(told).toHaveLength(40)
    let times = 0
    const tell = (its: Lying, most: number) => {
      times += 1
      return [...its.keys()].slice(0, most)
    }
    const folders = library.folders()
    const more = moreTakes(library, lying, told, { tell, limit: 40, isWithin: false, folders })
    expect(more.size).toBe(40)
    expect(times).toBe(1)
  })
})

describe('many folders with a series in each', () => {
  it('have the place of a sound read once for all of them', async () => {
    const library = libraryOf({
      '/sounds': Array.from({ length: 1200 }, (_, i) =>
        listed(`Kit ${100 + (i % 40)}/Kick ${1 + Math.floor(i / 40)}.wav`, {
          ...{ number: i, seconds: 0.4 },
        }),
      ),
    })
    const { hits } = await library.search({ text: 'kick', limit: Infinity })
    let reads = 0
    const lying: Lying = new Map(
      [...lyingOf(library, hits)].map(([hit, lies]) => {
        const { entry, ...others } = hit
        const watched = {
          ...others,
          get entry() {
            reads += 1
            return entry
          },
        }
        return [watched, lies]
      }),
    )
    const told = [...new Map([...lying].map(([hit, { takes }]) => [takes, hit])).values()]
    expect(told).toHaveLength(40)
    const tell = (its: Lying, most: number) => [...its.keys()].slice(0, most)
    const folders = library.folders()
    const more = moreTakes(library, lying, told, { tell, limit: 40, isWithin: false, folders })
    expect([...more.values()].every(({ inFolder }) => inFolder === 29)).toBe(true)
    expect(reads).toBeLessThan(2 * hits.length)
  })
})

describe('a library with many sounds right in the folder that was named', () => {
  it.each<[string, HeadlessTool, JsonObject]>([
    ['a search', findSoundsTool, { text: 'kick', from: 'library', limit: 5 }],
    ['a search in a folder', findSoundsTool, { text: 'kick', in: 'sounds', limit: 5 }],
    ['a search with a field', findSoundsTool, { text: 'kick', seconds: [2, 3], limit: 5 }],
  ])('is asked for its folders no more often than one with few: %s', async (_, tool, args) => {
    const few = await asksWith(16, tool, args)
    expect(few).toBeGreaterThan(0)
    expect(await asksWith(160, tool, args)).toBe(few)
  })

  it('is asked no more often where many of them are told of', async () => {
    const args = { text: 'kick', from: 'library' }
    const few = await asksWith(160, findSoundsTool, { ...args, limit: 5 })
    expect(await asksWith(160, findSoundsTool, { ...args, limit: 40 })).toBe(few)
  })

  it('is asked no more often where a folder is named that is not there', async () => {
    const asks = async (count: number): Promise<number> => {
      let times = 0
      const its = libraryOf({ '/sounds': kicks(count) })
      const folders = () => {
        times += 1
        return its.folders()
      }
      const host = hostOf({ library: { ...its, folders } })
      const answer = await callTool(soundFoldersTool, { in: 'soundz' }, host)
      expect(answer.text).toContain('Was "sounds" meant?')
      return times
    }
    expect(await asks(160)).toBe(await asks(16))
  })
})
