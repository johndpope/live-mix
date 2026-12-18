// What each part of a piece has of the ticks that were found in it, so that the
// part they are in is named and not guessed.

import { BAND_EDGES, BANDS } from '../piece/bands'
import { HOP_SEC } from '../piece/series'
import { type HeardPiece } from './heard'
import { ownSound, powerGainAt, roomFor } from './own-sound'
import { lookAt, powerAt, type Ring } from './rings'
import { type PartRows } from './rows'

/** So far around it a tick is looked for in a part, in seconds: an effect of a group can hold a sound back. */
const NEAR_SEC = 0.02
/** What no part has more than this of, as a share of its power, is of none of them. */
export const A_TRACE = 0.01
/** What a tick comes to in the tenth of a second it lies in is at least this share of what it is by itself. */
const IN_A_ROW = 0.01

/** What a part has of some ticks. */
export interface Trace {
  readonly rows: PartRows
  /** The power of each in the piece as it comes from this part, before a group, a space or the mix does anything to it. */
  readonly powers: readonly number[]
  /** What they come to together, as they were made: power for so many seconds. */
  readonly made: number
}

/** How strong each of some ticks is in the finished piece. */
export function powersIn(ticks: readonly Ring[], { rendered: { audio } }: HeardPiece): number[] {
  const seen = lookAt(audio.sampleRate)
  return ticks.map(({ atSec, hz }) => {
    const from = Math.round(atSec * audio.sampleRate - seen.size / 2)
    return powerAt(seen.look(audio, from), Math.round((hz * seen.size) / audio.sampleRate))
  })
}

/** Whether a part has enough up high around a tick for a trace of it. Its rows say so, and most parts have not. */
function canHave({ bands }: PartRows, { atSec, hz }: Ring, power: number): boolean {
  const band = BAND_EDGES.filter((edge) => edge <= hz).length - 1
  const row = Math.floor(atSec / HOP_SEC)
  return [row - 1, row, row + 1].some((at) => {
    const near = bands.subarray(
      Math.max(0, at * BANDS + band - 1),
      Math.max(0, at * BANDS + band + 2),
    )
    return near.reduce((sum, each) => sum + each, 0) > IN_A_ROW * A_TRACE * power
  })
}

/** What each part has of some ticks that are so strong in the finished piece. */
export function tracesOf(
  ticks: readonly Ring[],
  inFile: readonly number[],
  { rendered, masking }: HeardPiece,
): Trace[] {
  const { sampleRate } = rendered.audio
  const seen = lookAt(sampleRate)
  const hop = seen.size / 2
  const looks = 2 * Math.round((NEAR_SEC * sampleRate) / hop) + 1
  const room = roomFor(sampleRate, seen.size + (looks - 1) * hop)
  return masking.parts.map((rows) => {
    let made = 0
    const powers = ticks.map((tick, n) => {
      if (!canHave(rows, tick, inFile[n])) return 0
      const { atSec, hz } = tick
      const from = Math.round(atSec * sampleRate - room.channels[0].length / 2)
      ownSound(rows, rendered, from, room)
      let most = 0
      for (let look = 0; look < looks; look += 1) {
        const bin = Math.round((hz * seen.size) / sampleRate)
        const power = powerAt(seen.look(room, look * hop), bin)
        most = Math.max(most, power)
        made += (power * hop) / sampleRate
      }
      return most * powerGainAt(rows, atSec)
    })
    return { rows, powers, made }
  })
}
