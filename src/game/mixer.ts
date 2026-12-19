// The mix of a game: four groups, each with a volume a player sets, the room
// around what is placed, and what holds it all together.
//
//   music ──► steps back for a sting ─┐
//   stings ───────────────────────────┴─► music ────► [ducker] ────┐
//   ambience ──► walls ─────────────────► ambience ─► [ducker] ────┤
//   effects ────────────────────────────► effects ─────────────────┼─► gate ─► [ceiling]
//   voice ──────────────────────────────► voice ────► [ceiling] ───┤
//   of each, what the room hears ───────► its own bus ─► the room ─┘
//
// Every group is two buses: one for what is heard of it as it is, and one for
// what the room hears. They are turned down together. Music that steps back for
// a voice and leaves its room as loud as it was has not stepped back.
//
// The ducking and the two ceilings are worklets, whose files are loaded while
// the rest is already there. Where a page cannot have them, `plain.ts` does their
// work. The ceilings are the true-peak limiter twice. Of the limiters there are
// it is the one that promises nothing above a level and changes nothing under it.

import { type Bus, renderNotBegun } from '../core/buses/Bus'
import { type Device } from '../core/devices/Device'
import { dbToGain } from '../core/devices/native/units'
import { type Engine } from '../core/Engine'
import { loadDuckerProcessor } from '../dsp/devices/ducker'
import { createTruePeakLimiter } from '../dsp/devices/true-peak-limiter'
import { LINES } from './lines'
import {
  createPlainDucking,
  createPlainLimiter,
  type Ducked,
  type Ducking,
  hasWorklets,
} from './plain'
import { reasonOf } from './report'
import { createRooms, createWalls } from './rooms'
import { type GameBank, type GameBus, type GameMeters } from './types'

/** How far what else sounds steps back under a spoken line, in dB. */
const UNDER_VOICE = { music: 9, ambience: 6 } as const

/**
 * How the duckers follow: down over 40 ms, held for 300 after a line, back in
 * 450. By this scale the key has to fall to a third before anything comes up
 * again, which is 0.8 s after the line.
 */
const DUCKER = { attackMs: 40, holdMs: 300, releaseMs: 450, gainScale: 28, timeConstant: 0.04 }

/**
 * A steady sound nobody hears, which keys the duckers from the beginning of a
 * line to its end. The voice alone would let the music up in every pause it makes.
 */
const STEADY_KEY = 0.1

/**
 * The ceilings, each a true peak in dB, and how fast they let go. The voice has a
 * lower one of its own: a shout turns itself down before it turns down the mix.
 */
export const CEILINGS = {
  mix: { ceilingDb: -1, releaseMs: 200 },
  voice: { ceilingDb: -4, releaseMs: 120 },
} as const

/** The true peak over which nothing of a game with this bank comes out, in dB. */
export const ceilingOf = ({ mix }: GameBank): number => mix?.ceiling ?? CEILINGS.mix.ceilingDb

/** Time constants in seconds: of a volume, and of the music on its way back for a sting and forward again. */
const MOVES = { volume: 0.04, back: 0.1, forward: 0.6 } as const

/**
 * How long the sound counts as just begun, in seconds, from use. A game says
 * where somebody is right after the press that lets it sound, and nobody has
 * heard them anywhere else.
 */
const JUST_BEGUN = 0.2

/** Where the sound of a group goes in. */
export interface Entry {
  readonly out: AudioNode
  /** What goes in here is heard in the room. */
  readonly room: AudioNode
}

/** The mix of a game, on an engine of its own. */
export interface Mixer {
  readonly music: Entry
  /** Short pieces laid over the music, in its group. */
  readonly stings: Entry
  readonly ambience: Entry
  readonly effects: Entry
  readonly voice: Entry
  /** Settles when the ducking and the ceilings are in place, whichever they are. It never fails. */
  readonly whole: Promise<void>
  /** Whether they are. */
  readonly isWhole: boolean
  /** The volume of a group, or of everything, from 0 to 1. It is heard as its square. */
  volume(of: GameBus | 'all', value: number, at: number): void
  /** Lets the sound out, or shuts it in. The volumes stay as they are. */
  open(open: boolean, at: number, timeConstant: number): void
  /** The music steps back by `db` from `at` until `until`. */
  stepBack(db: number, at: number, until: number): void
  /** A line is said from `at` until `until`: the rest steps back for it. */
  speak(at: number, until: number): void
  /** It ends at `at` after all. */
  hush(at: number): void
  /** The room somebody is in from `at` on, and in how many seconds they come into it where that is said. */
  enter(room: string | null, at: number, over?: number): void
  /** Makes the sound of a room ahead. */
  prepareRoom(room: string): void
  /** Asked now and then: what has rung out is taken down. */
  step(now: number): void
  dispose(): void
}

/**
 * Builds the mix of `bank` on `engine`, which is shut until `open`. `say` is told
 * what is not as it should be, and `meters` hear the groups.
 */
export function createMixer(
  engine: Engine,
  bank: GameBank,
  say: (sentence: string) => void,
  meters: GameMeters = {},
): Mixer {
  const { context, master } = engine
  const trimOf = (name: GameBus): number => dbToGain(bank.mix?.[name] ?? 0)
  const joints: GainNode[] = []
  const jointTo = (goal: AudioNode): GainNode => {
    const joint = context.createGain()
    joint.connect(goal)
    joints.push(joint)
    return joint
  }
  const fromRooms = jointTo(master.input)
  if (meters.rooms) fromRooms.connect(meters.rooms)
  const rooms = createRooms(context, bank.rooms ?? {}, fromRooms)
  const group = (name: GameBus): { out: Bus; room: Bus } => {
    // What joins a bus late has it wired anew, and whatever it goes into then adds it up after all others.
    // Which worklet is there first is up to the network, and a sum in another order is another one in its
    // last bit. So each group goes in through a node that stays where it is: a render is the same each time.
    const out = engine.addBus(name, { gain: trimOf(name), destination: jointTo(master.input) })
    const meter = meters[name]
    if (meter) out.addTap(meter)
    return {
      out,
      room: engine.addBus(`${name} room`, { gain: trimOf(name), destination: rooms.input }),
    }
  }
  const groups = {
    music: group('music'),
    ambience: group('ambience'),
    effects: group('effects'),
    voice: group('voice'),
  }
  const entryOf = ({ out, room }: { out: Bus; room: Bus }): Entry => ({
    out: out.input,
    room: room.input,
  })

  const back = {
    out: jointTo(groups.music.out.input),
    room: jointTo(groups.music.room.input),
  }
  const walls = createWalls(context, groups.ambience.out.input, groups.ambience.room.input)

  let all = 1
  let isOpen = false
  let begun = Infinity
  let stepped = { db: 0, until: -Infinity }
  let part = 1
  let disposed = false
  const own: Device[] = []

  /** Moves a fader there, or puts it there where no sound was made yet. */
  const move = (bus: Bus, level: number, at: number, timeConstant: number): void => {
    bus.setLevel(level, renderNotBegun(context) ? {} : { at, timeConstant })
  }

  // ---------------------------------------------------------------- the ducking and the ceilings

  const ducked: Ducked[] = [
    { bus: groups.music.out, db: UNDER_VOICE.music },
    { bus: groups.music.room, db: UNDER_VOICE.music },
    { bus: groups.ambience.out, db: UNDER_VOICE.ambience },
    { bus: groups.ambience.room, db: UNDER_VOICE.ambience },
  ]
  let ducking: Ducking | null = null
  /** The line that is said, for a ducking that comes while it is. */
  let spoken: { from: number; until: number } | null = null

  const duckWith = (made: Ducking): void => {
    ducking = made
    made.share(part, context.currentTime)
    if (spoken) made.speak(spoken.from, spoken.until)
  }

  const stopVoiceWith = (device: Device): void => {
    own.push(device)
    if (disposed) device.dispose()
    else groups.voice.out.addInsert(device)
  }

  let said = false
  /** Puts one of the three in: by its worklet, or where that fails by plain nodes. */
  const join = async (worklet: () => Promise<unknown>, plain: () => unknown): Promise<void> => {
    let why = 'a browser has them only on a page that came over https or from this machine'
    if (hasWorklets(context)) {
      try {
        await worklet()
        return
      } catch (error) {
        why = reasonOf(error)
      }
    }
    if (disposed) return
    if (!said) {
      say(
        `The mix does without audio worklets: ${why}. Plainer nodes turn the music down under a voice and hold the loud moments, less exactly, and no change to the bank brings them back.`,
      )
    }
    said = true
    await plain()
  }

  const { voice } = CEILINGS
  const mix = { ...CEILINGS.mix, ceilingDb: ceilingOf(bank) }
  const joining = [
    join(
      async () => duckWith(await createWorkletDucking(engine, ducked, groups.voice.out)),
      () => duckWith(createPlainDucking(context, ducked)),
    ),
    join(
      async () => stopVoiceWith(await createTruePeakLimiter(context, { params: voice })),
      () => stopVoiceWith(createPlainLimiter(context, voice.ceilingDb, voice.releaseMs / 1000)),
    ),
    join(
      () => master.installLimiter(() => createTruePeakLimiter(context, { params: mix })),
      () =>
        master.installLimiter(() =>
          createPlainLimiter(context, mix.ceilingDb, mix.releaseMs / 1000),
        ),
    ),
  ]
  let isWhole = false
  const whole = Promise.allSettled(joining).then(() => {
    isWhole = true
    // What comes to the ceiling can be heard once the ceiling is there: where it goes in, all else is let go.
    if (meters.mix && !disposed) master.output.connect(meters.mix)
  })

  return {
    music: back,
    stings: entryOf(groups.music),
    ambience: walls,
    effects: entryOf(groups.effects),
    voice: entryOf(groups.voice),
    whole,
    get isWhole() {
      return isWhole
    },
    volume(of, value, at) {
      const level = value * value
      if (of === 'all') {
        all = level
        if (isOpen) move(master, all, at, MOVES.volume)
        return
      }
      for (const bus of [groups[of].out, groups[of].room]) {
        move(bus, trimOf(of) * level, at, MOVES.volume)
      }
      if (of !== 'voice') return
      part = level
      ducking?.share(part, at)
    },
    open(open, at, timeConstant) {
      isOpen = open
      if (open) begun = Math.min(begun, at)
      move(master, open ? all : 0, at, timeConstant)
    },
    stepBack(db, at, until) {
      // What one before it still holds down stays down.
      stepped = { db: at < stepped.until ? Math.max(db, stepped.db) : db, until }
      for (const { gain } of [back.out, back.room]) {
        gain.cancelScheduledValues(at)
        gain.setTargetAtTime(dbToGain(-stepped.db), at, MOVES.back)
        gain.setTargetAtTime(1, until, MOVES.forward)
      }
    },
    speak(at, until) {
      spoken = { from: at - LINES.lead, until }
      ducking?.speak(spoken.from, until)
    },
    hush(at) {
      spoken = null
      ducking?.stop(at)
    },
    enter(room, at, over) {
      const atOnce = at < begun + JUST_BEGUN
      rooms.enter(room, at, atOnce, over)
      const { muffle = 0 } = (room === null ? undefined : bank.rooms?.[room]) ?? {}
      walls.close(muffle, at, atOnce, over)
    },
    prepareRoom(room) {
      rooms.prepare(room)
    },
    step(now) {
      rooms.step(now)
    },
    dispose() {
      disposed = true
      ducking?.dispose()
      for (const device of own) device.dispose()
      rooms.dispose()
      walls.dispose()
      for (const joint of joints) joint.disconnect()
    },
  }
}

/** Ducking by the engine's duckers, keyed by the voice and by a steady sound under it. */
async function createWorkletDucking(
  engine: Engine,
  ducked: readonly Ducked[],
  voice: Bus,
): Promise<Ducking> {
  const { context } = engine
  await loadDuckerProcessor(context)
  const key = context.createGain()
  const duckers = ducked.map(({ bus, db }) => {
    const depth = 1 - dbToGain(-db)
    const ducker = engine.addDucker(bus, { mode: 'worklet', depth, reportHz: 0, ...DUCKER })
    ducker.key(key)
    return { ducker, depth }
  })
  voice.addTap(key)
  let steady: ConstantSourceNode | null = null
  return {
    speak(from, until) {
      steady = context.createConstantSource()
      steady.offset.value = STEADY_KEY
      steady.connect(key)
      steady.start(Math.max(0, from))
      steady.stop(until)
    },
    stop(at) {
      steady?.stop(at)
    },
    share(value) {
      for (const { ducker, depth } of duckers) ducker.setParam('depth', depth * value)
    },
    dispose() {
      voice.removeTap(key)
      steady?.disconnect()
      key.disconnect()
      for (const { ducker } of duckers) ducker.dispose()
    },
  }
}
