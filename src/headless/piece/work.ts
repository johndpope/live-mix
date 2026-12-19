// What has to be made into sound for a part: one job for each of its
// stretches, and what tells the sound of one from that of every other. A
// piece that is changed and rendered again asks for most of the same ones.

import { canonicalJson, type JsonValue } from '../../core/json'
import { type Patch, patchDeviceParams } from '../../core/devices/patch'
import { type PatchMove } from '../../dsp/patch-render'
import { describeStockWasmDevice } from '../../dsp/registry'
import { livesInContext } from './chain'
import { LEADS_SEC } from './cuts'
import {
  type HandedNote,
  type InstrumentSound,
  type PartSound,
  type RecordedSound,
  type StruckNote,
} from './format'
import { wholeWaves } from './join'
import { between, type Course } from './lanes'
import { type End, lettingGo, withBeside } from './letting-go'
import { hasOneVoice } from './one-voice'
import { controlsOf } from './pedal'
import { type PlayedPart, semitonesFor } from './perform'
import { powerOf } from './range'
import { type RecordedHold, type Recordings } from './recordings'
import { AFTER_RELEASE } from './shelf-zones'
import { movesRelease } from './stopping'
import { type Hand, type JobNote, type StretchJob } from './stretch-job'
import { isPiece, type Sounding, type Stretch, stretchesOf, TAIL_SEC } from './stretches'
import { type FittedLoop, planLoop } from './takes'
import { TICK_SEC, tickFor } from './ticks'

/** Something that has to be made into sound. */
export interface Asked {
  /** All that its sound depends on: two with the same key are the same sound. */
  readonly key: string
  /** How many frames are rendered for it. */
  readonly frames: number
  /** The job that makes it, once what it plays has been read. The signal ends the reading. */
  readonly job: (signal?: AbortSignal) => Promise<StretchJob>
}

/** A stretch of a part that has to be made into sound. */
export interface Work extends Asked {
  readonly stretch: Stretch
}

/** Two times this near each other are the same one, so that a stretch that is moved is still itself. */
const SAME_SEC = 1e-6
/** A note that is let go is read on for so many times its release where a move makes that longer: the time it takes itself, and what the sampler reads after that. */
const RELEASED = 1 + AFTER_RELEASE

/** The work of one part. `lapSec` is how long a piece that loops is. */
export function workOf(
  { part, notes, held, pedal, swell = [] }: PlayedPart,
  courses: readonly Course[],
  { sampleRate, seed, lapSec }: { sampleRate: number; seed: number; lapSec?: number },
): Work[] {
  const { rangeDb } = part
  const { id, plays, content, role } = part.sound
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
  const node = effects.findIndex(livesInContext)
  const behind = effects.map((each, index) => (node >= 0 && index > node ? each : undefined))
  // Its first device is what plays.
  const tickSec = tickFor([undefined, ...behind], moving)

  const { release: usual = 0 } = ofSound?.instrument.params ?? {}
  const isSaid = movesRelease(part.name, moving)
  /** One voice has one instrument for all of its notes, which is told how long each of them takes to go. */
  const isTimed = plays.kind === 'instrument' && !isSaid && hasOneVoice({ part, pedal })
  const { release: rings = usual } = isTimed ? controlsOf(plays) : {}

  const own = plays.kind === 'instrument' ? plays.zones?.bind(plays) : undefined
  /** Louder goes with harder by this power, where that is asked. What plays recordings as they are does as it is told. */
  const touch = powerOf(rangeDb)
  const isTold = touch !== undefined && (own !== undefined || plays.kind === 'recording')
  /** How far an instrument of the engine goes of itself is found out where it is played. */
  const range =
    rangeDb === undefined || plays.kind === 'recording' || own
      ? undefined
      : {
          db: rangeDb,
          asOne: plays.swells !== undefined || role === 'bass' || plays.patch.maker !== undefined,
        }

  const goesRound = lap !== undefined

  return stretchesOf({ part, notes, held }, sampleRate, lap).map((asWritten): Work => {
    const written = isTimed ? withBeside(asWritten, rings, sampleRate) : asWritten
    const ready =
      plays.kind === 'instrument' ? plays.ready?.(writtenIn(written, sampleRate), touch) : undefined
    const stretch = ready
      ? handedOver(written, ready.handed, sampleRate, goesRound)
      : withRoom(written, part.sound, sampleRate, goesRound)
    const { at, frames, before = 0, ring } = stretch
    const slurs = ready?.slurs
    const sounds = stretch.sounds.map(({ fadeSec, gain, ...each }): Sounding => ({
      ...{ ...each, gain: isTold && !ready ? gain ** touch : gain },
      // What another note goes on from is gone as that has it, which is in the moves.
      fadeSec: slurs && each.goesOn ? undefined : fadeSec,
    }))
    const played = (those: readonly Sounding[]): JobNote[] =>
      those.map((each) => noteOf(each, frames / sampleRate, patch))
    // An instrument that cannot go on from one note to the next strikes them all.
    const isStruck = ({ slurred }: Sounding): boolean => !slurs || !slurred
    const reads = ready?.zones ?? own
    const settings = isTold && !ready ? { velocity: 1 } : undefined
    const goesOver = slurs && !isSaid && slurs.release < usual ? slurs.release : undefined
    const goes = lettingGo(
      sounds.flatMap(({ at, frames, goesOn, beside, fadeSec = rings }): End[] => {
        const sec = (at + frames) / sampleRate
        if (goesOn && goesOver) return [{ sec, release: goesOver, forSec: goesOver / 2 }]
        return isTimed && !beside ? [{ sec, release: fadeSec, forSec: fadeSec }] : []
      }),
      rings,
    )
    const setTo = ({ beside, goesOn, fadeSec }: Sounding): number | undefined => {
      if (!isTimed) return fadeSec
      // What another note goes on from is gone as that has it, whatever it is held beside.
      return beside && !(goesOn && goesOver) ? rings : undefined
    }
    // What goes sooner than the rest once it ends, and what goes later, has hands of its own.
    const fades = new Set(sounds.flatMap((each) => setTo(each) ?? []))
    const ways = [undefined, ...fades]
      .flatMap((release): Way[] => {
        const its = sounds.filter((each) => setTo(each) === release)
        const set = release === undefined ? undefined : { release }
        return [
          {
            notes: played(its.filter(isStruck)),
            reads,
            settings: set ? { ...settings, ...set } : settings,
          },
          {
            notes: played(its.filter((each) => !isStruck(each))),
            reads: slurs?.zones,
            settings: set ? { ...slurs?.settings, ...set } : slurs?.settings,
          },
        ]
      })
      // Of none of its recordings an instrument cannot be made.
      .filter(({ notes }) => notes.length > 0)
    const begins = ring ? -ring.before : at - before
    const ends = ring ? frames + ring.after : at + frames + TAIL_SEC * sampleRate
    const job: StretchJob = {
      ...{ sampleRate, frames, before, ring },
      patch: ready ? setFor(patch, ready.settings) : patch,
      // Where it has none of its own they all belong to what plays, and nothing has to be told.
      ...(part.effects.length > 0 && { ofSound: ofSound?.effects.length ?? 0 }),
      tail: ring ? 0 : TAIL_SEC * sampleRate,
      ...(tickSec < TICK_SEC && { tickSec }),
      seed: seedFor(effects, seed),
      moves: [
        ...moving.flatMap((course) =>
          moveOf(course, between(course, begins / sampleRate, ends / sampleRate, lapSec)),
        ),
        // Unless the piece itself says how long its notes ring on.
        ...(goesOver || goes.length > 0
          ? [{ device: 'instrument', param: 'release', points: goes.map(settled) } as const]
          : []),
      ],
      hands: ofSound && ways.map(({ notes, settings }): Hand => ({ notes, settings })),
      range,
      swell: between(
        { base: 1, points: swell },
        begins / sampleRate,
        ends / sampleRate,
        lapSec,
      ).map(settled),
    }
    const recordings =
      plays.kind === 'recording' ? recordingsOf(plays, sounds, part, ring) : undefined
    return {
      key: JSON.stringify(
        canonicalJson({
          ...{ ...job, recordings, content: content ?? null, rangeDb },
        } as unknown as JsonValue),
      ),
      frames: ends - begins,
      stretch,
      job: async (signal) => ({
        ...job,
        hands: ofSound && (await Promise.all(ways.map((way) => inHands(job, way, signal)))).flat(),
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
      points: points.map(settled),
    },
  ]
}

/** A patch whose instrument is set otherwise. */
const setFor = (
  { instrument, ...patch }: Patch,
  settings: Readonly<Record<string, number>>,
): Patch => ({
  ...patch,
  instrument: instrument && { ...instrument, params: { ...instrument.params, ...settings } },
})

/** A point at a time that is the same wherever its stretch lies in the piece. */
const settled = <P extends { readonly timeSec: number }>(point: P): P => ({
  ...point,
  timeSec: Math.round(point.timeSec / SAME_SEC) * SAME_SEC,
})

/** A note as an instrument plays it. */
function noteOf(
  { at, frames, note, gain, hold }: Sounding,
  seconds: number,
  { maker }: Patch,
): JobNote {
  // What a note maker is told has to be a key, and what it makes of it is its own.
  const round = hold?.round && !maker
  return { at, frames, gain, note: round ? wholeWaves(note, seconds) : note }
}

/** The notes of a stretch as they are written. */
const writtenIn = ({ sounds }: Stretch, sampleRate: number): StruckNote[] =>
  sounds.map(({ note, gain, frames, slurred, goesOn }) => ({
    ...{ note, gain, slurred, goesOn },
    seconds: frames / sampleRate,
  }))

/**
 * A stretch as its instrument is given it: each note is struck as much earlier
 * as it takes to be heard, and is let go when it was. What begins before the
 * piece does is over its end in one that `goesRound`, and is rendered and not
 * heard in any other.
 */
function handedOver(
  { at, frames, ring, sounds }: Stretch,
  handed: readonly HandedNote[],
  sampleRate: number,
  goesRound: boolean,
): Stretch {
  const moved = sounds.map((sound, i) => {
    const { gain, early, sooner = 0, slurred } = handed[i]
    const before = Math.round(early * sampleRate)
    const lasts = sound.frames + before - Math.round(sooner * sampleRate)
    return { ...sound, gain, slurred, at: sound.at - before, frames: Math.max(1, lasts) }
  })
  // Those that take longer to be heard can come before one that was written earlier.
  const inOrder = (those: readonly Sounding[]): Sounding[] => [...those].sort((a, b) => a.at - b.at)
  // One that is let go before a round is under way is not heard in it, and takes no turn.
  if (ring)
    return { at, frames, ring, sounds: inOrder(moved.filter((one) => one.at + one.frames > 0)) }
  const sooner = moved.reduce((most, sound) => Math.max(most, -sound.at), 0)
  const room = goesRound ? sooner : Math.min(sooner, at)
  return {
    ...{ at: at - room, frames: frames + room, before: sooner - room },
    sounds: inOrder(moved.map((sound) => ({ ...sound, at: sound.at + sooner }))),
  }
}

/**
 * A stretch that begins with a piece of a recording, from where the stroke that
 * the piece begins with may be heard: a little before its time. At the start
 * of a piece that does not go round there is nothing before it.
 */
function withRoom(
  stretch: Stretch,
  sound: PartSound,
  sampleRate: number,
  goesRound: boolean,
): Stretch {
  const { at, frames, ring, sounds } = stretch
  const near = Math.round(LEADS_SEC * sampleRate)
  const room = goesRound ? near : Math.min(near, at)
  if (ring || !sounds.some((each) => isPiece(each, sound) && each.at < near)) return stretch
  return {
    ...{ at: at - room, frames: frames + room },
    sounds: sounds.map((each) => ({ ...each, at: each.at + room })),
  }
}

/** What an instrument plays set in one way, and what reads its recordings for that. */
interface Way extends Omit<Hand, 'zones'> {
  readonly reads?: InstrumentSound['zones']
}

/** The same in as many hands as it takes to hold those recordings. */
async function inHands(
  job: StretchJob,
  { reads, ...way }: Way,
  signal?: AbortSignal,
): Promise<Hand[]> {
  if (!reads) return [way]
  const loaded = await reads(struckIn(job, way), signal)
  return loaded.map(({ notes, zones }) => ({
    ...{ ...way, zones },
    notes: notes.map((i) => way.notes[i]),
  }))
}

/**
 * Notes of a job with how much of its recording each is heard for: until it is
 * let go, and then for the longest release there is. Where a move tunes it up,
 * more of the recording has gone by in that time.
 */
function struckIn(
  { moves, patch, sampleRate }: StretchJob,
  { notes, settings }: Pick<Hand, 'notes' | 'settings'>,
): StruckNote[] {
  const { instrument } = patch
  const descriptor = instrument && describeStockWasmDevice(instrument.deviceId)
  const own = descriptor ? patchDeviceParams(descriptor, instrument) : {}
  const { tune = 0, fine = 0, release = 0 } = own
  const highest = (control: string, from: number): number =>
    moves
      .filter(({ device, param }) => device === 'instrument' && param === control)
      .flatMap(({ points }) => points)
      .reduce((most, { value }) => Math.max(most, value), from)
  const faster = 2 ** ((highest('tune', tune) - tune + (highest('fine', fine) - fine) / 100) / 12)
  // Whoever reads them adds what the usual release takes. Any more that a move makes of it is counted here.
  const rings = RELEASED * (settings?.release ?? highest('release', release))
  return notes.map(({ note, gain, frames }) => ({
    ...{ note, gain },
    seconds: (frames / sampleRate + rings) * faster - (RELEASED - 1) * release,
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
  const cuts = sounds.flatMap(({ at, frames, gain, cut }) =>
    cut ? [{ ...cut, at, frames, gain }] : [],
  )
  return {
    takes: [],
    ...(cuts.length > 0 && { cuts }),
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
