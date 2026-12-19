// A word of a request that is the whole name of something. Whoever asks for a "choir
// synth" is glad of what is called `choir` and nothing else, and more so than of eight
// things that only have a choir in their names. So what a word names outright comes right
// before those that share the word and are called nothing more of what was asked for.
// It does so among things of its own kind. Who wants one voice to be like a whole choir
// asks for an effect, and no sound comes before that by being called `choir`.

import { type Listing } from './listing'
import { type CatalogueEntry } from './types'

/** What was asked for in one wish, as far as this has to know. */
interface Named {
  /** The words that it is asked for by, none of them for what is not wanted. */
  readonly said: readonly string[]
  /** Whether an entry is called so, and is not only of the family or measures so. */
  readonly isCalled: (index: number) => boolean
}

interface Ranked {
  readonly index: number
  readonly score: number
}

/** By so much it comes before them. */
const JUST = 1e-6

/**
 * The entries that a word of the request is the whole name of, each with the entry it is to
 * stand before: the best of its own kind that shares the word and is called nothing else that
 * it is not called itself. What already comes before all of those is left out.
 */
export function namedOutright(
  wishes: readonly Named[],
  ranked: readonly Ranked[],
  listing: Pick<Listing, 'calledBy'>,
  entries: readonly Pick<CatalogueEntry, 'kind' | 'preset'>[],
): ReadonlyMap<number, Ranked> {
  const before = new Map<number, Ranked>()
  for (const wish of wishes) {
    const others = wishes.filter((other) => other !== wish)
    for (const index of new Set(wish.said.flatMap((said) => listing.calledBy(said)))) {
      const own = ranked.find((one) => one.index === index)
      // The name of a preset says how something is set, and not what it is.
      if (!own || entries[index].preset !== undefined) continue
      const best = ranked.find(
        (one) =>
          one.index !== index &&
          entries[one.index].kind === entries[index].kind &&
          wish.isCalled(one.index) &&
          others.every(({ isCalled }) => !isCalled(one.index) || isCalled(index)),
      )
      const known = before.get(index)?.score ?? own.score
      if (best && best.score + JUST > known)
        before.set(index, { ...best, score: best.score + JUST })
    }
  }
  return before
}
