// What a report did not look at. It says nothing of that by itself, and to say
// nothing reads like a yes.

import { type PlayedPart } from '../piece/perform'
import { groupOf } from '../piece/roles'
import { quoted } from '../say'
import { isPiece } from './notes'
import { listedShort, short } from './say'
import { type Report, type WholeReport } from './types'

/**
 * What can be left unlooked at, and what each of them means. Nothing here
 * measures it, or only what its sentence names. A person hears it all the
 * same, so what they complain of can be given under one of these, and the
 * score says which would have caught most.
 */
export const UNSEEN = {
  recorded_notes:
    'What is played in a recording could not be made out, so its notes were held against nothing.',
  timing: 'Whether what is struck comes in time was measured only of a recording beside a drum.',
  one_speaker:
    'What is left of it where both sides come out of one speaker was not measured, but for the tones of its parts.',
  rooms:
    'Whether the rooms its recordings were made in go with each other and with the rest was not measured.',
  hit_pitch:
    'Whether its drums and its hits are in tune with the rest was not measured, but for one whose tone rubs with another, and a low one that rings on outside the key.',
  material:
    'Whether its recordings are good ones, with no clicks and no wrong cuts in them, was not measured. Only a tick that comes back at one pitch and a noise that never stops were looked for.',
} as const

export type UnseenCode = keyof typeof UNSEEN

/** Something that was not looked at. */
export interface Unseen {
  readonly code: UnseenCode
  /** The parts it is true of, where it is not true of all. */
  readonly parts?: readonly string[]
}

/** How many parts the text names, and one more where that is all of them. */
const NAMED = 3

/** Whether a recording sounds in a part: by itself, or on the keys of an instrument. */
const isRecorded = ({ part: { sound } }: PlayedPart): boolean =>
  sound.plays.kind === 'recording' || sound.plays.zones !== undefined

const isDrum = ({ part: { role } }: PlayedPart): boolean => groupOf(role) === 'drums'

/** Whether something is struck in a part: a note that is written, or what a loop has hits of. */
const isStruck = ({ notes, part: { sound } }: PlayedPart): boolean =>
  notes.length > 0 ||
  (sound.plays.kind === 'recording' &&
    typeof sound.plays.loop === 'object' &&
    sound.plays.loop.hits)

/**
 * Whether notes can sound in a part that the document does not have. They do in
 * a loop, in a piece that is cut out of a recording, and in a recording whose
 * note nobody knows. A drum that is struck is as it is written.
 */
function hasUnread(its: PlayedPart): boolean {
  const { plays } = its.part.sound
  if (plays.kind !== 'recording') return false
  return (
    plays.loop !== undefined || its.notes.some(isPiece) || (plays.note === null && !isDrum(its))
  )
}

/** What was not looked at in a piece, of the parts that play in it. Those that are `read` are the ones in which tones were heard. */
export function unseenOf(
  parts: readonly PlayedPart[],
  { loudness, width }: Pick<WholeReport, 'loudness' | 'width'>,
  read: ReadonlySet<string>,
): Unseen[] {
  // One in which nothing is heard has that to answer first.
  if (loudness === null) return []
  const where = (code: UnseenCode, holds: boolean, of?: readonly PlayedPart[]): Unseen[] =>
    holds ? [{ code, ...(of && { parts: of.map(({ part }) => part.name) }) }] : []
  const unread = parts.filter((its) => hasUnread(its) && !read.has(its.part.name))
  const recorded = parts.filter(isRecorded)
  const hits = parts.filter((its) => isDrum(its) || its.part.role === 'effect')
  return [
    ...where('recorded_notes', unread.length > 0, unread),
    ...where('timing', parts.some(isStruck)),
    ...where('one_speaker', width !== null),
    ...where('rooms', recorded.length > 0 && parts.length > 1, recorded),
    ...where('hit_pitch', hits.length > 0 && hits.length < parts.length, hits),
    ...where('material', recorded.length > 0, recorded),
  ]
}

/** What is told of a person's own words on something they heard. */
export interface HeardOf {
  /** What they said of this very sound. It is told last, and nobody is asked to listen then. */
  readonly heard?: string
  /**
   * Of whose notes they said that they fit or do not fit, where those are in a
   * recording: a part each time, and all of them where it is no such part.
   */
  readonly saidOfNotes?: readonly (string | undefined)[]
}

/**
 * What was not looked at, in the words of a report: the notes that could not be
 * read, because a model can ask about those. It asks nobody who heard the piece,
 * and leaves out a part whose notes they spoke of. Nobody can say it of a part
 * that is not heard, and the report has a problem with that. One or another of
 * the rest is true of nearly every piece, and a line that is always there is not
 * read.
 */
export function unseenLines(
  { unseen = [], problems }: Report,
  { heard, saidOfNotes = [] }: HeardOf = {},
): readonly string[] {
  const silent = problems.flatMap((its) => (its.code === 'silent_part' ? (its.parts ?? []) : []))
  const unread = unseen.find(({ code }) => code === 'recorded_notes')?.parts ?? []
  const isAnswered = (name: string): boolean =>
    saidOfNotes.some((of) => of === name || of === undefined || !unread.includes(of))
  const parts = unread.filter((name) => !silent.includes(name) && !isAnswered(name))
  if (parts.length === 0) return []
  const named = listedShort(
    parts.map((name) => quoted(short(name))),
    NAMED,
  )
  const are = parts.length === 1 ? 'is a recording' : 'are recordings'
  const ask = heard === undefined ? ' Ask the person whether they fit.' : ''
  return [`not made out: the notes in ${named}, which ${are}.${ask}`]
}
