// A piece made into sound. Its parts are rendered side by side, each of their
// stretches once, and heard as they are made. From that follows how loud each
// of them is. Then each is tried in the spaces it is sent to, each group in its
// effects, and what the effects over the whole give back, and each space is
// knocked on. They are mixed, and the whole is finished.

import { inline, type JobRun, type Workers } from '../jobs'
import { timelineOf } from './clock'
import { finish, type Finished } from './finish'
import { type Piece } from './format'
import { GROUP_TRIAL_SEC, waysOf } from './groups'
import { HeldRenders } from './held'
import { type Knock, knocksOn } from './knock'
import { madeOf, makeAll, missingOf, prepareToPlay } from './make'
import { groupTrials, type Made, madeInto, mixOf, setInMix, type SoundingPart } from './mix'
import { type PreparedPiece } from './prepare'
import { TRIAL_SEC } from './spaces'
import { type RenderedStretch } from './stretch-job'
import { type Timeline } from './timeline'
import { ringsOf, type Rings, wholeTrialOf } from './whole'
import { type Asked } from './work'

const USUAL_RATE = 48_000

export interface PieceProgress {
  /** From 0 to 1. */
  readonly done: number
  /** How many of the parts that play are made into sound, and how many there are. */
  readonly parts: number
  readonly of: number
}

export interface RenderPieceOptions extends JobRun {
  /** Who makes the parts. Default: the calling thread. */
  readonly workers?: Workers
  /** What was made for the pieces before this one, and is held for the next. */
  readonly held?: HeldRenders
  readonly sampleRate?: number
  /**
   * Set for a piece of which only the sound is wanted. What the effects over the
   * whole give back is not tried for it then, and no space is knocked on, so
   * nobody can ask how well its parts are heard. That takes longer than the
   * effects themselves where they move a lot.
   */
  readonly onlySound?: boolean
  readonly onProgress?: (progress: PieceProgress) => void
}

/** A finished piece, and all that it was made of. */
export interface RenderedPiece extends Finished {
  readonly prepared: PreparedPiece
  readonly parts: readonly SoundingPart[]
  /** What all of it was turned up by on its way to the effects of the mix. */
  readonly up: number
  /**
   * What the effects over the whole give back of a sound, from each moment on.
   * Absent where there are none, and where only the sound was wanted.
   */
  readonly rings?: readonly Rings[]
}

/** Renders a piece. The same one gives the same samples every time. */
export async function renderPiece(
  piece: Piece,
  options: RenderPieceOptions = {},
): Promise<RenderedPiece> {
  return renderOn(timelineOf(piece), piece, options)
}

/**
 * The same with nobody slowing down for its end, whatever it says of a loop. A
 * game goes on there, so that is what the phrases of one are held to.
 */
export async function renderEndless(
  piece: Piece,
  options: RenderPieceOptions,
): Promise<RenderedPiece> {
  return renderOn(timelineOf(piece, false, true), piece, options)
}

async function renderOn(
  timeline: Timeline,
  piece: Piece,
  {
    workers = inline,
    held = new HeldRenders(),
    sampleRate = USUAL_RATE,
    onlySound = false,
    onProgress,
    ...run
  }: RenderPieceOptions,
): Promise<RenderedPiece> {
  const open = held.open()
  const made = (one: Asked): RenderedStretch => madeOf(one, open)
  try {
    const prepared = await prepareToPlay(piece, sampleRate, { open, workers, run }, timeline)
    const whole = onlySound ? undefined : wholeTrialOf(prepared)
    const knocks = onlySound ? undefined : knocksOn(sentTo(prepared), sampleRate, piece.seed)
    const beside = { ways: whole?.ways, knocks }
    const told = progressOf(prepared, beside, workers.width, onProgress)
    const make = async (asked: readonly Asked[]): Promise<void> => {
      const missing = missingOf(asked, open)
      told.missing(missing)
      await makeAll(missing, open, workers, run, told.made)
    }
    const parts = await soundingParts(prepared, { make, made }, run, beside)
    const { up, ...mix } = await mixOf(prepared, parts, { ...run, onProgress: told.mixed })
    const finished = await finish(mix, piece.mix, piece.loop, run)
    const rings = whole && ringsOf(whole, made, sampleRate)
    told.finished()
    return { ...finished, prepared, parts, up, ...(rings && { rings }) }
  } finally {
    open.close()
  }
}

/** The spaces of a piece that a part is sent to. */
const sentTo = ({ spaces, parts }: PreparedPiece): PreparedPiece['spaces'] =>
  spaces.filter(({ name }) => parts.some(({ played }) => played.part.sends.has(name)))

/** What is made only for whoever asks how a piece is heard: what its effects over the whole give back, and when its spaces do. */
export interface Beside {
  readonly ways?: readonly Asked[]
  readonly knocks?: ReadonlyMap<string, Knock>
}

/** Makes what is asked for, and hands back what was made. */
export interface Maker {
  readonly make: (asked: readonly Asked[]) => Promise<void>
  readonly made: Made
}

/** The parts of a piece made into sound, heard, and set in its mix. What is `beside` them is made while they are tried. */
export async function soundingParts(
  prepared: PreparedPiece,
  { make, made }: Maker,
  run: JobRun,
  { ways = [], knocks }: Beside = {},
): Promise<SoundingPart[]> {
  await make(prepared.parts.flatMap(({ work }) => work))
  const sounding = madeInto(prepared, made)
  const groups = await groupTrials(prepared, sounding, run)
  await make([
    ...sounding.flatMap(({ trials }) => [...trials.values()]),
    ...groups.flatMap((group) => group.ways),
    ...ways,
    ...(knocks?.values() ?? []),
  ])
  return setInMix(prepared, sounding, groups, made, knocks)
}

/** Tells how far a render is, by the frames that are made of those it needs: the parts, then their trials, then the mix, which is finished at last. */
function progressOf(
  { parts, groups, courses, timeline, sampleRate }: PreparedPiece,
  { ways: whole = [], knocks }: Beside,
  width: number,
  onProgress: RenderPieceOptions['onProgress'],
): {
  missing: (asked: readonly Asked[]) => void
  made: (one: Asked) => void
  mixed: (done: number) => void
  finished: () => void
} {
  const left = new Map<string, number>()
  // The mix takes about as long as a part of its length does, and to finish it can take as long again.
  const mixing = timeline.seconds * sampleRate
  // What is tried is known once the parts are made. Until then it is the most it can be.
  const sends = parts.reduce((sum, { played }) => sum + played.part.sends.size, 0)
  const ways = groups
    .filter(({ effects }) => effects.length > 0)
    .reduce((sum, group) => sum + waysOf(group, courses).ways.length, 0)
  const beside = [...whole, ...(knocks?.values() ?? [])].reduce(
    (sum, { frames }) => sum + frames,
    0,
  )
  let trials = (sends * TRIAL_SEC + ways * GROUP_TRIAL_SEC) * sampleRate + beside
  let all: number | undefined
  const toGo = (mixed: number): number =>
    ([...left.values()].reduce((sum, frames) => sum + frames, 0) + trials) / width +
    mixing * (2 - mixed)
  const tell = (mixed: number): void =>
    onProgress?.({
      done: 1 - toGo(mixed) / (all ?? toGo(0)),
      parts: parts.filter(({ work }) => !work.some(({ key }) => left.has(key))).length,
      of: parts.length,
    })
  return {
    missing: (asked) => {
      if (all !== undefined) trials = 0
      for (const { key, frames } of asked) left.set(key, frames)
      all ??= toGo(0)
    },
    made: ({ key }) => {
      left.delete(key)
      tell(0)
    },
    mixed: tell,
    finished: () => tell(2),
  }
}
