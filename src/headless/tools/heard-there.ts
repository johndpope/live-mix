// What a person heard in something that was made here, by the names that it has
// there. A trial has its sounds, a piece what its parts play and all that this
// goes through, a sound effect its layers, a game its places, and a reel what it
// was cut from. Whoever turns down a sound means the one that is called so
// there, whatever else has that name, and also where it only plays inside of one
// of those.

import { isJsonObject } from '../../core/json'
import { cutFromIn, readReel, readTrial } from '../listening/kept'
import { drumNamed, kitDrums } from '../piece/drums'
import { drumsOf } from '../piece/shelf-kit'
import { asItComes } from '../piece/sounds'
import { writtenOf } from './bank-names'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { JUST_SO, likenessTo, surest } from './likeness'
import { saidIn } from './names-meant'
import { type MadeThere, madeInBank, madeInPiece, madeInSound, type PlayedAt } from './played'
import { heardInBank, heardInPiece, heardInSound, playedInside } from './played-inside'
import { digestOfDocument } from './records'
import { isPartOf, lazily, rejectedBy } from './rejected'
import { type WhatIsOut } from './rejections'
import { bankNamed, type Meant, ofWork, soundOf } from './sound-names'
import { type KeptWork, readWorkName, type Works } from './works'

/** Something that they heard, and where that stands. */
export interface HeardThere {
  readonly its: Meant
  readonly at: PlayedAt
}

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
function playedIn(work: KeptWork): readonly PlayedAt[] | undefined {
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

/** What a document has by what finds it again: an effect with no preset as it comes, and of what was made here that very version. */
async function nowOf(at: PlayedAt, host: ToolHost): Promise<Meant> {
  const isAsItComes = at.isEffect && at.preset === undefined
  const its = await soundOf(isAsItComes ? { ...at, preset: asItComes(at.id) } : at, host)
  if (its.entry || readWorkName(its.id).version === undefined) return its
  const found = await host.works.open(its.id).catch(() => undefined)
  return found && 'work' in found ? ofWork(found.work, its.id) : its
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

/** What is called so and only plays inside of what has a place there, a sound before an effect. */
export async function calledInside(asked: string, { inside }: Heard): Promise<readonly Meant[]> {
  const sureOf = likenessTo([asked], JUST_SO)
  const its = await inside()
  const byName = (isEffect: boolean) => (): readonly Meant[] =>
    surest(
      its.filter(({ kind }) => (kind === 'effect') === isEffect),
      (each) => Math.max(...namesOf(each).map((name) => sureOf([name]))),
    )
  return firstOf(byName(false), byName(true))
}

/** What has this name there and is no sound that can be named, since it is made right there. */
export function madeThere(asked: string, { work }: Heard): MadeThere | undefined {
  const sureOf = likenessTo([asked], JUST_SO)
  return surest(madeIn(work), ({ name }) => sureOf([name])).at(0)
}

/**
 * What has a place there and has in its names every word that says something in a
 * text. The id of a sound of a library is no name: "2nd" would be near to each
 * that has a 2 in it.
 */
export function nearThere(asked: string, { all }: Heard): readonly HeardThere[] {
  const words = saidIn(asked)
  const hasAll = (names: readonly string[]): boolean => {
    const its = saidIn(names.join(' '))
    return words.length > 0 && words.every((word) => its.includes(word))
  }
  return all.filter(({ its, at }) => {
    const names = its.entry ? [its.name] : namesOf(its)
    return hasAll([at.part ?? '', at.name === its.id ? '' : at.name, ...names])
  })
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
  return all.some(({ its }) => isIt(its)) || (await inside()).some(isIt)
}
