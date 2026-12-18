// The instrument that a file puts together out of sounds it names. The file is
// in one of several formats, each with a reader of its own that gives its zones
// and what it says of where its sounds lay. What they have in common is here:
// its sounds are asked for, each zone points at the one it plays, and what was
// not found or cannot be played is said.
//
// A file can hold all the notes of an instrument one after another. Each of
// them is then a sound of its own: it has a loudness and a pitch, and the whole
// file has none.

import { parseDspreset } from '../dsp/zones/dspreset'
import { type ParsedInstrument } from '../dsp/zones/report'
import { parseSfz } from '../dsp/zones/sfz'
import {
  normalizeZoneMap,
  type ResolvedZone,
  type Zone,
  type ZoneLoop,
} from '../dsp/zones/zone-map'
import { textOf } from './decode/facts'
import { parseExs } from './formats/exs'
import { familyOf, isCalledSkin, perhapsAlso } from './formats/family'
import { atHeardNotes } from './formats/heard-notes'
import { type NamedZone, type ParsedFile } from './formats/parsed'
import { parseRack } from './formats/rack'
import { listed, namesListed, short } from './formats/sentences'
import { stopsSaid } from './formats/stops'
import { askedIn, isOwnMark, ownMarksIn, versionIn } from './instruments/own-file'
import {
  type InstrumentFileKind,
  type InstrumentHost,
  type MadeInstrument,
  type NamedSound,
  type NamedStretch,
} from './instrument-host'
import { idOfText } from './entry'
import { readName } from './names'
import { instrumentOf } from './sets'
import {
  type InstrumentZone,
  type LibraryInstrument,
  type LibrarySound,
  type SoundStretch,
} from './types'
import { cleaned, quoted } from './words'

/**
 * Goes up when a file that was read before would come to something else now, so
 * that it is read again: to another instrument, or to a better reason why it is
 * none. So it does when a kind of sound file can be read that could not.
 */
export const INSTRUMENT_VERSION = 6

/** A sentence with eight names in it is no longer than this. */
const LONGEST_SENTENCE = 600
/** A zone counts no further than this, in frames: six minutes and twenty seconds at 44,100. */
const FURTHEST = 2 ** 24
/** The most that a zone is turned up, in dB. */
const LOUDEST = 24
/** Where a stretch ends that goes on to the end of its file. No file is so long, and one stops where it ends. */
const TO_THE_END = Number.MAX_SAFE_INTEGER
/** What is said of a file that names no sound, where its reader has said nothing. */
const NOTHING_TO_PLAY: Readonly<Record<InstrumentFileKind, string>> = {
  sfz: 'The file names no sound to play: there would be a <region> with a sample= for each.',
  dspreset: 'The file names no sound to play: there would be a <sample> with a path for each.',
  adg: 'Each of its samples would begin behind the end of its file.',
  adv: 'Each of its samples would begin behind the end of its file.',
  exs: 'None of its zones plays any part of a sound on any key.',
}

/**
 * The instrument that a file makes of the sounds it names, or why it makes none,
 * in a sentence. What it is to be handed, a text or bytes, is in
 * `INSTRUMENT_FILES`. `folder` is the path of the folder it lies in, which can
 * say what it is where its name does not. `notes` says what was left out.
 */
export async function readInstrumentFile(
  content: string | Uint8Array,
  kind: InstrumentFileKind,
  host: InstrumentHost,
  name: string,
  folder = '',
): Promise<MadeInstrument> {
  const inFull = cleaned(name, 120) || 'Instrument'
  // One that was made here says of itself what is not to be worked out anew.
  const marks = kind === 'sfz' && typeof content === 'string' ? ownMarksIn(content) : undefined
  const { name: called, version } = marks ? versionIn(inFull) : { name: inFull }
  // A sound is asked for once, however often it is wanted.
  const answers = new Map<string, Promise<LibrarySound | undefined>>()
  const ask: Ask = (id, named, stretch) => {
    const answer = answers.get(id) ?? host.sound(named, stretch)
    answers.set(id, answer)
    return answer
  }
  const read = await parsed(content, kind, host, ask, called)
  if (read.without !== undefined) return { without: read.without }
  const { zones: split, wanted, unkept } = soundsOf(read, marks !== undefined && !marks.drums)
  const { zones } = normalizeZoneMap({ zones: withinReach(split) }).map
  if (zones.length === 0) {
    const why = read.warnings.find(isSentence) ?? NOTHING_TO_PLAY[kind]
    return { refused: cleaned(why, LONGEST_SENTENCE) }
  }
  const all = [...wanted.values()]
  const given = await Promise.all(all.map(({ id, named, stretch }) => ask(id, named, stretch)))
  const found = new Map<string, LibrarySound>()
  given.forEach((sound, i) => {
    if (sound) found.set(all[i].id, sound)
  })
  const missing = all.filter(({ id }) => !found.has(id))
  const notes = missing.length > 0 ? [notFound(missing, all)] : []
  if (found.size === 0) return { refused: notes.join('') }
  const sounds = [...found.values()]
  const { attackSec, releaseSec } = read.hints
  const apart = new Map<InstrumentZone, string>()
  const laid = zones.flatMap((zone, i) => {
    const sound = found.get(zone.sample)
    if (!sound) return []
    const made = zoneOf(zone, sound)
    // Where a group lies apart, each zone of the file has a sound and a root, and is still here.
    const group = split[i].apart
    if (group !== undefined) apart.set(made, group)
    return [made]
  })
  const family = familyOf({ name: called, made: kind, zones: laid, folder, sounds })
  const own = {
    name: called,
    made: kind,
    ...((attackSec ?? releaseSec) !== undefined && {
      envelope: {
        ...(attackSec !== undefined && { attackSec }),
        ...(releaseSec !== undefined && { releaseSec }),
      },
    }),
    rangeDb: read.rangeDb,
    notes: [...notes, ...leftOut(read, zones, unkept, marks !== undefined)],
    sounds,
    family,
    tags: [
      ...readName(called.replaceAll('/', ' ')).tags,
      ...perhapsAlso({ name: called, zones: laid, folder }, family),
    ],
  }
  const asItsFileSays = instrumentOf({ ...own, zones: laid })
  const byId = new Map(sounds.map((sound) => [sound.id, sound]))
  const get = (of: string): LibrarySound | undefined => byId.get(of)
  if (marks && typeof content === 'string') {
    const lacks = missing.map(({ called }) => called)
    const asked = askedIn(content)
    const its: LibraryInstrument = {
      ...asItsFileSays,
      // By what stands in the file, and not by what was found: a recording that is away is told, and
      // a piece finds the instrument all the same. Two versions are two, also with the same in them.
      id: idOfText(JSON.stringify({ called: inFull, zones, drums: marks.drums })),
      ...(marks.drums && { family: { value: 'kit', from: 'file', sure: 1 } }),
      own: {
        ...{ ...marks, version },
        ...(lacks.length > 0 && { lacks: [...new Set(lacks)] }),
        ...(asked.length > 0 && { asked }),
      },
    }
    return { ...its, notes: [...its.notes, ...stopsSaid({ get }, its)] }
  }
  // A piece that plays a kit, and what a person said of it, find it by its id. So a file keeps the
  // one it had before anybody read in it who ends whom. One that names its sounds by their ids could
  // not be read then, and each version of that is an instrument of its own.
  const isOlder = all.every(({ named }) => named.id === undefined)
  const { id } = isOlder ? instrumentOf({ ...own, zones: laid.map(endedByNone) }) : asItsFileSays
  const isSkin = isCalledSkin({ name: called, sounds })
  const made = atHeardNotes({ ...asItsFileSays, id }, get, isSkin, apart)
  return { ...made, notes: [...made.notes, ...stopsSaid({ get }, made)] }
}

// --- Reading ------------------------------------------------------------------------------

/** Asks for a sound that an instrument plays. What is asked for under one id is the same sound. */
type Ask = (
  id: string,
  named: NamedSound,
  stretch?: NamedStretch,
) => Promise<LibrarySound | undefined>

async function parsed(
  content: string | Uint8Array,
  kind: InstrumentFileKind,
  host: InstrumentHost,
  ask: Ask,
  name: string,
): Promise<ParsedFile> {
  const text = (): string => (typeof content === 'string' ? content : textOf(content))
  switch (kind) {
    case 'sfz':
      return readSfz(text(), host, ask)
    case 'dspreset':
      return parseDspreset(text())
    case 'exs':
      return parseExs(
        typeof content === 'string' ? new TextEncoder().encode(content) : content,
        name,
      )
    case 'adg':
    case 'adv':
      return parseRack(text())
  }
}

/**
 * The id of a sound of the library in place of a path, where a file's own
 * `default_path` can stand before it, and what is to be done to it behind that:
 * `lib:ke7lqkjdxrx3 turned 300 faded 480`.
 */
const BY_ID = /(lib:[a-z2-7]{12})(?: turned (\d+))?(?: faded (\d+))?$/

/** A sound that a file names by its path alone, with the file's own `default_path` before it, or by its id. */
function beside(path: string): NamedSound {
  const id = BY_ID.exec(path)?.[1]
  return id ? { name: id, id } : { name: path.split(/[\\/]/).at(-1) ?? path, beside: path }
}

/** What is done to the samples of a sound that is named by its id. */
function treatmentIn(path: string): Pick<SoundStretch, 'fade' | 'turned'> {
  const [, , turned, fade] = BY_ID.exec(path) ?? []
  return { ...(turned && { turned: Number(turned) }), ...(fade && { fade: Number(fade) }) }
}

/**
 * The sounds that an sfz file names by their ids and calls something: an id says
 * nothing to a person, so the name stands in a comment at the end of its line.
 */
function calledBeside(zones: readonly Zone[], texts: readonly string[]): Map<string, NamedSound> {
  const byId = zones.flatMap(({ sample }) => {
    const { id } = beside(sample)
    return id ? [{ sample, id }] : []
  })
  const names = new Map<string, string>()
  for (const line of byId.length > 0 ? texts.flatMap((text) => text.split(/[\r\n]+/)) : []) {
    const id = /lib:[a-z2-7]{12}(?=\s)/.exec(line)
    const name = id && /\s\/\/\s*(\S.*)/.exec(line.slice(id.index))?.[1]
    if (id && name && !names.has(id[0])) names.set(id[0], cleaned(name, 120))
  }
  return new Map(
    byId.flatMap(({ sample, id }) => {
      const name = names.get(id)
      return name ? [[sample, { name, id }] as const] : []
    }),
  )
}

/**
 * How much text one reading may include, each file counting for a thousand
 * signs more than it has. A file that includes itself twice doubles with every
 * level, so without an end to it one short file could take all the memory there
 * is. Ten thousand sounds at a hundred signs each are a fifth of this.
 */
const MOST_INCLUDED = 5_000_000

/**
 * Reads an sfz file whose includes are asked for between one reading and the
 * next, and then those of its sounds that may be held: where one repeats, its
 * own file may be the only one to say.
 */
async function readSfz(
  text: string,
  host: Pick<InstrumentHost, 'include'>,
  ask: Ask,
): Promise<ParsedFile> {
  const texts = new Map<string, string | undefined>()
  const loops = new Map<string, { start: number; end: number }>()
  for (;;) {
    const missing = new Set<string>()
    const held = new Set<string>()
    let included = 0
    const read = parseSfz(text, {
      include: (path) => {
        const known = texts.get(path)
        if (!texts.has(path)) missing.add(path)
        if (known === undefined) return undefined
        included += 1000 + known.length
        return included > MOST_INCLUDED ? undefined : known
      },
      loop: (sample) => {
        held.add(sample)
        return loops.get(sample)
      },
    })
    for (const path of missing) texts.set(path, await host.include(path))
    if (missing.size > 0) continue
    const all = [text, ...texts.values()].filter((each) => each !== undefined)
    const sounds = calledBeside(read.map.zones, all)
    if (loops.size > 0) return { ...read, sounds }
    const reaches = reachesOf(read.map.zones)
    const asked = [...held].filter((sample) => isOneRecording(reaches.get(sample)))
    const heard = await Promise.all(
      asked.map((sample) => ask(sample, sounds.get(sample) ?? beside(sample))),
    )
    heard.forEach((sound, i) => {
      if (!sound?.sustain) return
      const { startFrame, endFrame } = sound.sustain
      loops.set(asked[i], { start: startFrame, end: endFrame })
    })
    if (loops.size === 0) return { ...read, sounds }
  }
}

/**
 * Whether the zones that play a file all play the same recording, if not all
 * from the same place. Where one ends before another begins it holds several,
 * and where it repeats is of no one of them.
 */
const isOneRecording = (its: Reach | undefined): boolean =>
  its !== undefined && its.firstEnd > its.lastStart

/** Where the last of the zones that play a file begins, and where the first of them ends. */
interface Reach {
  readonly lastStart: number
  readonly firstEnd: number
}

function reachesOf(zones: readonly Zone[]): ReadonlyMap<string, Reach> {
  const all = new Map<string, Reach>()
  for (const zone of zones) {
    const { from, to } = stretchOf(zone)
    const { lastStart, firstEnd } = all.get(zone.sample) ?? { lastStart: 0, firstEnd: Infinity }
    all.set(zone.sample, {
      lastStart: Math.max(lastStart, from),
      firstEnd: Math.min(firstEnd, to),
    })
  }
  return all
}

// --- Which sounds it plays -----------------------------------------------------------------

/** A sound as it is asked for: all of a file, or a stretch of it. */
interface Wanted {
  readonly id: string
  /** What the file itself has for it: a name, or a path where it has nothing else. */
  readonly called: string
  readonly named: NamedSound
  readonly stretch?: NamedStretch
}

/** The frames of its file that a zone plays. One that names no end plays to the end of it. */
function stretchOf({ start = 0, end = 0 }: Zone, frames = TO_THE_END): SoundStretch {
  const from = Math.round(start)
  return { from, to: end > from ? Math.min(Math.round(end), frames) : frames }
}

/**
 * The sounds that the zones of a file play, in the order of the file, and the
 * zones with the ids of those. Where zones play several stretches of one file,
 * each stretch is a sound of its own, whose frames count from where it begins.
 * `areHeard` has it so of the only stretch of a file as well: what is played as a
 * note goes by what was heard in it, and that of the whole file says little.
 */
function soundsOf(
  { map: { zones }, sounds }: ParsedFile,
  areHeard: boolean,
): {
  readonly zones: NamedZone[]
  readonly wanted: ReadonlyMap<string, Wanted>
  /** What its zones ask for that a sound does not have, in words. */
  readonly unkept: readonly string[]
} {
  const unkept = new Set<string>()
  const parts = zones.map((zone) => {
    const given = sounds?.get(zone.sample)
    const named = given ?? beside(zone.sample)
    const called = given?.name ?? named.id ?? zone.sample
    const { frames = TO_THE_END } = named
    const stretch = stretchOf(zone, frames)
    return { zone, called, named, frames, stretch, part: `${stretch.from}-${stretch.to}` }
  })
  const played = parts.filter(({ stretch: { from, to } }) => from < to)
  if (played.length < parts.length) unkept.add('sounds from behind the end of their file')
  const partsOf = new Map<string, Set<string>>()
  for (const { zone, part } of played) {
    partsOf.set(zone.sample, (partsOf.get(zone.sample) ?? new Set()).add(part))
  }
  const wanted = new Map<string, Wanted>()
  const split = played.map(({ zone, called, named, frames, stretch, part }): NamedZone => {
    const { from, to } = stretch
    const goesToItsEnd = to === frames
    const treatment = treatmentIn(zone.sample)
    const isTreated = Object.keys(treatment).length > 0
    // And nobody reads all of so long a file for a part of it.
    const isFar = [from, to, frames].some((at) => at > FURTHEST && at < TO_THE_END)
    const isAlone = partsOf.get(zone.sample)?.size === 1 && !isFar && !areHeard
    if (!isTreated && (isAlone || (from === 0 && goesToItsEnd))) {
      if (!wanted.has(zone.sample)) wanted.set(zone.sample, { id: zone.sample, called, named })
      return goesToItsEnd ? { ...zone, end: 0 } : zone
    }
    const id = `${zone.sample}\n${part}`
    if (!wanted.has(id)) {
      const { name } = zone
      const its = { ...stretch, ...treatment, ...(name && { name }) }
      wanted.set(id, { id, called, named, stretch: its })
    }
    const loop = zone.loop && loopIn(zone.loop, stretch)
    if (zone.loop && !loop) unkept.add('loops that lie outside of what is played')
    return { ...zone, sample: id, start: 0, end: 0, loop }
  })
  return { zones: split, wanted, unkept: [...unkept] }
}

/** A loop counted from where a stretch begins, or undefined where it does not lie in it. */
function loopIn(loop: ZoneLoop, { from, to }: SoundStretch): ZoneLoop | undefined {
  const { start = 0, end = 0 } = loop
  // One without points goes round all that is played.
  if (start === 0 && end === 0) return loop
  if (start < from || end > to || (end > 0 && end <= start)) return undefined
  return { ...loop, start: start - from, end: end > 0 ? end - from : 0 }
}

/**
 * The same zones, all of them turned down by as much as the loudest is too loud
 * to be played. How loud an instrument is on the whole is set by whoever plays
 * it, so what counts is how loud its zones are beside each other.
 */
function withinReach(zones: readonly Zone[]): Zone[] {
  const over = zones.reduce((most, { gainDb = 0 }) => Math.max(most, gainDb - LOUDEST), 0)
  if (over === 0) return [...zones]
  const lowered = (gainDb: number): number => Math.round(1000 * (gainDb - over)) / 1000
  return zones.map((zone) => ({ ...zone, gainDb: lowered(zone.gainDb ?? 0) }))
}

function zoneOf(zone: ResolvedZone, sound: LibrarySound): InstrumentZone {
  const { seconds, sampleRate } = sound.heard
  const { loop, roundRobin: robin } = zone
  const frames = Math.round(seconds * sampleRate)
  // A file that gives no points means the ones its sounds carry.
  const points =
    loop?.start === 0 && loop.end === 0 && sound.sustain
      ? sound.sustain
      : loop && { startFrame: loop.start, endFrame: loop.end || zone.end || frames }
  const crossfadeSec = loop && (loop.crossfade / sampleRate || loop.crossfadeSec)
  return {
    sound: sound.id,
    rootNote: zone.rootKey,
    ...(zone.tuneCents !== 0 && { tuneCents: zone.tuneCents }),
    ...(zone.pitchTrack !== 1 && { pitchTrack: zone.pitchTrack }),
    lowNote: zone.loKey,
    highNote: zone.hiKey,
    ...((zone.loVel > 0 || zone.hiVel < 127) && {
      lowVelocity: zone.loVel,
      highVelocity: zone.hiVel,
    }),
    ...(zone.gainDb !== 0 && { gainDb: zone.gainDb }),
    ...(zone.pan !== 0 && { pan: zone.pan }),
    ...(zone.start > 0 && { startFrame: zone.start }),
    ...(zone.end > 0 && { endFrame: zone.end }),
    ...(points && { loop: { ...points, ...(crossfadeSec && { crossfadeSec }) } }),
    ...(robin && { turn: { group: robin.group, position: robin.position, of: robin.length } }),
    ...(zone.choke && { choke: zone.choke }),
  }
}

const endedByNone = ({ choke: _choke, ...zone }: InstrumentZone): InstrumentZone => zone

// --- What is said of it -------------------------------------------------------------------

/** What zones have no place for and an instrument has: how much louder a hard note is than a soft one. */
const KEPT_BESIDE = /^amp_vel(?:track|curve_\d+)$|@ampVelTrack$/

/** Whether a reader says something in a whole sentence, as of what plays only under some condition. */
const isSentence = (warning: string): boolean => /^[A-Z\d].*\.$/.test(warning)

/**
 * Which sounds were found nowhere. Those of a pack that is not there are not
 * named one by one: what a person has to look for is the pack.
 */
function notFound(missing: readonly Wanted[], all: readonly Wanted[]): string {
  const many =
    missing.length < all.length
      ? `${missing.length} of its ${all.length} sounds ${missing.length === 1 ? 'was' : 'were'} not found`
      : all.length === 1
        ? 'The one sound it names was not found'
        : `None of the ${all.length} sounds it names was found`
  const inPacks = missing.filter(({ named }) => named.pack !== undefined)
  const others = missing.filter(({ named }) => named.pack === undefined)
  const names = [...new Set(others.map(({ called }) => quoted(short(called))))]
  if (inPacks.length === 0) {
    // The stretches of one file are missing together, and the file is what to look for.
    const files = new Set(missing.map(({ id }) => id.split('\n')[0]))
    if (missing.length > 1 && files.size === 1) return `${many}. They lie in one file: ${names[0]}.`
    const isFirst = missing.length === all.length && all.length > 1
    return isFirst ? `${many}. The first is ${names[0]}.` : `${many}: ${listed(names, 3)}.`
  }
  const packs = packsOf(inPacks, all)
  const belong = inPacks.length === 1 ? 'belongs' : 'belong'
  return others.length === 0
    ? `${many}. ${inPacks.length === 1 ? 'It' : 'They'} ${belong} to ${packs}.`
    : `${many}: ${listed(names, 3)}, and ${inPacks.length} that ${belong} to ${packs}.`
}

/** The packs that some missing sounds belong to, and whether anything of those is there. */
function packsOf(missing: readonly Wanted[], all: readonly Wanted[]): string {
  const packs = new Set(missing.flatMap(({ named }) => named.pack ?? []))
  const areOfThem = all.filter(({ named }) => named.pack !== undefined && packs.has(named.pack))
  const [what, are] = packs.size === 1 ? ['pack', 'is'] : ['packs', 'are']
  const where =
    areOfThem.length > missing.length ? 'of which not all is in' : `which ${are} in none of`
  return `the ${what} ${namesListed([...packs], 3)}, ${where} the folders you named that are there now`
}

/** What an instrument's file asks for that cannot be kept, in words. */
function leftOut(
  { unsupported, warnings }: ParsedInstrument,
  zones: readonly ResolvedZone[],
  ofItsSounds: readonly string[],
  isOwn: boolean,
): string[] {
  const notes: string[] = []
  const isKept = (name: string): boolean => KEPT_BESIDE.test(name) || (isOwn && isOwnMark(name))
  // A reader can have said already what its sounds have shown once more.
  const unkept = new Set([
    ...unsupported.flatMap(({ name }) => (isKept(name) ? [] : [short(name)])),
    ...(zones.some(({ loop }) => loop?.mode === 'sustain') ? ['loops that end with the key'] : []),
    ...ofItsSounds,
  ])
  if (unkept.size > 0)
    notes.push(`The file also asks for what is not kept: ${listed([...unkept], 8)}.`)
  notes.push(...warnings.filter(isSentence).map((said) => cleaned(said, LONGEST_SENTENCE)))
  // Where a loop has no points, those of the sound were taken.
  const other = new Set(
    warnings
      .filter((said) => !isSentence(said) && !said.includes('loop points kept in the audio'))
      .map(short),
  )
  if (other.size > 0) notes.push(`Its reader says: ${listed([...other], 3)}.`)
  return notes
}
