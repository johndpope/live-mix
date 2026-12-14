import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { type PlanarAudio } from '../../core/render/encode'
import { type LoopFacts } from '../../library/fit'
import { planCut, type Run } from '../piece/cut-plan'
import { type RecordedCut } from '../piece/cuts'
import { layRecordings, type Recordings } from '../piece/recordings'
import { type FittedLoop } from '../piece/takes'
import { take, tone } from './piece-support'

const RATE = 48_000
/** At 120 BPM, which is what the loops here are at. */
const BEAT = RATE / 2

/** Eight beats as they are played in a piece at 120, or at another speed. */
function eight(facts: Partial<LoopFacts> = {}, run: Partial<Run> = {}): FittedLoop {
  const loop = { beats: 8, seconds: 4, tempo: 120, hits: true, ...facts }
  const fitted = planCut(loop, { bpm: 120 }, { speed: 1, semitones: 0, ...run })
  if ('refused' in fitted) throw new Error(fitted.refused)
  return fitted
}

/** A piece of a loop that begins at `at` beats of the render, `from` one beat of it `to` another. */
const beats = (
  [from, to]: readonly [number, number],
  at: number,
  more: Partial<RecordedCut> = {},
): RecordedCut => ({
  ...{ from, to, at: at * BEAT, frames: Math.abs(to - from) * BEAT },
  ...{ gain: 1, semitones: 0, loop: eight(), ...more },
})

/** A piece of a recording with no beat, all of it in seconds. */
const seconds = (
  [from, to]: readonly [number, number],
  at: number,
  more: Partial<RecordedCut> = {},
): RecordedCut => ({
  ...{ from, to, at: at * RATE, frames: Math.abs(to - from) * RATE },
  ...{ gain: 1, semitones: 0, ...more },
})

/** One side of what is laid, as many seconds of it. */
const laid = (recordings: Partial<Recordings>, lasts: number): Float32Array =>
  layRecordings({ takes: [], hits: [], held: [], ...recordings }, lasts * RATE, RATE).channels[0]

/** Noise that is another at each frame, so that what is heard can only be from one place. */
function noise(lasts: number): PlanarAudio {
  const random = seededRandom(5, 'what is cut')
  return take(lasts, () => random() - 0.5)
}

/** Strokes at these seconds and silence between them: each is at its loudest at once, and gone after 0.2 s. */
function struck(lasts: number, ...at: readonly number[]): PlanarAudio {
  const random = seededRandom(7, 'a stroke')
  const grain = Float32Array.from({ length: RATE / 5 }, () => 0.5 + random() / 2)
  const sound = new Float32Array(lasts * RATE)
  for (const sec of at) {
    grain.forEach((x, i) => {
      const level = 0.8 * Math.exp(-i / 2000) * (1 - i / grain.length)
      sound[(Math.round(sec * RATE) + i) % sound.length] += level * (i % 2 === 0 ? x : -x)
    })
  }
  return { channels: [sound], sampleRate: RATE }
}

/** Whether it has the sound of `of` from a frame on, for `frames` of them. */
function isThat(
  heard: Float32Array,
  at: number,
  of: (i: number) => number,
  [from, to]: readonly [number, number],
): void {
  let most = 0
  for (let i = from; i < to; i += 1) most = Math.max(most, Math.abs(heard[at + i] - of(i)))
  expect(most).toBeLessThan(1e-6)
}

/** The loudest it is from one frame to another. */
const peak = (channel: Float32Array, from = 0, to = channel.length): number =>
  channel
    .subarray(Math.round(from), Math.round(to))
    .reduce((most, x) => Math.max(most, Math.abs(x)), 0)

/** The furthest it goes from one frame to the next. */
const steepest = (channel: Float32Array): number =>
  channel.reduce((most, x, i) => Math.max(most, Math.abs(x - (channel[i - 1] ?? 0))), 0)

describe('the pieces of a loop', () => {
  it('are its sound from one beat to another, in the order they are played', () => {
    const source = noise(4)
    const [x] = source.channels
    const heard = laid({ takes: [source], cuts: [beats([4, 6], 0), beats([1, 3], 2)] }, 3)
    isThat(heard, 0, (i) => x[4 * BEAT + i], [500, 2 * BEAT - 500])
    isThat(heard, 2 * BEAT, (i) => x[BEAT + i], [1500, 2 * BEAT - 500])
    // What nothing takes over from is gone soon after.
    expect(peak(heard, 4 * BEAT + 0.03 * RATE)).toBe(0)
  })

  it('are played backwards where they end before they begin', () => {
    const source = noise(4)
    const heard = laid({ takes: [source], cuts: [beats([4, 2], 1)] }, 3)
    isThat(heard, BEAT, (i) => source.channels[0][4 * BEAT - 1 - i], [500, 2 * BEAT - 500])
    expect(peak(heard, 0, BEAT)).toBe(0)
  })

  it('go round where they go past its end', () => {
    const source = noise(4)
    const heard = laid({ takes: [source], cuts: [beats([6, 10], 0)] }, 3)
    isThat(heard, 2 * BEAT, (i) => source.channels[0][i], [1500, 2 * BEAT - 500])
  })

  it('are as loud as they are played', () => {
    const source = noise(4)
    const cuts = [beats([2, 4], 0, { gain: 0.5 })]
    const heard = laid({ takes: [source], cuts }, 2)
    isThat(heard, 0, (i) => source.channels[0][2 * BEAT + i] / 2, [500, BEAT])
  })

  it('are the loop itself where they meet as they do in it', () => {
    // At another rate too, and where a beat is no whole number of frames.
    const source = take(4, tone(330, 0.5))
    const held = { ...eight({ hits: false }), seconds: 4 }
    const cuts = [0, 1.3, 2.75, 5].map((from, i, all) => {
      const to = all[i + 1] ?? 8
      const [at, ends] = [from, to].map((beat) => Math.round(beat * BEAT))
      return beats([from, to], 0, { at, frames: ends - at, loop: held, joins: i < 3 })
    })
    const heard = laid({ takes: [source], cuts }, 5)
    isThat(heard, 0, (i) => source.channels[0][i], [600, 4 * RATE])
  })
})

describe('a piece that is cut at a stroke', () => {
  /** A stroke 10 ms before the third beat and one 12 ms after the fifth. */
  const source = struck(4, 0.99, 2.012)
  const [x] = source.channels
  const onsetsSec = [0.995, 2.02]

  it('begins with the whole of it, as early or as late as it was played', () => {
    const cuts = [beats([2, 3], 1), beats([4, 5], 3)]
    const heard = laid({ takes: [source], onsetsSec, cuts }, 3)
    isThat(heard, BEAT, (i) => x[2 * BEAT + i], [-480, BEAT - 500])
    isThat(heard, 3 * BEAT, (i) => x[4 * BEAT + i], [0, BEAT - 500])
    expect(peak(heard, 0, BEAT - 480)).toBe(0)
  })

  it('ends before the one that comes next', () => {
    // The early stroke is part of what comes after the piece, and the late one would be heard under its end.
    const cuts = [beats([1, 2], 1), beats([3, 4], 3)]
    expect(peak(laid({ takes: [source], onsetsSec, cuts }, 3))).toBe(0)
  })

  it('begins with it though another one was struck just before', () => {
    const flam = struck(4, 0.93, 0.99)
    const heard = laid({ takes: [flam], onsetsSec: [0.935, 0.995], cuts: [beats([2, 3], 1)] }, 2)
    isThat(heard, BEAT, (i) => flam.channels[0][2 * BEAT + i], [-470, 0.2 * RATE])
    expect(peak(heard, 0, BEAT - 510)).toBe(0)
  })

  it('begins with it where the loop is brought to another tempo', () => {
    // At 100 BPM its second beat is at 0.6 s, and this is struck 10 ms before it.
    const slower = struck(4.8, 0.59)
    const loop = eight({ seconds: 4.8, tempo: 100 })
    const cuts = [beats([1, 2], 1, { loop })]
    const heard = laid({ takes: [slower], onsetsSec: [0.595], cuts }, 2)
    expect(peak(heard, 0, BEAT - 410)).toBe(0)
    expect(peak(heard, BEAT - 400, BEAT - 300)).toBeGreaterThan(0.3)
  })

  it('begins with the render where it would be before it', () => {
    const heard = laid({ takes: [source], onsetsSec, cuts: [beats([2, 3], 0)] }, 1)
    isThat(heard, 0, (i) => x[0.99 * RATE + i], [0, BEAT - 1000])
  })

  it('goes on as it is where it was under way before the render', () => {
    const heard = laid({ takes: [source], onsetsSec, cuts: [beats([2, 4], -0.05)] }, 1)
    isThat(heard, 0, (i) => x[2 * BEAT + 1200 + i], [0, BEAT - 1000])
  })

  it('ends with it where it is played backwards', () => {
    const heard = laid({ takes: [source], onsetsSec, cuts: [beats([3, 2], 1)] }, 2)
    isThat(heard, BEAT, (i) => x[3 * BEAT - 1 - i], [500, BEAT + 480])
    expect(peak(heard, 2 * BEAT + 440, 2 * BEAT + 480)).toBeGreaterThan(0.3)
    expect(peak(heard, 2 * BEAT + 480 + 48)).toBe(0)
  })

  it('is gone before it comes to a stroke that is further back than where it ends', () => {
    // Backwards from 3 s to 40 ms after a stroke, with more than that to go out in.
    const heard = laid(
      { takes: [struck(4, 2)], onsetsSec: [2.005], cuts: [seconds([3, 2.04], 0)] },
      2,
    )
    expect(peak(heard, 0.9 * RATE)).toBeGreaterThan(0.2)
    expect(peak(heard)).toBeLessThan(0.35)
  })

  it('is heard though it is shorter than a stroke may be from where it is cut', () => {
    // Under a stroke at 2 s a tone sounds, and each of these is 20 ms of the two.
    const both = struck(4, 2)
    const hum = tone(220, 0.1)
    both.channels[0].forEach((x, i, all) => {
      all[i] = x + hum(i / RATE)
    })
    for (const [from, to] of [
      [2, 2.02],
      [1.995, 1.975],
    ] as const) {
      const cuts = [seconds([from, to], 0)]
      const heard = laid({ takes: [both], onsetsSec: [2.005], cuts }, 1)
      expect(peak(heard, 0, 0.02 * RATE)).toBeGreaterThan(0.05)
    }
  })

  it('has none of a stroke under its start where it is played backwards', () => {
    // From just after the early stroke on down: the stroke itself would be the first thing heard.
    const cuts = [beats([1.99, 1], 1)]
    const heard = laid({ takes: [source], onsetsSec, cuts }, 2)
    expect(peak(heard)).toBe(0)
  })
})

describe('a piece that is cut where nothing is struck', () => {
  it('is eased in and out, whatever onset was heard there', () => {
    const source = take(4, tone(220, 0.5))
    const slope = (2 * Math.PI * 220 * 0.5) / RATE
    for (const hits of [true, false]) {
      const loop = eight({ hits })
      const cuts = [beats([1.3, 2], 0.5, { loop }), beats([5, 3.4], 2, { loop })]
      const heard = laid({ takes: [source], onsetsSec: [0.65, 2.5], cuts }, 3)
      expect(peak(heard, 0.6 * BEAT, BEAT)).toBeCloseTo(0.5, 2)
      expect(peak(heard, 2.1 * BEAT, 3 * BEAT)).toBeCloseTo(0.5, 2)
      expect(steepest(heard)).toBeLessThan(slope * 1.1)
    }
  })
})

describe('how long a piece takes to come and to go', () => {
  /** How much of the recording is heard at a frame, when so much of it is noise. */
  const shareOf = (heard: Float32Array, at: number, of: Float32Array, from: number): number =>
    heard[at] / of[from]

  it('is longer where it is held than beside strokes', () => {
    const source = noise(4)
    for (const [hits, frames] of [
      [true, 0.005 * RATE],
      [false, 0.012 * RATE],
    ] as const) {
      const cuts = [beats([2, 4], 1, { loop: eight({ hits }) })]
      const heard = laid({ takes: [source], cuts }, 3)
      const half = frames / 2
      const share = shareOf(heard, BEAT + half, source.channels[0], 2 * BEAT + half)
      expect(share).toBeCloseTo(0.5, 1)
    }
  })

  it('is all the time it goes on for where nothing takes over from it', () => {
    const source = noise(4)
    const [x] = source.channels
    const loop = laid({ takes: [source], cuts: [beats([1, 3], 0), beats([6, 5], 4)] }, 4)
    expect(shareOf(loop, 2 * BEAT + 720, x, 3 * BEAT + 720)).toBeCloseTo(0.5, 1)
    expect(shareOf(loop, 5 * BEAT + 720, x, 5 * BEAT - 721)).toBeCloseTo(0.5, 1)
    const free = laid({ takes: [source], cuts: [seconds([1, 2], 0), seconds([3.5, 2.5], 2)] }, 4)
    expect(shareOf(free, RATE + 3600, x, 2 * RATE + 3600)).toBeCloseTo(0.5, 1)
    expect(shareOf(free, 3 * RATE + 3600, x, 2.5 * RATE - 3601)).toBeCloseTo(0.5, 1)
  })
})

describe('a loop that is cut at another speed', () => {
  it('runs as a tape does, its pitch with it', () => {
    const source = take(4, tone(440, 0.5))
    const loop = eight({ hits: false }, { speed: 0.5 })
    expect(loop.plan).toMatchObject({ beats: 16, semitones: -12 })
    const heard = laid({ takes: [source], cuts: [beats([4, 8], 0, { loop })] }, 3)
    const [x] = source.channels
    for (let i = 1000; i < 4 * BEAT - 1000; i += 2) {
      expect(Math.abs(heard[i] - x[BEAT * 2 + i / 2])).toBeLessThan(0.002)
    }
  })

  it('is beside pieces of it that run at its own', () => {
    const source = take(4, tone(440, 0.5))
    const slow = eight({ hits: false }, { speed: 0.5 })
    const own = eight({ hits: false })
    const cuts = [beats([0, 4], 0, { loop: own }), beats([4, 8], 1, { loop: slow })]
    const [both, one, other] = [cuts, [cuts[0]], [cuts[1]]].map((these) =>
      laid({ takes: [source], cuts: these }, 3),
    )
    isThat(both, 0, (i) => one[i] + other[i], [0, 3 * RATE])
  })

  it('takes no hit from what rings on after its last beat', () => {
    // Eight beats at 110 BPM with a note that sounds all through them, and a stroke that comes after.
    const source = struck(4.9, 0, 2, 4.6)
    const hum = tone(220, 0.2)
    source.channels[0].forEach((x, i, all) => {
      all[i] = x + hum(i / RATE)
    })
    const cuts = [beats([0, 8], 0, { loop: eight({ seconds: 4.9, tempo: 110 }) })]
    const [all, inTime] = [
      [0, 2, 4.6],
      [0, 2],
    ].map((onsetsSec) => laid({ takes: [source], onsetsSec, cuts }, 4))
    isThat(all, 0, (i) => inTime[i], [0, 4 * RATE])
  })

  it('leaves out what rings on after its last beat', () => {
    // Eight beats, and half a second in which the last of them rings on.
    const source = struck(4.5, 0, 2, 3.9, 4.2)
    const loop = eight({ seconds: 4.5, tempo: 120 })
    expect(loop).toMatchObject({ of: 4, seconds: 4, plan: { beats: 8 } })
    const onsetsSec = [0, 2, 3.9, 4.2]
    const heard = laid({ takes: [source], onsetsSec, cuts: [beats([6, 10], 0, { loop })] }, 3)
    // The stroke at 4.2 s is in the tail, and the round that comes next begins with the one at 0.
    const [x] = source.channels
    isThat(heard, 2 * BEAT, (i) => x[i], [0, BEAT])
    expect(peak(heard, 2 * BEAT + 0.2 * RATE, 2 * BEAT + 0.4 * RATE)).toBeLessThan(0.001)
  })
})

describe('the pieces of a recording with no beat', () => {
  it('are its sound from one second to another', () => {
    const source = noise(5)
    const [x] = source.channels
    const cuts = [seconds([1.5, 2.5], 0), seconds([3, 2.4], 1.5)]
    const heard = laid({ takes: [source], cuts }, 3)
    isThat(heard, 0, (i) => x[1.5 * RATE + i], [600, RATE])
    isThat(heard, 1.5 * RATE, (i) => x[3 * RATE - 1 - i], [600, 28_000])
    // What was cut off goes on for a moment while it goes out.
    expect(peak(heard, 1.05 * RATE, 1.1 * RATE)).toBeGreaterThan(0.1)
    expect(peak(heard, 1.15 * RATE, 1.5 * RATE)).toBe(0)
    expect(peak(heard, 2.25 * RATE)).toBe(0)
  })

  it('begin with the first frame of it as it was recorded', () => {
    const source = struck(2, 0, 1)
    const cuts = [seconds([0, 0.5], 0.5)]
    const heard = laid({ takes: [source], onsetsSec: [0, 1], cuts }, 2)
    isThat(heard, RATE / 2, (i) => source.channels[0][i], [0, RATE / 4])
  })

  it('are over where it is', () => {
    const cuts = [seconds([2.5, 3], 0, { frames: RATE }), seconds([3, 2], 1.5)]
    const source = take(3, tone(220, 0.5))
    const heard = laid({ takes: [source], cuts }, 3)
    expect(peak(heard, 0.4 * RATE, 0.5 * RATE)).toBeCloseTo(0.5, 2)
    expect(peak(heard, 0.5 * RATE, 1.5 * RATE)).toBe(0)
    expect(steepest(heard)).toBeLessThan(((2 * Math.PI * 220 * 0.5) / RATE) * 1.7)
    // It is there to the last of it.
    const sound = noise(3)
    const last = laid({ takes: [sound], cuts: [seconds([2.5, 3], 0)] }, 1)
    isThat(last, 0, (i) => sound.channels[0][2.5 * RATE + i], [600, RATE / 2 - 100])
  })

  it('go out before they come to its first frame where they are played backwards', () => {
    const source = take(3, (sec) => 0.5 * Math.cos(2 * Math.PI * 220 * sec))
    const heard = laid({ takes: [source], cuts: [seconds([1, 0], 0)] }, 2)
    expect(peak(heard, 0.9 * RATE, 0.98 * RATE)).toBeCloseTo(0.5, 2)
    expect(steepest(heard)).toBeLessThan(((2 * Math.PI * 220 * 0.5) / RATE) * 1.1)
  })

  it('are higher and shorter where they are moved, and at any rate', () => {
    const source = { ...take(5, () => 0), sampleRate: 44_100 }
    source.channels[0].forEach((_, i, x) => {
      x[i] = 0.5 * Math.sin((2 * Math.PI * 330 * i) / 44_100)
    })
    const cuts = [seconds([1, 3], 0, { frames: RATE, semitones: 12 })]
    const heard = laid({ takes: [source], cuts }, 2)
    let crossed = 0
    for (let i = 4801; i < 43_200; i += 1) if (heard[i - 1] < 0 && heard[i] >= 0) crossed += 1
    expect(crossed / 0.8).toBeCloseTo(660, -1)
  })
})

describe('a loop that is held', () => {
  const held = { at: RATE, frames: 4 * RATE, gain: 1, semitones: 0, loop: eight() }

  it('stops before the stroke it would begin again with', () => {
    const source = struck(4, 0, 2)
    const heard = laid({ takes: [source], onsetsSec: [0, 2], held: [held] }, 7)
    isThat(heard, RATE, (i) => source.channels[0][i], [1, 4 * RATE])
    expect(peak(heard, 5 * RATE)).toBe(0)
  })

  it('begins with the whole of its first stroke, though that was played before the beat', () => {
    const source = struck(4, 2, 3.99)
    const heard = laid({ takes: [source], onsetsSec: [2, 3.995], held: [held] }, 7)
    isThat(heard, 0.99 * RATE, (i) => source.channels[0][3.99 * RATE + i], [0, 400])
    expect(peak(heard, 0, 0.989 * RATE)).toBe(0)
  })
})
