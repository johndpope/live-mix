// The dials a game turns while it runs: danger, night, how hard it rains. Each
// goes from 0 to 1. A game sets them in steps, whenever something happens, and
// music that followed a step would jump. So a dial glides to where it is set,
// and whatever goes by it reads where it is on its way.

import { type When } from './types'

/** The time constant of a glide, in seconds: after this long two thirds of the way is done. */
export const GLIDE = 1

/**
 * What is in already stays until its dial is past the mark by so much: one that
 * trembles on it changes nothing. Near an end of the dial it is half the way
 * there, or a dial that is all the way down would still not be past it.
 */
export const MARGIN = 0.05

/** A glide this near to its end is over. Without it a dial set to 1 would never read 1. */
const THERE = 0.005

/** Where every dial stands, by name. */
export type Readings = Readonly<Record<string, number>>

/** The dials of a game. */
export interface Dials {
  /** Sets one to `value`, from 0 to 1. Answers whether the bank has a dial of that name. */
  set(name: string, value: number, now: number): boolean
  /** Where each of them stands at `now`. */
  read(now: number): Readings
}

interface Glide {
  readonly from: number
  readonly to: number
  readonly since: number
}

/** Makes the dials a bank names, each where the bank has it begin. */
export function createDials(start: Readings): Dials {
  const glides = new Map<string, Glide>(
    Object.entries(start).map(([name, value]) => [name, { from: value, to: value, since: 0 }]),
  )
  return {
    set(name, value, now) {
      const glide = glides.get(name)
      if (!glide) return false
      // A value a game worked out wrongly is as good as none.
      if (Number.isNaN(value)) return true
      const to = Math.min(1, Math.max(0, value))
      glides.set(name, { from: reading(glide, now), to, since: now })
      return true
    },
    read(now) {
      return Object.fromEntries([...glides].map(([name, glide]) => [name, reading(glide, now)]))
    },
  }
}

function reading({ from, to, since }: Glide, now: number): number {
  const left = (from - to) * Math.exp((since - now) / GLIDE)
  return Math.abs(left) < THERE ? to : to + left
}

/**
 * Whether the dials ask for something: all it names have to be past their
 * marks. `was` says that it is in already, which gives it the margin.
 */
export function wanted(when: When | undefined, dials: Readings, was = false): boolean {
  const margin = (toEnd: number): number => (was ? Math.min(MARGIN, toEnd / 2) : 0)
  return Object.entries(when ?? {}).every(([name, marks]) => {
    const [least, most] = typeof marks === 'number' ? [marks, 1] : marks
    return dials[name] >= least - margin(least) && dials[name] <= most + margin(1 - most)
  })
}
