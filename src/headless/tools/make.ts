// What every tool that makes something does alike. It takes a whole document,
// or a change to one that was made before. It says all that is wrong with it
// at once, and keeps it, so that the next call sends only what puts it right.
// It makes it, or waits for it where it is being made already. And it answers
// with its name, its files and its report.

import { canonicalJson, type JsonObject, sameJson } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { refusedKeys } from '../change'
import { issueLine, type Issue } from '../issues'
import { compareReports, type Report, reportText } from '../report'
import { counted, quoted } from '../say'
import { type ToolHost } from './host'
import { type HowFar, type Order, type Outcome } from './making'
import { saidWhole } from './memory-works'
import { refused, type ToolAnswer, type ToolRun } from './tool'
import {
  type FoundWork,
  type KeptWork,
  nameOfTitle,
  readWorkName,
  versionName,
  type WorkFiles,
  type WorkKind,
} from './works'

/** How much is said of one document. */
const MOST_WRONG = 24
const MOST_MENDED = 12
const MOST_FILES = 6

/** What was made, before it is kept. */
export interface Product {
  /** One, or each of its variations. */
  readonly audio: readonly PlanarAudio[]
  readonly report: Report
  readonly picture?: Uint8Array
}

/** A document that was read. */
export interface Read<T> {
  /** What can be made of it. Null when something in it is wrong. */
  readonly thing: T | null
  /** The document to keep. Null when none can be kept. */
  readonly document: JsonObject | null
  readonly issues: readonly Issue[]
}

/** What one kind of thing has of its own: how it is read, changed and made. */
export interface Craft<T> {
  readonly kind: WorkKind
  /** The argument a whole document is sent in. */
  readonly field: string
  read(document: JsonObject, host: ToolHost): Promise<Read<T>>
  change(base: JsonObject, change: JsonObject): { document: JsonObject; issues: readonly Issue[] }
  /** Whether a document has what a whole one cannot do without, or else what it lacks, in words. */
  lacks(document: JsonObject): string | undefined
  /** What it comes to, with nothing rendered. */
  outline(thing: T): string
  make(thing: T, document: JsonObject, host: ToolHost, run: Required<ToolRun>): Promise<Product>
}

/** Who makes each kind of thing, and what it is called. */
const MAKERS: Readonly<Record<WorkKind, readonly [tool: string, what: string]>> = {
  piece: ['make_music', 'a piece'],
  sound: ['make_sound', 'a sound'],
  rehearsal: ['rehearse_game_audio', 'a rehearsal'],
}

interface Asked {
  readonly from?: string
  readonly change?: JsonObject
  readonly check?: boolean
  readonly picture?: boolean
  readonly stop?: boolean
}

/** A document to make something of, with what was mended in it on the way. */
interface Start {
  readonly document: JsonObject
  readonly issues: readonly Issue[]
  /** What it was changed from. */
  readonly before?: KeptWork
}

/** A finished work, with what is said of it beside its report. */
interface Made {
  readonly work: KeptWork
  readonly issues: readonly Issue[]
  /** What it is set against. */
  readonly before?: KeptWork
  readonly picture?: Uint8Array
}

/** Answers one call of a making tool. */
export async function makeWith<T>(
  craft: Craft<T>,
  args: JsonObject,
  host: ToolHost,
  run: ToolRun,
): Promise<ToolAnswer> {
  const { from, change, check = false, picture = false, stop = false } = args as Asked
  const { field, kind } = craft
  const whole = args[field] as JsonObject | undefined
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
  if (stop) return stopped(name, kind, host)

  const answered = (outcome: Outcome<Made>, title: string): ToolAnswer =>
    'made' in outcome ? madeAnswer(outcome.made, picture) : stillMaking(title, outcome.howFar, kind)
  // A name with no version is the newest one, and that is the one being made.
  const inMaking =
    from !== undefined && version === undefined && host.making.has(whileMade(name, kind))
  if (inMaking && !whole) {
    if (change) return refused(waitFirst(name, kind))
    const outcome = await host.making.join<Made>(whileMade(name, kind), run)
    if (outcome) return answered(outcome, name)
  }

  const start = await startOf(craft, { whole, from, change, picture }, host)
  if ('text' in start) return start
  const read = await craft.read(start.document, host)
  const { thing, document } = read
  const issues = [...start.issues, ...read.issues]
  const title = typeof document?.title === 'string' ? document.title : ''
  if (thing === null || document === null || check) {
    const draft = document && (await host.works.draft({ kind, title, document }))
    return thing === null
      ? notMade(issues, draft?.name)
      : checked(craft.outline(thing), issues, draft?.name)
  }

  const newest = await host.works.newest({ kind, title })
  const order: Order<Made> = {
    name: whileMade(nameOfTitle(title, kind), kind),
    content: JSON.stringify(canonicalJson(document)),
    make: async (making) => {
      const product = await craft.make(thing, document, host, making)
      making.signal.throwIfAborted()
      const { audio, report, picture: drawn } = product
      const work = await host.works.keep(
        { kind, title, document, report, ...(start.before ? { from: start.before.name } : {}) },
        audio,
        drawn,
      )
      return { work, issues, before: start.before ?? newest, picture: drawn }
    },
  }
  const isThere = newest && isWhole(newest) && sameJson(newest.document, document)
  // What was made since the last call waited for it is answered as made, and not as there already.
  if (isThere && !host.making.hasOrder(order)) {
    const said = `It is the same as ${newest.name}, so nothing was made.`
    return toldAgain(newest, host, picture, said)
  }
  return answered(await host.making.order(order, run), nameOfTitle(title, kind))
}

// --- What is to be made ---------------------------------------------------------------

/** The document a call comes to, or the answer where it comes to none. */
async function startOf<T>(
  craft: Craft<T>,
  {
    whole,
    from,
    change,
    picture,
  }: Pick<Asked, 'from' | 'change' | 'picture'> & {
    readonly whole?: JsonObject
  },
  host: ToolHost,
): Promise<Start | ToolAnswer> {
  if (from === undefined) return { document: whole ?? {}, issues: [] }
  const { kind, field } = craft
  const found = await host.works.open(from)
  const lacks = whole && craft.lacks(whole)
  if (whole && lacks === undefined) {
    return { document: whole, issues: [], before: workIn(found, kind) }
  }
  if ('wrong' in found) return refused(saidWhole(found))
  const base = 'work' in found ? found.work : found.draft
  if (base.kind !== kind) {
    const [tool, what] = MAKERS[base.kind]
    return refused(`${base.name} is ${what}. A change to it goes to ${tool}.`)
  }
  // A draft is most often a change that went wrong: it is set against the version before it.
  const before = 'work' in found ? found.work : await host.works.newest({ kind, title: base.title })
  const changes = whole ?? change
  if (!changes) {
    return 'work' in found && isWhole(found.work)
      ? toldAgain(found.work, host, picture)
      : { document: base.document, issues: [], before }
  }
  const [bad] = refusedKeys(changes)
  if (bad !== undefined) return refused(`change.${bad}: is a key no document can use`)
  const { document, issues } = craft.change(base.document, changes)
  const asChange: Issue = {
    kind: 'mended',
    path: field,
    message: `has no ${lacks ?? ''}, so it was read as a change to ${base.name}`,
  }
  return { document, issues: whole ? [asChange, ...issues] : issues, before }
}

/** Whether its sound is all there. A person may have deleted a file of it, and then it can be made again. */
const isWhole = ({ files, variations }: KeptWork): boolean =>
  files === undefined || files.audio.length === variations

/** The version that was found, when there is one of this kind. */
const workIn = (found: FoundWork, kind: WorkKind): KeptWork | undefined =>
  'work' in found && found.work.kind === kind ? found.work : undefined

// --- Answers -----------------------------------------------------------------------------

const listOf = (issues: readonly Issue[], most: number): string[] => [
  ...issues.slice(0, most).map((issue) => `- ${issueLine(issue)}`),
  ...(issues.length > most ? [`- and ${issues.length - most} more`] : []),
]

function mendedLines(issues: readonly Issue[]): string[] {
  const mended = issues.filter((issue) => issue.kind === 'mended')
  return mended.length === 0 ? [] : ['filled in or mended:', ...listOf(mended, MOST_MENDED), '']
}

const asCall = (value: JsonObject): string => JSON.stringify(value)

function notMade(issues: readonly Issue[], draft: string | undefined): ToolAnswer {
  const wrong = issues.filter((issue) => issue.kind === 'wrong')
  return refused(
    [
      `Nothing was made: ${wrong.length === 1 ? 'one thing is' : `${wrong.length} things are`} wrong.`,
      ...listOf(wrong, MOST_WRONG),
      '',
      draft === undefined
        ? 'It could not be kept, so send it again whole.'
        : `It is kept as ${draft}. Send only what puts it right: {"from": ${quoted(draft)}, "change": {…}}`,
    ].join('\n'),
  )
}

const checked = (
  outline: string,
  issues: readonly Issue[],
  draft: string | undefined,
): ToolAnswer => ({
  text: [
    'Nothing is wrong with it. It was only checked, and nothing was made.',
    '',
    ...mendedLines(issues),
    outline,
    ...(draft === undefined
      ? []
      : ['', `It is kept as ${draft}, and ${asCall({ from: draft })} makes it.`]),
  ].join('\n'),
})

function madeAnswer({ work, issues, before, picture }: Made, shown: boolean): ToolAnswer {
  const since = before && {
    name: before.name,
    changes: compareReports(before.report, work.report),
  }
  return {
    text: [
      `${work.name} is made.`,
      ...fileLines(work.files),
      '',
      ...mendedLines(issues),
      reportText(work.report, { since }),
      `A change to it is sent as {"from": ${quoted(work.name)}, "change": {…}}.`,
    ].join('\n'),
    data: dataOf(work),
    ...(shown && picture ? { pictures: [picture] } : {}),
  }
}

async function toldAgain(
  work: KeptWork,
  host: ToolHost,
  shown = false,
  said = `This is ${work.name}.`,
): Promise<ToolAnswer> {
  const picture = shown ? await host.works.picture(work.name) : undefined
  return {
    text: [said, ...fileLines(work.files), '', reportText(work.report)].join('\n'),
    data: dataOf(work),
    ...(picture ? { pictures: [picture] } : {}),
  }
}

/** A work for a program: where it is, and all that was measured of it. */
const dataOf = ({ name, files, report }: KeptWork): JsonObject => ({
  name,
  ...(files
    ? {
        files: {
          audio: [...files.audio],
          document: files.document,
          ...(files.picture === undefined ? {} : { picture: files.picture }),
        },
      }
    : {}),
  report: report as unknown as JsonObject,
})

/** Where a work is, for the person it was made for. */
export function fileLines(files: WorkFiles | undefined): string[] {
  if (!files) return []
  const { audio, picture } = files
  return [
    ...audio.slice(0, MOST_FILES).map((path) => `file: ${path}`),
    ...(audio.length > MOST_FILES
      ? [`and ${counted(audio.length - MOST_FILES, 'more file')} beside them`]
      : []),
    ...(picture === undefined ? [] : [`picture: ${picture}`]),
  ]
}

const stillMaking = (name: string, { done, said }: HowFar, kind: WorkKind): ToolAnswer => ({
  text: [
    `${name} is being made: ${Math.floor(done * 100)}% is done, ${said}.`,
    `Call ${MAKERS[kind][0]} again with ${asCall({ from: name })} and nothing else: that waits for it, and answers with its report. ${asCall({ from: name, stop: true })} ends it.`,
  ].join('\n'),
  data: { making: name, done },
})

const waitFirst = (name: string, kind: WorkKind): string =>
  `Another version of ${name} is being made. Wait for it with ${asCall({ from: name })}, or say which version the change is to, such as "${versionName(name, 1)}". The last of them is what ${MAKERS[kind][0]} answered with.`

/** What a work is called while it is made. A piece and a sound of one title are two. */
const whileMade = (name: string, kind: WorkKind): string => `${kind} ${name}`

function stopped(name: string, kind: WorkKind, host: ToolHost): ToolAnswer {
  return host.making.stop(whileMade(name, kind))
    ? { text: `The making of ${name} was ended. What was made of it before is as it was.` }
    : refused(`Nothing is being made under the name ${name}.`)
}
