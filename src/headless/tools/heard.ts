// What a person said of one thing that was made. A report on it ends with that
// in a line, so that nobody asks them to listen to what they have heard, and
// whoever asks for it alone is told all of it.

import { cutFromIn, readReel, reelKnown, type ReelRecord } from '../listening/kept'
import { onWhat } from '../listening/labels'
import {
  blindSoFar,
  onBlindReels,
  onReel,
  openIn,
  reelIn,
  reelOf,
  unheldIn,
} from '../listening/reel-answers'
import { deniedAt, deniedIn, fineBandsIn, noToIn } from '../listening/said-no'
import { isElsewhere, kindSaid, spokenOf } from '../listening/spoken-of'
import { isOnSame, once, standingOf } from '../listening/standing'
import {
  byWork,
  digestIn,
  isUnseen,
  type Label,
  likedIn,
  scoreOf,
  type Verdict,
  verdictsRead,
  wordsIn,
} from '../listening/verdicts'
import { areHere, type Here, hereIn, whose, withTheirFolders } from '../listening/whose'
import { listed } from '../names'
import { type WordsOptions } from '../report'
import { listedShort } from '../report/say'
import { counted, lengthQuoted, quoted, quotedUpTo } from '../say'
import { type ToolHost } from './host'
import { type Records } from './records'
import { closedLines, leftLine, sendAgainSaid, toldLine, unknownPlaces } from './say-verdict'
import { type Heard } from './take-verdict'
import { type KeptWork, readWorkName, type Works } from './works'

/** The day on which something was said. */
const dayOf = ({ when }: Verdict): string => when.slice(0, 10)

// --- What is on it --------------------------------------------------------------------------------

/**
 * Of all verdicts those that are on this very thing, in the order in which they
 * were said: a name can be that of another one by now. Those on a piece are also
 * those on a reel that was cut from it, and on one variation of a sound.
 */
export async function saidOf(
  work: KeptWork,
  verdicts: readonly Verdict[],
  records: Records,
): Promise<readonly Verdict[]> {
  if (work.kind !== 'reel') {
    const digest = digestIn(work)
    return verdicts.filter((its) => its.work === work.name && its.digest === digest)
  }
  const plain = reelIn(work)
  if (plain) return onReel(work.name, plain, verdicts)
  const truth = await truthOf(work, records)
  return onReel(work.name, truth && reelOf(truth), verdicts)
}

/**
 * Of all verdicts those that are on a version of something here. What they say is
 * kept by the person and what is made by a folder, so another piece in another
 * folder can have its title, and a sound can have had its name here before it.
 */
export async function saidOfVersions(
  name: string,
  verdicts: readonly Verdict[],
  works: Pick<Works, 'all' | 'open' | 'mark'>,
): Promise<readonly Verdict[]> {
  const title = readWorkName(name).name
  const isOwn = (its: Verdict): boolean =>
    kindSaid(its) !== 'file' && readWorkName(its.work).name === title
  const own = verdicts.filter(isOwn)
  if (own.length === 0) return own
  const found = await works.open(name).catch(() => undefined)
  // Of what cannot be opened nobody knows the kind, and it is taken for what they spoke of.
  const kind = found && 'work' in found ? found.work.kind : undefined
  return (await whose(withTheirFolders(own, verdicts), hereIn(works), name)).filter(
    (its) => isOwn(its) && !isElsewhere(its) && [undefined, spokenOf(its).kind].includes(kind),
  )
}

/** What the places of a blind reel are. Undefined where nobody knows any more. */
const truthOf = async (work: KeptWork, records: Records) =>
  (await reelKnown(records, work)).record?.truth

// --- In one line -----------------------------------------------------------------------------------

/** How long that line is at most, in characters: as much as the longest report there is has room for. */
const LONGEST_LINE = 320
/** How much of their words is in it, in characters: at most, and at least where there is more to tell than there is room for. */
const LONGEST_SAID = 160
const LEAST_SAID = 80
/** How many of the things they named are in it, of each kind. */
const NAMED = 3

/**
 * What the report on something is told with: how often the one who listens heard
 * what reports before it said, what of `its` report they said is fine in any of
 * its versions, and what they said of this very thing. A stretch has no `its`,
 * since its times are counted from where it begins. `unread` is there where not
 * all that they said can be read: the line on it, for whoever answers.
 */
export async function toldBefore(
  name: string,
  { works, records }: Pick<ToolHost, 'works' | 'records'>,
  its?: Pick<KeptWork, 'report' | 'variations'>,
): Promise<
  Pick<WordsOptions, 'score' | 'heard' | 'saidNo' | 'saidOfNotes' | 'codesSaid' | 'fineBands'> & {
    readonly unread?: readonly string[]
  }
> {
  const { its: all, unread } = await verdictsRead({ records })
  const before = {
    ...(unread.length > 0 && { unread }),
    score: scoreOf(all),
    ...(its && fineBefore(name, its, await saidOfVersions(name, all, works))),
  }
  const isSpokenOf = all.some(
    ({ of, work, reel }) => [of, work, reel?.of].includes(name) || name.startsWith(`${of}-`),
  )
  if (!records || !isSpokenOf) return before
  const found = await works.open(name).catch(() => undefined)
  if (!found || !('work' in found)) return before
  const said = await saidOf(found.work, all, records)
  return { ...before, heard: heardLine(name, found.work, said), ...byCode(said) }
}

/** The codes they spoke of, and whose notes they said fit or do not fit, of those in a recording, which nothing here can read. */
function byCode(all: readonly Verdict[]): Pick<WordsOptions, 'saidOfNotes' | 'codesSaid'> {
  const labels = byWork(all)
    .flatMap((turns) => standingOf(wordsIn(turns)))
    .map(({ label }) => label)
  return {
    saidOfNotes: labels.filter(({ code }) => code === 'recorded_notes').map(({ about }) => about),
    codesSaid: labels.flatMap(({ code }) => code ?? []),
  }
}

/** What of a report they said is fine, with the version they said it of: all of it, or some of its times or its bands. Nothing where that is none of it. */
function fineBefore(
  name: string,
  { report, variations }: Pick<KeptWork, 'report' | 'variations'>,
  all: readonly Verdict[],
): Pick<WordsOptions, 'saidNo' | 'fineBands'> {
  // Of several variations the report is of the first.
  const noTo = noToIn(variations > 1 ? `${name}-1` : name, report, all)
  const noes = new Map(
    [...report.problems, ...report.remarks].flatMap((claim) => {
      const at = new Map(deniedAt(claim, noTo).map((no) => [no.at, no.of] as const))
      const of = deniedIn(claim, noTo, report)
      return of === undefined && at.size === 0 ? [] : [[claim, { of, at }] as const]
    }),
  )
  const fineBands = report.remarks.flatMap((claim) => fineBandsIn(claim, noTo, report))
  return {
    ...(noes.size > 0 && {
      saidNo: (its, at) => (at ? noes.get(its)?.at.get(at) : noes.get(its)?.of),
    }),
    ...(fineBands.length > 0 && { fineBands }),
  }
}

/** What they said of something by this name, or that they heard it in part. Undefined where they heard nothing of it. */
function heardLine(name: string, work: KeptWork, all: readonly Verdict[]): string | undefined {
  const own = all.filter(({ of }) => of === name)
  if (own.length > 0) return ownLine(name, own, all)
  const last = all
    .filter(({ of, reel }) => name === work.name || of === work.name || reel?.of === name)
    .at(-1)
  if (!last) return undefined
  const what = `${last.kind === 'reel' ? 'places of this, last in ' : ''}${last.of}`
  return `The person heard ${what} on ${dayOf(last)}, and said nothing of ${name} itself yet. ${askFor(work.name)}`
}

const askFor = (name: string): string =>
  `keep_verdict ${JSON.stringify({ of: name })} tells all they said.`

function ownLine(name: string, own: readonly Verdict[], all: readonly Verdict[]): string {
  const last = own.filter(({ said }) => said !== undefined).at(-1) ?? own[own.length - 1]
  const { said } = last
  const heard = `The person heard this on ${dayOf(last)}`
  const rest = askFor(name)
  const { wrong, fine } = standingIn(own, all)
  const liked = likedIn(own).flatMap(({ sound, words = sound }) => words ?? [])
  const lists: readonly (readonly [what: string, those: readonly string[]])[] = [
    ['Wrong:', wrong],
    ['They liked', liked.map(quoted)],
    ['Fine:', fine],
  ]
  const around = said === undefined ? '. ' : ' and said "...". '
  const least = Math.min(LEAST_SAID, lengthQuoted(said ?? ''))
  let room = LONGEST_LINE - heard.length - around.length - rest.length
  const told: string[] = []
  for (const [what, those] of lists) {
    const clause = waysToTell(those)
      .map((way) => `${what} ${way}.`)
      .find(({ length }) => length + 1 <= room - least)
    if (clause === undefined) continue
    told.push(clause)
    room -= clause.length + 1
  }
  const words =
    said === undefined ? '' : ` and said ${quotedUpTo(said, Math.min(LONGEST_SAID, room))}`
  return [`${heard}${words}.`, ...told, rest].join(' ')
}

/** A list in one line, each way shorter than the one before: with fewer of them and the others counted, and at last with nothing but how many there are. */
function waysToTell(those: readonly string[]): string[] {
  if (those.length === 0) return []
  const fewer = [...those.keys()].slice(1, NAMED + 1).reverse()
  return [
    listedShort(those, NAMED),
    ...fewer.map((most) => listed([...those.slice(0, most), `${those.length - most} more`])),
    counted(those.length, 'thing'),
  ]
}

/** What still stands of what they said of something by its own name: what was wrong, and which codes of a report were not. */
function standingIn(
  own: readonly Verdict[],
  all: readonly Verdict[],
): { readonly wrong: readonly string[]; readonly fine: readonly string[] } {
  const standing = byWork(all).flatMap((turns) => standingOf(wordsIn(turns)))
  const theirs = standing.filter(({ turn }) => own.includes(all[turn]))
  const labels = theirs.map(({ label }) => label)
  // What they heard in another variation of a sound is no word on this one.
  const words = standing.filter((word) => theirs.some((its) => isOnSame(its, word)))
  const isHeard = ({ code, about }: Label): boolean =>
    words.some(
      ({ label: its }) =>
        its.heard &&
        its.code === code &&
        (its.about === undefined || about === undefined || its.about === about),
    )
  return {
    wrong: once(
      labels
        .filter(({ heard }) => heard)
        .map((label) => (isUnseen(label) ? quoted(label.words) : onWhat(label))),
    ),
    fine: once(
      labels.filter((label) => !label.heard && !isUnseen(label) && !isHeard(label)).map(onWhat),
    ),
  }
}

// --- All of it --------------------------------------------------------------------------------------

/**
 * Everything that was said of something so far, each time by itself and in their
 * own words. Nothing where nothing was. `all` is what was said of the work, and
 * of one variation of it that is what has the number of that one, or is on a reel
 * that was cut from it.
 */
export function soFarLines({ work, name }: Heard, all: readonly Verdict[]): string[] {
  const its = name === work.name ? all : all.filter(({ of, reel }) => [of, reel?.of].includes(name))
  if (its.length === 0) return []
  const lines = its.map((each, n) => {
    const on = each.of === name ? '' : `, of ${each.of}`
    return `- ${dayOf(each)}${on}: ${wholeOf(asSpoken(each, its.slice(0, n)))}`
  })
  return [`What they said of ${name} so far, the newest first:`, ...lines.reverse()]
}

/**
 * A verdict with nothing but what was said in that call. The one with the last
 * answer to a blind reel has the words of the calls before it as well, held
 * against what each place was.
 */
function asSpoken(verdict: Verdict, before: readonly Verdict[]): Verdict {
  const { of, blind, reel, labels } = verdict
  if (!blind || !reel || reel.isTold) return verdict
  const earlier = onReel(of, reel, before).flatMap((its) => its.labels.map(({ words }) => words))
  return { ...verdict, labels: labels.filter(({ words }) => !earlier.includes(words)) }
}

/**
 * What there still is to send for a reel that was spoken of: an answer to each
 * place that is open, and none to a blind one once it was told what they were.
 */
export async function leftLines(
  work: KeptWork,
  before: readonly Verdict[],
  records: Records,
  here: Here,
): Promise<string[]> {
  const its = readReel(work)
  if (!its) return []
  const { of, blind, places } = its
  if (!blind) return [leftLine(openIn(places, before))]
  const { record, unread } = await reelKnown(records, work)
  if (!record?.truth) return [unknownPlaces(unread)]
  const { reel, earlier, isTold } = blindSoFar(work.name, record.truth, before)
  if (isTold) {
    const { digest } = cutFromIn(its)
    const isHere = await areHere([{ of, digest }], here)
    return [toldLine(isHere(of, { digest }) ? of : undefined)]
  }
  const [now] = onBlindReels([...earlier, { of: work.name, reel, blind: [] }])
  const again = toSendAgain(work.name, record, before)
  return [...again.map((why) => `Not all of that counts yet: ${why}`), ...closedLines(now, false)]
}

/**
 * Why some of what they answered of a blind reel does not count, though it can be
 * read what its places were: it could not be when they did. Nothing where that is
 * so of none of it, or where it was told by now what each place was.
 */
export function toSendAgain(
  name: string,
  { truth, when }: ReelRecord,
  own: readonly Verdict[],
): string[] {
  // What was said before this one was made is of another one that had its name.
  const answers = unheldIn(own.filter((its) => its.when >= when))
  return answers.size === 0 || !truth || blindSoFar(name, truth, own).isTold
    ? []
    : [sendAgainSaid(name, answers)]
}

const written = (words: string): string => JSON.stringify(words)

/** What they said in one breath, with nothing of it cut short and nothing of what is not told yet. */
function wholeOf({ said, liked = [], labels, blind, unsure = [], chosen }: Verdict): string {
  // An answer to a place of a reel has what was asked for its words.
  const isAnswer = ({ number }: Label): boolean => number !== undefined && !blind
  const words = (heard: boolean): string[] =>
    once(
      labels.flatMap((label) =>
        label.heard === heard && !isAnswer(label) ? [written(label.words)] : [],
      ),
    )
  const places = (heard: boolean): string[] =>
    blind
      ? blind.flatMap((its) => (its.heard === heard ? [String(its.number)] : []))
      : labels.flatMap((label) =>
          label.heard === heard && isAnswer(label) ? [placeSaid(label)] : [],
        )
  const sounds = (isLiked: boolean): string[] =>
    (chosen?.sounds ?? []).flatMap((its) =>
      its.liked === isLiked
        ? [
            `${its.number}, ${written(its.name)}${its.words === undefined ? '' : ` (${written(its.words)})`}`,
          ]
        : [],
    )
  const as = chosen ? ` as ${chosen.as}` : ''
  const lines: readonly (readonly [what: string, those: readonly string[]])[] = [
    [`They liked${as}`, sounds(true)],
    [`They did not like${as}`, sounds(false)],
    ['They liked', liked.map(written)],
    ['Wrong', words(true)],
    ['Fine', words(false)],
    ['Yes at', places(true)],
    ['No at', places(false)],
    ['They could not tell at', unsure.map(String)],
  ]
  return [
    ...(said === undefined ? [] : [written(said)]),
    ...lines.flatMap(([what, those]) =>
      those.length > 0 ? [`${what}: ${those.join('; ')}.`] : [],
    ),
  ].join(' ')
}

/** A place of a reel with what it asked about. */
const placeSaid = ({ number, code, about }: Label): string =>
  code === undefined ? String(number) : `${number} (${onWhat({ code, about })})`
