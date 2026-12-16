/**
 * `@kieranklaassen/live-mix/node` — what the engine needs of Node: its own
 * files read from disk, threads to render on, the folders that a person keeps
 * sounds in, and all that the tools of `./headless` stand on at a computer.
 *
 * Importing it is enough for the first: `renderPatch`, `bounceScore` and every
 * other entry then find the library's modules on disk. Nothing else starts
 * until it is asked for.
 *
 * @module live-mix/node
 */

import { setAssetReader } from '../dsp/assets'
import { readFromDisk } from './files'

export { type NodeHost, nodeHost, type NodeHostOptions } from './host'
export {
  DiskLibrary,
  type FolderState,
  type FoundOnDisk,
  type LibraryOptions,
  type ScanRun,
} from './library/disk-library'
export { type Missing } from './library/play'
export { type ScanProgress } from './library/scan'
export {
  type PassedExample,
  type PassedFiles,
  type PassedWhy,
  type ScanReport,
} from './library/scan-report'
export { type McpOptions, type McpStreams, serveStdio } from './mcp'
export { Pool, type PoolOptions } from './pool'

setAssetReader(readFromDisk)
