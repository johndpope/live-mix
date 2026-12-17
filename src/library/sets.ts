// Sounds that together are one instrument, found by the names of their files:
// they lie in a folder as one file for each note, named for it, and the names
// say how they fit. The sounds stay what they are in the library, and the
// instrument points at them. Where a file of its own says how they fit,
// ./instrument-file.ts reads it.

import { idOfText, noteName } from './entry'
import { familyOf, isCalledSkin, perhapsAlso } from './formats/family'
import {
  agreedOn,
  AS_A_SKIN,
  distanceInWords,
  keysOf,
  mostAgree,
  pitchOf,
  SAME_NOTE,
  toldNote,
} from './formats/heard-notes'
import { listed, short } from './formats/sentences'
import { readName, type NamedFacts, type NamedNote } from './names'
import {
  type InstrumentZone,
  type LibraryInstrument,
  type LibrarySound,
  type SoundPlace,
} from './types'
import { cleaned, plain, quoted } from './words'

// --- Files named by note --------------------------------------------------------------------

/** A file of a folder: one of the places of a sound. */
export interface FolderFile {
  readonly place: SoundPlace
  readonly sound: LibrarySound
}

interface Recording {
  readonly sound: LibrarySound
  readonly named: NamedFacts
  readonly note: NamedNote
}

/** Fewer notes than this are a few sounds that happen to be named alike. */
const FEWEST_NOTES = 3
/** An instrument goes on past its last recordings for an octave. */
const PAST_THE_END = 12
/** The root note that many a program writes into a file where nobody gave it one. */
const NOBODYS_ROOT = 60
/** From here on the library takes the pitch that was heard for the octave of a note. */
const HEARD = 0.5
/** From here on a pitch is reason enough to leave a recording out. */
const SURE = 0.7

/** The folder a file lies in: its path without the last part. */
export function directoryOf(path: string): string {
  return path.slice(0, Math.max(0, path.lastIndexOf('/')))
}

/**
 * The instruments that files named by note make: those of one folder whose
 * names differ in the note, the velocity and the take and in nothing else.
 */
export function findInstruments(sounds: readonly LibrarySound[]): LibraryInstrument[] {
  const folders = new Map<string, FolderFile[]>()
  for (const sound of sounds) {
    for (const place of sound.places) {
      const key = `${place.folder}\n${directoryOf(place.path)}`
      const files = folders.get(key)
      if (files) files.push({ place, sound })
      else folders.set(key, [{ place, sound }])
    }
  }
  return [...folders.values()].flatMap(instrumentsIn)
}

/**
 * The same for the files of one folder. What is away is no part of a set, until
 * all of it is. The order of the files makes no difference, or the next scan
 * could give the same instrument another id.
 */
export function instrumentsIn(files: readonly FolderFile[]): LibraryInstrument[] {
  const here = files.filter(({ place }) => !place.away)
  const all = [...(here.length > 0 ? here : files)]
  all.sort((a, b) => (a.place.path < b.place.path ? -1 : 1))
  let left = all.flatMap(({ place, sound }): Recording[] => {
    const named = readName(place.path)
    // Loops are named for their key, and a key is no place on a keyboard.
    if (!named.note || named.loop?.value === true || named.tempo) return []
    return [{ sound, named, note: named.note.value }]
  })
  const folder = directoryOf(files.at(0)?.place.path ?? '')
  const otherwise = cleaned(folder.slice(folder.lastIndexOf('/') + 1), 120) || 'Instrument'
  const found: LibraryInstrument[] = []
  // "6 String" and "12 String" are two guitars. A number is passed over only in
  // names that make no set with it.
  for (const shared of ['base', 'bare'] as const) {
    const sets = new Map<string, Recording[]>()
    for (const recording of left) {
      const key = plain(recording.named[shared])
      const set = sets.get(key)
      if (set) set.push(recording)
      else sets.set(key, [recording])
    }
    left = [...sets.values()].flatMap((set) => {
      const made = setOf(set[0].named[shared] || otherwise, folder, set)
      if (!made) return set
      found.push(made)
      return []
    })
  }
  return found
}

/** The note with the same letter that is nearest to another. */
const inOctaveOf = (note: number, near: number): number =>
  note + 12 * Math.round((near - note) / 12)

/** Whether two notes have the same letter, in whatever octave each of them is. */
const haveOneLetter = (a: number, b: number): boolean => Math.abs(inOctaveOf(a, b) - b) <= SAME_NOTE

/**
 * The root note that a file has in it. It shows where no pitch was heard, or
 * another: of any other recording the library says the note in the octave heard.
 */
function rootOf({ note, heard: { pitch } }: LibrarySound): number | null {
  if (note?.from !== 'file') return null
  const isHeard = pitch && pitch.sure >= HEARD && Math.abs(pitch.value - note.value) <= SAME_NOTE
  return isHeard ? null : note.value
}

/**
 * The note of a recording in a set that is so far from its names. A letter alone
 * is in the octave that the file gives, or else in the one that was heard.
 */
function noteOf({ sound, note: { midi, pitchClass } }: Recording, by: number): number | null {
  const told = toldNote(sound)
  if (told !== null) return told
  if (midi !== null) return midi + by
  const near = rootOf(sound) ?? pitchOf(sound, 0)
  return near === null ? null : inOctaveOf(pitchClass + by, near)
}

/** How far a set is from its names, in semitones, and what says so. */
interface Moved {
  readonly by: number
  readonly to: 'the root notes in the files' | 'the notes that were heard'
}

/**
 * Makers count octaves in two ways, and so does who reads their names. The root
 * notes in the files tell which it is, and what somebody said of one of them.
 */
function givenOctaves(set: readonly Recording[]): Moved | null {
  const given = set.flatMap(({ sound, note: { midi } }) => {
    const told = toldNote(sound)
    const root = told ?? rootOf(sound)
    if (midi === null || root === null) return []
    return [{ note: midi, off: root - midi, isChosen: told !== null || root !== NOBODYS_ROOT }]
  })
  const { by, those } = mostAgree(given, (by) => by % 12 === 0)
  const isGiven = those.some(({ isChosen }) => isChosen) && 2 * those.length > given.length
  return isGiven ? { by, to: 'the root notes in the files' } : null
}

/**
 * How far a set is from its names, or null where most of what was heard in it is
 * not what it is called: then what looked like notes are labels.
 */
function movedFrom(name: string, set: readonly Recording[]): Moved | null {
  const heard = set.flatMap(({ sound, note: { midi, pitchClass } }) => {
    // Who says that one file is another note says nothing of the rest.
    const pitch = toldNote(sound) === null ? pitchOf(sound, HEARD) : null
    if (pitch === null) return []
    const note = midi ?? inOctaveOf(pitchClass, pitch)
    return [{ note, off: pitch - note, hasOctave: midi !== null }]
  })
  // A letter alone says nothing of how the others count octaves.
  const inOctaves = heard.filter(({ hasOctave }) => hasOctave)
  const areSkins = isCalledSkin({ name, sounds: set.map(({ sound }) => sound) })
  // Three that agree are enough, or half of a few where they are one octave off.
  const { by, those } = agreedOn(inOctaves, (by, count) => {
    const areEnough = count >= FEWEST_NOTES || (Math.abs(by) === 12 && 2 * count >= set.length)
    return areEnough && !(areSkins && by === AS_A_SKIN)
  })
  const agreed = 2 * those.length >= inOctaves.length ? by : 0
  const isCalledSo = ({ by }: Moved): boolean =>
    2 * heard.filter(({ off }) => haveOneLetter(off, by)).length >= heard.length
  const given = givenOctaves(set)
  const ways = [...(given ? [given] : []), { by: agreed, to: 'the notes that were heard' } as const]
  return ways.find(isCalledSo) ?? null
}

function setOf(name: string, folder: string, set: readonly Recording[]): LibraryInstrument | null {
  const moved = movedFrom(name, set)
  if (!moved) return null
  const byNote = new Map<number, Recording[]>()
  const wrong: string[] = []
  const unplaced: string[] = []
  for (const recording of set) {
    const called = quoted(short(recording.named.name))
    const note = noteOf(recording, moved.by)
    if (note === null || note < 0 || note > 127) {
      unplaced.push(called)
      continue
    }
    // A low note can have hardly any of itself, and is heard an octave up.
    const pitch = pitchOf(recording.sound, SURE)
    if (pitch !== null && !haveOneLetter(note, pitch)) {
      wrong.push(`${called} (${noteName(pitch)})`)
      continue
    }
    const same = byNote.get(note)
    if (!same) byNote.set(note, [recording])
    else if (!same.some(({ sound }) => sound.id === recording.sound.id)) same.push(recording)
  }
  if (byNote.size < FEWEST_NOTES) return null

  const roots = [...byNote.keys()].sort((a, b) => a - b)
  const zones: InstrumentZone[] = []
  let groups = 0
  roots.forEach((rootNote, i) => {
    const recordings = byNote.get(rootNote) ?? []
    const lowNote =
      i === 0 ? Math.max(0, rootNote - PAST_THE_END) : Math.floor((roots[i - 1] + rootNote) / 2) + 1
    const highNote =
      i === roots.length - 1
        ? Math.min(127, rootNote + PAST_THE_END)
        : Math.floor((rootNote + roots[i + 1]) / 2)
    const hardness = ({ named }: Recording) => named.velocity?.value ?? 0
    const layers = [...new Set(recordings.map(hardness))].sort((a, b) => a - b)
    layers.forEach((layer, at) => {
      const takes = recordings
        .filter((recording) => hardness(recording) === layer)
        .sort((a, b) => (a.named.take?.value ?? 0) - (b.named.take?.value ?? 0))
      if (takes.length > 1) groups += 1
      takes.forEach(({ sound }, position) => {
        zones.push({
          sound: sound.id,
          rootNote,
          lowNote,
          highNote,
          ...(layers.length > 1 && {
            lowVelocity: Math.round((128 * at) / layers.length),
            highVelocity: Math.round((128 * (at + 1)) / layers.length) - 1,
          }),
          ...(sound.sustain && { loop: sound.sustain }),
          ...(takes.length > 1 && {
            turn: { group: groups, position: position + 1, of: takes.length },
          }),
        })
      })
    })
  })
  const notes: string[] = []
  if (moved.by !== 0) notes.push(saidOf(moved))
  if (wrong.length > 0) {
    notes.push(`Left out, since the note heard is not the one in the name: ${listed(wrong, 5)}.`)
  }
  if (unplaced.length > 0) {
    notes.push(
      `Left out, since their octave is not clear from the name or from the sound: ${listed(unplaced, 5)}.`,
    )
  }
  const sounds = [...byNote.values()].flat().map(({ sound }) => sound)
  const family = familyOf({ name, made: 'names', zones, folder, sounds })
  const tags = perhapsAlso({ name, zones, folder }, family)
  return instrumentOf({ name, made: 'names', zones, notes, sounds, family, tags })
}

function saidOf({ by, to }: Moved): string {
  const [way, far] = [by > 0 ? 'up' : 'down', distanceInWords(by)]
  return Math.abs(by) === 12
    ? `The names count octaves another way, so the set was moved ${way} ${far}, to ${to}.`
    : `The names are ${far} ${by > 0 ? 'under' : 'over'} ${to}, so the set was moved ${way} ${far}.`
}

/** What some sounds and their zones make together, with the tags that all of those sounds have. */
export function instrumentOf(
  made: Pick<
    LibraryInstrument,
    'name' | 'made' | 'zones' | 'envelope' | 'rangeDb' | 'notes' | 'family'
  > & {
    readonly sounds: readonly LibrarySound[]
    readonly tags?: readonly string[]
  },
): LibraryInstrument {
  const { name, zones, envelope, rangeDb, notes, family, sounds } = made
  const [first, ...rest] = sounds
  const shared = first.tags.filter((tag) => rest.every(({ tags }) => tags.includes(tag)))
  return {
    type: 'instrument',
    id: idOfText(JSON.stringify(envelope ? { zones, envelope } : zones)),
    name,
    family,
    made: made.made,
    zones,
    ...(envelope && { envelope }),
    ...(rangeDb !== undefined && { rangeDb }),
    ...keysOf(zones),
    tags: [...new Set([...(made.tags ?? []), ...shared])],
    notes: [...notes, ...unheard(zones)],
    places: [],
  }
}

/** How many zones the sampler looks at for a note, and how many it plays (cpp/devices/zone-sampler/zone_sampler.h). */
const [LOOKS_AT, PLAYS] = [16, 4]

/** What is said of an instrument that has more on a key than the sampler plays there. */
function unheard(zones: readonly InstrumentZone[]): string[] {
  // Of takes that play in turn those of one turn sound at once.
  const turns = new Map<number, number>()
  const ofOneTurn = zones.filter(({ turn }) => {
    if (!turn) return true
    if (!turns.has(turn.group)) turns.set(turn.group, turn.position)
    return turns.get(turn.group) === turn.position
  })
  const [layers, all] = [mostOnOneKey(ofOneTurn), mostOnOneKey(zones)]
  const said: string[] = []
  if (layers > PLAYS) {
    said.push(
      `Some of its keys have as many as ${layers} layers at once, and no more than ${PLAYS} of them are played.`,
    )
  }
  if (all > LOOKS_AT && all > layers) {
    said.push(
      `Some of its keys have as many as ${all} takes and layers to choose from, and only the first ${LOOKS_AT} are played.`,
    )
  }
  return said
}

/** How many zones lie on one key at one velocity, where that are the most. */
function mostOnOneKey(zones: readonly InstrumentZone[]): number {
  let most = 0
  for (let key = 0; key <= 127; key += 1) {
    // How many more there are at each velocity than at the one before it.
    const more = new Array<number>(129).fill(0)
    for (const { lowNote, highNote, lowVelocity = 0, highVelocity = 127 } of zones) {
      if (key < lowNote || key > highNote) continue
      more[lowVelocity] += 1
      more[highVelocity + 1] -= 1
    }
    let here = 0
    for (const change of more) {
      here += change
      most = Math.max(most, here)
    }
  }
  return most
}
