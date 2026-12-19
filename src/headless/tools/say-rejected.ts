// How it is told that a sound was rejected: what it was that a person said no
// to, what they said against it, and the call that takes it back. A search
// tells it of all that it left out, and whoever plays one all the same is told
// before anything else is said.

import { factoryPreset } from '../../dsp/factory'
import { type LibraryEntry } from '../../library/types'
import { catalogueEntries } from '../catalogue'
import { packedPreset } from '../catalogue/packs'
import { type Issue } from '../issues'
import { listed } from '../names'
import { listedShort } from '../report/say'
import { amount, cutAt, quoted } from '../say'
import { isByName, writtenOf } from './bank-names'
import { type ToolHost } from './host'
import { asCalledHere, asHere, digestHere, isOfOne } from './made-here'
import { type MadeOfIt, madeOfIt } from './made-of'
import { type PlayedAt } from './played'
import {
  byAll,
  isMadeHere,
  isOfLibrary,
  type KeptRejection,
  type LeftOut,
  type OutBy,
  type PartOut,
  type Rejected,
  rejectedBy,
  rejectedIn,
  rejectionsRead,
  type Unit,
} from './rejected'
import { leftIn, type PartsOut, partsOut } from './rejected-parts'
import { type Rejection, type WhatIsOut } from './rejections'
import { pathOf } from './roots'
import { bankName, calledBy } from './say-bank'
import { bankNamed, type Meant, type Played, soundOf } from './sound-names'
import { type AsRead } from './unread'

/** How many rejections an answer names. The others are counted. */
const NAMED = 3
/** How many places are named in which something is played all the same. */
const PLACES = 6
/** How many are told in full where all of them are asked for. */
const TOLD = 12

/** Longer than this, a reason is cut off at the end of a word. */
const LETTERS = 120

const NO_REASON = 'no reason was given'

/** Whether the person said it. A model can turn a sound down by a label, and that is not their word. */
export const isTheirs = ({ by }: Pick<Rejection, 'by'>): boolean => by === undefined

/** What the person said before what a model did, also where that is narrower. */
const theirsFirst = (all: readonly Rejection[]): readonly Rejection[] => [
  ...all.filter(isTheirs),
  ...all.filter((each) => !isTheirs(each)),
]

/** What was said against something, on one line. */
const reasonIn = ({ why }: Pick<Rejection, 'why'>): string => why.trim().replace(/\s+/g, ' ')

/** What was said against something, in quotes, and who said it where that was not the person. */
export function saidAgainst(rejection: Pick<Rejection, 'why' | 'by'>): string {
  const line = reasonIn(rejection)
  const who = isTheirs(rejection) ? '' : 'a model said '
  if (line === '') return isTheirs(rejection) ? NO_REASON : 'a model said so'
  return `${who}${JSON.stringify(line.length > LETTERS ? shortened(line) : line)}`
}

/** The same behind what it was said against. */
export const whySaid = (rejection: Pick<Rejection, 'why' | 'by'>): string =>
  `(${saidAgainst(rejection)})`

function shortened(line: string): string {
  const start = cutAt(line, LETTERS)
  const end = start.lastIndexOf(' ')
  // Not all that is written has a space after each word.
  const words = end > LETTERS / 2 ? start.slice(0, end) : start
  return `${words.replace(/[\s,;:.–-]+$/, '')} …`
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

/** What took all that plays in something. Where that is no one thing, it is told what was said against each. */
function throughSaid(through: readonly PartOut[]): string {
  const all = theirsFirst(byAll(through))
  const [first] = all
  return through.every(({ by }) => by.includes(first))
    ? ` with ${unitSaid(first)} ${whySaid(first)}`
    : ` with all that it plays ${listedShort([...new Set(all.map(whySaid))], NAMED)}`
}

/** What of it is offered all the same. */
export function butFor(rejection: Rejection, rejected: Rejected): string {
  const left = leftIn(rejection, rejected)
  return left.length === 0 ? '' : `, but for ${inARow(left)}`
}

/** The first of a sentence. */
export const asStart = (text: string): string => text.replace(/^t/, 'T')

// --- What was left out ---------------------------------------------------------------------------

/** The call that offers things again. */
export const allowCall = (handles: readonly string[]): string =>
  `keep_verdict ${JSON.stringify({ allow: handles })}`

/** The call that keeps what the person says against something, for whoever tried that in another way. */
export const rejectCall = (name: string, isFolder: boolean, said = '…'): string =>
  `keep_verdict ${JSON.stringify({ said, reject: [name], ...(isFolder && { whole: 'folder' }) })}`

/** The call that takes rejections back. */
export const liftCall = (units: readonly Unit[]): string => allowCall(units.map(handleOf))

/**
 * The call by which a model takes back what a model turned down. It is no word
 * of the person that these may come back. One call is of one sound, so it is
 * given for the first of them.
 */
function labelCall(units: readonly Pick<Unit, 'id'>[]): string {
  const [first, ...others] = [...new Set(units.map(({ id }) => id))]
  const call = `label_sound ${JSON.stringify({ sound: first, rejected: null })}`
  return others.length === 0 ? call : `${call}, and the same with each of the others,`
}

/** What is taken back for it to be offered: what rejected it, or all that did what plays in it. */
const keptOutBy = (each: OutBy): readonly Rejection[] =>
  each.through ? byAll(each.through) : [each]

/**
 * How these are offered again, each by the word of whoever turned it down. What
 * a model did is lifted by that of the person too, where they turned down
 * something wider that it lies in.
 */
function againSaid(units: readonly OutBy[], again: string, isUnderTheirs: boolean): string {
  const theirs = units.filter(isTheirs)
  const others = units.filter((each) => !isTheirs(each)).flatMap(keptOutBy)
  if (others.length === 0 || isUnderTheirs) return `${liftCall(units)} offers ${again} again.`
  if (theirs.length === 0) return `${labelCall(others)} offers ${again} again.`
  return `${liftCall(theirs)} offers again what the person turned down, and ${labelCall(others)} what a model did.`
}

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
    return `${many}${unitSaid(each)}${each.through ? throughSaid(each.through) : ` ${whySaid(each)}`}`
  })
  const again = others > 0 ? 'those named here' : isOne ? 'it' : 'them'
  return [
    `because ${isOne ? 'it was' : 'they were'} rejected: ${listed([...said, ...(others > 0 ? [`${amount(others)} more`] : [])])}.`,
    ...widerSaid(out),
    againSaid(
      named.map(([each]) => each),
      again,
      [...out].some(([each, its]) => its === 0 && isTheirs(each)),
    ),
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

/** Whether that line names each of these itself, and not only what they went with. */
export const namesEach = (left: readonly LibraryEntry[], out: LeftOut): boolean =>
  left.length <= NAMED && left.every((entry) => [...out.keys()].some(({ id }) => id === entry.id))

// --- What is played all the same, or passed over ---------------------------------------------------

/** What there is to say of something that was rejected. */
export interface SaidRejected {
  readonly called: string
  /** `was rejected with the folder "Old Piano" ("tinny")` */
  readonly was: string
  /** What rejected it, or all that did what plays in it. */
  readonly by: readonly Rejection[]
  /** What `allow` takes to have it again, and nothing that was rejected with it. */
  readonly handle: string
  /** The call that offers it again. */
  readonly back: string
}

/** What rejected something, with nothing said of that where it was rejected by itself. */
function withSaid(rejection: Rejection, its: Meant, asked: Pick<Played, 'preset'>): string {
  const here = asCalledHere(rejection, its)
  const { what, id, preset } = here
  const isAlone =
    what === 'preset'
      ? id === its.id || preset === its.id
      : // An instrument that was rejected takes each of its presets along.
        id === its.id && (what === 'sound' || (what === 'instrument' && asked.preset === undefined))
  return isAlone ? '' : ` with ${unitSaid(here)}`
}

/**
 * What `allow` takes for this alone. A file that is in no library goes by what
 * is in it, and an instrument as it comes by its id, though it is one of its
 * presets. A preset with an id of its own goes by that, whatever stands beside it.
 */
const handleFor = (its: Meant, asked: Pick<Played, 'preset'>): string =>
  writtenOf({ id: its.id, preset: its.preset === undefined ? undefined : asked.preset })

/** With what something was rejected and why, where nothing did that to it by itself: all that plays in it was. */
const howSaid = (
  rejection: Rejection,
  through: readonly PartOut[],
  its: Meant,
  asked: Pick<Played, 'preset'>,
): string =>
  through.length > 0
    ? throughSaid(through)
    : `${withSaid(rejection, its, asked)} ${whySaid(rejection)}`

/**
 * What there is to say of something where it was rejected, and nothing of it is
 * left. Nothing of all else. Where each of its takes was rejected by itself the
 * first of them stands for all: with that one it is offered again.
 */
export async function saidOfRejected(
  asked: Played,
  rejected: Rejected,
  host: Pick<ToolHost, 'works' | 'library' | 'hearFile'>,
): Promise<SaidRejected | undefined> {
  const its = await asHere(await soundOf(asked, host), rejected, host.works)
  const { out, left } = await partsOut(its, rejected, host)
  if (left && left.length > 0) return undefined
  const [first] = left ? out : []
  return saidOf(its, asked, rejected) ?? (first && saidOf(first.its, asked, rejected))
}

function saidOf(its: Meant, asked: Played, rejected: Rejected): SaidRejected | undefined {
  const thing = its.entry ?? its
  const all = theirsFirst(rejected.all(thing))
  const [rejection] = all
  if (!rejection) return undefined
  const through = rejected.through(thing)
  const by = through.length > 0 ? all : [rejection]
  const handle = handleFor(its, asked)
  return {
    // An instrument as it comes is called by its id alone, though it is one of its presets.
    called: its.preset === undefined ? calledBy(its) : bankName({ ...its, preset: asked.preset }),
    ...{ was: `was rejected${howSaid(rejection, through, its, asked)}`, by, handle },
    back: by.some(isTheirs) ? allowCall([handle]) : labelCall(by),
  }
}

/**
 * What there is to say of each of some sounds that was rejected, by that sound.
 * They are looked up as what a piece plays is. With nothing rejected no file has
 * to be heard for it.
 */
export async function outAmong(
  sounds: readonly Played[],
  rejected: Rejected,
  host: Pick<ToolHost, 'works' | 'library' | 'hearFile'>,
): Promise<ReadonlyMap<Played, SaidRejected>> {
  if (!rejected.isAny) return new Map()
  const all = await Promise.all(
    sounds.map(async (each) => [each, await saidOfRejected(each, rejected, host)] as const),
  )
  return new Map(all.flatMap(([each, said]) => (said ? [[each, said] as const] : [])))
}

/** Of some lists of what they said of sounds, and of other things, those of which no sound is rejected now. */
export async function stillOffered<Its extends { readonly choice?: Played }>(
  lists: readonly (readonly Its[])[],
  rejected: Rejected,
  host: Pick<ToolHost, 'works' | 'library' | 'hearFile'>,
): Promise<readonly (readonly Its[])[]> {
  const sounds = lists.flat().flatMap(({ choice }) => choice ?? [])
  const out = await outAmong(sounds, rejected, host)
  return lists.map((list) => list.filter(({ choice }) => !choice || !out.has(choice)))
}

/** That something they like is left out all the same. That is no word on whether it may be offered again. */
export const stillOut = ({ was, by, handle, back }: SaidRejected): string =>
  `It ${was}, and is still left out. ${by.some(isTheirs) ? onlyIfSaid([handle]) : `${back} takes that back.`}`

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
  const handle = writtenOf(meant)
  return {
    called: `${id} begins from ${bankName(meant)}, which`,
    was: `was rejected${withSaid(rejection, meant, meant)} ${whySaid(rejection)}`,
    ...{ by: [rejection], handle },
    back: isTheirs(rejection) ? allowCall([handle]) : labelCall([rejection]),
  }
}

/** What there is to say of something in which nothing was rejected. */
const NOT_TOLD = { anyway: [], inside: [], behind: [] }

/**
 * What is told of all that was rejected and is played all the same, before
 * anything else is said. Whoever names a sound gets it, and the next thing to
 * do is to take another one: that they may hear it again is for them to say.
 * What of it cannot be read stops nothing, and is told before all of that.
 */
export async function playedAnyway(
  played: readonly PlayedAt[],
  host: Pick<ToolHost, 'works' | 'records' | 'library' | 'hearFile'>,
): Promise<string[]> {
  const rejected = await rejectedIn(host)
  // With nothing rejected no file has to be heard for it.
  if (!rejected.isAny) return [...rejected.unread]
  const all = await Promise.all(
    played.map(async (each) => {
      const its = await asHere(await soundOf(each, host), rejected, host.works)
      // What something only begins from is changed. What is left of that is told of where it plays.
      const isPlayed = each.takes !== 0
      if (!isPlayed && rejected.anywhere(its.entry ?? its).length === 0) return NOT_TOLD
      const parts = await partsOut(its, rejected, host, each.takes)
      // What was rejected but for one of its takes is told by those of them that are played.
      const isLeft = parts.left !== undefined && parts.left.length > 0
      const own = isLeft ? undefined : saidOf(its, each, rejected)
      const said = own ?? (await saidOfAsked(each, rejected))
      if (said) return { ...NOT_TOLD, anyway: [{ ...said, path: each.path }] }
      const made = await madeOfIt(its, rejected)
      const behind = made ? [{ ...made, path: each.path }] : []
      return { anyway: [], inside: [{ ...each, ...parts }], behind }
    }),
  )
  return [
    ...rejected.unread,
    ...anywaySaid(all.flatMap(({ anyway }) => anyway)),
    ...insideSaid(
      all.flatMap(({ inside }) => inside),
      host,
    ),
    ...behindSaid(all.flatMap(({ behind }) => behind)),
  ]
}

/** That they turned down one of these with effects behind it. What is played in several places is told of once. */
function behindSaid(all: readonly (MadeOfIt & Pick<PlayedAt, 'path'>)[]): string[] {
  const played = new Map<string, MadeOfIt & { readonly paths: readonly string[] }>()
  for (const { path, ...its } of all) {
    const what = JSON.stringify(its.by.map(handleOf))
    played.set(what, { ...its, paths: [...(played.get(what)?.paths ?? []), path] })
  }
  return [...played.values()].map(
    ({ paths, ...its }) => `They ${turnedDownSaid(its, ` as ${listedShort(paths, PLACES)}`)}.`,
  )
}

/** `turned down the same with effects behind it: drum-felt-small-room "Felt kit small room" ("too dull")` */
export const turnedDownSaid = ({ by, isSame }: MadeOfIt, as = ''): string =>
  `turned down ${isSame ? '' : 'nearly '}the same${as} with effects behind it: ${listedShort(
    by.map((each) => `${unitSaid(each)} ${whySaid(each)}`),
    NAMED,
  )}`

/**
 * The same of what an instrument is made of. That can be a recording for each
 * key and for each strength, so a few are named, and the call is for those.
 */
export const madeAnyway = (
  recordings: readonly (Meant & Pick<PlayedAt, 'path'>)[],
  rejected: Rejected,
): string[] => [
  ...rejected.unread,
  ...anywaySaid(
    recordings.flatMap(({ path, ...its }) => {
      const said = saidOf(its, its, rejected)
      return said ? [{ ...said, path }] : []
    }),
    NAMED,
  ),
]

/** Something that was rejected, with where it is played. */
type SaidThere = SaidRejected & Pick<PlayedAt, 'path'>

/** What is told of all that is played though it was turned down: first what the person did, and then what a model did. */
const anywaySaid = (all: readonly SaidThere[], most?: number): string[] =>
  [true, false].flatMap((isPerson) =>
    playedSaid(
      all.filter(({ by }) => by.some(isTheirs) === isPerson),
      isPerson,
      most,
    ),
  )

function playedSaid(all: readonly SaidThere[], isPerson: boolean, most?: number): string[] {
  if (all.length === 0) return []
  const meant = all.slice(0, most)
  const handles = [...new Set(meant.map(({ handle }) => handle))]
  const isOne = handles.length === 1
  const [which, played, others] = isOne
    ? ['this', 'it is', 'another in its place']
    : ['these', 'they are', 'others in their place']
  const no = isPerson
    ? `They asked never to hear ${which} again`
    : `A model turned ${which} down, and not the person`
  const back = isPerson
    ? onlyIfSaid(handles, meant.length < all.length)
    : `Where that is not so any more, ${labelCall(meant.flatMap(({ by }) => by))} takes it back.`
  const named = meant.slice(0, PLACES)
  return [
    `${no}, and ${played} played all the same:`,
    ...named.map(({ path, called, was }) => `- ${path}: ${called} ${was}`),
    ...(all.length > named.length ? [`- and ${all.length - named.length} more`] : []),
    `Take ${others}. ${back}`,
  ]
}

/** What is told of all that was not rejected and plays something that was. */
function insideSaid(
  played: readonly (PlayedAt & PartsOut)[],
  { library }: Pick<ToolHost, 'library'>,
): string[] {
  const all = played.filter(({ out }) => out.length > 0)
  if (all.length === 0) return []
  const lines = all.slice(0, PLACES).map(({ path, id, name, ...parts }) => {
    const its = library?.get(id) ?? { id, name }
    return `- ${path}: ${calledBy({ id, name: its.name })} plays ${partsSaid(parts)}`
  })
  const [left] = all.flatMap((each) => each.left ?? [])
  return [
    'Something that was rejected is in what is played here:',
    ...lines,
    ...(all.length > PLACES ? [`- and ${all.length - PLACES} more`] : []),
    left === undefined
      ? `Take another sound in ${all.length === 1 ? 'its' : 'their'} place.`
      : `Take one that is left by its name, such as ${quoted(left)}, or another sound.`,
  ]
}

/** What each of them is called, and then what it was rejected with and why. */
const eachPart = (out: readonly PartOut[], between = ''): readonly string[] =>
  out.map(({ its, by }) => {
    const [rejection] = theirsFirst(by)
    return `${calledBy(its)}${between}${withSaid(rejection, its, its)} ${whySaid(rejection)}`
  })

/** `door@1-2 too, which was rejected ("that one squeaks"); door@1-1 and door@1-3 are left` */
export function partsSaid({ out, left }: PartsOut): string {
  const which =
    out.length === 1
      ? eachPart(out, ' too, which was rejected').join('')
      : `these too, which were rejected: ${listedShort(eachPart(out), NAMED)}`
  if (left === undefined) return which
  const others = left.length === 0 ? 'none of it' : listedShort(left, NAMED)
  return `${which}; ${others} ${left.length < 2 ? 'is' : 'are'} left`
}

/** The place of something in a document, and the field of it that a name stands in. */
const NAMED_AT = /^(.*)\.(preset|device)$/

/** Where a layer of a sound effect says what it plays. */
const OF_LAYER = /^layers\..*\.sound$/

/**
 * What kind of thing a name stands for in a document. Not told of what a part
 * plays: that is looked for among all there is, and what is near to it comes
 * without what was rejected.
 */
function kindAt(path: string, its: PlayedAt | undefined): Meant['kind'] {
  if (its?.isEffect) return 'effect'
  if (OF_LAYER.test(path)) return 'sound'
  return path === 'from' ? 'recipe' : undefined
}

/**
 * What is wrong with a document, with nothing that was rejected among what is
 * told as near: no preset of what plays there, no instrument of a layer, no
 * effect and no recipe.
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
    const kind = kindAt(path, its)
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

/** How something is offered again, for whoever would do that to be rid of what is said of it. `isSome` where more is told of than that. */
const onlyIfSaid = (handles: readonly string[], isSome = false): string =>
  handles.length === 1
    ? `Only if they say that it may come back does ${allowCall(handles)} offer it again.`
    : `Only if they say that these may come back does ${allowCall(handles)} offer ${isSome ? 'those named here' : 'them'} again.`

/** The same for one that a label was to offer again. A model does not say in the place of the person that it may come back. */
export const backSaid = (name: string, isPerson: boolean): string =>
  isPerson ? `${allowCall([name])} offers it again.` : onlyIfSaid([name])

// --- What is told of one ----------------------------------------------------------------------------

/** That something was rejected, for a line that says what it is. Nothing of all else. */
export function rejectedMark(its: Meant, rejected: Rejected): string {
  const thing = its.entry ?? its
  const rejection = rejected.by(thing)
  if (!rejection) return ''
  return ` It was rejected${howSaid(rejection, rejected.through(thing), its, its)}.`
}

/** The same of a folder, by its whole path. */
export function folderMark(path: string, rejected: Rejected): string {
  const [rejection] = rejected.inFolder(path)
  if (!rejection) return ''
  const isIts = handleOf(rejection) === path
  const over = isIts ? '' : ` with ${unitSaid(rejection)}`
  return ` It was rejected${over} ${whySaid(rejection)}${butFor(rejection, rejected)}.`
}

/** That something was rejected, or some of it, for whoever asks for all that is known of it. */
export async function toldOfRejected(
  its: Meant,
  rejected: Rejected,
  host: Pick<ToolHost, 'works' | 'library'>,
): Promise<string[]> {
  const all = rejected.all(its.entry ?? its)
  const { kind, preset, instrument } = its
  // As it comes, an instrument is one of its presets, and those are told of by themselves.
  const isDevice = (kind === 'sound' || kind === 'effect') && (preset ?? instrument) === undefined
  const own = isDevice ? all.filter(({ what }) => what !== 'preset') : all
  function told(): string {
    const was = wasSaid(own, its, rejected)
    return own.some(isTheirs)
      ? `they asked never to hear it again: ${was}. ${onlyIfSaid([handleFor(its, its)])}`
      : `${was}, and not by the person. ${labelCall(own)} takes that back.`
  }
  const ofIt = isDevice
    ? presetsOut(its, rejected)
    : own.length === 0
      ? eachPart((await partsOut(its, rejected, host)).out)
      : []
  const made = await madeOfIt(its, rejected)
  return [
    ...(own.length === 0 ? [] : [told()]),
    ...(ofIt.length === 0 ? [] : [`rejected of it: ${listedShort(ofIt, NAMED)}`]),
    ...(made ? [`they ${turnedDownSaid(made)}`] : []),
  ]
}

/** `it was rejected ("thin"), on 2031-04-05, and with the folder "Hits" ("boomy")` */
function wasSaid(all: readonly Rejection[], its: Meant, rejected: Rejected): string {
  const through = rejected.through(its.entry ?? its)
  const isOfAll = (each: Rejection): boolean => through.every(({ by }) => by.includes(each))
  // Where only what plays in it was rejected, no one thing need have taken all of that.
  if (!theirsFirst(all).slice(0, 1).every(isOfAll)) return `it was rejected${throughSaid(through)}`
  const whole = all.filter(isOfAll).map((each) => asCalledHere(each, its))
  const said = theirsFirst(whole).map((each, index) => {
    const over = withSaid(each, its, its)
    const alone = index === 0 ? '' : ' by itself'
    return `${over === '' ? alone : over} ${whySaid(each)}${whenSaid(each)}${over === '' ? butFor(each, rejected) : ''}`
  })
  return `it was rejected${said.join(', and')}`
}

/**
 * That a sound of the library is left out all the same, though its label says
 * now that it can be used: with its folder, its series or its instrument.
 */
export function stillOutSaid(
  entry: LibraryEntry,
  rejected: Rejected,
  isPerson: boolean,
): readonly string[] {
  const { id, name } = entry
  const all = rejected.all(entry)
  if (all.length === 0) return []
  const back = all.some(isTheirs) ? backSaid(id, isPerson) : `${labelCall(all)} takes that back.`
  const was = wasSaid(all, { id, name, entry }, rejected).replace(/^i/, 'I')
  return [`${was}, and is still left out. ${back}`]
}

/** Which presets of an instrument or of an effect were rejected by themselves. */
function presetsOut({ id, kind }: Meant, rejected: Rejected): readonly string[] {
  const all = catalogueEntries().filter((each) => each.id === id && each.kind === kind)
  const out = new Set(
    all.flatMap((each) => rejected.all(each).filter(({ what }) => what === 'preset')),
  )
  return [...out].map((each) => `${unitSaid(each)} ${whySaid(each)}`)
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

/** The same of one rejection. The recordings of an instrument that was made here did not go with it. */
function aboutIt({ what, id }: WhatIsOut, library: ToolHost['library']): string {
  const entry = what === 'instrument' ? library?.get(id) : undefined
  return entry && isMadeHere(entry) ? '' : ABOUT[what]
}

/** A thing as `allow` takes it, with what it is called where that does not say it. */
function handleSaid(unit: WhatIsOut): string {
  const { what, id, name } = unit
  const handle = JSON.stringify(handleOf(unit))
  return isOfLibrary({ what, id }) ? `${handle} (${quoted(name)})` : handle
}

/**
 * All that was rejected, for whoever tells all of it. What a model turned down
 * is known to the library alone, and not before that was opened. One that cannot
 * be is in the way of nothing that is kept beside it.
 */
export async function allRejected(
  host: Pick<ToolHost, 'records' | 'library'>,
): Promise<AsRead<readonly KeptRejection[]>> {
  await host.library?.refresh().catch(() => undefined)
  return rejectionsRead(host)
}

/**
 * All that is rejected, the newest first, in a line each: what it is as `allow`
 * takes it, the whole reason, what it was heard in, and what of it is offered
 * all the same. What a model turned down comes after what the person did, and
 * what cannot be read before both. None where nothing is.
 */
export async function rejectedList(
  host: Pick<ToolHost, 'records' | 'library'> & Partial<Pick<ToolHost, 'works'>>,
  read?: AsRead<readonly KeptRejection[]>,
): Promise<string[]> {
  const { its: kept, unread } = read ?? (await allRejected(host))
  const all = kept.map(({ rejection }) => rejection)
  const theirs = all.filter(isTheirs).sort((a, b) => b.when.localeCompare(a.when))
  const others = all.filter((each) => !isTheirs(each))
  const { works, library } = host
  const around = { works, library, rejected: rejectedBy(all, library) }
  return [
    ...unread,
    ...(theirs.length === 0
      ? []
      : [
          'What they never want to hear again, the newest first:',
          ...(await linesOf(theirs, ', from before that', around)),
        ]),
    ...(others.length === 0
      ? []
      : [
          'What a model turned down, and they did not:',
          ...(await linesOf(others, '', around)),
          'label_sound with "rejected":null takes one of these back.',
        ]),
  ]
}

/** A dozen of these, and how many more there are. */
async function linesOf(
  all: readonly Rejection[],
  since: string,
  around: Partial<Pick<ToolHost, 'works' | 'library'>> & { readonly rejected: Rejected },
): Promise<string[]> {
  const lines = await Promise.all(
    all.slice(0, TOLD).map(async (each) => {
      const why = reasonIn(each)
      const left = leftIn(each, around.rejected).map(handleSaid)
      const but = left.length === 0 ? '' : `, but for ${listed(left)}`
      const about = `${aboutIt(each, around.library)}${await elsewhereSaid(each, around.works)}`
      return `- ${handleSaid(each)}${about}: ${why === '' ? NO_REASON : JSON.stringify(why)}${whenSaid(each)}${but}`
    }),
  )
  return [...lines, ...(all.length > TOLD ? [`- and ${all.length - TOLD} more${since}`] : [])]
}

/** That something made is not what has its name here, or that nothing has. Nothing of what is here, or of which nobody knows. */
async function elsewhereSaid(each: Rejection, works?: ToolHost['works']): Promise<string> {
  if (each.digest === undefined || !works) return ''
  const digest = await digestHere(each.id, works)
  if (digest === undefined) return ', and nothing of that name is here'
  return isOfOne(each, { digest }) ? '' : ', which is not the one of that name here'
}
