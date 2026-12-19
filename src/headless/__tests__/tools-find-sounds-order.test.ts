// Which of the sounds that were found come first, where a name says one thing and what was
// measured another, where one series has more takes than are told of, and where a key or a
// length was asked for. What fits less never takes the place of what fits.

import { describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { type Making } from '../../library/__tests__/made-sounds'
import { findSoundsTool } from '../tools/find-sounds'
import { callTool } from '../tools/tool'
import { hostOf, libraryOf, listed } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })

type File = readonly [path: string, making?: Making]

/** Asks a library with these files, and gives the names of what was told of in their order. */
async function ask(
  files: readonly File[],
  text: string,
  args: JsonObject = {},
): Promise<readonly string[]> {
  const all = files.map(([path, making], i) =>
    listed(`${path}.wav`, { number: 1 + i, seconds: 1, ...making }),
  )
  const host = hostOf({ library: libraryOf({ '/sounds': all }) })
  const answer = await callTool(findSoundsTool, { from: 'library', text, ...args }, host)
  if (answer.failed) throw new Error(answer.text)
  const { library: own } = answer.data as unknown as { library: { name: string }[] }
  return own.map(({ name }) => name)
}

/** So many takes of one sound: they differ in the number behind its name alone. */
const many = (path: string, count: number, making?: Making): File[] =>
  Array.from({ length: count }, (_, i): File => [`${path} ${String(i + 1)}`, making])

const lasting = (seconds: number): Making => ({ seconds, heard: { tailSec: seconds * 0.8 } })

describe('what says how long, how loud, how bright or how fast a sound is', () => {
  const CLOSED = many('Hats/Hat Closed Fir', 12, lasting(0.08))

  it('is what was measured first, and the name after it', async () => {
    const files: readonly File[] = [
      ...CLOSED,
      ['Hats/Hat Open Long Alder', lasting(0.24)],
      ['Hats/Long Open Hat Birch', lasting(0.24)],
      ['Hats/Hat Open Cedar', lasting(1.1)],
      ['Hats/Open Hat Dogwood', lasting(0.95)],
    ]
    const own = await ask(files, 'long open hat', { limit: 4 })
    expect(own.slice(0, 2).sort()).toEqual(['Hat Open Cedar', 'Open Hat Dogwood'])
    expect(own.slice(2).sort()).toEqual(['Hat Open Long Alder', 'Long Open Hat Birch'])
  })

  it('is the name as well, where that is not against what was measured', async () => {
    const files: readonly File[] = [
      ...CLOSED,
      ['Hats/Open Hat Long Alder', lasting(0.9)],
      ['Hats/Open Hat Birch', lasting(1)],
      ['Hats/Open Hat Cedar', lasting(0.3)],
    ]
    expect((await ask(files, 'long open hat', { limit: 3 }))[0]).toBe('Open Hat Long Alder')
    // Nor need it have each word that was asked for in its name.
    const pads: readonly File[] = [
      ...many('Pads/Pad Fir', 30, lasting(2)),
      ['Pads/Long Pad Alder', lasting(8)],
      ['Pads/Pad Birch', lasting(8.2)],
    ]
    expect((await ask(pads, 'long zorbly pad', { limit: 3 }))[0]).toBe('Long Pad Alder')
  })

  it.each([
    ['bright pad', { brightnessHz: 400 }, { brightnessHz: 4000 }, 'Bright'],
    ['dark pad', { brightnessHz: 4000 }, { brightnessHz: 300 }, 'Dark'],
    ['loud pad', { loudestDb: -30 }, { loudestDb: -4 }, 'Loud'],
    ['quiet pad', { loudestDb: -4 }, { loudestDb: -30 }, 'Quiet'],
  ])('goes for any of them: "%s"', async (text, against, so, word) => {
    const files: readonly File[] = [
      ...many('Pads/Pad Fir', 6),
      [`Pads/${word} Pad Alder`, { heard: against }],
      ['Pads/Pad Birch', { heard: so }],
    ]
    const own = await ask(files, text, { limit: 8 })
    expect(own[0]).toBe('Pad Birch')
    // It is called so all the same, and comes before what neither is nor is called so.
    expect(own[1]).toBe(`${word} Pad Alder`)
  })

  it('is the tempo of what goes round, where it is fast or slow', async () => {
    const files: readonly File[] = [
      ...[100, 104, 108, 112].map((bpm): File => [`Beats/Drum Loop Fir ${bpm}bpm`, bar(bpm)]),
      ['Beats/Fast Drum Loop Alder 96bpm', bar(96)],
      ['Beats/Drum Loop Birch 172bpm', bar(172)],
      ['Beats/Drum Loop Cedar 64bpm', bar(64)],
    ]
    expect((await ask(files, 'fast drum loop'))[0]).toBe('Drum Loop Birch 172bpm')
    expect((await ask(files, 'slow drum loop'))[0]).toBe('Drum Loop Cedar 64bpm')
  })

  it('is the tempo beside that of what goes round alone', async () => {
    // A fill that is played once has the tempo of its song in its name.
    const files: readonly File[] = [
      ...many('Beats/Drum Fill Elm 174bpm', 12, { seconds: 0.8 }),
      ...[100, 104, 108, 112].map((bpm): File => [`Beats/Drum Loop Fir ${bpm}bpm`, bar(bpm)]),
      ['Beats/Fast Drum Loop Alder 96bpm', bar(96)],
      ['Beats/Drum Loop Birch 126bpm', bar(126)],
    ]
    expect((await ask(files, 'fast drum loop'))[0]).toBe('Drum Loop Birch 126bpm')
  })

  it('is the name alone, where there is nothing to hold it against', async () => {
    const files: readonly File[] = [
      ['Pads/Long Pad Alder', lasting(2)],
      ['Pads/Pad Birch', lasting(4)],
    ]
    expect((await ask(files, 'long pad'))[0]).toBe('Long Pad Alder')
  })
})

/** What a loop of four bars is, at so many beats in a minute. */
function bar(bpm: number): Making {
  return { seconds: 960 / bpm, heard: { loop: { value: true, sure: 0.9 } } }
}

describe('a loop that cannot be brought to the tempo of a piece', () => {
  const files: readonly File[] = [
    ['Beats/Tape Drum Loop Alder 85bpm', bar(85)],
    ...[116, 120, 124].map((bpm): File => [`Beats/Drum Loop Fir ${bpm}bpm`, bar(bpm)]),
  ]

  it('comes after those that can, though it alone is called what was asked for', async () => {
    const own = await ask(files, 'tape drum loop', { tempo: 120 })
    expect(own).toHaveLength(4)
    expect(own[3]).toBe('Tape Drum Loop Alder 85bpm')
    // At a tempo that it can be brought to it is the first, and so it is where none is asked for.
    expect((await ask(files, 'tape drum loop', { tempo: 90 }))[0]).toBe(own[3])
    expect((await ask(files, 'tape drum loop'))[0]).toBe(own[3])
  })

  it('is the first all the same where it is asked for by its whole name', async () => {
    const own = await ask(files, 'Tape Drum Loop Alder 85bpm', { tempo: 120 })
    expect(own[0]).toBe('Tape Drum Loop Alder 85bpm')
  })
})

describe('a take that waits for something else to be told', () => {
  const COWBELLS = many('Drum Machines/Cowbell Alder', 5, lasting(0.3))

  it('gives way to what fits as well', async () => {
    const files: readonly File[] = [...COWBELLS, ['Percussion/Cowbell Birch', lasting(0.3)]]
    const own = await ask(files, 'cowbell', { limit: 3 })
    expect(own).toContain('Cowbell Birch')
  })

  it('gives way to no loop where single strokes were asked for', async () => {
    const files: readonly File[] = [
      ...COWBELLS,
      ['Percussion/Cowbell Loop Birch 120bpm', bar(120)],
      ['Percussion/Cowbell Loop Cedar 124bpm', bar(124)],
    ]
    const own = await ask(files, 'cowbell of a drum machine', { limit: 5 })
    expect(own.filter((name) => name.includes('Loop'))).toEqual([])
    expect(own).toHaveLength(5)
  })

  it('gives way to nothing that is less what was asked for', async () => {
    const files: readonly File[] = [
      ...many('Kicks/Dusty Kick Alder', 6, lasting(0.4)),
      ...['Birch', 'Cedar', 'Dogwood'].map((name): File => [`Kicks/Kick ${name}`, lasting(0.4)]),
    ]
    const own = await ask(files, 'dusty kick', { limit: 5 })
    expect(own.filter((name) => name.startsWith('Dusty'))).toHaveLength(5)
  })

  it('gives way to nothing in another key than was asked for', async () => {
    const files: readonly File[] = [
      ...many('Cellos/Cello Phrase Alder 90bpm Gmin', 4, bar(90)),
      ['Cellos/Cello Phrase Birch 90bpm Amin', bar(90)],
      ['Cellos/Cello Phrase Cedar 90bpm Bmin', bar(90)],
    ]
    const isIn = (name: string): boolean => name.includes('Gmin')
    const own = await ask(files, 'a cello phrase in G minor', { limit: 4 })
    expect(own.filter(isIn)).toHaveLength(4)
    // Nor where it is the key of the piece, though what is in another can be brought to that.
    const piece = await ask(files, 'cello phrase', { limit: 4, kind: 'loop', key: 'G minor' })
    expect(piece.filter(isIn)).toHaveLength(4)
  })

  it('gives way to nothing short where something long was asked for', async () => {
    const files: readonly File[] = [
      ...many('808s/808 Alder', 5, lasting(2.4)),
      ...many('Basses/Synth Bass Fir', 8, lasting(0.5)),
      ['Basses/808 Synth Bass Birch', lasting(0.5)],
    ]
    const own = await ask(files, 'long 808', { limit: 5 })
    expect(own.filter((name) => name.startsWith('808 Alder'))).toHaveLength(5)
  })
})

describe('a style, or a way of playing, that was asked for in words', () => {
  const quick: Making = { heard: { attackSec: 0.001, shares: [0.3, 0.55, 0.149, 0.001] } }

  it('counts for more than what measures as other words say', async () => {
    const claps: readonly File[] = [
      ...many('Claps/Clap Fir', 40),
      ['House Drums/Clap Alder'],
      ['Claps/Clap Birch', quick],
    ]
    expect((await ask(claps, 'dusty punchy house clap', { limit: 3 }))[0]).toBe('Clap Alder')
    const violins: readonly File[] = [
      ...many('Violins/Violin Fir', 40),
      ['Violins/Violin Tremolo Alder'],
      ['Violins/Violin Birch', quick],
    ]
    const own = await ask(violins, 'dusty hard sharp tremolo violin', { limit: 3 })
    expect(own[0]).toBe('Violin Tremolo Alder')
    // And of two that are both of house the one comes first that measures so as well.
    const house: readonly File[] = [...claps, ['House Drums/Clap Cedar', quick]]
    expect((await ask(house, 'dusty punchy house clap', { limit: 3 }))[0]).toBe('Clap Cedar')
  })
})

describe('what surrounds a place', () => {
  it('is a recording made there before one from a set of effects', async () => {
    const files: readonly File[] = [
      ['Copper Effects/Ambience/Ambience Street Alder', { seconds: 20 }],
      ['Copper Effects/Ambience/Ambience Street Birch', { seconds: 20 }],
      ['Field Recordings/Street Ambience Cedar', { seconds: 40 }],
      ['Field Recordings/Street Dogwood', { seconds: 40 }],
    ]
    const own = await ask(files, 'street ambience', { limit: 4 })
    expect(own.slice(0, 2).sort()).toEqual(['Street Ambience Cedar', 'Street Dogwood'])
    // Nor does such a one take the place of another recording of the same street.
    const takes: readonly File[] = [
      ...many('Field Recordings/Street Ambience Cedar', 5, { seconds: 40 }),
      ...many('Copper Effects/Ambience/Street Ambience Alder', 1, { seconds: 40 }),
      ...many('Copper Effects/Ambience/Street Ambience Birch', 1, { seconds: 40 }),
    ]
    const five = await ask(takes, 'street ambience', { limit: 5 })
    expect(five.filter((name) => name.startsWith('Street Ambience Cedar'))).toHaveLength(5)
  })
})
