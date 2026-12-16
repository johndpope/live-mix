// Instruments that are at their notes as their files have them, though what is
// heard in their recordings seems to say otherwise: a hearing takes a kettledrum
// for a note an octave under its own, and a low string for one an octave over it,
// and a maker lays an octave over a note on purpose. These stay where they are.

import { describe, expect, it } from 'vitest'

import { soundId } from '../entry'
import { hearSound } from '../hear'
import { readInstrumentFile } from '../instrument-file'
import { type LibraryInstrument, type LibrarySound } from '../types'
import { exsFile } from './fixtures/exs-writer'
import {
  dying,
  harmonics,
  hertz,
  noise,
  type Partial,
  RATE,
  shaped,
  tone,
} from './fixtures/made-audio'
import { madeSound } from './made-sounds'

/** Something that is struck and rings for a second. */
const struck = (note: number, partials: readonly Partial[] = harmonics(1, 4)): Float32Array =>
  shaped(tone(1, hertz(note), partials), dying(1.5))

/** A recording as the library has it once it was listened to. */
function heardIn(path: string, samples: Float32Array): LibrarySound {
  const heard = hearSound([samples], RATE)
  return { ...madeSound(path, { seconds: heard.seconds, heard }), id: soundId([samples], RATE) }
}

/** A recording, the root its file gives it, and its keys from the lowest to the highest. */
type Laid = readonly [sound: LibrarySound, root: number, low: number, high: number]

async function read(zones: readonly Laid[], name = 'Blue'): Promise<LibraryInstrument> {
  const file = exsFile({
    samples: zones.map((_, i) => ({ folder: '/Sounds', file: `${i}.wav` })),
    zones: zones.map(([, root, low, high], sample) => ({ sample, root, keys: [low, high] })),
  })
  const host = {
    include: () => Promise.resolve(undefined),
    sound: ({ name }: { name: string }) => Promise.resolve(zones[parseInt(name, 10)][0]),
  }
  const made = await readInstrumentFile(file, 'exs', host, name)
  if (!('zones' in made)) throw new Error(JSON.stringify(made))
  return made
}

const rootsOf = ({ zones }: LibraryInstrument): number[] => zones.map(({ rootNote }) => rootNote)
/** What a sound is that nobody has called anything, and that was taken for nothing. */
const UNKNOWN: LibrarySound['family'] = { value: 'synth', from: 'sound', sure: 0.1 }
/** How far over its root each of some recordings was surely heard. */
const offs = (zones: readonly Laid[]): (number | null)[] =>
  zones.map(([{ heard }, root]) =>
    heard.pitch && heard.pitch.sure >= 0.6 ? Math.round(heard.pitch.value - root) : null,
  )
/** Recordings side by side, each for the keys from its own to the next one. */
const side = (roots: readonly number[], soundAt: (root: number, i: number) => LibrarySound) =>
  roots.map((root, i): Laid => [soundAt(root, i), root, root, (roots[i + 1] ?? root + 4) - 1])

describe('an instrument that is at its notes, though something else is heard', () => {
  // The ways in which a skin moves over a kettle, by how often each does.
  const skin: readonly Partial[] = [
    ...([[1, 0.5] as const, [1.5, 0.35] as const, [1.98, 0.25] as const] as const),
    ...([[2.44, 0.17] as const, [2.89, 0.1] as const] as const),
  ]
  const drum = (note: number): LibrarySound => heardIn(`Tom ${note}.wav`, struck(note, skin))

  // Over so many keys as the second has, nothing is called a drum by its family any more.
  it.each<[roots: number[], family: string]>([
    [[41, 45, 48, 52], 'percussion'],
    [[33, 38, 43, 48, 53, 58, 63], 'synth'],
  ])(
    'is a set of kettledrums, whose skins ring as a note an octave lower would: %j',
    async (roots, family) => {
      const drums = side(roots, (note) => ({ ...drum(note), family: UNKNOWN }))
      expect(offs(drums)).toEqual(roots.map(() => -12))
      const timpani = await read(drums, 'Blue Timpani')
      expect(timpani.family.value).toBe(family)
      expect(rootsOf(timpani)).toEqual(roots)
      expect(timpani.notes).toEqual([])
    },
  )

  it('is a kit in which most are toms that are played by their notes', async () => {
    const toms = side([45, 50, 55, 60], drum)
    const kick: Laid = [heardIn('Kick.wav', struck(24, [[1, 1]])), 36, 36, 36]
    const snare: Laid = [heardIn('Snare.wav', shaped(noise(0.3), dying(0.2))), 38, 38, 38]
    expect(offs([kick, snare, ...toms])).toEqual([-12, null, -12, -12, -12, -12])
    const kit = await read([kick, snare, ...toms])
    expect(rootsOf(kit)).toEqual([36, 38, 45, 50, 55, 60])
    expect(kit.notes).toEqual([])
  })

  it('is a bass whose low notes have hardly anything of themselves, however many they are', async () => {
    const hollow: readonly Partial[] = [
      ...([[1, 0.02] as const, [2, 1] as const, [3, 0.02] as const] as const),
      ...([[4, 0.5] as const, [6, 0.3] as const] as const),
    ]
    const roots = [28, 31, 34, 37, 40, 43, 46, 49, 52]
    const strings = side(roots, (note, i) =>
      heardIn(`${note}.wav`, struck(note, i < 5 ? hollow : undefined)),
    )
    expect(offs(strings)).toEqual([12, 12, 12, 12, 12, 0, 0, 0, 0])
    const bass = await read(strings, 'Blue Bass')
    expect(rootsOf(bass)).toEqual(roots)
    expect(bass.notes).toEqual([])
  })

  it.each([
    [0, 12, 12],
    [-12, -12, 0],
    [7, 0, 7],
  ])('is one with other notes laid over its own: %i, %i, %i', async (...layers) => {
    // Each key has recordings of its own.
    const roots = [48, 49, 50]
    const zones = layers.flatMap((off) =>
      roots.map((root): Laid => {
        return [heardIn(`${root + off}.wav`, struck(root + off)), root, root, root]
      }),
    )
    const all = await read(zones)
    expect(rootsOf(all)).toEqual(layers.flatMap(() => roots))
    expect(all.notes).toEqual([])
  })

  it('is one recording over all keys, with an octave under it that has one for each few', async () => {
    const one: Laid = [heardIn('a.wav', struck(60)), 60, 0, 127]
    const under = side([40, 47, 54, 61], (note) => heardIn(`${note}.wav`, struck(note - 12)))
    expect(offs(under)).toEqual([-12, -12, -12, -12])
    expect(rootsOf(await read([one, ...under]))).toEqual([60, 40, 47, 54, 61])
    // Without it, they are an octave off.
    expect(rootsOf(await read(under))).toEqual([28, 35, 42, 49])
  })
})
