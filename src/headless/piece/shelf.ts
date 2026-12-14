// What a person has in their library, as something a part of a piece can play.
// What an entry is decides how it is played: a sound that is hit once as it
// was recorded, a note that can be held for as long as it is asked for, a loop
// at the tempo and in the key of the piece, and rain for as long as it rains.

import { type PlanarAudio } from '../../core/render/encode'
import { ZONE_SAMPLER_PARAMS } from '../../dsp/devices/zone-sampler.gen'
import { idOfText } from '../../library/entry'
import { type LoopFacts } from '../../library/fit'
import {
  type InstrumentZone,
  type LibraryEntry,
  type LibraryInstrument,
  type LibrarySound,
  SOUND_FAMILIES,
} from '../../library/types'
import { type InstrumentSound, type PartSound } from './format'
import { FAMILY_ROLES } from './roles'
import { drumsOf } from './shelf-kit'
import { readied } from './shelf-ready'
import { loadZones } from './shelf-zones'
import { type FoundSound } from './sounds'

/** What a piece needs of a library. */
export interface Shelf {
  get(id: string): LibraryEntry | undefined
  /** Why an entry cannot be played now, in a sentence, with others like it that can. Null when it can. */
  missing(id: string): Promise<{ readonly said: string; readonly near: readonly string[] } | null>
  /** The samples of a sound. */
  audio(id: string): Promise<PlanarAudio>
  /** What the licence of an entry asks to be said where it is used. */
  credit(id: string): string | undefined
}

/** How far from its own note a recording is played, in semitones. */
const REACH = 24
/** A recording of a place that is shorter than this is one sound that was heard there, in seconds. */
const PLACE_SEC = 4
/** Less sure than this, a pitch that was heard says nothing of how far out of tune a recording is. */
const SURE = 0.5
/** How far a recording can be from the note it is named for, in semitones. */
const SAME_NOTE = 0.6

/** The entry of a library with this id, as something a part can play. Undefined for an id the library has not. */
export async function shelfSound(shelf: Shelf, id: string): Promise<FoundSound | undefined> {
  const entry = shelf.get(id)
  if (!entry) return undefined
  const missing = await shelf.missing(id)
  if (missing) return { wrong: missing.said, near: missing.near }
  return {
    sound: {
      ...{ id, name: entry.name, content: id, credit: shelf.credit(id) },
      role: FAMILY_ROLES[entry.family.value],
      ...(entry.type === 'sound' ? ofSound(shelf, entry) : ofInstrument(shelf, entry)),
    },
  }
}

/** What an entry is played by, and what that says of the rest. */
type Played = Pick<PartSound, 'plays'> & Partial<PartSound>

function ofSound(shelf: Shelf, sound: LibrarySound): Played {
  const note = noteOf(sound)
  if (note === null) return { plays: recordingOf(shelf, sound, note) }
  const root = Math.round(note)
  const range = [Math.max(0, root - REACH), Math.min(127, root + REACH)] as const
  if (!isHeld(sound)) return { range, plays: recordingOf(shelf, sound, note) }
  const zone: InstrumentZone = {
    ...{ sound: sound.id, rootNote: root, tuneCents: 100 * (root - note) },
    ...{ lowNote: range[0], highNote: range[1], loop: sound.sustain },
  }
  // Its note and where it repeats are no part of its samples, so its id does not tell them.
  const content = idOfText(JSON.stringify(zone))
  return { range, content, plays: zonesPlayed(shelf, sound, [zone]) }
}

function ofInstrument(shelf: Shelf, instrument: LibraryInstrument): Played {
  const { lowNote, highNote, zones } = instrument
  const plays = zonesPlayed(shelf, instrument, zones)
  const drums = drumsOf(shelf, instrument)
  // A kit is as loud as its drums were struck.
  if (drums) return { role: 'drums', drums, plays }
  return readied(shelf, instrument, { range: [lowNote, highNote], plays })
}

/** Recordings over the keys, each read once the notes that play it are known. */
function zonesPlayed(
  shelf: Shelf,
  { id, name }: LibraryEntry,
  zones: readonly InstrumentZone[],
): InstrumentSound {
  // As they were recorded: the sampler comes with its tone turned down a little.
  const params = { tone: ZONE_SAMPLER_PARAMS.tone.max }
  return {
    kind: 'instrument',
    patch: {
      ...{ id, name, category: 'instrument', description: '', effects: [] },
      instrument: { deviceId: 'zone-sampler', params },
    },
    zones(notes) {
      // A part can set it otherwise, and how fast a recording goes by is one of the settings.
      return loadZones(shelf, name, zones, notes, this.patch.instrument)
    },
  }
}

// --- What a sound is ----------------------------------------------------------------

const isDrum = ({ family }: LibrarySound): boolean => SOUND_FAMILIES[family.value] === 'drums'

/**
 * The note a recording sounds at, with the part of a semitone it is out of tune
 * by. One of several notes is at the first note of its key that is nearest to
 * C4, so that a part that asks for that note hears it as it was recorded.
 */
function noteOf(sound: LibrarySound): number | null {
  const { note, key, heard } = sound
  if (!note) {
    if (!key || isDrum(sound)) return null
    const { root } = key.value
    return root > 6 ? 48 + root : 60 + root
  }
  const apart = heard.pitch && heard.pitch.sure >= SURE ? heard.pitch.value - note.value : 0
  // In another octave it can be told all the same: makers count octaves in two ways.
  const off = apart - 12 * Math.round(apart / 12)
  return Math.abs(off) <= SAME_NOTE ? note.value + off : note.value
}

/** What goes on, whether or not it was made to go round: what a piece wants of rain is that it rains. */
function isPlace({ family, loop, tempo, beats, heard }: LibrarySound): boolean {
  if (!['ambience', 'texture', 'noise'].includes(family.value)) return false
  if (heard.seconds < PLACE_SEC) return false
  if (!loop.value) return loop.from !== 'person' && loop.from !== 'model'
  // One that was made to a beat keeps it. A beat that was only measured in rain is none.
  return ![tempo, beats].some((fact) => fact !== null && fact.from !== 'sound')
}

const hasHits = ({ heard }: LibrarySound): boolean => heard.onsetsSec.length > 1
const hasBeat = ({ tempo, beats }: LibrarySound): boolean => tempo !== null || beats !== null

/** A note that can be held: its file says between which points. Programs write the two ends of a loop there as well. */
const isHeld = (sound: LibrarySound): boolean =>
  sound.sustain !== undefined &&
  !isDrum(sound) &&
  !isPlace(sound) &&
  !(sound.loop.value && (hasBeat(sound) || hasHits(sound)))

/** How a sound goes round. Undefined for one that is played once. */
function loopOf(sound: LibrarySound): LoopFacts | 'bed' | undefined {
  if (isPlace(sound)) return 'bed'
  if (!sound.loop.value) return undefined
  const hits = hasHits(sound)
  const effect = SOUND_FAMILIES[sound.family.value] === 'effects'
  if (!hasBeat(sound) && (effect || !hits)) return 'bed'
  return {
    ...{ seconds: sound.heard.seconds, hits },
    ...{ tempo: sound.tempo?.value, beats: sound.beats?.value },
    key: isDrum(sound) ? null : sound.key?.value,
  }
}

const recordingOf = (
  shelf: Shelf,
  sound: LibrarySound,
  note: number | null,
): PartSound['plays'] => ({
  ...{ kind: 'recording', note, loop: loopOf(sound) },
  ...{ seconds: sound.heard.seconds, onsetsSec: sound.heard.onsetsSec },
  takes: async () => [await shelf.audio(sound.id)],
})
