// Where a part of ticks peaks over all that sounds with it. A tick is over in a
// few hundredths of a second and is silent up to the next one, so how loud the
// part is says little of how far its strokes stand out: a hat can lie 8 dB
// under a section and peak more than 5 dB over it. How strong its strokes are is known
// from the part itself. What they are held against is the finished piece
// between them, in the same section.

import { type PlanarAudio } from '../../core/render/encode'
import { dbOf, HOP_SEC } from '../piece/series'
import { type HeardPiece, type HeardPlace, meanOf } from './heard'
import { peakIn } from './measure'
import { ownSound, powerGainAt, roomFor } from './own-sound'
import { type PartRows } from './rows'
import { rounded } from './say'
import { type PartReport } from './types'

/** From here on, in dB over all else, strokes stand out of a section. */
const STANDS_OUT = 3
/** A sound is looked at in blocks of so many seconds. */
const BLOCK_SEC = 0.01
/** A stroke is over where a part is this far under it, as a factor. */
const OVER = 0.1
/** What is this far under it is nothing beside it. Ticks that are alone in a section stand out of nothing. */
const NOTHING = 0.01
/** One that is over in so many blocks is a tick. In the computed kits a closed hat, a shaker and a rim are so in two to four, a snare and a conga in six, a clap in seven and more, and a kick in eleven and more. */
const A_TICK = 6
/**
 * They are held against the rest second by second, each of so many tenths, and
 * the second in the middle counts: one crash or what rings on from before is not
 * what they stand out of. So many seconds of a section, apart from each other,
 * tell where the middle is.
 */
const A_SECOND = 10
const ENOUGH = 5

/** For each part, by its number, the section in which its ticks peak over all else by most, and by how much. */
export const peaksOver = (heard: HeardPiece): (PartReport['peaks'] | undefined)[] =>
  heard.masking.parts.map(
    (rows) =>
      strongestOf(heard, rows)
        .map((place) => ({
          section: place.place.section.name,
          over: rounded(standsOut(heard, rows, place)),
        }))
        .filter(({ over }) => over >= STANDS_OUT)
        .sort((a, b) => b.over - a.over)[0],
  )

/** Each section once, at the time of all that it is played at which a part is strongest beside the whole: only a move over the piece makes one of them another. */
function strongestOf({ places, measures }: HeardPiece, { power }: PartRows): HeardPlace[] {
  const beside = ({ from, to }: HeardPlace): number =>
    meanOf(power, from, to) / meanOf(measures.power, from, to) || 0
  const strongest = new Map<string, HeardPlace>()
  for (const place of places) {
    const { name } = place.place.section
    const other = strongest.get(name)
    if (!other || beside(place) > beside(other)) strongest.set(name, place)
  }
  return [...strongest.values()]
}

/** By how much the ticks of a part peak over all else in a section, in dB. Far under it for a part that has none there. */
function standsOut(heard: HeardPiece, rows: PartRows, { from, to }: HeardPlace): number {
  const { power } = rows
  let strongest = from
  for (let row = from; row < to; row += 1) if (power[row] > power[strongest]) strongest = row
  if (!(power[strongest] > 0)) return -Infinity
  const near = blocksIn(heard, rows, strongest - 1, strongest + 2)
  const stroke = highest(near, ({ own }) => own)
  const isOver = ({ own }: Block): boolean => own < OVER * stroke
  /** How many blocks in a row are not over yet. Before a piece and after it there are none. */
  const untilOver = (blocks: readonly Block[]): number => {
    const over = blocks.findIndex(isOver)
    return over < 0 ? blocks.length : over
  }
  const at = near.findIndex(({ own }) => own === stroke)
  const lasts = untilOver(near.slice(0, at).reverse()) + 1 + untilOver(near.slice(at + 1))
  if (lasts > A_TICK) return -Infinity
  const seconds = secondsIn(rows, from, to, OVER ** 2 * power[strongest])
    .map((first) => blocksIn(heard, rows, first, Math.min(to, first + A_SECOND)))
    .filter((second) => !second.every(isOver))
    .map((second) => ({
      tick: highest(second, ({ own }) => own),
      rest: highest(second.filter(isOver), ({ file }) => file),
    }))
  if (seconds.every(({ rest }) => rest < NOTHING * stroke)) return -Infinity
  const over = seconds.map(({ tick, rest }) => dbOf(tick / rest)).sort((a, b) => a - b)
  return over[over.length >> 1]
}

const highest = (blocks: readonly Block[], of: (block: Block) => number): number =>
  blocks.reduce((most, block) => Math.max(most, of(block)), 0)

/** Where the seconds begin in which a part is over some power, or as many of them as are enough. */
function secondsIn({ power }: PartRows, from: number, to: number, over: number): number[] {
  const seconds: number[] = []
  for (let row = from; row < to; row += 1) {
    const second = row - ((row - from) % A_SECOND)
    if (power[row] > over && seconds.at(-1) !== second) seconds.push(second)
  }
  const apart = Math.max(1, seconds.length / ENOUGH)
  return seconds.filter((_, n) => Math.floor(n / apart) !== Math.floor((n - 1) / apart))
}

/** The peaks in a block of a sound: of what a part has in it, as strong as it is in the piece, and of the finished piece. */
interface Block {
  readonly own: number
  readonly file: number
}

/** The blocks from one tenth of a second of a piece up to another. */
function blocksIn({ rendered }: HeardPiece, rows: PartRows, from: number, to: number): Block[] {
  const { audio } = rendered
  const { sampleRate } = audio
  const frames = Math.round(BLOCK_SEC * sampleRate)
  const first = Math.max(0, Math.round(from * HOP_SEC * sampleRate))
  const last = Math.min(audio.channels[0].length, Math.round(to * HOP_SEC * sampleRate))
  const own = ownSound(rows, rendered, first, roomFor(sampleRate, Math.max(0, last - first)))
  const blocks: Block[] = []
  for (let at = first; at < last; at += frames) {
    const file = highestIn(audio, at, frames)
    const its = Math.sqrt(powerGainAt(rows, at / sampleRate)) * highestIn(own, at - first, frames)
    // What a limiter holds down of a stroke does not stand out.
    blocks.push({ own: Math.min(its, file), file })
  }
  return blocks
}

/** The highest sample in so many frames of a sound, whichever side it is on. */
const highestIn = ({ channels }: PlanarAudio, from: number, frames: number): number =>
  Math.max(...channels.map((channel) => peakIn(channel, from, from + frames)))
