// Several sounds as one file: that each is heard as it is, after as many ticks
// as its number, and that the places that are told are the ones they stand at.

import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type PlanarAudio } from '../../core/render/encode'
import { besideSounds, excerpt, type Line, lineUp } from '../listening/line-up'

const RATE = 48_000

/** A tone that stands from its first sample to its last. */
function tone(hz: number, seconds: number, { rate = RATE, channels = 2, gain = 0.5 } = {}) {
  const wave = Float32Array.from(
    { length: Math.round(seconds * rate) },
    (_, i) => gain * Math.cos((2 * Math.PI * hz * i) / rate),
  )
  return { channels: Array.from({ length: channels }, () => wave.slice()), sampleRate: rate }
}

const between = ({ channels, sampleRate }: PlanarAudio, from: number, to: number) =>
  channels.map((channel) =>
    channel.subarray(Math.round(from * sampleRate), Math.round(to * sampleRate)),
  )

const rms = (samples: Float32Array): number =>
  Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / Math.max(1, samples.length))

const db = (gain: number): number => 20 * Math.log10(gain)

/** Whether two sounds have the same samples. To compare them one by one takes seconds. */
const isSame = (one: readonly Float32Array[], other: readonly Float32Array[]): boolean =>
  one.length === other.length &&
  one.every((samples, index) => {
    const its = other[index]
    return samples.length === its.length && samples.every((x, i) => x === its[i])
  })

/** When something begins after at least 40 ms of silence, in seconds from `from`. */
function onsets(audio: PlanarAudio, from: number, to: number): number[] {
  const [samples] = between(audio, from, to)
  const found: number[] = []
  let silent = Infinity
  samples.forEach((x, i) => {
    if (Math.abs(x) < 1e-5) silent += 1
    else {
      if (silent > 0.04 * audio.sampleRate) found.push(i / audio.sampleRate)
      silent = 0
    }
  })
  return found
}

/** How strong a sound is at one frequency. */
function powerAt(samples: Float32Array, hz: number, rate: number): number {
  let re = 0
  let im = 0
  samples.forEach((x, i) => {
    re += x * Math.cos((2 * Math.PI * hz * i) / rate)
    im += x * Math.sin((2 * Math.PI * hz * i) / rate)
  })
  return re * re + im * im
}

/** The seconds before each place in which its ticks are. */
const before = ({ places }: Line): [from: number, to: number][] =>
  places.map(({ from }, index) => [index === 0 ? 0 : places[index - 1].to, from])

describe('sounds in a line', () => {
  const sounds = [
    tone(200, 1.5),
    tone(300, 2, { rate: 44_100, channels: 1 }),
    tone(400, 0.7, { rate: 22_050, gain: 0.1 }),
    tone(500, 1),
    tone(600, 1),
    tone(700, 1),
    tone(800, 1),
  ]
  const line = lineUp(sounds)

  it('are one sound at the highest of their rates, with the channels of the widest', () => {
    const [wide, narrow] = sounds
    for (const { audio } of [line, lineUp([narrow, wide])]) {
      expect(audio.sampleRate).toBe(48_000)
      expect(audio.channels).toHaveLength(2)
      expect(audio.channels[0]).toHaveLength(audio.channels[1].length)
    }
  })

  it('stand where it is told, each as long and as loud as it is', () => {
    expect(line.places.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5, 6, 7])
    for (const [index, { from, to }] of line.places.entries()) {
      const { channels, sampleRate } = sounds[index]
      expect(to - from).toBeCloseTo(channels[0].length / sampleRate, 3)
      for (const samples of between(line.audio, from + 0.05, to - 0.05)) {
        const own = 100 * (index + 2)
        expect(db(rms(samples))).toBeCloseTo(db(rms(channels[0])), 1)
        expect(powerAt(samples, own, 48_000)).toBeGreaterThan(
          1000 * powerAt(samples, own * 1.5, 48_000),
        )
      }
    }
  })

  it('come after as many ticks as their number, three and three', () => {
    const apart = before(line).map(([from, to]) => onsets(line.audio, from, to))
    expect(apart.map(({ length }) => length)).toEqual([1, 2, 3, 4, 5, 6, 7])
    for (const ticks of apart) {
      const steps = ticks.slice(1).map((at, index) => at - ticks[index])
      const [near] = steps
      steps.forEach((step, index) => {
        // The fourth and the seventh come after a longer wait.
        expect(step).toBeCloseTo(index % 3 === 2 ? near * 2 : near, 2)
      })
    }
  })

  it('have silence around them, before the first tick and after the last sound', () => {
    for (const [index, [from, to]] of before(line).entries()) {
      const ticks = onsets(line.audio, from, to)
      expect(ticks[0], `before the ticks of ${index + 1}`).toBeGreaterThan(0.15)
      const [left, right] = between(line.audio, to - 0.25, to)
      expect(Math.max(...left, ...right), `before the sound of ${index + 1}`).toBe(0)
    }
    const { to } = line.places[6]
    const end = line.audio.channels[0].length / 48_000
    expect(end - to).toBeGreaterThan(0.2)
    expect(rms(between(line.audio, to, end)[0])).toBe(0)
  })

  it('take as long as they last, and what is told to stand beside them', () => {
    for (const count of [1, 2, 3, 4, 5, 6, 7]) {
      const some = lineUp(sounds.slice(0, count))
      const alone = sounds
        .slice(0, count)
        .reduce((sum, { channels, sampleRate }) => sum + channels[0].length / sampleRate, 0)
      expect(some.audio.channels[0].length / 48_000 - alone).toBeCloseTo(besideSounds(count), 2)
    }
  })

  it('are the very samples they were, where the rate is the same', () => {
    const random = seededRandom(1, 'a line of noise')
    const noise = () => Float32Array.from({ length: 5000 }, () => random() - 0.5)
    const wide = { channels: [noise(), noise()], sampleRate: RATE }
    const narrow = { channels: [noise()], sampleRate: RATE }
    const { audio, places } = lineUp([wide, narrow])
    const heard = places.map(({ from, to }) => between(audio, from, to))
    expect(isSame(heard[0], wide.channels)).toBe(true)
    // One channel is heard on both sides.
    expect(isSame(heard[1], [narrow.channels[0], narrow.channels[0]])).toBe(true)
    expect(lineUp([narrow]).audio.channels).toHaveLength(1)
  })

  it('are the same line every time', () => {
    const again = lineUp(sounds)
    expect(isSame(again.audio.channels, line.audio.channels)).toBe(true)
    expect(again.places).toEqual(line.places)
  })
})

describe('a tick', () => {
  const ticksOf = (sounds: readonly PlanarAudio[]) => {
    const line = lineUp(sounds)
    return before(line).flatMap(([from, to]) =>
      onsets(line.audio, from, to).map((at) => between(line.audio, from + at, from + at + 0.04)[0]),
    )
  }

  it('lies twelve decibels under the loudest tenth of a second, whatever stands beside it', () => {
    const quiet = tone(200, 1, { gain: 0.02 })
    const loud = tone(200, 1, { gain: 0.4 })
    const swell = {
      ...tone(200, 1, { gain: 0.02 }),
      channels: [0, 1].map(() =>
        Float32Array.from({ length: RATE }, (_, i) =>
          i > 24_000 && i < 28_800 ? 0.4 * Math.cos((2 * Math.PI * 200 * i) / RATE) : 0,
        ),
      ),
    }
    for (const [sounds, loudest] of [
      [[quiet, quiet], 0.02],
      [[loud], 0.4],
      [[quiet, loud, quiet], 0.4],
      [[quiet, swell], 0.4],
    ] as const) {
      for (const tick of ticksOf(sounds)) {
        const head = tick.subarray(0, Math.round(0.01 * RATE))
        expect(db(rms(head)) - db(loudest / Math.SQRT2)).toBeCloseTo(-12, 0)
      }
    }
  })

  it('is heard before silence as well, and is never over half of full scale', () => {
    const silence = { channels: [new Float32Array(RATE)], sampleRate: RATE }
    const [tick] = ticksOf([silence])
    expect(db(rms(tick.subarray(0, 480)))).toBeGreaterThan(-60)
    const full = { channels: [new Float32Array(RATE).fill(1)], sampleRate: RATE }
    for (const each of ticksOf([full])) {
      expect(Math.max(...each.map(Math.abs))).toBeLessThanOrEqual(0.5)
    }
  })

  it.each([22_050, 44_100, 48_000, 96_000])('has no pitch at a rate of %i', (rate) => {
    const [tick] = ticksOf([tone(200, 1, { rate })])
    const bands: number[] = []
    for (let low = 100; low * 2 ** (1 / 3) < Math.min(16_000, rate / 2); low *= 2 ** (1 / 3)) {
      let sum = 0
      for (let step = 0; step < 24; step += 1) {
        sum += powerAt(tick, low * 2 ** (step / 72), rate) * low * 2 ** (step / 72)
      }
      bands.push(sum)
    }
    const all = bands.reduce((sum, power) => sum + power, 0)
    expect(Math.max(...bands) / all).toBeLessThan(0.35)
  })
})

describe('an excerpt of a longer sound', () => {
  const whole = tone(200, 4)

  it('is that part of it to the sample, let in and out in some hundredths of a second', () => {
    const { channels, sampleRate } = excerpt(whole, 1, 2.5)
    expect(sampleRate).toBe(RATE)
    for (const [index, channel] of channels.entries()) {
      expect(channel).toHaveLength(1.5 * RATE)
      const its = whole.channels[index].subarray(RATE, 2.5 * RATE)
      expect(isSame([channel.subarray(1500, -1500)], [its.subarray(1500, -1500)])).toBe(true)
      for (const edge of [channel.subarray(0, 48), channel.subarray(-48)]) {
        expect(Math.max(...edge.map(Math.abs))).toBeLessThan(0.02)
      }
      // No step in it is larger than a step of the wave itself.
      const steps = channel.map((x, i) => Math.abs(x - (i === 0 ? 0 : channel[i - 1])))
      expect(Math.max(...steps)).toBeLessThan(0.5 * ((2 * Math.PI * 200) / RATE) * 1.2)
    }
  })

  it('is left as it is where the sound itself begins and ends', () => {
    const [first] = excerpt(whole, 0, 1).channels
    const [left] = whole.channels
    expect(isSame([first.subarray(0, 40_000)], [left.subarray(0, 40_000)])).toBe(true)
    expect(Math.abs(first.at(-1) ?? 1)).toBeLessThan(0.02)
    const [last] = excerpt(whole, 3, 4).channels
    expect(isSame([last.subarray(8000)], [left.subarray(3 * RATE + 8000)])).toBe(true)
    expect(Math.abs(last[0])).toBeLessThan(0.02)
  })

  it('ends where the sound ends, and leaves the sound as it was', () => {
    const was = whole.channels.map((channel) => channel.slice())
    expect(isSame(excerpt(whole, -1, 9).channels, whole.channels)).toBe(true)
    expect(excerpt(whole, 3.5, 9).channels[0]).toHaveLength(0.5 * RATE)
    // Of a hundredth of a second, which is let in for the half of it.
    const [last] = excerpt(whole, 3.99, 9).channels
    expect(isSame([last.subarray(-200)], [whole.channels[0].subarray(-200)])).toBe(true)
    excerpt(whole, 1, 2)
    expect(isSame(whole.channels, was)).toBe(true)
  })
})
