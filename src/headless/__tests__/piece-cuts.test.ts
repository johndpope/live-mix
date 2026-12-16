import { describe, expect, it } from 'vitest'

import { layRecordings } from '../piece/recordings'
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
import { take, tone } from './piece-support'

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

  it('have the two sides of it', () => {
    const sides = [noise(4).channels[0], take(4, tone(330, 0.5)).channels[0]]
    const recordings = { takes: [{ channels: sides, sampleRate: RATE }], hits: [], held: [] }
    for (const loop of [eight(), undefined]) {
      const cuts = [{ ...seconds([1, 2], 0.5), from: loop ? 2 : 1, to: loop ? 4 : 2, loop }]
      const { channels } = layRecordings({ ...recordings, cuts }, 2 * RATE, RATE)
      sides.forEach((x, side) => isThat(channels[side], BEAT, (i) => x[RATE + i], [0, RATE]))
    }
  })

  it('are played backwards where they end before they begin', () => {
    const source = noise(4)
    const heard = laid({ takes: [source], cuts: [beats([4, 2], 1)] }, 3)
    isThat(heard, BEAT, (i) => source.channels[0][4 * BEAT - 1 - i], [0, 2 * BEAT - 500])
    expect(peak(heard, 0, BEAT - 240)).toBe(0)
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
      return beats([from, to], 0, { at, frames: ends - at, loop: held })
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

  it('has only its first stroke late where there is no time before it', () => {
    // A loop whose first stroke is played 20 ms before the beat, and the others on it. It begins
    // with the render or 10 ms after it, and ends while the last of them sounds.
    const early = struck(4, 1, 2, 3.98)
    const [y] = early.channels
    for (const at of [0, 480]) {
      const cuts = [{ ...beats([0, 4.2], 0), at }]
      const heard = laid({ takes: [early], onsetsSec: [1.005, 2.005, 3.985], cuts }, 3)
      isThat(heard, 0, (i) => y[(Math.round(3.98 * RATE) + i) % y.length], [0, 0.19 * RATE])
      for (const sec of [1, 2]) {
        isThat(heard, at + sec * RATE, (i) => y[sec * RATE + i], [0, 0.1 * RATE])
      }
      expect(peak(heard, 0.21 * RATE, at + RATE - 24)).toBe(0)
      expect(peak(heard, at + 2.13 * RATE)).toBe(0)
    }
  })

  it('has none of the stroke of what comes after it there', () => {
    // Its second beat is played 20 ms early too, and belongs to whatever piece begins on it.
    const early = struck(4, 0.48, 3.98)
    const cuts = [beats([0, 1], 0)]
    const heard = laid({ takes: [early], onsetsSec: [0.485, 3.985], cuts }, 1)
    expect(peak(heard, 0, 100)).toBeGreaterThan(0.3)
    expect(peak(heard, 0.2 * RATE)).toBe(0)
  })

  it('goes on as it is where it was under way before the render', () => {
    const heard = laid({ takes: [source], onsetsSec, cuts: [beats([2, 4], -0.05)] }, 1)
    isThat(heard, 0, (i) => x[2 * BEAT + 1200 + i], [0, BEAT - 1000])
  })

  it('ends with it where it is played backwards, whether another one comes after it or not', () => {
    // One that was struck early and then nothing, and one that was struck late and then one that was struck early.
    for (const [[from, to], strikes, next] of [
      [[3, 2], BEAT + 480, [5, 6]],
      [[5, 4], BEAT - 576, [2, 3]],
    ] as const) {
      for (const after of [[], [beats(next, 2)]]) {
        const cuts = [beats([from, to], 1), ...after]
        const heard = laid({ takes: [source], onsetsSec, cuts }, 2)
        isThat(heard, BEAT, (i) => x[from * BEAT - 1 - i], [500, strikes])
        expect(peak(heard, BEAT + strikes - 40, BEAT + strikes)).toBeGreaterThan(0.3)
        expect(peak(heard, BEAT + strikes + 48, BEAT + strikes + 70)).toBe(0)
      }
    }
  })

  it('is eased out over what led up to it after that', () => {
    const source = withHum(struck(4, 0.99))
    const [x] = source.channels
    const heard = laid({ takes: [source], onsetsSec: [0.995], cuts: [beats([3, 2], 1)] }, 2)
    const stroke = 0.99 * RATE
    const last = 2 * BEAT + 480
    isThat(heard, last, (i) => x[stroke - 1 - i], [-480, 0])
    expect(shareOf(heard, last + 24 + 120, x, stroke - 24 - 121)).toBeCloseTo(0.5, 1)
    expect(peak(heard, last + 24 + 240)).toBe(0)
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
    const both = withHum(struck(4, 2))
    for (const [from, to] of [
      [2, 2.02],
      [1.995, 1.975],
    ] as const) {
      const cuts = [seconds([from, to], 0)]
      const heard = laid({ takes: [both], onsetsSec: [2.005], cuts }, 1)
      expect(peak(heard, 0, 0.02 * RATE)).toBeGreaterThan(0.1)
    }
  })

  it('can end before that stroke, and is what it is up to there', () => {
    // A stroke 22 ms on from where the one is cut, and 22 ms back from where the other is: each is over by then.
    for (const [stroke, to, least, most] of [
      [2.022, 2 + 750 / RATE, 0.15, 0.21],
      // It is heard dying away.
      [1.978, 2 - 375 / RATE, 0.3, 0.7],
    ] as const) {
      const source = withHum(struck(4, stroke))
      const cuts = [seconds([2, to], 0.5), seconds([0.5, 1], 0.5 + Math.abs(to - 2))]
      const heard = laid({ takes: [source], onsetsSec: [stroke + 0.005], cuts }, 2)
      expect(peak(heard, BEAT, BEAT + 110), `${stroke}`).toBeGreaterThan(least)
      expect(peak(heard), `${stroke}`).toBeLessThan(most)
    }
  })

  it('has none of a stroke that is right by its start where it is played backwards', () => {
    // From just after a stroke on down, from 3 ms before one and from right before one: it would be the first thing heard.
    for (const [stroke, from] of [
      [0.99, 0.995],
      [2.003, 2],
      [2 + 24 / RATE, 2],
    ]) {
      for (const cut of [beats([2 * from, 2 * from - 1], 1), seconds([from, from - 0.5], 0.5)]) {
        const recordings = { takes: [struck(4, stroke)], onsetsSec: [stroke + 0.005] }
        expect(peak(laid({ ...recordings, cuts: [cut] }, 2)), `${stroke}`).toBe(0)
      }
    }
  })

  it('has none of the stroke that a loop begins with where it is played backwards from its end', () => {
    for (const speed of [0.5, 1, 2, 4]) {
      const loop = eight({}, { speed })
      const ends = loop.plan.beats
      for (const late of [0, 20, 24, 60]) {
        const cuts = [beats([ends, ends - 1], 1, { loop })]
        const takes = [struck(4, late / RATE)]
        const heard = laid({ takes, onsetsSec: [0.005], cuts }, 2)
        expect(peak(heard), `${late} frames after its start, ${speed} times as fast`).toBeLessThan(
          0.001,
        )
      }
    }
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

  it('is eased in where the one before it is of what the recording does not have', () => {
    const source = noise(4)
    const [x] = source.channels
    const at = BEAT + 480
    for (const [from, to] of [
      [4.001, 4.011],
      [4.02, 4.01],
    ] as const) {
      const cuts = [seconds([from, to], 0.5, { frames: 480 }), { ...seconds([1, 2], 0), at }]
      const heard = laid({ takes: [source], cuts }, 2)
      expect(shareOf(heard, at - 288, x, RATE - 288), `${from}`).toBeCloseTo(0.5, 1)
    }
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

  it('begins with a stroke that was heard early in it, as far off as that then is', () => {
    const source = struck(4, 1)
    const loop = eight({}, { speed: 0.5 })
    const cuts = [beats([4, 6], 1, { loop })]
    // Told 10 ms before it is struck, which is 20 ms at half the speed.
    const [early, there] = [0.99, 1].map((onset) =>
      laid({ takes: [source], onsetsSec: [onset], cuts }, 2),
    )
    isThat(early, 0, (i) => there[i], [0, 2 * RATE])
    expect(peak(early, BEAT, BEAT + 48)).toBeGreaterThan(0.2)
  })

  it('begins with the stroke that is near where it is cut as that was played, however far off it is then', () => {
    // Played 15 ms early, which is 60 ms at a quarter of the speed.
    const slow = eight({}, { speed: 0.25 })
    expect(slow.plan.beats).toBe(32)
    const late = laid(
      {
        ...{ takes: [struck(4, 1, 1.985)], onsetsSec: [1, 1.985] },
        cuts: [beats([8, 16], 0, { loop: slow }), beats([16, 17], 9, { loop: slow })],
      },
      6,
    )
    // The piece before it has nothing of it, and it is whole where the other begins.
    expect(peak(late, 0, RATE / 100)).toBeGreaterThan(0.2)
    expect(peak(late, 3.9 * RATE, 4.43 * RATE)).toBeLessThan(0.005)
    expect(peak(late, 4.44 * RATE, 4.442 * RATE)).toBeGreaterThan(0.2)

    // Played 70 ms early, which is another stroke, though at four times the speed it is no more than 17.5.
    const strokes = [0.5, 1.93]
    const source = take(4, (sec) =>
      strokes.reduce((sum, at) => {
        const since = sec - at
        return since < 0 ? sum : sum + 0.8 * Math.exp(-since / 0.04) * Math.cos(3600 * since)
      }, 0),
    )
    const fast = eight({}, { speed: 4 })
    expect(fast.plan.beats).toBe(2)
    const soon = laid(
      {
        ...{ takes: [source], onsetsSec: strokes },
        cuts: [beats([0, 1], 1, { loop: fast }), beats([1, 2], 4, { loop: fast })],
      },
      3,
    )
    expect(peak(soon, 0.9825 * RATE, RATE)).toBeGreaterThan(0.5)
    expect(peak(soon, 1.5 * RATE, 1.994 * RATE)).toBe(0)
  })

  it('ends with that where it is played backwards, however far off it is then', () => {
    const slow = eight({}, { speed: 0.25 })
    const cuts = [beats([12, 8], 0, { loop: slow })]
    const heard = laid({ takes: [struck(4, 0.985)], onsetsSec: [0.99], cuts }, 4)
    expect(peak(heard, 2.058 * RATE, 2.06 * RATE)).toBeGreaterThan(0.2)
    expect(peak(heard, 2.066 * RATE)).toBe(0)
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
    const source = withHum(struck(4.9, 0, 2, 4.6))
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
    expect(peak(heard, 1.15 * RATE, 1.5 * RATE - 576)).toBe(0)
    expect(peak(heard, 2.25 * RATE)).toBe(0)
  })

  it('begin with the first frame of it as it was recorded', () => {
    const source = struck(2, 0, 1)
    const cuts = [seconds([0, 0.5], 0.5)]
    const heard = laid({ takes: [source], onsetsSec: [0, 1], cuts }, 2)
    isThat(heard, RATE / 2, (i) => source.channels[0][i], [0, RATE / 4])
    expect(peak(heard, 0, RATE / 2)).toBe(0)
  })

  it('begin with a stroke that was played early and heard earlier still, at any speed', () => {
    // 24 and 34 ms, which are 96 and 136 at a quarter of the speed.
    const cuts = [seconds([2, 2.5], 1, { semitones: -24, frames: 2 * RATE })]
    const heard = laid({ takes: [struck(4, 1.976)], onsetsSec: [1.966], cuts }, 3)
    expect(peak(heard, 0, 0.895 * RATE)).toBeLessThan(0.001)
    expect(peak(heard, 0.904 * RATE, 0.906 * RATE)).toBeGreaterThan(0.2)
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

describe('pieces that are alike', () => {
  it('are read from their recording once', () => {
    let reads = 0
    /** A channel that counts how often a part of it is taken. */
    class Counted extends Float32Array {
      static get [Symbol.species](): Float32ArrayConstructor {
        return Float32Array
      }
      override subarray(from?: number, to?: number): Float32Array<ArrayBuffer> {
        reads += 1
        return new Float32Array(super.subarray(from, to))
      }
    }
    const channel = new Counted(noise(4).channels[0])
    const readsOf = (count: number): number => {
      reads = 0
      const cuts = Array.from({ length: count }, (_, i) =>
        seconds([2, 2.25], i / 4, { frames: RATE / 4, semitones: 5 }),
      )
      const heard = laid({ takes: [{ channels: [channel], sampleRate: RATE }], cuts }, 5)
      expect(peak(heard, 0, (count * RATE) / 4)).toBeGreaterThan(0.3)
      return reads
    }
    expect(readsOf(16)).toBe(readsOf(2))
  })
})
