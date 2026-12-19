// How loud each part is in the mix. Every part has been heard by now, so its
// level follows from what it is: parts of one kind are set against each
// other, all of them together are put where that kind belongs, none but a
// groove so far up that its peaks stand over the mix, and what the document
// says of a part's level counts from there. The groups a document makes of its
// parts are another thing: all that counts of one here is what its level adds
// to that of each of its parts.

import { type PlanarAudio } from '../../core/render/encode'
import { type PieceGroup, type PiecePart } from './format'
import { type PlayedPart } from './perform'
import { groupOf as kindOf, highestOf, insideOf, placeOf, type Role } from './roles'
import {
  addTo,
  dbOf,
  gainOf,
  type Heard,
  HOP_SEC,
  loudnessOf,
  pannedPeak,
  pannedPower,
} from './series'

/** What a part comes to before its own effects, and parts together before those they share, in LUFS: so they always meet the same. */
export const INTO_EFFECTS = -20

/** A part as it is heard by itself over the whole piece. */
export interface HeardPart {
  readonly role: Role
  /** In dB from where its role puts it. */
  readonly level: number
  /** Its power in each tenth of a second. */
  readonly power: Float64Array
  /** Its highest sample, where it is panned to. */
  readonly peak: number
  /** The drums of a kit that it strikes. None where it plays no kit. */
  readonly drums: ReadonlySet<string>
}

/** How far a part is from where its role puts it, in dB: by its own level, and by that of the group it is in. */
export const levelInGroup = (
  { level, group }: Pick<PiecePart, 'level' | 'group'>,
  groups: readonly PieceGroup[],
): number => level + (groups.find(({ name }) => name === group)?.level ?? 0)

/** The drums of a kit that a part strikes. None where it plays no kit. */
export const drumsOf = ({
  part: { sound },
  notes,
}: Pick<PlayedPart, 'part' | 'notes'>): ReadonlySet<string> =>
  new Set(sound.drums ? notes.map(({ note }) => `${sound.id} ${note}`) : [])

/**
 * The power of a part over a piece of so many tenths of a second, from that of
 * each of its sounds, `panAt` each second of it. In a piece that goes `round`
 * a sound that is not over at its end is heard at its start.
 */
export function powerOver(
  hops: number,
  sounds: readonly { readonly atSec: number; readonly heard: Heard }[],
  panAt: (sec: number) => number,
  round: boolean,
): Float64Array {
  const row = new Float64Array(hops)
  for (const { atSec, heard } of sounds) {
    const panned = heard.power.map((power, n) =>
      pannedPower(power, heard.common[n], panAt(atSec + (n + 0.5) * HOP_SEC)),
    )
    addTo(row, panned, atSec, 1, round)
  }
  return row
}

/**
 * The highest sample of a part, from each of its sounds, `panAt` each second of
 * it. Where its pan moves it is as high as at the ends of that way.
 */
export function peakOver(
  hops: number,
  sounds: ReadonlySet<PlanarAudio>,
  panAt: (sec: number) => number,
): number {
  const pans = Array.from({ length: hops }, (_, n) => panAt((n + 0.5) * HOP_SEC))
  const ends = new Set([Math.min(...pans), Math.max(...pans)])
  return Math.max(
    0,
    ...[...sounds].flatMap((audio) => [...ends].map((pan) => pannedPeak(audio, pan))),
  )
}

/**
 * How loud a part is by itself. One that was recorded so softly that loudness
 * counts all of it as silence is heard turned up. -Infinity where nothing is in it.
 */
function ownLoudness(power: Float64Array): number {
  const loudness = loudnessOf(power)
  const most = power.reduce((most, each) => Math.max(most, each), 0)
  if (Number.isFinite(loudness) || most === 0) return loudness
  return loudnessOf(power.map((each) => each / most)) + 10 * Math.log10(most)
}

/** The gain that puts each part where it belongs, before its `level`. One that is never heard has 1. */
export function balance(parts: readonly HeardPart[]): number[] {
  // In dB, first each against the others of its kind.
  const gains = parts.map(({ role, power }) => insideOf(role) - ownLoudness(power))
  const heard = [...parts.keys()].filter((index) => Number.isFinite(gains[index]))
  for (const kind of new Set(heard.map((index) => kindOf(parts[index].role)))) {
    const alike = heard.filter((index) => kindOf(parts[index].role) === kind)
    const up = placeOf(parts[alike[0]].role) - together(parts, alike, (index) => gains[index])
    // Two drums of a kit or more are a groove, and that comes out as the kit has it.
    const struck = new Set(alike.flatMap((index) => [...parts[index].drums]))
    for (const index of alike) {
      const { role, peak, drums } = parts[index]
      const highest = drums.size > 0 && struck.size > 1 ? Infinity : highestOf(role)
      gains[index] = Math.min(gains[index] + up, highest - dbOf(peak))
    }
  }
  const up = INTO_EFFECTS - together(parts, heard, (index) => gains[index] + parts[index].level)
  return gains.map((gain) => (Number.isFinite(gain) ? gainOf(gain + up) : 1))
}

/** How loud some of the parts are together, each turned up by so many dB. */
function together(
  parts: readonly HeardPart[],
  which: readonly number[],
  by: (index: number) => number,
): number {
  const sum = new Float64Array(Math.max(0, ...which.map((index) => parts[index].power.length)))
  for (const index of which) addTo(sum, parts[index].power, 0, gainOf(by(index)), false)
  return loudnessOf(sum)
}
