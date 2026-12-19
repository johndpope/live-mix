// What a hit says of itself so that two can be held against each other: which of all that was
// wished for it meets, which of that no word names, and which is known of the sound itself. A
// sound whose name lacks a word may be that all the same. One that was measured to be short is not
// long.

import { describe, expect, it } from 'vitest'

import { searchLibrary, type SearchHit, type SoundQuery } from '../search'
import { type Making, madeSound } from './made-sounds'

/** What is found of two sounds that differ in one thing, by the last part of their names. */
function foundOf(query: SoundQuery, made: Readonly<Record<string, Making>>) {
  const sounds = Object.entries(made).map(([path, making], number) =>
    madeSound(`${path}.wav`, { number, ...making }),
  )
  const all = new Map(sounds.map((one) => [one.id, one]))
  const library = { sounds: () => sounds, instruments: () => [], get: (id: string) => all.get(id) }
  const { hits } = searchLibrary(library, { limit: 10, ...query })
  return (name: string): SearchHit => {
    const hit = hits.find(({ entry }) => entry.name === name)
    if (hit === undefined) throw new Error(`"${name}" is not found`)
    return hit
  }
}

/** Something that goes on, so many seconds long. */
const held = (seconds: number): Making => ({
  seconds,
  heard: { loop: { value: false, sure: 0.9 }, onsetsSec: [0] },
})
/** How many of the bits of a number are set. */
const count = (bits: number): number => bits.toString(2).replaceAll('0', '').length

describe('what a hit says it meets', () => {
  it('has one wish more where one word more is said in its name, and nobody knows that of it', () => {
    const hit = foundOf(
      { text: 'warm pad' },
      { 'Pads/Warm Pad Alder': held(12), 'Pads/Pad Birch': held(12) },
    )
    const [warm, plain] = [hit('Warm Pad Alder'), hit('Pad Birch')]
    expect(count(warm.met & ~plain.met)).toBe(1)
    expect(plain.met & ~warm.met).toBe(0)
    expect(warm.known).toBe(plain.known)
    expect(warm.goes).toBe(plain.goes)
  })

  it('says that a length is known, though a word asks for it', () => {
    const hit = foundOf(
      { text: 'long pad' },
      { 'Pads/Pad Alder': held(20), 'Pads/Pad Birch': held(1.5) },
    )
    const [long, short] = [hit('Pad Alder'), hit('Pad Birch')]
    expect(count(long.known & ~short.known)).toBe(1)
    expect(long.goes).toBe(short.goes)
  })

  const loop: Making = {
    seconds: 4,
    heard: { onsetsSec: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], loop: { value: true, sure: 0.9 } },
  }
  const once: Making = { seconds: 0.4, heard: { loop: { value: false, sure: 0.9 } } }

  it('says that the way it goes is known where somebody asked for it', () => {
    const hit = foundOf(
      { text: 'shaker loop' },
      { 'Percussion/Shaker Alder': loop, 'Percussion/Shaker Birch': once },
    )
    const [goes, struck] = [hit('Shaker Alder'), hit('Shaker Birch')]
    const lacks = goes.met & ~struck.met
    expect(lacks).not.toBe(0)
    expect(goes.known & lacks).toBe(lacks)
    // That it is a shaker is known of both.
    expect(goes.known & struck.known).not.toBe(0)
  })

  it('says of what goes without saying that no word names it, and that it only sets an order', () => {
    // Who asks for a kick means one stroke of it, and says so in no word.
    const hit = foundOf({ text: 'kick' }, { 'Drums/Kick Alder': once, 'Drums/Kick Birch': loop })
    const [struck, goes] = [hit('Kick Alder'), hit('Kick Birch')]
    const lacks = struck.met & ~goes.met
    expect(count(lacks)).toBe(1)
    expect(struck.goes & lacks).toBe(lacks)
    expect(struck.known & lacks).toBe(0)
  })
})
