// The room somebody is in. What is placed in a game is heard with the room
// around it, so stepping into a tunnel has to sound like one, and a door is no
// place to cut a sound. The room that is left keeps what it was given until it
// has rung out, and what comes new goes less into that one and more into the
// next, for about four seconds.
//
// A room has walls as well. They keep what is outside them out: first its top,
// then nearly all of it.
//
// What feeds a room goes to nothing in a straight line. A feed that only came
// near nothing would keep the room, which costs the most of anything here, at
// work for ever.

import { ParamRamper } from '../core/automation/scheduled-param'
import { dbToGain, FLAT_CUT_Q_DB } from '../core/devices/native/units'
import { generateSpaceImpulse, spaceColour, type SpaceOptions } from '../core/tracks/space'
import { SpaceRoom } from '../core/tracks/SpaceRoom'
import { SPACES } from './spaces'
import { type BankRoom } from './types'

/** How long it takes to come from one room into the next, in seconds. */
const CROSSING = 4

/** As soon as a change can be over without a click, in seconds. */
export const SOONEST = 0.01

/** How long a change of the room or of the ambience takes that is to take `over` seconds, or what it always does. */
export const crossingOf = (over: number | undefined): number =>
  over === undefined ? CROSSING : Math.max(SOONEST, over)

/** The same where there was no room before, or nobody heard it: there is nothing to cross over from. */
const AT_ONCE = 0.005

/** How long after its tail a room is taken down, in seconds. */
const MARGIN = 0.5

/** The rooms of a game, of which one is near at most. */
export interface Rooms {
  /** What goes in here is heard in the room. */
  readonly input: AudioNode
  /**
   * From `at` on the room called `name` is near, or none. The way there takes its time, or none at
   * all, or `over` seconds where that is said.
   */
  enter(name: string | null, at: number, atOnce?: boolean, over?: number): void
  /** Makes what a room answers with ahead: for a big one that is a good part of a second's work. */
  prepare(name: string): void
  /** Takes down the rooms that have rung out. Asked now and then. */
  step(now: number): void
  dispose(): void
}

interface Standing {
  readonly feed: GainNode
  readonly ramp: ParamRamper
  readonly room: SpaceRoom
  readonly wet: GainNode
  /** When it will have rung out. */
  until: number
}

/** Makes the rooms of a bank, each when somebody first steps into it. What they answer goes to `out`. */
export function createRooms(
  context: BaseAudioContext,
  bank: Readonly<Record<string, BankRoom>>,
  out: AudioNode,
): Rooms {
  const input = context.createGain()
  const impulses = new Map<string, AudioBuffer>()
  const standing = new Map<string, Standing>()
  let near: string | null = null

  const spaceOf = (name: string): SpaceOptions | undefined => {
    const space = Object.hasOwn(bank, name) ? bank[name].space : undefined
    if (typeof space !== 'string') return space
    return Object.hasOwn(SPACES, space) ? SPACES[space as keyof typeof SPACES] : undefined
  }

  const impulseOf = (name: string, space: SpaceOptions): AudioBuffer => {
    const made = impulses.get(name) ?? generateSpaceImpulse(context, space)
    impulses.set(name, made)
    return made
  }

  /** Puts a room up, with nothing going into it yet. One with no space is none. */
  const build = (name: string, at: number): Standing | undefined => {
    const space = spaceOf(name)
    if (!space) return undefined
    const wet = context.createGain()
    wet.gain.value = dbToGain(bank[name].wet ?? 0)
    wet.connect(out)
    const room = new SpaceRoom(
      context,
      { connect: (node) => void node.connect(wet), forget: () => undefined },
      { impulse: impulseOf(name, space), ...spaceColour(space) },
    )
    const feed = context.createGain()
    feed.gain.value = 0
    const ramp = new ParamRamper(feed.gain)
    ramp.set(0, at)
    input.connect(feed)
    feed.connect(room.entry)
    const built = { feed, ramp, room, wet, until: Infinity }
    standing.set(name, built)
    return built
  }

  const takeDown = (name: string, { feed, room, wet }: Standing): void => {
    standing.delete(name)
    input.disconnect(feed)
    feed.disconnect()
    room.dispose()
    wet.disconnect()
  }

  return {
    input,
    enter(name, at, atOnce = false, over) {
      if (name === near) return
      const isAtOnce = over === undefined && (atOnce || near === null)
      const crossing = isAtOnce ? AT_ONCE : crossingOf(over)
      /** How long it takes to get there: somebody who turns round in the door is back at once. */
      const wayTo = (goal: number, { ramp }: Standing): number =>
        crossing * Math.abs(goal - (ramp.valueAt(at) ?? 0))
      for (const [each, its] of standing) {
        const way = wayTo(0, its)
        const gone = at + way + its.room.tailSec + MARGIN
        // A time that is said is for all that is left: a room from before, left in a longer one, is so in this.
        const goesNow = over !== undefined && each !== name && its.until > gone
        if (each !== near && !goesNow) continue
        its.ramp.rampTo(0, at, way)
        its.until = gone
      }
      near = name
      if (name === null) return
      const next = standing.get(name) ?? build(name, at)
      if (!next) return
      next.ramp.rampTo(1, at, wayTo(1, next))
      next.until = Infinity
    },
    prepare(name) {
      const space = spaceOf(name)
      if (space) impulseOf(name, space)
    },
    step(now) {
      for (const [name, each] of standing) if (each.until <= now) takeDown(name, each)
    },
    dispose() {
      for (const [name, each] of standing) takeDown(name, each)
      input.disconnect()
    },
  }
}

// ---------------------------------------------------------------- the walls

/** What walls leave of a sound outside them. */
export interface Walled {
  /** Two low-passes stand here. */
  readonly hz: number
  /** The gain of what comes through, and of what of it is heard in the room. */
  readonly gain: number
  readonly room: number
}

/** The corners of the low-passes with the walls open, half shut and shut. */
const WALLS_HZ = [16000, 900, 300] as const

/** What walls that are shut by so much, from 0 to 1, leave of what is outside. */
export function wallsOf(shut: number): Walled {
  const toHalf = Math.min(1, 2 * shut)
  const toShut = Math.max(0, 2 * shut - 1)
  const [open, half, most] = WALLS_HZ
  // The top goes early on the way: a window that is pulled to is heard at once.
  const hz = open * (half / open) ** (toHalf ** 0.7)
  return {
    hz: hz * (most / half) ** toShut,
    gain: (1 - 0.5 * toHalf) * (1 - 0.82 * toShut),
    room: (1 - 0.65 * toHalf) * (1 - 0.95 * toShut),
  }
}

/** The walls between what is outside and whoever listens. */
export interface Walls {
  /** What is outside goes in here, and here what of it is to be heard in the room. */
  readonly out: AudioNode
  readonly room: AudioNode
  /** Shuts them by `shut`, from 0 to 1, while the room changes, or at once, or in `over` seconds where that is said. */
  close(shut: number, at: number, atOnce: boolean, over?: number): void
  dispose(): void
}

/** Puts up walls, which stand open. What comes through goes to `out`, and what of it is for the room to `room`. */
export function createWalls(context: BaseAudioContext, out: AudioNode, room: AudioNode): Walls {
  const lowpass = (): BiquadFilterNode => {
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.Q.value = FLAT_CUT_Q_DB
    filter.frequency.value = WALLS_HZ[0]
    return filter
  }
  const [first, second, forRoom] = [lowpass(), lowpass(), lowpass()]
  const [gain, roomGain] = [context.createGain(), context.createGain()]
  first.connect(second).connect(gain).connect(out)
  forRoom.connect(roomGain).connect(room)
  return {
    out: first,
    room: forRoom,
    close(shut, at, atOnce, over) {
      const left = wallsOf(shut)
      // An approach: after three of its time constants, when the rooms have crossed, it is as good as there.
      const constant = over === undefined && atOnce ? AT_ONCE : crossingOf(over) / 3
      for (const { frequency } of [first, second, forRoom]) {
        frequency.setTargetAtTime(left.hz, at, constant)
      }
      gain.gain.setTargetAtTime(left.gain, at, constant)
      roomGain.gain.setTargetAtTime(left.room, at, constant)
    },
    dispose() {
      for (const node of [first, second, forRoom, gain, roomGain]) node.disconnect()
    },
  }
}
