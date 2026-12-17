// Which of the sounds that are what was asked for comes first, where the words say it
// without saying so: one that is struck once before a loop of it. And of two words for
// kinds of a thing the one that few are called by says more than the one that most are.

import { type AskedFamily } from './names'
import { calling, cardOf, type Searchable, stems } from './search-card'
import { WEIGHT, type Wish } from './search-wish'
import { oppositeOf } from './search-words'
import { type SoundFamily } from './types'
import { stem } from './words'

// --- Struck once ------------------------------------------------------------------------------

/** What is struck once, and is a loop only where somebody says so. A shaker and a conga are as often played over and over. */
const STRUCK: readonly SoundFamily[] = [
  ...(['kick', 'snare', 'rim', 'clap', 'tom', 'hat', 'cymbal', 'impact'] as const),
]
/** And so is a bass by one of these words. */
const STRUCK_KINDS = ['808', 'sub']
/** What takes many strokes, whatever drum plays it, by the stems of its words. */
const ROLLS = ['roll', 'build', 'fill'].map(stem)

/** Whether a thing that is asked for is struck once, and no other word of the request says that it is a roll of it. */
export const isStruckOnce = ({ family, kind = '' }: AskedFamily, words: readonly string[]) =>
  (STRUCK.includes(family) || STRUCK_KINDS.includes(kind)) &&
  !words.some((word) => ROLLS.includes(stem(word)))

/** That it is no loop, as far as it is the thing that was asked for. */
export const onceWish = (thing: Wish['grade']): Wish => ({
  ...{ weight: WEIGHT.unsaid, of: 'order' },
  grade: (card) => (card.goes === 'round' ? 0 : thing(card)),
  why: () => '',
})

// --- Which word tells more ---------------------------------------------------------------------

/** How much more a word says that has an opposite: any voice can be chopped, and none made a woman's. */
const CANNOT_BE_MADE = 1.5

/**
 * What each of some words for kinds of a family weighs, all of them together as much as if each
 * weighed `WEIGHT.kind`: the fewer of it are called so, the more that tells. A folder says it
 * nearly as well as a name does, so what lies in one is counted too.
 */
export function kindWeights(
  words: readonly string[],
  family: SoundFamily,
  library: Searchable,
): ReadonlyMap<string, number> {
  const asked = words.map((word) => ({ called: calling(word), stems: stems([word]) }))
  const counts = words.map(() => 0)
  let all = 0
  for (const entry of [library.instruments(), library.sounds()].flat()) {
    if (entry.family.value !== family) continue
    const card = cardOf(library, entry)
    all += 1
    for (const [i, one] of asked.entries()) {
      if (one.called(card) !== null || card.folders.includes(one.stems)) counts[i] += 1
    }
  }
  // A word that none is called by tells nothing of those that are there.
  const isAny = counts.every((count) => count > 0)
  const tells = words.map(
    (word, i) =>
      (isAny ? Math.log2(1 + all / counts[i]) : 1) * (oppositeOf(word) ? CANNOT_BE_MADE : 1),
  )
  const sum = tells.reduce((total, each) => total + each, 0)
  return new Map(
    words.map((word, i): [string, number] => [word, (WEIGHT.kind * words.length * tells[i]) / sum]),
  )
}
