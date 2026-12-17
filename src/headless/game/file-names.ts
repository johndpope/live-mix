// What the files of a game are called. Every name that came from a bank goes
// through what makes the names of works safe, so `../../x` is a name like any
// other and leads nowhere else.

import { nameInTurn } from '../tools/memory-works'

/** The first name that a title can have here: `old-door`, `old-door-2` and so on. */
export function freeName(title: string, isFree: (name: string) => boolean): string {
  for (let turn = 1; ; turn += 1) {
    const name = nameInTurn({ kind: 'sound', title }, turn)
    if (isFree(name)) return name
  }
}

/** A name for each of these, no two alike. */
export function fileNames(titles: Iterable<string>): ReadonlyMap<string, string> {
  const made = new Map<string, string>()
  const used = new Set<string>()
  for (const title of titles) {
    const name = freeName(title, (each) => !used.has(each))
    used.add(name)
    made.set(title, name)
  }
  return made
}
