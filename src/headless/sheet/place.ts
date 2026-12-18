// Where something that is heard at a second of a piece lies in it.

import { type PlacedSection, type Timeline } from '../piece/timeline'
import { type SheetPlace, type SheetSection } from './types'

/** The place of what is heard from a second on. In a piece that loops, what begins after the end is heard at the start. */
export function placeIn(timeline: Timeline, asked: number, durSec: number): SheetPlace {
  const isOver = timeline.loop && asked >= timeline.seconds
  const atSec = isOver ? asked - timeline.seconds : asked
  const beat = timeline.beatAt(atSec)
  return { beat, beats: timeline.beatAt(atSec + durSec) - beat, atSec, durSec }
}

/** What a bar can be counted in where nobody says, the longest first. */
const COUNTED_IN = [4, 8, 16, 32]

/** How bars of so many beats are written: 6 and 8 for 6/8. Undefined for those that are no number of notes. */
export function meterOf({
  beatsPerBar,
  countedIn = COUNTED_IN[0],
}: Pick<SheetSection, 'beatsPerBar' | 'countedIn'>): [count: number, note: number] | undefined {
  const count = (note: number): number => (beatsPerBar * note) / 4
  const note = [countedIn, ...COUNTED_IN].find((each) => Number.isInteger(count(each)))
  return note === undefined ? undefined : [count(note), note]
}

/** The section that a beat of the piece is in: the first for a pickup, and the last for what rings past the end. */
export const sectionAt = ({ places }: Timeline, beat: number): PlacedSection | undefined =>
  places.filter((place) => place.beat <= beat + 1e-6).at(-1) ?? places[0]
