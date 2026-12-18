// What was answered of one reel, over all the calls there were: which of its
// places are open, and of a blind one whether it was told what they were. That
// is told once every place has an answer, since what one place was tells what
// another can be.

import { digestOf } from '../tools/records'
import { type KeptWork } from '../tools/works'
import { cutFromIn, readReel, type ReelTruth } from './kept'
import { isHeardUntold } from './questions'
import { type BlindAnswer, type Verdict } from './verdicts'

interface Numbered {
  readonly number: number
}

/**
 * Which reel of its name it is, by what its places are, and by what it was cut
 * from where it says so: one that was thrown away can have had that name before,
 * and one in another folder can have it. Both can ask the same.
 */
export const reelOf = (
  places: readonly Numbered[],
  cutFrom?: string,
): NonNullable<Verdict['reel']> => ({
  digest: digestOf(JSON.stringify(cutFrom === undefined ? places : [cutFrom, places])),
  places: places.map(({ number }) => number),
})

/** The same of what is kept as one. A blind one does not say what its places are, and all else is no reel. */
export function reelIn(work: Pick<KeptWork, 'kind' | 'document'>): Verdict['reel'] {
  const reel = readReel(work)
  return reel && !reel.blind ? reelOf(reel.places, cutFromIn(reel).digest) : undefined
}

/**
 * Of all verdicts those on one reel, and not on another that had its name
 * before. One that does not say which of them it was on is taken for one of
 * these, and all are where nobody knows any more which reel this is.
 */
export const onReel = (
  name: string,
  reel: Verdict['reel'],
  verdicts: readonly Verdict[],
): Verdict[] =>
  verdicts.filter(
    (its) => its.of === name && (!reel || !its.reel || its.reel.digest === reel.digest),
  )

/** The places of a plain reel that have no answer yet, and of which nobody said either that they cannot tell. */
export function openIn(
  places: readonly Numbered[],
  verdicts: readonly Pick<Verdict, 'labels' | 'unsure'>[],
): number[] {
  const has = verdicts.flatMap(({ labels, unsure = [] }) => [
    ...labels.flatMap(({ number }) => number ?? []),
    ...unsure,
  ])
  return places.map(({ number }) => number).filter((number) => !has.includes(number))
}

/** Those of some places of a plain reel that have a yes or a no, and of which nobody said since that they cannot tell. */
export function answeredIn(
  numbers: readonly number[],
  verdicts: readonly Pick<Verdict, 'labels' | 'unsure'>[],
): number[] {
  const has = new Map<number | undefined, boolean>()
  for (const { labels, unsure = [] } of verdicts) {
    for (const { number, aside } of labels) if (!aside) has.set(number, true)
    for (const number of unsure) has.set(number, false)
  }
  return numbers.filter((number) => has.get(number))
}

// --- A blind reel ---------------------------------------------------------------------------------

/** What was answered of one blind reel. */
export interface OnBlindReel {
  readonly of: string
  /** Which reel of that name it is. */
  readonly digest: string
  /** The answer to each place that has one. Undefined where they cannot tell. */
  readonly answers: ReadonlyMap<number, BlindAnswer | undefined>
  /** The places that have none yet. Once there are none of these it is told what each of them was. */
  readonly open: readonly number[]
}

type ToBlindReel = Pick<Verdict, 'of' | 'reel' | 'blind' | 'unsure'>

/** The answers to a blind reel that are in one verdict. */
export const answersOf = ({
  blind = [],
  unsure = [],
}: Pick<ToBlindReel, 'blind' | 'unsure'>): OnBlindReel['answers'] =>
  new Map([
    ...blind.map((answer) => [answer.number, answer] as const),
    ...unsure.map((number) => [number, undefined] as const),
  ])

/**
 * What was answered of each blind reel. A later answer to a place takes the
 * place of the one before. One that came after it was told what they were is
 * none: whoever gave it knew that.
 */
export function onBlindReels(verdicts: readonly ToBlindReel[]): OnBlindReel[] {
  const all = new Map<string, OnBlindReel>()
  for (const { of, reel, blind, unsure } of verdicts) {
    if (!reel || reel.isTold || !blind) continue
    const key = JSON.stringify([of, reel.digest])
    const answers = new Map([...(all.get(key)?.answers ?? []), ...answersOf({ blind, unsure })])
    const open = reel.places.filter((number) => !answers.has(number))
    all.set(key, { of, digest: reel.digest, answers, open })
  }
  return [...all.values()]
}

/** The answers to one blind reel that count, and whether they heard what was spoilt in it. */
export interface CountedReel {
  readonly answers: readonly BlindAnswer[]
  readonly isSpoiltHeard: boolean
}

/**
 * All answers to each blind reel that was told what its places were, which is
 * one of which every place has an answer. A verdict that does not say which reel
 * it was is from when the first call told all of it, so of those it is the first
 * to a place, and all that have one name are taken for one reel.
 */
export function settledReels(verdicts: readonly Verdict[]): (readonly BlindAnswer[])[] {
  const first = new Map<string, Map<string, BlindAnswer>>()
  for (const { of, reel, blind = [] } of verdicts) {
    for (const answer of reel ? [] : blind) {
      const its = first.get(of) ?? new Map<string, BlindAnswer>()
      const place = JSON.stringify(answer.truth)
      if (!answer.aside && !its.has(place)) first.set(of, its.set(place, answer))
    }
  }
  const told = onBlindReels(verdicts).filter(({ open }) => open.length === 0)
  return [...first.values(), ...told.map((each) => each.answers)].map((all) =>
    [...all.values()].flatMap((answer) => answer ?? []),
  )
}

/**
 * Whether it was told what the places of the blind reel were that a verdict is on.
 * One that does not say which reel it was is from when the first call told all of it.
 */
export function isToldIn(
  verdicts: readonly Verdict[],
): (verdict: Pick<Verdict, 'of' | 'reel'>) => boolean {
  const settled = onBlindReels(verdicts).filter(({ open }) => open.length === 0)
  return ({ of, reel }) =>
    !reel || settled.some((its) => its.of === of && its.digest === reel.digest)
}

/** The answers to those that count for what the reports say. */
export const countedReels = (verdicts: readonly Verdict[]): CountedReel[] =>
  settledReels(verdicts).map((answers) => ({
    answers: answers.filter(
      ({ heard, truth }) =>
        (truth?.what !== 'found' || isHeardUntold(truth)) &&
        !(heard && heardBeside(truth).length > 0),
    ),
    isSpoiltHeard: isSpoiltHeard(answers),
  }))

/** What the report says of the seconds that were spoilt and is heard there untold, so that a yes can be about that as well. */
export const heardBeside = ({ saidThere = [] }: Partial<ReelTruth> = {}): readonly string[] =>
  saidThere.filter((code) => isHeardUntold({ code }))

/**
 * Whether they said yes to what was spoilt, and to nothing that it can have been
 * instead. Who did not has shown nothing of the other places by a no to those.
 */
export const isSpoiltHeard = (answers: readonly BlindAnswer[]): boolean =>
  answers.some(
    ({ heard, truth }) => heard && truth?.what === 'spoilt' && heardBeside(truth).length === 0,
  )

/**
 * What was answered of one blind reel while nobody could read what its places
 * were, and is held against none of them: the last of each place, where nothing
 * was answered since. Where they could tell of none there is nothing to count.
 */
export function unheldIn(own: readonly Verdict[]): OnBlindReel['answers'] {
  const last = new Map(
    own.flatMap((its) =>
      [...answersOf(its)].map(([number, answer]) => {
        const isHeld = its.reel !== undefined || answer?.truth !== undefined
        return [number, { answer, isHeld }] as const
      }),
    ),
  )
  const unheld = [...last].flatMap(([number, { answer, isHeld }]) =>
    isHeld ? [] : [[number, answer] as const],
  )
  return new Map(unheld.some(([, answer]) => answer) ? unheld : [])
}

/** Where the answers to a blind reel stand. */
export interface BlindSoFar {
  readonly reel: Verdict['reel']
  /** What was said of this very reel since it is kept which one that is. */
  readonly earlier: readonly Verdict[]
  /** The answers with which it was told what each of its places was. Absent where that was not told yet. */
  readonly told?: OnBlindReel['answers']
}

export function blindSoFar(
  name: string,
  truth: readonly ReelTruth[] | undefined,
  before: readonly Verdict[],
): BlindSoFar {
  const reel = truth && reelOf(truth)
  const earlier = reel ? onReel(name, reel, before).filter((each) => each.reel) : []
  const told =
    toldThen(name, truth ?? [], before) ??
    onBlindReels(earlier).find(({ open }) => open.length === 0)?.answers
  return { reel, earlier, ...(told && { told }) }
}

/**
 * The answers of a reel that was told by a call from before it was kept which
 * one that is: the first with an answer in it did, so the first to a place
 * counts. One that was thrown away can have had its name, and other places.
 */
function toldThen(
  name: string,
  truth: readonly ReelTruth[],
  before: readonly Verdict[],
): OnBlindReel['answers'] | undefined {
  const places = new Set(truth.map((place) => JSON.stringify(place)))
  const own = before.filter(
    ({ of, reel, blind = [] }) =>
      of === name &&
      reel === undefined &&
      blind.length > 0 &&
      blind.every(({ truth: its }) => places.has(JSON.stringify(its))),
  )
  const blind = own.flatMap((its) => its.blind ?? []).filter(({ aside }) => !aside)
  const unsure = own.flatMap((its) => its.unsure ?? [])
  return own.length === 0
    ? undefined
    : new Map([...answersOf({ unsure }), ...answersOf({ blind: blind.reverse() })])
}
