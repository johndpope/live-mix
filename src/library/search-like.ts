// The wish for a sound that is like another: how far two of them are apart in what was
// measured, and whether they are of one kind.

import { type Card } from './search-card'
import { type Wish } from './search-wish'
import { type HeardSound } from './types'

/** How far two sounds are apart in what was measured: 0 for the same, about 1 for a plain difference. */
function apart(a: HeardSound, b: HeardSound): number {
  const octaves = (x: number, y: number, least: number) =>
    Math.log2(Math.max(x, least) / Math.max(y, least))
  // The higher key of one instrument is the brighter one, by about as much as it is higher.
  const keys = a.pitch && b.pitch ? (a.pitch.value - b.pitch.value) / 12 : 0
  const shares = a.shares.reduce((sum, share, i) => sum + Math.abs(share - b.shares[i]), 0)
  return (
    0.5 * Math.abs(octaves(a.brightnessHz ?? 0, b.brightnessHz ?? 0, 20) - keys) +
    1.5 * shares +
    Math.abs(a.tonal - b.tonal) +
    0.2 * Math.abs(octaves(a.attackSec, b.attackSec, 0.001)) +
    0.3 * Math.abs(octaves(a.tailSec, b.tailSec, 0.01)) +
    0.3 * Math.abs(octaves(a.seconds, b.seconds, 0.01))
  )
}

export function likeWish(model: Card): Wish {
  const isRound = ({ goes }: Card): boolean => goes === 'round'
  return {
    // It says more of what is wanted than any one word beside it.
    ...{ weight: 2, of: 'thing' },
    grade: (card) => {
      if (!card.heard || !model.heard) return 0
      const off = apart(card.heard, model.heard) + (isRound(card) === isRound(model) ? 0 : 1)
      return 0.5 / (1 + off) + (card.entry.family.value === model.entry.family.value ? 0.5 : 0)
    },
    why: () => `measures like ${model.entry.name}`,
  }
}
