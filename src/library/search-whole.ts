// Whether a loop is whole or one part of it. The makers of packs take their loops apart and
// put each part beside the whole: the top without its kick, the fill, the hats alone. Whoever
// asks for a drum loop wants the whole first, and who wants a part says so.
//
// With it is what goes on for as long as it lasts though it has no beat: rain, a crackle.

import { type AskedFamily } from './names'
import { type Card } from './search-card'
import { WEIGHT, type Wish } from './search-wish'
import { SOUND_FAMILIES, type SoundFamily } from './types'
import { meaningOf, stem } from './words'

const setOf = (words: string): ReadonlySet<string> => new Set(words.split(' ').map(stem))

/** Words for a loop in which all that plays is heard. */
const WHOLE = setOf('full ful complete whole mixed mix combo backbone')
/** Words for one part of a loop, or for a loop with less in it. */
const PART = setOf(
  'top tops topper fill stem stripped strip strp strpd stp layer intro outro ending extra kickless',
)
/** What says that a part is left out: "no kick", which is one word on a card. */
const WITHOUT = 'no_'
/** What nothing is said of is most likely whole. */
const UNSAID = 0.7

/** Whether a word is the name of one drum or of the bass, which in the name of a drum loop is the part that plays. */
function isPart(word: string): boolean {
  const { family } = meaningOf(word) ?? {}
  if (family === undefined || family === 'beat' || family === 'kit') return false
  return SOUND_FAMILIES[family] === 'drums' || family === 'bass'
}

/** Whether a word of a request asks for a part of a loop. Of what is refused only the kick does: without it a loop is a top. */
const asksForPart = (word: string): boolean =>
  word.startsWith('no ')
    ? meaningOf(word.slice(3))?.family === 'kick'
    : PART.has(stem(word)) || isPart(word)

/** That it is the whole of a loop, or nothing where a part was asked for. `words` are all of the request. */
export function wholeWish(
  first: AskedFamily | undefined,
  words: readonly string[],
): Wish | undefined {
  if (words.some(asksForPart)) return undefined
  const isOfDrums = first === undefined || first.family === 'beat'
  return {
    ...{ weight: WEIGHT.unsaid, of: 'order' },
    grade: ({ said, entry }) => {
      if (said.some((word) => PART.has(word) || word.startsWith(WITHOUT))) return 0
      if (said.some((word) => WHOLE.has(word))) return 1
      const isOne = isOfDrums && entry.family.value === 'beat' && said.some(isPart)
      return isOne ? 0 : UNSAID
    },
    why: () => '',
  }
}

// --- What goes on without a beat ---------------------------------------------------------------

/** What is laid under a piece for as long as it lasts, from so many seconds on. */
const BEDS: readonly SoundFamily[] = ['ambience', 'texture', 'noise']
const LASTS = 4

/**
 * Whether a sound of the world, a texture or a noise goes on for a while. Nobody calls rain a
 * loop, and whoever looks for a loop of rain is glad of a minute of it.
 */
export const goesOnAsBed = ({ entry, goes, heard }: Card): boolean =>
  (BEDS.includes(entry.family.value) && (goes === 'on' || (heard?.seconds ?? 0) >= LASTS)) ||
  (entry.family.value === 'foley' && goes === 'on')
