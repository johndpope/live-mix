// Which of all that a person said bears on the piece in hand. They have spoken
// of many pieces, and whoever makes one has room to be told a few things: first
// what was said of that very piece in its earlier versions, then what is of the
// kinds of parts it has, and last what is of parts it has none of.

import { groupOf, type Role, roleNamed } from '../piece/roles'
import { readWorkName } from '../tools/works'
import { type Lesson } from './lessons'
import { type Liked, likedIn, type Verdict } from './verdicts'

/** The piece in hand, as far as it matters to what was said before. */
export interface InHand {
  /** Its name, which each of its versions has. */
  readonly name: string
  readonly roles: readonly Role[]
}

/** What bears on a piece, apart for what was said of it and for what was said of others. */
export interface Bearing<T> {
  readonly own: readonly T[]
  readonly others: readonly T[]
}

/**
 * The kinds of parts some words are of: of the parts they were said of, and
 * where they were said of none, of those they name. A kick and a snare are of
 * one kind, the drums.
 */
function kindsIn({ parts, words }: Pick<Lesson, 'parts' | 'words'>): Set<string> {
  const named = parts.length > 0 ? parts : words.split(/[^\p{L}\p{N}]+/u)
  return new Set(named.flatMap((name) => roleNamed(name) ?? []).map(groupOf))
}

/** How near a lesson said of other pieces is to this one: the lower the nearer. */
function distance(lesson: Lesson, kinds: ReadonlySet<string>): number {
  // Three pieces bore it out, so it holds anywhere.
  if (lesson.scope.of === 'piece' && lesson.standing > 1) return 0
  const its = [...kindsIn(lesson)]
  if (its.length === 0) return 1
  return its.some((kind) => kinds.has(kind)) ? 0 : 2
}

/** The lessons in the order in which they bear on a piece. Of two that are as near, the one said later comes first. */
export function lessonsFor(lessons: readonly Lesson[], { name, roles }: InHand): Bearing<Lesson> {
  const kinds = new Set(roles.map(groupOf))
  const isOwn = ({ works }: Lesson): boolean => works.includes(name)
  const isUnsaid = ({ unsaidOf }: Lesson): number => (unsaidOf === undefined ? 0 : 1)
  return {
    own: lessons
      .filter(isOwn)
      .sort((one, other) => isUnsaid(one) - isUnsaid(other) || other.turn - one.turn),
    others: lessons
      .filter((lesson) => !isOwn(lesson))
      .sort(
        (one, other) =>
          distance(one, kinds) - distance(other, kinds) ||
          other.standing - one.standing ||
          other.turn - one.turn,
      ),
  }
}

/** What they liked that bears on a piece, the newest first: of a sound, only where it was heard as a part the piece has. */
export function likedFor(verdicts: readonly Verdict[], { name, roles }: InHand): Bearing<Liked> {
  const kinds = new Set(roles.map(groupOf))
  const isOwn = ({ work }: Verdict): boolean => readWorkName(work).name === name
  const bears = ({ as, words }: Liked): boolean =>
    as === undefined ? words !== undefined : kinds.has(groupOf(as))
  return {
    own: likedIn(verdicts.filter(isOwn)).filter(bears),
    others: likedIn(verdicts.filter((verdict) => !isOwn(verdict))).filter(bears),
  }
}
