// What every node of the graph shares: its inputs and outputs, what is
// connected to what, and how channels are counted and mixed on the way in
// (the standard's rules for up-mixing and down-mixing).

import { BLOCK_FRAMES, HeadlessParam, type ParamOptions, type ParamSource } from './param'

/** What a node reads of its context, and what it tells it. */
export interface NodeHost {
  readonly sampleRate: number
  readonly currentFrame: number
  /** A connection was made or undone: the order the nodes are worked through is worked out again. */
  graphChanged(): void
  /** Has `task` run once the block at hand is done, or soon when nothing is rendering. */
  afterBlock(task: () => void): void
}

/** One output of a node: what it gives for the block at hand. */
export class Output implements ParamSource {
  /** One array a channel. Only the first `count` hold this block. */
  readonly channels: Float32Array[] = []
  count = 1
  /** True when the block is silence. The arrays are then not looked at. */
  silent = true
  /** The inputs and parameters it is connected to. */
  readonly readers = new Set<Input | HeadlessParam>()

  constructor(readonly node: HeadlessNode) {}

  /** `count` arrays to write this block into. What they hold is left from an earlier block. */
  write(count: number): Float32Array[] {
    while (this.channels.length < count) this.channels.push(new Float32Array(BLOCK_FRAMES))
    this.count = count
    this.silent = false
    return this.channels
  }

  /** This block is silence, in `count` channels. */
  quiet(count = 1): void {
    this.count = count
    this.silent = true
  }

  addMono(sum: Float32Array): boolean {
    if (this.silent) return false
    addMixed(this.channels, this.count, [sum], 1, 'speakers')
    return true
  }
}

const HALF = Math.SQRT1_2

/**
 * How a layout of channels is mixed to another, by the standard's rules for
 * speakers: first by how many channels there are, then by how many are wanted.
 * One row for each channel wanted, with the share of every channel there is.
 * Layouts with no rule are matched channel by channel.
 */
const SPEAKERS: Partial<Record<number, Partial<Record<number, readonly (readonly number[])[]>>>> = {
  1: {
    2: [[1], [1]],
    4: [[1], [1], [0], [0]],
    6: [[0], [0], [1], [0], [0], [0]],
  },
  2: {
    1: [[0.5, 0.5]],
    4: [
      [1, 0],
      [0, 1],
      [0, 0],
      [0, 0],
    ],
    6: [
      [1, 0],
      [0, 1],
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ],
  },
  4: {
    1: [[0.25, 0.25, 0.25, 0.25]],
    2: [
      [0.5, 0, 0.5, 0],
      [0, 0.5, 0, 0.5],
    ],
    6: [
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1],
    ],
  },
  6: {
    1: [[HALF, HALF, 1, 0, 0.5, 0.5]],
    2: [
      [1, 0, HALF, 0, HALF, 0],
      [0, 1, HALF, 0, 0, HALF],
    ],
    4: [
      [1, 0, HALF, 0, 0, 0],
      [0, 1, HALF, 0, 0, 0],
      [0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 0, 1],
    ],
  },
}

function add(source: Float32Array, target: Float32Array, gain: number): void {
  if (gain === 1) for (let i = 0; i < BLOCK_FRAMES; i += 1) target[i] += source[i]
  else for (let i = 0; i < BLOCK_FRAMES; i += 1) target[i] += source[i] * gain
}

/** Adds `count` channels to the `into` channels of `targets`, mixed up or down. */
export function addMixed(
  sources: readonly Float32Array[],
  count: number,
  targets: readonly Float32Array[],
  into: number,
  interpretation: ChannelInterpretation,
): void {
  const rows = interpretation === 'speakers' ? SPEAKERS[count]?.[into] : undefined
  if (rows === undefined) {
    for (let c = 0; c < Math.min(count, into); c += 1) add(sources[c], targets[c], 1)
    return
  }
  for (let c = 0; c < into; c += 1) {
    const row = rows[c]
    for (let from = 0; from < count; from += 1) {
      if (row[from] !== 0) add(sources[from], targets[c], row[from])
    }
  }
}

/** One input of a node: everything connected to it, mixed to the channels the node asks for. */
export class Input {
  readonly sources = new Set<Output>()
  channels: readonly Float32Array[] = []
  count = 1
  silent = true
  private readonly own: Float32Array[] = []

  constructor(readonly node: HeadlessNode) {}

  /** Adds the mixed block to `sum`, as one channel. */
  addMono(sum: Float32Array): void {
    if (!this.silent) addMixed(this.channels, this.count, [sum], 1, 'speakers')
  }

  mix(): void {
    const { channelCount, channelCountMode, channelInterpretation } = this.node
    let most = 1
    let sounding = 0
    let only: Output | undefined
    for (const source of this.sources) {
      if (source.count > most) most = source.count
      if (source.silent) continue
      sounding += 1
      only = source
    }
    let count = channelCount
    if (channelCountMode === 'max') count = most
    else if (channelCountMode === 'clamped-max') count = Math.min(most, channelCount)

    this.count = count
    this.silent = only === undefined
    if (only === undefined) return
    if (sounding === 1 && only.count === count) {
      this.channels = only.channels
      return
    }
    const { own } = this
    while (own.length < count) own.push(new Float32Array(BLOCK_FRAMES))
    for (let c = 0; c < count; c += 1) own[c].fill(0)
    for (const source of this.sources) {
      if (!source.silent) {
        addMixed(source.channels, source.count, own, count, channelInterpretation)
      }
    }
    this.channels = own
  }
}

/** The most channels a node can be told to count, as in browsers. */
const MOST_CHANNELS = 32

export interface NodeShape {
  inputs: number
  outputs: number
  channelCount?: number
  channelCountMode?: ChannelCountMode
  channelInterpretation?: ChannelInterpretation
}

export abstract class HeadlessNode extends EventTarget {
  readonly inputs: readonly Input[]
  readonly outputs: readonly Output[]
  channelCountMode: ChannelCountMode
  channelInterpretation: ChannelInterpretation
  private counted = 2
  /** Every parameter of the node: what is connected to one is worked through before the node. */
  readonly params: HeadlessParam[] = []

  constructor(
    readonly context: NodeHost,
    shape: NodeShape,
  ) {
    super()
    this.inputs = Array.from({ length: shape.inputs }, () => new Input(this))
    this.outputs = Array.from({ length: shape.outputs }, () => new Output(this))
    this.channelCount = shape.channelCount ?? 2
    this.channelCountMode = shape.channelCountMode ?? 'max'
    this.channelInterpretation = shape.channelInterpretation ?? 'speakers'
  }

  /** How many channels its inputs are mixed to, where its mode goes by a number. */
  get channelCount(): number {
    return this.counted
  }

  set channelCount(count: number) {
    const whole = Math.trunc(count)
    if (!(whole >= 1 && whole <= MOST_CHANNELS)) {
      throw new DOMException(
        `a node counts from 1 to ${MOST_CHANNELS} channels, got ${count}`,
        'NotSupportedError',
      )
    }
    this.counted = whole
  }

  get numberOfInputs(): number {
    return this.inputs.length
  }

  get numberOfOutputs(): number {
    return this.outputs.length
  }

  protected param(options: ParamOptions): HeadlessParam {
    const param = new HeadlessParam(this.context, options)
    this.params.push(param)
    return param
  }

  /** Works out the block at the context's frame, from `inputs` (mixed by now) into `outputs`. */
  abstract process(): void

  /**
   * Goes on by a block that nobody hears. What makes sound by itself has to, to be in its place
   * once it is heard. What only takes in what others make has nothing to do.
   */
  pass(): void {
    if (this.inputs.length === 0) this.process()
  }

  connect(destination: HeadlessNode, output?: number, input?: number): HeadlessNode
  connect(destination: HeadlessParam, output?: number): void
  connect(
    destination: HeadlessNode | HeadlessParam,
    output = 0,
    input = 0,
  ): HeadlessNode | undefined {
    const from = this.outputAt(output)
    if (destination instanceof HeadlessParam) {
      destination.connectInput(from)
      from.readers.add(destination)
      this.context.graphChanged()
      return undefined
    }
    if (destination.context !== this.context) {
      throw new DOMException('the two nodes are of different contexts', 'InvalidAccessError')
    }
    const to = destination.inputs[input] as Input | undefined
    if (to === undefined) {
      throw new DOMException(
        `input ${input} of a node with ${destination.inputs.length}`,
        'IndexSizeError',
      )
    }
    to.sources.add(from)
    from.readers.add(to)
    this.context.graphChanged()
    return destination
  }

  disconnect(
    destination?: number | HeadlessNode | HeadlessParam,
    output?: number,
    input?: number,
  ): void {
    const outputs =
      typeof destination === 'number'
        ? [this.outputAt(destination)]
        : output === undefined
          ? this.outputs
          : [this.outputAt(output)]
    let undone = 0
    for (const from of outputs) {
      for (const reader of from.readers) {
        if (reader instanceof HeadlessParam) {
          if (destination instanceof HeadlessNode) continue
          if (destination instanceof HeadlessParam && reader !== destination) continue
          reader.disconnectInput(from)
        } else {
          if (destination instanceof HeadlessParam) continue
          if (destination instanceof HeadlessNode && reader.node !== destination) continue
          if (input !== undefined && reader.node.inputs[input] !== reader) continue
          reader.sources.delete(from)
        }
        from.readers.delete(reader)
        undone += 1
      }
    }
    if (undone === 0 && destination !== undefined && typeof destination !== 'number') {
      throw new DOMException('the two are not connected', 'InvalidAccessError')
    }
    this.context.graphChanged()
  }

  private outputAt(index: number): Output {
    const output = this.outputs[index] as Output | undefined
    if (output === undefined) {
      throw new DOMException(
        `output ${index} of a node with ${this.outputs.length}`,
        'IndexSizeError',
      )
    }
    return output
  }
}
