/**
 * `@kieranklaassen/live-mix/node` — what the engine needs of Node: its own
 * files read from disk, and threads to render on.
 *
 * Importing it is enough for the first: `renderPatch`, `bounceScore` and every
 * other entry then find the library's modules on disk. Nothing else starts
 * until it is asked for.
 *
 * @module live-mix/node
 */

import { setAssetReader } from '../dsp/assets'
import { readFromDisk } from './files'

export { Pool, type PoolOptions } from './pool'

setAssetReader(readFromDisk)
