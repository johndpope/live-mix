// Which of a person's words still stand. What they say later of one thing takes
// the place of what they said before, and no more than that: a bass that is fine
// in the chorus is still lost in the verse. What is given again with a code in
// front stands under that code alone.

import { plainName } from '../names'
import { type Moment, type NoteReport, UNSEEN } from '../report'
import { strongestIn } from '../report/profile'
import { quoted } from '../say'
import { behindCode } from './reading'
import { type Label, type ReportSaid } from './verdicts'

/** A word, with what it was said beside. */
export interface Word {
  readonly label: Label
  /** What is compared of it: its letters, and those behind the code that it was given with, where it was. */
  readonly letters: string
  readonly behind: string | undefined
  /** They liked it, in these words. */
  readonly isLiked?: true
  /** Which of all verdicts it is from. The later one has the higher number. */
  readonly turn: number
  /** The variation of a sound that they heard, where that is one of several. */
  readonly variation?: string
  /** What the report said of what they heard. Absent where nobody knows any more. */
  readonly report?: Pick<ReportSaid, 'problems' | 'remarks' | 'outside' | 'rubbing' | 'bands'> &
    Partial<Pick<ReportSaid, 'whole'>>
}

/** Whether nothing here looks for what was said: it has no code, or that of something no report looks at. */
export const isUnseen = ({ code }: Pick<Label, 'code'>): boolean =>
  code === undefined || Object.hasOwn(UNSEEN, code)

// --- Where a word is ------------------------------------------------------------------------------

/** One place that a word is on, and of whom. What is absent is all there is of it. */
interface Spot extends Partial<Moment> {
  readonly about?: string
}

type Timed = Spot & Pick<Moment, 'seconds'>

const isTimed = (spot: Spot): spot is Timed => spot.seconds !== undefined

/** Whether two places have a moment in common. What two reels ask about is cut out longer by one of them. */
function areOnePlace(a: Moment, b: Moment): boolean {
  const [first, next] = a.seconds <= b.seconds ? [a, b] : [b, a]
  return next.seconds === first.seconds || next.seconds < first.seconds + (first.lasts ?? 0)
}

/** Each of them once, in the order in which they first come. */
export const once = <T>(all: Iterable<T>): T[] => [...new Set(all)]

/** Where a report lists what is said of one note after the other, each of which is heard in its own bar alone. */
const NOTES_OF = { wrong_notes: 'outside', rubbing_notes: 'rubbing' } as const

/** Whether a remark by this code is of notes that the report lists. */
export const isOfNotes = (code: string): code is keyof typeof NOTES_OF =>
  Object.hasOwn(NOTES_OF, code)

/** The notes that a remark by this code is of, in a report or in a copy of one. */
export const notesOf = (
  code: string,
  its: { readonly outside?: readonly NoteReport[]; readonly rubbing?: readonly NoteReport[] },
): readonly NoteReport[] | undefined => (isOfNotes(code) ? its[NOTES_OF[code]] : undefined)

/** The bands that a word on the balance is of where it names none. A place of a reel asks about the strongest alone. */
function bandsOf(
  { code, at }: Label,
  { bands = [], whole }: NonNullable<Word['report']>,
): readonly string[] {
  if (code !== 'lopsided') return []
  const strongest = strongestIn(whole?.balance ?? [])
  return at ? bands.filter((band) => band === strongest) : bands
}

/** Everywhere that a report says a thing, of whoever is named or else of each that it says it of. */
function spotsIn(report: NonNullable<Word['report']>, label: Label): Spot[] {
  const { code = '', about } = label
  const problems = report.problems.filter((its) => its.code === code)
  const remarks = report.remarks.filter((its) => its.code === code)
  // A remark is of each of its parts. Its words can have more in quotes: `"pedal": "chords"`.
  const all = [
    ...problems.map((its) => ({ ...its, owners: undefined })),
    ...remarks.map((its) => ({ ...its, owners: its.parts, parts: [] })),
  ]
  const first = all.filter(({ parts = [] }) => about !== undefined && parts.at(0) === about)
  const named = all.filter(
    ({ said, owners }) =>
      about !== undefined && (owners?.includes(about) ?? said.includes(quoted(about))),
  )
  const its = first.length > 0 ? first : named.length > 0 ? named : all
  const notes = notesOf(code, report) ?? []
  return its.flatMap(({ said, owners, at = [], parts = [], sections = [] }) => {
    const names = owners ?? [...said.matchAll(/"([^"]+)"/g)].map(([, name]) => name)
    const theirNotes = notes.map(({ part }) => part)
    const of = [
      parts.slice(0, 1),
      theirNotes,
      owners ?? [],
      bandsOf(label, report),
      sections,
      names,
    ]
    const whom = about === undefined ? once(of.find((list) => list.length > 0) ?? []) : [about]
    return (whom.length > 0 ? whom : [undefined]).flatMap((who): Spot[] => {
      const theirs = notes.filter(({ part }) => part === who).map(({ section }) => section)
      const there =
        theirs.length > 0 ? at.filter(({ section = '' }) => theirs.includes(section)) : at
      // A report has room for a few moments, and names every section: of notes those of all the parts.
      const others = once(theirs.length > 0 ? theirs : sections).filter(
        (name) => !there.some(({ section }) => section === name),
      )
      const places = [...there, ...others.map((section) => ({ section }))]
      return (places.length > 0 ? places : [{}]).map((place) => ({ ...place, about: who }))
    })
  })
}

/**
 * Every place that a word is on. What a report says of three places is heard
 * where it is heard in one of them, so each of them is told by itself.
 */
function spotsOf({ label, report }: Word): readonly Spot[] {
  const { about, section, at, told } = label
  const own: Spot = { about, section, ...at }
  const all = told && report ? spotsIn(report, label) : []
  if (at) {
    // A place of a reel begins a little before what it asks about.
    const timed = all.filter(isTimed)
    const there = timed.filter((spot) => areOnePlace(spot, at))
    const apart = ({ seconds }: Timed): number => Math.abs(seconds - at.seconds)
    const least = Math.min(...timed.map(apart))
    const nearest = timed.filter((spot) => apart(spot) === least)
    return there.length > 0 ? there : nearest.length > 0 ? nearest : [own]
  }
  const there = section === undefined ? all : all.filter((spot) => spot.section === section)
  return there.length > 0 ? there : [own]
}

/** Whether a word is on all of a place. One that names nobody is on everybody there. */
function isOn(word: Word, spot: Spot): boolean {
  const { about, section, at } = word.label
  if (about !== undefined && about !== section && about !== spot.about) return false
  if (at) {
    return isTimed(spot) && spotsOf(word).some((its) => isTimed(its) && areOnePlace(its, spot))
  }
  return section === undefined || section === spot.section
}

// --- Compared -------------------------------------------------------------------------------------

/** What is compared of words: their letters and digits, or their signs where they are nothing else. */
export const compared = (words: string): string => plainName(words) || words

/** The letters behind the code of a label. One at a place of a reel is on that place alone, whatever its words are. */
const lettersBehind = ({ words, code, number, at }: Label): string | undefined =>
  code === undefined || number !== undefined || at ? undefined : behindCode(words, code)

/** Whether they are the code and nothing else, and on no one place. */
export const isBare = (label: Label): boolean => lettersBehind(label) === ''

/** A word out of a label. Each is held against all the others, so what is compared of it is worked out once. */
export const wordOf = (
  label: Label,
  beside: Pick<Word, 'turn' | 'variation' | 'report'>,
): Word => ({
  ...{ label, letters: compared(label.words), behind: lettersBehind(label) },
  ...beside,
})

/**
 * Whether one of them is the other one with a code in front of it. "dark the end"
 * begins with one already, and lacks no more than the sign that makes it a code.
 */
const hasCodeFor = (one: Word, plain: Word): boolean =>
  one.label.code !== undefined &&
  plain.label.code === undefined &&
  [one.behind, one.letters].includes(plain.letters)

/** Whether two of them are the same words, whether or not each has its code in front. */
const areAlike = (a: Word, b: Word): boolean =>
  a.label.code === b.label.code
    ? isUnseen(a.label) && a.letters === b.letters
    : hasCodeFor(a, b) || hasCodeFor(b, a)

// --- Taken back -----------------------------------------------------------------------------------

/**
 * Whether these are the very words of another one. What they like is taken for
 * what it says as a whole: hats that they like can still come late, and what a
 * report says of a piece can be there and be liked.
 */
export const areItsWords = (its: Word, word: Word): boolean =>
  its.isLiked ? isUnseen(word.label) && its.letters === word.letters : areAlike(its, word)

/** Whether a later word can be on the same: what is said of one variation is on no other. */
export const isOnSame = (later: Word, word: Word): boolean =>
  later.variation === undefined || later.variation === word.variation

/**
 * Whether what stands behind the same code in a later word is something else, as
 * far as the words tell by themselves. Where the report is gone nothing more
 * does: nobody knows any more whom they name.
 */
function isOnOther(later: Word, word: Word): boolean {
  const [one = '', other = ''] = [later.behind, word.behind]
  return !later.report && !one.includes(other) && !other.includes(one)
}

/** Whether one of two words counts as the later one, which between two versions of a work is not the one said later. */
type IsAfter<W extends Word> = (one: W, other: W) => boolean

const isSaidAfter: IsAfter<Word> = (one, other) => one.turn > other.turn

/** The part that a word names. A place alone stands for whom it is of as well, and is no part. */
export const partNamed = ({ label: { about, section } }: Word): string | undefined =>
  about === section ? undefined : about

/**
 * A code alone, once for each part that it is of all the same: said another time
 * with nobody in it, it is still of those whom they had named and had not called
 * fine since. With words of its own behind it that is for them to say. `later` is
 * what it is held against.
 */
function onThoseNamed<W extends Word>(
  word: W,
  later: readonly W[],
  all: readonly W[],
  isAfter: IsAfter<W>,
): W[] {
  const { label, turn } = word
  if (word.behind || partNamed(word) !== undefined) return []
  const before = all.filter((its) => !its.label.heard && !later.includes(its))
  const isStanding = (its: W): boolean =>
    !isTakenBack(
      its,
      before.filter((each) => isAfter(each, its)),
      all,
      isAfter,
    )
  const named = all.filter(
    (its) =>
      its.label.heard &&
      its.label.code === label.code &&
      its.turn !== turn &&
      partNamed(its) !== undefined &&
      isStanding(its),
  )
  return once(named.map(partNamed)).map((about) => ({ ...word, label: { ...label, about } }))
}

/**
 * Whether some words take back that something was heard. They do with the very
 * same words, and with the same code where they are on every place that it is
 * on. A code alone is on all that was said under it before. `all` are the words
 * there are, and `said` those on every version of the title: of what nothing looks
 * for, one that has its own words said again is meant alone, whichever version it
 * is of. What was said after that takes no part in it.
 */
export function isTakenBack<W extends Word>(
  word: W,
  later: readonly W[],
  all: readonly W[] = [],
  isAfter: IsAfter<W> = isSaidAfter,
  said: readonly W[] = all,
): boolean {
  const { label } = word
  const { about, section } = label
  const those = later.filter((its) => isOnSame(its, word))
  if (those.some((its) => areItsWords(its, word))) return true
  if (label.code === undefined) {
    // What was given a code before that is taken back with it.
    return all.some(
      (its) =>
        its.label.heard &&
        hasCodeFor(its, word) &&
        isTakenBack(
          its,
          those.filter((each) => isAfter(each, its)),
          all,
          isAfter,
          said,
        ),
    )
  }
  // Whoever is not there any more is read as nobody. In the very words of a complaint it is on whom that
  // was of all the same, and on nobody else.
  const isOfGone = (its: W): boolean => {
    if (its.label.about !== undefined || !its.behind || its.letters === word.letters) return false
    const theirs = said.filter(
      (other) =>
        other.label.heard &&
        other.label.about !== undefined &&
        other.letters === its.letters &&
        !isAfter(other, its),
    )
    return theirs.length > 0 && !theirs.some((other) => isOn(other, { about, section }))
  }
  const same = those.filter(
    (its) => its.label.code === label.code && !isOnOther(its, word) && !isOfGone(its),
  )
  // In one breath with what they do hear, a code alone is on what the report says and on nothing else.
  const isAll = same.some((its) => its.behind === '' && (label.told || its.turn !== word.turn))
  if (isUnseen(label)) {
    return (
      isAll ||
      same.some((its) => {
        const isOfOthers = said.some(
          (other) => other.label.heard && !isAfter(other, its) && areAlike(its, other),
        )
        if (isOfOthers) return false
        return its.label.about === undefined ? its.behind === '' : isOn(its, { about, section })
      })
    )
  }
  if (label.told && !word.report && !label.at && label.section === undefined) {
    // Nobody knows any more where the report said it, so any place can be all there was.
    return same.some(
      ({ label: { about } }) =>
        about === undefined || label.about === undefined || about === label.about,
    )
  }
  if (same.length === 0) return false
  if (isAll || spotsOf(word).every((spot) => same.some((its) => isOn(its, spot)))) return true
  const named = onThoseNamed(word, later, all, isAfter)
  return named.length > 0 && named.every((its) => isTakenBack(its, later, all, isAfter))
}

const after = (word: Word, words: readonly Word[]): Word[] =>
  words.filter(({ label, turn }) => !label.heard && turn > word.turn)

/**
 * Whether a word still stands among those on one version: it says that something is
 * fine, or none of the later ones takes it back. `said` are the words on every
 * version of the title.
 */
export const isStill = (
  word: Word,
  words: readonly Word[],
  said: readonly Word[] = words,
): boolean => !word.label.heard || !isTakenBack(word, after(word, words), words, isSaidAfter, said)

/** Whether one says the other better: with a code in front, or with words behind the same one. */
export const isBetter = (one: Word, other: Word): boolean =>
  one.label.heard === other.label.heard &&
  one.variation === other.variation &&
  (hasCodeFor(one, other) ||
    (isUnseen(one.label) &&
      one.label.code === other.label.code &&
      other.behind === '' &&
      one.behind !== ''))

/** Whether it was put better in the same breath or since. Then it is no more than that, also once that is taken back. */
export const isPutBetter = <W extends Word>(
  word: W,
  words: readonly W[],
  isAfter: IsAfter<W> = isSaidAfter,
): boolean =>
  // With a code and words behind it, it is said as well as it can be.
  (word.label.code === undefined || word.behind === '') &&
  words.some((other) => !isAfter(word, other) && isBetter(other, word))

/**
 * The words on one version, with the better ones in the place of a later word
 * that says less of what stood by then: a code alone, or words without the code
 * they had in front. Those are said again with it, and no other thing.
 */
export function inFull(words: readonly Word[]): Word[] {
  return words.flatMap((word) => {
    const before = words.filter(({ turn }) => turn < word.turn)
    const better = before.filter((its) => isBetter(its, word) && isStill(its, before))
    const again = better.map((its) => ({ ...its, turn: word.turn }))
    return word.label.heard && again.length > 0 ? again : [word]
  })
}

/** The words that still stand: those that nobody took back later, and that nobody put better. `said` as above. */
export const standingOf = <W extends Word>(
  words: readonly W[],
  said: readonly Word[] = words,
): W[] => words.filter((word) => isStill(word, words, said) && !isPutBetter(word, words))

/** Of what stood before, all that some words take back. `said` as above. */
export function takenBackBy(
  words: readonly Word[],
  before: readonly Word[],
  said: readonly Word[] = [...before, ...words],
): Word[] {
  const all = [...before, ...words]
  return standingOf(before, said).filter(
    (word) => word.label.heard && isTakenBack(word, after(word, all), all, isSaidAfter, said),
  )
}
