// What a person heard in something that was made here, by the names that it has
// there. A trial has its sounds, a piece what its parts play and all that this
// goes through, a sound effect its layers, a game its places, and a reel what it
// was cut from. Whoever turns down a sound means the one that is called so
// there, whatever else has that name.

import { isJsonObject } from '../../core/json'
import { cutFromIn, readReel, readTrial } from '../listening/kept'
import { drumNamed, kitDrums } from '../piece/drums'
import { drumsOf } from '../piece/shelf-kit'
import { asItComes } from '../piece/sounds'
import { writtenOf } from './bank-names'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { JUST_SO, likenessTo, surest } from './likeness'
import { type PlayedAt, playedInBank } from './played'
import { heardInPiece, heardInSound, playedInside } from './played-inside'
import { digestOfDocument } from './records'
import { isPartOf, rejectedBy } from './rejected'
import { type WhatIsOut } from './rejections'
import { bankNamed, type Meant, ofWork, soundOf } from './sound-names'
import { type KeptWork, readWorkName, type Works } from './works'

/** Something that they heard, and where that stands. */
export interface HeardThere {
  readonly its: Meant
  readonly at: PlayedAt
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
      return isJsonObject(document.bank) ? playedInBank(document.bank) : undefined
    case 'reel':
      return undefined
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

/** All that they heard in something, a sound effect itself before what is in it. Undefined where nobody knows that any more. */
export async function heardIn(
  work: KeptWork,
  host: ToolHost,
): Promise<readonly HeardThere[] | undefined> {
  const heard = await madeFor(work, host.works)
  const played = heard && playedIn(heard)
  if (!played) return undefined
  // A trial says itself what each was made from, and what it was called.
  const find = heard.kind === 'trial' ? soundOf : nowOf
  const all = await Promise.all(played.map(async (at) => ({ at, its: await find(at, host) })))
  if (heard.kind !== 'sound') return all
  const { name, title } = heard
  return [{ its: ofWork(heard, name), at: { id: name, name: title, path: ALL } }, ...all]
}

/** What each of them is called: an instrument with the preset it was heard with also by the two apart. */
function namesOf({ its, at }: HeardThere): readonly string[] {
  const { id, name, preset, instrument } = its
  const [device] = instrument === undefined ? [] : bankNamed(instrument)
  return [
    ...[at.name, id, name, readWorkName(id).name],
    ...(preset === undefined
      ? []
      : [preset, writtenOf({ id, preset }), name.replace(`: ${preset}`, '')]),
    ...(device ? [device.id, device.name, writtenOf({ id: device.id, preset: name })] : []),
  ]
}

/**
 * What is called so there: all that was heard, then what a part, a layer, a
 * space or a place has that is called so, then the sounds of this name, and at
 * last what they go through. A sign can be all that tells two names apart. What
 * it was found by is told of the first of these alone.
 */
export function calledThere(asked: string, heard: readonly HeardThere[]): readonly HeardThere[] {
  const sureOf = likenessTo([asked], JUST_SO)
  const byPart = ({ at: { part } }: HeardThere): number => (part === undefined ? 0 : sureOf([part]))
  const byName = (isMeant: (at: PlayedAt) => boolean): readonly HeardThere[] =>
    surest(
      heard.filter(({ at }) => isMeant(at)),
      (each) => Math.max(...namesOf(each).map((name) => sureOf([name]))),
    ).map(({ its, at }) => ({ its, at: { ...at, part: undefined } }))
  const found = [
    byName(({ path }) => path === ALL),
    surest(heard, byPart),
    byName(({ path, isEffect }) => path !== ALL && !isEffect),
    byName(({ isEffect }) => isEffect === true),
  ]
  return found.find((all) => all.length > 0) ?? []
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

/** Whether something of these is in what they heard, also inside of a sound that plays there. */
export async function isThere(
  units: readonly WhatIsOut[],
  heard: readonly HeardThere[],
  host: ToolHost,
): Promise<boolean> {
  const out = rejectedBy(
    units.map((unit) => ({ ...unit, why: '', when: '' })),
    host.library,
  )
  const isIt = (its: Meant): boolean =>
    out.anywhere(its.entry ?? its).length > 0 ||
    // One of the sounds that something is was heard with all of it.
    units.some((unit) => isPartOf(unit, { what: 'sound', id: its.id, digest: its.digest }))
  const seen = new Set<string>()
  let around: readonly Meant[] = heard.map(({ its }) => its)
  while (around.length > 0) {
    if (around.some(isIt)) return true
    const others = around.filter(({ id }) => !seen.has(id))
    for (const { id } of others) seen.add(id)
    around = (await Promise.all(others.map((its) => playedInside(its, host)))).flat()
  }
  return false
}
