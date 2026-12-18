// Reads the instruments of the sampler that is in Logic and in GarageBand
// (`.exs`). Such a file is a run of parts one after another: the zones, each of
// which plays a stretch of a sound on some keys, the groups that those are in,
// and the sounds.
//
// Nobody describes these files. What is read here was found in real ones, by
// what holds in every one of them, and what that did not settle is left out and
// said. docs/instrument-formats.md has the list of both.

import { Tally } from '../../dsp/zones/report'
import { type ZoneLoop } from '../../dsp/zones/zone-map'
import { readText } from '../decode/facts'
import { inWords } from '../decode/pcm'
import { type NamedSound } from '../instrument-host'
import { plain } from '../words'
import { chokesOf } from './exs-choke'
import { type NamedZone, type ParsedFile } from './parsed'
import { ALL, type Range, shared } from './ranges'
import { namesListed } from './sentences'

/** Reads the bytes of an `.exs` file into zones. `name` is what the file itself is called. Never throws. */
export function parseExs(bytes: Uint8Array, name = ''): ParsedFile {
  const parts = partsOf(bytes)
  if (typeof parts === 'string') return nothing(parts)
  const of = (kind: number): Part[] => parts.filter((part) => part.kind === kind)
  const [groups, samples] = [of(2).map(groupAt), of(3).map(sampleAt)]
  const zones = toTheirLoops(of(1).map(zoneAt), samples)
  if (zones.length === 0) return { ...nothing(), without: 'an empty instrument of a sampler' }
  if (!parts[0].little && !makeSense(zones, groups, samples)) return nothing(NO_SENSE)

  const named = zones.filter(({ sample }) => sample < samples.length)
  const play = chosen(named, groups)
  if (!play) return nothing(TOO_MANY)
  const { struck, letGo, notChosen } = play
  if (struck.length === 0) {
    const only = `Nothing in it plays when a key is struck, only when one is let go: ${namesListed(letGo, 8)}.`
    return letGo.length > 0 ? nothing(only) : nothing()
  }
  const unsupported = new Tally()
  const says = (what: string, when: (zone: ExsZone) => boolean): void => {
    for (const { zone } of struck) if (when(zone)) unsupported.add(what)
  }
  const isOnce = ({ options }: ExsZone): boolean => (options & ONCE) !== 0
  const isOneAtATime = ({ group }: ExsZone): boolean => groups.at(group)?.voices === 1
  // A note that goes round, or that the next one on its string ends, would go on here for seconds.
  const ring = struck.every(({ zone }) => isOnce(zone) && !zone.loops && !isOneAtATime(zone))
  if (!ring) says('sounds that ring to their end', isOnce)
  says('sounds played backwards', ({ options }) => (options & BACKWARDS) !== 0)
  says('sounds that cut each other off', isOneAtATime)
  says('a place to the left or the right', ({ pan }) => pan !== 0)
  says('loops that lie outside of what is played', (zone) => zone.loops && !loopOf(zone))

  const warnings: string[] = []
  const unnamed = zones.length - named.length
  if (unnamed > 0) {
    const [name, were] = unnamed === 1 ? ['names', 'was'] : ['name', 'were']
    warnings.push(`${unnamed} of its zones ${name} no sound that it has, and ${were} left out.`)
  }
  if (notChosen.length > 0) {
    warnings.push(
      `One way of playing is read for each key. Left out: ${namesListed(notChosen, 8)}.`,
    )
  }
  if (letGo.length > 0) {
    warnings.push(`Left out, since they play only when a key is let go: ${namesListed(letGo, 8)}.`)
  }
  const chokes = chokesOf(
    struck.map(({ zone: { group }, runs }) => ({
      ...{ group, cuts: groups.at(group)?.cuts ?? 0 },
      keys: runs.map(({ keys }) => keys),
    })),
  )
  return {
    map: {
      zones: struck.flatMap(({ zone, runs, apart }) => {
        const choke = chokes.get(zone.group)
        return runs.map((run) => ({
          ...asZone(zone, groups.at(zone.group), run),
          ...(choke && { choke }),
          ...(apart !== undefined && { apart }),
        }))
      }),
    },
    sounds: new Map(samples.map((sample, i) => [String(i), soundOf(sample, name)])),
    hints: ring ? { releaseSec: RINGS } : {},
    unsupported: unsupported.list(),
    warnings,
  }
}

const nothing = (...warnings: string[]): ParsedFile => ({
  ...{ map: { zones: [] }, hints: {}, unsupported: [], warnings },
})

// --- The parts of a file -------------------------------------------------------------------

const NOT_ONE = "This is not a file of Logic's or GarageBand's sampler, whatever its name says."
const CUT_OFF = 'It ends in the middle of one of its parts. It was cut off: copy it again.'
const BROKEN =
  'One of its parts does not begin where the one before it ends. It was damaged: copy it again.'
const NO_SENSE =
  'Its numbers are written the other way round, as older computers wrote them, and read that way it makes no sense. Open it in Logic and save it again.'
/** Ten times as many as the largest drum kit has that was seen. One zone can become another on every key. */
const MOST_ZONES = 20_000
const TOO_MANY = `It comes to more than ${inWords(MOST_ZONES)} zones, and no instrument that is read here has so many.`

/** What stands before each part: its kind, its size, its id, a mark and its name. */
const HEAD = 84

/** A part, whose fields are told by how far they lie from where it begins. */
interface Part {
  readonly kind: number
  readonly view: DataView
  /** Whether the low byte of a number comes first. */
  readonly little: boolean
}

/** The parts of a file one after another, or what is wrong with it. They end exactly where the file does. */
function partsOf(bytes: Uint8Array): Part[] | string {
  const mark = String.fromCharCode(...bytes.subarray(16, 20))
  const little = mark === 'TBOS' || mark === 'JBOS'
  if (!little && mark !== 'SOBT' && mark !== 'SOBJ') return NOT_ONE
  const all = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const parts: Part[] = []
  for (let at = 0; at < bytes.length;) {
    if (at + HEAD > bytes.length) return CUT_OFF
    const first = all.getUint32(at, little)
    if ((first & 0xffffff) !== 0x101) return at === 0 ? NOT_ONE : BROKEN
    const said = all.getUint32(at + 4, little)
    // Some files have the highest bit of both numbers set. It is no part of the size.
    const size = HEAD + (first >>> 31 === 1 ? said & 0x7fff : said)
    if (at + size > bytes.length) return CUT_OFF
    const view = new DataView(bytes.buffer, bytes.byteOffset + at, size)
    parts.push({ kind: (first >>> 24) & 0x0f, view, little })
    at += size
  }
  return parts
}

const byteAt = ({ view }: Part, at: number): number => view.getUint8(at)
const signedAt = ({ view }: Part, at: number): number => view.getInt8(at)
const numberAt = ({ view, little }: Part, at: number): number => view.getUint32(at, little)
const textAt = ({ view }: Part, at: number, length: number): Uint8Array =>
  new Uint8Array(view.buffer, view.byteOffset, view.byteLength).subarray(at, at + length)
const nameOf = (part: Part): string => readText(textAt(part, 20, 64))

/** The parts of a kind were longer than this in every file. What is shorter has other fields. */
const SHORTEST = { zone: HEAD + 108, group: HEAD + 120, sample: HEAD + 592 } as const

/** The options of a zone, as they stand in one byte. */
const [ONCE, KEEPS_PITCH, BACKWARDS] = [1, 2, 4]

interface ExsZone {
  readonly name: string
  readonly options: number
  readonly root: number
  readonly cents: number
  readonly pan: number
  readonly volume: number
  readonly keys: Range
  readonly velocities: Range
  readonly from: number
  readonly to: number
  readonly loop: Range
  readonly crossfade: number
  /** Whether it goes round, which it does not where nothing lies in the loop. */
  readonly loops: boolean
  /** What it is counted as among the groups, and none of them for one that is in none. */
  readonly group: number
  readonly sample: number
}

/**
 * The end of a zone can lie seconds before its loop, with nothing else in
 * between: the pianos of one maker say 4 s of recordings of 18, each with its
 * loop at the very end of it. All of that is one struck note as it dies away,
 * so it plays on to where the loop ends.
 */
function toTheirLoops(zones: readonly ExsZone[], samples: readonly ExsSample[]): ExsZone[] {
  const next = nextOf(zones)
  return zones.map((zone) => {
    const { loops, loop, to, sample } = zone
    if (!loops || loop[0] < to || loop[1] > (next.get(zone) ?? 0)) return zone
    return loop[1] > (samples.at(sample)?.frames ?? 0) ? zone : { ...zone, to: loop[1] }
  })
}

/** Where the next stretch of the same sound begins, for every zone. */
function nextOf(zones: readonly ExsZone[]): Map<ExsZone, number> {
  const next = new Map<ExsZone, number>()
  let [sample, from, after] = [-1, 0, Infinity]
  for (const zone of [...zones].sort((a, b) => b.sample - a.sample || b.from - a.from)) {
    if (zone.sample !== sample) after = Infinity
    else if (zone.from < from) after = from
    sample = zone.sample
    from = zone.from
    next.set(zone, after)
  }
  return next
}

const rangeAt = (part: Part, at: number): Range => [byteAt(part, at), byteAt(part, at + 1)]

function zoneAt(part: Part): ExsZone {
  // One that is too short to name its sound names none.
  if (part.view.byteLength < SHORTEST.zone) return { ...NO_ZONE, name: nameOf(part) }
  const loop: Range = [numberAt(part, 104), numberAt(part, 108)]
  return {
    ...{ name: nameOf(part), options: byteAt(part, 84), root: byteAt(part, 85) },
    cents: 100 * signedAt(part, 164) + signedAt(part, 86),
    ...{ pan: signedAt(part, 87), volume: signedAt(part, 88) },
    ...{ keys: rangeAt(part, 90), velocities: rangeAt(part, 93) },
    ...{ from: numberAt(part, 96), to: numberAt(part, 100) },
    ...{ loop, crossfade: numberAt(part, 112) },
    loops: (byteAt(part, 117) & 1) === 1 && loop[0] < loop[1],
    ...{ group: numberAt(part, 172), sample: numberAt(part, 176) },
  }
}

const NO_ZONE: ExsZone = {
  ...{ name: '', options: 0, root: 60, cents: 0, pan: 0, volume: 0, keys: ALL, velocities: ALL },
  ...{ from: 0, to: 0, loop: [0, 0], crossfade: 0, loops: false },
  ...{ group: Infinity, sample: Infinity },
}

interface ExsGroup {
  readonly name: string
  readonly volume: number
  /** How many of its notes sound at once, as it seems: the strings of guitars have 1. */
  readonly voices: number
  /** Groups with one number stop each other. 0 is none. */
  readonly cuts: number
  readonly keys: Range
  readonly velocities: Range
  readonly onRelease: boolean
  /** Whether a controller chooses it, and where that has to stand. */
  readonly isChosen: boolean
  readonly stands: Range
  /** Which string of a guitar it is, or for which of several tempos its sounds were recorded. */
  readonly variant: number
  /** Which way of playing it is, from 1. 0 is none. */
  readonly way: number
}

function groupAt(part: Part): ExsGroup {
  const name = nameOf(part)
  if (part.view.byteLength < SHORTEST.group) return { ...NO_GROUP, name }
  return {
    ...{ name, volume: signedAt(part, 84), voices: byteAt(part, 86), cuts: byteAt(part, 88) },
    ...{ velocities: rangeAt(part, 89), onRelease: byteAt(part, 157) === 1 },
    ...{ isChosen: byteAt(part, 169) !== 0, stands: rangeAt(part, 170) },
    keys: rangeAt(part, 172),
    ...{ variant: byteAt(part, 174), way: byteAt(part, 175) },
  }
}

const NO_GROUP: ExsGroup = {
  ...{ name: '', volume: 0, voices: 0, cuts: 0, keys: ALL, velocities: ALL },
  ...{ onRelease: false, isChosen: false, stands: ALL, variant: 0, way: 0 },
}

interface ExsSample {
  readonly frames: number
  readonly rate: number
  readonly bits: number
  readonly folder: string
  readonly file: string
}

function sampleAt(part: Part): ExsSample {
  if (part.view.byteLength < SHORTEST.sample) {
    return { frames: 0, rate: 0, bits: 0, folder: '', file: nameOf(part) }
  }
  return {
    ...{ frames: numberAt(part, 88), rate: numberAt(part, 92), bits: numberAt(part, 96) },
    ...{ folder: pathIn(textAt(part, 164, 256)), file: pathIn(textAt(part, 420, 256)) },
  }
}

/** A path as it was written, every space of it: it is looked for, and not shown. */
function pathIn(bytes: Uint8Array): string {
  const end = bytes.indexOf(0)
  const used = end < 0 ? bytes : bytes.subarray(0, end)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(used)
  } catch {
    return new TextDecoder('latin1').decode(used)
  }
}

/**
 * Whether each number is one that such a field can have. No file with the high
 * byte first was there to learn from, so one is read only when nothing in it
 * speaks against that.
 */
const makeSense = (
  zones: readonly ExsZone[],
  groups: readonly ExsGroup[],
  samples: readonly ExsSample[],
): boolean => {
  const isRange = ([first, last]: Range): boolean => first <= last && last <= 127
  return (
    samples.every(
      ({ frames, rate, bits }) =>
        frames > 0 && rate >= 8000 && rate <= 384_000 && [8, 16, 24, 32].includes(bits),
    ) &&
    groups.every(({ keys, velocities }) => isRange(keys) && isRange(velocities)) &&
    zones.every(
      ({ keys, velocities, from, to, group, sample }) =>
        isRange(keys) &&
        isRange(velocities) &&
        from < to &&
        to <= (samples.at(sample)?.frames ?? 0) &&
        (group < groups.length || group === NONE),
    )
  )
}

/** The number of no group, which is one less than nothing. */
const NONE = 2 ** 32 - 1

// --- Which of them play ---------------------------------------------------------------------

/** Keys that a zone plays, and the velocities it plays there. */
interface Run {
  readonly keys: [first: number, last: number]
  readonly velocities: Range
}

interface Struck {
  readonly zone: ExsZone
  readonly runs: Run[]
  /** What its group is called, where that lies apart. */
  readonly apart?: string
}

/**
 * The zones that play when a key is struck, with nothing else moved, and the
 * names of the groups that do not. Of the groups that a controller chooses from,
 * those play that it chooses at rest, of several ways of playing the first, and
 * of several strings that have a note the first as well. All of it is settled for
 * each key by itself, where another group can be the only one that has a sound
 * for it. Undefined where they come to too many.
 */
function chosen(
  zones: readonly ExsZone[],
  groups: readonly ExsGroup[],
): { struck: Struck[]; letGo: string[]; notChosen: string[] } | undefined {
  const groupOf = ({ group }: ExsZone): ExsGroup => groups.at(group) ?? NO_GROUP
  const left = { letGo: new Set<ExsGroup>(), notChosen: new Set<ExsGroup>() }
  const all = zones.flatMap((zone) => {
    const group = groupOf(zone)
    const keys = shared(zone.keys, group.keys)
    const velocities = shared(zone.velocities, group.velocities, ALL)
    if (!keys || !velocities || zone.from >= zone.to) return []
    if (group.onRelease) {
      left.letGo.add(group)
      return []
    }
    return [{ zone, group, keys, velocities, runs: [] as Run[] }]
  })
  let count = 0
  const onEachKey: ReadonlySet<ExsGroup>[] = []
  for (let key = 0; key <= 127; key += 1) {
    const here = all.filter(({ keys: [first, last] }) => first <= key && key <= last)
    const rest = lowest(here.map(({ group }) => group.stands[0]))
    const atRest = here.filter(({ group }) => group.stands[0] === rest)
    const way = lowest(atRest.flatMap(({ group }) => (group.way > 0 ? [group.way] : [])))
    const ofOneWay = atRest.filter(({ group }) => group.way === 0 || group.way === way)
    const isOfIt = new Set(ofOneWay)
    for (const one of here) if (!isOfIt.has(one)) left.notChosen.add(one.group)
    const variant = lowest(ofOneWay.map(({ group }) => group.variant))
    const playing = ofOneWay.filter(({ group }) => group.variant === variant)
    onEachKey.push(new Set(playing.map(({ group }) => group)))

    // A velocity that nothing on a key is for is taken by what is nearest to it.
    const softest = lowest(playing.map(({ velocities }) => velocities[0]))
    const hardest = playing.reduce((most, { velocities }) => Math.max(most, velocities[1]), 0)
    for (const { runs, velocities } of playing) {
      const [first, last] = velocities
      const least = first === softest ? 0 : first
      const most = last === hardest ? 127 : last
      const run = runs.at(-1)
      if (run?.keys[1] === key - 1 && run.velocities[0] === least && run.velocities[1] === most) {
        run.keys[1] = key
      } else {
        runs.push({ keys: [key, key], velocities: [least, most] })
        count += 1
      }
    }
    if (count > MOST_ZONES) return undefined
  }
  const apart = lyingApart(onEachKey)
  const struck = all
    .filter(({ runs }) => runs.length > 0)
    .map((one) => (apart.has(one.group) ? { ...one, apart: one.group.name } : one))
  // A string that another one stands in for on some keys is not left out.
  const heard = new Set(struck.map(({ group }) => group))
  for (const { group } of all) if (!heard.has(group)) left.notChosen.add(group)
  const namesOf = (some: ReadonlySet<ExsGroup>): string[] =>
    groups.filter((group) => some.has(group)).map(({ name }) => name)
  return { struck, letGo: namesOf(left.letGo), notChosen: namesOf(left.notChosen) }
}

const lowest = (numbers: readonly number[]): number =>
  numbers.reduce((least, number) => Math.min(least, number), Infinity)

/** What a group is chosen by. Those of the registers of a piano are all chosen the same way. */
const chosenBy = ({ isChosen, stands, way, variant }: ExsGroup): string =>
  [isChosen, stands[0], way, variant].join(' ')

/**
 * The groups that lie apart. What plays most of the keys is what an instrument is
 * played by. Another string or another way of playing can go on where that has no
 * notes. And chords and noises can lie there, to be at hand. So a group that is
 * chosen another way, and has more keys without the first than with it, is named
 * for what is heard in it to tell.
 */
function lyingApart(onEachKey: readonly ReadonlySet<ExsGroup>[]): ReadonlySet<ExsGroup> {
  const keys = new Map<string, number>()
  for (const groups of onEachKey) {
    const ways = new Set([...groups].map(chosenBy))
    for (const way of ways) keys.set(way, (keys.get(way) ?? 0) + 1)
  }
  let [first, most] = ['', 0]
  for (const [way, count] of keys) if (count > most) [first, most] = [way, count]
  const alone = new Map<ExsGroup, number>()
  for (const groups of onEachKey) {
    const isWithIt = [...groups].some((group) => chosenBy(group) === first)
    for (const group of groups) alone.set(group, (alone.get(group) ?? 0) + (isWithIt ? -1 : 1))
  }
  return new Set([...alone].flatMap(([group, more]) => (more > 0 ? [group] : [])))
}

// --- What they come to ----------------------------------------------------------------------

/** The longest that the sampler lets a note ring, in seconds: what is to ring to its end rings as long as that. */
const RINGS = 12

/** Where a zone goes round, where it does and that lies in what it plays. */
function loopOf({ loops, loop: [start, end], crossfade, from, to }: ExsZone): ZoneLoop | undefined {
  if (!loops || start < from || end > to) return undefined
  return { start, end, ...(crossfade > 0 && { crossfade }) }
}

function asZone(zone: ExsZone, group: ExsGroup | undefined, { keys, velocities }: Run): NamedZone {
  const gainDb = zone.volume + (group?.volume ?? 0)
  const loop = loopOf(zone)
  return {
    ...(zone.name !== '' && { name: zone.name }),
    ...{ sample: String(zone.sample), rootKey: zone.root },
    ...{ loKey: keys[0], hiKey: keys[1], loVel: velocities[0], hiVel: velocities[1] },
    ...(zone.cents !== 0 && { tuneCents: zone.cents }),
    ...(gainDb !== 0 && { gainDb }),
    ...((zone.options & KEEPS_PITCH) !== 0 && { pitchTrack: 0 }),
    ...(zone.from > 0 && { start: zone.from }),
    end: zone.to,
    ...(loop && { loop }),
  }
}

function soundOf({ folder, file, frames, rate }: ExsSample, instrument: string): NamedSound {
  const whole = `${folder.replace(/\/$/, '')}/${file}`
  const beside = besideOf(whole, instrument)
  return {
    name: file,
    ...(folder !== '' && { whole }),
    ...(beside !== undefined && { beside }),
    ...(frames > 0 && { frames }),
    ...(rate > 0 && { sampleRate: rate }),
  }
}

/**
 * Where a sound lay from the folder of its instrument. Nothing in the file says
 * which folder that was. But people keep an instrument in one that is called as
 * it is, with its sounds in there.
 */
function besideOf(path: string, instrument: string): string | undefined {
  const parts = path.split('/')
  // What is before the first slash is no folder.
  const at = parts.slice(0, -1).map(plain).lastIndexOf(plain(instrument))
  return at < 1 ? undefined : parts.slice(at + 1).join('/')
}
