// The low note of the last chord, where it stops before the rest. A chord that
// rings out stands on its lowest note. Where that one is let go first, or was
// written shorter, everything over it goes on with nothing under it. The end of
// all of it at once is something else, however long a room rings on after it, and
// so is a low note that dies away while it is held, as those of most instruments
// do. So it is looked for where a low key is let go while others are held, in the
// finished sound, so a room that carries it counts too. While anybody still
// strikes something, a bass that rests is no end. A noise that comes after it is
// one all the same.

import { type PlanarAudio } from '../../core/render/encode'
import { pitchName, usesFlats } from '../music'
import { type PlayedNote, type PlayedPart } from '../piece/perform'
import { groupOf } from '../piece/roles'
import { counted, quoted } from '../say'
import { playsCymbal } from '../sheet/cymbals'
import { type HeardPiece } from './heard'
import { type Found } from './moments'
import { inDb } from './rounds'
import { rounded } from './say'
import { type Band, FLOOR, smoothed, STEP_SEC, strengthIn } from './strength'
import { type Told } from './told'
import { type Remark } from './types'

/** A chord stands on what lies under this key, C3, and is held for so many seconds and more. */
const LOW = 48
const HELD_SEC = 1
/** So many keys that begin within so many seconds are a chord. They still sound a moment later. */
const KEYS = 3
const TOGETHER_SEC = 0.08
/** What lies over its low notes, in Hz. Between the two are its middle notes, which are no ground to stand on. */
const REST: Band = [200, 5000]
/** Such a note stops where the ground falls by so many dB more than the rest does in the same steps, 0.4 s, */
const FALLS = 10
const WITHIN = 80
/** and stays as far down for so many more, a second, */
const STAYS = 200
/** while the rest goes on for so many seconds before it is so many dB softer. */
const GOES_ON_SEC = 1.5
const GONE = 25
/** What lies further than this under the rest is no ground, in dB. */
const BESIDE = -15
/** It is looked for from so many seconds before a key is let go until so many after. */
const BEFORE_SEC = 0.15
const AFTER_SEC = 0.9

/** A note with the part that plays it. */
interface Low {
  readonly part: string
  readonly note: PlayedNote
}

/** Whether what a part strikes are the tones of a chord. A cymbal has none, whatever it is in the mix. */
const hasTones = ({ part }: PlayedPart): boolean =>
  !part.sound.drums &&
  part.role !== 'effect' &&
  groupOf(part.role) !== 'drums' &&
  !playsCymbal(part)

/**
 * Where the low note of a last chord stops before the rest of it does. It is low
 * by what is heard, where a piece tunes a part. Nothing is said of one that is
 * told to be another note, or to end sooner.
 */
export function lowNoteStops(
  { rendered }: HeardPiece,
  { isTold, tunedBy }: Pick<Told, 'isTold' | 'tunedBy'>,
): Found<Remark>[] {
  const { parts, prepared, audio } = rendered
  const { timeline, lap } = prepared
  if (lap !== undefined) return []
  const all = parts
    .filter(hasTones)
    .flatMap(({ part, notes }) => notes.map((note) => ({ part: part.name, note })))
  const chord = lastChord(all)
  const lows = chord.filter(
    ({ part, note }) =>
      note.note + tunedBy(part) < LOW &&
      endOf(note) - note.atSec >= HELD_SEC &&
      !isTold(part, note),
  )
  if (lows.length === 0) return []
  const start = Math.min(...lows.map(({ note }) => note.atSec))
  const last = from(audio, start)
  const [ground, rest] = [FLOOR, REST].map((band) =>
    Array.from(smoothed(strengthIn(last, band)), inDb),
  )
  const stops = lows.map((low) => ({ low, ...fallAt(endOf(low.note) - start, ground, rest) }))
  const { low, at, falls } = stops.reduce((most, each) => (each.falls > most.falls ? each : most))
  const later = ground.slice(at + WITHIN, at + WITHIN + STAYS)
  const isStop = falls >= FALLS && later.every((db) => db <= ground[at] - FALLS)
  const goesOn = rest.findIndex((db, step) => step > at && db < rest[at] - GONE)
  const goesOnSec = ((goesOn < 0 ? rest.length : goesOn) - at) * STEP_SEC
  const endSec = endOf(low.note)
  const isLast = parts.every(
    ({ part, notes }) => part.role === 'effect' || notes.every(({ atSec }) => atSec < endSec),
  )
  if (!isLast || !isStop || goesOnSec < GOES_ON_SEC || ground[at] - rest[at] < BESIDE) return []
  // By so many beats the longest of the others is held longer than a moment of it.
  const lastBeat = timeline.beatAt(Math.max(...chord.map(({ note }) => endOf(note))))
  const beatsFrom = (sec: number): number => Math.round(lastBeat - timeline.beatAt(sec))
  if (beatsFrom(endSec) < 1) return []
  // A pedal can hold it for longer than its key, and what is written is the key.
  const longer = counted(beatsFrom(low.note.atSec + low.note.durSec), 'beat')
  const { key } = timeline.places[timeline.places.length - 1].section
  const name = pitchName(low.note.note, key !== undefined && usesFlats(key))
  const said = `${quoted(low.part)} lets go of ${name} under the last chord, the rest of which rings on for ${rounded(goesOnSec)} s, and what lies from ${FLOOR.join(' to ')} Hz falls by ${rounded(falls, 0)} dB more than that rest: write that note ${longer} longer, or end the others with it`
  const where = [{ startSec: endSec, endSec: endSec + WITHIN * STEP_SEC, weight: falls }]
  return [{ its: { code: 'low_note_stops', said, parts: [low.part] }, where }]
}

/** When a note is over: once it is let go, or once the pedal lets go of it. */
const endOf = ({ atSec, durSec, ringsSec = durSec }: PlayedNote): number =>
  atSec + Math.max(durSec, ringsSec)

/** What sounds together when a chord is struck for the last time, or comes together note by note. */
function lastChord(all: readonly Low[]): Low[] {
  const starts = [...new Set(all.map(({ note }) => note.atSec))].sort((a, b) => b - a)
  for (const start of starts) {
    const sounding = all.filter(
      ({ note }) => note.atSec <= start + TOGETHER_SEC && endOf(note) > start + TOGETHER_SEC,
    )
    if (new Set(sounding.map(({ note }) => note.note)).size >= KEYS) return sounding
  }
  return []
}

/** Where the ground falls furthest beside the rest around the end of a note, and how far. */
function fallAt(
  endSec: number,
  ground: readonly number[],
  rest: readonly number[],
): { readonly at: number; readonly falls: number } {
  const first = Math.max(0, Math.floor((endSec - BEFORE_SEC) / STEP_SEC))
  const last = Math.min(ground.length - WITHIN, Math.floor((endSec + AFTER_SEC) / STEP_SEC))
  let most = { at: first, falls: 0 }
  for (let at = first; at < last; at += 1) {
    const its = ground[at] - ground[at + WITHIN]
    const falls = its - Math.max(0, rest[at] - rest[at + WITHIN])
    if (falls > most.falls) most = { at, falls }
  }
  return most
}

/** A sound from a second of it on. */
const from = ({ channels, sampleRate }: PlanarAudio, sec: number): PlanarAudio => ({
  sampleRate,
  channels: channels.map((each) => each.subarray(Math.round(sec * sampleRate))),
})
