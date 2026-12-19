// What a word says that is measured: how long a sound is, how loud, how bright and how fast.
// Each is told beside the others of its kind, since a long hat is shorter than a short pad. A
// word that means that and no more is met by what was measured first, and by a name where
// nothing was: a hat that is called long and is over in a quarter of a second is none, and one
// that rings for a second is, whatever it is called. What is called dusty or tight is that in
// more than a figure, and comes before what only measures so.

import { figuresOf } from './same-words'
import { type Card, COMPARED, FIGURES, shareUnder, spreadOf } from './search-card'
import { isPlain } from './search-words'
import { type LibrarySound, type SoundFamily } from './types'
import { characterOf } from './words'

/** What measures most of all as a word says comes after what is called so: the darkest pad after one that is called warm. */
const MEASURED = 0.8
/** And so much of that it counts for beside a style or a way of playing: the snappiest clap is no clap of house. */
const BESIDE_A_STYLE = 0.5
/**
 * Of two that measure nearly the same the one that is called so as well comes first. And what is
 * called so and measures otherwise is called so all the same, which is more than nothing.
 */
const [CALLED_TOO, ONLY_CALLED] = [0.1, 0.3]
/** With fewer of a kind than this nobody can say which of them are long. */
const ENOUGH = 4

/** How fast something goes round, by the words for it. Of what does not, "slow" says how it begins. */
const PACE: ReadonlyMap<string, 1 | -1> = new Map([
  ['fast', 1],
  ['slow', -1],
])

/** How a word is met by what was measured. */
export interface Measuring {
  /** How much an entry measures as the word says, from 0 to 0.8. It is 0 where nobody knows. */
  readonly grade: (card: Card) => number
  /** What one is worth at most that is called so. */
  readonly named: (card: Card) => number
  /** In words, for one that measures so: "darker than most of its kind". */
  readonly why: (card: Card) => string
}

/** A word that nothing is measured of, or that is not said of the sound itself. */
export const NOT_MEASURED: Measuring = { grade: () => 0, named: () => 1, why: () => '' }

/** One thing that is measured, and which way of it a word means. */
interface Scale {
  readonly way: 1 | -1
  readonly spread: ReadonlyMap<SoundFamily, readonly number[]>
  readonly valueOf: (card: Card) => number | null
  readonly said: string
}

const tempoOf = ({ entry, goes }: Card): number | null =>
  goes === 'round' && entry.type === 'sound' && entry.tempo ? entry.tempo.value : null

const tempos = new WeakMap<readonly LibrarySound[], Scale['spread']>()

/** The tempos of all that goes round, in order, for each family. */
function temposOf(sounds: readonly LibrarySound[]): Scale['spread'] {
  let spread = tempos.get(sounds)
  if (!spread) {
    const byFamily = new Map<SoundFamily, number[]>()
    for (const { family, loop, tempo } of sounds) {
      if (!loop.value || !tempo) continue
      const some = byFamily.get(family.value)
      if (some) some.push(tempo.value)
      else byFamily.set(family.value, [tempo.value])
    }
    for (const values of byFamily.values()) values.sort((a, b) => a - b)
    tempos.set(sounds, (spread = byFamily))
  }
  return spread
}

/**
 * How what was measured meets a word. `isStyled` says that a style or a way of playing was asked
 * for as well, and `isBeside` that the word is said of something else: the short room of a snare.
 */
export function measuring(
  word: string,
  sounds: readonly LibrarySound[],
  { isStyled = false, isBeside = false } = {},
): Measuring {
  const said = characterOf(word)
  const heard = (said.length > 0 ? said : figuresOf(word)).map(([figure, way]): Scale => ({
    ...{ way, spread: spreadOf(sounds, figure), said: COMPARED[figure][way > 0 ? 1 : 0] },
    valueOf: ({ heard: its }) => (its ? FIGURES[figure](its) : null),
  }))
  const pace = PACE.get(word)
  const going: Scale[] =
    pace === undefined
      ? []
      : [
          {
            ...{ way: pace, spread: temposOf(sounds), valueOf: tempoOf },
            said: pace > 0 ? 'faster' : 'slower',
          },
        ]
  if (heard.length + going.length === 0) return NOT_MEASURED
  const isOnly = isPlain(word)
  const scalesFor = (card: Card): readonly Scale[] =>
    going.length > 0 && tempoOf(card) !== null ? going : heard
  const share = (card: Card): number => {
    const scales = scalesFor(card)
    const total = scales.reduce((sum, { way, spread, valueOf }) => {
      const [value, kind] = [valueOf(card), spread.get(card.entry.family.value)]
      if (value === null || !kind) return sum
      const under = shareUnder(kind, value)
      return sum + Math.max(0, 2 * (way > 0 ? under : 1 - under) - 1)
    }, 0)
    return scales.length === 0 ? 0 : total / scales.length
  }
  const isKnown = (card: Card): boolean =>
    scalesFor(card).some(({ spread, valueOf }) => {
      const kind = spread.get(card.entry.family.value)
      return valueOf(card) !== null && kind !== undefined && kind.length >= ENOUGH
    })
  const most = MEASURED * (isStyled && !isOnly ? BESIDE_A_STYLE : 1)
  return {
    grade: (card) => most * share(card),
    named: (card) => {
      if (!isOnly || isBeside || !isKnown(card)) return 1
      return Math.max(ONLY_CALLED, most * share(card) + CALLED_TOO)
    },
    why: (card) =>
      scalesFor(card)
        .map((scale) => scale.said)
        .join(' and '),
  }
}
