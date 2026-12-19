// What the instruments of a piece sound for their keys, before any of it is
// rendered. Up to eight keys of a part are struck, those first that may rub,
// alone and by the path that the render takes, and heard by the ear that hears
// the finished part. Each of its notes is then taken to sound as the nearest of
// them did: as high over its key, with the same partials, and dying away as fast.

import { type JobRun, type Workers } from '../jobs'
import { areMud } from '../music/rubs'
import { type StruckPart } from '../piece/depth'
import { type HeldRenders } from '../piece/held'
import { HELD_GAIN, type PlayedPart } from '../piece/perform'
import { type PreparedPiece } from '../piece/prepare'
import { powerOf as touchOf } from '../piece/range'
import { type Timeline } from '../piece/timeline'
import { workOf } from '../piece/work'
import { type KeyStruck, type Sheet, type SheetPart } from '../sheet'
import { type Ask, listen } from '../sheet/listen'
import { heardAs } from '../sheet/written'
import { soundingIn } from './harmony-parts'
import { MUD } from './harmony-reasons'
import { type AddedTone, type HeardTone, type PartTones, thinnedTo, TONE_FRAME } from './tones'
import { dbOf, maxOf, mean, powerOf, toEven } from './tones-figures'
import { dampedAt } from './tones-given'

/** So many keys of a part are struck. Two keys of a sampled piano, side by side, may be 6 dB from each other. */
const KEYS = 8
/** A key is held for as long as the longest note of its part sounds, and for so long at the most, in seconds. */
const HELD_SEC = 1.6
/** Where a part has so few keys they are held longer: chimes in the wind give away no sooner that they play notes of their own. */
const FEW = { keys: 2, sec: 4 } as const
/**
 * From one key to the next, in seconds. Where no more than so many are struck,
 * what is left of one is over before the next: each of them has to say then
 * what the instrument does with its keys.
 */
const REST = { sec: 0.25, few: 3, after: 1.6 } as const
/** What still sounds at the end of a render is taken out over so long there, which must not be while a key is held. */
const OUT_SEC = 3
/** How hard a key is struck: as a note that says nothing of it. */
const STRUCK = 0.72
/** Struck half as hard the instruments here come out 4.5 dB softer in the middle of them, where a gain would have 6. A part can say it of its own. */
const SOFTER = 0.75
/** A second note is the instrument's where so many of its keys have it that were struck for the sheet. */
const OF_ALL = 0.4
/** Two tones no further apart than this are the same one, in half steps. */
const SAME = 0.5
/** What the sheet has the key at counts from so sure on. */
const TUNED = 0.7
/** A look sees the end of a tone so many frames before it. */
const EDGE = 4

/** A key that was struck, and what was heard of it from then until it was let go. */
interface KeyHeard {
  readonly key: number
  readonly tones: readonly HeardTone[]
  readonly power: Float32Array
}

/** What an instrument was heard to do with its keys. */
export interface InstrumentHeard {
  readonly keys: readonly KeyHeard[]
  readonly adds: readonly AddedTone[]
  /** What the sheet found by striking all of them. */
  readonly struck: readonly KeyStruck[]
  /** By what power it is softer where it is struck less hard. */
  readonly touch: number
  /** How loud each of its keys is for how hard it is struck, where that was heard: for a hand that goes deep it is. */
  readonly loudAt?: StruckPart['loudAt']
  /** It plays notes of its own under its keys, and which those are cannot be known before. */
  readonly isFree: boolean
}

/** What was found out before, for the pieces whose renders are held there. */
const beside = new WeakMap<HeldRenders, Map<string, PartTones>>()

interface HearingOptions extends Pick<JobRun, 'signal'> {
  readonly workers: Workers
  readonly held: HeldRenders
  /** How loud the keys of a part are for how hard they are struck, by its name, where that is known. */
  readonly answers?: ReadonlyMap<string, StruckPart['loudAt']>
}

/** Strikes the keys of every part that is played by keys, and hears them. */
export async function instrumentsHeard(
  { piece: { seed }, sampleRate, parts, timeline }: PreparedPiece,
  sheet: Sheet,
  { workers, held, signal, answers }: HearingOptions,
): Promise<ReadonlyMap<string, InstrumentHeard>> {
  const keys = new Map(parts.map(({ played }) => [played, keysOf(played, timeline)] as const))
  const close = closeKeys(keys)
  const asked = [...keys].flatMap(([{ part }, all]) => {
    const its = sheet.parts.find(({ name }) => name === part.name)
    const phrase = its && isByKeys(its) ? phraseOf(all, close.get(its.name)) : []
    if (!its?.struck || phrase.length === 0) return []
    const [work] = workOf({ part, notes: phrase, held: [] }, [], { sampleRate, seed })
    const find = async (): Promise<PartTones> => {
      const job = { ...(await work.job()), tail: OUT_SEC * sampleRate, onlySound: true }
      const { audio } = await workers.run('stretch', job, { signal })
      const notes = phrase.map(({ atSec, durSec, note }) => ({ atSec, durSec, note }))
      const sides = thinnedTo(audio)
      return workers.run('tones', { sides, notes }, { signal, gives: sides })
    }
    const ask: Ask<PartTones> = { key: work.key, find }
    const touch = touchOf(part.rangeDb) ?? SOFTER
    return [{ name: its.name, touch, struck: its.struck, phrase, ask }]
  })
  const known = beside.get(held) ?? new Map<string, PartTones>()
  beside.set(held, known)
  const heardOf = await listen(
    asked.map(({ ask }) => ask),
    known,
    { workers, signal },
  )
  return new Map(
    asked.map(({ name, touch, struck, phrase, ask }) => [
      name,
      { touch, loudAt: answers?.get(name), ...told(heardOf(ask), phrase, struck) },
    ]),
  )
}

/** Whether what a part sounds is known by its keys. A recording that plays a phrase for each of them was read. */
const isByKeys = ({ notes, makesNotes = false }: SheetPart): boolean =>
  !makesNotes && notes.some(({ from }) => from.is === 'written' || from.is === 'made')

/** A note that is given to an instrument. */
export interface KeyGiven {
  readonly atSec: number
  readonly durSec: number
  /** How long it sounds, where a pedal has it ring on after its key is let go. */
  readonly ringsSec?: number
  /** For how long it has sounded before that, where it rings over the end of a piece that goes round and is heard at the start. */
  readonly soundedSec?: number
  readonly note: number
  readonly gain: number
}

/** What a part strikes and holds that is no piece of a recording, each for as long as it sounds. */
export function keysOf(played: PlayedPart, timeline: Timeline): KeyGiven[] {
  const { notes, held } = played
  const keys = [
    ...notes.filter(({ cut }) => !cut),
    ...held.map((each) => ({ ...each, gain: each.gain ?? HELD_GAIN })),
  ]
  return soundingIn(played, keys, timeline).map(({ atSec, durSec, ringsSec, note, gain }) => ({
    ...{ atSec, durSec, note, gain },
    ...(ringsSec !== undefined && { ringsSec }),
  }))
}

/** For how long a note sounds, in seconds, until its damper falls. */
const lastsOf = (key: KeyGiven): number => dampedAt(key) - key.atSec

/** The keys of every part that sound together with one that they lie too near to, so low, for long enough to rub. */
function closeKeys(
  keys: ReadonlyMap<PlayedPart, readonly KeyGiven[]>,
): ReadonlyMap<string, ReadonlySet<number>> {
  const all = [...keys]
    .filter(([{ part }]) => !part.sound.drums)
    .flatMap(([{ part }, its]) => its.map((each) => ({ ...each, name: part.name })))
    .filter((each) => lastsOf(each) > MUD.sec)
    .sort((a, b) => a.atSec - b.atSec)
  const close = new Map<string, Set<number>>()
  all.forEach((one, i) => {
    const until = dampedAt(one) - MUD.sec
    for (let next = i + 1; next < all.length && all[next].atSec < until; next += 1) {
      const other = all[next]
      if (!areMud(one.note, other.note)) continue
      for (const { name, note } of [one, other]) {
        close.set(name, (close.get(name) ?? new Set<number>()).add(note))
      }
    }
  })
  return close
}

/** The keys that a part plays, one after the other: all of them, or `KEYS`, with those first that are `close` to another. */
function phraseOf(
  all: readonly KeyGiven[],
  close: ReadonlySet<number> = new Set(),
): PlayedPart['notes'][number][] {
  const keys = [...new Set(all.map(({ note }) => note))].sort((a, b) => a - b)
  const near = evenly(
    keys.filter((key) => close.has(key)),
    KEYS,
  )
  const others = evenly(
    keys.filter((key) => !close.has(key)),
    KEYS - near.length,
  )
  const longest = all.reduce((most, key) => Math.max(most, lastsOf(key)), 0)
  const durSec = Math.min(keys.length > FEW.keys ? HELD_SEC : FEW.sec, longest)
  const apart = durSec + (keys.length > REST.few ? REST.sec : REST.after)
  return fromOutside([...near, ...others]).map((note, i) => ({
    ...{ atSec: i * apart, durSec, gain: STRUCK, note },
    ...{ beat: 0, written: true },
  }))
}

/**
 * Some keys from the outside in. What an instrument sounds beside a key is not
 * told from the key before, whose sound is still in the room, where that one
 * lay just there. No two steps are alike in this order, so that is so of one
 * key at the most.
 */
function fromOutside(some: readonly number[]): number[] {
  const keys = [...some].sort((a, b) => a - b)
  return keys.map((_, i) => (i % 2 === 0 ? keys[i / 2] : keys[keys.length - (i + 1) / 2]))
}

/** Some keys, or so many of them that lie evenly among them. */
function evenly(keys: readonly number[], most: number): number[] {
  const many = Math.min(most, keys.length)
  return Array.from(
    { length: many },
    (_, i) => keys[Math.round(((i + 0.5) / many) * (keys.length - 1))],
  )
}

/** What was heard, key by key. A second note that the other keys do not have is no tone of the instrument. */
function told(
  { tones, power, adds: heard, isFree = false }: PartTones,
  phrase: readonly PlayedPart['notes'][number][],
  struck: readonly KeyStruck[],
): Omit<InstrumentHeard, 'touch' | 'loudAt'> {
  const adds = heard.flatMap((add) => {
    if (add.what !== 'second') return [add]
    const have = struck.filter((each) =>
      heardAs(each.tones).some(({ semitones }) => Math.abs(semitones - add.by) < SAME),
    )
    const share = have.length / struck.length
    return share >= OF_ALL ? [{ ...add, share }] : []
  })
  const keys = phrase.map(({ atSec, durSec, note: key }): KeyHeard => {
    const from = toEven(atSec / TONE_FRAME)
    const to = from + toEven(durSec / TONE_FRAME)
    const isOf = ({ from: begins, note, isAdded }: HeardTone): boolean =>
      begins >= from - EDGE &&
      begins < to &&
      (!isAdded || adds.some(({ by }) => Math.abs(note - key - by) < SAME))
    return {
      key,
      power: power.slice(from, to),
      tones: tones.filter(isOf).map((tone) => ({
        ...{ ...tone, from: Math.max(0, tone.from - from), to: Math.min(tone.to, to) - from },
        level: tone.level.slice(Math.max(0, from - tone.from), Math.max(1, to - tone.from)),
      })),
    }
  })
  return { keys, adds, struck, isFree }
}

/** What sounds for a note: its tones, and the power of all that sounds from the frame it is struck in, or from the start on where that was before it. */
export function soundingFor(
  { keys, struck, touch, loudAt }: InstrumentHeard,
  given: KeyGiven,
): { readonly tones: readonly HeardTone[]; readonly from: number; readonly power: Float32Array } {
  const { atSec, durSec, soundedSec = 0, note: key, gain } = given
  const like = nearestTo(key, keys)
  const at = toEven(atSec / TONE_FRAME)
  const [down, damped] = [atSec + durSec, dampedAt(given)].map((sec) =>
    Math.max(at + 1, toEven(sec / TONE_FRAME)),
  )
  /** How many frames of it are over by then, and how many there are in all. */
  const over = toEven(soundedSec / TONE_FRAME)
  const frames = over + damped - at
  const softer = loudAt
    ? loudAt(key, gain) - loudAt(like.key, STRUCK)
    : touch * 20 * Math.log10(gain / STRUCK)
  const up = key - like.key + besideKey(key, like.key, struck)
  const tones = like.tones.flatMap((tone): HeardTone[] => {
    const held = heldFor(tone.level, like.power.length - tone.from, frames - tone.from)
    const level = held.slice(Math.max(0, over - tone.from))
    if (level.length === 0) return []
    const from = at + Math.max(0, tone.from - over)
    const fallen = softer + maxOf(level) - maxOf(held)
    return [
      {
        ...{ ...tone, from, to: from + level.length, born: from, down },
        ...(damped > down && { damped }),
        ...(over > 0 && { since: at - over + tone.from }),
        note: tone.note + up,
        level: level.map((each) => each + softer),
        partials: tone.partials.map((each) => each + fallen),
        ...(tone.key !== undefined && { key: tone.key + key - like.key }),
      },
    ]
  })
  const power = heldFor(like.power.map(dbOf), like.power.length, frames)
    .slice(over)
    .map((each) => powerOf(each + softer))
  return { tones, from: at, power }
}

const nearestTo = <T extends { readonly key: number }>(key: number, all: readonly T[]): T =>
  all.reduce((best, one) => (Math.abs(one.key - key) < Math.abs(best.key - key) ? one : best))

/**
 * How much further from its key a note lies than the key that was heard does.
 * The sheet has a height for both, and only two of one measure can be held
 * against each other: it looks at the start of a note, and this ear at all of it.
 */
function besideKey(key: number, heard: number, struck: readonly KeyStruck[]): number {
  const [one, like] = [key, heard].map((each) => heardAs(nearestTo(each, struck).tones).at(0))
  if (!one || !like || Math.min(one.sure, like.sure) < TUNED) return 0
  const by = one.semitones - like.semitones
  return Math.abs(by) < SAME ? by : 0
}

/**
 * A row of levels that was heard while a key was held for `held` frames, as it
 * is where that is held for `frames`: cut off, or dying away further as it did
 * in its second half. What was over before the key was let go is so here.
 */
function heldFor(row: Float32Array, held: number, frames: number): Float32Array {
  const last = Math.max(1, Math.min(row.length, held - EDGE))
  if (frames <= last || row.length < held - EDGE) return row.slice(0, Math.max(0, frames))
  const quarter = Math.max(1, Math.floor(last / 4))
  const after = mean(row, last - quarter, last)
  const before = mean(row, Math.max(0, last - 2 * quarter), Math.max(1, last - quarter))
  const falls = Math.min(0, (after - before) / quarter)
  return Float32Array.from({ length: frames }, (_, n) =>
    n < last ? row[n] : row[last - 1] + falls * (n - last + 1),
  )
}
