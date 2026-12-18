// Which recording of a key answers to which strokes, soft ones or hard ones,
// where somebody said it of some of them. The others have the strokes that are
// left, and no stroke is without a recording: nobody would hear it.

import { short } from '../formats/sentences'
import { quoted } from '../words'
import { type Take } from './own'
import { inWords } from './sentences'

/** The softest stroke there is, and the hardest. */
export const [SOFTEST, HARDEST] = [1, 127]

type Range = readonly [low: number, high: number]

/** Takes with the strokes each is for, and what there is to say of that, or why nobody can tell. */
export type Strengths =
  { readonly takes: readonly Take[]; readonly said?: string } | { readonly wrong: string }

/** The takes of a key, with strokes for all of them where some have theirs. */
export function withStrengths(takes: readonly Take[]): Strengths {
  const ranges = rangesOf(takes)
  if (ranges.length === 0) return { takes }
  if (ranges.length === 1 && takes.every(({ strength }) => strength)) return ofOne(takes, ranges[0])
  for (const [i, [low, high]] of ranges.entries()) {
    const before = ranges.at(i - 1)
    if (i === 0 || !before || low > before[1]) continue
    const both: Range = [low, Math.min(high, before[1])]
    return {
      wrong: `${namesOf(takes, before)} is for strokes of ${said(before)} and ${namesOf(takes, [low, high])} for ${said([low, high])}, so ${said(both)} are for both. Those that are for the same strokes are taken in turn, and others have strokes of their own`,
    }
  }

  const free = freeOf(ranges)
  const others = takes.filter(({ strength }) => !strength)
  if (others.length > 0) {
    const [strength, ...more] = free
    if (strength === undefined || more.length > 0) return { wrong: notOne(others, free) }
    return { takes: takes.map((take) => (take.strength ? take : { ...take, strength })) }
  }
  if (free.length === 0) return { takes }

  // What nothing is for goes to those for softer strokes, and what is softer than all to the softest.
  const wider = new Map(
    ranges.map(([low, high], i): [string, Range] => [
      said([low, high]),
      [i === 0 ? SOFTEST : low, (ranges.at(i + 1)?.[0] ?? HARDEST + 1) - 1],
    ]),
  )
  const more = ranges.flatMap((range) => {
    const its = wider.get(said(range)) ?? range
    return said(its) === said(range) ? [] : [`${namesOf(takes, range)} for ${said(its)}`]
  })
  return {
    takes: takes.map((take) =>
      take.strength ? { ...take, strength: wider.get(said(take.strength)) } : take,
    ),
    said: `Nothing was given for strokes of ${inWords(free.map(said))}, so these are played for more of them: ${more.join(', ')}.`,
  }
}

/**
 * Takes that are all for the same strokes. They have those of the others as well,
 * since nothing else is there. Several of them are played in turn at every
 * stroke, as somebody said, however far apart they are in level.
 */
function ofOne(takes: readonly Take[], range: Range): Strengths {
  const all = takes.map(({ strength: _, ...take }): Take =>
    takes.length === 1 ? take : { ...take, strength: [SOFTEST, HARDEST] },
  )
  const free = freeOf([range])
  if (free.length === 0) return { takes: all }
  return {
    takes: all,
    said: `Nothing was given for strokes of ${inWords(free.map(said))}, so ${namesOf(takes, range)} ${takes.length === 1 ? 'is' : 'are'} played for all of them.`,
  }
}

/** The strokes that some takes are for, the softest first and each once. */
function rangesOf(takes: readonly Take[]): readonly Range[] {
  const ranges = new Map(
    takes.flatMap(({ strength }) => (strength ? [[said(strength), strength] as const] : [])),
  )
  return [...ranges.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1])
}

/** The strokes that none of some ranges has. */
function freeOf(ranges: readonly Range[]): readonly Range[] {
  const ends = [...ranges, [HARDEST + 1, HARDEST + 1] as const]
  return ends.flatMap(([low], i): Range[] => {
    const from = i === 0 ? SOFTEST : ends[i - 1][1] + 1
    return from < low ? [[from, low - 1]] : []
  })
}

/** Why some takes cannot have what is left. */
function notOne(others: readonly Take[], free: readonly Range[]): string {
  const names = inWords(others.map(({ name }) => quoted(short(name))))
  if (free.length === 0) {
    return `no strokes are left for ${names}, since the others are for all from ${SOFTEST} to ${HARDEST}`
  }
  const ways = free.map((range) => `"strength":[${range.join(',')}]`).join(' or ')
  return `strokes of ${inWords(free.map(said))} are left for ${names}. Say which of them it is for: ${ways}`
}

const said = ([low, high]: Range): string => (low === high ? String(low) : `${low} to ${high}`)

/** What the takes for some strokes are called. */
const namesOf = (takes: readonly Take[], range: Range): string =>
  inWords(
    takes.flatMap(({ name, strength }) =>
      strength && said(strength) === said(range) ? [quoted(short(name))] : [],
    ),
  )
