// Sounds that together are one instrument. Some lie in a folder as one file for
// each note, named for it, and the names say how they fit. For others a file of
// its own says so, in one of two formats the package reads. Either way the
// sounds stay what they are in the library, and the instrument points at them.

import { parseDspreset } from '../dsp/zones/dspreset'
import { type ParsedInstrument } from '../dsp/zones/report'
import { parseSfz } from '../dsp/zones/sfz'
import { normalizeZoneMap, type ResolvedZone } from '../dsp/zones/zone-map'
import { idOfText, noteName } from './entry'
import {
  type InstrumentFileKind,
  type InstrumentHost,
  type MadeInstrument,
  type NamedSound,
} from './instrument-host'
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

/** A text that came out of a file or a name, short enough for a sentence. */
const short = (text: string): string => cleaned(text, 80)

/** A sentence with eight names in it is no longer than this. */
const LONGEST_SENTENCE = 600

/** The first of some texts, and how many more there are. */
const listed = (all: readonly string[], most: number): string =>
  all.length > most
    ? `${all.slice(0, most).join(', ')} and ${all.length - most} more`
    : all.join(', ')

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
function familyOfMost(sounds: readonly LibrarySound[]): Fact<SoundFamily> {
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

function instrumentOf(
  made: Pick<LibraryInstrument, 'name' | 'made' | 'zones' | 'notes' | 'family'> & {
    readonly sounds: readonly LibrarySound[]
    readonly tags?: readonly string[]
  },
): LibraryInstrument {
  const { name, zones, notes, family, sounds } = made
  const [first, ...rest] = sounds
  const shared = first.tags.filter((tag) => rest.every(({ tags }) => tags.includes(tag)))
  return {
    type: 'instrument',
    id: idOfText(JSON.stringify(zones)),
    name,
    family,
    made: made.made,
    zones,
    lowNote: zones.reduce((low, zone) => Math.min(low, zone.lowNote), 127),
    highNote: zones.reduce((high, zone) => Math.max(high, zone.highNote), 0),
    tags: [...new Set([...(made.tags ?? []), ...shared])],
    notes,
    places: [],
  }
}

// --- Files that say how sounds fit together -----------------------------------------------------

/** A sound that a file names by its path alone, with the file's own `default_path` before it. */
const beside = (path: string): NamedSound => ({
  name: path.split(/[\\/]/).at(-1) ?? path,
  beside: path,
})

/**
 * How much text one reading may include, each file counting for a thousand
 * signs more than it has. A file that includes itself twice doubles with every
 * level, so without an end to it one short file could take all the memory there
 * is. Ten thousand sounds at a hundred signs each are a fifth of this.
 */
const MOST_INCLUDED = 5_000_000

/**
 * Reads an sfz file whose includes are asked for between one reading and the
 * next, and then the sounds it plays: where a held one repeats, its own file
 * may be the only one to say.
 */
async function readSfz(
  text: string,
  host: Pick<InstrumentHost, 'include'> & {
    sound(path: string): Promise<LibrarySound | undefined>
  },
): Promise<ParsedInstrument> {
  const texts = new Map<string, string | undefined>()
  const loops = new Map<string, { start: number; end: number }>()
  for (;;) {
    const missing = new Set<string>()
    let included = 0
    const read = parseSfz(text, {
      include: (path) => {
        const known = texts.get(path)
        if (!texts.has(path)) missing.add(path)
        if (known === undefined) return undefined
        included += 1000 + known.length
        return included > MOST_INCLUDED ? undefined : known
      },
      loop: (sample) => loops.get(sample),
    })
    for (const path of missing) texts.set(path, await host.include(path))
    if (missing.size > 0) continue
    if (loops.size > 0) return read
    for (const { sample } of read.map.zones) {
      const { sustain } = (await host.sound(sample)) ?? {}
      if (sustain) loops.set(sample, { start: sustain.startFrame, end: sustain.endFrame })
    }
    if (loops.size === 0) return read
  }
}

/** Whether a reader says something in a whole sentence, as of what plays only under some condition. */
const isSentence = (warning: string): boolean => /^[A-Z\d].*\.$/.test(warning)

/**
 * The instrument that a file makes of the sounds it names, or why it makes none,
 * in a sentence. What it is to be handed, a text or bytes, is in
 * `INSTRUMENT_FILES`. `notes` says what was left out.
 */
export async function readInstrumentFile(
  content: string | Uint8Array,
  kind: InstrumentFileKind,
  host: InstrumentHost,
  name: string,
): Promise<MadeInstrument> {
  if (kind === 'adg' || kind === 'adv' || kind === 'exs' || typeof content !== 'string') {
    return { refused: 'Instruments of this kind are not read yet.' }
  }
  const text = content
  // A sound is asked for once, however often it is wanted.
  const asked = new Map<string, Promise<LibrarySound | undefined>>()
  const soundAt = (path: string): Promise<LibrarySound | undefined> => {
    const answer = asked.get(path) ?? host.sound(beside(path))
    asked.set(path, answer)
    return answer
  }
  const read =
    kind === 'sfz'
      ? await readSfz(text, { include: (path) => host.include(path), sound: soundAt })
      : parseDspreset(text)
  const { zones } = normalizeZoneMap(read.map).map
  if (zones.length === 0) {
    const why = read.warnings.find(isSentence)
    if (why !== undefined) return { refused: cleaned(why, LONGEST_SENTENCE) }
    const wanted = kind === 'sfz' ? 'a <region> with a sample=' : 'a <sample> with a path'
    return { refused: `The file names no sound to play: there would be ${wanted} for each.` }
  }
  const paths = [...new Set(zones.map((zone) => zone.sample))]
  const found = new Map<string, LibrarySound>()
  for (const path of paths) {
    const sound = await soundAt(path)
    if (sound) found.set(path, sound)
  }
  const missing = paths.filter((path) => !found.has(path)).map((path) => quoted(short(path)))
  if (found.size === 0) {
    return {
      refused: `None of the ${paths.length} sounds it names was found. The first is ${missing[0]}.`,
    }
  }
  const sounds = [...found.values()]
  const called = cleaned(name, 120) || 'Instrument'
  const named = readName(called.replaceAll('/', ' '))
  return instrumentOf({
    name: called,
    made: kind,
    zones: zones.flatMap((zone) => {
      const sound = found.get(zone.sample)
      return sound ? [zoneOf(zone, sound)] : []
    }),
    notes: leftOut(read, zones, missing, paths.length),
    sounds,
    family: named.family ? { ...named.family, from: 'name' } : familyOfMost(sounds),
    tags: named.tags,
  })
}

function zoneOf(zone: ResolvedZone, sound: LibrarySound): InstrumentZone {
  const { seconds, sampleRate } = sound.heard
  const { loop, roundRobin: robin } = zone
  const frames = Math.round(seconds * sampleRate)
  // A file that gives no points means the ones its sounds carry.
  const points =
    loop?.start === 0 && loop.end === 0 && sound.sustain
      ? sound.sustain
      : loop && { startFrame: loop.start, endFrame: loop.end || zone.end || frames }
  const crossfadeSec = loop && (loop.crossfade / sampleRate || loop.crossfadeSec)
  return {
    sound: sound.id,
    rootNote: zone.rootKey,
    ...(zone.tuneCents !== 0 && { tuneCents: zone.tuneCents }),
    lowNote: zone.loKey,
    highNote: zone.hiKey,
    ...((zone.loVel > 0 || zone.hiVel < 127) && {
      lowVelocity: zone.loVel,
      highVelocity: zone.hiVel,
    }),
    ...(zone.gainDb !== 0 && { gainDb: zone.gainDb }),
    ...(zone.pan !== 0 && { pan: zone.pan }),
    ...(zone.start > 0 && { startFrame: zone.start }),
    ...(zone.end > 0 && { endFrame: zone.end }),
    ...(points && { loop: { ...points, ...(crossfadeSec && { crossfadeSec }) } }),
    ...(robin && { turn: { group: robin.group, position: robin.position, of: robin.length } }),
  }
}

/** What an instrument's file asks for that was not found or cannot be kept, in words. */
function leftOut(
  { unsupported, hints, warnings }: ParsedInstrument,
  zones: readonly ResolvedZone[],
  missing: readonly string[],
  sounds: number,
): string[] {
  const notes: string[] = []
  if (missing.length > 0) {
    const were = missing.length === 1 ? 'was' : 'were'
    notes.push(
      `${missing.length} of its ${sounds} sounds ${were} not found: ${listed(missing, 3)}.`,
    )
  }
  const unkept = unsupported.map(({ name }) => cleaned(name, 40))
  if (hints.attackSec !== undefined) unkept.push('its attack')
  if (hints.releaseSec !== undefined) unkept.push('its release')
  if (zones.some(({ pitchTrack }) => pitchTrack < 1)) unkept.push('a pitch that stays on every key')
  if (zones.some(({ loop }) => loop?.mode === 'sustain')) unkept.push('loops that end with the key')
  if (unkept.length > 0)
    notes.push(`The file also asks for what is not kept: ${listed(unkept, 8)}.`)
  notes.push(...warnings.filter(isSentence).map((said) => cleaned(said, LONGEST_SENTENCE)))
  // Where a loop has no points, those of the sound were taken.
  const other = new Set(
    warnings
      .filter((said) => !isSentence(said) && !said.includes('loop points kept in the audio'))
      .map(short),
  )
  if (other.size > 0) notes.push(`Its reader says: ${listed([...other], 3)}.`)
  return notes
}
