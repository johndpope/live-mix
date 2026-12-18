// Notes that are held for longer than what plays them lasts. What a bow, a breath
// or a voice kept going was recorded for so many seconds. Where it does not go
// round, a note of it is over then, however long it is written, and nobody would
// know of the hole before the piece is heard.

import { noteName } from '../../library/entry'
import { type FieldReader, inside } from '../fields'
import { listed } from '../names'
import { amount } from '../say'
import { HELD_GAIN, type PlayedPart } from './perform'
import { powerOf } from './range'

/** What ends by so few seconds too soon is a note that was let go early, as players do. */
const EARLY_SEC = 0.15
/** So many are told, those that lack the most, and how many more there are. */
const NAMED = 3
const MENDS =
  'A shorter note mends that, or a longer recording, and for an instrument that was made here a change with "loop":true, where the recording was held long enough'

/** A note that is over before it is let go. */
interface Lacking {
  readonly note: number
  readonly atSec: number
  /** So many seconds of it are missing. */
  readonly lacks: number
}

/** Tells of the notes of each part that are over before they are let go. */
export function tellLasting(played: readonly PlayedPart[], reader: FieldReader): void {
  for (const one of played) {
    const those = lackingIn(one).sort((a, b) => b.lacks - a.lacks)
    if (those.length === 0) continue
    reader.mended(inside('parts', one.part.name), `${lackingSaid(those)}. ${MENDS}`)
  }
}

function lackingIn({ part, notes, held }: PlayedPart): Lacking[] {
  const { plays } = part.sound
  if (plays.kind !== 'instrument' || !plays.lasts) return []
  const struck = notes.map((note) => ({ slurred: false, goesOn: false, ...note }))
  const still = held.map((note) => ({ slurred: false, goesOn: false, gain: HELD_GAIN, ...note }))
  const all = [...struck, ...still].sort((a, b) => a.atSec - b.atSec)
  const over = plays.lasts(
    all.map(({ note, gain, durSec, slurred, goesOn }) => ({
      ...{ note, gain, seconds: durSec, slurred, goesOn },
    })),
    powerOf(part.rangeDb),
  )
  return all
    .map(({ note, atSec, durSec }, i) => ({ note, atSec, lacks: durSec - (over[i] ?? durSec) }))
    .filter(({ lacks }) => lacks >= EARLY_SEC)
}

function lackingSaid(those: readonly Lacking[]): string {
  const [first, ...others] = those
    .slice(0, NAMED)
    .map(({ note, atSec, lacks }) => [`${noteName(note)} at ${tenth(atSec)} s`, tenth(lacks)])
  const more = those.length - NAMED
  const names = [
    `${first[0]} is over ${first[1]} s too soon`,
    ...others.map(([name, sec]) => `${name} ${sec} s`),
    ...(more > 0 ? [`${more} more`] : []),
  ]
  const [what, last] =
    those.length === 1
      ? ['a note', 'its recording lasts']
      : [`${those.length} notes`, 'their recordings last']
  return `holds ${what} for longer than ${last}: ${listed(names)}`
}

const tenth = (seconds: number): string => amount(Math.round(10 * seconds) / 10)
