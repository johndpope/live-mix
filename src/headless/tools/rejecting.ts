// What a name in `reject` takes away: the sound that is called so and nothing
// more, a folder that is named itself, or all that "whole" says goes with it.

import { listed } from '../names'
import { quoted } from '../say'
import { isThere } from './heard-there'
import { JUST_SO, likenessTo } from './likeness'
import { saidWhole } from './memory-works'
import {
  foldersCalled,
  foldersLike,
  isNumber,
  isPath,
  isRight,
  isWrong,
  type Known,
  lyingCalled,
  meantBy,
  seriesCalled,
  type Thing,
  wholeOf,
  type Wrong,
} from './named-units'
import { type WhatIsOut } from './rejection'
import { type SaidOfSounds } from './rejections'
import { handleOf } from './say-rejected'

/** What a name in `reject` comes to, with the sound that was named. There is none where that was a folder. */
export interface Rejecting extends Partial<Thing> {
  /** The name, as it was sent. */
  readonly asked: string
  readonly units: readonly WhatIsOut[]
  /** The name of what they heard, where nothing of this was in it. */
  readonly notIn?: string
}

/** Reads a name in `reject`. One that two things have is of both. */
export async function rejecting(
  asked: string,
  whole: SaidOfSounds['whole'],
  known: Known,
): Promise<readonly Rejecting[] | Wrong> {
  const { host, of } = known
  const all = await rejectedAs(asked, whole, known)
  const heard = await known.heard?.()
  if (isWrong(all) || !of || !heard) return all
  return Promise.all(
    all.map(async (each) =>
      each.there || (await isThere(each.units, heard, host)) ? each : { ...each, notIn: of.name },
    ),
  )
}

async function rejectedAs(
  asked: string,
  whole: SaidOfSounds['whole'],
  known: Known,
): Promise<readonly Rejecting[] | Wrong> {
  const things = await meantBy(asked, known, whole)
  const lying = isPath(asked) ? lyingCalled(asked, known, things) : []
  const folders = lying.filter(({ what }) => what === 'folder')
  const its = isWrong(things) ? things : withAll(asked, things, whole, known)
  return (
    // With nothing said of how much goes with it, a path means what lies there: a folder, a sound or a series.
    (whole === undefined ? theOne(asked, isWrong(things) ? lying : folders) : undefined) ??
    (isWrong(things) && whole === 'series'
      ? theOne(asked, seriesCalled(asked, known))
      : undefined) ??
    // A path that is more surely that of a sound means the folder which that lies in, and none only written like it.
    (whole === 'folder' && (isPath(asked) || !isSound(asked, things))
      ? theOne(asked, isPath(asked) ? folders : foldersCalled(asked, known))
      : undefined) ??
    // The path of a folder means that, where nothing that is called so has what "whole" says.
    (isWrong(its) ? theOne(asked, folders) : undefined) ??
    // What they heard says why it has the name, whatever folder is called much like it.
    (isWrong(things) && !things.isThere && whole === 'folder'
      ? noFolder(asked, known)
      : undefined) ??
    its
  )
}

/** The one folder or series that is called so, or that several are. Undefined where none is. */
function theOne(
  asked: string,
  units: readonly WhatIsOut[],
): readonly Rejecting[] | Wrong | undefined {
  if (units.length === 0) return undefined
  if (units.length === 1) return [{ asked, units }]
  const kind = units[0].what === 'folder' ? 'folders' : 'series'
  const paths = units.map((unit) => JSON.stringify(handleOf(unit)))
  return {
    wrong: `${quoted(asked)} is the name of ${units.length} ${kind}. Send the whole path of the one that is meant: ${listed(paths, 'or')}.`,
  }
}

/** Each sound that was named with all that "whole" says goes with it, or why nothing does with any. */
function withAll(
  asked: string,
  things: readonly Thing[],
  whole: SaidOfSounds['whole'],
  known: Known,
): readonly Rejecting[] | Wrong {
  const all = things.map((thing) => ({
    thing,
    units: whole === undefined ? [thing.alone] : wholeOf(asked, thing, whole, known),
  }))
  const right = all.flatMap(({ thing, units }) =>
    isRight(units) ? [{ ...thing, asked, units }] : [],
  )
  const [wrong] = all.map(({ units }) => units).filter(isWrong)
  return right.length > 0 ? right : wrong
}

/**
 * Whether a name is that of a sound first. A folder can have the name of what
 * lies in no folder, and that of the part that plays a sound out of another one.
 */
function isSound(asked: string, things: readonly Thing[] | Wrong): boolean {
  if (isWrong(things)) return false
  const sureOf = likenessTo([asked], JUST_SO)
  const isItsOwn = ({ its, there }: Thing): boolean =>
    there === undefined || [its.name, there.name].some((name) => sureOf([name]) > 0)
  return isNumber(asked) || things.some((thing) => thing.its.entry && isItsOwn(thing))
}

/** What there is to say of a name that no folder has, where one is called much like it. */
function noFolder(asked: string, known: Known): Wrong | undefined {
  const near = isNumber(asked) ? [] : foldersLike(asked, known)
  if (near.length === 0) return undefined
  const wrong = `${quoted(asked)} is the name of no folder and of no sound.`
  return { wrong: saidWhole({ wrong, near }) }
}
