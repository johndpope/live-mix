// What the notes of a piece show without being heard: who plays when, how
// much of it is the same bar again, and which of them lie outside the chord
// and the key. None of this is a problem by itself. A wrong note can be the
// best one there is, and whoever wrote it can see here whether it was meant.

import { inKey, type MusicKey, pitchName, type TimedChord, usesFlats } from '../music'
import { type Section } from '../piece/format'
import { type HeldNote, type PlayedPart } from '../piece/perform'
import { type PlacedSection, type Timeline } from '../piece/timeline'
import { type NoteReport, type PartOutline } from './types'

/** Two notes of a bar that lie this near are in one place: a beat has so many. */
const PLACES_IN_A_BEAT = 48
/** A note that rubs against a chord tone is passed over when it is shorter, in beats. */
const RUBS_FROM = 1
/** Thirds and seconds whose lower note lies under this are more rumble than chord: B flat 2. */
const LOW = 46
const THIRD = 4

/** What one part plays, counted. */
export type PartNotes = Pick<PartOutline, 'range' | 'drums' | 'notes' | 'bars' | 'different'>

/** A bar of the piece: its number, from 0 for a pickup, and when it begins and ends. */
interface Bar {
  readonly number: number
  readonly startSec: number
  readonly endSec: number
}

export function countNotes(
  { part: { sound }, notes, held }: PlayedPart,
  timeline: Timeline,
  key: MusicKey | undefined,
): PartNotes {
  const bars = new Map<number, string[]>()
  const enter = (bar: number, what: string): void => {
    bars.set(bar, [...(bars.get(bar) ?? []), what])
  }
  for (const { beat, note } of notes) {
    const at = timeline.barAt(beat)
    enter(at.bar, `${Math.round((at.beat - 1) * PLACES_IN_A_BEAT)} ${note}`)
  }
  const all = barsOf(timeline)
  for (const each of held) {
    for (const { number } of all.filter((bar) => isHeldIn(each, bar, timeline))) {
      enter(number, `held ${each.note}`)
    }
  }
  const struck = [...notes, ...held].map(({ note }) => note)
  const named = (note: number): string => pitchName(note, key ? usesFlats(key) : false)
  const least = struck.reduce((low, note) => Math.min(low, note), Infinity)
  const most = struck.reduce((high, note) => Math.max(high, note), -Infinity)
  return {
    ...(isPitched(sound) && struck.length > 0 ? { range: [named(least), named(most)] } : {}),
    ...(sound.drums
      ? {
          drums: Object.keys(sound.drums).filter((name) =>
            struck.includes(sound.drums?.[name] ?? -1),
          ),
        }
      : {}),
    notes: notes.length,
    bars: bars.size,
    different: new Set([...bars.values()].map((bar) => bar.join())).size,
  }
}

/** Whether the notes of a part are pitches: those of a kit are drums, and a recording may have none. */
const isPitched = ({ drums, plays }: PlayedPart['part']['sound']): boolean =>
  drums === undefined && (plays.kind === 'instrument' || plays.note !== null)

function barsOf(timeline: Timeline): Bar[] {
  return timeline.places.flatMap(({ section, bar, beat }) =>
    Array.from({ length: section.bars }, (_, n) => ({
      number: bar + n,
      startSec: timeline.secondsAt(beat + n * section.beatsPerBar),
      endSec: timeline.secondsAt(beat + (n + 1) * section.beatsPerBar - 1e-6),
    })),
  )
}

/** Whether a note is held in a bar. In a piece that loops it can be held on into the next round. */
function isHeldIn({ atSec, durSec }: HeldNote, { startSec, endSec }: Bar, at: Timeline): boolean {
  const meets = (from: number): boolean => from < endSec - 1e-3 && from + durSec > startSec + 1e-3
  return meets(atSec) || (at.loop && meets(atSec - at.seconds))
}

// --- Outside ----------------------------------------------------------------------

/** The written notes that lie outside both the chord and the key, and those that rub against the chord. */
export function strangeNotes(
  parts: readonly PlayedPart[],
  timeline: Timeline,
): { outside: NoteReport[]; rubbing: NoteReport[] } {
  const outside = new Map<string, NoteReport>()
  const rubbing = new Map<string, NoteReport>()
  for (const { part, notes } of parts) {
    if (!isPitched(part.sound)) continue
    for (const note of notes) {
      const place = placeOf(note.beat, timeline)
      if (!note.written || !place) continue
      const { section } = place
      const chord = chordAt(section.chords, note.beat - place.beat)
      const tones = chord ? [chord.bass, ...chord.tones.map((tone) => chord.root + tone)] : []
      const has = (pitch: number): boolean => tones.some((tone) => (tone - pitch) % 12 === 0)
      if (has(note.note)) continue
      const strange = section.key !== undefined && !belongs(section.key, note.note)
      const beats = timeline.beatAt(note.atSec + note.durSec) - timeline.beatAt(note.atSec)
      const rubs = has(note.note - 1) && beats > RUBS_FROM - 0.1
      if (!strange && !rubs) continue
      const inBar = timeline.barAt(note.beat)
      const found: NoteReport = {
        ...{ part: part.name, section: section.name, bar: inBar.bar - place.bar + 1 },
        beat: Math.round(inBar.beat * 100) / 100,
        note: pitchName(note.note, section.key ? usesFlats(section.key) : false),
        ...{ over: chord?.symbol ?? null, times: 1 },
      }
      const list = strange ? outside : rubbing
      const name = [found.part, found.section, found.bar, found.beat, found.note].join('\n')
      list.set(name, { ...found, times: (list.get(name)?.times ?? 0) + 1 })
    }
  }
  return { outside: [...outside.values()], rubbing: [...rubbing.values()] }
}

/** A key with what is borrowed into it every day: a minor one has its sixth and seventh raised as well. */
const belongs = (key: MusicKey, note: number): boolean =>
  inKey(key, note) ||
  (key.scale === 'minor' && [9, 11].includes((((note - key.root) % 12) + 12) % 12))

const placeOf = (beat: number, { places }: Timeline): PlacedSection | undefined =>
  places.find((place) => beat >= place.beat && beat < place.beat + place.beats)

const chordAt = (chords: readonly TimedChord[], at: number): TimedChord['chord'] | undefined =>
  chords.find(({ beat, beats }) => at >= beat - 1e-6 && at < beat + beats - 1e-6)?.chord

/**
 * How many bars of the piece a part plays a third or less in where only
 * single notes are clear. A note that is still let go while the next one
 * begins is none of it: two notes are a third when they sound together for
 * half of the shorter one.
 */
export function lowThirds({ part, notes }: PlayedPart, timeline: Timeline): number {
  if (!isPitched(part.sound)) return 0
  const bars = new Set<number>()
  const low = notes.filter(({ note }) => note < LOW + THIRD)
  low.forEach((one, index) => {
    const end = one.atSec + one.durSec
    for (const other of low.slice(index + 1)) {
      const together = Math.min(end, other.atSec + other.durSec) - other.atSec
      if (together <= 0) break
      const apart = Math.abs(one.note - other.note)
      if (apart === 0 || apart > THIRD || Math.min(one.note, other.note) >= LOW) continue
      if (together >= Math.min(one.durSec, other.durSec) / 2) bars.add(timeline.barAt(one.beat).bar)
    }
  })
  return bars.size
}

/** How many notes are struck in a bar of each section as it is played, over all parts. */
export function notesPerBar(parts: readonly PlayedPart[], section: PlacedSection): number {
  const end = section.beat + section.beats
  const struck = parts.flatMap(({ notes }) =>
    notes.filter(({ beat }) => beat >= section.beat && beat < end),
  )
  return struck.length / section.section.bars
}

/** Whether a part does something in a section. */
export const playsIn = ({ name }: { readonly name: string }, { lines }: Section): boolean =>
  (lines.get(name)?.length ?? 0) > 0
