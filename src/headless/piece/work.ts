// What has to be made into sound for a part: one job for each of its
// stretches, and what tells the sound of one from that of every other. A
// piece that is changed and rendered again asks for most of the same ones.

import { canonicalJson, type JsonValue } from '../../core/json'
import { type Patch, patchDeviceParams } from '../../core/devices/patch'
import { type PatchMove } from '../../dsp/patch-render'
import { describeStockWasmDevice } from '../../dsp/registry'
import { livesInContext } from './chain'
import { type RecordedSound, type StruckNote } from './format'
import { wholeWaves } from './join'
import { between, type Course } from './lanes'
import { type PlayedPart, semitonesFor } from './perform'
import { type FittedLoop, planLoop, type RecordedHold, type Recordings } from './recordings'
import { type StretchJob } from './stretch-job'
import { type Sounding, type Stretch, stretchesOf, TAIL_SEC } from './stretches'

/** Something that has to be made into sound. */
export interface Asked {
  /** All that its sound depends on: two with the same key are the same sound. */
  readonly key: string
  /** How many frames are rendered for it. */
  readonly frames: number
  /** The job that makes it, once what it plays has been read. */
  readonly job: () => Promise<StretchJob>
}

/** A stretch of a part that has to be made into sound. */
export interface Work extends Asked {
  readonly stretch: Stretch
}

/** Two times this near each other are the same one, so that a stretch that is moved is still itself. */
const SAME_SEC = 1e-6

/** The work of one part. `lapSec` is how long a piece that loops is. */
export function workOf(
  { part, notes, held }: PlayedPart,
  courses: readonly Course[],
  { sampleRate, seed, lapSec }: { sampleRate: number; seed: number; lapSec?: number },
): Work[] {
  const { id, plays, content } = part.sound
  const ofSound = plays.kind === 'instrument' ? plays.patch : undefined
  const effects = [...(ofSound?.effects ?? []), ...part.effects]
  const patch: Patch = {
    ...{ id, name: '', category: '', description: '', effects },
    ...(ofSound && { instrument: ofSound.instrument, maker: ofSound.maker }),
  }
  const moving = courses.filter(
    ({ target: { kind, of } }) => kind === 'control' && of === part.name,
  )
  const lap = lapSec === undefined ? undefined : Math.round(lapSec * sampleRate)

  return stretchesOf({ part, notes, held }, sampleRate, lap).map((stretch): Work => {
    const { at, frames, ring, sounds } = stretch
    const begins = ring ? -ring.before : at
    const ends = ring ? frames + ring.after : at + frames + TAIL_SEC * sampleRate
    const job: StretchJob = {
      ...{ sampleRate, frames, ring, patch },
      tail: ring ? 0 : TAIL_SEC * sampleRate,
      seed: seedFor(effects, seed),
      moves: moving.flatMap((course) =>
        moveOf(course, between(course, begins / sampleRate, ends / sampleRate, lapSec)),
      ),
      notes: ofSound && sounds.map((each) => noteOf(each, frames / sampleRate, patch)),
    }
    const recordings =
      plays.kind === 'recording' ? recordingsOf(plays, sounds, part, ring) : undefined
    return {
      key: JSON.stringify(
        canonicalJson({ ...job, recordings, content: content ?? null } as unknown as JsonValue),
      ),
      frames: ends - begins,
      stretch,
      job: async () => ({
        ...job,
        zones: plays.kind === 'instrument' ? await plays.zones?.(struckIn(job)) : undefined,
        recordings:
          plays.kind === 'recording' && recordings
            ? { ...recordings, takes: await plays.takes() }
            : undefined,
      }),
    }
  })
}

/** The seed, where an effect takes anything from chance: only those that live in an audio context do. */
export const seedFor = (effects: Patch['effects'], seed: number): number =>
  effects.some(livesInContext) ? seed : 0

/** Where a control of a part goes while a stretch plays. Nothing where it rests. */
function moveOf({ target }: Course, points: PatchMove['points']): PatchMove[] {
  if (target.kind !== 'control' || points.length === 0) return []
  return [
    {
      // A part's first device is what plays it, and its effects come after.
      device: target.device === 0 ? 'instrument' : target.device - 1,
      param: target.control,
      points: points.map(({ timeSec, ...point }) => ({
        ...point,
        timeSec: Math.round(timeSec / SAME_SEC) * SAME_SEC,
      })),
    },
  ]
}

/** A note as an instrument plays it. */
function noteOf(
  { at, frames, note, gain, hold }: Sounding,
  seconds: number,
  { maker }: Patch,
): NonNullable<StretchJob['notes']>[number] {
  // What a note maker is told has to be a key, and what it makes of it is its own.
  const round = hold?.round && !maker
  return { at, frames, gain, note: round ? wholeWaves(note, seconds) : note }
}

/** The notes of a job with how long each is heard: until it is let go, and then for the longest release there is. */
function struckIn({ notes = [], moves, patch, sampleRate }: StretchJob): StruckNote[] {
  const { instrument } = patch
  const descriptor = instrument && describeStockWasmDevice(instrument.deviceId)
  const { release = 0 } = descriptor ? patchDeviceParams(descriptor, instrument) : {}
  const longest = moves
    .filter(({ device, param }) => device === 'instrument' && param === 'release')
    .flatMap(({ points }) => points)
    .reduce((most, { value }) => Math.max(most, value), release)
  return notes.map(({ note, gain, frames }) => ({
    ...{ note, gain },
    seconds: frames / sampleRate + longest,
  }))
}

/** Where the takes of a recording go. They are not read yet. */
function recordingsOf(
  plays: RecordedSound,
  sounds: readonly Sounding[],
  { sound }: PlayedPart['part'],
  ring: Stretch['ring'],
): Recordings {
  const placed = ({ at, frames, note, gain }: Sounding) => ({
    ...{ at, frames, gain },
    semitones: semitonesFor(sound, note),
  })
  return {
    takes: [],
    hits: sounds.flatMap((each) =>
      each.turn === undefined ? [] : [{ ...placed(each), turn: each.turn }],
    ),
    held: sounds.flatMap((each): RecordedHold[] =>
      each.hold
        ? [{ ...placed(each), round: each.hold.round, loop: goingRound(plays, each.hold) }]
        : [],
    ),
    onsetsSec: plays.onsetsSec,
    lap: ring && { start: ring.before, frames: ring.frames },
  }
}

function goingRound(
  { loop }: RecordedSound,
  { bpm, key }: NonNullable<Sounding['hold']>,
): FittedLoop | 'bed' | undefined {
  if (loop === undefined || loop === 'bed') return loop
  const plan = planLoop(loop, bpm, key)
  // Told where the piece was read: one that cannot be fitted never comes here.
  if ('refused' in plan) throw new Error(`live-mix: a loop does not fit, since ${plan.refused}`)
  return { plan, seconds: (plan.beats * 60) / bpm, hits: loop.hits }
}
