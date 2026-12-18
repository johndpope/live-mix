// How hard the strokes of a figure are struck beside each other. What goes round
// with the drums is to come the same each time, so nothing is said of a part that
// is struck the same in every round, and nothing of one that is louder in one
// section than in another. But within a round some strokes can lead and others
// answer. Where nobody wrote any of that, all of them are alike. A feel moves how
// hard each is struck a little from round to round, so a stroke counts as hard as
// it is struck in the middle of all the times it comes.

import { depthOf } from '../piece/depth'
import { type PlayedPart } from '../piece/perform'
import { type Timeline } from '../piece/timeline'
import { median } from './median'
import { isPiece } from './notes'
import { type FigureOutline } from './types'

/** A figure has so many strokes in each of its bars, and is played in so many bars, before all of them can be called alike. */
const STROKES = 3
const BARS = 8
/** They are where the hardest of them is less than so many dB louder than the softest. */
const ALIKE = 1.5
/** What a hand performs is louder by about so much for each of 127 that it is struck harder. */
const BY_HAND = 0.3
const HARDEST = 127
/** A stroke belongs to the figure where it comes in so much of its rounds. */
const COMES = 0.5
/** So many steps of a beat tell sixteenths and thirds apart. */
const STEPS = 12

/** How many strokes the figure of a part has, where all of them are struck about as hard. Undefined where they are not, and where they are too few. */
export function alikeIn(
  played: PlayedPart,
  { bars }: FigureOutline,
  timeline: Timeline,
): number | undefined {
  const strokes = new Map<string, Map<string, number>>()
  const [rounds, struck] = [new Set<string>(), new Set<number>()]
  for (const note of played.notes) {
    const { bar, beat } = timeline.barAt(note.beat + 0.5 / STEPS)
    const place = timeline.places.filter((each) => each.bar <= bar).length - 1
    // A pickup lies before the first of them.
    if (isPiece(note) || place < 0) continue
    const inPlace = bar - timeline.places[place].bar
    const stroke = `${inPlace % bars}:${Math.floor((beat - 1) * STEPS)}`
    const round = `${place}:${Math.floor(inPlace / bars)}`
    const times = strokes.get(stroke) ?? new Map<string, number>()
    strokes.set(stroke, times.set(round, Math.max(note.gain, times.get(round) ?? 0)))
    rounds.add(round)
    struck.add(bar)
  }
  const its = [...strokes.values()].filter(({ size }) => size >= COMES * rounds.size)
  if (struck.size < BARS || its.length < STROKES * bars) return undefined
  const hard = its.map((times) => median([...times.values()])).sort((a, b) => a - b)
  const [softest, hardest] = [hard[0], hard[hard.length - 1]]
  const apart =
    depthOf(played) > 0
      ? BY_HAND * HARDEST * (hardest - softest)
      : 20 * Math.log10(hardest / softest)
  return apart < ALIKE ? its.length : undefined
}
