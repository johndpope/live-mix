// An `OfflineAudioContext` that needs no browser: the nodes the engine makes,
// worked through one block of 128 frames after another, on the thread that
// asks. The same graph gives the same samples on every run.
//
// Where the standard leaves something open, this does what Chromium does, so
// that a render here and one there can be laid over each other. One thing
// follows Chromium against the standard: a loop through a delay comes round a
// block later than the delay says.
//
// The engine runs its whole clock before a render begins and posts to its
// worklets as it goes, and a browser then hands every one of those messages
// over before the first block. Given the engine's clock, this one delivers
// each at the time it was posted for.

import { HeadlessBuffer } from './buffer'
import { addMixed, HeadlessNode, Output } from './node'
import { BLOCK_FRAMES, frameAtOrAfter } from './param'
import { HeadlessWorklet, HeadlessWorkletNode, type WorkletHost } from './worklet'
import { DynamicsCompressorNode } from './nodes/compressor'
import { ConvolverNode } from './nodes/convolver'
import { BiquadFilterNode, DelayNode } from './nodes/filters'
import {
  AnalyserNode,
  ChannelMergerNode,
  ChannelSplitterNode,
  GainNode,
  StereoPannerNode,
} from './nodes/level'
import { WaveShaperNode } from './nodes/shaper'
import { BufferSourceNode, ConstantSourceNode, OscillatorNode } from './nodes/sources'
import { setWorkletNodeConstructor, type WorkletNodeConstructor } from '../../core/worklet-node'
import { readAsset } from '../../dsp/assets'

/** How long the render keeps the thread, unless told otherwise. */
const SLICE_MS = 12

export interface HeadlessContextOptions {
  numberOfChannels: number
  /** How many frames are rendered. */
  length: number
  sampleRate: number
  /**
   * The time it is for the host, in seconds, while it sets the render up: a
   * message posted to a worklet then arrives at that time of the render.
   * Without it, all of them arrive before the first block.
   */
  clock?: () => number
  /**
   * From when on it is heard, in seconds. Until then nothing is worked out, which takes next to
   * no time: every call, start and end comes when it is due, and what makes sound by itself is
   * where it would be. Only what rings on in a filter, an echo or a room from before is not there.
   */
  heardFrom?: number
  /** The thread is given back this often, in ms. 0 renders in one go. */
  sliceMs?: number
  /** Ends the render, which then rejects with the signal's reason. */
  signal?: AbortSignal
  /** Told how much is done, from 0 to 1, each time the thread is given back. */
  onProgress?: (done: number) => void
  /** Reads a worklet's script. By default it is read as every file of the library is (`readAsset`). */
  readText?: (url: string) => Promise<string>
  /** Reads a sound file, at the context's rate. Without it, `decodeAudioData` rejects. */
  decode?: (data: ArrayBuffer, sampleRate: number) => Promise<HeadlessBuffer>
}

async function assetText(url: string): Promise<string> {
  return new TextDecoder().decode(await readAsset(url))
}

function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

class DestinationNode extends HeadlessNode {
  readonly maxChannelCount: number
  /** What it was given in the block at hand, in the channels that are rendered. */
  heard: readonly Float32Array[] = []

  constructor(context: HeadlessContext, channels: number) {
    super(context, {
      inputs: 1,
      outputs: 0,
      channelCount: channels,
      channelCountMode: 'explicit',
    })
    this.maxChannelCount = channels
  }

  process(): void {
    const { channels, count, silent } = this.inputs[0]
    this.heard = channels
    if (silent || count === this.maxChannelCount) return
    // It was told to count another number: what it counted is mixed once more.
    const mixed = Array.from({ length: this.maxChannelCount }, () => new Float32Array(BLOCK_FRAMES))
    addMixed(channels, count, mixed, this.maxChannelCount, 'speakers')
    this.heard = mixed
  }
}

/** A message on its way to a worklet. */
interface Letter {
  frame: number
  deliver: () => void
}

/** Where a render is: being set up, at work, waiting at a `suspend`, or done. */
type Stage = 'setup' | 'running' | 'held' | 'over'

export class HeadlessContext extends EventTarget implements WorkletHost {
  readonly sampleRate: number
  readonly length: number
  readonly destination: DestinationNode
  readonly audioWorklet: HeadlessWorklet
  readonly baseLatency = 0
  readonly outputLatency = 0
  currentFrame = 0

  private readonly options: HeadlessContextOptions
  private stage: Stage = 'setup'
  /** True from the start of a block until what waited for its end is done. */
  private inBlock = false
  private failure: Error | undefined

  /** Nodes that work whether or not anything hears them, in the order they were made. */
  private readonly kept = new Set<HeadlessNode>()
  private order: readonly HeadlessNode[] = []
  private changed = true

  /** What was posted to worklets and has not arrived, by when it does. */
  private letters: Letter[] = []
  private tasks: (() => void)[] = []
  private flushing = false
  /** How often what was posted between two blocks was handed over. */
  private rounds = 0

  private readonly holds = new Map<number, () => void>()
  private goOn: (() => void) | undefined

  constructor(options: HeadlessContextOptions) {
    super()
    const { numberOfChannels, length, sampleRate } = options
    const whole = Number.isInteger(numberOfChannels) && Number.isInteger(length)
    if (!(whole && length > 0 && numberOfChannels > 0 && sampleRate > 0)) {
      throw new DOMException(
        `a render needs a channel, a frame and a rate, got ${numberOfChannels} channels of ${length} frames at ${sampleRate} Hz`,
        'NotSupportedError',
      )
    }
    this.options = options
    this.sampleRate = sampleRate
    this.length = length
    this.audioWorklet = new HeadlessWorklet(sampleRate, options.readText ?? assetText)
    this.destination = new DestinationNode(this, numberOfChannels)
    setWorkletNodeConstructor(
      asAudioContext(this),
      HeadlessWorkletNode as unknown as WorkletNodeConstructor,
    )
  }

  get currentTime(): number {
    return this.currentFrame / this.sampleRate
  }

  get state(): AudioContextState {
    if (this.stage === 'running') return 'running'
    return this.stage === 'over' ? 'closed' : 'suspended'
  }

  // ---------------------------------------------------------------- what makes nodes

  createBuffer(numberOfChannels: number, length: number, sampleRate: number): HeadlessBuffer {
    return new HeadlessBuffer({ numberOfChannels, length, sampleRate })
  }

  createBufferSource(): BufferSourceNode {
    return new BufferSourceNode(this)
  }

  createOscillator(): OscillatorNode {
    return new OscillatorNode(this)
  }

  createConstantSource(): ConstantSourceNode {
    return new ConstantSourceNode(this)
  }

  createGain(): GainNode {
    return new GainNode(this)
  }

  createStereoPanner(): StereoPannerNode {
    return new StereoPannerNode(this)
  }

  createBiquadFilter(): BiquadFilterNode {
    return new BiquadFilterNode(this)
  }

  createDelay(maxDelayTime?: number): DelayNode {
    return new DelayNode(this, maxDelayTime)
  }

  createWaveShaper(): WaveShaperNode {
    return new WaveShaperNode(this)
  }

  createConvolver(): ConvolverNode {
    return new ConvolverNode(this)
  }

  createDynamicsCompressor(): DynamicsCompressorNode {
    return new DynamicsCompressorNode(this)
  }

  createChannelSplitter(numberOfOutputs = 6): ChannelSplitterNode {
    return new ChannelSplitterNode(this, numberOfOutputs)
  }

  createChannelMerger(numberOfInputs = 6): ChannelMergerNode {
    return new ChannelMergerNode(this, numberOfInputs)
  }

  createAnalyser(): AnalyserNode {
    const node = new AnalyserNode(this)
    this.kept.add(node)
    return node
  }

  createMediaElementSource(): never {
    throw new DOMException(
      'a media element plays in real time and cannot be rendered: play a buffer instead',
      'NotSupportedError',
    )
  }

  createMediaStreamSource(): never {
    throw new DOMException(
      'a live stream cannot be rendered: play a buffer instead',
      'NotSupportedError',
    )
  }

  async decodeAudioData(data: ArrayBuffer): Promise<HeadlessBuffer> {
    const { decode } = this.options
    if (decode === undefined) {
      throw new DOMException('this context was given nothing to decode with', 'NotSupportedError')
    }
    return decode(data, this.sampleRate)
  }

  // ---------------------------------------------------------------- what nodes ask of it

  graphChanged(): void {
    this.changed = true
  }

  keep(node: HeadlessNode): void {
    this.kept.add(node)
    this.changed = true
  }

  letGo(node: HeadlessNode): void {
    this.kept.delete(node)
    this.changed = true
  }

  afterBlock(task: () => void): void {
    this.tasks.push(task)
    this.flushSoon()
  }

  beforeBlock(task: () => void): void {
    const { clock } = this.options
    const frame =
      this.stage === 'setup' && clock !== undefined
        ? frameAtOrAfter(Math.max(0, clock()), this.sampleRate)
        : this.currentFrame
    const { letters } = this
    let at = letters.length
    while (at > 0 && letters[at - 1].frame > frame) at -= 1
    letters.splice(at, 0, { frame, deliver: task })
    this.flushSoon()
  }

  fail(error: Error): void {
    this.failure ??= error
  }

  // ---------------------------------------------------------------- the render

  async startRendering(): Promise<HeadlessBuffer> {
    if (this.stage !== 'setup') {
      throw new DOMException('a context is rendered once', 'InvalidStateError')
    }
    this.stage = 'running'
    const { signal } = this.options
    const wake = (): void => this.goOn?.()
    signal?.addEventListener('abort', wake)
    try {
      return await this.render()
    } finally {
      signal?.removeEventListener('abort', wake)
      this.stage = 'over'
      // What was meant for a later time than the end never arrives.
      this.letters = []
      this.order = []
    }
  }

  /** Has the render wait at the first block at or after `time`, until `resume`. */
  suspend(time: number): Promise<void> {
    const block = Math.ceil(Math.round((time * this.sampleRate * 1024) / BLOCK_FRAMES) / 1024)
    const frame = block * BLOCK_FRAMES
    // Where the render waits now, it has stopped already.
    const first = this.stage === 'held' ? this.currentFrame + BLOCK_FRAMES : this.currentFrame
    const taken = this.holds.has(frame)
    if (taken || !(frame >= first && frame < this.length)) {
      const reason = taken ? 'is taken' : 'is past, or after the end'
      return Promise.reject(
        new DOMException(`suspend: the block at ${time} s ${reason}`, 'InvalidStateError'),
      )
    }
    return new Promise((resolve) => this.holds.set(frame, resolve))
  }

  resume(): Promise<void> {
    if (this.stage === 'setup' || this.stage === 'over') {
      return Promise.reject(
        new DOMException('resume: nothing is being rendered', 'InvalidStateError'),
      )
    }
    this.goOn?.()
    return Promise.resolve()
  }

  private async render(): Promise<HeadlessBuffer> {
    const { length, sampleRate, destination } = this
    const { numberOfChannels, sliceMs = SLICE_MS, onProgress } = this.options
    const made = new HeadlessBuffer({ numberOfChannels, length, sampleRate })
    let since = performance.now()
    while (this.currentFrame < length) {
      this.check()
      const reached = this.holds.get(this.currentFrame)
      if (reached !== undefined) {
        await this.hold(reached)
        this.check()
      }
      const from = this.currentFrame
      this.renderBlock()
      if (!destination.inputs[0].silent) {
        const frames = Math.min(BLOCK_FRAMES, length - from)
        for (let c = 0; c < numberOfChannels; c += 1) {
          made.getChannelData(c).set(destination.heard[c].subarray(0, frames), from)
        }
      }
      this.endBlock()
      if (sliceMs > 0 && performance.now() - since > sliceMs) {
        onProgress?.(Math.min(1, this.currentFrame / length))
        await nextTask()
        since = performance.now()
      }
    }
    this.check()
    onProgress?.(1)
    return made
  }

  private check(): void {
    this.options.signal?.throwIfAborted()
    if (this.failure !== undefined) throw this.failure
  }

  /** Waits for `resume`, or for the render to be called off. */
  private async hold(reached: () => void): Promise<void> {
    this.holds.delete(this.currentFrame)
    this.stage = 'held'
    await new Promise<void>((resolve) => {
      this.goOn = resolve
      reached()
    })
    this.goOn = undefined
    this.stage = 'running'
  }

  private renderBlock(): void {
    this.inBlock = true
    this.deliver()
    if (this.changed) this.arrange()
    const { heardFrom = 0 } = this.options
    const isHeard = this.currentFrame + BLOCK_FRAMES > heardFrom * this.sampleRate
    for (const node of this.order) {
      if (!isHeard) {
        node.pass()
        continue
      }
      for (const input of node.inputs) input.mix()
      node.process()
    }
  }

  private endBlock(): void {
    this.currentFrame += BLOCK_FRAMES
    this.audioWorklet.tell(this.currentFrame)
    this.runTasks()
    this.inBlock = false
  }

  // ---------------------------------------------------------------- messages and events

  /** Delivers every message whose time has come. */
  private deliver(): void {
    const { letters, currentFrame } = this
    let due = 0
    while (due < letters.length && letters[due].frame <= currentFrame) due += 1
    if (due === 0) return
    for (const { deliver } of letters.splice(0, due)) this.run(deliver)
  }

  private runTasks(): void {
    while (this.tasks.length > 0) {
      const { tasks } = this
      this.tasks = []
      for (const task of tasks) this.run(task)
    }
  }

  private run(task: () => void): void {
    try {
      task()
    } catch (error) {
      this.fail(asError(error))
    }
  }

  /** Between two blocks, what is due arrives as soon as the code that posted it is done. */
  private flushSoon(): void {
    if (this.inBlock || this.flushing) return
    this.flushing = true
    const hand = (): void => {
      this.flushing = false
      this.deliver()
      this.runTasks()
    }
    this.rounds += 1
    // Now and then the rest of the program has its turn first: a page and a worklet that answer
    // each other without end would otherwise keep it from everything else.
    if (this.rounds % 1000 === 0) setTimeout(hand, 0)
    else queueMicrotask(hand)
  }

  // ---------------------------------------------------------------- the order of work

  /**
   * Puts the nodes in the order they are worked through: each after what it
   * is fed by, from the destination back, then from every node that is kept.
   * In a loop, the node come to first reads what the last gave one block ago.
   */
  private arrange(): void {
    this.changed = false
    const order: HeadlessNode[] = []
    const open = new Set<HeadlessNode>()
    const done = new Set<HeadlessNode>()
    let looped = false
    const visit = (node: HeadlessNode): void => {
      if (done.has(node)) return
      if (open.has(node)) {
        looped = true
        return
      }
      open.add(node)
      for (const before of feeders(node)) visit(before)
      open.delete(node)
      done.add(node)
      order.push(node)
    }
    visit(this.destination)
    for (const node of this.kept) {
      if (node instanceof HeadlessWorkletNode || isFed(node)) visit(node)
    }
    const mute = looped ? endless(order) : undefined
    if (mute === undefined || mute.size === 0) {
      this.order = order
      return
    }
    for (const node of mute) for (const output of node.outputs) output.quiet()
    this.order = order.filter((node) => !mute.has(node))
  }
}

/** What `node` is fed by: the nodes connected to its inputs, then those that move its parameters. */
function* feeders(node: HeadlessNode): Generator<HeadlessNode> {
  for (const input of node.inputs) for (const source of input.sources) yield source.node
  for (const param of node.params) {
    for (const source of param.sources) if (source instanceof Output) yield source.node
  }
}

function isFed(node: HeadlessNode): boolean {
  return node.inputs.some((input) => input.sources.size > 0)
}

/**
 * The nodes in a loop with no delay in it, which the standard has silent: a
 * sound that fed itself there would have to be known before it is made. Found
 * as the groups that can each reach one another once the delays are left out.
 */
function endless(nodes: readonly HeadlessNode[]): Set<HeadlessNode> {
  const found = new Set<HeadlessNode>()
  const index = new Map<HeadlessNode, number>()
  const path: HeadlessNode[] = []
  const onPath = new Set<HeadlessNode>()
  const visit = (node: HeadlessNode): number => {
    const own = index.size
    index.set(node, own)
    path.push(node)
    onPath.add(node)
    let low = own
    let selfFed = false
    for (const before of feeders(node)) {
      if (before instanceof DelayNode) continue
      if (before === node) selfFed = true
      const seen = index.get(before)
      if (seen === undefined) low = Math.min(low, visit(before))
      else if (onPath.has(before)) low = Math.min(low, seen)
    }
    if (low === own) {
      const group = path.splice(path.indexOf(node))
      for (const member of group) {
        onPath.delete(member)
        if (group.length > 1 || selfFed) found.add(member)
      }
    }
    return low
  }
  for (const node of nodes) {
    if (!(node instanceof DelayNode) && !index.has(node)) visit(node)
  }
  return found
}

/** This context as the engine's types know it: it has what the engine uses of one, and no more. */
export function asAudioContext(context: HeadlessContext): OfflineAudioContext {
  return context as unknown as OfflineAudioContext
}
