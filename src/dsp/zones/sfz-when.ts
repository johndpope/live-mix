// When a region of an SFZ file plays, and how loud, put into what a zone map can
// hold. A map knows keys, velocities and takes in turn. A file knows key
// switches, pedals, wheels, channels, chance and fades as well, and playing all
// of that at once is a heap of sounds. So one moment is read out of it: a key
// struck on the instrument as it stands after loading, with nothing else
// touched. A condition on the instrument holds then, or it keeps its region
// out. A condition on the note narrows the region's keys, its velocities, or
// how often its turn comes. What is kept out is counted, and said in words.

import { parseKey } from './report'
import { type Zone } from './zone-map'

/** A header or an opcode of the file, its includes and its names filled in. */
export type SfzEvent = { header: string } | { name: string; value: string }

export type Range = [low: number, high: number]

/** Why a region does not play when a key is struck at rest: what comes after "regions that". */
const REASONS = {
  switch: 'play only after another key switch than the one the file starts on',
  other: 'play only with another key held or struck before',
  control: 'play only with a pedal or a wheel moved',
  channel: 'play only on a MIDI channel other than the first',
  program: 'play only in a program other than the first',
  legato: 'play only while another note sounds',
  release: 'play only when a key is let go',
  trigger: 'play only on a trigger this reader does not know',
  fade: 'play only beneath another one in a fade between layers',
  never: 'never play',
}
type Reason = keyof typeof REASONS

// From 128 on, what goes by the number of a controller is none. These say something of the note:
// its velocity, its key, a number by chance, and one of two numbers, to and fro.
const VELOCITY = 131
const KEY = 133
const CHANCE = 135
const TO_AND_FRO = 137

/** A level that nobody hears, in dB. A map goes no lower. */
const SILENT = -96

// --- The instrument at rest ------------------------------------------------------------------

/** An instrument as it stands once its file is loaded. */
export interface Rest {
  /** Where the controllers stand, from 0 to 127. One that is not here stands at 0. */
  controllers: Map<number, number>
  /** The curves that the file draws, by number: how high each is at every place from 0 to 127. */
  curves: Map<number, Float64Array>
  /** The key switch the file starts on, where it says. */
  start?: number
  /** The controllers and the curves that something is decided by. */
  used: { controllers: Set<number>; curves: Set<number> }
}

/** How far the `<control>` section moves the keys of a file. */
export function keyShift(control: ReadonlyMap<string, string>): number {
  const number = (name: string) => Number(control.get(name)) || 0
  return number('note_offset') + 12 * number('octave_offset')
}

/** Where everything stands after loading. The whole file has a say in it, and the last word counts. */
export function atRest(events: readonly SfzEvent[]): Rest {
  const rest: Rest = {
    // The MIDI standard has volume, pan and expression here, and everything else at 0.
    controllers: new Map([
      [7, 100],
      [10, 64],
      [11, 127],
    ]),
    curves: new Map(),
    used: { controllers: new Set(), curves: new Set() },
  }
  const control = new Map<string, string>()
  const drawn = new Map<number, Map<number, number>>()
  let header = ''
  let points = new Map<number, number>()
  for (const event of events) {
    if ('header' in event) {
      header = event.header
      if (header === 'curve') points = new Map()
      continue
    }
    const { name, value } = event
    const number = value === '' ? NaN : Number(value)
    if (name === 'sw_default') {
      const key = parseKey(value)
      if (key !== undefined && key >= 0) rest.start = key + keyShift(control)
    } else if (header === 'control') {
      control.set(name, value)
      const set = /^set_(hd|real)?cc(\d+)$/.exec(name)
      if (set && Number.isFinite(number)) {
        const stands = set[1] ? 127 * number : number
        rest.controllers.set(Number(set[2]), Math.min(127, Math.max(0, stands)))
      }
    } else if (header === 'curve') {
      // Those up to 6 are the same for every file.
      if (name === 'curve_index' && number > 6 && number < 255) drawn.set(number, points)
      else if (/^v\d{3}$/.test(name) && Number.isFinite(number)) {
        points.set(Number(name.slice(1)), number)
      }
    } else if (LEVEL.exec(name)?.[2] === 'curve') {
      rest.used.curves.add(number)
    }
  }
  for (const [index, through] of drawn) rest.curves.set(index, drawnThrough(through))
  return rest
}

/** A curve straight from each of its points to the next, and from 0 to 1 where it names no ends. */
export function drawnThrough(points: ReadonlyMap<number, number>): Float64Array {
  const curve = new Float64Array(128)
  curve[0] = points.get(0) ?? 0
  let from = 0
  for (let at = 1; at < 128; at += 1) {
    const height = points.get(at) ?? (at === 127 ? 1 : undefined)
    if (height === undefined) continue
    const step = (height - curve[from]) / (at - from)
    for (let between = from + 1; between < at; between += 1) {
      curve[between] = curve[from] + step * (between - from)
    }
    curve[at] = height
    from = at
  }
  return curve
}

/** How high a curve is at `x`, which is from 0 to 1. One that nobody drew is straight. */
function curved(rest: Rest, curve: number, x: number): number {
  switch (curve) {
    case 1:
      return 2 * x - 1
    case 2:
      return 1 - x
    case 3:
      return 1 - 2 * x
    case 4:
      return x * x
    case 5:
      return Math.sqrt(x)
    case 6:
      return Math.sqrt(1 - x)
    default: {
      const drawn = rest.curves.get(curve)
      if (!drawn) return x
      const low = Math.floor(127 * x)
      const high = Math.min(127, low + 1)
      return drawn[low] + (127 * x - low) * (drawn[high] - drawn[low])
    }
  }
}

// --- What a region asks for ------------------------------------------------------------------

/** A fade by a velocity, a key or a controller: where a region comes in, and where it goes out. */
interface Fade {
  in: Range
  out: Range
}

/** What a controller at its top adds to the level or to the side of a region, and the curve on the way there. */
interface Driven {
  what: 'volume' | 'amplitude' | 'pan'
  of: number
  amount: number
  curve: number
}

/** What a region asks of the instrument and of the note before it sounds. What is not here, it does not ask. */
export interface When {
  /** How far the keys of the file are moved. */
  shift: number
  /** The first of its conditions that does not hold at rest. */
  reason?: Reason
  /** The key switches it plays after, and what it calls that way of playing. */
  switches?: Range
  label?: string
  /** What its conditions leave of the velocities, of the keys, and of chance from 0 to 1. */
  velocities?: Range
  keys?: Range
  chance?: Range
  /** Which of every two notes it plays at, from the first to the second, where it goes by 137. */
  notes?: Range
  /** Its fades, by what they follow, and whether those by a controller are straight. */
  fades?: Map<number, Fade>
  straight?: boolean
  driven?: Map<string, Driven>
}

/**
 * An opcode by what its value is and what that sets. Of two with the same slot
 * the later one holds, by whichever of its names. A key comes moved with the
 * others of its file.
 */
export type Opcode<T> = { slot: string } & (
  | { is: 'word'; set: (to: T, value: string) => void }
  | { is: 'number' | 'key'; set: (to: T, value: number) => void }
)

const BOUND = /^(lo|hi)(?:(hd|real)?cc(\d+)|([a-z]+))$/
const STARTED = /^(?:on|start)_(?:lo|hi)(?:hd|real)?cc\d+$/
const FADE = /^xf(in|out)_(lo|hi)(?:(hd|real)?cc(\d+)|(vel|key))$/
const LEVEL = /^(volume|gain|amplitude|pan)_(on|curve)?cc(\d+)$/

/** The conditions with a name of their own: where that stands at rest, and why a region is out when they fail. */
const STANDS = new Map<string, { at: number; otherwise: Reason }>([
  ['bend', { at: 0, otherwise: 'control' }],
  ['chanaft', { at: 0, otherwise: 'control' }],
  ['polyaft', { at: 0, otherwise: 'control' }],
  ['chan', { at: 1, otherwise: 'channel' }],
  ['prog', { at: 0, otherwise: 'program' }],
])

const TRIGGERS = new Map<string, Reason | undefined>([
  ['attack', undefined],
  ['first', undefined],
  ['legato', 'legato'],
  ['release', 'release'],
  ['release_key', 'release'],
])

const narrowed = ([from, to]: Range, low: boolean, at: number): Range =>
  low ? [Math.max(from, at), to] : [from, Math.min(to, at)]

const ofChance = (when: When, low: boolean, at: number): Range =>
  (when.chance = narrowed(when.chance ?? [0, 1], low, at))

/** One end of where a controller has to be. Whole numbers hold until the next one starts. */
function bounded(when: When, rest: Rest, of: number, low: boolean, at: number, whole: boolean) {
  switch (of) {
    case VELOCITY:
      when.velocities = narrowed(when.velocities ?? [0, 127], low, at)
      return
    case KEY:
      when.keys = narrowed(when.keys ?? [0, 127], low, at)
      return
    case CHANCE:
      ofChance(when, low, (low || !whole ? at : at + 1) / 127)
      return
    case TO_AND_FRO:
      // The lower of its two numbers at the first note, and the higher one at the second.
      if (low ? at > 0 : at < 127) when.notes = narrowed(when.notes ?? [1, 2], low, low ? 2 : 1)
      return
    default: {
      const stands = rest.controllers.get(of) ?? 0
      if (low ? stands < at : whole ? stands >= at + 1 : stands > at) when.reason ??= 'control'
    }
  }
}

/** What an opcode says of when or how loud a region plays, or undefined for one that says nothing of it. */
export function conditionOf(name: string, rest: Rest): Opcode<When> | undefined {
  type Sets<V> = (when: When, value: V) => void
  const word = (set: Sets<string>): Opcode<When> => ({ slot: name, is: 'word', set })
  const key = (set: Sets<number>): Opcode<When> => ({ slot: name, is: 'key', set })
  const number = (set: Sets<number>, slot = name): Opcode<When> => ({ slot, is: 'number', set })
  /** A key that something waits for. One of -1 is none. */
  const awaited = (set: Sets<number>) =>
    key((when, at) => {
      if (at >= when.shift) set(when, at)
    })

  switch (name) {
    case 'trigger':
      return word((when, value) => {
        const how = value.toLowerCase()
        when.reason ??= TRIGGERS.has(how) ? TRIGGERS.get(how) : 'trigger'
      })
    case 'sw_last':
      return awaited((when, at) => (when.switches = [at, at]))
    case 'sw_lolast':
      return awaited((when, at) => (when.switches = [at, when.switches?.[1] ?? 127]))
    case 'sw_hilast':
      return awaited((when, at) => (when.switches = [when.switches?.[0] ?? 0, at]))
    case 'sw_label':
      return word((when, value) => (when.label = value))
    case 'sw_down':
    case 'sw_previous':
      return awaited((when) => (when.reason ??= 'other'))
    case 'xf_cccurve':
      return word((when, value) => (when.straight = value.toLowerCase() === 'gain'))
    // No key is held, the switches are where they are, and the middle of a fade is the same by any curve.
    case 'sw_up':
    case 'sw_lokey':
    case 'sw_hikey':
    case 'sw_default':
    case 'xf_velcurve':
    case 'xf_keycurve':
      return word(() => undefined)
    default:
  }

  if (STARTED.test(name)) {
    return number((when, at) => {
      if (at >= 0) when.reason ??= 'control'
    })
  }

  const bound = BOUND.exec(name)
  if (bound) {
    const [, side, fine, controller, named] = bound
    const low = side === 'lo'
    if (named === 'rand') return number((when, at) => ofChance(when, low, at))
    if (named !== undefined) {
      const stands = STANDS.get(named)
      if (!stands) return undefined
      return number((when, at) => {
        if (low ? stands.at < at : stands.at > at) when.reason ??= stands.otherwise
      })
    }
    const of = Number(controller)
    rest.used.controllers.add(of)
    return number(
      (when, at) => bounded(when, rest, of, low, fine ? 127 * at : at, !fine),
      `${side}cc${of}`,
    )
  }

  const fade = FADE.exec(name)
  if (fade) {
    const [, way, side, fine, controller, named] = fade
    const of = named === 'vel' ? VELOCITY : named === 'key' ? KEY : Number(controller)
    if (of === CHANCE || of === TO_AND_FRO) return undefined
    rest.used.controllers.add(of)
    return (named === 'key' ? key : number)((when, at) => {
      const fades = (when.fades ??= new Map<number, Fade>())
      const now = fades.get(of) ?? { in: [0, 0], out: [127, 127] }
      now[way === 'in' ? 'in' : 'out'][side === 'lo' ? 0 : 1] = fine ? 127 * at : at
      fades.set(of, now)
    })
  }

  const level = LEVEL.exec(name)
  if (level) {
    const [, written, part = 'on', controller] = level
    const of = Number(controller)
    // A level that follows the note is no one level.
    if (of === VELOCITY || of === KEY || of === CHANCE || of === TO_AND_FRO) return undefined
    const what = written === 'amplitude' || written === 'pan' ? written : 'volume'
    rest.used.controllers.add(of)
    return number((when, at) => {
      const driven = (when.driven ??= new Map<string, Driven>())
      const now = driven.get(what + of) ?? { what, of, amount: 0, curve: 0 }
      now[part === 'curve' ? 'curve' : 'amount'] = at
      driven.set(what + of, now)
    })
  }
  return undefined
}

// --- What that comes to -------------------------------------------------------------------------

/** A fade with its ends in order. Where only one of them is written it is a step. */
const fadeIn = ({ in: [from, to] }: Fade): Range => [from, Math.max(from, to)]
const fadeOut = ({ out: [from, to] }: Fade): Range => [Math.min(from, to), to]

/** How much of a region its fade leaves at a place. Where it ends there, or starts, it is whole. */
function faded(fade: Fade, at: number): number {
  const [silent, whole] = fadeIn(fade)
  const [still, gone] = fadeOut(fade)
  const come = at >= whole ? 1 : at <= silent ? 0 : (at - silent) / (whole - silent)
  const left = at <= still ? 1 : at >= gone ? 0 : (gone - at) / (gone - still)
  return come * left
}

/**
 * How loud a region is, in dB, and on which side, from -100 to 100, with what
 * the controllers do to it where they stand. One that they leave silent waits
 * for them to move.
 */
export function atItsLevel(
  when: When,
  rest: Rest,
  own: { volume: number; amplitude: number; pan: number },
): { gain: number; pan: number } {
  let { volume, pan } = own
  let share = own.amplitude / 100
  let moved = false
  const stands = (of: number) => rest.controllers.get(of) ?? 0
  for (const { what, of, amount, curve } of when.driven?.values() ?? []) {
    if (amount === 0) continue
    moved = true
    const added = amount * curved(rest, curve, stands(of) / 127)
    if (what === 'volume') volume += added
    else if (what === 'pan') pan += added
    else share *= added / 100
  }
  for (const [of, fade] of when.fades ?? []) {
    if (of === VELOCITY || of === KEY) continue
    moved = true
    const left = faded(fade, stands(of))
    share *= when.straight ? left : Math.sqrt(left)
  }
  const gain = volume + (share > 0 ? 20 * Math.log10(share) : SILENT)
  if (moved && (share <= 0 || gain <= SILENT)) when.reason ??= 'control'
  return { gain, pan }
}

/**
 * A region's own range as far as its conditions leave it and there are keys or
 * velocities for it. With nothing left of it, the region never plays.
 */
export function within(when: When, of: 'velocities' | 'keys', low: number, high: number): Range {
  const [from, to] = when[of] ?? [0, 127]
  const range: Range = [Math.ceil(Math.max(low, from)), Math.floor(Math.min(high, to))]
  if (range[0] > range[1]) when.reason ??= 'never'
  return range
}

/**
 * A region's place in a sequence, and how many places that has. Where it plays at
 * every other note each place is two, one for either note, so that the two go to
 * and fro at every strike.
 */
export function placeOf(when: When, position: number, length: number): Range {
  const [from, to] = when.notes ?? [1, 2]
  if (position < 1 || position > length || from > to) when.reason ??= 'never'
  return from === to ? [2 * (position - 1) + from, 2 * length] : [position, length]
}

// --- What is left out, and what is said of it ---------------------------------------------------

interface Articulation {
  switches: Range
  label?: string
  /** Whether a struck key plays any of it. */
  plays: boolean
}

/** The regions left out of a map by why, and every articulation the file has on key switches. */
export interface Left {
  regions: Map<Reason, number>
  articulations: Map<string, Articulation>
}

const leave = ({ regions }: Left, reason: Reason) =>
  regions.set(reason, (regions.get(reason) ?? 0) + 1)

/** Whether a region plays at rest, as far as it can tell by itself. Either way note is taken of it. */
export function playsAtRest(when: When, left: Left): boolean {
  const { switches, label, chance } = when
  if (chance && chance[0] >= chance[1]) when.reason ??= 'never'
  const plays = when.reason === undefined
  if (switches) {
    const at = switches.join(' ')
    const known = left.articulations.get(at) ?? { switches, plays: false }
    known.label ??= label
    known.plays ||= plays
    left.articulations.set(at, known)
  }
  if (when.reason !== undefined) leave(left, when.reason)
  return plays
}

/** The key switch that is read: the one the file starts on, else the first with anything to play. */
const startOf = ({ start }: Rest, { articulations }: Left): number | undefined =>
  start ?? [...articulations.values()].find(({ plays }) => plays)?.switches[0]

const holds = (at: number | undefined, [low, high]: Range): boolean =>
  at !== undefined && at >= low && at <= high

/** As many names as one reads in a sentence, none of them long. */
function named(articulations: readonly Articulation[]): string {
  const names = articulations.slice(0, 8).map(({ switches: [from, to], label }) => {
    if (!label) return from === to ? `key ${from}` : `keys ${from} to ${to}`
    const signs = [...label.slice(0, 100)]
    return `"${signs.length > 40 ? `${signs.slice(0, 37).join('')}...` : label}"`
  })
  const more = articulations.length - names.length
  return more > 0 ? `${names.join(', ')} and ${more} more` : names.join(', ')
}

/** In whole sentences, what of a file is not in the map and why. With nothing in it, one that says what kept it all out. */
export function whatIsLeftOut(left: Left, rest: Rest, zones: number): string[] {
  const counted = (Object.keys(REASONS) as Reason[]).flatMap((reason) => {
    const count = left.regions.get(reason)
    if (count === undefined) return []
    const why = REASONS[reason]
    return count === 1
      ? [{ reason, regions: '1 region', why: why.replace('play', 'plays'), were: 'was' }]
      : [{ reason, regions: `${count} regions`, why, were: 'were' }]
  })
  if (zones === 0) {
    const all = counted.map(({ regions, why }) => `${regions} ${why}`).join(' and ')
    return all === '' ? [] : [`Nothing plays when a key is struck: ${all}.`]
  }
  const said = counted.flatMap(({ reason, regions, why, were }) =>
    // Those on other key switches are named below.
    reason === 'switch' ? [] : [`${regions} that ${why} ${were} left out.`],
  )
  const ways = [...left.articulations.values()]
  const start = startOf(rest, left)
  const read = ways.filter(({ switches, plays }) => plays && holds(start, switches))
  if (read.length === ways.length) return said
  const others = named(ways.filter((way) => !read.includes(way)))
  if (read.length === 0) {
    const none = 'No articulation on a key switch plays as the file starts.'
    return [`${none} Left out: ${others}.`, ...said]
  }
  const first = rest.start === undefined ? 'the first that plays' : 'the one the file starts on'
  const which =
    read.length > 1
      ? `${read.length} are read, ${named(read)}`
      : `${read[0] === ways[0] ? 'the first' : first}, ${named(read)}, is read`
  return [`Of ${ways.length} articulations on key switches ${which}. Left out: ${others}.`, ...said]
}

// --- What a struck key plays ------------------------------------------------------------------

/** A region that plays at rest, with what has to be settled among all of those. */
export interface Placed extends Pick<When, 'switches' | 'fades'> {
  zone: Zone
}

const place = (at: number): number => Math.min(127, Math.max(0, Math.round(at)))

/**
 * A map has no fades, so a region's range ends in the middle of its own. Of two
 * layers that fade into each other the upper one starts right after the lower
 * one ends, however their makers wrote the two fades: in a gap of one velocity
 * both are as near, and a device plays both.
 */
function cutFades(all: readonly Placed[], of: number): void {
  const [low, high, first, last] =
    of === VELOCITY
      ? (['loVel', 'hiVel', 'loKey', 'hiKey'] as const)
      : (['loKey', 'hiKey', 'loVel', 'hiVel'] as const)
  const fading = all.flatMap(({ zone, fades }) => {
    const fade = fades?.get(of)
    if (!fade) return []
    const along: Range = [zone[low] ?? 0, zone[high] ?? 127]
    return [{ zone, fade, along, across: [place(zone[first] ?? 0), place(zone[last] ?? 127)] }]
  })
  if (fading.length === 0) return
  // For each place across, the places along at which a layer ends, and how far its fade goes on there.
  // A fade that starts one place further still follows on it.
  const ends = new Uint8Array(128 * 128)
  for (const { fade, along, across } of fading) {
    const [from, to] = fadeOut(fade)
    along[1] = Math.min(along[1], Math.floor((from + to) / 2))
    const reach = place((to - from) / 2 + 1)
    for (let at = across[0]; at <= across[1]; at += 1) {
      const end = 128 * at + place(along[1])
      ends[end] = Math.max(ends[end], reach)
    }
  }
  for (const { zone, fade, along, across } of fading) {
    const [from, to] = fadeIn(fade)
    if (to > 0) {
      const middle = from === to ? Math.ceil(to) - 1 : Math.floor((from + to) / 2)
      const nearest = (at: number): number | undefined => {
        for (let away = 0; away < 128; away += 1) {
          // Of two as near the later one, up to which a layer goes on.
          for (const end of [middle + away, middle - away]) {
            const reach = end >= 0 && end < Math.min(128, along[1]) ? ends[128 * at + end] : 0
            if (reach > 0 && end + reach >= from && end - reach <= to) return end
          }
        }
        return undefined
      }
      const halfway = (across[0] + across[1]) >> 1
      const end = nearest(across[0]) ?? nearest(halfway) ?? nearest(across[1]) ?? middle
      along[0] = Math.max(along[0], end + 1)
    }
    zone[low] = along[0]
    zone[high] = along[1]
  }
}

/** Of the regions that play at rest, the ones a struck key plays: one articulation of them, with fades cut. */
export function struck<T extends Placed>(all: readonly T[], rest: Rest, left: Left): T[] {
  const start = startOf(rest, left)
  const on = all.filter(({ switches }) => {
    const plays = !switches || holds(start, switches)
    if (!plays) leave(left, 'switch')
    return plays
  })
  cutFades(on, VELOCITY)
  cutFades(on, KEY)
  return on.filter(
    ({ zone: { rootKey, loKey = rootKey, hiKey = rootKey, loVel = 0, hiVel = 127 } }) => {
      const plays = loKey <= hiKey && loVel <= hiVel
      if (!plays) leave(left, 'fade')
      return plays
    },
  )
}
