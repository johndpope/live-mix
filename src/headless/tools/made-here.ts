// What tells one thing that was made here from another that has its name. The
// next sound of a title gets the number of one that was thrown away, and each
// folder numbers by itself what is made in it. So what a person said of one is
// kept with what that was made from. It counts for no other one of its name, and
// for the same recipe under whatever number that was made again.

import { type JsonObject } from '../../core/json'
import { digestOfDocument } from './records'
import { type Rejected } from './rejected'
import { type Rejection, type WhatIsOut } from './rejections'
import { type Offered } from './sound-names'
import { readWorkName, type Works } from './works'

/** Whether two that have one name are one thing. They are where nobody knows what one of them was made from. */
export const isOfOne = (
  { digest }: Pick<WhatIsOut, 'digest'>,
  other: Pick<WhatIsOut, 'digest'>,
): boolean => digest === undefined || other.digest === undefined || digest === other.digest

/** The version that a variation is of: `footstep@2-3` is one of the sounds that `footstep@2` is. Undefined for all else. */
export const versionOf = (id: string): string | undefined => /^(.+@\d+)-\d+$/.exec(id)?.[1]

/** What every version of one title has in its name, whatever number that got: `door` of `door@1` and of `door-2@3-1`. */
export const titleIn = (id: string): string => id.replace(/(?:-\d+)*@\d+(?:-\d+)?$/, '')

/** What something was made from, and which of its variations it is. Undefined where nobody knows. */
export const recipeOf = ({ id, digest }: Pick<WhatIsOut, 'id' | 'digest'>): string | undefined =>
  digest && `${digest} ${readWorkName(id).variation ?? ''}`

/** What was said of a sound by the name that it has here, where the same recipe got another number. */
export function asCalledHere<Its extends WhatIsOut & Partial<Pick<Rejection, 'except'>>>(
  said: Its,
  its: Pick<WhatIsOut, 'id' | 'digest'>,
): Its {
  if (said.digest === undefined || said.digest !== its.digest) return said
  const { variation } = readWorkName(said.id)
  const version = versionOf(its.id) ?? its.id
  return {
    ...{ ...said, id: variation === undefined ? version : `${version}-${variation}` },
    ...(said.except && { except: said.except.map((each) => asCalledHere(each, its)) }),
  }
}

/** The digest of what has a name here. Undefined where nothing has, and for whatever is no version of something. */
export async function digestHere(
  name: string,
  works: Pick<Works, 'open'>,
): Promise<string | undefined> {
  if (readWorkName(name).version === undefined) return undefined
  const found = await works.open(name).catch(() => undefined)
  return found && 'work' in found ? digestOfDocument(found.work.document) : undefined
}

/** Something that was made here with what it was made from, where a rejection goes by that. */
export const madeFrom = (
  its: Offered,
  document: JsonObject,
  rejected: Pick<Rejected, 'isByDigest'>,
): Offered => (rejected.isByDigest(its) ? { ...its, digest: digestOfDocument(document) } : its)

/** The same for whoever knows no more than its name. Nothing is opened where no rejection goes by that. */
export const asHere = async <Its extends Offered>(
  its: Its,
  rejected: Pick<Rejected, 'isByDigest'>,
  works: Pick<Works, 'open'>,
): Promise<Its> =>
  its.digest === undefined && rejected.isByDigest(its)
    ? { ...its, digest: await digestHere(its.id, works) }
    : its
