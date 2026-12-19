// How loud the rooms of a piece are beside what is played in it, and how loud
// they still are half a second later. A room is too much not where it is loud
// but where it goes on: the last note still stands in it when the next one
// comes. So what comes back late is told apart from all that comes back.
// Nothing is rendered for it: how much of a part a space gives back is known from
// where the part was tried in it, and when from a knock on the space. A part that
// hardly ever rests cannot tell when: what comes back of one note is heard under
// the next, and nobody hears how old it is.
//
// A space with a reverb in it is a room. One with a delay and no reverb is an
// echo, which is told apart so that it can be named. One with neither is one
// more way for the same sound, and what comes out of it is played as well.

import { type DeviceCategory } from '../../core/devices/registry'
import { MIX, type PieceSpace } from '../piece/format'
import { valueOver } from '../piece/lanes'
import { gainOf, HOP_SEC } from '../piece/series'
import { STOCK_DEVICES } from '../piece/sounds'
import { type HeardPiece } from './heard'
import { stillHeld } from './held-under'
import { LOOKS, type PartRows } from './rows'
import { rounded } from './say'
import { type RoomReport } from './types'

/** What comes back so many tenths of a second after it was played, and what comes later, is late: half a second. */
export const LATE = 5
/** So many tenths of a second are heard together. */
const TOGETHER = 4
/** What is heard together is judged where it is no softer than this beside the loudest of it, in dB. */
const HEARD = 30
/**
 * No moment counts for less than this or for more, in dB beside what is played.
 * Else a rest, in which there is nothing but the room, would rule all others.
 */
const LEAST = -40
const MOST = 20
/** What is played is taken for no softer than this beside the loudest, in dB: a rest is not nothing. */
const REST = 70

/** What a space gives back of a part, in each tenth of a second of the piece. */
export interface GivenBack {
  readonly space: string
  readonly part: string
  readonly all: Float64Array
  readonly late: Float64Array
  /** The same of a space that gives back so much of the part after so many tenths of a second. */
  readonly anew: (shares: Float64Array) => GivenBack
}

/** What is played in a piece, and what comes back of it. */
export interface Around {
  readonly played: Float64Array
  readonly rooms: readonly GivenBack[]
  readonly echoes: readonly GivenBack[]
  /** The piece goes round, and what comes back at its end is heard at its start. */
  readonly round: boolean
}

/** How loud something is beside what is played, in dB: the mean over some of the moments that are heard. */
export interface Beside {
  readonly all: number
  readonly late: number
}

/** What is played in a finished piece, and what its rooms and its echoes give back of it. */
export function aroundOf({ rendered, masking, measures }: HeardPiece): Around {
  const { courses, lap, sampleRate, spaces } = rendered.prepared
  if (masking.parts.some(({ part }) => part.trials.size > part.falls.size)) {
    throw new Error('how long its spaces ring is not known of a piece made only for its sound')
  }
  const lapSec = lap === undefined ? undefined : lap / sampleRate
  const hops = measures.power.length
  /** How loud something is made in each tenth of a second, as a factor on power. */
  const levelOf = (of: string, still: number): Float64Array => {
    const at = valueOver(courses, { kind: 'level', of }, still, lapSec)
    return Float64Array.from({ length: hops }, (_, row) => {
      let sum = 0
      for (let look = 0.5; look < LOOKS; look += 1) sum += at((row + look / LOOKS) * HOP_SEC) ** 2
      return sum / LOOKS
    })
  }
  const whole = levelOf(MIX, 1)
  const round = lap !== undefined
  const played = new Float64Array(hops)
  const [rooms, echoes]: [GivenBack[], GivenBack[]] = [[], []]
  for (const { power } of masking.parts) add(played, power)
  for (const space of spaces) {
    const up = levelOf(space.name, gainOf(space.level))
    const sent = masking.parts.filter(({ part }) => part.falls.has(space.name))
    const back = sent.map((part) => givenBack(space.name, part, { up, whole, round }))
    if (has(space, 'reverb')) rooms.push(...back)
    else if (has(space, 'delay')) echoes.push(...back)
    else for (const { all } of back) add(played, all)
  }
  return { played, rooms, echoes, round }
}

/** Whether what is sent to a space goes through such a device. */
const has = ({ devices }: PieceSpace, kind: DeviceCategory): boolean =>
  devices.some(({ deviceId }) => STOCK_DEVICES.describe(deviceId)?.category === kind)

/** What a space gives back of a part, which is as loud as the space and the whole are when it comes back. */
function givenBack(
  space: string,
  its: PartRows,
  { up, whole, round }: { up: Float64Array; whole: Float64Array; round: boolean },
): GivenBack {
  const { part, sent, mixAt } = its
  const hops = up.length
  const isHeld = stillHeld(its, hops, round)
  const anew = (shares: Float64Array): GivenBack => {
    const [all, late] = [new Float64Array(hops), new Float64Array(hops)]
    shares.forEach((share, after) => {
      for (let row = 0; share > 0 && row < hops; row += 1) {
        const to = round ? (row + after) % hops : row + after
        if (to >= hops) break
        // What is sent has the level of the whole in it, as that was while it sounded.
        const down = mixAt(row) ** 2
        if (!(sent[row] > 0) || !(down > 0)) continue
        const back = (sent[row] * share * up[to] * whole[to]) / down
        all[to] += back
        if (after >= LATE) late[to] += back * (1 - isHeld(row, after))
      }
    })
    return { space, part: part.part.name, all, late, anew }
  }
  return anew(part.falls.get(space) ?? new Float64Array(0))
}

/**
 * How loud all that comes back is beside what is played, and what of it is late,
 * as the mean over the moments that begin from one tenth of a second to another.
 * It is a mean in dB and no sum: one section that is drowned on purpose does not
 * rule the others. Nothing where no moment is loud enough.
 */
export function besidePlayed(
  { played, round }: Pick<Around, 'played' | 'round'>,
  back: readonly GivenBack[],
  from = 0,
  to = played.length,
): Beside | undefined {
  const [now, all, late] = [
    played,
    together(back.map((each) => each.all)),
    together(back.map((each) => each.late)),
  ].map((rows) => overMoments(rows, played.length, round))
  let loudest = 0
  now.forEach((its, row) => (loudest = Math.max(loudest, its + all[row])))
  const [heard, rest] = [HEARD, REST].map((db) => loudest * 10 ** (-db / 10))
  const sum = { all: 0, late: 0, moments: 0 }
  for (let row = from; row < Math.min(to, now.length); row += 1) {
    if (!(now[row] + all[row] > heard)) continue
    sum.all += inBounds(all[row] / Math.max(now[row], rest))
    sum.late += inBounds(late[row] / Math.max(now[row], rest))
    sum.moments += 1
  }
  if (sum.moments === 0) return undefined
  return { all: sum.all / sum.moments, late: sum.late / sum.moments }
}

const inBounds = (power: number): number => Math.max(LEAST, Math.min(MOST, 10 * Math.log10(power)))

/** The mean of each tenth of a second with those after it that are heard together with it. */
function overMoments(rows: ArrayLike<number>, hops: number, round: boolean): Float64Array {
  return Float64Array.from({ length: hops }, (_, row) => {
    let sum = 0
    for (let at = row; at < row + TOGETHER; at += 1) sum += rows[round ? at % hops : at] ?? 0
    return sum / TOGETHER
  })
}

/** What gives most of the late part, from one tenth of a second to another, and how much of it. Nothing where nothing is late. */
export function mostOf(
  back: readonly GivenBack[],
  from?: number,
  to?: number,
): { readonly its: GivenBack; readonly share: number } | undefined {
  const lots = back.map((its) => ({ its, sum: sumOf(its.late.subarray(from, to)) }))
  const all = lots.reduce((sum, each) => sum + each.sum, 0)
  if (!(all > 0)) return undefined
  const most = lots.reduce((first, each) => (each.sum > first.sum ? each : first))
  return { its: most.its, share: most.sum / all }
}

/** The figure as a report keeps it: over the whole piece, or from one tenth of a second to another. */
export function roomsSaid(around: Around, from?: number, to?: number): RoomReport | undefined {
  const [beside, most] = [
    besidePlayed(around, around.rooms, from, to),
    mostOf(around.rooms, from, to),
  ]
  if (!beside || !most) return undefined
  const { space, part } = most.its
  return { all: rounded(beside.all), late: rounded(beside.late), space, part }
}

function together(all: readonly Float64Array[]): Float64Array {
  const sum = new Float64Array(all[0]?.length ?? 0)
  for (const each of all) add(sum, each)
  return sum
}

function add(to: Float64Array, more: ArrayLike<number>): void {
  for (let row = 0; row < to.length; row += 1) to[row] += more[row]
}

const sumOf = (of: Float64Array): number => of.reduce((sum, each) => sum + each, 0)
