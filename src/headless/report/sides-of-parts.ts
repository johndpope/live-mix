// What each part of a piece has on its left and on its right in the file, for
// when the whole of it lies on one side. It is measured of the parts as they
// were rendered, with the gain and the `pan` that each has in every tenth of a
// second, so nothing is rendered again and another `pan` can be tried on it.

import { type PlanarAudio } from '../../core/render/encode'
import { type PiecePart } from '../piece/format'
import { valueOver } from '../piece/lanes'
import { HOP_SEC } from '../piece/series'
import { type HeardPiece } from './heard'

/** A part in each tenth of a second before its `pan` and as loud as it is in the file, as power. */
export interface Standing {
  readonly part: PiecePart
  readonly left: Float64Array
  readonly right: Float64Array
  /** What both sides have in common. */
  readonly common: Float64Array
  /** Its `pan` there, and whether that moves. */
  readonly panAt: (row: number) => number
  readonly isMoved: boolean
}

/** What comes out of each side over all of a piece, and what both have in common. */
export interface Sides {
  readonly left: number
  readonly right: number
  readonly common: number
}

/** Every part of a piece. What one plays several times is measured once. */
export function standingIn({ masking, rendered: { prepared } }: HeardPiece): Standing[] {
  const { courses, lap, sampleRate } = prepared
  const lapSec = lap === undefined ? undefined : lap / sampleRate
  return masking.parts.map(({ part: { part, sounds }, power: { length }, gainAt }) => {
    const [left, right, common] = [0, 1, 2].map(() => new Float64Array(length))
    const measured = new Map<PlanarAudio, readonly Float64Array[]>()
    for (const { at, made } of sounds) {
      const its = measured.get(made.audio) ?? tenthsOf(made.audio)
      measured.set(made.audio, its)
      const start = Math.round(at / sampleRate / HOP_SEC)
      for (let n = 0; n < its[0].length; n += 1) {
        const row = lap === undefined ? start + n : (start + n) % length
        if (row >= length) break
        const gain = gainAt(row)
        left[row] += its[0][n] * gain
        right[row] += its[1][n] * gain
        common[row] += its[2][n] * gain
      }
    }
    const panned = valueOver(courses, { kind: 'pan', of: part.name }, part.pan, lapSec)
    return {
      ...{ part, left, right, common, panAt: (row) => panned((row + 0.5) * HOP_SEC) },
      isMoved: courses.some(({ target }) => target.kind === 'pan' && target.of === part.name),
    }
  })
}

/** What a sound has in each tenth of a second on its left, on its right and in common. */
function tenthsOf({ channels: [left, right], sampleRate }: PlanarAudio): Float64Array[] {
  const hop = Math.round(HOP_SEC * sampleRate)
  const sums = [0, 1, 2].map(() => new Float64Array(Math.ceil(left.length / hop)))
  for (let at = 0; at < left.length; at += 1) {
    const row = Math.floor(at / hop)
    sums[0][row] += left[at] * left[at]
    sums[1][row] += right[at] * right[at]
    sums[2][row] += left[at] * right[at]
  }
  return sums
}

/** What comes out of each side of a part with such a `pan`. A strip hands what it takes from one side to the other. */
export function through({ left, right, common }: Standing, panAt: Standing['panAt']): Sides {
  const sum = { left: 0, right: 0, common: 0 }
  for (let row = 0; row < left.length; row += 1) {
    const pan = panAt(row)
    const turned = (Math.abs(pan) * Math.PI) / 2
    const [stays, goes] = [Math.cos(turned), Math.sin(turned)]
    const [from, to] = pan < 0 ? [right[row], left[row]] : [left[row], right[row]]
    const [less, more] = [stays ** 2 * from, to + 2 * goes * common[row] + goes ** 2 * from]
    sum.left += pan < 0 ? more : less
    sum.right += pan < 0 ? less : more
    sum.common += stays * (common[row] + goes * from)
  }
  return sum
}

/** Where a part stands over all of a piece, by where it is while it is loud. */
export function meanPan({ left, right, panAt }: Standing): number {
  let [sum, all] = [0, 0]
  for (let row = 0; row < left.length; row += 1) {
    const power = left[row] + right[row]
    sum += power * panAt(row)
    all += power
  }
  return all > 0 ? sum / all : 0
}

/** One part beside the others in two sums that ought to be about as large. */
export interface Share {
  readonly its: Standing
  /** What it adds to the larger one and to the smaller one, and to either once it is put right. */
  readonly more: number
  readonly less: number
  readonly even: number
}

export const dbOver = (more: number, less: number): number => 10 * Math.log10(more / less)

/**
 * The parts that make one sum so much larger than the other, the one that does
 * so the most first, and no more of them than it takes to bring both within
 * `near` dB. Where each one is `far` off by itself it is all of them. None where
 * the parts together do not make it `least` dB larger: then something does that
 * is done to all of them.
 */
export function makersOf(
  parts: readonly Share[],
  least: number,
  near: number,
  far: number,
): Standing[] {
  let more = parts.reduce((sum, each) => sum + each.more, 0)
  let less = parts.reduce((sum, each) => sum + each.less, 0)
  if (!(dbOver(more, less) >= least)) return []
  const makers: Standing[] = []
  const sounding = parts.filter((each) => each.more + each.less > 0)
  const isAll = sounding.every((each) => dbOver(each.more, each.less) >= far)
  for (const each of sounding.sort((a, b) => b.more - b.less - (a.more - a.less))) {
    if (!isAll && (dbOver(more, less) <= near || each.more <= each.less)) break
    more += each.even - each.more
    less += each.even - each.less
    makers.push(each.its)
  }
  return makers
}
