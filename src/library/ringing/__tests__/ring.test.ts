// A recording as it would have been had nobody cut it: the hole gone out of it,
// and where it stops while it rings, its notes ringing on as those of a longer
// one of the same key do, and by themselves after that.

import { describe, expect, it, vi } from 'vitest'

import { withoutHole } from '../hole'
import { flawsIn, type RingJob, rung } from '../ring'
import { apart, audioOf, cut, differAt, largest, loud, parted, RATE, sec } from './strings'
import { type Strike, struck } from './strings'

// Strings of many seconds are made here, which takes long where other work goes on beside it.
vi.setConfig({ testTimeout: 30_000 })

const hard: Strike = { hz: 196, seconds: 9, level: 0.4, duller: 0.8 }
const soft: Strike = { ...hard, level: 0.05, duller: 2, cents: 5, before: 0.027 }

const [uncut, long] = [struck(hard), struck(soft)]
const short = cut(uncut, 3)
/** The soft one as it lies on disk: with 17 ms of nothing after 3.7 seconds. */
const holed = parted(long, sec(3.7), 752)
const job: RingJob = {
  audio: audioOf(short),
  ...{ frames: sec(8.5), hz: hard.hz },
  longer: { audio: audioOf(holed), pace: 1 },
}
const whole = rung(job).channels

describe('what is wrong with a recording', () => {
  it('is a hole in it, and where it stops once that is gone', () => {
    const [plain, both] = [flawsIn(audioOf(short)), flawsIn(audioOf(parted(short, sec(1), 752)))]
    expect(plain.hole).toBeUndefined()
    expect(both.hole).toMatchObject({ from: sec(1), to: sec(1) + 752, fade: 0 })
    expect(both.stop).toEqual(plain.stop)
    expect(plain.stop?.at).toBeGreaterThan(sec(2.9))
  })
})

describe('a recording that rings on', () => {
  it('does so as a longer one does, hole or none', () => {
    expect(largest(apart(whole, uncut, [sec(2.3), sec(8.4)]))).toBeLessThan(1)
    expect(whole[0]).toHaveLength(sec(8.5))
  })

  it('goes on by itself from where the longer one stops as well', () => {
    const cutAsWell = { audio: audioOf(cut(holed, 5.5)), pace: 1 }
    const { channels } = rung({ ...job, longer: cutAsWell, evenly: true })
    expect(largest(apart(channels, uncut, [sec(2.3), sec(8.4)]))).toBeLessThan(2.5)
  })

  it('is over where the longer one was faded out', () => {
    const faded = long.map((channel) =>
      channel.map((value, i) => value * Math.max(0, Math.min(1, 6 - i / RATE))),
    )
    const { channels } = rung({ ...job, longer: { audio: audioOf(faded), pace: 1 } })
    expect(Math.abs(loud(channels, sec(4), sec(4.9)) - loud(uncut, sec(4), sec(4.9)))).toBeLessThan(
      1,
    )
    expect(loud(channels, sec(6.4), channels[0].length)).toBeLessThan(-90)
  })

  it('is as old in the longer one as it was in its own, however late that one speaks', () => {
    // Faded out after six seconds of its own, and put behind half a second of nothing.
    const late = long.map((channel) => {
      const later = new Float32Array(channel.length + sec(0.5))
      channel.forEach((value, i) => {
        later[i + sec(0.5)] = value * Math.max(0, Math.min(1, 6 - i / RATE))
      })
      return later
    })
    const { channels } = rung({ ...job, longer: { audio: audioOf(late), pace: 1 } })
    expect(loud(channels, sec(5.6), sec(5.8))).toBeGreaterThan(-70)
    expect(loud(channels, sec(6.4), channels[0].length)).toBeLessThan(-90)
  })

  it('is let go after half a minute, however slowly it dies and however long it is held', () => {
    const slow = cut(struck({ hz: 98, seconds: 3, falls: 2.5, partials: 4 }), 2.5)
    const { stop } = flawsIn(audioOf(slow))
    if (!stop) throw new Error('it does not stop')
    const { channels } = rung({ audio: audioOf(slow), hz: 98, frames: sec(60), evenly: true })
    expect(channels[0]).toHaveLength(stop.at + sec(30))
    const levels = [1, 24.4, 27.4, 29.8].map((after) =>
      loud(channels, stop.at + sec(after), stop.at + sec(after + 0.2)),
    )
    // It dies by itself until then, and in the last five seconds it goes down to nothing.
    expect(levels[0] - levels[1]).toBeGreaterThan(40)
    expect(levels[0] - levels[1]).toBeLessThan(75)
    expect(levels[1] - levels[2]).toBeGreaterThan(9)
    expect(levels[1] - levels[3]).toBeGreaterThan(45)
  })

  it('has the hole taken out of it before', () => {
    const torn = { ...job, audio: audioOf(parted(short, sec(1), 752)) }
    expect(differAt(rung(torn).channels, whole)).toBeUndefined()
  })

  it('does so beside one that has another number of channels', () => {
    const nothing = new Float32Array(holed[0].length)
    for (const [one, other] of [
      [short.slice(0, 1), holed],
      // What lies to one side counts whichever side it is.
      [short.slice(0, 1), [nothing, holed[0]]],
      [short, holed.slice(0, 1)],
    ]) {
      const { channels } = rung({
        ...{ ...job, audio: audioOf(one) },
        longer: { audio: audioOf(other), pace: 1 },
      })
      expect(channels).toHaveLength(one.length)
      const off = apart(channels, uncut.slice(0, one.length), [sec(2.3), sec(8.4)])
      expect(largest(off)).toBeLessThan(3)
    }
  })

  it('is the same however much of it is asked for', () => {
    const ends = { ...job, longer: { audio: audioOf(cut(holed, 5.5)), pace: 1 } }
    const all = rung(ends).channels
    // Before it goes over, while it does, in the ring of the other, as that stops, and after it.
    for (const seconds of [1, 2.7, 4, 5.4, 7]) {
      const { channels } = rung({ ...ends, frames: sec(seconds) })
      expect(differAt(channels, cut(all, seconds)), `${seconds}`).toBeUndefined()
    }
  })
})

describe('a recording that is not to ring on', () => {
  it('has a hole taken out of it, and stops where it does', () => {
    const torn = parted(short, sec(1), 752)
    const { hole } = flawsIn(audioOf(torn))
    if (!hole) throw new Error('it has no hole')
    const { channels } = rung({ audio: audioOf(torn), frames: sec(5) })
    expect(differAt(channels, withoutHole(torn, hole))).toBeUndefined()
    expect(differAt(channels, short)).toBeUndefined()
  })

  it('is left as it was read', () => {
    const before = [short, holed].map((channels) => channels.map((channel) => channel.slice()))
    rung(job)
    expect([short, holed].map((now, i) => differAt(now, before[i]))).toEqual([undefined, undefined])
  })
})
