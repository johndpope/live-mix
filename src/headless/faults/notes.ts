// Faults in what is written: notes that are none of the chord and none of the
// key.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type BeatNote, inKey, pitchName, readNotes, readPitch, usesFlats } from '../music'
import { amount, quoted } from '../say'
import { sectionsOf, type WrittenSection } from './document'
import { type Fault, type FinishedPiece, firstFrom } from './types'

/** Notes that are written as a text, and the change that puts another text in its place. */
interface Text {
  readonly section: WrittenSection
  readonly part: string
  readonly text: string
  readonly change: (text: string) => JsonObject
}

/** Every text of the piece that may hold notes, in the sections in which they are written. */
function textsOf(piece: FinishedPiece): Text[] {
  return sectionsOf(piece).flatMap((section) =>
    section.own.flatMap((part) => {
      const { play, name } = section
      const change = (written: JsonValue): JsonObject => ({
        sections: { [name]: { play: { [part]: written } } },
      })
      const of = (written: JsonValue, put: (written: JsonValue) => JsonObject): Text[] => {
        if (typeof written === 'string') return [{ section, part, text: written, change: put }]
        if (written === null || typeof written !== 'object' || Array.isArray(written)) return []
        const { notes } = written
        return typeof notes === 'string'
          ? [{ section, part, text: notes, change: (text) => put({ ...written, notes: text }) }]
          : []
      }
      const written = play[part]
      return Array.isArray(written)
        ? written.flatMap((each, at) =>
            of(each, (text) => change(written.map((one, n) => (n === at ? text : one)))),
          )
        : of(written, change)
    }),
  )
}

/** A note with a length of its own, one that no tie holds over: its name, its length and how hard it is. */
const NOTE =
  /(?<=^|[\s,|(])([A-Ga-g](?:[#♯]{1,2}|[b♭]{1,2}|x)?(?:-1|\d)):([\d./]+)(@[^\s,|():~]+)?(?=$|[\s,|)])/g
/** Two numbers this near are one, in beats. */
const NEAR = 1e-3

const isLike = (a: BeatNote, b: BeatNote): boolean =>
  a.note === b.note &&
  a.velocity === b.velocity &&
  Math.abs(a.beat - b.beat) < NEAR &&
  Math.abs(a.beats - b.beats) < NEAR

/** The notes of `these` that are not among `those`. */
const besides = (these: readonly BeatNote[], those: readonly BeatNote[]): BeatNote[] =>
  these.filter((note) => !those.some((other) => isLike(note, other)))

/** Whether a note is one of the chord it stands over, or of the key: its own notes, and those a minor key borrows. */
function belongs({ chords, key }: WrittenSection, { beat }: BeatNote, note: number): boolean {
  const chord = chords.find(
    (each) => beat >= each.beat - NEAR && beat < each.beat + each.beats,
  )?.chord
  const inChord =
    chord != null &&
    [chord.bass, ...chord.tones.map((tone) => chord.root + tone)].some(
      (tone) => (tone - note) % 12 === 0,
    )
  const raised = key?.scale === 'minor' && [9, 11].includes((note - key.root + 120) % 12)
  return inChord || key === undefined || inKey(key, note) || raised
}

/**
 * A text in which one of its notes begins a half step off and is there `beats`
 * later. The notes are read again afterwards, so that nothing else has moved:
 * a length that is not written is that of the note before it.
 */
function bent(
  { section, text }: Text,
  { 0: written, 1: name, 2: length, 3: hard = '', index }: RegExpExecArray,
  beats: number,
  range: readonly [number, number],
): { text: string; from: number; to: number } | undefined {
  const from = readPitch(name)
  const [over, under = '1'] = length.split('/')
  const lasts = Number(over) / Number(under)
  if (from === undefined || !(lasts >= beats - NEAR)) return undefined
  const before = readNotes(text, section.shape).value
  const flats = section.key ? usesFlats(section.key) : false
  for (const to of [from + 1, from - 1]) {
    if (to < range[0] || to > range[1]) continue
    const right = lasts - beats > NEAR ? ` ${name}:${amount(lasts - beats)}${hard}` : ''
    const wrong = `${pitchName(to, flats)}:${amount(beats)}${hard}${right}`
    const then = text.slice(0, index) + wrong + text.slice(index + written.length)
    const after = readNotes(then, section.shape).value
    const gone = besides(before, after)
    const came = besides(after, before)
    const isMeant =
      gone.length > 0 &&
      gone.every((note) => note.note === from && Math.abs(note.beats - lasts) < NEAR) &&
      came.length === gone.length * (right === '' ? 1 : 2) &&
      came.every(({ note }) => note === to || note === from)
    if (isMeant && gone.every((note) => !belongs(section, note, to)))
      return { text: then, from, to }
  }
  return undefined
}

export const wrongNote: Fault = {
  name: 'wrong_note',
  said: 'a written note a half step off its chord and its key',
  of: 'place',
  unit: 'beats',
  strengths: [0.25, 0.5, 1, 2],
  raises: ['wrong_notes'],
  plant: (piece, strength, pick) => {
    // The sound of a part has the notes that it plays, and nobody says here which others.
    const ranges = new Map(
      (piece.report.piece?.parts ?? []).flatMap(({ name, range }) => {
        const [low, high] = (range ?? []).map((end) => readPitch(end))
        return low === undefined || high === undefined ? [] : [[name, [low, high] as const]]
      }),
    )
    const notes = textsOf(piece).flatMap((text) => {
      const range = ranges.get(text.part)
      return range ? [...text.text.matchAll(NOTE)].map((note) => ({ text, note, range })) : []
    })
    return firstFrom(notes, pick, ({ text, note, range }) => {
      const found = bent(text, note, strength, range)
      const flats = text.section.key ? usesFlats(text.section.key) : false
      return (
        found && {
          change: text.change(found.text),
          said: `${quoted(text.part)} plays ${pitchName(found.to, flats)} for ${amount(strength)} beats where ${note[1]} is written, in ${text.section.name}`,
        }
      )
    })
  },
}
