// A bank, which is all the sound of a game written down, and the few shapes
// the parts of the game engine hand each other. Data and interfaces alone:
// nothing here makes a sound.
//
// One format serves twice. As a person or a model writes it, a sound says what
// it is to be made from: a recipe, a piece, a file. A bake makes those and
// writes the same bank with `files` in their place, and that is what a game
// ships. The engine plays a sound that has files, and one that has none when
// the game handed in something that renders it.

import { type Patch } from '../core/devices/patch'
import { type Engine } from '../core/Engine'
import { type SpaceOptions } from '../core/tracks/space'

/** A file of a baked bank, and where in it the sound lies: an encoder pads both ends. */
export interface BankFile {
  /** Its path from the folder the bank is in. */
  url: string
  /** The first frame of the sound. */
  start: number
  /** How many frames it has, its tail among them. */
  frames: number
  /** The rate `start` and `frames` are counted at. */
  sampleRate: number
  /** A hash of what it was made from. A bake leaves a file alone while this holds. */
  made?: string
}

/** Where a sound comes from. */
export interface SoundSource {
  /** What to make: a sound recipe, a made sound or a library sound by name, or a whole recipe. */
  sound?: string | Record<string, unknown>
  /**
   * How many different ones to make of it. Left out, a bake makes as many as its
   * recipe says, and a page that has it rendered makes one.
   */
  variations?: number
  /** What a bake made of it: one file for each variation. */
  files?: BankFile[]
}

/** A sound the game asks for by name, when something happens. */
export interface BankSound extends SoundSource {
  /** dB over the level it was made at (default 0). */
  level?: number
  /** The least time from one to the next, in seconds (default 0.05). */
  gap?: number
  /** How many of it may sound at once (default 4). */
  voices?: number
  /** Who stays when too much sounds at once, from 0 to 10 (default 5). */
  priority?: number
  /** It stands somewhere in the world: it has a side, a distance, and a room around it (default false). */
  placed?: boolean
  /** It goes round for as long as the game keeps holding it (default false). */
  held?: boolean
}

/**
 * When a layer or a moment is wanted, by the game's dials. A number is the
 * least the dial has to read, a pair the least and the most. With several
 * dials all of them have to agree.
 */
export type When = Record<string, number | [number, number]>

/** Parts of a piece that come and go together. */
export interface BankLayer {
  /** The parts of the piece that are in it. */
  parts?: string[]
  when?: When
  /** How likely it is to come in at a phrase that wants it, from 0 to 1 (default 1). */
  chance?: number
  /**
   * How long it takes to come in, in seconds (default 1.5). At 0 it is there with
   * its first note. Played from notes it always is.
   */
  swell?: number
}

/** A control of an instrument or an effect that a dial turns while the music plays. */
export interface BankTurn {
  dial: string
  /** The control, by its name on the device. */
  param: string
  /** Which of the part's devices: 0 its instrument, 1 its first effect, and so on (default 0). */
  device?: number
  /** What it reads with the dial at 0 and at 1. */
  from: number
  to: number
}

/** One part of music that is played note by note while the game runs. */
export interface BankPart {
  /** What plays it. A bake takes it from the piece, and the bank that is baked has it. */
  patch?: Patch
  /** dB (default 0). */
  level?: number
  /** From -1 to 1 (default 0). */
  pan?: number
  /** How much of it goes into the room, in dB. Left out, none does. */
  room?: number
  layer?: string
  turns?: BankTurn[]
}

/** A note of a phrase, in seconds from where the phrase begins. */
export interface BankNote {
  at: number
  seconds: number
  /** A MIDI note. 60 is middle C. */
  note: number
  /** From 0 to 1. */
  velocity: number
}

/** A stretch of music that is played whole: the music can change where it ends. */
export interface BankPhrase {
  /** The section of the piece it is. */
  section: string
  /** From its beginning to the next one's. What sounds then rings on over it. */
  seconds: number
  /** What is always there under `main`, and each layer under its own name. */
  files?: Record<string, BankFile>
  /** For music played while the game runs: the notes of each part. */
  notes?: Record<string, BankNote[]>
}

export interface BankMusic {
  /** What to bake: a piece, the name of one that was made, or that one with a change to it: `{ from, change }`. */
  piece?: string | Record<string, unknown>
  /** Baked to notes, which instruments play while the game runs, and not to files (default false). */
  live?: boolean
  /** What comes and goes. A part that no layer names is always there. */
  layers?: Record<string, BankLayer>
  /** dB (default 0). */
  level?: number
  /** Played in this order, round and round. */
  phrases?: BankPhrase[]
  /**
   * For music played while the game runs: who plays the notes. Beside a `piece`,
   * what a part of it has over what it is there: a dial that turns it.
   */
  parts?: Record<string, BankPart>
  /** A player the game brings, by the name it was handed in under. */
  player?: string
}

/** A short piece of music that is laid over what plays, which steps back for it. */
export interface BankSting extends SoundSource {
  piece?: string | Record<string, unknown>
  /** dB (default 0). */
  level?: number
  /** How far the music steps back under it, in dB (default 9). */
  under?: number
}

/** A sound that goes round under everything while its ambience is on. */
export interface BankBed extends SoundSource {
  /** dB (default 0). */
  level?: number
  /** The dial that sets how much of it is heard: none at 0 and all of it at 1. */
  dial?: string
}

/** One of the bank's sounds that happens by itself now and then. */
export interface BankMoment {
  /** The least and the most time from one to the next, in seconds. */
  every: [number, number]
  when?: When
  /** dB (default 0). */
  level?: number
}

export interface BankAmbience {
  beds?: Record<string, BankBed>
  /** By the names of the bank's sounds. */
  now_and_then?: Record<string, BankMoment>
}

export interface BankRoom {
  /** What it is like: a space by name, or its measures (default none: dry). */
  space?: string | SpaceOptions
  /** How much of it is heard around what is placed, in dB (default 0). */
  wet?: number
  /** How much its walls keep out of the ambience, from 0 to 1 (default 0). */
  muffle?: number
}

/** A recording of somebody speaking. */
export interface BankLine {
  file?: string
  files?: BankFile[]
  /** Who says it. Two lines of one speaker follow closer on each other. */
  who?: string
  /** What is said. Only people read it. */
  text?: string
  /** dB that bring it to the level of every other line. A bake measures it. */
  level?: number
}

/** The sound of a whole game. Everything in it has a name the game calls it by. */
export interface GameBank {
  format: 1
  title?: string
  sounds?: Record<string, BankSound>
  music?: Record<string, BankMusic>
  stings?: Record<string, BankSting>
  ambience?: Record<string, BankAmbience>
  rooms?: Record<string, BankRoom>
  lines?: Record<string, BankLine>
  /** What the game turns while it runs, each from 0 to 1, and where it begins. */
  dials?: Record<string, number>
  /** The level of each of the four groups, and the ceiling of all of it. */
  mix?: BankMix
}

/** How the four groups of a game are mixed, each in dB (default 0), and how high all of it may come. */
export interface BankMix {
  music?: number
  ambience?: number
  effects?: number
  voice?: number
  /** The true peak over which nothing comes out at the end, in dBTP: -6 to -0.5 (default -1). */
  ceiling?: number
}

/** The four groups a game's sound is mixed in, each with a volume of its own. */
export type GameBus = 'music' | 'ambience' | 'effects' | 'voice'

/**
 * What hears the groups beside whoever plays, and what the rooms give back of all four of them.
 * `mix` hears all of it together as it comes to the last ceiling, over which nothing comes out.
 */
export type GameMeters = Partial<Record<GameBus | 'rooms' | 'mix', AudioNode>>

/** Where something is, as the game sees it. */
export interface Spot {
  /** From -1 at the left edge of the picture to 1 at the right. Past them is out of sight. */
  x?: number
  /** In metres from whoever listens (default 1). */
  distance?: number
  /** There is a wall between. */
  behind?: boolean
}

/**
 * The time everything in the game engine goes by, in seconds. In a game it is
 * the audio context's own. A rehearsal hands in one that it moves itself.
 */
export interface GameClock {
  now(): number
  /** Calls `run` about every `seconds` until the function it answers with is called. */
  every(seconds: number, run: () => void): () => void
}

/** What a player is told each time it is asked to go on. */
export interface MusicMoment {
  dials: Readonly<Record<string, number>>
  /** The layers that are in. */
  layers: ReadonlySet<string>
}

/**
 * Whatever plays a piece of music: files, notes, or something the game
 * brings. The director starts it, asks it again and again to put what comes
 * next on the timeline, and ends it where a phrase does.
 */
export interface MusicPlayer {
  /** Begins at `at`. Called once. */
  begin(at: number): void
  /**
   * Puts everything that sounds before `until` on the timeline. Called often, with `until` always
   * later, and after `end` for what is left until then.
   */
  schedule(until: number, moment: MusicMoment): void
  /** Where the phrase that sounds at `time` ends, or null while that is not known. */
  phraseEnd(time: number): number | null
  /** Nothing begins at or after `at`. What sounds then rings out. */
  end(at: number): void
  dispose(): void
}

/** What a player is made with. */
export interface MusicStage {
  engine: Engine
  /** Where its sound goes. */
  out: AudioNode
  /** What goes in here is heard in the room. */
  room: AudioNode
  /** The music of the bank it plays. */
  name: string
  music: BankMusic
  /** What its chances are drawn from: the same seed plays the same. */
  seed: number
}

export type MakePlayer = (stage: MusicStage) => MusicPlayer | Promise<MusicPlayer>

/** Why a sound that was asked for did not play. */
export type Dropped =
  /** It had played a moment ago. */
  | 'gap'
  /** As many of it as may sound were sounding. */
  | 'voices'
  /** Too much sounded at once, and all of it mattered more. */
  | 'priority'
  /** Nothing is heard just now: muted, paused, hidden, or not started yet. Or it was played with no strength. */
  | 'silent'
  /** The bank has no such name, or its file is not there, or not yet. */
  | 'missing'
  /** A line that waited longer than it could. */
  | 'late'

/** Something that happened, for a game that wants to know and for the report of a rehearsal. */
export interface GameEvent {
  at: number
  what:
    | 'played'
    | 'dropped'
    | 'held'
    | 'let go'
    | 'music'
    /** It begins to fade there. Its layers go with it, and are not told of. */
    | 'music over'
    | 'layer in'
    | 'layer out'
    | 'sting'
    | 'ambience'
    | 'room'
    | 'line'
    | 'line over'
  name: string
  why?: Dropped
}
