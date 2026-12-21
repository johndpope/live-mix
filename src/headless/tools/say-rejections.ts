// What there is to say of a call that rejects sounds or allows them again: what
// is not offered any more and how much that is, what is still offered beside
// it, and what stays out of all that was allowed.

import { type JsonObject, sameJson } from '../../core/json'
import { isId } from '../../library/entry'
import { type LibraryEntry } from '../../library/types'
import { catalogueEntries } from '../catalogue'
import { packedOf } from '../catalogue/packs'
import { listed } from '../names'
import { asItComes } from '../piece/sounds'
import { amount, counted, messageOf, quoted } from '../say'
import { readRecipe, RECIPES } from '../sound'
import { type Allowed, type Offering } from './allowed'
import { writtenOf } from './bank-names'
import { countOf, type LeftOut, leftOutOf } from './left-out'
import { playedBy, type ToolLibrary } from './library'
import { asCalledHere, isOfOne } from './made-here'
import { madeOfRejected } from './made-of'
import { liesIn } from './named'
import { isHeardAs, numberIn } from './named-units'
import { digestOfDocument } from './records'
import { isMadeHere, isPartOf, outByAlone, type Rejected } from './rejected'
import { type Rejecting } from './rejecting'
import { isSame, ofWhat, type Rejection, type WhatIsOut } from './rejection'
import { type SaidOfSounds } from './rejections'
import { folderAt, pathOf, rootsOf } from './roots'
import { bankName, calledBy } from './say-bank'
import {
  asStart,
  becauseRejected,
  butFor,
  handleOf,
  inARow,
  liftCall,
  saidAgainst,
  sumOf,
  unitSaid,
  whySaid,
} from './say-rejected'
import { type Meant } from './sound-names'
import { readWorkName, type Works } from './works'

/** What is so once a call is kept. */
export interface Outcome {
  /** All that is rejected then, and what answers for it. */
  readonly all: readonly Rejection[]
  readonly rejected: Rejected
  readonly library: ToolLibrary | undefined
  /** All that the library has. */
  readonly entries: readonly LibraryEntry[]
  readonly works: Works
}

/** A folder or a series by its whole path. */
function wholePath(unit: WhatIsOut): string {
  const { what, id, within = '' } = unit
  const path = JSON.stringify(pathOf(within, id))
  return what === 'folder' ? `the folder ${path}` : `${unitSaid(unit)} in ${path}`
}

/** How many sounds a rejection keeps out as things stand. One of them can be offered all the same, from another folder. */
function keptOutBy(rejection: Rejection, { rejected, entries }: Outcome): number {
  const its = entries.filter(
    (entry) => rejected.by(entry) && rejected.anywhere(entry).includes(rejection),
  )
  if (its.length === 0) return 0
  // An instrument keeps out all that it plays, and is no sound more.
  return rejection.what === 'instrument'
    ? its.filter(({ type }) => type === 'sound').length
    : countOf(its, rejection)
}

// --- What is not offered any more ------------------------------------------------------------------

/** Something that they had asked for by itself, and that was offered until now. */
export interface Ended {
  readonly unit: WhatIsOut
  /** Whether no more than a part of it is out, and the rest is offered still. */
  readonly isInPart: boolean
}

/** What was named, and what its rejection ends. */
export interface Named extends Omit<Rejecting, 'asked' | 'units'> {
  /** What was offered all the same until now. */
  readonly ended: readonly Ended[]
  /** Whether what was kept against it before did not say which one of its name it is of. */
  readonly wasOfAny: boolean
  /** What the person had said against the very same before. */
  readonly before?: Rejection
}

/** What a part plays there or a space is, where it was named by that. Undefined for what was named by its own name. */
function partSaid({ alone, there }: Named): string | undefined {
  if (!alone || there?.part === undefined) return undefined
  return `${quoted(there.part)} ${there.isEffect ? 'is' : 'plays'} ${unitSaid(alone)} there`
}

/** What is not offered again, what goes with it and what does not. */
export async function rejectedSaid(
  rejection: Rejection,
  named: Named,
  outcome: Outcome,
): Promise<string> {
  const { its, alone, notIn, ended, wasOfAny, before } = named
  const { what, within, id } = rejection
  const isWide = within !== undefined
  const part = partSaid(named)
  const isPart = part !== undefined && alone !== undefined && isSame(rejection, alone)
  const no = isWide
    ? `Nothing ${what === 'folder' ? 'in' : 'of'} ${wholePath(rejection)} is offered again`
    : `${isPart ? `${part}, and that` : unitSaid(rejection)} is not offered again${await withItSaid(rejection, outcome)}`
  return [
    ...(part === undefined || isPart ? [] : [`${part}.`]),
    `${no} ${whySaid(rejection)}${butFor(rejection, outcome.rejected)}.`,
    ...(before ? [onceMoreSaid(rejection, before)] : []),
    ...(isWide ? wideSaid(rejection, its, outcome) : []),
    ...(what === 'preset' ? await presetSaid(rejection, outcome) : []),
    ...(what === 'sound' ? await madeSaid(rejection, outcome) : []),
    ...(ended.length === 0 ? [] : [endedSaid(ended)]),
    ...(wasOfAny
      ? [
          `What an earlier live-mix kept against ${id} is of this one alone now: another ${id}, in another folder, is offered again until it is rejected there.`,
        ]
      : []),
    ...(its?.said === undefined ? [] : [`${its.said}.`]),
    ...(notIn === undefined ? [] : [`${isWide ? 'Nothing of it is' : 'It is not'} in ${notIn}.`]),
  ].join(' ')
}

/** What this takes the place of. Where nothing of that is lost, that it is what was said already. */
function onceMoreSaid({ why, of }: Rejection, before: Rejection): string {
  const { of: heard } = before
  const ofIt = heard === undefined ? '' : `, of ${heard}`
  const isLost = before.why !== why || (heard !== undefined && heard !== of)
  return isLost
    ? `It was rejected already (${saidAgainst(before)}${ofIt}), and this takes the place of that.`
    : `That was said already${ofIt}, and stays.`
}

/** What they had asked for by itself, and what to send where they still want it. */
function endedSaid(ended: readonly Ended[]): string {
  const unitsOf = (isWhole: boolean): readonly WhatIsOut[] =>
    ended.flatMap(({ unit, isInPart }) => (isInPart === isWhole ? [] : [unit]))
  const [whole, parts] = [unitsOf(true), unitsOf(false)]
  const handles = [...whole, ...parts].map(handleOf)
  return [
    ...(whole.length === 0 ? [] : [`That ends what was allowed of it: ${inARow(whole)}.`]),
    ...(parts.length === 0
      ? []
      : [`That leaves out a part of what was allowed: ${inARow(parts)}.`]),
    `To keep ${handles.length === 1 ? 'that one' : 'those'}: "allow":${JSON.stringify(handles)} in the same call.`,
  ].join(' ')
}

/** What an instrument takes along: all that it plays, unless it was made here of what was there before it. */
async function withItSaid({ what, id }: Rejection, { library }: Outcome): Promise<string> {
  if (what !== 'instrument') return ''
  const entry = library?.get(id)
  if (entry && isMadeHere(entry)) return ''
  if (entry?.type === 'instrument') {
    return `, nor the ${counted(playedBy(entry).length, 'recording')} it plays`
  }
  const bank = catalogueEntries()
  const presets = bank.filter((each) => each.id === id && each.preset !== undefined).length
  const sounds = bank.filter(({ instrument }) => instrument === id).length
  const all = sounds === 0 ? 0 : sounds + (await packedOf(id)).length
  return [
    presets === 0 ? '' : `, nor any of its ${counted(presets, 'preset')}`,
    all === 0 ? '' : `, nor the ${counted(all, 'sound')} that ${all === 1 ? 'plays' : 'play'} it`,
  ].join('')
}

/** What goes with a preset, what it is made of, and whether the others of its instrument are still offered. */
async function presetSaid(rejection: Rejection, { rejected }: Outcome): Promise<string[]> {
  const { id, preset } = rejection
  const made = await madeOfRejected(rejection)
  const its = { id, preset: made?.preset }
  const isLeft = made !== undefined && !rejected.by({ ...its, kind: 'sound' })
  const start = `It is ${made?.isSame ? '' : 'nearly '}`
  if (isLeft && its.preset !== undefined) {
    return [
      `${start}${bankName(its)} and effects behind it, and that is still offered: "reject":${JSON.stringify([writtenOf(its)])} turns it down too.`,
    ]
  }
  const bank = catalogueEntries()
  // What was allowed of it by itself does not go.
  const same = bank.flatMap((entry) => {
    const { id: patch, instrument, plays } = entry
    const isIt = instrument === id && plays && (plays.preset ?? asItComes(id)) === preset
    return isIt && rejected.by(entry) ? [patch] : []
  })
  const isOther = bank.some(
    (entry) =>
      entry.kind !== 'recipe' && (entry.instrument ?? entry.id) === id && !rejected.by(entry),
  )
  const others = preset === undefined || isLeft ? 'its presets' : 'its other presets'
  return [
    // As it comes it is none of its presets, and has no name that turns down that alone.
    ...(isLeft ? [`${start}${id} as it comes and effects behind it.`] : []),
    ...(same.length > 0
      ? [`What is the same with effects behind it goes too: ${listed(same)}.`]
      : []),
    ...(isOther
      ? [`${id} is still offered with ${others}: "whole":"instrument" rejects those too.`]
      : []),
  ]
}

/** What else there is of something made here: another sound that has its name by now, or a recipe of the package that it is as that comes. */
async function madeSaid(
  rejection: Rejection,
  { rejected, works }: Outcome,
): Promise<readonly string[]> {
  const { id, why } = rejection
  const found = readWorkName(id).version === undefined ? undefined : await works.open(id)
  if (!found || !('work' in found)) return []
  const { document } = found.work
  const digest = digestOfDocument(document)
  if (!isOfOne(rejection, { digest })) {
    const isLeft = rejected.by({ id, digest }) === undefined
    return [
      `What is called ${id} here is another sound by now${isLeft ? ', and is still offered' : ''}.`,
    ]
  }
  const its = RECIPES.find(({ recipe }) => {
    const { document: whole } = readRecipe(recipe)
    // A sound can be called something else and be the same.
    return whole !== null && sameJson({ ...whole, title: '' }, { ...document, title: '' })
  })
  if (!its || rejected.by({ id: its.id, kind: 'recipe' })) return []
  const call = JSON.stringify({ ...(why !== '' && { said: why }), reject: [its.id] })
  return [
    `It is ${its.id} as that comes with Live Mix, which is still offered: keep_verdict ${call} rejects it too.`,
  ]
}

/** How much a folder or a series takes along, and where the sound that was named lies as well. */
function wideSaid(rejection: Rejection, its: Meant | undefined, outcome: Outcome): string[] {
  const { rejected, library } = outcome
  const count = keptOutBy(rejection, outcome)
  const { entry } = its ?? {}
  // One that was allowed in the same call is offered from here.
  const isElsewhere = entry && !rejected.by(entry) && rejected.anywhere(entry).includes(rejection)
  const [elsewhere] = isElsewhere ? liesIn(rejected.left(entry).places) : []
  return [
    `That leaves out ${count === 0 ? 'nothing' : counted(count, 'sound')} now, and what comes into it later too.`,
    ...(its && elsewhere
      ? [
          `${calledBy(its)} lies in ${JSON.stringify(folderAt(rootsOf(library), elsewhere))} too, and is still offered from there. Rejected without "whole" it is left out everywhere.`,
        ]
      : []),
  ]
}

// --- What is offered again ---------------------------------------------------------------------------

/** What was allowed, and what it is an exception to from now on. */
export interface Again extends Allowed {
  /** Whether it was left out before. */
  readonly wasOut: boolean
  /** What is wider and stays rejected. */
  readonly over: readonly Rejection[]
}

/** What is offered again, and what stays out of all that goes with it. */
export function allowedSaid(
  { unit, named = unit, wasOut, over, called = [], alike = [] }: Again,
  outcome: Outcome,
): string {
  const said = unit.within === undefined ? unitSaid(unit) : asStart(wholePath(unit))
  // What is wider and has the same name goes by its path.
  const whole = over.filter((each) => called.some((other) => isSame(each, other)))
  // A recording that an instrument plays is a part of it, and nothing that it is the rest of.
  const isPart = ({ what }: Rejection): boolean => unit.what === 'instrument' && what === 'sound'
  const wider = over.filter((each) => !isPart(each))
  const others = alike.filter(({ its }) => its.entry && outcome.rejected.by(its.entry))
  return [
    `${said} is ${wasOut ? 'offered again' : 'still offered'}.`,
    ...wider.map((each) => {
      const count = keptOutBy(each, outcome)
      return `The rest of ${unitSaid(each)} stays out${count === 0 ? '' : ` (${counted(count, 'sound')})`}.`
    }),
    ...(whole.length === 0 ? [] : [`${liftCall(whole)} offers all of it again.`]),
    ...stillSaid(named, outcome, over.filter(isPart)),
    ...(others.length === 0
      ? []
      : [
          `What else is called so stays out, and goes by its id: ${inARow(others.map(({ alone }) => alone))}.`,
        ]),
  ].join(' ')
}

/**
 * That what is called so was not rejected, and what of it is, where it is more
 * than one sound. `isKept` where that they allowed it is kept all the same, with
 * what was rejected of the same sounds.
 */
export function notRejectedSaid(
  asked: string,
  { offered, others = [] }: Offering,
  outcome: Outcome,
  isKept = false,
): readonly string[] {
  const lying = offered.filter(({ its }) => its === undefined)
  if (lying.length > 1) {
    const isFolder = ({ unit }: Allowed): boolean => unit.what === 'folder'
    const kind = lying.every(isFolder) ? 'folders' : lying.some(isFolder) ? 'things' : 'series'
    return [
      `${quoted(asked)} is the name of ${lying.length} ${kind}, and none of them is rejected${isKept ? '. All of them stay on offer' : ', so nothing was changed'}.`,
    ]
  }
  const said = offered.map(({ unit, its }) =>
    [
      `${its ? calledBy(its) : asStart(wholePath(unit))} is not rejected, ${isKept ? 'and stays on offer' : 'so nothing was changed'}.`,
      ...stillSaid(unit, outcome),
    ].join(' '),
  )
  return [
    ...said,
    ...others.map(
      (each) =>
        `Another ${unitSaid(each)} stays rejected ${whySaid(each)}: it was made in another folder, or thrown away since.`,
    ),
  ]
}

/** What stays out of something that is offered, for a reason of its own. `parts` are known to. */
function stillSaid(unit: WhatIsOut, outcome: Outcome, parts: readonly Rejection[] = []): string[] {
  const out = new Map([...parts.map((each) => [each, 1] as const), ...stillOut(unit, outcome)])
  const count = sumOf(out)
  if (count === 0) return []
  return [
    `${amount(count)} of it ${count === 1 ? 'is' : 'are'} still left out, ${becauseRejected(out)}`,
  ]
}

function stillOut(unit: WhatIsOut, { all, rejected, library, entries }: Outcome): LeftOut {
  if (unit.within === undefined && !isId(unit.id)) {
    const parts = all.filter((each) => isPartOf(each, unit))
    return new Map(parts.map((each) => [asCalledHere(each, unit), 1]))
  }
  const alone = outByAlone([unit], library)
  const its = entries.filter((entry) => rejected.by(entry) && alone.anywhere(entry).length > 0)
  return leftOutOf(its, rejected)
}

// --- What could not be told ------------------------------------------------------------------------------

/** That the library could not note what was said of its own sounds, and which of them it goes on turning down. */
export function untoldSaid(error: unknown, out: readonly WhatIsOut[]): string {
  const why = messageOf(error)
  const until =
    out.length === 0
      ? ''
      : ` Until then ${inARow(out)} ${out.length === 1 ? 'stays' : 'stay'} left out.`
  return `The library itself could not be told: ${why.replace(/\.?$/, '.')} What is kept here counts all the same. Send this again once that is mended, and the library knows it too.${until}`
}

// --- What to send ----------------------------------------------------------------------------------------

/** A list of a call, where there is something in it. */
const listIn = (name: string, texts: readonly string[] = []): JsonObject =>
  texts.length > 0 ? { [name]: [...texts] } : {}

/** What a call says before it comes to the sounds. */
const startOf = ({ of, said }: SaidOfSounds): JsonObject => ({
  ...(of && { of: of.name }),
  ...(said !== undefined && { said }),
})

/** The two calls that say what one cannot, since "whole" can mean nothing of these. */
export function inTwoCalls(said: SaidOfSounds, alone: readonly string[]): string {
  const { more, liked, reject = [], whole = '', allow } = said
  const first: JsonObject = {
    ...{ ...startOf(said), ...more, ...listIn('liked', liked) },
    ...{ reject: reject.filter((each) => !alone.includes(each)), whole },
    ...listIn('allow', allow),
  }
  const second: JsonObject = { ...startOf(said), reject: [...alone] }
  return `Send it as two calls: ${JSON.stringify(first)} and ${JSON.stringify(second)}.`
}

/** Which reason was kept, where the words it was taken from can be of other things as well, and how it is made narrower. */
export function reasonSaid(
  said: SaidOfSounds,
  things: readonly Rejecting[],
  all: readonly Rejection[],
): string[] {
  const { liked = [], more = {}, whole, allow } = said
  // What was said beside a number is of that one alone.
  const its = things.filter(({ why }) => why === undefined)
  const units = its.flatMap((each) => each.units)
  // One thing can be named twice.
  const asked = new Map(its.flatMap((each) => each.units.map((unit) => [ofWhat(unit), each.asked])))
  const names = [...new Set(asked.values())]
  const isMore =
    names.length > 1 ||
    its.length < things.length ||
    liked.length > 0 ||
    Object.keys(more).length > 0
  if ((said.said ?? '').trim() === '' || !isMore || its.length === 0) return []
  // Rejected once more, a folder takes along what was allowed of it, unless that is said again too.
  const isExcept = all.some(
    ({ except, ...each }) => except && units.some((unit) => isSame(unit, each)),
  )
  const callOf = (these: readonly string[], words?: string): string =>
    JSON.stringify({
      ...startOf({ ...said, said: words }),
      ...{ reject: these, whole },
      ...(isExcept && listIn('allow', allow)),
    })
  if (names.length === 1) {
    return [
      `The reason that is kept is all of "said". Where only a part of it is about this, send that alone: ${callOf(names, '…')}.`,
    ]
  }
  // What is called by a number that the trial has not is a name, beside which no words can stand.
  const isNumbered = names.every((name) => isHeardAs(name, said.of))
  return [
    isNumbered
      ? `The reason that is kept for each is all of "said". To keep for each what is about it alone, send them again with that: ${callOf(names.map((name) => `${numberIn(name) ?? name}: …`))}.`
      : `The reason that is kept for each is all of "said". To keep for each what is about it alone, send them again one by one with that: ${callOf(names.slice(0, 1), '…')}.`,
  ]
}
