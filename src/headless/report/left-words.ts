// What is left of a piece, as lines in the text of a report: how far the middle
// falls between the strokes of its chords, how the kick stands over the bass, and
// what a small speaker loses. The last is told only of what it loses nearly all
// of, and what is soft on any speaker is not lost on that one. The other figures
// of it are in the report itself.

import { quoted } from '../say'
import { listedShort, short, signed } from './say'
import { FLOOR, MIDDLE } from './strength'
import { type PieceReport, type SectionReport } from './types'

/** A section is told that loses so much more of its loudness on such a speaker than the one that loses least, in dB, */
const LOST = 8
/** and a bass with so much of its power under what that plays, in per cent, where nobody plays its line higher. */
const NEARLY_ALL = 95

export function leftLines({ kickOver, sections, parts }: PieceReport): string[] {
  const holes = byName(sections, ({ hole }) => hole?.deep)
  const least = Math.min(...sections.map(lossOf))
  const lost = byName(sections, (section) => {
    const more = lossOf(section) - least
    return more >= LOST && more < Infinity ? more : undefined
  })
  const basses = parts.filter(({ low = 0, higher }) => low >= NEARLY_ALL && !higher)
  const [isOrAre, lines] = basses.length > 1 ? ['are', 'their lines'] : ['is', 'its line']
  const small = [
    ...lost.map(([name, db]) => `${name} loses ${db.toFixed(0)} dB more than the others`),
    ...(basses.length > 0
      ? [
          `${listedShort(basses.map(({ name, low }) => `${low}% of ${quoted(name)}`))} ${isOrAre} lost, with nobody who plays ${lines} higher`,
        ]
      : []),
  ]
  return [
    ...(holes.length > 0
      ? [
          `between the strokes of the chords ${MIDDLE.join(' to ')} Hz falls, in dB: ${holes
            .map(([name, db]) => `${name} ${db.toFixed(0)}`)
            .join(', ')}`,
        ]
      : []),
    ...(kickOver === undefined
      ? []
      : [
          `kick over what plays between its strokes, from ${FLOOR.join(' to ')} Hz and before the finish: ${signed(kickOver)} dB`,
        ]),
    ...(small.length > 0 ? [`on a small speaker: ${listedShort(small)}`] : []),
  ]
}

/** How much louder a section is than what such a speaker leaves of it, in dB from anywhere. Nothing is lost of silence, and nothing where that was not kept. */
const lossOf = ({ loudness, small }: SectionReport): number =>
  loudness === null || small === undefined ? Infinity : loudness - small

/** The most of a figure in each section, wherever that is played, with its name. */
function byName(
  sections: readonly SectionReport[],
  figure: (section: SectionReport) => number | undefined,
): [name: string, most: number][] {
  const most = new Map<string, number>()
  for (const section of sections) {
    const its = figure(section)
    const name = short(section.name)
    if (its !== undefined) most.set(name, Math.max(its, most.get(name) ?? its))
  }
  return [...most]
}
