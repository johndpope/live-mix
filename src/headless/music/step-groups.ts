// Groups in a row of steps: `(x...)*4` is the same four steps four times. A
// row is written out before it is read, so that whatever is said of a row is
// said of its steps. Its groups are written as those of notes are and stand in
// each other as those do, and where whole bars come again there is a bar line
// between one time and the next, though none is written there.

import { quoted } from '../say'
import { barsOf, MOST_NOTES, sideBySide } from './bars'
import { MOST_DEEP, MOST_TIMES } from './note-text'

const AS_IN = 'as in (x...)*4'
/** Where a group begins, where it ends with how often it is played, or with what was likely meant so, and what lies between. */
const TOKEN = /\(|\)(?:\s*\*\s*\d*|\s*[xX×]\s*\d+)?|[^()]+/g
/** The spaces of a bar with nothing in it, which is a rest, and those that do not count. */
const SPACES = /(\|)\s+(?=\|)|\s+/g

/** A group while it stands open, and the row itself, which is the first of them. */
interface Group {
  text: string
  /** Where it begins in the row, and whether a bar begins there too. */
  readonly at: number
  readonly whole: boolean
}

/** How often a group is played that ends like this. Nothing where nobody can tell. */
function timesOf(end: string): number | undefined {
  const written = /^\)(?:\s*\*\s*(\d+))?$/.exec(end)
  const times = written ? Number(written[1] ?? 1) : 0
  return times >= 1 && times <= MOST_TIMES ? times : undefined
}

/**
 * A row with its groups written out, and one that has none as it is. Nothing
 * where nobody can tell how a group was meant: then `wrong` is told why.
 */
export function writtenOut(
  row: string,
  wrong: (message: string, bar: number) => void,
): string | undefined {
  if (!/[()]/.test(row)) return row
  const signs = sideBySide(row)
  const broken = (message: string, at: number): undefined => {
    wrong(message, barsOf(`${signs.slice(0, at)}x`).length)
    return undefined
  }
  const tooMany = 'comes to more than 20,000 steps, which is the most there can be'
  const open: Group[] = [{ text: '', at: 0, whole: true }]
  /** Whether anything stands in the bar yet. */
  let begun = false
  for (const { 0: token, index } of signs.matchAll(TOKEN)) {
    let more = ''
    if (token === '(') {
      if (open.length > MOST_DEEP) {
        const most = `more than ${MOST_DEEP} deep in each other, which is the most there can be`
        return broken(`has groups that stand ${most}`, index)
      }
      open.push({ text: '', at: index, whole: !begun })
    } else if (token.startsWith(')')) {
      const group = open.length > 1 ? open.pop() : undefined
      if (!group) {
        return broken(`has a ) that closes no (, and a group is written ${AS_IN}`, index)
      }
      const times = timesOf(token)
      if (times === undefined) {
        const how = `after it stands * and how often it is played, 1 to ${MOST_TIMES}, ${AS_IN}`
        return broken(`has ${quoted(token)} at the end of a group: ${how}`, index)
      }
      if (group.text.length * times > MOST_NOTES) return broken(tooMany, index)
      const between = group.whole && group.text.includes('|') ? '|' : ''
      more = Array<string>(times).fill(group.text).join(between)
    } else {
      more = token.replace(SPACES, (_, line?: string) => (line ? '| ' : ''))
      if (more !== '') begun = !more.endsWith('|')
    }
    const into = open[open.length - 1]
    into.text += more
    if (into.text.length > MOST_NOTES) return broken(tooMany, index)
  }
  const last = open[open.length - 1]
  if (open.length > 1) return broken(`has a ( that is not closed with a ), ${AS_IN}`, last.at)
  return last.text
}
