import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { type PlanarAudio } from '../../core/render/encode'
import { type FitPlan } from '../../library/fit'
import { resample } from '../../separation/resample'
import { layRecordings, type Recordings } from '../piece/recordings'

// It does what it does, and how much it is asked for is kept.
vi.mock('../../separation/resample', { spy: true })

const RATE = 48000

const tone = (hz: number, seconds: number, sampleRate = RATE, level = 0.5): PlanarAudio => ({
  channels: [
    Float32Array.from(
      { length: Math.round(seconds * sampleRate) },
      (_, i) => level * Math.sin((2 * Math.PI * hz * i) / sampleRate),
    ),
  ],
  sampleRate,
})

function noise(seconds: number, channels = 1): PlanarAudio {
  const random = seededRandom(3, 'noise')
  const made = (): Float32Array =>
    Float32Array.from({ length: Math.round(seconds * RATE) }, () => random() - 0.5)
  return { channels: Array.from({ length: channels }, made), sampleRate: RATE }
}

const laid = (recordings: Partial<Recordings>, seconds: number): Float32Array[] => [
  ...layRecordings({ takes: [], hits: [], held: [], ...recordings }, seconds * RATE, RATE).channels,
]

/** How often it crosses zero on the way up each second. */
function pitch(channel: Float32Array, fromSec: number, toSec: number): number {
  let count = 0
  for (let i = fromSec * RATE + 1; i < toSec * RATE; i += 1) {
    if (channel[i - 1] < 0 && channel[i] >= 0) count += 1
  }
  return count / (toSec - fromSec)
}

const peak = (channel: Float32Array, fromSec = 0, toSec = Infinity): number =>
  channel.slice(fromSec * RATE, toSec * RATE).reduce((most, x) => Math.max(most, Math.abs(x)), 0)

/** The furthest it goes from one frame to the next. */
function steepest(channel: Float32Array, fromSec = 0, toSec = channel.length / RATE): number {
  let most = 0
  for (let i = Math.round(fromSec * RATE) + 1; i < toSec * RATE; i += 1) {
    most = Math.max(most, Math.abs(channel[i] - channel[i - 1]))
  }
  return most
}

const hit = { turn: 0, semitones: 0, gain: 1 }
const held = { at: 0, semitones: 0, gain: 1 }
const AS_IT_IS: FitPlan = { beats: 2, ratio: 1, semitones: 0, how: 'as it is', said: '' }

describe('recordings that are struck', () => {
  it('lie frame for frame where they are put, as hard as they are struck', () => {
    const take = noise(0.5, 2)
    const [left, right] = laid(
      {
        takes: [take],
        hits: [
          { ...hit, at: 4800, frames: 48000, gain: 0.5 },
          { ...hit, at: 12000, frames: 48000 },
        ],
      },
      2,
    )
    expect(peak(left, 0, 0.1)).toBe(0)
    // From the very first frame: nothing eases an attack.
    expect(left[4800]).toBeCloseTo(take.channels[0][0] / 2, 6)
    expect(right[7000]).toBeCloseTo(take.channels[1][2200] / 2, 6)
    // The second joins the first, which goes on under it.
    expect(left[20000]).toBeCloseTo(take.channels[0][15200] / 2 + take.channels[0][8000], 6)
    expect(peak(left, 0.75)).toBe(0)
  })

  it('come out of both sides when they have one', () => {
    const [left, right] = laid({ takes: [noise(0.1)], hits: [{ ...hit, at: 0, frames: 9600 }] }, 1)
    expect(peak(left)).toBeGreaterThan(0.4)
    expect(right).toEqual(left)
  })

  it('are played in turn', () => {
    const takes = [tone(300, 0.2), tone(600, 0.2)]
    const hits = [0, 1, 2].map((turn) => ({ ...hit, turn, at: turn * 24000, frames: 9600 }))
    const [left] = laid({ takes, hits }, 2)
    const heard = [0, 1, 2].map((turn) => pitch(left, turn / 2, turn / 2 + 0.2))
    expect(heard.map((hz) => Math.round(hz / 100))).toEqual([3, 6, 3])
  })

  it('are higher and shorter where a higher note is asked for, at any rate', () => {
    const [left] = laid(
      { takes: [tone(440, 1, 44100)], hits: [{ ...hit, at: 0, frames: 48000, semitones: 12 }] },
      1,
    )
    expect(pitch(left, 0.1, 0.4)).toBeCloseTo(880, -1)
    expect(peak(left, 0.1, 0.4)).toBeCloseTo(0.5, 2)
    expect(peak(left, 0.501)).toBeLessThan(0.001)
    const [same] = laid(
      { takes: [tone(440, 1, 44100)], hits: [{ ...hit, at: 0, frames: 48000 }] },
      1,
    )
    expect(pitch(same, 0.1, 0.9)).toBeCloseTo(440, -1)
  })

  it('are let go without a click', () => {
    const [left] = laid({ takes: [tone(440, 2)], hits: [{ ...hit, at: 0, frames: 24100 }] }, 1)
    const slope = (2 * Math.PI * 440 * 0.5) / RATE
    expect(steepest(left)).toBeLessThan(slope * 1.05)
    expect(peak(left, 0.45, 0.5)).toBeCloseTo(0.5, 2)
    // Evenly, and not all at the end.
    expect(peak(left, 0.522, 0.54)).toBeLessThan(0.2)
    expect(peak(left, 0.54)).toBe(0)
  })

  it('are read as far as the longest of their hits is heard, and sound as if all of them were read', () => {
    const takes = [noise(3)]
    const hits = [0.2, 0.5, 0.1].map((sec, n) => ({
      ...{ ...hit, turn: 0, semitones: 3 },
      ...{ at: n * RATE, frames: sec * RATE },
    }))
    const once = { ...held, semitones: -3, at: 2 * RATE, frames: 0.4 * RATE }
    const readBy = (recordings: Partial<Recordings>) => {
      vi.mocked(resample).mockClear()
      const sound = laid({ takes, ...recordings }, 3)
      return { sound, frames: vi.mocked(resample).mock.calls.map(([, , , frames]) => frames) }
    }
    const short = readBy({ hits, held: [once] })
    const letGo = 0.03 * RATE
    expect(short.frames).toEqual([0.5 * RATE + letGo, 0.4 * RATE + letGo])
    // One that nobody hears, and that is held to its end, has the whole of it read.
    const silent = { gain: 0, frames: 9 * RATE }
    const whole = readBy({ hits: [...hits, { ...hits[0], ...silent }], held: [once] })
    expect(whole.frames[0]).toBeGreaterThan(2 * RATE)
    expect(short.sound).toEqual(whole.sound)
  })
})

describe('recordings that are held', () => {
  it('are played once where they do not go round', () => {
    const [left] = laid({ takes: [tone(440, 0.5)], held: [{ ...held, frames: 96000 }] }, 2)
    expect(peak(left, 0.1, 0.4)).toBeCloseTo(0.5, 2)
    expect(peak(left, 0.51)).toBe(0)
  })

  it('go round without a step, at the rate of the piece', () => {
    // Two beats at 120 of a whole number of waves, from a file at another rate.
    const loop = { plan: AS_IT_IS, seconds: 1, hits: false }
    const [left] = laid(
      { takes: [tone(440, 1, 44100)], held: [{ ...held, at: 4800, frames: 168000, loop }] },
      5,
    )
    const slope = (2 * Math.PI * 440 * 0.5) / RATE
    expect(steepest(left)).toBeLessThan(slope * 1.02)
    expect(pitch(left, 0.2, 3.2)).toBeCloseTo(440, 0)
    const quiet = { ...held, at: 4800, frames: 168000, loop, gain: 0.25 }
    const [softer] = laid({ takes: [tone(440, 1, 44100)], held: [quiet] }, 5)
    expect(peak(softer)).toBeCloseTo(peak(left) / 4, 4)
    // No round is softer where it begins.
    const peaks = Array.from({ length: 30 }, (_, i) => peak(left, 0.2 + i / 10, 0.3 + i / 10))
    expect(Math.min(...peaks)).toBeGreaterThan(0.49)
    expect(peak(left, 3.64)).toBe(0)
  })

  it('go round without a step where their file does not, at a rate that is not the one of the piece', () => {
    // A low note with half a wave over, so that its end meets its start at the wrong place.
    const rate = 44100
    const note: PlanarAudio = {
      channels: [
        Float32Array.from({ length: rate }, (_, i) => {
          const wave = 2 * Math.PI * (55.5 * (i / rate) + 0.2)
          return 0.4 * Math.sin(wave) + 0.1 * Math.sin(2 * wave)
        }),
      ],
      sampleRate: rate,
    }
    const loop = { plan: AS_IT_IS, seconds: 1, hits: false }
    const [left] = laid(
      { takes: [note], onsetsSec: [0], held: [{ ...held, frames: 4 * RATE, loop }] },
      4,
    )
    expect(steepest(left, 0.6, 3.6)).toBeLessThan(1.5 * steepest(left, 1.3, 1.7))
  })

  it('keep to the beat where a round is no whole number of frames', () => {
    // A click at the start of each round of 0.333 s at 180 BPM.
    const click: PlanarAudio = {
      channels: [Float32Array.from({ length: 16000 }, (_, i) => (i < 48 ? 0.9 - i / 60 : 0))],
      sampleRate: RATE,
    }
    const loop = { plan: { ...AS_IT_IS, beats: 1 }, seconds: 0.33334, hits: true }
    const [left] = laid({ takes: [click], held: [{ ...held, frames: 480000, loop }] }, 10)
    const struck: number[] = []
    left.forEach((x, i) => {
      if (x > 0.85 && (i === 0 || left[i - 1] < 0.1)) struck.push(i)
    })
    expect(struck).toHaveLength(30)
    expect(struck.every((frame, round) => Math.abs(frame - round * 0.33334 * RATE) <= 1.5)).toBe(
      true,
    )
  })

  it('come and go slowly as a bed, and go round without a dip', () => {
    const [left] = laid(
      { takes: [noise(3)], held: [{ ...held, frames: 10 * RATE, loop: 'bed' }] },
      12,
    )
    const level = (sec: number): number => {
      const part = left.slice(sec * RATE, (sec + 0.25) * RATE)
      return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length)
    }
    const plain = 1 / Math.sqrt(12)
    expect(level(0)).toBeLessThan(plain * 0.7)
    for (let sec = 0.25; sec < 9.9; sec += 0.25) {
      expect(level(sec)).toBeGreaterThan(plain * 0.9)
      expect(level(sec)).toBeLessThan(plain * 1.1)
    }
    expect(level(10.5)).toBeLessThan(plain * 0.6)
    expect(level(10.5)).toBeGreaterThan(plain * 0.2)
    expect(peak(left, 11)).toBe(0)
  })

  it('run into themselves without a step as a bed with a pitch', () => {
    const bed = { ...held, frames: 10 * RATE, loop: 'bed' as const }
    const [left] = laid({ takes: [tone(440.3, 3)], held: [bed] }, 11)
    expect(steepest(left)).toBeLessThan(((2 * Math.PI * 440 * 0.5) / RATE) * 1.5)
  })
})

describe('recordings held all the way round a piece', () => {
  const lap = { start: 2 * RATE, frames: 4 * RATE }
  const round = { ...held, frames: 8 * RATE, round: true }
  /** The same in each round of the piece, before its start and after its end too. */
  const repeats = (channel: Float32Array): void => {
    for (let i = 0; i < 4 * RATE; i += 97) {
      expect(Math.abs(channel[i] - channel[i + lap.frames])).toBeLessThan(1e-6)
    }
  }

  it('fill it with whole rounds of a bed', () => {
    const [left] = laid({ takes: [noise(3)], held: [{ ...round, loop: 'bed' }], lap }, 8)
    repeats(left)
    // Its three seconds go round in two, so that the piece has two of them.
    for (let i = 0; i < 6 * RATE; i += 97) {
      expect(Math.abs(left[i] - left[i + 2 * RATE])).toBeLessThan(1e-6)
    }
    expect(peak(left, 2, 2.05)).toBeGreaterThan(0.4)
  })

  it('join where a loop fits it a whole number of times', () => {
    const loop = { plan: AS_IT_IS, seconds: 1, hits: false }
    const [left] = laid({ takes: [tone(440, 1)], held: [{ ...round, loop }], lap }, 8)
    repeats(left)
    expect(steepest(left)).toBeLessThan(((2 * Math.PI * 440 * 0.5) / RATE) * 1.02)
    expect(peak(left, 1.99, 2.01)).toBeCloseTo(0.5, 2)
  })

  it('begin again without a click where it does not', () => {
    const loop = { plan: { ...AS_IT_IS, beats: 3 }, seconds: 1.5, hits: false }
    const [left] = laid({ takes: [tone(440.5, 1.5)], held: [{ ...round, loop }], lap }, 8)
    repeats(left)
    expect(steepest(left)).toBeLessThan(((2 * Math.PI * 440 * 0.5) / RATE) * 1.3)
  })
})
