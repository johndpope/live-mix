// Files held in memory, and who opens them for the reader of an instrument.
// What is asked for is read and heard as it is on a disk: of a file whose
// samples lie open, a stretch is read from its own bytes alone.

import { openSamples, stretchOf } from '../../decode'
import { hearFile, openFile, type SoundFile } from '../../hear-file'
import { type InstrumentHost, type NamedSound } from '../../instrument-host'
import { SoundLibrary } from '../../library'
import { type LibrarySound, type SoundStretch } from '../../types'
import { madePlace } from '../made-sounds'

/** As much of a file as is read to learn where its samples lie. */
const HEAD = 4096

export interface HeldFiles extends InstrumentHost {
  readonly library: SoundLibrary
  /** What was asked for, in order. */
  readonly asked: readonly { readonly named: NamedSound; readonly stretch?: SoundStretch }[]
  /** The samples of a sound, read again from where it lies. */
  samplesOf(id: string): readonly Float32Array[]
}

/** Opens what lies under a path, and for a path that leads nowhere answers that it is not there. */
export function heldFiles(files: Readonly<Record<string, Uint8Array>>): HeldFiles {
  const library = new SoundLibrary()
  const asked: { named: NamedSound; stretch?: SoundStretch }[] = []
  const fileOf = (path: string, stretch?: SoundStretch): SoundFile => {
    const bytes = files[path]
    const open = stretch && openSamples(bytes.subarray(0, HEAD), bytes.length)
    if (!stretch || !open) return { bytes, maxSeconds: 60, stretch }
    const { at, bytes: size, file } = stretchOf(open, stretch)
    return { bytes: bytes.slice(at, at + size), maxSeconds: 60, samples: file }
  }
  return {
    library,
    asked,
    include: () => Promise.resolve(undefined),
    sound: (named, stretch) => {
      asked.push({ named, ...(stretch && { stretch: { from: stretch.from, to: stretch.to } }) })
      const path = [named.beside, named.whole].find(
        (one) => one !== undefined && Object.hasOwn(files, one),
      )
      if (path === undefined) return Promise.resolve(undefined)
      const found = hearFile(fileOf(path, stretch))
      if ('unread' in found) throw new Error(found.said)
      const place = madePlace(path, stretch && { stretch: { from: stretch.from, to: stretch.to } })
      library.put({ ...found, place, name: stretch?.name })
      return Promise.resolve(library.get(found.id) as LibrarySound)
    },
    samplesOf: (id) => {
      const [place] = library.get(id)?.places ?? []
      const opened = openFile(fileOf(place.path, place.stretch))
      if ('unread' in opened) throw new Error(opened.said)
      return opened.audio.channels
    },
  }
}
