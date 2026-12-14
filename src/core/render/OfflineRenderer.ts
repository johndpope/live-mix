// Offline rendering (R22): the same engine graph on an `OfflineAudioContext`,
// with the whole session scheduled ahead of time from a virtual clock, so a
// render is a pure function of the arrangement — identical every time and
// identical to what the live engine tells its graph for the same arrangement,
// but for one thing: a strip or a bus set before the render begins starts at
// its value, where a playing one eases to it (`ChannelStrip`, `Bus.setLevel`).
//
// How determinism works: the engine's clock is injected. During a render the
// clock is a virtual `now` that the renderer steps forward in `tickSec`
// increments, calling the scheduler and automation ticks at each step until
// the whole duration (plus lookahead) has been handed to the graph. Only then
// does `startRendering()` run — with every source start, envelope and lane
// write already on the audio timeline. Nothing depends on timers or on how
// fast the offline context renders.
//
// Not renderable offline: anything that reads the graph at runtime from the
// main thread (the Phase 0 poll `Ducker`, `Meter`/`LufsMeter` readings). Use
// the worklet ducker (`mode: 'worklet'`) for bounces with sidechain ducking.

import { type Clock } from '../clock'
import { type LatencyReport } from '../devices/pdc'
import { createEngine, type Engine, type EngineOptions } from '../Engine'
import { type AudioTrack } from '../tracks/AudioTrack'
import { planarFromAudioBuffer, type PlanarAudio } from './encode'
import { releaseOfflineContext } from './framed-context'

export interface OfflineContextLike extends BaseAudioContext {
  startRendering(): Promise<AudioBuffer>
}

export type OfflineContextFactory = (options: {
  numberOfChannels: number
  length: number
  sampleRate: number
  /**
   * The engine's own time while it schedules ahead of the render, in seconds.
   * A browser's context has no use for it and hands every message the engine
   * posts to a worklet over at once, before the first block. A context that
   * reads it can deliver each at the time it was posted for.
   */
  now?: () => number
}) => OfflineContextLike

/** What the host does with the engine before rendering: tracks, clips, devices, samples. */
export type RenderBuild = (engine: Engine, info: RenderBuildInfo) => void | Promise<void>

export interface RenderBuildInfo {
  /** Which stem this build is for (`renderStems`), or `'master'`. */
  stem: string
  sampleRate: number
  durationSec: number
}

export interface RenderOptions {
  /** Length of the render in seconds (from position 0). */
  durationSec: number
  /** Default 48000. */
  sampleRate?: number
  /** Default 2. */
  numberOfChannels?: number
  /** Timeline position to start from. Default 0. */
  startSec?: number
  /** Virtual clock step for pre-scheduling. Default 0.05 s. */
  tickSec?: number
  /**
   * Run `engine.alignLatency()` after the build so every alignable path carries
   * the same plugin-delay compensation as the master mix and bounced stems line
   * up sample-exactly. Default true. `{ sends: true }` counts what is sent as
   * well, so that it comes back from a return with the track it was sent from.
   */
  alignLatency?: boolean | { sends?: boolean }
  /** Engine options other than the context and clock (loop, master, samples…). */
  engine?: Omit<EngineOptions, 'context' | 'now' | 'setIntervalFn' | 'clearIntervalFn'>
  /** `OfflineAudioContext` constructor by default; injectable for tests and non-DOM hosts. */
  createContext?: OfflineContextFactory
  build: RenderBuild
}

export interface RenderResult {
  buffer: AudioBuffer
  /** Plugin-delay report after alignment (or the raw report when `alignLatency: false`). */
  latency: LatencyReport
  audio: PlanarAudio
  sampleRate: number
  durationSec: number
  /** The engine the render was built on, left intact for inspection; dispose it when done. */
  engine: Engine
}

const defaultCreateContext: OfflineContextFactory = ({ numberOfChannels, length, sampleRate }) => {
  const Ctor = (globalThis as { OfflineAudioContext?: new (...args: unknown[]) => unknown })
    .OfflineAudioContext
  if (!Ctor) throw new Error('live-mix: OfflineAudioContext is not available here')
  return new Ctor(numberOfChannels, length, sampleRate) as OfflineContextLike
}

/** Timers that never fire: the renderer drives every tick itself. */
function inertTimers(): Pick<Clock, 'setIntervalFn' | 'clearIntervalFn'> {
  return {
    setIntervalFn: () => 0 as unknown as ReturnType<typeof setInterval>,
    clearIntervalFn: () => {},
  }
}

/**
 * Pre-schedule everything the engine would do live, then render. The
 * transport starts at virtual time 0 (= context time 0) from `startSec`.
 */
export async function renderOffline(options: RenderOptions): Promise<RenderResult> {
  const sampleRate = options.sampleRate ?? 48000
  const numberOfChannels = options.numberOfChannels ?? 2
  const durationSec = options.durationSec
  if (!(durationSec > 0)) throw new Error('live-mix: renderOffline needs a positive durationSec')
  const tickSec = options.tickSec ?? 0.05
  assertTickSec(tickSec)
  const length = Math.ceil(durationSec * sampleRate)
  let virtualNow = 0
  const now = (): number => virtualNow
  const context = (options.createContext ?? defaultCreateContext)({
    numberOfChannels,
    length,
    sampleRate,
    now,
  })

  let engine: Engine | undefined
  try {
    engine = createEngine({
      ...options.engine,
      context,
      now,
      ...inertTimers(),
    })
    await options.build(engine, { stem: 'master', sampleRate, durationSec })
    const align = options.alignLatency ?? true
    const latency = align
      ? engine.alignLatency({ liveInputs: true, sends: align !== true && align.sends })
      : engine.latencyReport()

    await scheduleAhead(engine, {
      startSec: options.startSec ?? 0,
      durationSec,
      tickSec,
      setNow: (sec) => {
        virtualNow = sec
      },
    })

    const buffer = await context.startRendering()
    return {
      buffer,
      audio: planarFromAudioBuffer(buffer),
      sampleRate,
      durationSec,
      engine,
      latency,
    }
  } catch (error) {
    // Only a result carries the engine out to be disposed: a render that fails
    // lets go of its own, with every device the build had made by then, and of
    // the frame its context was made in, which nobody else can reach.
    if (engine) disposeQuietly(engine)
    releaseOfflineContext(context)
    throw error
  }
}

/** Dispose an engine whose render failed: what the caller hears of is that failure. */
function disposeQuietly(engine: Engine): void {
  try {
    engine.dispose()
  } catch {
    // A companion that broke while it was taken down; the engine is down all the same.
  }
}

/**
 * The virtual clock is stepped by `tickSec` until it is past the end: a step
 * of 0 or less never gets there, and one that is no number never ticks.
 */
function assertTickSec(tickSec: number): void {
  if (!(tickSec > 0 && Number.isFinite(tickSec))) {
    throw new Error('live-mix: the clock of a render needs a positive tickSec')
  }
}

export interface ScheduleAheadOptions {
  startSec: number
  durationSec: number
  tickSec: number
  setNow: (sec: number) => void
}

/**
 * Drive the engine's scheduler and automation loop from a virtual clock until
 * every start inside `[startSec, startSec + durationSec]` has been handed to
 * the graph. Samples a tick asks for are awaited before the tick is repeated
 * at the same virtual time, so a start is never lost to a decode in flight
 * (live, the load completes between timer ticks). One that cannot be loaded
 * ends the render: live its clip is skipped, but a file would lack it without
 * a word. Exposed for hosts that render on their own context.
 */
export async function scheduleAhead(engine: Engine, options: ScheduleAheadOptions): Promise<void> {
  const { startSec, durationSec, tickSec, setNow } = options
  assertTickSec(tickSec)
  setNow(0)
  engine.transport.seek(startSec)
  engine.transport.start(0)
  // Walk past the end by the largest lookahead so the last starts are in.
  const lookahead = Math.max(
    engine.automation.lookaheadSec,
    ...engine.tracks.map((track: AudioTrack) => Math.max(track.lookaheadSec, track.preloadSec)),
    ...engine.stretchTracks.map((track) => Math.max(track.lookaheadSec, track.preloadSec)),
    0,
  )
  const end = durationSec + lookahead + tickSec
  for (let t = 0; t <= end; t += tickSec) {
    setNow(t)
    engine.scheduler.tick()
    while (engine.samples.pendingCount > 0 || pendingStretch(engine) > 0) {
      await Promise.all([engine.samples.ready(), ...engine.stretchTracks.map((t) => t.settled())])
      engine.scheduler.tick()
    }
    engine.automation.tick()
    if (engine.transport.state !== 'playing') break
  }
  setNow(0)
}

export interface StemsOptions extends Omit<RenderOptions, 'build'> {
  /** Track names to bounce, one render each (each soloed in place). */
  stems: readonly string[]
  /** Also render the full mix under `'master'`. Default true. */
  includeMaster?: boolean
  build: RenderBuild
}

/**
 * One render per stem: the build runs each time, then the stem's track is
 * soloed in place (returns stay audible, other tracks are muted) before
 * pre-scheduling. Renders are sequential to bound memory.
 */
export async function renderStems(options: StemsOptions): Promise<Record<string, RenderResult>> {
  const results: Record<string, RenderResult> = {}
  const names = [...((options.includeMaster ?? true) ? ['master'] : []), ...options.stems]
  try {
    for (const stem of names) {
      results[stem] = await renderOffline({
        ...options,
        build: async (engine, info) => {
          await options.build(engine, { ...info, stem })
          if (stem !== 'master') {
            const track =
              engine.tracks.find((t) => t.name === stem) ??
              engine.stretchTracks.find((t) => t.name === stem)
            if (!track) throw new Error(`live-mix: renderStems: no track "${stem}"`)
            track.strip.setSolo(true, { at: 0 })
          }
        },
      })
    }
  } catch (error) {
    // The stems rendered so far are handed to nobody: let their engines go, and their contexts' frames.
    for (const stem of Object.keys(results)) {
      disposeQuietly(results[stem].engine)
      releaseOfflineContext(results[stem].engine.context)
    }
    throw error
  }
  return results
}

function pendingStretch(engine: Engine): number {
  let count = 0
  for (const track of engine.stretchTracks) count += track.pendingCount
  return count
}

/** Largest absolute sample difference between two renders (same length required). */
export function maxAbsDifference(a: PlanarAudio, b: PlanarAudio): number {
  if (a.channels.length !== b.channels.length) return Number.POSITIVE_INFINITY
  let max = 0
  for (let c = 0; c < a.channels.length; c += 1) {
    const left = a.channels[c]
    const right = b.channels[c]
    if (left.length !== right.length) return Number.POSITIVE_INFINITY
    for (let i = 0; i < left.length; i += 1) {
      const diff = Math.abs(left[i] - right[i])
      if (diff > max) max = diff
    }
  }
  return max
}
