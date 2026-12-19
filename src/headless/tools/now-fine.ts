// How something that a person called wrong is taken off once they say that it is
// fine by now. That is a word on what they hear now, so it is said of the newest
// version that is here. Said of the one they called wrong it would be an answer to
// the report on that, and turn their yes round.

import { labelsOf, subjectOf } from '../listening/labels'
import { type SaidOf } from '../listening/lessons'
import { behindCode, isNames, itemsIn } from '../listening/reading'
import { type NowFine } from '../listening/say-lesson'
import { type HeardKind } from '../listening/spoken-of'
import { compared, once } from '../listening/standing'
import { type Label } from '../listening/verdicts'
import { type Here } from '../listening/whose'
import { listed } from '../names'
import { type ToolHost } from './host'
import { asTold } from './profiles'
import { wholeOf } from './works'

/** Something they called wrong, as far as that says how it is taken off. */
export interface CalledWrong {
  readonly kind?: HeardKind
  /** The versions it was said of, the last one last, each with whom it was of there. */
  readonly heard: readonly SaidOf[]
  /** The code for it, where a report looks for it. */
  readonly code?: string
  /** Their words for it, with that code in front of them. */
  readonly words?: string
}

/**
 * The call that takes something off, or undefined where there is none: nothing of
 * what it was said of is here. Of two titles it is of the one they spoke of last.
 * It takes nothing else off, and is no answer to what a report says of somebody
 * else. Where only the code alone is left to say, it names whom that is on as well.
 * That is on all they said under it, so it comes first where some of their words
 * name nobody and it is on nobody else.
 */
export async function nowFine(
  { kind = 'piece', heard, code = '', words = code }: CalledWrong,
  host: Pick<ToolHost, 'works' | 'records'>,
  here: Here,
): Promise<NowFine | undefined> {
  const own = heard.filter(({ isElsewhere }) => !isElsewhere).reverse()
  for (const { of, whom = [], hasMore } of own) {
    // What was said of several is taken off of none of them alone.
    const newest = await here.newest(heard.length > 1 ? wholeOf(of) : of, kind)
    if (newest === undefined) continue
    const read = await readerOf(newest, host)
    const ways = waysOf(words, code, whom).flatMap(({ fine, by = [] }): NowFine[] => {
      const labels = read(fine)
      if (labels === undefined) return []
      // Whoever is not in it any more is read as nobody, and of them it would stay.
      const named = labels.flatMap(({ about, section }) => [about, section])
      if (!by.every((name) => named.includes(name))) return []
      const others = once(labels.flatMap(({ told, about }) => (told && about ? [about] : [])))
      const also = others.filter((name) => !whom.includes(name))
      return [{ of: newest, fine, ...(also.length > 0 && { also }) }]
    })
    const all = hasMore && words === code ? ways.find((its) => its.fine === code) : undefined
    const now = all && !all.also ? all : ways[0]
    if (now) return now
  }
  return undefined
}

/** A way to say in "fine" that something is so. */
interface Way {
  readonly fine: string
  /** The names that it is made of, where it is none of their own words. */
  readonly by?: readonly string[]
}

/**
 * The ways to say it, the one that is on it alone first: their words, or its code
 * with whom it is of where they said no more. A yes to a reel has none of theirs. A
 * report that says the code of somebody else turns down words that name nobody it
 * speaks of. Without the code in front it does not, but names by themselves do not
 * say what was wrong with them.
 */
function waysOf(words: string, code: string, whom: readonly string[]): Way[] {
  if (code === '') return [{ fine: words }]
  const behind = behindCode(words, code)
  if (behind === '') {
    const named = whom.length > 0 ? [{ fine: `${code}: ${listed(whom)}`, by: whom }] : []
    return [...named, { fine: words }]
  }
  const plain = words.slice(words.indexOf(':') + 1).trim()
  const isMore = compared(plain) === behind && !isNames(itemsIn(plain, whom))
  return [words, ...(isMore ? [plain] : []), code].map((fine) => ({ fine }))
}

/** How an entry of "fine" is read beside a version. Undefined for one that is turned down. */
async function readerOf(
  of: string,
  host: Pick<ToolHost, 'works' | 'records'>,
): Promise<(fine: string) => readonly Label[] | undefined> {
  const found = await host.works.open(of)
  if (!('work' in found)) return () => []
  const subject = subjectOf(await asTold(found.work, host))
  return (fine) => {
    const { labels, wrong } = labelsOf({ wrong: [], fine: [fine] }, subject, [fine])
    return wrong.length === 0 ? labels : undefined
  }
}
