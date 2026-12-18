// What one part plays, as it was made: with its own effects on it, and before
// anything sets how loud it is in the piece. What is found in the finished
// piece is looked for here, so that the part it comes from is named and not
// guessed.

import { type PlanarAudio } from '../../core/render/encode'
import { type RenderedPiece } from '../piece/render'
import { HOP_SEC } from '../piece/series'
import { type PartRows } from './rows'

/** Two channels of so many frames, for a part to be laid in. */
export const roomFor = (sampleRate: number, frames: number): PlanarAudio => ({
  sampleRate,
  channels: [new Float32Array(frames), new Float32Array(frames)],
})

/**
 * Lays in `room` what a part sounds like from a frame of the piece on, for as
 * long as there is room. How strong it is can be told from fewer frames: then
 * only one of `every` so many is laid.
 */
export function ownSound(
  { part: { sounds } }: PartRows,
  { prepared: { lap } }: Pick<RenderedPiece, 'prepared'>,
  from: number,
  room: PlanarAudio,
  every = 1,
): PlanarAudio {
  const { length } = room.channels[0]
  for (const channel of room.channels) channel.fill(0)
  for (const { at, made } of sounds) {
    const own = made.audio.channels
    const end = own[0].length
    // One that goes round has what is past its end at its start.
    for (let first = from - at; first < end; first += lap ?? Infinity) {
      const begin = Math.max(0, Math.ceil(-first / every))
      const last = Math.min(length, Math.ceil((end - first) / every))
      if (begin >= last) continue
      room.channels.forEach((channel, side) => {
        const x = own[side] ?? own[0]
        for (let i = begin; i < last; i += 1) channel[i] += x[first + i * every]
      })
    }
  }
  return room
}

/**
 * What makes of the power of a part as it was made what most of it is in the
 * finished piece, at a second of it. Where an equaliser over the whole lifts one
 * narrow place of a stroke, that is a tick in the piece and none in the part.
 */
export const powerGainAt = ({ made, gainAt }: PartRows, sec: number): number =>
  gainAt(Math.min(made.length - 1, Math.max(0, Math.floor(sec / HOP_SEC))))
