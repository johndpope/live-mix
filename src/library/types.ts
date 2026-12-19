// What is known of a sound of a person's own, and how it came to be known.
// Everything here is plain data: it is kept as JSON, crosses from thread to
// thread, and is what a search answers with.

import { type InstrumentFileKind } from './instrument-host'

// --- What a sound can be --------------------------------------------------------

/** The families of sound, and what each is a kind of. */
export const SOUND_FAMILIES = {
  kick: 'drums',
  snare: 'drums',
  clap: 'drums',
  rim: 'drums',
  hat: 'drums',
  cymbal: 'drums',
  tom: 'drums',
  shaker: 'drums',
  percussion: 'drums',
  /** Several drums playing together: a groove, a fill, a break. */
  beat: 'drums',
  /** An instrument with a drum on each of its keys. One recording is never a kit. */
  kit: 'drums',
  bass: 'tuned',
  piano: 'tuned',
  /** Electric piano, harpsichord, clavinet, accordion and what else has keys. */
  keys: 'tuned',
  organ: 'tuned',
  guitar: 'tuned',
  strings: 'tuned',
  brass: 'tuned',
  winds: 'tuned',
  /** Struck bars and tines: marimba, vibraphone, kalimba. */
  mallet: 'tuned',
  bell: 'tuned',
  pad: 'tuned',
  lead: 'tuned',
  pluck: 'tuned',
  /** A chord hit once. */
  stab: 'tuned',
  /** An electronic tone that is none of the above. */
  synth: 'tuned',
  voice: 'voice',
  choir: 'voice',
  riser: 'effects',
  /** A riser the other way. */
  fall: 'effects',
  whoosh: 'effects',
  impact: 'effects',
  noise: 'effects',
  /** Something steady with no pitch and no beat: crackle, hum, grain. */
  texture: 'effects',
  /** A place recorded: rain, a street, a room. */
  ambience: 'effects',
  /** Things handled: steps, doors, cloth, paper. */
  foley: 'effects',
  effect: 'effects',
  unknown: 'unknown',
} as const

export type SoundFamily = keyof typeof SOUND_FAMILIES
export type SoundGroup = (typeof SOUND_FAMILIES)[SoundFamily]

/** A key, as a sound can be said to be in one. */
export interface SoundKey {
  /** The tonic's pitch class, 0 for C to 11 for B. */
  readonly root: number
  readonly mode: 'major' | 'minor'
}

/** The key of a piece: the major or minor one with its notes, and beside it its own where the piece is in a mode. */
export interface PieceKey extends SoundKey {
  readonly own?: { readonly root: number; readonly scale: string }
}

// --- What a file says of itself ------------------------------------------------------

export type SoundFormat = 'wav' | 'aiff' | 'flac' | 'caf'

/**
 * What a file carries beside its samples, as its maker wrote it. It is their
 * word and can be wrong: nothing here is checked against the sound.
 */
export interface FileFacts {
  /** Beats per minute. */
  readonly tempo?: number
  /** How many beats it holds. */
  readonly beats?: number
  /** Beats in a bar, and which note has the beat: [6, 8]. */
  readonly meter?: readonly [number, number]
  /** Whether it is meant to be played once (true) or round (false). */
  readonly oneShot?: boolean
  /** The MIDI note it was recorded at, 60 being C4. */
  readonly rootNote?: number
  /** How far it is above that note, in cents. */
  readonly fineCents?: number
  /** The key, where the file has a place for one. */
  readonly key?: SoundKey
  /** Where a held note repeats, in frames: from the first to one past the last. */
  readonly loop?: { readonly startFrame: number; readonly endFrame: number }
  /** Places the file marks, in frames, in order. */
  readonly markers?: readonly { readonly frame: number; readonly name?: string }[]
  /** What a music program files a loop under, from its own list of kinds, the more particular first: a piano, keyboards. */
  readonly kinds?: readonly string[]
  /** Text the file carries: a title, a comment, a kind. At most a few hundred characters each. */
  readonly texts?: readonly string[]
}

/** What the start of a file says of its samples, read without them. */
export interface SoundHeader {
  readonly format: SoundFormat
  readonly sampleRate: number
  readonly channels: number
  readonly frames: number
  readonly bits: number
  readonly facts: FileFacts
}

/** A file read whole. */
export interface DecodedSound extends SoundHeader {
  /** One array for each channel, -1 to 1 (a float file may go over). */
  readonly audio: readonly Float32Array[]
}

// --- What listening gives ------------------------------------------------------------

/** A value heard in a sound, and how sure of it the measuring is, 0 to 1. */
export interface Heard<T> {
  readonly value: T
  readonly sure: number
}

/** What the samples alone give, with no word of the file or of its name. */
export interface HeardSound {
  /** The version of the hearing. It goes up when a figure's meaning or method changes. */
  readonly version: number
  readonly seconds: number
  readonly channels: number
  readonly sampleRate: number
  readonly silent: boolean
  /** Loudness of the whole, in LUFS. Null under 400 ms and for silence. */
  readonly lufs: number | null
  /** The loudest 50 ms, in dB under full scale, as a mean level. Null for silence. */
  readonly loudestDb: number | null
  /** The largest sample, in dB under full scale. Null for silence. */
  readonly peakDb: number | null
  /** The centre of the spectrum's weight, in Hz. Null for silence. */
  readonly brightnessHz: number | null
  /** How its energy is shared out, adding up to 1: under 150 Hz, to 2 kHz, to 8 kHz, and over. */
  readonly shares: readonly [low: number, mid: number, high: number, air: number]
  /** 0 for noise, 1 for a clear tone. */
  readonly tonal: number
  /** Where the sound begins, in seconds: what is before it is 40 dB under the loudest, or silence. */
  readonly beginSec?: number
  /** Where a listener takes it to begin: a bow is heard before its note is. */
  readonly speaksSec?: number
  /** Seconds from where the sound begins to its full level. */
  readonly attackSec: number
  /** Seconds from its full level until it is 40 dB down, or to its end. */
  readonly tailSec: number
  /** Hits, in seconds, in order. */
  readonly onsetsSec: readonly number[]
  /** The note of a sound with one: a MIDI note with its fraction, 69 being 440 Hz. */
  readonly pitch: Heard<number> | null
  /** The key of a sound with several notes. Its `sure` is how often such a key has the right seven notes. */
  readonly key: Heard<SoundKey> | null
  /**
   * What share of its notes each of the twelve has, from C up, to three digits. Of a sound with
   * several notes, also where no key is told: whether a root that a name gives is that of a major
   * or a minor key is heard from them.
   */
  readonly noteShares?: readonly number[]
  /** Its tempo, with how many beats it holds when it is a loop. */
  readonly tempo: Heard<{ readonly bpm: number; readonly beats: number | null }> | null
  /** Whether it is made to go round. */
  readonly loop: Heard<boolean>
  /** What it sounds like. Told from measurements alone this is often a guess, and `sure` says so. */
  readonly family: Heard<SoundFamily>
}

// --- What is believed ----------------------------------------------------------------

/** Where a fact came from. A person's word and a model's outlive every scan. */
export type FactSource = 'person' | 'model' | 'file' | 'name' | 'sound'

/** A fact about a sound: what, from where, and how sure. */
export interface Fact<T> {
  readonly value: T
  readonly from: FactSource
  /** 0 to 1. 1 is what a person said. */
  readonly sure: number
  /** What another source said and was not believed, when it was near or disagreed outright. */
  readonly also?: { readonly value: T; readonly from: FactSource; readonly sure: number }
}

/** A part of a file: its frames from the first to one past the last. */
export interface SoundStretch {
  readonly from: number
  readonly to: number
  /** Over how many of its last frames it fades out, where it was cut while it still sounded. */
  readonly fade?: number
  /**
   * Where its right side is played turned over, since it cancels the left one: all
   * that lies above so many Hz, and 0 for all of it.
   */
  readonly turned?: number
}

/** Where a sound lies. */
export interface SoundPlace {
  /** The folder the person named, as an id the host gives it. */
  readonly folder: string
  /** The file under that folder, with `/` between its parts. */
  readonly path: string
  readonly size: number
  /** When the file last changed, in milliseconds since 1970. */
  readonly changedMs: number
  /**
   * The part of the file that is the sound, where that is not all of it: all the
   * notes of a piano can lie one after another in one file.
   */
  readonly stretch?: SoundStretch
  /** True when it was not there when last looked for. */
  readonly away?: boolean
}

/** One sound of the library. */
export interface LibrarySound {
  readonly type: 'sound'
  /** `lib:` and a hash of its samples: the same sound under any name and in any folder. */
  readonly id: string
  /** A name to show: the file's, without its ending, or the person's. */
  readonly name: string
  readonly family: Fact<SoundFamily>
  readonly loop: Fact<boolean>
  /** The note it plays at its own speed, for one with a single pitch. */
  readonly note: Fact<number> | null
  readonly key: Fact<SoundKey> | null
  /**
   * The root of its key, 0 for C, where a letter in its name or a note in its file gives that, and
   * neither tells whether the key is major or minor nor was that heard. `key` is null then.
   */
  readonly keyRoot?: Fact<number>
  readonly tempo: Fact<number> | null
  /** Beats in a loop, when its tempo is known. */
  readonly beats: Fact<number> | null
  readonly heard: HeardSound
  readonly format: string
  readonly bits: number | null
  /** Where a held note repeats, in frames, when the file says. */
  readonly sustain?: { readonly startFrame: number; readonly endFrame: number }
  /** Words of its name and folders, and what a person tagged it with. */
  readonly tags: readonly string[]
  /** What cannot be true of it, in words: a kick of nine seconds. */
  readonly doubts: readonly string[]
  /** Why it is not to be used again, where somebody turned it down. */
  readonly rejected?: Fact<string>
  readonly places: readonly SoundPlace[]
}

/** One recording of an instrument: which keys and velocities it answers to. */
export interface InstrumentZone {
  /** The sound's id, when the library has it. */
  readonly sound: string
  readonly rootNote: number
  readonly tuneCents?: number
  /** How far the pitch follows the keys, 1 being all the way. At 0 every key plays it as it was recorded. */
  readonly pitchTrack?: number
  readonly lowNote: number
  readonly highNote: number
  /** 0 to 127. */
  readonly lowVelocity?: number
  readonly highVelocity?: number
  readonly gainDb?: number
  readonly pan?: number
  readonly startFrame?: number
  readonly endFrame?: number
  readonly loop?: {
    readonly startFrame: number
    readonly endFrame: number
    readonly crossfadeSec?: number
  }
  /** Which of several takes this is, when they play in turn. */
  readonly turn?: { readonly group: number; readonly position: number; readonly of: number }
  /** Which strokes end it, as a closed hat ends the open one: the group it is in, the groups whose strokes end it, and how long it takes to go. */
  readonly choke?: {
    readonly group?: number
    readonly by?: readonly number[]
    readonly fadeSec?: number
  }
}

/** What is so of an instrument that was made here, and is played as its file has it: nothing is worked out anew. */
export interface OwnFacts {
  /** Which version of its name it is. Those before the newest are found by `name@version` and by their ids alone. */
  readonly version?: number
  /** The keys of its drums by their names. */
  readonly drums?: Readonly<Record<string, number>>
  /** The recordings it names that the library has not, by what they are called. */
  readonly lacks?: readonly string[]
  /** The keys that were given a level, a tuning or a place of their own, beside what puts them right. */
  readonly asked?: readonly number[]
}

/** Several recordings that make one instrument. */
export interface LibraryInstrument {
  readonly type: 'instrument'
  /** `lib:` and a hash of what it is made of. */
  readonly id: string
  readonly name: string
  readonly family: Fact<SoundFamily>
  /** Files named by note, or a file that says how they fit together. */
  readonly made: 'names' | InstrumentFileKind
  readonly zones: readonly InstrumentZone[]
  /** How long a note takes to come in, and to die away once it is let go, where its own file says so. */
  readonly envelope?: { readonly attackSec?: number; readonly releaseSec?: number }
  /** How much louder its own file has a hard note than a soft one, in dB, beside what is heard in its recordings: from pp to ff. */
  readonly rangeDb?: number
  /** For one that was made here. */
  readonly own?: OwnFacts
  readonly lowNote: number
  readonly highNote: number
  readonly tags: readonly string[]
  /** What was put right or left out, in words. */
  readonly notes: readonly string[]
  /** Why it is not to be used again, where somebody turned it down. */
  readonly rejected?: Fact<string>
  /** The instrument's own file, for one that has one. */
  readonly places: readonly SoundPlace[]
}

export type LibraryEntry = LibrarySound | LibraryInstrument

/** What a person or a model says a sound is. What it leaves out stays as it was. */
export interface Correction {
  readonly by: 'person' | 'model'
  readonly name?: string
  readonly family?: SoundFamily
  readonly loop?: boolean
  /** `null` says it has none. */
  readonly note?: number | null
  readonly key?: SoundKey | null
  readonly tempo?: number | null
  readonly beats?: number | null
  /** Tags put on and taken off. */
  readonly tag?: readonly string[]
  readonly untag?: readonly string[]
  /** Why it is not to be used again. `null` says that it can be. */
  readonly rejected?: string | null
  /** The ids of the instruments that names made before, and whose place it took. */
  readonly was?: readonly string[]
}
