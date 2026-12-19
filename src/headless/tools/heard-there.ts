// What a person heard in something that was made here, by the names that it has
// there. A trial has its sounds, a piece what its parts play and all that this
// goes through, a sound effect its layers, a game its places, and a reel what it
// was cut from. Whoever turns down a sound means the one that is called so
// there, whatever else has that name, and also where it only plays inside of one
// of those.

import { isJsonObject } from '../../core/json'
import { cutFromIn, readReel, readTrial } from '../listening/kept'
import { alongWith } from '../listening/passages'
import { plainName } from '../names'
import { drumNamed, kitDrums } from '../piece/drums'
import { drumsOf } from '../piece/shelf-kit'
import { BETWEEN, writtenOf } from './bank-names'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { JUST_SO, likenessTo, stepsIn, surest } from './likeness'
import { isFileName, liesIn, withNoEnding } from './named'
import { saidIn, saysDrums, wordsIn } from './names-meant'
import { type MadeThere, madeInBank, madeInPiece, madeInSound, type PlayedAt } from './played'
import { heardInBank, heardInPiece, heardInSound, nowOf, playedInside } from './played-inside'
import { digestOfDocument } from './records'
import { isPartOf, lazily, rejectedBy } from './rejected'
import { type WhatIsOut } from './rejections'
import { bankNamed, type Meant, ofWork, soundOf } from './sound-names'
import { type KeptWork, nameOfTitle, readWorkName, type Works } from './works'

/** Something that they heard, and where that stands. */
export interface HeardThere {
  readonly its: Meant
  readonly at: PlayedAt
}

/** The same of what only plays inside of something as well, which has no place of its own. */
export type FoundThere = Pick<HeardThere, 'its'> & Partial<HeardThere>

/** All that they heard in something. */
export interface Heard {
  /** That itself. For a reel it is what that was cut from. */
  readonly work: KeptWork
  /** What has a place there. */
  readonly all: readonly HeardThere[]
  /** What plays inside of those, and inside of that. */
  readonly inside: () => Promise<readonly Meant[]>
}

/** Where all of something stands that was heard as a whole. */
const ALL = ''

/** What was made here and was heard: a reel is of what it was cut from. Undefined where that is not here any more. */
async function madeFor(work: KeptWork, works: Works): Promise<KeptWork | undefined> {
  if (work.kind !== 'reel') return work
  const reel = readReel(work)
  const { kind, digest } = reel ? cutFromIn(reel) : {}
  if (!reel || kind === 'file') return undefined
  const found = await works.open(reel.of).catch(() => undefined)
  if (!found || !('work' in found)) return undefined
  // Another one can have got that name since.
  const isIt = digest === undefined || digest === digestOfDocument(found.work.document)
  return isIt ? found.work : undefined
}

/** What plays in something, by where it stands. Undefined where that cannot be read off it any more. */
export function playedIn(work: KeptWork): readonly PlayedAt[] | undefined {
  const { kind, document } = work
  switch (kind) {
    case 'trial':
      return readTrial(work)?.sounds.map((sound) => ({ ...sound, path: String(sound.number) }))
    case 'piece':
      return heardInPiece(document)
    case 'sound':
      return heardInSound(document)
    case 'rehearsal':
      return isJsonObject(document.bank) ? heardInBank(document.bank) : undefined
    case 'reel':
      return undefined
  }
}

/** What has a name in something and is no sound that can be named, since it is made right there. */
function madeIn({ kind, document }: KeptWork): readonly MadeThere[] {
  switch (kind) {
    case 'piece':
      return madeInPiece(document)
    case 'sound':
      return madeInSound(document)
    case 'rehearsal':
      return isJsonObject(document.bank) ? madeInBank(document.bank) : []
    case 'trial':
    case 'reel':
      return []
  }
}

/** All that plays inside of some things, however deep. */
async function insideOf(its: readonly Meant[], host: ToolHost): Promise<readonly Meant[]> {
  const seen = new Set<string>()
  const found: Meant[] = []
  let around = its
  while (around.length > 0) {
    const others = around.filter(({ id }) => !seen.has(id))
    for (const { id } of others) seen.add(id)
    around = (await Promise.all(others.map((each) => playedInside(each, host)))).flat()
    found.push(...around)
  }
  return found
}

/** All that they heard in something, a sound effect itself before what is in it. Undefined where nobody knows that any more. */
export async function heardIn(work: KeptWork, host: ToolHost): Promise<Heard | undefined> {
  const heard = await madeFor(work, host.works)
  const played = heard && playedIn(heard)
  if (!played) return undefined
  // A trial says itself what each was made from, and what it was called.
  const find = heard.kind === 'trial' ? soundOf : nowOf
  const its = await Promise.all(played.map(async (at) => ({ at, its: await find(at, host) })))
  const { kind, name, title } = heard
  const whole = { its: ofWork(heard, name), at: { id: name, name: title, path: ALL } }
  return {
    work: heard,
    all: kind === 'sound' ? [whole, ...its] : its,
    inside: lazily(() =>
      insideOf(
        its.map((each) => each.its),
        host,
      ),
    ),
  }
}

/** What something is called: an instrument with the preset it was heard with also by the two apart. */
function namesOf({ id, name, preset, instrument }: Meant): readonly string[] {
  const [device] = instrument === undefined ? [] : bankNamed(instrument)
  return [
    ...[id, name, readWorkName(id).name],
    ...(preset === undefined
      ? []
      : [preset, writtenOf({ id, preset }), name.replace(`: ${preset}`, '')]),
    // Its name after that of the instrument is what a preset of that can be called.
    ...(device ? [device.id, device.name] : []),
  ]
}

/** The first of these in which there is something. */
const firstOf = <T>(...found: readonly (() => readonly T[])[]): readonly T[] =>
  found.map((find) => find()).find((all) => all.length > 0) ?? []

/**
 * What is called so there: all that was heard, then what a part, a layer, a
 * space or a place has that is called so, then the sounds of this name, and at
 * last what they go through. Where that is the name of what is made right
 * there, no sound is meant that only is called so as well. A sign can be all
 * that tells two names apart. What it was found by is told of a part alone.
 */
export function calledThere(asked: string, { work, all }: Heard): readonly HeardThere[] {
  const sureOf = likenessTo([asked], JUST_SO)
  const byPart = ({ at: { part } }: HeardThere): number => (part === undefined ? 0 : sureOf([part]))
  const byName = (isMeant: (at: PlayedAt) => boolean) => (): readonly HeardThere[] =>
    surest(
      all.filter(({ at }) => isMeant(at)),
      ({ its, at }) => Math.max(...[at.name, ...namesOf(its)].map((name) => sureOf([name]))),
    ).map(({ its, at }) => ({ its, at: { ...at, part: undefined } }))
  const isMade = madeIn(work).some(({ name, holds }) => !holds && sureOf([name]) > 0)
  return firstOf(
    byName(({ path }) => path === ALL),
    () => surest(all, byPart),
    ...(isMade
      ? []
      : [
          byName(({ path, isEffect }) => path !== ALL && !isEffect),
          byName(({ isEffect }) => isEffect === true),
        ]),
  )
}

/** Those of some things that are meant the most surely, a sound before an effect. */
function soundsFirst(
  all: readonly FoundThere[],
  sureOf: (each: FoundThere) => number,
): readonly FoundThere[] {
  const surestOf = (isEffect: boolean) => (): readonly FoundThere[] =>
    surest(
      all.filter(({ its }) => (its.kind === 'effect') === isEffect),
      sureOf,
    )
  return firstOf(surestOf(false), surestOf(true))
}

const insideIt = async ({ inside }: Heard): Promise<readonly FoundThere[]> =>
  (await inside()).map((its) => ({ its }))

/** What is called so and only plays inside of what has a place there. */
export async function calledInside(asked: string, heard: Heard): Promise<readonly FoundThere[]> {
  const sureOf = likenessTo([asked], JUST_SO)
  return soundsFirst(await insideIt(heard), ({ its }) =>
    Math.max(...namesOf(its).map((name) => sureOf([name]))),
  )
}

/** What the files of a sound are called. What no library has goes by the place of its file. */
function filesOf({ its: { id, name, entry }, at }: FoundThere): readonly string[] {
  const places = entry
    ? liesIn(entry.places).flatMap(({ path, stretch }) => (stretch ? [] : [path]))
    : [id, name, at?.id ?? '']
  return places.flatMap((place) => stepsIn(place).at(-1) ?? [])
}

/**
 * How surely something is meant by a name as that finds it where nobody said
 * what they heard: a recording by the name of its file, what comes with the
 * package by the letters and digits of its own, and what was made here by the
 * words of its title, or else of the name that it has here.
 */
function asElsewhere(asked: string): (each: FoundThere) => number {
  if (isFileName(asked)) {
    const [byFile, byName] = [asked, withNoEnding(asked)].map((name) => likenessTo([name], JUST_SO))
    // A library knows a sound by its name alone, whichever kind of file it is in.
    return (each) =>
      Math.max(
        ...filesOf(each).map((file) => 10 * byFile([file])),
        each.its.entry ? byName([each.its.entry.name]) : 0,
      )
  }
  const letters = plainName(asked.replace(BETWEEN, ' '))
  const { name, version } = readWorkName(asked, 'sound')
  return ({ its }) => {
    if (its.entry) return 0
    if (its.kind) return namesOf(its).some((each) => plainName(each) === letters) ? 1 : 0
    const here = readWorkName(its.id)
    // A version says itself which one is meant.
    if (version !== undefined || here.version === undefined) return 0
    return nameOfTitle(its.name, 'sound') === name ? 2 : here.name === name ? 1 : 0
  }
}

/** What is meant there by a name that nothing has just so, what has a place there first. */
export async function spelledThere(asked: string, heard: Heard): Promise<readonly FoundThere[]> {
  const sureOf = asElsewhere(asked)
  const placed = heard.all.map(({ its, at }) => ({ its, at: { ...at, part: undefined } }))
  const found = soundsFirst(placed, sureOf)
  return found.length > 0 ? found : soundsFirst(await insideIt(heard), sureOf)
}

/** What has this name there and is no sound that can be named, since it is made right there. */
export function madeThere(asked: string, { work }: Heard): MadeThere | undefined {
  const sureOf = likenessTo([asked], JUST_SO)
  return surest(madeIn(work), ({ name }) => sureOf([name])).at(0)
}

/**
 * What can be meant there by a text that is nobody's name, what has a place there
 * first. It has every word of the text that says something, or one of the others
 * where none does: "the stereo one". Where drums are spoken of, it is also the
 * kit that plays them, whatever that is called.
 */
export async function nearThere(
  asked: string,
  heard: Heard,
  library: ToolLibrary | undefined,
): Promise<readonly FoundThere[]> {
  const said = saidIn(asked)
  const words = said.length > 0 ? said : wordsIn(asked)
  const least = Math.max(1, said.length)
  const isOfDrums = saysDrums(asked)
  const isNear = ({ its, at }: FoundThere): boolean => {
    // The id of a sound of a library is no name: "2nd" would be near to each that has a 2 in it.
    const names = its.entry ? [its.name] : namesOf(its)
    const place = [at?.part, at?.name === its.id ? undefined : at?.name]
    const has = wordsIn([...place, ...names].join(' '))
    return (
      (isOfDrums && isKit(its, library)) ||
      words.filter((word) => has.includes(word)).length >= least
    )
  }
  const placed = heard.all.filter(isNear)
  return placed.length > 0 ? placed : (await insideIt(heard)).filter(isNear)
}

/** Whether something is a kit: one of the package, or one of a person's own. */
function isKit({ id, instrument = id, entry }: Meant, library: ToolLibrary | undefined): boolean {
  if (!entry) return kitDrums(instrument) !== undefined
  return library !== undefined && entry.type === 'instrument' && !!drumsOf(library, entry)
}

/** Those of them that are a kit of the package with a drum of this name. */
export const kitsThere = (drum: string, heard: readonly HeardThere[]): readonly HeardThere[] =>
  heard.filter(
    ({ its: { id, instrument = id }, at }) =>
      !at.isEffect && drumNamed(drum, kitDrums(instrument) ?? {}) !== undefined,
  )

/** What a kit of a person's own has for a drum: a recording, which is a sound by itself. */
export function drumsThere(
  drum: string,
  heard: readonly HeardThere[],
  library: ToolLibrary | undefined,
): readonly HeardThere[] {
  return heard.flatMap(({ its: { entry: kit }, at }) => {
    if (!library || kit?.type !== 'instrument') return []
    const key = drumNamed(drum, drumsOf(library, kit) ?? {})
    if (key === undefined) return []
    const zones = kit.zones.filter(({ lowNote, highNote }) => lowNote <= key && key <= highNote)
    return zones.flatMap(({ sound: id }) => {
      const entry = library.get(id)
      return entry ? [{ its: { id, name: entry.name, entry }, at: { ...at, part: undefined } }] : []
    })
  })
}

/** Whether something of these is in what they heard: that itself, or what plays there, also inside of a sound. */
export async function isThere(
  units: readonly WhatIsOut[],
  { work, all, inside }: Heard,
  host: ToolHost,
): Promise<boolean> {
  if (units.some(({ what, id }) => what === 'sound' && id === work.name)) return true
  const out = rejectedBy(
    units.map((unit) => ({ ...unit, why: '', when: '' })),
    host.library,
  )
  const isIt = (its: Meant): boolean =>
    out.anywhere(its.entry ?? its).length > 0 ||
    // One of the sounds that something is was heard with all of it.
    units.some((unit) => isPartOf(unit, { what: 'sound', id: its.id, digest: its.digest }))
  return all.some(({ its }) => isIt(its)) || alongIn(work).some(isIt) || (await inside()).some(isIt)
}

/** Who played along in a trial: they heard that as well, though it has no number. */
function alongIn(work: KeptWork): readonly Meant[] {
  const trial = work.kind === 'trial' ? readTrial(work) : undefined
  const along = trial ? alongWith(trial.as, trial.instead) : []
  return along.map(({ sound: id, preset }) => ({ kind: 'sound', id, name: id, preset }))
}
