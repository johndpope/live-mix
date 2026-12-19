// Where a sound is heard. The room is an impulse, and the sound is convolved
// with it a block at a time: exactly what the engine does with the same room,
// so a sound made here and a game whose hero stands there ring alike.
//
// In a loop the ring of the end is laid over the start, which is what it would
// come to if the sound had gone round for ever.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type SpaceOptions, spaceImpulseChannel } from '../../core/tracks/space'
import { type SpaceName, SPACES } from '../../game/spaces'
import { type Sides } from './shape'
import { type SoundSpace } from './types'

/**
 * How much of a sound is the place when only its name is given. Chosen so that
 * what is close stays clear: the sound itself is some 5 dB over its room even
 * where it goes on without end, and more where the place answers softly.
 */
export const USUAL_WET: Readonly<Record<SpaceName, number>> = {
  box: 0.36,
  car: 0.32,
  closet: 0.28,
  'small room': 0.26,
  'living room': 0.24,
  'tiled room': 0.3,
  corridor: 0.3,
  workshop: 0.26,
  'wooden barn': 0.28,
  garage: 0.3,
  'stone cellar': 0.32,
  hall: 0.3,
  church: 0.32,
  cathedral: 0.34,
  tunnel: 0.36,
  cave: 0.36,
  sewer: 0.36,
  street: 0.4,
  forest: 0.4,
  outdoors: 0.4,
  canyon: 0.46,
}

/**
 * The room of a space and how much of a sound it is. One without a name is a
 * room that rings for so long, as a game makes one of the same measure.
 */
export function roomOf(space: SpaceName | SoundSpace): {
  readonly room: SpaceOptions
  readonly wet: number
} {
  const its: SoundSpace = typeof space === 'string' ? { name: space } : space
  const { name, decaySec, wet = USUAL_WET[name ?? 'hall'] } = its
  const place: SpaceOptions = name === undefined ? {} : SPACES[name]
  return { room: decaySec === undefined ? place : { ...place, decaySec }, wet }
}

/**
 * The few metres around a thing that is recorded: a floor, a wall, a table.
 * Nobody hears it as a room, and everybody hears when it is missing.
 */
const CLOSE: SpaceOptions = {
  decaySec: 0.17,
  predelaySec: 0.0012,
  attackSec: 0.0015,
  brightHz: 9000,
  darkHz: 1600,
  lowCutHz: 160,
  grain: 0.4,
  seed: 0x0c105e,
}

export interface HeardOptions {
  readonly rate: number
  readonly round: boolean
  /** Frames at most. */
  readonly most: number
  readonly breathe: () => Promise<void>
}

/** A sound in its place. One that ends is as much longer as the place rings. */
export async function inPlace(
  sound: Sides,
  space: SpaceName | SoundSpace,
  options: HeardOptions,
): Promise<Sides> {
  const { room, wet } = roomOf(space)
  if (wet <= 0) return sound
  const ring = await rung(sound, room, options)
  const [dry, far] = [Math.cos((wet * Math.PI) / 2), Math.sin((wet * Math.PI) / 2)]
  ring.forEach((x, side) => {
    const close = sound[side]
    for (let i = 0; i < x.length; i += 1)
      x[i] = far * x[i] + (i < close.length ? dry * close[i] : 0)
  })
  return ring
}

/** What the few metres around a thing give back of it, and nothing of the thing itself. */
export function closeAround(sound: Sides, options: HeardOptions): Promise<Sides> {
  return rung(sound, CLOSE, options)
}

/** An impulse that was made: of which room, at which rate. */
interface Room {
  readonly room: SpaceOptions
  readonly rate: number
  readonly sides: Readonly<Sides>
}

/** How many rooms are kept. The largest takes 3 MB at the rate of a file. */
const MOST_ROOMS = 4

/**
 * The last few rooms, the latest first. Nearly every sound asks for the few
 * metres around it, and every variation of a sound for the same place, and a
 * cathedral takes longer to make than a footstep in it.
 */
let rooms: readonly Room[] = []

/** The impulse of a room, left and right, to be read and not written to. */
async function impulseOf(
  room: SpaceOptions,
  { rate, breathe }: HeardOptions,
): Promise<Readonly<Sides>> {
  // One with a length of its own is put together anew for each variation.
  const measures = JSON.stringify(room)
  const isIt = (one: Room): boolean =>
    one.rate === rate && (one.room === room || JSON.stringify(one.room) === measures)
  let sides = rooms.find(isIt)?.sides
  if (!sides) {
    const left = spaceImpulseChannel(rate, room, 0)
    await breathe()
    sides = [left, spaceImpulseChannel(rate, room, 1)]
    await breathe()
  }
  rooms = [{ room, rate, sides }, ...rooms.filter((one) => !isIt(one))].slice(0, MOST_ROOMS)
  return sides
}

/** How much of each side the room hears of the other: a wall on the left hears the right too. */
const ACROSS = 0.3

/** `sound` convolved with a room, side by side. */
async function rung(
  [left, right]: Sides,
  room: SpaceOptions,
  options: HeardOptions,
): Promise<Sides> {
  const { round, most, breathe } = options
  const [roomLeft, roomRight] = await impulseOf(room, options)
  const frames = left.length
  const tail = roomLeft.length
  const whole = round ? frames : Math.min(most, frames + tail - 1)
  const size = 2 ** Math.ceil(Math.log2(Math.max(1024, Math.min(frames + tail, 3 * tail))))
  const block = Math.min(frames, size - tail + 1)
  const fft = new Fft(size)
  const out: Sides = [new Float32Array(whole), new Float32Array(whole)]

  // Two real signals go through one transform, as its real and its imaginary
  // part, and are told apart again by how the two halves of it mirror.
  const roomRe = new Float64Array(size)
  const roomIm = new Float64Array(size)
  roomRe.set(roomLeft)
  roomIm.set(roomRight)
  fft.forward(roomRe, roomIm)
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  for (let from = 0; from < frames; from += block) {
    await breathe()
    const count = Math.min(block, frames - from)
    re.fill(0)
    im.fill(0)
    for (let i = 0; i < count; i += 1) {
      const [l, r] = [left[from + i], right[from + i]]
      re[i] = (1 - ACROSS) * l + ACROSS * r
      im[i] = (1 - ACROSS) * r + ACROSS * l
    }
    fft.forward(re, im)
    multiplied(re, im, roomRe, roomIm)
    fft.inverse(re, im)
    let place = from
    for (let i = 0; i < count + tail - 1; i += 1) {
      if (place >= whole) {
        if (!round) break
        place -= whole
      }
      out[0][place] += re[i]
      out[1][place] += im[i]
      place += 1
    }
  }
  return out
}

/** Left times left and right times right, for two transforms that each hold a left and a right. */
function multiplied(
  re: Float64Array,
  im: Float64Array,
  roomRe: Float64Array,
  roomIm: Float64Array,
): void {
  const size = re.length
  for (let k = 0; k <= size / 2; k += 1) {
    const m = (size - k) % size
    const leftRe = (re[k] + re[m]) / 2
    const leftIm = (im[k] - im[m]) / 2
    const rightRe = (im[k] + im[m]) / 2
    const rightIm = (re[m] - re[k]) / 2
    const roomLeftRe = (roomRe[k] + roomRe[m]) / 2
    const roomLeftIm = (roomIm[k] - roomIm[m]) / 2
    const roomRightRe = (roomIm[k] + roomIm[m]) / 2
    const roomRightIm = (roomRe[m] - roomRe[k]) / 2
    const lRe = leftRe * roomLeftRe - leftIm * roomLeftIm
    const lIm = leftRe * roomLeftIm + leftIm * roomLeftRe
    const rRe = rightRe * roomRightRe - rightIm * roomRightIm
    const rIm = rightRe * roomRightIm + rightIm * roomRightRe
    re[k] = lRe - rIm
    im[k] = lIm + rRe
    re[m] = lRe + rIm
    im[m] = rRe - lIm
  }
}
