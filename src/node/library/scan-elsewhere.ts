// A folder that lies above or below another one of the library: all of a disk is
// named after one pack on it, or the other way round. Both have the same files,
// under other paths. What was heard of one of those is as true here for as long
// as it has not changed, so it is not opened again.

import { join } from 'node:path'

import { type LibraryIndex } from '../../library/entry'
import { type HeardFile } from '../../library/hear-file'
import { HEARING_VERSION } from '../../library/hear/index'
import { type NamedFolder } from './find-sound'
import { under } from './inside'
import { type FileStamp, type Taken } from './read-file'

/** A file as it was at one time, by its whole path. */
const stampOf = (whole: string, { size, changedMs }: Omit<FileStamp, 'path'>): string =>
  `${whole}\n${size}\n${changedMs}`

/**
 * Answers for the files of a folder what was heard of them where another folder
 * has them too, by the ear of today. Undefined for one that no other has, or
 * that was written again since.
 */
export function heardElsewhere(
  { sounds }: LibraryIndex,
  root: string,
  others: readonly NamedFolder[],
): (file: FileStamp) => Taken<HeardFile> | undefined {
  const roots = new Map(
    others
      .filter((other) =>
        [under(root, other.root), under(other.root, root)].some((at) => at !== undefined),
      )
      .map((other) => [other.id, other.root]),
  )
  const known = new Map<string, HeardFile>()
  for (const { id, header, heard, places } of roots.size > 0 ? sounds : []) {
    if (heard.version < HEARING_VERSION) continue
    for (const place of places) {
      const its = roots.get(place.folder)
      if (its === undefined || place.stretch) continue
      known.set(stampOf(join(its, place.path), place), { id, header, heard })
    }
  }
  return (file) => {
    const made = known.get(stampOf(join(root, file.path), file))
    return made && { file, made, byOther: false }
  }
}
