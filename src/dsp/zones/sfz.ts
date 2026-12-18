// SFZ: the plain-text instrument format (sfzformat.com). `parseSfz` reads the
// opcodes that place sounds on keys into a zone map; `writeSfz` writes one
// back out. A file also says when a region plays: after a key switch, with the
// pedal down, by chance. The map holds what plays when a key is struck on the
// instrument as it stands after loading, which sfz-when.ts works out. What
// else a file asks for (filters, envelopes per region, effects) is counted and
// reported, not fatal.
//
// Read: sample, default_path, key, lokey, hikey, pitch_keycenter, lovel,
// hivel, tune, transpose, pitch_keytrack, volume, amplitude, pan, offset, end,
// loop_mode, loop_start, loop_end, loop_crossfade, seq_length, seq_position,
// note_offset, octave_offset, ampeg_attack and ampeg_release (as hints),
// amp_veltrack and amp_velcurve_N (as `rangeDb`: a map cannot say them), group
// and off_by with off_mode and off_time (sfz-choke.ts), and the conditions, the
// chance, the fades and the levels of sfz-when.ts;
// <control>, <global>, <master>, <group> and <region> inheritance; #define,
// and #include through a resolver the caller gives.

import {
  formatNumber,
  mostCommon,
  parseKey,
  rangeDbOf,
  repeated,
  Tally,
  type ParsedInstrument,
  type StruckZone,
  type WrittenInstrument,
} from './report'
import { endEachOther, endingOf, type Struck } from './sfz-choke'
import {
  atItsLevel,
  atRest,
  conditionOf,
  drawnThrough,
  keyShift,
  placeOf,
  playsAtRest,
  struck,
  whatIsLeftOut,
  within,
  type Left,
  type Opcode,
  type Placed,
  type Range,
  type Rest,
  type SfzEvent,
  type When,
} from './sfz-when'
import { normalizeZoneMap, type Zone, type ZoneLoop, type ZoneMap } from './zone-map'

export interface SfzReadOptions {
  /** The text of a file an `#include` names, or undefined when there is none. Without it includes are reported. */
  include?: (path: string) => string | undefined
  /**
   * Where a sound repeats by its own file, asked by the name the map gives it: the first frame of
   * its loop and one past the last, or undefined when it has none. A region that says nothing of a
   * loop, or asks for one without its points, loops there. Without this it does not, or loops the
   * whole sound.
   */
  loop?: (sample: string) => { start: number; end: number } | undefined
  /** A name for the instrument (the format has none). */
  name?: string
}

export interface SfzWriteOptions {
  /** The sample rate of a sound, to write a crossfade given in frames (the format wants seconds). */
  sampleRate?: (sample: string) => number | undefined
}

// A header, or an opcode name with its `=`: an opcode starts a line or follows a space.
const TOKEN = /<([A-Za-z_]+)>|(?:^|\s)([A-Za-z_][A-Za-z0-9_#$]*)=/g
/** An include, which may stand between the opcodes of a line. */
const INCLUDE = /(?:^|\s)#include\s+"([^"]*)"/

/** A name that `#define` gives to a piece of text. What follows a name may run into it. */
const NAMES = /\$[A-Za-z0-9_]{1,64}/g

/** How deep files may include each other, and names stand for text with other names in it. */
const MAX_DEPTH = 16
/** No system takes a longer path, and nothing else that a section hands down to its regions is as long. */
const MAX_PATH = 4096
/** With names in names, a short file can ask for more text than there is room for. */
const MAX_DEFINES = 1000
const MAX_LINE = 10_000
/** By how many signs they may make all of its lines longer: about as many as the largest file that is read has. */
const MAX_LONGER = 5_000_000

interface Scan {
  /** Headers and opcodes in file order. */
  events: SfzEvent[]
  warnings: string[]
  /** Whether it was said that there are too many names. */
  full?: boolean
  /** By how many signs what its names stand for has made it longer so far. */
  longer: number
}

function stripComment(line: string): string {
  const at = line.search(/(^|\s)\/\//)
  return at < 0 ? line : line.slice(0, at)
}

/** A text without the comments that reach over lines. One that is never closed is left as it is. */
function stripBlocks(text: string): string {
  const kept: string[] = []
  let from = 0
  for (;;) {
    const start = text.indexOf('/*', from)
    const end = start < 0 ? -1 : text.indexOf('*/', start + 2)
    if (end < 0) return [...kept, text.slice(from)].join(' ')
    kept.push(text.slice(from, start))
    from = end + 2
  }
}

/** A line with what its names stand for: the longest name that fits, so $KEY2 is not read as $KEY followed by 2. Undefined when there is no end to it. */
function filledIn(line: string, defines: ReadonlyMap<string, string>): string | undefined {
  let filled = line
  for (let depth = 0; depth < MAX_DEPTH && filled.includes('$'); depth += 1) {
    let { length } = filled
    let found = false
    const next = filled.replace(NAMES, (written) => {
      for (let end = written.length; end > 1; end -= 1) {
        const value = defines.get(written.slice(0, end))
        if (value === undefined) continue
        found = true
        length += value.length - end
        return length > MAX_LINE ? '' : value + written.slice(end)
      }
      return written
    })
    if (!found) return filled
    if (length > MAX_LINE) return undefined
    filled = next
  }
  return filled
}

/** Takes down the headers and opcodes of a line, or of what stands before and after an include in it. */
function scanLine(written: string, defines: ReadonlyMap<string, string>, out: Scan): void {
  if (written.startsWith('#')) {
    out.warnings.push(`directive not understood: ${written.split(/\s+/)[0]}`)
    return
  }
  // Past the limit no line with a name in it is even filled in.
  if (out.longer > MAX_LONGER && written.includes('$')) return
  const filled = filledIn(written, defines)
  if (filled === undefined) {
    out.warnings.push(
      `a line was not read: with what its #define names stand for it is longer than ${MAX_LINE} signs`,
    )
    return
  }
  if (filled !== written) {
    out.longer += Math.max(0, filled.length - written.length)
    if (out.longer > MAX_LONGER) {
      out.warnings.push(
        `the lines with #define names in them were read up to here alone: what those stand for makes the file more than ${MAX_LONGER} signs longer`,
      )
      return
    }
  }
  // A header may sit right against the opcode after it.
  const line = filled.replace(/<([A-Za-z_]+)>/g, ' <$1> ').trim()
  const tokens = [...line.matchAll(TOKEN)]
  if (tokens.length === 0 || (tokens[0].index ?? 0) > 0) {
    const stray = line.slice(0, tokens[0]?.index ?? line.length).trim()
    if (stray !== '') out.warnings.push(`text that is no opcode: ${stray.slice(0, 40)}`)
  }
  tokens.forEach((token, index) => {
    if (token[1] !== undefined) {
      out.events.push({ header: token[1].toLowerCase() })
      return
    }
    const from = (token.index ?? 0) + token[0].length
    const to = tokens[index + 1]?.index ?? line.length
    const name = token[2].toLowerCase()
    // One sign more than a path can have, so that one which is longer is still told.
    const value = line
      .slice(from, to)
      .trim()
      .slice(0, MAX_PATH + 1)
    out.events.push({ name: ALIASES.get(name) ?? name, value })
  })
}

function scan(
  text: string,
  options: SfzReadOptions,
  defines: Map<string, string>,
  out: Scan,
  depth: number,
): void {
  const cleaned = stripBlocks(text.replace(/^\uFEFF/, ''))
  for (const raw of cleaned.split(/\r\n|\r|\n/)) {
    const written = stripComment(raw).trim()
    const define = /^#define\s+(\$[A-Za-z0-9_]{1,64})\s+(.*)$/s.exec(written)
    if (define) {
      if (defines.size < MAX_DEFINES || defines.has(define[1])) {
        defines.set(define[1], define[2].trim())
      } else if (!out.full) {
        out.full = true
        out.warnings.push(`only the first ${MAX_DEFINES} #define names were read`)
      }
      continue
    }
    // Every other piece is the path of an include.
    written.split(INCLUDE).forEach((piece, i) => {
      if (i % 2 === 0) {
        if (piece.trim() !== '') scanLine(piece.trim(), defines, out)
        return
      }
      const included = depth < MAX_DEPTH ? options.include?.(piece) : undefined
      if (included === undefined) out.warnings.push(`#include "${piece}" was not read`)
      else scan(included, options, defines, out, depth + 1)
    })
  }
}

// --- A region and what is said of it --------------------------------------------------------------

/** The sections that hand their opcodes down, the widest first. A new one starts over with all beneath it. */
const LEVELS = ['global', 'master', 'group']
const IGNORED_HEADERS = new Set(['effect', 'midi', 'sample'])
/** What of the `<control>` section is read beside where controllers stand. */
const READ_IN_CONTROL = new Set(['default_path', 'note_offset', 'octave_offset', 'sw_default'])

const ALIASES = new Map([
  ['loopmode', 'loop_mode'],
  ['loopstart', 'loop_start'],
  ['loopend', 'loop_end'],
  ['polyphony_group', 'group'],
  ['offby', 'off_by'],
])

/** The opcodes that are a word. The case of a sample's name can count. */
const WORDS = new Set(['sample', 'loop_mode', 'off_mode'])
/** The opcodes that are one number and wait for nothing. */
const NUMBERS = new Set([
  ...['lovel', 'hivel', 'tune', 'transpose', 'pitch_keytrack', 'volume', 'amplitude', 'pan'],
  ...['offset', 'end', 'loop_start', 'loop_end', 'loop_crossfade', 'seq_length', 'seq_position'],
  ...['ampeg_attack', 'ampeg_release', 'group', 'off_by', 'off_time'],
])
/** What draws how loud a region is struck, by the velocity that each of them is of. */
const CURVE = /^amp_velcurve_(\d{1,3})$/
/** Those that are a key, and what each sets. */
const KEYS = new Map([
  ['key', ['lokey', 'hikey', 'pitch_keycenter']],
  ['lokey', ['lokey']],
  ['hikey', ['hikey']],
  ['pitch_keycenter', ['pitch_keycenter']],
])

/**
 * How much may be inherited in one file: every opcode again for each region
 * beneath it. Twenty thousand regions under five hundred opcodes are this much,
 * and a file of a megabyte can ask for a thousand times as much.
 */
const MAX_INHERITED = 10_000_000

interface Region extends When {
  /** What it says in words and in numbers, by the names of the opcodes. */
  words: Map<string, string>
  numbers: Map<string, number>
  /** How loud it is struck at each velocity that it names. */
  curve?: Map<number, number>
}

/** What the opcodes of a section set on every region beneath it, by slot. */
type Section = Map<string, (region: Region) => void>

const ALWAYS: Range = [0, 1]

/** A region that plays at rest, and what is settled once all of them are known. */
interface Take extends Placed, Struck, Pick<StruckZone, 'gainAt'> {
  chance: Range
  /** Its place in a sequence, and how many places that has. */
  position: number
  length: number
  attack?: number
  release?: number
  /** What there is to say of it when it comes to play. */
  said: string[]
}

/** A region that nobody hears, by what the file has to have it so. */
interface Unheard extends Placed, Struck {
  readonly by: string
}

/** An opcode the reader has a use for, or undefined. */
function opcodeOf(name: string, rest: Rest): Opcode<Region> | undefined {
  if (WORDS.has(name)) {
    const set = ({ words }: Region, value: string) =>
      words.set(name, name === 'sample' ? value : value.toLowerCase())
    return { slot: name, is: 'word', set }
  }
  if (NUMBERS.has(name)) {
    return { slot: name, is: 'number', set: ({ numbers }, value) => numbers.set(name, value) }
  }
  const keys = KEYS.get(name)
  if (!keys) return conditionOf(name, rest)
  const set = ({ numbers }: Region, at: number) => keys.forEach((key) => numbers.set(key, at))
  return { slot: name, is: 'key', set }
}

/** A region with all that is said of it. What is said again nearer to it is passed over further up, or one condition could keep it out that another had lifted. */
function regionOf(sections: readonly Section[], shift: number): Region {
  const region: Region = { shift, words: new Map(), numbers: new Map() }
  sections.forEach((section, i) => {
    const nearer = sections.slice(i + 1)
    for (const [slot, set] of section) {
      if (!nearer.some((other) => other.has(slot))) set(region)
    }
  })
  return region
}

/**
 * How loud a region is struck: by the square of the velocity, or by the curve
 * that it draws, and by all of that or a part of it. Under 0 it is the other
 * way round.
 */
function struckBy({ numbers, curve }: Region): (velocity: number) => number {
  const track = (numbers.get('amp_veltrack') ?? 100) / 100
  return (velocity) => {
    const full = curve ? drawnThrough(curve)[velocity] : (velocity / 127) ** 2
    const less = Math.abs(track) * (1 - full)
    return track < 0 ? less : 1 - less
  }
}

/** Where a region repeats: between its own points, and where it gives none between those of its sound. */
function loopOf(
  { words, numbers }: Region,
  sample: string,
  ofSound: SfzReadOptions['loop'],
  said: string[],
): ZoneLoop | undefined {
  const mode = words.get('loop_mode')
  const asked = mode === 'loop_continuous' || mode === 'loop_sustain'
  if (!asked && mode !== undefined) {
    if (mode !== 'no_loop' && mode !== 'one_shot')
      said.push(`loop_mode=${repeated(mode)} is not a loop mode`)
    return undefined
  }
  const [from, to] = [numbers.get('loop_start'), numbers.get('loop_end')]
  const pointless = from === undefined && to === undefined
  const own = ofSound?.(sample)
  if (!asked && !own) {
    if (!pointless) said.push(`${sample}: loop points without a loop_mode do not loop`)
    return undefined
  }
  if (pointless && !ofSound) {
    said.push(`${sample}: loop points kept in the audio file are not read; the whole sound loops`)
  }
  // The format's `loop_end` names the last frame; the map's, one past it.
  const [start, end] = [from ?? own?.start ?? 0, to === undefined ? (own?.end ?? 0) : to + 1]
  const crossfadeSec = numbers.get('loop_crossfade') ?? 0
  return {
    ...(start > 0 && { start }),
    ...(end > 1 && { end }),
    ...(crossfadeSec > 0 && { crossfadeSec }),
    ...(mode === 'loop_sustain' && { mode: 'sustain' }),
  }
}

const always = ({ chance: [low, high] }: Take): boolean => low === 0 && high === 1

/**
 * Takes that a sequence or chance picks one of take turns, those that lie over
 * each other among themselves. Where a file asks for both a sequence and
 * chance, every pair of the two has a turn.
 */
function takeTurns(takes: readonly Take[]): void {
  let group = 0
  for (const set of overEachOther(takes.filter((take) => take.length > 1 || !always(take)))) {
    if (set.every(always)) {
      group += 1
      for (const { zone, position, length } of set) zone.roundRobin = { group, position, length }
      continue
    }
    for (const turns of inTurns(set)) {
      // One alone has nobody to wait for.
      if (turns.length === 1) continue
      group += 1
      turns.forEach((layers, i) => {
        for (const { zone } of layers) {
          zone.roundRobin = { group, position: i + 1, length: turns.length }
        }
      })
    }
  }
}

/**
 * Takes in sets of those that share a key and a velocity, directly or through
 * others. The takes of one note are often cut into layers at velocities of
 * their own, and still only one of them is to sound. Sequences of different
 * lengths go on beside each other.
 */
function overEachOther(takes: readonly Take[]): Take[][] {
  const partOf = takes.map((_, i) => i)
  const setOf = (take: number): number => {
    let set = take
    while (partOf[set] !== set) set = partOf[set] = partOf[partOf[set]]
    return set
  }
  const low = (take: number): number => takes[take].zone.loVel ?? 0
  const upwards = takes.map((_, i) => i)
  upwards.sort((a, b) => takes[a].length - takes[b].length || low(a) - low(b))
  // On each key, the take before this one, and how far up the takes of its set reach.
  const last = new Int32Array(128).fill(-1)
  const upTo = new Uint8Array(128)
  for (const take of upwards) {
    const { zone, length } = takes[take]
    const { rootKey, loKey = rootKey, hiKey = rootKey, hiVel = 127 } = zone
    for (let key = loKey; key <= hiKey; key += 1) {
      const before = last[key]
      const over = before >= 0 && takes[before].length === length && low(take) <= upTo[key]
      if (over) partOf[setOf(before)] = setOf(take)
      upTo[key] = over ? Math.max(upTo[key], hiVel) : hiVel
      last[key] = take
    }
  }
  const sets = new Map<number, Take[]>()
  takes.forEach((take, i) => {
    const set = sets.get(setOf(i))
    if (set) set.push(take)
    else sets.set(setOf(i), [take])
  })
  return [...sets.values()]
}

/** Layers that each have chance of their own and sound together, told apart up to this many. */
const MOST_AT_ONCE = 8
/** How far ranges that were meant to meet may lie over each other: a hundredth, as their makers round them. */
const SLIP = 0.011

/** The takes of one layer, with the last range at each place of a sequence, and how wide the last one is. */
interface Line {
  turns: Take[][]
  last: Map<number, Range>
  width: number
}

/** How badly a range goes on after a line: without end where it lies over the last one there. */
function misfit(line: Line, position: number, [low, high]: Range): number {
  const [from, to] = line.last.get(position) ?? [0, 0]
  const over = Math.min(to, high) - low
  if (over > SLIP || 2 * over > Math.min(to - from, high - low)) return Infinity
  // Most start right where the one before them ends. Where a take was left out there is a gap, and
  // then it tells more that those of one layer are mostly as wide as each other.
  const gap = Math.abs(to - low)
  const unlike = Math.abs(line.width - (high - low))
  return gap === 0 ? unlike : 1 + gap + 4 * unlike
}

/**
 * The turns of some takes by the order of their ranges of chance, a sequence
 * going on within each. Takes of one range are layers of one turn. Two whose
 * ranges lie over each other sound together, as a body does with a noise that
 * has more takes than it: each such line of takes has turns of its own.
 */
function inTurns(set: readonly Take[]): Take[][][] {
  const ordered = [...set].sort(
    (a, b) => a.chance[0] - b.chance[0] || a.position - b.position || a.chance[1] - b.chance[1],
  )
  const lines: Line[] = []
  for (let i = 0; i < ordered.length;) {
    const { position, chance } = ordered[i]
    const [low] = chance
    // The turns that start here, by where they end.
    const here = new Map<number, Take[]>()
    for (; ordered[i]?.chance[0] === low && ordered[i].position === position; i += 1) {
      const [, high] = ordered[i].chance
      const turn = here.get(high)
      if (turn) turn.push(ordered[i])
      else here.set(high, [ordered[i]])
    }
    // A line goes on with the one that fits it best, and not with the first that fits.
    const fits = [...here.keys()]
      .flatMap((high) =>
        lines.map((line) => ({ high, line, by: misfit(line, position, [low, high]) })),
      )
      .filter(({ by }) => by < Infinity)
      .sort((a, b) => a.by - b.by)
    const given = new Map<number, Line>()
    for (const { high, line } of fits) {
      if (!given.has(high) && ![...given.values()].includes(line)) given.set(high, line)
    }
    for (const [high, turn] of here) {
      let line = given.get(high) ?? (lines.length < MOST_AT_ONCE ? undefined : lines[0])
      if (!line) lines.push((line = { turns: [], last: new Map(), width: 0 }))
      line.turns.push(turn)
      line.last.set(position, [low, high])
      line.width = high - low
    }
  }
  return lines.map(({ turns }) => turns)
}

/** Read an SFZ file's text into a zone map. Never throws. */
export function parseSfz(text: string, options: SfzReadOptions = {}): ParsedInstrument {
  const read: Scan = { events: [], warnings: [], longer: 0 }
  scan(typeof text === 'string' ? text : '', options, new Map(), read, 0)
  const { events, warnings } = read
  const unsupported = new Tally()
  const rest = atRest(events)
  const left: Left = { regions: new Map(), articulations: new Map() }
  const takes: Take[] = []
  const unheard: Unheard[] = []
  const control = new Map<string, string>()
  const levels = LEVELS.map((): Section => new Map())
  let own: Section | undefined
  let current: Section | undefined
  let inControl = false
  let sampleless = 0
  let tooLong = 0
  /** Each path once: the regions of a group share one text for it, however long it is. */
  const paths = new Map<string, string>()
  let regions = 0
  let inherited = 0

  const flush = () => {
    if (!own) return
    const sections = [...levels, own]
    own = undefined
    regions += 1
    inherited += sections.reduce((sum, { size }) => sum + size, 0)
    const shift = keyShift(control)
    const region = regionOf(sections, shift)
    const number = (name: string, otherwise: number) => region.numbers.get(name) ?? otherwise
    const sample = region.words.get('sample') ?? ''
    if (sample === '') {
      sampleless += 1
      return
    }
    const said: string[] = []
    const ending = endingOf(region.words, region.numbers, said)
    const end = number('end', 0)
    const onKeys = () => within(region, 'keys', number('lokey', 0), number('hikey', 127))
    const atVelocities = () =>
      within(region, 'velocities', number('lovel', 0), number('hivel', 127))
    const offKeys = Math.min(number('lokey', shift), number('hikey', shift)) < shift
    const isMade = sample.startsWith('*')
    if (ending.group !== undefined && !offKeys && (isMade || end === -1)) {
      const [[loKey, hiKey], [loVel, hiVel]] = [onKeys(), atVelocities()]
      if (playsAtRest(region, { regions: new Map(), articulations: new Map() })) {
        unheard.push({
          ...{ by: isMade ? `sample=${repeated(sample)}` : 'end=-1', ending },
          ...{ switches: region.switches, fades: region.fades },
          zone: { sample, rootKey: loKey, loKey, hiKey, loVel, hiVel },
        })
        return
      }
    }
    if (isMade) {
      unsupported.add(`sample=${repeated(sample)}`)
      return
    }
    const { gain, pan } = atItsLevel(region, rest, {
      volume: number('volume', 0),
      amplitude: number('amplitude', 100),
      pan: number('pan', 0),
    })
    // A region switched off: a key of -1 before the keys were moved, or an end of -1. Where no
    // condition keeps it out there is nothing to say of it.
    if ((offKeys || end === -1) && region.reason === undefined) return
    const [loKey, hiKey] = onKeys()
    const [loVel, hiVel] = atVelocities()
    const places = Math.max(1, number('seq_length', 1))
    const [position, length] = placeOf(region, number('seq_position', 1), places)
    if (!playsAtRest(region, left)) return

    const folder = control.get('default_path') ?? ''
    if (folder.length + sample.length > MAX_PATH) {
      tooLong += 1
      return
    }
    const path = `${folder}${sample}`.replace(/\\/g, '/')
    if (!paths.has(path)) paths.set(path, path)
    const zone: Zone = {
      sample: paths.get(path) ?? path,
      rootKey: number('pitch_keycenter', 60),
      loKey,
      hiKey,
    }
    if (loVel !== 0 || hiVel !== 127) {
      zone.loVel = loVel
      zone.hiVel = hiVel
    }
    const cents = number('tune', 0) + 100 * number('transpose', 0)
    if (cents !== 0) zone.tuneCents = cents
    if (gain !== 0) zone.gainDb = gain
    if (pan !== 0) zone.pan = pan / 100
    const track = number('pitch_keytrack', 100)
    if (track !== 100) {
      if (track < 0 || track > 100) said.push(`pitch_keytrack=${track} was brought into 0..100`)
      zone.pitchTrack = Math.min(1, Math.max(0, track / 100))
    }
    const offset = number('offset', 0)
    if (offset > 0) zone.start = offset
    // The format's `end` names the last frame; the map's, one past it.
    if (end > 0) zone.end = end + 1
    const loop = loopOf(region, zone.sample, options.loop, said)
    if (loop) zone.loop = loop
    if (region.words.get('loop_mode') === 'one_shot') unsupported.add('loop_mode=one_shot')
    takes.push({
      zone,
      switches: region.switches,
      fades: region.fades,
      chance: region.chance ?? ALWAYS,
      position,
      length,
      attack: region.numbers.get('ampeg_attack'),
      release: region.numbers.get('ampeg_release'),
      gainAt: struckBy(region),
      ending,
      said,
    })
  }

  /** What an opcode sets with its value, or undefined when that makes no sense. */
  const settingOf = (opcode: Opcode<Region>, name: string, value: string) => {
    if (opcode.is === 'word') return (region: Region) => opcode.set(region, value)
    const number = opcode.is === 'key' ? parseKey(value) : value === '' ? NaN : Number(value)
    if (number === undefined || !Number.isFinite(number)) {
      warnings.push(`${name}=${value} is not a ${opcode.is}`)
      return undefined
    }
    const moved = opcode.is === 'key'
    return (region: Region) => opcode.set(region, moved ? number + region.shift : number)
  }

  /** An opcode that a map has no place for, which is counted. How much louder a harder stroke is is told beside the map. */
  const unread = (name: string): Opcode<Region> => {
    const count = () => unsupported.add(name)
    const [, at] = CURVE.exec(name) ?? []
    if (at === undefined && name !== 'amp_veltrack') return { slot: name, is: 'word', set: count }
    const set = (region: Region, text: string) => {
      count()
      const number = parseFloat(text)
      if (!Number.isFinite(number)) return
      if (at === undefined) region.numbers.set(name, number)
      else (region.curve ??= new Map<number, number>()).set(Number(at), number)
    }
    return { slot: name, is: 'word', set }
  }

  for (const event of events) {
    if ('header' in event) {
      flush()
      if (inherited > MAX_INHERITED) {
        warnings.push(
          `Only the first ${regions} regions were read: with all that each of them inherits, the file asks for too much.`,
        )
        break
      }
      const { header } = event
      const level = LEVELS.indexOf(header)
      inControl = header === 'control'
      if (header === 'region') {
        current = own = new Map()
      } else if (level >= 0) {
        for (let i = level; i < levels.length; i += 1) levels[i] = new Map()
        current = levels[level]
      } else {
        current = undefined
        if (IGNORED_HEADERS.has(header)) unsupported.add(`<${header}>`)
        else if (!inControl && header !== 'curve') {
          warnings.push(`<${header}> is not a section this reader knows`)
        }
      }
      continue
    }
    const { value } = event
    // The root that the file of a sound names. There are no sounds here to ask, so it says nothing.
    const ofSound = event.name === 'pitch_keycenter' && value.toLowerCase() === 'sample'
    const name = ofSound ? 'pitch_keycenter=sample' : event.name
    if (inControl) control.set(name, value)
    else if (current) {
      const opcode = opcodeOf(name, rest) ?? unread(name)
      const setting = settingOf(opcode, name, value)
      if (!setting) continue
      // Written again in the same section, an opcode moves to its new place in the order.
      current.delete(opcode.slot)
      current.set(opcode.slot, setting)
    } else if (name === 'curve_index' && !rest.used.curves.has(Number(value))) {
      unsupported.add('<curve>')
    }
  }
  flush()

  const kept = struck(takes, rest, left)
  takeTurns(kept)
  for (const { by } of endEachOther(kept, struck(unheard, rest, { ...left, regions: new Map() }))) {
    unsupported.add(by)
  }
  const zones = kept.map(({ zone }) => zone)
  for (const name of control.keys()) {
    const set = /^set_(?:hd|real)?cc(\d+)$/.exec(name)
    if (set ? rest.used.controllers.has(Number(set[1])) : READ_IN_CONTROL.has(name)) continue
    unsupported.add(`<control> ${name}`)
  }
  for (const { said } of kept) warnings.push(...said)
  const why = whatIsLeftOut(left, rest, zones.length)
  warnings.push(...why)
  if (tooLong > 0) {
    warnings.push(
      `${tooLong} region(s) were left out: the path of their sample is longer than ${MAX_PATH} signs, and no system takes one.`,
    )
  }
  if (sampleless > 0) warnings.push(`${sampleless} region(s) without a sample were left out`)
  if (zones.length === 0 && why.length === 0) warnings.push('no playable region was found')

  const hints: ParsedInstrument['hints'] = {}
  for (const name of ['attack', 'release'] as const) {
    const set = kept.flatMap((take) => take[name] ?? [])
    const { value, uniform } = mostCommon(set)
    if (value !== undefined) hints[`${name}Sec`] = value
    if (!uniform || (set.length > 0 && set.length < zones.length)) {
      warnings.push(`ampeg_${name} differs between regions; the instrument has one ${name}`)
    }
  }

  const map: ZoneMap = { zones }
  if (options.name) map.name = options.name
  const rangeDb = rangeDbOf(kept.map(({ zone, gainAt }) => ({ ...zone, gainAt })))
  return { map, hints, rangeDb, unsupported: unsupported.list(), warnings }
}

/** The directory every sample shares, with its trailing slash, or ''. */
function sharedDirectory(samples: readonly string[]): string {
  if (samples.length === 0) return ''
  const directory = (path: string) => path.slice(0, path.lastIndexOf('/') + 1)
  const first = directory(samples[0])
  return samples.every((sample) => directory(sample) === first) ? first : ''
}

/** Write a zone map as SFZ text: one `<region>` a zone. */
export function writeSfz(map: ZoneMap, options: SfzWriteOptions = {}): WrittenInstrument {
  const { map: resolved, problems } = normalizeZoneMap(map)
  const warnings = [...problems]
  const lines: string[] = []
  if (resolved.name) lines.push(`// ${resolved.name.replace(/[\r\n]+/g, ' ')}`)
  const base = sharedDirectory(resolved.zones.map((zone) => zone.sample))
  if (base !== '') lines.push(`<control> default_path=${base}`)

  for (const zone of resolved.zones) {
    const opcodes: string[] = []
    const put = (name: string, value: number | string) =>
      opcodes.push(`${name}=${typeof value === 'number' ? formatNumber(value) : value}`)
    const sample = zone.sample.slice(base.length)
    if (/\s[A-Za-z_][A-Za-z0-9_]*=|[<\r\n]|^\*/.test(sample) || /\s\/\//.test(sample)) {
      warnings.push(`"${zone.sample}" will not read back as one file name`)
    }
    put('sample', sample)
    put('lokey', zone.loKey)
    put('hikey', zone.hiKey)
    put('pitch_keycenter', zone.rootKey)
    if (zone.loVel !== 0 || zone.hiVel !== 127) {
      put('lovel', zone.loVel)
      put('hivel', zone.hiVel)
    }
    if (zone.tuneCents !== 0) {
      // `tune` is cents within a semitone; whole semitones go to `transpose`.
      const semitones = Math.trunc(zone.tuneCents / 100)
      if (semitones !== 0) put('transpose', semitones)
      if (zone.tuneCents - 100 * semitones !== 0) put('tune', zone.tuneCents - 100 * semitones)
    }
    if (zone.gainDb !== 0) put('volume', zone.gainDb)
    if (zone.pan !== 0) put('pan', zone.pan * 100)
    if (zone.pitchTrack !== 1) put('pitch_keytrack', zone.pitchTrack * 100)
    if (zone.start !== 0) put('offset', zone.start)
    if (zone.end !== 0) put('end', zone.end - 1)
    if (zone.loop) {
      put('loop_mode', zone.loop.mode === 'sustain' ? 'loop_sustain' : 'loop_continuous')
      put('loop_start', zone.loop.start)
      if (zone.loop.end !== 0) put('loop_end', zone.loop.end - 1)
      else if (zone.end !== 0) put('loop_end', zone.end - 1)
      else
        warnings.push(`${zone.sample}: a loop to the end of the sound is written without loop_end`)
      if (zone.loop.crossfadeSec > 0) {
        put('loop_crossfade', zone.loop.crossfadeSec)
      } else if (zone.loop.crossfade > 0) {
        const rate = options.sampleRate?.(zone.sample)
        if (rate !== undefined && rate > 0) put('loop_crossfade', zone.loop.crossfade / rate)
        else {
          warnings.push(
            `${zone.sample}: its crossfade is in frames and its sample rate is not known; left out`,
          )
        }
      }
    }
    if (zone.roundRobin) {
      put('seq_length', zone.roundRobin.length)
      put('seq_position', zone.roundRobin.position)
    }
    const { group, by = [], fadeSec } = zone.choke ?? {}
    if (group !== undefined) put('group', group)
    if (by.length > 0) put('off_by', by[0])
    if (by.length > 1) {
      warnings.push(
        `${zone.sample}: strokes of ${by.length} groups end it and a region can name one, so the others are left out`,
      )
    }
    if (fadeSec !== undefined) {
      put('off_mode', 'time')
      put('off_time', fadeSec)
    }
    lines.push(`<region> ${opcodes.join(' ')}`)
  }
  return { text: `${lines.join('\n')}\n`, warnings }
}
