// What a part of a piece plays by the name of an instrument that was made here:
// its newest version, or the one that the name ends with. A drum of a kit is no
// sound by itself, so whoever asks for one is told how a part plays it.

import { isId } from '../../library/entry'
import { versionIn, versionName } from '../../library/instruments/own-file'
import { type LibraryEntry } from '../../library/types'
import { type Workers } from '../jobs'
import { listed } from '../names'
import { type FoundSound, shelfSound } from '../piece'
import { drumCalled } from '../piece/drums'
import { quoted } from '../say'
import { type ToolLibrary } from './library'

/** The newest version, where a name ends with the number of one that there is none of. */
export function newestOf(
  asked: string,
  library: ToolLibrary,
  isOut: (entry: LibraryEntry) => boolean,
): readonly string[] {
  const { name, version } = versionIn(asked)
  const newest = version === undefined ? undefined : library.instruments?.named(name)
  const isNear = newest && 'entry' in newest && !isOut(newest.entry)
  return isNear ? [versionName(newest.name, newest.version)] : []
}

/** Which of several versions a name was read as. */
export function readAs(
  asked: string,
  { id }: Pick<LibraryEntry, 'id'>,
  library: ToolLibrary,
): string | undefined {
  const own = isId(asked) ? undefined : library.instruments?.byId(id)
  const isTold = own && own.version > 1 && versionIn(asked).version === undefined
  return isTold ? `${quoted(asked)} is ${versionName(own.name, own.version)}` : undefined
}

/** A kit that was made here with the name of a drum behind it, as in `attic machine/kick`. */
const KIT_AND_DRUM = /^(.+?)\s*\/\s*([^/]+)$/

/** What is said where one drum of a kit that was made here is asked for. The kit is what a part plays, and its steps say which drum. */
export async function drumOfOwn(
  asked: string,
  library: ToolLibrary,
  workers: Workers,
): Promise<FoundSound | undefined> {
  const [, kit, word] = KIT_AND_DRUM.exec(asked.trim()) ?? []
  const own = kit === undefined ? undefined : library.instruments?.named(kit)
  if (!own || !('entry' in own)) return undefined
  const found = await shelfSound(library, own.entry.id, workers)
  if (!found || !('sound' in found) || !found.sound.drums) return undefined
  const has = Object.keys(found.sound.drums)
  const drum = drumCalled(word, has)
  const row = `is a row of its steps: "sound": ${quoted(kit)} with {"steps": {${quoted(drum ?? has[0])}: "x..x"}}`
  const said =
    drum === undefined
      ? `has no ${quoted(word)}. It has ${listed(has)}, and one of them ${row}`
      : `one drum of it ${row}`
  return { wrong: `${quoted(kit)} is a kit, and ${said}` }
}
