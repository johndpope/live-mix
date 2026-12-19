// Where a sound is heard: to which side, how loud, how dark, and how much of
// the room is in it. A game says where a thing is, in the picture and in
// metres, and this turns it into the four numbers a voice is set to.
//
// The numbers come from use. What is far away is quieter, but never so quiet
// that a player misses what happened. Nothing goes all the way to one side,
// where somebody with headphones on would hear it in one ear only.

import { seededUnit } from '../core/clips/chance'
import { LEVEL } from './bank-reader'
import { type Spot } from './types'

/** What distance, walls and the picture do to a sound. */
export const SPACE = {
  /** In metres. What is closer is heard as if it were at `near`, what is beyond as if at `far`. */
  near: 1,
  far: 32,
  /**
   * What a doubling of the distance takes, in dB, and what distance and a wall
   * take together at most.
   */
  doublingDb: 3.5,
  floorDb: -18,
  /** The same for somebody who speaks, whose words have to be understood. */
  spokenFloorDb: -6,
  /**
   * The air takes the top end first: from here at `near`, which is all of it, to
   * there at `far`.
   */
  openHz: 16000,
  farHz: 5000,
  /**
   * Of what is far away the room is heard more than the thing: so much more as
   * the distance to this power, and never more than the ceiling.
   */
  wetPower: 0.8,
  wetMost: 2.2,
  /** What a wall takes: this many dB, and everything over so many hertz. */
  wallDb: -3,
  wallHz: 3400,
  /** The pan of a thing at the very edge of the picture, and of one that is out of sight. */
  side: 0.6,
  outOfSight: 0.7,
  /** The gain of the weakest there is. */
  weakest: 0.3,
} as const

/** What a voice is set to. */
export interface HeardPlace {
  /** From -1, left, to 1, right. */
  readonly pan: number
  readonly gainDb: number
  /** A low-pass over the voice. At `SPACE.openHz` it takes nothing that needs a filter. */
  readonly lowpassHz: number
  /**
   * The gain of what goes into the room, after `gainDb` and the low-pass. 1 for
   * what is near, 0 for none.
   */
  readonly room: number
}

/** What is known of a thing beside its spot. */
export interface Standing {
  /** The thing it is of: its side is worked out from this where the spot names none. */
  readonly id?: string
  /** Whether it stands in the world at all (default false). */
  readonly placed?: boolean
  /** Whether it is somebody who speaks (default false). */
  readonly spoken?: boolean
}

/** Where something at `spot` is heard. What is not placed is heard in the middle, near and dry. */
export function placeOf(spot: Spot, { id, placed, spoken }: Standing): HeardPlace {
  if (!placed) return { pan: 0, gainDb: 0, lowpassHz: SPACE.openHz, room: 0 }
  const metres = within(said(spot.distance) ?? SPACE.near, SPACE.near, SPACE.far)
  const doublings = Math.log2(metres / SPACE.near)
  const along = doublings / Math.log2(SPACE.far / SPACE.near)
  const airHz = SPACE.openHz * (SPACE.farHz / SPACE.openHz) ** along
  return {
    pan: sideOf(said(spot.x), id),
    gainDb: Math.max(
      spoken ? SPACE.spokenFloorDb : SPACE.floorDb,
      (spot.behind ? SPACE.wallDb : 0) - SPACE.doublingDb * doublings,
    ),
    lowpassHz: spot.behind ? Math.min(SPACE.wallHz, airHz) : airHz,
    room: Math.min(SPACE.wetMost, (metres / SPACE.near) ** SPACE.wetPower),
  }
}

/** What `strength` from 0 to 1 does to the level of a sound, in dB. A weak one is still heard. */
export function strengthDb(strength: number | undefined): number {
  const share = within(said(strength) ?? 1, 0, 1)
  return 20 * Math.log10(SPACE.weakest + (1 - SPACE.weakest) * share)
}

/** The level that a game gives a sound over its own, in dB: no more and no less than a bank can give it. */
export function levelDb(level: number | undefined): number {
  return within(said(level) ?? 0, LEVEL.least, LEVEL.most)
}

function sideOf(x: number | undefined, id: string | undefined): number {
  if (x !== undefined) return Math.abs(x) > 1 ? Math.sign(x) * SPACE.outOfSight : x * SPACE.side
  if (id === undefined) return 0
  // A thing keeps its side from one sound to the next, and from one day to the next: no seed of the
  // game's is in it.
  return (2 * seededUnit(0, 'side', id) - 1) * SPACE.side
}

/**
 * A number a game worked out wrongly is as good as none, and so is a word or a
 * `null` where a number belongs. It must not reach a voice, which cannot be set
 * to it.
 */
function said(value: unknown): number | undefined {
  return typeof value !== 'number' || Number.isNaN(value) ? undefined : value
}

function within(value: number, least: number, most: number): number {
  return Math.min(most, Math.max(least, value))
}
