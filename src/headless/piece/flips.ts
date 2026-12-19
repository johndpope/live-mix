// A setting of names, such as the kind of a filter, has nothing between two of
// them. Where it moves it flips halfway from one name to the next, so what was
// written to stop on beat 8 stops on beat 4. Whoever wrote it is told on which
// beats it flips, and what to write for the beat that was meant. The type of
// the plain filter flips nowhere: a render has it be one from start to end,
// and that is told as well.

import { type Breakpoint } from '../../core/automation/ParamLane'
import { type FieldReader } from '../fields'
import { listed } from '../names'
import { amount } from '../say'
import { type Way } from './format'
import { written } from './moving-words'
import { type Control, type Over } from './shaped'
import { onCurves } from './waves'
import { pointsOf } from './ways'

/** So many flips are told each by its beat. Of more it is told how many there are, and the first. */
const MOST_TOLD = 3
/** What is said where no beat changes it, with the effect that can do what was meant. */
const SET_ONCE =
  'does not change on a beat: "filter" has one type from the start to the end, the one that it comes to last. ' +
  'The type of "auto-filter" does, as in [[8, "Lowpass"], [8, "Highpass"]]'

/** A beat on which a setting comes to another name, by the number that has. */
interface Flip {
  readonly beat: number
  readonly value: number
}

/** Says where a setting of names flips on the way from one beat to another. What changes on its own beat needs no word. */
export function tellFlips(
  way: Way,
  { spec: { choices, min }, stands, isSetOnce }: Control,
  { what, beats, isSteady }: Over,
  path: string,
  reader: FieldReader,
): void {
  // Where nobody knows how long the piece is, something else is wrong with it.
  if (!choices || !Number.isFinite(beats)) return
  if (isSetOnce) {
    if (way.values.some((value) => value !== stands)) reader.mended(path, SET_ONCE)
    return
  }
  const points = pointsOf(way, beats)
  const ways = points.slice(1).flatMap((to, index) => {
    const from = points[index]
    const flips = to.at > from.at && to.value !== from.value && from.by !== 'steps'
    return flips ? [{ from, to }] : []
  })
  if (ways.length === 0) return

  const name = (value: number): string => choices[value - min]
  const course = points.map(({ at, ...each }) => ({ timeSec: at, ...each }))
  const flips = flipsOf(onCurves(course, 0))
  const about = isSteady ? '' : 'about '
  const all = flips.map(({ beat, value }) => `to ${name(value)} at ${about}beat ${amount(beat)}`)
  const said = all.length > MOST_TOLD ? `${all.length} times, first ${all[0]}` : listed(all)

  const [{ from, to }] = ways
  // Where no beat was written the one that is shown is a whole one, with some of the way before and behind it.
  const last = Math.round(flips[flips.length - 1].beat)
  const at = way.beats ? to.at : Math.max(1, Math.min(Math.ceil(beats) - 1, last))
  const twice = written([from, to].map(({ value }) => [at, name(value)]))
  const values = way.values.map((value, index) =>
    way.beats ? [way.beats[index], name(value)] : name(value),
  )
  const how =
    ways.length > 1
      ? `Each stands until the ${way.beats ? 'beat of the ' : ''}next with ${written({ values, curve: 'steps' })}`
      : way.beats
        ? `For beat ${amount(at)} write ${twice}`
        : `For another beat write that one twice, as in ${twice}`
  reader.mended(path, `changes ${said} of ${what}, halfway from one name to the next. ${how}`)
}

/** Where a course, whose seconds are beats here, comes halfway from one whole number to the next. */
function flipsOf(course: readonly Breakpoint[]): Flip[] {
  return course.slice(1).flatMap((to, index) => {
    const from = course[index]
    if (to.timeSec === from.timeSec) return []
    const [start, end] = [from, to].map(({ value }) => Math.round(value))
    const by = Math.sign(end - start)
    return Array.from({ length: Math.abs(end - start) }, (_, turn) => {
      const value = start + by * (turn + 1)
      const gone = (value - by / 2 - from.value) / (to.value - from.value)
      const beat = from.timeSec + (to.timeSec - from.timeSec) * gone
      return { beat: Number(beat.toFixed(2)), value }
    })
  })
}
