// The third way to play a recording of one's own. It can run whole and it can be cut,
// and where somebody played single notes in it, each with a rest behind it, those are the
// keys of an instrument that nobody has made yet. Then a tune of one's own is played on
// them, and not the one that the recording has. The call for that is written out here, and
// works as it stands.

import { isDrum } from '../../library/loop'
import { type Playing } from '../../library/playing'
import { type LibrarySound } from '../../library/types'
import { SURE } from './say-entry'

/** So few notes are no scale to play a tune on. */
const NOTES = 3
/** A take of several notes lasts for longer than this, in seconds. */
const TAKE_SEC = 4
/** From here on a sound is taken for one with notes, where 1 is a clear tone. */
const TONAL = 0.5
/** How long a name is that is made here, in signs. An instrument can have twenty more. */
const NAME = 40

/** What the instrument is called: the name of the recording up to its first sign, and never that name itself. */
export const calledBy = ({ name }: LibrarySound): string => {
  const [first] = name.split(/[,;:@()[\]"]/)
  return `my ${[...first.trim()].slice(0, NAME).join('').trim() || 'notes'}`
}

/** What `make_instrument` is sent for it. */
export const madeOf = (its: LibrarySound): { readonly name: string; readonly of: string } => ({
  ...{ name: calledBy(its), of: its.id },
})

export const madeWith = (its: LibrarySound): string =>
  `make_instrument with ${JSON.stringify(madeOf(its))}`

/** Whether it goes by a beat, as far as the library knows: then it is a loop or a phrase, and is played as that. */
export const goesByBeat = ({ tempo, beats }: LibrarySound): boolean =>
  tempo !== null || beats !== null

/** Whether several notes were read in it for sure, and each of them stands alone with a rest behind it. */
export const standsApart = ({ kind, notes, phrases, strokes, sure }: Playing): boolean =>
  kind === 'line' &&
  notes.length >= NOTES &&
  phrases.length === notes.length &&
  strokes.length === 0 &&
  sure >= SURE

/**
 * What is said of a recording whose notes were read, where each of them stands alone:
 * the call that makes them the keys of an instrument. Nothing for a tune that goes from
 * note to note, a chord, a stroke, or what goes by a beat.
 */
export function apartSaid(its: LibrarySound, playing: Playing, hasGrid: boolean): string {
  if (!standsApart(playing) || hasGrid || goesByBeat(its)) return ''
  return `Each of its notes stands alone, so it can be an instrument, and that plays any tune you write: ${madeWith(its)}. A part then has {"sound":${JSON.stringify(calledBy(its))}}.`
}

/** The third way for a recording that nobody has read the notes of: it has several of them and no beat, and lasts for more than one. */
export function orAsInstrument(sound: LibrarySound): string[] {
  const { family, heard } = sound
  const hasNotes = heard.tonal >= TONAL && (heard.key !== null || heard.noteShares !== undefined)
  // One stroke of a bell is heard as one, and it is no scale. A note that is blown softly begins with none.
  const isStroke = heard.onsetsSec.length > 0 && heard.onsetsSec.length < NOTES
  if (isDrum(sound) || goesByBeat(sound) || !hasNotes || heard.seconds < TAKE_SEC) return []
  if (isStroke || family.value === 'voice') return []
  return [`where it is single notes one after the other, ${madeWith(sound)} for a tune of your own`]
}
