// An instrument that is made here out of recordings of the library, as data:
// what lies on each key, which part of a recording that is, and how it is played
// there. ./own-file.ts writes the same down as a text and reads it back, and a
// change is made to what was read.

import { type Treatment } from './treated'

/**
 * The stretch that a held note goes round in, in frames of its recording: from
 * its first to one past its last. Its end runs over so many seconds into what
 * leads up to its start.
 */
export interface Loop {
  readonly start: number
  readonly end: number
  readonly fadeSec: number
}

/** A recording on a key, or a part of one. */
export interface Take extends Treatment {
  /** The id of the sound in the library, and what it is called there. */
  readonly sound: string
  readonly name: string
  /** Its frames from the first that is played to one past the last. All of it, where nothing is said. */
  readonly from?: number
  readonly to?: number
  /** What it was put right by: the cents to its note, and the dB to the line of its neighbours. */
  readonly cents?: number
  readonly gainDb?: number
  /** What was asked for beside that: half steps, dB, and a place from -1 on the left to 1. */
  readonly tune?: number
  readonly level?: number
  readonly pan?: number
  /** The strokes it is for, from 1 to 127. All of them, where nothing is said. */
  readonly strength?: readonly [low: number, high: number]
  /** Whether the notes that were struck before it still sound in it, as in a recording that somebody played. */
  readonly rung?: boolean
  /** Where it goes round for as long as its key is held. False where it is asked not to, and true until a place is looked for. */
  readonly loop?: Loop | boolean
}

/** What lies on a key: takes of the same strength are played in turn. */
export interface OwnKey {
  /** The key it was recorded at, or the one that a drum is given. */
  readonly key: number
  /** The keys that it is played on. A drum has its own alone. */
  readonly low: number
  readonly high: number
  /** What the drum on it is called. */
  readonly drum?: string
  readonly takes: readonly Take[]
}

export interface OwnInstrument {
  /** From the lowest key up. */
  readonly keys: readonly OwnKey[]
  /** The drums that a stroke of another ends, by the name of that. */
  readonly stops: Stops
  /** What was put right, and what is weak still, each in a sentence. */
  readonly right: readonly string[]
  readonly weak: readonly string[]
  /** How loud the drums of a kit are beside each other. */
  readonly levels?: string
  /** Which note the kick of one has. */
  readonly note?: string
  /** Set where none of its notes is to go round. */
  readonly loop?: false
}

/** Which drums a stroke of one ends, as a closed hat ends the open one. */
export type Stops = Readonly<Record<string, readonly string[]>>

/** The most that can be asked for as a tuning, in half steps up and down. */
export const MOST_TUNE = 24
/** An instrument goes on past its last recordings for an octave. */
const PAST_THE_END = 12
const LAST_KEY = 127

/** Whether it is one: each of its keys is a drum with a name then. */
export const isKit = ({ keys }: { readonly keys: readonly Pick<OwnKey, 'drum'>[] }): boolean =>
  keys.length > 0 && keys.every(({ drum }) => drum !== undefined)

/** Notes with the keys that each is played on: as far as halfway to the next one. */
export function spread(keys: readonly Omit<OwnKey, 'low' | 'high'>[]): OwnKey[] {
  const sorted = [...keys].sort((a, b) => a.key - b.key)
  const between = (at: number): number => Math.floor((sorted[at].key + sorted[at + 1].key) / 2)
  return sorted.map((one, i) => ({
    ...one,
    low: i > 0 ? between(i - 1) + 1 : Math.max(0, one.key - PAST_THE_END),
    high: i < sorted.length - 1 ? between(i) : Math.min(LAST_KEY, one.key + PAST_THE_END),
  }))
}

/** What takes of a key have alike that come in turn: the strokes they are for. */
export const layerOf = ({ strength }: Take): string => strength?.join('-') ?? ''

/** The takes of a key by the strokes they are for, the softest first. Those of one lot are played in turn. */
export function layersOf(takes: readonly Take[]): readonly (readonly Take[])[] {
  const layers = new Map<string, Take[]>()
  for (const take of takes) {
    const layer = layerOf(take)
    layers.set(layer, [...(layers.get(layer) ?? []), take])
  }
  const lowest = ([take]: readonly Take[]): number => take.strength?.[0] ?? 0
  return [...layers.values()].sort((a, b) => lowest(a) - lowest(b))
}

/** What a stroke of a longer recording is called: by when it comes in that. */
export const partName = (name: string, atSec: number): string => `${name} at ${atSec} s`

/** The recording that something was cut out of, by what the part is called. */
export const recordingIn = (part: string): string => part.replace(/ at \d+(?:\.\d+)? s$/, '')

/** Some takes as what they are: recordings, or strokes of those where one of them holds several. */
export interface Counted {
  readonly recordings: number
  readonly strokes: number
}

/** How many recordings some takes are of, and how many parts of those. One can lie on several keys. */
export const countedIn = (takes: readonly Pick<Take, 'sound' | 'from'>[]): Counted => ({
  recordings: new Set(takes.map(({ sound }) => sound)).size,
  strokes: new Set(takes.map(({ sound, from = 0 }) => `${sound} ${from}`)).size,
})

/** How many takes an instrument plays. */
export const takesIn = ({ keys }: Pick<OwnInstrument, 'keys'>): number =>
  keys.reduce((sum, { takes }) => sum + takes.length, 0)
