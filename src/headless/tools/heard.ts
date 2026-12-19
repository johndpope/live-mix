// What a person said of one thing that was made. A report on it ends with that
// in a line, so that nobody asks them to listen to what they have heard, and
// whoever asks for it alone is told all of it.

import { confirmedIn, deniedIn, fineBandsIn, noesOf, saidAt } from '../listening/answered'
import { cutFromIn, readReel, reelKnown, type ReelRecord } from '../listening/kept'
import { onWhat } from '../listening/labels'
import {
  blindSoFar,
  isToldIn,
  onBlindReels,
  onReel,
  openIn,
  reelIn,
  reelOf,
  unheldIn,
} from '../listening/reel-answers'
import { blindNoes, saidToIn } from '../listening/said-no'
import { GONE, isElsewhere, kindSaid, nameHeard, spokenOf } from '../listening/spoken-of'
import { compared, isOnSame, once, standingOf } from '../listening/standing'
import { byWork, likedIn, scoreOf, wordsIn } from '../listening/tally'
import {
  type BlindAnswer,
  digestIn,
  isUnseen,
  type Label,
  type Verdict,
  verdictsRead,
} from '../listening/verdicts'
import {
  areHere,
  type Here,
  hereIn,
  type IsHere,
  whose,
  withTheirFolders,
} from '../listening/whose'
import { listed } from '../names'
import { type WordsOptions } from '../report'
import { placeWithin } from '../report/moments'
import { listedShort } from '../report/say'
import { type SaidBefore } from '../report/score'
import { counted, lengthQuoted, quoted, quotedUpTo } from '../say'
import { type ToolHost } from './host'
import { KINDS } from './memory-works'
import { type Records } from './records'
import {
  closedLines,
  leftLine,
  sendAgainSaid,
  settledLines,
  unknownPlaces,
} from './say-reel-verdict'
import { inSeries, type KeptWork, readWorkName, type WorkKind, type Works } from './works'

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
  if (work.kind !== 'reel') return saidOfThis(work, verdicts)
  const plain = reelIn(work)
  if (plain) return onReel(work.name, plain, verdicts)
  const truth = await truthOf(work, records)
  return onReel(work.name, truth && reelOf(truth), verdicts)
}

/** The same of all but a reel, for which nothing has to be looked up. */
function saidOfThis(work: KeptWork, verdicts: readonly Verdict[]): readonly Verdict[] {
  const digest = digestIn(work)
  return verdicts.filter((its) => its.work === work.name && its.digest === digest)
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

/** What was made under one title, by the name of any version of it or by the title alone. */
export type OfTitle = Pick<KeptWork, 'kind' | 'name' | 'title'>

/** By what name they spoke of something of a kind. Of a reel it is its own, and not that of what it was cut from. */
const namedAs = (kind: WorkKind, { of, work }: Verdict): string => (kind === 'reel' ? of : work)

/**
 * Of all verdicts those on what was made here under the titles of some works, in
 * all versions of these and in the reels that were cut from them. Of a reel they
 * are on the reels of its name, and not on what those were cut from.
 */
export function saidOfTitle(
  works: readonly OfTitle[],
  verdicts: readonly Verdict[],
): readonly Verdict[] {
  const isOf = (its: Verdict, { kind, name }: OfTitle): boolean =>
    (kind === 'reel' ? its : spokenOf(its)).kind === kind &&
    inSeries(namedAs(kind, its)).series === inSeries(name).series
  return verdicts.filter((its) => !isElsewhere(its) && works.some((work) => isOf(its, work)))
}

/** What they spoke of by a title of which nothing is here any more: one of each kind that had it. */
export const goneOfTitle = (title: string, verdicts: readonly Verdict[]): readonly OfTitle[] =>
  KINDS.map((kind) => ({ kind, title, name: readWorkName(title, kind).name })).filter((work) =>
    saidOfTitle([work], verdicts).some(
      (its) => readWorkName(namedAs(work.kind, its)).name === work.name,
    ),
  )

/**
 * Of all verdicts those on what had the name of a version and was thrown away.
 * `own` are the ones on what has that name now, where anything has. One that does
 * not say which of the two it is on is an answer to a reel, given once what that
 * was cut from was not there any more.
 */
export const saidOfGone = (
  name: string,
  verdicts: readonly Verdict[],
  own: readonly Verdict[] = [],
): readonly Verdict[] =>
  verdicts.filter(
    (its) =>
      !isElsewhere(its) && [its.of, its.work, its.reel?.of].includes(name) && !own.includes(its),
  )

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
 * what reports before it said, what of `its` report they heard or said is fine in any
 * of its versions, and what they said of this very thing. A stretch has no `its`,
 * since its times are counted from where it begins. `unread` is there where not
 * all that they said can be read: the line on it, for whoever answers.
 */
export async function toldBefore(
  name: string,
  { works, records }: Pick<ToolHost, 'works' | 'records'>,
  its?: Pick<KeptWork, 'report' | 'variations'>,
): Promise<
  SaidBefore &
    Pick<WordsOptions, 'heard' | 'saidOfNotes' | 'codesSaid'> & {
      readonly unread?: readonly string[]
    }
> {
  const { its: all, unread } = await verdictsRead({ records })
  const before = {
    ...(unread.length > 0 && { unread }),
    score: scoreOf(all),
    ...(its && saidOfIts(name, its, await saidOfVersions(name, all, works))),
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

/** What of a report they heard and what is fine by them, each with the version they said it of: all of it, or some of its times or its bands. Nothing where that is none of it. */
export function saidOfIts(
  name: string,
  { report, variations }: Pick<KeptWork, 'report' | 'variations'>,
  all: readonly Verdict[],
): Pick<SaidBefore, 'saidYes' | 'saidNo' | 'fineBands'> {
  // Of several variations the report is of the first.
  const saidTo = saidToIn(variations > 1 ? `${name}-1` : name, report, all)
  const noTo = noesOf(saidTo)
  const claims = [...report.problems, ...report.remarks]
  const yeses = new Map(
    claims.flatMap((claim) => {
      const heard = confirmedIn(claim, saidTo, report)
      return heard.length === 0 ? [] : [[claim, heard] as const]
    }),
  )
  const noes = new Map(
    claims.flatMap((claim) => {
      const at = new Map(saidAt(claim, noTo).map((no) => [no.at, no.of] as const))
      const of = deniedIn(claim, noTo, report)
      return of === undefined && at.size === 0 ? [] : [[claim, { of, at }] as const]
    }),
  )
  const fineBands = report.remarks.flatMap((claim) => fineBandsIn(claim, noTo, report))
  return {
    ...(yeses.size > 0 && { saidYes: (its) => yeses.get(its) ?? [] }),
    ...(noes.size > 0 && {
      saidNo: (its, at) => (at ? noes.get(its)?.at.get(at) : noes.get(its)?.of),
    }),
    ...(fineBands.length > 0 && { fineBands }),
  }
}

/** What they said of something by this name, or that they heard it in part. Undefined where they heard nothing of it. */
function heardLine(name: string, work: KeptWork, all: readonly Verdict[]): string | undefined {
  const own = all.filter(({ of }) => of === name)
  if (own.length > 0) return ownLine(name, own, all).line
  const last = all
    .filter(({ of, reel }) => name === work.name || of === work.name || reel?.of === name)
    .at(-1)
  if (!last) return undefined
  const what = `${last.kind === 'reel' ? 'places of this, last in ' : ''}${last.of}`
  return `The person heard ${what} on ${dayOf(last)}, and said nothing of ${name} itself yet. ${askFor(work.name)}`
}

const askFor = (name: string): string =>
  `keep_verdict ${JSON.stringify({ of: name })} tells all they said.`

/**
 * What they called wrong in a version by its own name that the last line of its
 * report names, in their words as the package compares them. What that line only
 * counts is not among them.
 */
export function namedInLine(work: KeptWork, verdicts: readonly Verdict[]): ReadonlySet<string> {
  const all = saidOfThis(work, verdicts)
  const own = all.filter(({ of }) => of === work.name)
  return own.length > 0 ? ownLine(work.name, own, all).named : new Set()
}

function ownLine(
  name: string,
  own: readonly Verdict[],
  all: readonly Verdict[],
): { readonly line: string; readonly named: ReadonlySet<string> } {
  const last = own.filter(({ said }) => said !== undefined).at(-1) ?? own[own.length - 1]
  const { said } = last
  const heard = `The person heard this on ${dayOf(last)}`
  const rest = askFor(name)
  const { wrong, fine } = standingIn(own, all)
  const things = once(wrong.map(wrongSaid))
  const liked = likedIn(own).map(({ sound, words = '' }) =>
    sound === undefined
      ? quoted(words)
      : `${quoted(sound)}${words === '' ? '' : ` (${quoted(words)})`}`,
  )
  const lists: readonly (readonly [what: string, those: readonly string[]])[] = [
    ['Wrong:', things],
    ['They liked', liked],
    ['Fine:', fine],
  ]
  const around = said === undefined ? '. ' : ' and said "...". '
  const least = Math.min(LEAST_SAID, lengthQuoted(said ?? ''))
  let room = LONGEST_LINE - heard.length - around.length - rest.length
  const told: string[] = []
  let most = 0
  for (const [what, those] of lists) {
    const [named, clause] =
      waysToTell(those)
        .map(([each, way]) => [each, `${what} ${way}.`] as const)
        .find(([, { length }]) => length + 1 <= room - least) ?? []
    if (named === undefined || clause === undefined) continue
    if (those === things) most = named
    told.push(clause)
    room -= clause.length + 1
  }
  const words =
    said === undefined ? '' : ` and said ${quotedUpTo(said, Math.min(LONGEST_SAID, room))}`
  // One of several parts is as many things, and is named where each of these is.
  const left = wrong.filter((label) => things.indexOf(wrongSaid(label)) >= most).map(lettersOf)
  return {
    line: [`${heard}${words}.`, ...told, rest].join(' '),
    named: new Set(wrong.map(lettersOf).filter((letters) => !left.includes(letters))),
  }
}

const lettersOf = ({ words }: Label): string => compared(words)

/** What they called wrong as that line has it. */
const wrongSaid = (label: Label): string => (isUnseen(label) ? quoted(label.words) : onWhat(label))

/** A list in one line and how many of it that names, each way shorter than the one before: with fewer of them and the others counted, and at last with nothing but how many there are. */
function waysToTell(those: readonly string[]): (readonly [named: number, way: string])[] {
  if (those.length === 0) return []
  const fewer = [...those.keys()].slice(1, NAMED + 1).reverse()
  return [
    [those.length > NAMED + 1 ? NAMED : those.length, listedShort(those, NAMED)],
    ...fewer.map(
      (most) => [most, listed([...those.slice(0, most), `${those.length - most} more`])] as const,
    ),
    [0, counted(those.length, 'thing')],
  ]
}

/** What still stands of what they said of something by its own name: what was wrong, and which codes of a report were not. */
function standingIn(
  own: readonly Verdict[],
  all: readonly Verdict[],
): { readonly wrong: readonly Label[]; readonly fine: readonly string[] } {
  // What a no in a blind reel takes back is gone here as well. It is told of that reel itself.
  const noesIn = blindNoes(all)
  const standing = byWork(all).flatMap((turns) => standingOf([...wordsIn(turns), ...noesIn(turns)]))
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
    wrong: labels.filter(({ heard }) => heard),
    fine: once(
      labels.filter((label) => !label.heard && !isUnseen(label) && !isHeard(label)).map(onWhat),
    ),
  }
}

// --- All of it --------------------------------------------------------------------------------------

/**
 * Everything that was said of something here so far, each time by itself and in
 * their own words. Nothing where nothing was. `all` is what was said of the work,
 * and of one variation of it that is what has the number of that one, or is on a
 * reel that was cut from it.
 */
export function soFarLines(
  { work, name }: { readonly work: Pick<KeptWork, 'name'>; readonly name: string },
  all: readonly Verdict[],
): string[] {
  const its = name === work.name ? all : all.filter(({ of, reel }) => [of, reel?.of].includes(name))
  if (its.length === 0) return []
  const isTold = isToldIn(all)
  const lines = its.map((each, n) => {
    // Of a reel itself each of its places is told below that.
    const isItself = each.of === name
    const said = wholeOf(asSpoken(each, its.slice(0, n)), { isTold: !isItself && isTold(each) })
    return `- ${dayOf(each)}${isItself ? '' : `, of ${each.of}`}: ${said}`
  })
  return [`What they said of ${name} so far, the newest first:`, ...lines.reverse()]
}

/** How much there is room for where what they said of several versions is told at once, in characters, and of each of their words. */
const LONGEST_OF_ALL = 4000
const LETTERS_OF_ALL = 200

/**
 * Several versions by their names, with none of them only counted: what has no room
 * is told by its own name alone. Behind one of the same title the number is enough.
 */
function eachListed(names: readonly string[]): string {
  const [titles, numbers] = [0, 1].map((n) => names.map((name) => name.split('@')[n]))
  return listed(names.map((name, n) => (titles[n] === titles[n - 1] ? `@${numbers[n]}` : name)))
}

/** Of something by its name that another one can have by now, whether it is here. */
const orGone = (name: string, isThere: boolean): string => `${name}${isThere ? '' : GONE}`

/** How what they said of several versions is told at once. */
interface AtOnce {
  /**
   * What stands above it. Behind that there is room for so much: long words are
   * cut, and what has none is counted with the versions that tell it. Without it
   * everything is told, and whole.
   */
  readonly before?: readonly string[]
  /** Versions that nothing was said of: what is here by those names is another one than they spoke of. */
  readonly unsaid: readonly string[]
}

/**
 * The same of something in all its versions, or of what is not here any more, each
 * time with the one it is of where that is not `name` itself.
 */
export function soFarOfAll(
  name: string,
  all: readonly Verdict[],
  isHere: IsHere,
  { before, unsaid }: AtOnce,
): string[] {
  if (all.length === 0) return []
  const head = `What they said of ${name} so far, the newest first:`
  const isTold = isToldIn(all)
  const lines = all
    .map((each, n) => {
      const isOfFile = spokenOf(each).kind === 'file'
      const version = orGone(nameHeard(each), isOfFile || isHere(each.work, each))
      const its = asSpoken(each, all.slice(0, n))
      const how = { isTold: isTold(each) }
      const said = wholeOf(its, { ...how, ...(before && { letters: LETTERS_OF_ALL }) })
      const isReel = each.kind === 'reel'
      const heard = isReel ? orGone(each.of, !unsaid.includes(each.of)) : version
      const on = heard === name ? '' : `, of ${heard}`
      return {
        // By that name the one that was thrown away is told as well as the one here.
        ...{ of: isOfFile ? each.of : nameHeard(each), isCut: said !== wholeOf(its, how) },
        line: `- ${dayOf(each)}${on}${isReel ? `, cut from ${version}` : ''}: ${said}`,
      }
    })
    .reverse()
  let room = before ? LONGEST_OF_ALL - [...before, head].join('\n').length : Infinity
  const told = lines.filter(({ line }, n) => (room -= line.length + 1) >= 0 || n === 0)
  const left = lines.slice(told.length)
  return [
    ...[head, ...told.map(({ line }) => line)],
    ...(left.length > 0
      ? [`- and ${left.length} more, of ${eachListed(once(left.map(({ of }) => of)))}`]
      : []),
    ...(left.length > 0 || told.some(({ isCut }) => isCut)
      ? ['One version in "of" tells all they said of that one, with nothing cut short.']
      : []),
  ]
}

/** The same of what had a name and was thrown away, by that name: what they said of it is there still. */
export const goneLines = (name: string, all: readonly Verdict[], isHere: IsHere): string[] =>
  soFarOfAll(orGone(name, false), all, (of, its) => of !== name && isHere(of, its), {
    unsaid: [name],
  })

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
 * That is told again then: whoever asks can be another one than was told it.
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
  const { reel, earlier, told } = blindSoFar(work.name, record.truth, before)
  if (told) {
    const { digest } = cutFromIn(its)
    const isHere = await areHere([{ of, digest }], here)
    return settledLines(record, told, isHere(of, { digest }) ? of : undefined)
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
  return answers.size === 0 || !truth || blindSoFar(name, truth, own).told
    ? []
    : [sendAgainSaid(name, answers)]
}

/** How something that they said is told again. */
interface Telling {
  /** How much there is room for of each of their words. All of it unless given. */
  readonly letters?: number
  /** Whether the places of a blind reel are told with what each of them was. */
  readonly isTold: boolean
}

/** What they said in one breath, with nothing of what is not told yet. */
function wholeOf(
  { said, liked = [], labels, blind, unsure = [], chosen }: Verdict,
  { letters, isTold }: Telling,
): string {
  const written = (words: string): string =>
    letters === undefined ? JSON.stringify(words) : quotedUpTo(words, letters)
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
      ? blind.flatMap((its) =>
          its.heard === heard ? [isTold ? blindSaid(its) : String(its.number)] : [],
        )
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

/** A place of a reel with what it asked about, and when that is in what it was cut from. */
const placeSaid = ({ number, code, about, at }: Label): string =>
  code === undefined
    ? String(number)
    : `${number} (${onWhat({ code, about })}${at ? ` at ${placeWithin(at, code)}` : ''})`

/** A place of a blind reel with what it was. Its number alone where nobody knows that any more. */
function blindSaid({ number, truth }: BlindAnswer): string {
  if (!truth) return String(number)
  const { what, code = 'something', at } = truth
  return what === 'spoilt'
    ? `${number} (spoilt on purpose)`
    : `${number} (${what === 'clean' ? what : code} at ${placeWithin(at, code)})`
}
