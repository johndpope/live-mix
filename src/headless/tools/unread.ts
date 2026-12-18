// What was kept and cannot be read. Nothing stops for it: a piece is made, a
// sound is found, a report is told. But what a person said or turned down never
// stops counting without a word. So whoever goes on without some of it says so
// in a line, which reads the same everywhere: how much it is, where the first
// of it lies, why it cannot be read and what there is to do.

import { counted } from '../say'
import { type Unread } from './records'

/** What is wrong with a record that is there, and what to do about it. */
export function whyUnread({ path, why }: Unread): string {
  switch (why) {
    case 'newer':
      return `"${path}" was written by a newer live-mix, and this one would not understand it. Update this one, or name another folder in LIVE_MIX_HOME.`
    case 'broken':
      return `"${path}" cannot be understood: it is no record of live-mix, or was cut off. Take it away or mend it, then ask again.`
    case 'closed':
      return `"${path}" cannot be read: the system does not allow it. See that this program may read it, then ask again.`
  }
}

/** Each kind that is told of: so many of it, all of it, and what comes of it that it does not count. */
const KINDS = {
  verdicts: {
    some: (count: number) => `${counted(count, 'thing')} they said`,
    all: 'What they said before does',
    so: '',
  },
  rejections: {
    some: (count: number) => counted(count, 'rejection'),
    all: 'The rejections that were kept do',
    so: ', so what was turned down may come up again',
  },
  profiles: {
    some: (count: number) => counted(count, 'profile'),
    all: 'The profiles that were kept do',
    so: '',
  },
  /** It is looked up for one piece alone, so there is never some of it. */
  beside: { all: 'What this was to be read beside does', so: ', so it is read beside an even mix' },
} as const

/** The kinds of which all that there is of them is read at once. */
type Kind = Exclude<keyof typeof KINDS, 'beside'>

/** The line on what does not count of a kind, since it cannot be read. None where that is nothing. */
export const unreadSaid = (kind: Kind, missed: readonly Unread[]): string[] =>
  notCounted(KINDS[kind].some, KINDS[kind].so, missed.map(whyUnread))

/**
 * The same of blind reels that were answered, where what their places were cannot
 * be read. That is looked up of each by itself, so what is known is why of each.
 */
export const reelsUnread = (whys: readonly string[]): string[] =>
  notCounted((count) => `${counted(count, 'blind reel')} they answered`, '', whys)

function notCounted(
  some: (count: number) => string,
  so: string,
  whys: readonly string[],
): string[] {
  const first = whys.at(0)
  if (first === undefined) return []
  const [verb, before] = whys.length === 1 ? ['does', ':'] : ['do', '. The first:']
  return [`${some(whys.length)} ${verb} not count here${so}${before} ${first}`]
}

/** The line where nobody can say what there is of a kind. `so` is what comes of that, where it is something else than usual. */
export const noneRead = (
  kind: keyof typeof KINDS,
  error: unknown,
  so: string = KINDS[kind].so,
): string =>
  `${KINDS[kind].all} not count here${so}: ${error instanceof Error ? error.message : String(error)}`

/**
 * Of something that is offered again though nobody can read what was kept
 * against it: that this counts again once it can be read. `again` is what takes
 * it back then. Where a line right before this one says why it cannot be read,
 * it is not said twice.
 */
export function untilReadSaid(
  its: string,
  why: string,
  again: string,
  before: readonly string[] = [],
): string {
  const because = before.some((line) => line.endsWith(why)) ? '.' : `: ${why}`
  return `${its} is left out again once what was kept against it can be read${because} Then send ${again} again.`
}

/** What could be read of a kind, with the line on what could not. */
export interface AsRead<T> {
  readonly its: T
  /** Empty where all of it was read. */
  readonly unread: readonly string[]
}

/** Reads what can be read of a kind. Where nobody can say what there is of it, `otherwise` stands for that. */
export async function asRead<T>(
  kind: Kind,
  read: (unread: (its: Unread) => void) => Promise<T>,
  otherwise: () => T,
): Promise<AsRead<T>> {
  const missed: Unread[] = []
  try {
    const its = await read((each) => missed.push(each))
    return { its, unread: unreadSaid(kind, missed) }
  } catch (error) {
    return { its: otherwise(), unread: [noneRead(kind, error)] }
  }
}
