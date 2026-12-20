// What a report did not look at. It says nothing of that by itself, and to say
// nothing reads like a yes.

import { listed } from '../names'
import { type Made } from '../piece/format'
import { type PlayedPart } from '../piece/perform'
import { groupOf } from '../piece/roles'
import { recordingsSaid } from '../piece/sounds'
import { quoted } from '../say'
import { playsCymbal } from '../sheet/cymbals'
import { isPiece } from './notes'
import { listedShort, short } from './say'
import { type ProblemCode, type RemarkCode, type Report, type WholeReport } from './types'

/**
 * What can be left unlooked at, and what each of them means. Nothing here
 * measures it, or only what its sentence names. A person hears it all the
 * same, so what they complain of can be given under one of these, and the
 * score says which would have caught most.
 */
export const UNSEEN = {
  recorded_notes:
    'What is played in a recording or in a sound that was made could not be made out, so its notes were held against nothing.',
  timing:
    'Whether what is struck comes in time was measured only of a recording beside a drum or beside another part.',
  one_speaker:
    'What is left of each part where both sides come out of one speaker was not measured, but for its tones.',
  rooms:
    'Whether the rooms its recordings were made in go with each other and with the rest was not measured.',
  hit_pitch:
    'Whether its drums and its hits are in tune with the rest was not measured, but for one whose tone rubs with another, and a low one that rings on outside the key.',
  material:
    'Whether its recordings are good ones, with no clicks and no wrong cuts in them, was not measured. Only a tick that comes back at one pitch and a noise that never stops were looked for.',
} as const

export type UnseenCode = keyof typeof UNSEEN

/** Each of them in a few words that go on from "nobody looked at". */
export const UNSEEN_SHORT: Readonly<Record<UnseenCode, string>> = {
  recorded_notes: 'whether the notes in its recordings fit',
  timing: 'its timing',
  one_speaker: 'its parts in mono',
  rooms: 'how the rooms of its recordings go together',
  hit_pitch: 'the tuning of its drums and hits',
  material: 'how clean its recordings are',
}

/**
 * What a report can say of them all the same, each by the little of it that is
 * measured. Where it does, that nobody looked is no longer all of the truth.
 */
const SAID_OF: Readonly<Partial<Record<UnseenCode, readonly (ProblemCode | RemarkCode)[]>>> = {
  timing: ['off_the_beat'],
  one_speaker: ['gone_in_mono'],
  hit_pitch: ['clash', 'overtone_clash', 'tone_outside', 'close_tones', 'drum_off_key'],
  material: ['held_noise', 'ringing_stroke'],
}

/** Something that was not looked at. */
export interface Unseen {
  readonly code: UnseenCode
  /** The parts it is true of, where it is not true of all. */
  readonly parts?: readonly string[]
  /** What those of them are that no recording is: a sound effect was computed here. */
  readonly made?: Readonly<Record<string, Made['as']>>
}

/** The parts whose notes nobody could read. */
export type Unread = Pick<Unseen, 'parts' | 'made'>

/** How many parts the text names, and one more where that is all of them. */
const NAMED = 3

/** Whether something recorded sounds in a part: by itself, in what was made of it, or on the keys of an instrument. */
const isRecorded = ({ part: { sound } }: PlayedPart): boolean =>
  sound.plays.kind === 'recording'
    ? (sound.made?.ofRecordings ?? true)
    : sound.plays.zones !== undefined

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
 * note nobody knows. A drum that is struck is as it is written, and a cymbal has
 * no note, whatever it is in the mix and however it is played.
 */
function hasUnread(its: PlayedPart): boolean {
  const { plays } = its.part.sound
  if (plays.kind !== 'recording' || playsCymbal(its.part)) return false
  if (plays.loop !== undefined || its.notes.some(isPiece)) return true
  return plays.note === null && !isDrum(its)
}

/** What those parts are that play something that was made here, by their names. */
function madeOf(parts: readonly PlayedPart[]): Pick<Unseen, 'made'> {
  const made = parts.flatMap(({ part: { name, sound } }) =>
    sound.made ? [[name, sound.made.as] as const] : [],
  )
  return made.length > 0 ? { made: Object.fromEntries(made) } : {}
}

/** What nobody could read, of the parts that play in a piece: the notes of those in which no tones were heard, that are not among the `read`. Undefined where there is none. */
export function unreadOf(
  parts: readonly PlayedPart[],
  read: ReadonlySet<string>,
): Unread | undefined {
  const unread = parts.filter((its) => hasUnread(its) && !read.has(its.part.name))
  if (unread.length === 0) return undefined
  return { parts: unread.map(({ part }) => part.name), ...madeOf(unread) }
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
  const unread = unreadOf(parts, read)
  const recorded = parts.filter(isRecorded)
  const hits = parts.filter((its) => isDrum(its) || its.part.role === 'effect')
  return [
    ...where('recorded_notes', unread !== undefined).map((its) => ({ ...its, ...unread })),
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
  /** The codes of all that they spoke of. What they heard is no more told as something that nobody looked at. */
  readonly codesSaid?: readonly string[]
}

/**
 * What was not looked at, in the words of a report, of which a line is enough.
 * `all` of it is told once of a piece, and whenever something is measured: a
 * person asks what nobody checked. After that it is only the notes that could not
 * be made out, because a model can ask about those: one or another of the rest is
 * true of nearly every piece, and a line that is always there is not read. It
 * asks nobody who heard the piece, and leaves out what they spoke of, notes by
 * the part they are in. Nobody can say it of a part that is not heard, and the
 * report has a problem with that. Where the report has something of one of them
 * all the same, the sentence says so.
 */
export function unseenLines(
  report: Report,
  { heard, saidOfNotes = [], codesSaid = [] }: HeardOf = {},
  all = false,
): readonly string[] {
  const { problems, unseen = inGame(report) } = report
  const silent = problems.flatMap((its) => (its.code === 'silent_part' ? (its.parts ?? []) : []))
  const { parts: unread = [], made = {} } =
    unseen.find(({ code }) => code === 'recorded_notes') ?? {}
  const parts = unansweredOf(unread, saidOfNotes).filter((name) => !silent.includes(name))
  const rest = unseen.filter(({ code }) => code !== 'recorded_notes' && !codesSaid.includes(code))
  if (all) {
    return nobodyLooked(rest, parts.length > 0 ? [`whether ${notesIn(parts)} fit`] : [], report)
  }
  if (parts.length === 0) return []
  const ask = heard === undefined ? ' Ask the person whether they fit.' : ''
  return [`${notMadeOut({ parts, made })}${ask}`]
}

/** Of some parts whose notes nobody could read, those of which a person has not said yet whether they fit. */
export const unansweredOf = (
  unread: readonly string[],
  saidOfNotes: HeardOf['saidOfNotes'] = [],
): readonly string[] =>
  unread.filter(
    (name) => !saidOfNotes.some((of) => of === name || of === undefined || !unread.includes(of)),
  )

const notesIn = (parts: readonly string[]): string => {
  const names = parts.map((name) => quoted(short(name)))
  return `the notes in ${listedShort(names, NAMED)}`
}

/** That nobody could read the notes of some parts, in one sentence: the same before a piece is made and after it. */
export function notMadeOut({ parts = [], made = {} }: Unread): string {
  const kindOf = (name: string): string => (Object.hasOwn(made, name) ? made[name] : 'recording')
  const are = parts.length === 1 ? 'is' : 'are'
  return `not made out: ${notesIn(parts)}, which ${are} ${recordingsSaid(parts.map(kindOf))}.`
}

/** What is known of a game: how far its two sides are apart. Neither them nor what one speaker leaves of it is told. */
const inGame = ({ game, whole: { width } }: Report): readonly Unseen[] =>
  game && width !== null ? [{ code: 'one_speaker' }] : []

/** The one sentence that names all of it. The notes come last, since they can be those of several parts. */
function nobodyLooked(
  unseen: readonly Unseen[],
  notes: readonly string[],
  report: Report,
): readonly string[] {
  const inShort = (code: UnseenCode): string =>
    report.game && code === 'one_speaker' ? 'its sound in mono' : UNSEEN_SHORT[code]
  const all = [...unseen.map(({ code }) => inShort(code)), ...notes]
  if (all.length === 0) return []
  const them = all.length === 1 ? 'it' : 'them'
  const but = unseen.some((its) => isSaidOf(its, report))
    ? `, but for what the report says of ${them}`
    : ''
  return [`Nobody looked at ${listed(all, 'or')}${but}.`]
}

/** Whether a report has something of what was not looked at: of the parts that it is true of, where it names some. */
const isSaidOf = ({ code, parts }: Unseen, { problems, remarks }: Report): boolean =>
  [...problems, ...remarks].some(
    (found) =>
      SAID_OF[code]?.includes(found.code) &&
      (!parts || found.parts?.some((name) => parts.includes(name))),
  )
