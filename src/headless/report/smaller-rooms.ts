// What has the rooms of a piece ring no longer than they may, and as little of
// it as it takes. Whoever finds that they ring too long asks for a smaller room,
// and not for none. So a shorter one comes first. One that would have to be less
// than half as long is made half as long and turned down by what is still missing,
// as is one that two tries leave a little too long. One that has no length that
// can be said is only turned down.
//
// How soft a room is can be reckoned. When a shorter one gives back what it is
// sent can not: what a control says of it is only about how long it rings. So the
// shorter room is knocked on, as the one that is was. That is only done where the
// rooms ring too long.

import { type JsonObject } from '../../core/json'
import { type JobRun, type Workers } from '../jobs'
import { type PieceSpace } from '../piece/format'
import { fallsOf, knocksOn } from '../piece/knock'
import { type RenderedPiece } from '../piece/render'
import { lengthsOf } from './room-length'
import { type Around, besidePlayed, type GivenBack, mostOf } from './rooms'
import { rounded } from './say'

/** A change goes so much further down than it has to, in dB, so that the next small change does not bring it back. */
const SURE = 0.5
/** How often a shorter room is tried. The second is shorter still by as much as the first came short of what it takes. */
const TRIES = 2
/** It is aimed so much lower than it has to come, in dB, since no room falls as evenly as it is reckoned. */
const BELOW = 0.5
/** A shorter time than this makes no room, in seconds. */
const LEAST_SEC = 0.4
/** What rings for less than this share of its time is another room, and no smaller one. */
const HALF = 1 / 2
/** One room among others is as good as gone when it is turned down by more than this, in dB. */
const GONE = 12
/** The furthest that a softer one is looked for, in dB. */
const FURTHEST = 40

/** A change to the document, and what it does to the rooms. */
export interface Smaller {
  /** What becomes of the room that gives most of it. */
  readonly does: 'shorter' | 'softer' | 'shorter and softer'
  /** That alone is not enough, and all the others are turned down as much. */
  readonly all: boolean
  readonly change: JsonObject
}

/** What a space that is made otherwise gives back of each part that is sent there, by their names. */
export type TriedIn = (space: PieceSpace) => Promise<ReadonlyMap<string, Float64Array>>

/** Knocks on a space that is made otherwise, and tells by that what each part gets back from it. */
export const triedIn =
  (
    { parts, prepared: { sampleRate, piece } }: Pick<RenderedPiece, 'parts' | 'prepared'>,
    workers: Workers,
    run: JobRun,
  ): TriedIn =>
  async (space) => {
    const knocks = [...knocksOn([space], sampleRate, piece.seed).values()]
    const heard = await Promise.all(
      knocks.map(async (knock) => ({
        knock,
        heard: await workers.run('stretch', await knock.job(), run),
      })),
    )
    // A part is turned up or down in a space by what is missing there, so in all as much comes back.
    const falls = parts.flatMap(({ part, trials, falls }) => {
      const [trial, was] = [trials.get(space.name), falls.get(space.name)]
      return trial && was ? heard.map((its) => [part.name, fallsOf(trial, was, its)] as const) : []
    })
    return new Map(falls)
  }

/**
 * What brings the late part of all rooms under a line, in dB beside what is
 * played: how long the room rings that gives most of it, then how loud that is,
 * and where it alone is not enough, how loud all of them are. Nothing where not
 * even that is.
 */
export async function smallerRooms(
  { prepared: { spaces, courses } }: Pick<RenderedPiece, 'prepared'>,
  around: Around,
  line: number,
  tried: TriedIn,
): Promise<Smaller | undefined> {
  const { rooms } = around
  const most = mostOf(rooms)?.its
  const space = spaces.find(({ name }) => name === most?.space)
  if (!space) return undefined
  const [its, others] = [
    rooms.filter((each) => each.space === space.name),
    rooms.filter((each) => each.space !== space.name),
  ]
  const missingOf = (back: readonly GivenBack[]): number =>
    (besidePlayed(around, back)?.late ?? -Infinity) - (line - SURE)
  const isMoved = courses.some(
    ({ target }) =>
      target.kind === 'control' &&
      target.of === space.name &&
      target.device === 0 &&
      lengthsOf(space.devices[0]).some(({ control }) => control === target.control),
  )
  const madeOf = async (shorter: PieceSpace): Promise<Pick<Shorter, 'its' | 'missing'>> => {
    const back = await tried(shorter)
    const anew = its.map((each) => each.anew(back.get(each.part) ?? new Float64Array(0)))
    return { its: anew, missing: missingOf([...others, ...anew]) }
  }
  const shorter = isMoved ? undefined : await shorterRoom(space, missingOf(rooms), madeOf)
  const params = shorter && { params: shorter.params }
  if (shorter && shorter.missing <= 0) {
    return { does: 'shorter', all: false, change: { spaces: { [space.name]: { ...params } } } }
  }
  const does = shorter ? 'shorter and softer' : 'softer'
  const made = shorter?.its ?? its
  const isEnough = (back: readonly GivenBack[]): boolean => missingOf(back) <= 0
  const softer = leastDown((db) => isEnough([...others, ...made.map((each) => softerBy(each, db))]))
  if (softer !== undefined && (others.length === 0 || softer <= GONE)) {
    const change = { spaces: { [space.name]: { ...params, ...levelOf(space, softer) } } }
    return { does, all: false, change }
  }
  const all = leastDown((db) => isEnough([...others, ...made].map((each) => softerBy(each, db))))
  if (all === undefined) return undefined
  const isRoom = (each: PieceSpace): boolean => rooms.some(({ space: name }) => name === each.name)
  const levels = spaces
    .filter(isRoom)
    .map((each) => [each.name, { ...(each === space && params), ...levelOf(each, all) }] as const)
  return { does, all: true, change: { spaces: Object.fromEntries(levels) } }
}

type Params = Record<string, number>

/** A room that rings for less long, what it gives back of each part, and how many dB are missing with it. */
interface Shorter {
  readonly params: Params
  readonly its: readonly GivenBack[]
  readonly missing: number
}

/**
 * What has one room ring shorter by as much as it takes, where so many dB are
 * missing, or by as much as it may where that is not enough. Nothing where that
 * is no help.
 */
async function shorterRoom(
  space: PieceSpace,
  missing: number,
  madeOf: (shorter: PieceSpace) => Promise<Pick<Shorter, 'its' | 'missing'>>,
): Promise<Shorter | undefined> {
  let down = missing + BELOW
  let best: Shorter | undefined
  for (let turn = 0; turn < TRIES; turn += 1) {
    const params = shorterBy(space, down)
    // One that is as short as it may be is not tried again.
    if (Object.keys(params).length === 0 || JSON.stringify(params) === JSON.stringify(best?.params))
      break
    const [device, ...after] = space.devices
    const shorter = { ...device, params: { ...device.params, ...params } }
    const made = { params, ...(await madeOf({ ...space, devices: [shorter, ...after] })) }
    if (made.missing >= (best?.missing ?? missing)) break
    best = made
    if (made.missing <= 0) break
    down *= (missing + BELOW) / (missing - made.missing)
  }
  return best
}

/**
 * What has a room so many dB further down half a second later, if it fell evenly,
 * by the controls that say how long it rings. No further than it may, and nothing
 * where none of them says so in seconds.
 */
function shorterBy({ devices: [device] }: PieceSpace, down: number): Params {
  const lengths = lengthsOf(device).map(({ control, sec, least, setTo }) => {
    // It falls by 60 dB in so many seconds, and by so much more in the half second.
    const shorter = 30 / (30 / sec + down)
    const shortest = Math.max(LEAST_SEC, least, sec * HALF)
    return [control, setTo(Math.min(sec, Math.max(shorter, shortest)))] as const
  })
  return Object.fromEntries(lengths)
}

/** The least that is enough, in half decibels. Nothing where the most is not. */
function leastDown(isEnough: (db: number) => boolean): number | undefined {
  if (!isEnough(FURTHEST)) return undefined
  let [less, enough] = [0, 2 * FURTHEST]
  while (enough - less > 1) {
    const middle = Math.floor((less + enough) / 2)
    if (isEnough(middle / 2)) enough = middle
    else less = middle
  }
  return enough / 2
}

const softerBy = (its: GivenBack, down: number): GivenBack => {
  const [all, late] = [its.all, its.late].map((rows) =>
    rows.map((each) => each / 10 ** (down / 10)),
  )
  return { ...its, all, late }
}

/** The level of a space so much further down. What moves it counts from there and goes down with it. */
const levelOf = ({ level }: PieceSpace, down: number): JsonObject => ({
  level: rounded(level - down),
})
