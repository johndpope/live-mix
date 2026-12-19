// Which instrument took the place of which. One that files named by note make
// has an id that is worked out from its recordings and their notes. With one
// more file in the folder, or another note for one that is there, it has
// another id. A piece is kept with the old one, and somebody can have said
// things of it. So the old id leads to the instrument that is called the same
// in the same folder now, and what was said of the old one holds for that.

import { type LibraryInstrument } from './types'
import { plain } from './words'

/** The id of an instrument that is no more, and that of the one that took its place. */
export interface Followed {
  readonly id: string
  readonly by: string
}

/** Leads old ids to new ones, over as many as came between. */
export class Heirs {
  /** What took the place of each, the last of them last. */
  private readonly after = new Map<string, readonly string[]>()
  /** Whose place each took, the last of them last. */
  private readonly before = new Map<string, readonly string[]>()

  follow({ id, by }: Followed): void {
    if (id === by) return
    this.after.set(id, withLast(this.after.get(id), by))
    this.before.set(by, withLast(this.before.get(by), id))
  }

  /** The nearest that took the place of one and is there now, of several the last. */
  heirOf(id: string, isThere: (id: string) => boolean): string | undefined {
    const seen = new Set([id])
    // What is added to it while it is gone through is gone through as well.
    for (const each of seen) {
      if (each !== id && isThere(each)) return each
      for (const next of [...(this.after.get(each) ?? [])].reverse()) seen.add(next)
    }
    return undefined
  }

  /** All that led to one, the first of them first. */
  earlierThan(id: string, seen = new Set([id])): readonly string[] {
    return (this.before.get(id) ?? []).flatMap((each) => {
      if (seen.has(each)) return []
      seen.add(each)
      return [...this.earlierThan(each, seen), each]
    })
  }

  /**
   * Finds out which of the instruments of a folder took the place of one that
   * it had before. Answers with those that it has, and those that nothing has
   * followed yet: a recording that was given a wrong note can leave none, until
   * it has the right one.
   */
  among(
    before: readonly LibraryInstrument[],
    now: readonly LibraryInstrument[],
  ): readonly LibraryInstrument[] {
    const followed = followedAmong(before, now)
    for (const each of followed) this.follow(each)
    const known = new Set([...now, ...followed].map(({ id }) => id))
    return [...now, ...before.filter(({ id }) => !known.has(id))]
  }

  /**
   * What several folders make now. One of which all is away makes again what it
   * once made of all that it ever had, also of what was lost before the rest
   * was moved. Where something else took the place of that and is there, only
   * that is left.
   */
  leftOf(
    folders: readonly { readonly sets: readonly LibraryInstrument[]; readonly isAway: boolean }[],
  ): readonly LibraryInstrument[] {
    const there = new Set(
      folders.flatMap(({ sets, isAway }) => (isAway ? [] : sets.map(({ id }) => id))),
    )
    const isFollowed = ({ id }: LibraryInstrument): boolean =>
      this.heirOf(id, (each) => there.has(each)) !== undefined
    return folders.flatMap(({ sets, isAway }) =>
      isAway ? sets.filter((each) => !isFollowed(each)) : sets,
    )
  }

  /** All of it, to keep as JSON. */
  kept(): readonly Followed[] {
    return [...this.after].flatMap(([id, all]) => all.map((by) => ({ id, by })))
  }
}

const withLast = (all: readonly string[] = [], last: string): readonly string[] => [
  ...all.filter((each) => each !== last),
  last,
]

/**
 * Those that are gone from a folder, each with the new one that is called the
 * same. Where several are, it is the one with the most of its recordings, and
 * no two are followed by one.
 */
function followedAmong(
  before: readonly LibraryInstrument[],
  now: readonly LibraryInstrument[],
): readonly Followed[] {
  const without = (all: readonly LibraryInstrument[], others: readonly LibraryInstrument[]) =>
    all.filter(({ id }) => !others.some((each) => each.id === id))
  const come = without(now, before)
  const pairs = without(before, now).flatMap((one) =>
    come
      .filter(({ name }) => plain(name) === plain(one.name))
      .map((other) => ({ id: one.id, by: other.id, shared: sharedBy(one, other) })),
  )
  const taken = new Set<string>()
  return pairs
    .sort((a, b) => b.shared - a.shared)
    .flatMap(({ id, by }) => {
      if (taken.has(id) || taken.has(by)) return []
      taken.add(id).add(by)
      return [{ id, by }]
    })
}

/** How many recordings two instruments have in common. */
function sharedBy(one: LibraryInstrument, other: LibraryInstrument): number {
  const its = new Set(one.zones.map(({ sound }) => sound))
  return new Set(other.zones.flatMap(({ sound }) => (its.has(sound) ? [sound] : []))).size
}
