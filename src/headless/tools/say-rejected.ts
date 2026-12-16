// How it is told that a sound was rejected: what it was that a person said no
// to, what they said against it, and the call that takes it back. A search
// tells it of all that it left out, and whoever plays one all the same is told
// before anything else is said.

import { hasPreset } from '../../core/devices/presets'
import { factoryPreset } from '../../dsp/factory'
import { catalogueEntries } from '../catalogue'
import { packedPreset } from '../catalogue/packs'
import { type Issue } from '../issues'
import { listed } from '../names'
import { STOCK_DEVICES } from '../piece/sounds'
import { listedShort } from '../report/say'
import { amount, quoted } from '../say'
import { writtenOf } from './bank-names'
import { type ToolHost } from './host'
import { type PlayedAt } from './played'
import {
  isOfLibrary,
  keptRejections,
  type LeftOut,
  pathOf,
  type Rejected,
  rejectedIn,
  type Unit,
} from './rejected'
import { type Rejection, type WhatIsOut } from './rejections'
import { bankName, calledBy } from './say-bank'
import { bankNamed, type Meant, type Played, soundOf } from './sound-names'

/** How many rejections an answer names. The others are counted. */
const NAMED = 3
/** How many places are named in which something is played all the same. */
const PLACES = 6
/** How many are told in full where all of them are asked for. */
const TOLD = 12

/** Longer than this, a reason is cut off at the end of a word. */
const LETTERS = 120

const NO_REASON = 'no reason was given'

/** What was said against something, on one line. */
const reasonIn = ({ why }: Pick<Rejection, 'why'>): string => why.trim().replace(/\s+/g, ' ')

/** What was said against something, in quotes. */
export function whySaid(rejection: Pick<Rejection, 'why'>): string {
  const line = reasonIn(rejection)
  if (line === '') return `(${NO_REASON})`
  return `(${JSON.stringify(line.length > LETTERS ? shortened(line) : line)})`
}

function shortened(line: string): string {
  const start = [...line].slice(0, LETTERS).join('')
  const end = start.lastIndexOf(' ')
  // Not all that is written has a space after each word.
  const words = end > LETTERS / 2 ? start.slice(0, end) : start
  return `${words.replace(/[\s,;:.–-]+$/, '')} …`
}

/** Whether a preset is one of its device by its name. The others have an id of their own. */
function isByName(device: string, preset: string): boolean {
  const its = STOCK_DEVICES.describe(device)
  return its !== undefined && hasPreset(its, preset)
}

/** What a rejection is of, as `allow` takes it. A folder and a series are named by the whole path. */
export function handleOf({ what, id, within = '', preset, series = '' }: Unit): string {
  switch (what) {
    case 'folder':
      return pathOf(within, id)
    case 'series':
      return `${pathOf(within, id)}/${series}`
    case 'preset':
      return preset === undefined || isByName(id, preset) ? writtenOf({ id, preset }) : preset
    case 'sound':
    case 'instrument':
      return id
  }
}

/** What a rejection is of, for whoever reads of it. */
export function unitSaid({ what, id, name, preset, series = '' }: WhatIsOut): string {
  switch (what) {
    case 'folder':
      return `the folder ${quoted(name)}`
    case 'series':
      return `the series ${quoted(series)}`
    case 'preset':
      if (preset === undefined) return `${id} as it comes`
      return isByName(id, preset) ? bankName({ id, preset }) : calledBy({ id: preset, name })
    case 'sound':
    case 'instrument':
      return calledBy({ id, name })
  }
}

/** Some of these, and how many more there are. */
export const inARow = (units: readonly WhatIsOut[]): string =>
  listed([
    ...units.slice(0, NAMED).map(unitSaid),
    ...(units.length > NAMED ? [`${units.length - NAMED} more`] : []),
  ])

/** What of it is offered all the same. */
export const butFor = ({ except = [] }: Pick<Rejection, 'except'>): string =>
  except.length === 0 ? '' : `, but for ${inARow(except)}`

/** The first of a sentence. */
export const asStart = (text: string): string => text.replace(/^t/, 'T')

// --- What was left out ---------------------------------------------------------------------------

/** The call that offers things again. */
export const allowCall = (handles: readonly string[]): string =>
  `keep_verdict ${JSON.stringify({ allow: handles })}`

/** The call that takes rejections back. */
export const liftCall = (units: readonly Unit[]): string => allowCall(units.map(handleOf))

export const sumOf = (out: LeftOut): number =>
  [...out.values()].reduce((sum, count) => sum + count, 0)

/** Why some of a list were left out, and how they are offered again: what left out the most of them first. */
export function becauseRejected(out: LeftOut): string {
  const all = [...out].filter(([, count]) => count > 0).sort(([, a], [, b]) => b - a)
  const named = all.slice(0, NAMED)
  const count = sumOf(out)
  const others = count - sumOf(new Map(named))
  const isOne = count === 1
  const said = named.map(([each, its]) => {
    const many = all.length > 1 && its > 1 ? `${amount(its)} of ` : ''
    return `${many}${unitSaid(each)} ${whySaid(each)}`
  })
  const again = others > 0 ? 'those named here' : isOne ? 'it' : 'them'
  return [
    `because ${isOne ? 'it was' : 'they were'} rejected: ${listed([...said, ...(others > 0 ? [`${amount(others)} more`] : [])])}.`,
    ...widerSaid(out),
    `${liftCall(named.map(([each]) => each))} offers ${again} again.`,
  ].join(' ')
}

/** What is wider and keeps out no more than was counted already. */
function widerSaid(out: LeftOut): string[] {
  const wider = [...out].flatMap(([each, count]) =>
    count === 0 ? [`${unitSaid(each)} ${whySaid(each)}`] : [],
  )
  if (wider.length === 0) return []
  const more = wider.length > NAMED ? [`${amount(wider.length - NAMED)} more`] : []
  const verb = wider.length === 1 ? 'was' : 'were'
  return [`${asStart(listed([...wider.slice(0, NAMED), ...more]))} ${verb} rejected as well.`]
}

/** What a search left out, in a line. None where that is nothing. */
export function leftOutSaid(out: LeftOut): string[] {
  const count = sumOf(out)
  if (count === 0) return []
  return [`${amount(count)} ${count === 1 ? 'was' : 'were'} left out, ${becauseRejected(out)}`]
}

// --- What is played all the same, or passed over ---------------------------------------------------

/** What there is to say of something that was rejected. */
export interface SaidRejected {
  readonly called: string
  /** `was rejected with the folder "Old Piano" ("tinny")` */
  readonly was: string
  /** What `allow` takes to have it again, and nothing that was rejected with it. */
  readonly handle: string
}

/** What rejected something, with nothing said of that where it was rejected by itself. */
function withSaid(rejection: Rejection, its: Meant, asked: Pick<Played, 'preset'>): string {
  const { what, id, preset } = rejection
  const isAlone =
    what === 'preset'
      ? id === its.id || preset === its.id
      : // An instrument that was rejected takes each of its presets along.
        id === its.id && (what === 'sound' || (what === 'instrument' && asked.preset === undefined))
  return isAlone ? '' : ` with ${unitSaid(rejection)}`
}

/**
 * What `allow` takes for this alone. A file that is in no library goes by what
 * is in it, and an instrument as it comes by its id, though it is one of its
 * presets. A preset with an id of its own goes by that, whatever stands beside it.
 */
const handleFor = (its: Meant, asked: Pick<Played, 'preset'>): string =>
  writtenOf({ id: its.id, preset: its.preset === undefined ? undefined : asked.preset })

/** What there is to say of something where it was rejected. Nothing of all else. */
export async function saidOfRejected(
  asked: Played,
  rejected: Rejected,
  host: Pick<ToolHost, 'library' | 'hearFile'>,
): Promise<SaidRejected | undefined> {
  const its = await soundOf(asked, host)
  const rejection = rejected.by(its.entry ?? its)
  if (!rejection) return undefined
  return {
    // An instrument as it comes is called by its id alone, though it is one of its presets.
    called: its.preset === undefined ? calledBy(its) : bankName({ ...its, preset: asked.preset }),
    was: `was rejected${withSaid(rejection, its, asked)} ${whySaid(rejection)}`,
    handle: handleFor(its, asked),
  }
}

/**
 * What there is to say of a sound that was asked for by the name of a preset
 * that was rejected. Some of the bank and of its packs begin from a preset and
 * are written as that is, and a piece plays those.
 */
async function saidOfAsked(
  { id, asked = id }: PlayedAt,
  rejected: Rejected,
): Promise<SaidRejected | undefined> {
  const [meant] = bankNamed(asked)
  const rejection = meant?.preset === undefined ? undefined : rejected.by(meant)
  if (!rejection) return undefined
  // Another sound can be called so too, and has nothing of that preset.
  const { deviceId, preset } = (factoryPreset(id) ?? (await packedPreset(id)))?.instrument ?? {}
  if (deviceId !== meant.id || preset !== meant.preset) return undefined
  return {
    called: `${id} begins from ${bankName(meant)}, which`,
    was: `was rejected${withSaid(rejection, meant, meant)} ${whySaid(rejection)}`,
    handle: writtenOf(meant),
  }
}

/**
 * What is told of all that was rejected and is played all the same, before
 * anything else is said. Whoever names a sound gets it, and the next thing to
 * do is to take another one: that they may hear it again is for them to say.
 */
export async function playedAnyway(
  played: readonly PlayedAt[],
  host: Pick<ToolHost, 'records' | 'library' | 'hearFile'>,
): Promise<string[]> {
  const rejected = await rejectedIn(host)
  // With nothing rejected no file has to be heard for it.
  if (!rejected.isAny) return []
  const said = await Promise.all(
    played.map(
      async (each) =>
        (await saidOfRejected(each, rejected, host)) ?? (await saidOfAsked(each, rejected)),
    ),
  )
  const lines = played.flatMap(({ path }, index) => {
    const its = said[index]
    return its ? [`- ${path}: ${its.called} ${its.was}`] : []
  })
  if (lines.length === 0) return []
  const handles = [...new Set(said.flatMap((its) => its?.handle ?? []))]
  const isOne = handles.length === 1
  return [
    isOne
      ? 'They asked never to hear this again, and it is played all the same:'
      : 'They asked never to hear these again, and they are played all the same:',
    ...lines.slice(0, PLACES),
    ...(lines.length > PLACES ? [`- and ${lines.length - PLACES} more`] : []),
    `Take ${isOne ? 'another in its place' : 'others in their place'}. ${onlyIfSaid(handles)}`,
  ]
}

/** The place of something in a document, and the field of it that a name stands in. */
const NAMED_AT = /^(.*)\.(preset|device)$/

/**
 * What is wrong with a document, with nothing that was rejected among what is
 * told as near: no preset of what plays there, no effect and no recipe.
 */
export async function nearLeft(
  issues: readonly Issue[],
  played: readonly PlayedAt[],
  host: Pick<ToolHost, 'records' | 'library'>,
): Promise<readonly Issue[]> {
  const rejected = await rejectedIn(host)
  if (!rejected.isAny) return issues
  const at = new Map(played.map((each) => [each.path.replace(/\.sound$/, ''), each]))
  /** What a name that is near means there. Nothing where it is that of a section, a setting or the like. */
  function meantAt(path: string, name: string): Meant | undefined {
    const [, over = path, field] = NAMED_AT.exec(path) ?? []
    const its = at.get(over)
    // What a preset is called after its instrument, another sound can be called as well.
    if (its && field === 'preset') return bankNamed(writtenOf({ id: its.id, preset: name }))[0]
    const kind = its?.isEffect ? 'effect' : path === 'from' ? 'recipe' : undefined
    return kind && bankNamed(name).find((each) => each.kind === kind)
  }
  return issues.map((issue) => ({
    ...issue,
    near: issue.near?.filter((name) => {
      const meant = meantAt(issue.path, name)
      return !meant || !rejected.by(meant)
    }),
  }))
}

/** How something is offered again, for whoever would do that to be rid of what is said of it. */
const onlyIfSaid = (handles: readonly string[]): string =>
  handles.length === 1
    ? `Only if they say that it may come back does ${allowCall(handles)} offer it again.`
    : `Only if they say that these may come back does ${allowCall(handles)} offer them again.`

// --- What is told of one ----------------------------------------------------------------------------

/** That something was rejected, for a line that says what it is. Nothing of all else. */
export function rejectedMark(its: Meant, rejected: Rejected): string {
  const rejection = rejected.by(its.entry ?? its)
  return rejection ? ` It was rejected${withSaid(rejection, its, its)} ${whySaid(rejection)}.` : ''
}

/** The same of a folder, by its whole path. */
export function folderMark(path: string, rejected: Rejected): string {
  const [rejection] = rejected.inFolder(path)
  if (!rejection) return ''
  const isIts = handleOf(rejection) === path
  const over = isIts ? '' : ` with ${unitSaid(rejection)}`
  return ` It was rejected${over} ${whySaid(rejection)}${butFor(rejection)}.`
}

/** That something was rejected, for whoever asks for all that is known of it. */
export function toldOfRejected(its: Meant, rejected: Rejected): string[] {
  const all = rejected.all(its.entry ?? its)
  const { kind, preset, instrument } = its
  // As it comes, an instrument is one of its presets, and those are told of by themselves.
  const isDevice = (kind === 'sound' || kind === 'effect') && (preset ?? instrument) === undefined
  const own = isDevice ? all.filter(({ what }) => what !== 'preset') : all
  const said = own.map((each) => {
    const over = withSaid(each, its, its)
    return `${over} ${whySaid(each)}${whenSaid(each)}${over === '' ? butFor(each) : ''}`
  })
  return [
    ...(own.length === 0
      ? []
      : [
          `they asked never to hear it again: it was rejected${said.join(', and')}. ${onlyIfSaid([handleFor(its, its)])}`,
        ]),
    ...(isDevice ? presetsOut(its, rejected) : []),
  ]
}

/** Which presets of an instrument or of an effect were rejected by themselves. */
function presetsOut({ id, kind }: Meant, rejected: Rejected): string[] {
  const all = catalogueEntries().filter((each) => each.id === id && each.kind === kind)
  const out = new Set(
    all.flatMap((each) => rejected.all(each).filter(({ what }) => what === 'preset')),
  )
  const said = [...out].map((each) => `${unitSaid(each)} ${whySaid(each)}`)
  return said.length === 0 ? [] : [`rejected of it: ${listedShort(said, NAMED)}`]
}

/** What it was heard in and when that was said, where it is known. */
const whenSaid = ({ of, when }: Rejection): string =>
  [
    ...(of === undefined ? [] : [`heard in ${of}`]),
    ...(when === '' ? [] : [`on ${when.slice(0, 10)}`]),
  ]
    .map((each) => `, ${each}`)
    .join('')

// --- All there is ------------------------------------------------------------------------------------

/** What else there is to say of a rejection beside what `allow` takes for it. */
const ABOUT: Readonly<Record<Rejection['what'], string>> = {
  ...{ sound: '', preset: '', instrument: ' with all that it plays' },
  ...{ folder: ' with all that lies in it', series: ', which is a series' },
}

/** A thing as `allow` takes it, with what it is called where that does not say it. */
function handleSaid(unit: WhatIsOut): string {
  const { what, id, name } = unit
  const handle = JSON.stringify(handleOf(unit))
  return isOfLibrary({ what, id }) ? `${handle} (${quoted(name)})` : handle
}

/**
 * All that is rejected, the newest first, in a line each: what it is as `allow`
 * takes it, the whole reason, what it was heard in, and what of it is offered
 * all the same. None where nothing is.
 */
export async function rejectedList(host: Pick<ToolHost, 'records' | 'library'>): Promise<string[]> {
  const kept = await keptRejections(host)
  const all = kept.map(({ rejection }) => rejection).sort((a, b) => b.when.localeCompare(a.when))
  const lines = all.slice(0, TOLD).map((each) => {
    const { what, except = [] } = each
    const why = reasonIn(each)
    const left = except.length === 0 ? '' : `, but for ${listed(except.map(handleSaid))}`
    return `- ${handleSaid(each)}${ABOUT[what]}: ${why === '' ? NO_REASON : JSON.stringify(why)}${whenSaid(each)}${left}`
  })
  return [
    ...lines,
    ...(all.length > TOLD ? [`- and ${all.length - TOLD} more, from before that`] : []),
  ]
}
