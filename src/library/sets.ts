// Sounds that together are one instrument, found by the names of their files:
// they lie in a folder as one file for each note, named for it, and the names
// say how they fit. The sounds stay what they are in the library, and the
// instrument points at them. Where a file of its own says how they fit,
// ./instrument-file.ts reads it.

import { idOfText, noteName } from './entry'
import { listed, short } from './formats/sentences'
import { readName, type NamedFacts, type NamedNote } from './names'
import {
  type Fact,
  type InstrumentZone,
  type LibraryInstrument,
  type LibrarySound,
  type SoundFamily,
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
/** How far a recording may be from the note it is named for, in semitones. */
const SAME_NOTE = 0.6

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
      const made = setOf(set[0].named[shared] || otherwise, set)
      if (!made) return set
      found.push(made)
      return []
    })
  }
  return found
}

/** The note that a person or a model said a recording is. */
function toldNote({ sound: { note } }: Recording): number | null {
  return note?.from === 'person' || note?.from === 'model' ? note.value : null
}

/** The pitch of a recording: what somebody said it is, or what was heard when that is as sure as `sure`. */
function pitchOf(recording: Recording, sure: number): number | null {
  const { pitch } = recording.sound.heard
  return toldNote(recording) ?? (pitch && pitch.sure >= sure ? pitch.value : null)
}

/** The note a recording is named for, taken to the octave heard when the name has a letter alone. */
function namedNote(recording: Recording): number | null {
  const { midi, pitchClass } = recording.note
  const pitch = pitchOf(recording, 0)
  if (midi !== null || pitch === null) return midi
  return pitchClass + 12 * Math.round((pitch - pitchClass) / 12)
}

/**
 * How far the recordings sound from their names, in semitones, where most of
 * those that can be checked agree on it. Null when they agree on nothing: then
 * what looked like notes are labels.
 */
function shiftOf(set: readonly Recording[]): number | null {
  const offs = set.flatMap((recording) => {
    const named = namedNote(recording)
    const pitch = pitchOf(recording, 0.5)
    if (named === null || pitch === null) return []
    // Who says that one file is another note says nothing of the rest, unless it is octaves off.
    if (toldNote(recording) !== null && (pitch - named) % 12 !== 0) return []
    return [pitch - named]
  })
  if (offs.length === 0) return 0
  let best = { shift: 0, files: offs.filter((off) => Math.abs(off) <= SAME_NOTE).length }
  for (const shift of new Set(offs.map((off) => Math.round(off)))) {
    const files = offs.filter((off) => Math.abs(off - shift) <= SAME_NOTE).length
    // Makers count octaves in two ways. Any other distance takes several files to believe.
    const likely = shift % 12 === 0 || files >= FEWEST_NOTES
    if (likely && files > best.files) best = { shift, files }
  }
  return best.files * 2 >= offs.length ? best.shift : null
}

function setOf(name: string, set: readonly Recording[]): LibraryInstrument | null {
  const shift = shiftOf(set)
  if (shift === null) return null
  const byNote = new Map<number, Recording[]>()
  const wrong: string[] = []
  const unplaced: string[] = []
  for (const recording of set) {
    const called = quoted(short(recording.named.name))
    const named = namedNote(recording)
    const note = toldNote(recording) ?? (named === null ? -1 : named + shift)
    if (note < 0 || note > 127) {
      unplaced.push(called)
      continue
    }
    const pitch = pitchOf(recording, 0.7)
    if (pitch !== null && Math.abs(pitch - note) > SAME_NOTE) {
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
  if (shift !== 0) notes.push(movedBy(shift))
  if (wrong.length > 0) {
    notes.push(`Left out, since the note heard is not the one in the name: ${listed(wrong, 5)}.`)
  }
  if (unplaced.length > 0) {
    notes.push(
      `Left out, since their octave is not clear from the name or from the sound: ${listed(unplaced, 5)}.`,
    )
  }
  const sounds = [...byNote.values()].flat().map(({ sound }) => sound)
  return instrumentOf({ name, made: 'names', zones, notes, sounds, family: familyOfMost(sounds) })
}

function movedBy(shift: number): string {
  const way = shift > 0 ? 'up' : 'down'
  const far = Math.abs(shift)
  if (far % 12 === 0) {
    const octaves = far === 12 ? 'an octave' : `${far / 12} octaves`
    return `The names count octaves another way, so the set was moved ${way} ${octaves}, to the notes that were heard.`
  }
  const steps = far === 1 ? 'a semitone' : `${far} semitones`
  return `The files sound ${steps} ${shift > 0 ? 'over' : 'under'} their names, so the set was moved ${way} to the notes that were heard.`
}

/** The family that most of some sounds are. It is as sure as they are of it together. */
export function familyOfMost(sounds: readonly LibrarySound[]): Fact<SoundFamily> {
  const all = new Map<SoundFamily, { sure: number; surest: Fact<SoundFamily> }>()
  for (const { family } of sounds) {
    const so = all.get(family.value)
    all.set(family.value, {
      sure: (so?.sure ?? 0) + family.sure,
      surest: so && so.surest.sure >= family.sure ? so.surest : family,
    })
  }
  const [most] = [...all.values()].sort((a, b) => b.sure - a.sure)
  const { value, from } = most.surest
  return { value, from, sure: Math.round((100 * most.sure) / sounds.length) / 100 }
}

/** What some sounds and their zones make together, with the tags that all of those sounds have. */
export function instrumentOf(
  made: Pick<LibraryInstrument, 'name' | 'made' | 'zones' | 'envelope' | 'notes' | 'family'> & {
    readonly sounds: readonly LibrarySound[]
    readonly tags?: readonly string[]
  },
): LibraryInstrument {
  const { name, zones, envelope, notes, family, sounds } = made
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
    lowNote: zones.reduce((low, zone) => Math.min(low, zone.lowNote), 127),
    highNote: zones.reduce((high, zone) => Math.max(high, zone.highNote), 0),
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
