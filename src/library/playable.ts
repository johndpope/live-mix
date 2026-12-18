// The recordings of an instrument, made ready to be played. As they were made,
// one note is louder than the one beside it, a soft one can be louder than a
// hard one, and a bow is on the string for half a second before its note is
// heard. What was heard in each of them says by how much, so all of that is
// put right before any of them is read.

import { noteFrequency } from '../dsp/note-frequency'
import { levelled, velocitiesOf } from './strength'
import {
  type HeardSound,
  type InstrumentZone,
  type LibraryInstrument,
  type OwnFacts,
  SOUND_FAMILIES,
  type SoundFamily,
} from './types'

/** How the sampler is set for an instrument, beside its zones. */
export interface PlayableSettings {
  /** Seconds it rings on once it is let go. */
  readonly release: number
  /** How much harder is louder, 0 to 1. */
  readonly velocity: number
}

/** A recording as it is played. Its times are at the speed it was recorded at. */
export interface PlayedZone extends InstrumentZone {
  /** Seconds from where it starts until it speaks. */
  readonly leadSec: number
  /** Seconds that its note takes from there until it is under way, at its full level. */
  readonly climbSec: number
  /** How loud it is at its loudest, in dB. Of several that sound at once, the louder ones are heard. */
  readonly loudDb: number
}

export interface Playable {
  readonly settings: PlayableSettings
  /**
   * Set where a bow or a breath keeps its notes going, so that they can grow
   * and fall: whether a note is as loud as it is struck, or all of it is left
   * to whoever plays it.
   */
  readonly swells?: 'struck' | 'whole'
  /** How it plays a note that goes on from the one before it. Set where `swells` is. */
  readonly slurs?: Slurs
  /**
   * How its notes end: `held` ones when they are let go, and those that are
   * struck once they have died away, each by itself or with others that sound
   * together with it. Undefined where every recording is as it was meant, as in
   * a kit.
   */
  readonly ends?: 'held' | 'alone' | 'together'
  /**
   * How a note of it dies away, where it is surely known for something that is
   * struck or plucked: a string ever `slower`, a bar and a reed `evenly`.
   */
  readonly dies?: 'slower' | 'evenly'
  /** How hard it is struck for a note that is written so hard, both 0 to 1. */
  readonly strike: (gain: number) => number
  /** Its recordings, each started at most `lead` seconds before it speaks, for notes from `lowest` on. */
  readonly zones: (lead: number, lowest: number) => readonly PlayedZone[]
}

/** A note on the same bow or breath as the one before it: of its recording, only what comes once it is under way. */
export interface Slurs {
  /** Where one has to start before it speaks, that comes before the rest of what is here. */
  readonly zones: readonly PlayedZone[]
  /** Seconds they take to come in, and how many of those are before their time. */
  readonly attack: number
  readonly early: number
  /** Seconds a note takes to die away that one of them goes on from, and how long before its time it is let go. */
  readonly release: number
  readonly sooner: number
}

/** What a sound of the instrument was heard to be. */
export type HeardIn = (sound: string) => HeardSound | undefined

/** Louder goes with harder by this power, where nothing else is asked: twice as hard is 9 dB. */
const TOUCH = 1.5
/** The loudest a recording is turned up, in dB, and how loud all of them are then, unless one would need more. */
const MOST_GAIN = 24
const ALL_AT = -20
/** How much louder an instrument can get over its keys, in dB for each semitone. */
const STEEPEST = 0.25
/** What comes before a recording begins is kept for so long, in seconds. */
const BEFORE = 0.002
/** A note is set right when it is surely heard, and so far out of tune, in cents. */
const SURE = 0.6
const OUT_OF_TUNE = [4, 60] as const
/** The most waves of a note that say by their length how far off it is. With more, one of them too many could be as near. */
const MOST_WAVES = 13
/** A recording that is over within this many seconds is of a short note. */
const SHORT_SEC = 1.6
/** How many takes a short note has at least, and how far away the ones it borrows can be, in semitones. */
const TAKES = 4
const BORROWED_FROM = 5
/** One that speaks sooner than this many seconds after it begins is there at once. */
const AT_ONCE = 0.012
/** What is louder than this at its loudest, in dB over the whole of it, dies away as a string that is plucked does. */
const DIES_AWAY = 5

/** How long an instrument rings on when it is let go, in seconds, by its family. */
const RINGS_ON: Partial<Record<SoundFamily, number>> = {
  ...{ piano: 0.35, keys: 0.3, organ: 0.12, guitar: 0.4, bass: 0.25, synth: 0.3, lead: 0.2 },
  ...{ strings: 0.7, brass: 0.45, winds: 0.35, voice: 0.6, choir: 0.9, pad: 1 },
  ...{ mallet: 3, bell: 8, pluck: 2.5 },
}
const RINGS = 0.5
/** A short note has died away by itself, and is not cut. */
const RINGS_OUT = 4
/** What a bow or a breath keeps going, also where its recordings begin at once. */
const HELD_ON = new Set<SoundFamily>(['strings', 'brass', 'winds', 'voice', 'choir', 'pad'])
/** What nobody keeps going: it is struck, whatever is heard before that, or it has keys that are down or up. */
const LEFT_ALONE = new Set<SoundFamily>([
  ...(['piano', 'keys', 'organ', 'guitar', 'mallet', 'bell', 'pluck', 'stab'] as const),
])

/** How the notes die away of what is struck or plucked. What has keys and is no piano has reeds or bars more often than strings. */
const DIES: Partial<Record<SoundFamily, Playable['dies']>> = {
  ...{ piano: 'slower', guitar: 'slower', pluck: 'slower', bell: 'slower' },
  ...{ keys: 'evenly', mallet: 'evenly' },
}

/** One note goes over into another around its beat, at about the same loudness all the way. In seconds. */
const GOES_OVER = { attack: 0.07, early: 0.035, release: 0.25, sooner: 0.02 } as const
/** A recording is under way this many seconds after it began to sound at least, and after a third of it at most. */
const UNDER_WAY = 0.1
const FURTHEST = 1 / 3

/** A zone, and what was heard in its recording. */
interface Recording {
  readonly zone: InstrumentZone
  readonly heard: HeardSound
}

/**
 * An instrument as it is best played. `touch` asks for louder to go with harder
 * by that power, whatever its recordings are and however they are played.
 */
export function playable(
  { zones, family, own }: Pick<LibraryInstrument, 'zones' | 'family' | 'own'>,
  heardIn: HeardIn,
  touch?: number,
): Playable {
  const recorded = (those: readonly InstrumentZone[]): Recording[] =>
    those.flatMap((zone) => {
      const heard = heardIn(zone.sound)
      return heard && !heard.silent ? [{ zone, heard }] : []
    })
  const known = recorded(zones)
  const answering = touch === undefined ? zones : levelled(zones, heardIn).flatMap(touched(touch))
  const group = SOUND_FAMILIES[family.value]
  // Each key of these has a sound of its own, and it is as loud as that was.
  const isKit =
    group === 'effects' || (group === 'drums' && !havePitch(zones)) || !zones.some(followsKeys)
  // An accordion has keys as well, and is not at its loudest at once.
  const diesOf = (kind: SoundFamily, atOnce = false): Playable['dies'] =>
    family.from === 'sound' || (kind === 'keys' && !atOnce) ? undefined : DIES[kind]
  const starts = lastStarts(zones)
  if (isKit || known.length === 0 || known.some((one) => isPart(one, starts))) {
    const isHeld = HELD_ON.has(family.value) || family.value === 'organ'
    const ends = isKit ? undefined : endsOf(isHeld, soundTogether(zones))
    return { ...asRecorded(answering, isKit, touch), ends, dies: diesOf(family.value) }
  }

  const short = isShort(known)
  const atOnce = isAtOnce(known)
  // The strings of a harp are strings, and a bow can leave them alone.
  const isPlucked = HELD_ON.has(family.value) && atOnce && diesAway(known)
  // A drum with a pitch is struck as a bar is.
  const kind = group === 'drums' ? 'mallet' : isPlucked ? 'pluck' : family.value
  const swells = !short && !LEFT_ALONE.has(kind) && (HELD_ON.has(kind) || !atOnce)
  const goesOn = swells || kind === 'organ'
  const together = soundTogether(known.map(({ zone }) => zone))
  const [ends, dies] = [endsOf(goesOn, together), diesOf(kind, atOnce)]
  if (together) {
    const those = recorded(answering)
    return {
      ...{ ...asRecorded(answering, isKit, touch), ends, dies },
      ...(swells && { swells: 'whole' as const, slurs: goneOnTo(those) }),
      zones: (lead, lowest) => begun(those, lead, lowest),
    }
  }
  // One that was made here is even and in tune as its file has it, by more than is heard in general.
  const ready = own ? recorded(levelled(zones, heardIn)) : inTune(evened(known, goesOn))
  const even = ready.flatMap(({ zone, heard }) =>
    touched(touch ?? TOUCH)(zone).map((each) => ({ heard, zone: each })),
  )
  const takes = short && goesByNote(known) ? withMoreTakes(even, own) : even
  // What was only guessed from its sound could be anything.
  const usual = family.from === 'sound' ? RINGS : (RINGS_ON[kind] ?? RINGS)
  return {
    settings: { release: short ? RINGS_OUT : usual, velocity: 1 },
    ...(swells && { swells: 'struck' as const, slurs: goneOnTo(even) }),
    ...{ ends, dies },
    strike: (gain) => gain ** (touch ?? TOUCH),
    zones: (lead, lowest) => begun(takes, lead, lowest),
  }
}

/** Nothing about it is changed but how much louder harder is, where that is asked. */
const asRecorded = (
  zones: readonly InstrumentZone[],
  isKit: boolean,
  touch?: number,
): Playable => ({
  settings: {
    release: isKit ? RINGS_OUT : RINGS,
    velocity: touch !== undefined ? 1 : isKit ? 0.35 : 0.7,
  },
  strike: (gain) => (touch === undefined ? gain : gain ** touch),
  zones: () => zones.map((zone) => ({ ...zone, leadSec: 0, climbSec: 0, loudDb: 0 })),
})

// --- What it is ---------------------------------------------------------------------

/** Whether a recording plays another note on another key. */
const followsKeys = ({ pitchTrack = 1 }: InstrumentZone): boolean => pitchTrack > 0

/**
 * Whether a recording is for the notes of several keys. A drum of a kit has a
 * key of its own, or one for each hand, or sounds the same on all that it has.
 */
export const isWide = (zone: InstrumentZone): boolean =>
  followsKeys(zone) && zone.highNote - zone.lowNote > 1

/** Whether most of these are for the notes of several keys. */
export const areWide = (zones: readonly InstrumentZone[]): boolean =>
  2 * zones.filter(isWide).length > zones.length

/**
 * Whether these drums have a pitch, and are played by notes and not by names:
 * there are several of them, each for the keys around its own.
 */
export const havePitch = (drums: readonly InstrumentZone[]): boolean =>
  areWide(drums) && new Set(drums.map(({ rootNote }) => rootNote)).size > 1

/** Where the last of the zones that play a recording begins in it, by its id. */
function lastStarts(zones: readonly InstrumentZone[]): ReadonlyMap<string, number> {
  const starts = new Map<string, number>()
  for (const { sound, startFrame = 0 } of zones) {
    starts.set(sound, Math.max(starts.get(sound) ?? 0, startFrame))
  }
  return starts
}

/**
 * Whether a zone plays a part of a recording that holds more than its note,
 * since what was heard is of all of it: another starts where this one ends, or
 * the recording is at its full level only after that.
 */
const isPart = (
  { zone: { sound, endFrame = Infinity }, heard }: Recording,
  starts: ReadonlyMap<string, number>,
): boolean =>
  endFrame <= ((heard.beginSec ?? 0) + heard.attackSec) * heard.sampleRate ||
  (starts.get(sound) ?? 0) >= endFrame

const layerOf = ({ zone }: Recording): string => velocitiesOf(zone).join('-')

/** Some recordings, by what `of` says of each. */
function grouped(
  recordings: readonly Recording[],
  of: (recording: Recording) => string,
): Recording[][] {
  const groups = new Map<string, Recording[]>()
  for (const recording of recordings) {
    const group = groups.get(of(recording))
    if (group) group.push(recording)
    else groups.set(of(recording), [recording])
  }
  return [...groups.values()]
}

/** Those of which a note plays one or another: what there is for the same keys and the same layer. */
const cellsOf = (recordings: readonly Recording[]): Recording[][] =>
  grouped(recordings, (one) => `${one.zone.lowNote}-${one.zone.highNote}:${layerOf(one)}`)

/** Whether a note plays several recordings at once: as loud as they are beside each other, they belong together. */
function soundTogether(zones: readonly InstrumentZone[]): boolean {
  const overlap = (a: readonly [number, number], b: readonly [number, number]): boolean =>
    a[0] <= b[1] && b[0] <= a[1]
  const sorted = [...zones].sort((a, b) => a.lowNote - b.lowNote)
  return sorted.some((one, i) => {
    for (let j = i + 1; j < sorted.length && sorted[j].lowNote <= one.highNote; j += 1) {
      const other = sorted[j]
      const inTurn =
        one.turn &&
        other.turn?.group === one.turn.group &&
        other.turn.position !== one.turn.position
      if (!inTurn && overlap(velocitiesOf(one), velocitiesOf(other))) return true
    }
    return false
  })
}

const endsOf = (isHeld: boolean, together: boolean): Playable['ends'] =>
  isHeld ? 'held' : together ? 'together' : 'alone'

const median = (values: readonly number[]): number =>
  [...values].sort((a, b) => a - b)[values.length >> 1]

/** Whether its notes are over by themselves soon after they were played. */
const isShort = (recordings: readonly Recording[]): boolean =>
  recordings.every(({ zone }) => !zone.loop) &&
  median(recordings.map(({ heard }) => heard.attackSec + heard.tailSec)) < SHORT_SEC

/** Whether it is at its loudest at once, as a string that is struck or plucked is. */
const isAtOnce = (recordings: readonly Recording[]): boolean =>
  median(recordings.map(({ heard: { beginSec = 0, speaksSec = 0 } }) => speaksSec - beginSec)) <
  AT_ONCE

/** By how much some recordings are louder for a moment than they are as a whole, in dB. */
export const louderAtOnce = (heard: readonly HeardSound[]): number =>
  median(heard.map(({ loudestDb, lufs }) => (loudestDb ?? 0) - (lufs ?? 0)))

/** Whether it is far louder for a moment than it is as a whole. */
const diesAway = (recordings: readonly Recording[]): boolean =>
  louderAtOnce(recordings.map(({ heard }) => heard)) > DIES_AWAY

/** Whether most recordings are surely of the note they are for, so that one beside another is the same thing at another note. */
const goesByNote = (recordings: readonly Recording[]): boolean =>
  2 * recordings.flatMap(heardOff).length > recordings.length

// --- As loud as each other ----------------------------------------------------------

/**
 * The zones with gains that make every recording as loud as the others, but for
 * how the whole instrument gets louder or softer over its keys. How hard a note
 * is struck is heard in which recording it plays, and is made louder by the
 * sampler. One that `goesOn` is as loud as the whole of it. One that dies away
 * is as loud as it was struck: how loud the whole is goes by how long it rings.
 */
function evened(recordings: readonly Recording[], goesOn: boolean): Recording[] {
  // What is too short for its loudness is told by its loudest moment, and so are all beside it.
  const told = goesOn && recordings.every(({ heard }) => heard.lufs !== null) ? 'lufs' : 'loudestDb'
  const levelOf = ({ heard }: Recording): number => heard[told] ?? ALL_AT
  const slopes = grouped(recordings, layerOf).flatMap((layer) =>
    slopesOf(layer.map((one) => [one.zone.rootNote, levelOf(one) + (one.zone.gainDb ?? 0)])),
  )
  const slope = slopes.length > 0 ? clamp(median(slopes), -STEEPEST, STEEPEST) : 0
  const middle = median(recordings.map(({ zone }) => zone.rootNote))
  const needs = recordings.map((one) => slope * (one.zone.rootNote - middle) - levelOf(one))
  const all = Math.min(ALL_AT, MOST_GAIN - needs.reduce((most, need) => Math.max(most, need)))
  return recordings.map(({ zone, heard }, i) => ({
    ...{ heard, zone: { ...zone, gainDb: round(needs[i] + all) } },
  }))
}

/** No layer that somebody recorded has as many. Of more only so many are asked: each is held against every other. */
const MOST_COMPARED = 3000

/** How steeply something rises between any two of its points. */
function slopesOf(all: readonly (readonly [at: number, value: number])[]): number[] {
  const step = Math.ceil(all.length / MOST_COMPARED)
  const points = all.filter((_, i) => i % step === 0)
  return points.flatMap(([at, value], i) =>
    points.slice(i + 1).flatMap(([other, its]) => {
      const apart = other - at
      return Math.abs(apart) < 5 ? [] : [(its - value) / apart]
    }),
  )
}

const clamp = (value: number, least: number, most: number): number =>
  Math.min(most, Math.max(least, value))
/** Hundredths are enough for a gain and for a cent, and make for the same numbers everywhere. */
const round = (value: number): number => Math.round(value * 100) / 100

// --- In tune ------------------------------------------------------------------------

/**
 * How many cents off its note a recording is as its file tunes it, where that
 * was surely heard. In whatever octave: makers count them in two ways.
 */
function heardOff({ zone, heard: { pitch } }: Recording): number[] {
  if (!pitch || pitch.sure < SURE) return []
  const apart = 100 * (pitch.value - zone.rootNote) + (zone.tuneCents ?? 0)
  const off = apart - 1200 * Math.round(apart / 1200)
  // Further away than that it is another note that was heard, or the file is meant so.
  return Math.abs(off) > OUT_OF_TUNE[1] ? [] : [off]
}

/**
 * The same, also for a recording that is hardly more than a few waves which go
 * round. That is too short to be heard well, or at all. But a note that is held
 * goes by so many times a second as they do, and their length says how many.
 */
function knownOff(recording: Recording): number[] {
  const { zone, heard } = recording
  const { loop, rootNote, tuneCents = 0 } = zone
  const { seconds, sampleRate } = heard
  if (!loop || loop.startFrame > UNDER_WAY * sampleRate) return heardOff(recording)
  const frames = Math.min(loop.endFrame, Math.round(seconds * sampleRate)) - loop.startFrame
  const waves = (frames / sampleRate) * noteFrequency(rootNote - tuneCents / 100)
  const whole = Math.round(waves)
  const off = 1200 * Math.log2(whole / waves)
  const isTold = whole <= MOST_WAVES && Math.abs(off) <= OUT_OF_TUNE[1]
  return isTold ? [off] : heardOff(recording)
}

/**
 * The zones with each recording at the note it is for. One of which nothing is
 * known is as far off as the rest of its note: a key that is struck softly is
 * out of tune by as much as it is when it is struck hard.
 */
function inTune(recordings: readonly Recording[]): Recording[] {
  const ofNotes = grouped(recordings, ({ zone }) => `${zone.rootNote}`)
  const known = new Map(ofNotes.map((those) => [those[0].zone.rootNote, those.flatMap(knownOff)]))
  return recordings.map((one) => {
    const { zone, heard } = one
    const rest = known.get(zone.rootNote) ?? []
    const [off = rest.length > 0 ? median(rest) : 0] = knownOff(one)
    if (Math.abs(off) < OUT_OF_TUNE[0]) return one
    return { heard, zone: { ...zone, tuneCents: round((zone.tuneCents ?? 0) - off) } }
  })
}

// --- More than one take -------------------------------------------------------------

/**
 * The zones of short notes with the takes of the notes beside them, so that a
 * note that is played again and again is not the same one each time. In an
 * instrument that was `made` here a key that was given several takes has those
 * alone. One that was given a level or a tuning of its own has nobody else's,
 * and nobody else has its own: every stroke of it is to be as it was asked for.
 */
function withMoreTakes(recordings: readonly Recording[], made?: OwnFacts): Recording[] {
  const cells = cellsOf(recordings)
  const isApart = ([{ zone }]: readonly Recording[]): boolean =>
    made?.asked?.includes(zone.rootNote) ?? false
  return cells.flatMap((own, group) => {
    const most = made && (own.length > 1 || isApart(own)) ? own.length : TAKES
    const [{ zone: first }] = own
    const { lowNote, highNote } = first
    const middle = (lowNote + highNote) / 2
    const away = ({ zone }: Recording): number => Math.abs(zone.rootNote - middle)
    const beside = cells
      .filter((other) => other !== own && layerOf(other[0]) === layerOf(own[0]) && !isApart(other))
      .flatMap((other) => other.filter((one) => away(one) <= BORROWED_FROM))
      .sort((a, b) => away(a) - away(b))
      .slice(0, Math.max(0, most - own.length))
    // One of its own and one that is borrowed by turns.
    const takes = own.flatMap((one, i) => (beside[i] ? [one, beside[i]] : [one]))
    takes.push(...beside.slice(own.length))
    return takes.map(({ zone, heard }, i) => {
      const turn = { group: group + 1, position: i + 1, of: takes.length }
      return { heard, zone: { ...zone, lowNote, highNote, turn } }
    })
  })
}

// --- When it speaks -----------------------------------------------------------------

/**
 * Where a recording can start without anything of it being missed, where it
 * speaks, and where it is under way, in seconds from where its file has it start.
 */
function timesOf({ zone, heard }: Recording): { first: number; speaks: number; underWay: number } {
  const { beginSec = 0, speaksSec = 0, attackSec, seconds, sampleRate } = heard
  const start = (zone.startFrame ?? 0) / sampleRate
  const first = Math.max(0, beginSec - BEFORE - start)
  const full = beginSec + Math.max(UNDER_WAY, attackSec)
  return {
    ...{ first, speaks: Math.max(speaksSec - start, first) },
    underWay: Math.min(full, beginSec + FURTHEST * seconds) - start,
  }
}

/** How fast a recording goes by for a note. */
export const speedOf = (
  {
    rootNote,
    tuneCents = 0,
    pitchTrack = 1,
  }: Pick<InstrumentZone, 'rootNote' | 'tuneCents' | 'pitchTrack'>,
  note: number,
): number => 2 ** (((note - rootNote) * pitchTrack + tuneCents / 100) / 12)

/** What a note plays at one of its turns: a recording, or several that sound at once. In seconds as that note has them. */
interface Take {
  readonly first: number
  readonly speaks: number
  readonly underWay: number
  readonly of: readonly {
    readonly one: Recording
    readonly speed: number
    readonly speaks: number
  }[]
}

/** The takes that a note plays by turns, of all there is for its keys: of each, the first that speaks is not to be cut. */
const takesOf = (cell: readonly Recording[], note: number): Take[] =>
  grouped(cell, ({ zone }) => `${zone.turn?.position}`).map((those) => {
    const of = those.map((one) => {
      const speed = speedOf(one.zone, note)
      const { first, speaks, underWay } = timesOf(one)
      return {
        one,
        speed,
        first: first / speed,
        speaks: speaks / speed,
        underWay: underWay / speed,
      }
    })
    // One by one, since a file can have more of them than a call takes.
    return {
      first: of.reduce((least, { first }) => Math.min(least, first), Infinity),
      speaks: of.reduce((least, { speaks }) => Math.min(least, speaks), Infinity),
      underWay: of.reduce((most, { underWay }) => Math.max(most, underWay), -Infinity),
      of,
    }
  })

/**
 * The recordings of a take as zones that start so many seconds into it, or where
 * one of them goes round if that comes sooner, and are under way so long after
 * the take speaks.
 */
const startedAt = ({ of }: Take, sec: number, climb = 0): (readonly [Recording, PlayedZone])[] =>
  of.map(({ one, speed, speaks }) => {
    const { zone, heard } = one
    const { startFrame: own = 0, loop } = zone
    const wanted = Math.round(sec * speed * heard.sampleRate)
    const later = Math.max(0, Math.min(wanted, (loop?.startFrame ?? Infinity) - own))
    return [
      one,
      {
        ...{ ...zone, startFrame: own + later },
        leadSec: Math.max(0, speaks * speed - later / heard.sampleRate),
        climbSec: climb * speed,
        loudDb: (heard.loudestDb ?? ALL_AT) + (zone.gainDb ?? 0),
      },
    ]
  })

/** What became of some recordings, in their order: of more than it plays at once a sampler takes the first. */
function inOrder(
  recordings: readonly Recording[],
  started: readonly (readonly [Recording, PlayedZone])[],
): PlayedZone[] {
  const zones = new Map(started)
  return recordings.flatMap((one) => zones.get(one) ?? [])
}

/**
 * The zones as they start: where their recordings begin, or later where that
 * is too long before they speak. Which take a note plays is for the order to
 * say that all notes are struck in, and that is up to how long before its time
 * each is. So for any one note all takes are as long in speaking. The lowest of
 * the notes goes by the slowest, and none is longer in speaking than that.
 */
function begun(recordings: readonly Recording[], lead: number, lowest: number): PlayedZone[] {
  const started = cellsOf(recordings).flatMap((cell) => {
    const [{ zone }] = cell
    const takes = takesOf(cell, clamp(lowest, zone.lowNote, zone.highNote))
    const shortest = Math.min(lead, ...takes.map(({ first, speaks }) => speaks - first))
    const longest = Math.max(...takes.map(({ speaks, underWay }) => underWay - speaks))
    return takes.flatMap((take) => startedAt(take, take.speaks - shortest, longest))
  })
  return inOrder(recordings, started)
}

/** How some recordings play a note that goes on from the one before it. Each starts at the same place for any note. */
function goneOnTo(recordings: readonly Recording[]): Slurs {
  const started = cellsOf(recordings)
    .flatMap((cell) => takesOf(cell, cell[0].zone.lowNote))
    .flatMap((take) => startedAt(take, take.underWay))
  return { ...GOES_OVER, zones: inOrder(recordings, started) }
}

// --- How hard -----------------------------------------------------------------------

/**
 * A zone that answers to how hard it is struck, for one that answered to how
 * hard a note is written. A layer of so few velocities that no stroke comes to
 * it is none.
 */
const touched =
  (touch: number) =>
  (zone: InstrumentZone): InstrumentZone[] => {
    const [low, high] = velocitiesOf(zone)
    const at = (velocity: number): number => Math.round(127 * (velocity / 127) ** touch)
    const lowVelocity = low <= 0 ? 0 : at(low - 1) + 1
    const highVelocity = at(high)
    return highVelocity < lowVelocity ? [] : [{ ...zone, lowVelocity, highVelocity }]
  }
