// A string that was cut while it rang, and that nothing longer is there for: it
// rings on by itself, note by note.

import { describe, expect, it, vi } from 'vitest'

import { ringsFrom } from '../ringing-on'
import { stopOf } from '../stop'
import { apart, cut, differAt, edge, largest, loud, RATE, ringing, sec } from './strings'
import { struck, together, toneIn } from './strings'

// Strings of many seconds are made here, which takes long where other work goes on beside it.
vi.setConfig({ testTimeout: 30_000 })

/** The same sound with a gain drawn over it, by the seconds from its start. */
const drawn = (channels: readonly Float32Array[], gainAt: (at: number) => number) =>
  channels.map((channel) => channel.map((value, i) => value * gainAt(i / RATE)))

/** A room that rumbles: noise with little of it over 60 Hz. */
const rumble = (seconds: number, level: number): Float32Array[] =>
  struck({ hz: 60, seconds, level: 0, hiss: level }).map((channel) => {
    let [once, twice] = [0, 0]
    return channel.map((value) => {
      once += 0.009 * (value - once)
      twice += 0.009 * (once - twice)
      return twice
    })
  })

describe('a recording that rings on by itself', () => {
  it('is what it would have been, where each of its notes dies at one speed', () => {
    for (const hz of [41.2, 130.8, 523.3, 2093]) {
      const whole = struck({ hz, seconds: 6, falls: 8 })
      const made = ringing(whole, { hz, until: 6, evenly: true })
      expect(made[0]).toHaveLength(sec(6))
      expect(largest(apart(made, whole, [sec(2.4), sec(5.8)])), `${hz}`).toBeLessThan(1)
    }
  })

  it('dies ever slower, as a string does', () => {
    // How far down it is goes by the root of how long it has rung.
    const whole = drawn(struck({ hz: 196, seconds: 9, falls: 0 }), (at) => 10 ** (-1.1 * at ** 0.5))
    const off = apart(ringing(whole, { hz: 196, until: 9 }), whole, [sec(2.4), sec(8.9)])
    expect(largest(off)).toBeLessThan(1.5)
  })

  it('is as it was until shortly before it stopped', () => {
    const whole = struck({ hz: 220, seconds: 4 })
    const stop = stopOf(cut(whole, 3), RATE)
    if (!stop) throw new Error('it does not stop')
    const from = ringsFrom(stop, RATE)
    expect(from).toBe(stop.at - sec(0.4))
    expect(differAt(ringing(whole, { hz: 220 }), whole)).toBeGreaterThanOrEqual(from)
  })

  it('has no click and no step', () => {
    const whole = struck({ hz: 130.8, seconds: 6, duller: 0.8 })
    const made = ringing(whole, { hz: 130.8, until: 6 })
    made.forEach((channel, side) => {
      const own = edge(whole[side], sec(2.4), sec(2.6))
      expect(edge(channel, sec(2.6), sec(3.4))).toBeLessThan(1.1 * own)
    })
    const off = apart(made, whole, [sec(2.4), sec(3.6)])
    expect(largest(off.slice(1).map((level, i) => level - off[i]))).toBeLessThan(0.3)
  })

  it('leaves behind what is no note: hiss goes, and does not begin to ring', () => {
    const hiss = struck({ hz: 130.8, seconds: 6, level: 0, hiss: 0.004 })
    // A dull low one has more power than the hiss, though most of what is heard is that.
    for (const strike of [
      { hz: 130.8, falls: 8 },
      { hz: 55, falls: 3, level: 0.1, duller: 3 },
    ]) {
      const { hz } = strike
      const string = struck({ ...strike, seconds: 6 })
      const made = ringing(together(string, hiss), { hz, until: 6, evenly: true })
      // From where it is left on it is the string alone, not a decibel louder.
      expect(largest(apart(made, string, [sec(3), sec(5)])), `${hz}`).toBeLessThan(1)
      // Over the highest of its notes there was nothing but hiss, and there is nothing.
      const steep = made.map((channel) =>
        channel.map((_, i) => {
          const [v, w, x, y, z] = channel.subarray(i, i + 5)
          return i + 5 > channel.length ? 0 : v - 4 * w + 6 * x - 4 * y + z
        }),
      )
      const [was, is] = [1.5, 3.5].map((at) => loud(steep, sec(at), sec(at + 1)))
      expect(is - was, `${hz}`).toBeLessThan(-60)
    }
  })

  it('goes on where the room rumbles more than it sounds, and leaves that behind as well', () => {
    const string = struck({ hz: 130.8, seconds: 6, falls: 3, level: 0.01, duller: 1, hiss: 0.0003 })
    const room = rumble(6, 0.35)
    expect(loud(room, sec(2), sec(3))).toBeGreaterThan(loud(string, sec(2), sec(3)) + 3)
    const made = ringing(together(string, room), { hz: 130.8, until: 6, evenly: true })
    expect(largest(apart(made, string, [sec(3), sec(5)], sec(0.2)))).toBeLessThan(3)
  })

  it('stops where it did when it is made of no notes, as a rhythm does at the end of its bar', () => {
    // A drum and a hat, four times a second, and a bass under them that dies away.
    const beat = drawn(
      struck({ hz: 60, seconds: 2, level: 0, hiss: 0.5 }),
      (at) => Math.exp(-(at % 0.25) / 0.03) * 0.9 ** (4 * at),
    )
    const loop = together(struck({ hz: 55, seconds: 2, falls: 9, level: 0.1, partials: 4 }), beat)
    expect(stopOf(loop, RATE)).toBeDefined()
    expect(differAt(ringing(loop, { hz: 55, after: 2 }), loop)).toBeUndefined()
    const hiss = drawn(struck({ hz: 60, seconds: 3, level: 0, hiss: 0.1 }), (at) => 0.3 ** at)
    expect(stopOf(hiss, RATE)).toBeDefined()
    expect(differAt(ringing(hiss, { hz: 60 }), hiss)).toBeUndefined()
  })

  it('can be a short one, and one that begins with silence', () => {
    for (const [before, after] of [
      [0.012, 0.3],
      [0.012, 0.5],
      [0.012, 0.9],
      [0.5, 0.9],
      [0.7, 1.4],
    ]) {
      const whole = struck({ hz: 440, seconds: 3, falls: 40, partials: 3, before })
      const made = ringing(whole, { hz: 440, after, until: after + 1, evenly: true })
      const off = apart(made, whole, [sec(after), sec(after + 0.7)])
      expect(largest(off), `${before} ${after}`).toBeLessThan(3)
    }
  })

  it('stops where it did when it has hardly begun to sound', () => {
    const late = struck({ hz: 440, seconds: 1, falls: 10, before: 0.5 })
    for (const after of [0.51, 0.53, 0.56, 0.6]) {
      const short = cut(late, after)
      expect(differAt(ringing(late, { hz: 440, after }), short), `${after}`).toBeUndefined()
    }
  })

  it('gets no louder where it never fell', () => {
    // What is told to be struck can be a tone that is held, or that swells.
    const tone = struck({ hz: 220, seconds: 4, falls: 0, level: 0.1 })
    for (const sound of [tone, drawn(tone, (at) => 0.3 + at / 5)]) {
      for (const evenly of [true, false]) {
        const made = ringing(sound, { hz: 220, until: 20, evenly })
        const levels = [2.5, 5, 12, 19].map((at) => loud(made, sec(at), sec(at + 0.5)))
        expect(levels[1] - levels[0]).toBeLessThan(1)
        for (const i of [2, 3]) expect(levels[i] - levels[i - 1]).toBeLessThan(0.01)
      }
    }
  })

  it('goes on where two strings beat, about as loud and as slowly as the two together', () => {
    // They beat twice a second and more, and the end may be at any place of that.
    for (const hz of [742, 742.5]) {
      const [one, other] = [740, hz].map((at, i) =>
        struck({ hz: at, seconds: 6, falls: 6, partials: 1, level: 0.2 - 0.07 * i }),
      )
      const both = together(one, other)
      for (const after of [2.8, 2.9, 3, 3.1, 3.2]) {
        const made = ringing(both, { hz: 740, after, until: 6, evenly: true })
        // Each beat is half a second or less, so a second and a half has several of them.
        const [soon, late] = [after, after + 1.5].map(
          (at) => loud(made, sec(at), sec(at + 1.4)) - loud(both, sec(at), sec(at + 1.4)),
        )
        expect(Math.abs(soon), `${hz} after ${after}`).toBeLessThan(3.5)
        expect(Math.abs(late), `${hz} after ${after}`).toBeLessThan(5)
      }
    }
  })

  it('does not go on getting louder where two strings did so until they stopped', () => {
    // Against each other after a second and a half, together again at three, and
    // over them something else that dies.
    const [one, other] = [440, 440.33].map((hz) =>
      struck({ hz, seconds: 5, falls: 2, partials: 1, level: 0.03 }),
    )
    const more = struck({ hz: 311, seconds: 5, falls: 12, level: 0.4 })
    const all = together(more, together(one, other))
    // A room can be as loud all the while as all of it is in the end.
    for (const sound of [all, together(all, rumble(5, 2))]) {
      for (const evenly of [true, false]) {
        const made = ringing(sound, { hz: 311, until: 5, evenly })
        const [soon, late] = [3.1, 4.6].map((at) => toneIn(made[0], 440.16, sec(at), sec(at + 0.3)))
        expect(late).toBeLessThan(0.8 * soon)
      }
    }
  })

  it('is the same however much of it is asked for', () => {
    const whole = struck({ hz: 220, seconds: 6 })
    const all = ringing(whole, { hz: 220, until: 6 })
    for (const until of [2.7, 3.1, 4]) {
      const less = ringing(whole, { hz: 220, until })
      expect(less[0]).toHaveLength(sec(until))
      expect(differAt(less, cut(all, until)), `${until}`).toBeUndefined()
    }
  })
})
