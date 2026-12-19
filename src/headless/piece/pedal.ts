// How a part uses the sustain pedal, as its document says it: how often it is
// changed, or the beats it is changed on, and how far down it goes. A part
// says it for the whole of a piece, and a section for its own length. What a
// foot makes of that is in `foot.ts`.

import { patchDeviceParams } from '../../core/devices/patch'
import { type Fields, type FieldReader, inside } from '../fields'
import { listed, nearestNames, plainName } from '../names'
import { amount, quoted, shown } from '../say'
import {
  type InstrumentSound,
  type PartSound,
  type Piece,
  type PiecePart,
  type Section,
} from './format'
import { type PlayedPart } from './perform'
import { recordingSaid, STOCK_DEVICES } from './sounds'

/** What a foot does on one beat of a section, set by hand. */
export interface PedalMark {
  readonly beat: number
  /** How far down the pedal is from there on: 0 for up, 1 for all the way. */
  readonly depth: number
  /** It comes up first, so that what sounded before is damped. */
  readonly lifts: boolean
}

/** How a part uses the pedal: when it is changed, and how far down it goes. */
export interface Pedalling {
  /** With the harmony, once a bar, every so many beats, or as these marks say. `down` is never up. */
  readonly change: 'off' | 'down' | 'chords' | 'bars' | number | readonly PedalMark[]
  readonly depth: number
}

/** One that is used. */
export interface UsedPedal extends Pedalling {
  readonly change: Exclude<Pedalling['change'], 'off'>
}

/** The ways a document names, and what each is read as. */
const WAYS = { off: 'off', down: 'down', chords: 'chords', bars: 'bars', beats: 1 } as const
type Way = keyof typeof WAYS
const NAMES = Object.keys(WAYS) as readonly Way[]
/** What is usual elsewhere for each of them. */
const ALSO: Readonly<Record<Way, readonly string[]>> = {
  off: ['false', 'up', 'none', 'no', 'dry', '0'],
  down: ['full', 'hold', 'held', 'sustain', 'always', 'wash'],
  chords: [
    ...['true', 'on', 'yes', 'auto', 'normal', 'legato', 'syncopated'],
    ...['harmony', 'chord', 'changes'],
  ],
  bars: ['bar', 'measure', 'measures', 'everybar'],
  beats: ['beat', 'quarters', 'everybeat'],
}
const HALF = ['half', 'halfpedal']
const HALF_WAY = { change: 'chords', depth: 0.5 } as const
/** The object that a text alone is short for: when it is changed, and how far down it goes where the word says that. */
export const pedalInFull = (text: string): { readonly change: string; readonly depth?: number } =>
  HALF.includes(plainName(text)) ? HALF_WAY : { change: text }
/** What follows from a word that was read as one of ours, where it may not have been meant. */
const THAT_IS: Readonly<Partial<Record<Way, string>>> = {
  chords: ', so it is changed where the harmony changes. "down" is never up',
  down: ', so it never comes up',
}

const EVERY = { what: 'the number of beats from one change to the next', least: 0.5, most: 32 }
const DEPTH = { what: 'the depth of a pedal', least: 0, most: 1, bring: true } as const
/** How far down it is, where that is said in a word. */
const DEPTHS: Readonly<Record<string, number>> = {
  ...{ up: 0, off: 0, false: 0, quarter: 0.25, half: 0.5 },
  ...{ down: 1, full: 1, on: 1, true: 1 },
}
const MOST_MARKS = 256
/** The beats of the longest section there can be, for the marks of a part. */
const LONGEST = 8192

const HOW = `${listed(NAMES.map(quoted))}, a number of beats, or a list of the beats it is changed on`

/**
 * The pedal of a part, or of a part in a section of `beats`: a word, a number
 * of beats, marks, or `{change, depth}` with one of those.
 */
export function readPedal(
  value: unknown,
  path: string,
  beats: number | undefined,
  reader: FieldReader,
): Pedalling | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return readChange(value, path, undefined, beats, reader)
  }
  const map = value as Fields
  reader.only(map, path, ['change', 'depth'])
  const at = inside(path, 'depth')
  const depth = readDepth(map.depth, at, scaleOf([map.depth], at, reader), reader)
  if (map.change === undefined) {
    reader.mended(path, 'says no "change", so it is changed with the harmony, as "chords" says it')
    return { change: 'chords', depth: depth ?? 1 }
  }
  const { change } = map
  if (depth !== undefined && Array.isArray(change) && change.every(saysDepth)) {
    reader.mended(at, 'is not used, since each of its marks says how far down it goes')
  }
  return readChange(change, inside(path, 'change'), depth, beats, reader)
}

function readChange(
  value: unknown,
  path: string,
  depth: number | undefined,
  beats: number | undefined,
  reader: FieldReader,
): Pedalling | undefined {
  if (Array.isArray(value)) {
    const marks = readMarks(value, path, depth ?? 1, beats, reader)
    return marks && { change: marks, depth: depth ?? 1 }
  }
  const word = plainName(String(value))
  const own = NAMES.find((name) => name === word)
  if (own) return { change: WAYS[own], depth: depth ?? 1 }
  const meant = NAMES.find((name) => ALSO[name].includes(word))
  if (meant) {
    reader.mended(path, `${shown(value)} was read as ${quoted(meant)}${THAT_IS[meant] ?? ''}`)
    return { change: WAYS[meant], depth: depth ?? 1 }
  }
  if (HALF.includes(word)) {
    const read: Pedalling = { ...HALF_WAY, ...(depth !== undefined && { depth }) }
    reader.mended(path, `${shown(value)} was read as {"change": "chords", "depth": ${read.depth}}`)
    return read
  }
  if (typeof value === 'number' || (word !== '' && Number.isFinite(Number(value)))) {
    const every = reader.number(value, path, EVERY)
    return every === undefined ? undefined : { change: every, depth: depth ?? 1 }
  }
  const near = () => (typeof value === 'string' ? nearestNames(value, NAMES) : [])
  reader.wrong(path, `${shown(value)} is no way to use a pedal`, near, `, which is ${HOW}`)
  return undefined
}

/** Whether a mark is a beat with a depth, and no change to where the pedal was. */
const saysDepth = (mark: unknown): boolean =>
  Array.isArray(mark) && !(typeof mark[1] === 'string' && plainName(mark[1]) === 'change')

/**
 * The marks of a pedal, each a beat it is changed on or `[beat, depth]`, which
 * stands until the next. `[beat, "change"]` is a change as well, and goes down
 * again as far as it was.
 */
function readMarks(
  list: readonly unknown[],
  path: string,
  usual: number,
  beats: number | undefined,
  reader: FieldReader,
): PedalMark[] | undefined {
  if (list.length === 0) {
    reader.wrong(path, 'is a list of 0, where the beats it is changed on are meant, as in [0, 4]')
    return undefined
  }
  if (!reader.list(list, path, 'marks', MOST_MARKS)) return undefined
  const most = scaleOf(
    list.map((each: unknown): unknown => (Array.isArray(each) ? each[1] : undefined)),
    path,
    reader,
  )
  const rule = {
    what: beats === undefined ? 'a beat from the start of its section' : 'a beat of the section',
    ...{ least: 0, most: beats ?? LONGEST },
  }
  const marks: PedalMark[] = []
  list.forEach((each, index) => {
    const at = inside(path, index)
    const pair = Array.isArray(each)
    if (pair ? each.length !== 2 : typeof each === 'object') {
      reader.wrong(
        at,
        `is ${shown(each)}, where a beat is meant, or a beat and how far down the pedal goes there, as in [4, 0.5]`,
      )
      return
    }
    const beat = reader.number(pair ? each[0] : each, pair ? inside(at, 0) : at, rule)
    const before = marks.at(-1)
    const lifts = !saysDepth(each)
    // A change goes down again as far as it was, and where it was up as far as it usually does.
    const again = before && before.depth > 0 ? before.depth : usual
    const depth = lifts ? again : readDepth(pair ? each[1] : undefined, inside(at, 1), most, reader)
    if (beat === undefined || depth === undefined) return
    if (before && beat < before.beat) {
      reader.wrong(
        at,
        `stands on beat ${amount(beat)}, and the mark before it on ${amount(before.beat)}: they go on in time`,
      )
      return
    }
    // Up and down again on one beat is what a change is.
    const upAndDown = before?.beat === beat && before.depth === 0 && depth > 0
    if (upAndDown) marks.pop()
    marks.push({ beat, depth, lifts: lifts || upAndDown })
  })
  return marks
}

/** What depths go up to: 1, or 100 where they are percent, or 127 as a keyboard sends them. */
function scaleOf(depths: readonly unknown[], path: string, reader: FieldReader): number {
  const deepest = depths.reduce<number>(
    (most, each) => (typeof each === 'number' ? Math.max(most, each) : most),
    0,
  )
  if (deepest < 2 || deepest > 127) return 1
  const [scale, what] = deepest > 100 ? [127, 'shares of 127'] : [100, 'percent']
  reader.mended(
    path,
    `depths over 1 were read as ${what}, ${amount(deepest)} as ${amount(deepest / scale)}: a pedal goes from 0 to 1`,
  )
  return scale
}

function readDepth(
  value: unknown,
  path: string,
  scale: number,
  reader: FieldReader,
): number | undefined {
  const word = ['string', 'boolean'].includes(typeof value) ? plainName(String(value)) : ''
  if (Object.hasOwn(DEPTHS, word)) {
    reader.mended(path, `${shown(value)} was read as ${DEPTHS[word]}`)
    return DEPTHS[word]
  }
  // One percent is nobody's pedal: beside percent, 1 is still all the way down.
  const isShare = typeof value === 'number' && (value > 1 || scale === 127)
  return reader.number(isShare ? value / scale : value, path, DEPTH)
}

/** How a part is pedalled in a section: as that says it, or else as the part does. Nothing where it is not. */
export function pedalIn(part: PiecePart, section: Section): UsedPedal | undefined {
  const { change = 'off', depth = 0 } = section.pedals?.get(part.name) ?? part.pedal ?? {}
  return change === 'off' ? undefined : { change, depth }
}

/** The control that is the pedal of an instrument, for one that has a pedal of its own. The sustain of an envelope is none. */
export function pedalControl({ plays }: PartSound): string | undefined {
  const own = plays.kind === 'instrument' && plays.patch.instrument.deviceId === 'felt-piano'
  return own ? 'sustain' : undefined
}

/** What the controls of an instrument are set to, by its preset too. */
export function controlsOf({
  patch: { instrument },
}: InstrumentSound): Readonly<Record<string, number>> {
  const descriptor = STOCK_DEVICES.describe(instrument.deviceId)
  return descriptor ? patchDeviceParams(descriptor, instrument) : {}
}

// --- What is said of it -------------------------------------------------------------

/** What the pedal is called elsewhere, and what it is called here for where it is no field. */
const PEDAL_WORDS = [
  ...['pedal', 'pedals', 'pedalling', 'pedaling', 'sustain', 'sustainpedal'],
  ...['damper', 'dampers', 'damperpedal', 'cc64'],
]

/**
 * What to say of a field that means the pedal, in a place that has none of that
 * name. `part` is the name of one that could use it.
 */
export function meansPedal(
  field: string,
  place: 'piece' | 'part' | 'section' | 'play',
  part = 'keys',
): string | undefined {
  if (!PEDAL_WORDS.includes(plainName(field))) return undefined
  const stands = {
    piece: `on the part that uses it, as in "parts": {${quoted(part)}: {"pedal": "chords"}}, or in a section`,
    part: 'in "pedal", as in "pedal": "chords"',
    section: `in "pedal", as in "pedal": {${quoted(part)}: "chords"}`,
    play: 'on its part, as in "pedal": "chords", or in the section beside "play"',
  }
  return `the sustain pedal stands ${stands[place]}`
}

/** What is only known of a pedal once every part has been played: whether it does what it says. */
export function tellPedals(
  { form, moves: long }: Piece,
  played: readonly PlayedPart[],
  reader: FieldReader,
): void {
  for (const { part, notes, held } of played) {
    const used = form.filter((section) => pedalIn(part, section))
    if (used.length === 0 || notes.length + held.length === 0) continue
    const { name, sound, pedal } = part
    const own = used.filter(({ pedals }) => !pedals?.has(name))
    const at =
      own.length > 0
        ? inside(inside('parts', name), 'pedal')
        : inside(inside(inside('sections', used[0].name), 'pedal'), name)
    if (sound.drums) {
      reader.mended(at, 'does nothing: a kit has no pedal, and its drums ring out by themselves')
      continue
    }
    if (sound.plays.kind === 'recording' && notes.every(({ cut }) => cut)) {
      reader.mended(at, `does nothing: a ${recordingSaid(sound)} that is held or cut has no pedal`)
      continue
    }
    const longest = Math.max(...own.map(({ bars, beatsPerBar }) => bars * beatsPerBar))
    const change = own.length > 0 ? pedal?.change : undefined
    const late = typeof change === 'object' && change.find(({ beat }) => beat > longest)
    if (late) {
      reader.mended(
        at,
        `beat ${amount(late.beat)} is past the end of every section, and the marks of a part count from the start of each section: one says its own with "pedal": {${quoted(name)}: [0, 4]}`,
      )
    }
    const control = pedalControl(sound)
    if (control === undefined) continue
    const moved = [...used, { moves: long }].some(({ moves }) =>
      moves.some(
        ({ target }) =>
          target.kind === 'control' &&
          target.of === name &&
          target.device === 0 &&
          target.control === control,
      ),
    )
    const { plays } = sound
    const isSet = plays.kind === 'instrument' && controlsOf(plays)[control] > 0
    if (moved || isSet) {
      const by = moved ? '"moves"' : '"params" or its preset'
      reader.mended(
        at,
        `takes the place of its control ${quoted(control)} for as long as it is used, however ${by} set it`,
      )
    }
  }
}
