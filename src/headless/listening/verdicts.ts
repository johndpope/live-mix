// What a person said of what they heard, kept beside what the report said of it.
//
// What was said in a verdict is never changed. What somebody says later is
// another one, and the later word counts. Each has its own copy of what the
// report said, so that it can be counted when the work was thrown away, and
// held against another limit later on.

import { isJsonObject, type JsonObject } from '../../core/json'
import { type Role } from '../piece'
import {
  type Close,
  type Moment,
  type NoteReport,
  type Problem,
  type Remark,
  type Report,
  type SectionReport,
  type Unseen,
  type WholeReport,
} from '../report'
import { bandsTold } from '../report/profile'
import { type ToolHost } from '../tools/host'
import { digestOf, digestOfDocument, recordOf, type Records, type Unread } from '../tools/records'
import { type AsRead, asRead } from '../tools/unread'
import { type KeptWork, wholeOf, type WorkKind } from '../tools/works'
import { type ReelTruth } from './kept'
import { type HeardKind, kindSaid, type SpokenOf } from './spoken-of'
export { isUnseen } from './standing'

// --- A verdict -------------------------------------------------------------------------------

/** The form of a verdict. One of another form is passed over: the same words may mean something else there. */
const FORM = 1

/**
 * One thing a person spoke of. What they heard and the report said, it was
 * right about. What they heard and it did not say, it missed, or nothing here
 * looks for it. What it said and they did not hear counts against it. What
 * neither of them says is no answer to anything.
 */
export interface Label {
  /** What they said of it, or what they were asked. */
  readonly words: string
  /** What a report calls it, or calls what it does not look at. Absent where it is neither. */
  readonly code?: string
  /** The part or the section it is of, where it is of one. */
  readonly about?: string
  /** The section it is heard in, where they named one. Without it, it is on every one of them. */
  readonly section?: string
  /** For a place of a reel: its number, and when it is in the piece. */
  readonly number?: number
  readonly at?: Moment
  /** Whether they heard it: what was wrong they did, and what was fine they did not. */
  readonly heard: boolean
  /** Whether the report said it. */
  readonly told: boolean
  /**
   * It counts for nothing: it was said of a file in which something was spoilt,
   * or nobody knows any more what the report said.
   */
  readonly aside?: true
}

/** An answer to a place of a blind reel, with what that was. */
export interface BlindAnswer {
  readonly number: number
  /** Whether they said yes: something is wrong here. */
  readonly heard: boolean
  /** Absent where nobody knows any more what it was. */
  readonly truth?: ReelTruth
  /** It counts for nothing: what each place was had been told by then. */
  readonly aside?: true
}

/** A yes or a no to a sound of a trial, for what it was heard as there. */
export interface Choice {
  readonly number: number
  readonly id: string
  readonly preset?: string
  /** For a file, whose id is its place, what it is known by wherever it lies. Absent where nobody knows. */
  readonly content?: string
  /** For something that was made here, what it was made from. Absent where nobody knows. */
  readonly digest?: string
  readonly name: string
  readonly liked: boolean
  /** What they said of it, where they did. */
  readonly words?: string
}

/** What a report said, and by what: a change that was offered is left out. */
export interface ReportSaid {
  /** The version of live-mix that made it. Absent where nobody knows. */
  readonly liveMix?: string
  /** The name of the recordings it was read beside. */
  readonly profile?: string
  readonly problems: readonly Omit<Problem, 'try' | 'how'>[]
  readonly remarks: readonly Remark[]
  readonly close?: readonly Close[]
  readonly unseen?: readonly Unseen[]
  /** The notes that its remarks are of, where there are any: of which part, and in which section. */
  readonly outside?: readonly NoteReport[]
  readonly rubbing?: readonly NoteReport[]
  /**
   * The sections of a piece as they are played, by their bars: what is in one is
   * found there again wherever that is played later on. Absent where nobody knows.
   */
  readonly sections?: readonly Pick<SectionReport, 'name' | 'bar' | 'bars' | 'hole'>[]
  /** How far the peaks were held down, and how far the highest lay over the loudness before that. */
  readonly limited?: number
  readonly overLoudness?: number | null
  /** How loud the rooms still were half a second after what was played, beside it. */
  readonly late?: number
  /** The bands that `lopsided` told of, where it says that. A place of a reel asks about the strongest of `whole` alone. */
  readonly bands?: readonly string[]
  readonly whole: WholeReport
}

/** What a person said in one breath of one thing they heard. */
export interface Verdict {
  readonly form: typeof FORM
  /** What they heard, by its name: `harbour-at-six@2`, `footstep@1-3`, `reel-of-harbour-at-six@1`. */
  readonly of: string
  readonly kind: WorkKind
  readonly title: string
  /**
   * What the labels are of: that very thing, or what a reel was cut from. The
   * digest of its document tells it from another one that has its name, and for
   * a file that is what it is known by wherever it lies. Absent where nobody
   * knows it.
   */
  readonly work: string
  readonly digest?: string
  /**
   * What tells the folder that it is in from any other, which can have a piece
   * of the same title. Absent where nobody knows it, and where there is none.
   */
  readonly folder?: string
  /**
   * What told that folder from any other before it was moved, and what tells the
   * one that it was copied from, as far as what they said of this title in it
   * showed that. Absent where nothing did.
   */
  readonly was?: readonly string[]
  /** What all that is on, beside the folder that is asked about. `whose` works it out, and it is never kept. */
  readonly on?: SpokenOf
  /** When it was said, as an ISO date, and which one of all it was: the later of two of one moment has the higher number. */
  readonly when: string
  readonly turn: number
  /** Their own words, whole. */
  readonly said?: string
  readonly liked?: readonly string[]
  readonly labels: readonly Label[]
  /** Their answers to a blind reel. There for each verdict on one, also where they gave none. */
  readonly blind?: readonly BlindAnswer[]
  /** The places of a reel where they could not tell. */
  readonly unsure?: readonly number[]
  /**
   * Which reel of that name it was, by what its places are, the numbers they
   * have, and for a blind one whether it had been told by then what they were.
   * Absent where nobody knows that any more.
   */
  readonly reel?: {
    readonly digest: string
    readonly places: readonly number[]
    readonly isTold?: true
    /** What it was cut from. Of a sound in several variations that is one of them: `footstep@1-3`. */
    readonly of?: string
    /** What kind of thing that is. Absent where nobody knows. */
    readonly kind?: HeardKind
  }
  /** What they chose in a trial, and what the sounds were heard as. */
  readonly chosen?: { readonly as: Role; readonly sounds: readonly Choice[] }
  /** Absent for a trial, and where the piece is not here any more. */
  readonly report?: ReportSaid
}

/** What a report said, for a verdict on it. */
export function reportSaid(report: Report, liveMix: string | undefined): ReportSaid {
  const { problems, remarks, close, unseen, whole, piece, profile } = report
  const bands = remarks.some(({ code }) => code === 'lopsided') ? bandsTold(report) : []
  return {
    ...(liveMix !== undefined && { liveMix }),
    ...(profile && { profile: profile.title }),
    problems: problems.map(({ try: _change, how: _how, ...its }) => its),
    remarks,
    ...(close && { close }),
    ...(unseen && { unseen }),
    ...(piece && piece.outside.length > 0 && { outside: piece.outside }),
    ...(piece && piece.rubbing.length > 0 && { rubbing: piece.rubbing }),
    ...(piece && {
      sections: piece.sections.map(({ name, bar, bars, hole }) => ({
        ...{ name, bar, bars },
        ...(hole && { hole }),
      })),
    }),
    ...(piece && { limited: piece.limited }),
    ...(piece?.overLoudness !== undefined && { overLoudness: piece.overLoudness }),
    ...(piece?.rooms && { late: piece.rooms.late }),
    ...(bands.length > 0 && { bands }),
    whole,
  }
}

// --- Written and read ---------------------------------------------------------------------------

/** What tells the document of a work from that of another one that has its name. */
export const digestIn = ({ document }: Pick<KeptWork, 'name' | 'document'>): string =>
  digestOfDocument(document)

/** Keeps a verdict under a name that begins with that of the record beside the work, and that no other one has. */
export async function writeVerdict(
  records: Records,
  heard: Pick<KeptWork, 'name' | 'document'>,
  its: Omit<Verdict, 'form'>,
): Promise<void> {
  const verdict: Verdict = { form: FORM, ...its }
  const record = verdict as unknown as JsonObject
  const digest = digestOf(JSON.stringify(record))
  await records.keep('verdicts', `${recordOf(heard)} ${its.when} ${digest}`, record)
}

/**
 * All verdicts there are by the names they are kept under, in the order in which
 * they were said. Each has a higher number than the last one, and a clock can be set
 * back between two of them. `unread` is told of each that cannot be read, or be
 * counted.
 */
export async function keptVerdicts(
  records: Records,
  unread?: (its: Unread) => void,
): Promise<ReadonlyMap<string, Verdict>> {
  const kept = (await records.all('verdicts', unread)).flatMap(({ name, record }) => {
    if (isVerdict(record)) return [[name, asKept(record as unknown as Verdict)] as const]
    const isNewer = typeof record.form === 'number' && record.form > FORM
    unread?.({
      path: records.where?.('verdicts', name) ?? name,
      why: isNewer ? 'newer' : 'broken',
    })
    return []
  })
  const order = ([, a]: (typeof kept)[number], [, b]: (typeof kept)[number]): number =>
    a.turn - b.turn || (a.when < b.when ? -1 : a.when > b.when ? 1 : 0)
  return new Map(kept.sort(order))
}

export const verdictsIn = async (
  records: Records,
  unread?: (its: Unread) => void,
): Promise<Verdict[]> => [...(await keptVerdicts(records, unread)).values()]

/**
 * A verdict as it would be kept now. An answer to a reel of one variation of a
 * sound that was gone by then had the name of that variation for its work, which
 * is the name of no work.
 */
function asKept(its: Verdict): Verdict {
  const { kind, work, reel } = its
  const whole = wholeOf(work)
  if (kind !== 'reel' || kindSaid(its) === 'file' || whole === work) return its
  return { ...its, work: whole, ...(reel && { reel: { ...reel, of: work } }) }
}

/** Whether each of these is a text, or is not there. */
const areTexts = (...values: readonly unknown[]): boolean =>
  values.every((value) => value === undefined || typeof value === 'string')

/** Whether something is a list in which each has what this asks for. */
const isListOf = (list: unknown, has: (each: JsonObject) => boolean): boolean =>
  Array.isArray(list) && list.every((each) => isJsonObject(each) && has(each))

/** The same of a list that does not have to be there. */
const canBeListOf = (list: unknown, has: (each: JsonObject) => boolean): boolean =>
  list === undefined || isListOf(list, has)

/** Whether something is a list of texts, or is not there. */
const isListOfTexts = (list: unknown): boolean =>
  list === undefined || (Array.isArray(list) && list.every((each) => typeof each === 'string'))

/** Whether something is a list of numbers. */
const areNumbers = (list: unknown): boolean =>
  Array.isArray(list) && list.every((each) => typeof each === 'number')

const isTimed = ({ seconds, parts, notes, over }: JsonObject): boolean =>
  typeof seconds === 'number' && [parts, notes].every(isListOfTexts) && areTexts(over)

const isLabel = ({ words, heard, told, code, about, section, number, at }: JsonObject): boolean =>
  typeof words === 'string' &&
  typeof heard === 'boolean' &&
  typeof told === 'boolean' &&
  areTexts(code, about, section) &&
  (number === undefined || typeof number === 'number') &&
  (at === undefined || (isJsonObject(at) && isTimed(at)))

const isAnswer = ({ number, heard, truth }: JsonObject): boolean =>
  typeof number === 'number' &&
  typeof heard === 'boolean' &&
  (truth === undefined ||
    (isJsonObject(truth) &&
      isJsonObject(truth.at) &&
      isTimed(truth.at) &&
      isListOfTexts(truth.saidThere)))

/** Whether something is what a report says, with whom it is of and when that is. */
const isSaid = ({ code, said, parts, sections, at, bySection }: JsonObject): boolean =>
  typeof code === 'string' &&
  typeof said === 'string' &&
  [parts, sections].every(isListOfTexts) &&
  canBeListOf(at, isTimed) &&
  canBeListOf(bySection, ({ section }) => typeof section === 'string')

const isNote = ({ part, section }: JsonObject): boolean =>
  typeof part === 'string' && typeof section === 'string'

const isSection = ({ name, bar, bars }: JsonObject): boolean =>
  typeof name === 'string' && [bar, bars].every((each) => typeof each === 'number')

const isReport = (its: unknown): boolean =>
  isJsonObject(its) &&
  [its.problems, its.remarks].every((list) => isListOf(list, isSaid)) &&
  canBeListOf(its.close, isSaid) &&
  [its.outside, its.rubbing].every((list) => canBeListOf(list, isNote)) &&
  canBeListOf(its.sections, isSection) &&
  isListOfTexts(its.bands)

const isChoice = ({ number, id, name, liked, ...its }: JsonObject): boolean =>
  typeof number === 'number' &&
  typeof id === 'string' &&
  typeof name === 'string' &&
  typeof liked === 'boolean' &&
  areTexts(its.preset, its.content, its.digest, its.words)

/** Whether a record can be counted, and told of. A person can have changed it, and a later version can have written it. */
function isVerdict(record: JsonObject): boolean {
  const { form, of, work, folder, was, when, turn, said, labels, liked, blind, unsure } = record
  const { report, reel, chosen } = record
  return (
    form === FORM &&
    [of, work, when].every((each) => typeof each === 'string') &&
    typeof turn === 'number' &&
    areTexts(said, folder) &&
    isListOf(labels, isLabel) &&
    isListOfTexts(liked) &&
    isListOfTexts(was) &&
    canBeListOf(blind, isAnswer) &&
    (unsure === undefined || areNumbers(unsure)) &&
    (reel === undefined ||
      (isJsonObject(reel) && areNumbers(reel.places) && areTexts(reel.of, reel.kind))) &&
    (chosen === undefined ||
      (isJsonObject(chosen) &&
        typeof chosen.as === 'string' &&
        isListOf(chosen.sounds, isChoice))) &&
    (report === undefined || isReport(report))
  )
}

/** All verdicts that can be read, with the line on what cannot: a report is worth telling without it. */
export const verdictsRead = ({
  records,
}: Pick<ToolHost, 'records'>): Promise<AsRead<readonly Verdict[]>> =>
  asRead(
    'verdicts',
    async (unread) => (records ? verdictsIn(records, unread) : []),
    () => [],
  )
