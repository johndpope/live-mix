// How what is in a folder lies in the folders inside it. Told from the top, a
// big library is one name with everything in it, and told from the bottom it
// is hundreds. This finds the folders between: each with enough in it to be
// worth a line, and none with most of it.

import { type LibraryEntry } from '../../library/types'

/** An entry, and the folders it lies in from the place that is told of, the outermost first. */
export interface Lying {
  readonly entry: LibraryEntry
  readonly folders: readonly string[]
}

/** A folder with all that is in it, also in the folders inside. */
export interface Pack {
  /** From the place that is told of. Empty for what lies right in that, beside its folders. */
  readonly path: string
  readonly entries: readonly LibraryEntry[]
}

export interface Packs {
  /** The largest, the first of them with the most in it. */
  readonly packs: readonly Pack[]
  /** Those that are not among them. */
  readonly left: readonly Pack[]
}

/** What holds more of it than this is taken apart where there is room for its folders, and what holds more than half of it always. */
const LARGE = 1 / 3
const MOST_OF_IT = 1 / 2

interface Node {
  readonly names: readonly string[]
  readonly lying: readonly Lying[]
  readonly size: number
}

const nodeOf = (names: readonly string[], lying: readonly Lying[]): Node => ({
  ...{ names, lying, size: new Set(lying.map(({ entry }) => entry)).size },
})

/**
 * A folder as the folders inside it, and what lies beside those. Where there is
 * only one inside, that is taken apart in its place. None, where there is
 * nothing to take apart.
 */
function apart({ names, lying }: Node): Node[] {
  const inside = new Map<string | undefined, Lying[]>()
  for (const each of lying) {
    const name = each.folders.at(names.length)
    const others = inside.get(name)
    if (others) others.push(each)
    else inside.set(name, [each])
  }
  const nodes = [...inside].map(([name, those]) =>
    nodeOf(name === undefined ? names : [...names, name], those),
  )
  if (nodes.length > 1) return nodes
  return inside.has(undefined) ? [] : apart(nodes[0])
}

/** The folders that most of it lies in, `most` of them. */
export function packsIn(lying: readonly Lying[], most: number): Packs {
  if (lying.length === 0) return { packs: [], left: [] }
  const whole = nodeOf([], lying)
  const isWorthIt = ({ size }: Node, parts: number, others: number): boolean =>
    size > whole.size * MOST_OF_IT || (size > whole.size * LARGE && others + parts <= most)

  let nodes: readonly Node[] = [whole]
  for (let next: Node | undefined = whole; next;) {
    const taken = next
    const parts = apart(taken)
    nodes = [...nodes.filter((node) => node !== taken), ...parts]
    next = nodes.find((node) => {
      const inside = apart(node)
      return inside.length > 0 && isWorthIt(node, inside.length, nodes.length - 1)
    })
  }
  const packs = [...nodes]
    .sort((a, b) => b.size - a.size)
    .map(({ names, lying: those }) => ({
      path: names.join('/'),
      entries: [...new Set(those.map(({ entry }) => entry))],
    }))
  return { packs: packs.slice(0, most), left: packs.slice(most) }
}
