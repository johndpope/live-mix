// Two low keys of one part that are held together. Their lowest partials lie so
// near to each other that no look tells them apart: what is seen there is one
// line that beats, between the two. It is of both, as loud as each of them is
// by the partials further up that can be told apart.

import { JUDGED, type Partials } from './tones-course'
import { dbOf, hzOf, noteAt, PARTIAL, powerOf } from './tones-figures'
import { type Grid } from './tones-lines'

/** Two lines this near to each other are one in a look that takes in a sixth of a second, in Hz. */
const ONE_LINE = 12
/** How far beside the two of them that line may be seen, in Hz. */
const AROUND = 3

/** How many of the first partials of two notes no look can tell apart. */
export function partialsAsOne(one: number, other: number): number {
  const apart = Math.abs(hzOf(one) - hzOf(other))
  // The same key, struck twice, is one note.
  return apart < 1 ? 0 : Math.min(JUDGED, Math.floor(ONE_LINE / apart))
}

/** Whether a line may be one that two notes which sound together have between them. */
export const isBetween = (hz: number, notes: readonly number[]): boolean =>
  notes.some((low, i) =>
    notes.some((high, k) => {
      if (k === i || high <= low) return false
      const times = Math.max(1, Math.round((2 * hz) / (hzOf(low) + hzOf(high))))
      const isNear = hz > times * hzOf(low) - AROUND && hz < times * hzOf(high) + AROUND
      return isNear && times <= partialsAsOne(low, high)
    }),
  )

/** A note that is held from one frame up to another. */
export interface Held {
  readonly at: number
  readonly down: number
  readonly note: number
}

/** Two notes, by their numbers, whose first `partials` are one line in the frames from one up to another. */
export interface Blend {
  readonly of: readonly [low: number, high: number]
  readonly partials: number
  readonly from: number
  readonly to: number
}

/** Every two of some notes that lie so near to each other while both are held. */
export function blendsIn(notes: readonly Held[]): Blend[] {
  const order = [...notes.keys()].sort((a, b) => notes[a].at - notes[b].at)
  return order.flatMap((i, place) => {
    const blends: Blend[] = []
    for (let next = place + 1; next < order.length; next += 1) {
      const k = order[next]
      if (notes[k].at >= notes[i].down) break
      const partials = partialsAsOne(notes[i].note, notes[k].note)
      if (partials === 0) continue
      blends.push({
        of: notes[i].note < notes[k].note ? [i, k] : [k, i],
        ...{ partials, from: notes[k].at, to: Math.min(notes[i].down, notes[k].down) },
      })
    }
    return blends
  })
}

/** What a tone was given so far: which one it is, its note, its first frame and its partials. */
export interface Lined {
  readonly index: number
  readonly note: number
  readonly begins: number
  readonly partials: Partials
}

/** How loud a tone is between two of its frames by those of its partials that are its own, from the `first` on. */
function restOf({ partials }: Lined, first: number, from: number, to: number): number {
  const { frames, level, own, there } = partials
  let sum = 0
  for (let h = first; h < JUDGED; h += 1) {
    for (let x = from; x < Math.min(to, frames); x += 1) {
      const at = h * frames + x
      if (there[at] && own[at]) sum += powerOf(level[at])
    }
  }
  return sum
}

/** Shares the lines that two tones have between them, whoever took them, in the frames of a blend. */
export function shareLines(grid: Grid, { partials, from, to }: Blend, two: readonly Lined[]): void {
  const rests = two.map((one) => restOf(one, partials, from - one.begins, to - one.begins))
  const all = rests[0] + rests[1]
  const shares = rests.map((rest) => (all > 0 ? rest / all : 0.5))
  const [low, high] = two
  for (let h = 0; h < partials; h += 1) {
    const reach = { from: hzOf(low.note + PARTIAL[h]), to: hzOf(high.note + PARTIAL[h]) }
    const [under, over] = [noteAt(reach.from - AROUND), noteAt(reach.to + AROUND)]
    for (let frame = from; frame < to; frame += 1) {
      let sum = 0
      for (const x of grid.between(frame, under, over)) {
        const owner = grid.owner[x]
        const its = two.find(({ index }) => index === owner)
        if (owner >= 0 && !its) continue
        const power = grid.powerAt(x)
        sum += power
        if (its) its.partials.mine[frame - its.begins] -= power
        grid.owner[x] = shares[0] >= shares[1] ? low.index : high.index
      }
      if (sum <= 0) continue
      two.forEach(({ note, begins, partials: its }, i) => {
        const x = frame - begins
        if (x < 0 || x >= its.frames) return
        const at = h * its.frames + x
        const power = shares[i] * sum
        its.mine[x] = Math.max(0, its.mine[x]) + power
        its.most[x] = Math.max(its.most[x], power)
        its.level[at] = dbOf(power)
        its.says[at] = note
        its.own[at] = 1
        its.there[at] = 1
      })
    }
  }
}
