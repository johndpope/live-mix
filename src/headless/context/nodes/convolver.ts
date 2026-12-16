// The convolver: the sound of a room, or of anything else, laid over what
// goes in. The result is the plain convolution, with no delay of its own. It
// is worked out in pieces: the impulse is cut into parts of 128, 1024 and
// 8192 frames, each size transformed once for every block of that size that
// goes in, so a long room costs little more than a short one.

import { Fft } from '../../../core/devices/native/cleanup/fft'
import { spacePartitions, type SpacePartition } from '../../../core/tracks/SpaceKernel'
import { type HeadlessBuffer } from '../buffer'
import { HeadlessNode, type NodeHost } from '../node'
import { BLOCK_FRAMES } from '../param'

/** Half of the transform of a real signal: the other half mirrors it. */
interface Spectrum {
  re: Float64Array
  im: Float64Array
}

const spectrum = (size: number): Spectrum => ({
  re: new Float64Array(size + 1),
  im: new Float64Array(size + 1),
})

const transforms = new Map<number, Fft>()

function transformOf(size: number): Fft {
  let fft = transforms.get(size)
  if (fft === undefined) {
    fft = new Fft(size)
    transforms.set(size, fft)
  }
  return fft
}

/** Takes the transform of `left + i right` apart into the halves of the two. */
function takeApart(re: Float64Array, im: Float64Array, left: Spectrum, right: Spectrum): void {
  const n = re.length
  for (let k = 0; k <= n / 2; k += 1) {
    const m = (n - k) % n
    left.re[k] = (re[k] + re[m]) / 2
    left.im[k] = (im[k] - im[m]) / 2
    right.re[k] = (im[k] + im[m]) / 2
    right.im[k] = (re[m] - re[k]) / 2
  }
}

function addProduct(into: Spectrum, a: Spectrum, b: Spectrum): void {
  const { re, im } = into
  const { re: ar, im: ai } = a
  const { re: br, im: bi } = b
  for (let k = 0; k < re.length; k += 1) {
    re[k] += ar[k] * br[k] - ai[k] * bi[k]
    im[k] += ar[k] * bi[k] + ai[k] * br[k]
  }
}

/** One size of the cut: every block of `size` frames that went in, against every part of that size. */
class Stage {
  private readonly size: number
  private readonly fft: Fft
  /** The parts of each channel of the impulse, transformed. */
  private readonly parts: Spectrum[][]
  /** The blocks that went in last, transformed, newest at `newest`. `undefined` for silence. */
  private readonly past: ({ left: Spectrum; right: Spectrum } | undefined)[]
  private newest = 0
  private readonly re: Float64Array
  private readonly im: Float64Array
  /** The block being gathered and the one before it, for each side. */
  private readonly left: Float64Array
  private readonly right: Float64Array
  private gathered = 0
  private heard = false
  private heardBefore = false
  private readonly outLeft: Spectrum
  private readonly outRight: Spectrum
  /** Frames of silence after which nothing that went in is still to come out. */
  readonly reach: number

  constructor(
    private readonly cut: SpacePartition,
    impulse: HeadlessBuffer,
    scale: number,
  ) {
    const { size, from, partitions } = cut
    this.size = size
    this.reach = from + (partitions + 2) * size
    this.fft = transformOf(2 * size)
    this.re = new Float64Array(2 * size)
    this.im = new Float64Array(2 * size)
    this.left = new Float64Array(2 * size)
    this.right = new Float64Array(2 * size)
    this.outLeft = spectrum(size)
    this.outRight = spectrum(size)
    this.past = Array.from({ length: partitions }, () => undefined)
    this.parts = Array.from({ length: impulse.numberOfChannels }, (_, channel) => {
      const samples = impulse.getChannelData(channel)
      return Array.from({ length: partitions }, (_part, p) => {
        const { re, im } = this
        re.fill(0)
        im.fill(0)
        const start = from + p * size
        samples.subarray(start, start + size).forEach((sample, i) => {
          re[i] = sample * scale
        })
        this.fft.forward(re, im)
        return { re: re.slice(0, size + 1), im: im.slice(0, size + 1) }
      })
    })
  }

  /**
   * Takes one block in. When that fills a block of this stage's size, what it
   * adds to the output is added to `future`, a ring in which `at` is now.
   */
  take(
    left: Float32Array | undefined,
    right: Float32Array | undefined,
    future: readonly [Float64Array, Float64Array],
    at: number,
  ): void {
    const { size, gathered } = this
    if (left !== undefined && right !== undefined) {
      this.left.set(left, size + gathered)
      this.right.set(right, size + gathered)
      this.heard = true
    } else {
      this.left.fill(0, size + gathered, size + gathered + BLOCK_FRAMES)
      this.right.fill(0, size + gathered, size + gathered + BLOCK_FRAMES)
    }
    this.gathered += BLOCK_FRAMES
    if (this.gathered < size) return
    this.gathered = 0

    const { past, re, im, fft } = this
    this.newest = (this.newest + 1) % past.length
    if (this.heard || this.heardBefore) {
      re.set(this.left)
      im.set(this.right)
      fft.forward(re, im)
      const kept = { left: spectrum(size), right: spectrum(size) }
      takeApart(re, im, kept.left, kept.right)
      past[this.newest] = kept
    } else {
      past[this.newest] = undefined
    }
    this.heardBefore = this.heard
    this.heard = false
    this.left.copyWithin(0, size)
    this.right.copyWithin(0, size)
    this.give(future, at)
  }

  private give(future: readonly [Float64Array, Float64Array], at: number): void {
    const { size, past, parts, outLeft, outRight, re, im } = this
    for (const { re: r, im: i } of [outLeft, outRight]) {
      r.fill(0)
      i.fill(0)
    }
    let any = false
    for (let p = 0; p < past.length; p += 1) {
      const went = past[(this.newest - p + past.length) % past.length]
      if (went === undefined) continue
      any = true
      addProduct(outLeft, went.left, parts[0][p])
      addProduct(outRight, parts.length === 4 ? went.left : went.right, parts[1 % parts.length][p])
      if (parts.length === 4) {
        // Each side of the input has an impulse of its own to each side of the output.
        addProduct(outLeft, went.right, parts[2][p])
        addProduct(outRight, went.right, parts[3][p])
      }
    }
    if (!any) return
    const n = 2 * size
    for (let k = 0; k <= size; k += 1) {
      re[k] = outLeft.re[k] - outRight.im[k]
      im[k] = outLeft.im[k] + outRight.re[k]
      if (k > 0 && k < size) {
        re[n - k] = outLeft.re[k] + outRight.im[k]
        im[n - k] = outRight.re[k] - outLeft.im[k]
      }
    }
    this.fft.inverse(re, im)
    // The block that has just filled began `size` frames before the end of this one.
    const [left, right] = future
    const mask = left.length - 1
    const to = at + BLOCK_FRAMES - size + this.cut.from
    for (let i = 0; i < size; i += 1) {
      left[(to + i) & mask] += re[size + i]
      right[(to + i) & mask] += im[size + i]
    }
  }
}

/** 58 dB down: the standard has it rounded to 0.00125, Chromium as it is here. */
const CALIBRATION = Math.pow(10, -58 / 20)

/** What an impulse is turned down by so that a sound through it is about as loud as without it. */
function normalisingScale(impulse: HeadlessBuffer): number {
  let sum = 0
  for (let c = 0; c < impulse.numberOfChannels; c += 1) {
    for (const sample of impulse.getChannelData(c)) sum += sample * sample
  }
  const power = Math.sqrt(sum / (impulse.numberOfChannels * impulse.length))
  const scale = (CALIBRATION / Math.max(0.000125, power)) * (44100 / impulse.sampleRate)
  return impulse.numberOfChannels === 4 ? scale / 2 : scale
}

export class ConvolverNode extends HeadlessNode {
  normalize = true
  private impulse: HeadlessBuffer | null = null
  private stages: Stage[] = []
  private future: [Float64Array, Float64Array] = [new Float64Array(1), new Float64Array(1)]
  private at = 0
  private silentFrames = Infinity

  constructor(context: NodeHost) {
    super(context, { inputs: 1, outputs: 1, channelCountMode: 'clamped-max' })
  }

  get buffer(): HeadlessBuffer | null {
    return this.impulse
  }

  set buffer(impulse: HeadlessBuffer | null) {
    if (impulse !== null) {
      const { numberOfChannels, sampleRate } = impulse
      if (numberOfChannels !== 1 && numberOfChannels !== 2 && numberOfChannels !== 4) {
        throw new DOMException(
          `an impulse has 1, 2 or 4 channels, got ${numberOfChannels}`,
          'NotSupportedError',
        )
      }
      if (sampleRate !== this.context.sampleRate) {
        throw new DOMException(
          `the impulse is at ${sampleRate} Hz and the context at ${this.context.sampleRate} Hz`,
          'NotSupportedError',
        )
      }
    }
    this.impulse = impulse
    this.stages = []
    this.silentFrames = Infinity
    if (impulse === null) return
    const scale = this.normalize ? normalisingScale(impulse) : 1
    const cuts = spacePartitions(impulse.length)
    this.stages = cuts.map((cut) => new Stage(cut, impulse, scale))
    const reach = Math.max(...cuts.map(({ from, size }) => from + size))
    const room = 2 ** Math.ceil(Math.log2(reach + BLOCK_FRAMES))
    this.future = [new Float64Array(room), new Float64Array(room)]
    this.at = 0
  }

  process(): void {
    const input = this.inputs[0]
    const output = this.outputs[0]
    const { impulse, stages, future, at } = this
    this.silentFrames = input.silent ? this.silentFrames + BLOCK_FRAMES : 0
    const longest = Math.max(BLOCK_FRAMES, ...stages.map((stage) => stage.reach))
    if (impulse === null || this.silentFrames > longest) {
      output.quiet(impulse === null ? 1 : this.channelsOut(impulse))
      return
    }
    const left = input.silent ? undefined : input.channels[0]
    const right = input.silent ? undefined : input.channels[input.count - 1]
    for (const stage of stages) stage.take(left, right, future, at)

    const count = this.channelsOut(impulse)
    const out = output.write(count)
    for (let c = 0; c < count; c += 1) {
      const from = future[c]
      out[c].set(from.subarray(at, at + BLOCK_FRAMES))
    }
    for (const side of future) side.fill(0, at, at + BLOCK_FRAMES)
    this.at = (at + BLOCK_FRAMES) & (future[0].length - 1)
  }

  private channelsOut(impulse: HeadlessBuffer): number {
    return impulse.numberOfChannels === 1 && this.inputs[0].count === 1 ? 1 : 2
  }
}
