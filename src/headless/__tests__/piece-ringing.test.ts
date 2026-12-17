// What a pedal does to a note: how long it rings once its key is let go, by when
// the dampers come back and how far they do.

import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { STOCK_WASM_DEVICES } from '../../dsp/registry'
import { type FootPoint } from '../piece/foot'
import { type Key, ringsOf, type Strings } from '../piece/ringing'
import { bankSound } from '../piece/sounds'
import { chordSecOf, joinsHeld, voicesOf } from '../piece/voices'

const PIANO: Strings = { voices: 48, endsSec: 0.1, undamped: true, lengthOf: () => Infinity }
const [A0, C2, C4, FIS6, G6, C8] = [21, 36, 60, 90, 91, 108]

const key = (atSec: number, durSec: number, note = C4, gain = 0.7): Key => ({
  ...{ atSec, durSec, note, gain },
})
const foot = (...points: (readonly [atSec: number, depth: number])[]): FootPoint[] =>
  points.map(([atSec, depth]) => ({ atSec, depth }))

/** When each of them has ended, in seconds of the piece. */
const endsOf = (
  keys: readonly Key[],
  points: readonly FootPoint[],
  strings: Partial<Strings> = {},
): number[] =>
  ringsOf(keys, points, { ...PIANO, ...strings }).map((rings, i) => keys[i].atSec + rings)

const near = (sec: number): unknown => expect.closeTo(sec, 9)

const endOf = (...[one, points, strings]: [Key, readonly FootPoint[], Partial<Strings>?]): number =>
  endsOf([one], points, strings)[0]

describe('a key that is let go', () => {
  it('rings on while the pedal is down, until the dampers come back', () => {
    expect(endOf(key(0.5, 0.1), foot([0, 1], [2, 0]))).toBeCloseTo(2, 9)
  })

  it('ends at once where the pedal is up, whatever comes later', () => {
    expect(endOf(key(0.5, 0.1), foot([0, 0], [1, 1], [2, 0]))).toBeCloseTo(0.6, 9)
    expect(endOf(key(0.5, 0.1), foot([1, 1]))).toBeCloseTo(0.6, 9)
  })

  it('is caught where its finger is still down as the dampers let go', () => {
    expect(endOf(key(0.5, 0.6), foot([0, 0], [1, 1], [2, 0]))).toBeCloseTo(2, 9)
  })

  it('is not cut by a change it is held over', () => {
    const points = foot([0, 1], [2, 0], [2.15, 1], [4, 0])
    expect(endOf(key(0.5, 2.5), points)).toBeCloseTo(4, 9)
    expect(endOf(key(0.5, 1.6), points)).toBeCloseTo(2.1, 9)
  })

  it('rings to the next change where it was struck on one, however short it is', () => {
    const points = foot([0, 1], [2, 0], [2.15, 1], [4, 0], [4.15, 1])
    expect(endOf(key(2, 0.05), points)).toBeCloseTo(4, 9)
    // One that is struck just before is what the change is there to damp.
    expect(endOf(key(1.95, 0.02), points)).toBeCloseTo(2, 9)
  })

  it('is short where the pedal is up for longer than a change takes', () => {
    expect(endOf(key(2, 0.05), foot([0, 1], [2, 0], [2.5, 1]))).toBeCloseTo(2.05, 9)
  })
})

describe('a pedal that never comes up', () => {
  it('holds a note for as long as there is one, and a recording for as long as that is', () => {
    expect(endOf(key(1, 0.1), foot([0, 1]))).toBe(Infinity)
    expect(endOf(key(1, 0.1), foot([0, 1]), { lengthOf: () => 1.5 })).toBeCloseTo(2.5, 9)
  })
})

describe('a pedal that is half down', () => {
  const at = (depth: number, note: number): number => endOf(key(0, 0.1, note), foot([0, depth]))

  it('lets low strings ring on and damps the high ones soon', () => {
    expect(at(0.5, A0)).toBeGreaterThan(5)
    expect(at(0.5, C2)).toBeGreaterThan(2)
    expect(at(0.5, C4)).toBeLessThan(1.5)
    expect(at(0.5, FIS6)).toBeLessThan(0.3)
  })

  it('goes evenly between them', () => {
    const rings = [30, 45, 60, 75].map((note) => at(0.5, note) - 0.1)
    expect(rings[0] / rings[1]).toBeCloseTo(rings[1] / rings[2], 6)
    expect(rings[1] / rings[2]).toBeCloseTo(rings[2] / rings[3], 6)
  })

  it('never has a deeper pedal ring for less, nor a lower key for less than a higher one', () => {
    const depths = [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 0.99, 1]
    for (let note = A0; note <= FIS6; note += 1) {
      depths.slice(1).forEach((depth, i) => {
        expect(at(depth, note)).toBeGreaterThanOrEqual(at(depths[i], note))
      })
      if (note === FIS6) continue
      for (const depth of depths) {
        expect(at(depth, note)).toBeGreaterThanOrEqual(at(depth, note + 1) - 1e-9)
      }
    }
  })

  it('takes from what it holds little by little, whether it holds it at once or in turns', () => {
    // A third of what is damped at half depth is damped in a third of the time. The rest waits.
    const all = at(0.5, C4) - 0.1
    const points = foot([0, 0.5], [0.1 + all / 3, 1], [5, 0.5])
    expect(endOf(key(0, 0.1), points)).toBeCloseTo(5 + (all * 2) / 3, 6)
  })

  it('gives nothing back that is mostly gone: that ends as if it had stayed where it was', () => {
    const all = at(0.5, C4) - 0.1
    const points = foot([0, 0.5], [0.1 + all * 0.6, 1])
    expect(endOf(key(0, 0.1), points)).toBeCloseTo(0.1 + all, 6)
  })

  it('clears a chord from over a bass that rings on, where it goes half way up for a moment', () => {
    const lifts = [2, 4, 6].flatMap((sec): [number, number][] => [
      [sec, 0.4],
      [sec + 0.25, 1],
    ])
    const points = foot([0, 1], ...lifts, [8, 0])
    for (const note of [C2, 43]) expect(endOf(key(0, 0.1, note), points)).toBeCloseTo(8, 9)
    for (const note of [55, C4, 64, 67, 72]) {
      expect(endOf(key(0, 0.1, note), points)).toBeLessThan(2.5)
      expect(endOf(key(2, 0.3, note), points)).toBeCloseTo(4, 0)
    }
  })

  it('never has a note end sooner that has more of it all the way', () => {
    const random = seededRandom(1, 'feet that go anywhere')
    for (let n = 0; n < 300; n += 1) {
      const less = Array.from({ length: 8 }, (_, i) => [i * 0.2, random()] as const)
      const more = less.map(([sec, depth]) => [sec, depth + (1 - depth) * random()] as const)
      for (const note of [C2, 48, 55, C4, 72]) {
        const [one, other] = [less, more].map((points) => endOf(key(0, 0.1, note), foot(...points)))
        expect(other).toBeGreaterThanOrEqual(one - 1e-9)
      }
    }
  })
})

describe('a key over the last damper', () => {
  it('rings on whatever the pedal does, until it has died away by itself', () => {
    const up = foot([0, 0])
    expect(endOf(key(1, 0.1, FIS6), up)).toBeCloseTo(1.1, 9)
    // The highest falls by 20 dB in a second, and so by 60 in three.
    expect(endOf(key(1, 0.1, C8), up)).toBeCloseTo(4, 9)
    expect(endOf(key(1, 0.1, G6), up)).toBeGreaterThan(4)
    expect(endOf(key(1, 8, G6), up)).toBeCloseTo(9, 9)
  })

  it('ends as it is written where no foot is on a pedal, and in a sound that has no strings', () => {
    expect(endOf(key(1, 0.1, G6), [{ atSec: 0, depth: 0, idle: true }])).toBeCloseTo(1.1, 9)
    expect(endOf(key(1, 0.1, G6), foot([0, 0]), { undamped: false })).toBeCloseTo(1.1, 9)
  })
})

describe('the same key again', () => {
  it('ends what it rang before', () => {
    const keys = [key(0, 0.1), key(1, 0.1), key(1, 0.1, C2)]
    expect(endsOf(keys, foot([0, 1], [3, 0]))).toEqual([1, 3, 3].map(near))
  })

  it('rings on with one that is struck at the same time, as where two lines meet', () => {
    const keys = [key(0, 0.1), key(0, 0.3), key(1, 0.1)]
    expect(endsOf(keys, foot([0, 1], [3, 0]))).toEqual([1, 1, 3].map(near))
  })

  it('does not cut one that is still held', () => {
    expect(endsOf([key(0, 2), key(1, 0.1)], foot([0, 1], [3, 0]))[0]).toBeCloseTo(2, 9)
  })

  it('ends one that is only held for a change of the pedal', () => {
    const points = foot([0, 1], [2, 0], [2.15, 1], [4, 0])
    expect(endsOf([key(2, 0.02), key(2.1, 0.1)], points)).toEqual([2.1, 4].map(near))
  })
})

describe('a piece that loops', () => {
  it('rings over its end, until the pedal is changed in the next round', () => {
    const points = foot([0, 1], [1, 0], [1.15, 1])
    expect(endOf(key(3.5, 0.1), points, { lapSec: 4 })).toBeCloseTo(5, 9)
  })

  it('has a key end where it is struck again a round later', () => {
    expect(endOf(key(1, 0.1), foot([0, 1]), { lapSec: 4 })).toBeCloseTo(5, 9)
  })
})

describe('more notes than an instrument can sound at once', () => {
  /** How many are sounding when one more is struck, with it and with those that are ending. */
  const mostAt = (keys: readonly Key[], ends: readonly number[], endsSec: number): number =>
    keys.reduce((most, { atSec }) => {
      const at = keys.filter((other, i) => other.atSec <= atSec && ends[i] + endsSec > atSec + 1e-9)
      return Math.max(most, at.length)
    }, 0)

  it('are none: old and quiet ones end before', () => {
    // A minute of 32 notes a second, up and down the keyboard, with the pedal down.
    const keys = Array.from({ length: 1920 }, (_, i) =>
      key(i / 32, 1 / 32, 30 + ((i * 7) % 60), 0.4 + 0.5 * ((i % 5) / 4)),
    )
    for (const [voices, endsSec] of [
      [48, 0.1],
      [16, 0.08],
    ]) {
      const ends = endsOf(keys, foot([0, 1]), { voices, endsSec })
      expect(mostAt(keys, ends, endsSec)).toBeLessThanOrEqual(voices)
      keys.forEach(({ atSec, durSec }, i) => {
        expect(ends[i]).toBeGreaterThanOrEqual(atSec + durSec - 1e-9)
      })
    }
  })

  it('takes the quietest of those whose key is up', () => {
    const keys = [
      key(0, 0.1, 60, 0.9),
      key(0.1, 0.1, 62, 0.2),
      key(0.2, 9, 64, 0.1),
      key(1, 0.1, 65, 0.9),
    ]
    const ends = endsOf(keys, foot([0, 1], [2, 0]), { voices: 3, endsSec: 0.1 })
    expect(ends).toEqual([2, 0.9, 9.2, 2].map(near))
  })

  it('counts one that is still held, also where its key is struck again', () => {
    const keys = [key(0, 3), key(1, 0.1), key(1.5, 0.1, 62)]
    const ends = endsOf(keys, foot([0, 1], [4, 0]), { voices: 2, endsSec: 0.1 })
    expect(ends).toEqual([3, 1.4, 4].map(near))
  })

  it('takes one that is only held for a change of the pedal', () => {
    const points = foot([0, 1], [2, 0], [2.15, 1], [4, 0])
    const ends = endsOf([key(2, 0.02), key(2.1, 0.3, 62)], points, { voices: 1, endsSec: 0.05 })
    expect(ends).toEqual([2.05, 4].map(near))
  })

  it('takes what is ending already before what has just been struck', () => {
    // A chord that is held up to the change, and a short one on it: five and five, for eight voices.
    const chord = [48, 55, 60, 64, 67]
    const keys = [
      ...chord.map((note) => key(0, 2, note)),
      ...chord.map((note) => key(2, 0.1, note + 5)),
    ]
    const points = foot([0, 1], [2, 0], [2.15, 1], [4, 0])
    const ends = endsOf(keys, points, { voices: 8, endsSec: 0.5 })
    expect(ends).toEqual([...chord.map(() => near(2)), ...chord.map(() => near(4))])
  })

  it('takes what a damper is ending before what a finger has just left', () => {
    const keys = [key(0, 1.8, 40, 0.9), key(2, 0.02, 64, 0.2), key(2.2, 0.1, 67)]
    const points = foot([0, 1], [2, 0], [2.15, 1], [4, 0])
    const ends = endsOf(keys, points, { voices: 2, endsSec: 0.5 })
    // It is let go as its finger leaves it, 0.2 s before the change would end it.
    expect(ends).toEqual([1.8, 4, 4].map(near))
  })

  it('takes what a finger has just left before what one still holds', () => {
    const keys = [key(0, 3, 40, 0.3), key(1, 0.9, 45, 0.9), key(2, 1, 50)]
    const ends = endsOf(keys, foot([0, 1], [5, 0]), { voices: 2, endsSec: 0.5 })
    expect(ends).toEqual([5, 1.9, 5].map(near))
  })

  it('has one that plays a note at a time let go before each stroke, so that it strikes again', () => {
    const keys = [key(0, 0.3), key(1, 0.98, 62), key(2, 0.3, 64), key(3, 1.5, 65), key(4, 0.3, 67)]
    const ends = endsOf(keys, foot([0, 1], [6, 0]), { voices: 1, endsSec: 0.1 })
    // The second is let go 20 ms before the next, and the fourth is tied to the fifth as it is written.
    expect(ends).toEqual([0.9, 1.98, 2.9, 4.5, 6].map(near))
  })
})

describe('the voices there are', () => {
  it('are those of each instrument as it is built', () => {
    const instruments = STOCK_WASM_DEVICES.filter(
      ({ id, category }) => category === 'instrument' && !bankSound(id)?.drums,
    )
    expect(instruments.length).toBeGreaterThan(60)
    const named =
      /constexpr\s+int\s+k(?:MaxVoices|Voices|MaxPolyphony|MaxStrings|MaxKeys|Notes)\s*=\s*(\d+)/g
    for (const { id } of instruments) {
      const folder = new URL(`../../../cpp/devices/${id}/`, import.meta.url)
      const headers = readdirSync(folder).filter((file) => file.endsWith('.h'))
      const counts = headers.flatMap((file) =>
        [...readFileSync(new URL(file, folder), 'utf8').matchAll(named)].map(([, count]) =>
          Number(count),
        ),
      )
      // One that names no such number plays a note at a time.
      expect({ id, voices: counts.length > 0 ? counts : [1] }).toEqual({
        ...{ id, voices: expect.arrayContaining([voicesOf(id)]) },
      })
    }
    expect([voicesOf('zone-sampler'), voicesOf('felt-piano')]).toEqual([48, 32])
  })
})

describe('what an instrument makes of keys that are struck together', () => {
  const instruments = STOCK_WASM_DEVICES.filter(({ category }) => category === 'instrument')
  const headersOf = (id: string): string => {
    const folder = new URL(`../../../cpp/devices/${id}/`, import.meta.url)
    const files = readdirSync(folder).filter((file) => file.endsWith('.h'))
    return files.map((file) => readFileSync(new URL(file, folder), 'utf8')).join('\n')
  }

  it('is a chord for as long as its source says, counted from the first of them', () => {
    const named = /constexpr\s+float\s+k(?:Chord|Gather|Gesture)Seconds\s*=\s*([\d.]+)f/g
    const said = instruments.flatMap(({ id }) =>
      [...headersOf(id).matchAll(named)].map(([, sec]) => [id, Number(sec)] as const),
    )
    // A guitar waits so long for the strings of a strum of its own, and picks a later one by itself.
    // The other counts from each key to the next, so that no chord of a hand is too long for it.
    const others = ['guitar', 'turned-time']
    expect(said.filter(([id]) => others.includes(id))).toHaveLength(2)
    expect(others.map(chordSecOf)).toEqual([undefined, undefined])
    const those = said.filter(([id]) => !others.includes(id))
    expect(those.map(([id]) => id).sort()).toEqual(['bent-blade', 'chord-harp', 'pedal-steel'])
    expect(those.map(([id]) => [id, chordSecOf(id)])).toEqual(those)
    expect(chordSecOf('felt-piano')).toBeUndefined()
  })

  it('is one thing with what is still held on those of one voice, and on others by a control of theirs', () => {
    const paramOf = (id: string, key: string) =>
      instruments.find((device) => device.id === id)?.params[key]
    expect(paramOf('hand-horn', 'play')?.choices).toEqual(['Solo', 'Chords'])
    expect(paramOf('ember', 'voiceMode')?.choices).toEqual(['Poly', 'Mono', 'Legato'])
    expect(paramOf('pedal-steel', 'range')).toMatchObject({ min: 0, unit: 'st' })
    expect(paramOf('chord-harp', 'strum')).toMatchObject({ min: 0, unit: 'ms' })
    expect(headersOf('chord-harp')).toMatch(/kSingleBelowMs = 0\.5f/)
    const joining = (controls: Record<string, number>): string[] =>
      instruments.filter(({ id }) => joinsHeld(id, controls)).map(({ id }) => id)
    const ones = instruments.filter(({ id }) => voicesOf(id) === 1).map(({ id }) => id)
    expect(ones).toEqual(['acid-bass', 'fm-bass', 'ladder-bass', 'sub-bass'])
    expect(joining({ range: 0, play: 1, voiceMode: 0, strum: 0 })).toEqual(ones)
    expect(joining({ range: 0, play: 1, voiceMode: 1, strum: 0.4 })).toEqual(ones)
    expect(joining({ range: 0.5, play: 0, voiceMode: 2, strum: 0.5 }).sort()).toEqual(
      [...ones, 'chord-harp', 'ember', 'hand-horn', 'pedal-steel'].sort(),
    )
    // One of which nothing is known.
    expect(joinsHeld('an-instrument-of-somebody', {})).toBe(false)
  })
})
