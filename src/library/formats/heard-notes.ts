// The notes of an instrument as they are heard. Whoever puts a recording on the
// keys can do it by ear: it stays at the root that a device has when nobody
// gives another, or an octave off, since makers count octaves in two ways. That
// is no trouble to a hand that hears what it plays. Whoever writes a part for it
// writes the notes that are to be heard. So where its recordings agree on how
// far from their roots they sound, all of it is moved to where they do.

import { havePitch } from '../playable'
import {
  type InstrumentZone,
  type LibraryInstrument,
  type LibrarySound,
  SOUND_FAMILIES,
} from '../types'
import { quoted } from '../words'
import { listed, short } from './sentences'

/** Looks up what an instrument plays. */
export type SoundOf = (id: string) => LibrarySound | undefined

/** How far a recording can be from the note it is for, in semitones. */
export const SAME_NOTE = 0.6
/** From here on a pitch was surely heard. */
const SURE = 0.6
/**
 * What is struck so often and goes on for longer than so many seconds is a tune,
 * and its pitch is that of one of its notes: a hearing listens at eight places,
 * whatever lies between them. A shorter one can tremble, or have an echo.
 */
const SEVERAL_HITS = 4
const TUNE_SEC = 15

/** The note that a person or a model said a recording is. */
export const toldNote = ({ note }: LibrarySound): number | null =>
  note?.from === 'person' || note?.from === 'model' ? note.value : null

/** The note of a recording: what somebody said it is, or what was heard when that is as sure as `sure`. */
export function pitchOf(sound: LibrarySound, sure: number): number | null {
  const { pitch } = sound.heard
  return toldNote(sound) ?? (pitch && pitch.sure >= sure ? pitch.value : null)
}

/** A recording: the note that it is for, and how far over that it sounds, in semitones. */
export interface HeardAt {
  readonly note: number
  readonly off: number
}

/** A distance as a whole number of semitones, and the recordings that agree on it. */
interface Agreed<T extends HeardAt> {
  readonly by: number
  readonly those: readonly T[]
}

type IsLikely = (by: number, count: number) => boolean

/** The distance that most of some recordings agree on. It is none where as many are near to none. */
export function mostAgree<T extends HeardAt>(
  all: readonly T[],
  isLikely: IsLikely = () => true,
): Agreed<T> {
  const near = (by: number): T[] => all.filter(({ off }) => Math.abs(off - by) <= SAME_NOTE)
  let most: Agreed<T> = { by: 0, those: near(0) }
  for (const by of new Set(all.map(({ off }) => Math.round(off)))) {
    const those = near(by)
    if (those.length > most.those.length && isLikely(by, those.length)) most = { by, those }
  }
  return most
}

/**
 * The same for what was heard in them. A low note can have hardly anything of its
 * lowest partial, and is then heard an octave over itself, so that however many
 * of them there are, it is the higher half that tells the octave.
 */
export function agreedOn<T extends HeardAt>(heard: readonly T[], isLikely?: IsLikely): Agreed<T> {
  const most = mostAgree(heard, isLikely)
  const inOrder = [...heard].sort((a, b) => a.note - b.note)
  const { by } = mostAgree(inOrder.slice(inOrder.length >> 1))
  if (by < 0 || most.by <= by || (most.by - by) % 12 !== 0) return most
  const isNear = ({ off }: T): boolean =>
    [by, most.by].some((far) => Math.abs(off - far) <= SAME_NOTE)
  return { by, those: heard.filter(isNear) }
}

/**
 * How far from its note a drum can be heard that is at it. A skin does not ring
 * in harmonics: what a kettledrum rings in are, nearly, those of a note an octave
 * lower.
 */
export const AS_A_SKIN = -12

/** A distance in semitones, in words: `an octave`, `7 semitones`. */
export function distanceInWords(semitones: number): string {
  const far = Math.abs(semitones)
  if (far % 12 === 0) return far === 12 ? 'an octave' : `${far / 12} octaves`
  return far === 1 ? 'a semitone' : `${far} semitones`
}

/** The lowest and the highest key of some zones. */
export const keysOf = (
  zones: readonly InstrumentZone[],
): Pick<LibraryInstrument, 'lowNote' | 'highNote'> => ({
  lowNote: zones.reduce((low, zone) => Math.min(low, zone.lowNote), 127),
  highNote: zones.reduce((high, zone) => Math.max(high, zone.highNote), 0),
})

/**
 * An instrument with each key at the note that is heard, and a sentence that
 * says how far it was moved. It is the same one where its recordings do not say
 * that it sounds elsewhere. Its id stays that of what its file says, so that what
 * was said of it and what plays it still find it. `isSkin` is whether it is called
 * what a drum with a tuned skin is.
 */
export function atHeardNotes(
  instrument: LibraryInstrument,
  soundOf: SoundOf,
  isSkin: boolean,
  apart: Apart,
): LibraryInstrument {
  const isOfDrums = SOUND_FAMILIES[instrument.family.value] === 'drums'
  // The drums of a kit are struck by their names, whatever notes they have.
  if (isOfDrums && !havePitch(instrument.zones)) return instrument
  const played = withItsNotes(instrument, soundOf, apart)
  const by = notesHeard(played.zones, soundOf)?.by ?? 0
  const zones = played.zones.flatMap((zone) => movedZone(zone, by))
  if (by === 0 || (isSkin && by === AS_A_SKIN) || zones.length === 0) return played
  const all = played.zones.length
  return {
    ...played,
    ...{ zones, ...keysOf(zones) },
    notes: [saidOf(by, all, all - zones.length), ...played.notes],
  }
}

/**
 * The zones of groups that lie apart from what an instrument is played by, each
 * with the name of its group. ./parsed.ts says what those are.
 */
export type Apart = ReadonlyMap<InstrumentZone, string>

/**
 * An instrument without the groups that lie apart and do not have the notes of
 * their keys, such as chords, where the rest of it has its notes. That is so of a
 * group when more of its recordings are heard to be another note than its own, or
 * when none is heard to be its own and one to be several notes at once. Where
 * nothing is heard it can be its own.
 */
function withItsNotes(
  instrument: LibraryInstrument,
  soundOf: SoundOf,
  apart: Apart,
): LibraryInstrument {
  const rest = notesHeard(
    instrument.zones.filter((zone) => !apart.has(zone)),
    soundOf,
  )
  if (!rest) return instrument
  const groups = new Map<string, InstrumentZone[]>([...apart.values()].map((name) => [name, []]))
  for (const zone of instrument.zones) {
    const name = apart.get(zone)
    if (name !== undefined) groups.get(name)?.push(zone)
  }
  const gone = new Map<string, readonly InstrumentZone[]>()
  for (const [name, zones] of groups) {
    const heard = heardZones(zones, soundOf)
    const over = (by: number): number =>
      heard.filter(({ off }) => Math.abs(off - rest.by - by) <= SAME_NOTE).length
    const own = over(0)
    // An octave up says nothing: a low note with hardly any of itself is heard there, and so can a chord be.
    const others = heard.length - own - over(12)
    // Such low notes can also be taken for chords, but hardly ever all of those of a string.
    const areChords = own === 0 && zones.some((zone) => soundOf(zone.sound)?.heard.key)
    if (others > own || areChords) gone.set(name, zones)
  }
  if (gone.size === 0) return instrument
  const called = [...gone].map(([name, { length }]) => {
    if (name !== '') return quoted(short(name))
    return `${length} zone${length === 1 ? '' : 's'} in no named group`
  })
  const said = `Left out, since what is heard there is not the note of the key: ${listed(called, 8)}.`
  const zones = instrument.zones.filter((zone) => {
    const name = apart.get(zone)
    return name === undefined || !gone.has(name)
  })
  return { ...instrument, zones, ...keysOf(zones), notes: [said, ...instrument.notes] }
}

/** A zone whose note was surely heard, and how far that is from its root. */
interface HeardZone extends HeardAt {
  readonly zone: InstrumentZone
  readonly sound: LibrarySound
}

const followsKeys = ({ pitchTrack = 1 }: InstrumentZone): boolean => pitchTrack > 0

function heardZones(zones: readonly InstrumentZone[], soundOf: SoundOf): HeardZone[] {
  return zones.filter(followsKeys).flatMap((zone) => {
    const sound = soundOf(zone.sound)
    const pitch = sound ? pitchOf(sound, SURE) : null
    if (!sound || pitch === null) return []
    const note = zone.rootNote
    return [{ zone, sound, note, off: pitch + (zone.tuneCents ?? 0) / 100 - note }]
  })
}

/** Whether a note was surely heard in at least half of some zones that follow the keys. */
export const hasNotes = (zones: readonly InstrumentZone[], soundOf: SoundOf): boolean =>
  2 * heardZones(zones, soundOf).length >= zones.length

/**
 * How far from its roots an instrument sounds, in whole semitones, and whether
 * recordings at several roots agree on it. Null where that is not sure.
 */
export function notesHeard(
  zones: readonly InstrumentZone[],
  soundOf: SoundOf,
): { readonly by: number; readonly areNotes: boolean } | null {
  const all = heardZones(zones, soundOf)
  const isRight = ({ off }: HeardZone): boolean => Math.abs(off) <= SAME_NOTE
  /** The keys that have a recording which is at its root. */
  const right = new Uint8Array(128)
  for (const { zone } of all.filter(isRight)) right.fill(1, zone.lowNote, zone.highNote + 1)
  // What lies elsewhere than another one on its keys, which is at its root, is laid over that on purpose.
  const heard = all.filter(
    (one) => isRight(one) || !right.subarray(one.zone.lowNote, one.zone.highNote + 1).includes(1),
  )
  const { by, those: agreeing } = agreedOn(heard)
  // Recordings at several roots bear each other out. At one root alone it can be a tune.
  const areNotes = new Set(agreeing.map(({ zone }) => zone.rootNote)).size > 1
  const told = areNotes ? agreeing.length : agreeing.filter(({ sound }) => isOneNote(sound)).length
  const count = zones.filter(followsKeys).length - (all.length - heard.length)
  const isSure = told > heard.length - agreeing.length && 2 * told >= count
  return isSure ? { by, areNotes } : null
}

const isOneNote = (sound: LibrarySound): boolean =>
  toldNote(sound) !== null ||
  sound.heard.onsetsSec.length < SEVERAL_HITS ||
  sound.heard.seconds <= TUNE_SEC

/**
 * A zone so many semitones further up, or nothing where none of its keys is left
 * on the keyboard. What went on to an end of that still does.
 */
function movedZone(zone: InstrumentZone, by: number): InstrumentZone[] {
  const { rootNote: root, pitchTrack = 1, tuneCents = 0 } = zone
  const lowNote = zone.lowNote === 0 ? 0 : Math.max(0, zone.lowNote + by)
  const highNote = zone.highNote === 127 ? 127 : Math.min(127, zone.highNote + by)
  if (lowNote > highNote) return []
  const rootNote = Math.min(127, Math.max(0, root + by))
  // A root past an end is held there, and its recording is tuned by what is missing.
  const tuned = tuneCents + 100 * pitchTrack * (rootNote - root - by)
  return [
    { ...zone, rootNote, lowNote, highNote, ...(tuned !== tuneCents && { tuneCents: tuned }) },
  ]
}

function saidOf(by: number, zones: number, gone: number): string {
  const far = distanceInWords(by)
  const [sound, them] = zones === 1 ? ['recording sounds', 'it'] : ['recordings sound', 'them']
  const notes = zones === 1 ? 'the note' : 'the notes'
  const moved =
    `Its ${sound} ${far} ${by > 0 ? 'over' : 'under'} ${notes} that its file has ${them} at, ` +
    `so all of it was moved ${by > 0 ? 'up' : 'down'} ${far}: the note that is written is the note that is heard.`
  if (gone === 0) return moved
  const [has, was] = gone === 1 ? ['has', 'was'] : ['have', 'were']
  return `${moved} ${gone} of its ${zones} zones ${has} no key on the keyboard there, and ${was} left out.`
}
