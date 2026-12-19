// What a curve, an LFO and its speed are called in other programs, in the
// words a document of this one has for them. Whoever writes a piece has moved
// things in some other program before, and each has its own names: a rate of
// 1/8, a sawtooth, a minimum and a maximum. Where such a word has one meaning
// here it is taken for that, and the whole move is told once as it is written
// here. Where it could mean two things, or says too little, it is told what to
// write.

import { type FieldReader, type Fields, inside } from '../fields'
import { plainName } from '../names'
import { amount, counted, quoted, shown } from '../say'
import { type Curve, CURVES, type Wave, WAVES } from './format'

/** What a move that is more than a list can say. */
export const MOVE_FIELDS = [
  ...(['values', 'curve', 'lfo', 'every', 'hz'] as const),
  ...(['from', 'to', 'phase', 'fade'] as const),
]
export type MoveField = (typeof MOVE_FIELDS)[number]

/** A move in the words it has here. */
export interface InOurWords {
  readonly fields: Readonly<Partial<Record<MoveField, unknown>>>
  /** What each of them is called where it is written: a message says it stands there. */
  readonly names: Readonly<Partial<Record<MoveField, string>>>
  /** Those that say how wide it goes, and around what: here its two ends do. */
  readonly widths: readonly {
    readonly name: string
    readonly value: unknown
    readonly middle: boolean
  }[]
  /** What means nothing here. */
  readonly rest: Fields
  readonly isLfo: boolean
  /** All that is said of an LFO, by the names it has there: with values in its place it has to go. */
  readonly ofLfo: readonly string[]
  /** What there is to say about other words, once it is known that the move can be read. */
  readonly said?: string
}

export const isMap = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// --- Words -------------------------------------------------------------------------------

const wordsFor = <T extends string>(
  ours: readonly T[],
  others: Record<string, T>,
): Map<string, T> =>
  new Map([...ours.map((word) => [plainName(word), word] as const), ...Object.entries(others)])

const WAVE_WORDS = wordsFor<Wave>(WAVES, {
  ...{ sin: 'sine', sinus: 'sine', sinusoid: 'sine', sinusoidal: 'sine', sinewave: 'sine' },
  ...{ tri: 'triangle', triangular: 'triangle', trianglewave: 'triangle' },
  ...{ saw: 'up', sawtooth: 'up', sawup: 'up', sawtoothup: 'up', ramp: 'up', rampup: 'up' },
  ...{ rising: 'up', sawdown: 'down', sawtoothdown: 'down', rampdown: 'down', falling: 'down' },
  ...{ reversesaw: 'down', reversesawtooth: 'down', invertedsaw: 'down', reverseramp: 'down' },
  ...{ squarewave: 'square', sqr: 'square', pulse: 'square', rect: 'square', gate: 'square' },
  ...{ sh: 'random', samplehold: 'random', sampleandhold: 'random', steppedrandom: 'random' },
  ...{ noise: 'random', smoothrandom: 'drift', randomsmooth: 'drift', smoothnoise: 'drift' },
  ...{ wander: 'drift', perlin: 'drift' },
})

const CURVE_WORDS = wordsFor<Curve>(CURVES, {
  ...{ linear: 'straight', lin: 'straight', line: 'straight', even: 'straight' },
  ...{ in: 'ease-in', out: 'ease-out', accelerate: 'ease-in', decelerate: 'ease-out' },
  ...{ inout: 'ease', scurve: 'ease', smooth: 'ease', smoothstep: 'ease', sigmoid: 'ease' },
  ...{ step: 'steps', stepped: 'steps', stairs: 'steps', hold: 'steps', held: 'steps' },
  ...{ instant: 'steps', jump: 'steps', constant: 'steps', discrete: 'steps' },
})
/** What these make even to the ear is straight here. Of anything else they could be slow at first or slow at last. */
const EVEN_WORDS = ['exponential', 'exp', 'expo', 'logarithmic', 'log', 'geometric']

export const waveNamed = (word: unknown): Wave | undefined =>
  typeof word === 'string' ? WAVE_WORDS.get(plainName(word)) : undefined

/** The curve that a word means, or why it means none. `isEven` is whether what goes by it is heard in octaves or in dB. */
export function curveMeant(
  word: unknown,
  isEven: boolean,
): { readonly curve?: Curve; readonly since?: string; readonly wrong?: string } {
  if (typeof word !== 'string') return {}
  const plain = plainName(word)
  if (EVEN_WORDS.includes(plain)) {
    return isEven
      ? {
          curve: 'straight',
          since:
            ', since a straight way is even to the ear: in octaves for a frequency, and in dB for a level',
        }
      : {
          wrong: `${shown(word)} could be slow at first, which is "ease-in" here, or slow at last, which is "ease-out"`,
        }
  }
  // `easeInOutCubic` and the like say how much it bends as well, which is one thing here.
  const [, way] = /^ease(inout|inandout|in|out)/.exec(plain) ?? []
  const eased = way === 'in' ? 'ease-in' : way === 'out' ? 'ease-out' : 'ease'
  const curve = CURVE_WORDS.get(plain) ?? (way === undefined ? undefined : eased)
  return { curve }
}

/** What a field can mean: one of ours, or something that has to be looked at before it is one. */
type Meaning = MoveField | 'shape' | 'takes' | 'ends' | 'width' | 'middle' | 'sync'

const FIELD_WORDS: Readonly<Record<Meaning, readonly string[]>> = {
  values: ['values', 'value', 'points', 'breakpoints', 'keyframes'],
  curve: ['curve', 'easing', 'ease', 'interpolation'],
  lfo: ['lfo', 'wave', 'waveform', 'waveshape', 'oscillator', 'lfoshape', 'lfotype'],
  every: ['every', 'period', 'cycle', 'note', 'division', 'subdivision'],
  hz: [
    ...['hz', 'rate', 'speed', 'frequency', 'freq', 'hertz', 'ratehz'],
    ...['lforate', 'lforatehz', 'lfospeed', 'lfofrequency'],
  ],
  from: ['from', 'min', 'minimum', 'low', 'lo', 'lowest', 'bottom', 'start'],
  to: ['to', 'max', 'maximum', 'high', 'hi', 'highest', 'top', 'end'],
  phase: ['phase'],
  fade: ['fade', 'fadein'],
  // The shape of an LFO, or of the way from one value to the next.
  shape: ['shape', 'type', 'form', 'kind'],
  // How long a round is, or where nothing goes round how long the way takes.
  takes: ['beats', 'bars', 'length', 'duration'],
  ends: ['range', 'between'],
  width: ['depth', 'amount', 'amplitude', 'intensity', 'width'],
  middle: ['center', 'centre', 'middle', 'mid', 'base', 'offset'],
  sync: ['sync', 'synced', 'temposync'],
}
const MEANINGS = new Map(
  (Object.keys(FIELD_WORDS) as Meaning[]).flatMap((means) =>
    FIELD_WORDS[means].map((word) => [word, means] as const),
  ),
)
/** What only something has that goes round. */
const OF_LFO: readonly (Meaning | undefined)[] = [
  ...(['lfo', 'every', 'hz', 'phase', 'fade', 'width', 'middle', 'sync'] as const),
]
/** What a round has beside that: its two ends, and how long it is in the word for how long a way takes. */
const OF_ROUND: readonly (Meaning | undefined)[] = ['from', 'to', 'ends', 'takes']

// --- How long and how fast ---------------------------------------------------------------

const COUNT = String.raw`(\d+(?:\.\d+)?|\d+\s*\/\s*\d+)`
const BEATS = new RegExp(`^(?:${COUNT}\\s*)?(bars?|measures?|m|beats?)$`)
const TIME = new RegExp(`^${COUNT}\\s*(hz|hertz|ms|milliseconds?|s|secs?|seconds?)$`)
/** `1/8`, `1/8T`, `1/8 dotted`, `1/4.`, `8n`, `8t`, `4n.`, each with `note` behind it as well. */
const NOTE = /^(?:(\d+)\s*\/\s*(\d+)|(\d+)(?:n|(?=t)))\s*(t|triplets?|d|dotted|\.)?(?:\s*notes?)?$/

/** What a text says of the length of a round or of a way: so many beats, or so many rounds a second. */
function speedOf(
  text: string,
  beatsPerBar: number,
): { readonly every: number } | { readonly hz: number } | undefined {
  const plain = text.trim().toLowerCase()
  const numberOf = (count = '1'): number => {
    const [over, under = '1'] = count.split('/')
    return Number(over) / Number(under)
  }
  const [, count, unit] = BEATS.exec(plain) ?? []
  const [, number, time] = TIME.exec(plain) ?? []
  const [isNote, over = '1', under, of, how = ''] = NOTE.exec(plain) ?? []
  let speed: { every: number } | { hz: number } | undefined
  if (unit !== undefined) {
    speed = { every: numberOf(count) * (unit.startsWith('beat') ? 1 : beatsPerBar) }
  } else if (time !== undefined) {
    const long = numberOf(number)
    speed = { hz: time.startsWith('h') ? long : (time.startsWith('m') ? 1000 : 1) / long }
  } else if (isNote !== undefined) {
    const long = (4 * Number(over)) / Number(under ?? of)
    speed = { every: how === '' ? long : how.startsWith('t') ? (long * 2) / 3 : long * 1.5 }
  }
  // Nothing goes round in no time, and nothing stands on a note of no length.
  const [size] = Object.values(speed ?? {})
  return size > 0 && Number.isFinite(size) ? speed : undefined
}

// --- The whole of it ---------------------------------------------------------------------

/** Points that name their beat and their value, as lists of the two. Anything else as it is. */
export function inPairs(value: unknown): unknown {
  if (!Array.isArray(value) || value.length === 0) return value
  const pairs = value.map((point: unknown) => {
    if (!isMap(point)) return undefined
    const { beat, at = beat, value: its, curve, ...more } = point
    if (at === undefined || its === undefined || Object.keys(more).length > 0) return undefined
    return curve === undefined ? [at, its] : [at, its, curve]
  })
  return pairs.includes(undefined) ? value : pairs
}

/** Each value on its beat where a list of them takes so many: as evenly as it goes over all there are. One that names its beats keeps those. */
function evenlyOver(beats: number, value: unknown, areSteps: boolean): unknown {
  const list: readonly unknown[] = Array.isArray(value) ? value : []
  if (list.length < 2 || list.some((each) => typeof each === 'object')) return value
  const spaces = areSteps ? list.length : list.length - 1
  return list.map((each, index) => [(index * beats) / spaces, each])
}

/** Values and fields as a document has them, of a long list the first few. */
export function written(value: unknown): string {
  if (Array.isArray(value)) {
    const first = value.slice(0, value.length > 4 ? 3 : 4).map(written)
    return `[${[...first, ...(value.length > 4 ? ['…'] : [])].join(', ')}]`
  }
  if (typeof value === 'number') return amount(value)
  if (typeof value === 'string') return quoted(value)
  if (!isMap(value)) return shown(value)
  const fields = Object.entries(value).map(([key, its]) => `"${key}": ${written(its)}`)
  return `{${fields.join(', ')}}`
}

/** One field of a move as it is written, with what it means. */
interface Said {
  readonly name: string
  readonly value: unknown
  readonly means?: Meaning
}

/** The fields of a move. An LFO may be a thing of its own in there, with its shape and its rate. */
function saidIn(move: Fields): Said[] {
  const fields = Object.entries(move).flatMap(([key, value]) =>
    key === 'lfo' && isMap(value)
      ? Object.entries(value).map(([own, its]) => ({ key: own, value: its, name: `lfo.${own}` }))
      : [{ key, value, name: key }],
  )
  return fields.map(({ key, value, name }) => {
    const means = MEANINGS.get(plainName(key))
    // A speed may stand in the word that says that it keeps with the beat.
    const isSpeed = means === 'sync' && typeof value === 'string' && /\d/.test(value)
    return { name, value, means: isSpeed ? 'every' : means }
  })
}

const isWord = (value: unknown, word: string): boolean =>
  typeof value === 'string' && plainName(value) === word

const isShapeOfLfo = ({ means, value }: Said): boolean =>
  means === 'shape' && (waveNamed(value) !== undefined || isWord(value, 'lfo'))
const isOfLfo = (each: Said): boolean => OF_LFO.includes(each.means) || isShapeOfLfo(each)

/**
 * Whether a move says by itself where it goes: through its values, or to and
 * fro. With a curve alone it says how, and goes nowhere.
 */
export const isWholeMove = (move: Fields): boolean =>
  saidIn(move).some(
    (each) =>
      each.value !== null &&
      (isOfLfo(each) || ['values', 'from', 'to', 'ends'].includes(each.means ?? '')),
  )

/**
 * A move with a shape in the words it has here. `isEven` is whether what it
 * moves is heard in octaves or in dB. Nothing where it says something that
 * could mean two things, or none, which is then told.
 */
export function inOurWords(
  move: Fields,
  path: string,
  { beatsPerBar, isEven }: { readonly beatsPerBar: number; readonly isEven: boolean },
  reader: FieldReader,
): InOurWords | undefined {
  const all = saidIn(move)
  const isLfo =
    isMap(move.lfo) ||
    all.some(isOfLfo) ||
    all.some(({ means, value }) => (means === 'from' || means === 'to') && Array.isArray(value))
  // What stands in an `lfo` of its own goes with that.
  const ofLfo = all
    .filter((each) => isOfLfo(each) || OF_ROUND.includes(each.means))
    .map(({ name }) => name)
    .filter((name) => !isMap(move.lfo) || !name.startsWith('lfo.'))
  if (isMap(move.lfo)) ofLfo.unshift('lfo')
  const hasWave = all.some(
    ({ means, value }) => means !== 'curve' && waveNamed(value) !== undefined,
  )
  const isSynced = all.some(({ means, value }) => means === 'sync' && String(value) === 'true')

  const fields: Partial<Record<MoveField, unknown>> = {}
  const names: Partial<Record<MoveField, string>> = {}
  const widths: InOurWords['widths'][number][] = []
  const rest: Record<string, unknown> = {}
  let isOther = isMap(move.lfo)
  let since = ''
  let isWrong = false
  /** How many beats a way takes. */
  let takes: number | undefined
  const wrong = (name: string, message: string): void => {
    reader.wrong(inside(path, name), message)
    isWrong = true
  }
  /** Takes a field for one of ours. `value` is what it is here where that is something else. */
  const put = (field: MoveField, { name, value: its }: Said, value: unknown = its): void => {
    const other = names[field]
    if (other !== undefined) {
      wrong(name, `says what "${other}" says, which stands here as well`)
      return
    }
    fields[field] = value
    names[field] = name
    if (name !== field || value !== its) isOther = true
  }

  const putShape = (said: Said): void => {
    const { name, value, means } = said
    const wave = waveNamed(value)
    if (isWord(value, 'lfo')) isOther = true
    else if (isLfo && wave !== undefined && !(means === 'curve' && hasWave)) put('lfo', said, wave)
    else {
      const meant = curveMeant(value, isEven)
      const isNone = meant.curve === undefined
      if (meant.wrong !== undefined) wrong(name, meant.wrong)
      else put(isLfo && means === 'shape' && isNone ? 'lfo' : 'curve', said, meant.curve ?? value)
      since = meant.since ?? since
    }
  }

  const putSpeed = (said: Said, means: 'every' | 'hz' | 'takes'): void => {
    const { name, value } = said
    if (means === 'takes' && !isLfo && Array.isArray(value)) {
      wrong(
        name,
        `is ${shown(value)}, and each beat stands before its value, as in "values": [[0, -12], [8, 0]]`,
      )
      return
    }
    const isText = typeof value === 'string'
    const plain = isText && value.trim() !== '' ? Number(value) : value
    const isNumber = typeof plain === 'number' && Number.isFinite(plain)
    const inBars = plainName(name.slice(name.lastIndexOf('.') + 1)) === 'bars'
    const speed = isNumber
      ? { [means === 'hz' ? 'hz' : 'every']: inBars ? plain * beatsPerBar : plain }
      : isText && speedOf(value, beatsPerBar)
    if (!speed) {
      wrong(
        name,
        `is ${shown(value)}, where a speed is meant: "every": 0.5 is a round in half a beat, as long as an eighth note, and "hz": 5 five rounds in a second`,
      )
    } else if (isNumber && means === 'hz' && isSynced && plain > 0) {
      wrong(
        name,
        `is ${amount(plain)} beside "sync", which could be ${counted(plain, 'round')} in a beat or one in ${counted(plain, 'beat')}: "every" is the beats of one round, as in "every": ${amount(1 / plain)} or "every": ${amount(plain)}`,
      )
    } else if (means === 'takes' && !isLfo && 'every' in speed) {
      takes = speed.every
      isOther = true
    } else if ('every' in speed) put('every', said, speed.every)
    else put('hz', said, isNumber && name === 'hz' ? value : speed.hz)
  }

  for (const said of all) {
    const { name, value, means } = said
    switch (means) {
      case undefined:
        rest[name] = value
        break
      case 'values':
      case 'from':
      case 'to':
        put(means, said, inPairs(value))
        break
      case 'ends':
        if (Array.isArray(value) && value.length === 2) {
          put('from', said, value[0])
          put('to', said, value[1])
        } else rest[name] = value
        break
      case 'width':
      case 'middle':
        widths.push({ name, value, middle: means === 'middle' })
        break
      case 'lfo':
        // That there is one, and nothing about it.
        if (value === true) isOther = true
        else if (!isMap(value)) put('lfo', said, waveNamed(value) ?? value)
        break
      case 'shape':
      case 'curve':
        putShape(said)
        break
      case 'every':
      case 'hz':
      case 'takes':
        putSpeed(said, means)
        break
      case 'phase': {
        const degrees = /^\s*([\d.]+)\s*(?:°|deg|degrees?)\s*$/i.exec(String(value))?.[1]
        const isTurned = degrees !== undefined || (Number(value) > 1 && Number(value) <= 360)
        put('phase', said, isTurned ? Number(degrees ?? value) / 360 : value)
        break
      }
      case 'fade': {
        const speed = typeof value === 'string' ? speedOf(value, beatsPerBar) : undefined
        put('fade', said, speed && 'every' in speed ? speed.every : value)
        break
      }
      case 'sync':
        isOther = true
        break
    }
  }
  if (isWrong) return undefined

  const { from, to, values } = fields
  if (isLfo) {
    if (fields.lfo === undefined) {
      fields.lfo = 'sine'
      isOther = true
    }
    // Two values and nothing else are what it goes between.
    if (Array.isArray(values) && values.length === 2 && from === undefined && to === undefined) {
      Object.assign(fields, { from: values[0] as unknown, to: values[1] as unknown })
      delete fields.values
      isOther = true
    }
  } else if (values === undefined && from !== undefined && to !== undefined) {
    // A way from one to the other, over all there is or in so many beats.
    const way = [
      [0, from],
      [takes, to],
    ]
    fields.values = takes === undefined ? [from, to] : way
    delete fields.from
    delete fields.to
    isOther = true
  } else if (values !== undefined) {
    if (takes !== undefined) fields.values = evenlyOver(takes, values, fields.curve === 'steps')
    // The two ends of an LFO that was taken away say nothing where there are values.
    if (from !== undefined || to !== undefined) {
      delete fields.from
      delete fields.to
      isOther = true
    }
  }
  const order: readonly MoveField[] = isLfo
    ? ['lfo', 'every', 'hz', 'from', 'to', 'phase', 'fade', 'curve', 'values']
    : MOVE_FIELDS
  const asOurs = order.flatMap((field) =>
    fields[field] === undefined ? [] : [[field, fields[field]] as const],
  )
  return {
    ...{ fields, names, widths, rest, isLfo, ofLfo },
    ...(isOther && { said: `was read as ${written(Object.fromEntries(asOurs))}${since}` }),
  }
}
