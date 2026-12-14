// What may play. A game asks for a sound whenever something happens in it, and
// that can be ten times in one frame: a crowd walks, a shelf of glasses falls.
// Played as asked it would be noise, and loud. So each cue goes through here
// first, and three rules from use decide: a sound waits a moment before it
// comes again, only so many of one sound are heard at once, and only so many
// sounds altogether.
//
// Nothing here plays anything. Whoever does is told the number of a voice, and
// says when that voice has ended.

import { type Dropped } from './types'

/** The most voices that sound at once, whatever they are. */
export const MOST_VOICES = 32

/** What a cue is taken for where nothing is said of it: what a bank leaves out. */
const USUAL = { gap: 0.05, voices: 4, priority: 5, level: 0 }

/** Two times this close are one: 0.1 and a gap of 0.2 are 0.3, however that is rounded. */
const HAIR = 1e-6

/**
 * How much louder, in dB, one that is held has to be than the one whose place
 * it takes. It asks again with every word of it: two that are as loud would
 * take the place from each other for ever, and neither would be heard.
 */
const HELD_OVER = 3

/** How many gaps are kept before those that are over are thrown out. */
const GAPS_KEPT = 256

/** A sound that asks to play. A sound of the bank can be spread into it. */
export interface Cue {
  name: string
  /** The thing it is of. Each thing waits out a gap of its own. */
  id?: string
  /** The least time from one to the next, in seconds (default 0.05). */
  gap?: number
  /** How many of this name may sound at once (default 4). */
  voices?: number
  /** Who stays when too much sounds at once, from 0 to 10 (default 5). */
  priority?: number
  /** How loud it will be heard where it is, in dB (default 0). */
  level?: number
  /** It goes round until it is let go (default false). */
  held?: boolean
}

/** What became of a cue that asked. */
export type GateAnswer =
  | {
      readonly play: true
      /** What the gates call it: say this number when it has ended. */
      readonly voice: number
      /** The voice that has to stop for it. It no longer counts. */
      readonly instead?: number
    }
  | { readonly play: false; readonly why: Extract<Dropped, 'gap' | 'voices' | 'priority'> }

/** Says of each cue whether it plays, and keeps count of what sounds. */
export interface Gates {
  /** A cue that plays is counted at once. One that is dropped leaves nothing behind. */
  ask(cue: Cue, now: number): GateAnswer
  /** How loud a voice is heard now, in dB: for one that is held, and comes nearer or goes away. */
  level(voice: number, level: number): void
  /**
   * A voice has ended. One that had to stop for another may be said as well, and
   * changes nothing.
   */
  ended(voice: number): void
  /**
   * Forgets the gaps, for a game that begins again. What still sounds counts
   * until it has ended.
   */
  reset(): void
}

interface Voice {
  readonly name: string
  readonly priority: number
  level: number
}

/**
 * Makes the gates of a game. A cue over the count of its own name takes the
 * place of the quietest of them, and one over `MOST_VOICES` the place of the
 * quietest among those that matter least. Either is dropped when it would be
 * the first to go itself.
 */
export function createGates(): Gates {
  /** In the order they began, so that of two that are alike the older goes. */
  const sounding = new Map<number, Voice>()
  /** From when on a sound may come again, by its name and the thing it is of. */
  const open = new Map<string, number>()
  let last = 0

  return {
    ask(cue, now) {
      const {
        name,
        id,
        gap = USUAL.gap,
        voices = USUAL.voices,
        priority = USUAL.priority,
        level = USUAL.level,
        held = false,
      } = cue
      // A name holds no line break, so no two pairs of name and id are written alike.
      const key = id === undefined ? name : `${name}\n${id}`
      if (now < (open.get(key) ?? -Infinity) - HAIR) return { play: false, why: 'gap' }

      const own = [...sounding].filter(([, voice]) => voice.name === name)
      const overCount = own.length >= voices
      const rivals = overCount ? own : sounding.size >= MOST_VOICES ? [...sounding] : []
      const first = rivals.length === 0 ? undefined : rivals.reduce(firstToGo)
      const asks = { name, priority, level: held ? level - HELD_OVER : level }
      if (first && goesBefore(asks, first[1])) {
        return { play: false, why: overCount ? 'voices' : 'priority' }
      }
      if (first) sounding.delete(first[0])

      if (open.size >= GAPS_KEPT) {
        for (const [each, from] of open) if (from <= now) open.delete(each)
      }
      open.set(key, now + gap)
      last += 1
      sounding.set(last, { name, priority, level })
      return { play: true, voice: last, ...(first ? { instead: first[0] } : {}) }
    },
    level(voice, level) {
      const known = sounding.get(voice)
      if (known) known.level = level
    },
    ended(voice) {
      sounding.delete(voice)
    },
    reset() {
      open.clear()
    },
  }
}

/** Whether `a` has to go rather than `b`: it matters less, or as much and is heard less. */
function goesBefore(a: Voice, b: Voice): boolean {
  return a.priority < b.priority || (a.priority === b.priority && a.level < b.level)
}

function firstToGo(first: [number, Voice], next: [number, Voice]): [number, Voice] {
  return goesBefore(next[1], first[1]) ? next : first
}
