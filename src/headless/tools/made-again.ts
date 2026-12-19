// What was made is kept with the recipe that it was made from. Where a person
// threw its sound away and left the recipe, that is made again as soon as
// something plays it: one recipe gives the same samples every time. Nothing is
// written, since whoever wants the file back asks make_sound for it.
//
// This and the finder need each other: a recipe can play what was made too, and
// the finder is who looks that up.

import { type PlanarAudio } from '../../core/render/encode'
import { type FinderHost } from './finder'
import { readSound, variationsOf } from './make-sound'
import { type KeptWork } from './works'

/**
 * The sound of something whose file is gone, or one variation of it, counted
 * from 1. Undefined for a piece, which takes a while and is asked for by
 * itself, and where what the recipe plays is gone as well.
 */
export async function madeAgain(
  { kind, document }: KeptWork,
  variation: number | undefined,
  host: FinderHost,
): Promise<readonly PlanarAudio[] | undefined> {
  if (kind !== 'sound') return undefined
  const { thing } = await readSound(document, host)
  if (!thing) return undefined
  const render = await variationsOf(thing, host)
  const { variations = 1 } = thing.recipe
  const wanted = variation === undefined ? [...Array(variations).keys()] : [variation - 1]
  return Promise.all(wanted.map((each) => render(each)))
}
