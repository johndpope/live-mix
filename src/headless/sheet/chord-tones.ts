// The tones of the chords that were read in a recording. A reading follows the
// lowest voice and the highest, and gives what sounds together a name. The
// name says which tones lie between the two, and not how high, and it was
// found by all that rings: a low string rings on its own fifth and third, and
// is read as a chord where it plays one note. So every chord is looked at once
// more. Its partials are given to as few tones as explain them, from the
// lowest up, and each tone says how it is known.

import { type PlanarAudio } from '../../core/render/encode'
import { type ChordHeard, type NoteHeard, type Playing } from '../../library/playing'
import { tuningOf } from '../../library/playing/spelling'
import { meanSure } from '../../library/playing/sure'
import { type Chord, readChord } from '../music'
import { heardWhile, type Span } from './chord-spans'
import { centsBetween, dB, type Look, type Partial, partialsOf } from './partials'

/** A note of a recording. One with a symbol was not heard by itself: the chord of that name has it. */
export interface NoteRead extends NoteHeard {
  readonly symbol?: string
}

/** What a recording plays, with the tones of its chords. */
export interface PlayingRead extends Playing {
  readonly notes: readonly NoteRead[]
}

/** From when on a chord is looked at, and for how long at the most, in seconds. */
const LOOK: Look = { from: 0.05, lasts: 1 }
/** Of a chord that is over sooner too little is heard to part its tones, in seconds. */
const LEAST_SEC = 0.1
/** A partial is a tone's where it is no further than this from a multiple of it, in cents. */
const NEAR_CENTS = 40
/** The multiples of a tone that explain what rings over it. */
const MULTIPLES = 12
/** A tone explains so many times what the louder of the two partials beside one of its own has, as an amplitude. */
const OVER = 3
/** How far under the lowest note that was read a tone is looked for, and how far over it, in half steps. */
const REACH = { under: 12, over: 36 } as const
/** What stands for the lowest note where none was read: C3. */
const NO_LOWEST = 48
/** What is left of a tone is softer than the loudest partial by no more than this, in dB. A note that was read is believed for less. */
const LEFT_DB = { read: 30, found: 20 } as const
/** A tone that was not read has a second or a third partial, softer than its first by no more than this, in dB. */
const WITH_DB = 30
/** What is as low as this, in half steps over the lowest note, or higher than C5 can be no tone that only the name tells. */
const NAMED = { over: 0.6, highest: 72.5, db: 10 } as const
/** An octave over a tone that is there, and two, is more often an overtone than a tone. */
const OCTAVES = [12, 24]

/** One note alone has its partials no further than this from its multiples: in cents, and in Hz where they are low. */
const ON = { cents: 9, hz: 1.5 } as const
/** Whatever else is heard beside it is softer than its loudest partial by this, in dB, among so many multiples. */
const ALONE = { db: 16, multiples: 16 } as const
/** Its exact pitch is told by one of so many of the loudest partials that lies this near to a multiple of it, in cents. */
const PITCH = { loudest: 8, cents: 60 } as const

/**
 * How sure a tone is by how it is known, and one that was read where its chord
 * has it and nothing else speaks for it. So many of them were there in 460
 * chords of recordings whose notes are known, and in 104 with drums over them.
 */
const SURE = {
  alone: { borneOut: 0.9, found: 0.85, ofChord: 0.75, named: 0.65 },
  // What is read there as a low note is as often the tone of a drum.
  underDrums: { borneOut: 0.8, found: 0.8, ofChord: 0, named: 0.65 },
} as const
/** A chord counts for so much less for each of its tones that is not there: it is then as often another. */
const FOR_MISSING = 0.4
/** A note is a chord's where it sounds in it for so much of its length. */
const MOSTLY = 0.5

const hertz = (key: number): number => 440 * 2 ** ((key - 69) / 12)
const keyAt = (hz: number): number => 69 + 12 * Math.log2(hz / 440)
const classOf = (key: number): number => ((key % 12) + 12) % 12

/** A chord that was read, by its name. */
export function chordNamed(symbol: string): Chord {
  const chord = readChord(symbol)
  // The reader names no chord that a piece could not be written with.
  if (!chord) throw new Error(`live-mix: ${symbol} was read in a recording and is no chord`)
  return chord
}

/** The pitch classes of a chord, that of its lowest note first. */
export function classesIn(symbol: string): number[] {
  const { root, bass, tones } = chordNamed(symbol)
  return [...new Set([bass, ...tones.map((tone) => (root + tone) % 12)])]
}

/** How far a recording is from the usual tuning, in semitones. Its chords are named without that. */
export const tuningIn = ({ notes }: Playing): number =>
  tuningOf(notes.map(({ note, atSec, endSec }) => ({ note, seconds: endSec - atSec })))

/**
 * What was read of a recording, with the tones of its chords. One that has no
 * chords is as it was, and so is one that has them broken into their notes.
 */
export function withTones(audio: PlanarAudio, playing: Playing): PlayingRead {
  const { notes, chords } = playing
  if (chords.length === 0 || notes.some(({ voice }) => voice === undefined)) return playing
  const tuning = tuningIn(playing)
  const sures = playing.strokes.length > 0 ? SURE.underDrums : SURE.alone
  const looks = chords.map((chord) => lookAt(audio, chord, { notes, tuning, sures }))
  const there = new Set(looks.flatMap((look) => look.there))
  const gone = new Set(looks.flatMap((look) => look.gone))
  const isOfChord = (note: NoteHeard): boolean =>
    chords.some(
      (chord) =>
        isMostlyIn(note, chord) &&
        classesIn(chord.symbol).includes(classOf(Math.round(note.note - tuning))),
    )
  const least = (note: NoteHeard): number =>
    there.has(note) ? sures.borneOut : isOfChord(note) ? sures.ofChord : 0
  const its = [
    ...notes
      .filter((note) => there.has(note) || !gone.has(note))
      .map((note) => ({ ...note, sure: Math.max(note.sure, least(note)) })),
    ...looks.flatMap(({ more }) => more),
  ].sort((a, b) => a.atSec - b.atSec || a.note - b.note)
  const stay = looks.flatMap(({ chord }) => chord ?? [])
  if (stay.length > 0) return { ...playing, notes: its, chords: stay }
  // One note after another, and none of them is a voice of several.
  const line = its.map(({ voice: _, ...note }) => note)
  return { ...playing, kind: 'line', sure: meanSure(line), notes: line, chords: [] }
}

/** What a chord turns out to be. */
interface Looked {
  /** Absent for one note alone. */
  readonly chord?: ChordHeard
  /** Notes that were read and are there, and those that are overtones of others. */
  readonly there: readonly NoteHeard[]
  readonly gone: readonly NoteHeard[]
  /** The tones that nobody read. */
  readonly more: readonly NoteRead[]
}

/** What is known of the recording that a chord is in. */
interface Around {
  readonly notes: readonly NoteHeard[]
  readonly tuning: number
  readonly sures: Readonly<Record<'found' | 'named', number>>
}

function lookAt(audio: PlanarAudio, chord: ChordHeard, { notes, tuning, sures }: Around): Looked {
  const partials = heardIn(audio, chord)
  if (partials.length === 0) return { chord, there: [], gone: [], more: [] }
  // Of each voice the note that goes on for the longest while the chord stands.
  const within = notes
    .filter((note) => together(note, chord) > 0)
    .sort((a, b) => together(b, chord) - together(a, chord))
  const [low, high] = (['low', 'high'] as const).map((which) =>
    within.find(({ voice }) => voice === which),
  )
  // A note that sounds for longer in another chord is not judged by this one.
  const itsOwn = (all: readonly NoteHeard[]): NoteHeard[] =>
    all.filter((note) => isMostlyIn(note, chord))
  if (low && isOneNote(partials, hertz(low.note))) {
    return { there: [low], gone: itsOwn(high ? [high] : []), more: [] }
  }

  const read = [low, high].flatMap((note) => note ?? [])
  const keyOf = ({ note }: NoteHeard): number => Math.round(note - tuning)
  const classes = classesIn(chord.symbol)
  const lowest = low ? low.note - tuning : NO_LOWEST
  const tones = tonesOver(partials, { classes, lowest, tuning, read: read.map(keyOf) })
  const keys = [...tones.keys()].sort((a, b) => a - b)
  const missing = classes.filter((one) => !keys.some((key) => classOf(key) === one))
  const levelDb = read.length > 0 ? Math.max(...read.map((note) => note.levelDb)) : 0
  const { symbol } = chord
  return {
    chord: { ...chord, sure: chord.sure * FOR_MISSING ** missing.length },
    there: read.filter((note) => tones.get(keyOf(note)) === 'read'),
    gone: itsOwn(read.filter((note) => !tones.has(keyOf(note)))),
    more: keys
      .filter((key) => !read.some((note) => keyOf(note) === key))
      .flatMap((key) => {
        const voice = key === keys[0] ? 'low' : key === keys.at(-1) ? 'high' : undefined
        const known: Pick<NoteRead, 'sure' | 'symbol' | 'voice'> =
          tones.get(key) === 'named'
            ? { sure: sures.named, symbol }
            : { sure: sures.found, ...(voice && { voice }) }
        const others = keys.filter((other) => other !== key).map((other) => hertz(other + tuning))
        const hz = hertz(key + tuning)
        const own = partials.filter(
          (one) => isOf(one, hz) && !others.some((other) => isOf(one, other)),
        )
        // One that has no partial to itself cannot be followed, and stands for as long as its chord.
        const spans =
          own.length === 0
            ? [chord]
            : heardWhile(audio, chord, {
                tone: { hz, own },
                others: partials.filter((one) => !own.includes(one)),
                voices: within,
              })
        return spans.map(({ atSec, endSec }) => ({
          ...{ atSec, endSec, note: key + tuning, levelDb },
          ...known,
        }))
      }),
  }
}

/** For how many seconds two things are heard at once. Under 0 where they are apart. */
const together = (one: Span, other: Span): number =>
  Math.min(one.endSec, other.endSec) - Math.max(one.atSec, other.atSec)

const isMostlyIn = (note: Span, chord: Span): boolean =>
  together(note, chord) >= MOSTLY * (note.endSec - note.atSec)

/** The partials of a chord, the loudest first. None of one that is over at once. */
function heardIn(audio: PlanarAudio, { atSec, endSec }: ChordHeard): readonly Partial[] {
  const from = atSec + LOOK.from
  const lasts = Math.min(LOOK.lasts, endSec - from)
  if (lasts < LEAST_SEC) return []
  return [...partialsOf(audio, { from, lasts }).partials].sort((a, b) => b.power - a.power)
}

/**
 * Whether a chord is one note alone: all that is loud in it lies on the
 * multiples of the lowest note. A third that is played lies 14 cents beside
 * the fifth multiple, and its own partials further off.
 */
function isOneNote(partials: readonly Partial[], hz: number): boolean {
  const most = partials[0].power
  return partials.slice(0, PITCH.loudest).some((partial) => {
    const multiple = Math.round(partial.hz / hz)
    if (multiple < 1 || multiple > MULTIPLES) return false
    if (Math.abs(centsBetween(partial.hz, multiple * hz)) > PITCH.cents) return false
    // The note as this partial has it. What was read is less exact.
    const own = partial.hz / multiple
    return partials.every(
      (one) =>
        one.hz >= ALONE.multiples * own || one.power * dB(ALONE.db) < most || isOn(one.hz, own),
    )
  })
}

function isOn(hz: number, own: number): boolean {
  const near = Math.round(hz / own) * own
  return near > 0 && (Math.abs(centsBetween(hz, near)) <= ON.cents || Math.abs(hz - near) <= ON.hz)
}

/** How a tone of a chord is known: it was read and is borne out, it was found by its partials, or the name has it. */
type Known = 'read' | 'found' | 'named'

/** Whether a partial lies on a multiple of a tone that counts. */
function isOf(partial: Partial, hz: number): boolean {
  const multiple = Math.round(partial.hz / hz)
  if (multiple < 1 || multiple > MULTIPLES) return false
  return Math.abs(centsBetween(partial.hz, multiple * hz)) <= NEAR_CENTS
}

interface Asked {
  readonly classes: readonly number[]
  /** The keys that were read, and how high the lowest of them is, or is taken to be. */
  readonly read: readonly number[]
  readonly lowest: number
  /** What is between a key and how high it is played here, in semitones. */
  readonly tuning: number
}

/**
 * The tones of a chord by their keys. From the lowest up each takes what a tone
 * there has of the partials, and those over it have what is left.
 */
function tonesOver(
  partials: readonly Partial[],
  { classes, read, lowest, tuning }: Asked,
): Map<number, Known> {
  const highest = Math.max(Math.round(lowest + REACH.over), ...read)
  const most = partials[0].power
  const left = leftOf(partials)
  const tones = new Map<number, Known>()
  for (let key = Math.round(lowest - REACH.under); key <= highest; key += 1) {
    const isRead = read.includes(key)
    if (!isRead && !classes.includes(classOf(key))) continue
    const hz = hertz(key + tuning)
    const power = left.at(hz)
    if (power * dB(isRead ? LEFT_DB.read : LEFT_DB.found) < most || power === 0) continue
    if (!isRead && Math.max(left.loud(2 * hz), left.loud(3 * hz)) * dB(WITH_DB) < power) continue
    left.take(hz)
    const isOctave = OCTAVES.some((octave) => tones.has(key - octave))
    if (isRead || !isOctave) tones.set(key, isRead ? 'read' : 'found')
  }
  for (const one of classes) {
    if ([...tones.keys()].some((key) => classOf(key) === one)) continue
    // The loudest first: the tone is where most of it rings.
    const rings = partials.find(({ hz, power }) => {
      const key = keyAt(hz) - tuning
      const isIt = Math.abs(((key - one + 126) % 12) - 6) <= NEAR_CENTS / 100
      const isWithin = key > lowest + NAMED.over && key <= NAMED.highest
      return isIt && isWithin && power * dB(NAMED.db) >= most
    })
    if (rings) tones.set(Math.round(keyAt(rings.hz) - tuning), 'named')
  }
  return tones
}

/** Partials, and what is left of them after those tones that took theirs. */
function leftOf(partials: readonly Partial[]): {
  /** How loud the partial at a frequency is, 0 where there is none. */
  loud(hz: number): number
  /** The same, without what the tones that took theirs explain of it. */
  at(hz: number): number
  /** A tone takes its partials. */
  take(hz: number): void
} {
  const explained = new Map<Partial, number>()
  // The loudest is the first.
  const near = (hz: number): Partial | undefined =>
    partials.find((one) => Math.abs(centsBetween(one.hz, hz)) <= NEAR_CENTS)
  const restOf = (one: Partial): number =>
    Math.max(0, Math.sqrt(one.power) - (explained.get(one) ?? 0))
  return {
    loud: (hz) => near(hz)?.power ?? 0,
    at(hz) {
      const one = near(hz)
      return one ? restOf(one) ** 2 : 0
    },
    take(hz) {
      const own = Array.from({ length: MULTIPLES }, (_, i) => near((i + 1) * hz))
      const loud = own.map((one) => (one ? Math.sqrt(one.power) : 0))
      // Of its first only what no tone under it has: that is how loud it is itself.
      if (own[0]) loud[0] = restOf(own[0])
      own.forEach((one, i) => {
        if (!one) return
        const its =
          i === 0 ? Math.sqrt(one.power) : OVER * Math.max(loud[i - 1], loud.at(i + 1) ?? 0)
        explained.set(one, Math.max(explained.get(one) ?? 0, its))
      })
    },
  }
}
