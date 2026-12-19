// Which series a sound of a library is of: all in one folder whose files have
// the same name but for the numbers in it. What a label calls one of them now is
// not asked. Anybody can give a sound any name, and what a person said of a
// series would go with it. What has no file of its own that says which it is
// goes by what it is called: an instrument, and a sound that is a part of a file.

import { nameOfFile } from '../../library/names'
import { type LibraryEntry, type SoundPlace } from '../../library/types'
import { type ToolLibrary } from './library'
import { composed } from './likeness'
import { liesIn } from './named'
import { type WhatIsOut } from './rejections'
import { folderAt, pathOf, type Roots } from './roots'

/** A name without its numbers, which all of a series have in common. */
export const seriesOf = (name: string): string => name.replace(/\d+/g, '#')

/** The name that says which series something is of, at one of its places. */
export const namedAt = ({ type, name }: LibraryEntry, { path, stretch }: SoundPlace): string =>
  type === 'sound' && !stretch ? nameOfFile(path) : name

/** Tells of a series whether a file in its folder has the name of it. */
export async function filesIn(
  library: ToolLibrary,
  roots: Roots,
): Promise<(series: WhatIsOut) => boolean> {
  // What cannot be opened is said where it is looked through.
  const hits = await library.search({ type: 'sound', limit: Infinity }).then(
    (found) => found.hits,
    () => [],
  )
  const there = new Set<string>()
  for (const { entry } of hits) {
    for (const place of liesIn(entry.places)) {
      there.add(composed(`${folderAt(roots, place)}/${seriesOf(namedAt(entry, place))}`))
    }
  }
  return ({ id, within = '', series = '' }) =>
    there.has(composed(`${pathOf(within, id)}/${series}`))
}
