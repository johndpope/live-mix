// The sounds that go round under everything while an ambience is on. One
// ambience goes over into the next as one room does, in about four seconds, and
// somebody who turns round on the way hears the first one come back. How loud
// each bed is comes from outside, again and again: a dial may turn it.

import { soundsOf, type Wanted } from './loader'
import { crossingOf } from './rooms'
import { type BankAmbience } from './types'
import { type Stage } from './voices'

/** How a bed follows its dial, a time constant in seconds. The dial itself glides. */
const FOLLOW = 0.1

/** The time constant of coming and going in `over` seconds: an approach is as good as there after three of them. */
const constantOf = (over: number | undefined): number => crossingOf(over) / 3
/** How long the beds of an ambience are heard after another took its place, in seconds. They are gone after seven of those. */
export const goneAfter = (over: number | undefined): number => 7 * constantOf(over)

/** The beds of a game. */
export interface Beds {
  /** The ambience that is on from now on, or none, and in how many seconds that comes about where it is said. */
  set(name: string | null, now: number, over?: number): void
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
  /** The time constant that it comes with. */
  constant: number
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
    const release = loader.keep(beds.map(({ sound }) => sound))
    const group = { beds, release, until: Infinity, constant: constantOf(undefined) }
    groups.set(name, group)
    return group
  }

  const fadeTo = (goal: number, { source, fade }: Bed, now: number, constant: number): void => {
    if (source) fade.gain.setTargetAtTime(goal, now, constant)
  }

  const start = (bed: Bed, now: number, constant: number): void => {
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
    fadeTo(1, bed, now, constant)
  }

  return {
    set(name, now, over) {
      if (name === on) return
      const constant = constantOf(over)
      const gone = now + goneAfter(over)
      for (const [each, group] of groups) {
        // A time that is said is for all that is to go: what was left before, in a longer one, goes in this.
        const goesNow = over !== undefined && each !== name && group.until > gone
        if (each !== on && !goesNow) continue
        group.until = gone
        for (const bed of group.beds) fadeTo(0, bed, now, constant)
      }
      on = name
      if (name === null || !Object.hasOwn(bank, name)) return
      const group = groups.get(name) ?? build(name)
      group.until = Infinity
      group.constant = constant
      for (const bed of group.beds) fadeTo(1, bed, now, constant)
    },
    step(now, gains) {
      const { beds: sounding = [], constant = 0 } = (on === null ? undefined : groups.get(on)) ?? {}
      for (const bed of sounding) {
        const goal = gains[bed.name] ?? 0
        if (Number.isNaN(bed.goal)) bed.level.gain.value = goal
        else if (goal !== bed.goal) bed.level.gain.setTargetAtTime(goal, now, FOLLOW)
        bed.goal = goal
        if (!bed.source) start(bed, now, constant)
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
