// The tool that measures what is there already: something that was made, a
// sound of the library or a file, whole or a stretch of it, alone or beside
// another. It makes nothing and keeps nothing. What was made has its report
// since then, which knows more of it than its samples do, so that is told again
// and not measured.

import { eased } from '../listening/line-up'
import {
  asMade,
  compareReports,
  type Report,
  reportSound,
  reportText,
  withoutItsEnd,
  withoutItsSides,
} from '../report'
import { rounded } from '../report/say'
import { amount, idAndName } from '../say'
import { toldBefore } from './heard'
import { type ToolHost } from './host'
import { type Nowhere, saidWhole } from './memory-works'
import { isPlace } from './named'
import { audioNamed, channelsSaid, type NamedAudio, type Stretch } from './named-audio'
import { notBeside, profileInstead, toldBeside, toldOnce } from './profiles'
import { playedAnew } from './played-anew'
import { asCall, dataOf, fileLines, olderReport, variationLines } from './say-work'
import { endedAfter, stillWrongAbove } from './still-wrong'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'
import { madeHere, whyUnmeasured } from './unmeasured'
import { isAnswered, type KeptWork, type WorkFiles, type WorkKind } from './works'

/** How much of the way it is when all is read, and when it is measured. */
const READ = 0.35
const MEASURED = 0.9

/**
 * How long a stretch is let in and out where it is cut, in seconds, and how
 * much of a short one that may be. A wave that is cut off is a step, which has
 * highs and air that the sound itself does not have.
 */
const EASE_SEC = 0.005
const MOST_EASED = 0.05

/** A stretch is in seconds. Without an end it goes on to that of the sound. */
interface Asked extends Stretch {
  readonly of: string
  readonly against?: string
  readonly picture?: boolean
  readonly profile?: string
}

/** A sound that only has to be measured. */
interface Side {
  readonly id: string
  readonly files?: WorkFiles
  /** What it is, where it was made here and all of it is measured. */
  readonly work?: KeptWork
  /** Its id, with what it is called. */
  readonly name: string
  /** The same with what it is, and which stretch of it. */
  readonly about: string
  /** What there is to say of it that its report does not. */
  readonly lines: readonly string[]
  /** Whether nobody is asked to change it. */
  readonly found: boolean
  /** Whether less than all of it is measured. */
  readonly isCut: boolean
  /** Whether it is over before it ends, so that nothing is known of how it does. */
  readonly stopsShort: boolean
  readonly measure: () => Promise<{
    readonly report: Report
    readonly picture: () => Promise<Uint8Array | undefined>
  }>
}

async function measureNamed(
  asked: Asked,
  whole: ToolHost,
  { signal, onProgress }: ToolRun,
): Promise<ToolAnswer> {
  const { of, against, from = 0, to, picture = false, profile } = asked
  const tell = (done: number, said: string): void => {
    onProgress?.(done, said)
    signal?.throwIfAborted()
  }
  tell(0, 'reading')
  const host = endedBy(signal, whole)
  const isStretch = from > 0 || to !== undefined
  const named = (name: string) => audioNamed(name, host, isStretch ? { from, to } : undefined)
  const [its, other, unknown] = await Promise.all([
    named(of),
    against === undefined ? undefined : named(against),
    notBeside(profile, host),
  ])
  signal?.throwIfAborted()
  if ('wrong' in its || (other && 'wrong' in other) || unknown !== undefined) {
    const lost = await Promise.all([
      ...('wrong' in its ? [lostSaid('of', its, asked, host)] : []),
      ...(other && 'wrong' in other ? [lostSaid('against', other, asked, host)] : []),
    ])
    return refused([...lost, ...(unknown === undefined ? [] : [`profile: ${unknown}`])].join('\n'))
  }

  const isAll = ({ report: { whole } }: KeptWork): boolean =>
    from === 0 && (to === undefined || to >= whole.seconds)
  const read = await Promise.all(
    [its, ...(other ? [other] : [])].map(async (named) => {
      const wrong = whyUnmeasured(await madeHere(named, host))
      if (wrong !== undefined) return { wrong }
      return named.work && isAll(named.work)
        ? kept(named.work, named, host)
        : cutOut(named, { from, to }, host, signal)
    }),
  )
  const outside = read.flatMap((side) => ('wrong' in side ? [side.wrong] : []))
  if (outside.length > 0) return refused(outside.join('\n'))
  const [side, beside] = read.flatMap((side) => ('wrong' in side ? [] : [side]))

  tell(READ, 'measuring')
  const [{ report: plain, picture: draw }, set] = await Promise.all(
    [side, ...(beside ? [beside] : [])].map(({ measure }) => measure()),
  )
  const piece = its.work?.kind === 'piece' ? its.work : undefined
  const game = its.work?.kind === 'rehearsal' ? its.work : undefined
  const isWhole = its.work ? isAll(its.work) : !isStretch
  const { isCut } = side
  const { report, lines } = await toldOnce(plain, profile, host, piece, isCut)
  // What is worth a look in both can be compared only where they are read beside the same, in the same way.
  const setBeside = set && (await toldBeside(set.report, report.profile?.title, host, isCut)).report
  // How one of them ends is no word on the other where that stops short.
  const ended = side.stopsShort || beside?.stopsShort ? withoutItsEnd : (its: Report) => its
  // What each was made from tells what no figure does, but between two kinds every field is another.
  const works =
    beside?.work && side.work?.kind === beside.work.kind
      ? ([beside.work, side.work] as const)
      : undefined
  const { unread = [], ...told } = await toldBefore(
    side.id,
    host,
    isWhole ? { variations: its.work?.variations ?? 1, report } : undefined,
  )
  const above = piece && isWhole ? await stillWrongAbove(piece, host) : []
  if (picture) tell(MEASURED, 'drawing')
  const drawn = picture ? await draw() : undefined
  return {
    text: [
      `This is ${side.about}.`,
      ...fileLines(side.files),
      ...side.lines,
      ...lines,
      ...(from > 0 ? [`The times below are counted from ${amount(from)} s of it.`] : []),
      ...(beside ? [`It is set beside ${beside.about}.`, ...beside.lines] : []),
      // "Nothing is different" would else be read as a word on a stretch beside all of it.
      ...(beside?.id === side.id
        ? [
            `Both are the same, so nothing can be different.${isStretch ? ' All of it is measured without "from" and "to".' : ''}`,
          ]
        : []),
      ...unread,
      ...(above.length > 0 ? ['', ...above] : []),
      '',
      endedAfter(
        above,
        reportText(toldWhole(report), {
          ...{ found: side.found, kept: side.files !== undefined, allUnseen: true },
          // What nobody looked at is told of all of a piece, and of a game by the sides that were measured.
          cutFrom: game ? { ...game.report, whole: report.whole } : piece?.report,
          beside: setBeside && {
            name: beside.name,
            changes: compareReports(
              ended(setBeside),
              ended(report),
              'beside',
              works && [works[0].document, works[1].document],
              works && playedAnew(...works),
            ),
          },
          ...told,
        }),
      ),
    ].join('\n'),
    data: dataOf({ name: side.id, files: side.files, report }),
    ...(drawn && { pictures: [drawn] }),
  }
}

/** A report whose text names each figure that lies outside of recordings: where a sound lies beside them is what is asked here. */
const toldWhole = ({ profile, ...report }: Report): Report =>
  profile ? { ...report, profile: { ...profile, isToldWhole: true } } : report

/** A host whose files are read no further once a call is ended. */
function endedBy(signal: AbortSignal | undefined, host: ToolHost): ToolHost {
  const { openFile, hearFile } = host
  return {
    ...host,
    ...(openFile && { openFile: (place, run) => openFile(place, { ...run, signal }) }),
    ...(hearFile && { hearFile: (place) => hearFile(place, { signal }) }),
  }
}

/**
 * Why a field leads to no sound. With the name of a profile in it, that is
 * said, and the call that reads a sound beside one. With a folder it is mostly
 * the recordings in it that are meant, and what measures those is another tool.
 */
async function lostSaid(
  field: 'of' | 'against',
  lost: Nowhere,
  { against, ...asked }: Asked,
  host: ToolHost,
): Promise<string> {
  const name = (field === 'of' ? asked.of : against) ?? ''
  const instead = await profileInstead(name, host)
  if (!instead) {
    const inIt = isPlace(name) && (await host.openFolder?.(name).catch(() => undefined))
    return `${field}: ${inIt ? folderSaid(name) : saidWhole(lost)}`
  }
  const { title, said } = instead
  const call = JSON.stringify({ ...asked, ...(field === 'of' && { of: '…' }), profile: title })
  return `${field}: ${said} ${call} reads a sound beside it.`
}

/** What is said of a folder: what its recordings are for, which are no sounds to play. */
const folderSaid = (place: string): string =>
  [
    `"${place}" is a folder.`,
    `make_profile ${asCall({ name: '…', of: [place] })} keeps what the recordings in it measure, and "profile" then reads a piece beside them.`,
    'One of them is measured where its own file is named.',
    'add_sounds is for sounds to play, which finished records are not.',
  ].join(' ')

/** Something that was made, with the report and the picture it has since then. */
function kept(work: KeptWork, { title, what }: NamedAudio, { works, liveMix }: ToolHost): Side {
  const { name: id, files, report, kind } = work
  const name = idAndName({ id, name: title })
  return {
    ...{ id, files, work, name, about: `${name}, ${what}` },
    // What a person is to answer is cut or played by other tools, and no change makes it anew.
    lines: [...variationLines(work), ...(isAnswered(kind) ? [] : olderReport(work, liveMix))],
    ...{ found: false, isCut: false, stopsShort: isStopped(kind) },
    measure: () => Promise.resolve({ report, picture: () => works.picture(id) }),
  }
}

/** Whether it is over with something else: what a person is to answer with its last question, and a rehearsal with its script. */
const isStopped = (kind: WorkKind | undefined): boolean =>
  kind !== undefined && (kind === 'rehearsal' || isAnswered(kind))

/** From when to when a file that is a stretch of a game is of its script, by whose seconds its report is told. */
const ofScript = ([from, to]: readonly [number, number]): string =>
  `It is the script from ${amount(from)} to ${amount(to)} s, and here the seconds of its file count, from 0 on`

/** The seconds of such a file for those of the script that were asked for. Nothing where they are not in it. */
function inFile(
  { from: asked = 0, to: until = Infinity }: Stretch,
  [from, to]: readonly [number, number],
): string {
  if (asked < from || asked >= to || until <= asked) return ''
  const its = { from: rounded(asked - from, 3), to: rounded(Math.min(until, to) - from, 3) }
  return `: ${JSON.stringify(its)} has what the script has there`
}

/** Reads a sound, or a stretch of it, or says why nothing of it is there. */
async function cutOut(
  { id, title, kind, document, what, said, round, read, work }: NamedAudio,
  { from = 0, to }: Stretch,
  { workers }: ToolHost,
  signal: AbortSignal | undefined,
): Promise<Side | { readonly wrong: string }> {
  const { channels, sampleRate, wholeSeconds } = await read()
  // Of a long file nothing was read but the stretch.
  const isCutOut = wholeSeconds !== undefined
  const length = isCutOut ? Math.round(wholeSeconds * sampleRate) : channels[0].length
  const first = Math.round(from * sampleRate)
  const end = to === undefined ? length : Math.min(length, Math.round(to * sampleRate))
  const name = idAndName({ id, name: title })
  const seconds = (frames: number): string => `${amount(frames / sampleRate)} s`
  const stretch = work?.report.game?.stretch
  if (end <= first) {
    const asked = `from ${amount(from)} s ${to === undefined ? 'on' : `to ${amount(to)} s`}`
    const more = stretch ? ` ${ofScript(stretch)}${inFile({ from, to }, stretch)}.` : ''
    return {
      wrong: `${name} is ${seconds(length)} long. There is nothing of it ${asked}: "from" has to be less than that, and "to" more than "from".${more}`,
    }
  }
  const isCut = end - first < length
  const goesRound = round && !isCut
  const cut = isCutOut ? channels : channels.map((channel) => channel.subarray(first, end))
  const asRead = { channels: cut.slice(0, 2), sampleRate }
  const easeSec = Math.min(EASE_SEC, ((end - first) / sampleRate) * MOST_EASED)
  const audio = isCut ? eased(asRead, easeSec, { start: first > 0, end: end < length }) : asRead
  const stopsShort = end < length || isStopped(kind)
  return {
    ...{ id, name, found: kind === undefined, isCut, stopsShort },
    about: `${name}, ${what}${isCut ? `, from ${seconds(first)} to ${seconds(end)}` : ''}`,
    lines: [
      ...(said === undefined ? [] : [`${said}.`]),
      ...(stretch ? [`${ofScript(stretch)}.`] : []),
      ...(goesRound ? [`${id} was measured as one that goes round.`] : []),
      ...channelsSaid(id, cut),
    ],
    async measure() {
      const job = { audio, round: goesRound }
      const run = { workers, signal, from: first / sampleRate }
      const { report: plain, picture } = await reportSound(title, job, run)
      const made = document ? asMade(plain, document, work?.report) : plain
      const report = kind === 'rehearsal' ? withoutItsSides(made) : made
      // What goes round has no end.
      return { report: round || stopsShort ? withoutItsEnd(report) : report, picture }
    },
  }
}

// --- The tool --------------------------------------------------------------------------------------

export const measureAudio: HeadlessTool = {
  name: 'measure_audio',
  title: 'Measure a sound',
  description: [
    'Measures a sound that is there already, and answers with a report like the one of what is made: its loudness, its peaks, its balance, its width, its silences, and what is wrong with it. It makes nothing. "of" is something that was made, a sound of the library, or a file:',
    '{"of":"harbour-at-six@2","from":32,"to":48}',
    '{"of":"harbour-at-six@2","against":"~/Music/reference.wav"}',
    'The first measures one stretch of it, which is also how a file of more than ten minutes is measured. The second says what is different in it beside another sound, such as a piece it should come near to, or an earlier version. With "from" and "to" the same stretch of both is measured. What was made is answered with the report it has, unless a stretch or one variation of it is asked for.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      of: {
        type: 'string',
        description:
          'harbour-at-six@2, or harbour-at-six for the newest, footstep@1-3 for the third variation of a sound, a sound of the library by its id or its whole name, or a file by its place.',
      },
      against: {
        type: 'string',
        description: 'Another sound, named in the same way.',
      },
      from: {
        type: 'number',
        minimum: 0,
        description: 'Where a stretch of it begins, in seconds. Its start unless given.',
      },
      to: {
        type: 'number',
        minimum: 0,
        description: 'Where the stretch ends, in seconds. Its end unless given.',
      },
      picture: {
        type: 'boolean',
        description: 'Shows its picture: the sound over time and its spectrum.',
      },
      profile: {
        type: 'string',
        description:
          'What it is read beside, this once: recordings, by their name in make_profile, which lists them with {}, or "none" for an even mix. Unless given, a piece is read beside what it goes by, which "profile" in make_music changes.',
      },
    },
    required: ['of'],
    additionalProperties: false,
  },
  reach: 'open',
  run: (args, host, run) => measureNamed(args as unknown as Asked, host, run),
}
