// What a report says of a pedal, for whoever cannot hear it: on which beats of
// each section it comes up.

import { pedalIn } from '../piece/pedal'
import { type PlayedPart } from '../piece/perform'
import { type Timeline } from '../piece/timeline'
import { playsIn } from './notes'
import { listedShort, rounded } from './say'
import { type PartOutline, type PedalOutline } from './types'

/** From so many times on, a pedal that comes up evenly is said to. */
const EVENLY = 3
const NEAR = 1e-3

/** Where the pedal of a part comes up in each section that it is used in, the first time that is played. */
export function whereUp(
  { part, notes, pedal: foot }: PlayedPart,
  timeline: Timeline,
): Pick<PartOutline, 'pedal'> {
  if (!foot) return {}
  const moment = (sec: number): number => Math.round(sec / NEAR)
  // It goes with the hand, and is told by the beat that this is written on.
  const struck = new Map(notes.map(({ atSec, beat }) => [moment(atSec), beat]))
  const ups = foot
    .filter(({ depth }) => depth === 0)
    .map(({ atSec }) => struck.get(moment(atSec)) ?? timeline.beatAt(atSec))
  const pedal = timeline.places
    .filter(({ section, round }) => round === 0 && pedalIn(part, section) && playsIn(part, section))
    .map(({ section, beat, beats }) => ({
      ...{ section: section.name, beats: rounded(beats, 2) },
      changes: ups.map((up) => rounded(up - beat, 2)).filter((up) => up >= 0 && up < beats),
    }))
  return pedal.length > 0 ? { pedal } : {}
}

/** The same in words, for sections that go alike together: `up every 4 beats in A and C, never up in B`. */
export function pedalSaid(pedal: readonly PedalOutline[]): string {
  const sections = new Map<string, string[]>()
  for (const each of pedal) {
    const often = oftenSaid(each)
    sections.set(often, [...(sections.get(often) ?? []), each.section])
  }
  return [...sections].map(([often, names]) => `${often} in ${listedShort(names)}`).join(', ')
}

function oftenSaid({ beats, changes }: PedalOutline): string {
  if (changes.length === 0) return 'never up'
  const [first, second] = changes
  const each = second - first
  // It is so only where that goes on to the end.
  const isEven =
    changes.every((beat, i) => Math.abs(beat - i * each) < 0.02) &&
    changes.length * each > beats - 0.02
  if (changes.length >= EVENLY && isEven) return `up every ${each === 1 ? 'beat' : `${each} beats`}`
  return `up on ${changes.length === 1 ? 'beat' : 'beats'} ${listedShort(changes.map(String), 8)}`
}
