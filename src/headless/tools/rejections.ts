// What a person does not want to be offered again. A rejection is kept with its
// reason and what it was heard in, until it is lifted. All of a call is read
// here before any of it is kept.

import { type JsonObject } from '../../core/json'
import { type LibraryEntry } from '../../library/types'
import { listed, nearestNames, plainName } from '../names'
import { quoted } from '../say'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { saidWhole } from './memory-works'
import { compared, namesIn } from './named'
import {
  foldersCalled,
  isNumber,
  isRight,
  isWrong,
  type Known,
  meantBy,
  type NamedUnit,
  type Thing,
  wholeOf,
  type Wrong,
} from './named-units'
import { isOfLibrary, keptRejections, ofWhat, pathOf, rejectedBy } from './rejected'
import { handleOf, liftedSaid, notRejectedSaid, rejectedSaid, unitSaid } from './say-rejected'
import { type Meant, withoutItsName } from './sound-names'
import { type KeptWork } from './works'

/** What a rejection can be of: a sound alone, a preset of an instrument, or all that goes together. */
export type RejectedUnit = 'sound' | 'preset' | 'instrument' | 'folder' | 'series'

export interface Rejection {
  readonly what: RejectedUnit
  /** The id of the sound or the instrument. For a folder and a series it is the path of the folder, from the one in `within` on. */
  readonly id: string
  /** The folder that was named to the library, for a folder and a series: its whole path. */
  readonly within?: string
  /** The preset, for one of an instrument: its name, or its id where it has one. Absent for an instrument as it comes that is none of its presets. */
  readonly preset?: string
  /** The name without its numbers, for a series. */
  readonly series?: string
  /** What it is called, for a person. */
  readonly name: string
  /** What was said against it. */
  readonly why: string
  /** What it was heard in: `trial-of-pads@2`. */
  readonly of?: string
  /** When it was said, as an ISO date. Empty where nobody kept that. */
  readonly when: string
}

/** What a person said of sounds, as `keep_verdict` is sent it. */
export interface SaidOfSounds {
  /** What is not to be offered again: numbers of the trial in `of`, ids or names. */
  readonly reject?: readonly string[]
  /** What goes with each of them, where more is meant than the sound alone. */
  readonly whole?: 'series' | 'folder' | 'instrument'
  /** What may be offered again, named in the same way. */
  readonly allow?: readonly string[]
  /** What the person was speaking of, where that was made here. */
  readonly of?: KeptWork
  /** Their words. */
  readonly said?: string
  /** When, as an ISO date. */
  readonly when: string
}

/**
 * What that comes to: all that is wrong with it, or what there is to say of it,
 * once `keep` has kept it. Whoever asks can so read everything first, and keep
 * nothing where a part of it is wrong.
 */
export type ReadRejections =
  | { readonly wrong: readonly string[] }
  | { readonly said: readonly string[]; readonly keep: () => Promise<void> }

// --- What is rejected --------------------------------------------------------------------------------

/** What a name in `reject` comes to. */
interface Rejecting {
  readonly units: readonly NamedUnit[]
  /** The sound that was named. Absent where that was a folder. */
  readonly its?: Meant
}

async function rejecting(
  asked: string,
  whole: SaidOfSounds['whole'],
  known: Known,
): Promise<Rejecting | Wrong> {
  const thing = await meantBy(asked, known)
  // A folder can be named itself, where that is not the name of a sound that lies in one.
  const isOfFolder = isWrong(thing) || (!thing.its.entry && !isNumber(asked))
  const folders = whole === 'folder' && isOfFolder ? foldersCalled(asked, known) : []
  if (folders.length === 1) return { units: folders }
  if (folders.length > 1) {
    const paths = folders.map(({ within = '', id }) => JSON.stringify(pathOf(within, id)))
    return {
      wrong: `${quoted(asked)} is the name of ${folders.length} folders. Send the whole path of the one that is meant: ${listed(paths, 'or')}.`,
    }
  }
  if (isWrong(thing)) return thing
  const units = whole === undefined ? [thing.alone] : wholeOf(thing, whole, known)
  return isWrong(units) ? units : { units, its: thing.its }
}

// --- What is offered again ------------------------------------------------------------------------------

/** What a name in `allow` comes to. */
interface Lifting {
  /** The rejections that go. None where it was not rejected. */
  readonly lifted: readonly Rejection[]
  /** The sound that was named. Absent where the name was that of a rejection. */
  readonly thing?: Thing
}

/** Whether a rejection is called this. A folder is meant by its whole path, and by the end of that. */
function isCalled(rejection: Rejection, asked: string): boolean {
  const { what, name } = rejection
  if (what === 'folder') {
    const end = compared(namesIn(asked))
    return end !== '' && compared(namesIn(handleOf(rejection))).endsWith(end)
  }
  const plain = plainName(asked)
  return what === 'series' || plain === '' ? name === asked : plainName(name) === plain
}

async function lifting(
  asked: string,
  rejections: readonly Rejection[],
  known: Known,
): Promise<Lifting | Wrong> {
  const name = withoutItsName(asked)
  // Whatever tells of a rejection says how it is lifted, and that is taken as it stands.
  const exact = rejections.filter((each) => handleOf(each) === name)
  if (exact.length > 0) return { lifted: exact }
  const thing = await meantBy(asked, known)
  const isHeard = isNumber(name) && isRight(thing)
  const called = isHeard ? [] : rejections.filter((each) => isCalled(each, name))
  const handles = [...new Set(called.map(handleOf))]
  if (handles.length > 1) {
    return {
      wrong: `${quoted(name)} is the name of ${handles.length} things that were rejected. Send the one that is meant: ${listed(handles, 'or')}.`,
    }
  }
  if (called.length > 0) return { lifted: called }
  if (isWrong(thing)) {
    return isNumber(name) || name === '' ? thing : neverRejected(name, rejections)
  }
  const { its, alone } = thing
  const own = rejections.filter((each) => ofWhat(each) === ofWhat(alone))
  if (own.length > 0) return { lifted: own }
  // One of the things that something wider keeps out stands for all of that.
  const wide = rejectedBy(rejections, known.host.library).by(its.entry ?? its)
  return { lifted: wide ? [wide] : [], thing }
}

function neverRejected(asked: string, rejections: readonly Rejection[]): Wrong {
  if (rejections.length === 0) {
    return { wrong: `Nothing is rejected, and ${quoted(asked)} is the name of no sound.` }
  }
  const handles = new Map(rejections.map((each) => [each.name, handleOf(each)]))
  const near = nearestNames(asked, handles.keys(), 3, true).map((name) => handles.get(name) ?? '')
  return {
    wrong: saidWhole({ wrong: `${quoted(asked)} is the name of nothing that was rejected.`, near }),
  }
}

// --- The whole of a call -----------------------------------------------------------------------------

/** All that a library has. One that cannot be opened is in the way of nothing that is not looked for there. */
async function allOf(library: ToolLibrary | undefined): Promise<readonly LibraryEntry[]> {
  try {
    await library?.refresh()
    const found = await library?.search({ limit: Infinity })
    return found?.hits.map(({ entry }) => entry) ?? []
  } catch {
    return []
  }
}

/** What is rejected by a call, with the reason that was given for it now or before. */
function newly(
  units: readonly NamedUnit[],
  { said = '', of, when }: SaidOfSounds,
  before: readonly Rejection[],
): readonly Rejection[] {
  const now = said.trim() === '' ? '' : said
  return units.map((unit) => {
    const earlier = before.find((each) => ofWhat(each) === ofWhat(unit))
    // Said again with no word for it, it stays rejected for what was said then.
    if (earlier && now === '' && earlier.when !== '') return earlier
    return { ...unit, why: now || (earlier?.why ?? ''), ...(of && { of: of.name }), when }
  })
}

/** Reads what a person said of sounds against what there is. It keeps nothing by itself. */
export async function readRejections(said: SaidOfSounds, host: ToolHost): Promise<ReadRejections> {
  const { reject = [], whole, allow = [], of } = said
  if (whole !== undefined && reject.length === 0) {
    return { wrong: ['"whole" says how much goes with what is in "reject", and that is empty.'] }
  }
  if (reject.length + allow.length === 0) return { said: [], keep: () => Promise.resolve() }

  const { records, library } = host
  const known: Known = { host, of, entries: await allOf(library) }
  const kept = await keptRejections(host)
  const before = kept.map(({ rejection }) => rejection)
  const named = await Promise.all(reject.map((asked) => rejecting(asked, whole, known)))
  const lifts = await Promise.all(allow.map((asked) => lifting(asked, before, known)))

  const rejects = named
    .filter(isRight)
    .map(({ units, its }) => ({ its, rejections: newly(units, said, before) }))
  const rejected = new Map(
    rejects.flatMap(({ rejections }) => rejections).map((each) => [ofWhat(each), each]),
  )
  const inBoth = lifts
    .filter(isRight)
    .flatMap(({ lifted, thing }) => [...lifted, ...(thing ? [thing.alone] : [])])
    .filter((each) => rejected.has(ofWhat(each)))
    .map((each) => `${unitSaid(each)} is in "reject" and in "allow". Leave it out of one.`)
  const wrong = [...named, ...lifts].filter(isWrong).map((each) => each.wrong)
  if (wrong.length + inBoth.length > 0) return { wrong: [...new Set([...wrong, ...inBoth])] }
  if (!records) {
    const none = 'Nothing is kept here, so a search goes on offering all there is.'
    return { said: [none], keep: () => Promise.resolve() }
  }

  const gone = new Set(lifts.filter(isRight).flatMap(({ lifted }) => lifted.map(ofWhat)))
  const isStill = (each: Rejection): boolean =>
    !gone.has(ofWhat(each)) && !rejected.has(ofWhat(each))
  const all = [...before.filter(isStill), ...rejected.values()]
  const outcome = { all, rejected: rejectedBy(all, library), library, entries: known.entries }
  const lines = [
    ...rejects.flatMap(({ its, rejections }) =>
      rejections.map((each) => rejectedSaid(each, its, outcome)),
    ),
    ...lifts
      .filter(isRight)
      .flatMap(({ lifted, thing }) =>
        lifted.length === 0 && thing
          ? [notRejectedSaid(thing, outcome)]
          : lifted.map((each) => liftedSaid(each, thing?.its, outcome)),
      ),
  ]
  return {
    said: [...new Set(lines)],
    keep: async () => {
      // The library tells it of its own sounds, wherever one of them is spoken of.
      const lifted = before.filter((each) => gone.has(ofWhat(each)))
      for (const { id } of lifted.filter(isOfLibrary)) {
        await library?.correct(id, { by: 'person', rejected: null })
      }
      for (const { id, why } of [...rejected.values()].filter(isOfLibrary)) {
        await library?.correct(id, { by: 'person', rejected: why })
      }
      for (const { name, rejection } of kept) {
        if (name === undefined || isStill(rejection) || rejected.has(name)) continue
        await records.drop('rejections', name)
      }
      for (const [name, rejection] of rejected) {
        await records.keep('rejections', name, rejection as unknown as JsonObject)
      }
    },
  }
}
