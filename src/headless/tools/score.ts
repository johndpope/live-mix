// All that a person ever said, counted and told: what `keep_verdict` answers to a
// call that says nothing.

import { type JsonObject } from '../../core/json'
import { reelKnown } from '../listening/kept'
import {
  heardIn,
  type Lesson,
  lessonCounts,
  lessonsOf,
  lessonsOfOne,
  settledIn,
  unseenFine,
} from '../listening/lessons'
import { unheldIn } from '../listening/reel-answers'
import { type HowOff, lessonStanding, MOST_SAID } from '../listening/say-lesson'
import { tallyOf } from '../listening/tally'
import { type Verdict, verdictsRead } from '../listening/verdicts'
import { areHere, type Here, hereIn, whose } from '../listening/whose'
import { saidOf, toSendAgain } from './heard'
import { type ToolHost } from './host'
import { leftToAsk } from './left-to-ask'
import { nowFine } from './now-fine'
import { type Records } from './records'
import { rejectedBy } from './rejected'
import { rejectionsRead } from './rejections-kept'
import { isTheirs, rejectedList, stillOffered } from './say-rejected'
import { scoreText } from './say-score'
import { type ToolAnswer } from './tool'
import { reelsUnread } from './unread'
import { wholeOf } from './works'

/**
 * An answer to a blind reel counts for nothing where it could not be read what its
 * places were. This is the reason, of each reel of which that is still so, and of
 * each of which it can be read by now, so that what they answered is to be sent again.
 */
async function whyNotCounted(
  all: readonly Verdict[],
  { works }: ToolHost,
  records: Records,
): Promise<readonly string[]> {
  const blind = new Set(all.flatMap((its) => (its.blind ? [its.of] : [])))
  const whys = await Promise.all(
    [...blind].map(async (of) => {
      const own = all.filter((its) => its.of === of)
      const isHeld = unheldIn(own).size === 0
      const found = isHeld ? undefined : await works.open(of).catch(() => undefined)
      if (!found || !('work' in found)) return []
      const { record, unread } = await reelKnown(records, found.work)
      return unread ?? (record ? toSendAgain(of, record, own) : [])
    }),
  )
  return whys.flat()
}

/** How each of the lessons that are told is taken off, once they say that it is fine by now. */
async function howOff(lessons: readonly Lesson[], host: ToolHost, here: Here): Promise<HowOff> {
  const all = await Promise.all(
    lessons.slice(0, MOST_SAID).map(async (lesson) => {
      const now = await nowFine({ ...lesson, heard: heardIn(lesson) }, host, here)
      return now ? [[lesson, now] as const] : []
    }),
  )
  return new Map(all.flat())
}

/**
 * The lessons of one work alone of which a version is here. Of one that is not
 * nobody can say here that it is fine, and nothing here is held to it.
 */
async function ofOneHere(verdicts: readonly Verdict[], here: Here): Promise<readonly Lesson[]> {
  const all = await Promise.all(
    lessonsOfOne(verdicts).map(async (lesson) => {
      const own = heardIn(lesson).filter(({ isElsewhere }) => !isElsewhere)
      const newest = await Promise.all(own.map(({ of }) => here.newest(wholeOf(of), lesson.kind)))
      return newest.some((its) => its !== undefined) ? [lesson] : []
    }),
  )
  return all.flat()
}

export async function score(host: ToolHost, records: Records): Promise<ToolAnswer> {
  const { its, unread } = await verdictsRead(host)
  const here = hereIn(host.works)
  const all = await whose(its, here)
  const tally = tallyOf(all)
  // A reel that was thrown away cannot be answered any more, and another one can have its name by now.
  const isThere = await Promise.all(
    tally.waiting.map(async ({ of, digest }) => {
      const found = await host.works.open(of).catch(() => undefined)
      const its = found && 'work' in found ? await saidOf(found.work, all, records) : []
      return found === undefined || its.some(({ reel }) => reel?.digest === digest)
    }),
  )
  const waiting = tally.waiting.filter((_, n) => isThere[n])
  // Nor can what a report said of a version that is not here, and nothing is taken back of one.
  const lessons = [...lessonsOf(all), ...(await ofOneHere(all, here))]
  const isHere = await areHere([...tally.open, ...lessons.flatMap(heardIn)], here)
  const left = await leftToAsk(
    tally.open.filter((each) => isHere(each.of, each)),
    all,
    host,
  )
  const { versions, works, trials, codes, missed, unseen, blind } = tally
  // Their words are for them alone, and a program gets the counts.
  const data = {
    ...{ versions, works, trials, codes: Object.fromEntries(codes) },
    ...{ missed: Object.fromEntries(missed), unseen: Object.fromEntries(unseen), blind },
  }
  const now = await howOff(lessons, host, here)
  const fine = unseenFine(all)
  const complaints = tally.complaints.filter(({ label }) => !label || !fine.labels.has(label))
  const counts = { ...lessonCounts(all), settled: settledIn(all) }
  const standing = lessonStanding(lessons, counts, isHere, now)
  const lost = [...unread, ...reelsUnread(await whyNotCounted(all, host, records))]
  const turnedDown = await rejectionsRead(host)
  const never = await rejectedList(host, turnedDown)
  // What they never want to hear again stands under that, and not under what they liked or did not as well.
  const rejected = rejectedBy(
    turnedDown.its.map(({ rejection }) => rejection).filter(isTheirs),
    host.library,
  )
  const [liked, disliked] = await stillOffered([tally.liked, tally.disliked], rejected, host)
  return {
    text: scoreText(
      { ...tally, waiting, left, liked, disliked, complaints, fineSince: fine.matters },
      never,
      standing,
      lost,
    ),
    data: data as unknown as JsonObject,
  }
}
