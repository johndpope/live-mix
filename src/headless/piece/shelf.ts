// What a person has in their library, as something a part of a piece can play.
// What an entry is decides how it is played: a sound that is hit once as it
// was recorded, a note that can be held for as long as it is asked for, a loop
// at the tempo and in the key of the piece, and rain for as long as it rains.

import { type PlanarAudio } from '../../core/render/encode'
import { ZONE_SAMPLER_PARAMS } from '../../dsp/devices/zone-sampler.gen'
import { idOfText } from '../../library/entry'
import { isTold } from '../../library/judge-claims'
import { isDrum, isHeld, loopOf } from '../../library/loop'
import {
  type InstrumentZone,
  type LibraryEntry,
  type LibraryInstrument,
  type LibrarySound,
} from '../../library/types'
import { inline, type Workers } from '../jobs'
import { idAndName } from '../say'
import { type InstrumentSound, type PartSound, type RecordedSound } from './format'
import { FAMILY_ROLES } from './roles'
import { drumsOf } from './shelf-kit'
import { readied } from './shelf-ready'
import { stopsOf } from './shelf-stops'
import { loadZones } from './shelf-zones'
import { type FoundSound } from './sounds'
import { handOfRecording, playersOfRecording } from './whose-hand'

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
/** Less sure than this, a pitch that was heard says nothing of how far out of tune a recording is. */
const SURE = 0.5
/** How far a recording can be from the note it is named for, in semitones. */
const SAME_NOTE = 0.6

/**
 * The entry of a library with this id, as something a part can play. Undefined
 * for an id the library has not. What has to be made of its recordings before
 * they are played is made by `workers`.
 */
export async function shelfSound(
  shelf: Shelf,
  id: string,
  workers: Workers = inline,
): Promise<FoundSound | undefined> {
  const entry = shelf.get(id)
  if (!entry) return undefined
  const missing = await shelf.missing(id)
  if (missing) return { wrong: missing.said, near: entriesSaid(shelf, missing.near) }
  return {
    sound: {
      // An id can lead to what took the place of what had it.
      ...{ id, name: entry.name, content: entry.id, credit: shelf.credit(id) },
      role: FAMILY_ROLES[entry.family.value],
      hand: handOfRecording(entry),
      players: playersOfRecording(entry),
      ...(entry.type === 'sound' ? ofSound(shelf, entry) : ofInstrument(shelf, entry, workers)),
    },
  }
}

/** Entries as a refusal offers them: each by its id, with how it is called. */
export const entriesSaid = (shelf: Pick<Shelf, 'get'>, ids: readonly string[]): string[] =>
  ids.flatMap((id) => {
    const entry = shelf.get(id)
    return entry ? [idAndName({ id, name: entry.name })] : []
  })

/** What an entry is played by, and what that says of the rest. */
type Played = Pick<PartSound, 'plays'> & Partial<PartSound>

/** The lowest and the highest note a part can ask for of a recording that is at `root`. */
const around = (root: number): readonly [low: number, high: number] => [
  Math.max(0, root - REACH),
  Math.min(127, root + REACH),
]

/**
 * The same of a sound that a tune can be played on. Nothing for one that has no
 * note, for a drum, which is struck, and for what goes round, which runs.
 */
export function tuneOf(sound: LibrarySound): readonly [low: number, high: number] | undefined {
  if (isDrum(sound) || loopOf(sound) !== undefined) return undefined
  const note = noteOf(sound)
  return note === null ? undefined : around(Math.round(note))
}

function ofSound(shelf: Shelf, sound: LibrarySound): Played {
  const note = noteOf(sound)
  if (note === null) return { plays: recordingOf(shelf, sound, note) }
  const root = Math.round(note)
  const range = around(root)
  if (!isHeld(sound)) return { range, plays: recordingOf(shelf, sound, note) }
  const zone: InstrumentZone = {
    ...{ sound: sound.id, rootNote: root, tuneCents: 100 * (root - note) },
    ...{ lowNote: range[0], highNote: range[1], loop: sound.sustain },
  }
  // Its note and where it repeats are no part of its samples, so its id does not tell them.
  const content = idOfText(JSON.stringify(zone))
  return { range, content, plays: zonesPlayed(shelf, sound, [zone]) }
}

function ofInstrument(shelf: Shelf, instrument: LibraryInstrument, workers: Workers): Played {
  const { lowNote, highNote, zones } = instrument
  const plays = zonesPlayed(shelf, instrument, zones)
  const drums = drumsOf(shelf, instrument)
  const stops = stopsOf(shelf, instrument)
  const kit = { plays, ...(stops && { stops }) }
  // A kit is as loud as its drums were struck.
  if (drums) return { role: 'drums', hand: 'drums', drums, ...kit }
  return readied(shelf, instrument, { range: [lowNote, highNote], ...kit }, workers)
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

/**
 * The note a recording sounds at, with the part of a semitone it is out of tune
 * by. One of several notes is at the first note of its key that is nearest to
 * C4, so that a part that asks for that note hears it as it was recorded.
 */
export function noteOf(sound: LibrarySound): number | null {
  const { note, key, keyRoot, heard } = sound
  if (!note) {
    const root = key?.value.root ?? keyRoot?.value
    if (root === undefined || isDrum(sound)) return null
    return root > 6 ? 48 + root : 60 + root
  }
  const apart = heard.pitch && heard.pitch.sure >= SURE ? heard.pitch.value - note.value : 0
  // In another octave it can be told all the same: makers count octaves in two ways.
  const off = apart - 12 * Math.round(apart / 12)
  return Math.abs(off) <= SAME_NOTE ? note.value + off : note.value
}

const recordingOf = (
  shelf: Shelf,
  sound: LibrarySound,
  note: number | null,
): PartSound['plays'] => ({
  ...{ kind: 'recording', note, loop: loopOf(sound) },
  ...{ seconds: sound.heard.seconds, onsetsSec: sound.heard.onsetsSec },
  ...(!sound.loop.value && isTold(sound.loop.from) && ONE_NOTE),
  takes: async () => [await shelf.audio(sound.id)],
})

/** What a recording has of which somebody said that it is no loop: it is struck as it is, whatever was heard in it. */
const ONE_NOTE = { isOneNote: true } as const
export const isOneNote = (plays: RecordedSound): boolean => 'isOneNote' in plays
