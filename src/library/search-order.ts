// Which of the sounds that are what was asked for comes first, where the words say it
// without saying so: one that is struck once before a loop of it. And of two words for
// kinds of a thing the one that few are called by says more than the one that most are.

import { type AskedFamily } from './names'
import { calling, cardsOf, type Searchable } from './search-card'
import { WEIGHT, type Wish } from './search-wish'
import { oppositeOf, saysSo } from './search-words'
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

/**
 * One stroke of these is over sooner than this, in seconds, and no drum is struck so often in one.
 * What lasts longer or has more of them is a loop that nobody called one.
 */
const SOON_OVER: readonly SoundFamily[] = ['kick', 'snare', 'rim', 'clap', 'tom', 'hat']
const [LONGEST, STROKES] = [3, 4]

/**
 * That it is one stroke, as far as it is the thing that was asked for: no loop, and one recording
 * before an instrument that is played with it.
 */
export const onceWish = ({ family }: AskedFamily, thing: Wish['grade']): Wish => ({
  ...{ weight: WEIGHT.unsaid, of: 'order' },
  grade: (card) => {
    if (card.goes === 'round' || card.entry.type === 'instrument') return 0
    const { seconds = 0, onsetsSec = [] } = card.heard ?? {}
    const isLong = SOON_OVER.includes(family) && seconds > LONGEST
    return isLong || (seconds > 1 && onsetsSec.length >= STROKES) ? 0 : thing(card)
  },
  why: () => '',
})

// --- Which word tells more ---------------------------------------------------------------------

/**
 * What each of some words for kinds of a family weighs, all of them together as much as if each
 * weighed `WEIGHT.kind`: the fewer of it are called so, the more that tells.
 */
export function kindWeights(
  words: readonly string[],
  family: SoundFamily,
  library: Searchable,
): ReadonlyMap<string, number> {
  const called = words.map((word) => calling(word))
  const counts = words.map(() => 0)
  let all = 0
  const cards = [library.instruments(), library.sounds()].flatMap((its) => cardsOf(library, its))
  for (const card of cards) {
    if (card.entry.family.value !== family) continue
    all += 1
    for (const [i, how] of called.entries()) if (how(card) !== null) counts[i] += 1
  }
  const tells = words.map((word, i) => {
    // A word that none is called by tells nothing of those that are there. Nor does one that few are
    // called by though any may be it, as any voice can sing. But a voice is a man's or a woman's,
    // and so it is with every word that has an opposite.
    const isRare = counts[i] > 0 && (oppositeOf(word) !== undefined || saysSo(word))
    return isRare ? Math.log2(1 + all / counts[i]) : 1
  })
  const sum = tells.reduce((total, each) => total + each, 0)
  return new Map(
    words.map((word, i): [string, number] => [word, (WEIGHT.kind * words.length * tells[i]) / sum]),
  )
}
