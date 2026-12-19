// What the notes of a piece show without being heard: who plays when, how
// much of it is the same bar again, and which of them lie outside the chord
// and the key. None of this is a problem by itself. A wrong note can be the
// best one there is, and whoever wrote it can see here whether it was meant.
// A piece of a recording is no note: which ones sound in it, nobody wrote.

import { inKey, type MusicKey, pitchName, type TimedChord, usesFlats } from '../music'
import { loopIn, type Section } from '../piece/format'
import { type HeldNote, type PlayedNote, type PlayedPart } from '../piece/perform'
import { type Cut } from '../piece/play-cut'
import { groupOf } from '../piece/roles'
import { planLoop } from '../piece/takes'
import { type PlacedSection, type Timeline } from '../piece/timeline'
import { type Bar, barsOf, type InBar, placeOf, type Spot } from './moments'
import { type Told, type TunedBy, UNTOLD } from './told'
import { type NoteReport, type PartOutline } from './types'

/** Two notes of a bar that lie this near are in one place: a beat has so many. */
const PLACES_IN_A_BEAT = 48
/** How long a piece of a recording sounds in a bar is told apart by so many parts of a beat. */
const LENGTHS_IN_A_BEAT = 8
/** What is heard of something in a bar for less than this is none of that bar, in seconds. */
const SLIGHT_SEC = 1e-3
/** A note that rubs against a chord tone is passed over when it is shorter, in beats. */
const RUBS_FROM = 1
/** Thirds and seconds whose lower note lies under this are more rumble than chord: B flat 2. */
const LOW = 46
const THIRD = 4
/** Two notes nearer than this rub, and are told of by that. */
const HALF_STEP = 1.5

/** So many steps as a whole number. Half of one is always the next, whatever sum it came from. */
const whole = (steps: number): number => Math.round(steps + 1e-6)

/** What one part plays, counted. */
export type PartNotes = Pick<
  PartOutline,
  'range' | 'drums' | 'notes' | 'pieces' | 'bars' | 'different'
>

export function countNotes(
  { part: { sound }, notes, held }: PlayedPart,
  timeline: Timeline,
  key: MusicKey | undefined,
): PartNotes {
  const bars = new Map<number, string[]>()
  const enter = (bar: number, what: string): void => {
    bars.set(bar, [...(bars.get(bar) ?? []), what])
  }
  const [pieces, written] = [notes.filter(isPiece), notes.filter((note) => !isPiece(note))]
  for (const { beat, note } of written) {
    const at = timeline.barAt(beat)
    enter(at.bar, `${whole((at.beat - 1) * PLACES_IN_A_BEAT)} ${note}`)
  }
  const all = barsOf(timeline)
  for (const piece of pieces) {
    for (const [bar, what] of heardOf(piece, all, timeline)) enter(bar, what)
  }
  for (const each of held) {
    for (const { number } of all.filter((bar) => isHeldIn(each, bar, timeline))) {
      enter(number, `held ${heardAt(each, sound)}`)
    }
  }
  const struck = [...written.map(({ note }) => note), ...held.map((each) => heardAt(each, sound))]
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
    notes: written.length,
    ...(pieces.length > 0 ? { pieces: pieces.length } : {}),
    bars: bars.size,
    different: new Set([...bars.values()].map((bar) => bar.sort().join())).size,
  }
}

/** The note that is heard where one is held: a loop is brought to the key of the piece, away from that of its file. */
function heardAt({ note, bpm, key }: HeldNote, sound: PlayedPart['part']['sound']): number {
  const loop = loopIn(sound)
  const plan = loop && planLoop(loop, bpm, key)
  return plan && 'semitones' in plan ? note + plan.semitones : note
}

/** Whether it is a piece of a recording, and no note. */
export const isPiece = (note: PlayedNote): note is Cut => note.cut !== undefined

/**
 * Each bar that a piece of a recording is heard in, with what is heard of it
 * there: when it comes in, from where in the recording and which way, and for
 * how long. A loop is at its start again after its last beat.
 */
function* heardOf(
  { beat, durSec, cut: { from, to, loop, semitones } }: Cut,
  bars: readonly Bar[],
  timeline: Timeline,
): Generator<readonly [bar: number, what: string]> {
  const onSec = timeline.secondsAt(beat)
  const way = to > from ? 1 : -1
  const perSec = loop ? loop.plan.beats / loop.seconds : 2 ** (semitones / 12)
  const brought = loop ? [loop.plan.beats, loop.plan.semitones] : [semitones]
  const what = (atBeat: number, sinceSec: number, untilSec: number): string => {
    const there = whole((from + way * sinceSec * perSec) * PLACES_IN_A_BEAT)
    const round = loop ? Math.round(loop.plan.beats * PLACES_IN_A_BEAT) : undefined
    const beats = timeline.beatAt(onSec + untilSec) - timeline.beatAt(onSec + sinceSec)
    return [
      ...[whole(atBeat * PLACES_IN_A_BEAT), way, ...brought],
      round ? ((there % round) + round) % round : there,
      whole(beats * LENGTHS_IN_A_BEAT),
    ].join(' ')
  }
  const first = timeline.barAt(beat)
  // A pickup has no bar of its own. It is over where the first one begins.
  const firstEnds = bars.find(({ number }) => number === first.bar)?.endSec ?? bars[0].startSec
  yield [first.bar, what(first.beat - 1, 0, Math.min(durSec, firstEnds - onSec))]
  for (const roundSec of timeline.loop ? [0, timeline.seconds] : [0]) {
    for (const { number, startSec, endSec } of bars) {
      const sinceSec = startSec + roundSec - onSec
      if (sinceSec < SLIGHT_SEC || sinceSec > durSec - SLIGHT_SEC) continue
      yield [number, what(0, sinceSec, Math.min(durSec, endSec + roundSec - onSec))]
    }
  }
}

/** Whether the notes of a part are pitches: those of a kit are drums, and a recording may have none. */
const isPitched = ({ drums, plays }: PlayedPart['part']['sound']): boolean =>
  drums === undefined && (plays.kind === 'instrument' || plays.note !== null)

/** Whether a note is held in a bar. In a piece that loops it can be held on into the next round. */
function isHeldIn(
  { atSec, durSec }: Pick<HeldNote, 'atSec' | 'durSec'>,
  { startSec, endSec }: Bar,
  at: Timeline,
): boolean {
  const meets = (from: number): boolean =>
    from < endSec - SLIGHT_SEC && from + durSec > startSec + SLIGHT_SEC
  return meets(atSec) || (at.loop && meets(atSec - at.seconds))
}

/** The bars, by their numbers, in which a part strikes something, holds something or lets a recording run. */
export function barsPlayed(
  { notes, held }: PlayedPart,
  bars: readonly Bar[],
  timeline: Timeline,
): ReadonlySet<number> {
  const long = [...held, ...notes.filter(isPiece)]
  return new Set([
    ...notes.map(({ beat }) => timeline.barAt(beat).bar),
    ...bars
      .filter((bar) => long.some((each) => isHeldIn(each, bar, timeline)))
      .map(({ number }) => number),
  ])
}

// --- Outside ----------------------------------------------------------------------

/** A written note that does not belong where it is played. */
interface Strange {
  readonly how: 'outside' | 'rubbing'
  readonly found: NoteReport
  readonly note: PlayedNote
}

/** How long a note is meant to be: as long as it is written, whoever plays it. */
export const lasting = ({ durSec, writtenSec = durSec }: PlayedNote): number => writtenSec

/** Whether it is a recorded drum at the pitch it has, which nobody wrote. */
const isAsItIs = ({ note }: PlayedNote, { role, sound: { plays } }: PlayedPart['part']): boolean =>
  plays.kind === 'recording' && note === plays.note && groupOf(role) === 'drums'

/** Every time a written note lies outside both the chord and the key as it is heard, or rubs against the chord. */
function* strangeIn(
  parts: readonly PlayedPart[],
  timeline: Timeline,
  tunedBy: TunedBy,
): Generator<Strange> {
  for (const { part, notes } of parts) {
    if (!isPitched(part.sound)) continue
    for (const note of notes) {
      const place = placeOf(note.beat, timeline)
      if (!note.written || isPiece(note) || isAsItIs(note, part) || !place) continue
      const { section } = place
      const chord = chordAt(section.chords, note.beat - place.beat)
      const tones = chord ? [chord.bass, ...chord.tones.map((tone) => chord.root + tone)] : []
      const has = (pitch: number): boolean => tones.some((tone) => (tone - pitch) % 12 === 0)
      // A recording can be a little off the note it plays.
      const pitch = Math.round(note.note + tunedBy(part.name))
      if (has(pitch)) continue
      const strange = section.key !== undefined && !belongs(section.key, pitch)
      const beats = timeline.beatAt(note.atSec + lasting(note)) - timeline.beatAt(note.atSec)
      const rubs = has(pitch - 1) && beats > RUBS_FROM - 0.1
      if (!strange && !rubs) continue
      const inBar = timeline.barAt(note.beat)
      const found: NoteReport = {
        ...{ part: part.name, section: section.name, bar: inBar.bar - place.bar + 1 },
        beat: Math.round(inBar.beat * 100) / 100,
        note: pitchName(Math.round(note.note), section.key ? usesFlats(section.key) : false),
        ...{ over: chord?.symbol ?? null, times: 1 },
      }
      yield { how: strange ? 'outside' : 'rubbing', found, note }
    }
  }
}

/** Where the document has a note. */
const nameOf = ({ found }: Strange): string =>
  [found.part, found.section, found.bar, found.beat, found.note].join('\n')

/**
 * Those of them that nothing else tells of, that have no reason for what they
 * rub with, and that no chord has which is heard there and nobody wrote. A note
 * is written once, so it is told of once, however often its section comes.
 */
function untoldIn(
  parts: readonly PlayedPart[],
  timeline: Timeline,
  { isTold, isMeant, isBorrowed, tunedBy }: Told,
): readonly Strange[] {
  const all = [...strangeIn(parts, timeline, tunedBy)]
  const isWell = ({ how, found, note }: Strange): boolean =>
    isTold(found.part, note) ||
    isMeant(found.part, note) ||
    (how === 'outside' && found.over === null && isBorrowed(found.part, note))
  const well = new Set(all.filter(isWell).map(nameOf))
  return all.filter((each) => !well.has(nameOf(each)))
}

/** The written notes that lie outside both the chord and the key, and those that rub against the chord. */
export function strangeNotes(
  parts: readonly PlayedPart[],
  timeline: Timeline,
  told: Told = UNTOLD,
): { outside: NoteReport[]; rubbing: NoteReport[] } {
  const notes = { outside: new Map<string, NoteReport>(), rubbing: new Map<string, NoteReport>() }
  for (const each of untoldIn(parts, timeline, told)) {
    const [same, name] = [notes[each.how], nameOf(each)]
    same.set(name, { ...each.found, times: (same.get(name)?.times ?? 0) + 1 })
  }
  return { outside: [...notes.outside.values()], rubbing: [...notes.rubbing.values()] }
}

/** When each of them is heard, and whose it is where somebody else has one that is not meant. The longest is the plainest. */
export function strangeSpots(
  parts: readonly PlayedPart[],
  timeline: Timeline,
  how: Strange['how'],
  told: Told,
): Spot[] {
  const those = untoldIn(parts, timeline, told).filter((each) => each.how === how)
  const placeIn = ({ beat }: PlayedNote): number => whole(beat * PLACES_IN_A_BEAT)
  // A time is told by its beat, so it is of everybody who has one on that.
  const on = new Map<number, Set<string>>()
  for (const { found, note } of those) {
    const place = placeIn(note)
    on.set(place, (on.get(place) ?? new Set()).add(found.part))
  }
  const all = new Set(those.map(({ found }) => found.part))
  return those.map(({ note }) => {
    const { atSec, durSec, beat } = note
    const meant = [...(on.get(placeIn(note)) ?? [])]
    return {
      ...{ startSec: atSec, endSec: endsAt(atSec + durSec, timeline), weight: durSec, beat },
      ...(meant.length < all.size && { parts: meant }),
    }
  })
}

/** When a note is over in the file. What is held over the end of a piece that goes round is heard at its start. */
const endsAt = (sec: number, { loop, seconds }: Timeline): number =>
  loop ? Math.min(seconds, sec) : sec

/** A key with what is borrowed into it every day: a minor one has its sixth and seventh raised as well. */
export const belongs = (key: MusicKey, note: number): boolean =>
  inKey(key, note) ||
  (key.scale === 'minor' && [9, 11].includes((((note - key.root) % 12) + 12) % 12))

const chordAt = (chords: readonly TimedChord[], at: number): TimedChord['chord'] | undefined =>
  chords.find(({ beat, beats }) => at >= beat - 1e-6 && at < beat + beats - 1e-6)?.chord

/**
 * The bars of the piece in which a part begins a third or less where only
 * single notes are clear, each with when that is heard: from the second of the
 * two on. A note that is still let go while the next one begins is none of it:
 * two notes are a third when they are written together for half of the shorter
 * one. Nor are two that are told of as a half step.
 */
export function thirdsIn(
  { part, notes }: PlayedPart,
  timeline: Timeline,
  { isTold, tunedBy }: Pick<Told, 'isTold' | 'tunedBy'> = UNTOLD,
): ReadonlyMap<number, InBar> {
  const bars = new Map<number, InBar>()
  if (!isPitched(part.sound)) return bars
  // Whether a third is clear goes by what is heard of its keys, and not by where they lie.
  const under = LOW - tunedBy(part.name)
  const low = notes.filter((each) => !isPiece(each) && each.note < under + THIRD)
  low.forEach((one, index) => {
    const end = one.atSec + lasting(one)
    for (const other of low.slice(index + 1)) {
      const together = Math.min(end, other.atSec + lasting(other)) - other.atSec
      if (together <= 0) break
      const apart = Math.abs(one.note - other.note)
      if (apart === 0 || apart > THIRD || Math.min(one.note, other.note) >= under) continue
      if (together < Math.min(lasting(one), lasting(other)) / 2) continue
      const { atSec: startSec, beat } = other
      const both = { startSec, endSec: startSec + together }
      const isRub = apart < HALF_STEP && [one, other].every((each) => isTold(part.name, each, both))
      if (isRub) continue
      const { bar: number } = timeline.barAt(beat)
      const endSec = endsAt(both.endSec, timeline)
      const before = bars.get(number)
      const place = placeOf(beat, timeline)
      const first = before && before.startSec <= startSec ? before : { startSec, beat }
      bars.set(number, {
        ...{ startSec: first.startSec, beat: first.beat, number, place },
        endSec: Math.max(before?.endSec ?? endSec, endSec),
        weight: (before?.weight ?? 0) + together,
      })
    }
  })
  return bars
}

/** How many bars of the piece that is. */
export const lowThirds = (part: PlayedPart, timeline: Timeline): number =>
  thirdsIn(part, timeline).size

/** How many notes are struck and pieces begun in a bar of a section as it is played, over all parts. */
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
