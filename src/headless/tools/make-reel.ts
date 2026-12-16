// The tool that cuts the seconds of a sound which its report is in doubt about
// into one short file, so that a person can say whether they hear it. Now and
// then it is a blind one. Whoever reads the answer to that would lead the one
// who listens, so it has nothing that tells one place from another, and
// neither has anything else that is kept where what is made is kept.

import { type PlanarAudio } from '../../core/render/encode'
import { issueLine } from '../issues'
import { blindReel, type Unspoilt } from '../listening/blind-reel'
import {
  asDocument,
  keepReel,
  readReel,
  type ReelDocument,
  type ReelRecord,
  reelsMade,
} from '../listening/kept'
import { BLIND_QUESTION, type Claim } from '../listening/questions'
import { type Choice, choose, cutOut, type LeftOut, mostPlaces } from '../listening/reel'
import { listed } from '../names'
import { checkPiece, type Piece, renderPiece } from '../piece'
import { timelineOf } from '../piece/clock'
import { type Timeline } from '../piece/timeline'
import { type Report, reportEverywhere, reportSound, withoutItsEnd } from '../report'
import { timeSaid } from '../report/moments'
import { listedShort, rounded } from '../report/say'
import { amount, counted } from '../say'
import { soundFinder } from './finder'
import { type ToolHost } from './host'
import { dataOf, fileLines } from './make'
import { type HowFar } from './making'
import { saidWhole } from './memory-works'
import { audioNamed, type NamedAudio } from './named-audio'
import { asTold } from './profiles'
import { digestOf } from './records'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'
import { isAnswered, type KeptWork, MAKERS, nameOfTitle, readWorkName, versionName } from './works'

/** How long one is, in seconds, unless a call says it. */
const USUAL_SEC = 25
/** A sound that is over by then is heard whole. */
const SHORT_SEC = 10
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
  /** The codes to ask about. All of them unless given. */
  readonly only?: readonly string[]
  readonly seconds: number
  readonly blind?: boolean
}

/** What is known of the sound that one is cut out of. */
interface Known {
  readonly report: Report
  /** Its bars, where it is a piece that can still be read. */
  readonly timeline?: Timeline
  /** The piece made once more, with all that is said of it, or why it cannot be made. */
  readonly remade: () => Promise<Unspoilt | { readonly wrong: string }>
}

/** A reel before it is kept. */
interface Cut {
  readonly audio: PlanarAudio
  readonly document: ReelDocument
  /** What only the records say of it. */
  readonly hidden?: Pick<ReelRecord, 'truth' | 'everywhere'>
}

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
  named: NamedAudio,
  wish: Wish,
  host: ToolHost,
  run: Required<ToolRun>,
): Promise<ToolAnswer> {
  const { id, work, read } = named
  const made = await madeHere(named, host)
  if (made && isAnswered(made.kind)) {
    return refused(
      `${made.name} is ${MAKERS[made.kind][1]}, which a person hears whole. make_reel cuts one out of a piece, a sound or a file.`,
    )
  }
  run.onProgress(0, 'reading')
  const { channels, sampleRate } = await read()
  const audio = { channels: channels.slice(0, 2), sampleRate }
  const seconds = secondsOf(audio)
  if (seconds <= SHORT_SEC) {
    return refused(
      `${id} is over in ${amount(rounded(seconds))} s. ${WHOLE.slice(0, -1)}, and send what they say to keep_verdict with ${JSON.stringify({ of: id })}.`,
    )
  }
  run.onProgress(READ, 'measuring')
  const known = await whatIsKnown(named, audio, host, run)
  const { report, timeline } = known
  const lacks = lacking(wish.only, report)
  if (lacks !== undefined) return refused(`The report of ${id} ${lacks}`)
  run.onProgress(KNOWN, 'cutting')

  const choice = choose(report, { seconds, timeline }, wish)
  const keep = (cut: Cut): Promise<KeptWork> => keptReel(named, report, cut, host, run)
  const aside = [
    ...(work && !work.report.close
      ? [`${id} was measured again for it, because its report is from before times were kept.`]
      : []),
    ...(channels.length > 2 ? [`It has the first two of its ${channels.length} channels.`] : []),
  ]
  if (wish.blind ?? (await isDue(choice, wish, report, host))) {
    const cut = await blindCut(named, wish, known, host, run)
    if (!('wrong' in cut)) return blindAnswer(await keep(cut), cut, wish, aside)
    if (wish.blind) {
      return refused(`There is no blind reel of ${id}: ${cut.wrong}. Send it without "blind".`)
    }
  }
  const { asked } = choice
  if (asked.length === 0) return refused(nothingToAsk(id, choice))
  const document: ReelDocument = {
    ...{ title: titleOf(named), of: id },
    places: asked.map(({ claim, question, at }, index) => ({
      ...{ number: index + 1, question, at, code: claim.code },
      ...(isNear(claim, report) && { near: true }),
    })),
  }
  const reel = await keep({ audio: cutOut(audio, asked), document })
  return plainAnswer(reel, document, choice, aside)
}

const secondsOf = ({ channels: [{ length }], sampleRate }: PlanarAudio): number =>
  length / sampleRate

const titleOf = ({ title }: NamedAudio): string => `Reel of ${title}`

/** Whether something only came near to being what it is called. */
const isNear = (claim: Claim, { close = [] }: Report): boolean =>
  close.some((each) => each === claim)

// --- What is said of the sound --------------------------------------------------------------------

/**
 * The report of a sound, with the times of what it says. One that was kept
 * before there were any is made anew, and stays as it was where it is kept.
 */
async function whatIsKnown(
  { title, round, work }: NamedAudio,
  audio: PlanarAudio,
  host: ToolHost,
  { signal }: Required<ToolRun>,
): Promise<Known> {
  const { workers, held } = host
  if (work?.kind !== 'piece') {
    const report = work?.report.close
      ? work.report
      : (await reportSound(title, { audio, round }, { workers, signal })).report
    const wrong = 'one place of it would be rendered again, which is done with a piece'
    return { report, remade: () => Promise.resolve({ wrong: `${wrong} that was made here` }) }
  }
  const { document } = work
  // What the person was told of it, which can be beside recordings of theirs.
  const report = await asTold(work, host)
  const { piece, issues } = await checkPiece(document, { finder: soundFinder(host) })
  if (!piece) {
    const why = issues.filter(({ kind }) => kind === 'wrong').map(issueLine)
    return {
      report: report.close
        ? report
        : (await reportSound(title, { audio, round }, { workers, signal })).report,
      remade: () =>
        Promise.resolve({ wrong: `it cannot be made again, because ${why.at(0) ?? ''}` }),
    }
  }
  const make = async (its: Piece): Promise<Unspoilt> => {
    const rendered = await renderPiece(its, { workers, held, signal })
    const { report, claims } = await reportEverywhere(rendered, document, { workers, signal })
    return { rendered, document, claims, report: await asTold({ ...work, report }, host) }
  }
  let made: Promise<Unspoilt> | undefined
  const remade = (): Promise<Unspoilt> => (made ??= make(piece))
  return {
    ...{ timeline: timelineOf(piece), remade },
    report: report.close ? report : (await remade()).report,
  }
}

/** What is wrong with the codes that are asked for. Undefined where the report has all of them. */
function lacking(only: readonly string[] = [], report: Report): string | undefined {
  const { problems, remarks, close = [] } = report
  const has = new Set<string>([...problems, ...remarks, ...close].map(({ code }) => code))
  const lacks = only.filter((code) => !has.has(code))
  if (lacks.length === 0) return undefined
  const its = has.size === 0 ? NOTHING : `It has ${listed([...has])}.`
  return `has no ${listed(lacks, 'or')}. ${its}`
}

// --- A blind one -------------------------------------------------------------------------------------

/** Whether the next one is blind by itself: none of the last three was, and there is something to ask about beside its own two places. */
async function isDue(
  { asked }: Choice,
  { seconds }: Wish,
  report: Report,
  { records }: ToolHost,
): Promise<boolean> {
  const isAsked = asked.some(({ claim }) => !isNear(claim, report))
  if (!records || !isAsked || mostPlaces(seconds) < LEAST_BLIND) return false
  const made = [...(await reelsMade(records))].sort((a, b) => (a.when < b.when ? -1 : 1))
  const last = made.slice(1 - ONE_IN)
  return last.length === ONE_IN - 1 && !last.some(({ blind }) => blind)
}

async function blindCut(
  named: NamedAudio,
  { seconds, only }: Wish,
  { remade }: Known,
  host: ToolHost,
  { signal, onProgress }: Required<ToolRun>,
): Promise<Cut | { readonly wrong: string }> {
  const { workers, held, works, records } = host
  if (!records) {
    return { wrong: 'which place was spoilt is kept for later, and nothing is kept here' }
  }
  const piece = await remade()
  if ('wrong' in piece) return piece
  onProgress(KNOWN, 'making it')
  const title = titleOf(named)
  const newest = await works.newest({ kind: 'reel', title })
  const { name, version } = newest
    ? readWorkName(newest.name, 'reel')
    : { name: nameOfTitle(title, 'reel'), version: 0 }
  const reel = await blindReel(piece, {
    // The name it gets, so that the next one is another.
    name: versionName(name, Number(version) + 1),
    ...{ seconds, only, finder: soundFinder(host), workers, held, signal },
  })
  if ('wrong' in reel) return reel
  const { audio, truth, everywhere } = reel
  const places = truth.map(({ number }) => ({ number, question: BLIND_QUESTION }))
  // Another one can have its name and as many places, and what was spoilt is found by its document.
  const digest = digestOf(JSON.stringify([piece.document, seconds, only]))
  const document: ReelDocument = { ...{ title, of: named.id, blind: true, digest }, places }
  return { audio, document, hidden: { truth, everywhere } }
}

/** What was made here that a call names, by its name or by the place of its file. Undefined for what comes from elsewhere. */
async function madeHere(
  { id, work }: NamedAudio,
  { works }: Pick<ToolHost, 'works'>,
): Promise<KeptWork | undefined> {
  const [, file] = /([^/\\]+)\.wav$/i.exec(id) ?? []
  if (file === undefined) return work
  const found = await works.open(file)
  return 'work' in found ? found.work : undefined
}

/** Why something that a call names is not measured: what is wrong in a blind reel is for a person to find. Undefined for all else. */
export async function whyUnmeasured(
  named: NamedAudio,
  host: Pick<ToolHost, 'works'>,
): Promise<string | undefined> {
  const made = await madeHere(named, host)
  return made && readReel(made)?.blind
    ? `${made.name} is a blind reel, and is not measured: what is wrong in it is for the person to find. keep_verdict tells it once their answers are kept.`
    : undefined
}

// --- Kept --------------------------------------------------------------------------------------------

async function keptReel(
  { id }: NamedAudio,
  { credits }: Report,
  { audio, document, hidden }: Cut,
  { workers, works, records }: ToolHost,
  { signal, onProgress }: Required<ToolRun>,
): Promise<KeptWork> {
  onProgress(CUT, 'measuring')
  const { title } = document
  const measured = await reportSound(title, { audio, round: false }, { workers, signal })
  const report = withoutItsEnd(measured.report)
  const { format, whole } = report
  signal.throwIfAborted()
  const reel = await works.keep(
    {
      ...{ kind: 'reel', title, document: asDocument(document) },
      report: {
        ...(hidden ? { format, title, problems: [], remarks: [], whole } : report),
        ...(credits && { credits }),
      },
    },
    [audio],
  )
  const when = new Date().toISOString()
  const record = { name: reel.name, of: id, blind: hidden !== undefined, when, ...hidden }
  if (records) await keepReel(records, reel, record)
  return reel
}

// --- What is answered ----------------------------------------------------------------------------------

const WHOLE = 'Let the person hear the whole of it.'
const NOTHING = 'It has no problem and no remark.'

const stillMaking = (named: NamedAudio, { done }: HowFar): ToolAnswer => ({
  text: `The reel of ${named.id} is being made: ${Math.floor(done * 100)}% is done. Send the same call again: that waits for it, and answers with it.`,
  data: { making: nameOfTitle(titleOf(named), 'reel'), done },
})

const madeLines = (
  { name, files, report }: KeptWork,
  { of, places: { length } }: ReelDocument,
  aside: readonly string[],
): string[] => [
  `${name} is made: ${report.whole.seconds.toFixed(1)} s cut out of ${of}, in ${counted(length, 'place')}. ${length === 1 ? 'One tick comes before it.' : 'As many ticks come before each as its number.'}`,
  ...fileLines(files),
  ...aside,
]

/** How the answers to a reel are sent on: every other number a yes, for an example. */
function answersTo({ name }: KeptWork, { places }: ReelDocument): string {
  const numbers = places.map(({ number }) => number)
  const [yes, no] = [1, 0].map((odd) => numbers.filter((number) => number % 2 === odd))
  const answers = { of: name, yes, ...(no.length > 0 && { no }) }
  return `Then keep what they say: keep_verdict with ${JSON.stringify(answers)}.`
}

function plainAnswer(
  reel: KeptWork,
  document: ReelDocument,
  { left, ofAll }: Choice,
  aside: readonly string[],
): ToolAnswer {
  const { places } = document
  const [questions, byNumber] = places.length === 1 ? ['question', ''] : ['questions', ' by number']
  return {
    text: [
      ...madeLines(reel, document, aside),
      ...places.map(
        ({ number, question, at, near }) =>
          `${number}. from ${at ? timeSaid(at) : ''}: ${question}${near ? ' (It came near to that, and is no problem in the report.)' : ''}`,
      ),
      `Give the person the file with the ${questions}, and ask for a yes or a no${byNumber}. A yes agrees with the report. ${answersTo(reel, document)}`,
      ...leftLines(left),
      ...(ofAll.length > 0
        ? [`True of all of it, so heard in every place: ${listed(codesOf(ofAll))}.`]
        : []),
    ].join('\n'),
    data: { ...dataOf(reel), ...asDocument(document) },
  }
}

const codesOf = (claims: readonly Claim[]): string[] => [...new Set(claims.map(({ code }) => code))]

/** What is heard somewhere and not asked about, and why. */
function leftLines(left: readonly LeftOut[]): string[] {
  if (left.length === 0) return []
  const said = ({ claim, at }: LeftOut): string => `${claim.code} at ${timeSaid(at)}`
  const beside = left.filter(({ number }) => number !== undefined)
  const without = left.filter(({ number }) => number === undefined)
  return [
    ...(beside.length > 0
      ? [
          `Heard in the place of another, and not asked about: ${listedShort(beside.map((each) => `${said(each)}, in number ${each.number}`))}.`,
        ]
      : []),
    ...(without.length > 0 ? [`There was no room for ${listedShort(without.map(said))}.`] : []),
    `${JSON.stringify({ only: codesOf(left.map(({ claim }) => claim)) })} asks about what was left out.`,
  ]
}

function nothingToAsk(id: string, { ofAll }: Choice): string {
  const codes = codesOf(ofAll)
  return codes.length === 0
    ? `The report of ${id} has no problem and no remark, so there is nothing to ask about. ${WHOLE}`
    : `No place of ${id} is asked about: ${listed(codes)} ${codes.length === 1 ? 'is' : 'are'} true of all of it. ${WHOLE}`
}

/** Says what a person has to be told of a blind one, and nothing that tells its places apart. */
function blindAnswer(
  reel: KeptWork,
  { document, hidden }: Cut,
  { blind }: Wish,
  aside: readonly string[],
): ToolAnswer {
  const kinds = hidden?.truth?.map(({ what }) => what) ?? []
  const hasClean = kinds.includes('clean')
  const found = kinds.filter((what) => what === 'found').length
  const has = [
    'One place of it was spoilt on purpose',
    ...(hasClean ? ['one is where nothing was found'] : []),
    ...(found > 0 ? [`the report speaks of the other${found > 1 ? 's' : ''}`] : []),
  ]
  const { places } = document
  return {
    text: [
      ...madeLines(reel, document, aside),
      [
        `It is a blind one, as ${blind ? 'was asked' : 'every fourth is'}.`,
        `${has.slice(0, -1).join(', ')}, and ${has.at(-1)}.`,
        ...(hasClean ? [] : ['There was no room for one where nothing was found.']),
        'Tell the person that before they listen.',
      ].join(' '),
      `Ask them the same of each, 1 to ${places.length}: ${BLIND_QUESTION}`,
      `${answersTo(reel, document)} It answers which place was which, and when each is in the piece.`,
    ].join('\n'),
    data: { ...dataOf(reel), ...asDocument(document) },
  }
}

// --- The tool --------------------------------------------------------------------------------------------

export const makeReel: HeadlessTool = {
  name: 'make_reel',
  title: 'Cut out the seconds in doubt',
  description: [
    'Cuts the seconds of a piece that its report is in doubt about into one short file, for a person to hear. Each place begins with as many ticks as its number, and the answer has a question for each that they can answer with yes or no:',
    '{"of":"harbour-at-six@2"}',
    'Give them the file with the questions and ask for the numbers, then send what they say to keep_verdict. {"only":["hidden_part"]} asks about some codes of the report alone. Every fourth file is a blind one: one place in it was spoilt on purpose, and one is where nothing was found. It is said when it is, and has to be told to the person. Which it was is answered by keep_verdict.',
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
          'Codes of its report to ask about, such as hidden_part. All of them unless given.',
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
