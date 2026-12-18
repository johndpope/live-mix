// How something that a person called wrong is taken off once they say that it is
// fine by now. That is a word on what they hear now, so it is said of the newest
// version that is here. Said of the one they called wrong it would be an answer to
// the report on that, and turn their yes round.

import { labelsOf, subjectOf } from '../listening/labels'
import { type NowFine } from '../listening/say-lesson'
import { type HeardKind, type HeardVersion } from '../listening/spoken-of'
import { type Here } from '../listening/whose'
import { type ToolHost } from './host'
import { asTold } from './profiles'
import { wholeOf } from './works'

/** Something they called wrong, as far as that says how it is taken off. */
export interface CalledWrong {
  readonly kind?: HeardKind
  /** The versions it was said of, the last one last. */
  readonly heard: readonly HeardVersion[]
  /** The code for it, where a report looks for it. */
  readonly code?: string
  /** Their words for it, with that code in front of them. */
  readonly words?: string
}

/**
 * The call that takes something off, or undefined where there is none: nothing of
 * what it was said of is here. Of two titles it is of the one they spoke of last.
 */
export async function nowFine(
  { kind = 'piece', heard, code = '', words = code }: CalledWrong,
  host: Pick<ToolHost, 'works' | 'records'>,
  here: Here,
): Promise<NowFine | undefined> {
  for (const { of } of heard.filter(({ isElsewhere }) => !isElsewhere).reverse()) {
    // What was said of several is taken off of none of them alone.
    const newest = await here.newest(heard.length > 1 ? wholeOf(of) : of, kind)
    if (newest !== undefined) {
      const isTaken = words === code || (await isRead(words, newest, host))
      if (isTaken || code !== '') return { of: newest, fine: isTaken ? words : code }
    }
  }
  return undefined
}

/**
 * Whether their words are taken for what is fine in a version. Where its report
 * says the code of somebody else, words that name nobody it speaks of are turned
 * down, and the code alone is not.
 */
async function isRead(
  words: string,
  of: string,
  host: Pick<ToolHost, 'works' | 'records'>,
): Promise<boolean> {
  const found = await host.works.open(of)
  if (!('work' in found)) return true
  const subject = subjectOf(await asTold(found.work, host))
  return labelsOf({ wrong: [], fine: [words] }, subject, [words]).wrong.length === 0
}
