import { describe, expect, it } from 'vitest'
import { BLOCK_FRAMES, HeadlessParam, frameAtOrAfter, type ParamOptions } from '../context/param'

const RATE = 48000

/** A parameter beside a clock a test moves, read block by block. */
function setUp(options: ParamOptions = { value: 1 }, sampleRate = RATE) {
  const clock = { sampleRate, currentFrame: 0 }
  const param = new HeadlessParam(clock, options)
  const read = (frames: number): number[] => {
    const out: number[] = []
    while (out.length < frames) {
      param.update()
      for (let i = 0; i < BLOCK_FRAMES; i += 1) {
        out.push(param.constant ? param.first : param.values[i])
      }
      clock.currentFrame += BLOCK_FRAMES
    }
    return out.slice(0, frames)
  }
  return { clock, param, read }
}

/** Every frame within `tolerance` of what the standard's formula gives at its time. */
function expectCurve(
  read: readonly number[],
  formula: (time: number) => number,
  { from = 0, tolerance = 1e-6, sampleRate = RATE } = {},
): void {
  let worst = 0
  let at = -1
  read.forEach((value, i) => {
    const away = Math.abs(value - formula((from + i) / sampleRate))
    if (away > worst) {
      worst = away
      at = from + i
    }
  })
  expect(worst, `at frame ${at}`).toBeLessThanOrEqual(tolerance)
}

describe('the timeline of a parameter', () => {
  it('holds its default until the first event', () => {
    const { param, read } = setUp({ value: 0.25 })
    param.setValueAtTime(0.75, 300 / RATE)
    const values = read(512)
    expect(values.slice(0, 300).every((value) => value === 0.25)).toBe(true)
    expect(values.slice(300).every((value) => value === 0.75)).toBe(true)
  })

  it('takes a value set between two frames at the second of them', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueAtTime(1, 100.25 / RATE)
    const values = read(128)
    expect(values[100]).toBe(0)
    expect(values[101]).toBe(1)
  })

  it('takes a value set at the time of a frame at that frame, at any frame', () => {
    for (const rate of [44100, 48000, 96000]) {
      for (let frame = 1; frame < 200000; frame += 37) {
        expect(frameAtOrAfter(frame / rate, rate)).toBe(frame)
      }
    }
  })

  it('ramps in a line from the event before to the end of the ramp, and stays there', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueAtTime(0, 0.01)
    param.linearRampToValueAtTime(1, 0.11)
    expectCurve(read(RATE * 0.2), (t) => (t < 0.01 ? 0 : t < 0.11 ? (t - 0.01) / 0.1 : 1))
  })

  it('starts a ramp with nothing before it from the value of now', () => {
    const { param, read } = setUp({ value: 0.5 })
    param.linearRampToValueAtTime(1, 0.1)
    expectCurve(read(RATE * 0.15), (t) => Math.min(1, 0.5 + 0.5 * (t / 0.1)))
  })

  it('ramps by an equal ratio when it is exponential', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueAtTime(20, 0)
    param.exponentialRampToValueAtTime(20000, 0.5)
    expectCurve(read(RATE * 0.6), (t) => (t < 0.5 ? 20 * Math.pow(1000, t / 0.5) : 20000), {
      tolerance: 0.01,
    })
  })

  it('holds where an exponential ramp cannot go, and then jumps', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueAtTime(-1, 0)
    param.exponentialRampToValueAtTime(1, 256 / RATE)
    const values = read(384)
    expect(values[0]).toBe(-1)
    expect(values[255]).toBe(-1)
    expect(values[256]).toBe(1)
  })

  it('goes to a target by its time constant, from where it was', () => {
    const { param, read } = setUp({ value: 1 })
    param.setTargetAtTime(0.2, 0.02, 0.05)
    expectCurve(read(RATE * 0.4), (t) => (t < 0.02 ? 1 : 0.2 + 0.8 * Math.exp(-(t - 0.02) / 0.05)))
  })

  it('starts a target from where the one before it had got to', () => {
    const { param, read } = setUp({ value: 1 })
    param.setTargetAtTime(0, 0, 0.1)
    param.setTargetAtTime(1, 0.05, 0.02)
    const reached = Math.exp(-0.5)
    expectCurve(read(RATE * 0.2), (t) =>
      t < 0.05 ? Math.exp(-t / 0.1) : 1 + (reached - 1) * Math.exp(-(t - 0.05) / 0.02),
    )
  })

  it('reads a target written after thousands of others, though none was read before', () => {
    const { clock, param, read } = setUp({ value: 1 })
    const [targets, step, constant] = [20000, 4 / RATE, 0.001]
    let reached = 1
    for (let i = 0; i < targets; i += 1) {
      param.setTargetAtTime(i % 2, i * step, constant)
      if (i < targets - 1) reached = (i % 2) + (reached - (i % 2)) * Math.exp(-step / constant)
    }
    clock.currentFrame = targets * 4
    const since = clock.currentFrame / RATE - (targets - 1) * step
    expect(read(1)[0]).toBeCloseTo(1 + (reached - 1) * Math.exp(-since / constant), 5)
  })

  it('goes to a target at once when its time constant is 0', () => {
    const { param, read } = setUp({ value: 1 })
    param.setTargetAtTime(0.5, 64 / RATE, 0)
    const values = read(128)
    expect(values[63]).toBe(1)
    expect(values[64]).toBe(0.5)
  })

  it('lets a ramp take the place of a target that has not begun', () => {
    const { param, read } = setUp({ value: 1 })
    param.setTargetAtTime(0, 0.05, 0.01)
    param.linearRampToValueAtTime(3, 0.15)
    expectCurve(read(RATE * 0.2), (t) => (t < 0.05 ? 1 : t < 0.15 ? 1 + 20 * (t - 0.05) : 3))
  })

  it('starts a ramp written while a target is under way from where it has got to', () => {
    const { param, read } = setUp({ value: 1 })
    param.setTargetAtTime(0, 0, 0.02)
    read(1280)
    const now = 1280 / RATE
    const reached = Math.exp(-now / 0.02)
    param.linearRampToValueAtTime(1, now + 0.05)
    expectCurve(
      read(4800),
      (t) => (t < now + 0.05 ? reached + ((1 - reached) * (t - now)) / 0.05 : 1),
      { from: 1280 },
    )
  })

  it('follows a curve by lines between its values, and keeps the last', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueCurveAtTime([0, 1, 0.5], 0.01, 0.1)
    expectCurve(read(RATE * 0.2), (t) => {
      if (t < 0.01) return 0
      if (t < 0.06) return (t - 0.01) / 0.05
      if (t < 0.11) return 1 - 0.5 * ((t - 0.06) / 0.05)
      return 0.5
    })
  })

  it('reads a curve that comes back to where it was within one block', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueCurveAtTime([0, 1, 0], 0, 127 / RATE)
    expect(Math.max(...read(128))).toBeGreaterThan(0.99)
  })

  it('ramps from the end of a curve', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueCurveAtTime([0, 1], 0, 0.05)
    param.linearRampToValueAtTime(0, 0.1)
    expectCurve(read(RATE * 0.12), (t) =>
      t < 0.05 ? t / 0.05 : t < 0.1 ? 1 - (t - 0.05) / 0.05 : 0,
    )
  })

  it('keeps events at one time in the order they came, with the last of a kind', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueAtTime(0.2, 64 / RATE)
    param.setValueAtTime(0.4, 64 / RATE)
    param.linearRampToValueAtTime(1, 64 / RATE)
    param.setValueAtTime(0.1, 0)
    const values = read(128)
    expect(values[63]).toBeCloseTo(0.1, 6)
    expect(values[64]).toBe(1)
  })

  it('goes to the end of the first of two ramps that end at one time, then jumps to the other', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueAtTime(0, 0)
    param.linearRampToValueAtTime(0.5, 0.01)
    param.linearRampToValueAtTime(1, 0.01)
    param.linearRampToValueAtTime(0, 0.02)
    expectCurve(read(RATE * 0.03), (t) => (t < 0.01 ? 50 * t : t < 0.02 ? 1 - 100 * (t - 0.01) : 0))
  })

  it('moves several events inside one block', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueAtTime(1, 10 / RATE)
    param.setValueAtTime(2, 20 / RATE)
    param.linearRampToValueAtTime(4, 40 / RATE)
    param.setValueAtTime(0, 100 / RATE)
    const values = read(128)
    expect([9, 10, 19, 20, 30, 40, 99, 100].map((frame) => values[frame])).toEqual([
      0, 1, 1, 2, 3, 4, 4, 0,
    ])
  })
})

describe('taking events away', () => {
  it('takes away every event from a time on, and a curve under way there', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueAtTime(0.3, 0)
    param.setValueCurveAtTime([0, 1], 0.01, 0.1)
    param.cancelScheduledValues(0.05)
    expect(new Set(read(RATE * 0.2))).toEqual(new Set([Math.fround(0.3)]))
  })

  it('keeps what is in the past when it is told to take away everything', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueAtTime(0.5, 0)
    param.setValueAtTime(0.9, 1)
    read(256)
    param.cancelScheduledValues(0)
    expect(read(256).every((value) => value === 0.5)).toBe(true)
  })

  it('holds a target at the value it has reached', () => {
    const { param, read } = setUp({ value: 1 })
    param.setTargetAtTime(0, 0, 0.05)
    param.cancelAndHoldAtTime(0.03)
    expectCurve(read(RATE * 0.1), (t) => Math.exp(-Math.min(t, 0.03) / 0.05))
  })

  it('cuts a ramp off at the value it has reached, on the line it was on', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueAtTime(0, 0)
    param.linearRampToValueAtTime(1, 0.1)
    param.cancelAndHoldAtTime(0.04)
    expectCurve(read(RATE * 0.12), (t) => Math.min(t, 0.04) / 0.1)
  })

  it('cuts a curve off without changing the part before the cut', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueCurveAtTime([0, 1, 0], 0, 0.1)
    param.cancelAndHoldAtTime(0.075)
    param.setValueAtTime(0.9, 0.09)
    expectCurve(read(RATE * 0.12), (t) => {
      const shape = (at: number) => (at < 0.05 ? at / 0.05 : 2 - at / 0.05)
      return t < 0.09 ? shape(Math.min(t, 0.075)) : 0.9
    })
  })

  it('cuts a curve off in the same way where a ramp comes after it', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueCurveAtTime([0, 1, 0], 0, 0.1)
    param.linearRampToValueAtTime(1, 0.2)
    param.cancelAndHoldAtTime(0.075)
    param.setValueAtTime(0.9, 0.09)
    expectCurve(read(RATE * 0.12), (t) => {
      const held = t < 0.05 ? t / 0.05 : 2 - Math.min(t, 0.075) / 0.05
      return t < 0.09 ? held : 0.9
    })
  })

  it('holds where nothing moves', () => {
    const { param, read } = setUp({ value: 0.7 })
    param.setValueAtTime(0.4, 0.5)
    param.cancelAndHoldAtTime(0.1)
    expect(new Set(read(RATE))).toEqual(new Set([Math.fround(0.7)]))
  })

  it('ramps on from where it was held, as a control that is turned twice does', () => {
    const { clock, param, read } = setUp({ value: 0 })
    const turn = (value: number) => {
      const now = clock.currentFrame / RATE
      param.cancelAndHoldAtTime(now)
      param.linearRampToValueAtTime(value, now + 0.005)
    }
    turn(1)
    read(128)
    turn(0)
    const reached = 128 / RATE / 0.005
    expectCurve(read(384), (t) => Math.max(0, reached * (1 - (t - 128 / RATE) / 0.005)), {
      from: 128,
    })
  })
})

describe('what a parameter refuses', () => {
  const name = (run: () => unknown): string => {
    try {
      run()
    } catch (error) {
      return (error as Error).name
    }
    return 'nothing'
  }

  it('raises the errors of the standard', () => {
    const { param } = setUp()
    expect(name(() => param.setValueAtTime(1, -1))).toBe('RangeError')
    expect(name(() => param.setValueAtTime(Number.NaN, 0))).toBe('TypeError')
    expect(name(() => param.setValueAtTime(1, Infinity))).toBe('TypeError')
    expect(name(() => param.exponentialRampToValueAtTime(0, 1))).toBe('RangeError')
    expect(name(() => param.setTargetAtTime(1, 0, -1))).toBe('RangeError')
    expect(name(() => param.setValueCurveAtTime([1], 0, 1))).toBe('InvalidStateError')
    expect(name(() => param.setValueCurveAtTime([0, 1], 0, 0))).toBe('RangeError')
    expect(name(() => (param.value = Infinity))).toBe('TypeError')
  })

  it('takes no curve over an event, and no event over a curve', () => {
    const { param } = setUp()
    param.setValueAtTime(1, 0.5)
    expect(name(() => param.setValueCurveAtTime([0, 1], 0.4, 0.2))).toBe('NotSupportedError')
    param.setValueCurveAtTime([0, 1], 0.5, 0.5)
    expect(name(() => param.setValueAtTime(1, 0.7))).toBe('NotSupportedError')
    expect(name(() => param.linearRampToValueAtTime(1, 0.5))).toBe('NotSupportedError')
    expect(name(() => param.setValueCurveAtTime([0, 1], 0.9, 1))).toBe('NotSupportedError')
    expect(name(() => param.setValueCurveAtTime([1, 0], 1, 1))).toBe('nothing')
  })
})

describe('reading a parameter', () => {
  it('answers with the value set by hand at once, held to its range', () => {
    const { param } = setUp({ value: 0, min: -1, max: 1 })
    param.value = 0.5
    expect(param.value).toBe(0.5)
    param.value = 7
    expect(param.value).toBe(1)
  })

  it('answers with the value of the block rendered last', () => {
    const { param, read } = setUp({ value: 0 })
    param.setValueAtTime(0, 0)
    param.linearRampToValueAtTime(1, 1)
    expect(param.value).toBe(0)
    read(187 * BLOCK_FRAMES)
    expect(param.value).toBeCloseTo((186 * BLOCK_FRAMES) / RATE, 6)
    param.value = 0.25
    expect(param.value).toBe(0.25)
  })

  it('reads one value a block when its rate is k', () => {
    const { param, read } = setUp({ value: 0, rate: 'k-rate' })
    param.setValueAtTime(0, 0)
    param.linearRampToValueAtTime(1, 1)
    const values = read(384)
    expect(values[127]).toBe(0)
    expect(values[128]).toBeCloseTo(128 / RATE, 7)
    expect(values[255]).toBe(values[128])
    expect(values[256]).toBeCloseTo(256 / RATE, 7)
  })

  it('adds what is connected to it, in its range, and reads a sum that is no number as the default', () => {
    const { param, read } = setUp({ value: 0.5, min: 0, max: 1 })
    let block = 0
    param.connectInput({
      addMono: (sum) => {
        block += 1
        if (block === 1) return false
        for (let i = 0; i < sum.length; i += 1) sum[i] += block === 2 ? i / 100 - 0.2 : NaN
        return true
      },
    })
    const values = read(384)
    expect(values[0]).toBe(0.5)
    expect(values[128]).toBeCloseTo(0.3, 6)
    expect(values[128 + 30]).toBeCloseTo(0.6, 6)
    expect(values[255]).toBe(1)
    expect(values[300]).toBe(0.5)
  })

  it('gives the same values for events written in any order', () => {
    const events: ((param: HeadlessParam) => void)[] = [
      (param) => param.setValueAtTime(0.1, 0),
      (param) => param.setTargetAtTime(0.9, 0.01, 0.004),
      (param) => param.setValueAtTime(0.5, 0.03),
      (param) => param.setTargetAtTime(0, 0.04, 0.01),
    ]
    const inOrder = setUp({ value: 0 })
    for (const write of events) write(inOrder.param)
    const backwards = setUp({ value: 0 })
    for (const write of [...events].reverse()) write(backwards.param)
    expect(backwards.read(4800)).toEqual(inOrder.read(4800))
  })
})
