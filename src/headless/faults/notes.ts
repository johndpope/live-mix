// Faults in the notes of a piece: one that is none of the chord and none of
// the key, and thirds so far down that they blur.

import { type JsonObject, type JsonValue } from '../../core/json'
import {
  type BeatNote,
  follow,
  inKey,
  pitchName,
  readNotes,
  readPitch,
  readRhythm,
  usesFlats,
  VELOCITY,
} from '../music'
import { MOST_TOGETHER, OFF } from '../piece/plays'
import { amount, counted, quoted } from '../say'
import { changeIn, numberIn, sectionsOf, type WrittenSection } from './document'
import { type Fault, type FinishedPiece, firstFrom } from './types'
import { asMap, exactly, hardnessIn, NEAR, togetherIn, writtenIn } from './written'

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

const isLike = (a: BeatNote, b: BeatNote): boolean =>
  a.note === b.note &&
  a.velocity === b.velocity &&
  Math.abs(a.beat - b.beat) < NEAR &&
  Math.abs(a.beats - b.beats) < NEAR

/** The notes of `these` that are not among `those`. */
const besides = (these: readonly BeatNote[], those: readonly BeatNote[]): BeatNote[] =>
  these.filter((note) => !those.some((other) => isLike(note, other)))

/** Whether a note is one of the chord it stands over. */
function inChord({ chords }: WrittenSection, { beat }: BeatNote, note: number): boolean {
  const chord = chords.find(
    (each) => beat >= each.beat - NEAR && beat < each.beat + each.beats - NEAR,
  )?.chord
  return (
    chord != null &&
    [chord.bass, ...chord.tones.map((tone) => chord.root + tone)].some(
      (tone) => (tone - note) % 12 === 0,
    )
  )
}

/** Whether a note is one of the chord it stands over, or of the key: its own notes, and those a minor key borrows. */
function belongs(section: WrittenSection, at: BeatNote, note: number): boolean {
  const { key } = section
  const raised = key?.scale === 'minor' && [9, 11].includes((note - key.root + 120) % 12)
  return inChord(section, at, note) || key === undefined || inKey(key, note) || raised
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
  // Where there is no key every note belongs, and none would be wrong.
  if (section.key === undefined) return undefined
  const from = readPitch(name)
  const [over, under = '1'] = length.split('/')
  const lasts = Number(over) / Number(under)
  if (from === undefined || !(lasts >= beats - NEAR)) return undefined
  const before = readNotes(text, section.shape).value
  const flats = usesFlats(section.key)
  for (const to of [from + 1, from - 1]) {
    if (to < range[0] || to > range[1]) continue
    // Written so closely that a bar of such notes comes to its beats: a third of one is no decimal.
    const left = Number((lasts - beats).toFixed(12))
    const right = left > NEAR ? ` ${name}:${left}${hard}` : ''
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

/** The lowest and the highest note of each part that plays any and can be heard, as the report has them. */
const rangesOf = ({ report: { piece } }: FinishedPiece): Map<string, readonly [number, number]> =>
  new Map(
    (piece?.parts ?? []).flatMap(({ name, range, loudness }) => {
      const [low, high] = loudness === null ? [] : (range ?? []).map((end) => readPitch(end))
      return low === undefined || high === undefined ? [] : [[name, [low, high] as const]]
    }),
  )

export const wrongNote: Fault = {
  name: 'wrong_note',
  said: 'a written note a half step off its chord and its key',
  of: 'place',
  unit: 'beats',
  strengths: [0.25, 0.5, 1, 2],
  raises: ['clash', 'clash_in_part', 'tone_outside', 'wrong_notes'],
  plant: (piece, strength, pick) => {
    // The sound of a part has the notes that it plays, and nobody says here which others.
    const ranges = rangesOf(piece)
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
          said: `${quoted(text.part)} plays ${pitchName(found.to, flats)} for ${counted(strength, 'beat')} where ${note[1]} is written, in ${text.section.name}`,
        }
      )
    })
  },
}

// --- Far down ---------------------------------------------------------------------

/** Under this one note is clear and two that lie near each other are not: B flat 2. */
const LOW = 46
/** The half steps of a small third and of a large one. */
const THIRDS = [3, 4] as const
/** The lowest note of a bass that follows the chords, where nothing is said of its range: E 1. */
const LOWEST_BASS = 28

/**
 * The notes of one thing that a part plays: those that are written, one that
 * is held all through, or what the chords stand on. Nothing where only the
 * engine knows them. `lowest` is the lowest note that the part has anywhere.
 */
function notesOf(
  document: JsonObject,
  section: WrittenSection,
  play: JsonValue,
  lowest: number,
): readonly BeatNote[] | undefined {
  const { chords, shape } = section
  const map = asMap(play)
  const { follow: style, line = 'roots', range, rhythm, hold } = map
  const share = numberIn(map, 'hold')
  const written = writtenIn(document, section, play)
  if (written) return written.notes.map((note) => ({ ...note, beats: note.beats * (share ?? 1) }))
  if (style === 'bass' && line === 'roots' && range === undefined) {
    const step = numberIn(map, 'step')
    const struck = typeof rhythm === 'string' ? readRhythm(rhythm, shape, { step }) : undefined
    return follow(chords, {
      ...{ style, shape, rhythm: struck?.value, every: numberIn(map, 'every'), hold: share },
      ...{ low: Math.max(lowest, LOWEST_BASS), high: 127, velocity: hardnessIn(map) },
      ...{ seed: 0, place: [] },
    }).notes
  }
  if (style !== undefined || hold === undefined) return undefined
  const held = (Array.isArray(hold) ? hold : [hold]).flatMap((each) =>
    typeof each === 'string' || typeof each === 'number' ? (readPitch(String(each)) ?? []) : [],
  )
  const beats = shape.bars * shape.beatsPerBar
  return held.map((note) => ({ beat: 0, beats, note, velocity: VELOCITY.plain }))
}

/**
 * A third over every low note of a part from one beat on, for so many beats
 * and as hard as each of them is. Nothing where the part rests before they
 * are over, where no third fits, and where there would be more than the one:
 * with another note of the part that lies as near to either.
 */
function thirdsOver(
  section: WrittenSection,
  notes: readonly BeatNote[],
  from: number,
  beats: number,
): BeatNote[] | undefined {
  const { chords, shape } = section
  const end = from + beats
  if (end > shape.bars * shape.beatsPerBar + NEAR) return undefined
  const thirds: BeatNote[] = []
  for (let at = from; at < end - NEAR;) {
    const isIn = (note: BeatNote, until: number): boolean =>
      note.beat < until && note.beat + note.beats > at + NEAR
    const low = notes.find((note) => note.note < LOW && isIn(note, at + NEAR))
    if (!low) return undefined
    const third = thirdOf(section, { ...low, beat: at })
    if (third === undefined) return undefined
    const changes = chords
      .map((chord) => chord.beat + chord.beats)
      .filter((beat) => beat > at + NEAR)
    const until = Math.min(end, low.beat + low.beats, ...changes)
    const isNear = ({ note }: BeatNote): boolean =>
      [low.note, third].some((each) => Math.abs(each - note) <= THIRDS[1])
    if (notes.some((note) => note !== low && isIn(note, until - NEAR) && isNear(note))) {
      return undefined
    }
    thirds.push({ beat: at, beats: until - at, note: third, velocity: low.velocity })
    at = until
  }
  return thirds
}

/** The third of a low note that sounds with what stands over it: one of the chord, or one of the key that does not rub against it. */
function thirdOf(section: WrittenSection, low: BeatNote): number | undefined {
  const thirds = THIRDS.map((third) => low.note + third)
  return (
    thirds.find((note) => inChord(section, low, note)) ??
    thirds.find((note) => belongs(section, low, note) && !inChord(section, low, note - 1))
  )
}

export const lowThirds: Fault = {
  name: 'low_thirds',
  said: 'two low notes a third apart where one stood',
  of: 'place',
  unit: 'beats',
  strengths: [1, 2, 4, 8],
  raises: ['low_thirds'],
  plant: (piece, strength, pick) => {
    const sections = sectionsOf(piece)
    const lows = sections.flatMap((section) =>
      [...rangesOf(piece)].flatMap(([part, [lowest]]) => {
        const plays = togetherIn(section, part)
        const known = plays.map((play) => notesOf(piece.document, section, play, lowest))
        const areKnown = known.every((notes): notes is readonly BeatNote[] => notes !== undefined)
        // One that is not known can lie as near to a low note as its third would.
        if (!areKnown) return []
        const notes = known.flat()
        return notes
          .filter(({ beat, note }) => beat >= 0 && note < LOW)
          .map(({ beat }) => ({ section, part, plays, notes, beat }))
      }),
    )
    return firstFrom(lows, pick, ({ section, part, plays, notes, beat }) => {
      const thirds = thirdsOver(section, notes, beat, strength)
      if (!thirds || plays.length >= MOST_TOGETHER) return undefined
      const now = [...plays, { notes: thirds.map(exactly) }]
      return {
        change: changeIn(sections, 'play', part, new Map([[section.name, now]]), OFF),
        said: `${quoted(part)} plays two low notes a third apart where it had one, for ${counted(strength, 'beat')}, in ${section.name}`,
      }
    })
  },
}
