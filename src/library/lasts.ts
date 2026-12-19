// How long a note of an instrument lasts while its key is held: for good where
// its recording goes round, and else until that is over. A note that is higher
// than the one that was recorded goes by faster, and is over sooner. What was
// held is known by the name of its instrument, or by recordings that are as loud
// all along.

import { type HeardIn, louderAtOnce, playable, speedOf } from './playable'
import { type HeardSound, type InstrumentZone, type LibraryInstrument } from './types'

/**
 * The seconds from where a note is first heard until nothing is left of it or its
 * recording ends. Undefined for one that goes round. The note is the one of its
 * key, where no other is said.
 */
export function lastsSec(
  zone: InstrumentZone,
  { sampleRate, seconds, beginSec = 0, attackSec, tailSec }: HeardSound,
  note = zone.rootNote,
): number | undefined {
  const { loop, startFrame = 0, endFrame = Infinity } = zone
  if (loop) return undefined
  const over = Math.min(seconds, endFrame / sampleRate, beginSec + attackSec + tailSec)
  const first = Math.max(beginSec, startFrame / sampleRate)
  return Math.max(0, over - first) / speedOf(zone, note)
}

/**
 * Whether a bow or a breath keeps the notes of an instrument going by what it is
 * called. With recordings that are short it is played as if none did. What only
 * its sound was taken for could be struck as well.
 */
export function isKnownHeld(
  { zones, family }: Pick<LibraryInstrument, 'zones' | 'family'>,
  heardIn: HeardIn,
): boolean {
  // With a stretch to go round in no recording is short.
  const round = zones.map((zone) => ({ ...zone, loop: { startFrame: 0, endFrame: 0 } }))
  return family.from !== 'sound' && playable({ zones: round, family }, heardIn).ends === 'held'
}

/** What is struck gets softer from the first moment on. One that is louder at its loudest by less than so many dB than as a whole does not. */
const STEADY_DB = 2

/**
 * Whether the recordings of an instrument that was made here are as loud all
 * along, as what a bow or a breath kept going is, where nothing says that they
 * were struck. That of others is known to whoever made them.
 */
export function isHeardHeld(
  { zones, family, own }: Pick<LibraryInstrument, 'zones' | 'family' | 'own'>,
  heardIn: HeardIn,
): boolean {
  return (
    own !== undefined &&
    playable({ zones, family }, heardIn).dies === undefined &&
    isSteady(zones, heardIn)
  )
}

/** Whether nothing says of an instrument that it was struck: neither what it is called nor how its recordings die away. */
export const canBeHeld = (
  { zones, family }: Pick<LibraryInstrument, 'zones' | 'family'>,
  heardIn: HeardIn,
): boolean =>
  playable({ zones, family }, heardIn).dies === undefined ||
  // An accordion has keys as well, and so has what is struck by them.
  (family.value === 'keys' && isSteady(zones, heardIn))

function isSteady(zones: readonly InstrumentZone[], heardIn: HeardIn): boolean {
  const heard = zones.flatMap(({ sound }) => heardIn(sound) ?? []).filter(({ silent }) => !silent)
  return heard.length > 0 && louderAtOnce(heard) < STEADY_DB
}
