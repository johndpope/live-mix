// One handle of a layer, read and then made ready. Read, it is held to what
// its kind says of it and kept as it was written, so a recipe that comes back
// from the reader looks like the one that went in. Made ready, it is a number,
// or where it moves, a curve.

import { noteFrequency } from '../../dsp/note-frequency'
import { type FieldReader, type Fields, inside, type NumberRule } from '../fields'
import { nearestPitches, readPitch } from '../music/pitch'
import { amount, quoted, shown } from '../say'
import { type Handle, type Handles, type PitchHandle, type Taken } from './kinds/kind'
import { curve, type Over } from './shape'

/** The most points a move has. More are no move but a drawing. */
export const MOST_POINTS = 64

/** A number, or where it may move, a list of them. */
export function readAmount(
  value: unknown,
  path: string,
  rule: NumberRule & { readonly moves: boolean },
  reader: FieldReader,
): number | readonly number[] | undefined {
  if (!Array.isArray(value)) return reader.number(value, path, rule)
  if (!rule.moves) {
    reader.wrong(
      path,
      `is ${shown(value)}, and ${rule.what} does not move: one number is meant, from ${amount(rule.least)} to ${amount(rule.most)}`,
    )
    return undefined
  }
  return readPoints(value, path, reader, (point, place) => reader.number(point, place, rule))
}

/** The points of a move, each read by `read`. */
function readPoints<T>(
  value: readonly unknown[],
  path: string,
  reader: FieldReader,
  read: (point: unknown, place: string) => T | undefined,
): readonly T[] | undefined {
  if (value.length === 0) {
    reader.wrong(path, 'is an empty list, and a move has at least one point')
    return undefined
  }
  const points = reader.list(value, path, 'points', MOST_POINTS)
  if (!points) return undefined
  const found: T[] = []
  points.forEach((point, index) => {
    const place = inside(path, index)
    const one = read(point, place)
    if (one !== undefined) found.push(one)
    else if (point === undefined) reader.wrong(place, 'is nothing, where a point is meant')
  })
  return found
}

const HERTZ = /^(\d+(?:\.\d+)?)\s*(?:hz)?$/i

/** A note as it was written, or a number of hertz. */
function readOnePitch(
  value: unknown,
  path: string,
  { least, most }: PitchHandle,
  reader: FieldReader,
): string | number | undefined {
  if (value === undefined) return undefined
  const rule = { what: 'a pitch in hertz', least, most, bring: true }
  if (typeof value === 'number') return reader.number(value, path, rule)
  if (typeof value !== 'string') {
    reader.wrong(
      path,
      `is ${shown(value)}, where a pitch is meant: a note such as "A4", or a number of hertz`,
    )
    return undefined
  }
  const written = value.trim()
  const hertz = HERTZ.exec(written)
  if (hertz) return reader.number(Number(hertz[1]), path, rule)
  const note = readPitch(written)
  if (note === undefined) {
    reader.wrong(
      path,
      `${quoted(value)} is no pitch: a note such as "A4" is meant, or a number of hertz`,
      nearestPitches(value),
    )
    return undefined
  }
  const hz = noteFrequency(note)
  return hz < least || hz > most ? reader.number(hz, path, rule) : written
}

/** The hertz of a pitch that was read. */
const hertzOf = (pitch: string | number): number =>
  typeof pitch === 'number' ? pitch : noteFrequency(readPitch(pitch) ?? 69)

/** What was written for a handle, held to what the kind says of it. Nothing when it was left out or could not be read. */
export function readHandle(
  name: string,
  handle: Handle,
  value: unknown,
  path: string,
  reader: FieldReader,
): unknown {
  switch (handle.takes) {
    case 'amount': {
      const { least, most, moves, unit, says } = handle
      const what = unit === undefined ? `${name} (${says})` : `${name} in ${unit}`
      return readAmount(value, path, { what, least, most, moves, bring: true }, reader)
    }
    case 'word': {
      const read = (one: unknown, place: string): string | undefined =>
        reader.word(one, place, handle.what, handle.words)
      return handle.moves && Array.isArray(value)
        ? readPoints(value, path, reader, read)
        : read(value, path)
    }
    case 'pitch': {
      const read = (one: unknown, place: string): string | number | undefined =>
        readOnePitch(one, place, handle, reader)
      if (!Array.isArray(value)) return read(value, path)
      if (handle.moves) return readPoints(value, path, reader, read)
      reader.wrong(path, `is ${shown(value)}, and this pitch does not glide: one is meant`)
      return undefined
    }
    case 'flag':
      return reader.flag(value, path)
    case 'text': {
      const read = reader.text(value, path, handle.what, handle.most)
      if (value === undefined && handle.needed) reader.wrong(path, `is missing: ${handle.what}`)
      return read
    }
    case 'map':
      return reader.map(value, path, `${name}, ${handle.says},`)
  }
}

export interface TakeOptions {
  /** The layer fills a loop, and its moves come back to where they began. */
  readonly round: boolean
  readonly shift: number
  /** How far this one time differs, as a share of how far a handle may: -1 to 1. */
  readonly nudge: (name: string) => number
}

/** The handles of a layer that was read, ready for its kind to make a sound of. */
export function takeHandles<H extends Handles>(
  handles: H,
  layer: Fields,
  options: TakeOptions,
): Taken<H> {
  const taken: Record<string, unknown> = {}
  for (const [name, handle] of Object.entries(handles)) {
    taken[name] = takeHandle(name, handle, layer[name], options)
  }
  return taken as Taken<H>
}

function takeHandle(
  name: string,
  handle: Handle,
  written: unknown,
  { round, shift, nudge }: TakeOptions,
): unknown {
  switch (handle.takes) {
    case 'amount': {
      const value = (written ?? handle.usual) as number | readonly number[]
      const off = handle.varies === 0 ? 0 : handle.varies * nudge(name)
      const moved = (point: number): number =>
        off === 0 ? point : Math.min(handle.most, Math.max(handle.least, point + off))
      if (typeof value === 'number') {
        const still = moved(value)
        return handle.moves ? curve(still) : still
      }
      return curve(value.map(moved), { round })
    }
    case 'pitch': {
      const value = (written ?? handle.usual) as
        string | number | readonly (string | number)[] | undefined
      if (value === undefined) return undefined
      const list = Array.isArray(value) ? (value as readonly (string | number)[]) : [value]
      const points = list.map((point) => hertzOf(point as string | number) * shift)
      if (!handle.moves) return points[0]
      const at: Over = curve(points, { round, ratio: true })
      return Object.assign((share: number) => at(share), { points })
    }
    case 'word':
      return handle.moves && !Array.isArray(written)
        ? [written ?? handle.usual]
        : (written ?? handle.usual)
    case 'flag':
      return written ?? handle.usual
    case 'text':
    case 'map':
      return written
  }
}
