// Everything in a bank, made into the files that a game ships, and beside them
// the same bank with those files named in it. What a bake made before and is
// still what the bank asks for is left as it is.

import { type BankFile, type GameBank } from '../../game/types'
import { inside } from '../fields'
import { type ToolHost } from '../tools/host'
import { type ToolRun } from '../tools/tool'
import { bankOf } from './baked'
import { type GameFolder } from './games'
import { type HeardThing, makeThings } from './make-things'
import { type GameFormat, packed, type Packing, packingOf } from './pack'
import { BakeRecord, hashOf, type KeptThing } from './record'
import { type Thing } from './thing'

const BYTES_IN_A_SAMPLE = Float32Array.BYTES_PER_ELEMENT

/** What is to be baked. */
export interface BakeOrder {
  readonly bank: GameBank
  /** What there is to make of it, as `thingsOf` found it. */
  readonly things: readonly Thing[]
  /** What the longer sounds are written as (default `opus`). */
  readonly format?: GameFormat
}

/** A thing of the bank, as it lies in the folder. */
export interface BakedThing {
  readonly thing: Thing
  readonly kept: KeptThing
  /** Whether it was made now, and did not stand there already. */
  readonly isNew: boolean
  /** What there is to say of it, in sentences. */
  readonly said: readonly string[]
}

export interface Bake {
  /** Where all of it is. */
  readonly folder: string
  readonly bank: GameBank
  /** Whether it is another than the one that was there. */
  readonly isNewBank: boolean
  readonly packing: Packing
  /** In the order of the bank. */
  readonly things: readonly BakedThing[]
  /** The files of earlier bakes that this bank does not name. */
  readonly unused: readonly string[]
}

type Host = Pick<ToolHost, 'workers' | 'liveMix' | 'games'>

/**
 * What the record has in the place of the name of what a thing is made from. That
 * file goes out with a game, and what a person calls a recording of theirs, or
 * where it lies, is nothing for whoever plays it.
 */
const UNNAMED = '"(what the bank names)"'
const withoutName = (said: string, { kept }: Thing): string =>
  typeof kept === 'string' ? said.replaceAll(JSON.stringify(kept), UNNAMED) : said
const withName = (said: string, { kept }: Thing): string =>
  typeof kept === 'string' ? said.replaceAll(UNNAMED, () => JSON.stringify(kept)) : said

/** Bakes a bank into the folder of its game, or says why nothing is written there. */
export async function bake(
  folder: GameFolder,
  order: BakeOrder,
  host: Host,
  run?: ToolRun,
): Promise<Bake | { readonly wrong: string }> {
  const held = await folder.hold()
  if ('wrong' in held) return held
  try {
    return await bakeInto(folder, order, host, run)
  } finally {
    await held.release()
  }
}

async function bakeInto(
  folder: GameFolder,
  { bank, things, format = 'opus' }: BakeOrder,
  { workers, liveMix, games }: Host,
  { signal = new AbortController().signal, onProgress }: ToolRun = {},
): Promise<Bake | { readonly wrong: string }> {
  const record = await BakeRecord.open(folder)
  if ('wrong' in record) return record
  const packing = await packingOf(format, games?.encode, signal)
  const hashes = new Map(
    things.map(({ path, kind, content }) => {
      return [path, hashOf([liveMix ?? null, packing.format, kind, content])]
    }),
  )
  const standing = new Map(
    things.map(({ path }) => [path, record.standing(path, hashes.get(path) ?? '')]),
  )
  const asked = things.filter(({ path }) => standing.get(path) === undefined)
  const places = record.placesFor(asked)

  const keep = async (
    thing: Thing,
    { sounds, baked, said, ...heard }: HeardThing,
    ended: AbortSignal,
  ): Promise<void> => {
    const { path, kind } = thing
    const files = new Map<string, Uint8Array>()
    const written: BankFile[] = []
    const sizes: Record<string, readonly [number, number]> = {}
    const at = places.get(path) ?? ''
    const made = hashes.get(path) ?? ''
    for (const sound of sounds) {
      const file = await packed(sound, kind, packing, ended)
      const { start, frames, sampleRate, channels, bytes } = file
      const url = `${at}${sound.end}${file.ending}`
      files.set(url, bytes)
      written.push({ url, start, frames, sampleRate, made })
      sizes[url] = [bytes.length, frames * channels * BYTES_IN_A_SAMPLE]
    }
    const kept: KeptThing = {
      ...{ ...heard, at, made, baked: baked(written), sizes },
      said: said.map((each) => withoutName(each, thing)),
    }
    await record.keep(path, kept, files)
    record.follow(asLeft, paths)
  }

  const paths = things.map(({ path }) => path)
  /** What lies in the folder by now, and the bank that names it. */
  const byNow = (asked: GameBank) => {
    const lie = things.flatMap((thing) => {
      const kept = record.get(thing.path)
      return kept ? [{ thing, kept, isNew: standing.get(thing.path) === undefined }] : []
    })
    const baked = new Map(lie.map(({ thing, kept }) => [thing.path, kept.baked]))
    return { lie, shipped: bankOf(asked, baked) }
  }
  /** Whether what lies there of a thing was made from something else. */
  const isStillToMake = (path: string): boolean => {
    const [made, kept] = [hashes.get(path), record.get(path)]
    return made !== undefined && kept !== undefined && kept.made !== made
  }

  /** The bank of a bake that is not done. */
  const asLeft = (): GameBank =>
    byNow(withMusicOf(record.shipped, bank, isStillToMake)).shipped.bank

  const keeping: Promise<void>[] = []
  try {
    await makeThings(asked, { workers, signal, onProgress }, (thing, made, ended) => {
      ended.throwIfAborted()
      const kept = keep(thing, made, ended)
      keeping.push(kept)
      return kept
    })
    const { lie, shipped } = byNow(bank)
    const closed = await record.close(shipped.bank, paths)
    return {
      ...{ folder: folder.path, bank: shipped.bank, packing, ...closed },
      things: lie.map((its) => {
        const { thing, kept } = its
        const more = shipped.said.get(thing.path)
        const said = kept.said.map((each) => withName(each, thing))
        return { ...its, said: [...said, ...(more === undefined ? [] : [more])] }
      }),
    }
  } catch (error) {
    // Others were being written when one failed. Nothing is to be written once the folder is let go of.
    await Promise.allSettled(keeping)
    // What ended it is what is told, whatever else goes wrong.
    await record.leave(asLeft(), paths).catch(() => undefined)
    throw error
  }
}

/**
 * A bank with the music that is still to be made as the one before it has it:
 * what lies there of that has the layers and the parts that it had, and those
 * the dials that there were.
 */
function withMusicOf(
  before: GameBank | undefined,
  bank: GameBank,
  isStillToMake: (path: string) => boolean,
): GameBank {
  const { music = {}, dials } = before ?? {}
  const asItWas = Object.keys(bank.music ?? {}).filter(
    (name) => Object.hasOwn(music, name) && isStillToMake(inside('music', name)),
  )
  if (asItWas.length === 0) return bank
  return {
    ...bank,
    ...(dials && { dials: { ...dials, ...bank.dials } }),
    music: { ...bank.music, ...Object.fromEntries(asItWas.map((name) => [name, music[name]])) },
  }
}
