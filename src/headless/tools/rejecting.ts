// What a name in `reject` takes away: the sound that is called so and nothing
// more, a folder that is named itself, or all that "whole" says goes with it.

import { listed } from '../names'
import { quoted } from '../say'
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
import { type SaidOfSounds, type WhatIsOut } from './rejections'
import { handleOf } from './say-rejected'
import { type Meant } from './sound-names'

/** What a name in `reject` comes to. */
export interface Rejecting {
  /** The name, as it was sent. */
  readonly asked: string
  readonly units: readonly WhatIsOut[]
  /** The sound that was named. Absent where that was a folder. */
  readonly its?: Meant
  /** What was said of it alone. */
  readonly why?: string
}

/** Reads a name in `reject`. One that two things have is of both. */
export async function rejecting(
  asked: string,
  whole: SaidOfSounds['whole'],
  known: Known,
): Promise<readonly Rejecting[] | Wrong> {
  const things = await meantBy(asked, known)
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
    (isWrong(things) && whole === 'folder' ? noFolder(asked, known) : undefined) ??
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
    units: whole === undefined ? [thing.alone] : wholeOf(thing, whole, known),
  }))
  const right = all.flatMap(({ thing: { its, why }, units }) =>
    isRight(units) ? [{ asked, units, its, why }] : [],
  )
  const [wrong] = all.map(({ units }) => units).filter(isWrong)
  return right.length > 0 ? right : wrong
}

/** Whether a name is that of a sound first. A folder can have the name of what lies in no folder. */
const isSound = (asked: string, things: readonly Thing[] | Wrong): boolean =>
  isRight(things) && (isNumber(asked) || things.some(({ its }) => its.entry))

/** What there is to say of a name that no folder has, where one is called much like it. */
function noFolder(asked: string, known: Known): Wrong | undefined {
  const near = isNumber(asked) ? [] : foldersLike(asked, known)
  if (near.length === 0) return undefined
  const wrong = `${quoted(asked)} is the name of no folder and of no sound.`
  return { wrong: saidWhole({ wrong, near }) }
}
