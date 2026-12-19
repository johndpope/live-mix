// Profiles where the tools use them: how they are kept and found, and which
// one a piece goes by. That is what it is read beside, and each version after it
// as well, until another one is named or an even mix.

import { isJsonObject, type JsonObject } from '../../core/json'
import { nearestNames, plainName } from '../names'
import { BALANCE_BANDS, type Report } from '../report'
import { besideProfile } from '../report/profile'
import { type Profile } from '../report/profile-figures'
import { listedShort } from '../report/say'
import { messageOf, quoted } from '../say'
import { type ToolHost } from './host'
import { type Making } from './making'
import { recordName, recordOf, type Records, type Unread } from './records'
import { noneRead, unreadSaid } from './unread'
import { type KeptWork } from './works'

type Host = Pick<ToolHost, 'records'>

// --- A profile by its name -----------------------------------------------------------------------

/** What is said for an even mix where the name of a profile could stand. No profile is called so. */
export const EVEN_MIX = 'none'
/** How many names are told where one leads nowhere. */
const MOST_NAMES = 8

/** What a profile is called, in the one way it is written here. An even mix can be asked for in capitals. */
export function profileName(text: string): string {
  const name = recordName(text).trim().replace(/\s+/g, ' ')
  return plainName(name) === EVEN_MIX ? EVEN_MIX : name
}

export const recordings = (count: number): string =>
  count === 1 ? 'one recording' : `${count} recordings`

/** The form of what is kept. One with another number is not understood here. */
const FORMAT = 1

export const profileRecord = ({ title, tracks }: Profile): JsonObject =>
  ({ format: FORMAT, title, tracks }) as unknown as JsonObject

const isFigure = (value: unknown): boolean => value === null || typeof value === 'number'

const isTrack = (track: unknown): boolean =>
  isJsonObject(track) &&
  [track.loudness, track.range, track.width, track.overLoudness].every(isFigure) &&
  Array.isArray(track.balance) &&
  track.balance.length === BALANCE_BANDS.length &&
  track.balance.every(isFigure)

/** The profile that a record holds. Undefined for one that a later version wrote, or that was changed so that it holds none. */
export const readProfile = (record: JsonObject): Profile | undefined =>
  record.format === FORMAT &&
  typeof record.title === 'string' &&
  Array.isArray(record.tracks) &&
  record.tracks.length > 0 &&
  record.tracks.every(isTrack)
    ? (record as unknown as Profile)
    : undefined

/** What is said of one that is there and is not understood here. */
export const notUnderstood = (name: string): string =>
  `The profile ${quoted(name)} cannot be read here: a later live-mix wrote it, or it was changed by hand. Update this one, or forget the profile and make it again.`

/**
 * The one of `names` that a name stands for: the very same, or else the one that
 * differs from it in its capitals, its accents and its signs alone.
 */
const oneOf = (names: readonly string[], name: string): string | undefined =>
  names.find((each) => each === name) ??
  names.find((each) => plainName(each) !== '' && plainName(each) === plainName(name))

/** What those are called that are there. `unread` is told of each of which nobody can say that. */
const namesIn = async (
  records: Records,
  unread?: (its: Unread) => void,
): Promise<readonly string[]> => (await records.all('profiles', unread)).map(({ name }) => name)

/** What one is called that is there or is being measured, for a name that stands for it. The name itself where there is none, and where nobody can say which there are. */
export async function meantIn(name: string, records: Records, making?: Making): Promise<string> {
  const there = await namesIn(records).catch(() => [])
  return oneOf([...there, ...(making ? measuredIn(making) : [])], name) ?? name
}

/** The profile that a name stands for. Undefined where there is none, and it rejects for one that cannot be read. */
export async function profileCalled(asked: string, records: Records): Promise<Profile | undefined> {
  const name = await meantIn(asked, records)
  const record = await records.get('profiles', name)
  if (record === undefined) return undefined
  const profile = readProfile(record)
  if (profile) return profile
  throw new Error(notUnderstood(name))
}

/** What is said of a name that no profile has, with those that there are, the likeliest first. */
export async function noneCalled(name: string, records: Records, making: Making): Promise<string> {
  const missed: Unread[] = []
  const names = await namesIn(records, (each) => missed.push(each))
  const likely = [...new Set([...nearestNames(name, names), ...names])].map(quoted)
  const unread = unreadSaid('profiles', missed)
  return [
    `There is no profile ${quoted(name)}.`,
    ...(likely.length === 0 ? [] : [`There is ${listedShort(likely, MOST_NAMES)}.`]),
    ...(likely.length + unread.length === 0 ? ['None is kept.'] : unread),
    ...notYetThere(making, names),
  ].join(' ')
}

/**
 * Why nothing can be read beside what a call names. Undefined where it can, and
 * where nothing is named. One that cannot be read is told of as that: all else
 * that was sent with its name is as good as with one that is not there.
 */
export async function notBeside(
  asked: string | undefined,
  { records, making }: Pick<ToolHost, 'records' | 'making'>,
): Promise<string | undefined> {
  const name = profileName(asked ?? EVEN_MIX)
  if (name === EVEN_MIX) return undefined
  if (!records) return 'nothing is kept here, so there is none. Leave it out.'
  try {
    if (await profileCalled(name, records)) return undefined
    const title = oneOf(measuredIn(making), name)
    if (title !== undefined && isBeingMeasured(title, making)) {
      return `${notYet(title)}, and then it can be named here.`
    }
    return `${await noneCalled(name, records, making)} make_profile makes one of recordings that a person names, and "${EVEN_MIX}" stands for an even mix.`
  } catch (error) {
    return messageOf(error)
  }
}

/** What is said of a name that leads to no sound and is the name of a profile. Undefined for any other. */
export async function profileInstead(
  asked: string,
  { records }: Host,
): Promise<{ readonly title: string; readonly said: string } | undefined> {
  const profile =
    records && (await profileCalled(profileName(asked), records).catch(() => undefined))
  if (!profile) return undefined
  const { title, tracks } = profile
  const said = `${quoted(title)} is a profile of ${recordings(tracks.length)}, and no sound is kept of one.`
  return { title, said }
}

// --- One that is being measured ------------------------------------------------------------------

/** What the name of every measuring begins with, among those of all that is being made. */
const MEASURED = 'profile '

/** What the measuring for a profile is called while it goes on. */
export const whileMeasured = (title: string): string => `${MEASURED}${title}`

/** What those are called that are being measured, or were and nobody has heard yet what came of it. */
const measuredIn = (making: Making): readonly string[] =>
  making.names().flatMap((name) => (name.startsWith(MEASURED) ? [name.slice(MEASURED.length)] : []))

/** Whether the measuring for one goes on. */
export const isBeingMeasured = (title: string, making: Making): boolean =>
  making.isGoingOn(whileMeasured(title))

/** What is said of one that is being measured: which call it is there after. */
export const notYet = (title: string): string =>
  `${quoted(title)} is being measured. ${byNameAlone(title)} waits for it`

/** The call that leads to what is, or was, being measured. */
const byNameAlone = (title: string): string =>
  `make_profile with ${JSON.stringify({ name: title })} and nothing else`

/**
 * The same of each that is being measured and is not among those that are there.
 * Where the measuring is over by then nothing came of it, and nobody has heard why.
 */
export const notYetThere = (making: Making, there: readonly string[]): readonly string[] =>
  measuredIn(making)
    .filter((title) => !there.includes(title))
    .map((title) =>
      isBeingMeasured(title, making)
        ? `${notYet(title)}.`
        : `${quoted(title)} was to be measured, and nothing of it is kept. ${byNameAlone(title)} tells why.`,
    )

// --- What a piece goes by --------------------------------------------------------------------------

/** A piece or the draft of one, as what is kept beside it is found by. */
type Named = Pick<KeptWork, 'kind' | 'name' | 'document'>

/** Something that was made, with the report that it has by itself. */
type Reported = Named & Pick<KeptWork, 'report'>

/** What a piece goes by, as far as anybody can say. */
export interface GoesBy {
  /** The name of a profile, or `none` where an even mix was asked for. Undefined where nothing is known of that. */
  readonly name?: string
  /** The line on what is kept of that and cannot be read. */
  readonly unread: readonly string[]
  /** What it would go by if an even mix was not asked for, where that is known. */
  readonly before?: string
}

const BY_NOTHING: GoesBy = { unread: [] }

/** What is kept of what a piece goes by. Undefined where that is nothing, and it rejects where it cannot be read. */
async function keptBeside(piece: Named, { records }: Host): Promise<string | undefined> {
  // Nothing but a piece goes by anything.
  if (!records || piece.kind !== 'piece') return undefined
  const record = await records.get('beside', recordOf(piece))
  if (!record) return undefined
  return typeof record.profile === 'string' ? record.profile : EVEN_MIX
}

/** The line where that cannot be read. `name` is what it goes by all the same, where that is known. */
const besideLost = (error: unknown, name = EVEN_MIX): string => {
  const so =
    name === EVEN_MIX ? undefined : `, so it goes by ${quoted(name)}, as the one before it does`
  return `${noneRead('beside', error, so)} "profile" in make_music names it again.`
}

/** What a piece goes by. It is made in any case: where that cannot be read, it is read beside an even mix and says so. */
const besideOf = (piece: Named, host: Host): Promise<GoesBy> => besideFor(undefined, [piece], host)

/**
 * What a new version goes by: what is asked for, or else what the first of
 * these goes by of which that is known. Of the first of which it cannot be read
 * that is told, with what it goes by in its place.
 */
export async function besideFor(
  asked: string | undefined,
  from: readonly (Named | undefined)[],
  host: Host,
): Promise<GoesBy> {
  const lost: unknown[] = []
  let name = asked
  for (const piece of from) {
    if (!piece || name !== undefined) continue
    try {
      name = await keptBeside(piece, host)
    } catch (error) {
      lost.push(error)
    }
  }
  const isEven = asked !== undefined && profileName(asked) === EVEN_MIX
  const before = isEven ? (await besideFor(undefined, from, host)).name : undefined
  return { name, unread: lost.slice(0, 1).map((error) => besideLost(error, name)), before }
}

/**
 * Keeps what a piece goes by, by which its next version finds it. An even mix
 * is kept as null, and a profile also when it was forgotten: one of that name
 * can be made again. It answers with what there is to say where that fails,
 * which stops nothing.
 */
export async function keepBeside(
  piece: Named,
  asked: string | undefined,
  { records }: Host,
): Promise<readonly string[]> {
  if (asked === undefined || !records) return []
  try {
    const name = await meantIn(profileName(asked), records)
    await records.keep('beside', recordOf(piece), { profile: name === EVEN_MIX ? null : name })
    return []
  } catch (error) {
    return [
      `What this is read beside could not be kept, so the next version has to name it again. ${messageOf(error)}`,
    ]
  }
}

/**
 * The recordings a name stands for now, or what there is to say where they are
 * not to be had. Neither for an even mix. `isUnread` says that they are there
 * and cannot be read: what was told beside them is not known then.
 */
async function meantBy(
  name: string,
  records: Records,
): Promise<{ readonly profile?: Profile; readonly said?: string; readonly isUnread?: boolean }> {
  if (name === EVEN_MIX) return {}
  try {
    const profile = await profileCalled(name, records)
    return profile
      ? { profile }
      : {
          said: `The profile ${quoted(name)} was forgotten, so this is read beside an even mix until there is one of that name again. "profile" in make_music names another one, or "${EVEN_MIX}".`,
        }
  } catch (error) {
    return { said: `${messageOf(error)} This is read beside an even mix.`, isUnread: true }
  }
}

/**
 * The line on what a piece goes by, where that or the recordings themselves
 * cannot be read, for whoever answers by its report alone. What a person was
 * told of it can have been another report.
 */
export async function besideUnread(piece: Named, host: Host): Promise<readonly string[]> {
  const { name, unread } = await besideOf(piece, host)
  if (name === undefined || !host.records) return unread
  const { said = '', isUnread = false } = await meantBy(name, host.records)
  return isUnread ? [said] : []
}

/** What is said of a piece that goes by a profile, for whoever asks what the piece is. */
export async function goesBySaid(work: Reported, host: Host): Promise<string | undefined> {
  const { name, unread } = await besideOf(work, host)
  if (name === undefined || !host.records) return unread.at(0)
  const { profile, said } = await meantBy(name, host.records)
  if (!profile) return said
  const goesBy = `it goes by the profile ${quoted(profile.title)}`
  const isAlone = besideProfile(work.report, profile).profile === undefined
  return isAlone
    ? `${goesBy}, and is the only recording of it: its report is read beside an even mix, and that of each version after it beside this one`
    : `${goesBy}: its report is read beside those recordings, and so is that of each version after it`
}

/** A report as it is told. */
export interface Told {
  readonly report: Report
  /** What there is to say of what it is read beside that the report does not. */
  readonly lines: readonly string[]
}

/** A report beside what is asked for, or as it is where nothing is. `isStretch` is for one of a stretch of a sound. */
export async function toldBeside(
  report: Report,
  asked: string | undefined,
  { records }: Host,
  isStretch = false,
): Promise<Told> {
  if (asked === undefined || !records) return { report, lines: [] }
  const { profile, said } = await meantBy(profileName(asked), records)
  if (!profile) return { report, lines: said === undefined ? [] : [said] }
  const beside = besideProfile(report, profile, isStretch)
  const isAlone = beside.profile === undefined
  return {
    report: beside,
    lines: isAlone
      ? [
          `This is the only recording of ${quoted(profile.title)}, so there is no other one to read it beside, and it is read beside an even mix.`,
        ]
      : [],
  }
}

/**
 * What is said of a piece that an even mix was asked for: that this stays, and
 * how the recordings come back. Nothing where it went by none that are there.
 */
async function evenedSaid(
  { name }: Named,
  before: string | undefined,
  { records }: Host,
): Promise<readonly string[]> {
  const { profile } = records ? await meantBy(before ?? EVEN_MIX, records) : {}
  if (!profile) return []
  const back = JSON.stringify({ from: name, profile: profile.title })
  return [
    `From now on ${name} and each version made from it is read beside an even mix. ${back} brings the recordings back.`,
  ]
}

/**
 * What is told of it now: its report beside what is asked for, which it goes by
 * from then on, or else beside what it goes by. `meant` is what it was made to
 * go by, and stands where nothing is kept of that.
 */
export async function toldNow(
  work: Reported,
  host: Host,
  asked?: string,
  meant?: GoesBy,
): Promise<Told> {
  const its = await besideFor(asked, [work], host)
  const name = its.name ?? meant?.name
  const { unread } = asked === undefined && meant ? meant : its
  const { report, lines } = await toldBeside(work.report, name, host)
  // What cannot be read is written over by nothing but a name that is asked for.
  const unkept = its.unread.length > 0 ? [] : await keepBeside(work, name, host)
  const isEven = unkept.length === 0 && profileName(name ?? '') === EVEN_MIX
  const evened = isEven ? await evenedSaid(work, meant?.before ?? its.before, host) : []
  return { report, lines: [...unread, ...lines, ...unkept, ...evened] }
}

/** Its report as it was told last. To ask for that changes nothing of what is kept. */
export const asTold = async (work: Reported, host: Host): Promise<Report> =>
  (await toldBeside(work.report, (await besideOf(work, host)).name, host)).report

/**
 * What was measured beside what is asked for, or else beside what the piece
 * goes by that it is of. Nothing of that is kept, and where the piece goes by
 * something else, that is said with it. `isStretch` says that less than all of
 * the sound was measured.
 */
export async function toldOnce(
  report: Report,
  asked: string | undefined,
  host: Host,
  piece: Named | undefined,
  isStretch: boolean,
): Promise<Told> {
  const { name: kept, unread } = piece ? await besideOf(piece, host) : BY_NOTHING
  const { report: beside, lines } = await toldBeside(report, asked ?? kept, host, isStretch)
  if (!piece || asked === undefined || !host.records) {
    return { report: beside, lines: [...unread, ...lines] }
  }
  const name = await meantIn(profileName(asked), host.records)
  const goesBy = await meantIn(kept ?? EVEN_MIX, host.records)
  if (name === goesBy) return { report: beside, lines }
  const what = name === EVEN_MIX ? 'an even mix' : quoted(name)
  // The only recording of a profile is read beside an even mix, and that is said by then.
  const isBeside = name === EVEN_MIX || beside.profile !== undefined
  const its = [
    ...(goesBy === EVEN_MIX ? [] : [`goes by ${quoted(goesBy)}`]),
    ...(isBeside ? [`is read beside ${what} here, this once`] : []),
  ]
  const call = JSON.stringify({ from: piece.name, profile: name })
  return {
    report: beside,
    lines: [
      ...lines,
      `${its.length === 0 ? '' : `It ${its.join(', and ')}. `}${call} in make_music has it go by ${isBeside ? 'that' : what}, with each version after it.`,
    ],
  }
}
