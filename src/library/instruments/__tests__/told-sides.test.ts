// What is said of an instrument whose notes stand to one side. Each begins with
// how far they lean, so what is told of them is known from that.

import { describe, expect, it } from 'vitest'

import { evened, type Measured, type MeasuredKey } from '../even'
import { type Take } from '../own'
import { MOST_LEAN } from '../stroke'
import { told } from '../told'
import { heard } from './made-strokes'

/** A recording of a note whose right side is so many dB louder than its left. One without that has one channel. */
const leaning = (key: number, lean?: number, take: Partial<Take> = {}): Measured =>
  heard(
    `${key} by ${lean}`,
    { note: { value: key, sure: 1 }, ...(lean !== undefined && { lean }) },
    take,
  )

/** What is weak in keys that have such recordings, two of each, so that nothing else is. */
const weakOf = (...keys: readonly (readonly [key: number, ...leans: (number | undefined)[]])[]) =>
  weakIn(
    keys.map(([key, ...leans]) => ({ key, takes: twice(leans.map((by) => leaning(key, by))) })),
  )
const twice = (takes: readonly Measured[]) => (takes.length > 1 ? takes : [...takes, ...takes])
const weakIn = (keys: readonly MeasuredKey[]) => told(evened(keys), keys).weak

const TO_THE_MIDDLE =
  '{"device":"utility","params":{"width":0}} among the "effects" of its part puts all of it in the middle.'

describe('an instrument whose notes lean to one side', () => {
  it('is told where a tune jumps, with which notes, to which side and by how much', () => {
    // Six notes of a flute, three of them from beside the microphones.
    expect(weakOf([69, -2.5], [72, 2.7], [76, -11.5], [81, -8.9], [84, 2.1], [88, -13.5])).toEqual([
      `E5, A5 and E6 lean to the left by 9 to 14 dB, so a tune jumps sideways there. ${TO_THE_MIDDLE}`,
    ])
    expect(weakOf([60, 0], [64, 14.2], [67, 1])).toEqual([
      `E4 leans to the right by 14 dB, so a tune jumps sideways there. ${TO_THE_MIDDLE}`,
    ])
    expect(weakOf([60, -12], [64, 4], [67, 10])).toEqual([
      `C4 leans to the left by 12 dB and G4 to the right by 10 dB, so a tune jumps sideways there. ${TO_THE_MIDDLE}`,
    ])
  })

  it('is told from 9 dB on where the one beside it is as far away, and not where they cross the room', () => {
    expect(weakOf([60, 0], [64, -8.4], [67, 0])).toEqual([])
    expect(weakOf([60, 0], [64, -9], [67, 0])).toHaveLength(1)
    expect(weakOf([60, -2], [64, -10], [67, -2])).toEqual([])
    // As a piano is recorded: from 14 dB on the left to 14 dB on the right, by 2 dB for each key.
    const across = Array.from({ length: 15 }, (_, i) => [48 + 3 * i, 2 * i - 14] as const)
    expect(weakOf(...across)).toEqual([])
    // One of those that stands elsewhere is heard to.
    expect(weakOf(...across.map(([key, by]) => [key, key === 69 ? 12 : by] as const))).toHaveLength(
      1,
    )
  })

  it('is told where a quarter of the keys lean so far, and not of a good recording of a piano', () => {
    const middle = [60, 62, 64, 65, 67].map((key) => [key, 0] as const)
    expect(weakOf([57, -14], [59, -14], ...middle)).toHaveLength(1)
    expect(weakOf([59, -14], ...middle)).toEqual([])
    // How a grand piano leans in each third half step from A0 on, between two microphones over its strings.
    // Where the room takes most of one tone away from one of them, that key leans far.
    const grand = [
      ...[-3.4, -4.1, -3.4, -2.9, -3, -2.7, -1, -3.4, -2.3, -7, 4, -2.3, 0.6, 5.2, 2.1, 0.9],
      ...[7.4, 4.9, 13.2, 4.3, 5.3, -2.3, 8.4, -2.3, -3.1, -2.6, -0.9, 0, -1.7, 0.6],
    ]
    expect(weakOf(...grand.map((lean, i) => [21 + 3 * i, lean] as const))).toEqual([])
  })

  it('is told of the whole of it where every note leans the same way by 9 dB or more', () => {
    expect(weakOf([60, -10.2], [64, -17.8], [67, -9])).toEqual([
      `All of it leans to the left by 9 to 18 dB. ${TO_THE_MIDDLE}`,
    ])
    expect(weakOf([60, 12])[0]).toBe(`All of it leans to the right by 12 dB. ${TO_THE_MIDDLE}`)
    expect(weakOf([60, -10], [64, -8.4], [67, -9])).toEqual([])
    expect(weakOf([60, -10], [64, 10])).toEqual([
      `C4 leans to the left by 10 dB and E4 to the right by 10 dB, so a tune jumps sideways there. ${TO_THE_MIDDLE}`,
    ])
  })

  it('says no more of a side with nothing on it than that it is so far down', () => {
    expect(weakOf([60, -MOST_LEAN], [64, -MOST_LEAN])).toEqual([
      `All of it leans to the left by 40 dB or more. ${TO_THE_MIDDLE}`,
    ])
    expect(weakOf([60, 0], [64, -12], [67, -MOST_LEAN])).toEqual([
      `E4 and G4 lean to the left by 12 dB or more, so a tune jumps sideways there. ${TO_THE_MIDDLE}`,
    ])
  })

  it('counts the recordings of one key together, and one with a single channel as in the middle', () => {
    expect(weakOf([60, 0], [64, 0, -10], [67, 0])).toEqual([])
    expect(weakOf([60, 0], [64, -4, -14, -12], [67, 0])[0]).toMatch(
      /^E4 leans to the left by 10 dB,/,
    )
    expect(weakOf([60, undefined], [64, undefined])).toEqual([])
    expect(weakOf([60, undefined], [64, -12])[0]).toMatch(/^E4 leans to the left by 12 dB,/)
  })

  it('says nothing of a kit, nor of a note that was given its place or is not there now', () => {
    const drums = [-12, 0, 12].map((lean, i): MeasuredKey => {
      const one = leaning(36 + i, lean)
      return { key: 36 + i, drum: ['kick', 'snare', 'clap'][i], takes: [one, { ...one }] }
    })
    expect(weakIn(drums).filter((said) => said.includes('lean'))).toEqual([])
    const placed = twice([leaning(64, -12, { pan: 0.5 })])
    const middle = [60, 67].map((key) => ({ key, takes: twice([leaning(key, 0)]) }))
    expect(weakIn([middle[0], { key: 64, takes: placed }, middle[1]])).toEqual([])
    const away = { ...leaning(64, -12), stroke: undefined, stays: true }
    const beside = { key: 60, takes: twice([leaning(60, -12)]) }
    expect(weakIn([beside, { key: 64, takes: [away] }])).toEqual([
      expect.stringMatching(/ was away when this was made/),
    ])
  })
})
