// What a person said of what they heard, kept beside what the report said of
// it, and what comes of all of it together: how often the report was right.
//
// What was said in a verdict is never changed. What somebody says later is
// another one, and the later word counts. Each has its own copy of what the
// report said, so that it can be counted when the work was thrown away, and
// held against another limit later on.

import { isJsonObject, type JsonObject } from '../../core/json'
import { type Role } from '../piece'
import { soundAsItComes } from '../piece/sounds'
import {
  type Answers,
  type Close,
  type Moment,
  type NoteReport,
  type Problem,
  type Remark,
  type Report,
  type Score,
  type SectionReport,
  type Unseen,
  type WholeReport,
} from '../report'
import { bandsTold } from '../report/profile'
import { type ToolHost } from '../tools/host'
import { digestOf, digestOfDocument, recordOf, type Records, type Unread } from '../tools/records'
import { type AsRead, asRead } from '../tools/unread'
import { type KeptWork, readWorkName, wholeOf, type WorkKind } from '../tools/works'
import { type ReelTruth } from './kept'
import { countedReels, type OnBlindReel, onBlindReels } from './reel-answers'
import {
  elsewhereIn,
  type HeardKind,
  type HeardVersion,
  kindSaid,
  knownBy,
  nameHeard,
  type SpokenOf,
  spokenOf,
} from './spoken-of'
import { compared, inFull, isUnseen, standingOf, type Word, wordOf } from './standing'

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

// --- Counted ----------------------------------------------------------------------------------------

/** What nothing looks for, in the words of whoever heard it. */
export interface Complaint {
  /** What it was said of: `harbour-at-six@2`, or one variation of a sound, and for a file the reel of it. */
  readonly work: string
  /** That is in another folder, and has the name of something else here, or of nothing. */
  readonly isElsewhere?: true
  readonly words: string
  /** The label that they are of, which says whether they took it back since in another version. */
  readonly label?: Label
}

/** Something they liked, or did not: a sound of a trial for what it was heard as, or anything in their words. */
export interface Liked {
  /** What they heard it in, and whether that is in another folder. */
  readonly of: string
  readonly isElsewhere?: true
  readonly sound?: string
  readonly as?: Role
  readonly words?: string
  /** That sound as it is found again: it can have been rejected since. */
  readonly choice?: Choice
}

/** A version of which a report said something that nobody answered there. */
export interface OpenVersion extends HeardVersion {
  readonly codes: readonly string[]
  /** All that they said of it. */
  readonly turns: readonly Turn[]
}

/** All that was said so far, counted. One version of a work counts once for each code. */
export interface Tally {
  /** How many versions they spoke of, and how many works those are versions of. */
  readonly versions: number
  readonly works: number
  /** In how many trials they chose something, and in how many nothing yet. */
  readonly trials: number
  readonly undecided: number
  /** For each code that a report said of them: how often they heard it, did not, and said nothing of it. */
  readonly codes: ReadonlyMap<string, Answers & { readonly open: number }>
  /** What a report said and they said nothing of, by the version it said it of. */
  readonly open: readonly OpenVersion[]
  /** In how many versions they heard something that a report has a code for and did not say. */
  readonly missed: ReadonlyMap<string, number>
  /** In how many they heard something that a report says it does not look at. */
  readonly unseen: ReadonlyMap<string, number>
  /** What nothing looks for, the newest first. */
  readonly complaints: readonly Complaint[]
  /** What they liked, the newest first. */
  readonly liked: readonly Liked[]
  /** What they did not like in trials, the newest first. It is no rejection. */
  readonly disliked: readonly Liked[]
  /** Their answers to blind reels: to what was spoilt, to what was clean, and to what the report speaks of. */
  readonly blind: Readonly<Record<ReelTruth['what'], Answers>>
  /** The blind reels that wait for more answers, and are not counted yet. */
  readonly waiting: readonly OnBlindReel[]
}

const isOnFile = (verdict: Verdict): boolean => spokenOf(verdict).kind === 'file'

/** A verdict, and which one of all it is: the later word has the higher number. */
export interface Turn {
  readonly verdict: Verdict
  readonly turn: number
}

/**
 * Verdicts by the work that they are on, those of each in the order in which
 * they were said. A file is one work wherever it lies. What was said once a
 * piece was gone can have no digest, and is on the last one that had its name in
 * that folder.
 */
export function byWork(verdicts: readonly Verdict[]): Turn[][] {
  const all = new Map<string, Turn[]>()
  const last = new Map<string, string>()
  for (const [turn, verdict] of verdicts.entries()) {
    const { work, digest, folder, on } = verdict
    const name = JSON.stringify([work, on ? on.elsewhere : folder])
    const which = isOnFile(verdict) ? digest : digest && `${work} ${digest}`
    const key = which ?? last.get(name) ?? name
    last.set(name, key)
    const its = all.get(key) ?? []
    its.push({ verdict, turn })
    all.set(key, its)
  }
  return [...all.values()]
}

/** What stands for one place of a reel, and not for one of another that had its name. */
const placeIn = ({ of, reel }: Pick<Verdict, 'of' | 'reel'>, number: number): string =>
  JSON.stringify([of, reel?.digest, number])

/** What the words of a verdict were said beside. Of a sound they can have heard one variation alone. */
export function besideIn({ verdict, turn }: Turn): Pick<Word, 'turn' | 'variation' | 'report'> {
  const { work, report } = verdict
  const heard = nameHeard(verdict)
  return { turn, report, ...(heard !== work && { variation: heard }) }
}

/** The words on one work that count, each in full and with what it was said beside. */
export function wordsIn(turns: readonly Turn[]): Word[] {
  // Of a place of a reel they can say later on that they cannot tell.
  const unsure = new Map(
    turns.flatMap(({ verdict, turn }) =>
      (verdict.blind ? [] : (verdict.unsure ?? [])).map(
        (number) => [placeIn(verdict, number), turn] as const,
      ),
    ),
  )
  const words = turns.flatMap(({ verdict, turn }): Word[] => {
    const { labels, blind, liked = [] } = verdict
    const beside = besideIn({ verdict, turn })
    const counts = ({ aside, number = 0 }: Label): boolean =>
      !aside && (unsure.get(placeIn(verdict, number)) ?? turn) <= turn
    return [
      ...labels.filter(counts).map((label) => wordOf(label, beside)),
      // What they liked in a blind reel is no word on the piece.
      ...(blind ? [] : liked).map((words) => ({
        ...wordOf({ words, heard: false, told: false }, beside),
        isLiked: true as const,
      })),
    ]
  })
  return inFull(words)
}

/** What one work comes to. */
interface Counted {
  /** All verdicts on it, and the first that counts, which says what it is. */
  readonly turns: readonly Turn[]
  readonly verdict: Verdict
  /** Whether they heard each code that the report said. Undefined where they said nothing of it. */
  readonly told: ReadonlyMap<string, boolean | undefined>
  /** What they heard and the report did not say, though it has a code for it. */
  readonly missed: readonly Word[]
  /** What nothing here looks for. */
  readonly unseen: readonly Word[]
}

/**
 * What the words on one version come to, which are among those on every version of
 * its title. Undefined for one that was heard in a blind reel alone: an answer there
 * is a word on an ear.
 */
function countedIn(
  all: readonly Turn[],
  words: readonly Word[],
  ofTitle: readonly Word[],
): Counted | undefined {
  const turns = all.filter(
    ({ verdict, turn }) => !verdict.blind || words.some((word) => word.turn === turn),
  )
  if (turns.length === 0) return undefined
  const told = new Map<string, boolean | undefined>(
    turns.flatMap(({ verdict: { report } }) =>
      [...(report?.problems ?? []), ...(report?.remarks ?? [])].map(({ code }) => [
        code,
        undefined,
      ]),
    ),
  )
  const left = standingOf(words, ofTitle)
  for (const { label } of left) {
    const { code, heard } = label
    // One part that is hidden is enough for the report to have been right.
    if (label.told && code !== undefined) told.set(code, (told.get(code) ?? false) || heard)
  }
  const besides = left.filter(({ label }) => label.heard && !label.told)
  return {
    ...{ turns: all, verdict: turns[0].verdict, told },
    missed: besides.filter(({ label }) => !isUnseen(label)),
    unseen: besides.filter(({ label }) => isUnseen(label)),
  }
}

/** In how many versions each code is among some words, which are those on one version each. */
function versionsByCode(versions: readonly (readonly Word[])[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>()
  for (const words of versions) {
    for (const code of new Set(words.flatMap(({ label }) => label.code ?? []))) {
      counts.set(code, (counts.get(code) ?? 0) + 1)
    }
  }
  return counts
}

/** What nothing looks for, once for each thing it was said of, and the newest first. */
function complaintsIn(versions: readonly Counted[], verdicts: readonly Verdict[]): Complaint[] {
  const all = versions.flatMap(({ unseen }) => [
    ...new Map(
      unseen.map(({ label, variation, turn }) => {
        const { words } = label
        const verdict = verdicts[turn]
        // Nothing takes a file by its place, and that is theirs alone. The reel of it was made here.
        const work = isOnFile(verdict) ? verdict.of : (variation ?? verdict.work)
        const its = { work, ...elsewhereIn(verdict), words, label }
        return [JSON.stringify([work, compared(words)]), { turn, its }] as const
      }),
    ).values(),
  ])
  return all.sort((a, b) => b.turn - a.turn).map(({ its }) => its)
}

/**
 * What stands for a sound of a trial and what it was heard as there. The later
 * word on one counts. An instrument as it comes is one of its presets, whether
 * its trial says so or not. A file is known by what is in it, since another one
 * can lie at its place later on, and what was made here by what it was made from
 * too. `place` stands for it in what was said before that was kept.
 */
function heardAs(
  as: Role | undefined,
  { id, preset = soundAsItComes(id), digest, content = id }: Choice,
): { readonly sound: string; readonly place: string } {
  const standing = (...what: readonly (string | undefined)[]): string =>
    JSON.stringify([as, preset, ...what])
  return { sound: standing(content, digest), place: standing(id, undefined) }
}

/** The last word on something, and whether that is that they liked it. */
interface LastWord extends Liked {
  readonly isLiked: boolean
}

/** The last word on each thing that they liked, or did not like in a trial. The newest first. */
function lastWordsIn(verdicts: readonly Verdict[]): LastWord[] {
  const all = new Map<string, LastWord>()
  const say = (name: string, its: LastWord | undefined): void => {
    all.delete(name)
    if (its) all.set(name, its)
  }
  for (const verdict of verdicts) {
    const { of, kind, labels, liked = [], chosen } = verdict
    const its = { of, ...elsewhereIn(verdict) }
    const inWords = (words: string): string =>
      JSON.stringify([of, spokenOf(verdict).elsewhere, compared(words)])
    for (const { heard, words } of labels) {
      if (heard)
        say(inWords(words), kind === 'trial' ? { ...its, words, isLiked: false } : undefined)
    }
    for (const words of liked) say(inWords(words), { ...its, words, isLiked: true })
    for (const choice of chosen?.sounds ?? []) {
      const { as } = chosen ?? {}
      const { name: sound, words, liked: isLiked } = choice
      const heard = heardAs(as, choice)
      say(heard.place, undefined)
      say(heard.sound, {
        ...{ ...its, sound, as, choice, isLiked },
        ...(words !== undefined && { words }),
      })
    }
  }
  return [...all.values()].reverse()
}

const lastWords = (verdicts: readonly Verdict[], isLiked: boolean): Liked[] =>
  lastWordsIn(verdicts).flatMap(({ isLiked: is, ...its }) => (is === isLiked ? [its] : []))

/** What they liked, the last word on each, and the newest first. */
export const likedIn = (verdicts: readonly Verdict[]): Liked[] => lastWords(verdicts, true)

/** The same of what they did not like in trials: a sound, or in their words all of one. */
export const dislikedIn = (verdicts: readonly Verdict[]): Liked[] => lastWords(verdicts, false)

/** A trial, and what they did not like in it and have not liked since. */
export interface NotLiked extends HeardVersion {
  readonly sounds: readonly Choice[]
}

/** The trials in which they did not like something, for what it was heard as, and said no other word on it since. The newest first. */
export function notLikedIn(verdicts: readonly Verdict[]): NotLiked[] {
  const last = new Set(dislikedIn(verdicts).map(({ choice }) => choice))
  const all = byWork(verdicts).flatMap((turns): NotLiked[] => {
    const [{ verdict }] = turns
    const sounds = turns.flatMap(({ verdict: { chosen } }) =>
      (chosen?.sounds ?? []).filter((each) => last.has(each)),
    )
    const its = { of: verdict.work, digest: verdict.digest, ...elsewhereIn(verdict) }
    return sounds.length === 0 ? [] : [{ ...its, sounds }]
  })
  return all.reverse()
}

/** Counts verdicts, which are in the order in which they were said. */
export function tallyOf(verdicts: readonly Verdict[]): Tally {
  const all = byWork(verdicts)
  const isTrial = ([{ verdict }]: readonly Turn[]): boolean => verdict.kind === 'trial'
  const trials = all.filter(isTrial)
  const chosen = trials.filter(
    (turns) => turns.flatMap(({ verdict }) => verdict.chosen?.sounds ?? []).length > 0,
  )
  const works = all
    .filter((turns) => !isTrial(turns))
    .map((turns) => ({ turns, words: wordsIn(turns), title: knownBy(turns[0].verdict) }))
  const versions = works.flatMap(({ turns, words, title }) => {
    const ofTitle = works.flatMap((its) => (its.title === title ? its.words : []))
    return countedIn(turns, words, ofTitle) ?? []
  })

  const codes = new Map<string, { heard: number; not: number; open: number }>()
  for (const [code, heard] of versions.flatMap(({ told }) => [...told])) {
    const count = codes.get(code) ?? { heard: 0, not: 0, open: 0 }
    count[heard === undefined ? 'open' : heard ? 'heard' : 'not'] += 1
    codes.set(code, count)
  }
  const answers = countedReels(verdicts).flatMap((each) => each.answers)
  const answersTo = (what: ReelTruth['what']): Answers => {
    const its = answers.filter(({ truth }) => truth?.what === what)
    const heard = its.filter((answer) => answer.heard).length
    return { heard, not: its.length - heard }
  }
  return {
    ...{
      versions: versions.length,
      works: new Set(versions.map(({ verdict }) => titleOn(verdict))).size,
    },
    ...{ trials: chosen.length, undecided: trials.length - chosen.length },
    codes,
    open: versions.flatMap(({ verdict, turns, told }) => {
      const { work: of, digest } = verdict
      const left = [...told].flatMap(([code, heard]) => (heard === undefined ? [code] : []))
      const its = { of, ...(digest !== undefined && { digest }), ...elsewhereIn(verdict) }
      return left.length > 0 ? [{ ...its, codes: left, turns }] : []
    }),
    missed: versionsByCode(versions.map(({ missed }) => missed)),
    unseen: versionsByCode(versions.map(({ unseen }) => unseen)),
    ...{ complaints: complaintsIn(versions, verdicts) },
    ...{ liked: likedIn(verdicts), disliked: dislikedIn(verdicts) },
    blind: {
      ...{ spoilt: answersTo('spoilt'), clean: answersTo('clean'), found: answersTo('found') },
    },
    waiting: onBlindReels(verdicts).filter(({ open }) => open.length > 0),
  }
}

/** What stands for all versions of what a verdict is on. One of which nobody knows the folder is counted with what has its name here. */
const titleOn = (verdict: Verdict): string => {
  const { kind, elsewhere = '' } = spokenOf(verdict)
  const { work, digest = work } = verdict
  return isOnFile(verdict) ? digest : JSON.stringify([kind, elsewhere, readWorkName(work).name])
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

/** The same for whoever tells nobody of them. */
export const verdictsOrNone = async (
  host: Pick<ToolHost, 'records'>,
): Promise<readonly Verdict[]> => (await verdictsRead(host)).its

/** How often the one who listens heard what the reports here said. Undefined where nobody answered yet. */
export const scoreIn = async (host: Pick<ToolHost, 'records'>): Promise<Score | undefined> =>
  scoreOf(await verdictsOrNone(host))

/** The same of verdicts that were read. */
export function scoreOf(verdicts: readonly Verdict[]): Score | undefined {
  if (verdicts.length === 0) return undefined
  const { codes } = tallyOf(verdicts)
  return Object.fromEntries(
    [...codes].flatMap(([code, { heard, not }]) =>
      heard + not > 0 ? [[code, { heard, not }]] : [],
    ),
  )
}
