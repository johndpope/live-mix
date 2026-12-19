// The tool that keeps what a person said of what they heard, and tells what has
// come of all they said so far. A call is read whole before any of it is kept:
// where a part of it is wrong nothing is, and all that is wrong is told at once.

import { type JsonObject } from '../../core/json'
import { isId } from '../../library/entry'
import { readTrial, reelKnown } from '../listening/kept'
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
import { isElsewhere } from '../listening/spoken-of'
import {
  digestIn,
  keptVerdicts,
  notLikedIn,
  tallyOf,
  type Verdict,
  verdictsIn,
  verdictsRead,
  writeVerdict,
} from '../listening/verdicts'
import { areHere, type Here, hereIn, type IsHere, whose } from '../listening/whose'
import { listed, nearestNames } from '../names'
import { listedShort } from '../report/say'
import { quoted } from '../say'
import {
  goneLines,
  goneOfTitle,
  leftLines,
  type OfTitle,
  saidOf,
  saidOfGone,
  saidOfTitle,
  soFarLines,
  soFarOfAll,
  toSendAgain,
} from './heard'
import { type ToolHost } from './host'
import { leftToAsk } from './left-to-ask'
import { KINDS, saidWhole } from './memory-works'
import { isFileName, isPlace } from './named'
import { withMeant } from './names-meant'
import { nowFine } from './now-fine'
import { type Records, type Unread } from './records'
import { rejectedBy, rejectionsRead, type Unit } from './rejected'
import { readRejections, type SaidOfSounds, type WhatIsOut } from './rejections'
import { isTheirs, rejectedList, stillOffered } from './say-rejected'
import { scoreText } from './say-score'
import { anewLine, stillAgainstLines } from './say-verdict'
import { sentOnce } from './sent-twice'
import { soundOf } from './sound-names'
import { stillWrongBefore } from './still-wrong'
import { type Heard, isOfSounds, type Said, type Taken } from './take-verdict'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'
import { fileNamed } from './unmeasured'
import { reelsUnread, unreadSaid } from './unread'
import {
  type KeptWork,
  readWorkName,
  versionName,
  wholeOf,
  type WorkKind,
  type Works,
} from './works'

// --- What is sent -------------------------------------------------------------------------------

/** What a call has in it, with nothing that is empty. */
interface Asked extends Said {
  readonly of?: string
  readonly whole?: SaidOfSounds['whole']
  /** Whether "of" is all that was sent, with no empty list beside it. */
  readonly isAlone: boolean
}

function askedIn(args: JsonObject): Asked {
  const { of = '', said = '', whole, ...lists } = args as Partial<Asked>
  const texts = (name: 'liked' | 'wrong' | 'fine' | 'reject' | 'allow'): string[] => [
    ...new Set((lists[name] ?? []).map((text) => text.trim()).filter((text) => text !== '')),
  ]
  return {
    isAlone: Object.keys(args).length === 1,
    ...(of.trim() !== '' && { of: of.trim() }),
    // Their words are kept as they were said, with every space in them.
    ...(said.trim() !== '' && { said }),
    ...(whole !== undefined && { whole }),
    ...{ liked: texts('liked'), wrong: texts('wrong'), fine: texts('fine') },
    ...{ yes: lists.yes ?? [], no: lists.no ?? [], unsure: [...new Set(lists.unsure)] },
    ...{ reject: texts('reject'), allow: texts('allow') },
  }
}

/** Whether something is said of what they heard. */
const isOfWork = ({ said, liked, wrong, fine, yes, no, unsure }: Asked): boolean =>
  said !== undefined || [liked, wrong, fine, yes, no, unsure].some((list) => list.length > 0)

// --- What they heard ------------------------------------------------------------------------------

const NOT_MADE =
  '"of" is something that was made here, by its name, such as "harbour-at-six@2". A file and a sound of the library are none of these: "reject" takes a sound that is not to be offered again.'

/**
 * What was made here by its name, where it is asked for by the place of its file:
 * an answer gives both. Any other file stays what it is. A copy somewhere else
 * can be another sound by now.
 */
async function nameOfIts(asked: string, works: Works): Promise<string> {
  const name = fileNamed(asked)
  const found = name === undefined ? undefined : await works.open(name)
  const isIts = found && 'work' in found && found.work.files?.audio.includes(asked)
  return name !== undefined && isIts ? name : asked
}

/** What a name leads to. */
interface Named extends Heard {
  /** Whether it is a title, of which there is one version. */
  readonly isOnly: boolean
  /** Of a title, what there is of it: the newest of each kind that has it. */
  readonly all?: readonly KeptWork[]
  /** Why nothing can be kept of it: it can mean more than one thing. */
  readonly several?: string
}

/** What a name means, or a sentence on why it means nothing here. */
async function heardAs(of: string, works: Works): Promise<Named | string> {
  const asked = await nameOfIts(of, works)
  const opened = await works.open(asked)
  // Nobody has heard a draft, so a title that leads to one is that of what was made under it.
  const isTitle = 'draft' in opened && readWorkName(asked).version === undefined
  const [made] = isTitle ? await madeAs(asked, works) : []
  const found = made ? { work: made } : opened
  if ('draft' in found) {
    return `${found.draft.name} is a draft, which nobody has heard. Make it, and keep what they say of the version it becomes.`
  }
  if ('wrong' in found) {
    if (isPlace(asked) || isFileName(asked) || isId(asked)) return NOT_MADE
    // What they turned down is told of as well: they heard it, and can have more to say of it.
    const near = found.near.filter((name) => canBeMeant(asked, name))
    return saidWhole(await withMeant(asked, { ...found, near }, works))
  }
  const { work } = found
  const { version, variation } = readWorkName(asked, work.kind)
  if (version === undefined) {
    const { all, said } = await severalOf(asked, work, works)
    const several = said === undefined ? {} : { several: `${said}. Say which one they heard.` }
    return { ...{ work, name: work.name, isOnly: true, all }, ...several }
  }
  return variation !== undefined && work.variations > 1
    ? { work, name: `${work.name}-${variation}`, variation, isOnly: false }
    : { work, name: work.name, isOnly: false }
}

/** What the name of a reel or a trial begins with. That of anything else does not say what it is. */
const answeredAs = (name: string): string | undefined => /^(?:reel|trial)-of-/.exec(name)?.[0]

/**
 * Whether one name can be meant by another one. Where none is spelled like it
 * the nearest are any that there are, and nobody means a trial by a piece.
 */
const canBeMeant = (asked: string, name: string): boolean =>
  answeredAs(asked) === answeredAs(name) || nearestNames(asked, [name]).length > 0

/** What was made under a title, the newest of each kind. Where two kinds have it, one has a number behind it in its name. */
const madeAs = async (title: string, works: Works): Promise<KeptWork[]> =>
  (await Promise.all(KINDS.map((kind) => works.newest({ kind, title })))).filter(
    (each) => each !== undefined,
  )

/** What a name with no version can mean, the newest of each kind, and that in words where it is more than the one thing it leads to. */
async function severalOf(
  asked: string,
  work: KeptWork,
  works: Works,
): Promise<{ readonly all: readonly KeptWork[]; readonly said?: string }> {
  const all = await works.all()
  const versionsOf = (its: KeptWork): string[] => {
    const { name } = readWorkName(its.name)
    const { versions = [] } = all.find((each) => each.name === name) ?? {}
    return [...versions].reverse().map((each) => versionName(name, each))
  }
  const kinds = [work, ...(await madeAs(asked, works)).filter(({ kind }) => kind !== work.kind)]
  if (kinds.length > 1) {
    const each = kinds.map((its) => `a ${its.kind}, ${listedShort(versionsOf(its))}`)
    const said = `${quoted(asked)} can be ${each.slice(0, -1).join(', ')}, or ${each.at(-1)}`
    return { all: kinds, said }
  }
  const names = versionsOf(work)
  if (names.length < 2) return { all: kinds }
  const { name } = readWorkName(work.name)
  return { all: kinds, said: `"${name}" has several versions: ${listedShort(names)}` }
}

// --- Kept --------------------------------------------------------------------------------------------

/** What there is to send for each kind of thing. */
const TO_SEND: Readonly<Partial<Record<WorkKind, string>>> = {
  reel: 'Send the numbers of its places in "yes" and "no", those they cannot tell in "unsure", and their words in "said".',
  trial:
    'Send what they liked by its number in "liked", what they did not in "wrong", and their words in "said".',
}
const TO_SEND_ELSE =
  'Send their words in "said", what was wrong in "wrong" and what they liked in "liked".'

const toSend = ({ kind }: KeptWork): string => TO_SEND[kind] ?? TO_SEND_ELSE

// --- Read again -------------------------------------------------------------------------------------

/** All that they ever said, as it was kept and beside this folder, and what of it cannot be read. */
interface AllSaid {
  readonly kept: readonly Verdict[]
  readonly before: readonly Verdict[]
  readonly unread: readonly string[]
}

/** What a name leads to of all that they said. */
interface Read {
  /** What has its title, one of each kind. */
  readonly works: readonly OfTitle[]
  /** Whether that is a title, which means all of its versions alike. */
  readonly isTitle: boolean
  /** What they said of those. */
  readonly said: readonly Verdict[]
  /** What is here by that name and nothing was said of. */
  readonly unsaid: readonly string[]
}

/** What stands of all that has one title, and then what they said of each version of it. */
async function readTitle(
  { works, isTitle, said, unsaid }: Read,
  { kept, unread }: AllSaid,
  here: Here,
): Promise<readonly string[]> {
  const open = await Promise.all(works.map((each) => stillWrongBefore(each, kept, here, isTitle)))
  const above = [
    ...unread,
    ...(unsaid.length > 0 ? [`Nothing was said of ${listed(unsaid)} yet.`] : []),
    ...open.flat(),
  ]
  const title = readWorkName(works[0].name).name
  return [
    ...above,
    ...soFarOfAll(title, said, await workHere(said, here), { before: above, unsaid }),
  ]
}

/** Whether what each of some verdicts is on is in this folder. */
const workHere = (all: readonly Verdict[], here: Here): Promise<IsHere> =>
  areHere(
    all.map(({ work: of, digest }) => ({ of, digest })),
    here,
  )

/**
 * All that they said of something, for a call that says nothing of it itself, and
 * nothing where they did not. By a title it is what stands of that, and then what
 * they said of each of its versions. By a version it is what they said of that
 * one, and below that of another one that had its number before. By one of which
 * they said nothing it is what the title tells: whoever asks on another day does
 * not know of which one they did.
 */
async function readAgain(
  { work, name, all, several }: Named,
  its: AllSaid,
  records: Records,
  here: Here,
): Promise<readonly string[]> {
  const { kept, before, unread } = its
  const own = await saidOf(work, before, records)
  const soFar = soFarLines({ work, name }, own)
  const works = all ?? [work]
  const ofTitle = saidOfTitle(works, before)
  const gone = all ? [] : saidOfGone(name, before, own)
  const below = goneLines(name, gone, await workHere(gone, here))
  const isAlone = all
    ? several === undefined && ofTitle.every((its) => own.includes(its))
    : soFar.length > 0
  if (isAlone || ofTitle.length + gone.length === 0) {
    if (several !== undefined || soFar.length + unread.length === 0) return []
    const open = all ? await stillWrongBefore(work, kept, here, true) : []
    const left = work.kind === 'reel' ? await leftLines(work, own, records, here) : [toSend(work)]
    return [...unread, ...open, ...soFar, ...left, ...below]
  }
  const newest = await Promise.all(
    works.map(async (each) =>
      (await saidOf(each, before, records)).length > 0 ? [] : [each.name],
    ),
  )
  const read: Read = {
    ...{ works, isTitle: all !== undefined, unsaid: all ? newest.flat() : [name] },
    said: ofTitle.filter((each) => !gone.includes(each)),
  }
  return [...(await readTitle(read, its, here)), ...below]
}

/** The same of what is not here any more. What they said of it is there still, and it is read by the same names. */
async function readGone(of: string, its: AllSaid, here: Here): Promise<readonly string[]> {
  const { before, unread } = its
  if (readWorkName(of).version !== undefined) {
    const gone = saidOfGone(of, before)
    const lines = goneLines(of, gone, await workHere(gone, here))
    return lines.length > 0 ? [...unread, ...lines] : readElsewhere(of, its)
  }
  const works = goneOfTitle(of, before)
  const said = saidOfTitle(works, before)
  return works.length > 0
    ? readTitle({ works, isTitle: true, said, unsaid: [] }, its, here)
    : readElsewhere(of, its)
}

/** The same of what they heard in another folder, by the name that it has there. */
function readElsewhere(of: string, { before, unread }: AllSaid): readonly string[] {
  const there = before.filter(isElsewhere).map((its): Verdict => ({ ...its, on: undefined }))
  if (readWorkName(of).version !== undefined) {
    const lines = soFarOfAll(of, saidOfGone(of, there), () => true, { unsaid: [] })
    return lines.length > 0 ? [...unread, `${of} is not in this folder.`, ...lines] : []
  }
  const works = goneOfTitle(of, there)
  if (works.length === 0) return []
  const [{ name }] = works
  // A draft of that title can be here.
  const above = [...unread, `No version of ${name} is in this folder.`]
  const said = saidOfTitle(works, there)
  return [...above, ...soFarOfAll(name, said, () => true, { before: above, unsaid: [] })]
}

/** What is told where they said nothing of it, as far as that can be read: what to send, or why nothing can be kept of it. */
function unspoken(of: string, found: Named | string, unread: readonly string[]): ToolAnswer {
  const told = (name: string, more: string): string =>
    (unread.length > 0 ? [...unread, more] : [`Nothing was said of ${name}. ${more}`]).join('\n')
  // They can have answered a reel that was cut from a file, which this does not look up.
  if (found === NOT_MADE) return refused(found)
  if (typeof found === 'string') return refused(told(quoted(of), found))
  const { name, work, several } = found
  return { text: several === undefined ? told(name, toSend(work)) : told(quoted(of), several) }
}

// --- What is lacking ------------------------------------------------------------------------------

/** What is said where their words come with nothing that they can be kept with. */
const NOT_KEPT =
  '"said" was not kept: it is kept with what they heard, by its name in "of", or as the reason of a "reject".'

/** A letter or a digit of any script. What has neither is no word on anything. */
const SAYS_ANYTHING = /[\p{L}\p{N}]/u

/** What a call lacks, whatever there is to be spoken of. */
function lacksIn(asked: Asked, heard: Heard | undefined): string[] {
  const { of, whole, reject } = asked
  // Their words can also be the reason why they do not want a sound.
  const spoken = isOfSounds(asked) ? { ...asked, said: undefined } : asked
  return [
    ...(of === undefined && isOfWork(spoken)
      ? ['"of" is missing: say what they heard by its name, such as "harbour-at-six@2".']
      : []),
    ...(heard && !isOfWork(asked) && !isOfSounds(asked)
      ? [`Nothing was said of ${heard.name}. ${toSend(heard.work)}`]
      : []),
    ...(whole !== undefined && reject.length === 0
      ? ['"whole" says how much goes with what is in "reject", and that is empty.']
      : []),
    ...(['liked', 'wrong'] as const).flatMap((list) =>
      asked[list].every((entry) => SAYS_ANYTHING.test(entry))
        ? []
        : [
            `An entry of "${list}" has no letter and no number in it, so there is nothing to keep of it. Send it in words, or leave it out.`,
          ],
    ),
  ]
}

async function keep(
  asked: Asked,
  host: ToolHost,
  records: Records,
  { signal }: ToolRun,
): Promise<ToolAnswer> {
  const { of, said, reject, whole, allow, isAlone } = asked
  const when = new Date().toISOString()
  const missed: Unread[] = []
  const kept = await verdictsIn(records, (each) => missed.push(each))
  const unread = unreadSaid('verdicts', missed)
  const here = hereIn(host.works)
  const before = await whose(kept, here)
  const found = of === undefined ? undefined : await heardAs(of, host.works)
  const isAsking = !isOfWork(asked) && !isOfSounds(asked) && whole === undefined
  if (of !== undefined && found !== undefined && isAsking) {
    const told =
      typeof found === 'string'
        ? await readGone(of, { kept, before, unread }, here)
        : await readAgain(found, { kept, before, unread }, records, here)
    if (told.length > 0) return { text: told.join('\n') }
    // With empty lists beside it the call was to keep something, and was sent before anything stood in them.
    if (isAlone) return unspoken(of, found, unread)
  }
  // Why nothing can be kept of what the name leads to.
  const lost = typeof found === 'string' ? found : found?.several
  const heard = typeof found === 'string' || lost !== undefined ? undefined : found
  const { works, workers, library, hearFile } = host
  const around = {
    ...{ works, workers, library, hearFile, signal, records },
    ...{ here, before, missed: missed.length, when },
  }
  const sent = heard && isOfWork(asked) ? await sentOnce(heard, asked, around) : undefined
  // A number and a name are first of what they heard, and mean nothing where that was not found.
  const [never, again] = lost === undefined ? [reject, allow] : [[], []]
  // What else they said can speak against a rejection, and has to be sent again with it.
  const { liked, wrong: against, fine, yes, no, unsure } = asked
  const more = Object.entries({ wrong: against, fine, yes, no, unsure }).filter(
    ([, list]) => list.length > 0,
  )
  const sounds = await readRejections(
    {
      ...(liked.length > 0 && { liked }),
      ...(more.length > 0 && { more: Object.fromEntries(more) as JsonObject }),
      ...(never.length > 0 && { reject: never, ...(whole !== undefined && { whole }) }),
      ...(again.length > 0 && { allow: again }),
      ...(heard && { of: heard.work }),
      ...(said !== undefined && { said }),
      when,
    },
    host,
  )
  const wrong = new Set([
    ...lacksIn(asked, heard),
    ...(lost === undefined ? [] : [lost]),
    ...(sent?.taken.wrong ?? []),
    ...('wrong' in sounds ? sounds.wrong : []),
  ])
  if (wrong.size > 0 || 'wrong' in sounds) {
    return refused(['Nothing was kept:', ...[...wrong].map((each) => `- ${each}`)].join('\n'))
  }

  // Sent again after an error, a rejection takes the place of the one before. A verdict can be one more.
  const saidOfSounds = [...sounds.said, ...(await sounds.keep())]
  if (!heard || !sent) {
    // What they reject has their words as its reason. What they allow again has none.
    const isLost = said !== undefined && reject.length === 0
    const still = await stillAgainst(sounds.again, host, records)
    // Of what is offered again it is told what they said against it in a trial.
    const unknown = allow.length > 0 ? unread : []
    const lines = [...saidOfSounds, ...unknown, ...still, ...(isLost ? [NOT_KEPT] : [])]
    return { text: lines.join('\n') }
  }
  const { work, name, isOnly } = heard
  const { verdict, taken, isAgain } = sent
  if (!isAgain) await writeVerdict(records, work, verdict)
  const lines = await linesOf(taken, records)
  const { cutFrom } = taken
  const what = [
    `Kept for ${name}`,
    ...(isOnly ? ['the only version there is'] : []),
    ...(cutFrom ? [`which was cut from ${cutFrom.name}`] : []),
  ].join(', ')
  const gone =
    cutFrom && !cutFrom.isHere ? ' No report of that is here, so none is kept beside it.' : ''
  const anew = cutFrom?.isAnew ? [anewLine(cutFrom.name)] : []
  // What was said just now counts as well: they can like it in the same breath.
  const still = await stillAgainst(sounds.again, host, records)
  const all = [`${what}.${gone}`, ...anew, ...unread, ...lines, ...saidOfSounds, ...still]
  return { text: all.join('\n') }
}

/**
 * What they said in trials against what is offered again. That is no rejection
 * and is not lifted with one: it stays until they say something else of it.
 */
async function stillAgainst(
  again: readonly WhatIsOut[] = [],
  host: ToolHost,
  records: Records,
): Promise<readonly string[]> {
  if (again.length === 0) return []
  const { works, library } = host
  const units = again.map((unit) => ({ ...unit, why: '', when: '' }))
  const offered = rejectedBy(units, library)
  const all = await whose(await verdictsIn(records), hereIn(works))
  const trials = await Promise.all(
    notLikedIn(all).map(async ({ sounds, digest, ...its }) => {
      const { of, isElsewhere } = its
      const found = await works.open(of).catch(() => undefined)
      const work = found && 'work' in found ? found.work : undefined
      const trial = work && digestIn(work) === digest ? readTrial(work) : undefined
      const numbers = await Promise.all(
        sounds.map(async (choice) => {
          const { number } = choice
          // The trial knows what was in a file, which can be somewhere else by now.
          const heard = trial?.sounds.find((each) => each.number === number) ?? choice
          const its = await soundOf(heard, host)
          // What was made in another folder is not what has its name here.
          const isAnother = ({ digest }: Unit): boolean =>
            Boolean(isElsewhere) && digest !== undefined
          const found = offered.anywhere(its.entry ?? its)
          return found.some((each) => !isAnother(each)) ? [number] : []
        }),
      )
      return { ...its, numbers: numbers.flat(), isHere: trial !== undefined }
    }),
  )
  return stillAgainstLines(trials.filter(({ numbers }) => numbers.length > 0))
}

/** What there is to say of what was kept. Where that is known only now, what the words come to by it is kept as well. */
async function linesOf({ lines, whenKept }: Taken, records: Records): Promise<readonly string[]> {
  if (!whenKept) return lines
  const all = await keptVerdicts(records)
  const told = await whenKept([...all.values()])
  for (const [name, verdict] of all) {
    const labels = told?.held?.get(verdict)
    if (labels) {
      await records.keep('verdicts', name, { ...verdict, labels } as unknown as JsonObject)
    }
  }
  return told?.lines ?? lines
}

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

async function score(host: ToolHost, records: Records): Promise<ToolAnswer> {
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

// --- The tool --------------------------------------------------------------------------------------

const NOWHERE =
  'Nothing that a person says can be kept here, so nothing was. Tell them so, and go by what they said for as long as this talk lasts.'

const names = { type: 'array', items: { type: 'string' } } as const
const numbers = { type: 'array', items: { type: 'integer' } } as const

export const keepVerdict: HeadlessTool = {
  name: 'keep_verdict',
  title: 'Keep what a person said',
  description: [
    'Keeps what a person says of something made here. Call it each time:',
    '{"of":"harbour-at-six@2","said":"nice, but late claps","liked":["the bass"],"wrong":["timing: late claps"]}',
    '"of" alone tells what they said of that, {} all they said and what came of it.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      of: {
        type: 'string',
        description:
          'What they heard: harbour-at-six@2, reel-of-harbour-at-six@1, trial-of-chords@1.',
      },
      said: { type: 'string', description: 'Their own words.' },
      liked: { ...names, description: 'Words, or in a trial numbers: "5: but dark".' },
      wrong: { ...names, description: 'Report codes, words, or numbers in a trial.' },
      fine: { ...names, description: 'Codes they did not hear, or words taken back.' },
      yes: { ...numbers, description: 'Places of a reel.' },
      no: { ...numbers, description: 'Places of a reel.' },
      unsure: { ...numbers, description: 'Where they cannot tell.' },
      reject: { ...names, description: 'Sounds not to offer: numbers in a trial, ids, names.' },
      whole: {
        type: 'string',
        enum: ['series', 'folder', 'instrument'],
        description: 'Rejects all of that too.',
      },
      allow: { ...names, description: 'Sounds to offer again.' },
    },
    additionalProperties: false,
  },
  reach: 'write',
  run: (args, host, run) => {
    const { records } = host
    if (!records) return Promise.resolve(refused(NOWHERE))
    const asked = askedIn(args)
    const isEmpty =
      asked.of === undefined && asked.whole === undefined && !isOfWork(asked) && !isOfSounds(asked)
    return isEmpty ? score(host, records) : keep(asked, host, records, run)
  },
}
