// Where a sample of a rack lay when the rack was saved. Live writes down its
// path from the preset, from the top of a pack or from the person's own
// library, and beside that the whole of it.

import { type NamedSound } from '../instrument-host'
import { type RackFile, type RackSample } from './rack-shape'

/** What the path of a file is counted from, by the numbers that Live has for it. */
const FROM = { preset: 1, pack: 5, library: 6, program: 7 } as const

/** A sample by all that its rack says of it, or undefined where it names none. */
export function soundOf({ SampleRef: reference }: RackSample): NamedSound | undefined {
  const {
    FileRef: file,
    DefaultDuration: frames = 0,
    DefaultSampleRate: rate = 0,
  } = reference ?? {}
  const [path, whole] = file ? [pathOf(file), wholeOf(file)] : []
  const { Name: called = '' } = file ?? {}
  const name = called === '' ? (path ?? whole ?? '').split('/').at(-1) : called
  if (!file || !name) return undefined
  const { RelativePathType: from, SearchHint: hint } = file
  const pack = packOf(file, path, whole)
  // Some presets have their samples beside them and count them from the library all the same.
  const isBeside = from === FROM.preset || from === FROM.library
  const isWithin = from === FROM.pack || from === FROM.library || from === FROM.program
  return {
    name,
    ...(isBeside && path && { beside: path }),
    ...(isWithin && path && { within: path }),
    ...(pack && { pack }),
    ...(whole && { whole }),
    ...((hint?.FileSize ?? 0) > 0 && { bytes: hint?.FileSize }),
    ...(frames > 0 && { frames }),
    ...(rate > 0 && { sampleRate: rate }),
  }
}

/** What the pack of a sample is called. Where its rack does not say, that is the folder its path is counted from. */
function packOf(
  { RelativePathType: from, LivePackName: called }: RackFile,
  path?: string,
  whole?: string,
): string | undefined {
  if (called) return called
  if (from !== FROM.pack || !path || !whole?.endsWith(`/${path}`)) return undefined
  return whole
    .slice(0, -1 - path.length)
    .split('/')
    .at(-1)
}

/** The path from where it is counted. A folder with no name is the one above. */
function pathOf({ RelativePath: path, Name: name }: RackFile): string | undefined {
  if (path?.Value) return path.Value
  if (!path || !name) return undefined
  return [...(path.RelativePathElement ?? []).map((folder) => folder || '..'), name].join('/')
}

function wholeOf({ Path: path, SearchHint: hint, Name: name }: RackFile): string | undefined {
  if (path) return path
  const folders = hint?.PathHint?.RelativePathElement ?? []
  return folders.length > 0 && name ? `/${[...folders, name].join('/')}` : undefined
}
