import { describe, expect, it } from 'vitest'

import { type RecordedCut } from '../piece/cuts'
import { roundOf, runOf } from '../piece/takes'
import {
  BEAT,
  beats,
  eight,
  isThat,
  laid,
  noise,
  peak,
  RATE,
  seconds,
  shareOf,
  steepest,
  struck,
  withHum,
} from './cuts-support'
import { take } from './piece-support'

describe('where one piece takes over from another', () => {
  /** A recording that stands still: two parts of it that are crossed are what each of them is. */
  const still = take(4, () => 0.25)
  const even = (heard: Float32Array, from: number, to: number): void =>
    isThat(heard, 0, () => 0.25, [Math.round(from), Math.round(to)])
  /** Whether a hum of so many hertz goes on from a frame to another: no wave of it is 3 dB softer than it is. */
  const humsOn = (heard: Float32Array, [from, to]: readonly number[], hz = 220): void => {
    const wave = Math.round(RATE / hz)
    for (let at = from; at < to; at += 24) {
      const level = Math.hypot(...heard.subarray(at, at + wave)) / Math.sqrt(wave)
      expect(level, `${at}`).toBeGreaterThan(0.2 * Math.SQRT1_2 * 0.7)
    }
  }

  it('is as loud as the two, whichever way they go and however short they are', () => {
    const loop = eight({ hits: false })
    const slow = eight({ hits: false }, { speed: 0.5 })
    const run = { loop: undefined }
    for (const [one, other] of [
      [{ loop }, { loop }],
      [{}, {}],
      [run, run],
      // A piece can take over from one that is played at another speed or pitch.
      [{ loop }, { loop: slow }],
      [{ ...run, semitones: 5 }, run],
    ]) {
      const ways = [
        beats([2, 4], 0, one),
        beats([3.5, 1.5], 2, other),
        beats([1, 0], 4, one),
        beats([3, 4], 5, other),
      ]
      even(laid({ takes: [still], cuts: ways }, 4), 600, 6 * BEAT)
      // Where they begin and how long they are is rounded by itself, and an end can be a frame off.
      for (const off of [-1, 1]) {
        const cuts = ways.map((cut) => ({ ...cut, frames: cut.frames + off }))
        even(laid({ takes: [still], cuts }, 4), 600, 6 * BEAT - 1)
      }
    }
    for (const semitones of [0, 5]) {
      const short = Array.from({ length: 1000 }, (_, i) => {
        const from = 1 + (i % 37) / 16
        return { ...seconds([from, from + 0.001], 0, { semitones }), at: i * 48, frames: 48 }
      })
      even(laid({ takes: [still], cuts: short }, 2), 600, 48_000)
    }
  })

  it('is as loud as the two where one or both of them are held', () => {
    const hold = { semitones: 0, gain: 1, loop: eight({ hits: false }) }
    const [first, second] = [0, 2 * BEAT].map((at) => ({ ...hold, at, frames: 2 * BEAT }))
    const cut = (at: number): RecordedCut => beats([5, 7], at, { loop: hold.loop })
    for (const recordings of [
      { held: [first, second] },
      { held: [second], cuts: [cut(0)] },
      { held: [first], cuts: [cut(2)] },
    ]) {
      even(laid({ takes: [still], ...recordings }, 3), 600, 4 * BEAT)
    }
  })

  it('leaves no hole where the one is over early and the stroke of the other comes late', () => {
    // How far before the cut a stroke comes that is not the first piece's, and how far after it the second's own does.
    for (const [early, late] of [
      [0.005, 0.012],
      [0.02, 0.014],
    ]) {
      const source = withHum(struck(4, 1 - early, 2 + late))
      const [x] = source.channels
      const strikes = BEAT + late * RATE
      for (const cuts of [
        [beats([1, 2], 0), beats([4, 5], 1)],
        [seconds([0.5, 1], 0), seconds([2, 2.5], 0.5)],
      ]) {
        const heard = laid({ takes: [source], onsetsSec: [1.005 - early, 2.005 + late], cuts }, 2)
        humsOn(heard, [BEAT - 1200, strikes])
        // Nothing of the stroke after the first, and all of the one the second begins with.
        expect(peak(heard, 0, strikes - 6)).toBeLessThan(0.3)
        isThat(heard, BEAT, (i) => x[4 * BEAT + i], [late * RATE - 16, BEAT - 1200])
      }
    }
  })

  it('is the one that lasts as long where two of them end and two begin at once', () => {
    // A long piece that is played again, and short ones over it: each line is what it is without the other.
    const source = withHum(struck(4, 2.49), 220.25)
    const long = [beats([0, 4], 0), beats([0, 4], 4)]
    const short = [beats([1, 3], 2), beats([5, 7], 4)]
    const laidOut = (cuts: RecordedCut[]): Float32Array =>
      laid({ takes: [source], onsetsSec: [2.495], cuts }, 5)
    const [one, other] = [long, short].map(laidOut)
    for (const both of [long.concat(short), short.concat(long)].map(laidOut)) {
      isThat(both, 0, (i) => one[i] + other[i], [0, 5 * RATE])
    }
  })

  it('has nothing of a stroke that the one would come to next backwards, however late the other is', () => {
    // The first ends 30 ms over a stroke, or 12 ms over it and is shorter than that itself. The
    // second begins with one that was played 20 ms late.
    const source = struck(4, 1.47, 3.02)
    for (const [from, to] of [
      [4, 3],
      [2.984, 2.964],
    ] as const) {
      const cuts = [beats([from, to], 1 - (from - to)), beats([6, 7], 1)]
      const heard = laid({ takes: [source], onsetsSec: [1.475, 3.025], cuts }, 2)
      expect(peak(heard, BEAT - 480, BEAT), `${from}`).toBeGreaterThan(0.2)
      expect(peak(heard, BEAT + 0.006 * RATE, BEAT + 0.019 * RATE), `${from}`).toBe(0)
      expect(peak(heard, BEAT + 0.02 * RATE, BEAT + 0.021 * RATE), `${from}`).toBeGreaterThan(0.3)
    }
  })

  it('goes out as it would alone where the other is of what its recording does not have', () => {
    // It was said to be longer than it is: after its end there is nothing, and backwards nothing up to there.
    const source = noise(4)
    for (const first of [seconds([0.5, 1.5], 0), seconds([3.5, 2.5], 0)]) {
      for (const next of [seconds([4.5, 5.5], 1), seconds([5, 3], 1)]) {
        const cuts = [first, next, seconds([0.5, 1], 1 + next.frames / RATE)]
        const heard = laid({ takes: [source], cuts }, 4)
        const there = `${first.from} ${next.from}`
        expect(peak(heard, 0.9 * RATE, RATE), there).toBeGreaterThan(0.4)
        expect(peak(heard, 1.15 * RATE, 1.98 * RATE), there).toBe(0)
      }
    }
  })

  it('is eased in where the one is over before anything of the other can be heard, or hardly after that', () => {
    // A stroke ends the first 20 ms before its time, right at it, 10 or 100 frames over it or not at
    // all, and the other begins at the recording's last frame. A quarter of a wave more than goes
    // into it evenly, so that the hum is at its loudest there.
    for (const stroke of [0.98, 1 + 24 / RATE, 1 + 34 / RATE, 1 + 124 / RATE, 2]) {
      const source = withHum(struck(4, stroke), 220 + 1 / 16)
      const cuts = [seconds([0.5, 1], 0), seconds([4, 3.5], 0.5)]
      const heard = laid({ takes: [source], onsetsSec: [stroke + 0.005], cuts }, 2)
      expect(peak(heard, 0.3 * RATE, 0.4 * RATE)).toBeCloseTo(0.2, 2)
      expect(peak(heard, (stroke - 0.499) * RATE, 0.5 * RATE)).toBe(0)
      expect(peak(heard, 0.52 * RATE, 0.6 * RATE)).toBeCloseTo(0.2, 2)
      const slope = (2 * Math.PI * 220 * 0.2) / RATE
      expect(steepest(heard), `${stroke}`).toBeLessThan(slope * 1.2)
    }
  })

  it('leaves none where a fast one is followed by a slow one that has nothing to be heard at first', () => {
    // Backwards from 15 ms over a stroke, which at a quarter of the speed is 60 ms: it begins under that.
    const source = withHum(struck(4, 1.985))
    const [fast, slow] = [4, 0.25].map((speed) => eight({}, { speed }))
    const cuts = [beats([1, 2], 0, { loop: fast }), beats([16, 12], 1, { loop: slow })]
    humsOn(laid({ takes: [source], onsetsSec: [1.99], cuts }, 2), [BEAT - 1200, BEAT + 4800], 55)
  })

  it('leaves none where the one is over as early as it can be and the other goes backwards', () => {
    // A stroke 24 ms before where it ends. The hum is at such places in its wave that it goes on as one.
    const source = withHum(struck(4, 0.976), 220.125)
    const cuts = [beats([1, 2], 0), beats([6, 5], 1)]
    humsOn(laid({ takes: [source], onsetsSec: [0.981], cuts }, 2), [BEAT - 2400, BEAT + 1200])
  })

  it('is the next but one where that comes so early that nothing of the one between them is heard', () => {
    // That is 10 ms long, and the last begins with a stroke that was played 20 ms early.
    const source = withHum(struck(4, 1.98))
    const [x] = source.channels
    const cuts = [beats([0, 1], 0), beats([5, 5.02], 1), beats([4, 5], 1.02)]
    const heard = laid({ takes: [source], onsetsSec: [1.985], cuts }, 2)
    isThat(heard, 0, (i) => x[i], [600, BEAT - 744])
    isThat(heard, 1.02 * BEAT, (i) => x[4 * BEAT + i], [-984, BEAT - 500])
  })

  it('has a stroke that nobody heard whole, where it is cut at it', () => {
    const source = withHum(struck(4, 2))
    const cuts = [beats([0, 1], 0), beats([4, 5], 1)]
    const heard = laid({ takes: [source], cuts }, 2)
    isThat(heard, BEAT, (i) => source.channels[0][4 * BEAT + i], [0, BEAT - 400])
  })
})

describe('where the strokes of a recording are said to be', () => {
  it('is where one was heard, and not where it was only listened to for one', () => {
    // It is for 0.1 s before an onset and after it. Gone round, that begins with noise which is louder than its end.
    const source = noise(4)
    const [x] = source.channels
    x.fill(0, 2.05 * RATE)
    struck(4, 2.1).channels[0].forEach((stroke, i) => (x[i] += stroke))
    expect(runOf(source, 0, [2.1], RATE).strokes(0, 4 * RATE)).toEqual([2.1 * RATE - 24])
  })

  it('is where one is struck on a single side of it as well', () => {
    const [silent, strikes] = [new Float32Array(4 * RATE), struck(4, 1).channels[0]]
    for (const channels of [
      [strikes, silent],
      [silent, strikes],
    ]) {
      const source = { channels, sampleRate: RATE }
      for (const { strokes } of [
        runOf(source, 0, [1.004], RATE),
        roundOf(source, eight(), [1.004], RATE),
      ]) {
        expect(strokes(0, 4 * RATE)).toEqual([RATE - 24])
      }
    }
  })

  it('is a hair before each is struck, at any speed', () => {
    const source = struck(4, 1)
    for (const [semitones, at] of [
      [-24, 4 * RATE],
      [0, RATE],
      [24, RATE / 4],
    ]) {
      // Heard a little early, and a little late.
      for (const onset of [0.998, 1.002]) {
        expect(runOf(source, semitones, [onset], RATE).strokes(0, 16 * RATE)).toEqual([at - 24])
      }
    }
  })

  it('is before the round that has it, where that has too little before it at the speed it is played', () => {
    // 60 frames after the start of its loop is 15 at four times the speed, and a hair before that is 24 sooner.
    const { strokes } = roundOf(struck(4, 60 / RATE), eight({}, { speed: 4 }), [0.005], RATE)
    expect(strokes(0, RATE)).toEqual([RATE - 9])
  })

  it('is where they sound after a hundred rounds of a loop that is no whole number of frames long', () => {
    const loop = { ...eight(), seconds: 4 + 0.3 / RATE }
    // 102 of them are 30.6 frames longer than so many of 4 s, and the next begins on the frame nearest to that.
    const round = 102 * 4 * RATE + 31
    const { strokes, sounding } = roundOf(struck(4, 1), loop, [1], RATE)
    const told = round + RATE - 24
    expect(strokes(round, round + 2 * RATE)).toEqual([told])
    expect(sounding()(told, 48)[0].findIndex((x) => x !== 0)).toBe(24)
  })

  it('may be as far from a cut as in the recording itself, whatever its rate is', () => {
    for (const sampleRate of [RATE, 2 * RATE]) {
      const source = { channels: [new Float32Array(4 * sampleRate)], sampleRate }
      expect(runOf(source, -12, [], RATE).slower).toBeCloseTo(2, 3)
      expect(roundOf(source, eight({}, { speed: 0.5 }), [], RATE).slower).toBeCloseTo(2, 3)
    }
  })
})

describe('how long a piece takes to come and to go', () => {
  it('is longer where it is held than beside strokes, and lies before its time where it can', () => {
    const source = noise(4)
    for (const [hits, frames] of [
      [true, 0.005 * RATE],
      [false, 0.012 * RATE],
    ] as const) {
      const loop = eight({ hits })
      const half = frames / 2
      const heard = laid({ takes: [source], cuts: [beats([2, 4], 1, { loop })] }, 3)
      const before = shareOf(heard, BEAT - half, source.channels[0], 2 * BEAT - half)
      expect(before).toBeCloseTo(0.5, 1)
      // There is no such time where the render begins.
      const first = laid({ takes: [source], cuts: [beats([2, 4], 0, { loop })] }, 3)
      expect(shareOf(first, half, source.channels[0], 2 * BEAT + half)).toBeCloseTo(0.5, 1)
    }
  })

  it('is as short where one with strokes takes over from one that is held', () => {
    const source = noise(4)
    const [x] = source.channels
    x.fill(0, 0, 2 * BEAT)
    const cuts = [beats([0, 1], 0, { loop: eight({ hits: false }) }), beats([4, 6], 1)]
    const heard = laid({ takes: [source], cuts }, 3)
    expect(shareOf(heard, BEAT - 120, x, 4 * BEAT - 120)).toBeCloseTo(0.5, 1)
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

  it('is no longer than the piece is, or of a short one more would be heard after its end than in it', () => {
    // It stands still, so that where two of them are heard at once it is louder than it can be.
    const still = take(4, () => 0.25)
    for (const loop of [eight(), eight({ hits: false }), undefined]) {
      for (const frames of [48, 480, 2400]) {
        const at = (i: number): number => RATE / 2 + 2 * i * frames
        const piece = { ...seconds([2, 2 + frames / RATE], 0, { loop }), frames }
        const cuts = Array.from({ length: 20 }, (_, i) => ({ ...piece, at: at(i) }))
        const heard = laid({ takes: [still], cuts }, 3)
        expect(peak(heard), `${frames}`).toBeLessThan(0.251)
        expect(peak(heard, at(20)), `${frames}`).toBe(0)
      }
    }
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

  it('begins with the whole of that in each round of a piece it does not go into evenly', () => {
    // Three beats in a piece of eight. One stroke comes 10 ms after it has begun again, and the first is 10 ms early.
    const source = struck(1.5, 0.5, 1.01, 1.49)
    const loop = eight({ beats: 3, seconds: 1.5 })
    const round = { at: 0, frames: 8 * RATE, gain: 1, semitones: 0, loop, round: true }
    const lap = { start: 2 * RATE, frames: 4 * RATE }
    const heard = laid({ takes: [source], onsetsSec: [0.505, 1.015, 1.495], held: [round], lap }, 8)
    const [x] = source.channels
    for (const starts of [2 * RATE, 6 * RATE]) {
      isThat(heard, starts - 480, (i) => x[(1.49 * RATE + i) % x.length], [0, 0.5 * RATE])
    }
    isThat(heard, 2 * RATE, (i) => heard[6 * RATE + i], [-RATE, 2 * RATE])
  })

  it('has its strokes as they were played all the way round a piece at another tempo', () => {
    // Eight beats at 100 BPM, which are as long as the piece at 120.
    const source = struck(4.8, 0.6, 3)
    const [x] = source.channels
    const loop = eight({ seconds: 4.8, tempo: 100 })
    const lap = { start: 2 * RATE, frames: 4 * RATE }
    const round = { ...held, at: 0, frames: 8 * RATE, loop, round: true }
    const heard = laid({ takes: [source], onsetsSec: [0.605, 3.005], held: [round], lap }, 8)
    for (const [beat, sec] of [
      [1, 0.6],
      [5, 3],
    ]) {
      isThat(heard, lap.start + beat * BEAT, (i) => x[sec * RATE + i], [0, 0.05 * RATE])
    }
  })

  it('is itself all the way round a piece that it goes into evenly, whatever else is played', () => {
    // Where the rounds meet another piece ends and one begins, with a stroke that was played early.
    // The hum is at another place in its wave in each of them.
    const source = withHum(struck(4, 2.49), 220.25)
    const lap = { start: 2 * RATE, frames: 4 * RATE }
    const round = { ...held, at: 0, frames: 8 * RATE, round: true }
    const cuts = [beats([2, 4], 2), beats([5, 7], 4)]
    const [both, one, other] = [{ held: [round], cuts }, { held: [round] }, { cuts }].map((each) =>
      laid({ takes: [source], onsetsSec: [2.495], lap, ...each }, 8),
    )
    isThat(both, 0, (i) => one[i] + other[i], [0, 8 * RATE])
  })
})
