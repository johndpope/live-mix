// What the lanes of the picture show where there is little room: every part
// has one, and whatever a part plays is drawn in it. The rows that have no name
// are thin and stand under the others, which say how many those are.

import { describe, expect, it } from 'vitest'

import { MOST_PARTS } from '../piece/parts'
import { laneStrips } from '../report/lanes'
import { type Axis, type PictureLane, type Strip } from '../report/picture'

/** What a picture has for its lanes beside its other strips. */
const ROOM = 1196
const AXIS: Axis = {
  ...{ from: 200, to: 1190, seconds: 16 },
  column: (sec) => 200 + Math.floor((sec / 16) * 990),
}

interface Bar {
  readonly x: number
  readonly y: number
  readonly high: number
}

/** The bars and the words of a strip, as they are drawn. */
function drawn(strip: Strip): { bars: Bar[]; words: string[] } {
  const bars: Bar[] = []
  const words: string[] = []
  strip.draw(
    { fill: (x, y, _, high) => bars.push({ x, y, high }), write: (text) => words.push(text) },
    AXIS,
  )
  return { bars, words }
}

/** Whether the words at the foot of a lane are free of those under it: the height of two letters' halves is between them. */
const isFree = ({ marks, high }: Strip): boolean => (marks?.at(-1)?.middle ?? 0) + 7 < high + 4

const highOf = (strips: readonly Strip[]): number => strips.reduce((sum, { high }) => sum + high, 0)

/** A recording of which so many pieces are played, one every quarter of a second and the first of them again at the end. */
const cutInto = (count: number, name = 'cut'): PictureLane => ({
  name,
  pieces: new Map(Array.from({ length: count }, (_, n) => [`p${n}`, n])),
  notes: [...Array.from({ length: count }, (_, n) => [n / 4, n] as const), [15, 0] as const].map(
    ([atSec, note]) => ({ ...{ atSec, note, durSec: 0.2 }, gain: 0.7 }),
  ),
})
const NOTES: PictureLane = {
  name: 'keys',
  notes: [60, 64, 72].map((note, n) => ({ ...{ note, atSec: 4 * n }, durSec: 2, gain: 0.7 })),
}

describe('a part that plays more pieces than there are rows for', () => {
  const strips = laneStrips([cutInto(50), NOTES, cutInto(30), cutInto(2)], ROOM, false)

  it('has a row with a name for those played most, and a thin one for each other', () => {
    expect(highOf(strips)).toBeLessThanOrEqual(ROOM)
    expect(strips.map(({ name }) => name)).toEqual(['cut', 'keys', 'cut', 'cut'])
    for (const [strip, count] of [
      [strips[0], 50],
      [strips[2], 30],
    ] as const) {
      const marks = strip.marks ?? []
      const named = marks.length - 1
      expect(named).toBeGreaterThan(10)
      expect(marks.at(-1)?.text).toBe(`${count - named} more`)
      // The one that is played twice has a name, though it is the last.
      expect(marks.at(-2)?.text).toBe('p0')
      const { bars } = drawn(strip)
      expect(bars).toHaveLength(count + 1)
      const thin = bars.filter(({ high }) => high < 5)
      expect(thin).toHaveLength(count - named)
      // Each has a height of its own under all that have a name, and stays in its strip.
      const lowest = Math.max(
        ...bars.filter(({ high }) => high >= 5).map(({ y, high }) => y + high),
      )
      expect(new Set(thin.map(({ y }) => y)).size).toBe(thin.length)
      for (const { y, high } of thin) {
        expect(y).toBeGreaterThanOrEqual(lowest)
        expect(y + high).toBeLessThan(strip.high)
      }
      // They take no more height than each needs to be told from the next, or the words beside them.
      expect(strip.high).toBe(4 + 20 * named + Math.max(20, 3 * thin.length) + 3)
      // A piece that begins later in the recording is higher, there too.
      const inTime = [...thin].sort((a, b) => a.x - b.x).map(({ y }) => y)
      expect(inTime).toEqual([...inTime].sort((a, b) => b - a))
    }
  })

  it('takes nothing from one that has few', () => {
    expect(strips[3].marks?.map(({ text }) => text)).toEqual(['p1', 'p0'])
    expect(drawn(strips[3]).bars.map(({ high }) => high)).toEqual([10, 10, 10])
    expect(drawn(strips[1]).bars).toHaveLength(3)
  })
})

describe('as many parts as a piece can have', () => {
  const PEDAL = [{ atSec: 2, durSec: 3, depth: 1 }]
  it.each<[string, PictureLane, string]>([
    ['pieces of a recording', cutInto(33), '32 more'],
    ['notes with a pedal', { ...NOTES, pedal: PEDAL }, 'pedal'],
  ])('all have a lane with everything they play: %s', (_, lane, mark) => {
    const strips = laneStrips(Array<PictureLane>(MOST_PARTS).fill(lane), ROOM, false)
    expect(strips.map(({ name }) => name)).toEqual(Array(MOST_PARTS).fill(lane.name))
    expect(highOf(strips)).toBeLessThanOrEqual(ROOM)
    for (const strip of strips) {
      expect(strip.marks?.at(-1)?.text).toBe(mark)
      const { bars } = drawn(strip)
      expect(bars.length).toBe(lane.notes.length + (lane.pedal?.length ?? 0))
      expect(isFree(strip)).toBe(true)
      for (const { y, high } of bars) expect(y + high).toBeLessThanOrEqual(strip.high)
    }
  })

  it('and of more than that the last are left out, which is said', () => {
    const strips = laneStrips(Array<PictureLane>(100).fill(cutInto(3)), ROOM, false)
    expect(highOf(strips)).toBeLessThanOrEqual(ROOM)
    const last = strips[strips.length - 1]
    expect(last.name).toBe('left out')
    expect(strips.length - 1).toBeGreaterThan(30)
    expect(drawn(last).words).toEqual([`${101 - strips.length} parts, for want of room`])
    // Those that are in it can be read all the same.
    for (const strip of strips.slice(0, -1)) {
      expect(strip.marks?.map(({ text }) => text)).toEqual(['p0', '2 more'])
      expect(isFree(strip)).toBe(true)
    }
  })
})
