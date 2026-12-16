// How it is told that a sound was rejected: what it was that a person said no
// to, what they said against it, and the call that takes it back. A search
// tells it of all that it left out, and a trial and a piece of what they play
// all the same.

import { hasPreset } from '../../core/devices/presets'
import { isJsonObject, type JsonObject } from '../../core/json'
import { isId } from '../../library/entry'
import { type LibraryEntry } from '../../library/types'
import { catalogueEntries } from '../catalogue'
import { inside } from '../fields'
import { type Issue } from '../issues'
import { listed } from '../names'
import { STOCK_DEVICES } from '../piece/sounds'
import { amount, counted, quoted } from '../say'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { type NamedUnit, type Thing } from './named-units'
import {
  folderAt,
  type LeftOut,
  leftOutOf,
  pathOf,
  type Rejected,
  rejectedBy,
  rejectedIn,
  rootsOf,
  type Unit,
} from './rejected'
import { type Rejection } from './rejections'
import { bankName, calledBy } from './say-bank'
import { hasPresets, type Meant, type Played, soundOf, writtenOf } from './sound-names'

/** How many rejections an answer names. The others are counted. */
const NAMED = 3

/** What was said against something, in quotes and cut short. */
const whySaid = ({ why }: Pick<Rejection, 'why'>): string =>
  why.trim() === '' ? '(no reason was given)' : `(${quoted(why)})`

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
export function unitSaid({ what, id, name, preset, series = '' }: NamedUnit): string {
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

// --- What was left out ---------------------------------------------------------------------------

/** The call that takes rejections back. */
const liftCall = (rejections: readonly Rejection[]): string =>
  `keep_verdict ${JSON.stringify({ allow: rejections.map(handleOf) })}`

const sumOf = (counts: readonly (readonly [Rejection, number])[]): number =>
  counts.reduce((sum, [, count]) => sum + count, 0)

/** Why some of a list were left out, and how they are offered again: what left out the most of them first. */
function becauseRejected(out: LeftOut): string {
  const all = [...out].sort(([, a], [, b]) => b - a)
  const named = all.slice(0, NAMED)
  const others = sumOf(all.slice(NAMED))
  const isOne = sumOf(all) === 1
  const said = named.map(([each, count]) => {
    const many = all.length > 1 && count > 1 ? `${amount(count)} of ` : ''
    return `${many}${unitSaid(each)} ${whySaid(each)}`
  })
  const again = others > 0 ? 'those named here' : isOne ? 'it' : 'them'
  return [
    `because ${isOne ? 'it was' : 'they were'} rejected: ${listed([...said, ...(others > 0 ? [`${amount(others)} more`] : [])])}.`,
    `${liftCall(named.map(([each]) => each))} offers ${again} again.`,
  ].join(' ')
}

/** What a search left out, in a line. None where that is nothing. */
export function leftOutSaid(out: LeftOut): string[] {
  const count = sumOf([...out])
  if (count === 0) return []
  return [`${amount(count)} ${count === 1 ? 'was' : 'were'} left out, ${becauseRejected(out)}`]
}

// --- What is played all the same, or passed over ---------------------------------------------------

/** What there is to say of a sound that was rejected. */
export interface SaidRejected {
  readonly called: string
  /** `was rejected with the folder "Old Piano" ("tinny")` */
  readonly was: string
  /** The call that takes that back. */
  readonly lift: string
}

/** What there is to say of a sound where it was rejected. Nothing of any other. */
export async function saidOfRejected(
  sound: Played,
  rejected: Rejected,
  host: Pick<ToolHost, 'library' | 'hearFile'>,
): Promise<SaidRejected | undefined> {
  const its = await soundOf(sound, host)
  const rejection = rejected.by(its.entry ?? its)
  if (!rejection) return undefined
  const { what, id } = rejection
  const isAlone =
    what === 'instrument' ? id === sound.id && sound.preset === undefined : !isWide(what)
  return {
    // An instrument as it comes is called by its id alone, though it is one of its presets.
    called: its.preset === undefined ? calledBy(its) : bankName(sound),
    was: `was rejected${isAlone ? '' : ` with ${unitSaid(rejection)}`} ${whySaid(rejection)}`,
    lift: liftCall([rejection]),
  }
}

/** Which of these sounds of a trial or a piece were rejected. Whoever names a sound gets it, and is told. */
export async function playedAnyway(
  sounds: readonly Played[],
  host: Pick<ToolHost, 'records' | 'library' | 'hearFile'>,
): Promise<readonly (SaidRejected | undefined)[]> {
  const rejected = await rejectedIn(host)
  // With nothing rejected no file has to be heard for it.
  if (!rejected.isAny) return []
  return Promise.all(sounds.map((sound) => saidOfRejected(sound, rejected, host)))
}

/** What the parts of a piece play although it was rejected, as its answer has what was mended in it. */
export async function rejectedParts(
  document: JsonObject | null,
  host: ToolHost,
): Promise<readonly Issue[]> {
  const parts = isJsonObject(document?.parts) ? document.parts : {}
  const sounds = Object.entries(parts).flatMap(([name, part]) => {
    if (!isJsonObject(part) || typeof part.sound !== 'string') return []
    const preset = typeof part.preset === 'string' ? part.preset : undefined
    const path = inside(inside('parts', name), 'sound')
    return [{ path, id: part.sound, name: part.sound, preset }]
  })
  const anyway = await playedAnyway(sounds, host)
  return sounds.flatMap(({ path }, index) => {
    const its = anyway[index]
    if (!its) return []
    const message = `${its.called} ${its.was} and is played all the same. ${its.lift} lifts that`
    return [{ kind: 'mended', path, message }]
  })
}

const isWide = (what: Rejection['what']): boolean => what === 'folder' || what === 'series'

// --- What comes of a call ---------------------------------------------------------------------------

/** What is so once a call is kept. */
export interface Outcome {
  /** All that is rejected then, and what answers for it. */
  readonly all: readonly Rejection[]
  readonly rejected: Rejected
  readonly library: ToolLibrary | undefined
  /** All that the library has. */
  readonly entries: readonly LibraryEntry[]
}

/** What is not offered again, what goes with it and what does not. `its` is the sound that was named. */
export function rejectedSaid(
  rejection: Rejection,
  its: Meant | undefined,
  outcome: Outcome,
): string {
  const { what, id } = rejection
  const why = whySaid(rejection)
  const of = its?.said === undefined ? '' : ` ${its.said}.`
  const no = `${unitSaid(rejection)} is not offered again`
  switch (what) {
    case 'folder':
    case 'series':
      return `${wideSaid(rejection, its, outcome)}${of}`
    case 'preset':
      return `${no} ${why}.${othersSaid(rejection, outcome)}`
    case 'sound':
      return `${no} ${why}.${of}`
    case 'instrument': {
      const entry = isId(id) ? outcome.library?.get(id) : undefined
      const zones = entry?.type === 'instrument' ? entry.zones : []
      const count = new Set(zones.map(({ sound }) => sound)).size
      const its =
        count > 0
          ? `, nor the ${counted(count, 'recording')} it plays`
          : hasPresets(id)
            ? ', nor any preset of it'
            : ''
      return `${no}${its} ${why}.${of}`
    }
  }
}

/** Whether the other presets of an instrument are still offered, and what rejects those too. */
function othersSaid({ id, preset }: Rejection, { rejected }: Outcome): string {
  const isOther = catalogueEntries().some(
    (entry) =>
      entry.kind !== 'recipe' && (entry.instrument ?? entry.id) === id && !rejected.by(entry),
  )
  const others = preset === undefined ? 'its presets' : 'its other presets'
  return isOther
    ? ` ${id} is still offered with ${others}: "whole":"instrument" rejects those too.`
    : ''
}

/** How much a folder or a series takes along, and where the sound that was named lies as well. */
function wideSaid(
  rejection: Rejection,
  its: Meant | undefined,
  { rejected, library, entries }: Outcome,
): string {
  const alone = rejectedBy([rejection], library)
  const count = sumOf([...leftOutOf(entries, alone)])
  const { entry } = its ?? {}
  const [elsewhere] = its && entry && !rejected.by(entry) ? rejected.left(entry).places : []
  return [
    `Nothing ${rejection.what === 'folder' ? 'in' : 'of'} ${wholePath(rejection)} is offered again ${whySaid(rejection)}.`,
    `That leaves out ${count === 0 ? 'nothing' : counted(count, 'sound')} now, and what comes into it later too.`,
    ...(its && elsewhere
      ? [
          `${calledBy(its)} lies in ${JSON.stringify(folderAt(rootsOf(library), elsewhere))} too, and is still offered from there. Rejected without "whole" it is left out everywhere.`,
        ]
      : []),
  ].join(' ')
}

/** A folder or a series by its whole path. */
function wholePath(rejection: Rejection): string {
  const { what, id, within = '' } = rejection
  const path = JSON.stringify(pathOf(within, id))
  return what === 'folder' ? `the folder ${path}` : `${unitSaid(rejection)} in ${path}`
}

/** What is offered again, and what still keeps some of it out. `its` is the sound that was named. */
export function liftedSaid(rejection: Rejection, its: Meant | undefined, outcome: Outcome): string {
  const { what, id, name } = rejection
  const said = isWide(what) ? wholePath(rejection).replace(/^t/, 'T') : unitSaid(rejection)
  const { out, isAll } = stillOut(rejection, outcome)
  const isIts = its === undefined || calledBy(its) === calledBy({ id, name })
  const also =
    isIts || outcome.rejected.by(its.entry ?? its) ? '' : `, and ${calledBy(its)} with it`
  const start = isAll ? 'is not rejected by itself any more' : `is offered again${also}`
  return [`${said} ${start}.`, ...stillSaid(rejection, out)].join(' ')
}

/** That a sound was not rejected, and what of it is, where it is an instrument. */
export function notRejectedSaid({ its, alone }: Thing, outcome: Outcome): string {
  const { out } = stillOut(alone, outcome)
  return [
    `${calledBy(its)} is not rejected, so nothing was changed.`,
    ...stillSaid(alone, out),
  ].join(' ')
}

function stillSaid({ what }: NamedUnit, out: LeftOut): string[] {
  const count = sumOf([...out])
  if (count === 0) return []
  const some =
    what === 'sound' || what === 'preset'
      ? 'It is'
      : count === 1
        ? '1 of it is'
        : `${amount(count)} of it are`
  return [`${some} still left out, ${becauseRejected(out)}`]
}

/** What is left out of all that goes with something, and whether that is all of it. */
function stillOut(
  unit: NamedUnit,
  { all, rejected, library, entries }: Outcome,
): { readonly out: LeftOut; readonly isAll: boolean } {
  const { what, id, within } = unit
  if (within !== undefined || isId(id)) {
    const alone = rejectedBy([{ ...unit, why: '', when: '' }], library)
    const its = entries.filter((entry) => alone.by(entry))
    const out = leftOutOf(its, rejected)
    return { out, isAll: its.length > 0 && its.every((entry) => rejected.by(entry)) }
  }
  if (what === 'sound') {
    const by = rejected.by({ id })
    return { out: new Map(by ? [[by, 1]] : []), isAll: by !== undefined }
  }
  // Of what comes with the package an instrument is rejected as a whole, or some of its presets are.
  const other = what === 'preset' ? 'instrument' : 'preset'
  const others = all.filter((each) => each.what === other && each.id === id)
  return {
    out: new Map(others.map((each) => [each, 1])),
    isAll: what === 'preset' && others.length > 0,
  }
}
