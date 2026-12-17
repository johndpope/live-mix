// How sure a whole is, when each of its parts says how sure it is of itself.

import { type Playing, type StrokeHeard } from './types'

/** Anything that sounds for a while and is more or less sure. */
interface Sure {
  readonly atSec: number
  readonly endSec: number
  readonly sure: number
}

/** How likely something is, from the log of its odds. */
export const likely = (odds: number): number => 1 / (1 + Math.exp(-odds))

/** How sure it is which of two things is so, from the log of the odds of them. */
export const oddsSure = (odds: number): number => likely(Math.abs(odds))

/** How sure some things are together, each for as long as it lasts; 0 where there are none. */
export function meanSure(things: readonly Sure[]): number {
  let sum = 0
  let all = 0
  for (const { atSec, endSec, sure } of things) {
    sum += (endSec - atSec) * sure
    all += endSec - atSec
  }
  return all > 0 ? sum / all : 0
}

/** How sure some strokes are together. What is struck counts once, however long it rings. */
export const strokesSure = (strokes: readonly StrokeHeard[]): number =>
  strokes.reduce((sum, { sure }) => sum + sure, 0) / Math.max(1, strokes.length)

/** A kind that is less sure than this by itself is named as not clear: all that is said rests on it. */
const CLEAR_KIND = 0.9
/** Notes under drums that are less sure than this together may be none. */
const CLEAR_UNDER = 0.65

/**
 * What of the kind is not clear. How sure a playing is holds both how sure its
 * kind is and how sure its notes, its chords or its strokes are, so what these
 * do not account for is a doubt of the kind.
 */
export function kindInDoubt({ kind, sure, notes, chords, strokes }: Playing): string[] {
  const its = { line: notes, chords, strokes: [], nothing: [] }[kind]
  const own = kind === 'strokes' ? strokesSure(strokes) : meanSure(its)
  const doubts: string[] = []
  if (its.length > 0 && strokes.length > 0 && own < CLEAR_UNDER) {
    doubts.push('whether there are notes under the drums, or only the tones of these')
  }
  if (sure >= CLEAR_KIND * own) return doubts
  switch (kind) {
    case 'line':
      return [...doubts, 'whether this is one line, or chords that are broken into their notes']
    case 'chords':
      return [...doubts, 'whether these are chords, or one line whose notes ring on']
    case 'strokes':
      return ['whether there are notes under them as well']
    case 'nothing':
      return []
  }
}
