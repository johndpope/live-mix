// How long the music of a game takes at the most to follow a dial that is turned from one end to
// the other. A layer comes and goes where a section ends, and who does is settled a second before
// that, by where the dial has glided to by then. So the longest wait is that of a dial which passes
// its mark a moment later: the whole of the next section is played before anything changes. How a
// dial glides, how far past its mark it has to be for a layer that is in, how many layers come in at
// one section, who of them is first and how long one that comes in is let finish are rules of the
// engine. So its own dials and its own layers are asked here, at each of those moments.

import { createDials, type Dials, type Readings, wanted } from '../../game/dials'
import { createLineup } from '../../game/layers'
import { type BankLayer, type BankPhrase, type When } from '../../game/types'

/** So long before a section begins the engine settles who is in it, in seconds. */
const AHEAD = 1
/** A dial is on its way for less than this, and that is how closely it is looked at, in seconds. */
const WAY = 6
const STEP = 0.01
/** The longest that a layer can take to swell in, in seconds. It stays until then. */
const SWELL = 10

type Layers = Readonly<Record<string, BankLayer>>

/**
 * The seconds from the turn of a dial to the last layer that comes or goes for it, at the most, and
 * 0 where none does. They are rounded up, so that nobody waits for longer than was told. A layer
 * with a `chance` comes when it likes, so it is left out.
 */
export function followsWithin(
  layers: Layers,
  phrases: readonly Pick<BankPhrase, 'seconds'>[],
): number {
  const certain = Object.fromEntries(
    Object.entries(layers).filter(([, { chance = 1 }]) => chance >= 1),
  )
  const whens = Object.values(certain).flatMap(({ when }) => (when ? [when] : []))
  const lasts = phrases.map(({ seconds }) => seconds)
  // Where all of them last as long it is the same from each of them on.
  const firsts = new Set(lasts).size === 1 ? [0] : [...lasts.keys()]
  let longest = 0
  for (const [dial, still] of turnsOf(whens)) {
    const dials = createDials(still)
    dials.set(dial, 1 - still[dial], 0)
    for (const settled of passing(whens, dials)) {
      for (const first of firsts) {
        const its = [...lasts.slice(first), ...lasts.slice(0, first)]
        longest = Math.max(longest, lastTurn(certain, [dial, still], dials, its, settled))
      }
    }
  }
  return Math.ceil(Math.round(longest * 100) / 10) / 10
}

/**
 * Each dial at each of its ends, with the others where they let a layer in that goes by it. A dial
 * that this layer does not go by stands at 1, where most layers want one.
 */
function turnsOf(whens: readonly When[]): readonly (readonly [dial: string, still: Readings])[] {
  const all = Object.fromEntries(
    whens.flatMap((when) => Object.keys(when)).map((dial) => [dial, 1]),
  )
  const turns = whens.flatMap((when) => {
    const marks = Object.entries(when).map(([dial, its]) => {
      return [dial, typeof its === 'number' ? its : its[0]] as const
    })
    const standing = { ...all, ...Object.fromEntries(marks) }
    return marks.flatMap(([dial]) =>
      [0, 1].map((from) => [dial, { ...standing, [dial]: from }] as const),
    )
  })
  // Layers that go by one dial are asked about together.
  return [...new Map(turns.map((turn) => [JSON.stringify(turn), turn])).values()]
}

/** The moments on the way of a dial at which a layer is asked for as it was for the last time. */
function passing(whens: readonly When[], dials: Dials): number[] {
  const asked = Array.from({ length: WAY / STEP }, (_, i) => {
    const readings = dials.read(i * STEP)
    return whens.map((when) => [false, true].map((was) => wanted(when, readings, was))).join()
  })
  return asked.flatMap((its, i) => (i > 0 && its !== asked[i - 1] ? [(i - 1) * STEP] : []))
}

/**
 * When the last layer comes or goes, where a dial that stood still is turned at 0 and it is `settled`
 * then who is in the first of these sections, which go round.
 */
function lastTurn(
  layers: Layers,
  [dial, still]: readonly [dial: string, still: Readings],
  dials: Dials,
  lasts: readonly number[],
  settled: number,
): number {
  const count = Object.keys(layers).length
  // Once nobody has come or gone for so long nobody does any more.
  const quiet = WAY + SWELL + Math.max(...lasts)
  // Who is in the sections before that one can be settled after the turn as well.
  let [first, begins] = [0, settled + AHEAD]
  const before = (): number => lasts[(first + lasts.length - 1) % lasts.length]
  while (begins - before() >= AHEAD) {
    begins -= before()
    first = (first + lasts.length - 1) % lasts.length
  }
  const other = { ...still, [dial]: 1 - still[dial] }
  const stood = (at: Readings, until: number) =>
    Array.from({ length: count }, (_, i) => [until + (i - count) * quiet, at] as const)
  // The dial stood there for good. Or it was turned there a moment ago: what comes in for that does so
  // still, or has only begun to, and is let finish.
  const pasts = [
    stood(still, 0),
    stood(other, 0),
    [...stood(other, 0), [begins - before(), still] as const],
  ]
  const turns = pasts.map((asked) => {
    const lineup = createLineup('', layers, 0)
    for (const [time, at] of asked) lineup.phrase(time, at)
    let [at, last] = [begins, 0]
    for (let i = first; at - last < quiet; i += 1) {
      const { came, left } = lineup.phrase(at, dials.read(at - AHEAD))
      // The mark is passed within a step of that moment.
      if (came.length + left.length > 0) last = at + STEP
      at += lasts[i % lasts.length]
    }
    return last
  })
  return Math.max(...turns)
}
