// A finished piece of music is no loop, however much it was heard to go round:
// it is as long as a piece is, or it dies away as one does.

import { describe, expect, it } from 'vitest'

import { type HeardSound, type LibrarySound } from '../types'
import { type Making, madeSound } from './made-sounds'

interface Ends {
  /** Silence before it and behind it, in seconds. */
  before?: number
  after?: number
}

/** A sound of so many seconds that was heard to go round, with silence at its ends. */
function round(
  path: string,
  seconds: number,
  { before = 0, after = 0 }: Ends = {},
  { heard, ...making }: Making = {},
): LibrarySound['loop'] {
  const shape = { beginSec: before, attackSec: 0.01, tailSec: seconds - before - after - 0.01 }
  const loop = { value: true, sure: 0.9 }
  return madeSound(path, { seconds, heard: { loop, ...shape, ...heard }, ...making }).loop
}

/** A tempo that was heard, more surely where every hit falls on its beats. */
const beatOf = (bpm: number, beats: number, sure = 0.5): Partial<HeardSound> => ({
  tempo: { value: { bpm, beats }, sure },
})

describe('a sound that is longer than about a minute', () => {
  it('is no loop for how it sounds', () => {
    expect(round('Slow Harbour.wav', 65)).toMatchObject({ value: false, from: 'sound' })
    expect(round('Slow Harbour.wav', 240)).toMatchObject({ value: false, from: 'sound' })
    // 32 bars at 120.
    expect(round('Slow Harbour.wav', 64)).toMatchObject({ value: true, from: 'sound' })
  })

  it('is one where its name or a folder says so, if only by a word for breaks', () => {
    expect(round('Slow Harbour Loop.wav', 90)).toMatchObject({ value: true, from: 'name' })
    expect(round('Piano Loops/Slow Harbour.wav', 90)).toMatchObject({ value: true, from: 'name' })
    expect(round('Old Breaks/Slow Harbour.wav', 90).value).toBe(true)
  })

  it('is one where it is whole bars of the tempo in its name', () => {
    // 40 bars at 120, and a third of a second more than that.
    expect(round('Slow Harbour 120bpm.wav', 80)).toMatchObject({ value: true, from: 'name' })
    expect(round('Slow Harbour 120bpm.wav', 80.3).value).toBe(false)
  })

  it('is one where its file says so, and not where a program wrote that without a tempo that fits', () => {
    const says = (seconds: number, tempo: number) =>
      round('Slow Harbour.wav', seconds, {}, { facts: { oneShot: false, tempo } })
    expect(says(80, 90)).toMatchObject({ value: true, from: 'file' })
    expect(says(80.3, 120)).toMatchObject({ value: false, from: 'sound' })
  })

  it('is one where a person says so', () => {
    const corrections = [{ by: 'person', loop: true }] as const
    expect(round('Slow Harbour.wav', 90, {}, { corrections })).toMatchObject({
      ...{ value: true, from: 'person' },
    })
  })
})

describe('a sound of more than a few bars that dies away', () => {
  it('ends, and does not go round', () => {
    expect(round('Slow Harbour.wav', 30, { after: 0.7 })).toMatchObject({
      ...{ value: false, from: 'sound' },
    })
    expect(round('Slow Harbour.wav', 30, { after: 0.45 }).value).toBe(true)
  })

  it('may be silent for a beat of its own tempo, after the last of its hits', () => {
    // A beat is a second here.
    const slow = { heard: beatOf(60, 32) }
    expect(round('Slow Harbour.wav', 32, { after: 0.9 }, slow).value).toBe(true)
    expect(round('Slow Harbour.wav', 32, { after: 1.1 }, slow).value).toBe(false)
    // And under half a second here.
    const fast = { heard: beatOf(150, 64) }
    expect(round('Slow Harbour.wav', 25.6, { after: 0.45 }, fast).value).toBe(false)
  })

  it('goes round all the same where it is a few bars, or where its name says so', () => {
    expect(round('Slow Harbour.wav', 9.5, { after: 0.7 }).value).toBe(true)
    expect(round('Slow Harbour.wav', 10.5, { after: 0.7 }).value).toBe(false)
    expect(round('Slow Harbour Loop.wav', 30, { after: 0.7 }).value).toBe(true)
  })

  it('goes round where it was cut to whole bars of a tempo that was surely heard', () => {
    // Sixteen beats of .68 s, and its last hit dies away before the last of them begins.
    const sixteen = { heard: beatOf((16 * 60) / 10.87, 16, 0.75) }
    expect(round('Slow Harbour.wav', 10.87, { after: 0.9 }, sixteen)).toMatchObject({
      ...{ value: true, from: 'sound' },
    })
    // It can begin in silence as well, and a bar of that is two seconds here.
    const cut = { heard: beatOf(120, 64, 0.75) }
    expect(round('Slow Harbour.wav', 32, { before: 0.2, after: 0.2 }, cut).value).toBe(true)
    expect(round('Slow Harbour.wav', 32, { after: 1.9 }, cut).value).toBe(true)
    expect(round('Slow Harbour.wav', 32, { after: 2.1 }, cut).value).toBe(false)
    // Not half a beat more than that.
    expect(round('Slow Harbour.wav', 32.2, { after: 1.9 }, cut).value).toBe(false)
    // A tempo that was hardly heard is no evidence, and 21 beats are no whole bars.
    const unsure = { heard: beatOf(120, 64) }
    expect(round('Slow Harbour.wav', 32, { after: 0.9 }, unsure).value).toBe(false)
    const uneven = { heard: beatOf(90, 21, 0.75) }
    expect(round('Slow Harbour.wav', 14, { after: 0.9 }, uneven).value).toBe(false)
    // A piece is as long as whole bars too where a program wrote it, and 24 of them are no loop.
    const piece = { heard: beatOf(96, 96, 0.75) }
    expect(round('Slow Harbour.wav', 60, { after: 1.2 }, piece).value).toBe(false)
  })

  it('ends as well where it begins in silence and ends in it, however short that is', () => {
    expect(round('Slow Harbour.wav', 30, { before: 0.2, after: 0.2 }).value).toBe(false)
    expect(round('Slow Harbour.wav', 30, { before: 0.2 }).value).toBe(true)
    // What packs a sound leaves so much at both of its ends.
    expect(round('Slow Harbour.wav', 30, { before: 0.08, after: 0.08 }).value).toBe(true)
  })

  it('has a tempo only by a word for it, as all that is played once', () => {
    const making = (after: number): Making => ({
      seconds: 32,
      heard: {
        ...{ loop: { value: true, sure: 0.9 }, ...beatOf(120, 64, 0.75) },
        ...{ beginSec: 0, attackSec: 0, tailSec: 32 - after },
      },
    })
    expect(madeSound('Slow Harbour.wav', making(0)).tempo?.value).toBe(120)
    expect(madeSound('Slow Harbour.wav', making(3)).tempo).toBeNull()
  })
})
