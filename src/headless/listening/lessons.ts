// What a person's words still hold, and where. A lesson is distilled from the
// verdicts and kept nowhere of its own: it is their own complaint, read again as
// something the next piece can be held to. It begins at the parts it was said of,
// because a pad that is cut too short in one piece is no word on the bass, and it
// widens only where a later verdict says the same of other material, which is the
// only thing that gives it standing. It goes as they take back what it stands on
// (`tellings.ts`).

import { type Role, roleNamed } from '../piece/roles'
import { type Moment } from '../report'
import { inSeries, isAsLate } from '../tools/works'
import {
  type HeardKind,
  heardOf,
  type HeardVersion,
  isOneVersion,
  knownBy,
  lastOf,
  type MadeFrom,
} from './spoken-of'
import { compared, isBare, isBetter, isUnseen, once } from './standing'
import {
  byMatter,
  inOrder,
  isAfter,
  isGoneIn,
  isOnLater,
  isSaidAgain,
  isTakenBackBy,
  laterIn,
  type Series,
  seriesIn,
  standingIn,
  type Telling,
  wordsBehind,
  type Wrong,
  wrongAmong,
  wrongsIn,
} from './tellings'
import { type Label, type Verdict } from './verdicts'

/** Where a lesson holds. */
export type Scope =
  | { readonly of: 'parts'; readonly parts: readonly string[] }
  | { readonly of: 'sections'; readonly sections: readonly string[] }
  | { readonly of: 'work'; readonly work: string }
  | { readonly of: 'role'; readonly role: Role }
  | { readonly of: 'piece' }

/** A matter a person said was wrong and has not since said was fine. */
export interface Lesson {
  /** The kind of thing that it was said of, where that is no piece. It is said of one kind alone. */
  readonly kind?: HeardKind
  /** What the matter is: a report's code, else their words as the package compares them. */
  readonly matter: string
  /** The code for it, where a report looks for it. */
  readonly code?: string
  /** Their own words for it, where all of it was said in the same ones. Without them it has a code. */
  readonly words?: string
  /** Their newest words, where they put it in several, one after another, and those say more than the code. */
  readonly lately?: string
  /** It was said last with the answers to a reel, and not of that version by its own name. */
  readonly isInReel?: true
  /** It was said last as a yes to a place of a reel, whose words are the question and not theirs. */
  readonly isAsked?: true
  /** All places of the version it was last said of at which they said yes to it like that, as they come in it. */
  readonly places?: readonly Moment[]
  /** Where it holds, widened by what it stands on and no further. */
  readonly scope: Scope
  /** It holds for the one work that it was said of and for no other: they called it fine in another one since. */
  readonly isOfOne?: true
  /**
   * How many other works have borne it out since, each in words of its own: one
   * telling stands on nothing, and one message about seven works is one telling.
   */
  readonly standing: number
  /** In how many verdicts it was said. */
  readonly times: number
  /** The works it was said of, oldest first, each by its name with no version and no number. Two in two folders can have one. */
  readonly works: readonly string[]
  /** What each of those is known by (`knownBy`), in the same order. */
  readonly known?: readonly string[]
  /**
   * The versions it was said of, each once and in the order in which it was last
   * said of them, those of one work in the order in which they were made.
   */
  readonly versions: readonly string[]
  /** The same, each with what tells it from another one of its name. */
  readonly heard?: readonly SaidOf[]
  /**
   * The versions that they had said it of before, where it stands as well, as they
   * were made. What is made from one of those and not from the last has it from
   * there. Only of what stands of one work.
   */
  readonly before?: readonly HeardVersion[]
  /** The parts it was said of, by their names there. */
  readonly parts: readonly string[]
  /** Which of all verdicts said it last: the later one has the higher number. */
  readonly turn: number
  /**
   * The last version they spoke of since without saying it again, of the work it
   * was last said of. It is silence, and no word that the matter is mended.
   */
  readonly unsaidOf?: string
  /** What tells that one from another one that has its number by now. Absent where nobody knows. */
  readonly unsaidDigest?: string
  /**
   * Another version of that work, which they called fine in it: one that was made
   * before the one it was last said of, and that they spoke of since, or one that
   * was made later than what the next is made from. That one had it right, so it
   * can be looked at.
   */
  readonly fineIn?: string
}

/** A version that a lesson was said of. */
export interface SaidOf extends HeardVersion {
  /** The parts that it was said of in all versions of that work, or else the sections. Absent where it was of more than those. */
  readonly whom?: readonly string[]
  /** Some of it is in words of their own that name none of those parts, so a word on these leaves that standing. */
  readonly hasMore?: true
}

/** What the works that a lesson was said of are known by. */
export const knownIn = ({ known, works }: Lesson): readonly string[] => known ?? works

/** The versions that a lesson was said of, each with what is known of it. */
export const heardIn = ({ heard, versions }: Lesson): readonly SaidOf[] =>
  heard ?? versions.map((of) => ({ of }))

// --- What they still like ------------------------------------------------------------------------

/**
 * The same verdicts without what they liked and call wrong by now: in the very
 * same words, of that version of a piece or of one that was made later. The next
 * one is not to keep that. Where it is made from one version, `from`, what they
 * liked in that is there to be kept, whatever they say of one that it is not made
 * from.
 */
export function stillLiked(verdicts: readonly Verdict[], from?: MadeFrom): readonly Verdict[] {
  const gone = new Map<number, string[]>()
  for (const [work, { all }] of seriesIn(verdicts)) {
    const behind = work === from?.series ? wordsBehind(from, all) : []
    for (const liked of all.filter(({ isLiked }) => isLiked)) {
      const { turn, letters } = liked
      const those = behind.includes(liked) ? behind : all
      const isWrong = those.some(
        (its) =>
          its.label.heard &&
          its.letters === letters &&
          isAfter(its, liked) &&
          !isGoneIn(those, its),
      )
      if (isWrong) gone.set(turn, [...(gone.get(turn) ?? []), letters])
    }
  }
  return verdicts.map((verdict, turn) => {
    const those = gone.get(turn)
    const { liked = [] } = verdict
    return those
      ? { ...verdict, liked: liked.filter((words) => !those.includes(compared(words))) }
      : verdict
  })
}

// --- What they come to -----------------------------------------------------------------------------

/**
 * How many tellings are on a work of their own and in a message of their own: to
 * as many works as can be, one of the messages on it is given that no other has.
 */
function tellingsApart(told: readonly Telling[]): number {
  const messages = new Map<string, Set<number>>()
  for (const { work, message } of told) {
    messages.set(work, (messages.get(work) ?? new Set()).add(message))
  }
  const given = new Map<number, string>()
  // One that is given already is free again where the work that has it can take another one.
  const isGiven = (work: string, asked: Set<number>): boolean =>
    [...(messages.get(work) ?? [])].some((message) => {
      if (asked.has(message)) return false
      asked.add(message)
      const other = given.get(message)
      if (other !== undefined && !isGiven(other, asked)) return false
      given.set(message, work)
      return true
    })
  return [...messages.keys()].filter((work) => isGiven(work, new Set())).length
}

/**
 * Where something holds that was said of some parts: of those, of every part of
 * their role once another piece bore it out, and anywhere once a third one did.
 */
export function scopeOfParts(parts: readonly string[], standing: number): Scope {
  if (standing > 1) return { of: 'piece' }
  // Names that are no role, or are of two, widen no further until a third piece bears it out.
  const [role, ...others] = once(parts.map(roleNamed))
  const isOfRole = standing === 1 && role !== undefined && others.length === 0
  return isOfRole ? { of: 'role', role } : { of: 'parts', parts }
}

/** Some words on one work, as far as they say whom they are of. */
type Naming = Pick<Telling, 'label' | 'behind' | 'part' | 'work' | 'turn'>

/** Whom or what some tellings are of: of parts, or else of sections, and of more than those where one of them names neither. */
function whomIn(all: readonly Naming[]): Partial<Record<'parts' | 'sections', readonly string[]>> {
  // Said of a work another time with no part in it, it is still of those they named there.
  const isNamed = ({ work, turn }: Naming): boolean =>
    all.some((its) => its.part !== undefined && its.work === work && its.turn !== turn)
  const told = all.filter((its) => its.part !== undefined || !isNamed(its))
  const parts = told.flatMap(({ part }) => part ?? [])
  const sections = told.flatMap(({ label: { section } }) => section ?? [])
  if (parts.length === told.length) return { parts: once(parts) }
  return sections.length === told.length ? { sections: once(sections) } : {}
}

/** The same of one work as a call names it that says it is fine by now, and whether some of them stay after that. */
export function whomSaid(all: readonly Naming[]): Pick<SaidOf, 'whom' | 'hasMore'> {
  const { parts, sections } = whomIn(all)
  const whom = parts ?? sections
  const hasMore = parts && all.some(({ part, behind }) => part === undefined && behind)
  return { ...(whom && { whom }), ...(hasMore && { hasMore: true as const }) }
}

/** Where a matter holds: where it was said of, widened by what it stands on and no further. */
function scopeOf(all: readonly Telling[], standing: number): Scope {
  const { parts, sections } = whomIn(all)
  if (parts) return scopeOfParts(parts, standing)
  if (standing > 0) return { of: 'piece' }
  return sections ? { of: 'sections', sections } : { of: 'work', work: all[0].version.series }
}

/**
 * Whether a later word has a complaint again of a version made since, with a part
 * or a place more or less beside it. They were not silent on it there.
 */
const isAgainSince = (later: Telling, told: Telling): boolean =>
  later.turn > told.turn &&
  later.matter === told.matter &&
  later.version !== told.version &&
  isAsLate(later.version, told.version) &&
  (later.part === told.part ||
    later.part === undefined ||
    told.part === undefined ||
    later.letters === told.letters)

/**
 * The last version they spoke of since a matter was last said of a work, made no
 * earlier, and with no word on it. Two works kept in two places can have one name
 * and one number, and then their documents tell them apart.
 */
function unsaidOf(told: Telling, { all, whole, wrong }: Series): Verdict | undefined {
  const since = wrong.filter(({ word }) => isAgainSince(word, told)).at(-1)
  const { verdict: last, turn } = since?.word ?? told
  const from = inSeries(last.work)
  const isSilent = ({ verdict, turn: later, its }: Series['whole'][number]): boolean => {
    const isAnother = verdict.work !== last.work || verdict.digest !== last.digest
    if (later <= turn || !isAnother || !isAsLate(its, from)) return false
    const fines = all.filter(({ label, version }) => !label.heard && isOneVersion(version, its))
    return !isTakenBackBy(fines, told, all)
  }
  return [...whole].reverse().find(isSilent)?.verdict
}

/** What some tellings were said of, each once and in the order in which it was last said of them. */
function versionsIn(told: readonly Telling[]): SaidOf[] {
  const works = once(told.map(({ work }) => work))
  const whomOf = new Map(
    works.map((work) => [work, whomSaid(told.filter((its) => its.work === work))] as const),
  )
  const all = new Map<string, SaidOf>()
  for (const each of told) {
    const its = { ...heardOf(each), ...whomOf.get(each.work) }
    const name = JSON.stringify([each.work, its.of])
    all.delete(name)
    all.set(name, its)
  }
  return [...all.values()]
}

/** What they said since, in another message, is fine in a version that was made before that of a word. */
const fineBefore = (wrong: Telling, all: readonly Telling[]): Telling[] =>
  all.filter(
    (its) =>
      !its.label.heard &&
      its.turn > wrong.turn &&
      its.message !== wrong.message &&
      isOnLater(wrong, its),
  )

/**
 * Another version that they call fine in all that they called wrong in the one
 * that a matter was last said of. It was made before that, and they said so
 * since, or it was made later and is not what the next one is made from. Of
 * several the last, and none that was thrown away.
 */
function fineIn(told: readonly Telling[], { all }: Series): string | undefined {
  const newest = told[told.length - 1]
  const wrong = told.filter(({ version }) => version === newest.version)
  const later = all.filter((its) => !its.label.heard && isAfter(its, newest))
  const fines = [...fineBefore(newest, all), ...later]
  const isRight = ({ version }: Telling): boolean => {
    const there = fines.filter((its) => its.version === version)
    return !version.isThrownAway && wrong.every((word) => isTakenBackBy(there, word, all))
  }
  const right = lastOf(fines.filter(isRight))
  return right && heardOf(right).of
}

/** The places of a reel that some yeses are to, each once and as they come in what they heard. */
function placesIn(told: readonly Telling[]): Moment[] {
  const all = told.flatMap(({ own, label: { at } }) => (own === undefined && at ? [at] : []))
  return [...new Map(all.map((at) => [at.seconds, at])).values()].sort(
    (one, other) => one.seconds - other.seconds,
  )
}

/** What some tellings of one matter come to, which are in the order in which they were said. */
function lessonOf(said: readonly Telling[], series: ReadonlyMap<string, Series>): Lesson {
  const told = inOrder(said)
  const newest = told[told.length - 1]
  const { kind, matter, label, own, work } = newest
  const standing = tellingsApart(told) - 1
  const times = once(told.map((its) => its.turn)).length
  const isOwn = own !== undefined
  const isInOne = isOwn && told.every((its) => its.own === own)
  // Of several that were said in one breath none is the last.
  const isLast = told.every((its) => its.turn !== newest.turn || its.own === own)
  const its = series.get(work)
  const unsaid = its && unsaidOf(newest, its)
  const right = its && fineIn(told, its)
  const places = isOwn ? [] : placesIn(told.filter(({ version }) => version === newest.version))
  const works = new Map(told.map((each) => [each.work, each.version.series]))
  const heard = versionsIn(told)
  return {
    ...(kind !== 'piece' && { kind }),
    matter,
    ...(!isUnseen(label) && { code: label.code }),
    ...(isInOne && { words: label.words }),
    ...(isOwn && !isInOne && isLast && !isBare(label) && { lately: label.words }),
    ...(newest.verdict.kind === 'reel' && { isInReel: true as const }),
    ...(!isOwn && { isAsked: true as const }),
    ...(places.length > 0 && { places }),
    ...{ scope: scopeOf(told, standing), standing, times },
    ...{ works: [...works.values()], known: [...works.keys()] },
    ...{ versions: heard.map(({ of }) => of), heard },
    parts: once(told.flatMap(({ part }) => part ?? [])),
    turn: said[said.length - 1].turn,
    ...(unsaid && { unsaidOf: unsaid.work, unsaidDigest: unsaid.digest }),
    ...(right !== undefined && { fineIn: right }),
  }
}

/** The lessons the verdicts leave, those that stand on most material first. */
export function lessonsOf(verdicts: readonly Verdict[]): Lesson[] {
  const series = seriesIn(verdicts)
  return byMatter(series)
    .map(standingIn)
    .filter((told) => told.length > 0)
    .map((told) => lessonOf(told, series))
    .sort((one, other) => other.standing - one.standing)
}

/**
 * What they called wrong in one work and called fine in another since: a lesson
 * for no other one any more, and of that very one it stands as if they had spoken
 * of no other, until they say so of that. What they said of it again since then
 * begins anew, and is one of the others.
 */
export function lessonsOfOne(verdicts: readonly Verdict[]): Lesson[] {
  const series = seriesIn(verdicts)
  const all = wrongsIn(series)
  const standing = standingIn(all)
  const left = new Map<string, Telling[]>()
  for (const { word, isOfOne } of all) {
    const isAgain = standing.some((its) => its.work === word.work && isSaidAgain(word, its))
    if (!isOfOne || isAgain) continue
    const key = JSON.stringify([word.work, word.matter])
    left.set(key, [...(left.get(key) ?? []), word])
  }
  return [...left.values()].map((told) => ({ ...lessonOf(told, series), isOfOne: true }))
}

/**
 * What tells a thing that they said of a work from the others. One entry can be of
 * several parts, and what they said yes to can be at several places of one version.
 */
const thingOf = (word: Telling): string => {
  const { own, turn, matter, letters, work, part } = word
  return JSON.stringify(
    own === undefined ? [work, heardOf(word), matter, part] : [turn, matter, letters],
  )
}

/**
 * What still stands as lessons of their own, the newest first: each thing as they
 * said it last, with the versions that they had said it of before. `worse` are
 * words that they put better in one of these, and that stand all the same.
 */
function eachAsLast(
  all: readonly Wrong[],
  series: ReadonlyMap<string, Series>,
  worse: readonly Telling[] = [],
): Lesson[] {
  const standing = standingIn(all)
  const isIt = laterIn(standing)
  const isAgain = (wrong: Telling, later: Telling): boolean =>
    later.work === wrong.work &&
    isSaidAgain(wrong, later, isIt) &&
    thingOf(later) !== thingOf(wrong)
  const said = new Map<string, Telling[]>()
  for (const wrong of standing) {
    const thing = thingOf(wrong)
    if (standing.some((later) => isAgain(wrong, later))) continue
    said.set(thing, [...(said.get(thing) ?? []), wrong])
  }
  // What says a thing again can itself have been said before that.
  const before = (told: readonly Telling[]): HeardVersion[] => {
    const those = new Set(told)
    for (const later of those) {
      for (const each of standing) if (isAgain(each, later)) those.add(each)
      for (const each of worse) if (isBetter(later, each)) those.add(each)
    }
    return inOrder([...those].slice(told.length)).map(heardOf)
  }
  return [...said.values()]
    .map((told) => {
      const its = before(told)
      return { ...lessonOf(told, series), ...(its.length > 0 && { before: its }) }
    })
    .sort((one, other) => other.turn - one.turn)
}

/**
 * What they called wrong in a work, for what is made from one version of it. That
 * begins with all that this one has. So what they said of it and of those that it
 * was made from stands until they take it back of one of these, also where they
 * called it fine in another one.
 */
function wrongFrom(from: MadeFrom, { all, wrong }: Pick<Series, 'all' | 'wrong'>): Wrong[] {
  // What they put better of a later one is told as they put it then, for as long as that stands.
  const isTold = ({ word }: Wrong): boolean =>
    wrong.some((its) => !its.isGone && isBetter(its.word, word))
  const there = wrongAmong(wordsBehind(from, all)).filter((its) => !its.isGone && !isTold(its))
  return [...wrong.filter(({ word }) => there.every((its) => its.word !== word)), ...there]
}

/**
 * What they called wrong in words that they put better since, and that stands
 * where they said it so. The better ones are told, which are on another version.
 */
const putWorse = (
  series: ReadonlyMap<string, Series>,
  standing: readonly Telling[],
  from?: MadeFrom,
): Telling[] =>
  [...series].flatMap(([work, { all }]) => {
    const those = work === from?.series ? wordsBehind(from, all) : all
    return those.filter(
      (word) =>
        word.label.heard &&
        standing.some((its) => isBetter(its, word)) &&
        !standing.includes(word) &&
        !isGoneIn(those, word),
    )
  })

/** What nothing looks for that they called wrong in a work and fine since, in whichever version of it. */
export interface UnseenFine {
  /** Each time that they said it. */
  readonly labels: ReadonlySet<Label>
  /** How many matters those are, of which nothing stands. */
  readonly matters: number
}

export function unseenFine(verdicts: readonly Verdict[]): UnseenFine {
  const said = [...seriesIn(verdicts).values()].flatMap(({ all }) =>
    all
      .filter(({ label }) => label.heard && isUnseen(label))
      .map((word) => ({ word, isGone: isGoneIn(all, word) })),
  )
  const matterIn = ({ work, matter }: Telling): string => JSON.stringify([work, matter])
  const [gone, left] = [true, false].map((is) => said.filter(({ isGone }) => isGone === is))
  const standing = new Set(left.map(({ word }) => matterIn(word)))
  const matters = once(gone.map(({ word }) => matterIn(word))).filter((its) => !standing.has(its))
  return { labels: new Set(gone.map(({ word }) => word.label)), matters: matters.length }
}

/**
 * What they called wrong in one work and stand by there, whatever they said of
 * other works since. Whoever makes that very piece again has to mend all of it.
 * `works` is what it is known by: one name, or two where that of its title is
 * taken. `from` is the version that the next one is made from, where it is made
 * from one.
 */
export function wrongIn(
  works: ReadonlySet<string>,
  verdicts: readonly Verdict[],
  from?: MadeFrom,
): Lesson[] {
  const series = seriesIn(
    verdicts.filter((verdict) => works.has(knownBy(verdict))),
    from,
  )
  const wrong = wrongsIn(series)
  const { all = [] } = (from && series.get(from.series)) ?? {}
  const those = from ? wrongFrom(from, { all, wrong }) : wrong
  return eachAsLast(those, series, putWorse(series, standingIn(those), from))
}

/**
 * The same of works in other folders, for whoever makes something of their title
 * in this one. That may be the same piece, begun again, and may be another. So
 * what they said since of any other work takes back what it takes back of others.
 */
export function wrongElsewhere(works: ReadonlySet<string>, verdicts: readonly Verdict[]): Lesson[] {
  const series = seriesIn(verdicts)
  return eachAsLast(
    wrongsIn(series).filter(({ word }) => works.has(word.work)),
    series,
  )
}

/** The matters that they called wrong and took back whole since, of each work that they had said them of. */
const stoppedIn = (all: readonly (readonly Wrong[])[]): (readonly Wrong[])[] =>
  all.filter((its) => its.every(({ isGone, isOfOne }) => isGone && !isOfOne))

/** What has stopped coming back, each matter as the lesson that it was, the newest first. */
export function settledIn(verdicts: readonly Verdict[]): Lesson[] {
  const series = seriesIn(verdicts)
  return stoppedIn(byMatter(series))
    .map((its) =>
      lessonOf(
        its.map(({ word }) => word),
        series,
      ),
    )
    .sort((one, other) => other.turn - one.turn)
}

/** How the lessons stand, which is how the loop is seen to be working. */
export interface LessonCounts {
  /** Matters they called wrong and took back whole since, of each work that they had said them of. */
  readonly stopped: number
  /** Lessons that hold and that no later verdict has spoken of at all. */
  readonly unspoken: number
}

/**
 * What has stopped coming back and what has had no later word. Silence is
 * counted apart and never as repair: a matter nobody has spoken of since is a
 * lesson with no later word, not one they are done complaining of. One message
 * about many works is one word.
 */
export function lessonCounts(verdicts: readonly Verdict[]): LessonCounts {
  const series = seriesIn(verdicts)
  const all = byMatter(series)
  const left = all.map(standingIn)
  const isFineBefore = (word: Telling): boolean => {
    const said = series.get(word.work)?.all ?? []
    return isTakenBackBy(fineBefore(word, said), word, said)
  }
  const unspoken = left.filter(
    (told) => once(told.map(({ message }) => message)).length === 1 && !told.some(isFineBefore),
  )
  return { stopped: stoppedIn(all).length, unspoken: unspoken.length }
}
