// Renders a patch to audio with no audio context: each WASM device module is
// instantiated here and driven through the device ABI (cpp/common/device_api.h),
// the way the worklet drives it, one block after another. Notes land on the
// exact frame they are written for, so a render is a pure function of the
// patch and the phrase: the same samples in a browser, in Node and in CI.
//
// That is what a preset preview and a factory sound are made of: a phrase
// played on the patch's instrument through its effects, or a recording run
// through an effect chain. Only WASM devices can be rendered this way; a
// patch with a Web Audio node device in it has to be heard live.

import { type Breakpoint, ParamLane, segmentValue } from '../core/automation/ParamLane'
import { type DeviceDescriptor } from '../core/devices'
import {
  type Patch,
  type PatchDevice,
  patchDeviceParams,
  patchDevices,
} from '../core/devices/patch'
import { makePhrase } from '../core/makers'
import { type ParamSpec } from '../core/params'
import { type PlanarAudio } from '../core/render/encode'
import { type DeviceExports } from './abi'
import { compileWasm, type WasmSource } from './assets'
import { isWasmDescriptor, type WasmDeviceDescriptor } from './descriptor'
import { noteFrequency } from './note-frequency'
import { describeStockWasmDevice } from './registry'
import { isKitInstrument } from './factory/kits'
import { type KeyTuning, tuneKey } from './tuning'
import { loadDeviceZones } from './zones/device'
import { type PreparedZoneLoad } from './zones/zone-map'

/** One note of a phrase, timed from the start of the render. */
export interface PhraseNote {
  atSec: number
  durSec: number
  /** MIDI note number; fractions are allowed. */
  note: number
  /** Velocity, 0..1 (default `DEFAULT_PHRASE_GAIN`). */
  gain?: number
  /** The part of the patch's note maker that plays it; absent, the patch's own instrument. */
  part?: string
}

/** What is played on a patch's instrument. */
export interface Phrase {
  notes: readonly PhraseNote[]
}

/** A control of a patch that moves while the patch plays. */
export interface PatchMove {
  /** Whose control it is: the patch's instrument, or an effect by its place in `effects`. */
  device: 'instrument' | number
  param: string
  /** Where it goes, in seconds from the start of the render, as an automation lane has it. */
  points: readonly Breakpoint[]
}

/** How a loop's end is added to its start: at equal power, or at equal amplitude. */
export type LoopFold = 'power' | 'linear'

/** The velocity a phrase note plays at when it names none: what an on-screen key sends. */
export const DEFAULT_PHRASE_GAIN = 0.8

export { noteFrequency }

export interface RenderPatchOptions {
  /** Length of the returned audio in seconds. */
  durationSec: number
  /** Default 48000. */
  sampleRate?: number
  /**
   * What is played: on the instrument, or into the patch's note maker, which
   * writes what the instrument plays. Without one an instrument patch renders
   * silence.
   */
  phrase?: Phrase
  /** The phrase is what the patch's note maker wrote already (`madePhrase`), and is played as it is. */
  made?: boolean
  /**
   * The tuning the phrase is played in (`tuneKey`): each note at its pitch in
   * the piece's tuning. Absent or Equal, the notes as written. A kit's notes
   * are never tuned, since its keys pick drums and not pitches.
   */
  keyTuning?: KeyTuning
  /**
   * Controls that move while the patch plays, on the clock of the phrase: each
   * is set anew every 128 frames at least. One of an effect meets the sound
   * where the effect gets it, so it waits for what the devices before are late
   * by. Those of a device that is switched off do nothing.
   */
  moves?: readonly PatchMove[]
  /** What an effect chain processes (mono or stereo, at `sampleRate`); silence follows it. */
  input?: PlanarAudio
  /** The sound a sample instrument (granular synth, sampler) plays, at any rate. */
  sample?: PlanarAudio
  /**
   * The instrument a multi-sample device plays, as `prepareZoneLoad` returns
   * it (`load`); other instruments ignore it.
   */
  zones?: PreparedZoneLoad
  /**
   * Rendered and thrown away before the returned audio starts, so a loop
   * begins with the attack over and the reverb already full.
   */
  skipSec?: number
  /**
   * Make the audio loop without a seam: this much more is rendered past the
   * end and crossfaded over the start (equal power).
   */
  loopCrossfadeSec?: number
  /**
   * How the fold adds the two stretches (default `'power'`). Equal power is
   * right for two unrelated stretches; `'linear'` for a phrase that is played
   * round again, where the stretch past the end is the start once more and
   * equal power would swell by 3 dB.
   */
  loopFold?: LoopFold
  /**
   * For a phrase played round again (`loopFold: 'linear'`, a whole number
   * of passes skipped, none too): lay every pass on whole frames of the
   * loop, a stroke as many frames into each, so the pass folded over the
   * start is the kept one to the frame at a tempo where a pass is not a
   * whole number of frames.
   * Absent, every stroke is rounded to its own frame, as every render did
   * before there was a choice: a loop a host had renders as it did.
   */
  wholeFramePasses?: boolean
  /**
   * Take the latency the devices report out of the result: that much more is
   * rendered and dropped from the start, so a stroke sounds where its note
   * is written and not a tape's or a look-ahead's delay after it. For a
   * sound that has to keep time with another. Off by default: a render is
   * what the devices put out, late or not.
   */
  alignLatency?: boolean
  /** Linear fades at the two ends, in seconds (default 0 in, 0 out). */
  fadeInSec?: number
  fadeOutSec?: number
  /** Scale the result so its peak sits at this level, in dBFS. Silence stays silence. */
  normalizePeakDb?: number
  /**
   * Which peak `normalizePeakDb` brings to its level: false or absent, the
   * peak before the fades, so a result whose largest sample lies inside a
   * fade comes out under the level asked for; true, the peak the fades leave,
   * so what is handed back peaks where it is asked to. Absent is what every
   * render did before there was a choice: a recipe a host kept renders as it did.
   */
  peakAfterFades?: boolean
  /**
   * A fixed gain in dB for a result that is not brought to a peak: what the
   * devices put out, that much up or down. `normalizePeakDb` wins over it.
   */
  gainDb?: number
  /** Where device ids are looked up (default: the stock WASM devices). */
  describe?: (deviceId: string) => DeviceDescriptor | undefined
  /** How a device module is compiled (default `compileWasm`, cached per URL). */
  compile?: (source: WasmSource, descriptor: WasmDeviceDescriptor) => Promise<WebAssembly.Module>
  /**
   * Hand the thread back after this many milliseconds of rendering, so a page
   * stays responsive (default 12). `0` renders in one go.
   */
  sliceMs?: number
  signal?: AbortSignal
}

const BLOCK = 128

/** True when every device of the patch is a WASM device `renderPatch` can run. */
export function canRenderPatch(
  patch: Patch,
  describe: (deviceId: string) => DeviceDescriptor | undefined = describeStockWasmDevice,
): boolean {
  return patchDevices(patch).every((device) => {
    const descriptor = describe(device.deviceId)
    return descriptor !== undefined && isWasmDescriptor(descriptor)
  })
}

/** One device module, instantiated and set to its patch state. */
class Stage {
  readonly inLeft: Float32Array
  readonly inRight: Float32Array
  readonly outLeft: Float32Array
  readonly outRight: Float32Array
  /** Played and not heard: an instrument of a part that is switched off. */
  muted = false

  constructor(
    readonly device: DeviceExports,
    readonly id: string,
    /** What the device reports of its own delay, in frames at the render's rate. */
    readonly latency: number,
    readonly params: Readonly<Record<string, ParamSpec>>,
  ) {
    const memory = device.memory.buffer
    // The module's memory is fixed and its buses are static, so these views
    // stay valid for the whole render.
    this.inLeft = new Float32Array(memory, device.device_in_left(), BLOCK)
    this.inRight = new Float32Array(memory, device.device_in_right(), BLOCK)
    this.outLeft = new Float32Array(memory, device.device_out_left(), BLOCK)
    this.outRight = new Float32Array(memory, device.device_out_right(), BLOCK)
  }

  loadSample(sample: PlanarAudio): void {
    const { device_sample_capacity, device_sample_buffer, device_sample_commit } = this.device
    if (!device_sample_capacity || !device_sample_buffer || !device_sample_commit) return
    if (sample.channels.length === 0) return
    const capacity = device_sample_capacity()
    const frames = Math.min(sample.channels[0].length, capacity)
    const count = Math.min(sample.channels.length, 2)
    const store = new Float32Array(this.device.memory.buffer, device_sample_buffer(), capacity * 2)
    for (let channel = 0; channel < count; channel += 1) {
      store.set(sample.channels[channel].subarray(0, frames), channel * capacity)
    }
    device_sample_commit(frames, count, sample.sampleRate)
  }
}

async function createStage(
  device: PatchDevice,
  sampleRate: number,
  options: RenderPatchOptions,
): Promise<Stage> {
  const descriptor = (options.describe ?? describeStockWasmDevice)(device.deviceId)
  if (!descriptor) throw new Error(`live-mix: unknown device "${device.deviceId}"`)
  if (!isWasmDescriptor(descriptor)) {
    throw new Error(
      `live-mix: ${descriptor.id} is not a WASM device and cannot be rendered without an audio context`,
    )
  }
  const source = descriptor.definition.wasm()
  const module = await (options.compile ? options.compile(source, descriptor) : compileWasm(source))
  const instance = await WebAssembly.instantiate(module, {})
  const exports = instance.exports as unknown as DeviceExports
  exports._initialize?.()
  exports.device_init(sampleRate, exports.device_max_block_frames())
  for (const [name, value] of Object.entries(patchDeviceParams(descriptor, device))) {
    exports.device_set_param(descriptor.params[name].id, value)
  }
  const { latencySamples, latencySec } = descriptor.definition
  const latency = latencySamples ? latencySamples(sampleRate) : (latencySec ?? 0) * sampleRate
  return new Stage(exports, descriptor.id, Math.max(0, Math.round(latency)), descriptor.params)
}

/** A control on its way through its points. */
class Moving {
  private readonly points: readonly Breakpoint[]
  private next = 0
  private value: number | undefined

  constructor(
    private readonly stage: Stage,
    private readonly spec: ParamSpec,
    points: readonly Breakpoint[],
    /** What the devices before its own are late by, in seconds. */
    private readonly behindSec: number,
  ) {
    // In the order of time, and within what the control can be.
    this.points = new ParamLane({ min: spec.min, max: spec.max, breakpoints: points }).breakpoints
  }

  /** Sets it to where it is once the render has come to `timeSec`, which never goes back. */
  follow(timeSec: number): void {
    const { points } = this
    const at = timeSec - this.behindSec
    while (this.next < points.length && points[this.next].timeSec <= at) this.next += 1
    const from = points.at(Math.max(0, this.next - 1))
    if (!from) return
    const to = points.at(Math.min(this.next, points.length - 1)) ?? from
    const value = segmentValue(from, to, at)
    if (value !== this.value) this.stage.device.device_set_param(this.spec.id, value)
    this.value = value
  }
}

/** Every move on the control it is of. `stages` are the devices that are switched on, in order. */
function movingIn(
  patch: Patch,
  moves: readonly PatchMove[],
  stages: ReadonlyMap<PatchMove['device'], Stage>,
  sampleRate: number,
): Moving[] {
  return moves.flatMap(({ device, param, points }) => {
    const moved = device === 'instrument' ? patch.instrument : patch.effects[device]
    if (!moved) throw new Error(`live-mix: "${patch.id}" has no device ${device} to move`)
    const stage = stages.get(device)
    if (!stage) return []
    // Its own parameters only: `constructor` is on every object.
    if (!Object.hasOwn(stage.params, param)) {
      throw new Error(`live-mix: ${stage.id} has no parameter "${param}" to move`)
    }
    const before = [...stages.values()].slice(0, [...stages.keys()].indexOf(device))
    const late = before.reduce((sum, { latency }) => sum + latency, 0)
    return [new Moving(stage, stage.params[param], points, late / sampleRate)]
  })
}

/** Whether a patch's notes go through a note maker: not those of a kit, whose keys are drums. */
export function playsMaker(patch: Patch): boolean {
  return (
    patch.maker !== undefined &&
    !patch.maker.bypass &&
    patch.instrument !== undefined &&
    !isKitInstrument(patch.instrument.deviceId)
  )
}

/**
 * What a patch's instrument plays of a phrase: the phrase as its note maker
 * makes it over `durationSec`, or the phrase itself for a patch with none.
 */
export function madePhrase(patch: Patch, phrase: Phrase, durationSec: number): Phrase {
  if (!playsMaker(patch) || !patch.maker) return phrase
  return {
    notes: makePhrase(phrase.notes, patch.maker, {
      durationSec,
      defaultGain: DEFAULT_PHRASE_GAIN,
    }),
  }
}

interface NoteEvent {
  frame: number
  part: string | undefined
  on: boolean
  id: number
  frequency: number
  gain: number
}

/** A phrase played round again: every pass `sec` long, laid on `frames` whole frames. */
interface Round {
  sec: number
  frames: number
}

function phraseEvents(
  phrase: Phrase | undefined,
  sampleRate: number,
  round?: Round,
  keyTuning?: KeyTuning,
): NoteEvent[] {
  const events: NoteEvent[] = []
  phrase?.notes.forEach((note, id) => {
    if (!Number.isFinite(note.atSec) || !Number.isFinite(note.durSec) || note.durSec <= 0) return
    // In a phrase played round, a note is placed in its pass and the pass on whole frames, so
    // the same stroke is the same number of frames into every pass.
    const pass = round ? Math.max(0, Math.floor(note.atSec / round.sec + 1e-9)) : 0
    // A stroke written half a frame into its pass is half a frame in only as near as its
    // seconds are kept, a hair under in one pass and a hair over in the next: the tie goes
    // up in every pass.
    const frame = round
      ? pass * round.frames +
        Math.max(0, Math.floor((note.atSec - pass * round.sec) * sampleRate + 0.5 + 1e-6))
      : Math.max(0, Math.round(note.atSec * sampleRate))
    const frequency = noteFrequency(keyTuning ? tuneKey(note.note, keyTuning) : note.note)
    const gain = note.gain ?? DEFAULT_PHRASE_GAIN
    const part = note.part
    events.push({ frame, part, on: true, id, frequency, gain })
    events.push({
      part,
      frame: frame + Math.max(1, Math.round(note.durSec * sampleRate)),
      on: false,
      id,
      frequency,
      gain,
    })
  })
  // Stable: at the same frame a release sorts before the next attack only when it came first.
  return events.sort((a, b) => a.frame - b.frame)
}

/**
 * The tuning a patch's notes are played in: none for Equal, whose notes are
 * as written, and none for a kit, whose keys pick drums.
 */
export function playedTuning(
  keyTuning: KeyTuning | undefined,
  patch: Patch,
): KeyTuning | undefined {
  return keyTuning?.tuning !== 'equal' && !isKitInstrument(patch.instrument?.deviceId ?? '')
    ? keyTuning
    : undefined
}

/** The first `count` samples of a block: the block itself where it is that long, which nearly every one is. */
function firstOf(block: Float32Array, count: number): Float32Array {
  return block.length === count ? block : block.subarray(0, count)
}

function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

/**
 * Fold the `crossfade` frames past `frames` onto the start, so the first
 * `frames` loop without a seam: at equal power, or with `'linear'` at equal
 * amplitude (two stretches that are the same sound). Returns a `frames`-long copy.
 */
export function foldLoop(
  channel: Float32Array,
  frames: number,
  crossfade: number,
  fold: LoopFold = 'power',
): Float32Array {
  const out = channel.slice(0, frames)
  const span = Math.min(crossfade, frames, channel.length - frames)
  for (let i = 0; i < span; i += 1) {
    const along = (i + 0.5) / span
    const position = along * (Math.PI / 2)
    const rise = fold === 'linear' ? along : Math.sin(position)
    const fall = fold === 'linear' ? 1 - along : Math.cos(position)
    out[i] = channel[i] * rise + channel[frames + i] * fall
  }
  return out
}

/** Peak of planar audio, linear; NaN when a sample is not a number. */
export function peakOf(channels: readonly Float32Array[]): number {
  let peak = 0
  for (const channel of channels) {
    // By index: it is the whole of a render, and an iterator takes several times as long.
    for (let n = 0, count = channel.length; n < count; n += 1) {
      const value = Math.abs(channel[n])
      // NaN is larger than nothing, so it is asked for by name: once it is the peak it stays.
      if (value > peak || Number.isNaN(value)) peak = value
    }
  }
  return peak
}

/** Peak of planar audio of `frames` frames once it has been faded in and out over that many frames, linear. */
function fadedPeakOf(
  channels: readonly Float32Array[],
  frames: number,
  fadeIn: number,
  fadeOut: number,
): number {
  let peak = 0
  for (const channel of channels) {
    for (let i = 0; i < frames; i += 1) {
      const fromEnd = frames - 1 - i
      const gain = (i < fadeIn ? i / fadeIn : 1) * (fromEnd < fadeOut ? fromEnd / fadeOut : 1)
      const value = Math.abs(channel[i]) * gain
      if (value > peak) peak = value
    }
  }
  return peak
}

/**
 * Play `options.phrase` on the patch's instrument through its effects (or run
 * `options.input` through an effect chain) and return stereo audio. Every
 * device of the patch has to be a WASM device.
 */
export async function renderPatch(patch: Patch, options: RenderPatchOptions): Promise<PlanarAudio> {
  const sampleRate = options.sampleRate ?? 48000
  if (!(options.durationSec > 0))
    throw new Error('live-mix: renderPatch needs a positive durationSec')
  if (options.input && options.input.sampleRate !== sampleRate) {
    throw new Error(
      `live-mix: renderPatch input is at ${options.input.sampleRate} Hz, the render at ${sampleRate} Hz`,
    )
  }
  if (!patch.instrument && !options.input) {
    throw new Error(`live-mix: "${patch.id}" is an effect chain; renderPatch needs an input for it`)
  }

  const frames = Math.round(options.durationSec * sampleRate)
  const crossfade = Math.max(0, Math.round((options.loopCrossfadeSec ?? 0) * sampleRate))
  // A phrase played round again with whole passes dropped before it (`'linear'`): the passes
  // are the same strokes, and at a tempo where a pass is not a whole number of frames each
  // stroke rounded on its own would put the pass that is folded over the start a frame off
  // the one that is kept, and the fold would dull the first stroke. Asked to
  // (`wholeFramePasses`), every pass is laid on the frames of the loop.
  const passes = (options.skipSec ?? 0) / options.durationSec
  const round: Round | undefined =
    options.wholeFramePasses &&
    options.loopFold === 'linear' &&
    crossfade > 0 &&
    Math.abs(passes - Math.round(passes)) < 1e-6
      ? { sec: options.durationSec, frames }
      : undefined
  const skip = round
    ? Math.max(0, Math.round(passes)) * frames
    : Math.max(0, Math.round((options.skipSec ?? 0) * sampleRate))

  // A bypassed instrument is a switched-off note device: silence, as it is live.
  const instrument =
    patch.instrument && !patch.instrument.bypass
      ? await createStage(patch.instrument, sampleRate, options)
      : null
  // The voices of a note maker that have an instrument of their own.
  const parts = new Map<string, Stage>()
  if (instrument && playsMaker(patch)) {
    for (const [part, device] of Object.entries(patch.maker?.parts ?? {})) {
      const stage = await createStage(device, sampleRate, options)
      if (!stage.device.device_note_on) throw new Error(`live-mix: ${stage.id} takes no notes`)
      if (stage.device.device_sample_commit) {
        throw new Error(`live-mix: ${stage.id} plays a loaded sound and cannot play a part`)
      }
      if (device.bypass) stage.muted = true
      parts.set(part, stage)
    }
  }
  const stages = new Map<PatchMove['device'], Stage>(instrument ? [['instrument', instrument]] : [])
  const effects: Stage[] = []
  for (const [index, device] of patch.effects.entries()) {
    if (device.bypass) continue
    const stage = await createStage(device, sampleRate, options)
    effects.push(stage)
    stages.set(index, stage)
  }
  const moving = movingIn(patch, options.moves ?? [], stages, sampleRate)
  if (instrument && options.sample) instrument.loadSample(options.sample)
  if (instrument && options.zones) loadDeviceZones(instrument.device, options.zones)
  if (instrument && !instrument.device.device_note_on) {
    throw new Error(`live-mix: ${instrument.id} takes no notes`)
  }
  // What the chain is late by: rendered on top of the rest and left out of what is kept.
  const late = options.alignLatency
    ? [instrument, ...effects].reduce((sum, stage) => sum + (stage?.latency ?? 0), 0)
    : 0
  const total = late + skip + frames + crossfade
  // Aborted before the call or while the modules were compiled: a short render never reaches the end of a slice.
  options.signal?.throwIfAborted()

  const phrase =
    options.phrase && !options.made
      ? madePhrase(patch, options.phrase, total / sampleRate)
      : options.phrase
  const events = instrument
    ? phraseEvents(phrase, sampleRate, round, playedTuning(options.keyTuning, patch))
    : []
  // The input as long as the render: what it lacks is the silence its tail rings into. An instrument has none.
  const padded = (channel: Float32Array | undefined): Float32Array => {
    const out = new Float32Array(instrument ? 0 : total)
    if (instrument) return out
    if (channel) out.set(channel.subarray(0, total))
    return out
  }
  const inputLeft = padded(options.input?.channels[0])
  const inputRight = padded(options.input?.channels[1] ?? options.input?.channels[0])
  const left = new Float32Array(total)
  const right = new Float32Array(total)
  const sliceMs = options.sliceMs ?? 12
  let sliceStart = performance.now()
  let cursor = 0
  let nextEvent = 0

  while (cursor < total) {
    while (nextEvent < events.length && events[nextEvent].frame <= cursor) {
      const event = events[nextEvent]
      const played = (event.part === undefined ? undefined : parts.get(event.part)) ?? instrument
      if (event.on) played?.device.device_note_on?.(event.id, event.frequency, event.gain)
      else played?.device.device_note_off?.(event.id)
      nextEvent += 1
    }
    for (const move of moving) move.follow(cursor / sampleRate)
    const untilEvent = nextEvent < events.length ? events[nextEvent].frame - cursor : BLOCK
    const count = Math.min(BLOCK, total - cursor, untilEvent)

    let blockLeft: Float32Array
    let blockRight: Float32Array
    if (instrument) {
      instrument.device.device_process(count)
      blockLeft = instrument.outLeft
      blockRight = instrument.outRight
      for (const part of parts.values()) {
        part.device.device_process(count)
        if (part.muted) continue
        for (let i = 0; i < count; i += 1) {
          blockLeft[i] += part.outLeft[i]
          blockRight[i] += part.outRight[i]
        }
      }
    } else {
      blockLeft = inputLeft.subarray(cursor, cursor + count)
      blockRight = inputRight.subarray(cursor, cursor + count)
    }
    for (const effect of effects) {
      effect.inLeft.set(firstOf(blockLeft, count))
      effect.inRight.set(firstOf(blockRight, count))
      effect.device.device_process(count)
      blockLeft = effect.outLeft
      blockRight = effect.outRight
    }
    left.set(firstOf(blockLeft, count), cursor)
    right.set(firstOf(blockRight, count), cursor)
    cursor += count

    if (sliceMs > 0 && performance.now() - sliceStart >= sliceMs) {
      await nextTask()
      options.signal?.throwIfAborted()
      sliceStart = performance.now()
    }
  }

  const kept = [left, right].map((channel) => {
    const body = channel.subarray(late + skip)
    return crossfade > 0
      ? foldLoop(body, frames, crossfade, options.loopFold)
      : body.slice(0, frames)
  })

  if (!Number.isFinite(peakOf(kept)))
    throw new Error(`live-mix: "${patch.id}" rendered a non-finite sample`)
  const fadeIn = Math.min(frames, Math.round((options.fadeInSec ?? 0) * sampleRate))
  const fadeOut = Math.min(frames, Math.round((options.fadeOutSec ?? 0) * sampleRate))
  // The peak is taken before the fades unless the caller asks for the one they
  // leave (`peakAfterFades`): a sound that is loudest in its last moments (a
  // rise that stops on a bar line) then still peaks where it is asked to.
  const peak = options.peakAfterFades ? fadedPeakOf(kept, frames, fadeIn, fadeOut) : peakOf(kept)
  if (options.normalizePeakDb !== undefined && peak > 0) {
    const scale = 10 ** (options.normalizePeakDb / 20) / peak
    for (const channel of kept) for (let i = 0; i < channel.length; i += 1) channel[i] *= scale
  } else if (options.normalizePeakDb === undefined && options.gainDb) {
    const scale = 10 ** (options.gainDb / 20)
    for (const channel of kept) for (let i = 0; i < channel.length; i += 1) channel[i] *= scale
  }
  for (const channel of kept) {
    for (let i = 0; i < fadeIn; i += 1) channel[i] *= i / fadeIn
    for (let i = 0; i < fadeOut; i += 1) channel[frames - 1 - i] *= i / fadeOut
  }
  return { channels: kept, sampleRate }
}
