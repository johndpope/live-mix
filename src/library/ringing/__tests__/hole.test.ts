// A recording that is there twice over a gap: the sound stops dead, there is
// nothing at all for some milliseconds, and it goes on where it stopped. And
// all the recordings in which a silence is meant.

import { describe, expect, it, vi } from 'vitest'

import { afterHole, holeIn, withoutHole } from '../hole'
import { cut, differAt, edge, loud, parted, RATE, struck, together } from './strings'

// Strings of many seconds are made here, which takes long where other work goes on beside it.
vi.setConfig({ testTimeout: 30_000 })

const ms = (count: number): number => Math.round((count * RATE) / 1000)
const string = struck({ hz: 110, seconds: 2 })

/** A recording with a hole in it, in which a few milliseconds of the sound are gone as well: it does not go on where it stopped. */
const losing = (channels: readonly Float32Array[], at: number, lost = ms(7.3), frames = 752) =>
  parted(
    channels.map((channel) =>
      Float32Array.from([...channel.subarray(0, at), ...channel.subarray(at + lost)]),
    ),
    at,
    frames,
  )

/** The same sound with a gain drawn over it. */
const drawn = (channels: readonly Float32Array[], gainAt: (frame: number) => number) =>
  channels.map((channel) => channel.map((value, i) => value * gainAt(i)))

describe('a hole of zeros in a recording', () => {
  it('is found to the frame, and gone when it is taken out', () => {
    for (const [at, frames] of [
      [ms(700), 752],
      [ms(1333.3), 1160],
      [ms(400), ms(3)],
      [ms(400), ms(59)],
    ]) {
      const recording = parted(string, at, frames)
      const hole = holeIn(recording, RATE)
      expect(hole, `${frames} at ${at}`).toEqual({ from: at, to: at + frames, fade: 0, alike: 1 })
      if (hole) expect(differAt(withoutHole(recording, hole), string)).toBeUndefined()
    }
  })

  it('moves what lies behind it to where it is then, and nothing before it', () => {
    const hole = holeIn(parted(string, ms(700), 752), RATE)
    if (!hole) throw new Error('there is no hole')
    expect([0, ms(700) - 1, ms(700)].map((frame) => afterHole(hole, frame))).toEqual([
      ...[0, ms(700) - 1, ms(700)],
    ])
    // One inside of it is where it was.
    expect(afterHole(hole, ms(700) + 300)).toBe(ms(700))
    expect(afterHole(hole, ms(700) + 752)).toBe(ms(700))
    expect(afterHole(hole, ms(1800) + 752)).toBe(ms(1800))
  })

  it('is crossed where the two sides do not meet, as loud as both and with no edge', () => {
    // A bright string, whose high notes are the first that no longer fit.
    const bright = struck({ hz: 110, seconds: 2, duller: 0.4 })
    const at = ms(700)
    const recording = losing(bright, at)
    const hole = holeIn(recording, RATE)
    if (!hole) throw new Error('there is no hole')
    expect(hole.fade).toBe(ms(10))
    expect(hole.alike).toBeGreaterThan(0.85)
    const mended = withoutHole(recording, hole)
    mended.forEach((channel, side) => {
      const own = edge(bright[side], at - ms(100), at + ms(100))
      expect(edge(channel, at - ms(30), at + ms(30))).toBeLessThan(1.1 * own)
    })
    // The level goes on: in windows of 20 ms it is never more than a decibel from that of the string.
    for (let from = at - ms(40); from < at + ms(40); from += ms(5)) {
      const off = loud(mended, from, from + ms(20)) - loud(bright, from, from + ms(20))
      expect(Math.abs(off), `${from - at}`).toBeLessThan(1)
    }
  })

  it('is crossed where the notes fit, whatever rumbles under them', () => {
    const at = ms(655)
    for (const [hz, level] of [
      [400, 1],
      [440, 2],
    ]) {
      const soft = struck({ hz, seconds: 2, duller: 12 })
      // Slower than anything that is played, and far stronger than the string is by then.
      const rumble = struck({ hz: 9, seconds: 2, partials: 1, falls: 0, level })
      const hole = holeIn(losing(together(soft, rumble), at), RATE)
      if (!hole) throw new Error('there is no hole')
      // The string by itself, joined at the place that was found with the rumble under it.
      const alone = withoutHole(losing(soft, at), hole)
      for (let from = at - ms(12); from <= at; from += ms(1)) {
        const off = loud(alone, from, from + ms(5)) - loud(soft, from, from + ms(5))
        expect(off, `${hz} at ${from - at}`).toBeGreaterThan(-0.5)
      }
    }
  })

  it('is one on both sides at once, or none', () => {
    const [left, right] = parted(string, ms(700), 752)
    // The other side goes on through it.
    expect(
      holeIn([left, struck({ hz: 111, seconds: 3 })[1].slice(0, left.length)], RATE),
    ).toBeUndefined()
    expect(holeIn([left], RATE)).toMatchObject({ from: ms(700), to: ms(700) + 752 })
    expect(holeIn([left, right], RATE)).toBeDefined()
  })

  it('is none where it is too short to be heard as one, or too long to be a slip', () => {
    expect(holeIn(parted(string, ms(700), ms(1.5)), RATE)).toBeUndefined()
    expect(holeIn(parted(string, ms(700), ms(70)), RATE)).toBeUndefined()
  })

  it('is none where the sound was let go before it, or comes in after it', () => {
    const [at, end] = [ms(700), ms(730)]
    // Something that takes 6 ms to shut, or to open.
    const shuts = (frame: number): number => Math.min(1, Math.max(0, at - frame) / ms(6))
    const opens = (frame: number): number => Math.min(1, Math.max(0, frame - end + 1) / ms(6))
    const cutOff = (frame: number): number => (frame < at || frame >= end ? 1 : 0)
    const heard = (gate: (frame: number) => number) =>
      holeIn(
        drawn(string, (i) => cutOff(i) * gate(i)),
        RATE,
      )
    expect(heard((i) => (i < end ? shuts(i) : 1))).toBeUndefined()
    expect(heard((i) => (i < end ? 1 : opens(i)))).toBeUndefined()
    expect(heard(() => 1)).toBeDefined()
  })

  it('is none where there is more than one: that is a rhythm', () => {
    const twice = parted(parted(string, ms(1200), 752), ms(700), 752)
    expect(holeIn(twice, RATE)).toBeUndefined()
    // Also where the other silence is longer.
    expect(holeIn(parted(parted(string, ms(1200), ms(200)), ms(700), 752), RATE)).toBeUndefined()
  })

  it('is found in a recording that comes to rest on zeros again and again as it dies away', () => {
    const dies = struck({ hz: 55, seconds: 4, falls: 25, level: 0.05 })
    const steps = dies.map((channel) => channel.map((value) => Math.round(value * 32768) / 32768))
    // More than 2 ms of zeros and then sound again, many times.
    const [left, right] = steps
    const sounding = [...left.keys()].filter((i) => left[i] !== 0 || right[i] !== 0)
    expect(sounding.filter((frame, n) => frame - sounding[n - 1] > ms(2)).length).toBeGreaterThan(
      20,
    )
    expect(holeIn(parted(steps, ms(700), 752), RATE)).toBeDefined()
    expect(holeIn(steps, RATE)).toBeUndefined()
  })

  it('is none between a sound that is over and one that begins', () => {
    const soft = drawn(string, (i) => (i < ms(700) ? 1 : 4))
    expect(holeIn(parted(soft, ms(700), 752), RATE)).toBeUndefined()
    // Another note, that has nothing of the first.
    const next = struck({ hz: 157, seconds: 2, before: 0 })
    const [first] = [cut(string, 0.7)]
    const two = first.map((channel, side) => {
      const both = new Float32Array(channel.length + ms(20) + next[side].length)
      both.set(channel)
      both.set(next[side], channel.length + ms(20))
      return both
    })
    expect(holeIn(two, RATE)).toBeUndefined()
  })

  it('is none before the first sound and none after the last', () => {
    const silence = new Float32Array(ms(30))
    const framed = string.map((channel) =>
      Float32Array.from([...silence, ...channel.subarray(ms(20), ms(400)), ...silence]),
    )
    expect(holeIn(framed, RATE)).toBeUndefined()
    expect(holeIn([silence], RATE)).toBeUndefined()
    expect(holeIn([new Float32Array(0)], RATE)).toBeUndefined()
  })
})
