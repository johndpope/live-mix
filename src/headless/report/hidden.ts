// What is said of parts that are covered by others: where, how much of them
// is left, what it is lost to, and the change that uncovers them.

import { counted, quoted } from '../say'
import { hiddenWhere, type HiddenIn, type HiddenWhere, IN_A_ROW } from './covered'
import { barsAtWork, type HeardPiece, LOOK_SEC } from './heard'
import { type Close, type Found, joined, type Spot, type Wrong } from './moments'
import { hertz, listedShort, percent, rounded } from './say'
import { type Problem } from './types'
import { uncovering } from './uncover'

/** The parts that are hidden for longer than a bar, but for those that were told of already. */
export function hiddenParts(heard: HeardPiece, told: ReadonlySet<string>): Wrong[] {
  const { parts } = heard.masking
  const all = parts.map((rows, index) =>
    told.has(rows.part.part.name) ? undefined : hiddenWhere(heard, index),
  )
  // For each part the bars in which it was told of, by their numbers. What goes along with another
  // is told with it there.
  const done = parts.map(() => new Set<number>())
  const tell = <Its>(
    which: keyof HiddenWhere,
    said: (heard: HeardPiece, index: number, hidden: readonly HiddenIn[]) => Its,
  ): Found<Its>[] =>
    all.flatMap((each, index) => {
      const hidden = each?.[which](done[index]) ?? []
      if (hidden.length === 0) return []
      for (const { voice, bars } of hidden) {
        for (const one of voice) for (const { number } of bars) done[one].add(number)
      }
      return [{ its: said(heard, index, hidden), where: spotsIn(hidden) }]
    })
  const problems = tell('hidden', hiddenSaid)
  const near = [
    ...tell('single', singleSaid),
    ...tell('fading', fadingSaid),
    ...tell('hardly', hardlySaid),
  ]
  return [...problems, ...near.map((each) => ({ ...each, near: true }) as const)]
}

/** The section in which least of a part is left, beside what has to be. */
const worstIn = (hidden: readonly HiddenIn[]): HiddenIn =>
  hidden.reduce((one, each) => (each.share / each.least < one.share / one.least ? each : one))

const spotsIn = (hidden: readonly HiddenIn[]): Spot[] =>
  joined(hidden.flatMap(({ bars }) => bars).map((bar) => ({ ...bar, weight: 1 - bar.left })))

/** `A`, or `2 bars of A`. */
const placeSaid = ({ section, some }: HiddenIn): string =>
  some === undefined ? section.name : `${counted(some, 'bar')} of ${section.name}`

/** Those that go along with a part and do something where it is hidden, by their names. */
function alongWith(heard: HeardPiece, index: number, { voice, bars }: HiddenIn): string[] {
  const meant = new Set(bars.map(({ number }) => number))
  return voice
    .filter((each) => each !== index)
    .map((each) => heard.masking.parts[each])
    .filter((rows) => barsAtWork(heard, rows).some(({ number }) => meant.has(number)))
    .map(({ part: { part } }) => quoted(part.name))
}

/** A part and what hides it most, by their names. */
const bothOf = ({ masking }: HeardPiece, index: number, { voice, stretches }: HiddenIn) => {
  const loss = masking.lossOf(voice, stretches)
  const { name } = masking.parts[index].part.part
  return { loss, parts: [name, ...(loss ? [loss.to.part.part.name] : [])] }
}

function hiddenSaid(heard: HeardPiece, index: number, hidden: readonly HiddenIn[]): Problem {
  const { parts } = heard.masking
  const worst = worstIn(hidden)
  const names = alongWith(heard, index, worst)
  const { loss, parts: both } = bothOf(heard, index, worst)
  const to = loss ? `, most of it lost to ${quoted(both[1])} ${hertz(loss.between)}` : ''
  return {
    code: 'hidden_part',
    said: `${quoted(both[0])}${names.length > 0 ? `, with ${listedShort(names)} along,` : ''} is covered in ${listedShort(hidden.map(placeSaid))}: ${percent(worst.share)} of its loudness is left beside the rest, where ${percent(worst.least)} is the least${to}`,
    parts: both,
    sections: hidden.map(({ section }) => section.name),
    ...{ measured: rounded(worst.share, 3), wanted: rounded(worst.least, 3) },
    ...(hidden.length > 1 && {
      bySection: hidden.map(({ section, share, least }) => ({
        ...{ section: section.name, measured: rounded(share, 3) },
        ...(least !== worst.least && { wanted: rounded(least, 3) }),
      })),
    }),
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
