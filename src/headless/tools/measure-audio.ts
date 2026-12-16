// The tool that measures what is there already: something that was made, a
// sound of the library or a file, whole or a stretch of it, alone or beside
// another. It makes nothing and keeps nothing. What was made has its report
// since then, which knows more of it than its samples do, so that is told again
// and not measured.

import { scoreIn } from '../listening/verdicts'
import { compareReports, type Report, reportSound, reportText } from '../report'
import { amount, quoted } from '../say'
import { type ToolHost } from './host'
import { dataOf, fileLines, variationLines } from './make'
import { type Nowhere, saidWhole } from './memory-works'
import { audioNamed, type NamedAudio } from './named-audio'
import { notBeside, profileInstead, toldOnce } from './profiles'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'
import { type KeptWork, type WorkFiles } from './works'

/** How much of the way it is when all is read, and when it is measured. */
const READ = 0.35
const MEASURED = 0.9

/** A stretch of a sound, in seconds. Without an end it goes on to that of the sound. */
interface Span {
  readonly from: number
  readonly to?: number
}

interface Asked extends Partial<Span> {
  readonly of: string
  readonly against?: string
  readonly picture?: boolean
  readonly profile?: string
}

/** A sound that only has to be measured. */
interface Side {
  readonly id: string
  readonly files?: WorkFiles
  /** Its id, with what it is called. */
  readonly name: string
  /** The same with what it is, and which stretch of it. */
  readonly about: string
  /** What there is to say of it that its report does not. */
  readonly lines: readonly string[]
  /** Whether nobody is asked to change it. */
  readonly found: boolean
  readonly measure: () => Promise<{
    readonly report: Report
    readonly picture: () => Promise<Uint8Array | undefined>
  }>
}

async function measureNamed(
  asked: Asked,
  host: ToolHost,
  { signal, onProgress }: ToolRun,
): Promise<ToolAnswer> {
  const { of, against, from = 0, to, picture = false, profile } = asked
  const tell = (done: number, said: string): void => {
    onProgress?.(done, said)
    signal?.throwIfAborted()
  }
  tell(0, 'reading')
  const [its, other, unknown] = await Promise.all([
    audioNamed(of, host),
    against === undefined ? undefined : audioNamed(against, host),
    notBeside(profile, host),
  ])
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
    [its, ...(other ? [other] : [])].map(async (named) =>
      named.work && isAll(named.work)
        ? kept(named.work, named, host)
        : cutOut(named, { from, to }, host, signal),
    ),
  )
  const outside = read.flatMap((side) => ('wrong' in side ? [side.wrong] : []))
  if (outside.length > 0) return refused(outside.join('\n'))
  const [side, beside] = read.flatMap((side) => ('wrong' in side ? [] : [side]))

  tell(READ, 'measuring')
  const [{ report: plain, picture: draw }, set] = await Promise.all(
    [side, ...(beside ? [beside] : [])].map(({ measure }) => measure()),
  )
  const piece = its.work?.kind === 'piece' ? its.work : undefined
  const { report, lines } = await toldOnce(plain, profile, host, piece)
  if (picture) tell(MEASURED, 'drawing')
  const drawn = picture ? await draw() : undefined
  const isStretch = from > 0 || to !== undefined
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
      '',
      reportText(report, {
        found: side.found,
        beside: set && { name: beside.name, changes: compareReports(set.report, plain) },
        score: await scoreIn(host),
      }),
    ].join('\n'),
    data: dataOf({ name: side.id, files: side.files, report }),
    ...(drawn && { pictures: [drawn] }),
  }
}

/** Why a field leads to no sound. With the name of a profile in it, that is said, and the call that reads a sound beside one. */
async function lostSaid(
  field: 'of' | 'against',
  lost: Nowhere,
  { against, ...asked }: Asked,
  host: ToolHost,
): Promise<string> {
  const instead = await profileInstead((field === 'of' ? asked.of : against) ?? '', host)
  if (!instead) return `${field}: ${saidWhole(lost)}`
  const { title, said } = instead
  const call = JSON.stringify({ ...asked, ...(field === 'of' && { of: '…' }), profile: title })
  return `${field}: ${said} ${call} reads a sound beside it.`
}

const called = (id: string, title: string): string => `${id} (${quoted(title)})`

/** Something that was made, with the report and the picture it has since then. */
function kept(work: KeptWork, { title, what }: NamedAudio, { works }: ToolHost): Side {
  const { name: id, files, report } = work
  const name = called(id, title)
  return {
    ...{ id, files, name, about: `${name}, ${what}`, lines: variationLines(work), found: false },
    measure: () => Promise.resolve({ report, picture: () => works.picture(id) }),
  }
}

/** Reads a sound, or a stretch of it, or says why nothing of it is there. */
async function cutOut(
  { id, title, what, said, round, read }: NamedAudio,
  { from, to }: Span,
  { workers }: ToolHost,
  signal: AbortSignal | undefined,
): Promise<Side | { readonly wrong: string }> {
  const { channels, sampleRate } = await read()
  const { length } = channels[0]
  const first = Math.round(from * sampleRate)
  const end = to === undefined ? length : Math.min(length, Math.round(to * sampleRate))
  const name = called(id, title)
  const seconds = (frames: number): string => `${amount(frames / sampleRate)} s`
  if (end <= first) {
    const asked = `from ${amount(from)} s ${to === undefined ? 'on' : `to ${amount(to)} s`}`
    return {
      wrong: `${name} is ${seconds(length)} long. There is nothing of it ${asked}: "from" has to be less than that, and "to" more than "from".`,
    }
  }
  const isCut = end - first < length
  const goesRound = round && !isCut
  const heard = channels.slice(0, 2)
  const audio = {
    channels: isCut ? heard.map((channel) => channel.slice(first, end)) : heard,
    sampleRate,
  }
  return {
    ...{ id, name, found: true },
    about: `${name}, ${what}${isCut ? `, from ${seconds(first)} to ${seconds(end)}` : ''}`,
    lines: [
      ...(said === undefined ? [] : [`${said}.`]),
      ...(goesRound ? [`${id} was measured as one that goes round.`] : []),
      ...(channels.length > heard.length
        ? [`${id} has ${channels.length} channels, and the first two were measured.`]
        : []),
    ],
    async measure() {
      const job = { audio, round: goesRound }
      const { report, picture } = await reportSound(title, job, { workers, signal })
      // A stretch stops where it was asked to, and that is no fault of the sound.
      const isStopped = end < length || round
      const problems = report.problems.filter(({ code }) => !isStopped || code !== 'cut_ending')
      return { report: { ...report, problems }, picture }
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
    'The first measures one stretch of it. The second says what is different in it beside another sound, such as a piece it should come near to, or an earlier version. With "from" and "to" the same stretch of both is measured. What was made is answered with the report it has, unless a stretch or one variation of it is asked for.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      of: {
        type: 'string',
        description:
          'What to measure: harbour-at-six@2, or harbour-at-six for the newest, footstep@1-3 for the third variation of a sound, a sound of the library by its id or its whole name, or a file by its place, such as ~/Music/reference.wav.',
      },
      against: {
        type: 'string',
        description:
          'Another sound, named in the same way. The report says what is different in "of" beside it.',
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
          'What it is read beside, this once: recordings, by their name in make_profile, or "none" for an even mix. Unless given, a piece is read beside what it goes by, which "profile" in make_music changes.',
      },
    },
    required: ['of'],
    additionalProperties: false,
  },
  reach: 'open',
  run: (args, host, run) => measureNamed(args as unknown as Asked, host, run),
}
