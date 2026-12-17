// A string struck hard and cut after three seconds, and the same string struck
// softly and left to ring. Beside that one the first has to be what it would
// have been had nobody cut it, which is known here to the last frame. And
// nothing else that is heard in the second may be heard in it.

import { describe, expect, it, vi } from 'vitest'

import { alike, type Channels } from '../measures'
import { apart, cut, differAt, edge, largest, loud, notesApart, pitchOf, ringing } from './strings'
import { sec, type Strike, struck, together, toneIn } from './strings'

// Strings of many seconds are made here, which takes long where other work goes on beside it.
vi.setConfig({ testTimeout: 30_000 })

const dbOf = (ratio: number): number => 20 * Math.log10(ratio)
const hz = 196

/** A string of which most is gone soon, and what is left dies four times as slowly. Whoever goes by how it dies when it is cut is far off soon. */
const string = ({ level = 0.4, ...more }: Partial<Strike> = {}): Float32Array[] => {
  const all = { hz, seconds: 8, duller: 0.8, ...more }
  return together(
    struck({ ...all, level, falls: 14 }),
    struck({ ...all, level: 0.12 * level, falls: 3, hiss: 0 }),
  )
}
/** The same one struck so softly that it is 26 dB under that: duller, a little out of tune, and a little later in its recording. */
const soft = { level: 0.02, duller: 2, cents: 4, before: 0.027 }
const [hard, long] = [string(), string(soft)]
const beside = ringing(hard, { hz, longer: long })

describe('a recording that rings on beside a longer one', () => {
  it('is as loud as it would have been, all along', () => {
    expect(beside[0]).toHaveLength(sec(7.5))
    expect(largest(apart(beside, hard, [sec(2.4), sec(7.4)]))).toBeLessThan(1)
    // Which it is not by itself.
    expect(largest(apart(ringing(hard, { hz }), hard, [sec(2.4), sec(7.4)]))).toBeGreaterThan(4)
  })

  it('has each of its notes as loud as it was, however dull the other one is', () => {
    // Of each note that has 3 dB less than of the one before it, against this one: 35 dB at the twelfth.
    const made = ringing(hard, { hz, longer: string({ ...soft, duller: 4 }) })
    for (const from of [3.2, 6]) {
      const off = notesApart(made, hard, hz, from, [1, 2, 3, 4, 6, 8, 10, 12])
      expect(largest(off), `${from}: ${off.map((one) => one.toFixed(1)).join(' ')}`).toBeLessThan(3)
    }
  })

  it('keeps each of its notes where that is between left and right', () => {
    // The other one is heard from behind the string.
    const [left, right] = long
    const made = ringing(hard, { hz, longer: [right, left] })
    const turns = [1, 2, 3, 4, 6, 8].map((k) => {
      const [is, was] = [made, hard].map((sides) => {
        const [one, other] = sides.map((side) => toneIn(side, pitchOf(hz, k), sec(3.2), sec(4.2)))
        return dbOf(one / other)
      })
      return is - was
    })
    expect(largest(turns)).toBeLessThan(1)
  })

  it('is no click, and no step in level', () => {
    beside.forEach((channel, side) => {
      const own = edge(hard[side], sec(2.3), sec(2.5))
      expect(edge(channel, sec(2.5), sec(3.3))).toBeLessThan(1.1 * own)
    })
    // From one 5 ms to the next, beyond what the string itself does.
    const off = apart(beside, hard, [sec(2.4), sec(3.4)])
    expect(largest(off.slice(1).map((level, i) => level - off[i]))).toBeLessThan(0.3)
  })

  it('is at its own pitch and in step with itself', () => {
    // Laid over what it would have been, most of it is the same wave. Three seconds later it still is.
    for (const at of [2.8, 4, 6]) {
      expect(alike(beside, sec(at), hard, sec(at), sec(0.2)), `${at}`).toBeGreaterThan(0.9)
    }
  })

  it('takes one of another key and another rate, read as much faster or slower', () => {
    // Two half steps up, so it is read slower by as much, and it dies slower as well then.
    const higher = string({ ...soft, hz: hz * 2 ** (2 / 12), rate: 96000 })
    const made = ringing(hard, { hz, longer: higher, pace: 2 ** (-2 / 12), rate: 96000 })
    expect(largest(apart(made, hard, [sec(2.4), sec(5.4)]))).toBeLessThan(3)
    expect(alike(made, sec(4), hard, sec(4), sec(0.2))).toBeGreaterThan(0.9)
  })

  it('takes one that is another take, a quarter tone off', () => {
    const made = ringing(hard, { hz, longer: string({ ...soft, cents: 50 }) })
    expect(largest(apart(made, hard, [sec(2.4), sec(7.4)]))).toBeLessThan(1)
    // At its own pitch, and not at that of the other.
    const [is, not] = [0, 50].map((cents) =>
      toneIn(made[0], pitchOf(hz, 2) * 2 ** (cents / 1200), sec(4), sec(5)),
    )
    expect(dbOf(is / not)).toBeGreaterThan(30)
  })

  it('goes by the pitch that most of its notes have, and not by the strongest', () => {
    // Its lowest note is two strings that beat, and the higher of them is what is left.
    const beating = struck({ hz, seconds: 8, cents: 30, partials: 1, level: 0.3 })
    const made = ringing(together(hard, beating), { hz, longer: long })
    expect(largest(notesApart(made, hard, hz, 5, [2, 3, 4, 5, 6]))).toBeLessThan(1)
  })

  it('follows each of its notes, and not another one that lies close to that', () => {
    // Less than half a half step over the eighth of them something else hums on.
    const hums = struck({
      hz: pitchOf(hz, 8) * 2 ** (40 / 1200),
      seconds: 8,
      partials: 1,
      ...{ falls: 0, level: 0.02 },
    })
    const made = ringing(hard, { hz, longer: together(long, hums) })
    expect(largest(notesApart(made, hard, hz, 5, [7, 8, 9]))).toBeLessThan(2)
  })

  /** Two strings of a key, of which one is so many cycles a second higher than the other. */
  const two = (level: number, more: number, other = 0.8, hiss = 0): Float32Array[] =>
    together(
      struck({ hz: 440, seconds: 8, falls: 4, partials: 3, level, hiss }),
      struck({ hz: 440 + more, seconds: 8, falls: 4, partials: 3, level: other * level }),
    )

  it('beats as that one does', () => {
    // They are against each other every three seconds.
    const whole = two(0.3, 0.33)
    const made = ringing(whole, { hz: 440, longer: two(0.03, 0.33) })
    expect(largest(apart(made, whole, [sec(2.4), sec(7.4)], sec(0.2)))).toBeLessThan(2)
  })

  it('goes on after a beat in which nothing but the hiss of that one was left', () => {
    const whole = two(0.3, 0.7, 1)
    const made = ringing(whole, { hz: 440, longer: two(0.03, 0.7, 1, 0.001) })
    // Against each other at 3.6, 5 and 6.4 seconds, and together between those.
    for (const at of [4.1, 5.5, 6.9]) {
      const off = loud(made, sec(at), sec(at + 0.4)) - loud(whole, sec(at), sec(at + 0.4))
      expect(Math.abs(off), `${at}`).toBeLessThan(1.5)
    }
  })

  it('is as loud as it was on the whole, where the two beat at other times', () => {
    // The one that stops is cut where its strings are against each other, and the other one is loud then.
    const whole = two(0.3, 1.5, 0.95)
    const later = two(0.03, 1.5, 0.95).map((side) => side.slice(sec(0.33)))
    const made = ringing(whole, { hz: 440, after: 3.216, longer: later })
    const off = loud(made, sec(4), sec(7.3)) - loud(whole, sec(4), sec(7.3))
    expect(Math.abs(off)).toBeLessThan(4)
  })

  it('has neither of its sides far louder than it was, where that one has next to nothing of one just then', () => {
    // On the right there are two strings, struck so far apart that they are against each other when
    // the other one stops. From then on they come together over ten seconds.
    const tone = { hz: 440, seconds: 8, falls: 4, partials: 1 }
    const [left, right] = struck({ ...tone, level: 0.03 })
    const [, second] = struck({ ...tone, level: 0.03, hz: 440.05, before: 0.01341 })
    const both = right.map((value, i) => value + second[i])
    const whole = struck({ ...tone, level: 0.3 })
    const made = ringing(whole, { hz: 440, longer: [left, both] })
    const [is, was] = [made, whole].map((sides) => toneIn(sides[1], 440, sec(7), sec(7.4)))
    // Without a limit it would be 28 dB louder.
    expect(dbOf(is / was)).toBeLessThan(15)
  })

  it('dies on from where that one is over, though the last of it did not', () => {
    // Its lowest note is two strings that come together until the end.
    const rises = struck({ hz: hz + 0.15, seconds: 8, partials: 1, falls: 0, level: 0.02 })
    const made = ringing(hard, { hz, longer: cut(together(long, rises), 5) })
    const [soon, late] = [5, 7].map((at) => toneIn(made[0], pitchOf(hz, 1), sec(at), sec(at + 0.4)))
    expect(dbOf(late / soon)).toBeLessThan(-1)
  })

  it('dies on where that one has gone under in its hiss', () => {
    // Its higher notes are far under that long before its recording ends.
    const fast = { hz, seconds: 8, falls: 9 }
    const whole = struck({ ...fast, level: 0.4 })
    const longer = struck({ ...fast, level: 0.02, hiss: 0.002 })
    const made = ringing(whole, { hz, longer, evenly: true })
    const off = notesApart(made, whole, hz, 6, [1, 2, 3, 4, 5, 6])
    expect(largest(off), off.map((one) => one.toFixed(1)).join(' ')).toBeLessThan(6)
  })

  it('goes on by itself where that one is of another note, or over', () => {
    const alone = ringing(hard, { hz })
    for (const [name, longer] of [
      ['another note', struck({ hz: 220, seconds: 8, level: 0.02 })],
      ['over', cut(long, 3.3)],
      ['gone in its hiss', struck({ hz, seconds: 8, level: 0.02, falls: 40, hiss: 0.0003 })],
    ] as const) {
      expect(differAt(ringing(hard, { hz, longer }), alone), name).toBeUndefined()
    }
  })

  it('is the same however much of it is asked for', () => {
    // Its lowest note is gone for a while and comes back, and the others go under in the hiss one by one.
    const rings = together(
      string({ ...soft, hiss: 0.0002 }),
      struck({ hz: hz + 0.4, seconds: 8, falls: 3, partials: 1, level: 0.0024 }),
    )
    const all = ringing(hard, { hz, longer: rings })
    for (const until of [2.7, 3.1, 4.2, 5.5, 6.6]) {
      const less = ringing(hard, { hz, longer: rings, until })
      expect(differAt(less, cut(all, until)), `${until}`).toBeUndefined()
    }
  })
})

describe('what else is heard in the longer one', () => {
  /** How loud it is between its notes, in dB. */
  const between = (channels: Channels, from: number): number => {
    const powers = Array.from({ length: 14 }, (_, k) => {
      const at = (pitchOf(hz, k + 1) + pitchOf(hz, k + 2)) / 2
      return channels.map((side) => toneIn(side, at, sec(from), sec(from + 1)) ** 2)
    }).flat()
    return 10 * Math.log10(powers.reduce((sum, power) => sum + power, 0) / powers.length)
  }

  it('is hiss, and none of that comes in', () => {
    // As loud in both, which is 26 dB more against the soft one.
    const hiss = 0.0003
    const made = ringing(string({ hiss }), { hz, longer: string({ ...soft, hiss }) })
    expect(between(made, 3.2)).toBeLessThan(between(made, 1.5) + 1)
    expect(between(made, 6)).toBeLessThan(between(made, 1.5) + 1)
  })

  it('is a knock in the room, and nobody hears that', () => {
    const knocked = long.map((channel) =>
      channel.map((value, i) => value + (i >= sec(4) && i < sec(4) + 40 ? 0.004 : 0)),
    )
    const made = ringing(hard, { hz, longer: knocked })
    made.forEach((channel, side) => {
      const own = edge(hard[side], sec(3.9), sec(4.1))
      expect(edge(channel, sec(3.9), sec(4.1))).toBeLessThan(3 * own)
    })
  })

  it('is what rumbles, and there is no more of that than there was', () => {
    const high = { hz: 880, seconds: 8, duller: 0.8 }
    const rumbles = (at: number, level: number): Float32Array[] =>
      struck({ hz: at, seconds: 8, partials: 1, falls: 0, level })
    const whole = together(struck({ ...high, level: 0.4 }), rumbles(37, 0.02))
    const rings = together(struck({ ...high, level: 0.05 }), rumbles(31, 0.002))
    const made = ringing(whole, { hz: 880, longer: rings })
    for (const at of [31, 37]) {
      expect(toneIn(made[0], at, sec(4), sec(6)), `${at}`).toBeLessThan(0.002)
    }
    expect(largest(notesApart(made, whole, 880, 5, [1, 2, 3]))).toBeLessThan(1)
  })
})
