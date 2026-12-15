// How what a person said of a piece becomes labels: which of their words are
// the code of something a report says, which part they are on, and whether the
// report said the same.
//
// A code is read only where it stands alone. "dry" is one, and so is
// "dry: the vocals", while "dry vocals" and "one bar too long" only begin with
// the same words. Those are complaints, and are kept as they were said.

import { editDistance, listed, plainName } from '../names'
import {
  type Moment,
  type PieceReport,
  type Problem,
  PROBLEMS,
  type Remark,
  REMARKS,
  type Report,
  UNSEEN,
} from '../report'
import { quoted } from '../say'
import { areOnOne, type Label } from './verdicts'

// --- What a report says ------------------------------------------------------------------------

/** Something that a report says, or came near to saying. */
export interface Claim {
  readonly code: string
  /** The parts it is of, or the sections where it is of those. None where it is of all of the piece. */
  readonly of: readonly string[]
  /** Whether it is of others as well, which the report has no room to name. */
  readonly more?: true
  /** Parts that are as much in it, and name it as well: of two in each other's way it is of one. */
  readonly beside?: readonly string[]
  /** The sections it is heard in, where the report has them. */
  readonly within: readonly string[]
  readonly at: readonly Moment[]
  /** Whether the report says it. It does not where it only came near to it. */
  readonly told: boolean
}

/** What words are held against: what a report says of a piece, and the names that are in the piece. */
export interface Subject {
  readonly claims: readonly Claim[]
  readonly parts: readonly string[]
  readonly sections: readonly string[]
}

export function subjectOf({ problems, remarks, close = [], piece }: Report): Subject {
  return {
    claims: [
      ...problems.map((its) => problemClaim(its, true)),
      ...close.map((its) => problemClaim(its, false)),
      ...remarks.map((its) => remarkClaim(its, piece)),
    ],
    parts: (piece?.parts ?? []).map(({ name }) => name),
    sections: [...new Set((piece?.sections ?? []).map(({ name }) => name))],
  }
}

const sectionsAt = (at: readonly Moment[]): string[] => at.flatMap(({ section }) => section ?? [])

/**
 * Its first part is the one it is of. Another one is in the way of that, and
 * names it as well. One that covers a hidden part does not: it is heard.
 */
const problemClaim = (
  { code, at = [], parts = [], sections = [] }: Omit<Problem, 'said'>,
  told: boolean,
): Claim => ({
  ...{ code, at, told },
  of: parts.length > 0 ? parts.slice(0, 1) : sections,
  beside: code === 'hidden_part' ? [] : parts.slice(1),
  within: [...sections, ...sectionsAt(at)],
})

/** The names that a remark begins with: `"hats", "claps" and 2 more play`. */
const NAMES_FIRST = /^((?:"[^"]+"(?:, | and )?)+)(\d+ more)?/

/** A remark has nobody in a field of its own. Its words begin with their names, or it is of notes that the report lists. */
function remarkClaim({ code, said, at = [] }: Remark, piece?: PieceReport): Claim {
  const lists = { wrong_notes: piece?.outside, rubbing_notes: piece?.rubbing }
  const notes = Object.hasOwn(lists, code) ? lists[code as keyof typeof lists] : undefined
  if (notes) {
    const of = [...new Set(notes.map(({ part }) => part))]
    return { code, of, within: notes.map(({ section }) => section), at, told: true }
  }
  const [, first = '', more] = NAMES_FIRST.exec(said) ?? []
  const { parts = [], sections = [] } = piece ?? {}
  // The words have one space in a name where it has more of them.
  const named = (told: string): string =>
    [...parts, ...sections].find(({ name }) => quoted(name) === quoted(told))?.name ?? told
  const of = [...first.matchAll(/"([^"]+)"/g)].map(([, told]) => named(told))
  const isPart = (name: string): boolean => parts.some((each) => each.name === name)
  return {
    ...{ code, of, at, told: true },
    ...(more !== undefined && { more: true }),
    within: [...of.filter((name) => !isPart(name)), ...sectionsAt(at)],
  }
}

/**
 * What a report says by this code in a place that is told of in some words: of
 * the first that they name, and else nearest to its time, since a place begins
 * before what it is about. Of two that are as near it is the first, and what a
 * report says is before what it came near to.
 */
export function claimAt(
  claims: readonly Claim[],
  code: string | undefined,
  moment: Moment | undefined,
  words = '',
): Claim | undefined {
  const apart = ({ at }: Claim): number =>
    Math.min(Infinity, ...at.map(({ seconds }) => Math.abs(seconds - (moment?.seconds ?? 0))))
  const its = claims.filter((claim) => claim.code === code)
  const all = its.flatMap(({ of }) => of)
  const [who] = namesIn(words, all)
  const named = its.filter(({ of }) => of.includes(who))
  return (named.length > 0 ? named : its).sort((a, b) => apart(a) - apart(b)).at(0)
}

// --- What words name ------------------------------------------------------------------------------

/** Every code that a report has, and what it does not look at. */
const CODES = [...Object.keys(PROBLEMS), ...Object.keys(REMARKS), ...Object.keys(UNSEEN)]

/** What comes behind a code that stands alone: nothing, a sign, or a dash with spaces around it. */
const ALONE = /^(?:\s*(?:$|[:;,.!?("“«–—])|\s+-+\s)/

/** The code that a text begins with, and what stands behind it. */
function codeIn(
  text: string,
  codes: readonly string[],
): { readonly code: string; readonly behind: string } | undefined {
  for (const code of codes) {
    const words = code.replace(/s$/, '').split('_').join('[\\s_-]+')
    const found = new RegExp(`^(?:too\\s+)?(${words}s?)(?![\\p{L}\\p{N}_])(.*)$`, 'isu').exec(text)
    const [, written = '', behind = ''] = found ?? []
    // With its underscore it can be nothing else, whatever comes behind it.
    if (found && (written.includes('_') || ALONE.test(behind))) return { code, behind }
  }
  return undefined
}

/** How many letters a code can be written wrong by and still be known. */
const SLIP = 2

/** A word that is written like a code and is none, and the code it was most likely meant to be. */
function mistyped(
  text: string,
  codes: readonly string[],
  names: readonly string[],
): { readonly written: string; readonly code: string } | undefined {
  const [written] = /^[\p{L}\p{N}]+(?:_[\p{L}\p{N}]+)+/u.exec(text) ?? []
  if (written === undefined || names.some((name) => plainName(name) === plainName(written))) {
    return undefined
  }
  const code = codes.find((each) => editDistance(written.toLowerCase(), each) <= SLIP)
  return code === undefined ? undefined : { written, code }
}

/**
 * A text as its words are compared, with one space around each. A letter that
 * stands alone keeps its case: a section can be called "A".
 */
const spaced = (text: string): string =>
  ` ${text
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .map((word) => (word.length === 1 ? word : plainName(word)))
    .filter((word) => word !== '')
    .join(' ')} `

/**
 * Which of some names stand in a text as whole words, in its order. Of two that
 * begin with one word it is the longer. Of two that have the same letters it is
 * one of the later kind, and in one kind the one that is written there as it is.
 */
function namesIn(text: string, ...kinds: readonly (readonly string[])[]): string[] {
  const asWritten = (name: string): number => (text.includes(name) ? name.length : 0)
  const names = kinds.flatMap((kind) => [...kind].sort((a, b) => asWritten(a) - asWritten(b)))
  const byWords = new Map(names.map((name) => [spaced(name).trim(), name]))
  const any = [...byWords.keys()].sort((a, b) => b.length - a.length).join('|')
  const found = spaced(text).matchAll(new RegExp(`(?<= )(?:${any})(?= )`, 'gu'))
  return [...found].flatMap(([words]) => byWords.get(words) ?? [])
}

// --- Words as labels --------------------------------------------------------------------------------

/** What a person said was wrong, and what was fine. */
export interface Words {
  readonly wrong: readonly string[]
  readonly fine: readonly string[]
}

/** What words come to: a label or more for each, or what is wrong with them. */
export interface ReadWords {
  readonly labels: readonly Label[]
  readonly wrong: readonly string[]
}

/** Whether a text is a number and nothing else: `2`, `#2`, `2.`. */
export const isNumber = (text: string): boolean => /^#?\d+\.?$/.test(text)

/** Reads a person's words against what a report says. */
export function labelsOf({ wrong, fine }: Words, subject: Subject): ReadWords {
  const read = [
    ...wrong.map((text) => readOne(text, true, subject)),
    ...fine.map((text) => readOne(text, false, subject)),
  ].flat()
  const numbers = [...wrong, ...fine].some(isNumber)
    ? [
        '"wrong" and "fine" take codes of the report and words, and no numbers. The places of a reel go to "yes" and "no".',
      ]
    : []
  return {
    labels: read.filter((each) => typeof each !== 'string'),
    wrong: [...numbers, ...read.filter((each) => typeof each === 'string')],
  }
}

/** The labels of one text, or a sentence on what is wrong with it, without the words of whoever said it. */
function readOne(text: string, heard: boolean, subject: Subject): Label[] | [string] {
  const { claims, parts, sections } = subject
  const codes = [...new Set([...CODES, ...claims.map(({ code }) => code)])]
  const list = heard ? '"wrong"' : '"fine"'
  const found = codeIn(text, codes)
  if (!found) {
    const slip = mistyped(text, codes, [...parts, ...sections])
    return slip
      ? [
          `${quoted(slip.written)} in ${list} is no code of a report. Was ${quoted(slip.code)} meant? If not, say it in other words.`,
        ]
      : [{ words: text, heard, told: false }]
  }
  const { code, behind } = found
  const names = namesIn(behind, sections, parts)
  const named = {
    parts: names.filter((name) => parts.includes(name)),
    sections: names.filter((name) => !parts.includes(name)),
  }
  const said = claims.filter((claim) => claim.told && claim.code === code)
  const of = [...new Set(said.flatMap((claim) => claim.of))]
  if (names.length === 0 && of.length > 0 && /[\p{L}\p{N}]/u.test(behind)) {
    return [
      `The report says ${code} of ${listed(of.map(quoted))}, and what stands behind it in ${list} names no part or section. Name the one they mean, "${code}: ${of[0]}", or send ${quoted(code)} alone for all that the report says of it.`,
    ]
  }
  const label = (told: boolean, about: string | undefined): Label => ({
    ...{ words: text, code },
    ...(about !== undefined && { about }),
    ...{ heard, told },
  })
  const right = new Set(said.flatMap((claim) => meantOf(claim, named)))
  return right.size > 0
    ? [...right].map((about) => label(true, about))
    : [label(false, [...named.parts, ...named.sections].at(0))]
}

/**
 * Who of those a report says something of is meant by words that name some
 * parts and some sections. Nobody where they are on something else.
 */
function meantOf(
  { of, more, beside = [], within }: Claim,
  { parts, sections }: Pick<Subject, 'parts' | 'sections'>,
): readonly (string | undefined)[] {
  const named = [...parts, ...sections]
  // What is said of all of a piece is said of whatever they name in it.
  if (of.length === 0) return [named.at(0)]
  if (named.length === 0) return of
  const both = of.filter((name) => named.includes(name))
  if (both.length > 0) return both
  if (beside.some((name) => parts.includes(name))) return of
  if (more) return [named[0]]
  // Where they name a section alone, it is whoever the report says it of there.
  const isThere = within.length === 0 || within.some((name) => sections.includes(name))
  return parts.length === 0 && isThere ? of : []
}

/** What is said to be there and not to be there in one breath, as sentences. */
export function saidBothWays(labels: readonly Label[]): string[] {
  const isTakenBack = (one: Label): boolean =>
    labels.some(
      (other) =>
        !other.heard &&
        areOnOne(one, other) &&
        // Two places of a reel can differ in it, and each has its own answer.
        (one.number === undefined || other.number === undefined),
    )
  return labels
    .filter((label) => label.heard && isTakenBack(label))
    .map((label) =>
      label.code === undefined
        ? 'The same words are in "wrong" and in "fine". Send them in one of the two.'
        : `${onWhat(label)} is in it as heard and as not heard. Send one of the two.`,
    )
}

/** What a label with a code is on, in short: `hidden_part of "bass" (place 1)`. */
export const onWhat = ({ code = '', about, number }: Partial<Label>): string =>
  `${code}${about === undefined ? '' : ` of ${quoted(about)}`}${number === undefined ? '' : ` (place ${number})`}`
