// Audio worklets: scripts whose processors work on each block as it is made.
//
// A browser runs them on a thread of their own, and what the page posts to
// one arrives when it arrives. Here they run in the middle of the render: a
// message reaches its processor before a block begins and an answer leaves
// after one has ended, always the same block, so two renders are equal.
//
// A script speaks of what surrounds it (`registerProcessor`, `sampleRate`,
// `currentFrame`) as if it were global. It is handed them as its own, so
// nothing is put on the global object and two contexts cannot see each
// other's.

import { HeadlessNode, type NodeHost, type Input } from './node'
import { BLOCK_FRAMES, type HeadlessParam } from './param'

/** What a worklet node needs of its context beside what every node does. */
export interface WorkletHost extends NodeHost {
  readonly audioWorklet: HeadlessWorklet
  /** Has `task` run before the first block at or after the time it is for whoever asks. */
  beforeBlock(task: () => void): void
  /** Keeps `node` at work whether or not anything hears it. */
  keep(node: HeadlessNode): void
  /** Takes `node` off the work: it has ended. */
  letGo(node: HeadlessNode): void
  /** Ends the render with `error`. */
  fail(error: Error): void
}

/** One end of the line between a node and its processor, as the standard's `MessagePort`. */
export class HeadlessPort extends EventTarget {
  /** The other end. */
  private other: HeadlessPort | undefined
  private handler: ((event: MessageEvent) => void) | null = null
  private started = false
  private closed = false
  /** What arrived before anyone listened. */
  private waiting: unknown[] = []

  /** @param send has a task run when what is posted at this end should arrive at the other. */
  private constructor(private readonly send: (task: () => void) => void) {
    super()
  }

  /** The node's end, and its processor's. */
  static pair(host: WorkletHost): [HeadlessPort, HeadlessPort] {
    const node = new HeadlessPort((task) => host.beforeBlock(task))
    const processor = new HeadlessPort((task) => host.afterBlock(task))
    node.other = processor
    processor.other = node
    return [node, processor]
  }

  get onmessage(): ((event: MessageEvent) => void) | null {
    return this.handler
  }

  set onmessage(handler: ((event: MessageEvent) => void) | null) {
    this.handler = handler
    this.start()
  }

  postMessage(message: unknown, options?: Transferable[] | StructuredSerializeOptions): void {
    const transfer = Array.isArray(options) ? options : options?.transfer
    const data: unknown = structuredClone(message, transfer && { transfer })
    const { other } = this
    if (!this.closed && other !== undefined) this.send(() => other.receive(data))
  }

  start(): void {
    if (this.started) return
    this.started = true
    if (this.waiting.length === 0) return
    const letters = this.waiting
    this.waiting = []
    this.send(() => {
      for (const data of letters) this.receive(data)
    })
  }

  /** Nothing arrives at this end from here on. What it has posted still does at the other. */
  close(): void {
    this.closed = true
  }

  private receive(data: unknown): void {
    if (this.closed) return
    if (!this.started) {
      this.waiting.push(data)
      return
    }
    const event = new MessageEvent('message', { data })
    this.handler?.(event)
    this.dispatchEvent(event)
  }
}

interface Processor {
  readonly port: HeadlessPort
  /** Anything that counts as false ends the node. */
  process(
    inputs: readonly Float32Array[][],
    outputs: readonly Float32Array[][],
    parameters: Readonly<Record<string, Float32Array>>,
  ): unknown
}

interface ParameterDescriptor {
  name: string
  defaultValue?: number
  minValue?: number
  maxValue?: number
  automationRate?: AutomationRate
}

interface ProcessorClass {
  new (options: AudioWorkletNodeOptions): Processor
  readonly parameterDescriptors?: readonly ParameterDescriptor[]
}

/** The port of the processor that is being made. */
let portInHand: HeadlessPort | undefined

/** What every processor extends: the `AudioWorkletProcessor` of a script. */
class ProcessorBase {
  readonly port: HeadlessPort

  constructor() {
    if (portInHand === undefined) throw new TypeError('a processor is made by its node')
    this.port = portInHand
    portInHand = undefined
  }
}

/** A script made ready to run: called once for each context, it answers with how to tell it the frame. */
type Script = (
  registerProcessor: (name: string, processor: ProcessorClass) => void,
  AudioWorkletProcessor: typeof ProcessorBase,
  sampleRate: number,
) => (frame: number) => void

/** Every script made ready so far, by its text: a render after the first has nothing left to read. */
const scripts = new Map<string, Script>()

function scriptOf(text: string, address: string): Script {
  let script = scripts.get(text)
  if (script === undefined) {
    const body = [
      "'use strict'",
      'let currentFrame = 0',
      'let currentTime = 0',
      ';(() => {',
      text,
      '})()',
      'return (frame) => {',
      '  currentFrame = frame',
      '  currentTime = frame / sampleRate',
      '}',
      `//# sourceURL=${address.replace(/\s/g, '%20')}`,
    ].join('\n')
    // Running a script the host chose is what `addModule` is for.
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    script = new Function(
      'registerProcessor',
      'AudioWorkletProcessor',
      'sampleRate',
      body,
    ) as unknown as Script
    scripts.set(text, script)
  }
  return script
}

/** The scripts of one context and the processors they registered: its `audioWorklet`. */
export class HeadlessWorklet {
  private readonly processors = new Map<string, ProcessorClass>()
  private readonly modules = new Map<string, Promise<void>>()
  private readonly clocks: ((frame: number) => void)[] = []
  private frame = 0

  constructor(
    private readonly sampleRate: number,
    private readonly readText: (url: string) => Promise<string>,
  ) {}

  addModule(url: string | URL): Promise<void> {
    const address = String(url)
    const added = this.modules.get(address)
    if (added !== undefined) return added
    const module = this.readText(address).then((text) => {
      const script = scriptOf(text, address)
      const tell = script(
        (name, processor) => this.register(name, processor),
        ProcessorBase,
        this.sampleRate,
      )
      tell(this.frame)
      this.clocks.push(tell)
    })
    this.modules.set(address, module)
    return module
  }

  /** Tells every script the frame the next block begins at. */
  tell(frame: number): void {
    this.frame = frame
    for (const clock of this.clocks) clock(frame)
  }

  /** The class registered as `name`. */
  find(name: string): ProcessorClass {
    const processor = this.processors.get(name)
    if (processor === undefined) {
      throw new DOMException(
        `no script added to this context registers a processor "${name}"`,
        'InvalidStateError',
      )
    }
    return processor
  }

  private register(name: string, processor: ProcessorClass): void {
    if (name === '') throw new DOMException('a processor needs a name', 'NotSupportedError')
    if (this.processors.has(name)) {
      throw new DOMException(`a processor "${name}" is registered already`, 'NotSupportedError')
    }
    if (typeof processor !== 'function') {
      throw new TypeError(`the processor "${name}" is not a class`)
    }
    this.processors.set(name, processor)
  }
}

/** Dispatched on a node whose processor threw. */
export class ProcessorErrorEvent extends Event {
  readonly message: string

  constructor(readonly error: Error) {
    super('processorerror')
    this.message = error.message
  }
}

/** A parameter as `process` sees it: one value when the block is still, or one for each frame. */
interface SeenParam {
  name: string
  param: HeadlessParam
  still: Float32Array
}

function isSilent(channels: readonly Float32Array[]): boolean {
  for (const channel of channels) {
    for (let i = 0; i < BLOCK_FRAMES; i += 1) if (channel[i] !== 0) return false
  }
  return true
}

export class HeadlessWorkletNode extends HeadlessNode {
  onprocessorerror: ((event: Event) => void) | null = null
  readonly port: HeadlessPort
  readonly parameters: ReadonlyMap<string, HeadlessParam>
  private readonly host: WorkletHost
  private readonly processor: Processor
  private readonly seen: SeenParam[] = []
  private readonly values: Record<string, Float32Array> = {}
  /** What `process` is handed: the channels of each input, copied, for a processor may write on them. */
  private readonly given: Float32Array[][]
  private readonly made: Float32Array[][]
  /** How many channels each output has. `undefined` for as many as come in. */
  private readonly wide: readonly (number | undefined)[]
  private over = false

  constructor(
    context: WorkletHost,
    private readonly name: string,
    options: AudioWorkletNodeOptions = {},
  ) {
    const Processor = context.audioWorklet.find(name)
    const { numberOfInputs = 1, numberOfOutputs = 1, outputChannelCount, parameterData } = options
    super(context, {
      inputs: numberOfInputs,
      outputs: numberOfOutputs,
      channelCount: options.channelCount,
      channelCountMode: options.channelCountMode,
      channelInterpretation: options.channelInterpretation,
    })
    if (outputChannelCount !== undefined && outputChannelCount.length !== numberOfOutputs) {
      throw new DOMException(
        `channel counts for ${outputChannelCount.length} outputs of a node with ${numberOfOutputs}`,
        'IndexSizeError',
      )
    }
    const follows = numberOfInputs === 1 && numberOfOutputs === 1
    this.wide = this.outputs.map((_, i) => outputChannelCount?.[i] ?? (follows ? undefined : 1))
    this.given = this.inputs.map(() => [])
    this.made = this.outputs.map(() => [])
    this.host = context

    const parameters = new Map<string, HeadlessParam>()
    for (const descriptor of Processor.parameterDescriptors ?? []) {
      const param = this.param({
        value: descriptor.defaultValue ?? 0,
        min: descriptor.minValue,
        max: descriptor.maxValue,
        rate: descriptor.automationRate,
      })
      const value = parameterData?.[descriptor.name]
      if (value !== undefined) param.value = value
      parameters.set(descriptor.name, param)
      this.seen.push({ name: descriptor.name, param, still: new Float32Array(1) })
    }
    this.parameters = parameters

    const [port, processorPort] = HeadlessPort.pair(context)
    this.port = port
    portInHand = processorPort
    try {
      this.processor = new Processor(structuredClone(options))
    } finally {
      portInHand = undefined
    }
    context.keep(this)
  }

  process(): void {
    if (this.over) {
      for (const output of this.outputs) output.quiet()
      return
    }
    this.inputs.forEach((input, i) => give(input, this.given[i]))
    this.outputs.forEach((output, i) => {
      const count = this.wide[i] ?? this.inputs[0].count
      const channels = output.write(count)
      if (this.made[i].length !== count) this.made[i] = channels.slice(0, count)
      for (const channel of this.made[i]) channel.fill(0)
    })
    for (const { name, param, still } of this.seen) {
      param.update()
      still[0] = param.first
      this.values[name] = param.constant ? still : param.values
    }

    let goesOn = false
    try {
      goesOn = Boolean(this.processor.process(this.given, this.made, this.values))
    } catch (error) {
      this.broke(error)
    }
    this.outputs.forEach((output, i) => {
      // What is all zeros is passed on as silence, which the nodes after it need not work on.
      if (isSilent(this.made[i])) output.quiet(this.made[i].length)
    })
    if (goesOn) return
    this.over = true
    this.host.letGo(this)
  }

  private broke(error: unknown): void {
    const { currentFrame, sampleRate } = this.host
    const reason = error instanceof Error ? error.message : String(error)
    const failure = new Error(
      `the worklet "${this.name}" broke at ${(currentFrame / sampleRate).toFixed(3)} s: ${reason}`,
      { cause: error },
    )
    for (const channel of this.made.flat()) channel.fill(0)
    this.host.afterBlock(() => {
      const event = new ProcessorErrorEvent(failure)
      this.onprocessorerror?.(event)
      this.dispatchEvent(event)
    })
    this.host.fail(failure)
  }
}

/** Copies an input's block into the arrays a processor reads: none at all when nothing is connected. */
function give(input: Input, channels: Float32Array[]): void {
  const count = input.sources.size === 0 ? 0 : input.count
  while (channels.length < count) channels.push(new Float32Array(BLOCK_FRAMES))
  channels.length = count
  for (let c = 0; c < count; c += 1) {
    if (input.silent) channels[c].fill(0)
    else channels[c].set(input.channels[c])
  }
}
