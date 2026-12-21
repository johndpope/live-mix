// What a rejection is: what it is of and what that is called, why it was said and
// when, and whether two of them are of the same thing.

import { isJsonObject, type JsonObject, type JsonValue } from '../../core/json'
import { type InstrumentFileKind } from '../../library/instrument-host'
import { isOfOne, recipeOf } from './made-here'
import { composed } from './likeness'
import { pathOf } from './roots'

/** What a rejection can be of: a sound alone, a preset of an instrument, or all that goes together. */
export type RejectedUnit = 'sound' | 'preset' | 'instrument' | 'folder' | 'series'

/** What a rejection is of, and what that is called. */
export interface WhatIsOut {
  readonly what: RejectedUnit
  /** The id of the sound or the instrument. For a folder and a series it is the path of the folder, from the one in `within` on. */
  readonly id: string
  /** What a sound that was made here was made from. Its name can be that of another one, in another folder or once it was thrown away. Absent where nobody kept that. */
  readonly digest?: string
  /** The folder that was named to the library, for a folder and a series: its whole path. */
  readonly within?: string
  /** The same folder as the library has it, which knows it again where it was moved to. */
  readonly folder?: string
  /** Some of what lies there. A folder is known again by it that was moved, or taken out of the library and named again. */
  readonly holds?: readonly string[]
  /** The way from there to the folder that each of those lies in, in the same order. Absent for what was kept before these were. */
  readonly ways?: readonly string[]
  /** For how many of all that were there each of those stands, in the same order, without what they allowed. A larger folder can have all of them by now, and is another one. */
  readonly counts?: readonly number[]
  /** The folders elsewhere, by whole paths, that had some of these as well while it lay in its place. A copy is told by that from the folder itself, once that has gone. Absent for what was kept before these were. */
  readonly elsewhere?: readonly string[]
  /** The preset, for one of an instrument: its name, or its id where it has one. Absent for an instrument as it comes that is none of its presets. */
  readonly preset?: string
  /** What one with an id of its own is without its effects: another preset of the instrument. The packs are not opened to find that out again. */
  readonly dry?: string
  /** The name without its numbers, for a series. */
  readonly series?: string
  /** Whether that is the name of its files. A series that was kept before goes by what its sounds are called, where no file in the folder has its name. */
  readonly files?: true
  /** The recordings of an instrument that was not made here. Its id changes with them and with its file, and it is known again by these. */
  readonly plays?: readonly string[]
  /** The kind of that file. One that has a file is known again by its name as well. */
  readonly made?: InstrumentFileKind
  /** What it is called, for a person. */
  readonly name: string
}

export interface Rejection extends WhatIsOut {
  /** What was said against it. */
  readonly why: string
  /** Who said it, where that was not the person. What a model turned down is never told as their word. */
  readonly by?: 'model'
  /** What it was heard in: `trial-of-pads@2`. */
  readonly of?: string
  /** When it was said, as an ISO date. Empty where nobody kept that. */
  readonly when: string
  /** What of it was allowed by itself, and is offered all the same. */
  readonly except?: readonly WhatIsOut[]
  /** What was allowed elsewhere and has some of the same sounds in it, as another copy of a folder has. Where that lies this one does not. */
  readonly twins?: readonly WhatIsOut[]
  /** The same folder at each place that it lay at before, with what it was known by there. Some of it, or a copy, can lie there still, for as long as nobody has looked or a word of its own is kept there. */
  readonly lay?: readonly WhatIsOut[]
  /** The folder in it, by its whole path, that was found by itself where nobody knows where the rest is. One with the same sounds that comes later is a copy of that. */
  readonly part?: string
}

/** The whole path of the folder that something was rejected or allowed in. */
export const wholePath = ({ within = '', id }: Pick<WhatIsOut, 'within' | 'id'>): string =>
  pathOf(within, id)

// --- What a rejection is of --------------------------------------------------------------------

/** What a rejection is of, whatever was said of it. */
export type Unit = Pick<
  WhatIsOut,
  'what' | 'id' | 'digest' | 'within' | 'preset' | 'series' | 'files'
>

/**
 * What a rejection is of as one text, which nothing else has. Its record is
 * kept under this, so the same thing is rejected once, whatever it was called.
 */
export function ofWhat({ what, id, digest, within, preset, series }: Unit): string {
  const names = [within === undefined ? id : pathOf(within, id), digest, preset, series]
  const quoted = names.flatMap((name) =>
    name === undefined ? [] : [JSON.stringify(composed(name))],
  )
  return [what, ...quoted].join(' ')
}

/** Whether two are of the same thing. */
export const isSame = (a: Unit, b: Unit): boolean => ofWhat(a) === ofWhat(b)

/** What was said of a thing and of what, as one text. */
export const wordOn = (rejection: Rejection): string => {
  const { why, by = '', of = '', when } = rejection
  return JSON.stringify([ofWhat(rejection), why, by, of, when])
}

/** Each thing once, as it was named last. */
export const eachOnce = (units: readonly WhatIsOut[]): readonly WhatIsOut[] => [
  ...new Map(units.map((unit) => [ofWhat(unit), unit])).values(),
]

/** What it is called, without what it was made from. */
const nameOf = (unit: Unit): string =>
  ofWhat(unit.digest === undefined ? unit : { ...unit, digest: undefined })

/** Whether two were made from the same, whatever numbers they got. */
export const isOneRecipe = (said: Unit, its: Unit): boolean =>
  recipeOf(said) !== undefined && recipeOf(said) === recipeOf(its)

/**
 * Whether what was said of one thing counts for another: they were made from the
 * same, or they have one name and nothing says that this is that of two. What was
 * kept of something that was made here before its digest was kept as well goes by
 * the name alone.
 */
export const countsFor = (said: Unit, its: Unit): boolean =>
  isOneRecipe(said, its) || (nameOf(said) === nameOf(its) && isOfOne(said, its))

/** Answers which of some count for a thing. More than one word can be on it: on a folder, and on a larger one of which no more than that is left. */
export function countingFrom<Its extends Unit>(
  all: readonly Its[],
): (unit: Unit) => readonly Its[] {
  const named = new Map<string, Its[]>()
  const made = new Map(all.map((each) => [recipeOf(each), each]))
  made.delete(undefined)
  for (const each of all) {
    const name = nameOf(each)
    const its = named.get(name)
    if (its) its.push(each)
    else named.set(name, [each])
  }
  return (unit) => {
    const found = (named.get(nameOf(unit)) ?? []).filter((each) => isOfOne(each, unit))
    const again = made.get(recipeOf(unit))
    return again && !found.includes(again) ? [again, ...found] : found
  }
}

/** The texts that a record needs beside its id, its name and what was said. */
const NEEDS: Readonly<Record<RejectedUnit, readonly ('within' | 'series')[]>> = {
  ...{ sound: [], preset: [], instrument: [] },
  ...{ folder: ['within'], series: ['within', 'series'] },
}

const isKind = (what: unknown): what is RejectedUnit =>
  typeof what === 'string' && Object.hasOwn(NEEDS, what)

const isText = (value: JsonValue): boolean => typeof value === 'string'

/** Whether a record still says what it is of. One that was changed by hand, or is of a later version, may not. */
function saysWhat(record: JsonValue): boolean {
  if (!isJsonObject(record)) return false
  const { what, digest = '', preset = '', dry = '', plays = [], holds = [], ways = [] } = record
  const { counts = [], elsewhere = [], part = '' } = record
  return (
    isKind(what) &&
    [digest, preset, dry, part].every(isText) &&
    ['id', 'name', ...NEEDS[what]].every((field) => isText(record[field])) &&
    [plays, holds, ways, elsewhere].every((list) => Array.isArray(list) && list.every(isText)) &&
    Array.isArray(counts) &&
    counts.every((each) => typeof each === 'number')
  )
}

/** A record as a rejection. Undefined for one that says none any more. */
export function asRejection(record: JsonObject): Rejection | undefined {
  const { except, twins, lay, of, when, by, ...its } = record
  if (!saysWhat(its) || typeof its.why !== 'string') return undefined
  const [left, others, before] = [except, twins, lay].map((all) =>
    Array.isArray(all) ? all.filter(saysWhat) : [],
  )
  return {
    ...its,
    ...(typeof of === 'string' && { of }),
    ...(by === 'model' && { by }),
    when: typeof when === 'string' ? when : '',
    ...(left.length > 0 && { except: left }),
    ...(others.length > 0 && { twins: others }),
    ...(before.length > 0 && { lay: before }),
  } as unknown as Rejection
}
