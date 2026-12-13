// The nodes that set how loud a signal is and where its channels go: gain,
// stereo panner, channel splitter and merger, and the analyser, which passes
// its input on and remembers the last of it.

import { HeadlessNode, type NodeHost } from '../node'
import { BLOCK_FRAMES, type HeadlessParam } from '../param'

export class GainNode extends HeadlessNode {
  readonly gain: HeadlessParam

  constructor(context: NodeHost) {
    super(context, { inputs: 1, outputs: 1 })
    this.gain = this.param({ value: 1 })
  }

  process(): void {
    const input = this.inputs[0]
    const output = this.outputs[0]
    const { gain } = this
    if (!input.silent) gain.update()
    if (input.silent || (gain.constant && gain.first === 0)) {
      output.quiet(input.count)
      return
    }
    const out = output.write(input.count)
    for (let c = 0; c < input.count; c += 1) {
      const from = input.channels[c]
      const to = out[c]
      if (!gain.constant) {
        const { values } = gain
        for (let i = 0; i < BLOCK_FRAMES; i += 1) to[i] = from[i] * values[i]
      } else if (gain.first === 1) {
        to.set(from)
      } else {
        const level = gain.first
        for (let i = 0; i < BLOCK_FRAMES; i += 1) to[i] = from[i] * level
      }
    }
  }
}

export class StereoPannerNode extends HeadlessNode {
  readonly pan: HeadlessParam

  constructor(context: NodeHost) {
    super(context, { inputs: 1, outputs: 1, channelCountMode: 'clamped-max' })
    this.pan = this.param({ value: 0, min: -1, max: 1 })
  }

  process(): void {
    const input = this.inputs[0]
    const output = this.outputs[0]
    const { pan } = this
    if (input.silent) {
      output.quiet(2)
      return
    }
    pan.update()
    const [left, right] = output.write(2)
    const [inLeft] = input.channels
    const inRight = input.count > 1 ? input.channels[1] : inLeft
    const stereo = input.count > 1
    let at = Number.NaN
    let cos = 1
    let sin = 0
    for (let i = 0; i < BLOCK_FRAMES; i += 1) {
      const place = pan.constant ? pan.first : pan.values[i]
      if (place !== at) {
        at = place
        // One channel is spread over the whole quarter turn; of two, the one panned away from gives its share.
        const turn = stereo ? (place <= 0 ? place + 1 : place) : (place + 1) / 2
        cos = Math.cos((turn * Math.PI) / 2)
        sin = Math.sin((turn * Math.PI) / 2)
      }
      const l = inLeft[i]
      const r = inRight[i]
      if (!stereo) {
        left[i] = l * cos
        right[i] = l * sin
      } else if (place <= 0) {
        left[i] = l + r * cos
        right[i] = r * sin
      } else {
        left[i] = l * cos
        right[i] = l * sin + r
      }
    }
  }
}

export class ChannelSplitterNode extends HeadlessNode {
  constructor(context: NodeHost, outputs: number) {
    super(context, {
      inputs: 1,
      outputs,
      channelCount: outputs,
      channelCountMode: 'explicit',
      channelInterpretation: 'discrete',
    })
  }

  process(): void {
    const input = this.inputs[0]
    this.outputs.forEach((output, c) => {
      if (input.silent) output.quiet()
      else output.write(1)[0].set(input.channels[c])
    })
  }
}

export class ChannelMergerNode extends HeadlessNode {
  constructor(context: NodeHost, inputs: number) {
    super(context, { inputs, outputs: 1, channelCount: 1, channelCountMode: 'explicit' })
  }

  process(): void {
    const output = this.outputs[0]
    const count = this.inputs.length
    if (this.inputs.every((input) => input.silent)) {
      output.quiet(count)
      return
    }
    const out = output.write(count)
    this.inputs.forEach((input, c) => {
      if (input.silent) out[c].fill(0)
      else out[c].set(input.channels[0])
    })
  }
}

const MOST_FFT_SIZE = 32768

export class AnalyserNode extends HeadlessNode {
  fftSize = 2048
  private readonly recent = new Float32Array(MOST_FFT_SIZE)
  private at = 0

  constructor(context: NodeHost) {
    super(context, { inputs: 1, outputs: 1 })
  }

  process(): void {
    const input = this.inputs[0]
    const output = this.outputs[0]
    const { recent, at } = this
    this.at = (at + BLOCK_FRAMES) % MOST_FFT_SIZE
    const heard = recent.subarray(at, at + BLOCK_FRAMES)
    heard.fill(0)
    if (input.silent) {
      output.quiet(input.count)
      return
    }
    input.addMono(heard)
    const out = output.write(input.count)
    for (let c = 0; c < input.count; c += 1) out[c].set(input.channels[c])
  }

  /** The last `fftSize` frames, mixed to one channel. */
  getFloatTimeDomainData(into: Float32Array): void {
    const frames = Math.min(into.length, this.fftSize)
    const from = this.at - this.fftSize + MOST_FFT_SIZE
    for (let i = 0; i < frames; i += 1) into[i] = this.recent[(from + i) % MOST_FFT_SIZE]
  }
}
