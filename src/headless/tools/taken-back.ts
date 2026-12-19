// What some words of a person do to what they said before of the same thing: what
// they take back of it, what of it still stands, and what they would have to say
// once more.

import {
  type Later,
  leftOnAll,
  type OnAll,
  saidLater,
  type TakenBack,
  takenElsewhere,
} from '../listening/last-said'
import { type Lesson, wrongIn } from '../listening/lessons'
import { blindNoes } from '../listening/said-no'
import {
  elsewhereIn,
  type HeardVersion,
  isBehind,
  isMadeAfter,
  knownBy,
  nameHeard,
  spokenOf,
  versionMade,
} from '../listening/spoken-of'
import {
  compared,
  isOnSame,
  once,
  partNamed,
  standingOf,
  takenBackBy,
  type Word,
} from '../listening/standing'
import { byWork, wordsIn } from '../listening/tally'
import { messagesIn } from '../listening/tellings'
import { together } from '../listening/together'
import { type Label, type Verdict } from '../listening/verdicts'
import { areHere, type Here, whose } from '../listening/whose'
import { canMean, type CanMean } from './meant-fine'
import { type NowOff, offNow } from './now-fine'
import { type Turned } from './say-verdict'
import { type Around, type Heard, type Said, type Taken } from './take-verdict'
import { readWorkName } from './works'

/** What these words do to what they said before of the same thing. */
export interface Back {
  /** What they take back of it: all of them, or one of them alone. */
  readonly takenBy: (label?: Label) => readonly Word[]
  /** The same of what they said of other versions, and of other pieces. */
  readonly takenElsewhere: (label?: Label) => readonly TakenBack[]
  /** What was said of versions made later, which they have no say in. */
  readonly later: (label?: Label) => Later
  /** What was said of all variations of a sound, where they are on one alone and have no say in that either. */
  readonly onAll: (label?: Label) => OnAll
  /** All words on any version of it, these among them. */
  readonly ofTitle: readonly Word[]
  /** What still stands of it. What was said of another variation of a sound is none of that. */
  readonly left: readonly Word[]
  /** Whether one of them stands by itself. What another entry says better stands there alone. */
  readonly stands: (label: Label) => boolean
  /** Whether one of them, that something is fine, takes anything back, or would were it said of more or the first to say so. */
  readonly isOnAny: (label: Label) => boolean
  /** Whether they had called something wrong in the words of one of them, in any version of it, whatever stands of that. */
  readonly isAsSaid: (label: Label) => boolean
  /** What they called wrong before in any version of it and did not take back, the newest first. */
  readonly open: () => readonly Lesson[]
  /** What of that some of them can be meant for, which take nothing back. It is of none of those they leave out. */
  readonly near: (idle: readonly Label[], out: readonly string[]) => Promise<CanMean>
  /** What they turn round of what was said of this very version, where a newer one is here. */
  readonly turned: () => Promise<Turned | undefined>
  /** The call that takes some of it off, said of the newest version here of what `of` is one of. */
  readonly nowOff: (of: string, those: readonly { readonly word: Word }[]) => Promise<NowOff>
}

export async function backOf(
  { name: of, work: { kind, title } }: Heard,
  { said }: Said,
  its: Taken['its'],
  around: Pick<Around, 'before' | 'when' | 'here' | 'works' | 'records'>,
): Promise<Back> {
  const { before, when, here } = around
  const beside = { ...{ form: 1 as const, of, kind, title, when, turn: 0, said }, ...its }
  const all = await whose([...before, { ...beside, folder: await here.mark() }], here)
  const verdict = all[before.length]
  const known = knownBy(verdict)
  const versions = byWork(all).filter(([{ verdict: its }]) => knownBy(its) === known)
  const turns = versions.find((each) => each.at(-1)?.verdict === verdict) ?? []
  const ofTitle = versions.flatMap(wordsIn)
  // The noes of a blind reel are words from the call on that has the last answer to it.
  const [noes, had] = [all, all.slice(0, -1)].map((said) => blindNoes(said)(turns))
  const isNew = ({ turn, label }: Word): boolean =>
    had.every((its) => its.turn !== turn || its.label.number !== label.number)
  const words = [...wordsIn(turns), ...noes]
  const now = words.filter(
    (word) => word.turn === before.length || (noes.includes(word) && isNew(word)),
  )
  const earlier = words.filter((word) => !now.includes(word))
  const standing = standingOf(words, ofTitle)
  const allWith = (label: Label | undefined): readonly Verdict[] =>
    label ? [...all.slice(0, -1), { ...verdict, labels: [label], liked: [] }] : all
  const takenBy = (label?: Label): readonly Word[] =>
    takenBackBy(label ? now.filter((word) => word.label === label) : now, earlier, ofTitle)
  const [takenOff, later, onAll] = [
    (label?: Label) => takenElsewhere(allWith(label)),
    (label?: Label) => saidLater(allWith(label)),
    (label?: Label) => leftOnAll(allWith(label)),
  ]
  const { variation } = readWorkName(nameHeard(verdict))
  const own = all.filter((its) => knownBy(its) === known)
  const isLater = (other: HeardVersion): boolean =>
    own.some(
      (its) =>
        nameHeard(its) === other.of &&
        its.digest === other.digest &&
        isMadeAfter(versionMade(its), versionMade(verdict)),
    )
  // What they call fine in one version is off for the piece, and stands for what is made from another
  // one until they say so of that too. So all counts here that they did not take back of the very
  // version that they had said it of.
  const isOnEarlier = (label: Label): boolean => {
    const there = new Set(
      byWork(own).flatMap((its) => standingOf(wordsIn(its)).map((word) => word.label)),
    )
    const wrong = own.slice(0, -1).map((its) => ({
      ...{ ...its, liked: [] },
      labels: its.labels.filter((each) => each.heard && there.has(each)),
    }))
    return takenElsewhere([...wrong, { ...verdict, labels: [label], liked: [] }]).length > 0
  }
  const open = (): readonly Lesson[] => {
    // Of one variation of a sound nothing is open that they said of another one.
    const isOfOther = ({ versions }: Lesson): boolean => {
      const its = readWorkName(versions.at(-1) ?? '').variation
      return variation !== undefined && its !== undefined && its !== variation
    }
    // What they say in one message of another one that was not made before this, they tell apart themselves.
    const messages = messagesIn(own)
    const isApart = ({ turn }: Lesson): boolean =>
      messages[turn] === messages.at(-1) && !isBehind(versionMade(own[turn]), versionMade(verdict))
    return wrongIn(new Set([known]), own).filter(
      (lesson) => lesson.turn < own.length - 1 && !isOfOther(lesson) && !isApart(lesson),
    )
  }
  const what = spokenOf(verdict)
  // What has its name here is another one where they speak of something in another folder.
  const newest = async (of: string): Promise<string> =>
    (what.elsewhere === undefined ? await here.newest(of, what.kind) : undefined) ?? of
  const nowOff: Back['nowOff'] = async (of, those) => {
    const heard = { of: await newest(of), ...elsewhereIn(verdict) }
    const words = those.map(({ word }) => word)
    return offNow(words, { kind: what.kind, heard, said: ofTitle }, around, here)
  }
  return {
    ...{ takenBy, takenElsewhere: takenOff, later, onAll, open, ofTitle },
    isOnAny: (label) =>
      takenBy(label).length + takenOff(label).length > 0 ||
      later(label).wrong.length + onAll(label).words.length > 0 ||
      isOnEarlier(label),
    isAsSaid: ({ words }) =>
      own.some(({ labels }) =>
        labels.some((its) => its.heard && compared(its.words) === compared(words)),
      ),
    near: (idle, out) =>
      canMean(idle, { of: nameHeard(verdict), open: open(), isLater, out }, around, here),
    left: standing.filter(
      (word) =>
        word.label.heard && word.turn < before.length && now.some((its) => isOnSame(its, word)),
    ),
    stands: (label) => standing.some((word) => word.label === label),
    nowOff,
    turned: async () => {
      const of = nameHeard(verdict)
      if ((await newest(of)) === of) return undefined
      const fines = verdict.labels.filter(({ heard, number }) => !heard && number === undefined)
      const words = once(fines.flatMap(takenBy))
      if (words.length === 0) return undefined
      return {
        ...{ of, words, first: once(words.map(({ turn }) => all[turn].of)) },
        again: await againIn(words, all, verdict.of, here),
        ...(await nowOff(
          of,
          words.map((word) => ({ word })),
        )),
      }
    },
  }
}

/**
 * The calls in which they say some words once more, each of them once and with
 * nothing else in them. An answer to a reel goes to that one, and as a word to what
 * it was cut from where the reel is not here any more or was blind: once it was
 * told what the places of one are, no answer to it counts. `now` is what they speak
 * of just now, for where the version that both are of is gone as well.
 */
async function againIn(
  words: readonly Word[],
  all: readonly Verdict[],
  now: string,
  here: Here,
): Promise<Turned['again']> {
  const those = once(words.map(({ turn }) => all[turn]))
  const asReel = ({ of, reel }: Verdict): HeardVersion => ({ of, digest: reel?.digest })
  const asWork = ({ work, digest }: Verdict): HeardVersion => ({ of: work, digest })
  const isHere = await areHere(
    those.flatMap((its) => [asReel(its), asWork(its)]),
    here,
  )
  const each = those.map((its) => {
    const { kind, of, work, blind, said } = its
    const isAsked = kind === 'reel' && !blind && isHere(of, asReel(its))
    const sent = words.filter(({ turn }) => all[turn] === its)
    const places = isAsked ? sent.flatMap(({ label }) => label.number ?? []) : []
    // All that they said can be kept behind a code that was sent alone.
    const isAllSaid = ({ label: { code, words } }: Word): boolean =>
      said !== undefined && words === `${code}: ${said}`
    const entries = sent.flatMap((word) => {
      const { number, code = '', words } = word.label
      if (number === undefined) return isAllSaid(word) ? code : words
      const part = partNamed(word)
      return isAsked ? [] : part === undefined ? code : `${code}: ${part}`
    })
    return {
      ...{ of: isAsked ? of : isHere(work, asWork(its)) ? nameHeard(its) : now, places, entries },
      ...(sent.some(isAllSaid) && { said }),
    }
  })
  return together(each, ({ of, said }) => [JSON.stringify([of, said])]).map((same) => {
    const [{ of, said }] = same
    const yes = once(same.flatMap((its) => its.places))
    const wrong = once(same.flatMap((its) => its.entries))
    return {
      of,
      ...(yes.length > 0 && { yes }),
      ...(wrong.length > 0 && { wrong }),
      ...(said !== undefined && { said }),
    }
  })
}
