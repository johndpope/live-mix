// The instruments that are made of recordings, for a library that is in memory:
// each version is the text of its file, and is read from that as one on the disk
// is.

import { comparedName, versionIn, versionName } from '../../library/instruments/own-file'
import { type LibraryInstrument } from '../../library/types'
import { type OwnInstruments, type OwnVersion } from '../tools/library'

type Version = Extract<OwnVersion, { readonly entry: unknown }> & { readonly text: string }

/** Where such files would lie. */
const FOLDER = '~/.live-mix/instruments'

/** Keeps what is made. `read` takes what the text of a version says into the library. */
export function ownInMemory(
  read: (text: string, called: string) => Promise<LibraryInstrument>,
): OwnInstruments {
  const versions: Version[] = []
  const those = (name: string): Version[] =>
    versions.filter((each) => comparedName(each.name) === comparedName(name))
  return {
    folder: FOLDER,
    named: (asked) => {
      const { name, version } = versionIn(asked)
      const its = those(name)
      const found =
        version === undefined ? its.at(-1) : its.find((each) => each.version === version)
      return found ?? (its.length > 0 ? { wrong: `there is no version ${version}` } : undefined)
    },
    byId: (id) => versions.find(({ entry }) => entry.id === id),
    text: ({ name, version }) => {
      const found = those(name).find((each) => each.version === version)
      return found
        ? Promise.resolve(found.text)
        : Promise.reject(new Error(`there is no file of ${versionName(name, version)}`))
    },
    keep: async (name, text) => {
      const before = those(name).length
      const [version, called] = [before + 1, versionName(name, before + 1)]
      const written = text(called)
      versions.push({ name, version, text: written, entry: await read(written, called) })
      return { name, version, isNew: true, ...(before > 0 && { before }) }
    },
  }
}
