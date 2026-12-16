// The graph spine. An Engine adopts an existing BaseAudioContext (apps create
// it from a user gesture; the intake path creates it before a session exists),
// owns the OutputRouter and the MasterBus, hands out named buses, and carries
// the injectable clock every component schedules against, plus the one
// Transport and the one Scheduler (U4), the SampleStore and the clip tracks
// (U5), live-input tracks, returns and duckers (U7).
//
// Node creation order is part of the contract (consumers' recorded-AudioParam
// harnesses index nodes by creation order): OutputRouter (stream destination
// in element mode) → master gain → optional master meter → buses in the order
// the app adds them. Track strips (U15) add nodes only when first used;
// groups are explicit and add theirs on creation.

import { Automation, type AutomationOptions } from './automation/Automation'
import { type ModMatrix } from './automation/ModMatrix'
import { MasterBus, type MasterBusOptions } from './buses/MasterBus'
import { Bus } from './buses/Bus'
import { createClock, startLeadSec, type Clock, type ClockOptions } from './clock'
import { Emitter } from './events'
import { OutputRouter, type Heard, type OutputRouterOptions } from './output/OutputRouter'
import { devices as defaultDevices } from './devices'
import {
  AlignmentDelay,
  buildLatencyReport,
  isAlignmentDelay,
  type LatencyPathInput,
  type LatencyReport,
  type LatencySendInput,
  type LatencySource,
} from './devices/pdc'
import { buildSendsReport, holdsForSends } from './devices/pdc-sends'
import { Ducker, type DuckerOptions } from './devices/native/Ducker'
import { type SidechainDucker } from './devices/native/SidechainDucker'
import { WorkletDucker, type WorkletDuckerOptions } from './devices/native/WorkletDucker'
import { type DeviceRegistry } from './devices/registry'
import { AudioTrack, type AudioTrackOptions } from './tracks/AudioTrack'
import { PitchKeeper, type PitchKeeperOptions } from './tracks/PitchKeeper'
import { StretchTrack, type StretchTrackOptions } from './tracks/StretchTrack'
import {
  SoloInPlace,
  resolveInput,
  type ChannelStrip,
  type StripDestination,
  type StripHost,
} from './tracks/ChannelStrip'
import { GroupTrack, type GroupTrackOptions } from './tracks/GroupTrack'
import { InstrumentTrack, type InstrumentTrackOptions } from './tracks/InstrumentTrack'
import { LiveInputTrack, type LiveInputTrackOptions } from './tracks/LiveInputTrack'
import { ReturnTrack, type ReturnTrackOptions } from './tracks/ReturnTrack'
import { type SendList, type SendTarget } from './tracks/Send'
import { SampleRetainer } from './tracks/SampleRetainer'
import { SampleStore, type SampleStoreOptions } from './tracks/SampleStore'
import {
  generateSpaceImpulse,
  resolveSpace,
  sameSpaceImpulse,
  spaceColour,
  type SpaceColour,
  type SpaceOptions,
} from './tracks/space'
import { SharedSpaces } from './tracks/SharedSpace'
import { SpaceKernel, type SpaceKernelOptions } from './tracks/SpaceKernel'
import type { SpaceRoomHost } from './tracks/SpaceRoom'
import { ElementTrack, type ElementTrackOptions } from './sources/ElementTrack'
import { EngineStats, type EngineStatsOptions } from './stats'
import { TempoMap } from './time/TempoMap'
import { type TransportLoop } from './transport/anchor'
import { Scheduler } from './transport/Scheduler'
import { Transport } from './transport/Transport'

export interface EngineOptions extends ClockOptions {
  context: BaseAudioContext
  /** Final-mix routing (direct or iOS element mode). */
  output?: OutputRouterOptions
  /** Master fader initial value and whether to meter the output. */
  master?: MasterBusOptions
  /** Transport loop; defaults to off with no end. */
  loop?: Partial<TransportLoop>
  /** Scheduler timer period in ms (ambient-live 40, Breathwork Live 100). Default 40. */
  tickMs?: number
  /** Sample decoding: fetch implementation and whether to compute peaks. */
  samples?: SampleStoreOptions
  /** Device registry this engine creates devices from; defaults to the shared `devices`. */
  devices?: DeviceRegistry
  /** Automation/modulation control loop: period (default = tickMs) and lane lookahead (default 0.2 s). */
  automation?: Pick<AutomationOptions, 'tickMs' | 'lookaheadSec' | 'modulation'>
  /**
   * Keep decoded samples alive only while a clip needs them (U18). Default
   * on; off for adapters that drive `AudioTrack.play` themselves.
   */
  retainSamples?: boolean
  /** Render-capacity polling for `engine.stats` (glitch counter). */
  stats?: EngineStatsOptions
  /**
   * The room placed clips send into (`Clip.spaceDb`): its decay and colour.
   * One impulse is generated for the engine on first use and every audio
   * track convolves with it, so the tracks sound as if they shared a room.
   * `Engine.setSpace` changes it while the engine runs.
   */
  space?: SpaceOptions
  /**
   * Let the audio tracks whose strip only sets a level send into one room
   * for each destination, instead of a convolver per track (`SharedSpace`).
   * It sounds the same while levels stand still and costs one convolver
   * where it cost one per track; a track that is muted or faded then stops
   * sending and its room rings out, where its own room would be cut with
   * it. Default false: every track convolves for itself.
   */
  sharedSpace?: boolean
  /**
   * Convolve the rooms in the engine's own kernel on the audio thread instead
   * of in a `ConvolverNode` each (`SpaceKernel`): the same sound, for a tenth
   * of the time or less. It is loaded as the engine is made
   * (`Engine.spaceKernelReady`); a room made before it is there is made anew
   * once it is, and what rings in it rings out where it is. It takes a page
   * that is cross-origin isolated and a live context: elsewhere, and where it
   * does not load, the rooms stay the browser's. Default: the browser's.
   */
  spaceKernel?: boolean | SpaceKernelOptions
  /**
   * Every audio track joins clips of one sound that lie end to end, so a
   * clip cut in two sounds as it did whole (`AudioTrackOptions.joinClips`;
   * `addAudioTrack` can say otherwise for one track). Default false: clips
   * are let in and out each by itself.
   */
  joinClips?: boolean
  /**
   * Keep the pitch while the transport runs at another rate: each audio
   * track's voices are summed into a `PitchKeeper` (signalsmith-stretch in
   * its live-input mode) that shifts them back to the pitch they were
   * recorded at, ahead of the track's strip. Made by `preparePitch`, never
   * before; out of the path at rate 1. Left out, a rate is tape's.
   */
  keepPitch?: PitchKeeperOptions
}

export type AddElementTrackOptions = Omit<
  ElementTrackOptions,
  'name' | 'destination' | 'now' | 'scheduler' | 'setTimeoutFn' | 'clearTimeoutFn'
> & {
  /** Where the track's voices connect; defaults to the master. */
  destination?: Bus | AudioNode
}

export type AddLiveInputTrackOptions = Omit<
  LiveInputTrackOptions,
  'name' | 'destination' | 'solo'
> & {
  /** Where the dry signal goes; defaults to the master. */
  destination?: StripDestination
}

export type AddInstrumentTrackOptions = Omit<
  InstrumentTrackOptions,
  'name' | 'destination' | 'context' | 'solo'
> & {
  /** Where the instrument feeds; defaults to the master. */
  destination?: StripDestination
}

export type AddReturnTrackOptions = Omit<
  ReturnTrackOptions,
  'name' | 'destination' | 'context' | 'solo'
> & {
  /** Where the return feeds; defaults to the master. */
  destination?: StripDestination
}

/** The Phase 0 main-thread ducker (default): an analyser poll on the engine clock. */
export type AddDuckerOptions = Omit<DuckerOptions, 'target' | 'clock'> & { mode?: 'legacy' }

/**
 * The audio-thread ducker (U17, opt-in): inserted into the target bus, no
 * timers. The processor must already be registered in the context
 * (`loadDuckerProcessor` from the dsp entry).
 */
export type AddWorkletDuckerOptions = WorkletDuckerOptions & { mode: 'worklet' }

export type AddAudioTrackOptions = Omit<
  AudioTrackOptions,
  'name' | 'destination' | 'samples' | 'now' | 'scheduler' | 'solo' | 'sharedSpaces'
> & {
  /** Where the track's voices connect; defaults to the master. */
  destination?: StripDestination
}

export type AddStretchTrackOptions = Omit<
  StretchTrackOptions,
  | 'name'
  | 'destination'
  | 'samples'
  | 'now'
  | 'scheduler'
  | 'solo'
  | 'tempo'
  | 'setTimeoutFn'
  | 'clearTimeoutFn'
> & {
  /** Where the track's voices connect; defaults to the master. */
  destination?: StripDestination
}

export type AddGroupOptions = Omit<GroupTrackOptions, 'name' | 'destination' | 'solo'> & {
  /** Where the group feeds; defaults to the master. */
  destination?: StripDestination
  /** Tracks (or groups) to route into the new group. */
  members?: readonly StripHost[]
}

/** What kind of mixer object an `EngineChange` is about. */
export type EngineObjectKind =
  | 'track'
  | 'stretch-track'
  | 'element-track'
  | 'live-input'
  | 'instrument'
  | 'return'
  | 'group'
  | 'bus'

/**
 * Structural changes a host lists from (React `useTracks()`, agent snapshots):
 * something was added or removed, or the engine was disposed. Parameter and
 * strip changes are reported by the objects themselves.
 */
export type EngineChange =
  { kind: EngineObjectKind; action: 'added' | 'removed'; name: string } | { kind: 'dispose' }

export type EngineChangeListener = (change: EngineChange) => void

/**
 * I/O latency budget of the running context, in seconds: what a listener
 * hears late relative to the audio clock. Plugin delay inside the graph is a
 * separate matter — see `latencyReport()` / `alignLatency()` (PDC).
 */
export interface IoLatency {
  /** `AudioContext.baseLatency` (0 on offline contexts). */
  baseSec: number
  /** `AudioContext.outputLatency` (0 where unsupported). */
  outputSec: number
  /** Largest reported input latency over the live-input tracks. */
  inputSec: number
  /** `baseSec + outputSec + inputSec`. */
  totalSec: number
  /**
   * What the pitch keepers hold the sound back by while the transport runs at
   * another rate (`EngineOptions.keepPitch`), 0 at rate 1. Part of what a
   * listener hears late, as `baseSec` and `outputSec` are; not in `totalSec`.
   */
  keptSec: number
}

export interface AddBusOptions {
  /** Where the bus feeds; defaults to the master. */
  destination?: StripDestination
  gain?: number
}

export interface AlignLatencyOptions {
  /** Delay live-input tracks too. Default false: monitoring stays undelayed. */
  liveInputs?: boolean
  /**
   * Count what is sent as well, so that what comes back from a return lands
   * with the track it was sent from. A strip then waits behind its gate, so a
   * move of its fader or its mute is heard as much later. Default false.
   */
  sends?: boolean
}

/** A path plus the strip an alignment stage would go into. */
interface LatencyPath extends LatencyPathInput {
  strip?: ChannelStrip
  sends?: readonly LatencySend[]
}

/** A send plus the list that holds it back on its way into its return or bus. */
interface LatencySend extends LatencySendInput {
  list: SendList
  into: SendTarget
}

/**
 * The reference beside the mix, once `setHeard` has made it: what the audio
 * tracks hand their strips, summed and held back as the mix is.
 */
interface Reference {
  /** Every tap ends here. */
  readonly sum: GainNode
  /** Holds the sum back by what the mix arrives late. */
  readonly delay: AlignmentDelay
}

export class Engine {
  readonly context: BaseAudioContext
  readonly clock: Clock
  readonly output: OutputRouter
  readonly master: MasterBus
  readonly transport: Transport
  readonly scheduler: Scheduler
  readonly samples: SampleStore
  /** Device registry (`engine.devices.create(id, { params, preset })`). */
  readonly devices: DeviceRegistry
  /** Automation lanes and the control-rate loop (U19). */
  readonly automation: Automation
  /** Modulation routes (`engine.modulation.map(source, target, depth)`). */
  readonly modulation: ModMatrix
  /** Solo-in-place state across every track, return and group strip. */
  readonly solo = new SoloInPlace()
  /**
   * The session's tempo map (grid, quantised launches, warping). Seconds stay
   * primary: nothing in the engine reads it unless asked. Replace it to change
   * tempo (`TempoMap` is immutable); the score renderer keeps it in step with
   * the document's `tempo`.
   */
  tempo: TempoMap = new TempoMap()
  private readonly changes = new Emitter<EngineChange>()
  /** Glitch counter and render load, where the context reports them (R38). */
  readonly stats: EngineStats
  private readonly busMap = new Map<string, Bus>()
  private readonly trackMap = new Map<string, AudioTrack>()
  private readonly stretchTrackMap = new Map<string, StretchTrack>()
  private readonly retainers = new Map<AudioTrack | StretchTrack, SampleRetainer>()
  private readonly elementTrackMap = new Map<string, ElementTrack>()
  private readonly retainSamples: boolean
  private readonly liveInputMap = new Map<string, LiveInputTrack>()
  private readonly returnMap = new Map<string, ReturnTrack>()
  private readonly instrumentMap = new Map<string, InstrumentTrack>()
  private readonly groupMap = new Map<string, GroupTrack>()
  private readonly duckers = new Set<SidechainDucker>()
  private readonly alignmentDelays = new Map<ChannelStrip, AlignmentDelay>()
  // Whether the last `alignLatency` counted the sends, and the report does.
  private sendsCounted = false
  private reference: Reference | null = null
  private readonly disposeListeners = new Set<() => void>()
  private spaceValue: Required<SpaceOptions>
  private spaceBuffer: AudioBuffer | null = null
  private readonly sharedSpaces: SharedSpaces | null
  private spaceKernel: SpaceKernel | null = null
  private readonly spaceConvolver: Pick<SpaceRoomHost, 'convolver' | 'convolverReady'> = {
    convolver: (impulse) => this.spaceKernel?.make(impulse) ?? null,
    convolverReady: (impulse) => this.spaceKernel?.takes(impulse) ?? false,
  }
  /** Settles once the rooms' kernel is in use, with whether it is (`EngineOptions.spaceKernel`). */
  readonly spaceKernelReady: Promise<boolean>
  private readonly joinClips: boolean
  private disposed = false
  /** The pitch keeper of each audio track, once `preparePitch` made them. */
  private readonly keepers = new Map<AudioTrack, PitchKeeper>()
  private readonly keepPitch: PitchKeeperOptions | null

  constructor(options: EngineOptions) {
    this.context = options.context
    this.spaceValue = resolveSpace(options.space)
    this.clock = createClock(options.context, options)
    this.output = new OutputRouter(options.context, options.output)
    this.master = new MasterBus(options.context, this.output, options.master)
    this.transport = new Transport({
      now: this.clock.now,
      loop: options.loop,
      // On a device a start is pinned far enough ahead to be kept to the frame.
      startLeadSec: () => startLeadSec(options.context),
    })
    this.scheduler = new Scheduler({
      transport: this.transport,
      tickMs: options.tickMs,
      setIntervalFn: this.clock.setIntervalFn,
      clearIntervalFn: this.clock.clearIntervalFn,
    })
    this.samples = new SampleStore(options.context, options.samples)
    this.devices = options.devices ?? defaultDevices
    this.automation = new Automation({
      transport: this.transport,
      clock: this.clock,
      tickMs: options.automation?.tickMs ?? options.tickMs,
      lookaheadSec: options.automation?.lookaheadSec,
      modulation: options.automation?.modulation,
    })
    this.modulation = this.automation.modulation
    this.retainSamples = options.retainSamples ?? true
    this.stats = new EngineStats(options.context, options.stats)
    this.joinClips = options.joinClips ?? false
    this.sharedSpaces = options.sharedSpace
      ? new SharedSpaces(options.context, {
          settings: () => ({ impulse: this.spaceImpulse(), ...this.spaceColour() }),
          ...this.spaceConvolver,
        })
      : null
    this.spaceKernelReady = options.spaceKernel
      ? this.loadSpaceKernel(options.spaceKernel === true ? {} : options.spaceKernel)
      : Promise.resolve(false)
    this.keepPitch = options.keepPitch ?? null
    // After the scheduler's own listener: the voices are retimed, then the keepers take the new rate.
    this.transport.onChange((change) => {
      if (change.reason === 'rate') this.keepAt(this.transport.rate)
    })
  }

  /**
   * Makes a pitch keeper for every audio track that has none, so that a rate
   * set next is heard at the pitch it was recorded at. Async (a worklet and
   * its WASM): await it before `transport.setRate`, or the first moments are
   * tape's. Without `keepPitch` it does nothing. A track added after it plays
   * at tape's pitch until it is called again.
   */
  async preparePitch(): Promise<void> {
    const options = this.keepPitch
    if (!options) return
    const missing = [...this.trackMap.values()].filter((track) => !this.keepers.has(track))
    const made = await Promise.all(missing.map(() => PitchKeeper.make(this.context, options)))
    missing.forEach((track, at) => {
      const keeper = made[at]
      if (this.disposed || !this.trackMap.has(track.name)) return keeper.dispose()
      this.keepers.set(track, keeper)
    })
    this.keepAt(this.transport.rate)
  }

  /** Puts each keeper in the path at a rate that is not 1, at its shift, and takes it out at 1. */
  private keepAt(rate: number): void {
    for (const [track, keeper] of this.keepers) {
      keeper.setRate(rate)
      track.strip.keepPitch(rate === 1 ? null : keeper.node)
    }
  }

  /** Audio-clock seconds through the injected clock. */
  now(): number {
    return this.clock.now()
  }

  /** Create a named summing bus feeding the master (or another bus/node). */
  addBus(name: string, options: AddBusOptions = {}): Bus {
    this.assertLive()
    if (this.busMap.has(name)) throw new Error(`live-mix: bus "${name}" already exists`)
    const destination = resolveInput(options.destination ?? this.master)
    const bus = new Bus(this.context, { name, destination, gain: options.gain })
    this.busMap.set(name, bus)
    this.changed('bus', 'added', name)
    return bus
  }

  bus(name: string): Bus {
    const bus = this.busMap.get(name)
    if (!bus) throw new Error(`live-mix: no bus "${name}"`)
    return bus
  }

  hasBus(name: string): boolean {
    return this.busMap.has(name)
  }

  get buses(): readonly Bus[] {
    return [...this.busMap.values()]
  }

  /** Remove and disconnect a bus. */
  removeBus(name: string): void {
    const bus = this.busMap.get(name)
    if (!bus) return
    bus.dispose()
    this.busMap.delete(name)
    this.changed('bus', 'removed', name)
  }

  /**
   * The impulse response of the engine's space (`EngineOptions.space`), made
   * on first use: what every audio track's placed clips are convolved with.
   */
  spaceImpulse(): AudioBuffer {
    this.spaceBuffer ??= generateSpaceImpulse(this.context, this.spaceValue)
    return this.spaceBuffer
  }

  /** The engine's space as it is now, with every setting filled in. */
  get space(): Required<SpaceOptions> {
    return this.spaceValue
  }

  /** What the engine's space does to sound on its way through: its drive and drift. */
  spaceColour(): SpaceColour {
    return spaceColour(this.spaceValue)
  }

  /**
   * Another room for placed clips to send into, from now on: every setting
   * left out is the stock room's. Each audio track that has a room moves its
   * sends over, and what was ringing in the old room rings out there. A new
   * impulse is generated only when a setting it is made from changed; a
   * change of drive or drift alone is taken by the nodes that are there.
   */
  setSpace(options: SpaceOptions = {}): void {
    this.assertLive()
    const next = resolveSpace(options)
    if (!sameSpaceImpulse(this.spaceValue, next)) this.spaceBuffer = null
    this.spaceValue = next
    this.sharedSpaces?.refresh()
    for (const track of this.trackMap.values()) track.refreshSpace()
  }

  private async loadSpaceKernel(options: SpaceKernelOptions): Promise<boolean> {
    const kernel = await SpaceKernel.create(this.context, options).catch(() => null)
    if (!kernel) return false
    if (this.disposed) {
      kernel.dispose()
      return false
    }
    this.spaceKernel = kernel
    // An impulse is made when a clip first sends there, not for this.
    if (this.spaceBuffer) kernel.prepare(this.spaceBuffer)
    this.sharedSpaces?.refresh()
    for (const track of this.trackMap.values()) track.refreshSpace()
    return true
  }

  /** Create a clip track feeding the master (or a bus), registered with the scheduler. */
  addAudioTrack(name: string, options: AddAudioTrackOptions = {}): AudioTrack {
    this.assertLive()
    if (this.trackMap.has(name) || this.stretchTrackMap.has(name)) {
      throw new Error(`live-mix: track "${name}" already exists`)
    }
    const track = new AudioTrack(this.context, {
      spaceImpulse: () => this.spaceImpulse(),
      spaceColour: () => this.spaceColour(),
      spaceConvolver: this.spaceConvolver,
      ...options,
      // A track that says nothing of it, or `undefined`, joins as the engine does.
      joinClips: options.joinClips ?? this.joinClips,
      sharedSpaces: this.sharedSpaces ?? undefined,
      name,
      destination: options.destination ?? this.master,
      solo: this.solo,
      samples: this.samples,
      now: this.clock.now,
    })
    // The retainer registers ahead of the track so a hold exists before the
    // first voice asks for its sample.
    if (this.retainSamples) {
      this.retainers.set(
        track,
        new SampleRetainer({
          samples: this.samples,
          track,
          now: this.clock.now,
          scheduler: this.scheduler,
        }),
      )
    }
    track.attach(this.scheduler)
    this.trackMap.set(name, track)
    this.tapForReference(track)
    this.changed('track', 'added', name)
    return track
  }

  /** The retainer keeping a track's samples decoded, when sample retention is on. */
  retainerFor(track: AudioTrack | StretchTrack): SampleRetainer | undefined {
    return this.retainers.get(track)
  }

  /**
   * A streaming clip track (media elements instead of decoded buffers) for
   * long beds, feeding the master by default and registered with the scheduler.
   */
  addElementTrack(name: string, options: AddElementTrackOptions = {}): ElementTrack {
    this.assertLive()
    if (this.elementTrackMap.has(name)) {
      throw new Error(`live-mix: element track "${name}" already exists`)
    }
    const track = new ElementTrack(this.context, {
      ...options,
      name,
      destination: options.destination ?? this.master,
      now: this.clock.now,
      scheduler: this.scheduler,
      setTimeoutFn: this.clock.setTimeoutFn,
      clearTimeoutFn: this.clock.clearTimeoutFn,
    })
    this.elementTrackMap.set(name, track)
    this.changed('element-track', 'added', name)
    return track
  }

  elementTrack(name: string): ElementTrack {
    const track = this.elementTrackMap.get(name)
    if (!track) throw new Error(`live-mix: no element track "${name}"`)
    return track
  }

  get elementTracks(): readonly ElementTrack[] {
    return [...this.elementTrackMap.values()]
  }

  removeElementTrack(name: string): void {
    const track = this.elementTrackMap.get(name)
    if (!track) return
    track.dispose()
    this.elementTrackMap.delete(name)
    this.changed('element-track', 'removed', name)
  }

  track(name: string): AudioTrack {
    const track = this.trackMap.get(name)
    if (!track) throw new Error(`live-mix: no track "${name}"`)
    return track
  }

  /**
   * A clip track whose voices play through `StretchSource` (warp markers on
   * `engine.tempo`, semitones, loop regions entered anywhere). Needs the
   * `signalsmith-stretch` factory; shares the track namespace with audio tracks.
   */
  addStretchTrack(name: string, options: AddStretchTrackOptions): StretchTrack {
    this.assertLive()
    if (this.trackMap.has(name) || this.stretchTrackMap.has(name)) {
      throw new Error(`live-mix: track "${name}" already exists`)
    }
    const track = new StretchTrack(this.context, {
      ...options,
      name,
      destination: options.destination ?? this.master,
      solo: this.solo,
      samples: this.samples,
      now: this.clock.now,
      tempo: () => this.tempo,
      setTimeoutFn: this.clock.setTimeoutFn,
      clearTimeoutFn: this.clock.clearTimeoutFn,
    })
    // As for audio tracks: the retainer registers ahead of the track so a
    // hold exists before the first stretch node asks for its sample.
    if (this.retainSamples) {
      this.retainers.set(
        track,
        new SampleRetainer({
          samples: this.samples,
          track,
          now: this.clock.now,
          scheduler: this.scheduler,
        }),
      )
    }
    track.attach(this.scheduler)
    this.stretchTrackMap.set(name, track)
    this.tapForReference(track)
    this.changed('stretch-track', 'added', name)
    return track
  }

  stretchTrack(name: string): StretchTrack {
    const track = this.stretchTrackMap.get(name)
    if (!track) throw new Error(`live-mix: no stretch track "${name}"`)
    return track
  }

  get stretchTracks(): readonly StretchTrack[] {
    return [...this.stretchTrackMap.values()]
  }

  removeStretchTrack(name: string): void {
    const track = this.stretchTrackMap.get(name)
    if (!track) return
    this.retainers.get(track)?.dispose()
    this.retainers.delete(track)
    track.dispose()
    this.stretchTrackMap.delete(name)
    this.changed('stretch-track', 'removed', name)
  }

  get tracks(): readonly AudioTrack[] {
    return [...this.trackMap.values()]
  }

  /** Dispose a track: it leaves the scheduler and its voices are silenced. */
  removeTrack(name: string): void {
    const track = this.trackMap.get(name)
    if (!track) return
    this.retainers.get(track)?.dispose()
    this.retainers.delete(track)
    this.keepers.get(track)?.dispose()
    this.keepers.delete(track)
    track.dispose()
    this.trackMap.delete(name)
    this.changed('track', 'removed', name)
  }

  /** A pass-through track for a MediaStream or node, feeding the master by default. */
  addLiveInputTrack(name: string, options: AddLiveInputTrackOptions = {}): LiveInputTrack {
    this.assertLive()
    if (this.liveInputMap.has(name))
      throw new Error(`live-mix: live input "${name}" already exists`)
    const track = new LiveInputTrack(this.context, {
      ...options,
      name,
      destination: options.destination ?? this.master,
      solo: this.solo,
    })
    this.liveInputMap.set(name, track)
    this.changed('live-input', 'added', name)
    return track
  }

  liveInput(name: string): LiveInputTrack {
    const track = this.liveInputMap.get(name)
    if (!track) throw new Error(`live-mix: no live input "${name}"`)
    return track
  }

  get liveInputs(): readonly LiveInputTrack[] {
    return [...this.liveInputMap.values()]
  }

  /** Detach and dispose a live-input track. */
  removeLiveInputTrack(name: string): void {
    const track = this.liveInputMap.get(name)
    if (!track) return
    track.dispose()
    this.liveInputMap.delete(name)
    this.changed('live-input', 'removed', name)
  }

  /** A track hosting one instrument device, feeding the master by default. */
  addInstrumentTrack(name: string, options: AddInstrumentTrackOptions): InstrumentTrack {
    this.assertLive()
    if (this.instrumentMap.has(name))
      throw new Error(`live-mix: instrument "${name}" already exists`)
    const track = new InstrumentTrack({
      ...options,
      name,
      destination: options.destination ?? this.master,
      context: this.context,
      solo: this.solo,
    })
    this.instrumentMap.set(name, track)
    this.changed('instrument', 'added', name)
    return track
  }

  instrument(name: string): InstrumentTrack {
    const track = this.instrumentMap.get(name)
    if (!track) throw new Error(`live-mix: no instrument "${name}"`)
    return track
  }

  get instruments(): readonly InstrumentTrack[] {
    return [...this.instrumentMap.values()]
  }

  /** Dispose an instrument track and its device. */
  removeInstrumentTrack(name: string): void {
    const track = this.instrumentMap.get(name)
    if (!track) return
    track.dispose()
    this.instrumentMap.delete(name)
    this.changed('instrument', 'removed', name)
  }

  /** A return fed by sends: one device whose output goes to the master by default. */
  addReturnTrack(name: string, options: AddReturnTrackOptions): ReturnTrack {
    this.assertLive()
    if (this.returnMap.has(name)) throw new Error(`live-mix: return "${name}" already exists`)
    const track = new ReturnTrack({
      ...options,
      name,
      destination: options.destination ?? this.master,
      context: this.context,
      solo: this.solo,
    })
    this.returnMap.set(name, track)
    this.changed('return', 'added', name)
    return track
  }

  returnTrack(name: string): ReturnTrack {
    const track = this.returnMap.get(name)
    if (!track) throw new Error(`live-mix: no return "${name}"`)
    return track
  }

  get returnTracks(): readonly ReturnTrack[] {
    return [...this.returnMap.values()]
  }

  /** Dispose a return and its device; sends that fed it are left to their owners. */
  removeReturnTrack(name: string): void {
    const track = this.returnMap.get(name)
    if (!track) return
    track.dispose()
    this.returnMap.delete(name)
    this.changed('return', 'removed', name)
  }

  /**
   * Structural changes: any track, group, return or bus added or removed, and
   * disposal. Returns the unsubscribe function.
   */
  onChange(listener: EngineChangeListener): () => void {
    return this.changes.subscribe(listener)
  }

  /**
   * Context base + output latency plus the largest input latency a live-input
   * track reports (from its MediaStreamTrack settings, when the browser exposes
   * one). Plugin delay compensation is `latencyReport()` / `alignLatency()`.
   */
  ioLatency(): IoLatency {
    const context = this.context as Partial<AudioContext>
    const baseSec = finiteOrZero(context.baseLatency)
    const outputSec = finiteOrZero(context.outputLatency)
    const inputSec = Math.max(0, ...this.liveInputs.map((track) => track.inputLatencySec))
    const keptSec = Math.max(0, ...[...this.keepers.values()].map((keeper) => keeper.latencySec))
    return { baseSec, outputSec, inputSec, totalSec: baseSec + outputSec + inputSec, keptSec }
  }

  private changed(kind: EngineObjectKind, action: 'added' | 'removed', name: string): void {
    this.changes.emit({ kind, action, name })
  }

  /** What is heard at the output: the mix at unity until `setHeard` says otherwise. */
  get heard(): Heard {
    return this.output.heard
  }

  /**
   * Say what is heard at the output: the mix, or the reference beside it, and
   * the gain each is heard at when it is the one. What is left out stays as it
   * was. The two cross over `HEARD_CROSS_SECONDS` while both keep playing, so
   * the playhead keeps its place. Returns what is heard from now on.
   *
   * The reference is the sound of the audio tracks themselves: what every
   * clip track and stretch track hands its strip, summed. No strip is in it,
   * so a track's trim, inserts, pan, level, mute and solo leave it as it is,
   * and neither is the master: it goes round the master's chain to the output.
   * It is held back by what the mix arrives late (`latencyReport().maxArrivalSamples`
   * when it is made, and after each `alignLatency()` what that reports), so a
   * host that lines its tracks up after a change of devices keeps the two in
   * time. No more than `PDC_MAX_DELAY_SECONDS` is held.
   *
   * The first call makes it: two gains at the output, a sum, a delay, and a
   * connection from each source of each track. Until then the engine has none
   * of them. Both gains are after everything a render, a recorder on the
   * master or a meter of the master reads, so none of those ever holds the
   * reference or a gain given here.
   */
  setHeard(next: Partial<Heard>): Heard {
    this.assertLive()
    this.ensureReference()
    return this.output.setHeard(next)
  }

  /** Makes the reference and puts the master through the mix's gain, once. */
  private ensureReference(): void {
    if (this.reference) return
    const gains = this.output.heardGains()
    const sum = this.context.createGain()
    const delay = new AlignmentDelay(this.context, {
      delaySamples: this.latencyReport().maxArrivalSamples,
    })
    sum.connect(delay.input)
    delay.output.connect(gains.reference)
    this.master.playInto(gains.mix)
    this.reference = { sum, delay }
    for (const track of this.trackMap.values()) this.tapForReference(track)
    for (const track of this.stretchTrackMap.values()) this.tapForReference(track)
  }

  /**
   * Lets the reference hear what a track hands its strip, while there is a
   * reference. The strip lets the tap go when the track is disposed.
   */
  private tapForReference(track: AudioTrack | StretchTrack): void {
    if (this.reference) track.strip.tapSources(this.reference.sum)
  }

  /**
   * A group: a summing strip that member tracks route into, feeding the master
   * (or a bus, or another group). Creates its four nodes immediately.
   */
  addGroup(name: string, options: AddGroupOptions = {}): GroupTrack {
    this.assertLive()
    if (this.groupMap.has(name)) throw new Error(`live-mix: group "${name}" already exists`)
    const group = new GroupTrack(this.context, {
      ...options,
      name,
      destination: options.destination ?? this.master,
      solo: this.solo,
    })
    for (const member of options.members ?? []) group.add(member)
    this.groupMap.set(name, group)
    this.changed('group', 'added', name)
    return group
  }

  group(name: string): GroupTrack {
    const group = this.groupMap.get(name)
    if (!group) throw new Error(`live-mix: no group "${name}"`)
    return group
  }

  hasGroup(name: string): boolean {
    return this.groupMap.has(name)
  }

  get groups(): readonly GroupTrack[] {
    return [...this.groupMap.values()]
  }

  /** Dissolve a group: its members route to where the group fed. */
  removeGroup(name: string): void {
    const group = this.groupMap.get(name)
    if (!group) return
    group.dispose()
    this.groupMap.delete(name)
    this.changed('group', 'removed', name)
  }

  /**
   * A sidechain ducker. Default (`'legacy'`): the Phase 0 main-thread follower
   * on a bus fader (or any AudioParam), polling on the engine clock.
   * `mode: 'worklet'`: the audio-thread `WorkletDucker`, inserted post-fader
   * into the target bus. Key either with `ducker.key(node)`; both stop with
   * `engine.stop()`.
   */
  addDucker(target: Bus | AudioParam, options?: AddDuckerOptions): Ducker
  addDucker(target: Bus, options: AddWorkletDuckerOptions): WorkletDucker
  addDucker(
    target: Bus | AudioParam,
    options: AddDuckerOptions | AddWorkletDuckerOptions = {},
  ): SidechainDucker {
    this.assertLive()
    if (options.mode === 'worklet') {
      if (!(target instanceof Bus)) {
        throw new Error('live-mix: a worklet ducker needs a Bus target (it is a bus insert)')
      }
      const ducker = new WorkletDucker(this.context, options)
      target.addInsert(ducker)
      this.duckers.add(ducker)
      return ducker
    }
    const ducker = new Ducker(this.context, {
      ...options,
      target: target instanceof Bus ? target.gain : target,
      clock: this.clock,
    })
    this.duckers.add(ducker)
    return ducker
  }

  /**
   * Latency of every path to the output (R12): each track, group and bus with
   * its own insert latency (racks report their longest chain, the master its
   * inserts and limiter), the total on the way to the master, and how far
   * behind the latest arrival it lands. Sends into returns are followed once
   * `alignLatency({ sends: true })` has lined them up, and not before;
   * element tracks have no inserts and are not listed. Creates no nodes.
   */
  latencyReport(): LatencyReport {
    const report = this.sendsCounted ? buildSendsReport : buildLatencyReport
    return report(this.latencyPaths(this.sendsCounted), this.context.sampleRate)
  }

  /**
   * Plugin delay compensation across tracks: every clip and instrument track
   * gets an `AlignmentDelay` insert sized so all of them reach the output
   * together with the longest path (racks already align their own chains).
   * Live inputs are never delayed unless `liveInputs` is set — monitoring
   * stays immediate; returns hear their sources post-fader, i.e. already
   * aligned, so they, plain buses and groups are reported only. Re-run after
   * inserts change: existing stages are resized in place, and a track whose
   * strip has not materialised yet does so on its first stage. The reference
   * beside the mix (`setHeard`), once made, is held back by the latest arrival
   * of the report. Returns the report afterwards.
   *
   * A track held back so sends as late as it is, and what it sends comes back
   * from a return later still by what the return takes. With `sends` every
   * way of a sound is held back by itself instead: what a track, a group or a
   * return plays into its destination behind its gate, and what it sends in
   * the send. All of them then reach the output on one sample, and no stage
   * is needed among the inserts. What goes on round a ring (returns that send
   * to each other) is later by what the ring takes, as it was. Calling the
   * other way round brings the stages of this one to 0.
   */
  alignLatency(options: AlignLatencyOptions = {}): LatencyReport {
    this.assertLive()
    const sends = options.sends === true
    if (sends || this.sendsCounted) this.holdWays(options)
    this.sendsCounted = sends
    const sampleRate = this.context.sampleRate
    const paths = this.latencyPaths()
    // Plan from raw latencies so a stale stage never inflates the target.
    const raw = buildLatencyReport(
      paths.map((path) => ({
        ...path,
        devices: path.devices.filter((device) => !isAlignmentDelay(device)),
      })),
      sampleRate,
    )
    const target = raw.maxLatencySamples
    const seen = new Set<ChannelStrip>()
    for (const path of paths) {
      const strip = path.strip
      if (!strip) continue
      seen.add(strip)
      const alignable =
        !sends &&
        (path.alignable === true || (options.liveInputs === true && path.kind === 'live-input'))
      const existing = this.alignmentDelays.get(strip)
      if (!alignable) {
        existing?.setDelaySamples(0)
        continue
      }
      const latency = raw.paths.find((entry) => entry.key === path.key)?.latencySamples ?? 0
      const deficit = Math.max(0, target - latency)
      let delay = existing
      if (!delay) {
        if (deficit === 0) continue
        delay = new AlignmentDelay(this.context)
        this.alignmentDelays.set(strip, delay)
      }
      if (!strip.inserts.includes(delay)) strip.addInsert(delay)
      delay.setDelaySamples(deficit)
    }
    for (const [strip, delay] of this.alignmentDelays) {
      if (seen.has(strip)) continue
      delay.dispose()
      this.alignmentDelays.delete(strip)
    }
    const report = this.latencyReport()
    // The reference goes round every strip and the master, so it is held back by what they take.
    this.reference?.delay.setDelaySamples(report.maxArrivalSamples)
    return report
  }

  /** Puts in the stages `alignLatency` asks for with `sends`, and without brings them to 0. */
  private holdWays({ sends, liveInputs = false }: AlignLatencyOptions): void {
    const paths = this.latencyPaths(true)
    const waiting = paths.map((path) =>
      path.kind === 'live-input' ? { ...path, alignable: liveInputs } : path,
    )
    const holds = sends ? holdsForSends(waiting, this.context.sampleRate) : null
    for (const path of paths) {
      const held = holds?.get(path.key)
      path.strip?.holdBack(held?.output ?? 0)
      path.sends?.forEach(({ list, into }, index) => list.holdBack(into, held?.sends[index] ?? 0))
    }
  }

  /**
   * Fade the master to silence over `fadeSec` and stop the transport, letting
   * sounding voices stop at `now + fadeSec` (Breathwork Live's `stop()`:
   * `setTargetAtTime(0, at, fadeSec / 3)` on the master, sources stop after
   * the fade).
   */
  stop(options: { fadeSec?: number } = {}): void {
    const fadeSec = options.fadeSec ?? 0
    const at = this.clock.now()
    if (fadeSec > 0) this.master.gain.setTargetAtTime(0, at, fadeSec / 3)
    this.transport.stop({ fadeSec })
    for (const ducker of this.duckers) ducker.stop()
  }

  /**
   * Start the output terminus (element play + MediaSession in element mode)
   * and unlock every element track's media elements — all on the same user
   * gesture. The terminus activates synchronously; the returned promise
   * settles when the elements are unlocked.
   */
  activateOutput(): Promise<void> {
    this.output.activate()
    return Promise.all([...this.elementTrackMap.values()].map((track) => track.unlockAll())).then(
      () => {},
    )
  }

  /**
   * Run `listener` first thing in `dispose()`, so companions that hold
   * engine objects (a score renderer, meters, hooks) let go before the graph
   * is torn down. Returns the unsubscribe.
   */
  onDispose(listener: () => void): () => void {
    this.disposeListeners.add(listener)
    return () => {
      this.disposeListeners.delete(listener)
    }
  }

  /** Disconnect everything the engine created. Does not close the context. */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    // A companion that throws must not stop the rest: the engine is marked
    // disposed by now and would never be taken down, its timers running on.
    // The first failure is thrown on once everything is down.
    const failures: unknown[] = []
    for (const listener of [...this.disposeListeners]) {
      try {
        listener()
      } catch (error) {
        failures.push(error)
      }
    }
    this.disposeListeners.clear()
    this.automation.dispose()
    for (const retainer of this.retainers.values()) retainer.dispose()
    this.retainers.clear()
    for (const keeper of this.keepers.values()) keeper.dispose()
    this.keepers.clear()
    for (const track of this.trackMap.values()) track.dispose()
    this.trackMap.clear()
    this.sharedSpaces?.dispose()
    this.spaceKernel?.dispose()
    this.spaceKernel = null
    for (const track of this.stretchTrackMap.values()) track.dispose()
    this.stretchTrackMap.clear()
    for (const track of this.elementTrackMap.values()) track.dispose()
    this.elementTrackMap.clear()
    for (const ducker of this.duckers) ducker.dispose()
    this.duckers.clear()
    for (const track of this.liveInputMap.values()) track.dispose()
    this.liveInputMap.clear()
    for (const track of this.returnMap.values()) track.dispose()
    this.returnMap.clear()
    for (const track of this.instrumentMap.values()) track.dispose()
    this.instrumentMap.clear()
    for (const group of this.groupMap.values()) group.dispose()
    this.groupMap.clear()
    this.scheduler.dispose()
    this.samples.clear()
    for (const bus of this.busMap.values()) bus.dispose()
    this.busMap.clear()
    this.master.dispose()
    this.output.dispose()
    this.stats.dispose()
    for (const delay of this.alignmentDelays.values()) delay.dispose()
    this.alignmentDelays.clear()
    if (this.reference) {
      this.reference.sum.disconnect()
      this.reference.delay.dispose()
      this.reference = null
    }
    this.changes.emit({ kind: 'dispose' })
    this.changes.clear()
    if (failures.length > 0) throw failures[0]
  }

  /**
   * Every path the latency report covers, with its destination resolved by
   * input node. Where the sends are counted each path also says where they
   * go, what its stages hold back, and the device it plays through ahead of
   * its strip.
   */
  private latencyPaths(sends = false): LatencyPath[] {
    const keyOfNode = new Map<AudioNode, string>()
    keyOfNode.set(this.master.input, 'master')
    for (const bus of this.busMap.values()) keyOfNode.set(bus.input, `bus/${bus.name}`)
    for (const group of this.groupMap.values()) keyOfNode.set(group.input, `group/${group.name}`)
    if (sends) {
      for (const track of this.returnMap.values())
        keyOfNode.set(track.input, `return/${track.name}`)
    }
    const destinationOf = (strip: ChannelStrip): string | null =>
      keyOfNode.get(resolveInput(strip.destinationTarget)) ?? null

    const masterDevices: (LatencySource & { id: string })[] = [...this.master.inserts]
    if (this.master.limiter) masterDevices.push(this.master.limiter)
    const paths: LatencyPath[] = [
      {
        key: 'master',
        name: this.master.name,
        kind: 'master',
        devices: masterDevices,
        destination: null,
        alignable: false,
      },
    ]
    for (const bus of this.busMap.values()) {
      paths.push({
        key: `bus/${bus.name}`,
        name: bus.name,
        kind: 'bus',
        devices: bus.inserts,
        destination: keyOfNode.get(bus.destinationNode) ?? null,
        alignable: false,
      })
    }
    const strips: { hosts: Iterable<StripHost>; kind: LatencyPath['kind']; alignable: boolean }[] =
      [
        { hosts: this.groupMap.values(), kind: 'group', alignable: false },
        { hosts: this.trackMap.values(), kind: 'track', alignable: true },
        { hosts: this.stretchTrackMap.values(), kind: 'track', alignable: true },
        { hosts: this.instrumentMap.values(), kind: 'instrument', alignable: true },
        { hosts: this.liveInputMap.values(), kind: 'live-input', alignable: false },
        { hosts: this.returnMap.values(), kind: 'return', alignable: false },
      ]
    for (const { hosts, kind, alignable } of strips) {
      for (const host of hosts) {
        const path: LatencyPath = {
          key: `${kind}/${host.name}`,
          name: host.name,
          kind,
          devices: host.strip.inserts,
          destination: destinationOf(host.strip),
          alignable,
          strip: host.strip,
        }
        paths.push(sends ? withSends(path, host, keyOfNode) : path)
      }
    }
    return paths
  }

  private assertLive(): void {
    if (this.disposed) throw new Error('live-mix: engine is disposed')
  }
}

export function createEngine(options: EngineOptions): Engine {
  return new Engine(options)
}

/**
 * The latency path of `host` with its sends counted: where each of them goes,
 * what its stages hold back, and the device it plays through ahead of its strip.
 */
function withSends(
  path: LatencyPath,
  host: StripHost,
  keyOfNode: ReadonlyMap<AudioNode, string>,
): LatencyPath {
  const { strip } = host
  const plays = host instanceof ReturnTrack || host instanceof InstrumentTrack ? [host.device] : []
  const read = (list: SendList, ahead: boolean): LatencySend[] =>
    list.all().map(({ target: into }) => ({
      target: keyOfNode.get(into.input) ?? null,
      ahead,
      heldSamples: list.heldBackSamples(into),
      list,
      into,
    }))
  return {
    ...path,
    devices: [...plays, ...strip.inserts],
    alignable: path.kind !== 'live-input',
    heldSamples: strip.heldBackSamples,
    sends: [
      ...(strip.hasSends ? read(strip.sends, false) : []),
      ...(host instanceof LiveInputTrack ? read(host.sends, true) : []),
    ],
  }
}

function finiteOrZero(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}
