// What a library on disk costs when it has thousands of sounds. Whoever has one names twenty
// folders, and each answer asks how much there is in all of them, and what of it an older
// version has read. So the sounds are gone through once for all the folders, and not again
// until something changes. Nor does a second search read what the first has read already.

import { describe, expect, it } from 'vitest'
import { madeFile, madePlace } from '../../library/__tests__/made-sounds'
import { HEARING_VERSION } from '../../library/hear/index'
import { SoundLibrary } from '../../library/library'
import { olderIn } from '../library/older'
import { searchFinal } from '../library/scan-answers'
import { countsIn } from '../library/scan-report'

const FOLDERS = Array.from({ length: 20 }, (_, i) => `f${i + 1}`)
const NO_FILES: ReadonlyMap<string, never> = new Map<string, never>()

/** A library with two sounds in each folder, a kick that this version has read and a loop that an older one has. */
function library(): SoundLibrary {
  const made = new SoundLibrary()
  for (const [i, folder] of FOLDERS.entries()) {
    const kick = madeFile('Kick.wav', { number: 2 * i, heard: { version: HEARING_VERSION } })
    const loop = madeFile('Drum Loop.wav', {
      ...{ number: 2 * i + 1, seconds: 8 },
      heard: { version: HEARING_VERSION - 1, loop: { value: true, sure: 0.9 } },
    })
    for (const found of [kick, loop]) made.put({ ...found, place: { ...found.place, folder } })
  }
  return made
}

/** The same library, which counts how often somebody looks where a sound lies, and what it is called. */
function watched(its: SoundLibrary) {
  const count = { looks: 0, names: 0 }
  const sounds = its.sounds().map((sound) => ({
    ...sound,
    get places() {
      count.looks += 1
      return sound.places
    },
    get name() {
      count.names += 1
      return sound.name
    },
  }))
  const seen = Object.assign(Object.create(its) as SoundLibrary, { sounds: () => sounds })
  return { its: seen, looks: () => count.looks, names: () => count.names }
}

describe('how much there is in the folders of a library', () => {
  it('is counted for all of them by going through the sounds once', () => {
    const one = watched(library())
    countsIn(one.its, FOLDERS[0])
    const all = watched(library())
    for (const folder of FOLDERS) expect(countsIn(all.its, folder).sounds).toBe(2)
    expect(one.looks()).toBeGreaterThan(0)
    expect(all.looks()).toBe(one.looks())
  })

  it('is told of the older hearing in the same way', () => {
    const one = watched(library())
    olderIn(one.its, { id: FOLDERS[0], instrumentFiles: NO_FILES }, 2)
    const all = watched(library())
    for (const id of FOLDERS) {
      expect(olderIn(all.its, { id, instrumentFiles: NO_FILES }, 2)?.files).toBe(1)
    }
    expect(one.looks()).toBeGreaterThan(0)
    expect(all.looks()).toBe(one.looks())
  })

  it('is what it is now as soon as something has changed', () => {
    const its = library()
    const [first, second] = FOLDERS
    const before = { sounds: 2, loops: 1, families: { kick: 1, beat: 1 }, instruments: 0, away: 0 }
    expect(countsIn(its, first)).toEqual(before)

    const place = madePlace('Snare.wav', { folder: first })
    its.put({ ...madeFile('Snare.wav', { number: 99, seconds: 0.4 }), place })
    expect(countsIn(its, first)).toEqual({
      ...{ ...before, sounds: 3 },
      families: { kick: 1, beat: 1, snare: 1 },
    })
    expect(olderIn(its, { id: first, instrumentFiles: NO_FILES }, 1)?.files).toBe(2)

    its.gone(first)
    expect(countsIn(its, first)).toMatchObject({ sounds: 0, loops: 0, families: {}, away: 3 })
    expect(olderIn(its, { id: first, instrumentFiles: NO_FILES }, 1)).toBeUndefined()
    expect(countsIn(its, second)).toEqual(before)
  })
})

describe('a second search in a library on disk', () => {
  it('reads no names that it does not tell, once the first has put them in order', () => {
    const { its, names } = watched(library())
    const search = () => searchFinal(its, [], { text: 'kick', family: 'kick', limit: 1 }).hits
    expect(search()).toHaveLength(1)
    const first = names()
    expect(search()).toHaveLength(1)
    // Each of the sounds is read by its name when the names are put in order.
    expect(first).toBeGreaterThanOrEqual(its.sounds().length)
    expect(names() - first).toBeLessThan(its.sounds().length)
  })
})
