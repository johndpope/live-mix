// What keeps the peaks of a finished piece down: how much of its lift, of its
// kicks and of itself it leaves, and what it adds.

import { describe, expect, it, vi } from 'vitest'

import { type PlanarAudio } from '../../core/render/encode'
import { truePeakOf } from '../piece/finish'
import { heldUp } from '../piece/hold'
import { dbOf, hear } from '../piece/series'
import { click, hiss, tone } from './piece-support'

// Some seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 60_000 })

const RATE = 48_000
const CEILING = -1

const made = (seconds: number, ...sides: readonly ((sec: number) => number)[]): PlanarAudio => ({
  sampleRate: RATE,
  channels: sides.map((at) =>
    Float32Array.from({ length: seconds * RATE }, (_, i) => at(i / RATE)),
  ),
})

/** The low stroke of a kick: 55 Hz that is gone after a quarter of a second. */
const kick = (gain: number): ((sec: number) => number) => {
  const low = tone(55, gain)
  return (sec) => (sec < 0 ? 0 : low(sec) * Math.exp(-sec / 0.05))
}

/** The kicks of the loud half, two in a second, and how high each of a round of four is. */
const KICKS = Array.from({ length: 12 }, (_, n) => 6 + n / 2)
const HEIGHTS = [1, 0.6, 0.8, 0.6]

/** Six soft seconds, and six loud ones: air, three tones, a bass and a kick. */
const arrival = (): PlanarAudio => {
  const side = (): ((sec: number) => number) => {
    const [soft, loud, bass, stroke] = [hiss(0.02), hiss(0.05), tone(82, 0.1), kick(0.5)]
    const chord = [220, 277, 330].map((hz) => tone(hz, 0.08))
    return (sec) => {
      if (sec < 6) return soft()
      const struck = HEIGHTS[Math.floor((sec - 6) * 2) % 4] * stroke(sec % 0.5)
      return chord.reduce((sum, at) => sum + at(sec), loud() + bass(sec) + struck)
    }
  }
  return made(12, side(), side())
}

/** `audio` with its highest peak `over` dB over the ceiling, by one gain alone and with it held. */
async function heldOver(
  audio: PlanarAudio,
  over: number,
  round = false,
): Promise<{ readonly plain: PlanarAudio; readonly held: PlanarAudio }> {
  const up = CEILING + over - dbOf(truePeakOf(audio, round))
  const gain = 10 ** (up / 20)
  return {
    plain: { ...audio, channels: audio.channels.map((channel) => channel.map((x) => x * gain)) },
    held: await heldUp(audio, up, CEILING, round, { sliceMs: 0 }),
  }
}

const energy = ({ channels }: PlanarAudio, fromSec: number, toSec: number): number => {
  let sum = 0
  for (const channel of channels) {
    for (const x of channel.subarray(Math.round(fromSec * RATE), Math.round(toSec * RATE))) {
      sum += x * x
    }
  }
  return sum
}
const lessBy = (was: number, is: number): number => 10 * Math.log10(was / is)

/** How far the loudest two seconds came down, as the ear weighs them. */
function lostByTheLoudest(plain: PlanarAudio, held: PlanarAudio): number {
  const [was, is] = [hear(plain).power, hear(held).power]
  const over = (row: Float32Array, from: number): number =>
    row.subarray(from, from + 20).reduce((sum, x) => sum + x, 0)
  let loudest = 0
  for (let n = 1; n + 20 <= was.length; n += 1) {
    if (over(was, n) > over(was, loudest)) loudest = n
  }
  return lessBy(over(was, loudest), over(is, loudest))
}

/** What is there beside the sound itself, in dB beside it: what is left in every ten milliseconds once the sound at its best level is taken away. */
function added(plain: PlanarAudio, held: PlanarAudio): number {
  const block = RATE / 100
  let [beside, all] = [0, 0]
  for (let from = 0; from + block <= plain.channels[0].length; from += block) {
    let [was, is, common] = [0, 0, 0]
    plain.channels.forEach((channel, side) => {
      for (let i = from; i < from + block; i += 1) {
        const [x, y] = [channel[i], held.channels[side][i]]
        was += x * x
        is += y * y
        common += x * y
      }
    })
    all += is
    beside += Math.max(0, is - (common * common) / (was + 1e-20))
  }
  return 10 * Math.log10(beside / all)
}

/** How much more the first ten milliseconds of the kicks lost than what lies between two of them, on average. */
function lostByTheKicks(plain: PlanarAudio, held: PlanarAudio): number {
  const lost = (from: number, to: number): number =>
    KICKS.reduce(
      (sum, at) =>
        sum + lessBy(energy(plain, at + from, at + to), energy(held, at + from, at + to)),
      0,
    ) / KICKS.length
  return lost(0, 0.01) - lost(0.15, 0.45)
}

describe('peaks that are held down', () => {
  it('leave a loud section over a soft one: at most half a dB of 4 is lost and 1 of 6, and little is added', async () => {
    for (const [over, most, beside] of [
      [4, 0.5, -46],
      [6, 1, -41],
    ]) {
      const { plain, held } = await heldOver(arrival(), over)
      expect(lostByTheLoudest(plain, held), `${over} dB`).toBeLessThan(most)
      expect(added(plain, held), `${over} dB`).toBeLessThan(beside)
      // The whole comes down by what is left over the ceiling, so that has to be next to nothing.
      expect(dbOf(truePeakOf(held, false)), `${over} dB`).toBeLessThan(CEILING + 0.2)
    }
  })

  it('leave the kicks most of their first ten milliseconds', async () => {
    const { plain, held } = await heldOver(arrival(), 4)
    // The highest kick has to go down by the 4 dB, and three of four are lower than that one.
    expect(lostByTheKicks(plain, held)).toBeLessThan(2)
  })

  it('are turned down where they are, and what is a second away stays as it is', async () => {
    const [plain, stroke] = [tone(440, 0.1), kick(0.6)]
    const { plain: was, held } = await heldOver(
      made(5, (sec) => plain(sec) + stroke(sec - 2.5)),
      6,
    )
    const lost = (from: number, to: number): number =>
      lessBy(energy(was, from, to), energy(held, from, to))
    expect(lost(2.5, 2.52)).toBeGreaterThan(3)
    expect(Math.abs(lost(0, 1.5))).toBeLessThan(0.001)
    expect(Math.abs(lost(3.7, 5))).toBeLessThan(0.001)
  })

  it('go down just before a stroke and come back more slowly, and neither at once', async () => {
    const [plain, stroke] = [tone(1000, 0.2), click(0.6)]
    const { plain: was, held } = await heldOver(
      made(3, (sec) => plain(sec) + stroke(sec - 1.505)),
      6,
    )
    const lost = (n: number): number =>
      lessBy(energy(was, n / 200, (n + 1) / 200), energy(held, n / 200, (n + 1) / 200))
    // By how much the tone is down in every five milliseconds before the stroke and after it, the nearest first.
    const [before, after] = [-1, 1].map((way) =>
      Array.from({ length: 60 }, (_, n) => lost(301 + way * (n + 1))),
    )
    for (const side of [before, after]) {
      expect(side[0]).toBeGreaterThan(2)
      const steps = side.slice(1).map((its, n) => side[n] - its)
      expect(Math.max(...steps)).toBeLessThan(side[0] / 2)
    }
    // A fiftieth of a second before the stroke less than one of the six is gone: what comes before it stays.
    expect(before[4]).toBeLessThan(1)
    // A gain that falls counts for a fiftieth of one that rises, so it takes a seventh of the time.
    expect(after[5]).toBeGreaterThan(5 * before[5])
  })

  it('cut no more than the very top off a stroke', async () => {
    const [low, stroke] = [tone(110, 0.1), kick(0.6)]
    const { held } = await heldOver(
      made(2, (sec) => low(sec) + stroke(sec - 1)),
      4,
    )
    const flat = held.channels[0].filter((x) => Math.abs(x) > 0.995 * 10 ** (CEILING / 20))
    // The longer a top is flat the more is added to the stroke.
    expect(flat.length / RATE).toBeLessThan(0.00125)
  })

  it('leave both sides where they are, under one gain', async () => {
    const [left, right, stroke] = [tone(330, 0.2), tone(440, 0.1), kick(0.6)]
    const { plain, held } = await heldOver(
      made(3, (sec) => left(sec) + stroke(sec - 1.5), right),
      6,
    )
    const lost = ({ channels }: PlanarAudio, side: number): PlanarAudio => ({
      sampleRate: RATE,
      channels: [channels[side]],
    })
    const near = [1.48, 1.495] as const
    const [ofLeft, ofRight] = [0, 1].map((side) =>
      lessBy(energy(lost(plain, side), ...near), energy(lost(held, side), ...near)),
    )
    expect(ofRight).toBeGreaterThan(1)
    expect(ofRight).toBeCloseTo(ofLeft, 1)
  })

  it('are held where they lie between two samples, and none of these is over the ceiling', async () => {
    // Four samples to a wave, each of them 3 dB under its top.
    const { held } = await heldOver(
      made(1, (sec) => 0.5 * Math.sin(2 * Math.PI * (12_000 * sec + 1 / 8))),
      2,
    )
    expect(dbOf(truePeakOf(held, false))).toBeLessThan(CEILING + 0.2)
  })

  it('are held in the middle of silence as well, which stays silent', async () => {
    const stroke = kick(0.6)
    const { plain, held } = await heldOver(
      made(3, (sec) => (sec < 1 || sec > 2 ? 0 : stroke(sec - 1))),
      6,
    )
    const top = dbOf(truePeakOf(held, false))
    expect(top).toBeGreaterThan(CEILING - 0.5)
    expect(top).toBeLessThan(CEILING + 0.2)
    expect(held.channels[0].subarray(0, 0.99 * RATE).every((x) => x === 0)).toBe(true)
    // The gain comes back where there is less to hear of that: a sixth of a second on, more than a third of it is still there.
    const lost = (at: number): number =>
      lessBy(energy(plain, at, at + 0.005), energy(held, at, at + 0.005))
    expect(lost(1.16)).toBeGreaterThan(lost(1) / 3)
  })

  it('come round with the piece: where it is begun does not matter', async () => {
    const [low, stroke] = [tone(100, 0.2), kick(0.6)]
    // One kick a hundredth of a second before the end of two seconds.
    const round = (from: number): PlanarAudio =>
      made(2, (sec) => {
        const at = (sec + from) % 2
        return low(at) + stroke((at + 0.01) % 2)
      })
    const [first, second] = [
      (await heldOver(round(0), 6, true)).held,
      (await heldOver(round(1), 6, true)).held,
    ]
    const [a, b] = [first.channels[0], second.channels[0]]
    let most = 0
    for (let i = 0; i < a.length; i += 1) {
      most = Math.max(most, Math.abs(a[(i + RATE) % a.length] - b[i]))
    }
    expect(most).toBeLessThan(0.001)
  })

  it('are nowhere in a sound that is under the ceiling, which is one gain louder and nothing else', async () => {
    const { plain, held } = await heldOver(arrival(), -0.5)
    held.channels.forEach((channel, side) => {
      expect(channel.every((x, i) => x === plain.channels[side][i])).toBe(true)
    })
  })

  it('give the thread back in the middle of a pass, and not only between two', async () => {
    // A clock on which every look finds that the thread was kept for long enough.
    let now = 0
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => (now += 20))
    const given = vi.spyOn(globalThis, 'setTimeout')
    await heldUp(arrival(), 6, CEILING, false, {})
    const times = given.mock.calls.length
    clock.mockRestore()
    given.mockRestore()
    // Two channels of twelve seconds, gone through seven times at the least: no more than a quarter of a second in one go.
    expect(times).toBeGreaterThan(7 * 2 * 12 * 4)
  })

  it('end early when they are told to', async () => {
    const stopped = new AbortController()
    stopped.abort()
    const run = { sliceMs: 0, signal: stopped.signal }
    await expect(heldUp(arrival(), 6, CEILING, false, run)).rejects.toThrow()
  })
})
