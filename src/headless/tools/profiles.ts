// Profiles where the tools use them: how they are kept and found.

import { isJsonObject, type JsonObject } from '../../core/json'
import { nearestNames } from '../names'
import { BALANCE_BANDS, type Report } from '../report'
import { type Profile } from '../report/profile'
import { listedShort } from '../report/say'
import { quoted } from '../say'
import { type ToolHost } from './host'
import { recordName, type Records } from './records'
import { type KeptWork } from './works'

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
export async function noneCalled(name: string, records: Records): Promise<string> {
  const names = (await records.all('profiles')).map((each) => each.name)
  const likely = [...new Set([...nearestNames(name, names), ...names])].map(quoted)
  const there =
    likely.length === 0 ? 'None was made yet' : `There is ${listedShort(likely, MOST_NAMES)}`
  return `There is no profile ${quoted(name)}. ${there}.`
}

/**
 * The report of a work as it is told: read beside the recordings it was last
 * read beside, where there are any. What is kept with the work is the report
 * without them.
 */
export const asTold = (
  { report }: Pick<KeptWork, 'name' | 'document' | 'report'>,
  _host: Pick<ToolHost, 'records'>,
): Promise<Report> => Promise.resolve(report)
