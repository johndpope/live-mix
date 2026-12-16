// The output section every track kind shares: input gain → inserts → pan →
// fader → mute/solo gate → destination, plus post-fader sends. Every level
// and pan change is a `setTargetAtTime` approach (5 ms constant by default),
// never a step, so R2 holds for mute, solo and re-routing as well as faders.
//
// A strip creates no nodes until a feature is first used. Phase 0 consumers
// (Breathwork Live's recorded-AudioParam harness) index nodes by creation
// order, so a track with an untouched strip must wire its sources straight to
// the destination exactly as before. The strip therefore owns the track's
// source bookkeeping: tracks connect through `connectSource`, and the first
// use of pan, level, mute, solo, an insert or a send materializes the four
// nodes and re-points every registered source into them. The nodes come up at
// unity and only then ramp, so materializing mid-playback is sample-continuous:
// the panner takes two channels whatever it is fed (`pan.ts`), so a source in
// one channel leaves it at the centre as loud as it reached the destination
// with no strip between.
//
// A render that has not begun is the one place a value is not approached.
// None of its samples is made yet, so there is nothing for a step to click
// in, and an approach from the first sample would leave the head of the file
// on its way: a muted track heard for its first 60 ms. There a level, pan,
// trim, ride or gate given for the start with no time constant of its own
// is written for the first sample, and a shadow or a ride made afterwards
// comes up with it. An approach asked for by its time constant, or for a
// later time, is still one, and so is every move once the render is under way.
//
// Solo is solo-in-place: soloed strips are heard through their normal routing
// (groups, sends, returns) at the main output, and every other strip is muted
// by a ramp on its gate. `SoloInPlace` holds one engine's strips and computes
// the gates from the routing tree: a strip stays open when it is soloed, when
// an ancestor group is soloed (the group's members feed it), when a descendant
// is soloed (the group has to pass the member through), or when it is
// solo-safe (returns by default, so a soloed track keeps its reverb tail).
// An explicit mute always wins over solo.
//
// A ride is a second fader after the first, for a performance that brings
// tracks in and out over the mix without moving it (`setRide`): the fader
// keeps saying what the mix is, and the ride what is being done to it tonight.
// Each named layer is one more gain between the fader and the gate, made when
// it is first moved, so a strip nobody rides has the four nodes it always had.
//
// A strip that would reach the output before the rest can be held back
// (`holdBack`, which `Engine.alignLatency` uses when it counts the sends): a
// delay behind the gate, on the way to the destination alone. What is sent,
// tapped or read from `output` leaves ahead of it, and what leaves through a
// shadow waits as long.

import { LEVEL_RAMP_SECONDS, renderNotBegun, type Bus } from '../buses/Bus'
import { type Device } from '../devices/Device'
import { AlignmentDelay } from '../devices/pdc'
import { Emitter } from '../events'
import { createPan } from '../pan'
import { SendList } from './Send'

/** Anything with a `strip`: `AudioTrack`, `LiveInputTrack`, `ReturnTrack`, `GroupTrack`. */
export interface StripHost {
  readonly name: string
  readonly strip: ChannelStrip
}

/** Something sources can be routed into by its `input` node: a `Bus` or a `GroupTrack`. */
export interface RoutableInput {
  readonly input: AudioNode
  /** Present on group tracks; makes the group part of the solo tree. */
  readonly strip?: ChannelStrip
}

/** Where a strip's output goes: a bus, a group, or a raw node (the terminus). */
export type StripDestination = AudioNode | Bus | RoutableInput

export interface ChannelStripOptions {
  name: string
  destination: StripDestination
  /** Ignore implicit mutes from other strips' solos (returns default to true). */
  soloSafe?: boolean
  /** Time constant for every ramp made through this strip. Default 5 ms. */
  timeConstant?: number
  /** The engine's solo registry; without one, `solo` is a flag with no effect on others. */
  solo?: SoloInPlace
  /** Create the nodes now rather than on first use (groups need a stable summing node). */
  eager?: boolean
  /** Initial fader value. Implies `eager`, since an untouched strip is at unity. */
  level?: number
}

export interface RampOptions {
  /** Audio-clock time the approach starts (default: the context's `currentTime`). */
  at?: number
  /** `setTargetAtTime` time constant in seconds (default: the strip's). */
  timeConstant?: number
}

export interface RideOptions extends RampOptions {
  /** Which ride is moved. Layers multiply; each keeps its own value and its own ramp. Default `'ride'`. */
  layer?: string
  /**
   * Audio-clock time by which the layer is where it was sent. An approach
   * never quite arrives; from this time a second, short one closes what the
   * first left, so a track ridden to 0 is out and not 2% in. Left out, or
   * not after `at`, the approach goes on at its own rate; so does one whose
   * time constant is no longer than the arrival's.
   */
  arriveAt?: number
}

/** The time constant of the short approach that closes a ride at its `arriveAt`. */
export const RIDE_ARRIVAL_TIME_CONSTANT = 0.02

/** The layer `setRide` moves when none is named. */
export const DEFAULT_RIDE_LAYER = 'ride'

/** One ride layer: its gain after the fader, the same gain in every shadow, and what it was last told. */
interface RideLayer {
  readonly node: GainNode
  readonly shadows: Map<ShadowNodes, GainNode>
  value: number
}

/**
 * A shadow's fader and gate, as the strip keeps them, and the delay between
 * the two once the strip is held back.
 */
interface ShadowNodes {
  readonly fader: GainNode
  readonly gate: GainNode
  stage: AlignmentDelay | null
}

/**
 * What changed on a strip (U24: UI subscriptions). `gate` is the implicit
 * mute another strip's solo imposes; `members` fires on a group strip when a
 * child is routed in or out; `routing` on the strip that moved.
 */
export type StripChangeKind =
  | 'inputGain'
  | 'level'
  | 'ride'
  | 'pan'
  | 'mute'
  | 'solo'
  | 'soloSafe'
  | 'gate'
  | 'inserts'
  | 'routing'
  | 'members'
  | 'dispose'

export interface StripChange {
  kind: StripChangeKind
  strip: ChannelStrip
}

export type StripChangeListener = (change: StripChange) => void

interface StripNodes {
  readonly inputGain: GainNode
  readonly panner: StereoPannerNode
  readonly fader: GainNode
  readonly gate: GainNode
}

/**
 * A fader and a gate of their own that move as the strip's do
 * (`ChannelStrip.shadow`): what goes in at `input` comes out of `output` at
 * the strip's level, and silent while the strip is muted.
 */
export interface StripShadow {
  readonly input: GainNode
  readonly output: GainNode
  /** Stops following and takes the two nodes out of the graph. */
  release(): void
}

export class ChannelStrip {
  readonly name: string
  readonly timeConstant: number
  private ctx: BaseAudioContext | null
  private target: StripDestination
  private destinationNode: AudioNode
  private parentStrip: ChannelStrip | null
  private readonly childStrips = new Set<ChannelStrip>()
  private readonly registry: SoloInPlace | null
  private readonly sources = new Set<AudioNode>()
  private readonly insertList: Device[] = []
  private readonly changes = new Emitter<StripChange>()
  private sendList: SendList | null = null
  private nodes: StripNodes | null = null
  /** What the sources are summed into ahead of the strip while the transport plays at another rate (`PitchKeeper`). */
  private keeper: AudioNode | null = null
  // The fader and gate each shadow keeps in step with the strip's.
  private readonly shadows = new Set<ShadowNodes>()
  // The rides, in the order they stand between the fader and the gate.
  private readonly rides = new Map<string, RideLayer>()
  // Nodes that hear the strip's output and every shadow's (`tap`).
  private readonly taps = new Set<AudioNode>()
  // Nodes that hear what goes into the strip (`tapSources`).
  private readonly sourceTaps = new Set<AudioNode>()
  // The delay between the gate and the destination, once the strip was held back.
  private stage: AlignmentDelay | null = null

  private inputGainValue = 1
  private levelValue: number
  private panValue = 0
  private muted = false
  private soloed = false
  private soloSafeFlag: boolean
  private implicitMute = false
  private gateCommand = 1
  private disposed = false

  constructor(ctx: BaseAudioContext | null, options: ChannelStripOptions) {
    this.ctx = ctx
    this.name = options.name
    this.timeConstant = options.timeConstant ?? LEVEL_RAMP_SECONDS
    this.soloSafeFlag = options.soloSafe ?? false
    this.levelValue = Math.max(0, options.level ?? 1)
    this.registry = options.solo ?? null
    this.target = options.destination
    this.destinationNode = resolveInput(options.destination)
    this.parentStrip = resolveParent(options.destination)
    this.parentStrip?.childStrips.add(this)
    this.registry?.register(this)
    if (options.eager || options.level !== undefined) this.materialize()
  }

  // --- Topology ----------------------------------------------------------------

  /** True once the four nodes exist. */
  get materialized(): boolean {
    return this.nodes !== null
  }

  /**
   * Create input gain → panner → fader → gate → destination (three gains and a
   * StereoPanner, in that order) and move every registered source into the
   * input gain. Idempotent; every feature calls it on first use.
   */
  materialize(): this {
    this.ensureNodes()
    return this
  }

  /** Where sources enter. Reading this creates the nodes. */
  get input(): AudioNode {
    return this.ensureNodes().inputGain
  }

  /**
   * The gate, i.e. what feeds the post-fader sends and the destination (by
   * way of a delay once the strip is held back). Creates the nodes.
   */
  get output(): AudioNode {
    return this.ensureNodes().gate
  }

  /** Input trim node. Creates the nodes. */
  get inputGainNode(): GainNode {
    return this.ensureNodes().inputGain
  }

  /** The StereoPanner. Creates the nodes. */
  get panner(): StereoPannerNode {
    return this.ensureNodes().panner
  }

  /** The fader node (its `gain` is the AudioParam a Ducker or a lane targets). Creates the nodes. */
  get fader(): GainNode {
    return this.ensureNodes().fader
  }

  /** The mute/solo gate. Creates the nodes. */
  get gate(): GainNode {
    return this.ensureNodes().gate
  }

  /** The node this strip currently feeds. */
  get destination(): AudioNode {
    return this.destinationNode
  }

  /** What the strip was last routed to (a bus, a group or a node). */
  get destinationTarget(): StripDestination {
    return this.target
  }

  /** The group strip this one feeds, or null when it feeds a bus or a node. */
  get parent(): ChannelStrip | null {
    return this.parentStrip
  }

  /** Strips routed into this one (a group's members). */
  get children(): readonly ChannelStrip[] {
    return [...this.childStrips]
  }

  /** Nodes currently registered through `connectSource`. */
  get sourceNodes(): readonly AudioNode[] {
    return [...this.sources]
  }

  /**
   * Wire a track source into the strip: straight to the destination while the
   * strip has no nodes, into the input gain once it does. Tracks call this
   * instead of `node.connect(destination)`.
   */
  connectSource(node: AudioNode): void {
    this.assertLive()
    this.sources.add(node)
    node.connect(this.sourceEntry())
    if (!this.keeper) for (const tap of this.sourceTaps) node.connect(tap)
  }

  /**
   * Sums every source into `node` before the strip, and `node` into the strip,
   * from now on: a `PitchKeeper` while the transport runs at another rate.
   * `null` connects the sources to the strip again. Sources that connect later
   * go where the others are.
   */
  keepPitch(node: AudioNode | null): void {
    this.assertLive()
    if (node === this.keeper) return
    const from = this.sourceEntry()
    const entry = this.entry()
    if (node) node.connect(entry)
    for (const source of this.sources) {
      source.connect(node ?? entry)
      source.disconnect(from)
    }
    if (this.keeper) this.keeper.disconnect(entry)
    // What hears the strip's input hears the keeper while there is one, as the strip does.
    for (const tap of this.sourceTaps) {
      for (const feeder of this.sourceFeeders()) feeder.disconnect(tap)
      for (const feeder of node ? [node] : this.sources) feeder.connect(tap)
    }
    this.keeper = node
  }

  /** The node summing the sources ahead of the strip, or null while they reach it directly. */
  get keptBy(): AudioNode | null {
    return this.keeper
  }

  /** Drop a source from the bookkeeping after the caller disconnected it. */
  forgetSource(node: AudioNode): void {
    this.sources.delete(node)
  }

  /** Disconnect a source from the strip and forget it. */
  disconnectSource(node: AudioNode): void {
    if (!this.sources.delete(node)) return
    try {
      node.disconnect(this.sourceEntry())
      if (!this.keeper) for (const tap of this.sourceTaps) node.disconnect(tap)
    } catch {
      // Already disconnected by the caller; nothing to undo.
    }
  }

  /**
   * Let `node` hear what the track plays before the strip does anything to
   * it: every source wired through `connectSource`, now or later, or the
   * keeper they are summed into while there is one. The strip's trim,
   * inserts, pan, level, mute and solo are all after it, and so is a move of
   * the strip to another destination. Creates no strip nodes. The node hears
   * the track until the strip is disposed.
   */
  tapSources(node: AudioNode): void {
    this.assertLive()
    if (this.sourceTaps.has(node)) return
    this.sourceTaps.add(node)
    for (const feeder of this.sourceFeeders()) feeder.connect(node)
  }

  /**
   * Re-point the strip at a new bus, group or node. Sample-continuous when the
   * new path is at unity: the graph swap lands on one render quantum. Refuses
   * to route a group into its own subtree.
   */
  connectTo(destination: StripDestination): void {
    this.assertLive()
    const parent = resolveParent(destination)
    for (let strip = parent; strip; strip = strip.parentStrip) {
      if (strip === this) {
        throw new Error(`live-mix: routing "${this.name}" into its own subtree would loop`)
      }
    }
    const node = resolveInput(destination)
    if (this.nodes) {
      const last = this.stage?.output ?? this.nodes.gate
      last.disconnect(this.destinationNode)
      last.connect(node)
    } else {
      for (const source of this.keeper ? [this.keeper] : this.sources) {
        source.disconnect(this.destinationNode)
        source.connect(node)
      }
    }
    const previousParent = this.parentStrip
    previousParent?.childStrips.delete(this)
    this.target = destination
    this.destinationNode = node
    this.parentStrip = parent
    parent?.childStrips.add(this)
    this.registry?.refresh()
    this.changed('routing')
    if (previousParent !== parent) {
      previousParent?.changed('members')
      parent?.changed('members')
    }
  }

  // --- Levels and pan ------------------------------------------------------------

  /** Last commanded input trim (linear). */
  get inputGain(): number {
    return this.inputGainValue
  }

  /** Ramp the input trim (clamped at 0). */
  setInputGain(value: number, options: RampOptions = {}): void {
    const { inputGain } = this.ensureNodes()
    this.inputGainValue = Math.max(0, value)
    this.ramp(inputGain.gain, this.inputGainValue, options)
    this.changed('inputGain')
  }

  /** Last commanded fader value (linear). */
  get level(): number {
    return this.levelValue
  }

  /** Ramp the fader (clamped at 0). */
  setLevel(value: number, options: RampOptions = {}): void {
    const { fader } = this.ensureNodes()
    this.levelValue = Math.max(0, value)
    this.ramp(fader.gain, this.levelValue, options)
    this.changed('level')
  }

  /** Last commanded pan, −1 (left) … 1 (right). */
  get pan(): number {
    return this.panValue
  }

  /** Ramp the pan (clamped to ±1). */
  setPan(value: number, options: RampOptions = {}): void {
    const { panner } = this.ensureNodes()
    this.panValue = Math.min(1, Math.max(-1, value))
    this.ramp(panner.pan, this.panValue, options)
    this.changed('pan')
  }

  /**
   * Last commanded ride of a layer (linear). A layer never moved is at 1,
   * which is the mix as it stands.
   */
  ride(layer: string = DEFAULT_RIDE_LAYER): number {
    return this.rides.get(layer)?.value ?? 1
  }

  /** The layers that have been moved, in the order they stand after the fader. */
  get rideLayers(): readonly string[] {
    return [...this.rides.keys()]
  }

  /** A layer's gain node, or null until the layer is first moved. Reading it creates nothing. */
  rideNode(layer: string = DEFAULT_RIDE_LAYER): GainNode | null {
    return this.rides.get(layer)?.node ?? null
  }

  /**
   * Ramp a ride (clamped at 0): a gain after the fader that multiplies what
   * the fader lets through, so 0 takes the track out and 1 leaves the mix as
   * it is. Sends and shadows follow it as they follow the fader. `level`
   * does not change, and a later `setLevel` does not disturb a ride in
   * flight: the two are separate gains. An approach already scheduled for
   * later on this layer is dropped for the new one, so the last word wins
   * whatever order the two were to start in. With `arriveAt` the layer is at
   * its value by then. The first move of a layer makes its node; the strip's
   * own nodes are made with it.
   */
  setRide(value: number, options: RideOptions = {}): void {
    const layer = this.rideLayer(options.layer ?? DEFAULT_RIDE_LAYER)
    layer.value = Math.max(0, value)
    const now = this.context().currentTime
    for (const param of [
      layer.node.gain,
      ...[...layer.shadows.values()].map((node) => node.gain),
    ]) {
      param.cancelScheduledValues(now)
      this.approach(param, layer.value, options)
      this.arrive(param, layer.value, options)
    }
    this.changed('ride')
  }

  // --- Mute and solo -------------------------------------------------------------

  get mute(): boolean {
    return this.muted
  }

  /** Explicit mute: the gate ramps to 0 and back. Wins over any solo. */
  set mute(value: boolean) {
    this.setMute(value)
  }

  setMute(value: boolean, options: RampOptions = {}): void {
    if (this.muted === value) return
    this.muted = value
    this.updateGate(options)
    this.changed('mute')
  }

  get solo(): boolean {
    return this.soloed
  }

  /** Solo-in-place through the registry: every other non-safe strip is muted. */
  set solo(value: boolean) {
    this.setSolo(value)
  }

  setSolo(value: boolean, options: RampOptions = {}): void {
    if (this.soloed === value) return
    this.soloed = value
    this.registry?.refresh(options)
    this.changed('solo')
  }

  get soloSafe(): boolean {
    return this.soloSafeFlag
  }

  /** Solo-safe strips ignore other strips' solos (returns default to true). */
  set soloSafe(value: boolean) {
    if (this.soloSafeFlag === value) return
    this.soloSafeFlag = value
    this.registry?.refresh()
    this.changed('soloSafe')
  }

  /** True when another strip's solo is muting this one. */
  get implicitlyMuted(): boolean {
    return this.implicitMute
  }

  /** Not muted, explicitly or by a solo elsewhere. */
  get audible(): boolean {
    return !this.muted && !this.implicitMute
  }

  /** The registry's verdict for this strip; not for callers. */
  applySoloGate(open: boolean, options: RampOptions = {}): void {
    if (this.implicitMute === !open) return
    this.implicitMute = !open
    this.updateGate(options)
    this.changed('gate')
  }

  /**
   * A second fader and gate, for sound of this track that reaches the output
   * some other way than through the strip (a room it shares with other
   * tracks, `SharedSpace`) and still has to follow the track's level, mute
   * and solo. They start where the strip's stand and take every ramp
   * `setLevel`, `mute` and a solo give them from then on, at the same moment
   * and the same speed, the gate as much later as the strip is held back
   * (`holdBack`). A ramp written straight onto `fader.gain` (a ducker, a lane
   * on the strip's level) is not followed. Creates no strip nodes.
   */
  shadow(): StripShadow {
    this.assertLive()
    const ctx = this.context()
    const fader = ctx.createGain()
    const gate = ctx.createGain()
    // Partway through a ramp the nodes say where they are; from there the same approach lands with them.
    // Before a render begins they do not yet say what they were given, and the approach is that write again.
    fader.gain.value = this.nodes?.fader.gain.value ?? this.levelValue
    gate.gain.value = this.nodes?.gate.gain.value ?? this.gateCommand
    if (fader.gain.value !== this.levelValue) this.approach(fader.gain, this.levelValue, {})
    if (gate.gain.value !== this.gateCommand) {
      this.approach(gate.gain, this.gateCommand, {}, this.heldBackSamples)
    }
    const pair: ShadowNodes = { fader, gate, stage: null }
    let tail: GainNode = fader
    for (const layer of this.rides.values()) {
      const ride = this.shadowRide(layer)
      layer.shadows.set(pair, ride)
      tail.connect(ride)
      tail = ride
    }
    tail.connect(gate)
    for (const tap of this.taps) gate.connect(tap)
    this.shadows.add(pair)
    this.holdShadow(pair)
    return {
      input: fader,
      output: gate,
      release: () => {
        if (!this.shadows.delete(pair)) return
        try {
          fader.disconnect()
          for (const layer of this.rides.values()) {
            layer.shadows.get(pair)?.disconnect()
            layer.shadows.delete(pair)
          }
          pair.stage?.dispose()
          gate.disconnect()
        } catch {
          // Context may already be closed; ignore.
        }
      },
    }
  }

  /**
   * Let `node` hear all the track puts out at its level: the strip's output,
   * and whatever leaves through a shadow, now or later. A meter on a track
   * that shares its room (`SharedSpace`) then still moves with what the
   * track sends there, though not with the room's tail. Creates the strip's
   * nodes. Returns the function that takes the node off again.
   */
  tap(node: AudioNode): () => void {
    const output = this.output
    output.connect(node)
    for (const shadow of this.shadows) shadow.gate.connect(node)
    this.taps.add(node)
    return () => {
      if (!this.taps.delete(node)) return
      try {
        output.disconnect(node)
        for (const shadow of this.shadows) shadow.gate.disconnect(node)
      } catch {
        // The strip may be disposed already.
      }
    }
  }

  /**
   * Holds the strip's sound back by `samples` on its way to the destination,
   * behind the gate, where its sends and whatever reads `output` have left.
   * What leaves through a shadow is held back as long. The engine says how
   * long, so that the strip reaches the output with the rest
   * (`Engine.alignLatency` with `sends`); not for callers. Makes nothing
   * until there is something to wait for.
   */
  holdBack(samples: number): void {
    this.assertLive()
    if (!this.stage && samples === 0) return
    if (!this.stage) {
      const { gate } = this.ensureNodes()
      this.stage = new AlignmentDelay(this.context())
      gate.disconnect(this.destinationNode)
      gate.connect(this.stage.input)
      this.stage.output.connect(this.destinationNode)
    }
    this.stage.setDelaySamples(samples)
    for (const shadow of this.shadows) this.holdShadow(shadow)
  }

  /** What the strip is held back by on its way to the destination (`holdBack`). */
  get heldBackSamples(): number {
    return this.stage?.delaySamples ?? 0
  }

  /** True when the strip has a post-fader send. Reading it creates nothing. */
  get hasSends(): boolean {
    return (this.sendList?.all().length ?? 0) > 0
  }

  /**
   * Subscribe to level, pan, mute/solo, gate, insert, routing and membership
   * changes (everything a mixer view draws). Returns the unsubscribe function.
   */
  onChange(listener: StripChangeListener): () => void {
    return this.changes.subscribe(listener)
  }

  // --- Inserts (between input gain and pan) ----------------------------------------

  get inserts(): readonly Device[] {
    return this.insertList
  }

  /** Append a device after the input gain (and any earlier inserts), before the pan. */
  addInsert(device: Device): void {
    this.assertLive()
    if (this.insertList.includes(device)) return
    const { panner } = this.ensureNodes()
    const before = this.insertTail()
    before.disconnect(panner)
    let fed = false
    try {
      before.connect(device.input)
      fed = true
      device.output.connect(panner)
    } catch (error) {
      // A device that cannot be wired (one of another context) must not cost
      // the strip its signal: the chain is closed again as it was.
      if (fed) before.disconnect(device.input)
      before.connect(panner)
      throw error
    }
    this.insertList.push(device)
    this.changed('inserts')
  }

  /** Remove a device and reconnect around it (does not dispose it). */
  removeInsert(device: Device): void {
    this.assertLive()
    const index = this.insertList.indexOf(device)
    if (index === -1) return
    const { inputGain, panner } = this.ensureNodes()
    const before = index === 0 ? inputGain : this.insertList[index - 1].output
    const after = this.insertList[index + 1]?.input ?? panner
    // A device disposed before it is taken out has let go of its own
    // connections, and a node throws when told to let go of one it does not
    // feed. The chain is closed around the device all the same.
    try {
      before.disconnect(device.input)
    } catch {
      // The device before it was disposed first.
    }
    try {
      device.output.disconnect(after)
    } catch {
      // This one was.
    }
    this.insertList.splice(index, 1)
    before.connect(after)
    this.changed('inserts')
  }

  // --- Sends (post-fader, post-gate: muted with the strip) ---------------------------

  /** Post-fader sends. Adding one creates the nodes. */
  get sends(): SendList {
    this.sendList ??= new SendList(this.context(), () => this.gate)
    return this.sendList
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    const parent = this.parentStrip
    parent?.childStrips.delete(this)
    this.parentStrip = null
    this.registry?.unregister(this)
    this.sendList?.dispose()
    for (const shadow of this.shadows) {
      try {
        shadow.fader.disconnect()
        shadow.stage?.dispose()
        shadow.gate.disconnect()
      } catch {
        // Context may already be closed; ignore.
      }
    }
    this.shadows.clear()
    this.taps.clear()
    for (const tap of this.sourceTaps) {
      for (const feeder of this.sourceFeeders()) {
        try {
          feeder.disconnect(tap)
        } catch {
          // A source the track disconnected first; nothing to undo.
        }
      }
    }
    this.sourceTaps.clear()
    try {
      this.nodes?.inputGain.disconnect()
      for (const device of this.insertList) device.output.disconnect()
      this.nodes?.panner.disconnect()
      this.nodes?.fader.disconnect()
      for (const layer of this.rides.values()) {
        layer.node.disconnect()
        for (const node of layer.shadows.values()) node.disconnect()
      }
      this.nodes?.gate.disconnect()
      this.stage?.dispose()
    } catch {
      // Context may already be closed; ignore.
    }
    this.rides.clear()
    this.nodes = null
    this.stage = null
    this.insertList.length = 0
    this.sources.clear()
    this.changed('dispose')
    this.changes.clear()
    parent?.changed('members')
  }

  // --- Internals -------------------------------------------------------------------

  private changed(kind: StripChangeKind): void {
    this.changes.emit({ kind, strip: this })
  }

  private updateGate(options: RampOptions): void {
    const command = this.muted || this.implicitMute ? 0 : 1
    if (command === this.gateCommand) return
    // An open strip without nodes is already transparent.
    if (command === 1 && !this.nodes) {
      this.gateCommand = 1
      return
    }
    const { gate } = this.ensureNodes()
    this.gateCommand = command
    this.ramp(gate.gain, command, options)
  }

  private ramp(param: AudioParam, value: number, options: RampOptions): void {
    this.approach(param, value, options)
    if (this.shadows.size === 0 || !this.nodes) return
    const { fader, gate } = this.nodes
    if (param !== fader.gain && param !== gate.gain) return
    for (const shadow of this.shadows) {
      if (param === fader.gain) this.approach(shadow.fader.gain, value, options)
      else this.approach(shadow.gate.gain, value, options, this.heldBackSamples)
    }
  }

  /** The approach to `value`, begun `later` samples after it was asked for. */
  private approach(param: AudioParam, value: number, options: RampOptions, later = 0): void {
    const ctx = this.context()
    const at = options.at ?? ctx.currentTime
    // Before a render begins the value is where it starts, with nothing to ease from.
    if (at <= 0 && options.timeConstant === undefined && renderNotBegun(ctx)) {
      param.setValueAtTime(value, 0)
      return
    }
    const from = at + later / ctx.sampleRate
    param.setTargetAtTime(value, from, options.timeConstant ?? this.timeConstant)
  }

  /** From `arriveAt` on, the rest of the way at once (see `RideOptions.arriveAt`). */
  private arrive(param: AudioParam, value: number, options: RideOptions): void {
    const from = options.at ?? this.context().currentTime
    if (options.arriveAt === undefined || !(options.arriveAt > from)) return
    // An approach as quick as the arrival has nothing left to close.
    if ((options.timeConstant ?? this.timeConstant) <= RIDE_ARRIVAL_TIME_CONSTANT) return
    param.setTargetAtTime(value, options.arriveAt, RIDE_ARRIVAL_TIME_CONSTANT)
  }

  /**
   * The layer's gain, made on first use and put last before the gate, in the
   * strip and in every shadow. It comes up at unity, so making one while the
   * track sounds is sample-continuous.
   */
  private rideLayer(name: string): RideLayer {
    const existing = this.rides.get(name)
    if (existing) return existing
    this.assertLive()
    const { fader, gate } = this.ensureNodes()
    const ctx = this.context()
    const last = [...this.rides.values()].pop()
    const node = ctx.createGain()
    const tail = last?.node ?? fader
    tail.disconnect(gate)
    tail.connect(node)
    node.connect(gate)
    const layer: RideLayer = { node, shadows: new Map(), value: 1 }
    for (const pair of this.shadows) {
      const ride = ctx.createGain()
      const shadowTail = this.shadowTail(pair)
      const next = pair.stage?.input ?? pair.gate
      shadowTail.disconnect(next)
      shadowTail.connect(ride)
      ride.connect(next)
      layer.shadows.set(pair, ride)
    }
    this.rides.set(name, layer)
    return layer
  }

  /** A shadow's copy of a ride layer, standing where the strip's stands now and heading where it heads. */
  private shadowRide(layer: RideLayer): GainNode {
    const ride = this.context().createGain()
    ride.gain.value = layer.node.gain.value
    if (ride.gain.value !== layer.value) this.approach(ride.gain, layer.value, {})
    return ride
  }

  /** The last of a shadow's levels ahead of its gate: its copy of the last ride, else its fader. */
  private shadowTail(shadow: ShadowNodes): GainNode {
    return [...this.rides.values()].pop()?.shadows.get(shadow) ?? shadow.fader
  }

  /**
   * Holds a shadow back as the strip is. The delay goes ahead of the gate,
   * which whoever was given the shadow has wired on as its output. So the
   * gate there moves later by what is held (`ramp`), on the same sound.
   */
  private holdShadow(shadow: ShadowNodes): void {
    if (!shadow.stage && this.heldBackSamples === 0) return
    if (!shadow.stage) {
      const tail = this.shadowTail(shadow)
      shadow.stage = new AlignmentDelay(this.context())
      tail.disconnect(shadow.gate)
      tail.connect(shadow.stage.input)
      shadow.stage.output.connect(shadow.gate)
    }
    shadow.stage.setDelaySamples(this.heldBackSamples)
  }

  private entry(): AudioNode {
    return this.nodes?.inputGain ?? this.destinationNode
  }

  /** Where a source connects: the keeper while there is one, else the strip. */
  private sourceEntry(): AudioNode {
    return this.keeper ?? this.entry()
  }

  /** What feeds the strip's entry: the keeper while there is one, else every source. */
  private sourceFeeders(): Iterable<AudioNode> {
    return this.keeper ? [this.keeper] : this.sources
  }

  private insertTail(): AudioNode {
    const last = this.insertList[this.insertList.length - 1]
    return last ? last.output : this.ensureNodes().inputGain
  }

  private ensureNodes(): StripNodes {
    if (this.nodes) return this.nodes
    this.assertLive()
    const ctx = this.context()
    const inputGain = ctx.createGain()
    const panner = createPan(ctx)
    const fader = ctx.createGain()
    const gate = ctx.createGain()
    // Only an initial `level` can differ from unity here: every other value
    // is changed by a ramp after the nodes exist.
    if (this.levelValue !== 1) fader.gain.value = this.levelValue
    inputGain.connect(panner)
    panner.connect(fader)
    fader.connect(gate)
    gate.connect(this.destinationNode)
    const nodes: StripNodes = { inputGain, panner, fader, gate }
    this.nodes = nodes
    for (const source of this.keeper ? [this.keeper] : this.sources) {
      source.disconnect(this.destinationNode)
      source.connect(inputGain)
    }
    return nodes
  }

  private context(): BaseAudioContext {
    this.ctx ??= (this.destinationNode as Partial<AudioNode>).context ?? null
    if (!this.ctx) {
      throw new Error(`live-mix: strip "${this.name}" needs an AudioContext to create nodes`)
    }
    return this.ctx
  }

  private assertLive(): void {
    if (this.disposed) throw new Error(`live-mix: strip "${this.name}" is disposed`)
  }
}

/**
 * One engine's solo-in-place state: every strip registers here, and any solo,
 * solo-safe or routing change recomputes which gates are open.
 */
export class SoloInPlace {
  private readonly strips = new Set<ChannelStrip>()

  register(strip: ChannelStrip): void {
    this.strips.add(strip)
    if (this.active) this.refresh()
  }

  unregister(strip: ChannelStrip): void {
    const wasSoloed = strip.solo
    this.strips.delete(strip)
    if (wasSoloed || this.active) this.refresh()
  }

  /** Every registered strip, in registration order. */
  get registered(): readonly ChannelStrip[] {
    return [...this.strips]
  }

  /** The soloed strips. */
  get soloed(): readonly ChannelStrip[] {
    return [...this.strips].filter((strip) => strip.solo)
  }

  /** True when any strip is soloed. */
  get active(): boolean {
    for (const strip of this.strips) if (strip.solo) return true
    return false
  }

  /** Un-solo everything (gates ramp back open). */
  clear(options: RampOptions = {}): void {
    for (const strip of this.strips) if (strip.solo) strip.setSolo(false, options)
  }

  /** Recompute every gate from the current solo flags and routing tree. */
  refresh(options: RampOptions = {}): void {
    const active = this.active
    for (const strip of this.strips) {
      const open =
        !active ||
        strip.soloSafe ||
        strip.solo ||
        hasSoloedAncestor(strip) ||
        hasSoloedDescendant(strip)
      strip.applySoloGate(open, options)
    }
  }
}

function hasSoloedAncestor(strip: ChannelStrip): boolean {
  for (let parent = strip.parent; parent; parent = parent.parent) if (parent.solo) return true
  return false
}

function hasSoloedDescendant(strip: ChannelStrip): boolean {
  for (const child of strip.children) if (child.solo || hasSoloedDescendant(child)) return true
  return false
}

function isRoutable(value: StripDestination): value is Bus | RoutableInput {
  return typeof (value as RoutableInput).input === 'object'
}

/** The node sources connect to for a destination: a bus's or group's `input`, or the node itself. */
export function resolveInput(destination: StripDestination): AudioNode {
  return isRoutable(destination) ? destination.input : destination
}

function resolveParent(destination: StripDestination): ChannelStrip | null {
  return isRoutable(destination) ? ((destination as RoutableInput).strip ?? null) : null
}
