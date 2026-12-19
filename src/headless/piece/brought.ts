// An instrument of the engine that goes as far from pp to ff as its part is
// asked to. How far it goes of itself is written nowhere, and one key can go
// four times as far as another. So a soft and a hard stroke are played on each
// key that the part plays, and what is missing between the two, or is too much,
// is given to each note by how hard that one is struck.

import { type Breakpoint } from '../../core/automation/ParamLane'
import { type PlanarAudio } from '../../core/render/encode'
import { FF, PP } from './range'
import { gainOf, hear, HOP_SEC } from './series'
import { type JobNote } from './stretch-job'

/** How far an instrument is to go that has a law of its own for that. */
export interface AskedOf {
  /** The dB from pp to ff. */
  readonly db: number
  /**
   * Its notes are those of one voice, or of one bow, and it is turned as a
   * whole from one to the next. Any other is played by as many of its kind as
   * there are strengths in it at one time, so that a note rings on as it was
   * struck.
   */
  readonly asOne: boolean
}

/** Some of the notes, what is set of the instrument for them, and the gains that their sound goes through. */
export interface Turned {
  readonly notes: readonly JobNote[]
  readonly settings?: Readonly<Record<string, number>>
  readonly gains: readonly Breakpoint[]
}

/** Plays some notes on an instrument for so many frames. */
type Play = (
  notes: readonly JobNote[],
  frames: number,
  how?: Pick<Turned, 'settings'>,
) => Promise<PlanarAudio>

/**
 * What of the engine is heard without a note, by what turns that off: the noise
 * of a pedal that goes down or comes up. Of all that share the notes it is heard
 * from one more, which plays none.
 */
export const BY_ITSELF: Readonly<Record<string, Turned['settings']>> = {
  'felt-piano': { pedalNoise: 0 },
}

/** How long a stroke is held that is tried, in seconds. More of them on a key say hardly more than one. */
const HELD_SEC = 0.8
/** For how long it is listened to after that, and so many times under its loudest moment it is over: 60 dB. */
const RINGS_SEC = 3
const OVER = 1e-6
/** Less than anybody hears, in the measure of `hear`, so that a key that is silent has a loudness too. */
const NOTHING = 1e-12
/** Notes that are struck within this many seconds are one stroke. */
const TOGETHER_SEC = 0.005
/** Over how many seconds one voice is turned before a stroke that is softer, and before one that is louder, which would be heard in it. */
const SOFTER_SEC = 0.02
const LOUDER_SEC = 0.005

/** What plays the notes that are to be brought to a range. */
export interface Playing {
  readonly deviceId: string
  readonly sampleRate: number
  /**
   * What tells it, as it is set, from all that plays otherwise. What its keys do
   * of themselves is kept by that for its other stretches. Left out, it is not.
   */
  readonly known?: string
}

/** The notes of an instrument with the gains that bring it to its range. */
export async function broughtTo(
  { db, asOne }: AskedOf,
  notes: readonly JobNote[],
  { deviceId, ...its }: Playing,
  play: Play,
): Promise<Turned[]> {
  const { sampleRate } = its
  const settings = BY_ITSELF[deviceId]
  const own = await triedOn(notes, its, (those, frames) => play(those, frames, { settings }))
  const wanted = ({ note, gain }: JobNote): number =>
    ((db - (own.get(keyOf(note))?.goesDb ?? db)) * Math.log(gain / FF)) / Math.log(FF / PP)
  const turnOf = asOne ? wanted : alike(notes, wanted)
  const overAt = ({ note, at, frames }: JobNote): number =>
    at + frames + (own.get(keyOf(note))?.ringsSec ?? Infinity) * sampleRate
  const shares = asOne ? [notes] : shared(notes, turnOf, overAt)
  const turned = shares.map((those): Turned => ({
    ...{ notes: those, settings },
    gains: steps(those, turnOf, sampleRate),
  }))
  return settings ? [...turned, { notes: [], gains: [] }] : turned
}

/** What each note is turned by, where all that would be by the same whole dB are by the mean of them. */
function alike(
  notes: readonly JobNote[],
  turnOf: (note: JobNote) => number,
): (note: JobNote) => number {
  const lots = new Map<number, { sum: number; count: number }>()
  for (const turn of notes.map(turnOf)) {
    const { sum, count } = lots.get(Math.round(turn)) ?? { sum: 0, count: 0 }
    lots.set(Math.round(turn), { sum: sum + turn, count: count + 1 })
  }
  return (note) => {
    const { sum, count } = lots.get(Math.round(turnOf(note))) ?? { sum: 0, count: 1 }
    return sum / count
  }
}

/**
 * The notes in as few shares as there can be. What is heard of a share at any
 * one time is all turned alike, and once that is over it is turned for whatever
 * is struck next.
 */
function shared(
  notes: readonly JobNote[],
  turnOf: (note: JobNote) => number,
  overAt: (note: JobNote) => number,
): JobNote[][] {
  const shares: { turn: number; over: number; readonly notes: JobNote[] }[] = []
  for (const note of [...notes].sort((a, b) => a.at - b.at)) {
    const turn = turnOf(note)
    const found =
      shares.find((share) => share.turn === turn) ?? shares.find(({ over }) => over <= note.at)
    const share = found ?? { turn, over: 0, notes: [] }
    if (!found) shares.push(share)
    share.turn = turn
    share.over = Math.max(share.over, overAt(note))
    share.notes.push(note)
  }
  return shares.map(({ notes }) => notes)
}

/** The key of a note, which can be a little out of tune so that it goes round in whole waves. */
const keyOf = (note: number): number => Math.round(note)

/** What a soft and a hard stroke on a key say of it. */
interface Tried {
  /** How many dB it goes from pp to ff of itself. */
  readonly goesDb: number
  /** How long the hard one is heard once it is let go, in seconds. */
  readonly ringsSec: number
}

/** What was tried last, by what plays, its rate and the key, and how many of those are kept. */
const KEPT = new Map<string, Tried>()
const MOST_KEPT = 1000

/**
 * What each key of these notes does of itself. Each is tried alone, so that it
 * is the same for every stretch of a part.
 */
async function triedOn(
  notes: readonly JobNote[],
  { sampleRate, known }: Omit<Playing, 'deviceId'>,
  play: Play,
): Promise<Map<number, Tried>> {
  const held = Math.round(HELD_SEC * sampleRate)
  const strike = async (note: number, gain: number, moreSec: number): Promise<Float32Array> =>
    hear(await play([{ note, gain, at: 0, frames: held }], held + moreSec * sampleRate)).power
  const strengthOf = (power: Float32Array): number =>
    power.subarray(0, Math.round(HELD_SEC / HOP_SEC)).reduce((sum, each) => sum + each, NOTHING)
  const struck = async (key: number): Promise<Tried> => {
    const soft = await strike(key, PP, 0)
    const hard = await strike(key, FF, RINGS_SEC)
    const loudest = hard.reduce((most, each) => Math.max(most, each), 0)
    const last = hard.reduce((last, each, i) => (each > OVER * loudest ? i : last), -1)
    return {
      goesDb: 10 * Math.log10(strengthOf(hard) / strengthOf(soft)),
      ringsSec: last < hard.length - 1 ? Math.max(0, (last + 1) * HOP_SEC - HELD_SEC) : Infinity,
    }
  }
  const tried = new Map<number, Tried>()
  for (const key of new Set(notes.map(({ note }) => keyOf(note)))) {
    const name = `${known} ${sampleRate} ${key}`
    const its = KEPT.get(name) ?? (await struck(key))
    tried.set(key, its)
    if (known !== undefined) keep(name, its)
  }
  return tried
}

/** Keeps what was tried, and lets go of what was used longest ago where that is too much. */
function keep(name: string, its: Tried): void {
  KEPT.delete(name)
  KEPT.set(name, its)
  const [oldest] = KEPT.keys()
  if (KEPT.size > MOST_KEPT) KEPT.delete(oldest)
}

/** The gains of one voice, which stay as they are from one stroke up to the next. */
function steps(
  notes: readonly JobNote[],
  turnOf: (note: JobNote) => number,
  sampleRate: number,
): Breakpoint[] {
  const strokes: { atSec: number; hardest: JobNote }[] = []
  for (const note of [...notes].sort((a, b) => a.at - b.at)) {
    const atSec = Math.max(0, note.at / sampleRate)
    const last = strokes.at(-1)
    if (!last || atSec - last.atSec > TOGETHER_SEC) strokes.push({ atSec, hardest: note })
    else if (note.gain > last.hardest.gain) last.hardest = note
  }
  const points: Breakpoint[] = []
  for (const { atSec, hardest } of strokes) {
    const value = gainOf(turnOf(hardest))
    const before = points.at(-1)
    if (before && before.value !== value) {
      const room = value < before.value ? SOFTER_SEC : LOUDER_SEC
      const from = Math.max(atSec - room, (before.timeSec + atSec) / 2)
      points.push({ timeSec: from, value: before.value, curve: 'exponential' })
    }
    points.push({ timeSec: atSec, value, curve: 'exponential' })
  }
  return points
}
