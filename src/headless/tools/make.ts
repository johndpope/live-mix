// What every tool that makes something does alike. It takes a whole document,
// or a change to one that was made before. It says all that is wrong with it
// at once, and keeps it, so that the next call sends only what puts it right.
// It makes it, or waits for it where it is being made already. And it answers
// with its name, its files and its report.

import { canonicalJson, type JsonObject, sameJson } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { refusedKeys } from '../change'
import { DEEPEST, tooDeepAt } from '../fields'
import { issueLine, type Issue, stops } from '../issues'
import { compareReports, type Report, reportText } from '../report'
import { counted, messageOf, quoted } from '../say'
import { changeNotMade, hasOtherDraft, keepAsDraft } from './drafts'
import { toldBefore } from './heard'
import { type ToolHost } from './host'
import { mendedLines, onceEach, wrongLines } from './issue-lines'
import { type Order, type Outcome, type Unmade, whileMade } from './making'
import { type Nowhere, saidWhole, type Titled } from './memory-works'
import { namesMeant, withMeant } from './names-meant'
import { begunFrom, type PlayedAt, playedAsSent } from './played'
import { playedAnew } from './played-anew'
import { besideFor, type GoesBy, keepBeside, notBeside, toldBeside, toldNow } from './profiles'
import { namesLeft, openLeft, rejectedIn } from './rejected'
import { nearLeft, playedAnyway } from './say-rejected'
import { nameAsked } from './sound-names'
import { endedAfter, stillWrongAbove } from './still-wrong'
import { type CallRun, refused, type ToolAnswer, type ToolRun } from './tool'
import { levelsSaid } from './variations-report'
import {
  type Draft,
  isAnswered,
  type KeptWork,
  MAKERS,
  nameOfTitle,
  readWorkName,
  versionName,
  type WorkFiles,
  type WorkKind,
  type Works,
} from './works'

/** So many files of a work are named. */
const MOST_FILES = 6

/** What was made, before it is kept. */
export interface Product {
  /** One, or each of its variations. */
  readonly audio: readonly PlanarAudio[]
  readonly report: Report
  readonly picture?: Uint8Array
  /** What it plays, as a MIDI file. */
  readonly midi?: Uint8Array
  /** What the making of it took, in a sentence. Absent where there is nothing to say of that. */
  readonly took?: string
}

/** A document that was read. */
export interface Read<T> {
  /** What can be made of it. Null when something in it is wrong. */
  readonly thing: T | null
  /** The document to keep. Null when none can be kept. */
  readonly document: JsonObject | null
  readonly issues: readonly Issue[]
  /**
   * What is known from before that bears on it, such as what a person said, in
   * lines. It has a place of its own ahead of what was mended, which is a list
   * that is cut. `shown` is what it turns out to be, where that is there already
   * and nothing is made: then what was said of it is told as of that one. `isMade`
   * says that it gets a number of its own now. Absent where the craft knows of
   * nothing.
   */
  before?(shown?: KeptWork, isMade?: boolean): Promise<readonly string[]>
  /** What tells the recordings in it from any others. Absent where nothing in it could be one. */
  readonly recordings?: readonly string[]
  /** The same of each part or layer that plays any, by its name. Absent where nobody can say which does. */
  readonly plays?: ReadonlyMap<string, string>
}

/** What can be told of a thing before it is made. */
export interface Foretold {
  /** What is wrong in it though it can be made, as the end of a sentence: `not all of its notes go together`. */
  readonly wrong?: string
  readonly lines: readonly string[]
  /** What it comes to, without what those lines say. Absent where they say nothing of that. */
  readonly outline?: string
}

/** What one kind of thing has of its own: how it is read, changed and made. */
export interface Craft<T> {
  readonly kind: WorkKind
  /** The argument a whole document is sent in. */
  readonly field: string
  /**
   * What comes with the package under a name, to start from where nothing that
   * was made has it, or why nothing does. Absent where there is no such thing.
   */
  base?(name: string): { readonly name: string; readonly document: JsonObject } | Nowhere
  /** The name of what comes with the package and is this document as it stands. Absent where there is no such thing. */
  comesAs?(document: JsonObject): string | undefined
  /** `from` is the version that it is made from, where it is made from one. */
  read(document: JsonObject, host: ToolHost, from?: string): Promise<Read<T>>
  change(base: JsonObject, change: JsonObject): { document: JsonObject; issues: readonly Issue[] }
  /** Whether a document has what a whole one cannot do without, or else what it lacks, in words. */
  lacks(document: JsonObject): string | undefined
  /** What the version was that it is a change to, where nothing that is louder in one of them says anything of the other. */
  unlike?(before: JsonObject, now: JsonObject): string | undefined
  /** What a change to a document can name in it, in a line. Absent where the report tells that. */
  holds?(document: JsonObject): string
  /** What stands beside what a change reaches, and is sent anew where it is wrong: each as it is written in a call. */
  readonly beside?: Readonly<Record<string, string>>
  /** What it comes to, with nothing rendered. */
  outline(thing: T): string
  /** All that a document plays, and all that this goes through. */
  plays(document: JsonObject): readonly PlayedAt[]
  /**
   * What else can be told of it by then, for one that is only checked. `looked` is
   * the version that it is, where one is looked at as it stands. Absent where nothing is.
   */
  before?(
    thing: T,
    document: JsonObject,
    host: ToolHost,
    run: ToolRun,
    looked?: string,
  ): Promise<Foretold>
  make(thing: T, document: JsonObject, host: ToolHost, run: Required<ToolRun>): Promise<Product>
}

interface Asked {
  readonly from?: string
  readonly change?: JsonObject
  readonly check?: boolean
  readonly picture?: boolean
  readonly stop?: boolean
  /** What it is read beside: a profile by its name, or `none`. */
  readonly profile?: string
}

/** A document to make something of, with what was mended in it on the way. */
interface Start {
  readonly document: JsonObject
  readonly issues: readonly Issue[]
  /** What it is set against. */
  readonly before?: KeptWork
  /** The name of what it is made from. Where that is gone it is set against the newest of its title. */
  readonly against?: string
  /** What "from" names, which can be a draft. */
  readonly base?: Pick<Base, 'name' | 'document'>
  /** What it begins from. None for one that is all new, whatever it is set against. */
  readonly begins: readonly string[]
  /** The version that is only looked at, as it stands. */
  readonly looked?: KeptWork
}

/** What the name in "from" means. */
interface Base {
  readonly name: string
  readonly document: JsonObject
  readonly issues: readonly Issue[]
  /**
   * What it begins from, by each name under which that can have been rejected:
   * something that was made, and what comes with the package and is the same.
   */
  readonly begins: readonly string[]
  /** What it is, where it is something that was made. */
  readonly work?: KeptWork
  /** What a change to it is set against, and the name of what that is made from, as in a start. */
  readonly before?: KeptWork
  readonly against?: string
}

/** A finished work, with what is said of it beside its report. */
interface Made {
  readonly work: KeptWork
  /** What is said before all else where newer ones were there than the one that it goes on from. */
  readonly older: readonly string[]
  readonly issues: readonly Issue[]
  /** What was said before that bears on it. */
  readonly said?: readonly string[]
  /** What it is set against. */
  readonly before?: KeptWork
  /** What tells the recordings of each of its parts from any others. */
  readonly plays?: ReadonlyMap<string, string>
  readonly picture?: Uint8Array
  readonly took?: string
  /** What it was made to be read beside, for where that could not be kept with it. */
  readonly beside?: GoesBy
  /** What it was made of, with each thing named as whoever sent it did. */
  readonly sent?: JsonObject
  /** What all of it began from, by each name under which that can have been rejected. */
  readonly begins?: readonly PlayedAt[]
}

/** How something that is there already is told of. */
interface Again {
  /** Whether its picture is shown. */
  readonly picture?: boolean
  readonly said?: string
  /** What was sent, and what was mended in it, where that came to it. */
  readonly sent?: JsonObject
  readonly issues?: readonly Issue[]
  /** What led to it, by each name under which that can have been rejected. */
  readonly begins?: readonly PlayedAt[]
  /** What was said before that bears on what was sent. What stands of it, where nothing was. */
  readonly earlier?: readonly string[]
  /** What it is to be read beside. What it was last read beside, unless given. */
  readonly profile?: string
  /** What stands for that where it was read beside nothing. */
  readonly beside?: GoesBy
}

/** Answers one call of a making tool. */
export async function makeWith<T>(
  craft: Craft<T>,
  args: JsonObject,
  host: ToolHost,
  run: CallRun,
): Promise<ToolAnswer> {
  const { check = false, picture = false, stop = false } = args as Asked
  const { field, kind } = craft
  const { liveMix } = host
  const { from, whole, change, profile, amiss } = await sentIn(craft, args, host)
  if (whole && change) {
    return refused(
      `"${field}" is a whole new one, and "change" is a change to the one in "from". Send one of the two.`,
    )
  }
  if (from === undefined) {
    if (stop) return refused('"stop" needs "from": the name of what is being made.')
    if (change) {
      return refused(
        '"change" needs "from": the name of what it is a change to, such as "harbour-at-six@2".',
      )
    }
    if (!whole) {
      return refused(
        `Send "${field}" for a new one, or "from" and "change" for the next version of one that was made.`,
      )
    }
  }
  const { name = '', version } = from === undefined ? {} : readWorkName(from, kind)
  const named = from === undefined ? '' : await titleOf(name, kind, host)
  const its = whileMade(nameOfTitle(named, kind), kind)
  if (stop) return stopped(name, its, host)
  // Where something new was sent, it is said with all else that is wrong with that, which is kept.
  if (amiss && !(host.records && (whole ?? change))) return refused(issueLine(amiss))

  const isSent = (whole ?? change) !== undefined
  const answered = async (
    outcome: Outcome<Made>,
    title: string,
    older: readonly string[] = [],
  ): Promise<ToolAnswer> =>
    'made' in outcome
      ? madeAnswer(craft, outcome.made, host, { picture, profile })
      : stillMaking(title, outcome, kind, { picture, profile, isSent, older })
  // A name with no version is the newest one, and that is the one being made, as is the draft that it is made from.
  const inMaking = version === undefined || host.making.keptOf(its) === versionName(name, version)
  // One that is there by now is a version like any other, whether or not somebody has heard of it.
  if (inMaking && change && !whole && host.making.isGoingOn(its)) {
    const kept = host.making.keptOf(its)
    return refused(waitFirst(name, kept, await host.works.newest({ kind, title: named })))
  }
  // A look at it waits for nothing.
  if (from !== undefined && version === undefined && !whole && !change && !check) {
    const outcome = await host.making.join<Made>(its, run)
    if (outcome) return answered(outcome, name)
  }

  const start = await startOf(craft, { whole, from, change, check, picture, profile }, host)
  if ('text' in start) return start
  const { document: sent } = start
  const read = await craft.read(sent, host, start.against)
  const begins = begunFrom(start.begins, craft.plays(sent))
  const { document } = read
  const earlierOf = async (shown?: KeptWork, isMade = false) =>
    (await read.before?.(shown, isMade)) ?? []
  // What a change could not mean stops it as well, though what is left of it can be made.
  const thing = amiss || stops(start.issues) ? null : read.thing
  const told = onceEach([
    ...[...(amiss ? [amiss] : []), ...(run.mended ?? [])],
    ...[...start.issues, ...read.issues],
  ])
  const issues = await nearLeft(told, document ? craft.plays(document) : [], host)
  const title = typeof document?.title === 'string' ? document.title : ''
  // The newest of its title is no more than what it is compared with.
  const origin = start.against === undefined ? {} : { from: start.against }
  // In whatever order they are met, and each of them once.
  const recordings = read.recordings && [...new Set(read.recordings)].sort()
  const base = start.base && { ...start.base, kind }
  const older = await olderStart(start, { kind, title, document: document ?? sent }, host)
  const asDraft = (its: JsonObject): Promise<Draft> =>
    keepAsDraft(
      { kind, title, document: its },
      { begins, against: start.against, plays: craft.plays(its) },
      host,
    )
  const { looked } = start
  if (thing === null || document === null || check) {
    // A version is kept as it is, and a draft of it would take the place of a change that waits to be made.
    const draft = looked ?? (document ? await asDraft(document) : undefined)
    // What puts it right is sent as a change to the draft, and does not say again what this did.
    const unkept: string[] = []
    if (draft && !(looked && profile === undefined)) {
      const { name } = await besideFor(profile, [base], host)
      // Where nothing is known of that, it goes by what the version before it goes by once it is made.
      const { unread } = await besideFor(profile, [base, start.before], host)
      unkept.push(...unread, ...(await keepBeside(draft, name, host)))
    }
    const anyway = document
      ? await anywayLines(craft, document, { issues, sent, begins }, host)
      : []
    const anew = looked && `${looked.name} was checked anew, by what live-mix knows today.`
    if (thing === null) return notMade(craft, issues, { older, anew, anyway, unkept }, draft, amiss)
    const its = document ?? start.document
    const foretold = await craft.before?.(thing, its, host, run, looked?.name)
    const next = looked
      ? [
          ...olderReport(looked, liveMix),
          `What was measured of its sound is in its report, which ${asCall({ from: looked.name })} answers with. A change to it is sent as ${changeTo(looked.name)}.`,
        ]
      : draft && [`It is kept as ${draft.name}, and ${asCall({ from: draft.name })} makes it.`]
    const outline = foretold?.outline ?? craft.outline(thing)
    const earlier = await earlierOf()
    return checked(outline, issues, { older, anew, anyway, earlier, foretold, next, unkept })
  }

  const newest = await host.works.newest({ kind, title })
  const isThere = newest && isWhole(newest) && isSameWork(newest, { document, recordings, liveMix })
  const beside = await besideFor(
    profile,
    [isThere ? newest : undefined, base, start.before ?? newest],
    host,
  )
  const order: Order<Made> = {
    name: whileMade(nameOfTitle(title, kind), kind),
    content: JSON.stringify(canonicalJson({ document, recordings: recordings ?? null })),
    make: async (making) => {
      // This is read once the order is there. Until then another call for the same can be
      // answered, and it would be made twice.
      const said = await earlierOf(undefined, true)
      const product = await craft.make(thing, document, host, making)
      await making.turn()
      const { audio, report, picture: drawn, midi, took } = product
      const work = await host.works.keep(
        { ...{ kind, title, document, report }, ...origin, liveMix, recordings },
        audio,
        drawn,
        midi,
      )
      await keepBeside(work, beside.name, host)
      const its = { work, older, issues, said, plays: read.plays }
      const before = start.before ?? newest
      return { ...its, before, picture: drawn, took, beside, sent, begins }
    },
  }
  // What was made since the last call waited for it is answered as made, and not as there already.
  if (isThere && !host.making.hasOrder(order)) {
    const { name: same } = newest
    const said = `It is the same as ${same}, so nothing was made.`
    const earlier = await earlierOf(newest)
    // It can have been rejected though nothing that was sent has its name.
    const isNamed = begins.some(({ id }) => id === same)
    const led = isNamed ? [] : [{ id: same, name: same, path: whole ? field : 'from' }]
    const again = { picture, said, issues, earlier, profile, beside, sent }
    return toldAgain(craft, newest, host, { ...again, begins: [...begins, ...led] })
  }
  // What was written is kept before anything is made of it, and is not lost where the program is ended first.
  const isKept =
    whole !== undefined ||
    (change !== undefined && !(await hasOtherDraft({ kind, title }, base?.name, host.works)))
  const draft =
    isKept && !host.making.hasOrder(order)
      ? await asDraft(document).catch(() => undefined)
      : undefined
  if (draft) {
    await keepBeside(draft, beside.name, host)
    run.onKept?.(draft.name)
  }
  // A draft that is made as it is has not to be kept again.
  const isAsKept = !(whole ?? change) && readWorkName(start.base?.name ?? '').version === 'draft'
  const kept = isAsKept ? start.base?.name : draft?.name
  return answered(await host.making.order({ ...order, kept }, run), nameOfTitle(title, kind), older)
}

// --- What is to be made ---------------------------------------------------------------

/** What a call sends, with what it is to be read beside or what is wrong with that. */
interface Sent {
  readonly from?: string
  readonly whole?: JsonObject
  readonly change?: JsonObject
  readonly profile?: string
  readonly amiss?: Issue
}

/**
 * What a call sends. What a piece is read beside is said of it, and not in it.
 * Written in it, that is told, and all else that was sent is read as it is.
 */
async function sentIn<T>(
  { kind, field }: Craft<T>,
  args: JsonObject,
  host: ToolHost,
): Promise<Sent> {
  const { from, change, profile } = args as Asked
  const whole = args[field] as JsonObject | undefined
  const [inside, written = {}] = whole ? [field, whole] : ['change', change]
  const { profile: its, ...rest } = written
  if (kind !== 'piece' || its === undefined || its === null) {
    const message = await notBeside(profile, host)
    return message === undefined
      ? { from, whole, change, profile }
      : { from, whole, change, amiss: { kind: 'wrong', path: 'profile', message } }
  }
  const misplaced = `goes beside "${from === undefined ? field : 'from'}", and not inside "${inside}"`
  const amiss: Issue = { kind: 'wrong', path: `${inside}.profile`, message: misplaced }
  if (whole) return { from, whole: rest, change, amiss }
  // A change that says nothing else is none, and what was meant is sent without one.
  if (from !== undefined && Object.keys(rest).length === 0) {
    const message = `${misplaced}: ${asCall({ from, profile: its })}`
    return { from, amiss: { ...amiss, message } }
  }
  return { from, change: rest, amiss }
}

/** The document a call comes to, or the answer where it comes to none. */
async function startOf<T>(
  craft: Craft<T>,
  {
    whole,
    from,
    change,
    check,
    picture,
    profile,
  }: Omit<Asked, 'stop'> & { readonly whole?: JsonObject },
  host: ToolHost,
): Promise<Start | ToolAnswer> {
  if (from === undefined) return { document: whole ?? {}, issues: [], begins: [] }
  const { field } = craft
  const base = await baseOf(craft, from, host)
  const lacks = whole && craft.lacks(whole)
  if (whole && lacks === undefined) {
    return {
      ...{ document: whole, issues: [], begins: [] },
      ...('text' in base ? {} : { before: base.before, against: base.against, base }),
    }
  }
  if ('text' in base) return base
  const { before, against, work, begins } = base
  const changes = whole ?? change
  if (!changes) {
    const isThere = work && isWhole(work)
    if (!isThere || check) {
      const looked = isThere ? work : undefined
      return { document: base.document, issues: base.issues, before, against, base, begins, looked }
    }
    const said = await saidOf(work, from, host)
    return toldAgain(craft, work, host, { said, picture, profile, begins: begunFrom(begins) })
  }
  const { variation } = readWorkName(from)
  if (work && work.variations > 1 && variation !== undefined) {
    return refused(goesToAll(work, variation))
  }
  const deep = tooDeepAt(changes)
  if (deep !== undefined) {
    return refused(
      `change.${deep}: holds more than ${DEEPEST} lists and objects in one another: no document does`,
    )
  }
  const [bad] = refusedKeys(changes)
  if (bad !== undefined) return refused(`change.${bad}: is a key no document can use`)
  const { document, issues } = craft.change(base.document, changes)
  const asChange: Issue = {
    kind: 'mended',
    path: field,
    message: `has no ${lacks ?? ''}, so it was read as a change to ${base.name}`,
  }
  return {
    ...{ document, issues: [...base.issues, ...(whole ? [asChange] : []), ...issues] },
    ...{ before, against, base, begins },
  }
}

/**
 * What a version is told as. A name with none in it leads to the newest that was
 * made, though a change to that can have been sent since, and never made.
 */
async function saidOf(work: KeptWork, from: string, { works }: ToolHost): Promise<string> {
  const said = `This is ${work.name}.`
  const unmade =
    readWorkName(from).version === undefined ? await changeNotMade(work, works) : undefined
  return unmade ? `${said} A change to it that is not made yet is kept as ${unmade.name}.` : said
}

/**
 * What a name in "from" means, or the answer where it means nothing. With a
 * version it is that one. Without, it is the newest that was made of this
 * kind, then what comes with the package, then a draft: that was never made,
 * and it has a name of its own to be asked for by.
 */
async function baseOf<T>(
  craft: Craft<T>,
  from: string,
  host: ToolHost,
): Promise<Base | ToolAnswer> {
  const { kind } = craft
  const { works } = host
  function namesOf(work: KeptWork, asked: string): readonly string[] {
    const same = craft.comesAs?.(work.document)
    return [nameAsked(work, asked), ...(same === undefined ? [] : [same])]
  }
  const { name, version } = readWorkName(from, kind)
  const found = await openLeft(from, host)
  // A title without a letter has its kind for a name, and no name at all would be read as that one.
  if ('wrong' in found && from.trim() === '') return refused(saidWhole(found))
  const made =
    'work' in found && found.work.kind === kind
      ? found.work
      : // A piece and a sound can have one title, and each tool means its own by it.
        version === undefined && (await works.newest({ kind, title: name }))
  if (made) {
    const { name: its, document } = made
    const begins = namesOf(made, from)
    return { name: its, document, issues: [], begins, work: made, before: made, against: its }
  }

  const draft = 'draft' in found && found.draft.kind === kind ? found.draft : undefined
  const starting = craft.base?.(name)
  if (version === undefined && starting && 'document' in starting) {
    const message = `is the one that comes with the package, and not the draft ${draft?.name ?? ''}`
    const issues: Issue[] = draft ? [{ kind: 'mended', path: 'from', message }] : []
    return { ...starting, issues, begins: [name] }
  }
  if (draft) {
    const { name: its, title, document, from: origin = '' } = draft
    const work = await versionNamed(origin, works)
    const named = (await versionNamed(draft.against ?? '', works)) ?? work
    // One that does not say what it is set against is set against the version before it.
    const before = named ?? (await works.newest({ kind, title }))
    const begins = work ? namesOf(work, origin) : [origin].filter((each) => each !== '')
    // What it says that it is made from can be gone since, and it is made from no other one then.
    const against = named?.name ?? [draft.against, origin].find((each) => each && isOfVersion(each))
    return { name: its, document, issues: [], begins, before, against }
  }
  if (!('wrong' in found)) {
    const other = 'work' in found ? found.work : found.draft
    const [tool, what] = MAKERS[other.kind]
    return refused(
      isAnswered(other.kind)
        ? `${other.name} is ${what}, and nothing is changed in one. ${tool} makes another.`
        : `${other.name} is ${what}. A change to it goes to ${tool}.`,
    )
  }
  const rejected = await rejectedIn(host)
  if (!starting) return refused(saidWhole(await withMeant(from, found, works, rejected)))
  if ('wrong' in starting) {
    // A version that is asked for is one of something that was made.
    if (version !== undefined) return refused(saidWhole(found))
    // What was made is told of in any case, where nothing is like the name.
    const recipes = await namesLeft(starting.near, works, rejected)
    const near = [...(await namesMeant(from, found.near, works, rejected)), ...recipes]
    const wrong = `${found.wrong} ${starting.wrong}`
    return refused(saidWhole({ wrong, near: near.length > 0 ? near : found.near }))
  }
  return refused(
    `${saidWhole(found)} ${quoted(starting.name)} comes with the package, and has no versions: ${asCall({ from: starting.name })} starts from it.`,
  )
}

/** Whether a name in a draft is that of a version. A recipe has none, and what was made under its name since is something else. */
const isOfVersion = (name: string): boolean => readWorkName(name).version !== undefined

/** The version that a draft names, where that is here. */
async function versionNamed(name: string, works: Works): Promise<KeptWork | undefined> {
  if (!isOfVersion(name)) return undefined
  const found = await works.open(name)
  return 'work' in found ? found.work : undefined
}

/**
 * Whether a work is what would be made now: of the same document, with the
 * same recordings at the places it names, by the same live-mix. One that was
 * kept before that was written down is taken to be.
 */
const isSameWork = (
  work: KeptWork,
  { document, recordings, liveMix }: Pick<KeptWork, 'document' | 'recordings' | 'liveMix'>,
): boolean =>
  sameJson(work.document, document) &&
  isSameIfSaid(work.recordings?.join(' '), recordings?.join(' ')) &&
  isSameIfSaid(work.liveMix, liveMix)

const isSameIfSaid = (one: string | undefined, other: string | undefined): boolean =>
  one === undefined || other === undefined || one === other

/**
 * What is said before all else of what goes on from an older version than the
 * newest of its title, also by way of a draft: what was changed in that is not in
 * it. Nothing of a version that is only looked at, and where it comes to the very
 * same as the newest.
 */
async function olderStart(
  { begins, looked }: Pick<Start, 'begins' | 'looked'>,
  its: Titled & Pick<KeptWork, 'document'>,
  { works }: Pick<ToolHost, 'works'>,
): Promise<string[]> {
  const from = readWorkName(begins.at(0) ?? '')
  if (looked || typeof from.version !== 'number') return []
  const newest = await works.newest(its)
  const last = readWorkName(newest?.name ?? '')
  const isOlder = last.name === from.name && Number(last.version) > from.version
  return newest && isOlder && !sameJson(newest.document, its.document)
    ? [
        `This starts from version ${from.version}. The newest is version ${last.version}, and what was changed there is not in this one.`,
      ]
    : []
}

/** Whether its sound is all there. A person may have deleted a file of it, and then it can be made again. */
export const isWhole = ({ files, variations }: KeptWork): boolean =>
  files === undefined || files.audio.length === variations

// --- Answers -----------------------------------------------------------------------------

/** What is said of all that was rejected and is played all the same. A name with a mistake in it plays nothing. */
async function anywayLines<T>(
  craft: Craft<T>,
  document: JsonObject,
  { issues, sent = {}, begins = [] }: Pick<Made, 'issues' | 'sent' | 'begins'>,
  host: ToolHost,
): Promise<string[]> {
  const wrong = new Set(issues.flatMap(({ kind, path }) => (kind === 'wrong' ? [path] : [])))
  const played = [...begins, ...playedAsSent(craft.plays(document), craft.plays(sent))]
  const lines = await playedAnyway(
    played.filter(({ path }) => !wrong.has(path)),
    host,
  )
  return lines.length === 0 ? [] : [...lines, '']
}

/** What was said before, as a block by itself. `unread` is what cannot be read of it, which can be among them already. */
function earlierLines(lines: readonly string[], unread: readonly string[] = []): string[] {
  const all = [...unread.filter((line) => !lines.includes(line)), ...lines]
  return all.length === 0 ? [] : [...all, '']
}

/** What a call is sent with, as an answer writes it. */
export const asCall = (args: JsonObject): string => JSON.stringify(args)

/** The next call for something, with what is to be sent beside its name. */
const nextOf = (name: string, ...fields: readonly string[]): string =>
  `{${[`"from": "${name}"`, ...fields].join(', ')}}`
const CHANGE = '"change": {…}'

/** How a change to something is sent. */
export const changeTo = (name: string): string => nextOf(name, CHANGE)

/** The first name of a place in a document: `script` of "script[0].play". */
const stepIn = (path: string): string => path.split(/[.[]/)[0]

/** What is said of a document that nothing is made of, beside what is right and wrong with it. */
interface Looked extends Pick<Made, 'older'> {
  /** Which version was looked at, where it is one as it stands. */
  readonly anew?: string
  readonly anyway: readonly string[]
  readonly unkept: readonly string[]
}

/** `amiss` is what is wrong with what it is to be read beside, which no change to it puts right. */
function notMade<T>(
  craft: Craft<T>,
  issues: readonly Issue[],
  { older, anew, anyway, unkept }: Looked,
  draft: Pick<Draft, 'name' | 'document'> | undefined,
  amiss: Issue | undefined,
): ToolAnswer {
  const wrong = issues.filter((issue) => issue.kind === 'wrong')
  // Which copy of an issue this is says nothing: it can have been read again on the way here.
  const others = wrong.filter(
    ({ path, message }) => path !== amiss?.path || message !== amiss.message,
  )
  const its = others.map(({ path }) => stepIn(path))
  const beside = Object.entries(craft.beside ?? {}).filter(([field]) => its.includes(field))
  // What belongs beside it can stand in it as well, and only a change takes it out there.
  const held = draft?.document[craft.field]
  const isWrong = its.some(
    (name) => craft.beside?.[name] === undefined || Object.hasOwn(Object(held) as object, name),
  )
  // Another sound in the place of one that was rejected is a change as well.
  const isToChange = isWrong || anyway.some((line) => line.startsWith('Take '))
  const right = [
    ...(isToChange ? [CHANGE] : []),
    ...beside.map(([field, written]) => `"${field}": ${written}`),
    ...(amiss ? ['"profile": "…"'] : []),
  ]
  return refused(
    [
      ...older,
      ...(anew === undefined ? [] : [anew]),
      `Nothing was made: ${wrong.length === 1 ? 'one thing is' : `${wrong.length} things are`} wrong.`,
      ...wrongLines(issues),
      '',
      ...anyway,
      ...mendedLines(issues),
      ...(draft
        ? [
            ...heldLines(craft, draft),
            `It is kept as ${draft.name}. Send only what puts it right${isWrong ? ', and null for a field that should not be there' : ''}: ${nextOf(draft.name, ...right)}`,
            ...unkept,
          ]
        : ['It could not be kept, so send it again whole.']),
    ].join('\n'),
  )
}

/** What is said first of what was only checked: of something new, and of a version that is there already. */
const checkedOnly = (wrong: string | undefined): string =>
  `${wrong === undefined ? 'Nothing is wrong with it' : `It can be made, but ${wrong}`}. It was only checked, and nothing was made.`
const checkedAgain = (wrong = 'nothing is wrong with it'): string =>
  `${wrong.charAt(0).toUpperCase()}${wrong.slice(1)}, and nothing was made.`

/** Of most things nothing more can be told before they are made. */
const NOTHING: Foretold = { lines: [] }

/** What is told of something that was only checked, beside what it comes to. */
interface Told extends Looked {
  readonly earlier: readonly string[]
  readonly foretold?: Foretold
  /** What can be done with it now, where it is kept. */
  readonly next?: readonly string[]
}

const checked = (
  outline: string,
  issues: readonly Issue[],
  { older, anew, anyway, earlier, foretold: { wrong, lines } = NOTHING, next, unkept }: Told,
): ToolAnswer => ({
  text: [
    ...older,
    anew === undefined ? checkedOnly(wrong) : `${anew} ${checkedAgain(wrong)}`,
    '',
    ...(lines.length > 0 ? [...lines, ''] : []),
    ...anyway,
    ...earlierLines(earlier),
    ...mendedLines(issues),
    outline,
    ...(next === undefined ? [] : ['', ...next, ...unkept]),
  ].join('\n'),
})

/**
 * What there is to know of a report that another live-mix has written, which
 * can be silent of what is found today. Nothing where it is of this one, and
 * where nobody knows of which it is.
 */
export const olderReport = (
  { name, liveMix: its }: Pick<KeptWork, 'name' | 'liveMix'>,
  liveMix: string | undefined,
): string[] =>
  isSameIfSaid(its, liveMix)
    ? []
    : [
        `Its report is that of live-mix ${its}, and this is ${liveMix}: ${asCall({ from: name, change: {} })} makes it anew, with what is known today.`,
      ]

async function madeAnswer<T>(
  craft: Craft<T>,
  { work, older, issues, said = [], before, plays, picture, took, beside, sent, begins }: Made,
  host: ToolHost,
  asked: Pick<Asked, 'picture' | 'profile'>,
): Promise<ToolAnswer> {
  const { report, lines } = await toldNow(work, host, asked.profile, beside)
  const { unread, ...told } = await toldBefore(work.name, host, { ...work, report })
  const other = before && craft.unlike?.(before.document, work.document)
  const since =
    before && other === undefined
      ? {
          name: before.name,
          // What is worth a look in both can be compared only where they are read beside the same.
          changes: compareReports(
            (await toldBeside(before.report, report.profile?.title, host)).report,
            report,
            'since',
            [before.document, work.document],
            playedAnew(before, work, plays),
          ),
        }
      : undefined
  return {
    text: [
      ...older,
      `${work.name} is made.`,
      ...(took === undefined ? [] : [took]),
      ...workLines(craft, work),
      ...lines,
      '',
      ...(await anywayLines(craft, work.document, { issues, sent, begins }, host)),
      ...earlierLines(said, unread),
      ...mendedLines(issues),
      reportText(report, { since, kept: work.files !== undefined, ...told }),
      ...(before && other !== undefined
        ? [`It is not set beside ${before.name}, which ${other}.`]
        : []),
      `A change to it is sent as ${changeTo(work.name)}.`,
    ].join('\n'),
    data: dataOf({ ...work, report }),
    ...(asked.picture && picture ? { pictures: [picture] } : {}),
  }
}

async function toldAgain<T>(
  craft: Craft<T>,
  work: KeptWork,
  host: ToolHost,
  {
    picture: shown = false,
    said = `This is ${work.name}.`,
    issues = [],
    earlier,
    profile,
    beside,
    sent,
    begins,
  }: Again,
): Promise<ToolAnswer> {
  const picture = shown ? await host.works.picture(work.name) : undefined
  const { report, lines: about } = await toldNow(work, host, profile, beside)
  const { unread, ...before } = await toldBefore(work.name, host, { ...work, report })
  const above = await stillWrongAbove(work, host)
  const lines = [
    ...workLines(craft, work),
    ...olderReport(work, host.liveMix),
    ...about,
    '',
    ...(await anywayLines(craft, work.document, { issues, sent, begins }, host)),
    ...earlierLines(earlier ?? above, unread),
    ...mendedLines(issues),
  ]
  return {
    text: [
      ...[said, ...lines],
      endedAfter(above, reportText(report, { kept: work.files !== undefined, ...before })),
    ].join('\n'),
    data: dataOf({ ...work, report }),
    ...(picture ? { pictures: [picture] } : {}),
  }
}

/** A work for a program: where it is, and all that was measured of it. */
export const dataOf = ({
  name,
  files,
  report,
}: Pick<KeptWork, 'name' | 'files' | 'report'>): JsonObject => ({
  name,
  ...(files
    ? {
        files: {
          audio: [...files.audio],
          document: files.document,
          ...(files.midi === undefined ? {} : { midi: files.midi }),
          ...(files.picture === undefined ? {} : { picture: files.picture }),
        },
      }
    : {}),
  report: report as unknown as JsonObject,
})

/** Where the sounds of a work are, what each is called where there are several, and what is in it. */
const workLines = <T>(craft: Craft<T>, work: KeptWork): string[] => [
  ...fileLines(work.files),
  ...variationLines(work),
  ...heldLines(craft, work),
]

/** What a change to it can name, where its craft says so. */
const heldLines = <T>(craft: Craft<T>, { document }: Pick<Draft, 'document'>): string[] =>
  craft.holds ? [craft.holds(document)] : []

/** What each of its sounds is called, where there are several, and which of them its report is on. */
export const variationLines = ({ name, variations, report }: KeptWork): string[] =>
  variations > 1
    ? [
        `It has ${variations} variations, ${name}-1 to ${name}-${variations}. The figures here are of the first, and measure_audio measures another by its name.`,
        ...levelsSaid(report),
      ]
    : []

/** Where a work is, for the person it was made for. */
export function fileLines(files: WorkFiles | undefined): string[] {
  if (!files) return []
  const { audio, midi, picture } = files
  return [
    ...audio.slice(0, MOST_FILES).map((path) => `file: ${path}`),
    ...(audio.length > MOST_FILES
      ? [`and ${counted(audio.length - MOST_FILES, 'more file')} beside them`]
      : []),
    ...(midi === undefined ? [] : [`midi: ${midi}`]),
    ...(picture === undefined ? [] : [`picture: ${picture}`]),
  ]
}

/**
 * What was sent is asked for by the name it is kept under: that is waited for while it is made, and
 * makes it where this program was ended first. By its title a version from before could be meant then.
 */
function stillMaking(
  title: string,
  { howFar: { done, said }, kept }: Unmade,
  kind: WorkKind,
  {
    picture,
    profile,
    isSent,
    older,
  }: Pick<Asked, 'picture' | 'profile'> & Pick<Made, 'older'> & { readonly isSent: boolean },
): ToolAnswer {
  // The second thing of a title is kept under another name than the first.
  const name = kept === undefined ? title : readWorkName(kept).name
  const asked = {
    ...{ from: kept ?? name },
    ...(profile !== undefined && { profile }),
    ...(picture && { picture }),
  }
  const where = 'where the server was ended in between'
  return {
    text: [
      ...older,
      `${name} is being made: ${Math.floor(done * 100)}% is done, ${said}.`,
      `Call ${MAKERS[kind][0]} again with ${asCall(asked)} and nothing else: that waits for it, and answers with its report. ${asCall({ from: name, stop: true })} ends it.`,
      ...(kept !== undefined
        ? [`What was sent is kept as ${kept}, so that call makes it ${where}.`]
        : isSent
          ? [`Only this run of the server has what was sent, so send it again ${where}.`]
          : []),
    ].join('\n'),
    data: { making: name, done },
  }
}

/** `kept` is the name that what is being made is kept under, and `before` the newest version that is there, where there is one. */
const waitFirst = (name: string, kept = name, before: KeptWork | undefined): string =>
  [
    `${name} is being made. Wait for it with ${asCall({ from: kept })}, and then send the change.`,
    ...(before ? [`One to the version before it can be sent now: ${changeTo(before.name)}.`] : []),
  ].join(' ')

/** What is said of a change to one variation, where there are several: all are made from one document. */
const goesToAll = ({ name, variations }: KeptWork, variation: number): string => {
  const one = `${name}-${variation}`
  return `${one} is one of the ${variations} variations of ${name}, and a change goes to all of them: ${changeTo(name)}. To go on from that one alone, play it as a recording, in a layer such as ${asCall({ kind: 'recorded', sound: one })}.`
}

/**
 * The title of what is being made, by the name that a call has for it. The second thing of a title
 * has a number in its name, and is made under the title alone. Any other name is one.
 */
async function titleOf(
  name: string,
  kind: WorkKind,
  { works, making }: Pick<ToolHost, 'works' | 'making'>,
): Promise<string> {
  if (making.names().length === 0 || making.has(whileMade(name, kind))) return name
  const found = await works.open(name)
  const own = 'work' in found ? found.work : 'draft' in found ? found.draft : undefined
  return own?.kind === kind ? own.title : name
}

/** `its` is what it is called while it is made. */
async function stopped(
  name: string,
  its: string,
  { making }: Pick<ToolHost, 'making'>,
): Promise<ToolAnswer> {
  // It can have come to its end since the last call waited for it, and then it is there.
  const made = await making.madeAs<Made>(its)
  if (made) {
    return {
      text: `${made.work.name} is made already, so there is nothing to stop. ${asCall({ from: name })} answers with its report.`,
    }
  }
  const [kept, failed] = [making.keptOf(its), making.failedAs(its)]
  if (!making.stop(its)) return refused(`Nothing is being made under the name ${name}.`)
  const left = kept === undefined ? '' : `, and ${kept} is there to go on from`
  const how = failed ? `had failed already: ${messageOf(failed.why)}\n` : 'was ended. '
  return {
    text: `The making of ${name} ${how}What was made of it before is as it was${left}.`,
  }
}
