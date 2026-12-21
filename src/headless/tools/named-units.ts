// What a person means who says no to a sound, or says that it may be offered
// again: the number it had in a trial, its id, or its whole name, and all that
// goes with it where they mean more than the sound alone. A name that is only
// like one is not taken, because what is rejected is not seen again: the near
// ones are told.

import { isId } from '../../library/entry'
import { type LibraryEntry, type SoundPlace } from '../../library/types'
import { catalogueEntries, type CatalogueEntry, searchCatalogue } from '../catalogue'
import { entryOfPreset } from '../catalogue/entries'
import { packedPreset } from '../catalogue/packs'
import { numberedIn, readTrial, type TrialSound } from '../listening/kept'
import { apartFrom, listed, nearestNamed, plainName } from '../names'
import { drumNamed, kitDrums, kitsWith } from '../piece/drums'
import { counted, idAndName, quoted } from '../say'
import { writtenOf } from './bank-names'
import {
  calledInside,
  calledThere,
  drumsThere,
  type FoundThere,
  type Heard,
  type HeardThere,
  kitsThere,
  madeThere,
  nearThere,
  spelledThere,
} from './heard-there'
import { type ToolHost } from './host'
import { playedBy, type ToolLibrary } from './library'
import { JUST_SO, likenessTo, stepsIn, surest, WITH_GAPS } from './likeness'
import { WELL } from './look'
import { noSound, type Nowhere, saidWhole } from './memory-works'
import {
  entriesNamed,
  entryNamed,
  isFileName,
  isPlace,
  liesIn,
  type NamedEntry,
  namesIn,
  placesOf,
  upFrom,
  withNoEnding,
} from './named'
import { inSentences } from './named-audio'
import { type MadeThere, type PlayedAt } from './played'
import { isMadeHere, lazily } from './rejected'
import { ofWhat, type WhatIsOut } from './rejection'
import { type SaidOfSounds } from './rejections'
import { folderAt, nameOfFolder, pathOf, type Roots, rootsOf } from './roots'
import { calledBy } from './say-bank'
import { handleOf } from './say-rejected'
import { namedAt, seriesOf } from './series'
import {
  bankNamed,
  hasPresets,
  type IsOut,
  type Meant,
  ofWork,
  presetsCalled,
  soundCalled,
  soundOf,
  withoutItsName,
} from './sound-names'
import { isAnswered, type KeptWork, MAKERS, readWorkName, soundMade, type Works } from './works'

/** A sound that is meant, and what a rejection of it alone is of. */
export interface Thing {
  readonly its: Meant
  readonly alone: WhatIsOut
  /** What was said of it beside its number. */
  readonly why?: string
  /** Where it stands in what they heard, for what is called so there. */
  readonly there?: PlayedAt
}

/** Why a name leads nowhere, in sentences that say what to send instead. */
export interface Wrong {
  readonly wrong: string
  /** What to send for a sound that "whole" can mean nothing of. By itself it can be rejected all the same. */
  readonly instead?: string
  /** Whether the name is known in what they heard. It is not that of nothing then. */
  readonly isThere?: true
}

export const isWrong = (its: object): its is Wrong => 'wrong' in its
export const isRight = <T extends object>(its: T | Wrong): its is T => !isWrong(its)

/** What the names in a call are read against. */
export interface Known {
  readonly host: ToolHost
  /** What they speak of: the numbers in it are of that, and a name is first of what they heard there. */
  readonly of?: KeptWork
  /** What that was. It comes to undefined where nobody knows it any more. */
  readonly heard?: () => Promise<Heard | undefined>
  /** All that the library has. */
  readonly entries: readonly LibraryEntry[]
  /** Whether something is rejected already. A name that two of a library have is that of the other then, as it is for a piece. */
  readonly isOut: IsOut
}

/** How many near ones are told of. */
const NEAREST = 3

const BY_NAME = 'Name the sound by its id or its name.'

// --- A number --------------------------------------------------------------------------------------

/** A number of a trial, also as a list writes it: "3", "3.", "#3". What is said of that one can stand after it: "3: too bright". */
const NUMBER = /^#?(\d+)\.?(?:\s*:\s*(.+))?$/s

/** The number that a text is of a trial, with nothing that is said of it. Undefined for a name. */
export const numberIn = (asked: string): string | undefined => NUMBER.exec(asked.trim())?.[1]
export const isNumber = (asked: string): boolean => numberIn(asked) !== undefined
/** Whether a text is a number that any trial can have: there are a few sounds in one. "808" and "01" are what a sound is called. */
export const isFew = (asked: string): boolean => /^\d$/.test(asked)

/** What some digits mean in a trial, or why that is nothing. */
function numbered(digits: string, of: KeptWork | undefined): TrialSound | Wrong {
  const number = Number(digits)
  const start = `"${number}" is a number, and`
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
  const [heard, ...others] = numberedIn(sounds, digits)
  if (others.length > 0) {
    const numbers = [heard, ...others].map((each) => String(each.number))
    return severalThere(digits, numbers, of)
  }
  return heard ?? { wrong: `${of.name} has no number ${number}. It has ${many}.` }
}

/** Whether a text is a number that a trial has. One that it has not can be what a sound is called. */
export function isHeardAs(asked: string, of: KeptWork | undefined): boolean {
  const number = numberIn(asked)
  return number !== undefined && !('wrong' in numbered(number, of))
}

/** What begins with a number and is written as a list or a person can write it: "3) too bright", "number 3", "3 and 4". */
const BEGINS = /^(?:number|no|nr|sound)?[^\p{L}\p{N}]*(\d+)(?![\p{L}\p{N}])/iu

/**
 * How a number of the trial goes, for a text that is nobody's name and begins
 * with one. Another sound that is told as near would be taken for it. Undefined
 * for all other texts.
 */
export function otherwiseNumbered(asked: string, of: KeptWork | undefined): Wrong | undefined {
  const number = BEGINS.exec(asked)?.[1] ?? ''
  if (isPath(asked) || isFileName(asked) || !isHeardAs(number, of)) return undefined
  return {
    wrong: `${quoted(asked)} is the name of no sound. Each number of the trial goes by itself, as "${number}", or with what was said of it alone after a colon, as "${number}: …".`,
  }
}

/** What was heard. An instrument that was heard as it comes is no more than one of its presets. */
function asHeard({ its, at }: FoundThere): Thing {
  const { alone } = thingOf(its)
  const isAsItComes = !its.entry && alone.what === 'instrument'
  return { its, alone: isAsItComes ? { ...alone, what: 'preset' } : alone, there: at }
}

// --- A name in what they heard ---------------------------------------------------------------------

/**
 * What is called so in what they heard, each once: what has a place there, a
 * drum that a kit of their own has a recording for, and then what only plays
 * inside of one of those. Where nothing has just that name, it is what the name
 * finds there as it does elsewhere: that would lead to something wider, or to
 * another of its title or of the name of its file. None where the name is that
 * of what is made there, or of a drum of a kit of the package. A path and an id
 * are of one thing, whatever they heard.
 */
export async function thingsThere(name: string, known: Known): Promise<readonly Thing[]> {
  const heard = isPath(name) || isId(name) ? undefined : await known.heard?.()
  if (!heard) return []
  const called = calledThere(name, heard)
  if (called.length > 0) return onceEach(called.map(asHeard))
  const { drum, kits } = drumIn(name, heard, known)
  if (madeThere(name, heard) || kitsThere(drum, kits).length > 0) return []
  const drums = drumsThere(drum, kits, known.host.library)
  if (drums.length > 0) return onceEach(drums.map(asHeard))
  const within = await calledInside(name, heard)
  if (within.length > 0) return onceEach(within.map(asHeard))
  const spelled = await spelledThere(name, heard)
  return (await isOwnName(name, spelled, known)) ? [] : onceEach(spelled.map(asHeard))
}

/** Whether a sound of the library is called just so, sign for sign, and nothing that is only spelled like that is meant. */
async function isOwnName(
  name: string,
  spelled: readonly FoundThere[],
  { host: { library } }: Known,
): Promise<boolean> {
  if (spelled.length === 0 || isFileName(name) || !library) return false
  return (await entriesNamed(library, name, JUST_SO)).length > 0
}

const onceEach = (things: readonly Thing[]): readonly Thing[] => [
  ...new Map(things.map((each) => [ofWhat(each.alone), each])).values(),
]

/**
 * The drum that a name can be of, and all they heard that can have it: what is
 * written before it, where something is. "Kick #" is what a series is called.
 */
function drumIn(
  asked: string,
  heard: Heard,
  known: Known,
): { readonly drum: string; readonly kits: readonly HeardThere[] } {
  const [drum, before] = beforeDrum(asked)
  const all = before.length > 0 ? calledThere(before.join(': '), heard) : heard.all
  return { drum, kits: seriesCalled(asked, known).length > 0 ? [] : all }
}

/** What a person says before the name of what they heard. */
const THE = /^the\s+/i

/**
 * What a text names: a sound without what it is called after its id. Beside what
 * they heard "the kick" is what is called "kick" there, unless something has all
 * of that for its name.
 */
export async function nameIn(asked: string, known: Known): Promise<string> {
  const name = await withoutItsName(asked)
  const bare = name.replace(THE, '')
  if (bare === name || (await thingsThere(name, known)).length > 0) return name
  const heard = await known.heard?.()
  const isMade = heard !== undefined && madeThere(bare, heard) !== undefined
  return isMade || (await thingsThere(bare, known)).length > 0 ? bare : name
}

/**
 * Whether a name is that of all of these: a piece can play one instrument with
 * several presets. In a trial each was heard by itself, and all of them are meant
 * only where the instrument is.
 */
export const isOfAll = (
  things: readonly Thing[],
  of: KeptWork | undefined,
  whole?: Whole,
): boolean =>
  things.length === 1 ||
  ((of?.kind !== 'trial' || whole === 'instrument') &&
    things.every(({ alone }) => alone.what === 'preset' && alone.id === things[0].alone.id))

/** That a name is of several sounds there, with what each goes by. */
const severalThere = (name: string, handles: readonly string[], of: KeptWork): Wrong => ({
  wrong: `${quoted(name)} is the name of ${handles.length} sounds in ${of.name}. Send the one that is meant: ${listed(handles.map(quoted), 'or')}.`,
  isThere: true,
})

/** Why what is made there cannot be rejected by itself, and what can be instead. */
function madeSaid(name: string, { work }: Heard, { holds }: MadeThere): Wrong {
  const plays = holds?.map(quoted) ?? []
  const instead =
    plays.length > 0
      ? `, or reject what plays in it: ${listed(plays, 'or')}`
      : work.kind === 'sound'
        ? `, or reject all of it: ${quoted(work.name)}`
        : ''
  return {
    wrong: `${quoted(name)} is made in ${work.name} itself, and no search offers it. ${KEEP_WORDS}${instead}.`,
    isThere: true,
  }
}

/** Where their words go for what cannot be rejected. */
const KEEP_WORDS = 'Keep their words with what they heard, in "wrong"'

/** What they heard that has all the words of a name, where that is nobody's. What only others have is not told: they did not hear it. */
async function nearSaid(name: string, heard: Heard, known: Known): Promise<Wrong | undefined> {
  const { of, host } = known
  const isAnothers =
    isPath(name) ||
    isFileName(name) ||
    isId(name) ||
    otherwiseNumbered(name, of) !== undefined ||
    seriesCalled(name, known).length + foldersCalled(name, known).length > 0
  const all = isAnothers ? [] : await nearThere(name, heard, host.library)
  const near = onceEach(all.map(asHeard)).slice(0, NEAREST)
  if (!of || near.length === 0) return undefined
  const none = {
    wrong: `${quoted(name)} is the name of nothing in ${of.name}.`,
    near: near.map(({ its, alone }) => (its.entry ? idAndName(its) : handleOf(alone))),
  }
  return { wrong: saidWhole(none) }
}

// --- A name ----------------------------------------------------------------------------------------

export const thingOf = (its: Meant): Thing => ({ its, alone: aloneOf(its) })

/** An entry of a library, by what it is known again by. */
const unitOf = (entry: LibraryEntry): WhatIsOut => ({
  ...{ what: entry.type, id: entry.id },
  ...(entry.type === 'instrument' &&
    !isMadeHere(entry) && {
      plays: playedBy(entry),
      ...(entry.made !== 'names' && { made: entry.made }),
    }),
  name: entry.name,
})

function aloneOf({ id, kind, preset, instrument, plays, digest, name, entry }: Meant): WhatIsOut {
  if (entry) return unitOf(entry)
  if (kind !== 'sound' && kind !== 'effect') {
    return { what: 'sound', id, ...(digest !== undefined && { digest }), name }
  }
  if (instrument !== undefined) {
    const dry = plays?.preset
    return { what: 'preset', id: instrument, preset: id, ...(dry !== undefined && { dry }), name }
  }
  return {
    ...(preset === undefined ? { what: 'instrument' } : { what: 'preset', preset }),
    id,
    name,
  }
}

/**
 * What a name in a call means: what the trial has under it, where it is a
 * number of that, then what is called so in what they heard, and else what is
 * called so anywhere. That is two things where something was made here under the
 * name of one that comes with the package. A name that what they heard has for
 * no sound is that of nothing else.
 */
export async function meantBy(
  asked: string,
  known: Known,
  whole?: Whole,
): Promise<readonly Thing[] | Wrong> {
  const { host, of } = known
  const name = await nameIn(asked, known)
  if (name === '') {
    return {
      wrong:
        'No name was given. A sound is named by its number in a trial, by its id or by its name.',
    }
  }
  const [, number, why] = NUMBER.exec(name) ?? []
  const heard = number === undefined ? undefined : numbered(number, of)
  if (heard && isRight(heard)) {
    const at = { ...heard, path: String(heard.number) }
    return [{ ...asHeard({ its: await soundOf(heard, host), at }), why }]
  }
  const there = await thingsThere(name, known)
  if (of && there.length > 0) {
    if (isOfAll(there, of, whole)) return there
    const handles = there.map(({ alone, there: at }) =>
      of.kind === 'trial' && at ? at.path : handleOf(alone),
    )
    return severalThere(name, handles, of)
  }
  const around = await known.heard?.()
  const made = around && madeThere(name, around)
  if (made) return madeSaid(name, around, made)
  const called = await calledSo(name, known)
  const found = isSeries(name, called, known) ? undefined : called
  const things = found && !('wrong' in found) ? found.map(thingOf) : undefined
  const drum = around && drumThere(name, around, known, things)
  if (drum) return drum
  // Where no trial was named, that was forgotten more often than a sound is called by a number.
  if (heard && !of && things) return { wrong: `${heard.wrong} ${byTheirIds(things)}` }
  if (things) return things
  if (heard) return heard
  const none = found && 'wrong' in found ? found : undefined
  return (
    (around && (await nearSaid(name, around, known))) ??
    (await drumOf(name, known, none)) ?? { wrong: saidWhole(none ?? (await nowhere(name, known))) }
  )
}

/** What is called just this, or what is wrong with the name. Undefined where it is nobody's. */
async function calledSo(
  name: string,
  known: Known,
): Promise<readonly Meant[] | Nowhere | undefined> {
  const { host, isOut } = known
  const only = (its: Meant | Nowhere): readonly Meant[] | Nowhere => ('wrong' in its ? its : [its])
  if (isId(name)) return only(await ownNamed(name, host.library))
  if (readWorkName(name).version !== undefined) {
    const made = await madeNamed(name, host.works)
    if (!('wrong' in made) || !host.library) return only(made)
    // An instrument that was made of recordings has versions too, and comes after what else was made.
    const isOwn = host.library.instruments?.named(name) !== undefined
    if (isOwn) return only(await ownNamed(name, host.library))
    // A sound can be called as a version is: "Break@170" says how fast that one is.
    const own = await entryNamed(host.library, name, isOut, JUST_SO)
    return only(own ? ofOwn(own) : made)
  }
  const meant = await soundCalled(name, host, isOut, JUST_SO)
  if (meant && 'wrong' in meant) return meant
  if (meant?.entry) return [meant]
  const others = meant ? [meant, ...(await alsoCalled(name, meant, host))] : await presetsBy(name)
  const own = await ownBefore(others, name, known)
  if (own) return own
  // A preset is known without its instrument where no other has one of that name.
  if (!meant && others.length > 1) {
    return {
      wrong: `${quoted(name)} is a preset of ${listed(others.map(({ id }) => id))}. Write the one that is meant with its instrument.`,
      near: others.map(writtenOf),
    }
  }
  return others.length > 0 ? others : undefined
}

/** The presets that are called this, without the instruments that they are of. */
async function presetsBy(name: string): Promise<readonly Meant[]> {
  const presets = presetsCalled(name)
  const packed = presets.length > 0 ? undefined : await packedPreset(name)
  return packed ? [entryOfPreset(packed)] : presets
}

/** What something is called that is in no library: a preset with its instrument, and by itself. */
const namesOf = ({ id, name, preset = name, instrument = id }: Meant): readonly string[] => [
  ...[readWorkName(id).name, name, preset],
  writtenOf({ id: instrument, preset }),
]

/**
 * What the library has for a name that a sign tells from all that the others
 * are called. The sound with just that name is meant before them. Where some are
 * only as like it as the others are, nobody knows which is meant, and all of them
 * are told. Undefined where it is one of the others.
 */
async function ownBefore(
  others: readonly Meant[],
  name: string,
  known: Known,
): Promise<readonly Meant[] | Nowhere | undefined> {
  const { library } = known.host
  const sureOf = likenessTo([name], JUST_SO)
  const isTheirs = others.flatMap(namesOf).some((each) => sureOf([each]) > 0)
  if (!library || others.length === 0 || isTheirs) return undefined
  const own = await entryNamed(library, name, known.isOut, JUST_SO)
  if (own && 'entry' in own) return [ofEntry(own.entry)]
  const near = await ownLike(name, known)
  return near.length > 0 ? notCalled(name, [...near, ...others.map(writtenOf)]) : undefined
}

/** What a name is of as well: of something made here where it is that of what comes with the package, and the other way round. */
async function alsoCalled(
  name: string,
  { kind }: Meant,
  { works }: ToolHost,
): Promise<readonly Meant[]> {
  if (kind === undefined) return bankNamed(name).slice(0, 1)
  const made = await soundMade(name, works)
  return made ? [ofWork(made, name)] : []
}

/** The kit that is written before one of its drums: as it comes, with a preset, by that alone, or with effects behind it. */
function kitNamed(asked: readonly string[]): CatalogueEntry | undefined {
  const [device = ''] = asked
  const whole = asked.join(': ')
  // Of one with a preset that it has not, the kit itself is known.
  const all = [...bankNamed(whole), ...presetsCalled(whole), ...bankNamed(device)]
  return all.find(({ id, instrument = id }) => kitDrums(instrument) !== undefined)
}

/** How a kit is rejected instead of one of its drums. */
function kitSaid(kit: CatalogueEntry | undefined, device: string): string {
  if (kit?.instrument !== undefined) return `that kit, ${quoted(kit.id)}`
  if (kit?.preset !== undefined) return `the kit with its preset, ${quoted(writtenOf(kit))}`
  const [example] = catalogueEntries().filter((each) => each.id === device && each.preset)
  return `the kit with the preset that they heard, such as ${quoted(writtenOf(example))}`
}

/** The name of a drum, with those that stand before it. */
function beforeDrum(asked: string): readonly [drum: string, before: readonly string[]] {
  const names = asked.split(':').map((each) => each.trim())
  return [names.slice(-1)[0].replace(THE, ''), names.slice(0, -1)]
}

/** Why a drum cannot be rejected, and what to do instead. It has no sound of its own to be left out of a search: a kit is one, with its preset. */
const drumSaid = (drum: string, kit: string, isNear = false): string =>
  [
    `${quoted(drum)} is ${isNear ? 'also ' : ''}one drum of a kit, and a kit is rejected whole.`,
    `${KEEP_WORDS}, and leave ${quoted(drum)} out of "steps".`,
    `Or reject ${kit}.`,
  ].join(' ')

/**
 * The same for one of a kit that they heard. A kit of their own that has it too
 * has a sound for it. What else is called so they did not hear, and it goes by
 * its id.
 */
function drumThere(
  asked: string,
  heard: Heard,
  known: Known,
  others: readonly Thing[] = [],
): Wrong | undefined {
  const { of, host } = known
  const { drum, kits: there } = drumIn(asked, heard, known)
  const kits = kitsThere(drum, there).map((each) => quoted(handleOf(asHeard(each).alone)))
  if (!of || kits.length === 0) return undefined
  const own = drumsThere(drum, there, host.library).map(({ its }) => calledBy(its))
  const orOf = (names: readonly string[]): string => listed([...new Set(names)], 'or')
  return {
    wrong: [
      drumSaid(drum, `the kit. In ${of.name} that is ${orOf(kits)}`),
      ...(own.length > 0
        ? [`In a kit of their own it is a sound by itself: ${orOf(own)}.`]
        : others.length > 0
          ? [byTheirIds(others)]
          : []),
    ].join(' '),
    isThere: true,
  }
}

/** What goes by its id, where the name alone is taken for something else. */
const byTheirIds = (things: readonly Thing[]): string =>
  `What is called so goes by its id: ${listed(things.map(({ its }) => calledBy(its)))}.`

/**
 * The same for a drum of any kit there is. What else is called so but for a
 * sign is told before that, since whoever writes no kit can mean it.
 */
async function drumOf(
  asked: string,
  known: Known,
  none: Nowhere | undefined,
): Promise<Wrong | undefined> {
  const [drum, before] = beforeDrum(asked)
  const kit = kitNamed(before)
  const kits = before.length === 0 ? kitsWith(drum) : kit ? [kit.instrument ?? kit.id] : []
  const [device] = kits.filter((each) => drumNamed(drum, kitDrums(each) ?? {}) !== undefined)
  // "Kick #" is what a series is called.
  if (device === undefined || seriesCalled(asked, known).length > 0) return undefined
  const near = before.length > 0 ? [] : (none?.near ?? (await ownLike(drum, known)))
  const isNear = near.length > 0
  return {
    wrong: [
      ...(isNear ? [saidWhole(notCalled(asked, near))] : []),
      drumSaid(drum, kitSaid(kit, device), isNear),
      ...(foldersCalled(asked, known).length > 0
        ? [`There is a folder ${quoted(asked)} too: "whole":"folder" rejects that.`]
        : []),
    ].join(' '),
  }
}

/** What a library has under an id, or under the name of a version that was made here. */
async function ownNamed(asked: string, library: ToolLibrary | undefined): Promise<Meant | Nowhere> {
  const found = library && (await entryNamed(library, asked))
  if (!found) {
    return {
      wrong: `${asked} is the id of a sound in a library, and there is none here.`,
      near: [],
    }
  }
  return ofOwn(found)
}

const ofEntry = (entry: LibraryEntry): Meant => ({ id: entry.id, name: entry.name, entry })
const ofOwn = (found: NamedEntry): Meant | Nowhere =>
  'wrong' in found ? inSentences(found) : ofEntry(found.entry)

/** A version of what was made here. A reel and a trial are made of what can be rejected, and are no sound themselves. */
async function madeNamed(asked: string, works: Works): Promise<Meant | Nowhere> {
  const found = await works.open(asked)
  if ('wrong' in found) return found
  if ('draft' in found) {
    return { wrong: noSound(readWorkName(found.draft.name, found.draft.kind).name), near: [] }
  }
  const { name, kind } = found.work
  if (isAnswered(kind)) {
    const instead =
      kind === 'trial' ? `What was heard in it goes by its number, with "of":"${name}".` : BY_NAME
    return { wrong: `${name} is ${MAKERS[kind][1]} and no sound. ${instead}`, near: [] }
  }
  return ofWork(found.work, asked)
}

/** A name that is that of no sound, and what is called much like it. */
const notCalled = (name: string, near: readonly string[]): Nowhere => ({
  wrong: `${quoted(name)} is the name of no sound.`,
  near,
})

/** What a piece takes for a sound of the library by this name. */
async function ownLike(name: string, { host: { library } }: Known): Promise<readonly string[]> {
  const all = library ? await entriesNamed(library, name) : []
  return all.slice(0, NEAREST).map(idAndName)
}

/** Why a text is the name of no sound, with what is called much like it. */
async function nowhere(name: string, known: Known): Promise<Nowhere> {
  if (isFileName(name)) {
    return {
      wrong: `The library has no sound ${JSON.stringify(name)}. A file from elsewhere goes by its number in a trial, with the trial in "of".`,
      near: await ownLike(name, known),
    }
  }
  if (isPath(name)) {
    const near = [...(await ownLike(name, known)), ...foldersLike(name, known)]
    const wrong = `${JSON.stringify(name)} is no folder of the library, and no sound in one.`
    return { wrong: near.length > 0 ? wrong : `${wrong} sound_folders lists its folders.`, near }
  }
  if (seriesCalled(name, known).length > 0) {
    return {
      wrong: `${quoted(name)} is the name of no sound, and that of a series: "whole":"series" rejects all of it.`,
      near: [],
    }
  }
  if (foldersCalled(name, known).length > 0) {
    return {
      wrong: `${quoted(name)} is the name of no sound, and that of a folder: "whole":"folder" rejects all that lies in it.`,
      near: [],
    }
  }
  const number = otherwiseNumbered(name, known.of)
  if (number) return { ...number, near: [] }
  const none = notCalled(name, await nearTo(name, known))
  if (none.near.length > 0) return none
  return { ...none, wrong: `${none.wrong} find_sounds finds one by words.` }
}

/** What is called much like a text. Of a person's own, that is by how it is written, and else by its words. */
async function nearTo(asked: string, { host, entries }: Known): Promise<string[]> {
  const query = { text: asked, limit: NEAREST }
  const written = nearestNamed(asked, entries, NEAREST).slice(0, NEAREST)
  const hits = written.length > 0 ? [] : ((await host.library?.search(query))?.hits ?? [])
  const own = [...written, ...hits.filter(({ meets }) => meets >= WELL).map(({ entry }) => entry)]
  const { hits: shipped } = searchCatalogue(catalogueEntries(), query)
  return [
    ...own.map(idAndName),
    ...shipped.filter(({ meets }) => meets >= WELL).map(({ entry }) => writtenOf(entry)),
  ]
}

// --- What goes with it -----------------------------------------------------------------------------

type Whole = NonNullable<SaidOfSounds['whole']>

/** A folder of a library: the one that was named to it, by its id and its path, and the way from there. */
const folderUnit = (folder: string, within: string, way: string) =>
  ({
    ...{ what: 'folder', id: way, within, folder },
    name: nameOfFolder(pathOf(within, way)),
  }) satisfies WhatIsOut

/** Whether a text is written as a path is. */
export const isPath = (asked: string): boolean => isPlace(asked) || /[\\/]/.test(asked)

/** The folders that were found, by what is known in one call: it can name many of them. */
const found = new WeakMap<Known, ReadonlyMap<string, WhatIsOut>>()

/** All folders of a library by their paths: those that were named, and all that something lies in there. */
function foldersIn(known: Known): ReadonlyMap<string, WhatIsOut> {
  const folders = found.get(known) ?? findFolders(known)
  found.set(known, folders)
  return folders
}

function findFolders({ host: { library }, entries }: Known): ReadonlyMap<string, WhatIsOut> {
  const roots = rootsOf(library)
  const folders = new Map<string, WhatIsOut>()
  /** Takes in a folder by the way from the one that was named, with those over it. */
  function add(folder: string, way: string): void {
    const within = roots.get(folder) ?? folder
    const path = pathOf(within, way)
    if (folders.has(path)) return
    folders.set(path, folderUnit(folder, within, way))
    if (way !== '') add(folder, upFrom(way))
  }
  for (const folder of roots.keys()) add(folder, '')
  for (const entry of entries) {
    // The files of those that are made here lie in a folder of the library's own.
    if (isMadeHere(entry)) continue
    for (const { folder, path } of liesIn(entry.places)) add(folder, upFrom(path))
  }
  return folders
}

/** The names on the way to a folder or a series, from the top of its disk. */
const wayTo = ({ id, within = '', series = '' }: WhatIsOut): readonly string[] =>
  stepsIn(`${pathOf(within, id)}/${series}`)

/**
 * Those of some folders and series that are called this. One is meant by its
 * whole path, and by the end of that where there is a letter in its name.
 */
function calledThis(asked: string, all: readonly WhatIsOut[]): readonly WhatIsOut[] {
  const steps = stepsIn(asked)
  const sureOf = likenessTo(steps, JUST_SO)
  const hasLetters = plainName(steps.at(-1) ?? '') !== ''
  return surest(all, (each) => {
    const way = wayTo(each)
    const isMeant = hasLetters || each.what === 'series' || way.length === steps.length
    return isMeant ? sureOf(way) : 0
  })
}

/** The folders of a library that are called this. */
export const foldersCalled = (asked: string, known: Known): readonly WhatIsOut[] =>
  calledThis(asked, [...foldersIn(known).values()])

/** Where an entry of the library lies. */
const placesIn = (entry: LibraryEntry, { library }: ToolHost): readonly SoundPlace[] =>
  liesIn(library ? placesOf(library, entry) : entry.places)

/** The series of the files in this folder that have this name. */
const seriesAt = (lies: WhatIsOut, series: string): WhatIsOut => ({
  ...lies,
  ...{ what: 'series', series, files: true, name: series },
})

/** Whether something is called what a path ends with, whatever stands before that. */
function isItsName(asked: string): (name: string) => boolean {
  const sureOf = likenessTo(stepsIn(asked).slice(-1), JUST_SO)
  return (name) => sureOf([name]) > 0
}

/** The series of a library, in whatever folder, with the name that a path ends with. */
function seriesIn(asked: string, known: Known): readonly WhatIsOut[] {
  // Most names are of none, and all that the library has is gone through for one.
  if (!stepsIn(asked).at(-1)?.includes('#')) return []
  const { host, entries } = known
  const roots = rootsOf(host.library)
  const isIt = isItsName(asked)
  const lying = new Map<string, Set<string>>()
  for (const entry of entries) {
    for (const place of placesIn(entry, host)) {
      const series = seriesOf(namedAt(entry, place))
      if (!isIt(series)) continue
      const path = folderAt(roots, place)
      lying.set(path, new Set([...(lying.get(path) ?? []), series]))
    }
  }
  return [...foldersIn(known)].flatMap(([path, lies]) =>
    [...(lying.get(path) ?? [])].map((series) => seriesAt(lies, series)),
  )
}

/** The series of a library that are called this, as every answer calls them: with the path of the folder before the name, or by that alone. */
export const seriesCalled = (asked: string, known: Known): readonly WhatIsOut[] =>
  calledThis(asked, seriesIn(asked, known))

/**
 * The names on the way to something that lies here, from the top of its disk. It
 * is called by its file too.
 */
function waysAt(roots: Roots, name: string, place: SoundPlace): readonly (readonly string[])[] {
  const folders = stepsIn(folderAt(roots, place))
  return [name, ...stepsIn(place.path).slice(-1)].map((its) => [...folders, its])
}

/** The names on every way to something, and its own name alone. A sound can lie in several folders. */
function waysIn({ host }: Known): (unit: WhatIsOut) => readonly (readonly string[])[] {
  // Each folder is looked for on its disk, and all in it is counted, whenever it is asked which there are.
  const roots = lazily(() => rootsOf(host.library))
  return (unit) => {
    if (unit.within !== undefined) return [wayTo(unit)]
    const entry = host.library?.get(unit.id)
    const places = entry ? placesIn(entry, host) : []
    return [[unit.name], ...places.flatMap((place) => waysAt(roots(), unit.name, place))]
  }
}

/** How surely one of these is meant by a text. 0 where none of them is called so. */
const sureness = (asked: string, units: readonly WhatIsOut[], known: Known): number =>
  Math.max(0, ...units.flatMap(waysIn(known)).map(likenessTo(stepsIn(asked), JUST_SO)))

/**
 * The folders and the series that are called this, of a library and of some
 * that may not be there any more. A path that is as surely that of both means
 * the folder. Where it led to a sound that is more surely called so, it means
 * neither: "Loops/Groove 01" is that sound, and not the folder "Groove_01".
 */
export function lyingCalled(
  asked: string,
  known: Known,
  found: readonly Thing[] | Wrong,
  gone: readonly WhatIsOut[] = [],
): readonly WhatIsOut[] {
  const there = [...foldersIn(known).values(), ...seriesIn(asked, known)]
  const all = calledThis(asked, [...there, ...gone])
  if (!isPath(asked) || all.length === 0) return all
  const sounds = isWrong(found) ? [] : found.map(({ alone }) => alone)
  if (sureness(asked, sounds, known) > sureness(asked, all, known)) return []
  const folders = all.filter(({ what }) => what === 'folder')
  return folders.length > 0 ? folders : all
}

/**
 * Whether a text is what a series is called, and more surely than any sound that
 * it led to: "Snare #" is "Snare 2" and "Snare 3", and not the "Snare" beside
 * them.
 */
function isSeries(
  asked: string,
  found: readonly Meant[] | Nowhere | undefined,
  known: Known,
): boolean {
  const series = seriesCalled(asked, known)
  if (series.length === 0) return false
  const sounds = found && !('wrong' in found) ? found.map(aloneOf) : []
  return sureness(asked, series, known) > sureness(asked, sounds, known)
}

/**
 * Those of some folders, series and sounds that are called most like this, the
 * nearest first. Many can have one name, and then the folders in a path say
 * which is meant: each counts by the one on the way that is called most like it.
 */
export function nearestLying<Its extends WhatIsOut>(
  asked: string,
  all: readonly Its[],
  known: Known,
  always = false,
): readonly Its[] {
  const names = namesIn(asked)
  const ways = waysIn(known)
  const apartOn = (way: readonly string[]): number =>
    names
      .slice(0, -1)
      .map((name) => Math.min(1, ...way.slice(0, -1).map((folder) => apartFrom(name, folder))))
      .reduce((sum, apart) => sum + apart, 0)
  return nearestNamed(names.at(-1) ?? asked, all, NEAREST, always)
    .map((its) => ({ its, apart: Math.min(...ways(its).map(apartOn)) }))
    .sort((a, b) => a.apart - b.apart)
    .slice(0, NEAREST)
    .map(({ its }) => its)
}

/** The paths of the folders that are called much like this. */
export const foldersLike = (asked: string, known: Known): readonly string[] =>
  nearestLying(asked, [...foldersIn(known).values()], known).map(({ id, within = '' }) =>
    JSON.stringify(pathOf(within, id)),
  )

/** Where a sound lies that this led to: at the end of a path, and else at the first of its places. */
function placeMeant(asked: string, entry: LibraryEntry, { host }: Known): SoundPlace {
  const places = placesIn(entry, host)
  if (!isPath(asked)) return places[0]
  const roots = rootsOf(host.library)
  const sureOf = likenessTo(stepsIn(asked).map(withNoEnding), JUST_SO, WITH_GAPS)
  const sureAt = (place: SoundPlace): number =>
    Math.max(...waysAt(roots, entry.name, place).map((way) => sureOf(way.map(withNoEnding))))
  return surest(places, sureAt).at(0) ?? places[0]
}

/** All that goes with a sound, or why nothing does. Several instruments can play one recording. */
export function wholeOf(
  asked: string,
  { its, alone }: Thing,
  whole: Whole,
  known: Known,
): readonly WhatIsOut[] | Wrong {
  const { entry } = its
  const { host, entries } = known
  if (!entry) return wholeOfOther(its, whole)
  const called = calledBy(its)
  const instead = '"whole":"folder" rejects all that lies in its folder.'
  if (whole === 'instrument') {
    if (entry.type === 'instrument') return [alone]
    const isOfIt = lyingWith(entry, host)
    const playing = entries.filter(
      (each) => each.type === 'instrument' && playedBy(each).some(isOfIt),
    )
    return playing.length > 0
      ? playing.map(unitOf)
      : { wrong: `${called} is played by no instrument.`, instead }
  }
  if (isMadeHere(entry))
    return { wrong: `${called} was made here and lies in no folder.`, ...ALONE }
  const place = placeMeant(asked, entry, known)
  const { folder } = place
  const [within, way] = [rootsOf(host.library).get(folder) ?? folder, upFrom(place.path)]
  const lies = folderUnit(folder, within, way)
  if (whole === 'folder') return [lies]
  const name = namedAt(entry, place)
  const series = seriesOf(name)
  if (series !== name) return [seriesAt(lies, series)]
  // A label can have given it one.
  const where = seriesOf(entry.name) === entry.name ? 'its name' : 'the name of its file'
  return { wrong: `${called} has no number in ${where}, so it is of no series.`, instead }
}

/**
 * Tells of an id whether it is a recording or a part of it. A part is a sound of
 * its own to the library, which lies in the same file: an instrument that was made
 * here has one of each recording whose end it fades.
 */
function lyingWith(recording: LibraryEntry, host: ToolHost): (id: string) => boolean {
  const files = placesIn(recording, host).filter(({ stretch }) => !stretch)
  const isThere = ({ folder, path }: SoundPlace): boolean =>
    files.some((file) => file.folder === folder && file.path === path)
  return (id) => {
    const other = host.library?.get(id)
    return id === recording.id || (other !== undefined && placesIn(other, host).some(isThere))
  }
}

/** What to send for something that nothing else goes with. */
const ALONE = { instead: 'Leave "whole" out to reject it alone.' }

/** The same for what lies in no folder of the library. */
function wholeOfOther(its: Meant, whole: Whole): readonly WhatIsOut[] | Wrong {
  const { id, kind, instrument = id } = its
  const called = calledBy(its)
  const { instead } = ALONE
  if (kind === undefined || kind === 'recipe') {
    if (whole === 'instrument') return { wrong: `${called} is played by no instrument.`, instead }
    const from = kind
      ? 'comes with Live Mix and'
      : readWorkName(id).version === undefined
        ? 'is not in the library, and'
        : 'was made here and'
    return { wrong: `${called} ${from} lies in no folder.`, instead }
  }
  if (whole === 'instrument') {
    const [device] = bankNamed(instrument)
    return [{ what: 'instrument', id: instrument, name: device?.name ?? instrument }]
  }
  return {
    wrong: `${called} comes with Live Mix and lies in no folder.`,
    instead: hasPresets(instrument)
      ? `${instead} "whole":"instrument" rejects ${instrument} with all its presets.`
      : instead,
  }
}
