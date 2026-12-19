// What comes of all verdicts together: how often a report was right about what a
// person heard, what they heard that nothing looks for, and what they liked. One
// version of a work counts once for each code, and of two words on one thing the
// later one counts.

import { type Role } from '../piece'
import { soundAsItComes } from '../piece/sounds'
import { type Answers, type Score } from '../report'
import { readWorkName } from '../tools/works'
import { type ReelTruth } from './kept'
import { countedReels, type OnBlindReel, onBlindReels } from './reel-answers'
import { elsewhereIn, type HeardVersion, knownBy, nameHeard, spokenOf } from './spoken-of'
import { compared, inFull, isUnseen, standingOf, type Word, wordOf } from './standing'
import { type Choice, type Label, type Verdict } from './verdicts'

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
  const ofTitle = new Map<string, Word[]>()
  for (const { title, words } of works) {
    const those = ofTitle.get(title) ?? []
    those.push(...words)
    ofTitle.set(title, those)
  }
  const versions = works.flatMap(
    ({ turns, words, title }) => countedIn(turns, words, ofTitle.get(title) ?? []) ?? [],
  )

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

/** How often the one who listens heard what the reports here said. Undefined where nobody answered yet. */
export function scoreOf(verdicts: readonly Verdict[]): Score | undefined {
  if (verdicts.length === 0) return undefined
  const { codes } = tallyOf(verdicts)
  return Object.fromEntries(
    [...codes].flatMap(([code, { heard, not }]) =>
      heard + not > 0 ? [[code, { heard, not }]] : [],
    ),
  )
}
