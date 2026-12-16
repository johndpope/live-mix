// Which of the variations of a sound comes next. The ear knows a recording
// again when it comes twice in a row, and that is the moment a game sounds
// like a machine. So the last two are left out of every draw, where there are
// enough of them to do without.
//
// Each sound draws for itself, by its name and how often it has played. What
// else plays in between changes nothing about what comes.

import { seededUnit } from '../core/clips/chance'

/** Chooses among the variations of each sound. */
export interface Picker {
  /** The variation of `name` to play now, from 0, of the `variations` there are. */
  next(name: string, variations: number): number
}

/** The same seed picks the same, for as long as a sound is asked for in the same order. */
export function createPicker(seed: number): Picker {
  const sounds = new Map<string, { count: number; last: number[] }>()
  return {
    next(name, variations) {
      const { count, last } = sounds.get(name) ?? { count: 0, last: [] }
      // With two there is only the other one, with three the one that has waited longest.
      const out = last.slice(0, Math.min(2, variations - 1))
      const free: number[] = []
      for (let index = 0; index < variations; index += 1) if (!out.includes(index)) free.push(index)
      const pick = free[Math.floor(seededUnit(seed, 'variation', name, count) * free.length)]
      sounds.set(name, { count: count + 1, last: [pick, ...last.slice(0, 1)] })
      return pick
    },
  }
}
