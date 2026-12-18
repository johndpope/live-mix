// One voice: a stretch of decoded sound on its way into the mix. What has no
// place in the world goes straight in. What has one gets a side, the dark of
// distance and walls, and its share of the room.

import { dbToGain, FLAT_CUT_Q_DB } from '../core/devices/native/units'
import { createPan } from '../core/pan'
import { HELD } from './held'
import { type Loader } from './loader'
import { type Lost } from './lost'
import { type Entry, type Mixer } from './mixer'
import { type HeardPlace, SPACE } from './place'
import { type Report } from './report'

/** What everything that plays is given. */
export interface Stage {
  readonly context: BaseAudioContext
  readonly mixer: Mixer
  readonly loader: Loader
  /** What could not be had. */
  readonly lost: Lost
  readonly report: Report
  /** What chance is drawn from. */
  readonly seed: number
  /** Whether anything is heard just now. */
  isHeard(): boolean
}

/** What to play, and how. Times in seconds. */
export interface VoiceOptions {
  readonly buffer: AudioBuffer
  readonly to: Entry
  readonly at: number
  readonly gainDb: number
  /** Where it is heard. Null for what is nowhere. */
  readonly place: HeardPlace | null
  /** Where in the buffer it begins (default 0), and how much of it is played (default all of it). */
  readonly from?: number
  readonly seconds?: number
  /** It goes round, comes in on a curve, and can be moved (default false). */
  readonly held?: boolean
  /** The ramps at its two ends. What is cut out of a longer recording would click without them. */
  readonly fadeIn?: number
  readonly fadeOut?: number
}

/** A voice that plays. */
export interface Voice {
  /** When it has ended. One that goes round does when it is stopped. */
  readonly until: number
  /** Brings one that is held to another place and level, on curves. */
  follow(gainDb: number, place: HeardPlace | null, at: number): void
  /** It fades from `at` on and is gone `seconds` later. One that has not begun by then never does. */
  stop(at: number, seconds: number): void
  /** Takes it down. */
  dispose(): void
}

/** An approach is as good as there after this many of its time constants: 60 dB of the way. */
const THERE = 7

/** Plays a stretch of sound. */
export function playVoice(context: BaseAudioContext, options: VoiceOptions): Voice {
  const { buffer, to, place, held = false, from = 0 } = options
  const { seconds = buffer.duration - from, fadeIn = 0, fadeOut = 0 } = options
  // One that began between two samples would be read between its own all along, and lose its top.
  const at = Math.round(options.at * context.sampleRate) / context.sampleRate
  const source = context.createBufferSource()
  source.buffer = buffer
  const gain = context.createGain()
  const nodes: AudioNode[] = [source, gain]
  let level = dbToGain(options.gainDb + (place?.gainDb ?? 0))
  let until = held ? Infinity : at + seconds

  let lowpass: BiquadFilterNode | null = null
  let pan: StereoPannerNode | null = null
  let room: GainNode | null = null
  if (place) {
    // What is near is heard whole. One that is held may go away.
    if (held || place.lowpassHz < SPACE.openHz) {
      lowpass = context.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.Q.value = FLAT_CUT_Q_DB
      lowpass.frequency.value = place.lowpassHz
      nodes.push(lowpass)
    }
    pan = createPan(context)
    pan.pan.value = place.pan
    room = context.createGain()
    room.gain.value = place.room
    nodes.push(pan, room)
  }
  if (lowpass) source.connect(lowpass).connect(gain)
  else source.connect(gain)
  if (pan && room) {
    gain.connect(pan).connect(to.out)
    gain.connect(room).connect(to.room)
  } else {
    gain.connect(to.out)
  }

  if (held) {
    source.loop = true
    gain.gain.value = 0
    gain.gain.setTargetAtTime(level, at, HELD.rise)
    source.start(at, from)
  } else {
    if (fadeIn > 0) {
      gain.gain.setValueAtTime(0, at)
      gain.gain.linearRampToValueAtTime(level, at + fadeIn)
    } else {
      gain.gain.value = level
    }
    if (fadeOut > 0) {
      gain.gain.setValueAtTime(level, until - fadeOut)
      gain.gain.linearRampToValueAtTime(0, until)
    }
    source.start(at, from, seconds)
  }

  return {
    get until() {
      return until
    },
    follow(gainDb, next, time) {
      const goal = dbToGain(gainDb + (next?.gainDb ?? 0))
      gain.gain.setTargetAtTime(goal, time, goal > level ? HELD.rise : HELD.fall)
      level = goal
      if (!next) return
      lowpass?.frequency.setTargetAtTime(next.lowpassHz, time, HELD.move)
      pan?.pan.setTargetAtTime(next.pan, time, HELD.move)
      room?.gain.setTargetAtTime(next.room, time, HELD.move)
    },
    stop(time, over) {
      const end = time + over
      if (end >= until) return
      until = end
      gain.gain.cancelScheduledValues(time)
      gain.gain.setTargetAtTime(0, time, over / THERE)
      source.stop(end)
    },
    dispose() {
      // A browser holds on to a source until it has ended, and to all of its sound, whatever it goes into.
      source.stop()
      for (const node of nodes) node.disconnect()
    },
  }
}
