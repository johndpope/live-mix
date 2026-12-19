// Notes as an exact list: what a text of notes cannot say, or what comes from
// something that counts for itself.

import { nearestNames } from '../names'
import { amount, counted, quoted, shown } from '../say'
import { Findings, JUST_BEFORE, MOST_NOTES, NEAR } from './bars'
import { noNote, readLevel } from './note-text'
import { nearestPitches, readPitch } from './pitch'
import { type BarShape, type BeatNote, type Reading, VELOCITY } from './types'

const FIELDS = ['at', 'beats', 'note', 'velocity']

/** What an entry of a list says, by the names of its fields. Nothing when it is no entry. */
function fieldsOf(entry: unknown): Record<string, unknown> | undefined {
  if (!Array.isArray(entry)) {
    return typeof entry === 'object' && entry !== null ? { ...entry } : undefined
  }
  if (entry.length < 3 || entry.length > 4) return undefined
  return Object.fromEntries(entry.map((value, i) => [FIELDS[i], value]))
}

const isShare = (level: unknown): boolean => typeof level === 'number' && level > 0 && level < 1

/**
 * The notes of a section as an exact list, each `[at, beats, note, velocity]`
 * or an object of those names. It is played once, and a note may ring past
 * the section's end.
 */
export function readNoteList(list: unknown, shape: BarShape): Reading<BeatNote[]> {
  const found = new Findings()
  const value: BeatNote[] = []
  const example = '[[0, 1, "C4"], [1, 0.5, "E4", 80]]'
  if (!Array.isArray(list) || list.length > MOST_NOTES) {
    const most = Array.isArray(list) ? ` of ${MOST_NOTES} notes at most` : ' of notes'
    found.wrong(`${shown(list)} stands where a list${most} should, as in ${example}`)
    return { value, issues: found.list() }
  }
  if (list.length === 0) found.mended('holds no notes, so nothing is played')
  const entries = list.map(fieldsOf)
  // JSON writes 1.0 as 1: beside a level of 0.8 it is full, and alone the softest there is.
  const share = entries.find((entry) => isShare(entry?.velocity))?.velocity
  if (share !== undefined) {
    found.mended(`a velocity of ${shown(share)} was read as a share of full: it goes from 1 to 127`)
  } else if (entries.some((entry) => entry?.velocity === 1)) {
    found.mended('a velocity of 1 was read as the softest there is, 1 of 127: for full write 127')
  }
  const first = 0 - (shape.pickup ?? 0)
  const end = shape.bars * shape.beatsPerBar
  let brought = 0

  entries.forEach((entry, index) => {
    let right = true
    const wrong = (message: string, near?: () => readonly string[]): void => {
      right = false
      found.wrong(`entry ${index + 1}: ${message}`, undefined, near)
    }
    if (!entry) {
      wrong(`is ${shown(list[index])}, where a note should be, as in ${example}`)
      return
    }
    const { at, beats, note, velocity, ...others } = entry
    for (const key of Object.keys(others)) {
      wrong(`has ${quoted(key)}, and takes at, beats, note and velocity`, () =>
        nearestNames(key, FIELDS),
      )
    }
    if (typeof at !== 'number' || !Number.isFinite(at)) {
      wrong(`begins at ${shown(at)}, where the beats from the start of the section should be`)
    } else if (at < first - NEAR && at <= first - JUST_BEFORE) {
      wrong(`begins at beat ${amount(at)}, before the section and its pickup`)
    } else if (at >= end - NEAR) {
      wrong(`begins at beat ${amount(at)}, and the section ends at ${amount(end)}, counted from 0`)
    }
    if (typeof beats !== 'number' || !(beats > 0 && Number.isFinite(beats))) {
      wrong(`lasts ${shown(beats)}, where a number of beats over 0 should be`)
    }
    const word = typeof note === 'number' ? String(note) : note
    const pitch = typeof word === 'string' ? readPitch(word) : undefined
    if (typeof word !== 'string') {
      wrong(`plays ${shown(note)}, where a note should be, as in "C4" or 60`)
    } else if (pitch === undefined) wrong(noNote(word), () => nearestPitches(word))
    let level: number | undefined = VELOCITY.plain
    if (velocity !== undefined) {
      const full = share !== undefined && Number(velocity) <= 1
      level = typeof velocity === 'number' ? readLevel(velocity, full) : undefined
    }
    if (level === undefined) {
      wrong(`has a velocity of ${shown(velocity)}, where a whole number from 1 to 127 should be`)
    }
    if (!right || pitch === undefined || level === undefined) return
    const isBefore = Number(at) < first - NEAR
    if (isBefore) brought += 1
    const beat = isBefore ? first : Number(at)
    value.push({ beat, beats: Number(beats), note: pitch, velocity: level })
  })
  if (brought > 0) {
    const what = `what begins less than ${JUST_BEFORE} beats before the section`
    found.mended(`${what} was taken to begin with it: ${counted(brought, 'note')}`)
  }
  return { value: value.sort((a, b) => a.beat - b.beat), issues: found.list() }
}
