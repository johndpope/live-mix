// Which folder of a library somebody means by its name. Names are compared by their letters and
// digits, so "old wood" is the folder "Old_Wood!". But a sign can be all that tells two folders
// apart: a pack that is sorted by its notes has a "C" and a "C#", and a "C-1" beside a "C1". So
// where one is written as it was asked for, signs and all, no other is meant that is only like it.

/** Where something lies. */
export interface Within {
  /** A folder that was named, by its id, or several of those. */
  readonly folder?: string | readonly string[]
  /** Words that are in the path from there on, such as the name of a pack. */
  readonly path?: string
  /** Only in a folder that is called this and nothing more. */
  readonly whole?: boolean
}

type Writing = (name: string) => string

/** A name as names are compared: its letters, small and without accents, and its digits. */
export const plain: Writing = (name) =>
  name
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')

/** The same with its signs, but for what stands between its words. The minus before a number is a sign. */
const signed: Writing = (name) =>
  name
    .normalize('NFD')
    .toLowerCase()
    .replace(/[\p{M}\s_]+|-(?!\d)/gu, '')

const namesOf = (path: string): string[] => path.split(/[\\/]/).filter((name) => name !== '')

/** The names of a path in a writing, with a slash before each. One of nothing else is left out. */
const written = (names: readonly string[], as: Writing): string =>
  names
    .map(as)
    .filter((name) => name !== '')
    .map((name) => `/${name}`)
    .join('')

/** The path of the folder that something is in, or nothing where that is the one that was named. */
export const upFrom = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')))

/** Whether a folder that was named is among those where something is to lie. */
export const isAmong = ({ folder }: Within, id: string): boolean =>
  folder === undefined || (typeof folder === 'string' ? folder === id : folder.includes(id))

/**
 * Tells whether a folder is meant, or lies in one that is, by its path from the one that was
 * named. It has to know `paths`, which are those of all that something can lie in.
 */
export function meantAmong(
  { path = '', whole = false }: Within,
  paths: Iterable<string>,
): (path: string) => boolean {
  const names = namesOf(path)
  if (names.length === 0) return () => true
  const readAs = (as: Writing) => {
    const its = written(names, as)
    // The first of them can be a part of a name: "Vol. 2" is in "Dusty Breaks Vol. 2". A sign
    // alone is a part of many, and is only looked for as the whole of one.
    const asked = whole || written(names, plain) === '' ? `${its}/` : its.slice(1)
    // Thousands of sounds lie in a few hundred folders.
    const known = new Map<string, boolean>()
    return (each: string): boolean => {
      let is = known.get(each)
      if (is === undefined) {
        is = its !== '' && `${written(namesOf(each), as)}/`.includes(asked)
        known.set(each, is)
      }
      return is
    }
  }
  const isWritten = readAs(signed)
  for (const each of paths) if (isWritten(each)) return isWritten
  return readAs(plain)
}
