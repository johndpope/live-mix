// Every part of a finished piece as it is in the file: its own sound, as loud
// as its role, its moves and the mix have it and on the side it is panned to,
// with the notes that are known of it, and what is heard in that. What the
// spaces give back, and the effects of its group, are in no part.

import { ParamLane } from '../../core/automation/ParamLane'
import { type PlanarAudio } from '../../core/render/encode'
import { idOfText, soundId } from '../../library/entry'
import { type JobRun, type Workers } from '../jobs'
import { MIX, type PiecePart } from '../piece/format'
import { duckingOf, strokesFor, valueOver } from '../piece/lanes'
import { type SoundingPart } from '../piece/mix'
import { ownSec, type PlayedNote, type PlayedPart } from '../piece/perform'
import { type PreparedPiece } from '../piece/prepare'
import { type RenderedPiece } from '../piece/render'
import { type Key, ringsIn } from '../piece/ringing'
import { groupOf } from '../piece/roles'
import { gainOf } from '../piece/series'
import { type Timeline } from '../piece/timeline'
import { cymbalsIn, isCalledCymbal, playsCymbal, surelyPlays } from '../sheet/cymbals'
import { voicesOf } from '../sheet/voices'
import { type PartHeard } from './harmony-scene'
import {
  type GivenNote,
  type HeardTone,
  type PartTones,
  thinnedTo,
  TONE_FRAME,
  TONES_RATE,
  type TonesJob,
  turned,
} from './tones'
import { maxOf } from './tones-figures'
import { dampedAt } from './tones-given'

/**
 * How many parts are heard at once at the most, and for how many seconds they
 * sound together: each second of a part takes its thread up to 0.4 MB.
 */
const SIDE_BY_SIDE = { parts: 3, sec: 700 } as const
/** From one look at the gain of a part to the next, in samples: 5 ms, which is as fast as anything moves. */
const STEP = TONES_RATE / 200
/** Two gains are the same one to so many parts of one: what is reckoned in another way differs in its last digits. */
const SAME = 2 ** 20
/** So many bytes are held at the most of what was heard in parts, but for those of the piece at hand: a hundred parts of three minutes or so. */
const MOST = 1e8
/** About what a tone takes beside its levels, in bytes. Its arrays are short, and each is held by itself. */
const A_TONE = 1100

/** What was heard before, by who heard it and by what it was heard in. */
const beside = new WeakMap<Workers, Map<string, PartTones>>()

/**
 * What sounds in each part of a finished piece, in the order it has them. A
 * part that a change to the piece left as it was, or only made louder or
 * softer, is not listened to again.
 */
export async function partsHeard(
  rendered: RenderedPiece,
  workers: Workers,
  run: JobRun,
): Promise<PartHeard[]> {
  const held = beside.get(workers) ?? new Map<string, PartTones>()
  beside.set(workers, held)
  const own = new Set<string>()
  const { parts } = rendered
  const called = parts.filter(({ part }) => isCalledCymbal(part))
  const tunes = called.length > 0 ? await tunesIn(called, workers, run) : new Set<SoundingPart>()
  const heard: PartHeard[] = []
  /** The part that comes next, which is made ready while those before it are heard: no thread waits for it. */
  let ahead: { readonly part: SoundingPart; readonly asked: AskedPart } | undefined
  const hear = async (part: SoundingPart, index: number): Promise<void> => {
    const { key, gain, job } = ahead?.part === part ? ahead.asked : askedOf(rendered, part, tunes)
    const hearing = Promise.resolve(
      held.get(key) ?? workers.run('tones', job, { ...run, gives: job.sides }),
    )
    // Where the next one cannot be made ready, nobody asks for this one any more.
    hearing.catch(() => undefined)
    const next = parts.at(index + 1)
    ahead = next && { part: next, asked: askedOf(rendered, next, tunes) }
    const tones = await hearing
    run.signal?.throwIfAborted()
    held.delete(key)
    held.set(key, tones)
    own.add(key)
    const its = { ...tones, tones: lessCymbals(part, tones.tones) }
    heard[index] = {
      ...{ name: part.part.name, struck: isStruck(part) },
      ...(goesOver(part) && { goesOver: true }),
      ...turned(its, gain),
    }
  }

  await inTurn(parts, { width: workers.width, secondsOf: soundingOf }, hear)
  letGo(held, own)
  return heard
}

/** Lets go of what was asked for longest ago, until no more is held than may be, and never of what the piece at hand has. */
function letGo(held: Map<string, PartTones>, own: ReadonlySet<string>): void {
  let bytes = [...held.values()].reduce((sum, heard) => sum + bytesOf(heard), 0)
  for (const [key, heard] of held) {
    if (bytes <= MOST) return
    if (own.has(key)) continue
    held.delete(key)
    bytes -= bytesOf(heard)
  }
}

const bytesOf = ({ power, tones }: PartTones): number =>
  tones.reduce((sum, { level }) => sum + level.byteLength + A_TONE, power.byteLength)

/** Whether notes are surely played in a stretch, by its sound: one that a change to the piece left as it was is not read again. */
const tuneful = new WeakMap<PlanarAudio, boolean>()

/** Those of some parts that are called a cymbal which surely play notes all the same, as a loop that is called a joy ride can. */
async function tunesIn(
  called: readonly SoundingPart[],
  workers: Workers,
  { signal }: JobRun,
): Promise<ReadonlySet<SoundingPart>> {
  const lengthOf = ({ made }: SoundingPart['sounds'][number]): number =>
    made.audio.channels[0].length
  const tunes = called.map(async (part) => {
    const [longest] = [...part.sounds].sort((a, b) => lengthOf(b) - lengthOf(a))
    if (!longest) return []
    const { audio } = longest.made
    const isTune =
      tuneful.get(audio) ?? surelyPlays((await workers.run('read', { audio }, { signal })).playing)
    tuneful.set(audio, isTune)
    return isTune ? [part] : []
  })
  return new Set((await Promise.all(tunes)).flat())
}

/** What a thread is asked of a part, what the answer is known by, and how far the part is turned up in the file. */
interface AskedPart {
  readonly job: TonesJob
  readonly key: string
  readonly gain: number
}

function askedOf(
  rendered: RenderedPiece,
  part: SoundingPart,
  tunes: ReadonlySet<SoundingPart>,
): AskedPart {
  const struck = isStruck(part)
  const notes = struck ? undefined : knownOf(rendered, part)
  const cymbal = playsCymbal(part.part) && !tunes.has(part)
  const { sides, gain } = sidesOf(rendered, part)
  const how = JSON.stringify([struck, notes ?? null, cymbal])
  const key = soundId(sides, TONES_RATE) + idOfText(how)
  return { job: { sides, struck, cymbal, ...(notes && { notes }) }, key, gain }
}

/** What begins no later than this before a tone may have struck it, in seconds. */
const STRUCK_BY = TONE_FRAME
/** Tones this near to each other are of one drum, in half steps. */
const ONE_DRUM = 0.3

/**
 * The tones of a kit less those of its cymbals, which have no note: each pitch
 * that only ever begins after a stroke of a cymbal, with no other drum beside it.
 */
export function lessCymbals(
  { part, notes }: Pick<SoundingPart, 'part' | 'notes'>,
  tones: readonly HeardTone[],
): readonly HeardTone[] {
  const { drums } = part.sound
  if (!drums || tones.length === 0) return tones
  const cymbals = cymbalsIn(drums)
  const isOfOther = ({ from }: HeardTone): boolean => {
    const before = notes.filter(({ atSec }) => atSec <= from * TONE_FRAME + STRUCK_BY)
    const last = before.reduce((latest, { atSec }) => Math.max(latest, atSec), -Infinity)
    const struck = before.filter(({ atSec }) => atSec >= last - STRUCK_BY)
    return struck.length === 0 || struck.some(({ note }) => !cymbals.has(note))
  }
  const others = tones.filter(isOfOther)
  return tones.filter(
    (tone) =>
      others.includes(tone) || others.some(({ note }) => Math.abs(note - tone.note) < ONE_DRUM),
  )
}

/**
 * Hears each of `all`: as many at once as there is room for, and the next ones
 * as soon as one is done. What sounds longer than there is room for is heard by
 * itself.
 */
export async function inTurn<T>(
  all: readonly T[],
  { width, secondsOf }: { readonly width: number; readonly secondsOf: (each: T) => number },
  hear: (each: T, index: number) => Promise<void>,
): Promise<void> {
  const waiting = [...all.entries()]
  const most = Math.min(width, SIDE_BY_SIDE.parts)
  let [parts, sec] = [0, 0]
  const goOn = async (): Promise<void> => {
    const begun: Promise<void>[] = []
    for (let next = waiting.at(0); next; next = waiting.at(0)) {
      const [index, each] = next
      const its = secondsOf(each)
      if (parts > 0 && (parts >= most || sec + its > SIDE_BY_SIDE.sec)) break
      waiting.shift()
      parts += 1
      sec += its
      const done = hear(each, index).then(() => {
        parts -= 1
        sec -= its
        return goOn()
      })
      begun.push(done)
    }
    await Promise.all(begun)
  }
  try {
    await goOn()
  } finally {
    // Where one of them went wrong no other is begun.
    waiting.length = 0
  }
}

/** For how many seconds a part sounds, all its rests left out. */
const soundingOf = ({ sounds }: SoundingPart): number =>
  sounds.reduce((sum, { made: { audio } }) => sum + audio.channels[0].length / audio.sampleRate, 0)

/** Whether a part is a drum, or another thing that is struck and has no keys. */
export const isStruck = ({ part: { sound, role } }: Pick<SoundingPart, 'part'>): boolean =>
  sound.drums !== undefined || groupOf(role) === 'drums'

/** Whether the chords of a part go over into each other. */
export const goesOver = ({ notes }: Pick<PlayedPart, 'notes'>): boolean =>
  notes.some(({ carried }) => carried)

/** The notes that a part is known to play. Undefined for a recording of which only an ear can tell. */
function knownOf(
  { prepared: { timeline, piece } }: RenderedPiece,
  part: SoundingPart,
): GivenNote[] | undefined {
  const { plays } = part.part.sound
  if (plays.kind === 'recording') {
    const isAsItWas = plays.note === null || plays.loop !== undefined || part.held.length > 0
    if (isAsItWas || part.notes.some(({ cut }) => cut)) return undefined
  }
  const end = timeline.loop ? timeline.seconds : Infinity
  return voicesOf(part, timeline, piece.seed)
    .flatMap((voice) => soundingIn(voice, [...voice.notes, ...voice.held], timeline))
    .flatMap(({ atSec, durSec, note, ringsSec }) =>
      goingRound({ atSec, durSec, note, ...(ringsSec !== undefined && { ringsSec }) }, end),
    )
    .sort((a, b) => a.atSec - b.atSec || a.note - b.note)
}

/**
 * Some keys of a part, each with how long it sounds after it was let go: where it goes
 * over into the next chord, and where the pedal of the part holds it on.
 */
export function soundingIn<T extends Key & Pick<PlayedNote, 'ringsSec' | 'carried' | 'writtenSec'>>(
  played: PlayedPart,
  all: readonly T[],
  timeline: Timeline,
): T[] {
  const keys = all.map((key) =>
    key.carried ? { ...key, durSec: ownSec(key), ringsSec: key.durSec } : key,
  )
  if (!played.pedal) return keys
  const rings = ringsIn(played, keys, timeline)
  // A pedal that never comes up holds until the piece is over.
  const lasts = (atSec: number): number => timeline.seconds - (timeline.loop ? 0 : atSec)
  return keys.map((key, i) => {
    const ringsSec = Math.min(rings[i], lasts(key.atSec))
    return ringsSec > key.durSec ? { ...key, ringsSec } : key
  })
}

/** What sounds over the end of a piece that goes round is heard at its start. `end` is Infinity for one that does not. */
export function goingRound<T extends Pick<GivenNote, 'atSec' | 'durSec' | 'ringsSec'>>(
  one: T,
  end: number,
): (T & Pick<GivenNote, 'soundedSec'>)[] {
  const { atSec, durSec, ringsSec } = one
  const over = Math.min(dampedAt(one) - end, end)
  if (over <= 0) return [one]
  const left = end - atSec
  return [
    { ...one, durSec: Math.min(durSec, left), ...(ringsSec !== undefined && { ringsSec: left }) },
    {
      ...{ ...one, atSec: 0, durSec: Math.min(end, Math.max(0, durSec - left)) },
      ...(ringsSec !== undefined && { ringsSec: over }),
      soundedSec: left,
    },
  ]
}

/**
 * A part as it is in the file, but for how far all of it is turned up there. It
 * goes on to the end of its own sound: where the file ends depends on how loud
 * the others are as well.
 */
export interface PartSides {
  readonly sides: readonly Float32Array[]
  readonly gain: number
}

/** Both sides of a part as they are in the file, at the rate that tones are heard in. */
export function sidesOf(rendered: RenderedPiece, part: SoundingPart): PartSides {
  const { sampleRate, lap } = rendered.prepared
  const by = sampleRate / TONES_RATE
  const end = part.sounds.reduce(
    (last, { at, made }) => Math.max(last, at + made.audio.channels[0].length),
    0,
  )
  const length = Math.ceil((lap ?? end) / by)
  const sides = [new Float32Array(length), new Float32Array(length)]
  for (const { at, made } of part.sounds) {
    const start = Math.round(at / by)
    thinnedTo(made.audio).forEach((side, c) => {
      addTo(sides[c], side, start, lap !== undefined)
    })
  }
  const gainAt = gainOver(rendered, part, length / TONES_RATE)
  const gains = Float64Array.from({ length: Math.ceil(length / STEP) + 1 }, (_, i) =>
    gainAt((i * STEP) / TONES_RATE),
  )
  const gain = Math.max(1e-9, maxOf(gains))
  const underIt = gains.map((each) => Math.round((SAME * each) / gain) / SAME)
  throughMix(sides, underIt, panOver(rendered, part))
  return { sides, gain }
}

/** Adds a sound to a side from a sample on. What is over its end is left out, or begins again at the start where the side goes round. */
function addTo(side: Float32Array, sound: Float32Array, start: number, goesRound: boolean): void {
  let to = goesRound ? start % side.length : start
  for (let n = 0; n < sound.length; n += 1, to += 1) {
    if (to >= side.length) {
      if (!goesRound) break
      to = 0
    }
    side[to] += sound[n]
  }
}

/** Turns both sides up and down and hands what is taken from one of them to the other, as the strip of a part does. `gains` has one for each step. */
function throughMix(
  [left, right]: readonly Float32Array[],
  gains: Float64Array,
  panAt: (sec: number) => number,
): void {
  const strip = (sample: number): readonly number[] => {
    const [gain, pan] = [gains[sample / STEP], panAt(sample / TONES_RATE)]
    const turn = (Math.abs(pan) * Math.PI) / 2
    const [stays, goes] = [gain * Math.cos(turn), gain * Math.sin(turn)]
    return pan > 0 ? [stays, 0, goes, gain] : [gain, goes, 0, stays]
  }
  let is = strip(0)
  for (let from = 0; from < left.length; from += STEP) {
    const next = strip(from + STEP)
    if (isSilent(left, from) && isSilent(right, from)) {
      is = next
      continue
    }
    const [ll, rl, lr, rr] = is
    const [toLl, toRl, toLr, toRr] = next.map((value, i) => (value - is[i]) / STEP)
    const count = Math.min(STEP, left.length - from)
    for (let i = 0; i < count; i += 1) {
      const l = left[from + i]
      const r = right[from + i]
      left[from + i] = l * (ll + i * toLl) + r * (rl + i * toRl)
      right[from + i] = l * (lr + i * toLr) + r * (rr + i * toRr)
    }
    is = next
  }
}

/** Whether a side has nothing in the step from a sample on. */
function isSilent(side: Float32Array, from: number): boolean {
  for (let i = from; i < from + STEP && i < side.length; i += 1) if (side[i] !== 0) return false
  return true
}

const roundOf = ({ lap, sampleRate }: PreparedPiece): number | undefined =>
  lap === undefined ? undefined : lap / sampleRate

/** What a part is turned up by at each of so many seconds of the file. */
function gainOver(
  { prepared, parts, up, gainDb }: RenderedPiece,
  { part, gain }: SoundingPart,
  seconds: number,
): (sec: number) => number {
  const levelAt = levelOver(prepared, part, parts, seconds)
  const still = gain * up * gainOf(gainDb)
  return (sec) => still * levelAt(sec)
}

/**
 * What a part is turned up by at each second of a piece that is so many long,
 * beside where its role puts it: by its level and its moves, by those of its
 * group and of the mix, and where it steps back for another part.
 */
export function levelOver(
  prepared: PreparedPiece,
  part: PiecePart,
  parts: readonly PlayedPart[],
  seconds: number,
): (sec: number) => number {
  const { courses, timeline, groups } = prepared
  const lapSec = roundOf(prepared)
  const levelOf = (of: string, still: number): ((sec: number) => number) =>
    valueOver(courses, { kind: 'level', of }, still, lapSec)
  const group = groups.find(({ name }) => name === part.group)
  const levels = [
    levelOf(part.name, gainOf(part.level)),
    levelOf(MIX, 1),
    ...(group ? [levelOf(group.name, gainOf(group.level))] : []),
  ]
  const { duck } = part
  if (duck) {
    const steps = duckingOf(duck.down, strokesFor(duck, parts, timeline), 0, seconds, lapSec)
    const lane = new ParamLane({ breakpoints: steps, defaultValue: 1 })
    levels.push((sec) => lane.valueAt(sec))
  }
  return (sec) => levels.reduce((all, at) => all * at(sec), 1)
}

const panOver = ({ prepared }: RenderedPiece, { part }: SoundingPart): ((sec: number) => number) =>
  valueOver(prepared.courses, { kind: 'pan', of: part.name }, part.pan, roundOf(prepared))
