// The instruments that are made here, by what they are called: which version
// is meant, what its file says of it, and all that is told of one that is
// there. Its file is asked each time, since a person can have changed it.

import { isId, noteName } from '../../library/entry'
import { isKit, type OwnInstrument, type OwnKey } from '../../library/instruments/own'
import { comparedName, readOwnFile, versionName } from '../../library/instruments/own-file'
import { type HeardSound, type LibraryEntry, type LibraryInstrument } from '../../library/types'
import { listed, nearestNames } from '../names'
import { bankSound } from '../piece/sounds'
import { quoted } from '../say'
import { recipeNamed } from '../sound'
import { type OwnInstruments, type ToolLibrary } from './library'
import { AS_SAID } from './likeness'
import { entriesNamed, entryNamed, placesOf } from './named'
import { awaySaid } from './say-entry'
import { instrumentLines, ownRangeSaid, sizeSaid } from './say-instrument'
import { type Lasting, lastingSaid } from './say-lasting'
import { type Works } from './works'

/** A version of one, with all that its file says. */
export interface OwnNamed {
  /** What a piece calls the newest one by, and this one: `attic machine@2`. */
  readonly name: string
  readonly called: string
  readonly version: number
  /** The newest version there is, where it is not this one. */
  readonly newest?: string
  /** What the library has it by, where somebody gave it another name since. */
  readonly given?: string
  readonly entry: LibraryInstrument
  readonly instrument: OwnInstrument
}

/** What was made besides, which a part takes by its name before it takes an instrument. */
export type MadeWorks = Pick<Works, 'open'>

/** What tells of an entry: what was made besides, and which others may be told of where that one is away. */
export interface Telling {
  readonly works?: MadeWorks
  readonly isLeft?: (id: string) => boolean
}

/** So many of those that were made are named where one is asked for that was not. */
const NAMED = 12
/** What a change does that is shown as an example, in dB. */
const SOFTER_DB = 2

/** The version that a name or an id leads to, or in a sentence why there is none. `isLeft` says which others may be told of then. */
export async function ownCalled(
  asked: string,
  library: ToolLibrary,
  own: OwnInstruments,
  isLeft: Telling['isLeft'] = () => true,
): Promise<OwnNamed | string> {
  const text = asked.trim()
  const found = isId(text)
    ? own.byId(text)
    : (own.named(text) ?? (await renamed(text, library, own)))
  if (!found) return notMadeHere(text, library, own, isLeft)
  if (!('entry' in found)) return sentenceOf(found.wrong)
  const { name, version, entry } = found
  const called = versionName(name, version)
  const instrument = readOwnFile(await own.text(found))
  if (!instrument) {
    return `The file of ${called} does not say "hint_as_written=1" any more, so it is read as any other instrument file, and it cannot be changed here.`
  }
  const newest = own.named(name)
  const isNewest = !newest || !('version' in newest) || newest.version === version
  const isCalledSo = [name, called].map(comparedName).includes(comparedName(entry.name))
  return {
    ...{ name, called, version, entry, instrument },
    ...(!isNewest && { newest: versionName(name, newest.version) }),
    ...(!isCalledSo && { given: entry.name }),
  }
}

/** One that has a name now which somebody gave it in the library, where its file is called what it was. */
async function renamed(
  name: string,
  library: ToolLibrary,
  own: OwnInstruments,
): Promise<ReturnType<OwnInstruments['byId']>> {
  const called = await entriesNamed(library, name, AS_SAID, 'instrument')
  return called.flatMap(({ id }) => own.byId(id) ?? []).at(0)
}

/** Why a name leads to no version that can be played, as a sentence. */
export function sentenceOf(wrong: string): string {
  const said = wrong.replace(/^./, (first) => first.toUpperCase())
  return said.endsWith('.') ? said : `${said}.`
}

/** The version that an entry is of, where it is one that was made here and not a copy of its file somewhere else. */
export async function ownOf(
  library: ToolLibrary,
  { id }: LibraryEntry,
): Promise<OwnNamed | undefined> {
  const { instruments: own } = library
  if (!own?.byId(id)) return undefined
  const found = await ownCalled(id, library, own)
  return typeof found === 'object' ? found : undefined
}

/** Why nothing that was made here is called so, with what to send in its place. */
async function notMadeHere(
  asked: string,
  library: ToolLibrary,
  own: OwnInstruments,
  isLeft: NonNullable<Telling['isLeft']>,
): Promise<string> {
  const other = await entryNamed(library, asked)
  if (other && 'entry' in other) {
    const { name, type } = other.entry
    return type === 'sound'
      ? `${quoted(asked)} is a recording, and "from" is an instrument that was made here. One is made of it with ${JSON.stringify({ name: `${name} keys`, of: asked })}, or with "drums" or "notes".`
      : `${quoted(asked)} was not made here, so it is not changed here. describe_sounds tells what it is made of, and "drums" or "notes" make another one of its recordings.`
  }
  const { hits } = await library.search({ text: '', type: 'instrument', limit: Infinity })
  const made = hits.flatMap(({ entry }) => (own.byId(entry.id) ? [entry] : []))
  if (made.length === 0) return `No instrument was made here yet, so there is no ${quoted(asked)}.`
  const none = `No instrument that was made here is called ${quoted(asked)}.`
  const names = made.filter(({ id }) => isLeft(id)).map(({ name }) => name)
  const near = nearestNames(asked, names)
  if (near.length > 0) return `${none} Nearest: ${near.join(', ')}.`
  return names.length === 0 ? none : `${none} There is ${listed(names.slice(0, NAMED), 'or')}.`
}

/** What a part of a piece would play by a name before it came to an instrument that was made here. */
export async function takenBy(name: string, works?: MadeWorks): Promise<string | undefined> {
  if (bankSound(name)) return 'a sound that comes with Live Mix'
  if (recipeNamed(name)) return 'a sound effect that comes with Live Mix'
  const found = await works?.open(name)
  const isSound = found && 'work' in found && found.work.kind === 'sound'
  return isSound ? 'a sound that was made here' : undefined
}

/** What a part plays one by: its name, or its id where something that was made since has that name as well. */
export async function playedAs(
  name: string,
  { id }: Pick<LibraryEntry, 'id'>,
  works?: MadeWorks,
): Promise<string> {
  return (await takenBy(name, works)) === undefined ? name : id
}

/** Where its file lies, for a person to open. */
export function fileOf(
  library: ToolLibrary,
  own: OwnInstruments,
  entry: LibraryInstrument,
): string {
  const [place] = placesOf(library, entry)
  return place ? `${own.folder}/${place.path}` : own.folder
}

/** What it plays and how a part plays it, what is to be said of its makers, and where its file is. `name` is what a piece plays it by. */
export function standingLines(
  library: ToolLibrary,
  own: OwnInstruments,
  its: Lasting,
  name: string,
): string[] {
  const { entry, instrument } = its
  const credit = library.credit(entry.id)
  const heardIn = (id: string): HeardSound | undefined => {
    const sound = library.get(id)
    return sound?.type === 'sound' ? sound.heard : undefined
  }
  return [
    ...instrumentLines(instrument, name),
    ...(isKit(instrument)
      ? []
      : [...lastingSaid(its, heardIn), ...ownRangeSaid(entry.zones, heardIn)]),
    ...(credit === undefined ? [] : [`to be said wherever it is heard: ${credit}`]),
    `its file: ${JSON.stringify(fileOf(library, own, entry))}`,
  ]
}

/** All there is to say of one that is there, a line for each: what it is, what it plays, where its file is and how it is changed. */
export async function ownTold(
  library: ToolLibrary,
  own: OwnInstruments,
  its: OwnNamed,
  { works, isLeft }: Telling = {},
): Promise<string[]> {
  const { name, called, newest, given, entry, instrument } = its
  const which = newest === undefined ? 'the newest version' : `and the newest is ${newest}`
  const played = newest === undefined ? name : called
  return [
    `${quoted(played)} is ${sizeSaid(instrument)}, made here (${called}, ${entry.id}), ${which}.`,
    ...(given === undefined ? [] : [`called ${quoted(given)} in the library, as somebody said`]),
    ...standingLines(library, own, its, await playedAs(played, entry, works)),
    `a change to it: make_instrument with ${changeOf(played, instrument)}`,
    ...(await awaySaid(library, entry.id, isLeft)),
  ]
}

/** How a change to it is sent, with something of its own in it. What a "level" is counted from is seen by that. */
export function changeOf(called: string, { keys }: OwnInstrument): string {
  const isEven = ({ takes }: OwnKey): boolean =>
    takes.every(({ level }) => level === takes[0].level)
  const [first = keys[0], { key, drum, takes } = first] = keys.filter(isEven)
  const softer = { level: Number(((takes[0].level ?? 0) - SOFTER_DB).toFixed(2)) }
  const [change, it] =
    drum === undefined
      ? [{ notes: { [noteName(key)]: softer } }, noteName(key)]
      : [{ drums: { [drum]: softer } }, `the ${drum}`]
  return `${JSON.stringify({ from: called, change })}, which makes ${it} ${SOFTER_DB} dB softer`
}
