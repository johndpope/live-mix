// How what a person said of a piece becomes labels: which of their words are
// the code of something a report says, which part and which section they are on,
// and whether the report said the same.
//
// A code is read only where it stands alone. "dry" is one, and so is
// "dry: the vocals", while "dry vocals" and "one bar too long" only begin with
// the same words. Those are complaints, and are kept as they were said.

import { editDistance, listed, plainName } from '../names'
import { canSay, PROBLEMS, REMARKS, UNSEEN } from '../report'
import { BANDS } from '../report/profile'
import { quoted } from '../say'
import { meantOf, type Subject } from './claims'
import {
  apartIn,
  eachIn,
  entryIn,
  isNames,
  isPlaceOf,
  type Item,
  itemsIn,
  leavesOut,
  namesOf,
  outOf,
  placesOf,
  rowsIn,
  splitAt,
  thingsIn,
} from './reading'
import { compared, isTakenBack, isUnseen, type Word, wordOf } from './standing'
import { type Label } from './verdicts'

export { type Claim, type Subject, subjectOf } from './claims'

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
const TOO = /\s+(?:too|also)$/i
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
      const found = codeIn(text.replace(AND, '').replace(TOO, ''), codes)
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
  /** Those whom an entry of "fine" leaves out: the bass, in "all fine but the bass". */
  readonly out: readonly string[]
}

/** What one text comes to. */
interface ReadText extends Partial<Pick<ReadWords, 'wrong'>> {
  readonly labels?: readonly Label[]
  readonly saysMore?: boolean
  readonly isNamed?: boolean
}

/** Whether a text is a number and nothing else: `2`, `#2`, `2.`. */
export const isNumber = (text: string): boolean => /^#?\d+\.?$/.test(text)

/**
 * Reads a person's words against what a report says. `before` is all that they
 * said before of anything, each thing in the words that it was kept in.
 */
export function labelsOf(
  { said, wrong, fine }: Words,
  subject: Subject,
  before: readonly string[] = [],
): ReadWords {
  const kept = new Set(before.map(compared))
  const isKept = (text: string): boolean => kept.has(compared(text))
  const read = [
    ...wrong.map((text) => ({ text, ...readOne(text, { heard: true, said }, subject) })),
    ...fine.map((text) => ({
      ...{ text, ...readOne(text, { heard: false, isKept: isKept(text) }, subject) },
    })),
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
    out: fine.flatMap((text) => outOf(entryIn(text, subject.sections, subject.parts)).flat()),
  }
}

/** What a text is held against. */
interface HeldAgainst extends Subject {
  /** It begins with what the report says of the balance, so what is named behind that can be a band. */
  readonly isOnBands?: true
}

/**
 * The same with the bands of a balance for its parts, where a text begins with
 * what the report says of that. A part that is called like one is not meant there.
 */
function withBands(text: string, subject: Subject): HeldAgainst {
  const { claims, parts } = subject
  const isOnThem = claims.some(({ code, bands }) => bands && codeIn(text, [code]))
  const isBand = (name: string): boolean =>
    BANDS.some((band) => plainName(band) === plainName(name))
  return isOnThem
    ? {
        ...subject,
        ...{ parts: [...parts.filter((name) => !isBand(name)), ...BANDS], isOnBands: true },
      }
    : subject
}

/**
 * The same without the parts that a section shares its name with, where that is the
 * place of another part in a text: the hook, in "the bass in the hook".
 */
function withPlaces(text: string, subject: HeldAgainst): HeldAgainst {
  const { parts, sections } = subject
  const items = itemsIn(text, sections, parts)
  const isPlace = (name: string): boolean =>
    sections.some((its) => plainName(its) === plainName(name)) && isPlaceOf(items, name, parts)
  return { ...subject, parts: parts.filter((name) => !isPlace(name)) }
}

/**
 * What stands behind the code of the balance, as it is said of a band where one is
 * named in it. A part beside that is where they hear it, and the report tells of
 * none. So it is read as the word "part" and nobody's name: "the pad has too much
 * bass" is of the bass.
 */
function ofBands(items: readonly Item[], subject: Subject): readonly Item[] {
  const isSection = sectionIn(subject)
  const isBandNamed = rowsIn(items).some((names) => names.some((name) => BANDS.includes(name)))
  return isBandNamed
    ? items.map((item) =>
        item.name === undefined || BANDS.includes(item.name) || isSection(item.name)
          ? item
          : { text: 'part', gap: item.gap },
      )
    : items
}

/**
 * The labels of one text, or a sentence on what is wrong with it, without the
 * words of whoever said it. `said` is all they said in that call, and is there
 * for what was wrong alone. `isKept` says that something was kept in these very
 * words before, and is there for what is fine.
 */
function readOne(
  text: string,
  {
    heard,
    said,
    isKept = false,
  }: { readonly heard: boolean; readonly said?: string; readonly isKept?: boolean },
  its: Subject,
): ReadText {
  const subject = withPlaces(text, withBands(text, its))
  const { claims, parts, sections, isGame = false, isOnBands = false } = subject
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
  // "As well" is no more than "too".
  const named = entryIn(behind.replace(/(?<!\bnot\s+)\bas\s+well\b/gi, 'too'), sections, parts)
  const items = isOnBands ? ofBands(named, subject) : named
  // With an underscore in it, it can be nothing but the code, whatever is called so.
  const canBeName = isAlone && items.length > 0 && !written.includes('_')
  if (canBeName && isNamed(text, written, subject)) return { labels: [plain], isNamed: true }
  const things = thingsIn(items)
  // What stands right behind a code that nothing looks for is what they say of it: "rooms: too dry".
  const besides = things.slice(isUnseen({ code }) ? 1 : 0)
  const others = isAlone || things[0].length === 0 ? codesAmong(besides, codes) : []
  const all = [...new Set([code, ...others])]
  // All they said can be kept behind one code, and that is one thing whatever codes are in it.
  if (all.length > 1 && !isKept) {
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
    const label: Label = { words, code, heard, told: false }
    const each = eachPlaced(items, subject, heard).flatMap((its) =>
      unseenLabels(label, its, subject),
    )
    // Whoever is left out of a "fine" is not fine, so it is of nobody rather than of that one too.
    const out = heard ? [] : outOf(items, true)
    const sure = eachOnce(each).filter((its) => !out.some((names) => isIn(its, names, subject)))
    const labels = sure.length > 0 ? sure : [label]
    // It is of those who are named first, so what a later part says of somebody else gets lost.
    const [, ...far] = apartIn(items, sectionIn(subject))
    const [later] = sorted(far.flatMap(rowsIn).flat(), subject)
    const saysMore = !isKept && later.some((name) => labels.every(({ about }) => about !== name))
    return { labels, saysMore }
  }
  return codeLabels({ words: text, code, heard, told: false }, items, subject, list)
}

/** Whether a text begins with a name of the piece, and not only with a code that has the same letters. */
function isNamed(text: string, written: string, { parts, sections }: Subject): boolean {
  const [{ text: first, name }] = itemsIn(text, sections, parts)
  return name !== undefined && plainName(first).length >= plainName(written).length
}

/** Tells of a name whether it is that of a section. One that a part has as well is the part's. */
const sectionIn =
  ({ parts, sections }: Subject) =>
  (name: string): boolean =>
    sections.includes(name) && !parts.includes(name)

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
 * What is said of a code that nothing looks for, as one text for each part that
 * stands alone behind the first with a place of its own, and one for all else.
 * In "the claps come late in the verse, the bass in the chorus" nobody says that
 * the claps do in the chorus.
 */
function eachPlaced(items: readonly Item[], subject: Subject, heard: boolean): (readonly Item[])[] {
  const isSection = sectionIn(subject)
  // A "fine" takes back no more than it says for sure.
  const things = eachIn(items, isSection, !heard)
  // A list can have its place at the end: "the claps, the bass in the verse".
  const first = things.findIndex((its) => !isNames(its) || namesOf(its).some(isSection))
  // What stands behind something else can be more of that. In a complaint, words that name nobody end
  // nothing: "the claps come late, I think, the bass in the chorus too".
  const end = things.findIndex(
    (its, n) => n > first && !isNames(its) && (!heard || namesOf(its).length > 0),
  )
  const own = new Set(
    things
      .slice(first + 1, end < 0 ? undefined : end)
      .filter((its) => sorted(namesOf(its), subject).every((all) => all.length > 0)),
  )
  const rest = things.filter((its) => !own.has(its)).flat()
  return own.size > 0 && rowsIn(rest).length === 0 ? [...own] : [rest, ...own]
}

/**
 * The labels of words on what nothing looks for: one for each part that is
 * named first, or for each section where they name no part.
 */
function unseenLabels(label: Label, items: readonly Item[], subject: Subject): Label[] {
  const isSection = sectionIn(subject)
  // A "fine" is of the first parts and places in a row where another place comes behind those: in "they are
  // fine in the chorus and the bass in the verse now" the verse is where the bass is.
  const upTo = (row: readonly string[]): readonly string[] => {
    const runs = splitAt(row, (name, first = name) => isSection(name) !== isSection(first))
    const isMore = !label.heard && runs.slice(2).flat().some(isSection)
    return isMore ? runs.slice(0, 2).flat() : row
  }
  const rows = rowsIn(items).map((row) => sorted(upTo(row), subject))
  const [parts = []] = rows.map(([its]) => its).filter((its) => its.length > 0)
  const places = rows.map(([, its]) => its).filter((its) => its.length > 0)
  // A complaint is on all the places in it, or one could get lost. In "tighter in the verse than in the
  // chorus" only the verse is fine.
  const sections = [...new Set(places.slice(0, label.heard ? undefined : 1).flat())]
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

/**
 * Whether those who are named together are in a label as well: the bass is in one
 * that is of nobody, and the verse in one that is of the claps. The bass in the verse
 * is in neither of these: the claps, and the chorus.
 */
const isIn = (
  { about, section }: Pick<Label, 'about' | 'section'>,
  names: readonly string[],
  subject: Subject,
): boolean => {
  const own = [about === section ? undefined : about, section]
  return sorted(names, subject).every(
    (all, n) => all.length === 0 || all.includes(own[n] ?? all[0]),
  )
}

/** The labels of one entry, without those that are there twice. */
const eachOnce = (labels: readonly Label[]): Label[] => [
  ...new Map(labels.map((its) => [JSON.stringify([its.about, its.section]), its])).values(),
]

/** What the words behind a code of a report say of it. */
interface Behind {
  /** The parts and the sections that it is said of: who is named first, and where. */
  readonly names: readonly string[]
  /** Those that are named later, or only in what can be something else, and are not left out by that. */
  readonly later: readonly string[]
  /** Whether a section is named first, and a part only behind other words than names. */
  readonly isPlaceFirst: boolean
  /** Whether there is more behind that, which is not counted since it can be something else. */
  readonly saysMore: boolean
}

/**
 * Whom a code is said of. That is who is named first right behind it, with those
 * who stand in one list with that one, and in the same way where. Whoever is
 * named later can be what covers them, or what they are held against. What can be
 * something else names more of them only where it is names and nothing else: in
 * "dry, and the claps come late" the claps are not dry. `isMeant` tells of whom
 * the report says it.
 */
function namedIn(
  [near, ...far]: readonly (readonly Item[])[],
  isMeant: (name: string) => boolean,
  isSection: (name: string) => boolean,
): Behind {
  // "hidden_part, the bass is gone" is of the bass where the report says it of that one, and so is "in
  // the verse, the bass is gone", which names no other place. Nothing tells that from "dry, the claps
  // come late", so there it is said as well that not all of it is counted.
  const before = rowsIn(near)
  const canBe = isNames(near) && before.flat().every(isSection) && !isNames(far.at(0) ?? [])
  const [next = []] = canBe ? far.map(rowsIn) : []
  const isOne = next.flat().some(isMeant) && (before.length === 0 || !next.flat().some(isSection))
  const known = (names: readonly string[]): readonly string[] =>
    names.some(isMeant) ? names.filter((name) => isMeant(name) || isSection(name)) : names
  const rows = [...before, ...(isOne ? next.map(known) : [])]
  const kinds = [(name: string) => !isSection(name), isSection]
  const lists = kinds.map((is) =>
    rows.map((names) => names.filter(is)).filter((names) => names.length > 0),
  )
  // Names that stand alone behind that are more of whom and where it begins with: "the claps are gone in
  // the verse, the bass too". Nothing tells of which they are where two lists are named, as in "the claps
  // are lost under the keys, the bass too". Nor does "the claps are gone, the bass in the verse" say where
  // the claps are. What stands behind something else can be more of that.
  const takesBoth =
    (isNames(near) && !isOne) || rows.length === 0 || lists.every((all) => all.length > 0)
  const goesOn = (its: readonly Item[]): boolean => {
    const those = lists.filter((_, n) => namesOf(its).some(kinds[n]))
    return isNames(its) && (those.length > 1 ? takesBoth : those.every((all) => all.length < 2))
  }
  const rest = far.slice(isOne ? 1 : 0)
  const end = rest.findIndex((its) => !goesOn(its))
  const besides = (end < 0 ? rest : rest.slice(0, end)).flatMap(namesOf)
  const names = lists.flatMap(([first = []], n) => [...first, ...besides.filter(kinds[n])])
  // Whoever is named behind a "not" is left out where there are only names in front of it. Behind more it
  // can be the other way round: "the claps are there, but not the bass".
  const more = isNames(near) ? far.findIndex((its) => !isNames(its) && !leavesOut(its)) : 0
  const others = (more < 0 ? [] : far.slice(more)).flatMap(namesOf)
  const later = new Set([...lists.flatMap(([, ...behind]) => behind.flat()), ...others])
  const [first = besides] = rows
  return {
    names,
    later: [...later].filter((name) => !names.includes(name)),
    isPlaceFirst:
      first.length > 0 &&
      first.every(isSection) &&
      (besides.every(isSection) || !rows.flat().every(isSection)),
    saysMore: isOne || end >= 0,
  }
}

/** What becomes of the rest of an entry that is asked about, whichever list it is in. */
const ELSE = 'What else was said goes in an entry of its own.'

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
  // Of the balance they say it with the name of a band, whichever of them the report tells of.
  const isMeant = (name: string): boolean =>
    said.some(({ of, beside = [], along = [], bands }) =>
      [...of, ...beside, ...along, ...(bands ? BANDS : [])].includes(name),
    )
  const isSection = sectionIn(subject)
  const things = apartIn(items, isSection)
  const { names, later, isPlaceFirst, saysMore } = namedIn(things, isMeant, isSection)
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
  // By a section alone it is of whoever the report says it of there. A part behind that can be meant, as in
  // "in the verse, the claps are gone", or not, as in "in the verse it is lost under the claps".
  const isByPlace = parts.length === 0 && labels.some(({ told }) => told)
  const [others, places] = sorted(later, subject)
  const whom = isByPlace ? others.slice(0, 1) : parts
  const [open] = labelsOn(whom, sections).some(({ told }) => told)
    ? []
    : [
        ...others
          .filter((name) => !whom.includes(name))
          .flatMap((name) => labelsOn([name], []).map((its) => ({ ...its, about: name }))),
        ...(isPlaceFirst ? labelsOn([], sections) : []),
        ...places.flatMap((name) => labelsOn(isPlaceFirst ? [] : parts, [name])),
      ].filter(({ told }) => told)
  // Nothing tells who is meant where the report says it of somebody who is named, and not of who is named
  // first: "the claps are buried under the bass", "the claps are fine but the bass is gone".
  if (open) {
    const { about, section } = open
    // Who is named in one breath, which is what is said of the code, or one of the things behind that.
    const breaths = things.map(namesOf)
    const isOfFirst = (its: readonly string[]): boolean => its.some((name) => whom.includes(name))
    const itsPlaces = breaths.filter(isOfFirst).flatMap((its) => its.filter(isSection))
    const where = names.length > 0 ? sections : itsPlaces.slice(0, 1)
    // The other one is there too only where each breath with its name has the first in it, and no other
    // place. In "the claps are fine in the verse but the bass is gone" nobody says where the bass is.
    const isThere = breaths
      .filter((its) => its.some((name) => name === about))
      .every(
        (its) => isOfFirst(its) && its.every((name) => !isSection(name) || where.includes(name)),
      )
    // Where they are named in a breath of their own, it is where that says.
    const itsOwn = placesOf(items, about, whom, isSection)
    const there = section !== undefined ? [section] : isThere ? where : itsOwn
    const [first, other] = [
      [whom, where],
      [about === undefined || about === section ? [] : [about], there],
    ].map((its) => its.flatMap((names) => (names.length > 0 ? listed(names) : [])).join(' in '))
    return {
      wrong: [
        `The report says ${onWhat({ code, about, section })}, and not of what is named first in ${list}. Send the one they mean, "${code}: ${first}" or "${code}: ${other}". ${ELSE}`,
      ],
    }
  }
  // Whoever is left out of a "fine" is not fine, and the code would be on that one too.
  const out = (label.heard ? [] : outOf(items, true)).filter((names) =>
    eachOf(parts, sections).some((its) =>
      isIn(labelOn(label, its.part, its.section), names, subject),
    ),
  )
  if (out.length > 0) {
    return {
      wrong: [
        `${code} in ${list} would take in ${listed([...new Set(out.flat())].map(quoted))}, of which it says the contrary. Send an entry for each part or section that is fine, by its name.`,
      ],
    }
  }
  if (names.length === 0 && of.length > 0 && items.length > 0) {
    const [does, more] = items.some(({ name }) => name !== undefined)
      ? ['does not say whether that is meant', ` ${ELSE}`]
      : ['names no part or section', '']
    return {
      wrong: [
        `The report says ${code} of ${listed(of.map(quoted))}, and what stands behind it in ${list} ${does}. Name the one they mean, "${code}: ${of[0]}", or send ${quoted(code)} alone for all that the report says of it.${more}`,
      ],
    }
  }
  // Two that are named can both lead to a third, which the report says it of.
  return { labels: eachOnce(labels), saysMore }
}

/**
 * What is said to be there and not to be there in one breath, as sentences.
 * `said` is what they said before of every version of that title: what is fine in
 * the very words of a complaint among those is on that one, and beside another one
 * both are so. `asks` is what the places of a reel ask, each of which is answered by
 * itself.
 */
export function saidBothWays(
  labels: readonly Label[],
  { report }: Pick<Word, 'report'>,
  said: readonly Word[],
  asks: readonly { readonly code?: string }[] = [],
): string[] {
  const words = labels.map((label) => wordOf(label, { turn: Infinity, report }))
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
        [],
        undefined,
        said,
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
