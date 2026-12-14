// The ducking and the ceilings of a page without audio worklets. Browsers keep
// those for pages they count as secure, and a game that is still being made is
// often opened by the address of the machine it is made on, which does not count.
// The voice would drown in the music there, and every loud moment would clip.
//
// The mixer knows from when until when a line is said. So this ducking is a gain
// that is told those times, and it need not hear the voice. The ceiling is a
// compressor, which is too slow for the first milliseconds of a blow, and a
// curve that bends those.

import { type Bus } from '../core/buses/Bus'
import { type Device } from '../core/devices/Device'
import { defineNodeDevice, NodeDevice } from '../core/devices/native/NodeDevice'
import { dbToGain } from '../core/devices/native/units'

/** What turns the rest of the mix down while somebody speaks. */
export interface Ducking {
  /** Somebody speaks from `from` to `until`. */
  speak(from: number, until: number): void
  /** They stop at `at` after all. */
  stop(at: number): void
  /** From `at` on only this much of it is done, from 0 to 1: nothing steps back for a voice nobody hears. */
  share(value: number, at: number): void
  dispose(): void
}

/** A bus that steps back, and how far, in dB. */
export interface Ducked {
  readonly bus: Bus
  readonly db: number
}

/**
 * The numbers of both, from use. Times in seconds. The way back begins half a
 * second before that of the worklets and is slower: the one is within a decibel
 * 1.3 s after a line, the other after 1.6.
 */
const PLAIN = {
  /** The time constants of the way down and of the way back, and how long it waits in between. */
  down: 0.02,
  hold: 0.3,
  back: 0.6,
  /** Where the compressor sets in, in dB below the ceiling, and how steep and how fast it is. */
  underDb: 2,
  ratio: 20,
  attack: 0.002,
  /** Where the curve begins to bend, in dB below the ceiling, which it never reaches. */
  kneeDb: 1,
} as const

/** Whether `context` has worklets. On an insecure page it has not. */
export function hasWorklets(context: BaseAudioContext): boolean {
  return (context as Partial<BaseAudioContext>).audioWorklet !== undefined
}

/** Ducking drawn from the lines' own times. */
export function createPlainDucking(context: BaseAudioContext, ducked: readonly Ducked[]): Ducking {
  const ducks = ducked.map(({ bus, db }) => {
    const node = context.createGain()
    const device = deviceOf(context, 'ducking-without-worklets', [node])
    bus.addInsert(device)
    return { device, gain: node.gain, depth: 1 - dbToGain(-db) }
  })
  let part = 1
  /** The line that is said, or was said last. */
  let line = { from: Infinity, until: -Infinity }
  /** Takes back what was to happen from `at` on. The gain stays on the way it is on. */
  const clear = (at: number): void => {
    for (const { gain } of ducks) gain.cancelScheduledValues(at)
  }
  const down = (at: number): void => {
    for (const { gain, depth } of ducks) gain.setTargetAtTime(1 - depth * part, at, PLAIN.down)
  }
  const back = (at: number): void => {
    for (const { gain } of ducks) gain.setTargetAtTime(1, at + PLAIN.hold, PLAIN.back)
  }
  return {
    speak(from, until) {
      line = { from, until }
      clear(from)
      down(from)
      back(until)
    },
    stop(at) {
      line.until = at
      clear(at)
      back(at)
    },
    share(value, at) {
      part = value
      // The way back is set already, and stays where it is.
      if (at < line.until) down(Math.max(at, line.from))
    },
    dispose() {
      for (const { device } of ducks) device.dispose()
    },
  }
}

/** Keeps what goes through it below `ceilingDb`, as well as a compressor and a curve can. */
export function createPlainLimiter(
  context: BaseAudioContext,
  ceilingDb: number,
  releaseSec: number,
): Device {
  const setsInAt = ceilingDb - PLAIN.underDb
  const compressor = context.createDynamicsCompressor()
  const { threshold, knee, ratio, attack, release } = compressor
  threshold.value = setsInAt
  knee.value = 0
  ratio.value = PLAIN.ratio
  attack.value = PLAIN.attack
  release.value = releaseSec
  const level = context.createGain()
  level.gain.value = withoutMakeup(setsInAt, PLAIN.ratio)
  const bend = context.createWaveShaper()
  bend.curve = bentUnder(ceilingDb)
  bend.oversample = '4x'
  compressor.connect(level).connect(bend)
  return deviceOf(context, 'limiter-without-worklets', [compressor, level, bend])
}

/**
 * The gain that puts a compressor node back to the level it was given. By the
 * standard such a node turns everything up, and nothing switches that off: by 0.6
 * of the decibels it would take from a sound at full scale.
 */
function withoutMakeup(thresholdDb: number, ratio: number): number {
  const takenDb = thresholdDb - thresholdDb / ratio
  return dbToGain(0.6 * takenDb)
}

/** The curve of a sound that is left alone up to its knee and from there on nears the ceiling. */
function bentUnder(ceilingDb: number): Float32Array<ArrayBuffer> {
  const knee = dbToGain(ceilingDb - PLAIN.kneeDb)
  const above = dbToGain(ceilingDb) - knee
  const steps = 2048
  const curve = new Float32Array(2 * steps + 1)
  for (let i = -steps; i <= steps; i += 1) {
    const size = Math.abs(i) / steps
    const bent = size <= knee ? size : knee + above * Math.tanh((size - knee) / above)
    curve[steps + i] = Math.sign(i) * bent
  }
  return curve
}

/** A chain of nodes with nothing to turn, as a bus and the master take one. */
function deviceOf(context: BaseAudioContext, id: string, nodes: readonly AudioNode[]): Device {
  const graph = { input: nodes[0], output: nodes[nodes.length - 1], nodes, apply: {} }
  return new NodeDevice(context, defineNodeDevice({ id, params: {}, build: () => graph }))
}
