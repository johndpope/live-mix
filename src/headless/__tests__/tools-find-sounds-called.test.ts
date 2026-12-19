// What an answer says that nothing is called, held against all of the kind and not only
// against the few that it tells of. Of a thousand sounds of a synth seven can be called
// plucked and stand behind the others. Who reads that none is called so makes one, or takes
// another, so the best of those seven is told of, and the sentence is left out.

import { describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { type Making } from '../../library/__tests__/made-sounds'
import { findSoundsTool } from '../tools/find-sounds'
import { callTool } from '../tools/tool'
import { type Filed, hostOf, libraryOf, listed } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })

/** Asks a library with these files, and gives what was said and the names of what was told of. */
async function ask(
  files: readonly Filed[],
  args: JsonObject,
): Promise<{ text: string; own: string[] }> {
  const library = libraryOf({ '/sounds': files })
  const asked = { from: 'library', limit: 5, ...args }
  const answer = await callTool(findSoundsTool, asked, hostOf({ library }))
  if (answer.failed) throw new Error(answer.text)
  const { library: own } = answer.data as unknown as { library: { name: string }[] }
  return { text: answer.text, own: own.map(({ name }) => name) }
}

/** Files by their paths, each heard as is written beside it, and numbered from one on. */
const filesOf = (all: readonly (readonly [path: string, making?: Making])[], from = 1): Filed[] =>
  all.map(([path, making], i) => listed(`${path}.wav`, { number: from + i, seconds: 1, ...making }))
const headOf = (text: string): string => text.split('\n')[0]
const NONE = /None of these is|No "[^"]*" in the library is|There is no/

const NAMES = ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm', 'Fir', 'Hazel', 'Ivy']
/** A loop that begins and is over after so many seconds. */
const loop = (attackSec: number, tailSec: number): Making => ({
  seconds: 8,
  heard: {
    ...{ attackSec, tailSec, onsetsSec: [0, 1, 2, 3, 4, 5, 6, 7] },
    loop: { value: true, sure: 0.9 },
  },
})
/** Arpeggios, of which each is slower to begin and longer to ring than the one before. */
const ARPS = NAMES.map((name, i): readonly [string, Making] => [
  `Tinfield/Synth/Synth Arp ${name} 120bpm`,
  loop(0.001 + 0.002 * i, 0.05 + 0.1 * i),
])

describe('a word that some are called by which stand behind the others', () => {
  const PLUCKED = Array.from({ length: 7 }, (_, i): readonly [string, Making] => [
    `Glass Harbour/Loops/GH Pluck Synth Loop ${i + 1} 120bpm`,
    loop(0.02, 0.9),
  ])

  it('is not said of none, and one of those is told of', async () => {
    const { text, own } = await ask(filesOf([...ARPS, ...PLUCKED]), {
      text: 'plucky synth arpeggio',
    })
    expect(headOf(text)).toMatch(/^In the library/)
    expect(own).toHaveLength(5)
    expect(own.some((name) => name.startsWith('GH Pluck'))).toBe(true)
    // It takes the place of the last, and the best of all still comes first.
    expect(own[0]).toBe('Synth Arp Alder 120bpm')
  })

  it('is said of none where that is so', async () => {
    const { text, own } = await ask(filesOf(ARPS), { text: 'plucky synth arpeggio' })
    expect(headOf(text)).toMatch(/is called "plucky" or anything like it\./)
    expect(own).toHaveLength(5)
  })

  it('is looked for by each of two words that were asked for', async () => {
    const files = filesOf([
      ...ARPS,
      ...PLUCKED,
      ['Tinfield/Synth/Synth Loop Dusty Rowan 120bpm', loop(0.02, 0.9)],
    ])
    const { text, own } = await ask(files, { text: 'dusty plucky synth arpeggio' })
    expect(text).not.toMatch(NONE)
    expect(own.some((name) => name.startsWith('GH Pluck'))).toBe(true)
    expect(own).toContain('Synth Loop Dusty Rowan 120bpm')
  })

  it('does not take the place of the only one that is called by the other word', async () => {
    // Four are in the key that was asked for, and the one that is called dusty comes after those.
    const files = filesOf([
      ...ARPS.slice(0, 4).map(([path, making]): readonly [string, Making] => [
        `${path} Am`,
        making,
      ]),
      ['Tinfield/Synth/Synth Arp Dusty Rowan 120bpm', loop(0.02, 0.9)],
      ...PLUCKED,
    ])
    const text = 'dusty plucky synth arpeggio in A minor'
    const { own } = await ask(files, { text })
    expect(own.slice(0, 3).every((name) => name.endsWith('Am'))).toBe(true)
    expect(own).toContain('Synth Arp Dusty Rowan 120bpm')
    expect(own.some((name) => name.startsWith('GH Pluck'))).toBe(true)
  })
})

describe('what is called by the word and is less what was asked for', () => {
  it('is not told of in the place of something else', async () => {
    // A loop of a whole kit with an open hat in it is no open hat, and nor is a shaker beside one.
    const hats = NAMES.map((name): readonly [string, Making] => [
      `Tinfield/Hats/Hat ${name}`,
      { seconds: 1, heard: { tailSec: 0.8 } },
    ])
    const files = filesOf([
      ...hats,
      ['Glass Harbour/Breaks/Open Hat Break 90bpm', loop(0.01, 0.9)],
      ['Glass Harbour/Percussion/Open Hat Shaker 1', { seconds: 1, heard: { tailSec: 0.8 } }],
    ])
    const { own } = await ask(files, { text: 'open hat that rings' })
    expect(own).toHaveLength(5)
    expect(own.filter((name) => !name.startsWith('Hat '))).toEqual([])
  })

  it('is not told of at another tempo than all the others have', async () => {
    const beat = (bpm: number): Making => ({ ...loop(0.01, 0.9), seconds: 960 / bpm })
    const files = filesOf([
      ...NAMES.map((name): readonly [string, Making] => [
        `Tinfield/Beats/Drum Loop ${name} 124bpm`,
        beat(124),
      ]),
      ['House Of Glass/Beats/Drum Loop Rowan 84bpm', beat(84)],
    ])
    const { own } = await ask(files, { text: 'house drum loop at 124' })
    expect(own).toHaveLength(5)
    expect(own.filter((name) => !name.endsWith('124bpm'))).toEqual([])
    // Where no tempo was asked for it is told of.
    const any = await ask(files, { text: 'house drum loop' })
    expect(any.own).toContain('Drum Loop Rowan 84bpm')
  })
})

describe('a family that none of those is of', () => {
  it('has its best told of beside what is only called so', async () => {
    // Every one of the cellos has both words in its name, and none of them is a synth.
    const files = filesOf([
      ...['Am', 'Cm', 'Dm', 'Em', 'Fm', 'Gm'].map((key): readonly [string, Making] => [
        `Tinfield Cellos/Cello Pizzicato Arpeggio ${key}`,
        loop(0.005, 0.2),
      ]),
      ['Glass Harbour/Synths/Floating Arp Rowan 115bpm', loop(0.02, 0.9)],
    ])
    const { own } = await ask(files, { text: 'plucky arp' })
    expect(own).toHaveLength(5)
    // Two takes of the cellos stand before it, and the others of their series behind it.
    expect(own.indexOf('Floating Arp Rowan 115bpm')).toBe(2)
  })
})

describe('a thing whose name is two words', () => {
  const REVERSED = Array.from({ length: 7 }, (_, i): readonly [string, Making] => [
    `XY Cymbals/CY Reverse/XY Reverse ${i + 1}`,
    { seconds: 2 },
  ])
  const JOINED = NAMES.slice(0, 3).map((name): readonly [string, Making] => [
    `Aldermoor Kits/${name}/${name}_revcrash`,
    { seconds: 2 },
  ])
  const OTHERS = NAMES.map((name): readonly [string, Making] => [
    `Moves/Riser ${name}`,
    { seconds: 4 },
  ])

  it('is told of where a folder says the one and the other', async () => {
    const files = filesOf([...REVERSED, ...JOINED, ...OTHERS])
    const { text, own } = await ask(files, { text: 'reverse cymbal' })
    expect(headOf(text)).toMatch(/^In the library/)
    expect(own.filter((name) => name.startsWith('XY Reverse')).length).toBeGreaterThan(0)
    expect(own.filter((name) => name.endsWith('_revcrash')).length).toBeGreaterThan(0)
    expect(own.filter((name) => name.startsWith('Riser'))).toEqual([])
  })

  it('is called so where both are written as one word', async () => {
    const { text, own } = await ask(filesOf([...JOINED, ...OTHERS]), { text: 'reversed crash' })
    expect(text).not.toMatch(NONE)
    expect(own.slice(0, 3).every((name) => name.endsWith('_revcrash'))).toBe(true)
  })
})

describe('the short forms that makers write', () => {
  it.each([
    ['plucky synth', 'Synths/XY_PLK_Synth_Rowan'],
    ['percussive loop', 'Loops/XY_PERC_Rowan_120'],
    ['reverse guitar', 'Guitars/XY_GTR_Rev_Rowan'],
    ['reversed snare', 'Kits/Rowan_revsnare'],
    ['muted guitar', 'Guitars/XY_GTR_Mtd_Rowan'],
  ])('are words that something is called by: "%s" and %s', async (text, path) => {
    const others = NAMES.map((name): readonly [string] => [`Moves/Riser ${name}`])
    const own = await ask(filesOf([[path, loop(0.005, 0.5)], ...others]), { text })
    expect(own.text).not.toMatch(NONE)
    expect(own.own[0]).toBe(path.split('/')[1])
  })
})
