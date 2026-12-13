// Work that can be done on a thread of its own: each job has a name, takes
// plain data and gives plain data back. Here the calling thread does them.
// `@kieranklaassen/live-mix/node` has threads that do the same jobs.

import { type Patch } from '../core/devices/patch'
import { type PlanarAudio } from '../core/render/encode'
import { renderPatch, type RenderPatchOptions } from '../dsp/patch-render'

/** How a job is done: when to end it early, and how long it keeps the thread at a time. */
export type JobRun = Pick<RenderPatchOptions, 'signal' | 'sliceMs'>

/** A patch and how to play it: what `renderPatch` takes, but for what cannot go to another thread. */
export interface PatchJob extends Omit<RenderPatchOptions, keyof JobRun | 'describe' | 'compile'> {
  patch: Patch
}

export const JOBS = {
  /** Renders a patch. */
  patch: ({ patch, ...options }: PatchJob, run: JobRun): Promise<PlanarAudio> =>
    renderPatch(patch, { ...options, ...run }),
}

export type Jobs = typeof JOBS

/** Who does the jobs. */
export interface Workers {
  /** How many jobs are done at once. */
  readonly width: number
  run<Name extends keyof Jobs>(
    name: Name,
    input: Parameters<Jobs[Name]>[0],
    run?: JobRun,
  ): ReturnType<Jobs[Name]>
}

/** The calling thread, which is given back every few milliseconds while it works. */
export const inline: Workers = {
  width: 1,
  run: (name, input, run = {}) => JOBS[name](input, run) as ReturnType<Jobs[typeof name]>,
}
