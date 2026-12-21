// The lines that `changeset version` writes into CHANGELOG.md (.changeset/config.json names this
// file). A change stands there with the first paragraph of its text and, where more follows, a
// link to the whole of it: the changeset, in the commit that the version is made from. The texts
// of one version can come to half a megabyte, which is too long to find a change in. And the
// changelog keeps every version, while GitHub promises to show a page formatted only up to about
// 2 MB.
//
// The links to the commit, the pull request and the author are made by @changesets/changelog-github.

import { execFileSync } from 'node:child_process'
import github from '@changesets/changelog-github'

/** The commit that the version is made from, which still has the texts: the one after it has not. */
const madeFrom = () => execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()

const ITEM = /^\s*(?:[-*+]|\d+[.)])\s/
const FENCE = /^\s*(?:```|~~~)/gm

/** Whether a paragraph belongs to those before it: to a colon, a block of code or a list. */
function goesOn(before, next) {
  const last = before[before.length - 1]
  if (last.trimEnd().endsWith(':')) return true
  if ((before.join('\n').match(FENCE) ?? []).length % 2 === 1) return true
  return before.some((part) => ITEM.test(part)) && (ITEM.test(next) || /^\s{2,}\S/.test(next))
}

/**
 * What the changelog says of a change: its first paragraph, and with it the list or the code that
 * a colon announces. A text that is in no commit yet stays whole, since no link leads to it.
 */
export function inShort({ id, commit, summary }, repo, from) {
  const whole = summary.replaceAll('\r\n', '\n').trim()
  const parts = whole.split(/\n[ \t]*\n/)
  let n = 1
  while (n < parts.length && goesOn(parts.slice(0, n), parts[n])) n++
  if (!commit || n === parts.length) return whole
  const link = `[The whole text](https://github.com/${repo}/blob/${from}/.changeset/${id}.md).`
  // Right behind a list or a block of code it would be a part of that.
  const alone = n > 1 || /\n\s*(?:[-*+|]|\d+[.)]|```|~~~)/.test(parts[0])
  return parts.slice(0, n).join('\n\n') + (alone ? '\n\n' : ' ') + link
}

export default {
  getDependencyReleaseLine: github.getDependencyReleaseLine,
  getReleaseLine: (changeset, type, options) => {
    const summary = inShort(changeset, options.repo, madeFrom())
    return github.getReleaseLine({ ...changeset, summary }, type, options)
  },
}
