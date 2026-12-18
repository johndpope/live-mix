// A note that somebody holds, made by arithmetic: it speaks, goes on for as long
// as it is held with the vibrato and the small unrest of a breath or a bow, and is
// let go. What it does at any second is known from its making.

import { hertz, noise, RATE } from '../../__tests__/fixtures/made-audio'

export interface Held {
  /** From where it speaks to where it is let go, in seconds. */
  readonly seconds: number
  readonly note?: number
  /** How often in a second its pitch goes up and down, by how many cents to either side. */
  readonly vibrato?: readonly [often: number, cents: number]
  /** By how many dB it gets louder in a second, or softer. */
  readonly louder?: number
  /**
   * Whether it is that of a bass under a bow: with forty partials instead of five,
   * the loudest of them near 440 Hz, where its body has its tone, and with a pitch
   * that wanders by a few cents.
   */
  readonly bass?: boolean
}

/** It takes so long to speak, in seconds, and as long to be gone. */
export const SPEAKS_SEC = 0.15
/** Partials that each come and go a little for themselves, so many times in a second. */
const UNREST = [0.31, 0.47, 0.71, 1.13, 1.7]
/** The pitch of a bass goes up and down so many times in a second beside its vibrato, by 2 cents each. */
const WANDERS = [0.45, 1, 1.9]

/** A held note, and 0.3 seconds of the room after it. */
export function heldNote({
  seconds,
  note = 67,
  vibrato: [often, cents] = [5.5, 14],
  louder = 0,
  bass = false,
}: Held): Float32Array {
  const room = noise(seconds + 2 * SPEAKS_SEC, 0.0005)
  const step = (2 * Math.PI * hertz(note)) / RATE
  const gains = bass
    ? Array.from({ length: 40 }, (_, n) => {
        const beside = ((n + 1) * hertz(note) - 440) / 160
        return (0.1 + 1 / Math.sqrt(1 + beside ** 2)) / (n + 1)
      })
    : UNREST.map((_, n) => 1 / (n + 1))
  let phase = 0
  return room.map((hiss, i) => {
    const at = i / RATE
    const swing = Math.sin(2 * Math.PI * often * at)
    const wanders = WANDERS.reduce((sum, own) => sum + 2 * Math.sin(2 * Math.PI * own * at), 0)
    phase += step * 2 ** ((cents * swing + (bass ? wanders : 0)) / 1200)
    const sound = gains.reduce((sum, gain, n) => {
      const own = UNREST[n % UNREST.length]
      const db = 0.4 * Math.sin(2 * Math.PI * own * at + n) + 0.5 * swing
      return sum + gain * 10 ** (db / 20) * Math.sin((n + 1) * phase + 2 * n)
    }, 0)
    const speaks = Math.min(1, at / SPEAKS_SEC, Math.max(0, seconds + SPEAKS_SEC - at) / SPEAKS_SEC)
    const loud = 10 ** ((louder * (at - seconds)) / 20)
    return hiss + 0.2 * loud * Math.sin((Math.PI / 2) * speaks) ** 2 * sound
  })
}
