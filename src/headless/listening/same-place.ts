// Whom something is of that a report says, and whether it is the same as what they
// were asked about: of the same part, section or band, and in the same bar or with
// the same notes, however the piece was changed in between.

import { readPitch } from '../music'
import { type Moment, type NoteReport, type Problem, PROBLEMS, type Remark } from '../report'
import { type ToneCode } from '../report/harmony-groups'
import { KEPT } from '../report/moments'
import { strongestIn } from '../report/profile'
import { sectionsAt } from './claims'
import { barInSection, type Claim, type Laid, playing } from './questions'
import { isOfNotes, notesOf } from './standing'
import { type ReportSaid } from './verdicts'

/** Somebody that a claim is of: a part, a section or a band, and nobody where it is of all that plays. */
export type Who = string | undefined

/** One of those that a claim is of at one of its times, and all of them. */
export interface Asked {
  readonly claim: Claim
  readonly at: Moment | undefined
  readonly who: Who
  readonly whom: readonly Who[]
}

/**
 * What else is asked about that is of tones: of the notes that are heard at a place, wherever
 * those come in that section, or of how a part sounds in there, whatever it plays.
 */
export const HEARD_IN: Readonly<Partial<Record<Claim['code'], 'its notes' | 'the part'>>> = {
  clash: 'its notes',
  clash_in_part: 'its notes',
  overtone_clash: 'its notes',
  tone_outside: 'its notes',
  close_tones: 'its notes',
  chord_rings_on: 'the part',
  out_of_tune: 'the part',
  unwritten_notes: 'the part',
  gone_in_mono: 'the part',
  low_thirds: 'the part',
  drum_off_key: 'the part',
  muddy_pedal: 'the part',
} satisfies Record<
  ToneCode | 'close_tones' | 'low_thirds' | 'drum_off_key' | 'muddy_pedal',
  'its notes' | 'the part'
>
/** What is said of a section, and named by its times alone. */
export const OF_SECTION: Claim['code'] = 'same_again'
/** What is said of some bands of a sound, and asked about at each of its times for one of them alone. */
export const OF_BANDS: Claim['code'] = 'lopsided'

export const isProblem = ({ code }: Claim): boolean => Object.hasOwn(PROBLEMS, code)

// --- Whom something is of ---------------------------------------------------------------------------

/** Whom a problem is of. What covers a part, or is in its way, is named behind that. */
const ofWhom = ({ parts = [], sections = [] }: Pick<Problem, 'parts' | 'sections'>) =>
  parts.length > 0 ? parts.slice(0, 1) : sections

/** Whom a claim is of at one of its times. Where it is of several they are asked about all of those, so each needs a no. */
export function whomOf(
  claim: Claim,
  at: Moment | undefined,
  its: ReportSaid | undefined,
): readonly (string | undefined)[] {
  const whom = isProblem(claim)
    ? ofWhom(claim)
    : claim.code === OF_SECTION
      ? sectionsAt(at ? [at] : [])
      : claim.code === OF_BANDS
        ? at
          ? (at.parts ?? bandAsked(its))
          : its?.bands
        : at
          ? (at.parts ?? playing(claim, at, its))
          : claim.parts
  return whom && whom.length > 0 ? whom : [undefined]
}

/** The one band that a question at a time of a report is about. None where nobody knows its balance any more. */
export const bandAsked = (its: ReportSaid | undefined): readonly string[] => {
  const band = strongestIn(its?.whole?.balance ?? [])
  return band === undefined ? [] : [band]
}

/** Everybody that a report said something of by this code. */
export const whomSaid = (
  code: string | undefined,
  { problems, remarks, bands = [] }: ReportSaid,
): string[] => [
  ...problems.filter((its) => its.code === code).flatMap(ofWhom),
  ...remarks
    .filter((its) => its.code === code)
    .flatMap(({ parts = [], at = [] }) =>
      code === OF_SECTION ? sectionsAt(at) : code === OF_BANDS ? bands : parts,
    ),
]

// --- Whether two places are one ------------------------------------------------------------------

const endOf = ({ seconds, lasts = 0 }: Moment): number => seconds + lasts

/** A moment of a piece, and where the sections of that are played. */
export type Placed = readonly [at: Moment, laid: Laid | undefined]

/**
 * Whether a place they were asked about is this one: in the same section, wherever that is
 * played by now, or at the same seconds where a sound has none. What is heard in its notes is
 * in the same ones as well. Where nobody knows that, or where they are told in another octave or
 * as the one alone that gives way, it is in the same bar. In other ones it is something else,
 * which is undefined.
 */
export function isOnePlace({ code }: Claim, then: Placed, now: Placed): boolean | undefined {
  const [[was], [is]] = [then, now]
  const goesByNotes = HEARD_IN[code] === 'its notes'
  const areSame = goesByNotes ? areSameNotes(was, is) : undefined
  const isByBar = isOfNotes(code) || (goesByNotes && !areSame)
  const isThere =
    was.section === undefined && is.section === undefined
      ? was.seconds === is.seconds || (was.seconds < endOf(is) && is.seconds < endOf(was))
      : was.section === is.section && (!isByBar || isOneBar(then, now))
  if (areSame !== false) return isThere
  return isThere && wereTold(was, is) ? true : undefined
}

/**
 * Whether the same notes are wrong at two places, however they are written. Undefined where
 * nobody knows: a report from before names none, and one note by itself is another matter over
 * another chord.
 */
function areSameNotes(was: Moment, is: Moment): boolean | undefined {
  if (!was.notes || !is.notes) return undefined
  const [then, now] = [was.notes, is.notes].map((names) => String(names.map(readPitch).sort()))
  if (then !== now) return false
  return is.notes.length > 1 || (is.over !== undefined && is.over === was.over) || undefined
}

/**
 * Whether each note that is told of a place by now was told of it then, in whichever octave: the
 * one that gives way, beside the same one or by itself. An instrument sounds more than one octave
 * with its keys, and a report has the worst alone of what is wrong with a note at one time. That
 * goes by how loud each is, which nobody knows of a piece that is not made yet.
 */
function wereTold(was: Moment, is: Moment): boolean {
  const [then, now] = [was, is].map(({ notes = [] }) =>
    notes.map((name) => Number(readPitch(name)) % 12),
  )
  return now.every((note, index) => note === then[index])
}

/** Whether two places of one section are in the same bar of it. Where nobody knows any more where that began, it goes by the bar of the piece. */
export function isOneBar([was, laid = {}]: Placed, [is, now = {}]: Placed): boolean {
  const bar = barInSection(was, laid)
  return bar === undefined ? was.bar === is.bar : bar === barInSection(is, now)
}

// --- What a report said of the same --------------------------------------------------------------

/** Whether a report had this very note, over the same chord. */
export const wasThere = (
  { code }: Claim,
  note: NoteReport,
  then: ReportSaid | undefined,
): boolean =>
  (notesOf(code, then ?? {}) ?? []).some(
    (its) =>
      its.part === note.part &&
      its.section === note.section &&
      its.bar === note.bar &&
      its.beat === note.beat &&
      its.note === note.note &&
      its.over === note.over,
  )

/** What a report says of some parts, at some places. */
type OfParts = Pick<Problem, 'parts' | 'sections' | 'at'> & { readonly code: string }

/** Whether it is the same problem: of a part that is covered whatever covers it, and of two in each other's way of both of them. */
export const isSame =
  ({ claim, who }: Asked) =>
  (its: OfParts): boolean =>
    its.code === claim.code &&
    (who === undefined || ofWhom(its).includes(who)) &&
    (its.code === 'hidden_part' || areOfSameParts(claim, its))

/**
 * Whether two problems are of the same parts. Of tones the first of them gives way, and which others
 * are named beside it goes by how loud each is. So where both have the notes of each place those say
 * what is heard there. Where one of them has none, all the parts that the one names are among those
 * of the other, and there are two at least.
 */
function areOfSameParts(claim: Claim, its: OfParts): boolean {
  const [few, many] = [claim, its]
    .map(({ parts = [] }) => parts)
    .sort((a, b) => a.length - b.length)
  const areAmong = few.length > 1 && few.every((part) => many.includes(part))
  const haveNotes = [claim, its].every(
    ({ at = [] }) => at.length > 0 && at.every(({ notes }) => notes),
  )
  const isOfTones = HEARD_IN[claim.code] !== undefined
  return String(few) === String(many) || (isOfTones && (haveNotes || areAmong))
}

/** All that a report said of the same. Of one part it can have several remarks by one code. */
export const saidOf = (
  asked: Asked,
  { problems, remarks }: ReportSaid,
): readonly (ReportSaid['problems'][number] | Remark)[] => [
  ...problems.filter(isSame(asked)),
  ...remarks.filter(
    ({ code, parts }) =>
      code === asked.claim.code &&
      (asked.who === undefined || (parts?.includes(asked.who) ?? true)),
  ),
]

/**
 * In which sections a report said some things. Undefined where nobody knows: it
 * keeps three times of a thing and does not name the sections of each.
 */
export function sectionsOf(
  said: readonly Pick<Remark, 'at' | 'sections'>[],
): readonly string[] | undefined {
  const all = said.map(({ at = [], sections }) =>
    sections || at.length === 0 || at.length === KEPT ? sections : sectionsAt(at),
  )
  return all.length === 0 || all.includes(undefined) ? undefined : all.flatMap((each) => each ?? [])
}
