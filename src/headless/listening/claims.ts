// What a report says of a piece, one thing at a time: by which code, of whom,
// and where. A person's words are held against these, and so is an answer to a
// place of a reel.

import {
  type Moment,
  type NoteReport,
  type PieceReport,
  type Problem,
  type Remark,
  type Report,
} from '../report'
import { type GameReport } from '../report/game'
import { BANDS, bandsTold } from '../report/profile'
import { quoted } from '../say'
import { namesIn } from './reading'
import { type Label } from './verdicts'

/** What a report says of the balance of a sound, which is of some bands of it. */
const OF_BANDS: Remark['code'] = 'lopsided'

/** Something that a report says, or came near to saying. */
export interface Claim {
  readonly code: string
  /** The parts it is of, or the sections where it is of those. None where it is of all of the piece. */
  readonly of: readonly string[]
  /** There where it is of others as well, which the report has no room to name. `but` are none of those: it names them as something else. */
  readonly more?: { readonly but: readonly string[] }
  /** Parts that are as much in it, and name it as well: of two in each other's way it is of one. */
  readonly beside?: readonly string[]
  /** Parts that it is true of beside the one it is of, which the report names in its words alone. */
  readonly along?: readonly string[]
  /** The sections it is heard in, where the report has them. */
  readonly within: readonly string[]
  /** The notes it is of. Each is one part's, and in one section. */
  readonly notes?: readonly Pick<NoteReport, 'part' | 'section'>[]
  /** The bands it is of, where it is of the balance. */
  readonly bands?: readonly string[]
  readonly at: readonly Moment[]
  /** Whether the report says it. It does not where it only came near to it. */
  readonly told: boolean
}

/** What words are held against: what a report says of a piece, and the names that are in the piece. */
export interface Subject {
  readonly claims: readonly Claim[]
  readonly parts: readonly string[]
  readonly sections: readonly string[]
  /** Set for a rehearsal: the codes that are of a game alone are read in words on nothing else. */
  readonly isGame?: boolean
}

export function subjectOf(report: Report): Subject {
  const { problems, remarks, close = [], piece, game } = report
  return {
    claims: [
      ...problems.map((its) => problemClaim(its, piece, true)),
      ...close.map((its) => problemClaim(its, piece, false)),
      ...remarks.map((its) => remarkClaim(its, report)),
    ],
    parts: game
      ? playedIn(game, [...problems, ...remarks])
      : (piece?.parts ?? []).map(({ name }) => name),
    sections: [...new Set((piece?.sections ?? []).map(({ name }) => name))],
    ...(game && { isGame: true }),
  }
}

/** What goes by a name in a game: what its report says something of, and all that can have been asked for. */
const playedIn = (
  { sounds, music }: GameReport,
  says: readonly Pick<Remark, 'parts'>[],
): readonly string[] => [
  ...new Set([
    ...says.flatMap(({ parts = [] }) => parts),
    ...sounds.map(({ name }) => name),
    ...music.flatMap(({ to }) => to ?? []),
  ]),
]

/** The sections that some times of a claim are in, one for each that is in any. */
export const sectionsAt = (at: readonly Moment[]): string[] =>
  at.flatMap(({ section }) => section ?? [])

/** Names in a row, each in quotes, and how many more there are: `"hats", "claps" and 2 more`. */
const NAMES = '((?:"[^"]+"(?:, | and )?)+)(\\d+ more)?'
/** The names that a remark begins with: `"hats", "claps" and 2 more play`. */
const NAMES_FIRST = new RegExp(`^${NAMES}`)
/** Those that go along with the one a problem begins with: `"strings", with "flute" along, is covered`. */
const NAMES_ALONG = new RegExp(`^"[^"]+", with ${NAMES} along,`)

/** Some names in the words of a report, as they are written in the piece. Those words have one space in a name where it has more of them. */
function namesOf(told: string, { parts = [], sections = [] }: Partial<PieceReport> = {}): string[] {
  return [...told.matchAll(/"([^"]+)"/g)].map(
    ([, name]) =>
      [...parts, ...sections].find((each) => quoted(each.name) === quoted(name))?.name ?? name,
  )
}

/**
 * Its first part is the one it is of. Another one is in the way of that, and
 * names it as well. One that covers a hidden part does not: it is heard. What
 * goes along with a hidden part is as hard to hear as that is.
 */
function problemClaim(
  { code, said, at = [], parts = [], sections = [] }: Omit<Problem, 'try' | 'how'>,
  piece: PieceReport | undefined,
  told: boolean,
): Claim {
  const [, along = '', more] = NAMES_ALONG.exec(said) ?? []
  const [first, ...others] = parts
  return {
    ...{ code, at, told },
    of: first === undefined ? sections : [first],
    beside: code === 'hidden_part' ? [] : others,
    along: namesOf(along, piece),
    ...(more !== undefined && { more: { but: others } }),
    within: [...sections, ...sectionsAt(at)],
  }
}

/** A remark has nobody in a field of its own. Its words begin with their names, or it is of notes that the report lists. */
function remarkClaim({ code, said, at = [], sections = [] }: Remark, report: Report): Claim {
  const { piece } = report
  const lists = { wrong_notes: piece?.outside, rubbing_notes: piece?.rubbing }
  const notes = Object.hasOwn(lists, code) ? lists[code as keyof typeof lists] : undefined
  if (notes) {
    const of = [...new Set(notes.map(({ part }) => part))]
    return { code, of, within: notes.map(({ section }) => section), notes, at, told: true }
  }
  const [, first = '', more] = NAMES_FIRST.exec(said) ?? []
  const of = namesOf(first, piece)
  const isPart = (name: string): boolean => piece?.parts.some((each) => each.name === name) === true
  return {
    ...{ code, of, at, told: true },
    ...(more !== undefined && { more: { but: [] } }),
    within: [...of.filter((name) => !isPart(name)), ...sections, ...sectionsAt(at)],
    ...(code === OF_BANDS && { bands: bandsTold(report) }),
  }
}

/** Whether what is said of the balance names a band of it. A part that is called like one is not meant. */
export const isOfBand = ({ code, about = '' }: Pick<Label, 'code' | 'about'>): boolean =>
  code === OF_BANDS && BANDS.includes(about)

/** Whether a name is that of a band, and of none of those that a report tells of. */
export const isOtherBand = ({ bands }: Pick<Claim, 'bands'>, name = ''): boolean =>
  bands !== undefined && BANDS.includes(name) && !bands.includes(name)

/** Whether a report says it of a section, or of somebody there. Where it names no section it can be in any. */
const isThere = ({ within, notes }: Claim, section: string, part?: string): boolean =>
  notes && part !== undefined
    ? notes.some((note) => note.section === section && note.part === part)
    : within.length === 0 || within.includes(section)

/**
 * Who of those a report says something of is meant by words that name a part,
 * a section, both or neither. Nobody where they are on something else.
 */
export function meantOf(
  claim: Claim,
  part: string | undefined,
  section: string | undefined,
): readonly (string | undefined)[] {
  const { of, more, beside = [], along = [] } = claim
  if (section !== undefined && !isThere(claim, section, part)) return []
  if (isOtherBand(claim, part)) return []
  // What is said of all of a piece is said of whatever they name in it.
  if (of.length === 0) return [part]
  // What is said of a section is said of it whoever they name there.
  if (section !== undefined && of.includes(section)) return [section]
  if (part === undefined) {
    // Where they name a section alone, it is whoever the report says it of there.
    return section === undefined ? of : of.filter((name) => isThere(claim, section, name))
  }
  if (of.includes(part) || along.includes(part)) return [part]
  if (beside.includes(part)) return of
  return more && !more.but.includes(part) ? [part] : []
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
