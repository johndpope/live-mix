// What is said of parts that are covered by others: where, how much of them
// is left, what it is lost to, and the change that uncovers them.

import { counted, quoted } from '../say'
import { hiddenWhere, type HiddenIn, type HiddenWhere, IN_A_ROW } from './covered'
import { type Crowd } from './crowd'
import { type HeardPiece, LOOK_SEC } from './heard'
import { type Close, type Found, joined, type Spot, type Wrong } from './moments'
import { hertz, listedShort, percent, rounded } from './say'
import { type Problem } from './types'
import { uncovering } from './uncover'

/** The parts that are hidden for longer than a bar, but for those that were told of already. */
export function hiddenParts(heard: HeardPiece, told: ReadonlySet<string>): Wrong[] {
  const { crowds, masking } = heard
  const all = masking.parts.map((rows, index) =>
    told.has(rows.part.part.name)
      ? { hidden: [], single: [], fading: [], hardly: [] }
      : hiddenWhere(heard, index),
  )
  const tell = <Its>(
    which: keyof HiddenWhere,
    said: (heard: HeardPiece, index: number, hidden: readonly HiddenIn[]) => Its,
    ...done: readonly ToldIn[]
  ): Found<Its>[] =>
    all.flatMap((each, index) => {
      const hidden = each[which].filter(({ section }) =>
        done.every((toldIn) => !toldIn.get(section.name)?.has(index)),
      )
      for (const { section, voice } of hidden) {
        for (const toldIn of done) for (const one of voice) toldIn.get(section.name)?.add(one)
      }
      return hidden.length > 0 ? [{ its: said(heard, index, hidden), where: spotsIn(hidden) }] : []
    })
  const [long, short, slow] = [noneOf(crowds), noneOf(crowds), noneOf(crowds)]
  const problems = tell('hidden', hiddenSaid, long)
  // Where some bars in a row were told of, one by itself still is. That hardly enough is left is not.
  const near = [
    ...tell('single', singleSaid, short),
    ...tell('fading', fadingSaid, slow),
    ...tell('hardly', hardlySaid, long, short, slow),
  ]
  return [...problems, ...near.map((each) => ({ ...each, near: true }) as const)]
}

/** The parts that were told of, by section. What goes along with one of them was told with it. */
type ToldIn = ReadonlyMap<string, Set<number>>

const noneOf = (crowds: readonly Crowd[]): ToldIn =>
  new Map(crowds.map(({ section }) => [section.name, new Set<number>()]))

/** The section in which least of a part is left, beside what has to be. */
const worstIn = (hidden: readonly HiddenIn[]): HiddenIn =>
  hidden.reduce((one, each) => (each.share / each.least < one.share / one.least ? each : one))

const spotsIn = (hidden: readonly HiddenIn[]): Spot[] =>
  joined(hidden.flatMap(({ bars }) => bars).map((bar) => ({ ...bar, weight: 1 - bar.left })))

/** `A`, or `2 bars of A`. */
const placeSaid = ({ section, some }: HiddenIn): string =>
  some === undefined ? section.name : `${counted(some, 'bar')} of ${section.name}`

/** A part and what hides it most, by their names. */
const bothOf = ({ masking }: HeardPiece, index: number, { voice, stretches }: HiddenIn) => {
  const loss = masking.lossOf(voice, stretches)
  const { name } = masking.parts[index].part.part
  return { loss, parts: [name, ...(loss ? [loss.to.part.part.name] : [])] }
}

function hiddenSaid(heard: HeardPiece, index: number, hidden: readonly HiddenIn[]): Problem {
  const { parts } = heard.masking
  const worst = worstIn(hidden)
  const along = worst.voice.filter((each) => each !== index)
  const names = along.map((each) => quoted(parts[each].part.part.name))
  const { loss, parts: both } = bothOf(heard, index, worst)
  const to = loss ? `, most of it lost to ${quoted(both[1])} ${hertz(loss.between)}` : ''
  return {
    code: 'hidden_part',
    said: `${quoted(both[0])}${names.length > 0 ? `, with ${listedShort(names)} along,` : ''} is covered in ${listedShort(hidden.map(placeSaid))}: ${percent(worst.share)} of its loudness is left beside the rest, where ${percent(worst.least)} is the least${to}`,
    parts: both,
    sections: hidden.map(({ section }) => section.name),
    ...{ measured: rounded(worst.share, 3), wanted: rounded(worst.least, 3) },
    ...uncovering(heard, parts[index], loss?.to, hidden),
  }
}

/** A part that is covered for a bar here and there. */
function singleSaid(heard: HeardPiece, index: number, near: readonly HiddenIn[]): Close {
  const worst = worstIn(near)
  const { parts } = bothOf(heard, index, worst)
  const isOne = near.length === 1 && worst.some === 1
  const where = isOne
    ? `for one bar of ${worst.section.name}`
    : `in ${listedShort(near.map(placeSaid))}, each time for a moment`
  return {
    code: 'hidden_part',
    said: `${quoted(parts[0])} is covered ${where}: ${percent(worst.share)} of its loudness is left there, where ${percent(worst.least)} is the least. It is a problem once it lasts for ${IN_A_ROW} bars and for ${LOOK_SEC} seconds`,
    parts,
  }
}

/** A part that cannot be heard yet where it comes in, or not any more where it dies away. */
function fadingSaid(heard: HeardPiece, index: number, near: readonly HiddenIn[]): Close {
  const worst = worstIn(near)
  const { parts } = bothOf(heard, index, worst)
  return {
    code: 'hidden_part',
    said: `${quoted(parts[0])} is covered in ${listedShort(near.map(placeSaid))} while it comes in or dies away there: ${percent(worst.share)} of its loudness is left, where ${percent(worst.least)} is the least. It is a problem where it stays down for ${IN_A_ROW} bars and for ${LOOK_SEC} seconds`,
    parts,
  }
}

/** A part of which little more is left in a section than has to be. */
function hardlySaid(heard: HeardPiece, index: number, near: readonly HiddenIn[]): Close {
  const worst = worstIn(near)
  const { parts } = bothOf(heard, index, worst)
  return {
    code: 'hidden_part',
    said: `${percent(worst.share)} of the loudness of ${quoted(parts[0])} is left beside the rest in ${listedShort(near.map(placeSaid))}, and under ${percent(worst.least)} it is covered`,
    parts,
  }
}
