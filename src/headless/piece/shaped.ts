// A move that says more than the values it goes through: by what curve it goes
// from each to the next, or between which two it goes to and fro, and how fast.
// What other programs call these things is in `moving-words.ts`.

import { type ParamSpec } from '../../core/params'
import { FieldReader, type Fields, inside } from '../fields'
import { listed } from '../names'
import { quoted, shown } from '../say'
import { type Curve, CURVES, type Lfo, type Move, type MoveTarget, type Way, WAVES } from './format'
import {
  type InOurWords,
  inOurWords,
  MOVE_FIELDS,
  type MoveField,
  waveNamed,
  written,
} from './moving-words'

/** What a move goes over. */
export interface Over {
  /** What a message calls it: `the section`. */
  readonly what: string
  readonly beats: number
  readonly beatsPerBar: number
  /** The fastest the beat goes in it, in beats per minute. */
  readonly tempo: number
  /** Whether it goes at that tempo from start to end. */
  readonly isSteady: boolean
}

/** A control of a device, and where it stands with nothing that moves it. */
export interface Control {
  readonly spec: ParamSpec
  readonly stands: number
  /** Set where what it comes to last is what it has from the start on, so that no move of it changes it on a beat. */
  readonly isSetOnce?: boolean
}

/** Values as they are written, and the curve from each to the next where that has none of its own. */
export interface WrittenWay {
  readonly value: unknown
  readonly path: string
  readonly curve?: Curve
}

export interface ShapedContext {
  readonly target: MoveTarget
  /** Set where it is a control of a device that moves. */
  readonly control?: Control
  readonly over: Over
  /** Reads lists of values. */
  readonly ways: (lists: readonly WrittenWay[], reader: FieldReader) => (Way | undefined)[]
}

/** A move while it is read. */
interface Reading extends InOurWords, ShapedContext {
  readonly path: string
  readonly found: FieldReader
}

type Shaped = Omit<Move, 'target'>

/** The most rounds of an LFO in a second. Any faster it is a tone, and no movement. */
const FASTEST_HZ = 30
/** The longest a round can be, and the longest an LFO can take to grow, in beats. */
const LONGEST_BEATS = 4096

/** Reads one, without what it moves. */
export function readShaped(
  move: Fields,
  path: string,
  context: ShapedContext,
  reader: FieldReader,
): Shaped | undefined {
  const isEven = isHeardEven(context.target, context.control)
  const { beatsPerBar } = context.over
  const ours = inOurWords(move, path, { beatsPerBar, isEven }, reader)
  if (!ours) return undefined
  const { name, choices } = context.control?.spec ?? {}
  // From one name to the next there is a list that waits or goes, and nothing bent and no wave.
  const { values, curve: by = 'steps' } = ours.fields
  const isList = values !== undefined && (by === 'steps' || by === 'straight')
  if (choices && !isList) {
    const each = choices.slice(0, 2).map((choice, index) => [index * beatsPerBar, choice])
    reader.wrong(
      path,
      `${name} is a choice between ${listed(choices)}, and nothing lies between them to go through. Each stands until the beat of the next with ${written({ values: each, curve: 'steps' })}`,
    )
    return undefined
  }
  const found = new FieldReader()
  const reading: Reading = { ...ours, ...context, path, found }
  found.only(ours.rest, path, MOVE_FIELDS)
  const curve = readCurve(reading)
  const read = ours.isLfo ? readLfo(reading, curve) : readValues(reading, curve)
  if (ours.said !== undefined && !found.stopped) reader.mended(path, ours.said)
  reader.add(...found.findings)
  return found.stopped ? undefined : read
}

/** Whether something is heard in octaves or in dB, so that a straight way of it is even to the ear. */
export const isHeardEven = ({ kind }: MoveTarget, control?: Control): boolean =>
  kind === 'control' ? control?.spec.taper === 'log' : kind !== 'pan'

/** Where a field is written, by the name it has there. */
const placeOf = ({ path, names }: Reading, field: MoveField): string =>
  inside(path, names[field] ?? field)

function readCurve(reading: Reading): Curve | undefined {
  const { fields, over, found } = reading
  const { curve, values } = fields
  const at = placeOf(reading, 'curve')
  const wave = waveNamed(curve)
  if (wave === undefined && !Array.isArray(curve)) return found.word(curve, at, 'a curve', CURVES)
  const [from, to] = Array.isArray(values)
    ? [values[0] as unknown, values[values.length - 1] as unknown]
    : endsOf(reading)
  const points = [
    [0, from, 'ease-in'],
    [over.beats, to],
  ]
  const lfo = { lfo: wave, every: 8, from, to }
  found.wrong(
    at,
    wave === undefined
      ? `is ${shown(curve)}, where one curve for every way is meant. One way alone has its own behind the value it starts from, as in ${written(points)}`
      : `${shown(curve)} is a wave, which goes to and fro, as in ${written(lfo)}`,
  )
  return undefined
}

function readValues(reading: Reading, curve?: Curve): Shaped | undefined {
  const { fields, path, found, ways } = reading
  if (fields.values === undefined) {
    const [from, to] = endsOf(reading)
    const way = { values: [from, to], curve: 'ease' }
    const lfo = { lfo: 'sine', every: 8, from, to }
    found.wrong(path, `says no values to go through, as in ${written(way)}, or ${written(lfo)}`)
    return undefined
  }
  const [way] = ways([{ value: fields.values, path: placeOf(reading, 'values'), curve }], found)
  if (way?.values.length === 1 && curve !== undefined) {
    const message = 'there is one value, and no way from it to another that could bend'
    found.mended(placeOf(reading, 'curve'), message)
  }
  return way
}

function readLfo(reading: Reading, curve?: Curve): Shaped | undefined {
  const { fields, names, ofLfo, path, found } = reading
  if (fields.values !== undefined) {
    // All of it is named: with one word of an LFO gone it still is one, and would be told the same again.
    found.wrong(
      path,
      `says "${names.values}" and an LFO, and it is one or the other: take "${names.values}" away, or ${listed(ofLfo.map(quoted))}, which null does in a change`,
    )
    return undefined
  }
  const number = (field: 'phase' | 'fade', what: string, most: number): number =>
    found.number(fields[field], placeOf(reading, field), { what, least: 0, most }) ?? 0
  const wave = found.word(fields.lfo, placeOf(reading, 'lfo'), 'a wave', WAVES)
  const every = readSpeed(reading)
  const phase = number('phase', 'the place in a round where it begins', 1)
  const fade = number('fade', 'the beats in which it grows to its full width', LONGEST_BEATS)
  const [one, other] = readEnds(reading, curve)
  if (!wave || !every || !one || !other) return undefined
  if (curve !== undefined && one.values.length + other.values.length === 2) {
    const message = 'bends the way of the two ends, and neither of them goes anywhere here'
    found.mended(placeOf(reading, 'curve'), message)
  }
  return { ...one, lfo: { wave, every, to: other, phase, fade } }
}

/** How long a round is. */
function readSpeed(reading: Reading): Lfo['every'] | undefined {
  const { fields, names, path, over, found } = reading
  const { every, hz } = fields
  if ((every === undefined) === (hz === undefined)) {
    found.wrong(
      path,
      every === undefined
        ? 'says no speed: "every" is the beats of one round, as in "every": 8, and "hz" how many rounds go into a second, as in "hz": 5'
        : `says "${names.every}" and "${names.hz}", and one round has one length: take one of them away, which null does in a change`,
    )
    return undefined
  }
  // Rounded up as a message says it, so that what it says is let through.
  const least = Math.ceil((over.tempo / 60 / FASTEST_HZ) * 1e6) / 1e6
  // Nothing, or less than that, is no speed that was only a little too fast or too slow.
  const bring = Number(every ?? hz) > 0
  const beats = found.number(every, placeOf(reading, 'every'), {
    what: `a round in beats, of which ${FASTEST_HZ} go into a second at most,`,
    ...{ least, most: LONGEST_BEATS, bring },
  })
  const often = found.number(hz, placeOf(reading, 'hz'), {
    what: 'how many rounds go into a second',
    ...{ least: 0.001, most: FASTEST_HZ, bring },
  })
  if (beats !== undefined) return { beats }
  return often === undefined ? undefined : { seconds: 1 / often }
}

/** The two values it goes between, each of which may go somewhere itself. */
function readEnds(reading: Reading, curve?: Curve): (Way | undefined)[] {
  const { fields, widths, path, found, ways } = reading
  const { from, to } = fields
  const [width] = [...widths].sort((a, b) => Number(a.middle) - Number(b.middle))
  if (width) {
    const middle = widths.find((each) => each.middle)?.value
    const [low, high] = endsOf(reading, width.middle ? undefined : width.value, middle)
    found.wrong(
      inside(path, width.name),
      `how wide it goes is said by its two ends here, as in "from": ${written(low)}, "to": ${written(high)}`,
    )
    return []
  }
  if (from === undefined || to === undefined) {
    const missing = [from === undefined && '"from"', to === undefined && '"to"'].filter(Boolean)
    const [low, high] = endsOf(reading)
    found.wrong(
      path,
      `says ${missing.length > 1 ? `neither ${missing.join(' nor ')}` : `no ${missing[0]}`}, and an LFO goes from one value to another and back, as in "from": ${written(low)}, "to": ${written(high)}`,
    )
    return []
  }
  return ways(
    [
      { value: from, path: placeOf(reading, 'from'), curve },
      { value: to, path: placeOf(reading, 'to'), curve },
    ],
    found,
  )
}

/**
 * Two ends that something could go between, for a message that says how they
 * are written: `depth` to both sides of where the control stands, or of `middle`.
 */
function endsOf(
  { target, control }: Pick<ShapedContext, 'target' | 'control'>,
  depth?: unknown,
  middle?: unknown,
): readonly [from: unknown, to: unknown] {
  const deep = typeof depth === 'number' && depth > 0 ? depth : 0.5
  // One over 1 is in percent, but for a level, which is in dB.
  const share = Math.min(1, deep > 1 ? deep / 100 : deep)
  if (target.kind === 'dynamics') return ['p', 'f']
  if (target.kind === 'pan') return [-share, share]
  if (target.kind === 'level' || !control) {
    const down = deep > 1 ? deep : -20 * Math.log10(1 - deep)
    return [-Math.min(40, Math.round(down * 10) / 10), 0]
  }
  const { min, max, taper } = control.spec
  const from = typeof middle === 'number' ? middle : control.stands
  const half = (share * (max - min)) / 2
  // For a half an octave to each side.
  const ends = taper === 'log' ? [from / 4 ** share, from * 4 ** share] : [from - half, from + half]
  const [low, high] = ends.map((value) =>
    Number(Math.min(max, Math.max(min, value)).toPrecision(3)),
  )
  return [low, high]
}
