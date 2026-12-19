// The sounds that go round under everything while an ambience is on. One
// ambience goes over into the next as one room does, in about four seconds, and
// somebody who turns round on the way hears the first one come back. How loud
// each bed is comes from outside, again and again: a dial may turn it.

import { soundsOf, type Wanted } from './loader'
import { CROSSING } from './rooms'
import { type BankAmbience } from './types'
import { type Stage } from './voices'

/** How a bed follows its dial, a time constant in seconds. The dial itself glides. */
const FOLLOW = 0.1

/** The time constant of coming and going: an approach is as good as there after three of them, and gone after seven. */
const OVER = CROSSING / 3
export const GONE = 7 * OVER

/** The beds of a game. */
export interface Beds {
  /** The ambience that is on from now on, or none. */
  set(name: string | null, now: number): void
  /** Asked often, with the gain of each bed of the ambience that is on. */
  step(now: number, gains: Readonly<Record<string, number>>): void
}

interface Bed {
  readonly name: string
  readonly sound: Wanted
  /** It is there once its sound is. */
  source: AudioBufferSourceNode | null
  readonly level: GainNode
  /** Where its level is on its way to. */
  goal: number
  readonly fade: GainNode
}

interface Group {
  readonly beds: readonly Bed[]
  readonly release: () => void
  /** When it is gone. */
  until: number
}

/** The beds of an ambience as they are had. One that has variations is always heard in its first. */
export function bedsOf(name: string, { beds = {} }: BankAmbience): [bed: string, sound: Wanted][] {
  return Object.entries(beds).map(([bed, source]) => [
    bed,
    // A name can hold a space and no slash, so no two of them are called alike.
    soundsOf('bed', `${name}/${bed}`, source)[0],
  ])
}

/** Makes what plays the beds of a bank. */
export function createBeds(bank: Readonly<Record<string, BankAmbience>>, stage: Stage): Beds {
  const { context, mixer, loader } = stage
  const groups = new Map<string, Group>()
  let on: string | null = null

  const build = (name: string): Group => {
    const beds = bedsOf(name, bank[name]).map(([bed, sound]): Bed => {
      const [level, fade] = [context.createGain(), context.createGain()]
      fade.gain.value = 0
      level.connect(fade).connect(mixer.ambience.out)
      return { name: bed, sound, source: null, level, goal: Number.NaN, fade }
    })
    const group = { beds, release: loader.keep(beds.map(({ sound }) => sound)), until: Infinity }
    groups.set(name, group)
    return group
  }

  const fadeTo = (goal: number, { source, fade }: Bed, now: number): void => {
    if (source) fade.gain.setTargetAtTime(goal, now, OVER)
  }

  const start = (bed: Bed, now: number): void => {
    const buffer = loader.get(bed.sound)
    if (!buffer) {
      void loader.load(bed.sound)
      return
    }
    bed.source = context.createBufferSource()
    bed.source.buffer = buffer
    bed.source.loop = true
    bed.source.connect(bed.level)
    bed.source.start(now)
    fadeTo(1, bed, now)
  }

  return {
    set(name, now) {
      if (name === on) return
      const left = on === null ? undefined : groups.get(on)
      if (left) {
        left.until = now + GONE
        for (const bed of left.beds) fadeTo(0, bed, now)
      }
      on = name
      if (name === null || !Object.hasOwn(bank, name)) return
      const group = groups.get(name) ?? build(name)
      group.until = Infinity
      for (const bed of group.beds) fadeTo(1, bed, now)
    },
    step(now, gains) {
      for (const bed of (on === null ? undefined : groups.get(on))?.beds ?? []) {
        const goal = gains[bed.name] ?? 0
        if (Number.isNaN(bed.goal)) bed.level.gain.value = goal
        else if (goal !== bed.goal) bed.level.gain.setTargetAtTime(goal, now, FOLLOW)
        bed.goal = goal
        if (!bed.source) start(bed, now)
      }
      for (const [name, { beds, release, until }] of groups) {
        if (until > now) continue
        groups.delete(name)
        for (const { source, level, fade } of beds) {
          // It never ends by itself, and a browser would hold on to it for ever, and to its sound.
          source?.stop()
          for (const node of [source, level, fade]) node?.disconnect()
        }
        release()
      }
    },
  }
}
