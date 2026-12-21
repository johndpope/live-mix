// ITU-R BS.1770-4 loudness and true-peak measurement as pure DSP, with no Web
// Audio dependency: the meter worklet (dsp/worklets/meter.processor.ts) wraps
// `LoudnessAnalyzer`, the tests drive it with synthetic signals, and a host can
// run it over decoded buffers offline. Everything is preallocated; `process()`
// never allocates, so it is safe on the audio thread.
//
// Stereo only (channel weights 1, 1). Momentary = 400 ms, short-term = 3 s,
// integrated = gated (−70 LUFS absolute, −10 LU relative) over 400 ms blocks
// stepping 100 ms, per the spec; true peak is the Annex 2 four-phase FIR.

/*! The weighting filter, worked out for any rate, follows ebur128_init_filter of libebur128:
 *
 * Copyright (c) 2011 Jan Kokemüller
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software
 * and associated documentation files (the "Software"), to deal in the Software without
 * restriction, including without limitation the rights to use, copy, modify, merge, publish,
 * distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
 * Software is furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all copies or
 * substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING
 * BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
 * DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */

/** Absolute gate: 400 ms blocks below this are ignored for integrated loudness. */
export const ABSOLUTE_GATE_LUFS = -70
/** Relative gate: blocks more than this below the ungated mean are ignored. */
export const RELATIVE_GATE_LU = -10
export const MOMENTARY_WINDOW_SECONDS = 0.4
export const SHORT_TERM_WINDOW_SECONDS = 3
/** Gating block step (75 % overlap of the 400 ms blocks). */
export const GATING_HOP_SECONDS = 0.1
/** Makes a 0 dBFS 997 Hz sine in one channel read −3.01 LUFS. */
export const LOUDNESS_OFFSET_LU = -0.691

/** Histogram resolution for the gated integration (fixed memory for any session length). */
const HISTOGRAM_LU_PER_BIN = 0.01
const HISTOGRAM_TOP_LUFS = 10
const HISTOGRAM_BINS = Math.round((HISTOGRAM_TOP_LUFS - ABSOLUTE_GATE_LUFS) / HISTOGRAM_LU_PER_BIN)

export interface BiquadCoefficients {
  b0: number
  b1: number
  b2: number
  a1: number
  a2: number
}

export interface KWeighting {
  /** Stage 1: the +4 dB high shelf modelling the head. */
  shelf: BiquadCoefficients
  /** Stage 2: the RLB high-pass (~38 Hz). */
  highpass: BiquadCoefficients
}

// Analog prototypes behind the coefficients the spec tabulates at 48 kHz; the
// bilinear transform below reproduces those tables to ~1e-14 and gives the
// filter for any other rate. The derivation and the numbers are libebur128's,
// whose notice stands at the head of this file.
const SHELF_F0 = 1681.974450955533
const SHELF_GAIN_DB = 3.999843853973347
const SHELF_Q = 0.7071752369554196
const HIGHPASS_F0 = 38.13547087602444
const HIGHPASS_Q = 0.5003270373238773

export function kWeightingCoefficients(sampleRate: number): KWeighting {
  const k = Math.tan((Math.PI * SHELF_F0) / sampleRate)
  const vh = 10 ** (SHELF_GAIN_DB / 20)
  const vb = vh ** 0.4996667741545416
  const a0 = 1 + k / SHELF_Q + k * k
  const shelf: BiquadCoefficients = {
    b0: (vh + (vb * k) / SHELF_Q + k * k) / a0,
    b1: (2 * (k * k - vh)) / a0,
    b2: (vh - (vb * k) / SHELF_Q + k * k) / a0,
    a1: (2 * (k * k - 1)) / a0,
    a2: (1 - k / SHELF_Q + k * k) / a0,
  }

  const k2 = Math.tan((Math.PI * HIGHPASS_F0) / sampleRate)
  const a02 = 1 + k2 / HIGHPASS_Q + k2 * k2
  const highpass: BiquadCoefficients = {
    b0: 1,
    b1: -2,
    b2: 1,
    a1: (2 * (k2 * k2 - 1)) / a02,
    a2: (1 - k2 / HIGHPASS_Q + k2 * k2) / a02,
  }
  return { shelf, highpass }
}

/** Direct form II transposed biquad. */
export class Biquad {
  private readonly c: BiquadCoefficients
  private s1 = 0
  private s2 = 0

  constructor(coefficients: BiquadCoefficients) {
    this.c = coefficients
  }

  process(x: number): number {
    const c = this.c
    const y = c.b0 * x + this.s1
    this.s1 = c.b1 * x - c.a1 * y + this.s2
    this.s2 = c.b2 * x - c.a2 * y
    return y
  }

  reset(): void {
    this.s1 = 0
    this.s2 = 0
  }
}

/** BS.1770-4 Annex 2: 4× oversampling FIR as four 12-tap phases (48 kHz design). */
export const TRUE_PEAK_FIR_PHASES: readonly (readonly number[])[] = [
  [
    0.001708984375, 0.010986328125, -0.0196533203125, 0.033203125, -0.0594482421875,
    0.1373291015625, 0.97216796875, -0.102294921875, 0.047607421875, -0.026611328125,
    0.014892578125, -0.00830078125,
  ],
  [
    -0.0291748046875, 0.029296875, -0.0517578125, 0.089111328125, -0.16650390625, 0.465087890625,
    0.77978515625, -0.2003173828125, 0.1015625, -0.0582275390625, 0.0330810546875, -0.0189208984375,
  ],
  [
    -0.0189208984375, 0.0330810546875, -0.0582275390625, 0.1015625, -0.2003173828125, 0.77978515625,
    0.465087890625, -0.16650390625, 0.089111328125, -0.0517578125, 0.029296875, -0.0291748046875,
  ],
  [
    -0.00830078125, 0.014892578125, -0.026611328125, 0.047607421875, -0.102294921875, 0.97216796875,
    0.1373291015625, -0.0594482421875, 0.033203125, -0.0196533203125, 0.010986328125,
    0.001708984375,
  ],
]
export const TRUE_PEAK_FIR_TAPS = 12
/** How many samples `TruePeakDetector.pushBlock` judges at a time. */
const PEAK_RUN = 32

// Scalar taps for the four BS.1770-4 Annex 2 phases (phase 3 mirrors phase 0; phase 2 mirrors phase 1).
const P0_0 = TRUE_PEAK_FIR_PHASES[0][0]
const P0_1 = TRUE_PEAK_FIR_PHASES[0][1]
const P0_2 = TRUE_PEAK_FIR_PHASES[0][2]
const P0_3 = TRUE_PEAK_FIR_PHASES[0][3]
const P0_4 = TRUE_PEAK_FIR_PHASES[0][4]
const P0_5 = TRUE_PEAK_FIR_PHASES[0][5]
const P0_6 = TRUE_PEAK_FIR_PHASES[0][6]
const P0_7 = TRUE_PEAK_FIR_PHASES[0][7]
const P0_8 = TRUE_PEAK_FIR_PHASES[0][8]
const P0_9 = TRUE_PEAK_FIR_PHASES[0][9]
const P0_10 = TRUE_PEAK_FIR_PHASES[0][10]
const P0_11 = TRUE_PEAK_FIR_PHASES[0][11]

const P1_0 = TRUE_PEAK_FIR_PHASES[1][0]
const P1_1 = TRUE_PEAK_FIR_PHASES[1][1]
const P1_2 = TRUE_PEAK_FIR_PHASES[1][2]
const P1_3 = TRUE_PEAK_FIR_PHASES[1][3]
const P1_4 = TRUE_PEAK_FIR_PHASES[1][4]
const P1_5 = TRUE_PEAK_FIR_PHASES[1][5]
const P1_6 = TRUE_PEAK_FIR_PHASES[1][6]
const P1_7 = TRUE_PEAK_FIR_PHASES[1][7]
const P1_8 = TRUE_PEAK_FIR_PHASES[1][8]
const P1_9 = TRUE_PEAK_FIR_PHASES[1][9]
const P1_10 = TRUE_PEAK_FIR_PHASES[1][10]
const P1_11 = TRUE_PEAK_FIR_PHASES[1][11]

// Exact triangle-inequality bounds (padded by 1 + 1e-9 so floating-point rounding never skips a true peak).
const BOUND_PAD = 1 + 1e-9
const L1_OUTER = TRUE_PEAK_FIR_PHASES[0].reduce((sum, tap) => sum + Math.abs(tap), 0)
const L1_MID = TRUE_PEAK_FIR_PHASES[1].reduce((sum, tap) => sum + Math.abs(tap), 0)
const GAIN_OUTER = L1_OUTER * BOUND_PAD
const GAIN_MID = L1_MID * BOUND_PAD
const P0_REST1 = (L1_OUTER - Math.abs(P0_6)) * BOUND_PAD
const P0_REST3 = (L1_OUTER - Math.abs(P0_5) - Math.abs(P0_6) - Math.abs(P0_7)) * BOUND_PAD
const P1_REST2 = (L1_MID - Math.abs(P1_5) - Math.abs(P1_6)) * BOUND_PAD
const P1_REST4 =
  (L1_MID - Math.abs(P1_4) - Math.abs(P1_5) - Math.abs(P1_6) - Math.abs(P1_7)) * BOUND_PAD
const INV_P0_6 = 1 / (Math.abs(P0_6) * BOUND_PAD)
const INV_P1_CENTER2 = 1 / ((Math.abs(P1_5) + Math.abs(P1_6)) * BOUND_PAD)

/** Evaluates all four FIR phases over `count` samples in `buf` starting at `base`, skipping any phase provably <= `peak`. */
function evalTruePeak4(
  buf: Float64Array,
  base: number,
  count: number,
  runMax: number,
  peak: number,
): number {
  const rest12_2 = P1_REST2 * runMax
  const rest12_4 = P1_REST4 * runMax
  const rest03_1 = P0_REST1 * runMax
  const rest03_3 = P0_REST3 * runMax
  let doOuter = runMax * GAIN_OUTER > peak
  let threshAll = (peak - rest12_2) * INV_P1_CENTER2
  let thresh12_4 = peak - rest12_4
  let thresh03_1 = (peak - rest03_1) * INV_P0_6
  let thresh03_3 = peak - rest03_3

  for (let i = 0; i < count; i += 1) {
    const n = base + i
    const x5 = buf[n - 5]
    const x6 = buf[n - 6]
    const ax5 = x5 < 0 ? -x5 : x5
    const ax6 = x6 < 0 ? -x6 : x6
    if (ax5 <= threshAll && ax6 <= threshAll) continue

    const x4 = buf[n - 4]
    const x7 = buf[n - 7]
    let updated = false

    // Phase 1 (mid)
    const c1_4 = P1_4 * x4 + P1_5 * x5 + P1_6 * x6 + P1_7 * x7
    if ((c1_4 < 0 ? -c1_4 : c1_4) > thresh12_4) {
      const y1 =
        P1_0 * buf[n] +
        P1_1 * buf[n - 1] +
        P1_2 * buf[n - 2] +
        P1_3 * buf[n - 3] +
        P1_4 * x4 +
        P1_5 * x5 +
        P1_6 * x6 +
        P1_7 * x7 +
        P1_8 * buf[n - 8] +
        P1_9 * buf[n - 9] +
        P1_10 * buf[n - 10] +
        P1_11 * buf[n - 11]
      const m1 = y1 < 0 ? -y1 : y1
      if (m1 > peak) {
        peak = m1
        updated = true
      }
    }

    // Phase 2 (mid, mirror of phase 1)
    const c2_4 = P1_7 * x4 + P1_6 * x5 + P1_5 * x6 + P1_4 * x7
    if ((c2_4 < 0 ? -c2_4 : c2_4) > thresh12_4) {
      const y2 =
        P1_11 * buf[n] +
        P1_10 * buf[n - 1] +
        P1_9 * buf[n - 2] +
        P1_8 * buf[n - 3] +
        P1_7 * x4 +
        P1_6 * x5 +
        P1_5 * x6 +
        P1_4 * x7 +
        P1_3 * buf[n - 8] +
        P1_2 * buf[n - 9] +
        P1_1 * buf[n - 10] +
        P1_0 * buf[n - 11]
      const m2 = y2 < 0 ? -y2 : y2
      if (m2 > peak) {
        peak = m2
        updated = true
      }
    }

    // Phases 0 and 3 (outer, mirrors of each other)
    if (doOuter) {
      if (ax6 > thresh03_1) {
        const c0_3 = P0_5 * x5 + P0_6 * x6 + P0_7 * x7
        if ((c0_3 < 0 ? -c0_3 : c0_3) > thresh03_3) {
          const y0 =
            P0_0 * buf[n] +
            P0_1 * buf[n - 1] +
            P0_2 * buf[n - 2] +
            P0_3 * buf[n - 3] +
            P0_4 * x4 +
            P0_5 * x5 +
            P0_6 * x6 +
            P0_7 * x7 +
            P0_8 * buf[n - 8] +
            P0_9 * buf[n - 9] +
            P0_10 * buf[n - 10] +
            P0_11 * buf[n - 11]
          const m0 = y0 < 0 ? -y0 : y0
          if (m0 > peak) {
            peak = m0
            updated = true
          }
        }
      }

      if (ax5 > thresh03_1) {
        const c3_3 = P0_7 * x4 + P0_6 * x5 + P0_5 * x6
        if ((c3_3 < 0 ? -c3_3 : c3_3) > thresh03_3) {
          const y3 =
            P0_11 * buf[n] +
            P0_10 * buf[n - 1] +
            P0_9 * buf[n - 2] +
            P0_8 * buf[n - 3] +
            P0_7 * x4 +
            P0_6 * x5 +
            P0_5 * x6 +
            P0_4 * x7 +
            P0_3 * buf[n - 8] +
            P0_2 * buf[n - 9] +
            P0_1 * buf[n - 10] +
            P0_0 * buf[n - 11]
          const m3 = y3 < 0 ? -y3 : y3
          if (m3 > peak) {
            peak = m3
            updated = true
          }
        }
      }
    }

    if (updated) {
      if (runMax * GAIN_MID <= peak) break
      doOuter = runMax * GAIN_OUTER > peak
      threshAll = (peak - rest12_2) * INV_P1_CENTER2
      thresh12_4 = peak - rest12_4
      thresh03_1 = (peak - rest03_1) * INV_P0_6
      thresh03_3 = peak - rest03_3
    }
  }
  return peak
}

/** Evaluates the two 2× oversampling FIR phases (0 and 2) over `count` samples in `buf` starting at `base`. */
function evalTruePeak2(
  buf: Float64Array,
  base: number,
  count: number,
  runMax: number,
  peak: number,
): number {
  const rest12_2 = P1_REST2 * runMax
  const rest12_4 = P1_REST4 * runMax
  const rest03_1 = P0_REST1 * runMax
  const rest03_3 = P0_REST3 * runMax
  let doOuter = runMax * GAIN_OUTER > peak
  let threshAll = (peak - rest12_2) * INV_P1_CENTER2
  let thresh12_4 = peak - rest12_4
  let thresh03_1 = (peak - rest03_1) * INV_P0_6
  let thresh03_3 = peak - rest03_3

  for (let i = 0; i < count; i += 1) {
    const n = base + i
    const x5 = buf[n - 5]
    const x6 = buf[n - 6]
    const ax5 = x5 < 0 ? -x5 : x5
    const ax6 = x6 < 0 ? -x6 : x6
    if (ax5 <= threshAll && ax6 <= threshAll) continue

    const x4 = buf[n - 4]
    const x7 = buf[n - 7]
    let updated = false

    // Phase 2
    const c2_4 = P1_7 * x4 + P1_6 * x5 + P1_5 * x6 + P1_4 * x7
    if ((c2_4 < 0 ? -c2_4 : c2_4) > thresh12_4) {
      const y2 =
        P1_11 * buf[n] +
        P1_10 * buf[n - 1] +
        P1_9 * buf[n - 2] +
        P1_8 * buf[n - 3] +
        P1_7 * x4 +
        P1_6 * x5 +
        P1_5 * x6 +
        P1_4 * x7 +
        P1_3 * buf[n - 8] +
        P1_2 * buf[n - 9] +
        P1_1 * buf[n - 10] +
        P1_0 * buf[n - 11]
      const m2 = y2 < 0 ? -y2 : y2
      if (m2 > peak) {
        peak = m2
        updated = true
      }
    }

    // Phase 0
    if (doOuter && ax6 > thresh03_1) {
      const c0_3 = P0_5 * x5 + P0_6 * x6 + P0_7 * x7
      if ((c0_3 < 0 ? -c0_3 : c0_3) > thresh03_3) {
        const y0 =
          P0_0 * buf[n] +
          P0_1 * buf[n - 1] +
          P0_2 * buf[n - 2] +
          P0_3 * buf[n - 3] +
          P0_4 * x4 +
          P0_5 * x5 +
          P0_6 * x6 +
          P0_7 * x7 +
          P0_8 * buf[n - 8] +
          P0_9 * buf[n - 9] +
          P0_10 * buf[n - 10] +
          P0_11 * buf[n - 11]
        const m0 = y0 < 0 ? -y0 : y0
        if (m0 > peak) {
          peak = m0
          updated = true
        }
      }
    }

    if (updated) {
      if (runMax * GAIN_MID <= peak) break
      doOuter = runMax * GAIN_OUTER > peak
      threshAll = (peak - rest12_2) * INV_P1_CENTER2
      thresh12_4 = peak - rest12_4
      thresh03_1 = (peak - rest03_1) * INV_P0_6
      thresh03_3 = peak - rest03_3
    }
  }
  return peak
}

/** Oversampling factor the spec asks for at a given rate: 4× to 48 kHz, 2× to 96 kHz, none above. */
export function truePeakOversampling(sampleRate: number): 1 | 2 | 4 {
  if (sampleRate < 64000) return 4
  if (sampleRate < 128000) return 2
  return 1
}

/**
 * Per-channel inter-sample peak estimator. `push(x)` returns the largest
 * magnitude among the raw sample and the interpolated phases around it.
 */
export class TruePeakDetector {
  private readonly phases: readonly (readonly number[])[]
  // Twelve samples stored twice so any 12-tap window is contiguous.
  private readonly history = new Float64Array(TRUE_PEAK_FIR_TAPS * 2)
  private position = 0
  /** The phases' taps in one list, each phase's last tap first: what `pushBlock` reads. */
  private readonly taps: Float64Array
  /** The most a phase can make of twelve samples, as a multiple of the loudest of them. */
  private readonly gain: number
  /** The eleven samples before a run and the run. */
  private readonly run = new Float64Array(TRUE_PEAK_FIR_TAPS - 1 + PEAK_RUN)

  constructor(sampleRate: number) {
    const factor = truePeakOversampling(sampleRate)
    if (factor === 4) this.phases = TRUE_PEAK_FIR_PHASES
    else if (factor === 2) this.phases = [TRUE_PEAK_FIR_PHASES[0], TRUE_PEAK_FIR_PHASES[2]]
    else this.phases = []
    this.taps = Float64Array.from(this.phases.flat())
    // A hair over, so the rounding of a sum can never pass it.
    this.gain =
      Math.max(
        1,
        ...this.phases.map((phase) => phase.reduce((sum, tap) => sum + Math.abs(tap), 0)),
      ) *
      (1 + 1e-9)
  }

  /**
   * Pushes `frames` samples, and returns the larger of `floor` and the largest
   * `push` would have answered for them. A run too quiet to pass the peak so
   * far is not interpolated: the taps cannot make more of it than their sum.
   */
  pushBlock(samples: Float32Array, frames: number, floor: number): number {
    let peak = floor
    const { taps, run, gain, history } = this
    const phases = this.phases.length
    const before = TRUE_PEAK_FIR_TAPS - 1
    if (phases === 0) {
      for (let i = 0; i < frames; i += 1) {
        const magnitude = Math.abs(samples[i])
        if (magnitude > peak) peak = magnitude
      }
      return peak
    }
    for (let i = 0; i < before; i += 1) {
      run[i] = history[this.position + TRUE_PEAK_FIR_TAPS + 1 - before + i]
    }
    let count = 0
    for (let from = 0; from < frames; from += count) {
      count = frames - from < PEAK_RUN ? frames - from : PEAK_RUN
      let carried = 0
      for (let i = 0; i < before; i += 1) {
        const magnitude = Math.abs(run[i])
        if (magnitude > carried) carried = magnitude
      }
      let loudest = 0
      for (let i = 0; i < count; i += 1) {
        const x = samples[from + i]
        run[before + i] = x
        const magnitude = x < 0 ? -x : x
        if (magnitude > loudest) loudest = magnitude
      }
      if (loudest > peak) peak = loudest
      const runMax = Math.max(loudest, carried)
      if (runMax * gain > peak) {
        // Scalar pushes can leave doubles outside the Float32 range in history.
        // Keep the original evaluation there: a rounded bound can lose a subnormal peak.
        if (runMax >= 2 ** -149 && runMax <= 2 ** 128) {
          peak =
            phases === 4
              ? evalTruePeak4(run, before, count, runMax, peak)
              : evalTruePeak2(run, before, count, runMax, peak)
        } else {
          for (let i = 0; i < count; i += 1) {
            const n = before + i
            const x0 = run[n]
            const x1 = run[n - 1]
            const x2 = run[n - 2]
            const x3 = run[n - 3]
            const x4 = run[n - 4]
            const x5 = run[n - 5]
            const x6 = run[n - 6]
            const x7 = run[n - 7]
            const x8 = run[n - 8]
            const x9 = run[n - 9]
            const x10 = run[n - 10]
            const x11 = run[n - 11]
            for (let t = 0; t < phases * TRUE_PEAK_FIR_TAPS; t += TRUE_PEAK_FIR_TAPS) {
              const y =
                taps[t] * x0 +
                taps[t + 1] * x1 +
                taps[t + 2] * x2 +
                taps[t + 3] * x3 +
                taps[t + 4] * x4 +
                taps[t + 5] * x5 +
                taps[t + 6] * x6 +
                taps[t + 7] * x7 +
                taps[t + 8] * x8 +
                taps[t + 9] * x9 +
                taps[t + 10] * x10 +
                taps[t + 11] * x11
              const magnitude = y < 0 ? -y : y
              if (magnitude > peak) peak = magnitude
            }
          }
        }
      }
      run.copyWithin(0, count, count + before)
    }
    this.position = TRUE_PEAK_FIR_TAPS - 1
    for (let i = 0; i < before; i += 1) {
      history[1 + i] = run[i]
      history[1 + i + TRUE_PEAK_FIR_TAPS] = run[i]
    }
    return peak
  }

  push(x: number): number {
    let peak = Math.abs(x)
    if (this.phases.length === 0) return peak
    const history = this.history
    this.position = (this.position + 1) % TRUE_PEAK_FIR_TAPS
    history[this.position] = x
    history[this.position + TRUE_PEAK_FIR_TAPS] = x
    const newest = this.position + TRUE_PEAK_FIR_TAPS
    for (const phase of this.phases) {
      let y = 0
      for (let i = 0; i < TRUE_PEAK_FIR_TAPS; i += 1) y += phase[i] * history[newest - i]
      const magnitude = Math.abs(y)
      if (magnitude > peak) peak = magnitude
    }
    return peak
  }

  reset(): void {
    this.history.fill(0)
    this.position = 0
  }
}

/** Samples beside a sound that say what is between its first and its last ones. */
const BESIDE = 16

/**
 * The highest true peak of a whole sound over all its channels, as a factor.
 * One that goes `round` has its end before its start and its start after its
 * end, so that a peak where the two meet counts, and an edge there is none.
 */
export function truePeakOf(
  channels: readonly Float32Array[],
  sampleRate: number,
  round = false,
): number {
  let peak = 0
  for (const x of channels) {
    const detector = new TruePeakDetector(sampleRate)
    const ends = round ? x.subarray(-BESIDE) : new Float32Array(BESIDE)
    detector.pushBlock(ends, ends.length, 0)
    peak = detector.pushBlock(x, x.length, peak)
    // What is between the last samples is only known once others have come after them.
    const starts = round ? x.subarray(0, BESIDE) : new Float32Array(BESIDE)
    peak = detector.pushBlock(starts, starts.length, peak)
  }
  return peak
}

/** Loudness of a summed, K-weighted mean square (−Infinity for silence). */
export function loudnessFromMeanSquare(meanSquare: number): number {
  if (meanSquare <= 0) return -Infinity
  return LOUDNESS_OFFSET_LU + 10 * Math.log10(meanSquare)
}

/** One snapshot of the meter. Peaks are linear (1 = 0 dBFS / 0 dBTP). */
export interface MeterReading {
  /** 400 ms loudness, LUFS; −Infinity when silent. */
  momentary: number
  /** 3 s loudness, LUFS. */
  shortTerm: number
  /** Gated loudness since the last reset, LUFS; −Infinity until the first block passes the gate. */
  integrated: number
  /** Sample peak per channel since the previous reading. */
  samplePeak: [number, number]
  /** Inter-sample (true) peak per channel since the previous reading. */
  truePeak: [number, number]
  /** Highest true peak over both channels since the last reset. */
  maxTruePeak: number
  /** Seconds analysed since the last reset. */
  elapsedSec: number
}

export function silentReading(): MeterReading {
  return {
    momentary: -Infinity,
    shortTerm: -Infinity,
    integrated: -Infinity,
    samplePeak: [0, 0],
    truePeak: [0, 0],
    maxTruePeak: 0,
    elapsedSec: 0,
  }
}

/** A filter's state under this is nothing: what it adds to a level, its square, is no number a double can hold. */
const ASLEEP = 1e-170

/**
 * Stereo BS.1770-4 analyser. Feed blocks with `process`, take snapshots with
 * `read` at UI rate. Fixed memory: gating uses a 0.01 LU histogram rather than
 * a per-block list, so a 45-minute session costs the same as a 4-second one.
 */
export class LoudnessAnalyzer {
  readonly sampleRate: number
  readonly hopFrames: number
  private readonly weighting: KWeighting
  /** The two filters' states, left then right: the shelf's two and the high-pass's two. */
  private readonly states = new Float64Array(8)
  private readonly truePeakL: TruePeakDetector
  private readonly truePeakR: TruePeakDetector

  private readonly momentaryHops: number
  private readonly shortTermHops: number
  /** Mean square (L + R) of each 100 ms hop, oldest overwritten. */
  private readonly hopRing: Float64Array
  private hopIndex = 0
  private hopsSeen = 0
  private hopSum = 0
  private hopCount = 0

  private readonly binCount = new Uint32Array(HISTOGRAM_BINS)
  private readonly binPower = new Float64Array(HISTOGRAM_BINS)
  private gatedCount = 0
  private gatedPower = 0

  private samplePeakL = 0
  private samplePeakR = 0
  private truePeakMaxL = 0
  private truePeakMaxR = 0
  private maxTruePeak = 0
  private frames = 0

  constructor(sampleRate: number) {
    this.sampleRate = sampleRate
    this.weighting = kWeightingCoefficients(sampleRate)
    this.truePeakL = new TruePeakDetector(sampleRate)
    this.truePeakR = new TruePeakDetector(sampleRate)
    this.hopFrames = Math.max(1, Math.round(GATING_HOP_SECONDS * sampleRate))
    this.momentaryHops = Math.round(MOMENTARY_WINDOW_SECONDS / GATING_HOP_SECONDS)
    this.shortTermHops = Math.round(SHORT_TERM_WINDOW_SECONDS / GATING_HOP_SECONDS)
    this.hopRing = new Float64Array(this.shortTermHops)
  }

  /** Analyse `frames` samples (default: the whole left array); mono input passes the same array twice. */
  process(left: Float32Array, right: Float32Array, frames = left.length): void {
    let hopSum = this.hopSum
    let hopCount = this.hopCount
    let samplePeakL = this.samplePeakL
    let samplePeakR = this.samplePeakR
    const { states, hopFrames } = this
    const { shelf, highpass } = this.weighting
    const { b0, b1, b2, a1, a2 } = shelf
    const { b0: c0, b1: c1, b2: c2, a1: d1, a2: d2 } = highpass
    let ls1 = states[0]
    let ls2 = states[1]
    let lh1 = states[2]
    let lh2 = states[3]
    let rs1 = states[4]
    let rs2 = states[5]
    let rh1 = states[6]
    let rh2 = states[7]

    for (let i = 0; i < frames; i += 1) {
      const l = left[i]
      const r = right[i]
      const absL = l < 0 ? -l : l
      const absR = r < 0 ? -r : r
      if (absL > samplePeakL) samplePeakL = absL
      if (absR > samplePeakR) samplePeakR = absR

      // The two filters of each channel, as `Biquad` computes them.
      const sl = b0 * l + ls1
      ls1 = b1 * l - a1 * sl + ls2
      ls2 = b2 * l - a2 * sl
      const kl = c0 * sl + lh1
      lh1 = c1 * sl - d1 * kl + lh2
      lh2 = c2 * sl - d2 * kl
      const sr = b0 * r + rs1
      rs1 = b1 * r - a1 * sr + rs2
      rs2 = b2 * r - a2 * sr
      const kr = c0 * sr + rh1
      rh1 = c1 * sr - d1 * kr + rh2
      rh2 = c2 * sr - d2 * kr

      hopSum += kl * kl + kr * kr
      hopCount += 1
      if (hopCount === hopFrames) {
        this.completeHop(hopSum / hopCount)
        hopSum = 0
        hopCount = 0
        // Into silence the filters ring down towards nothing for good, and numbers that small take the machine ten
        // times as long to add. Well before that their squares are nothing, and they are laid down to rest.
        if (-ASLEEP < ls1 && ls1 < ASLEEP) ls1 = 0
        if (-ASLEEP < ls2 && ls2 < ASLEEP) ls2 = 0
        if (-ASLEEP < lh1 && lh1 < ASLEEP) lh1 = 0
        if (-ASLEEP < lh2 && lh2 < ASLEEP) lh2 = 0
        if (-ASLEEP < rs1 && rs1 < ASLEEP) rs1 = 0
        if (-ASLEEP < rs2 && rs2 < ASLEEP) rs2 = 0
        if (-ASLEEP < rh1 && rh1 < ASLEEP) rh1 = 0
        if (-ASLEEP < rh2 && rh2 < ASLEEP) rh2 = 0
      }
    }

    states[0] = ls1
    states[1] = ls2
    states[2] = lh1
    states[3] = lh2
    states[4] = rs1
    states[5] = rs2
    states[6] = rh1
    states[7] = rh2
    this.hopSum = hopSum
    this.hopCount = hopCount
    this.samplePeakL = samplePeakL
    this.samplePeakR = samplePeakR
    const truePeakMaxL = this.truePeakL.pushBlock(left, frames, this.truePeakMaxL)
    const truePeakMaxR = this.truePeakR.pushBlock(right, frames, this.truePeakMaxR)
    this.truePeakMaxL = truePeakMaxL
    this.truePeakMaxR = truePeakMaxR
    const channelMax = truePeakMaxL > truePeakMaxR ? truePeakMaxL : truePeakMaxR
    if (channelMax > this.maxTruePeak) this.maxTruePeak = channelMax
    this.frames += frames
  }

  private completeHop(meanSquare: number): void {
    this.hopRing[this.hopIndex] = meanSquare
    this.hopIndex = (this.hopIndex + 1) % this.shortTermHops
    this.hopsSeen += 1
    if (this.hopsSeen < this.momentaryHops) return

    // Every hop completes one 400 ms gating block (75 % overlap).
    const block = this.windowMeanSquare(this.momentaryHops)
    const loudness = loudnessFromMeanSquare(block)
    if (loudness <= ABSOLUTE_GATE_LUFS) return
    let bin = Math.floor((loudness - ABSOLUTE_GATE_LUFS) / HISTOGRAM_LU_PER_BIN)
    if (bin >= HISTOGRAM_BINS) bin = HISTOGRAM_BINS - 1
    this.binCount[bin] += 1
    this.binPower[bin] += block
    this.gatedCount += 1
    this.gatedPower += block
  }

  /** Mean of the most recent `hops` hop mean-squares (missing hops count as silence). */
  private windowMeanSquare(hops: number): number {
    let sum = 0
    let index = this.hopIndex
    for (let n = 0; n < hops; n += 1) {
      index = index === 0 ? this.shortTermHops - 1 : index - 1
      sum += this.hopRing[index]
    }
    return sum / hops
  }

  get momentary(): number {
    return loudnessFromMeanSquare(this.windowMeanSquare(this.momentaryHops))
  }

  get shortTerm(): number {
    return loudnessFromMeanSquare(this.windowMeanSquare(this.shortTermHops))
  }

  /** Gated integrated loudness of everything since the last reset. */
  get integrated(): number {
    if (this.gatedCount === 0) return -Infinity
    const ungated = loudnessFromMeanSquare(this.gatedPower / this.gatedCount)
    const threshold = ungated + RELATIVE_GATE_LU
    let firstBin = Math.ceil((threshold - ABSOLUTE_GATE_LUFS) / HISTOGRAM_LU_PER_BIN)
    if (firstBin < 0) firstBin = 0
    let count = 0
    let power = 0
    for (let bin = firstBin; bin < HISTOGRAM_BINS; bin += 1) {
      count += this.binCount[bin]
      power += this.binPower[bin]
    }
    return count === 0 ? -Infinity : loudnessFromMeanSquare(power / count)
  }

  get elapsedSec(): number {
    return this.frames / this.sampleRate
  }

  /** Snapshot; sample and true peaks restart from zero for the next span. */
  read(): MeterReading {
    const reading: MeterReading = {
      momentary: this.momentary,
      shortTerm: this.shortTerm,
      integrated: this.integrated,
      samplePeak: [this.samplePeakL, this.samplePeakR],
      truePeak: [this.truePeakMaxL, this.truePeakMaxR],
      maxTruePeak: this.maxTruePeak,
      elapsedSec: this.elapsedSec,
    }
    this.samplePeakL = 0
    this.samplePeakR = 0
    this.truePeakMaxL = 0
    this.truePeakMaxR = 0
    return reading
  }

  /** Forget everything: filters, windows, gating history, peaks. */
  reset(): void {
    this.states.fill(0)
    this.truePeakL.reset()
    this.truePeakR.reset()
    this.hopRing.fill(0)
    this.hopIndex = 0
    this.hopsSeen = 0
    this.hopSum = 0
    this.hopCount = 0
    this.binCount.fill(0)
    this.binPower.fill(0)
    this.gatedCount = 0
    this.gatedPower = 0
    this.samplePeakL = 0
    this.samplePeakR = 0
    this.truePeakMaxL = 0
    this.truePeakMaxR = 0
    this.maxTruePeak = 0
    this.frames = 0
  }
}
