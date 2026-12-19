// Work that can be done on a thread of its own: each job has a name, takes
// plain data and gives plain data back. Here the calling thread does them.
// `@kieranklaassen/live-mix/node` has threads that do the same jobs.

import { type Patch } from '../core/devices/patch'
import { type PlanarAudio } from '../core/render/encode'
import { renderPatch, type RenderPatchOptions } from '../dsp/patch-render'
import {
  type HeardFile,
  hearFile,
  type OpenedFile,
  openFile,
  type SoundFile,
  type RefusedFile,
} from '../library/hear-file'
import { type Loop } from '../library/instruments/own'
import { type HeldPart, roundIn } from '../library/instruments/round'
import { type Part, type Stroke, strokeIn } from '../library/instruments/stroke'
import { type FoundStrokes, strokesIn } from '../library/instruments/strokes'
import { type Ending } from '../library/instruments/struck'
import { type Beat } from '../library/instruments/sure-snare'
import { type Flaws, flawsIn, type RingJob, rung } from '../library/ringing/ring'
import { type HeardSound } from '../library/types'
import { type RenderedStretch, renderStretch, type StretchJob } from './piece/stretch-job'
import { type MeasureJob, measureSound, type SoundMeasures } from './report/measure'
import { hearTones, type PartTones, type TonesJob } from './report/tones'
import { type ReadJob, readTake } from './sheet/readings'
import { type TakeRead } from './sheet/recorded'
import { strikeKey, type StrikeJob } from './sheet/strikes'
import { type KeyStruck } from './sheet/types'
import { renderSound, type RenderSoundOptions } from './sound/render'
import { type SoundRecipe } from './sound/types'

/** How a job is done: when to end it early, and how long it keeps the thread at a time. */
export type JobRun = Pick<RenderPatchOptions, 'signal' | 'sliceMs'>

/** A patch and how to play it: what `renderPatch` takes, but for what cannot go to another thread. */
export interface PatchJob extends Omit<RenderPatchOptions, keyof JobRun | 'describe' | 'compile'> {
  patch: Patch
}

/** A recipe, and which of its variations is to be made. With the first of them at hand a later one takes half as long. */
export interface SoundJob extends Pick<RenderSoundOptions, 'variation' | 'first' | 'sampleRate'> {
  recipe: SoundRecipe
  /** The recordings in it, each by what a layer of it calls it. */
  recorded?: Readonly<Record<string, PlanarAudio>>
}

/** A recording that somebody played, what was heard of the whole of it, what is known of how its notes end, and of its beat where it is a loop. */
export interface TakeJob {
  audio: PlanarAudio
  heard: HeardSound
  ending?: Ending
  beat?: Beat
}

export const JOBS = {
  /** Renders a patch. */
  patch: ({ patch, ...options }: PatchJob, run: JobRun): Promise<PlanarAudio> =>
    renderPatch(patch, { ...options, ...run }),
  /** Renders a stretch of a part, with all its effects, and hears it. */
  stretch: (job: StretchJob, run: JobRun): Promise<RenderedStretch> => renderStretch(job, run),
  /** Renders a sound from its recipe. */
  sound: ({ recipe, recorded = {}, ...options }: SoundJob, run: JobRun): Promise<PlanarAudio> =>
    renderSound(recipe, {
      ...{ ...options, ...run },
      sounds: (reference) => (Object.hasOwn(recorded, reference) ? recorded[reference] : undefined),
    }),
  /** Reads a sound file and hears what is in it. */
  hear: (job: SoundFile): Promise<HeardFile | RefusedFile> => Promise.resolve(hearFile(job)),
  /** Reads a sound file for its samples. */
  open: (job: SoundFile): Promise<OpenedFile | RefusedFile> => Promise.resolve(openFile(job)),
  /** Finds out whether a recording stops while it rings, or has a hole in it. */
  flaws: (audio: PlanarAudio): Promise<Flaws> => Promise.resolve(flawsIn(audio)),
  /** Mends one of those. */
  ring: (job: RingJob): Promise<PlanarAudio> => Promise.resolve(rung(job)),
  /** Measures a stroke of a recording for the instrument it goes into. */
  stroke: ({ channels, sampleRate, ...part }: PlanarAudio & Part): Promise<Stroke> =>
    Promise.resolve(strokeIn(channels, sampleRate, part)),
  /** Finds the stretch that a held note can go round in, where there is one. */
  round: ({ channels, sampleRate, ...held }: PlanarAudio & HeldPart): Promise<Loop | undefined> =>
    Promise.resolve(roundIn(channels, sampleRate, held)),
  /** Finds the strokes of a recording that an instrument can be made of. */
  strokes: ({ audio, heard, ending, beat }: TakeJob): Promise<FoundStrokes> =>
    Promise.resolve(strokesIn(audio, heard, ending, beat)),
  /** Reads what a take of a recording plays. */
  read: (job: ReadJob): Promise<TakeRead> => Promise.resolve(readTake(job)),
  /** Strikes a key of an instrument and hears what it sounds. */
  strike: (job: StrikeJob, run: JobRun): Promise<KeyStruck> => strikeKey(job, run),
  /** Measures a finished sound for its report. */
  measure: (job: MeasureJob): Promise<SoundMeasures> => Promise.resolve(measureSound(job)),
  /** Hears which tones sound in a part of a finished piece. */
  tones: (job: TonesJob): Promise<PartTones> => Promise.resolve(hearTones(job)),
}

export type Jobs = typeof JOBS

/** How a job is given out. */
export interface JobAsked extends JobRun {
  /** Samples of its input that whoever asks has no more use for. A thread takes them over, and they are gone here: all others are copied. */
  readonly gives?: readonly Float32Array[]
}

/** Who does the jobs. */
export interface Workers {
  /** How many jobs are done at once. */
  readonly width: number
  run<Name extends keyof Jobs>(
    name: Name,
    input: Parameters<Jobs[Name]>[0],
    asked?: JobAsked,
  ): ReturnType<Jobs[Name]>
}

/** The calling thread, which is given back every few milliseconds while it works. */
export const inline: Workers = {
  width: 1,
  run: (name, input, run = {}) => {
    // Each job takes its own input, which the name has settled.
    const job = JOBS[name] as (input: unknown, run: JobRun) => unknown
    return job(input, run) as ReturnType<Jobs[typeof name]>
  },
}
