/**
 * `@kieranklaassen/live-mix/headless` — the engine with no browser: a score
 * or a patch to samples, the same ones every time, on the thread that asks.
 *
 * Nothing here needs Node either. In Node, import
 * `@kieranklaassen/live-mix/node` as well: it reads the library's own files
 * from disk, where `fetch` cannot.
 *
 * @module live-mix/headless
 */

export {
  asAudioContext,
  HeadlessBuffer,
  HeadlessContext,
  type HeadlessContextOptions,
} from './context'
export { inline, type JobRun, type Jobs, type PatchJob, type Workers } from './jobs'
export {
  bounceScore,
  headlessContext,
  seededDevices,
  type BounceScoreOptions,
  type HeadlessRenderOptions,
} from './render'
