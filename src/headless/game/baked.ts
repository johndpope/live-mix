// The bank a game ships. It is the one that was written, with what was made of
// each thing in the place of what that was made from. A game has no use for a
// recipe or a piece, and whoever made one may not want to hand it out.

import {
  type BankLayer,
  type BankLine,
  type BankMusic,
  type GameBank,
  type SoundSource,
} from '../../game/types'
import { inside } from '../fields'
import { amount } from '../say'
import { type Baked, inDb } from './thing'

/** The levels that music in a bank can have, in dB. */
const LEAST = -60
const MOST = 24
/** A line this much louder or softer than the others is not meant so, in dB. */
const FAR = 6

export interface BakedBank {
  readonly bank: GameBank
  /** What there is to say of it, by where it stands in the bank. */
  readonly said: ReadonlyMap<string, string>
}

/**
 * The bank with what was made of its things, by their places in it. What was
 * not made is left out of it. Music that the game has all of already stays as
 * it is: that of a player of its own, and what is written as notes.
 */
export function bankOf(bank: GameBank, baked: ReadonlyMap<string, Baked>): BakedBank {
  const said = new Map<string, string>()

  const musicOf = (from: BankMusic, made: Baked | undefined, path: string) => {
    if (from.player !== undefined || from.piece === undefined) return without(from, 'piece')
    if (!made) return undefined
    const { layers, level = 0 } = from
    const wanted = inDb(level + (made.levelDb ?? 0))
    const given = Math.min(MOST, Math.max(LEAST, wanted))
    if (given !== wanted) {
      const message = `It would have to be played at ${amount(wanted)} dB to be as loud as it is meant to be, and a bank goes from ${LEAST} to ${MOST}. It is at ${amount(given)}.`
      said.set(path, message)
    }
    return {
      ...without(from, 'piece', 'live', 'layers', 'parts', 'phrases'),
      // What is in a layer is in its files, or is said by each part that is played live.
      ...(layers && { layers: each(layers, '', (its: BankLayer) => without(its, 'parts')) }),
      level: given,
      phrases: made.phrases,
      ...(made.parts && { parts: made.parts }),
    }
  }
  const lineOf = (from: BankLine, made: Baked | undefined, path: string) => {
    if (!made) return undefined
    const { files, levelDb } = made
    const { level = levelDb } = from
    if (level !== undefined && levelDb !== undefined && Math.abs(level - levelDb) > FAR) {
      const by = `${Math.abs(level - levelDb).toFixed(1)} dB ${level > levelDb ? 'louder' : 'softer'}`
      const message = `Its "level" is ${amount(level)}, so it is ${by} than the other lines. "level": ${amount(levelDb)} brings it to theirs, and so does leaving it out.`
      said.set(path, message)
    }
    return { ...without(from, 'file'), files, level }
  }

  const of = (path: string): Baked | undefined => baked.get(path)
  const { sounds, music, stings, ambience, lines } = bank
  return {
    bank: {
      ...bank,
      ...(sounds && { sounds: each(sounds, 'sounds', (from, path) => soundOf(from, of(path))) }),
      ...(music && { music: each(music, 'music', (from, path) => musicOf(from, of(path), path)) }),
      ...(stings && {
        stings: each(stings, 'stings', (from, path) => soundOf(without(from, 'piece'), of(path))),
      }),
      ...(ambience && {
        ambience: each(ambience, 'ambience', ({ beds, ...its }, path) => ({
          ...(beds && {
            beds: each(beds, inside(path, 'beds'), (from, place) => soundOf(from, of(place))),
          }),
          ...its,
        })),
      }),
      ...(lines && { lines: each(lines, 'lines', (from, path) => lineOf(from, of(path), path)) }),
    },
    said,
  }
}

const soundOf = <From extends SoundSource>(from: From, made: Baked | undefined) =>
  made && { ...without(from, 'sound', 'variations'), files: made.files }

/** Every entry of a map as `put` gives it, without those of which it gives nothing. */
function each<From, To>(
  all: Readonly<Record<string, From>>,
  path: string,
  put: (from: From, path: string) => To | undefined,
): Record<string, To> {
  const entries = Object.entries(all).flatMap(([name, from]): [string, To][] => {
    const to = put(from, inside(path, name))
    return to === undefined ? [] : [[name, to]]
  })
  return Object.fromEntries(entries)
}

/** A map without some of its fields. */
function without<From extends object, Field extends keyof From>(
  from: From,
  ...fields: readonly Field[]
): Omit<From, Field> {
  const entries = Object.entries(from).filter(([field]) => !fields.includes(field as Field))
  return Object.fromEntries(entries) as Omit<From, Field>
}
