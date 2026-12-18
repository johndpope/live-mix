// What rings in a stretch of a sound is told from a transform that is kept for
// the next stretch, and that is parted no further up than a partial reaches.
// It is held here against the same thing written plainly, bin by bin.

import { describe, expect, test } from 'vitest'

import { seededRandom } from '../../../core/clips/chance'
import { Fft } from '../../../core/devices/native/cleanup/fft'
import { type PlanarAudio } from '../../../core/render/encode'
import { dB, type Look, type Partial, partialsOf, powerIn } from '../partials'

/** What one frequency of a stretch comes to on both sides, in the sum of the two, and how much of it is heard. */
interface Bin {
  readonly power: number
  readonly summed: number
  readonly ear: number
}

function binsOf({ channels, sampleRate }: PlanarAudio, { from, lasts }: Look): Bin[] {
  const begins = Math.round(from * sampleRate)
  const length = Math.min(Math.round(lasts * sampleRate), channels[0].length - begins)
  const size = 2 ** Math.ceil(Math.log2(Math.max(2 * lasts, 0.6) * sampleRate))
  const [re, im] = [0, 1].map((c) =>
    Float64Array.from({ length: size }, (_, i) =>
      i < length
        ? (channels.at(c)?.[begins + i] ?? 0) * Math.sin((Math.PI * (i + 0.5)) / length) ** 2
        : 0,
    ),
  )
  new Fft(size).forward(re, im)
  return Array.from({ length: size / 2 + 1 }, (_, bin) => {
    const other = (size - bin) % size
    const [leftRe, leftIm] = [re[bin] + re[other], im[bin] - im[other]]
    const [rightRe, rightIm] = [im[bin] + im[other], re[other] - re[bin]]
    const power = leftRe ** 2 + leftIm ** 2 + rightRe ** 2 + rightIm ** 2
    const summed = ((leftRe + rightRe) ** 2 + (leftIm + rightIm) ** 2) / 2
    const hz = (bin * sampleRate) / size
    const ear = hz ** 2 / (hz ** 2 + 200 ** 2)
    return { power, summed: channels.length < 2 ? power : summed, ear }
  })
}

function plainly(audio: PlanarAudio, look: Look): ReturnType<typeof partialsOf> {
  const bins = binsOf(audio, look)
  const powers = bins.map(({ power }) => power)
  const heard = bins.map(({ power, ear }) => power * ear)
  const binHz = audio.sampleRate / 2 / (bins.length - 1)
  const first = Math.floor(25 / binHz)
  const last = Math.min(bins.length - 2, Math.floor(12_000 / binHz))
  const asked = heard.slice(first, last + 1)
  const most = asked.reduce((loudest, each) => Math.max(loudest, each), 0)
  if (most === 0) return { partials: [], share: 0 }

  const width = (bin: number, cents: number): number =>
    Math.round(Math.max(8, 2 / look.lasts, bin * binHz * (2 ** (cents / 1200) - 1)) / binHz)
  /** Whether it is louder by 15 dB than the middle of what lies around it. */
  const standsOut = (bin: number): boolean => {
    const near = width(bin, 75)
    const far = Math.max(5 * near, near + 200)
    const around: number[] = []
    for (let away = near; away < far; away += Math.max(1, Math.floor((far - near) / 64))) {
      if (bin - away > 0) around.push(powers[bin - away])
      if (bin + away < powers.length) around.push(powers[bin + away])
    }
    around.sort((a, b) => a - b)
    return powers[bin] >= dB(15) * around[around.length >> 1]
  }
  /** How far it reaches to one side: up to where it is softer by 20 dB for 12 Hz. */
  const reach = (bin: number, side: 1 | -1): number => {
    const near = width(bin, 75)
    let loud = 0
    for (let away = 1; away <= width(bin, 250); away += 1) {
      if (away > near && (away - loud) * binHz >= 12) break
      if (powers[bin + side * away] >= powers[bin] / dB(20)) loud = away
    }
    return Math.max(near, loud)
  }
  const tops = [...powers.keys()]
    .slice(first, last + 1)
    .filter((bin) => powers[bin] > powers[bin - 1] && powers[bin] >= powers[bin + 1])
    .filter((bin) => heard[bin] * dB(40) >= most && standsOut(bin))
    .sort((a, b) => heard[b] - heard[a])
  const taken = new Set<number>()
  const partials = tops.flatMap((bin): Partial[] => {
    if (taken.has(bin)) return []
    let [power, summed, along] = [0, 0, 0]
    const to = Math.min(last, bin + reach(bin, 1))
    for (let at = Math.max(first, bin - reach(bin, -1)); at <= to; at += 1) {
      if (taken.has(at)) continue
      taken.add(at)
      power += heard[at]
      summed += bins[at].summed * bins[at].ear
      along += at * powers[at] * bins[at].ear
    }
    return [{ hz: (along / power) * binHz, power, summed }]
  })
  return {
    partials,
    share: Math.min(1, powerIn(partials) / asked.reduce((sum, each) => sum + each, 0)),
  }
}

/**
 * Two seconds of tones that die away in soft noise. Some of them are on one
 * side, and some turned over on the other.
 */
function made(sampleRate: number, sides: 1 | 2): PlanarAudio {
  const random = seededRandom(1, 'partials', sampleRate, sides)
  const tones = Array.from({ length: 14 }, (_, i) => ({
    ...{ hz: 30 * 2 ** (8.7 * random()), gain: 10 ** (-1.5 * random()), dies: 5 * random() },
    right: [1, 0, -1, 0.4][i % 4],
  }))
  const channels = Array.from({ length: sides }, (_, side) =>
    Float32Array.from({ length: 2 * sampleRate }, (_, n) => {
      const sec = n / sampleRate
      return tones.reduce(
        (sum, { hz, gain, dies, right }) =>
          sum +
          (side === 0 ? 1 : right) *
            gain *
            Math.exp(-dies * sec) *
            Math.sin(2 * Math.PI * hz * sec),
        0.002 * (2 * random() - 1),
      )
    }),
  )
  return { channels, sampleRate }
}

/**
 * Half a second of a tone with nothing under it. In the middle is a click. It
 * has every frequency in it from where the tone is held against what lies over
 * it up to 20 kHz, each softer than the tone by so many dB.
 */
function toneUnderClick(hz: number, softer: number): PlanarAudio {
  const [sampleRate, lasts] = [48_000, 0.5]
  const from = hz * 2 ** (75 / 1200) - 20
  const click = 0.1 * (lasts / 2) * 10 ** (-softer / 20)
  const sound = Float32Array.from({ length: lasts * sampleRate }, (_, n) => {
    const sec = n / sampleRate
    // Never none, as the middle lies between two samples.
    const turn = 2 * Math.PI * (sec - lasts / 2 + 0.5 / sampleRate)
    const all = (Math.sin(20_000 * turn) - Math.sin(from * turn)) / turn
    return 0.1 * Math.sin(2 * Math.PI * hz * sec) + click * all
  })
  return { channels: [sound], sampleRate }
}

/** Looks of one size and of others by turns, one that goes over the end of the sound, and one that begins after it. */
const looks: readonly Look[] = [
  ...[
    { from: 0.05, lasts: 1 },
    { from: 0.03, lasts: 0.3 },
    { from: 0.4, lasts: 1 },
  ],
  ...[
    { from: 0.5, lasts: 0.31 },
    { from: 0.03, lasts: 0.3 },
    { from: 1.2, lasts: 0.15 },
  ],
  ...[
    { from: 1.5, lasts: 1 },
    { from: 3, lasts: 0.3 },
    { from: 0.05, lasts: 1 },
  ],
]

describe('the partials of a stretch', () => {
  test.each([
    [48_000, 2],
    [48_000, 1],
    [44_100, 2],
    // Here a partial may lie up to the last bin there is.
    [22_050, 2],
  ] as const)(
    'are what its transform has, whatever was looked at before: %i Hz, %i',
    (rate, sides) => {
      const audio = made(rate, sides)
      const told = looks.map((look) => partialsOf(audio, look))
      expect(told).toEqual(looks.map((look) => plainly(audio, look)))
      expect(told[0].partials.length).toBeGreaterThan(5)
      expect(told[7]).toEqual({ partials: [], share: 0 })
      expect(told[8]).toEqual(told[0])
    },
  )

  // What lies around the higher one is over the highest partial that is looked for.
  test.each([3000, 11_950])(
    'are louder by 15 dB than more than half of what lies around them, at %i Hz',
    (hz) => {
      const look = { from: 0, lasts: 0.5 }
      const [soft, loud] = [toneUnderClick(hz, 30), toneUnderClick(hz, 10)]
      const { partials } = partialsOf(soft, look)
      expect(partials).toHaveLength(1)
      expect(partials[0].hz / hz).toBeCloseTo(1, 2)
      // Here it is half of it and no more: all that lies under the tone.
      expect(partialsOf(loud, look).partials).toEqual([])
      for (const audio of [soft, loud])
        expect(partialsOf(audio, look)).toEqual(plainly(audio, look))
    },
  )
})
