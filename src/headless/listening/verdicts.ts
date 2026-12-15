// What a person said of what they heard, kept beside what the report said of
// it, and what comes of all of it together: how often the report was right.
//
// A verdict is written once and never changed. What somebody says later is
// another one, and the later word counts. Each has its own copy of what the
// report said, so that it can be counted when the work was thrown away, and
// held against another limit later on.

import { isJsonObject, type JsonObject } from '../../core/json'
import { plainName } from '../names'
import { type Role } from '../piece'
import {
  type Answers,
  type Close,
  type Moment,
  type Problem,
  type Remark,
  type Report,
  type Score,
  UNSEEN,
  type Unseen,
  type WholeReport,
} from '../report'
import { type ToolHost } from '../tools/host'
import { digestOf, recordOf, type Records } from '../tools/records'
import { type KeptWork, type WorkKind } from '../tools/works'
import { type ReelTruth } from './kept'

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
  /** How far the peaks were held down, and how far the highest lay over the loudness before that. */
  readonly limited?: number
  readonly overLoudness?: number | null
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
   * What the labels are of: that very thing, or the piece a reel was cut from.
   * The digest of its document tells it from another one that has its name, and
   * is absent where a piece is not here any more.
   */
  readonly work: string
  readonly digest?: string
  /** When it was said, as an ISO date, and which one of all it was: the later of two of one moment has the higher number. */
  readonly when: string
  readonly turn: number
  /** Their own words, whole. */
  readonly said?: string
  readonly liked?: readonly string[]
  readonly labels: readonly Label[]
  /** Their answers to a blind reel. There for each verdict on one, also where they gave none. */
  readonly blind?: readonly BlindAnswer[]
  /** What they chose in a trial, and what the sounds were heard as. */
  readonly chosen?: { readonly as: Role; readonly sounds: readonly Choice[] }
  /** Absent for a trial, and where the piece is not here any more. */
  readonly report?: ReportSaid
}

/** A verdict under the name it is kept by. */
export interface KeptVerdict {
  readonly name: string
  readonly verdict: Verdict
}

/** What a report said, for a verdict on it. */
export function reportSaid(
  { problems, remarks, close, unseen, whole, piece, profile }: Report,
  liveMix: string | undefined,
): ReportSaid {
  return {
    ...(liveMix !== undefined && { liveMix }),
    ...(profile && { profile: profile.title }),
    problems: problems.map(({ try: _change, how: _how, ...its }) => its),
    remarks,
    ...(close && { close }),
    ...(unseen && { unseen }),
    ...(piece && { limited: piece.limited }),
    ...(piece?.overLoudness !== undefined && { overLoudness: piece.overLoudness }),
    whole,
  }
}

// --- Written and read ---------------------------------------------------------------------------

/** What was heard, as its records are found. */
type Heard = Pick<KeptWork, 'name' | 'document'>

/** Keeps a verdict under a name that begins with that of the record beside the work, and that no other one has. */
export async function writeVerdict(
  records: Records,
  heard: Heard,
  its: Omit<Verdict, 'form'>,
): Promise<void> {
  const verdict: Verdict = { form: FORM, ...its }
  const record = verdict as unknown as JsonObject
  const digest = digestOf(JSON.stringify(record))
  await records.keep('verdicts', `${recordOf(heard)} ${its.when} ${digest}`, record)
}

/** All verdicts there are, in the order in which they were said. */
export async function verdictsIn(records: Records): Promise<KeptVerdict[]> {
  const kept = (await records.all('verdicts')).flatMap(({ name, record }) =>
    isVerdict(record) ? [{ name, verdict: record as unknown as Verdict }] : [],
  )
  const order = ({ verdict: a }: KeptVerdict, { verdict: b }: KeptVerdict): number =>
    a.when < b.when ? -1 : a.when > b.when ? 1 : a.turn - b.turn
  return kept.sort(order)
}

/** Those of one thing that was heard. */
export const verdictsOn = (heard: Heard, all: readonly KeptVerdict[]): Verdict[] =>
  all.flatMap(({ name, verdict }) => (name.startsWith(`${recordOf(heard)} `) ? [verdict] : []))

/** Whether each of these is a text, or is not there. */
const areTexts = (...values: readonly unknown[]): boolean =>
  values.every((value) => value === undefined || typeof value === 'string')

/** Whether something is a list, or is not there, in which each has what this asks for. */
const isListOf = (list: unknown, has: (each: JsonObject) => boolean): boolean =>
  list === undefined ||
  (Array.isArray(list) && list.every((each) => isJsonObject(each) && has(each)))

const isLabel = ({ words, heard, told, code, about, at }: JsonObject): boolean =>
  typeof words === 'string' &&
  typeof heard === 'boolean' &&
  typeof told === 'boolean' &&
  areTexts(code, about) &&
  (at === undefined || (isJsonObject(at) && typeof at.seconds === 'number'))

/** Whether a record can be counted. A person can have changed it, and a later version can have written it. */
function isVerdict(record: JsonObject): boolean {
  const { form, of, work, when, turn, labels, blind, report } = record
  const said = report === undefined ? {} : report
  return (
    form === FORM &&
    [of, work, when].every((each) => typeof each === 'string') &&
    typeof turn === 'number' &&
    Array.isArray(labels) &&
    isListOf(labels, isLabel) &&
    isListOf(blind, ({ heard }) => typeof heard === 'boolean') &&
    isJsonObject(said) &&
    [said.problems, said.remarks].every((list) =>
      isListOf(list, ({ code }) => typeof code === 'string'),
    )
  )
}

// --- Counted ----------------------------------------------------------------------------------------

/** What nothing looks for, in the words of whoever heard it. */
export interface Complaint {
  /** The work it was said of: `harbour-at-six@2`. */
  readonly work: string
  readonly words: string
}

/** All that was said so far, counted. One work counts once for each code. */
export interface Tally {
  readonly works: number
  readonly trials: number
  /** For each code that a report said of them: how often they heard it, did not, and said nothing of it. */
  readonly codes: ReadonlyMap<string, Answers & { readonly open: number }>
  /** In how many works they heard something that a report has a code for and did not say. */
  readonly missed: ReadonlyMap<string, number>
  /** In how many they heard something that a report says it does not look at. */
  readonly unseen: ReadonlyMap<string, number>
  /** What nothing looks for, the newest first. */
  readonly complaints: readonly Complaint[]
  /** Their answers to blind reels: to what was spoilt, to what was clean, and to what the report speaks of. */
  readonly blind: Readonly<Record<ReelTruth['what'], Answers>>
}

/** A label, and which of all verdicts it is from. */
interface Word {
  readonly label: Label
  readonly turn: number
}

/** Whether nothing here looks for what was said: it has no code, or that of something no report looks at. */
export const isUnseen = ({ code }: Pick<Label, 'code'>): boolean =>
  code === undefined || Object.hasOwn(UNSEEN, code)

/** What is compared of words: their letters and digits, or their signs where they are nothing else. */
const compared = (words: string): string => plainName(words) || words

/** Whether two places have a moment in common. What two reels ask about is cut out longer by one of them. */
function areOnePlace(a: Moment, b: Moment): boolean {
  const [first, next] = a.seconds <= b.seconds ? [a, b] : [b, a]
  return next.seconds === first.seconds || next.seconds < first.seconds + (first.lasts ?? 0)
}

/** Whether two words are on one thing. A word that names no part and no place is on all of them. */
export function areOnOne(a: Label, b: Label): boolean {
  if (a.code !== b.code) return false
  if (a.code === undefined) return compared(a.words) === compared(b.words)
  const isOnePart =
    a.about === undefined || b.about === undefined || plainName(a.about) === plainName(b.about)
  return isOnePart && (a.at === undefined || b.at === undefined || areOnePlace(a.at, b.at))
}

/** Whether one of them is the other one with a code in front of it. */
const hasCodeFor = (one: Label, plain: Label): boolean =>
  one.code !== undefined &&
  plain.code === undefined &&
  compared(one.words).endsWith(compared(plain.words))

/** The words that still stand: those that nobody took back later, and that nobody said better. */
const standing = (words: readonly Word[]): Word[] =>
  words.filter(
    ({ label, turn }) =>
      !words.some((other) => {
        const isBetter = hasCodeFor(other.label, label)
        if (other.label.heard === label.heard) return isBetter
        return other.turn > turn && (isBetter || areOnOne(other.label, label))
      }),
  )

/** What one work comes to. */
interface Counted {
  /** Whether they heard each code that the report said. Undefined where they said nothing of it. */
  readonly told: ReadonlyMap<string, boolean | undefined>
  readonly heardBesides: readonly Word[]
}

function countedIn(words: readonly Word[], verdicts: readonly Verdict[]): Counted {
  const told = new Map<string, boolean | undefined>(
    verdicts.flatMap(({ report }) =>
      [...(report?.problems ?? []), ...(report?.remarks ?? [])].map(({ code }) => [
        code,
        undefined,
      ]),
    ),
  )
  const left = standing(words)
  for (const { label } of left) {
    const { code, heard } = label
    // One part that is hidden is enough for the report to have been right.
    if (label.told && code !== undefined) told.set(code, (told.get(code) ?? false) || heard)
  }
  return { told, heardBesides: left.filter(({ label }) => label.heard && !label.told) }
}

const added = <Key>(counts: Map<Key, number>, keys: Iterable<Key>): void => {
  for (const key of new Set(keys)) counts.set(key, (counts.get(key) ?? 0) + 1)
}

/** Counts verdicts, which are in the order in which they were said. */
export function tallyOf(verdicts: readonly Verdict[]): Tally {
  const ofTrials = new Set<string>()
  const ofWorks = new Map<string, { words: Word[]; verdicts: Verdict[] }>()
  const last = new Map<string, string>()
  for (const [turn, verdict] of verdicts.entries()) {
    const { kind, work, digest, labels, blind } = verdict
    // What is said once a piece is gone has no digest, and is on the last one that had its name.
    const key = digest === undefined ? (last.get(work) ?? work) : `${work} ${digest}`
    last.set(work, key)
    const words = labels.flatMap((label) => (label.aside ? [] : [{ label, turn }]))
    if (kind === 'trial') ofTrials.add(key)
    // An answer to a blind reel is a word on an ear, and on the piece only where their own words are.
    else if (!blind || words.length > 0) {
      const its = ofWorks.get(key) ?? { words: [], verdicts: [] }
      its.words.push(...words)
      its.verdicts.push(verdict)
      ofWorks.set(key, its)
    }
  }

  const codes = new Map<string, { heard: number; not: number; open: number }>()
  const [missed, unseen] = [new Map<string, number>(), new Map<string, number>()]
  const complaints: (Complaint & { readonly turn: number })[] = []
  for (const its of ofWorks.values()) {
    const { told, heardBesides } = countedIn(its.words, its.verdicts)
    for (const [code, heard] of told) {
      const count = codes.get(code) ?? { heard: 0, not: 0, open: 0 }
      count[heard === undefined ? 'open' : heard ? 'heard' : 'not'] += 1
      codes.set(code, count)
    }
    const [besides, missing] = [true, false].map((is) =>
      heardBesides.filter(({ label }) => isUnseen(label) === is),
    )
    added(
      missed,
      missing.flatMap(({ label }) => label.code ?? []),
    )
    added(
      unseen,
      besides.flatMap(({ label }) => label.code ?? []),
    )
    // Said twice of one work it is one complaint.
    const once = new Map(besides.map((each) => [compared(each.label.words), each]))
    const [{ work }] = its.verdicts
    complaints.push(
      ...[...once.values()].map(({ label: { words }, turn }) => ({ work, words, turn })),
    )
  }

  const answersTo = (what: ReelTruth['what']): Answers => {
    const all = verdicts.flatMap(({ blind = [] }) =>
      blind.filter(({ aside, truth }) => !aside && truth?.what === what),
    )
    const heard = all.filter((answer) => answer.heard).length
    return { heard, not: all.length - heard }
  }
  return {
    ...{ works: ofWorks.size, trials: ofTrials.size, codes, missed, unseen },
    complaints: complaints
      .sort((a, b) => b.turn - a.turn)
      .map(({ turn: _turn, ...complaint }) => complaint),
    blind: {
      ...{ spoilt: answersTo('spoilt'), clean: answersTo('clean'), found: answersTo('found') },
    },
  }
}

/** How often the one who listens heard what the reports here said. Undefined where nobody answered yet. */
export async function scoreIn({ records }: Pick<ToolHost, 'records'>): Promise<Score | undefined> {
  // A report is worth telling without it, whatever is wrong with the records.
  const kept = records ? await verdictsIn(records).catch(() => []) : []
  if (kept.length === 0) return undefined
  const { codes } = tallyOf(kept.map(({ verdict }) => verdict))
  return Object.fromEntries(
    [...codes].flatMap(([code, { heard, not }]) =>
      heard + not > 0 ? [[code, { heard, not }]] : [],
    ),
  )
}
