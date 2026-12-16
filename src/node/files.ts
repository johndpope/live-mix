// The package's own files, read where they are on disk.

import { readFile } from 'node:fs/promises'

import { type AssetReader } from '../dsp/assets'

/** Reads a `file:` address from disk, which Node's `fetch` does not. */
export const readFromDisk: AssetReader = (href) =>
  href.startsWith('file:') ? readFile(new URL(href)) : undefined
