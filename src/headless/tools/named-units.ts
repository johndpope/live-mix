// What a person means who says no to a sound, or says that it may be offered
// again: the number it had in a trial, its id, or its whole name, and all that
// goes with it where they mean more than the sound alone. A name that is only
// like one is not taken, because what is rejected is not seen again: the near
// ones are told.

import { isId } from '../../library/entry'
import { type LibraryEntry } from '../../library/types'
import { catalogueEntries, searchCatalogue } from '../catalogue'
import { entryOfPreset } from '../catalogue/entries'
import { packedPreset } from '../catalogue/packs'
import { readTrial, type TrialSound } from '../listening/kept'
import { listed, nearestNames } from '../names'
import { counted, quoted } from '../say'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { WELL } from './look'
import { noSound, type Nowhere, saidWhole } from './memory-works'
import { compared, entryNamed, isFileName, isPlace, namesIn, placesOf } from './named'
import { inSentences } from './named-audio'
import { pathOf, rootsOf, seriesOf, type Unit, upFrom } from './rejected'
import { type Rejection, type SaidOfSounds } from './rejections'
import { calledBy } from './say-bank'
import {
  bankNamed,
  hasPresets,
  type Meant,
  presetsCalled,
  soundCalled,
  soundOf,
  withoutItsName,
  writtenOf,
} from './sound-names'
import { isAnswered, type KeptWork, MAKERS, readWorkName, type Works } from './works'

/** What a rejection is of, and what that is called. */
export type NamedUnit = Unit & Pick<Rejection, 'name'>

/** A sound that is meant, and what a rejection of it alone is of. */
export interface Thing {
  readonly its: Meant
  readonly alone: NamedUnit
}

/** Why a name leads nowhere, in sentences that say what to send instead. */
export interface Wrong {
  readonly wrong: string
}

export const isWrong = (its: object): its is Wrong => 'wrong' in its
export const isRight = <T extends object>(its: T | Wrong): its is T => !isWrong(its)

/** What the names in a call are read against. */
export interface Known {
  readonly host: ToolHost
  /** What the numbers in it are of. */
  readonly of?: KeptWork
  /** All that the library has. */
  readonly entries: readonly LibraryEntry[]
}

/** How many near ones are told of. */
const NEAREST = 3

const BY_NAME = 'Name the sound by its id or its name.'

// --- A number --------------------------------------------------------------------------------------

/** A number of a trial, also as a list writes it: "3", "3.", "#3". */
const NUMBER = /^#?(\d+)\.?$/

export const isNumber = (asked: string): boolean => NUMBER.test(asked.trim())

/** What stands under a number, or why nothing does. */
function numbered(asked: string, number: number, of: KeptWork | undefined): TrialSound | Wrong {
  const start = `${quoted(asked)} is a number, and`
  if (!of) {
    return {
      wrong: `${start} without "of" nobody knows of which trial. Send the name of the trial there, or name the sound by its id or its name.`,
    }
  }
  if (of.kind !== 'trial') {
    return { wrong: `${start} ${of.name} is ${MAKERS[of.kind][1]} and no trial. ${BY_NAME}` }
  }
  const trial = readTrial(of)
  if (!trial) return { wrong: `${of.name} does not say any more what its numbers are. ${BY_NAME}` }
  const { sounds } = trial
  const many = `${counted(sounds.length, 'sound')}${sounds.length > 1 ? `, 1 to ${sounds.length}` : ''}`
  return (
    sounds.find((each) => each.number === number) ?? {
      wrong: `${of.name} has no number ${number}. It has ${many}.`,
    }
  )
}

/** What was heard under a number. An instrument that was heard as it comes is no more than one of its presets. */
async function asHeard(sound: TrialSound, host: ToolHost): Promise<Thing> {
  const thing = thingOf(await soundOf(sound, host))
  const { its, alone } = thing
  return !its.entry && alone.what === 'instrument'
    ? { ...thing, alone: { ...alone, what: 'preset' } }
    : thing
}

// --- A name ----------------------------------------------------------------------------------------

const thingOf = (its: Meant): Thing => ({ its, alone: aloneOf(its) })

function aloneOf({ id, kind, preset, instrument, name, entry }: Meant): NamedUnit {
  if (entry) return { what: entry.type, id, name }
  if (kind !== 'sound' && kind !== 'effect') return { what: 'sound', id, name }
  if (instrument !== undefined) return { what: 'preset', id: instrument, preset: id, name }
  return {
    ...(preset === undefined ? { what: 'instrument' } : { what: 'preset', preset }),
    id,
    name,
  }
}

/** What a name in a call means: what the trial has under it, where it is a number of that, and else what is called so. */
export async function meantBy(asked: string, known: Known): Promise<Thing | Wrong> {
  const { host, of } = known
  const name = withoutItsName(asked)
  if (name === '') {
    return {
      wrong:
        'No name was given. A sound is named by its number in a trial, by its id or by its name.',
    }
  }
  const number = NUMBER.exec(name)?.[1]
  const heard = number === undefined ? undefined : numbered(name, Number(number), of)
  if (heard && isRight(heard)) return asHeard(heard, host)
  const found = await calledSo(name, host)
  if (found && !('wrong' in found)) return thingOf(found)
  return heard ?? { wrong: saidWhole(found ?? (await nowhere(name, known))) }
}

/** What is called just this, or what is wrong with the name. Undefined where it is nobody's. */
async function calledSo(name: string, host: ToolHost): Promise<Meant | Nowhere | undefined> {
  if (isId(name)) return ownNamed(name, host.library)
  if (readWorkName(name).version !== undefined) return madeNamed(name, host.works)
  const meant = await soundCalled(name, host)
  if (meant) return meant
  // A preset is known without its instrument where no other has one of that name.
  const presets = presetsCalled(name)
  if (presets.length === 1) return presets[0]
  if (presets.length > 1) {
    return {
      wrong: `${quoted(name)} is a preset of ${listed(presets.map(({ id }) => id))}. Write the one that is meant with its instrument.`,
      near: presets.map(writtenOf),
    }
  }
  const packed = await packedPreset(name)
  return packed && entryOfPreset(packed)
}

async function ownNamed(id: string, library: ToolLibrary | undefined): Promise<Meant | Nowhere> {
  const found = library && (await entryNamed(library, id))
  if (!found) {
    return { wrong: `${id} is the id of a sound in a library, and there is none here.`, near: [] }
  }
  return 'wrong' in found ? inSentences(found) : { id, name: found.entry.name, entry: found.entry }
}

/** A version of what was made here. A reel and a trial are made of what can be rejected, and are no sound themselves. */
async function madeNamed(asked: string, works: Works): Promise<Meant | Nowhere> {
  const found = await works.open(asked)
  if ('wrong' in found) return found
  if ('draft' in found) {
    return { wrong: noSound(readWorkName(found.draft.name, found.draft.kind).name), near: [] }
  }
  const { name, kind, title, variations } = found.work
  if (isAnswered(kind)) {
    const instead =
      kind === 'trial' ? `What was heard in it goes by its number, with "of":"${name}".` : BY_NAME
    return { wrong: `${name} is ${MAKERS[kind][1]} and no sound. ${instead}`, near: [] }
  }
  const { variation } = readWorkName(asked)
  const isAll = variation === undefined || variations === 1
  return { id: isAll ? name : `${name}-${variation}`, name: title }
}

/** Why a text is the name of no sound, with what is called much like it. */
async function nowhere(name: string, known: Known): Promise<Nowhere> {
  if (isPlace(name) || isFileName(name)) {
    return {
      wrong: `The library has no sound ${JSON.stringify(name)}. A file from elsewhere goes by its number in a trial, with the trial in "of".`,
      near: [],
    }
  }
  if (foldersCalled(name, known).length > 0) {
    return {
      wrong: `${quoted(name)} is the name of no sound, and that of a folder: "whole":"folder" rejects all that lies in it.`,
      near: [],
    }
  }
  const near = await nearTo(name, known)
  const wrong = `${quoted(name)} is the name of no sound.`
  return { wrong: near.length > 0 ? wrong : `${wrong} find_sounds finds one by words.`, near }
}

/** What is called much like a text. Of a person's own, that is by how it is written, and else by its words. */
async function nearTo(asked: string, { host, entries }: Known): Promise<string[]> {
  const query = { text: asked, limit: NEAREST }
  const ids = new Map(entries.map(({ id, name }) => [name, id]))
  const written = nearestNames(asked, ids.keys(), NEAREST)
  const hits = written.length > 0 ? [] : ((await host.library?.search(query))?.hits ?? [])
  const own = [
    ...written.map((name) => ({ name, id: ids.get(name) ?? '' })),
    ...hits.filter(({ meets }) => meets >= WELL).map(({ entry }) => entry),
  ]
  const { hits: shipped } = searchCatalogue(catalogueEntries(), query)
  return [
    ...own.map(({ id, name }) => `${id} (${quoted(name)})`),
    ...shipped.filter(({ meets }) => meets >= WELL).map(({ entry }) => writtenOf(entry)),
  ]
}

// --- What goes with it -----------------------------------------------------------------------------

type Whole = NonNullable<SaidOfSounds['whole']>

function folderOf(within: string, way: string): NamedUnit {
  const path = pathOf(within, way)
  return { what: 'folder', within, id: way, name: path.split(/[\\/]/).at(-1) ?? path }
}

/** The folders of a library that are called this: those that were named, and all that something lies in there. */
export function foldersCalled(
  asked: string,
  { host: { library }, entries }: Known,
): readonly NamedUnit[] {
  const roots = rootsOf(library)
  const folders = new Map<string, NamedUnit>()
  const add = (within: string, way: string): void => {
    const path = pathOf(within, way)
    if (folders.has(path)) return
    folders.set(path, folderOf(within, way))
    if (way !== '') add(within, upFrom(way))
  }
  for (const path of roots.values()) add(path, '')
  for (const { folder, path } of entries.flatMap(({ places }) => places)) {
    add(roots.get(folder) ?? folder, upFrom(path))
  }
  const whole = folders.get(asked.trim().replace(/[\\/]+$/, ''))
  if (whole) return [whole]
  const end = compared(namesIn(asked))
  const isMeant = (path: string): boolean => compared(namesIn(path)).endsWith(end)
  return end === '' ? [] : [...folders].flatMap(([path, its]) => (isMeant(path) ? [its] : []))
}

/** All that goes with a sound, or why nothing does. Several instruments can play one recording. */
export function wholeOf(
  { its, alone }: Thing,
  whole: Whole,
  { host: { library }, entries }: Known,
): readonly NamedUnit[] | Wrong {
  const { entry } = its
  if (!entry) return wholeOfOther(its, whole)
  const called = calledBy(its)
  const byFolder = '"whole":"folder" rejects all that lies in its folder.'
  if (whole === 'instrument') {
    if (entry.type === 'instrument') return [alone]
    const playing = entries.filter(
      (each) => each.type === 'instrument' && each.zones.some(({ sound }) => sound === entry.id),
    )
    return playing.length > 0
      ? playing.map(({ id, name }) => ({ what: 'instrument', id, name }))
      : { wrong: `${called} is played by no instrument. ${byFolder}` }
  }
  const places = library ? placesOf(library, entry) : entry.places
  const { folder, path } = places.find(({ away }) => !away) ?? places[0]
  const lies = folderOf(rootsOf(library).get(folder) ?? folder, upFrom(path))
  if (whole === 'folder') return [lies]
  const series = seriesOf(entry.name)
  return series === entry.name
    ? { wrong: `${called} has no number in its name, so it is of no series. ${byFolder}` }
    : [{ ...lies, what: 'series', series, name: series }]
}

/** The same for what lies in no folder of the library. */
function wholeOfOther(its: Meant, whole: Whole): readonly NamedUnit[] | Wrong {
  const { id, kind, instrument = id } = its
  const called = calledBy(its)
  const leave = 'Leave "whole" out to reject it alone.'
  if (kind === undefined || kind === 'recipe') {
    if (whole === 'instrument') return { wrong: `${called} is played by no instrument. ${leave}` }
    const from = kind
      ? 'comes with Live Mix and'
      : readWorkName(id).version === undefined
        ? 'is not in the library, and'
        : 'was made here and'
    return { wrong: `${called} ${from} lies in no folder. ${leave}` }
  }
  if (whole === 'instrument') {
    const [device] = bankNamed(instrument)
    return [{ what: 'instrument', id: instrument, name: device?.name ?? instrument }]
  }
  const instead = hasPresets(instrument)
    ? `"whole":"instrument" rejects ${instrument} with all its presets.`
    : leave
  return { wrong: `${called} comes with Live Mix and lies in no folder. ${instead}` }
}
