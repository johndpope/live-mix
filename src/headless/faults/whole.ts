// Faults of the whole: how loud it was asked, how it is spread from low to
// high and from left to right, and whether it stands in a room.

import { type JsonObject, type JsonValue } from '../../core/json'
import { FieldReader } from '../fields'
import { readEffects } from '../piece/effects'
import { MIX } from '../piece/format'
import { readTargetIn } from '../piece/moves'
import { STOCK_DEVICES } from '../piece/sounds'
import { movedBy } from '../report/document'
import { mapIn } from '../report/heard'
import { amount, counted, quoted } from '../say'
import { movedAllThrough, numberIn } from './document'
import { type Fault, type FinishedPiece } from './types'

export const tooLoud: Fault = {
  name: 'too_loud',
  said: 'the mix asked louder than it was',
  of: 'whole',
  unit: 'LUFS',
  strengths: [-12, -10, -8, -6],
  raises: ['limited', 'loudness_missed'],
  plant: ({ report: { piece } }, strength) =>
    piece && piece.asked.loudness < strength
      ? {
          change: { [MIX]: { loudness: strength } },
          said: `the mix is asked at ${amount(strength)} LUFS, and was at ${amount(piece.asked.loudness)}`,
        }
      : undefined,
}

/**
 * The whole through more effects, after those that it has. Nothing where it
 * can have no more of them, and where an effect of it is moved, in a section or
 * all through, by a control alone that one of these has too: nobody could tell
 * which was meant.
 */
function through(document: JsonObject, ...effects: readonly JsonObject[]): JsonObject | undefined {
  const written = mapIn(document, MIX).effects ?? []
  const all = [...(Array.isArray(written) ? written : [written]), ...effects]
  const reader = new FieldReader()
  const mix = { name: MIX, pans: false, devices: readEffects(all, '', STOCK_DEVICES, reader) }
  const sections = mapIn(document, 'sections')
  const inSections = Object.keys(sections)
    .flatMap((name) => Object.keys(mapIn(mapIn(sections, name), 'moves')))
    .filter((move) => movedBy(document, move) === MIX)
    .map((move) => move.slice(MIX.length + 1))
  for (const move of [...inSections, ...movedAllThrough(document)]) {
    readTargetIn(mix, move, '', STOCK_DEVICES, reader)
  }
  return reader.stopped ? undefined : { [MIX]: { effects: all } }
}

/** The octaves are counted down from here, in Hz: about where the highest notes there are have their first tone. */
const FROM_HZ = 8000

export const filtered: Fault = {
  name: 'filtered',
  said: 'a filter over the whole that takes away its highs',
  of: 'whole',
  unit: `octaves under ${FROM_HZ} Hz`,
  strengths: [1, 2, 3, 4],
  raises: ['dark'],
  plant: ({ document, report }, strength) => {
    if (!report.piece) return undefined
    const frequency = FROM_HZ / 2 ** strength
    // One takes 12 dB of the octave over it, and two of them 24.
    const cut: JsonObject = { device: 'filter', params: { type: 'Low pass', frequency } }
    const change = through(document, cut, cut)
    return (
      change && {
        change,
        said: `what is over ${amount(frequency)} Hz is taken away from the whole`,
      }
    )
  },
}

/** What can be lifted: a name for it, and the middle of it in Hz. */
export const BANDS: readonly (readonly [string, number])[] = [
  ['bass', 110],
  ['low mids', 350],
  ['mids', 1000],
  ['upper mids', 2800],
  ['highs', 6300],
  ['sub', 45],
]

export const tilt: Fault = {
  name: 'tilt',
  said: 'one band of the whole lifted over the others',
  of: 'whole',
  unit: 'dB',
  strengths: [3, 6, 9, 12],
  raises: ['lopsided'],
  plant: ({ document, report }, strength, pick) => {
    if (!report.piece) return undefined
    const [name, frequency] = BANDS[pick % BANDS.length]
    const change = through(document, {
      device: 'filter',
      params: { type: 'Peak', frequency, q: 1, gain: strength },
    })
    return (
      change && {
        change,
        said: `the whole is lifted ${amount(strength)} dB around ${amount(frequency)} Hz, in the ${name}`,
      }
    )
  },
}

export const toTheMiddle: Fault = {
  name: 'to_the_middle',
  said: 'everything moved to the middle',
  of: 'whole',
  unit: '% of the sides taken away',
  strengths: [50, 75, 90, 100],
  raises: ['narrow'],
  plant: ({ document, report: { piece, whole } }, strength) => {
    if (!piece || whole.width === null) return undefined
    const change = through(document, {
      device: 'utility',
      params: { width: 1 - strength / 100 },
    })
    return (
      change && {
        change,
        said:
          strength >= 100
            ? 'left and right are made the same'
            : `everything is moved to the middle, with ${amount(100 - strength)}% of the sides left`,
      }
    )
  },
}

/** The halves are taken from here, in beats: a fade that nobody takes for a stop. */
const FROM_BEATS = 32

export const shortFade: Fault = {
  name: 'short_fade',
  said: 'the end faded out, and faster than it died away',
  of: 'whole',
  unit: `halvings of ${FROM_BEATS} beats`,
  strengths: [1, 2, 3, 4],
  raises: ['sudden_end'],
  plant: ({ document, report: { piece } }, strength) => {
    const beats = FROM_BEATS / 2 ** strength
    // One that goes round has no end, and what is more than half of a piece in 4/4 is no end of it.
    if (!piece || piece.loop || beats > 2 * piece.bars) return undefined
    const fades = numberIn(mapIn(document, MIX), 'fadeOut') ?? 0
    return fades > 0 && fades <= beats
      ? undefined
      : {
          change: { [MIX]: { fadeOut: beats } },
          said: `the end is faded out in ${counted(beats, 'beat')}`,
        }
  },
}

/** The least a room can be turned down to, in dB. One that is turned down so far is gone, and so it is taken away. */
const GONE = 60

export const noRooms: Fault = {
  name: 'no_rooms',
  said: 'its rooms turned down, and at last taken away',
  of: 'whole',
  unit: 'dB',
  strengths: [6, 12, 24, GONE],
  raises: ['dry'],
  plant: (piece, strength) => {
    const rooms = Object.keys(mapIn(piece.document, 'spaces'))
    if (!piece.report.piece || rooms.length === 0) return undefined
    const named = rooms.map(quoted).join(' and ')
    return strength >= GONE
      ? { change: without(piece, rooms), said: `${named} taken away` }
      : {
          change: softer(piece, rooms, strength),
          said: `${named} turned down ${amount(strength)} dB`,
        }
  },
}

function softer({ document }: FinishedPiece, rooms: readonly string[], by: number): JsonObject {
  const levels = rooms.map((room) => {
    const level = numberIn(mapIn(mapIn(document, 'spaces'), room), 'level') ?? 0
    return [room, { level: Math.max(-GONE, level - by) }]
  })
  return { spaces: Object.fromEntries(levels) as JsonObject }
}

/** A piece without its rooms: nothing is sent to one any more, and nothing moves one. */
function without({ document }: FinishedPiece, rooms: readonly string[]): JsonObject {
  /** What a change takes from each thing of a map: `null` for all in it that `goes`. */
  const taken = (
    field: 'parts' | 'sections',
    goes: (thing: JsonObject) => JsonValue | undefined,
  ): JsonObject => {
    const all = Object.keys(mapIn(document, field)).flatMap((name) => {
      const change = goes(mapIn(mapIn(document, field), name))
      return change === undefined ? [] : [[name, change] as const]
    })
    return all.length > 0 ? { [field]: Object.fromEntries(all) } : {}
  }
  return {
    spaces: null,
    ...taken('parts', (part) => (part.send === undefined ? undefined : { send: null })),
    ...taken('sections', (section) => {
      const moves = Object.keys(mapIn(section, 'moves')).filter((move) =>
        rooms.includes(movedBy(document, move) ?? ''),
      )
      return moves.length > 0
        ? { moves: Object.fromEntries(moves.map((moved) => [moved, null])) }
        : undefined
    }),
  }
}
