// What is remembered of a file that is passed over, so that the next scan says
// the same of it without opening it. Where that can be another one day, as when
// a program is installed, the scan knows it by these words.

import { type HeardFile } from '../../library/hear-file'
import { type SoundLibrary } from '../../library/library'
import { type SoundPlace } from '../../library/types'
import { type Decoder } from './ffmpeg'
import { canUnpack } from './kinds'
import { type Passed, type Taken } from './read-file'
import { type PassedWhy } from './scan-report'

/** What is remembered where one reason holds for many files. */
const REMEMBERED = {
  long: 'It is longer than ten minutes.',
  large: 'It is larger than what is read.',
  ffmpeg: 'Another program has to unpack it, and there was none for it.',
  live: 'Only Live opens it.',
} as const

/** What is remembered of the file of an instrument that plays no recordings, with what it is behind that. */
const NO_RECORDINGS = 'There are no recordings in it.'

/** The sentence that a file is remembered by. */
export const asRemembered = ({ passed, said = '' }: Passed): string =>
  Object.hasOwn(REMEMBERED, passed) ? REMEMBERED[passed as keyof typeof REMEMBERED] : said

/** The sentence for an instrument's file that is in order and plays no recordings. */
export const withoutRecordings = (what: string): string => `${NO_RECORDINGS} ${what}`

/** Why a file was passed over, by what is remembered of it. */
export function whyOf(reason: string): { readonly why: PassedWhy; readonly said?: string } {
  const known = Object.entries(REMEMBERED).find(([, said]) => said === reason)
  if (known) return { why: known[0] as keyof typeof REMEMBERED }
  if (reason.startsWith(NO_RECORDINGS)) {
    return { why: 'preset', said: reason.slice(NO_RECORDINGS.length + 1) }
  }
  return { why: 'unreadable', said: reason }
}

/** Whether a part of a file can be a sound where all of it is too much for one. */
export const canHoldSounds = (reason: string): boolean =>
  ['long', 'large'].includes(whyOf(reason).why)

/** What the Mac's own program said of a file. ffmpeg reads more than that does. */
const isOfAfconvert = (reason: string): boolean => reason.includes('afconvert says')

/** Whether a file was passed over for want of a program that unpacks it. */
export const isOfDecoder = (reason: string): boolean =>
  whyOf(reason).why === 'ffmpeg' || isOfAfconvert(reason)

/** Whether a file that was passed over for that is worth another try, now that this is the program. */
export const isWorthAnother = (
  reason: string,
  { path }: Pick<SoundPlace, 'path'>,
  decoder: Decoder | null,
): boolean =>
  whyOf(reason).why === 'ffmpeg'
    ? canUnpack(decoder, path)
    : isOfAfconvert(reason) && decoder?.name === 'ffmpeg'

/**
 * Puts what was read of a file into a library: a sound, or the reason why it is
 * none. Where that lies in the file, it is not read again until it changes.
 */
export function takeIn(
  library: SoundLibrary,
  { folder, path, stretch }: SoundPlace,
  read: Taken<HeardFile> | Passed,
  name?: string,
): void {
  if (!read.file) return
  const place: SoundPlace = { folder, ...read.file, path, stretch }
  if ('passed' in read) library.unreadable(place, asRemembered(read))
  else library.put({ ...read.made, place, name })
}
