// How hard each stroke of a drum is, as the three signs the notation has for it.
//
// How many dB lie between a soft stroke and a hard one is the kit's own: ten
// on one, and one on another. So no level says it by itself. But the strokes of
// one drum lie in groups, and those are found: as few as will do, each with its
// strokes near together.

import { type DrumHeard } from './types'

/** A hard stroke, a plain one and a soft one. */
export type Strength = 'X' | 'x' | 'o'

/** Strokes of one group lie this near together at best, in dB. */
const TIGHT_DB = 0.3
/** Between two groups nothing lies for this many dB at least, and for this share of what is between their middles. */
const EMPTY_DB = 0.5
const EMPTY_SHARE = 0.25
/** What one more group has to be worth. */
const GROUP_PRICE = 3
/** A kick or a snare this far under the hard ones is soft, and not plain. */
const SOFT_DB = { kick: 9, snare: 5.3 } as const
/** Where fewer than this share of the hats are louder than the rest, those are the accents. */
const FEW = 0.2

/** The sign of every stroke of one drum, from how loud each is in dB. */
export function strengthsOf(levels: readonly number[], drum: DrumHeard): Strength[] {
  const order = levels.map((_, i) => i).sort((a, b) => levels[b] - levels[a])
  const groups = groupsOf(order.map((i) => levels[i]))
  const signs = namesOf(groups, levels.length, drum)
  const out = new Array<Strength>(levels.length).fill('x')
  let at = 0
  groups.forEach(({ count }, g) => {
    for (let k = 0; k < count; k += 1) out[order[at + k]] = signs[g]
    at += count
  })
  return out
}

interface Group {
  readonly count: number
  readonly mean: number
}

/** Levels from the highest down, cut into one, two or three groups. */
function groupsOf(sorted: readonly number[]): Group[] {
  const n = sorted.length
  const sums = new Float64Array(n + 1)
  const squares = new Float64Array(n + 1)
  sorted.forEach((value, i) => {
    sums[i + 1] = sums[i] + value
    squares[i + 1] = squares[i] + value * value
  })
  const mean = (from: number, to: number): number => (sums[to] - sums[from]) / (to - from)
  const spread = (from: number, to: number): number =>
    Math.max(0, squares[to] - squares[from] - (to - from) * mean(from, to) ** 2)
  const cost = (inside: number, groups: number): number =>
    n * Math.log(inside / n + TIGHT_DB ** 2) + GROUP_PRICE * groups * Math.log(n + 1)
  let cuts: readonly number[] = []
  let least = cost(spread(0, n), 1)
  const ask = (...at: number[]): void => {
    const ends = [0, ...at, n]
    let inside = 0
    for (let g = 1; g < ends.length; g += 1) {
      inside += spread(ends[g - 1], ends[g])
      if (g < 2) continue
      const between = mean(ends[g - 2], ends[g - 1]) - mean(ends[g - 1], ends[g])
      const empty = sorted[ends[g - 1] - 1] - sorted[ends[g - 1]]
      if (empty < Math.max(EMPTY_DB, EMPTY_SHARE * between)) return
    }
    const value = cost(inside, ends.length - 1)
    if (value >= least) return
    least = value
    cuts = at
  }
  for (let a = 1; a < n; a += 1) {
    ask(a)
    for (let b = a + 1; b < n; b += 1) ask(a, b)
  }
  const ends = [0, ...cuts, n]
  return ends.slice(1).map((to, g) => ({ count: to - ends[g], mean: mean(ends[g], to) }))
}

/** What the groups are called, from the loudest down. */
function namesOf(groups: readonly Group[], all: number, drum: DrumHeard): readonly Strength[] {
  const [loud, ...softer] = groups
  if (softer.length === 0) return ['x']
  if (drum === 'kick' || drum === 'snare') {
    const under = softer.map(({ mean }): Strength => (loud.mean - mean > SOFT_DB[drum] ? 'o' : 'x'))
    return ['X', ...under]
  }
  // A hand on a hat plays soft ones between the plain ones. Only a few that stand out are accents.
  if (loud.count >= FEW * all) return ['x', ...softer.map((): Strength => 'o')]
  return softer.length === 1 ? ['X', 'x'] : ['X', 'x', 'o']
}
