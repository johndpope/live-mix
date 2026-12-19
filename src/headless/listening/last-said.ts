// What the last thing that a person said does to the lessons: which of them it
// takes back, what it leaves standing of a sound in several variations, and what it
// has no say in, since others were made after what it is on.

import {
  asOnAll,
  type HeardKind,
  heardOf,
  type HeardVersion,
  knownBy,
  nameHeard,
} from './spoken-of'
import { type Word } from './standing'
import { byWork } from './tally'
import {
  inMaking,
  inOrder,
  type InTurn,
  isOnLater,
  isSaidAgain,
  isTakenBackBy,
  sectionOf,
  seriesIn,
  standingIn,
  type Telling,
  type Wrong,
  wrongsIn,
} from './tellings'
import { type Verdict } from './verdicts'

/** Something they called wrong that no lesson stands on any more, with what they had said it of. */
export interface TakenBack extends HeardVersion {
  readonly word: Word
  /** What still stands of the same version: an entry that is on two parts can be fine for one of them. */
  readonly rest: readonly Word[]
  /** The one work that it stands of all the same, where this is no word on that: by its title, with the kind of it. */
  readonly left?: { readonly work: string; readonly kind: HeardKind }
}

/** How far something that they called wrong holds: nowhere any more, for that one work alone, or for others as well. */
const reachOf = ({ isGone, isOfOne }: Wrong): number => (isOfOne ? 1 : isGone ? 0 : 2)

/**
 * What the last of some verdicts takes from the lessons, of whatever they had
 * said it. Of one work what was said of the version made last comes last.
 */
function takenByLast(verdicts: readonly Verdict[]): TakenBack[] {
  const last = verdicts.length - 1
  const before = new Map(
    wrongsIn(seriesIn(verdicts.slice(0, last))).map((its) => [its.word.label, reachOf(its)]),
  )
  const all = wrongsIn(seriesIn(verdicts))
  // One thing said twice of a version is off once both are, and one of them can be from this very message.
  const thingIn = (word: Telling): string =>
    JSON.stringify([word.work, heardOf(word).of, word.matter, word.part, sectionOf(word)])
  const now = new Map<string, number>()
  for (const its of all) {
    const thing = thingIn(its.word)
    now.set(thing, Math.max(now.get(thing) ?? 0, reachOf(its)))
  }
  const taken = all.filter(
    ({ word }) => word.turn < last && (now.get(thingIn(word)) ?? 0) < (before.get(word.label) ?? 0),
  )
  const ofOne = new Set(taken.flatMap(({ word, isOfOne }) => (isOfOne ? [word] : [])))
  const standing = standingIn(all)
  return inOrder(taken.map(({ word }) => word)).map((word) => {
    const { kind, version, variation } = word
    const left = ofOne.has(word) ? { left: { work: version.series, kind } } : {}
    const rest = standing.filter((its) => its.version === version && its.variation === variation)
    return { word, rest, ...heardOf(word), ...left }
  })
}

/**
 * The same besides what they said of that very version: of another one, and of
 * other works where it is meant of those as well.
 */
export function takenElsewhere(verdicts: readonly Verdict[]): TakenBack[] {
  const last = verdicts.length - 1
  const own = byWork(verdicts).find((turns) => turns.some(({ turn }) => turn === last)) ?? []
  return takenByLast(verdicts).filter(({ word }) => own.every(({ turn }) => turn !== word.turn))
}

/** A word of theirs, and the version that it is on. */
export interface SaidOn extends HeardVersion {
  readonly word: Word
}

/** What they called wrong in all variations of a sound and call fine in one of them. */
export interface OnAll {
  /** The version that this one is of. */
  readonly of: string
  readonly words: readonly SaidOn[]
}

/**
 * What the last of some verdicts would take back if it were on all variations of
 * a sound, where it is on one alone. What was said of all of them, in that
 * version or before it, stands as it did.
 */
export function leftOnAll(verdicts: readonly Verdict[]): OnAll {
  const last = verdicts[verdicts.length - 1]
  const isOnAll = (each: Verdict): boolean => nameHeard(each) === each.work
  if (isOnAll(last)) return { of: last.work, words: [] }
  const known = knownBy(last)
  // The report that is kept of all of them is on the first, so no second in it is one of another.
  const before = verdicts
    .slice(0, -1)
    .filter((each) => knownBy(each) === known)
    .map((each) => (isOnAll(each) ? { ...each, report: undefined } : each))
  const words = takenByLast([...before, asOnAll(last)])
  return { of: last.work, words: words.filter(({ word }) => word.variation === undefined) }
}

/** A word of theirs, and the version made after the one in hand that it is on or that speaks against it. */
export interface SaidLater extends HeardVersion {
  readonly word: Word
}

/** What they said of versions made after the one in hand on the very matter of a word on that. */
export interface Later {
  /** What they called wrong in those and call fine in this one, the last version last. It still stands. */
  readonly wrong: readonly SaidLater[]
  /** What they call wrong in this one and called fine in one of those. It holds for what is made from an older one alone. */
  readonly fine: readonly SaidLater[]
}

/**
 * What the last of some verdicts has no say in, since others were made after the
 * version that it is on. Where they speak of a later one in the same message they
 * tell the one from the other themselves, so there is nothing to say of that nor
 * of one between the two, also where they had said it of those before. A later one
 * that they called fine and then wrong has it wrong.
 */
export function saidLater(verdicts: readonly Verdict[]): Later {
  const isNow = ({ turn }: InTurn): boolean => turn === verdicts.length - 1
  const { all = [], wrong = [] } =
    [...seriesIn(verdicts).values()].find((its) => its.all.some(isNow)) ?? {}
  const now = all.filter(isNow)
  const later = inMaking(all.filter((its) => now.every((one) => isOnLater(its, one))))
  const apart = later.filter(({ message }) => now.some((one) => one.message === message))
  const before = later.filter((its) => !apart.includes(its))
  const standing = standingIn(wrong)
  const isFine = ({ label }: Telling): boolean => !label.heard
  const fines = before.filter(isFine)
  // What this message says itself of those, and what they last called wrong in them.
  const newest = later.filter((its) => apart.includes(its) || standing.includes(its))
  return {
    wrong: before
      .filter((word) => {
        const there = apart.filter((its) => !isOnLater(word, its))
        return (
          standing.includes(word) &&
          isTakenBackBy(now.filter(isFine), word, all) &&
          !isTakenBackBy(there, word, all)
        )
      })
      .map((word) => ({ word, ...heardOf(word) })),
    fine: wrong.flatMap(({ word }) => {
      const isAgain = standing.some((its) => isSaidAgain(word, its))
      const isTold = isAgain || isTakenBackBy(newest, word, all)
      if (!isNow(word) || isTold || !isTakenBackBy(fines, word, all)) return []
      const by = fines.filter((its) => isTakenBackBy([its], word, all)).at(-1) ?? fines.at(-1)
      return by ? [{ word, ...heardOf(by) }] : []
    }),
  }
}
