// A sheet as a standard MIDI file, which any program that writes music opens:
// one track for the tempo, the meter and the sections, and one for each part.
// Its first tick is the first sample of the sound, so the file and the sound
// lie one under the other where both are put at the same place. A pedal is
// written as one beside the notes of its part, so whatever plays them there
// has them ring on as they do here.

import { plainKey, usesFlats } from '../music'
import { letGoAt } from '../piece/ringing'
import { meterOf } from './place'
import { tunedBy } from './rows'
import {
  type Sheet,
  type SheetFoot,
  type SheetNote,
  type SheetPart,
  type SheetSection,
  type SheetStroke,
} from './types'

/** Ticks in a beat. A file counts in quarters, as a piece does. */
const BEAT = 960
/** A tempo that moves is written anew this often, in beats. */
const STEP = 0.25
/** The channel of the drums, counted from 0, and how many there are. */
const DRUMS = 9
const CHANNELS = 16
/** A drum is struck and not held: this long at the most, in beats. */
const STRUCK = 0.25

/** The controller that is the sustain pedal, and what it is all the way down. */
const PEDAL = 64
const DOWN = 127

/**
 * What of a track is written first where several things fall on one tick. A
 * pedal that goes down as a key is let go holds it, and one that comes up with
 * a stroke lets go of what was before that.
 */
const TURNS = { said: 0, foot: 1, ends: 2, begins: 3 } as const

interface Event {
  readonly at: number
  readonly turn: number
  readonly bytes: readonly number[]
}

/** The file, byte for byte. */
export function midiOf(sheet: Sheet): Uint8Array {
  const tickOf = (beat: number): number => Math.max(0, Math.round((beat + sheet.pickup) * BEAT))
  const channelOf = channelsOf(sheet.parts)
  const parts = sheet.parts.flatMap((part) => tracksOf(part, channelOf.get(part) ?? 0, tickOf))
  const heard = parts.flatMap(({ keys, foot }) => [
    ...keys.map(({ until }) => until),
    ...foot.map(({ at }) => at),
  ])
  const ends = tickOf(sheet.beats)
  // What rings past the end of a piece is in its file. One that loops goes on at its start.
  const last = sheet.loop ? ends : heard.reduce((most, until) => Math.max(most, until), ends)
  return new Uint8Array(
    [
      [...words('MThd'), ...wide(6, 4), ...wide(1, 2), ...wide(parts.length + 1, 2)],
      wide(BEAT, 2),
      trackOf(timeOf(sheet, tickOf), last),
      ...parts.map(({ name, channel, keys, foot }) =>
        trackOf([said(0, 3, name), ...foot, ...strokesOf(keys, channel, last)], last),
      ),
    ].flat(),
  )
}

// --- Time -------------------------------------------------------------------------

/** The title, the meters, the keys, the tempi and the sections. */
function timeOf({ title, pickup, sections }: Sheet, tickOf: (beat: number) => number): Event[] {
  const events: Event[] = [said(0, 3, title)]
  /** What was written last of each kind, so that nothing is written twice. */
  const before = new Map<number, string>()
  const once = (at: number, kind: number, bytes: readonly number[] | undefined): void => {
    if (!bytes || before.get(kind) === String(bytes)) return
    before.set(kind, String(bytes))
    events.push({ at, turn: TURNS.said, bytes: [0xff, kind, bytes.length, ...bytes] })
  }
  if (pickup > 0) {
    once(0, 0x58, barsOf({ ...sections[0], beatsPerBar: pickup }) ?? barsOf(sections[0]))
    // Whatever a bar was before it, a section begins with one.
    before.delete(0x58)
    const { pulse, atSec, tempo } = sections[0]
    once(0, 0x51, pulse ? paceOf(atSec / pickup) : tempoOf(tempo[0], tempo[0]))
  }
  for (const section of sections) {
    const at = tickOf(section.beat)
    once(at, 0x58, barsOf(section))
    once(at, 0x59, keyOf(section))
    for (const [beat, bytes] of tempiOf(section)) once(tickOf(beat), 0x51, bytes)
    events.push(said(at, 6, section.name))
  }
  return events
}

/** The meter of a section, with a click for each beat. Undefined for one whose bars are no number of notes. */
function barsOf(section: SheetSection): number[] | undefined {
  const meter = meterOf(section)
  return meter && [meter[0], Math.log2(meter[1]), 24, 8]
}

/** How many sharps a key has, or flats under 0, and whether it is minor. Any other scale is written as the major one with its notes. */
function keyOf({ key }: SheetSection): number[] | undefined {
  if (!key) return undefined
  const { root, mode } = plainKey(key)
  const major = mode === 'minor' ? (root + 3) % 12 : root
  const sharps = (major * 7) % 12
  const isFlat = sharps > 6 || (sharps === 6 && usesFlats(key))
  const isMinor = (key.root + 3) % 12 === major
  return [(isFlat ? 256 + sharps - 12 : sharps) % 256, isMinor ? 1 : 0]
}

/** The tempi of a section, each with its beat: one, or a row of steps where it moves or gives and takes. */
function tempiOf({ beat, beats, tempo: [from, to], pulse }: SheetSection): [number, number[]][] {
  if (pulse) {
    return pulse.slice(1).map(([next, nextSec], i) => {
      const [at, atSec] = pulse[i]
      return [at, paceOf((nextSec - atSec) / (next - at))]
    })
  }
  if (from === to) return [[beat, tempoOf(from, to)]]
  const tempoAt = (inside: number): number => from + ((to - from) * inside) / beats
  return Array.from({ length: Math.ceil(beats / STEP) }, (_, i) => [
    beat + i * STEP,
    tempoOf(tempoAt(i * STEP), tempoAt(Math.min(beats, (i + 1) * STEP))),
  ])
}

/**
 * The microseconds of a beat over which the tempo goes evenly from one to the
 * other: those that all of that takes, so that no step moves what comes after.
 */
function tempoOf(from: number, to: number): number[] {
  const change = to / from - 1
  const slower = Math.abs(change) < 1e-9 ? 1 : Math.log1p(change) / change
  return paceOf((60 / from) * slower)
}

/** A beat of so many seconds. */
const paceOf = (seconds: number): number[] => wide(Math.round(1e6 * seconds), 3)

// --- Parts ------------------------------------------------------------------------

/** A key that is down from one tick to another. */
interface Key {
  readonly at: number
  until: number
  readonly key: number
  velocity: number
}

interface Track {
  readonly name: string
  readonly channel: number
  readonly keys: readonly Key[]
  /** What the pedal does. */
  readonly foot: readonly Event[]
}

/**
 * The channel of each part with notes. Every one has its own for as long as
 * there are any, and none has that of the drums. Where there are more parts
 * than channels, those with a pedal keep one of their own, since that holds
 * whatever else is on its channel, and the others share the rest.
 */
function channelsOf(parts: readonly SheetPart[]): ReadonlyMap<SheetPart, number> {
  const all = CHANNELS - 1
  // A part that has nothing but drums takes none of the others' channels.
  const pitched = parts.filter(({ notes }) => notes.length > 0)
  const footed = pitched.length > all ? pitched.filter(({ pedal }) => pedal) : []
  const alone = Math.min(footed.length, all - 1)
  const row = [...footed, ...pitched.filter((part) => !footed.includes(part))]
  return new Map(
    row.map((part, i) => {
      const channel = i < alone ? i : alone + ((i - alone) % (all - alone))
      return [part, channel < DRUMS ? channel : channel + 1]
    }),
  )
}

/** A part as one track, or as two where it has notes and drums: a recording with drums over its notes, or a drum that rings on one. */
function tracksOf(part: SheetPart, channel: number, tickOf: (beat: number) => number): Track[] {
  const { name, notes, strokes, pedal: { foot } = { foot: [] } } = part
  // One that is a quarter tone high would else have some of its notes rounded up and some down.
  const tuning = tunedBy(part)
  const down = (
    { beat, beats, strength }: SheetNote | SheetStroke,
    key: number,
    most = Infinity,
  ): Key => {
    const at = tickOf(beat)
    const until = Math.max(at + 1, tickOf(beat + Math.min(beats, most)))
    return { at, until, key, velocity: Math.min(127, Math.max(1, Math.round(strength * 127))) }
  }
  const own = notes.map((note) => {
    const key = down(note, Math.round(note.note - tuning))
    const caught = caughtAt(note, foot)
    return caught ? { ...key, until: Math.max(key.until, tickOf(caught.beat)) } : key
  })
  const drums = strokes.map((stroke) => down(stroke, stroke.key, STRUCK))
  const presses = foot.map(({ beat, depth }) => ({
    ...{ at: tickOf(beat), turn: TURNS.foot },
    bytes: [0xb0 + channel, PEDAL, Math.round(DOWN * depth)],
  }))
  const track = { name, channel, keys: oneByOne(own), foot: presses }
  const kit = { name, channel: DRUMS, keys: oneByOne(drums), foot: [] }
  if (drums.length === 0) return [track]
  if (own.length === 0) return [kit]
  return strokes.some(({ from }) => from.is === 'read')
    ? [track, { ...kit, name: `${name} (drums)` }]
    : [kit, { ...track, name: `${name} (notes)` }]
}

/** Where the pedal is down again, for a note that is struck while it is changed and written too short to be caught by it. */
const caughtAt = (note: SheetNote, foot: readonly SheetFoot[]): SheetFoot | undefined => {
  const until = letGoAt(note, foot)
  return until > note.atSec + note.durSec ? foot.find(({ atSec }) => atSec === until) : undefined
}

/**
 * Keys as one hand can press them: one that is struck again is let go before
 * that, and is then down for as long as any of its notes is heard.
 */
function oneByOne(keys: readonly Key[]): Key[] {
  const down = new Map<number, Key>()
  const all: Key[] = []
  for (const next of keys
    .filter(({ key }) => key >= 0 && key <= 127)
    .sort((a, b) => a.at - b.at || a.key - b.key)) {
    const before = down.get(next.key)
    if (before?.at === next.at) {
      before.until = Math.max(before.until, next.until)
      before.velocity = Math.max(before.velocity, next.velocity)
      continue
    }
    if (before && before.until > next.at) {
      next.until = Math.max(next.until, before.until)
      before.until = next.at
    }
    down.set(next.key, next)
    all.push(next)
  }
  return all
}

const strokesOf = (keys: readonly Key[], channel: number, last: number): Event[] =>
  keys
    .filter(({ at }) => at < last)
    .flatMap(({ at, until, key, velocity }) => [
      { at, turn: TURNS.begins, bytes: [0x90 + channel, key, velocity] },
      { at: Math.min(until, last), turn: TURNS.ends, bytes: [0x80 + channel, key, 64] },
    ])

// --- Bytes ------------------------------------------------------------------------

/** A track with all its events, each told by the ticks since the one before it, and its end. */
function trackOf(events: readonly Event[], last: number): number[] {
  let before = 0
  const bytes = [...events]
    .sort((a, b) => a.at - b.at || a.turn - b.turn)
    .concat({ at: last, turn: TURNS.begins, bytes: [0xff, 0x2f, 0] })
    .flatMap(({ at, bytes: own }) => {
      const since = at - before
      before = at
      return [...varying(since), ...own]
    })
  return [...words('MTrk'), ...wide(bytes.length, 4), ...bytes]
}

/** A text of a track: 3 is its name, and 6 a marker. */
function said(at: number, kind: number, text: string): Event {
  const letters = [...new TextEncoder().encode(text)]
  return { at, turn: TURNS.said, bytes: [0xff, kind, ...varying(letters.length), ...letters] }
}

const words = (text: string): number[] => [...text].map((sign) => sign.charCodeAt(0))

/** A number in so many bytes, the highest first. */
const wide = (value: number, bytes: number): number[] =>
  Array.from({ length: bytes }, (_, i) => Math.floor(value / 256 ** (bytes - 1 - i)) % 256)

/** A number in as many bytes as it takes, seven bits in each. All but the last have their eighth set. */
function varying(value: number): number[] {
  const bytes = [value % 128]
  for (let rest = Math.floor(value / 128); rest > 0; rest = Math.floor(rest / 128)) {
    bytes.unshift(128 + (rest % 128))
  }
  return bytes
}
