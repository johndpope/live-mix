// What there is to say of a folder that a library looks through, whether a
// person named it or it was fetched: how far it is, and then what is in it, how
// much of that is new, and what was passed over. Nothing is passed over in
// silence, or somebody looks for a sound that nobody ever told them was left out.

import { listed } from '../names'
import { listedShort } from '../report/say'
import { counted } from '../say'
import { type LibraryFound, type LibraryScan, namedFolders, type ToolLibrary } from './library'
import { type Rejected } from './rejected'
import { pathSaid } from './say-folders'
import { folderMark } from './say-rejected'

/** How many kinds of sound are named with their number. */
const KINDS = 5
/** How many of the files that were passed over for one reason are named. */
const EXAMPLES = 2
/** From here on a time is told in minutes, in seconds. */
const LONG_SEC = 120

/** How far a reading is, in all and in words. Nobody knows how many files there are before all of them were found. */
export const howFar = ({ done, total }: LibraryScan): [done: number, said: string] =>
  total === 0
    ? [0, `${counted(done, 'file')} ${done === 1 ? 'was' : 'were'} found so far`]
    : [done / total, `${done} of ${counted(total, 'file')} ${total === 1 ? 'is' : 'are'} read`]

/** How far a folder is while another one is read. The library takes one after the other. */
export const WAITS = 'it waits for its turn'

/** How far it is, as a sentence, and behind it the folder that it waits for. */
export function farSaid(said: string, library: ToolLibrary): string {
  const first = said.endsWith(WAITS)
    ? namedFolders(library).find(({ scanning }) => scanning)
    : undefined
  if (first === undefined) return `${said}.`
  // Nobody knows how many are left while its files are looked for.
  const left = first.waiting === 0 ? '' : `, with ${counted(first.waiting, 'file')} left`
  return `${said}. ${pathSaid(first.path)} is read before it${left}.`
}

/** Whether anything in a folder can be played. */
export const hasSounds = ({ sounds, instruments }: LibraryFound): boolean =>
  sounds + instruments > 0

/** What a folder came to, a line for each thing. One that they turned down is told to be, right after what it is. */
export function foundSaid(found: LibraryFound, rejected: Rejected): string[] {
  const { folder } = found
  return [
    hasSounds(found)
      ? `${pathSaid(folder)} is in the library, with ${howMuch(found)}${folderMark(folder, rejected)}`
      : `There is nothing in ${pathSaid(folder)} that can be played here.`,
    [...newSaid(found), `It took ${timeSaid(found.seconds)}.`].join(' '),
    ...awaySaid(found),
    ...passedSaid(found),
  ]
}

/** What there is to call about a folder that has something in it. */
export const nextSaid = (folder: string): string =>
  `sound_folders with ${JSON.stringify({ in: folder })} tells what it has for a piece, by tempo, key and kind. find_sounds looks for one sound by what it is.`

/** How much there is, and then the kinds of the sounds in a sentence of their own, so that nobody takes them for the instruments. */
function howMuch({ sounds, loops, instruments, families }: LibraryFound): string {
  const all = listed([
    ...(instruments > 0 ? [counted(instruments, 'instrument')] : []),
    ...(sounds > 0 ? [counted(sounds, 'sound')] : []),
  ])
  const round = loops > 0 ? `, ${counted(loops, 'loop')} among them` : ''
  const kinds = Object.entries(families)
    .sort(([, a], [, b]) => b - a)
    .map(([family, count]) => `${family} ${count}`)
  if (kinds.length === 0) return `${all}${round}.`
  const more = kinds.length > KINDS + 1 ? ' kinds' : ''
  return `${all}${round}. The sounds by kind: ${listedShort(kinds, KINDS)}${more}.`
}

/**
 * How many of its files were read now, and how many were known before. One that a folder above or below it has as well
 * is known from there. A copy that lies elsewhere is read again.
 */
function newSaid({ read, known, again = 0, changed = 0, anew = 0 }: LibraryFound): string[] {
  if (read === 0) {
    if (known === 0) return []
    const all = known === 1 ? 'the one file in it was' : `all ${known} files were`
    return [`Nothing in it is new: ${all} known already.`]
  }
  const files = (count: number, one: string, more: string): string[] =>
    count === 0 ? [] : [`${counted(count, 'file')} ${count === 1 ? one : more}`]
  if (known + again + changed + anew === 0) {
    return files(
      read,
      'was read now, and it was not known in this folder before.',
      'were read now, and none of them was known in this folder before.',
    )
  }
  return [
    ...files(
      read - again - changed - anew,
      'is new, and was read now.',
      'are new, and were read now.',
    ),
    ...files(
      changed,
      'was changed since it was read last, and was read now as it is.',
      'were changed since they were read last, and were read now as they are.',
    ),
    ...(anew === 0
      ? []
      : [
          `${counted(anew, 'instrument')} ${anew === 1 ? 'was' : 'were'} read again, since a file that ${anew === 1 ? 'it is' : 'each is'} made of is another one now, is gone or was not there before.`,
        ]),
    ...files(
      again,
      'has not changed and was read again, since an older live-mix had read it in another way.',
      'have not changed and were read again, since an older live-mix had read them in another way.',
    ),
    ...(known === 0 ? [] : [`${known} ${known === 1 ? 'was' : 'were'} known already.`]),
  ]
}

function awaySaid({ away }: LibraryFound): string[] {
  if (away === 0) return []
  return [
    away === 1
      ? '1 sound that was in it before is not there any more. It is kept, for when it comes back.'
      : `${away} sounds that were in it before are not there any more. They are kept, for when they come back.`,
  ]
}

function timeSaid(seconds: number): string {
  if (seconds < 1) return 'less than a second'
  return seconds < LONG_SEC ? `${Math.round(seconds)} s` : `${Math.round(seconds / 60)} minutes`
}

/** What was passed over, for each reason how much of it, an example or two, and what is wrong with it. */
export function passedSaid({ passed }: Pick<LibraryFound, 'passed'>): string[] {
  const told = (heading: string, some: LibraryFound['passed']): string[] =>
    some.length === 0 ? [] : [heading, ...some.map(groupSaid)]
  return [
    ...told(
      'Passed over, so they are not in the library:',
      passed.filter(({ isIn }) => !isIn),
    ),
    ...told(
      'In the library, but without what lies outside of the folder:',
      passed.filter(({ isIn }) => isIn),
    ),
  ]
}

function groupSaid({ count, said, examples }: LibraryFound['passed'][number]): string {
  const named = examples.slice(0, EXAMPLES).map(exampleSaid)
  const such = named.length < count ? 'such as ' : ''
  const files = [counted(count, 'file'), ...(named.length > 0 ? [such + listed(named)] : [])]
  return `- ${files.join(', ')}. ${said}`
}

function exampleSaid({
  path,
  said,
  names,
}: LibraryFound['passed'][number]['examples'][number]): string {
  const why = [
    ...(said === undefined ? [] : [said.replace(/\.$/, '')]),
    ...(names === undefined ? [] : [`it names ${JSON.stringify(names)}`]),
  ]
  return `${JSON.stringify(path)}${why.length === 0 ? '' : ` (${why.join(', ')})`}`
}
