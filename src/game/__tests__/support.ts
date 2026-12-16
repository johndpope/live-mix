// What the tests of the game's sound share: sounds to put into a bank, and ways
// to say how loud something is at a time.

import { decodeWav, encodeWav } from '../../core/render/encode'
import { asAudioContext, HeadlessBuffer, type HeadlessContext } from '../../headless/context'
import { contextOf, RATE, rendered } from '../../headless/__tests__/context-support'
import { createGameAudio, type GameAudio, type GameAudioOptions } from '../game-audio'
import { type GameNames } from '../ready'
import { type BankFile, type GameBank, type GameClock, type GameEvent } from '../types'

/** A sine of `seconds` that peaks at `level`. */
export function tone(hz: number, seconds: number, level = 1, rate = RATE): Float32Array {
  return Float32Array.from(
    { length: Math.round(seconds * rate) },
    (_, i) => level * Math.sin((2 * Math.PI * hz * i) / rate),
  )
}

/** The power of `samples` from one second to another, in dB: 0 for a steady 1. */
export function rmsDb(samples: Float32Array, from: number, to: number, rate = RATE): number {
  let sum = 0
  const [first, last] = [Math.round(from * rate), Math.round(to * rate)]
  for (let i = first; i < last; i += 1) sum += samples[i] * samples[i]
  return 10 * Math.log10(sum / (last - first))
}

/** The furthest of `samples` from 0 between two seconds, in dB. */
export function peakDb(samples: Float32Array, from: number, to: number, rate = RATE): number {
  let most = 0
  for (let i = Math.round(from * rate); i < Math.round(to * rate); i += 1) {
    most = Math.max(most, Math.abs(samples[i]))
  }
  return 20 * Math.log10(most)
}

/**
 * `context` as somebody sees it for whom some of it is other than it is, or
 * missing. The render under it goes on as it was. A worklet node cannot be
 * made on what this gives: it wants the context itself.
 */
export function seenAs(
  context: HeadlessContext,
  other: Readonly<Record<string, unknown>>,
): OfflineAudioContext {
  const seen = new Proxy(context, {
    get(target, key) {
      if (typeof key === 'string' && Object.hasOwn(other, key)) return other[key]
      const value = Reflect.get(target, key, target) as unknown
      return typeof value === 'function' ? (value.bind(target) as unknown) : value
    },
  })
  return asAudioContext(seen)
}

/** What is other about the context of an insecure page. */
export const WITHOUT_WORKLETS = { audioWorklet: undefined }

/** Has `act` done while the render stands at `time`. */
export function at(context: HeadlessContext, time: number, act: () => void): void {
  void context.suspend(time).then(() => {
    act()
    return context.resume()
  })
}

/** Files that are only in memory: how each is loaded, and what was asked for so far. */
export interface Shelf {
  readonly load: (url: string) => Promise<ArrayBuffer>
  readonly asked: string[]
}

/** A WAV file with one channel. */
export function encoded(samples: Float32Array): ArrayBuffer {
  return encodeWav({ channels: [samples], sampleRate: RATE }, { bitDepth: 32 })
}

/** A shelf of WAV files, each with its channels. What is not on it is not to be had. */
export function shelf(
  files: Readonly<Record<string, readonly Float32Array[]>>,
  sampleRate = RATE,
): Shelf {
  const asked: string[] = []
  return {
    asked,
    load(url) {
      asked.push(url)
      if (!Object.hasOwn(files, url)) return Promise.reject(new Error('there is no such file'))
      return Promise.resolve(encodeWav({ channels: files[url], sampleRate }, { bitDepth: 32 }))
    },
  }
}

/** Reads a WAV file as a context's decoder does, at the rate of the file. */
export function decode(data: ArrayBuffer): Promise<HeadlessBuffer> {
  const { channels, sampleRate } = decodeWav(data)
  return Promise.resolve(
    new HeadlessBuffer({ length: channels[0].length, sampleRate, channels: [...channels] }),
  )
}

/** How much of a sine of `hz` is in `samples` between two seconds, in dB under one that peaks at 1. */
export function toneDb(samples: Float32Array, hz: number, from: number, to: number): number {
  const [first, last] = [Math.round(from * RATE), Math.round(to * RATE)]
  let [along, across] = [0, 0]
  for (let i = first; i < last; i += 1) {
    const share = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i - first)) / (last - first))
    const turn = (2 * Math.PI * hz * i) / RATE
    along += share * samples[i] * Math.cos(turn)
    across += share * samples[i] * Math.sin(turn)
  }
  return 20 * Math.log10((4 * Math.hypot(along, across)) / (last - first))
}

/** A render that is stepped as somebody plays: it stops every so often, and what is due is done. */
export interface Rehearsal {
  readonly clock: GameClock
  /** Has `act` done at the stop at or after `time`. */
  readonly at: (time: number, act: () => void) => void
  /** The two channels of it. */
  readonly render: () => Promise<Float32Array[]>
}

/** How far apart the stops of a rehearsal are, in seconds. */
const STOP = 0.05

/** Rehearses on `context`: nothing in it can be waited for, so all of it has to be there before. */
export function rehearsal(context: HeadlessContext): Rehearsal {
  const runs = new Set<() => void>()
  const cues: { time: number; act: () => void }[] = []
  // What fails at a stop fails the test, and not the render, which would stand there for ever.
  const failures: unknown[] = []
  const stops = Math.floor(context.length / context.sampleRate / STOP - 0.1)
  for (let stop = 0; stop <= stops; stop += 1) {
    const time = stop * STOP
    at(context, time, () => {
      try {
        for (const cue of cues) {
          if (cue.time > time - STOP + 1e-6 && cue.time <= time + 1e-6) cue.act()
        }
        for (const run of [...runs]) run()
      } catch (error) {
        failures.push(error)
      }
    })
  }
  return {
    clock: {
      now: () => context.currentTime,
      every(_, run) {
        runs.add(run)
        return () => runs.delete(run)
      },
    },
    at(time, act) {
      cues.push({ time, act })
    },
    async render() {
      const heard = await rendered(context)
      if (failures.length > 0) throw failures[0]
      return heard
    },
  }
}

/** Several sounds at once, as long as the first. */
export function together(...sounds: readonly Float32Array[]): Float32Array {
  return sounds[0].map((_, i) => sounds.reduce((sum, samples) => sum + (samples[i] ?? 0), 0))
}

/** One sound after the other, and silence as a number of seconds. */
export function inTurn(...sounds: readonly (Float32Array | number)[]): Float32Array {
  return Float32Array.from(
    sounds.flatMap((each) =>
      typeof each === 'number' ? Array.from(new Float32Array(Math.round(each * RATE))) : [...each],
    ),
  )
}

/** What a bank says of a file that is all sound. */
export function fileOf(url: string, samples: Float32Array): BankFile {
  return { url, start: 0, frames: samples.length, sampleRate: RATE }
}

/** When something is first heard after `from`, in seconds: louder than 60 dB under full scale. */
export function onset(samples: Float32Array, from: number): number {
  const first = Math.round(from * RATE)
  for (let i = first; i < samples.length; i += 1) if (Math.abs(samples[i]) > 0.001) return i / RATE
  return Infinity
}

export interface GameSetUp extends Partial<Omit<GameAudioOptions, 'bank'>> {
  /** The sounds its files hold, by address. */
  readonly files?: Readonly<Record<string, Float32Array>>
  /** What is loaded before it begins (default: what the game has loaded by itself). */
  readonly names?: GameNames
  /** What it asks for before anything is made for it. */
  readonly before?: (audio: GameAudio) => void
  /** Whether its context has worklets (default true). */
  readonly worklets?: boolean
}

/** A game that is rehearsed. */
export interface Rehearsed {
  readonly audio: GameAudio
  readonly events: readonly GameEvent[]
  at(time: number, act: (audio: GameAudio) => void): void
  render(): Promise<Float32Array[]>
}

/** A game of `seconds` with `bank`, rehearsed: what it needs is loaded, and it is awake. */
export async function gameOf(
  seconds: number,
  bank: Omit<GameBank, 'format'>,
  { files = {}, names, before = () => {}, worklets = true, ...options }: GameSetUp = {},
): Promise<Rehearsed> {
  const context = contextOf(Math.round(seconds * RATE), { decode })
  const { clock, at, render } = rehearsal(context)
  const events: GameEvent[] = []
  const { load } = shelf(
    Object.fromEntries(Object.entries(files).map(([url, samples]) => [url, [samples]])),
  )
  const audio = createGameAudio({
    bank: { format: 1, ...bank },
    context: () => (worklets ? asAudioContext(context) : seenAs(context, WITHOUT_WORKLETS)),
    clock,
    load,
    seed: 1,
    onEvent: (event) => void events.push(event),
    ...options,
  })
  before(audio)
  await audio.prepare(names)
  audio.wake()
  return { audio, events, at: (time, act) => at(time, () => act(audio)), render }
}
