// The tool that cuts the seconds of a sound which its report is in doubt about
// into one short file, so that a person can say whether they hear it. Now and
// then it is a blind one. Whoever reads the answer to that would lead the one
// who listens, so it has nothing that tells one place from another, and
// neither has anything else that is kept where what is made is kept.

import { type PlanarAudio } from '../../core/render/encode'
import { issueLine } from '../issues'
import { isAlike } from '../listening/alike'
import { blindReel, type Unspoilt } from '../listening/blind-reel'
import {
  asDocument,
  type CutFrom,
  keepReel,
  type ReelDocument,
  type ReelRecord,
  reelsMade,
} from '../listening/kept'
import { BLIND_QUESTION, type Claim, isHeardUntold } from '../listening/questions'
import {
  type AskedPlace,
  type Choice,
  choose,
  cutOut,
  heardFrom,
  isWanted,
  mostPlaces,
  nameBeside,
  namesAt,
  namesOf,
  SHORT_SEC,
} from '../listening/reel'
import { saidToIn } from '../listening/said-no'
import { spokenOf } from '../listening/spoken-of'
import { digestIn, type Verdict, verdictsRead } from '../listening/verdicts'
import { listed } from '../names'
import { checkPiece, type Piece, renderPiece } from '../piece'
import { timelineOf } from '../piece/clock'
import { type Timeline } from '../piece/timeline'
import { type Report, reportEverywhere, reportSound, withoutItsEnd } from '../report'
import { rounded } from '../report/say'
import { amount, messageOf } from '../say'
import { soundFinder } from './finder'
import { saidOfVersions } from './heard'
import { playedIn } from './heard-there'
import { type ToolHost } from './host'
import { type HowFar } from './making'
import { saidWhole } from './memory-works'
import { audioNamed, type NamedAudio } from './named-audio'
import { asTold, besideUnread } from './profiles'
import { digestOf, recordOf, type Records } from './records'
import {
  blindAnswer,
  type BlindOne,
  NOT_SAID_YET,
  nothingToAsk,
  plainAnswer,
  WHOLE,
} from './reel-said'
import { playedAnyway } from './say-rejected'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'
import { fileNamed } from './unmeasured'
import { isAnswered, type KeptWork, MAKERS, nameOfTitle, readWorkName, versionName } from './works'

/** How long one is, in seconds, unless a call says it. */
const USUAL_SEC = 25
/** One reel in so many is a blind one. */
const ONE_IN = 4
/** What a blind one has at the least that comes about by itself: the spoilt place, the clean one, and one to ask about. */
const LEAST_BLIND = 3

/** How much of the way it is when the sound is read, when it is known what is said of it, and when the reel is there. */
const READ = 0.1
const KNOWN = 0.5
const CUT = 0.9

/** What a reel is asked to be. */
interface Wish {
  /** What to ask about, by a code or by one with a part or a section after it. All that is said unless given. */
  readonly only?: readonly string[]
  readonly seconds: number
  readonly blind?: boolean
}

/** What is known of the sound that one is cut out of. */
interface Known {
  readonly report: Report
  /** Why that is of the file alone, and of none of the parts of the piece it is of. Absent where it is not. */
  readonly alone?: string
  /** Its bars, where it is a piece that can still be read. */
  readonly timeline?: Timeline
  /** The piece made once more, with all that is said of it, or why it cannot be made. */
  readonly remade: () => Promise<Unspoilt | Wrong>
}

/** Why something cannot be, as a clause. */
interface Wrong {
  readonly wrong: string
}

/** A reel before it is kept. */
interface Cut {
  readonly audio: PlanarAudio
  readonly document: ReelDocument
}

/** What only the records say of a blind one. */
type Hidden = Required<Pick<ReelRecord, 'truth' | 'everywhere'>>

async function reelOf(
  { of, only = [], seconds = USUAL_SEC, blind }: Partial<Wish> & { readonly of: string },
  host: ToolHost,
  run: ToolRun,
): Promise<ToolAnswer> {
  const named = await audioNamed(of, host)
  if ('wrong' in named) return refused(saidWhole(named))
  const wish: Wish = { ...(only.length > 0 && { only }), seconds, blind }
  const { id } = named
  const order = {
    name: `a reel of ${id}`,
    content: JSON.stringify(wish),
    make: (making: Required<ToolRun>) => makeOne(named, wish, host, making),
  }
  const outcome = await host.making.order(order, run)
  return 'made' in outcome ? outcome.made : stillMaking(named, outcome.howFar)
}

async function makeOne(
  asked: NamedAudio,
  wish: Wish,
  host: ToolHost,
  run: Required<ToolRun>,
): Promise<ToolAnswer> {
  const made = await madeHere(asked, host)
  if (made && isAnswered(made.kind)) {
    return refused(
      `${made.name} is ${MAKERS[made.kind][1]}, which a person hears whole. make_reel cuts one out of a piece, a sound or a file.`,
    )
  }
  run.onProgress(0, 'reading')
  const sound = await asked.read()
  const named = (await underItsName(asked, sound, host)) ?? asked
  const { id, work } = named
  const audio = { ...sound, channels: sound.channels.slice(0, 2) }
  const seconds = secondsOf(audio)
  // What they say of the whole of it is kept only where it was made here. The place of a file can
  // read as the name of that.
  const own = named.kind && (await host.works.open(id))
  const isMade = own !== undefined && 'work' in own
  const cutFrom = cutFromOf(named, isMade ? own.work : undefined)
  // What they turned down is told before all else, and they are sent to hear the whole of it as well.
  const anyway = await playedAnyway(
    [{ id, name: id, path: 'of' }, ...(isMade ? (playedIn(own.work) ?? []) : [])],
    host,
  )
  const told = (answer: ToolAnswer): ToolAnswer =>
    anyway.length > 0 ? { ...answer, text: [...anyway, '', answer.text].join('\n') } : answer
  if (seconds <= SHORT_SEC) {
    const send = `, and send what they say to keep_verdict with ${JSON.stringify({ of: id, said: '…', wrong: NOT_SAID_YET })}`
    return told(
      refused(`${id} is over in ${amount(rounded(seconds))} s. ${WHOLE}${isMade ? send : ''}.`),
    )
  }
  run.onProgress(READ, 'measuring')
  const known = await whatIsKnown(named, audio, host, run)
  const { report, timeline } = known
  // What there is to say of that report, also where it leaves nothing to ask about.
  const about = [
    ...(work ? await besideUnread(work, host) : []),
    ...(work && !work.report.close ? [measuredAgain(id, known)] : []),
  ]
  const lacks = lacking(wish.only, report)
  if (lacks !== undefined) return refused([`The report of ${id} ${lacks}`, ...about].join('\n'))
  run.onProgress(KNOWN, 'cutting')

  const said = await verdictsRead(host)
  const verdicts = isMade
    ? await saidOfVersions(id, said.its, host.works)
    : saidOfFile(id, cutFrom, said.its)
  const wanted = { ...wish, noTo: saidToIn(id, report, verdicts) }
  const choice = choose(report, { seconds, timeline }, wanted)
  const aside = [
    ...said.unread,
    ...about,
    ...(sound.channels.length > 2
      ? [`It has the first two of its ${sound.channels.length} channels.`]
      : []),
  ]
  if (wish.blind ?? (await isDue(choice, wish, report, host))) {
    const blind = await blindOne(named, audio, wish, { ...known, verdicts, cutFrom }, host, run)
    if (!('wrong' in blind)) return told(blindAnswer(blind, wish.blind === true, aside))
    if (wish.blind) {
      return refused(
        `There is no blind reel of ${id}: ${clauseOf(blind.wrong)}. Send it without "blind".`,
      )
    }
  }
  const { asked: places } = choice
  if (places.length === 0) {
    const why = nothingToAsk(id, choice, report, isMade)
    return told(refused([why, ...said.unread, ...about].join('\n')))
  }
  const document: ReelDocument = {
    ...{ title: titleOf(named), of: id, cutFrom },
    places: places.map((place, index) => ({
      ...{ number: index + 1, question: place.question },
      ...{ at: place.at, code: place.claim.code, cut: heardFrom(place) },
      ...(isNear(place.claim, report) && { near: true }),
    })),
  }
  const cut = { audio: cutOut(audio, places), document }
  const { reel, lost } = await keptPlain(cut, report, host, run)
  const besides = [...aside, ...overIn(audio, places), ...lost]
  return told(plainAnswer(reel, document, choice, report, besides))
}

const secondsOf = ({ channels: [{ length }], sampleRate }: PlanarAudio): number =>
  length / sampleRate

const titleOf = ({ title }: NamedAudio): string => `Reel of ${title}`

/** Which one of its name this is: by its document where it was made here, and by what is in it where not. */
const cutFromOf = ({ content }: NamedAudio, own: KeptWork | undefined): CutFrom =>
  own
    ? { kind: own.kind, digest: digestIn(own) }
    : { kind: 'file', ...(content !== undefined && { digest: content }) }

/**
 * What they answered to the reels of this very file. It goes by what is in it,
 * since a file can lie elsewhere by now or be another one in the same place, and
 * is told of by the name that it has in this call.
 */
const saidOfFile = (
  id: string,
  { digest }: CutFrom,
  verdicts: readonly Verdict[],
): readonly Verdict[] =>
  verdicts
    .filter((its) => digest !== undefined && its.digest === digest && spokenOf(its).kind === 'file')
    .map((its) => ({ ...its, work: id, reel: its.reel && { ...its.reel, of: id } }))

/** Why something is so, to be followed by more: what it says of a file can be a sentence of its own. */
const clauseOf = (why: string): string => why.replace(/\.$/, '')

/** Says that a sound was measured again, and where that is less than was kept with it, why. */
const measuredAgain = (id: string, { alone }: Known): string =>
  [
    `${id} was measured again for it, because its report is from before times were kept.`,
    ...(alone === undefined
      ? []
      : [`That is of the file alone and of none of its parts: ${clauseOf(alone)}.`]),
  ].join(' ')

/** Whether something only came near to being what it is called. */
const isNear = (claim: Claim, { close = [] }: Report): boolean =>
  close.some((each) => each === claim)

/** Says in which places a sound goes over full scale, as a file of fractions can and a reel cannot. */
function overIn({ channels, sampleRate }: PlanarAudio, places: readonly AskedPlace[]): string[] {
  const isOver = ({ startSec, endSec }: AskedPlace): boolean =>
    channels.some((channel) =>
      channel
        .subarray(Math.round(startSec * sampleRate), Math.round(endSec * sampleRate))
        .some((x) => Math.abs(x) > 1),
    )
  const over = places.flatMap((place, index) => (isOver(place) ? [String(index + 1)] : []))
  return over.length === 0
    ? []
    : [
        `What it was cut from goes over full scale in number ${listed(over)}, and what is over is cut off here.`,
      ]
}

// --- What is said of the sound --------------------------------------------------------------------

/**
 * What was made here under its name, where a call names it by the place of its
 * file: by its name it has a report of its own. Undefined for what comes from
 * elsewhere, for a file that has become another since, and where what was made
 * has no sound to hold that against, as when somebody moved it there.
 */
async function underItsName(
  { id, work }: NamedAudio,
  sound: PlanarAudio,
  host: ToolHost,
): Promise<NamedAudio | undefined> {
  const name = work ? undefined : fileNamed(id)
  if (name === undefined || !('work' in (await host.works.open(name)))) return undefined
  const own = await audioNamed(name, host)
  if ('wrong' in own) return undefined
  const its = await own.read().catch(() => undefined)
  return its && isAlike(sound, its) ? own : undefined
}

/** Why the sound of a piece is not cut up by what is said of the piece as it comes out now. */
const CHANGED =
  'it is made once more for that, and does not come out as it was, so something that it plays has changed since'

/**
 * The report of a sound, with the times of what it says. One that was kept
 * before there were any is made anew, and stays as it was where it is kept. It
 * is of what is cut up, and not of a piece that comes out as something else now.
 */
async function whatIsKnown(
  { title, round, work, credit }: NamedAudio,
  audio: PlanarAudio,
  host: ToolHost,
  { signal }: Required<ToolRun>,
): Promise<Known> {
  const { workers, held } = host
  /** What is said of it as it lies there. Whose sounds are in it was known before. */
  const measured = async (): Promise<Report> => {
    const sound = await reportSound(title, { audio, round }, { workers, signal })
    const credits = work ? work.report.credits : credit === undefined ? undefined : [credit]
    const report = { ...sound.report, ...(credits && { credits }) }
    return work ? asTold({ ...work, report }, host) : report
  }
  if (work?.kind !== 'piece') {
    const wrong = 'one place of it would be rendered again, which is done with a piece'
    return {
      report: work?.report.close ? work.report : await measured(),
      remade: () => Promise.resolve({ wrong: `${wrong} that was made here` }),
    }
  }
  const { document } = work
  // What the person was told of it, which can be beside recordings of theirs.
  const report = await asTold(work, host)
  const { piece, issues } = await checkPiece(document, { finder: soundFinder(host) })
  if (!piece) {
    const why = issues.filter(({ kind }) => kind === 'wrong').map(issueLine)
    const wrong = `it cannot be made again, because ${why.at(0) ?? ''}`
    const remade = (): Promise<Wrong> => Promise.resolve({ wrong })
    return report.close ? { report, remade } : { report: await measured(), alone: wrong, remade }
  }
  const make = async (its: Piece): Promise<Unspoilt> => {
    const rendered = await renderPiece(its, { workers, held, signal })
    const { report, claims } = await reportEverywhere(rendered, document, { workers, signal })
    return { rendered, document, claims, report: await asTold({ ...work, report }, host) }
  }
  let made: Promise<Unspoilt> | undefined
  const remade = (): Promise<Unspoilt> => (made ??= make(piece))
  const known = { timeline: timelineOf(piece), remade }
  if (report.close) return { ...known, report }
  const now = await remade()
  return isAlike(now.rendered.audio, audio)
    ? { ...known, report: now.report }
    : { ...known, report: await measured(), alone: CHANGED }
}

/** What is wrong with what is asked for. Undefined where the report has all of it. */
function lacking(only: readonly string[] = [], report: Report): string | undefined {
  const { problems, remarks, close = [] } = report
  const all: readonly Claim[] = [...problems, ...remarks, ...close]
  const names = new Set(all.flatMap(namesOf))
  const lacks = only.filter((name) => !names.has(name))
  if (lacks.length === 0) return undefined
  const has = all.map((claim) => {
    const others = all.filter((other) => other !== claim)
    return nameBeside(claim, others) ?? claim.code
  })
  const its = has.length === 0 ? NOTHING : `It has ${listed([...new Set(has)])}.`
  const isSaid = all.some((claim) => namesAt(claim).some((name) => lacks.includes(name)))
  return `has no ${isSaid ? 'time of ' : ''}${listed(lacks, 'or')}. ${its}`
}

const NOTHING = 'It has no problem and no remark.'

// --- A blind one -------------------------------------------------------------------------------------

/** Whether the next one is blind by itself: none of the last three was, and there is something that one can ask about beside its own two places. */
async function isDue(
  { asked }: Choice,
  { seconds }: Wish,
  report: Report,
  { records }: ToolHost,
): Promise<boolean> {
  const isAsked = asked.some(({ claim }) => !isNear(claim, report) && isHeardUntold(claim))
  if (!records || !isAsked || mostPlaces(seconds) < LEAST_BLIND) return false
  // Where nobody can say which were made before, none is due.
  const last = (await inTurn(records).catch(() => [])).slice(1 - ONE_IN)
  return last.length === ONE_IN - 1 && !last.some(({ blind }) => blind)
}

/** Every reel that was made here, the last one last. */
const inTurn = async (records: Records): Promise<readonly ReelRecord[]> =>
  [...(await reelsMade(records))].sort((a, b) => (a.when < b.when ? -1 : 1))

async function blindOne(
  named: NamedAudio,
  sound: PlanarAudio,
  { seconds, only }: Wish,
  {
    report,
    remade,
    verdicts,
    cutFrom,
  }: Known & {
    readonly verdicts: readonly Verdict[]
    readonly cutFrom: CutFrom
  },
  host: ToolHost,
  run: Required<ToolRun>,
): Promise<BlindOne | Wrong> {
  const { signal, onProgress } = run
  const { workers, held, records } = host
  if (!records) {
    return { wrong: 'which place was spoilt is kept for later, and nothing is kept here' }
  }
  const said = [...report.problems, ...report.remarks].filter(isWanted(only))
  if (only && said.length > 0 && !said.some(isHeardUntold)) {
    const codes = listed([...new Set(said.map(({ code }) => code))], 'or')
    return { wrong: `in a few seconds nobody hears ${codes} who is not told what to compare` }
  }
  const piece = await remade()
  if ('wrong' in piece) return piece
  // All of its places are cut out of what is made now, and are said to be out of what was made then.
  if (!isAlike(piece.rendered.audio, sound)) return { wrong: CHANGED }
  onProgress(KNOWN, 'making it')
  const { id } = named
  const before = (await inTurn(records)).filter((made) => made.blind && made.of === id).at(-1)
  // Nothing that is told says what it was. Two that are made at the same time are drawn apart as well.
  const draw = String(Math.random())
  const reel = await blindReel(piece, {
    ...{ draw, before: before?.truth?.find(({ what }) => what === 'spoilt') },
    ...{ seconds, only, noTo: saidToIn(id, piece.report, verdicts) },
    ...{ finder: soundFinder(host), workers, held, signal },
  })
  if ('wrong' in reel) return reel
  const { audio, truth, everywhere, noClean } = reel
  const places = truth.map(({ number }) => ({ number, question: BLIND_QUESTION }))
  // Another one can have its name and as many places, and what was spoilt is found by its document.
  const digest = digestOf(JSON.stringify([piece.document, seconds, only, draw]))
  const document: ReelDocument = {
    ...{ title: titleOf(named), of: id, cutFrom, blind: true, digest, places },
  }
  const cut = { audio, document }
  const kept = await keptBlind(records, cut, { truth, everywhere }, report, host, run)
  if ('wrong' in kept) return kept
  const found = truth.filter(({ what }) => what === 'found').length
  return { reel: kept, document, found, noClean }
}

/** What was made here that a call names, by its name or by the place of its file. Undefined for what comes from elsewhere. */
export async function madeHere(
  { id, work }: NamedAudio,
  { works }: Pick<ToolHost, 'works'>,
): Promise<KeptWork | undefined> {
  const file = fileNamed(id)
  if (file === undefined) return work
  const found = await works.open(file)
  return 'work' in found ? found.work : undefined
}

// --- Kept --------------------------------------------------------------------------------------------

/** Keeps one with its report. A blind one has nothing of what was measured but for its loudness. */
async function keptWork(
  { audio, document }: Cut,
  { credits }: Report,
  { workers, works }: ToolHost,
  { signal, onProgress }: Required<ToolRun>,
): Promise<KeptWork> {
  onProgress(CUT, 'measuring')
  const { title, blind } = document
  const measured = await reportSound(title, { audio, round: false }, { workers, signal })
  const report = withoutItsEnd(measured.report)
  const { format, whole } = report
  signal.throwIfAborted()
  return works.keep(
    {
      ...{ kind: 'reel', title, document: asDocument(document) },
      report: {
        ...(blind ? { format, title, problems: [], remarks: [], whole } : report),
        ...(credits && { credits }),
      },
    },
    [audio],
  )
}

/** Keeps one, and writes down that it was made. Where that cannot be done it is as good without. */
async function keptPlain(
  cut: Cut,
  report: Report,
  host: ToolHost,
  run: Required<ToolRun>,
): Promise<{ readonly reel: KeptWork; readonly lost: readonly string[] }> {
  const reel = await keptWork(cut, report, host, run)
  try {
    if (host.records) await keepReel(host.records, reel, recordOfReel(reel.name, cut.document))
    return { reel, lost: [] }
  } catch (error) {
    const lost = `That it was made is not written down, by which it is known when a blind one is due: ${messageOf(error)}`
    return { reel, lost: [lost] }
  }
}

/**
 * Keeps a blind one. What was spoilt is written down before there is a file of
 * it, because where that cannot be done nobody could ever be told.
 */
async function keptBlind(
  records: Records,
  cut: Cut,
  hidden: Hidden,
  report: Report,
  host: ToolHost,
  run: Required<ToolRun>,
): Promise<KeptWork | Wrong> {
  const { document } = cut
  const { title } = document
  const newest = await host.works.newest({ kind: 'reel', title })
  const { name, version } = newest
    ? readWorkName(newest.name, 'reel')
    : { name: nameOfTitle(title, 'reel'), version: 0 }
  const next = { name: versionName(name, Number(version) + 1), document: asDocument(document) }
  try {
    await keepReel(records, next, recordOfReel(next.name, document, hidden))
  } catch (error) {
    return { wrong: `what was spoilt in it cannot be written down. ${messageOf(error)}` }
  }
  let kept: string | undefined
  try {
    const reel = await keptWork(cut, report, host, run)
    if (reel.name !== next.name) {
      await keepReel(records, reel, recordOfReel(reel.name, document, hidden))
    }
    kept = reel.name
    return reel
  } finally {
    // Another one was kept under that name in between, or this one was not.
    if (kept !== next.name) await records.drop('reels', recordOf(next))
  }
}

const recordOfReel = (name: string, { of }: ReelDocument, hidden?: Hidden): ReelRecord => ({
  ...{ name, of, blind: hidden !== undefined, when: new Date().toISOString() },
  ...hidden,
})

// --- What is answered ----------------------------------------------------------------------------------

const stillMaking = (named: NamedAudio, { done }: HowFar): ToolAnswer => ({
  text: `The reel of ${named.id} is being made: ${Math.floor(done * 100)}% is done. Send the same call again: that waits for it, and answers with it.`,
  data: { making: nameOfTitle(titleOf(named), 'reel'), done },
})

// --- The tool --------------------------------------------------------------------------------------------

export const makeReel: HeadlessTool = {
  name: 'make_reel',
  title: 'Cut out the seconds in doubt',
  description: [
    'Cuts the seconds of a piece that its report is in doubt about into one short file, for a person to hear. Each place begins with as many ticks as its number, and the answer has a question for each that they can answer with yes, no or cannot tell:',
    '{"of":"harbour-at-six@2"}',
    'Give them the file with the questions and ask for the numbers, then send what they say to keep_verdict. {"of":"harbour-at-six@2","only":["hidden_part pad"]} asks about some of its report alone. Every fourth file is a blind one: one place in it was spoilt on purpose, and one is where nothing was found. It is said when it is, and has to be told to the person. Which it was is answered by keep_verdict.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      of: {
        type: 'string',
        description:
          'The piece: harbour-at-six@2, or harbour-at-six for its newest version. A sound or a file too, named as for measure_audio.',
      },
      only: {
        type: 'array',
        items: { type: 'string' },
        description:
          'What of its report to ask about: a code, or one with a part or a section after it. All of it unless given, but for what they have answered. low_thirds A asks in A alone, also where they have.',
      },
      seconds: {
        type: 'number',
        minimum: 8,
        maximum: 60,
        description: 'How long the file is, about. 25 unless given.',
      },
      blind: {
        type: 'boolean',
        description: 'true for a blind one, false for one that is not. Every fourth unless given.',
      },
    },
    required: ['of'],
    additionalProperties: false,
  },
  reach: 'open',
  run: (args, host, run) => reelOf(args as unknown as Wish & { readonly of: string }, host, run),
}
