// The sounds that go on for as long as something does: an engine, a fire, the
// wind at a window. The game says of each, again and again, that it is still
// there and where. So there are two ways for one to end. The game lets it go,
// or no word of it comes for a while: a thing that left the game with nobody
// saying so must not be heard for ever.

import { seededUnit } from '../core/clips/chance'
import { HAIR } from './phrase-clock'
import { type Spot } from './types'

/** When a held sound ends, and how it moves. */
export const HELD = {
  /** With no word of it for so many seconds it is let go. */
  patience: 1.6,
  /** At this strength it has stopped: a game that lets a thing fade may never get to 0. */
  none: 0.004,
  /**
   * How it follows, each a time constant in seconds: to louder, to softer, and to
   * another place.
   */
  rise: 0.35,
  fall: 0.45,
  move: 0.4,
  /** How many seconds it takes to be gone once it was let go: within two of the last word of it. */
  out: 0.3,
} as const

/**
 * What a held thing is known by. A game in plain JavaScript may well hold one by a number, or by
 * nothing at all, so what counts is how the id is written. A name holds no line break, so no two
 * pairs of name and id are written alike.
 */
export const keyOf = (name: string, id: string): string => `${name}\n${id}`

/** Where in its sound a held thing begins, as a share of it. No two of them go round as one. */
export const beginsAt = (seed: number, name: string, id = ''): number =>
  seededUnit(seed, 'held', name, id)

/**
 * Where a held thing is, how strong it is from 0 to 1 (default 1), and how loud
 * in dB beside what its sound has (default 0). At a strength of `HELD.none` it
 * stops, and at no level.
 */
export type HeldSpot = Spot & { strength?: number; level?: number }

/** What to do with the voice of a held thing. */
export interface HeldStep {
  readonly do: 'begin' | 'follow' | 'let go'
  readonly name: string
  readonly id: string
  readonly spot: HeldSpot
}

/** Keeps which things are held, each by the name of its sound and an id of its own. */
export interface Held {
  /**
   * A word of one. Left without a spot it stays where it was. Answers nothing
   * where there is nothing to do: it has no strength, and no voice either.
   */
  hold(name: string, id: string, spot: HeldSpot | undefined, now: number): HeldStep | null
  /** The game lets one go. Answers nothing when it had no voice. */
  letGo(name: string, id: string): HeldStep | null
  /**
   * Those to let go because no word of them came. Asked often. A time of
   * `Infinity` lets all of them go.
   */
  step(now: number): HeldStep[]
  /**
   * One could not begin, or its voice was given to another: the next word of it
   * tries again. Answers whether this is new, so that it is told once and not
   * with every word.
   */
  refused(name: string, id: string): boolean
}

interface Entry {
  readonly name: string
  readonly id: string
  spot: HeldSpot
  last: number
  sounds: boolean
  told: boolean
}

/** Makes the list of held things, with nothing in it. */
export function createHeld(): Held {
  const entries = new Map<string, Entry>()

  const leave = (key: string, entry: Entry): HeldStep | null => {
    entries.delete(key)
    const { name, id, spot } = entry
    return entry.sounds ? { do: 'let go', name, id, spot } : null
  }

  return {
    hold(name, id, spot, now) {
      const key = keyOf(name, id)
      const was = entries.get(key)
      // A copy, since a game may write its next thing into the same object.
      const here: HeldSpot = { ...(spot ?? was?.spot) }
      if (here.strength !== undefined && here.strength <= HELD.none) {
        return was ? leave(key, was) : null
      }
      const follows = was?.sounds === true
      entries.set(key, {
        name,
        id,
        spot: here,
        last: now,
        sounds: true,
        told: was !== undefined && !follows && was.told,
      })
      return { do: follows ? 'follow' : 'begin', name, id, spot: here }
    },
    letGo(name, id) {
      const key = keyOf(name, id)
      const entry = entries.get(key)
      return entry ? leave(key, entry) : null
    },
    step(now) {
      const late = [...entries].filter(([, entry]) => now - entry.last >= HELD.patience - HAIR)
      return late.map(([key, entry]) => leave(key, entry)).filter((step) => step !== null)
    },
    refused(name, id) {
      const entry = entries.get(keyOf(name, id))
      if (!entry) return false
      const news = !entry.told
      entry.sounds = false
      entry.told = true
      return news
    },
  }
}
