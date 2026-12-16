// Profiles where the tools use them: how they are kept and found, and which
// one a piece is read beside.

import { isJsonObject, type JsonObject } from '../../core/json'
import { nearestNames } from '../names'
import { BALANCE_BANDS, type Report } from '../report'
import { besideProfile, type Profile } from '../report/profile'
import { listedShort } from '../report/say'
import { quoted } from '../say'
import { type ToolHost } from './host'
import { type Making } from './making'
import { recordName, recordOf, type Records } from './records'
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
  return name.toLowerCase() === EVEN_MIX ? EVEN_MIX : name
}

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

/** The profile with a name. Undefined where there is none, and it rejects for one that cannot be read. */
export async function profileCalled(name: string, records: Records): Promise<Profile | undefined> {
  const record = await records.get('profiles', name)
  if (record === undefined) return undefined
  const profile = readProfile(record)
  if (profile) return profile
  throw new Error(notUnderstood(name))
}

/** What is said of a name that no profile has, with those that there are, the likeliest first. */
export async function noneCalled(name: string, records: Records, making: Making): Promise<string> {
  const names = (await records.all('profiles')).map((each) => each.name)
  const likely = [...new Set([...nearestNames(name, names), ...names])].map(quoted)
  const there =
    likely.length === 0 ? 'None was made yet' : `There is ${listedShort(likely, MOST_NAMES)}`
  return [`There is no profile ${quoted(name)}. ${there}.`, ...notYetThere(making, names)].join(' ')
}

/** Why nothing can be read beside what a call names. Undefined where it can, and where nothing is named. */
export async function notBeside(
  asked: string | undefined,
  { records, making }: Pick<ToolHost, 'records' | 'making'>,
): Promise<string | undefined> {
  const name = profileName(asked ?? EVEN_MIX)
  if (name === EVEN_MIX) return undefined
  if (!records) return 'profile: nothing is kept here, so there is none. Leave it out.'
  if (await profileCalled(name, records)) return undefined
  if (making.has(whileMeasured(name))) {
    return `profile: ${notYet(name)}, and then it can be named here.`
  }
  return `profile: ${await noneCalled(name, records, making)} make_profile makes one of recordings that a person names, and "${EVEN_MIX}" stands for an even mix.`
}

// --- One that is being measured ------------------------------------------------------------------

/** What the name of every measuring begins with, among those of all that is being made. */
const MEASURED = 'profile '

/** What the measuring for a profile is called while it goes on. */
export const whileMeasured = (title: string): string => `${MEASURED}${title}`

/** What is said of one that is being measured: which call it is there after. */
export const notYet = (title: string): string =>
  `${quoted(title)} is being measured. make_profile with ${JSON.stringify({ name: title })} and nothing else waits for it`

/** The same of each that is being measured and is not among those that are there. */
export const notYetThere = (making: Making, there: readonly string[]): readonly string[] =>
  making
    .names()
    .filter((name) => name.startsWith(MEASURED))
    .map((name) => name.slice(MEASURED.length))
    .filter((title) => !there.includes(title))
    .map((title) => `${notYet(title)}.`)

// --- What a piece is read beside -------------------------------------------------------------------

/** A piece or the draft of one, as what is kept beside it is found by. */
type Named = Pick<KeptWork, 'name' | 'document'>

const saidBy = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * What was kept of a piece: the name of a profile, or `none` where an even mix
 * was asked for. Undefined where nothing was, and also where it cannot be read:
 * a piece is made in any case, and its report says what it is read beside.
 */
async function besideOf(piece: Named, { records }: Host): Promise<string | undefined> {
  const record = await records?.get('beside', recordOf(piece)).catch(() => undefined)
  if (!record) return undefined
  return typeof record.profile === 'string' ? record.profile : EVEN_MIX
}

/**
 * What a new version is read beside: what is asked for, or else what the first
 * of these was read beside of which that is known.
 */
export async function besideFor(
  asked: string | undefined,
  from: readonly (Named | undefined)[],
  host: Host,
): Promise<string | undefined> {
  let name = asked
  for (const piece of from) if (piece) name ??= await besideOf(piece, host)
  return name
}

/**
 * Keeps what a piece is read beside, by which its next version finds it. An
 * even mix is kept as null. It answers with what there is to say where that
 * fails, which stops nothing.
 */
export async function keepBeside(
  piece: Named,
  asked: string | undefined,
  { records }: Host,
): Promise<readonly string[]> {
  if (asked === undefined || !records) return []
  const name = profileName(asked)
  try {
    await records.keep('beside', recordOf(piece), { profile: name === EVEN_MIX ? null : name })
    return []
  } catch (error) {
    return [
      `What this is read beside could not be kept, so the next version has to name it again. ${saidBy(error)}`,
    ]
  }
}

/** What a name stands for now. `said` is what there is to say where it stands for an even mix and did not before. */
interface Meant {
  readonly profile?: Profile
  readonly said: readonly string[]
  /** Whether it is there and cannot be read. Somebody can see to that, and then it stands for the same again. */
  readonly isUnread?: boolean
}

async function meantBy(name: string, records: Records): Promise<Meant> {
  if (name === EVEN_MIX) return { said: [] }
  try {
    const profile = await profileCalled(name, records)
    return profile
      ? { profile, said: [] }
      : {
          said: [
            `The profile ${quoted(name)} was forgotten, so this is read beside an even mix. "profile" names another one.`,
          ],
        }
  } catch (error) {
    return { said: [`${saidBy(error)} This is read beside an even mix.`], isUnread: true }
  }
}

/** A report as it is told. */
export interface Told {
  readonly report: Report
  /** What there is to say of what it is read beside that the report does not. */
  readonly lines: readonly string[]
}

/**
 * A report beside what is asked for. Where it is that of `piece`, this is kept
 * for the next version of it. With nothing asked for the report is told as it
 * is, and nothing is kept.
 */
export async function toldBeside(
  report: Report,
  asked: string | undefined,
  host: Host,
  piece?: Named,
): Promise<Told> {
  const { records } = host
  if (asked === undefined || !records) return { report, lines: [] }
  const name = profileName(asked)
  const { profile, said, isUnread = false } = await meantBy(name, records)
  const unkept = piece && !isUnread ? await keepBeside(piece, profile ? name : EVEN_MIX, host) : []
  return {
    report: profile ? besideProfile(report, profile) : report,
    lines: [...said, ...unkept],
  }
}

/** Something that was made, with the report that it has by itself. */
type Reported = Named & Pick<KeptWork, 'report'>

/**
 * What is told of it now: its report beside what is asked for, or else beside
 * what it was last read beside. `meant` is what it was made to be read beside,
 * and stands where nothing is kept of that.
 */
export const toldNow = async (
  work: Reported,
  host: Host,
  asked?: string,
  meant?: string,
): Promise<Told> =>
  toldBeside(work.report, (await besideFor(asked, [work], host)) ?? meant, host, work)

/** Its report as it was told last. To ask for that changes nothing of what is kept. */
export const asTold = async (work: Reported, host: Host): Promise<Report> =>
  (await toldBeside(work.report, await besideFor(undefined, [work], host), host)).report
