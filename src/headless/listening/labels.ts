// How what a person said of a piece becomes labels: which of their words are
// the code of something a report says, which part and which section they are on,
// and whether the report said the same.
//
// A code is read only where it stands alone. "dry" is one, and so is
// "dry: the vocals", while "dry vocals" and "one bar too long" only begin with
// the same words. Those are complaints, and are kept as they were said.

import { editDistance, listed, plainName } from '../names'
import { canSay, PROBLEMS, REMARKS, UNSEEN } from '../report'
import { quoted } from '../say'
import { meantOf, type Subject } from './claims'
import { apartIn, isNames, type Item, itemsIn, leavesOut, rowsIn, thingsIn } from './reading'
import { isTakenBack, isUnseen, type Word, wordOf } from './standing'
import { type Label } from './verdicts'

export { type Claim, claimAt, type Subject, subjectOf } from './claims'

// --- Codes in words -------------------------------------------------------------------------------

/** Every code that a report has, and what it does not look at. */
const CODES = [...Object.keys(PROBLEMS), ...Object.keys(REMARKS), ...Object.keys(UNSEEN)]

/** What comes behind a code that stands alone: nothing, a sign, or a dash with spaces around it. */
const ALONE = /^(?:\s*(?:$|[:;,.!?("“«–—])|\s+-+\s)/

/** The code that a text begins with, as it is written there, and what stands behind it. */
interface Begun {
  readonly code: string
  readonly written: string
  readonly behind: string
  /** Whether it is meant as a code. With its underscore it can be nothing else, whatever comes behind it. */
  readonly isAlone: boolean
}

function codeIn(text: string, codes: readonly string[]): Begun | undefined {
  const all = codes.flatMap((code): Begun[] => {
    const words = code.replace(/s$/, '').split('_').join('[\\s_-]+')
    const found = new RegExp(`^(?:too\\s+)?(${words}s?)(?![\\p{L}\\p{N}_])(.*)$`, 'isu').exec(text)
    if (!found) return []
    const [, written, behind] = found
    return [{ code, written, behind, isAlone: written.includes('_') || ALONE.test(behind) }]
  })
  // "silent part" begins with "silent" as well.
  const [longest] = all.sort((a, b) => b.written.length - a.written.length)
  return all.find(({ isAlone }) => isAlone) ?? longest
}

/** What stands behind a second code: "dark, and dry too". */
const AS_WELL = /\s+(?:too|also|as\s+well)$/i
/** What stands in front of one. */
const AND = /^(?:(?:and|but|or|also|plus)\s+)+/i

/**
 * The codes among the things that stand behind a first one in the same text,
 * each of which is all there is of its thing. A name of the piece is none,
 * though it can be called like one.
 */
const codesAmong = (things: readonly (readonly Item[])[], codes: readonly string[]): string[] =>
  things
    .filter((its) => !isNames(its))
    .flatMap((its) => {
      const text = its.map(({ gap, text }, n) => (n === 0 ? '' : gap) + text).join('')
      const found = codeIn(text.replace(AND, '').replace(AS_WELL, ''), codes)
      return found?.isAlone ? [found.code] : []
    })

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

// --- Words as labels --------------------------------------------------------------------------------

/** What a person said was wrong, what was fine, and all of it in their words. */
export interface Words {
  readonly said?: string
  readonly wrong: readonly string[]
  readonly fine: readonly string[]
}

/** What words come to: a label or more for each, or what is wrong with them. */
export interface ReadWords {
  readonly labels: readonly Label[]
  readonly wrong: readonly string[]
  /** The texts that say more behind their code, which is not counted. */
  readonly more: readonly string[]
  /** The texts that begin with the name of a part or a section that is also a code. */
  readonly named: readonly string[]
}

/** What one text comes to. */
interface ReadText extends Partial<Pick<ReadWords, 'wrong'>> {
  readonly labels?: readonly Label[]
  readonly saysMore?: boolean
  readonly isNamed?: boolean
}

/** Whether a text is a number and nothing else: `2`, `#2`, `2.`. */
export const isNumber = (text: string): boolean => /^#?\d+\.?$/.test(text)

/** Reads a person's words against what a report says. */
export function labelsOf({ said, wrong, fine }: Words, subject: Subject): ReadWords {
  const read = [
    ...wrong.map((text) => ({ text, ...readOne(text, { heard: true, said }, subject) })),
    ...fine.map((text) => ({ text, ...readOne(text, { heard: false }, subject) })),
  ]
  const numbers = [...wrong, ...fine].some(isNumber)
    ? [
        '"wrong" and "fine" take codes of the report and words, and no numbers. The places of a reel go to "yes" and "no".',
      ]
    : []
  const those = (is: (its: ReadText) => boolean | undefined): string[] =>
    read.flatMap((its) => (is(its) ? [its.text] : []))
  return {
    labels: read.flatMap(({ labels = [] }) => labels),
    wrong: [...numbers, ...read.flatMap(({ wrong: its = [] }) => its)],
    more: those(({ saysMore }) => saysMore),
    named: those(({ isNamed }) => isNamed),
  }
}

/**
 * The labels of one text, or a sentence on what is wrong with it, without the
 * words of whoever said it. `said` is all they said in that call, and is there
 * for what was wrong alone.
 */
function readOne(
  text: string,
  { heard, said }: { readonly heard: boolean; readonly said?: string },
  subject: Subject,
): ReadText {
  const { claims, parts, sections, isGame = false } = subject
  // Of anything but a game those that are of one alone are words like any other: "missing: the second verse".
  const known = CODES.filter((code) => isGame || canSay('piece', code))
  const codes = [...new Set([...known, ...claims.map(({ code }) => code)])]
  const list = heard ? '"wrong"' : '"fine"'
  const plain: Label = { words: text, heard, told: false }
  const found = codeIn(text, codes)
  if (!found) {
    const slip = mistyped(text, codes, [...parts, ...sections])
    return slip
      ? {
          wrong: [
            `${quoted(slip.written)} in ${list} is no code of a report. Was ${quoted(slip.code)} meant? If not, say it in other words.`,
          ],
        }
      : { labels: [plain] }
  }
  const { code, written, behind, isAlone } = found
  const items = itemsIn(behind, sections, parts)
  // With an underscore in it, it can be nothing but the code, whatever is called so.
  const canBeName = isAlone && items.length > 0 && !written.includes('_')
  if (canBeName && isNamed(text, written, subject)) return { labels: [plain], isNamed: true }
  const things = thingsIn(items)
  // What stands right behind a code that nothing looks for is what they say of it: "rooms: too dry".
  const besides = things.slice(isUnseen({ code }) ? 1 : 0)
  const others = isAlone || things[0].length === 0 ? codesAmong(besides, codes) : []
  const all = [...new Set([code, ...others])]
  if (all.length > 1) {
    return {
      wrong: [
        `An entry of ${list} has several codes in it: ${listed(all)}. Send each of them as an entry of its own.`,
      ],
    }
  }
  if (!isAlone) return { labels: [plain] }
  // Nothing looks for what these are, so their own words are all there is of it.
  if (isUnseen({ code })) {
    const words = items.length === 0 && said !== undefined ? `${code}: ${said}` : text
    return { labels: unseenLabels({ words, code, heard, told: false }, items, subject) }
  }
  return codeLabels({ words: text, code, heard, told: false }, items, subject, list)
}

/** Whether a text begins with a name of the piece, and not only with a code that has the same letters. */
function isNamed(text: string, written: string, { parts, sections }: Subject): boolean {
  const [{ text: first, name }] = itemsIn(text, sections, parts)
  return name !== undefined && plainName(first).length >= plainName(written).length
}

/** The names in a list, each once, as parts and as sections. */
function sorted(names: readonly string[], { parts }: Subject): readonly [string[], string[]] {
  const each = [...new Set(names)]
  return [each.filter((name) => parts.includes(name)), each.filter((name) => !parts.includes(name))]
}

/** Pairs of a part and a section that words are on, where neither, one or both of them are named. */
const eachOf = (
  parts: readonly string[],
  sections: readonly string[],
): readonly { readonly part?: string; readonly section?: string }[] => {
  const [whom, where] = [parts, sections].map((all) => (all.length > 0 ? all : [undefined]))
  return whom.flatMap((part) => where.map((section) => ({ part, section })))
}

/**
 * The labels of words on what nothing looks for: one for each part that is
 * named first, or for each section where they name no part.
 */
function unseenLabels(label: Label, items: readonly Item[], subject: Subject): Label[] {
  const rows = rowsIn(items).map((row) => sorted(row, subject))
  const [parts = []] = rows.map(([its]) => its).filter((its) => its.length > 0)
  const sections = [...new Set(rows.flatMap(([, its]) => its))]
  return eachOf(parts, sections).map(({ part, section }) => labelOn(label, part, section))
}

/** A label with the part that it is of, or the section where it is of that alone. */
const labelOn = (
  { words, code, heard, told }: Label,
  part: string | undefined,
  section: string | undefined,
): Label => ({
  ...{ words, code },
  ...(part !== undefined || section !== undefined ? { about: part ?? section } : {}),
  ...(section !== undefined && { section }),
  ...{ heard, told },
})

/** What the words behind a code of a report say of it. */
interface Behind {
  /** The parts and the sections that it is said of. */
  readonly names: readonly string[]
  /** Those that are named only in what can be something else, and are not left out by that. */
  readonly others: readonly string[]
  /** Whether there is more behind that than names, which can be something else as well. */
  readonly saysMore: boolean
}

/**
 * Whom a code is said of. That is who is named right behind it: one that the
 * report says it of, which is what `isMeant` tells, wherever that stands there,
 * and else whoever is named first. What can be something else names more of them
 * only where it is names and nothing else: in "dry, and the claps come late" the
 * claps are not dry.
 */
function namedIn(
  items: readonly Item[],
  isMeant: (name: string) => boolean,
  isSection: (name: string) => boolean,
): Behind {
  const [near, ...far] = apartIn(items, isSection)
  const rows = rowsIn(near)
  const meant = rows.filter((names) => names.some(isMeant))
  // Behind a "not" a list can go on with who is not meant: "the claps, not the keys, the bass or the pad".
  const out = far.findIndex(leavesOut)
  const lists = (out < 0 ? far : far.slice(0, out)).filter(isNames)
  // "hidden_part, the bass is gone" is of the bass where the report says it of that one, and so is "in
  // the verse, the bass is gone", which names no other place. Nothing tells that from "dry, the claps
  // come late", so there it is said as well that not all of it is counted.
  const [next = []] = isNames(near) && rows.flat().every(isSection) ? far : []
  const all = rowsIn(next).flat()
  const isOne = all.some(isMeant) && (rows.length === 0 || !all.some(isSection))
  const known = isOne ? all.filter((name) => isMeant(name) || isSection(name)) : []
  const names = [
    ...(meant.length > 0 ? meant : rows.slice(0, 1)).flat(),
    ...rows.flat().filter(isSection),
    ...lists.flatMap((its) => rowsIn(its).flat()),
    ...known,
  ]
  // Whoever is named behind a "not" is left out where there are only names in front of it. Behind more it
  // can be the other way round: "the claps are there, but not the bass".
  const more = isNames(near) ? far.findIndex((its) => !isNames(its) && !leavesOut(its)) : 0
  const others = new Set((more < 0 ? [] : far.slice(more)).flat().flatMap(({ name }) => name ?? []))
  return {
    names,
    others: [...others].filter((name) => !names.includes(name)),
    saysMore: !far.every(isNames),
  }
}

/** The labels of a code of a report with what stands behind it. */
function codeLabels(
  label: Label & { readonly code: string },
  items: readonly Item[],
  subject: Subject,
  list: string,
): ReadText {
  const { code } = label
  const said = subject.claims.filter((claim) => claim.told && claim.code === code)
  const of = [...new Set(said.flatMap((claim) => claim.of))]
  const isMeant = (name: string): boolean =>
    said.some(({ of, beside = [], along = [] }) => [...of, ...beside, ...along].includes(name))
  const isSection = (name: string): boolean =>
    subject.sections.includes(name) && !subject.parts.includes(name)
  const { names, others, saysMore } = namedIn(items, isMeant, isSection)
  const [parts, sections] = sorted(names, subject)
  if (parts.length > 1 && sections.length > 1) {
    return {
      wrong: [
        `${code} in ${list} names several parts and several sections, and which part goes with which is not said. Send an entry for each, as in "${code}: ${parts[0]} in ${sections[0]}".`,
      ],
    }
  }
  const labelsOn = (parts: readonly string[], sections: readonly string[]): Label[] =>
    eachOf(parts, sections).flatMap(({ part, section }): Label[] => {
      const whom = [...new Set(said.flatMap((claim) => meantOf(claim, part, section)))]
      if (whom.length === 0) return [labelOn(label, part, section)]
      return whom.map((about) => {
        // What is said of a section is in it, whether or not they name that.
        const isWhere = about !== undefined && isSection(about)
        return labelOn(
          { ...label, told: true },
          isWhere ? undefined : about,
          isWhere ? about : section,
        )
      })
    })
  const labels = labelsOn(parts, sections)
  // The claps are not meant in "the claps are fine but the bass is gone", nor is the verse in "fine in
  // the verse, gone in the chorus". So the report has missed nothing yet where the one that it says it
  // of, or the place, is named behind that.
  const [open] = labels.some(({ told }) => told)
    ? []
    : others
        .flatMap((name) => (isSection(name) ? labelsOn(parts, [name]) : labelsOn([name], [])))
        .filter(({ told }) => told)
  if (open || (names.length === 0 && of.length > 0 && items.length > 0)) {
    const isElsewhere = items.some(({ name }) => name !== undefined)
    const one = [open?.about ?? of[0], open?.section].flatMap((name) => name ?? [])
    return {
      wrong: [
        `The report says ${open ? onWhat(open) : `${code} of ${listed(of.map(quoted))}`}, and what stands behind it in ${list} ${
          isElsewhere ? 'does not say whether that is meant' : 'names no part or section'
        }. Name the one they mean, "${code}: ${[...new Set(one)].join(' in ')}", or send ${quoted(code)} alone for all that the report says of it.${
          isElsewhere ? ' What else was wrong goes in an entry of its own.' : ''
        }`,
      ],
    }
  }
  // Two that are named can both lead to a third, which the report says it of.
  const each = new Map(labels.map((its) => [JSON.stringify([its.about, its.section]), its]))
  return { labels: [...each.values()], saysMore }
}

/**
 * What is said to be there and not to be there in one breath, as sentences.
 * `asks` is what the places of a reel ask, each of which is answered by itself.
 */
export function saidBothWays(
  labels: readonly Label[],
  { report }: Pick<Word, 'report'>,
  asks: readonly { readonly code?: string }[] = [],
): string[] {
  const words = labels.map((label) => wordOf(label, { turn: 0, report }))
  const [heard, not] = [true, false].map((is) => words.filter(({ label }) => label.heard === is))
  const isPlace = ({ label: { number } }: Word): boolean => number !== undefined
  // Where the report is gone, nobody knows which place words on somebody are on. While one of those
  // that ask for the code has not this answer, it can be that one.
  const canBeOnOther = (text: Word, { label: { code, heard: is } }: Word): boolean =>
    !report &&
    text.behind !== '' &&
    asks.filter((its) => its.code === code).length >
      words.filter((its) => isPlace(its) && its.label.code === code && its.label.heard === is)
        .length
  const areApart = (a: Word, b: Word): boolean =>
    isPlace(a) ? isPlace(b) || canBeOnOther(b, a) : isPlace(b) && canBeOnOther(a, b)
  return heard
    .filter((word) =>
      isTakenBack(
        word,
        not.filter((its) => !areApart(word, its)),
      ),
    )
    .map(({ label }) =>
      label.code === undefined
        ? 'The same words are in "wrong" and in "fine". Send them in one of the two.'
        : `${onWhat(label)} is in it as heard and as not heard. Send one of the two.`,
    )
}

/** What a label with a code is on, in short: `hidden_part of "bass" in "verse" (place 1)`. */
export const onWhat = ({ code = '', about, section, number }: Partial<Label>): string =>
  [
    code,
    ...(about === undefined ? [] : [`of ${quoted(about)}`]),
    ...(section === undefined || section === about ? [] : [`in ${quoted(section)}`]),
    ...(number === undefined ? [] : [`(place ${number})`]),
  ].join(' ')
