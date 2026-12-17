// What tells one thing that was made here from another that has its name. The
// next sound of a title gets the number of one that was thrown away, and each
// folder numbers by itself what is made in it. So what a person said of one is
// kept with what that was made from, and counts for no other one of its name.

import { type JsonObject } from '../../core/json'
import { digestOfDocument } from './records'
import { type Rejected } from './rejected'
import { type WhatIsOut } from './rejections'
import { type Offered } from './sound-names'
import { readWorkName, type Works } from './works'

/** Whether two that have one name are one thing. They are where nobody knows what one of them was made from. */
export const isOfOne = (
  { digest }: Pick<WhatIsOut, 'digest'>,
  other: Pick<WhatIsOut, 'digest'>,
): boolean => digest === undefined || other.digest === undefined || digest === other.digest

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
