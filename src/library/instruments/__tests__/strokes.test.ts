// What is found in a recording that somebody played. Each is laid out of plucks
// whose notes, levels and places are known, so what should be kept is as well.

import { describe, expect, it, vi } from 'vitest'

import {
  hertz,
  laid,
  noise,
  RATE,
  shaped,
  thump,
  tick,
  tone,
} from '../../__tests__/fixtures/made-audio'
import { hearSound } from '../../hear'
import { type FoundStroke, strokesIn } from '../strokes'
import { centsHeard, pluck, type Pluck } from './made-plucks'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 120_000 })

/** A pluck at its place, and when a finger damps it: as the next is struck, unless it is told to ring on. */
interface Struck extends Pluck {
  readonly at: number
  readonly ringsOn?: boolean
  readonly dampedAt?: number
}

/** Plucks one after another. */
function take(strokes: readonly Struck[], seconds: number): Float32Array {
  return laid(
    seconds,
    strokes.map(({ at, ringsOn = false, dampedAt, ...one }, i) => {
      const until = ringsOn ? seconds : (dampedAt ?? strokes[i + 1]?.at ?? seconds)
      const long = until - at + 0.02
      const damped = shaped(pluck({ ...one, seed: i + 1 }, Math.min(4, long)), (sec) =>
        ringsOn ? 1 : Math.min(1, Math.max(0, (long - sec) / 0.02)),
      )
      return [at, damped] as const
    }),
  )
}

/** A pluck that a finger damps after so many seconds. */
const damped = (key: number, seconds: number, db = 0): Float32Array =>
  shaped(pluck({ key, db }, seconds), (sec) => Math.min(1, (seconds - sec) / 0.02))

const found = (...channels: readonly Float32Array[]) =>
  strokesIn({ channels, sampleRate: RATE }, hearSound(channels, RATE))

const keysOf = (strokes: readonly FoundStroke[]): (number | undefined)[] =>
  strokes.map(({ kept }) => kept?.key)

describe('the strokes of a line', () => {
  const notes: readonly Pluck[] = [
    { key: 45, cents: 7, db: -2 },
    { key: 52, cents: -11, db: 1 },
    { key: 57, cents: 4, db: -3 },
    { key: 45, cents: 6, db: 0 },
    { key: 60, cents: -6, db: 2 },
    { key: 64, cents: 9, db: -1 },
  ]
  const audio = take(
    notes.map((one, i) => ({ ...one, at: 0.4 + 0.9 * i })),
    6.4,
  )
  const { strokes, plays } = found(audio)

  it('are found where they are struck, each with its key', () => {
    expect(plays).toBe('line')
    expect(keysOf(strokes)).toEqual(notes.map(({ key }) => key))
    strokes.forEach(({ atSec }, i) => {
      expect(Math.abs(atSec - 0.4 - 0.9 * i), `${i}`).toBeLessThan(0.006)
    })
  })

  it('begin right before that, and end before the next one', () => {
    strokes.forEach(({ kept }, i) => {
      const [from, to] = [kept?.stroke.from ?? 0, kept?.stroke.to ?? 0].map((at) => at / RATE)
      expect(from).toBeLessThanOrEqual(0.4 + 0.9 * i + 0.001)
      expect(from).toBeGreaterThan(0.4 + 0.9 * i - 0.012)
      if (i < notes.length - 1) expect(to).toBeLessThan(0.4 + 0.9 * (i + 1))
    })
  })

  it('are as far out of tune and as loud as they were made', () => {
    strokes.forEach(({ kept }, i) => {
      const off = 100 * ((kept?.stroke.note?.value ?? 0) - notes[i].key)
      expect(Math.abs(off - (notes[i].cents ?? 0)), `${i}`).toBeLessThan(2)
    })
    const [first, again] = [strokes[0], strokes[3]].map(({ kept }) => kept?.stroke.db ?? 0)
    expect(again - first).toBeCloseTo(2, 0)
  })
})

describe('a note that rings', () => {
  it('is one stroke, though it gets louder again where its strings are not wholly in tune', () => {
    const strings = [
      { cents: -2.1, db: -1, rings: 7.2 },
      { cents: 5.2, db: -1, rings: 7.4 },
      { cents: 1.6, db: -3, rings: 8.1 },
    ].map((string) => pluck({ key: 74, seed: 1, ...string }, 4.5))
    const together = strings[0].map((_, i) => strings.reduce((sum, one) => sum + one[i] / 3, 0))
    const { strokes } = found(
      laid(7.4, [
        [0.1, damped(48, 1)],
        [1.3, together],
        [5.8, damped(55, 1.4)],
      ]),
    )
    expect(keysOf(strokes)).toEqual([48, 74, 55])
    expect(strokes[1].kept?.stroke.ringsSec).toBeGreaterThan(3)
  })

  it('is struck again where somebody does so, softer or louder', () => {
    const { strokes } = found(
      laid(5.6, [
        [0.1, damped(57, 1.2)],
        [1.3, damped(57, 1.2, -9)],
        [2.5, damped(57, 1.2, -3)],
        [3.9, damped(64, 1.4)],
      ]),
    )
    expect(strokes.map(({ atSec }) => Math.round(10 * atSec) / 10)).toEqual([0.1, 1.3, 2.5, 3.9])
  })

  it('is not struck again where it hums after it has rung out', () => {
    const hums = (db: number): Float32Array =>
      shaped(
        tone(0.8, hertz(57), [
          [1, 0.3],
          [2, 0.1],
        ]),
        (sec) => 10 ** (db / 20) * Math.min(1, sec / 0.06, (0.8 - sec) / 0.1),
      )
    const strokesWith = (db: number): readonly FoundStroke[] =>
      found(
        laid(6.2, [
          [0, noise(6.2, 0.00003)],
          [0.1, damped(50, 1)],
          [1.3, damped(57, 1)],
          [2.5, hums(db)],
          [3.6, damped(52, 1)],
          [4.8, damped(59, 1)],
        ]),
      ).strokes
    expect(keysOf(strokesWith(-36))).toEqual([50, 57, 52, 59])
    // Somebody can play it as softly as this.
    expect(keysOf(strokesWith(-16))).toEqual([50, 57, 57, 52, 59])
  })

  it('is played again where it comes up slowly, with nothing in it that is struck', () => {
    const drawn = (key: number): Float32Array =>
      shaped(
        tone(1.2, hertz(key), [
          [1, 0.3],
          [2, 0.2],
          [3, 0.12],
          [4, 0.06],
          [5, 0.03],
        ]),
        (sec) => Math.min(1, sec / 0.08, (1.2 - sec) / 0.02) * 10 ** (-0.5 * sec),
      )
    const { strokes } = found(
      laid(5.4, [
        [0.1, drawn(57)],
        [1.3, drawn(57)],
        [2.5, drawn(57)],
        [3.9, drawn(64)],
      ]),
    )
    expect(keysOf(strokes)).toEqual([57, 57, 57, 64])
  })
})

describe('a stroke that others ring in', () => {
  it('is tuned by its own partials over its first second, and not over its first moment', () => {
    // It is struck so hard that its string is drawn tight, and comes down from there.
    for (const key of [40, 52]) {
      const one = { key, cents: -4, glide: 60 }
      const { strokes } = found(
        laid(4.5, [
          [0.1, pluck({ key: 45, rings: 9 }, 4)],
          [1.2, pluck(one, 1.3)],
          [2.9, pluck({ key: 59, db: 6 }, 1.4)],
        ]),
      )
      const { kept } = strokes[1]
      expect(kept).toMatchObject({ key, rung: true })
      const off = 100 * ((kept?.stroke.note?.value ?? 0) - key)
      expect(Math.abs(off - centsHeard(one)), `${key}`).toBeLessThan(5)
    }
  })
})

describe('a stroke that the recording begins with', () => {
  it('is one like the others, from the first frame on', () => {
    for (const key of [33, 45, 64]) {
      const { strokes } = found(
        take(
          [
            { key, at: 0 },
            { key: key + 5, at: 1.1 },
            { key: key + 9, at: 2.2 },
          ],
          3.4,
        ),
      )
      expect(keysOf(strokes), `${key}`).toEqual([key, key + 5, key + 9])
      expect(strokes[0].kept?.stroke.from, `${key}`).toBe(0)
    }
  })
})

describe('a stroke with more in it than its note', () => {
  it('is one like the others where that is over at once, as the tones of a body are', () => {
    const keys = [40, 45, 47, 52]
    const body = shaped(
      tone(0.6, 98, [
        [1, 0.5],
        [1.76, 0.5],
      ]),
      (sec) => 10 ** (-6 * sec),
    )
    const { strokes } = found(
      laid(
        6.3,
        keys.flatMap((key, i) => [
          [0.1 + 1.5 * i, pluck({ key }, 1.4)] as const,
          [0.1 + 1.5 * i, body] as const,
        ]),
      ),
    )
    expect(keysOf(strokes)).toEqual(keys)
    strokes.forEach(({ kept }, i) => {
      expect(Math.abs((kept?.stroke.note?.value ?? 0) - keys[i]), `${i}`).toBeLessThan(0.02)
    })
  })

  it('is one like the others where that is its own, as in a low voice with its power far over its note', () => {
    /** A vowel: each partial is as loud as a throat lets it through. */
    const sung = (key: number, sec: number): Float32Array => {
      const hz = hertz(key)
      const partials = Array.from({ length: Math.floor(5000 / hz) }, (_, i) => {
        const through = (at: number, wide: number, loud: number): number =>
          loud / (1 + (((i + 1) * hz - at) / wide) ** 2)
        const loud = through(660, 80, 1) + through(1100, 90, 0.8) + through(2500, 120, 0.3)
        return [i + 1, (0.1 * loud) / Math.sqrt(i + 1)] as const
      })
      return shaped(tone(sec, hz, partials), (at) => Math.min(1, at / 0.04, (sec - at) / 0.06))
    }
    const keys = [36, 38, 41, 40]
    const { strokes } = found(
      laid(
        6.4,
        keys.map((key, i) => [0.2 + 1.5 * i, sung(key, 1.2)] as const),
      ),
    )
    expect(keysOf(strokes)).toEqual(keys)
    expect(strokes.filter(({ kept }) => kept?.rung)).toEqual([])
  })

  it('is told as that where another is as loud in it, however far over it that lies', () => {
    const lows = [45, 50]
    const { strokes } = found(
      laid(
        3.2,
        lows.flatMap((key, i) =>
          [key, key + 49].map((its) => [0.1 + 1.5 * i, damped(its, 1.3)] as const),
        ),
      ),
    )
    expect(strokes.map(({ left }) => left)).toEqual(['several', 'several'])
  })

  it('is told as that where another is as loud in it, however soon that is over', () => {
    const { strokes } = found(
      laid(4.7, [
        [0.1, damped(41, 1.3)],
        [1.6, damped(38, 1.3)],
        [1.6, pluck({ key: 71, rings: 1 }, 1.3)],
        [3.1, damped(38, 1.3)],
      ]),
    )
    expect(strokes.map(({ kept, left }) => kept?.key ?? left)).toEqual([41, 'several', 38])
    // The low one is all that was read there.
    expect(strokes[1].read).toEqual([38])
  })

  it('is told as that, and not as one that others still sound in, where a chord has a note of the one before', () => {
    /** Chords one after another, each damped before the next. */
    const strokesOf = (chords: readonly (readonly number[])[], db: number) => {
      const strokes = chords.flatMap((keys, i) =>
        keys.map((key, n) => [0.1 + 1.35 * i, damped(key, 1.2, n === 0 ? 0 : db)] as const),
      )
      return found(laid(6, strokes)).strokes
    }
    const lefts = (...those: Parameters<typeof strokesOf>) =>
      strokesOf(...those).map(({ left }) => left)
    const triads = [
      [48, 52, 55],
      [48, 53, 57],
      [47, 50, 55],
      [48, 52, 55],
    ]
    const even = strokesOf(triads, 0)
    expect(even.map(({ left }) => left)).toEqual(['several', 'several', 'several', 'several'])
    // Some of its notes are known all the same, and none that nobody played.
    even.forEach(({ read = [] }, i) => {
      expect(read).not.toEqual([])
      expect(triads[i]).toEqual(expect.arrayContaining([...read]))
    })
    // The softer ones are not read by themselves.
    expect(lefts(triads, -6)).toEqual(['beside', 'beside', 'beside', 'beside'])
    const pairs = [
      [64, 60],
      [65, 60],
      [65, 62],
      [64, 60],
    ]
    expect(lefts(pairs, -6)).toEqual(['beside', 'beside', 'beside', 'beside'])
    // All that the higher one has lies right beside something of so low a note.
    const low = [[50], [57], [30, 57], [52]]
    for (const db of [0, -6]) {
      expect(lefts(low, db), `${db}`).toEqual([undefined, undefined, 'several', undefined])
    }
  })

  it('has no note that was read there where nobody can be sure of it', () => {
    // The two are a half step short of an octave apart. The low one is read, and as likely as not it is there.
    const { strokes } = found(
      laid(4.6, [
        [0.1, damped(60, 1.2)],
        [1.6, damped(48, 1.2)],
        [1.6, damped(59, 1.2)],
        [3.1, damped(64, 1.2)],
      ]),
    )
    expect(strokes.map(({ kept, left }) => kept?.key ?? left)).toEqual([60, 'beside', 64])
    expect(strokes[1].read).toBeUndefined()
  })
})

describe('what is left out', () => {
  it('is what the next one comes too soon for', () => {
    const { strokes } = found(
      take(
        [
          { key: 45, at: 0.1 },
          { key: 52, at: 1.1 },
          { key: 57, at: 1.24 },
          { key: 50, at: 2.4 },
        ],
        3.6,
      ),
    )
    expect(keysOf(strokes)).toEqual([45, undefined, 57, 50])
    expect(strokes[1].left).toBe('short')
    // Which note it was is known all the same.
    expect(strokes.map(({ read }) => read)).toEqual([undefined, [52], undefined, undefined])
  })

  it('is what the next one cuts before it is softer: every longer note would stop dead with it', () => {
    const cutAfter = (seconds: number): FoundStroke =>
      found(
        take(
          [
            { key: 45, at: 0.1 },
            { key: 52, at: 1.1, rings: 8 },
            { key: 57, at: 1.1 + seconds },
          ],
          3.6,
        ),
      ).strokes[1]
    expect([0.26, 0.3, 0.36].map((seconds) => cutAfter(seconds).left)).toEqual([
      ...['short', 'short', 'short'],
    ])
    // A longer one that nobody can tell how to go on with is better than none on its key.
    expect(cutAfter(0.6).kept?.stroke.ringsOn).toBe(false)
    expect(cutAfter(1.5).kept?.stroke.ringsOn).toBe(true)
  })

  it('is several notes at once', () => {
    const chord = [40, 47, 56].map((key) => [1.2, pluck({ key }, 1.5)] as const)
    const { strokes } = found(
      laid(4, [[0.1, take([{ key: 45, at: 0 }], 1)], ...chord, [2.8, pluck({ key: 50 }, 1)]]),
    )
    expect(strokes.filter(({ kept }) => kept).map(({ kept }) => kept?.key)).toEqual([45, 50])
    expect(strokes.filter(({ left }) => left).length).toBeGreaterThan(0)
  })

  it('is what is hardly heard for the ones before it', () => {
    const { strokes } = found(
      take(
        [
          { key: 45, at: 0.1, db: 6, rings: 12, ringsOn: true },
          { key: 52, at: 0.9, db: -8 },
          { key: 57, at: 3, db: 0 },
        ],
        4.4,
      ),
    )
    expect(keysOf(strokes)).not.toContain(52)
  })

  /** A stroke at 52, so loud beside another one that was struck a second before it and rings on. */
  const over = (db: number): FoundStroke => {
    const { strokes } = found(
      laid(4.5, [
        [0.1, pluck({ key: 45, rings: 9 }, 4)],
        [1.2, pluck({ key: 52, db }, 1.3)],
        [2.9, pluck({ key: 57, db: 6 }, 1.4)],
      ]),
    )
    return strokes[1]
  }

  it('is one that the note before it is nearly as loud in, while a louder one is kept and told of', () => {
    expect(over(-6).left).toBe('rung')
    expect(over(0).kept).toMatchObject({ key: 52, rung: true })
  })

  it('is as good as alone where the note before it is no louder in it than a room is', () => {
    // What a room leaves of the notes before is still there under the next one.
    const [louder, softer] = [over(4), over(7)].map(({ kept }) => kept)
    expect(Math.abs((louder?.rest.all ?? 0) + 13.6)).toBeLessThan(1)
    expect(louder?.rung).toBe(true)
    expect(Math.abs((softer?.rest.all ?? 0) + 16.7)).toBeLessThan(1)
    expect(softer?.rung).toBe(false)
  })

  it('is one that a note far over it rings on in, right where its own partials lie', () => {
    const under = (key: number, rings: number): FoundStroke =>
      found(
        take(
          [
            { key, at: 0.1, rings, ringsOn: true },
            { key: 45, at: 0.8 },
          ],
          2,
        ),
      ).strokes[1]
    expect([81, 94].map((key) => under(key, 9).left)).toEqual(['rung', 'rung'])
    // Softer by then, it is told of the stroke.
    expect(under(94, 3).kept).toMatchObject({ key: 45, rung: true })
  })

  it('is none that has those partials as loud by itself, once the note before it is over', () => {
    /** What is told of a string at 33 after a note that is damped before it. */
    const after = (key: number, partials: readonly (readonly [number, number])[]) => {
      const low = shaped(
        tone(1.4, hertz(33), partials),
        (sec) => Math.min(1, sec / 0.002, (1.4 - sec) / 0.02) * Math.exp(-1.2 * sec),
      )
      const { strokes } = found(
        laid(3, [
          [0.1, damped(key, 1.25)],
          [1.4, low],
        ]),
      )
      return strokes.map(({ kept }) => [kept?.key, kept?.rung])
    }
    const high = Array.from(
      { length: 40 },
      (_, i) => [i + 1, 0.004 / Math.sqrt(1 + i / 12)] as const,
    )
    expect(after(69, high)).toEqual([
      [69, false],
      [33, false],
    ])
    // One of the lowest is often far louder than those about it by itself.
    const third = high.map(([partial, loud]) => [partial, partial === 3 ? 4 * loud : loud] as const)
    expect(after(52, third)).toEqual([
      [52, false],
      [33, false],
    ])
  })

  it('is a note that rings on once those over it are over: nothing is struck there', () => {
    const { strokes } = found(
      take(
        [
          { key: 43, at: 0.1, db: 6, rings: 9, ringsOn: true },
          { key: 62, at: 1.5, db: 3 },
          { key: 66, at: 2, db: 3, dampedAt: 2.6 },
        ],
        5,
      ),
    )
    expect(strokes.map(({ atSec }) => Math.round(10 * atSec) / 10)).toEqual([0.1, 1.5, 2])
    // The low one is as loud in the second as that is itself.
    expect(strokes.map(({ left }) => left)).toEqual([undefined, 'rung', undefined])
    const end = strokes[2].kept?.stroke.to ?? Infinity
    expect(end / RATE).toBeLessThan(2.7)
  })

  it('is a note that goes to another', () => {
    let phase = 0
    const slid = Float32Array.from({ length: RATE }, (_, i) => {
      phase += (2 * Math.PI * hertz(57 + 0.9 * (i / RATE))) / RATE
      return 0.4 * Math.sin(phase) * Math.exp((-3 * i) / RATE)
    })
    const { strokes } = found(
      laid(3.4, [
        [0.1, take([{ key: 45, at: 0 }], 1)],
        [1.2, slid],
        [2.3, pluck({ key: 50 }, 1)],
      ]),
    )
    expect(keysOf(strokes)).toContain(45)
    expect(keysOf(strokes)).not.toContain(57)
  })

  it('is a note that another one follows in, which nobody heard begin', () => {
    /** A vowel sung on a note that goes up and down by so many cents, with how loud its partials are. */
    const sung = (key: number, cents: number, partials: readonly number[]): Float32Array => {
      let phase = 0
      return Float32Array.from({ length: 0.75 * RATE }, (_, i) => {
        const sec = i / RATE
        const bent = (cents / 200) * (1 - Math.cos((2 * Math.PI * sec) / 0.4))
        phase += (2 * Math.PI * hertz(key + bent)) / RATE
        const wave = partials.reduce(
          (sum, db, n) => sum + 10 ** (db / 20) * Math.sin((n + 1) * phase),
          0,
        )
        return 0.08 * wave * Math.min(1, sec / 0.1, (0.75 - sec) / 0.1)
      })
    }
    const first = sung(58, 0, [0, -2, -1, -10, -14, -14, -20, -20, -20, -20])
    const second = sung(44, 70, [-8, -9, -11, -11, 0, -5, -17, -18, -15, -8])
    const next = pluck({ key: 50 }, 1.2)
    const kept = (...sounds: Parameters<typeof laid>[1]) => found(laid(4, sounds)).strokes
    expect(keysOf(kept([0.3, first], [2.3, next]))).toEqual([58, 50])
    // In one breath with another, there is a note in it that is none of its key.
    const both = kept([0.3, first], [0.95, second], [2.3, next])
    expect(both.map(({ left }) => left)).toEqual(['bent', undefined])
    expect(keysOf(both)).toEqual([undefined, 50])
  })

  it('is a note that is bent far, and none that is bent a little', () => {
    const bent = (halfSteps: number): FoundStroke => {
      let phase = 0
      const string = Float32Array.from({ length: 1.3 * RATE }, (_, i) => {
        phase += (2 * Math.PI * hertz(57 + halfSteps * Math.min(1, i / RATE))) / RATE
        const wave = [1, 2, 3, 4].reduce(
          (sum, partial) => sum + Math.sin(partial * phase) / partial,
          0,
        )
        return 0.3 * wave * Math.exp((-2 * i) / RATE)
      })
      const { strokes } = found(
        laid(4, [
          [0.1, pluck({ key: 45 }, 1)],
          [1.2, string],
          [2.6, pluck({ key: 50 }, 1.2)],
        ]),
      )
      return strokes[1]
    }
    expect(bent(0.7).left).toBe('bent')
    expect(bent(0.3).kept?.key).toBe(57)
  })
})

describe('which strokes of a key are taken', () => {
  /** Why each of some strokes of one key was left out, by how long each of them lasts. */
  const leftOf = (long: readonly number[]): (string | undefined)[] => {
    let at = 0.1
    const strokes = long.map((seconds) => {
      const own = { key: 50, at }
      at += seconds
      return own
    })
    const { strokes: those } = found(take([...strokes, { key: 57, at }], at + 1))
    return those.slice(0, long.length).map(({ left }) => left)
  }

  it('are the four that ring the longest, in their order', () => {
    expect(leftOf([0.8, 1, 0.85, 1.2, 0.9, 1.1])).toEqual([
      ...['more', undefined, 'more', undefined, undefined, undefined],
    ])
  })

  it('are none that is over long before the others, since every other note would stop short', () => {
    expect(leftOf([1.2, 0.4, 1, 0.5])).toEqual([undefined, 'short', undefined, 'short'])
    expect(leftOf([0.7, 0.9])).toEqual([undefined, undefined])
  })

  it('are none that stops dead where another one of the key rings on', () => {
    const { strokes } = found(
      take(
        [
          { key: 50, at: 0.1, rings: 3 },
          { key: 50, at: 0.8, rings: 14 },
          { key: 57, at: 1.4 },
        ],
        2.4,
      ),
    )
    expect(strokes.map(({ kept, left }) => kept?.stroke.ringsOn ?? left)).toEqual([
      ...[true, 'short', true],
    ])
  })

  it('are those that ring into the next only where there is no other', () => {
    const arpeggio = [43, 50, 55].flatMap((key, i) => [
      { key, at: 0.1 + 0.35 * i, rings: 2.5, ringsOn: true, db: 2 * i },
    ])
    const { strokes } = found(take(arpeggio, 3))
    expect(strokes.map(({ kept }) => kept?.rung)).toEqual([false, true, true])
    const alone = [...arpeggio, { key: 50, at: 5 }]
    const { strokes: more } = found(take(alone, 6.4))
    expect(more.filter(({ kept }) => kept?.key === 50).map(({ kept }) => kept?.rung)).toEqual([
      false,
    ])
    // It is as long as the one that is alone, and still it is not taken.
    const { strokes: both } = found(
      laid(8, [
        [0.1, pluck({ key: 45, rings: 9 }, 4)],
        [1.2, pluck({ key: 52, rings: 5 }, 1.3)],
        [5, pluck({ key: 52, rings: 5 }, 1.3)],
      ]),
    )
    expect(both.map(({ left }) => left)).toEqual([undefined, 'rung', undefined])
  })
})

describe('an instrument that is out of tune as a whole', () => {
  it('has its notes on the keys that all of them are as far away from', () => {
    const notes = [45, 52, 57, 60].map((key, i) => ({
      ...{ key, at: 0.1 + 0.8 * i, cents: -47 - (i % 2) * 5 },
    }))
    const { strokes } = found(take(notes, 3.4))
    expect(keysOf(strokes)).toEqual([45, 52, 57, 60])
  })
})

describe('a recording that has no notes', () => {
  it('has a stroke of each of its drums', () => {
    const beat = Array.from({ length: 8 }, (_, i) => [
      [0.5 * i, i % 2 === 0 ? thump(140, 50, 0.3) : tick(0.08)] as const,
    ]).flat()
    const { plays, strokes, drums } = found(laid(4, beat))
    expect(plays).toBe('strokes')
    expect(strokes).toEqual([])
    expect(drums.map(({ drum }) => drum).sort()).toEqual(['hat', 'kick'])
    for (const { fromSec, toSec } of drums) expect(toSec - fromSec).toBeGreaterThan(0.05)
  })

  it('has of each drum one that is let ring, from right before it is struck, and none that is over at once', () => {
    const drumsOf = (kicks: readonly number[]) =>
      found(
        laid(4, [
          ...kicks.map((at) => [at, thump(140, 50, 0.6)] as const),
          ...[0.113, 0.507, 1.511, 2.027, 2.519, 3.013].map((at) => [at, tick(0.08)] as const),
        ]),
      ).drums
    // A hat comes a tenth of a second after the first one, and the recording ends right after the last.
    const [first, whole, last] = [0.013, 1.007, 3.98]
    const drums = drumsOf([first, whole, 2.027, 3.013, last])
    expect(drums.map(({ drum }) => drum).sort()).toEqual(['hat', 'kick'])
    const { fromSec = 0, toSec = 0 } = drums.find(({ drum }) => drum === 'kick') ?? {}
    expect(fromSec).toBeLessThan(whole)
    expect(fromSec).toBeGreaterThan(whole - 0.02)
    expect(toSec).toBeGreaterThan(whole + 0.2)
    // As a call has them.
    for (const sec of [fromSec, toSec]) expect(sec).toBe(Math.round(100 * sec) / 100)
    expect(drumsOf([0.507, 1.511, 2.519, last]).map(({ drum }) => drum)).toEqual(['hat'])
  })

  it('has none where nothing is struck', () => {
    expect(found(noise(3, 0.1)).strokes.filter(({ kept }) => kept)).toEqual([])
  })
})
