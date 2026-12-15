// What a person does not want to be offered again. A rejection is kept with its
// reason and what it was heard in, until it is lifted.

import { type ToolHost } from './host'
import { type KeptWork } from './works'

/** What a rejection can be of: a sound alone, a preset of an instrument, or all that goes together. */
export type RejectedUnit = 'sound' | 'preset' | 'instrument' | 'folder' | 'series'

export interface Rejection {
  readonly what: RejectedUnit
  /** The id of the sound or the instrument. For a folder and a series it is the path of the folder, from the one in `within` on. */
  readonly id: string
  /** The folder that was named to the library, for a folder and a series. */
  readonly within?: string
  /** The preset, for one of an instrument. */
  readonly preset?: string
  /** The name without its numbers, for a series. */
  readonly series?: string
  /** What it is called, for a person. */
  readonly name: string
  /** What was said against it. */
  readonly why: string
  /** What it was heard in: `trial-of-pads@2`. */
  readonly of?: string
  /** When it was said, as an ISO date. */
  readonly when: string
}

/** What a person said of sounds, as `keep_verdict` is sent it. */
export interface SaidOfSounds {
  /** What is not to be offered again: numbers of the trial in `of`, ids or names. */
  readonly reject?: readonly string[]
  /** What goes with each of them, where more is meant than the sound alone. */
  readonly whole?: 'series' | 'folder' | 'instrument'
  /** What may be offered again, named in the same way. */
  readonly allow?: readonly string[]
  /** What the person was speaking of, where that was made here. */
  readonly of?: KeptWork
  /** Their words. */
  readonly said?: string
  /** When, as an ISO date. */
  readonly when: string
}

/**
 * What that comes to: all that is wrong with it, or what there is to say of it,
 * once `keep` has kept it. Whoever asks can so read everything first, and keep
 * nothing where a part of it is wrong.
 */
export type ReadRejections =
  | { readonly wrong: readonly string[] }
  | { readonly said: readonly string[]; readonly keep: () => Promise<void> }

/** Reads what a person said of sounds against what there is. It keeps nothing by itself. */
export const readRejections = (
  { reject = [], allow = [] }: SaidOfSounds,
  _host: ToolHost,
): Promise<ReadRejections> =>
  Promise.resolve(
    reject.length + allow.length === 0
      ? { said: [], keep: () => Promise.resolve() }
      : { wrong: ['"reject" and "allow" do nothing yet'] },
  )
