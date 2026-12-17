// Which of all that a person said bears on the piece in hand. They have spoken
// of many pieces, and whoever makes one has room to be told a few things: first
// what was said of that very piece in its earlier versions, then what is of the
// kinds of parts it has, and last what is of parts it has none of.

import { isJsonObject, type JsonObject } from '../../core/json'
import { groupOf, INSTRUMENT_ROLES, type Role, roleNamed } from '../piece/roles'
import { inSeries, isAsLate, type ListedWork } from '../tools/works'
import { type Lesson } from './lessons'
import { compared } from './standing'
import { type Liked, likedIn, type Verdict } from './verdicts'

/** The piece in hand, as far as it matters to what was said before. */
export interface InHand {
  /** Its name, with the number it may have in its title. */
  readonly name: string
  readonly roles: readonly Role[]
  /** What else was made here, which can be less than what they spoke of: that may lie in another place. */
  readonly made: readonly Pick<ListedWork, 'name' | 'kind' | 'versions' | 'document'>[]
}

/** What bears on a piece, apart for what was said of it and for what was said of others. */
export interface Bearing<T> {
  readonly own: readonly T[]
  readonly others: readonly T[]
}

type Kinds = ReadonlySet<string>

const kindsOf = (roles: readonly (Role | undefined)[]): Kinds =>
  new Set(roles.flatMap((role) => role ?? []).map(groupOf))

/** The kinds of parts that some words name. A kick and a snare are of one kind, the drums. */
const kindsNamed = (words: string): Kinds => kindsOf(words.split(/[^\p{L}\p{N}]+/u).map(roleNamed))

/** The kinds of parts a document has, as far as their names, their roles and their instruments tell. */
function kindsWritten({ parts }: JsonObject): Kinds {
  if (!isJsonObject(parts)) return new Set()
  return kindsOf(
    Object.entries(parts).map(([name, part]) => {
      const { role, sound } = isJsonObject(part) ? part : { role: undefined, sound: part }
      if (typeof role === 'string') return roleNamed(role)
      const its = typeof sound === 'string' ? INSTRUMENT_ROLES[sound] : undefined
      return roleNamed(name) ?? its
    }),
  )
}

/**
 * How near something said of other pieces is, by the kinds of parts it is of:
 * the lower the nearer. What names no kind can be of any.
 */
function distance(its: Kinds, kinds: Kinds): number {
  if (its.size === 0) return 1
  return [...its].some((kind) => kinds.has(kind)) ? 0 : 2
}

/** How alike the parts of the works by some names are to those in hand, from 0 to 1: the most alike of them. */
function likenessIn({ made, roles }: InHand): (works: readonly string[]) => number {
  const kinds = kindsOf(roles)
  const all = new Map<string, number>()
  for (const { name, kind, document } of made) {
    if (kind !== 'piece') continue
    const its = kindsWritten(document)
    const shared = [...its].filter((each) => kinds.has(each)).length
    const { series } = inSeries(name)
    const likeness = shared / Math.max(1, new Set([...its, ...kinds]).size)
    all.set(series, Math.max(all.get(series) ?? 0, likeness))
  }
  return (works) => Math.max(0, ...works.map((work) => all.get(work) ?? 0))
}

/**
 * What they called wrong in the order in which it bears on a piece: `own` is
 * what they said of that very piece, and `others` all that has been said so far,
 * of which what was said of nothing else is left out. Of two that are as near,
 * the one said later comes first.
 */
export function lessonsFor({ own, others }: Bearing<Lesson>, inHand: InHand): Bearing<Lesson> {
  const { series } = inSeries(inHand.name)
  const kinds = kindsOf(inHand.roles)
  const likeness = likenessIn(inHand)
  const isUnsaid = ({ unsaidOf }: Lesson): number => (unsaidOf === undefined ? 0 : 1)
  const isFar = ({ scope, parts, words, lately = '' }: Lesson): number =>
    // Three pieces bore out what holds anywhere.
    scope.of === 'piece'
      ? 0
      : distance(
          parts.length > 0 ? kindsOf(parts.map(roleNamed)) : kindsNamed(words ?? lately),
          kinds,
        )
  return {
    own: [...own].sort((one, other) => isUnsaid(one) - isUnsaid(other) || other.turn - one.turn),
    others: others
      .filter(({ works }) => works.some((work) => work !== series))
      .sort(
        (one, other) =>
          isFar(one) - isFar(other) ||
          other.standing - one.standing ||
          likeness(other.works) - likeness(one.works) ||
          other.turn - one.turn,
      ),
  }
}

/** Each of them once by its words: one message on many works is one liking. */
function onceEach(all: readonly Liked[]): Liked[] {
  const said = new Set<string>()
  return all.filter(({ sound, as, words = '' }) => {
    const key = JSON.stringify([sound, as, compared(words)])
    return !said.has(key) && said.add(key)
  })
}

/**
 * What they liked that bears on a piece: of that very piece the newest first, and
 * of others the nearest. Of a sound, only where it was heard as a part the piece has.
 */
export function likedFor(verdicts: readonly Verdict[], inHand: InHand): Bearing<Liked> {
  const { series } = inSeries(inHand.name)
  const kinds = kindsOf(inHand.roles)
  const likeness = likenessIn(inHand)
  const isOwn = ({ work }: Verdict): boolean => inSeries(work).series === series
  const bears = ({ as, words }: Liked): boolean =>
    as === undefined ? words !== undefined : kinds.has(groupOf(as))
  const isFar = ({ as, words = '' }: Liked): number =>
    as === undefined ? distance(kindsNamed(words), kinds) : 0
  const own = onceEach(likedIn(verdicts.filter(isOwn)).filter(bears))
  const isSaid = new Set(own.map(({ words = '' }) => compared(words)))
  const others = likedIn(verdicts.filter((verdict) => !isOwn(verdict)))
    .filter(bears)
    .filter(({ words = '' }) => !isSaid.has(compared(words)))
    .map((its) => ({ its, far: isFar(its), alike: likeness([inSeries(its.of).series]) }))
    .sort((one, other) => one.far - other.far || other.alike - one.alike)
  return { own, others: onceEach(others.map(({ its }) => its)) }
}

/**
 * How many versions of the piece in hand were made here since one that they
 * spoke of. Something was done after their word, and nobody knows if it helped.
 */
export function madeSince(version: string, { made }: InHand): number {
  const said = inSeries(version)
  return made
    .filter(({ kind }) => kind === 'piece')
    .flatMap(({ name, versions }) => versions.map((each) => inSeries(`${name}@${each}`)))
    .filter((its) => isAsLate(its, said) && !isAsLate(said, its)).length
}
