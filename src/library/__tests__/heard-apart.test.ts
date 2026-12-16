// Groups of an .exs file that lie on keys where what plays the instrument has
// nothing: a string that goes on from there, or chords and taps that were laid
// there to be at hand. Nothing in the file tells which, so what is heard does. The
// recordings are made here, and are heard as those of a person are.

import { describe, expect, it } from 'vitest'

import { soundId } from '../entry'
import { parseExs } from '../formats/exs'
import { hearSound } from '../hear'
import { readInstrumentFile } from '../instrument-file'
import { type LibraryInstrument, type LibrarySound } from '../types'
import { type ExsGroup, type ExsZone, exsFile } from './fixtures/exs-writer'
import {
  dying,
  harmonics,
  hertz,
  laid,
  noise,
  type Partial,
  RATE,
  shaped,
  tone,
} from './fixtures/made-audio'
import { madeSound } from './made-sounds'

/** A string that is struck and rings for a second. */
const struck = (note: number, partials: readonly Partial[] = harmonics(1, 4)): Float32Array =>
  shaped(tone(1, hertz(note), partials), dying(1.5))

/** A recording as the library has it once it was listened to. */
function heardIn(path: string, samples: Float32Array): LibrarySound {
  const heard = hearSound([samples], RATE)
  return { ...madeSound(path, { seconds: heard.seconds, heard }), id: soundId([samples], RATE) }
}

/** Where the zones of an instrument lie: the root, and the lowest and the highest key. */
const placed = ({ zones }: LibraryInstrument) =>
  zones.map(({ rootNote, lowNote, highNote }) => [rootNote, lowNote, highNote])

describe('the groups of an .exs file', () => {
  it('are named where they lie apart: chosen another way than the most, on keys that those leave out', () => {
    const groups = [
      { name: 'Fingers', controller: 1, range: [0, 79], articulation: 1 },
      { name: 'Higher', controller: 2, range: [0, 127], articulation: 1 },
      // No controller chooses these.
      { name: 'Strums', range: [0, 0], articulation: 1 },
      { name: 'Taps', controller: 1, range: [0, 60], articulation: 1, variant: 7 },
      { name: 'Slides', controller: 1, range: [0, 79], articulation: 2 },
      { name: 'Creaks', controller: 1, range: [64, 127], articulation: 1 },
      // It is no way of playing, and sounds along with the others.
      { name: 'Breath', controller: 1, range: [0, 79] },
    ] as const
    const at = (group: number, first: number, last: number) =>
      ({ name: groups[group].name, group, keys: [first, last] }) as const
    const zones = [
      ...[at(0, 40, 59), at(0, 60, 80), at(1, 81, 84), at(2, 20, 40), at(3, 70, 100)],
      ...[at(4, 50, 110), at(5, 60, 120), at(6, 81, 88), { name: 'none', keys: [10, 19] as const }],
    ]
    const samples = [{ folder: '/Sounds', file: '0.wav' }]
    const read = (zones: readonly ExsZone[], all: readonly ExsGroup[] = groups) =>
      parseExs(exsFile({ groups: all, samples, zones }), 'Blue').map.zones
    const lies = read(zones).map(({ name, loKey, hiKey, apart }) => [name, loKey, hiKey, apart])
    expect(lies).toEqual([
      ['Fingers', 40, 59, undefined],
      ['Fingers', 60, 80, undefined],
      ['Higher', 81, 84, undefined],
      // It has one key with the fingers, and twenty by itself.
      ['Strums', 20, 40, 'Strums'],
      // Of ways of playing the first is taken before of strings the first.
      ['Taps', 89, 100, 'Taps'],
      ['Slides', 101, 110, 'Slides'],
      ['Creaks', 111, 120, 'Creaks'],
      // It has as many keys with what plays the most as without it.
      ['Breath', 81, 88, undefined],
      ['none', 10, 19, ''],
    ])
    // Of two that play as many keys it is the lower one that the instrument is played by.
    const even = read([at(0, 40, 49), at(3, 50, 59)])
    expect(even.map(({ apart }) => apart)).toEqual([undefined, 'Taps'])
    // A key on which two are chosen the same way is one key.
    const twice = { name: 'two', group: groups.length, keys: [40, 49] } as const
    const more = read([at(0, 40, 49), twice, at(3, 50, 64)], [...groups, groups[0]])
    expect(more.map(({ apart }) => apart)).toEqual(['Fingers', 'Fingers', undefined])
  })
})

describe('a group of an .exs file that lies apart from what the instrument is played by', () => {
  type Laid = readonly [group: number, sound: LibrarySound, root: number, low: number, high: number]
  async function sampled(groups: readonly ExsGroup[], zones: readonly Laid[]) {
    const file = exsFile({
      groups,
      samples: zones.map((_, i) => ({ folder: '/Sounds', file: `${i}.wav` })),
      zones: zones.map(([group, , root, low, high], sample) => {
        return { group, sample, root, keys: [low, high] as const }
      }),
    })
    const host = {
      include: () => Promise.resolve(undefined),
      sound: ({ name }: { name: string }) => Promise.resolve(zones[parseInt(name, 10)][1]),
    }
    const made = await readInstrumentFile(file, 'exs', host, 'Blue')
    if (!('zones' in made)) throw new Error(JSON.stringify(made))
    return made
  }

  const FINGERS: ExsGroup = { name: 'Fingers', controller: 1, range: [0, 79], articulation: 1 }
  /** No controller chooses them: they lie there to be at hand. */
  const STRUMS: ExsGroup = { name: 'Strums', range: [0, 0], articulation: 1 }
  const TAPS: ExsGroup = { ...FINGERS, name: 'Taps', range: [0, 60], variant: 7 }
  const string = (note: number, partials?: readonly Partial[]) =>
    heardIn(`${note}.wav`, struck(note, partials))
  /** All the strings at once. */
  const strum = (...notes: number[]) =>
    heardIn(
      `${notes[0]}.wav`,
      laid(
        1,
        notes.map((note) => [0, struck(note), 0.3] as const),
      ),
    )
  const [E, A, D] = [strum(40, 47, 52, 56), strum(45, 52, 57, 61), strum(50, 57, 62, 66)]
  const [a, d, g, b] = [45, 50, 55, 59].map((note) => string(note))
  const NOTES: readonly Laid[] = [
    ...([[0, a, 45, 43, 47] as const, [0, d, 50, 48, 52] as const] as const),
    ...([[0, g, 55, 53, 57] as const, [0, b, 59, 58, 70] as const] as const),
  ]
  const LEFT = 'Left out, since what is heard there is not the note of the key:'

  it('is left out where that has chords, or the notes of other keys', async () => {
    const groups = [FINGERS, STRUMS, TAPS]
    const zones: readonly Laid[] = [
      ...NOTES,
      ...([[1, E, 28, 26, 30] as const, [1, A, 33, 31, 36] as const] as const),
      // Of this chord one note was heard, an octave over its key, which says nothing.
      [1, string(52), 40, 37, 42],
      // Two of the notes once more, four octaves further up.
      ...([[2, a, 93, 90, 95] as const, [2, d, 98, 96, 100] as const] as const),
      // And one that is in no group.
      [-1, D, 20, 18, 22],
    ]
    const guitar = await sampled(groups, zones)
    expect(placed(guitar)).toEqual(NOTES.map(([, , ...where]) => where))
    expect([guitar.lowNote, guitar.highNote]).toEqual([43, 70])
    expect(guitar.notes).toEqual([`${LEFT} "Strums", "Taps", 1 zone in no named group.`])
    // It is the one that its file makes, also for who knows it from before.
    const unheard = zones.map(([group, sound, ...where]): Laid => {
      return [group, { ...sound, heard: { ...sound.heard, pitch: null } }, ...where]
    })
    const all = await sampled(groups, unheard)
    expect(all.zones).toHaveLength(zones.length)
    expect(guitar.id).toBe(all.id)
  })

  it('is left out also where octaves are laid over the notes of the rest', async () => {
    const octaves = [12, 24].flatMap((up) =>
      NOTES.map(([group, , ...where]): Laid => [group, string(where[0] + up), ...where]),
    )
    const zones = [...NOTES, ...octaves]
    const guitar = await sampled([FINGERS, STRUMS], [...zones, [1, E, 28, 26, 30]])
    expect(placed(guitar)).toEqual(zones.map(([, , ...where]) => where))
    expect(guitar.notes).toEqual([`${LEFT} "Strums".`])
  })

  it('stays where that has its notes, as each string of a guitar does', async () => {
    const strings = [1, 2, 3].map((variant) => ({ ...FINGERS, name: `${variant}`, variant }))
    const guitar = await sampled(strings, [
      [0, string(64), 64, 64, 76],
      [1, b, 59, 59, 68],
      [2, g, 55, 55, 63],
    ])
    expect(placed(guitar)).toEqual([
      [64, 64, 76],
      [59, 59, 63],
      [55, 55, 58],
    ])
    expect(guitar.notes).toEqual([])
  })

  it('stays where its low notes have hardly anything of themselves, and are heard an octave up', async () => {
    const partials: readonly Partial[] = [
      ...([[1, 0.02] as const, [2, 1] as const, [3, 0.02] as const] as const),
      ...([[4, 0.5] as const, [6, 0.3] as const] as const),
    ]
    const [low, lower] = [string(33, partials), string(28, partials)]
    expect(
      [low.heard.pitch?.value, lower.heard.pitch?.value].map((x) => Math.round(x ?? 0)),
    ).toEqual([45, 40])
    const groups = [FINGERS, { ...FINGERS, name: 'Thumb', articulation: 2 }]
    const where: readonly Laid[] = [
      [1, low, 33, 31, 40],
      [1, lower, 28, 20, 30],
    ]
    expect((await sampled(groups, [...NOTES, ...where])).zones).toHaveLength(6)
  })

  /** A string that a hand holds down, with no note in it. */
  const thud = (note: number): Laid => {
    const sound = heardIn(`${note}.wav`, shaped(noise(0.3, 0.5, note), dying(0.2)))
    return [1, sound, note, note - 2, note + 2]
  }

  it.each([
    ['one octave over the key says nothing for it', [12, 31]],
    ['two octaves over the key are another note', [24]],
  ])('is left out where hardly a chord of it is heard, and that as a note: %s', async (_, offs) => {
    const strums = offs.map((off, i): Laid => {
      const root = [28, 16][i]
      return [1, string(root + off), root, root - 2, root + 2]
    })
    const guitar = await sampled([FINGERS, STRUMS], [...NOTES, ...strums, thud(33), thud(22)])
    expect(placed(guitar)).toEqual(NOTES.map(([, , ...where]) => where))
    expect(guitar.notes).toEqual([`${LEFT} "Strums".`])
  })

  it('stays where nothing can be heard in it, as in strings that a hand holds down', async () => {
    const thuds = [28, 33, 38].map(thud)
    expect(thuds.map(([, { heard }]) => [heard.pitch, heard.key])).toEqual(
      thuds.map(() => [null, null]),
    )
    const guitar = await sampled([FINGERS, STRUMS], [...NOTES, ...thuds])
    expect(placed(guitar)).toEqual([...NOTES, ...thuds].map(([, , ...where]) => where))
    expect(guitar.notes).toEqual([])
  })

  it('stays where a note of it is heard, and others of it as several notes, as low ones can be', async () => {
    // The partials of a stiff string lie further apart the higher they are, and the lowest can be hardly there.
    const stiff = (from: number): Partial[] =>
      harmonics(from, 24).map(([k, gain]) => [k * Math.sqrt(1 + 0.0002 * k * k), gain])
    const lows = [3, 3, 2].map((from, i): Laid => {
      const root = 23 + 2 * i
      return [1, string(root, stiff(from)), root, root - 1, root]
    })
    expect(lows.map(([, { heard }]) => [heard.pitch !== null, heard.key !== null])).toEqual([
      ...[[false, true] as const, [false, true] as const, [true, false] as const],
    ])
    const groups = [FINGERS, { ...FINGERS, name: 'Fifth string', variant: 5 }]
    const bass = await sampled(groups, [...NOTES, ...lows])
    expect(placed(bass)).toEqual([...NOTES, ...lows].map(([, , ...where]) => where))
    expect(bass.notes).toEqual([])
  })

  it('stays where as many are at their notes as at others, and not where fewer are', async () => {
    const groups = [FINGERS, STRUMS]
    const half: readonly Laid[] = [
      [1, string(40), 40, 38, 42],
      [1, string(52), 33, 31, 37],
    ]
    expect((await sampled(groups, [...NOTES, ...half])).notes).toEqual([])
    const less = await sampled(groups, [...NOTES, ...half, [1, string(57), 28, 26, 30]])
    expect(placed(less)).toEqual(NOTES.map(([, , ...where]) => where))
    expect(less.notes).toEqual([`${LEFT} "Strums".`])
  })

  it('stays where nothing else is at its notes either, as with the drums of a kit', async () => {
    const hiss = (seed: number) => heardIn('h.wav', shaped(noise(0.5, 0.5, seed), dying(0.3)))
    const kit = await sampled(
      [FINGERS, TAPS],
      [
        [0, hiss(1), 36, 36, 37],
        [0, hiss(2), 38, 38, 40],
        [1, g, 42, 42, 43],
      ],
    )
    expect(kit.zones).toHaveLength(3)
    expect(kit.notes).toEqual([])
  })

  it('is held against how far from its roots the rest sounds, and moves with it', async () => {
    const octaveUp = NOTES.map(([group, sound, root, low, high]): Laid => {
      return [group, sound, root + 12, low + 12, high + 12]
    })
    const guitar = await sampled(
      [FINGERS, { ...FINGERS, name: 'Thumb', articulation: 2 }, STRUMS],
      [...octaveUp, [1, string(40), 52, 50, 54], [2, E, 40, 38, 42]],
    )
    expect(placed(guitar)).toEqual([...NOTES.map(([, , ...where]) => where), [40, 38, 42]])
    expect(guitar.notes).toEqual([
      expect.stringMatching(/^Its recordings sound an octave under .* moved down an octave/),
      `${LEFT} "Strums".`,
    ])
  })

  it('is not told of where its recordings are not there', async () => {
    const zones: readonly Laid[] = [...NOTES, [1, E, 28, 26, 30]]
    const file = exsFile({
      groups: [FINGERS, STRUMS],
      samples: zones.map((_, i) => ({ folder: '/Sounds', file: `${i}.wav` })),
      zones: zones.map(([group, , root, low, high], sample) => {
        return { group, sample, root, keys: [low, high] as const }
      }),
    })
    const host = {
      include: () => Promise.resolve(undefined),
      sound: ({ name }: { name: string }) => Promise.resolve(NOTES.at(parseInt(name, 10))?.[1]),
    }
    const made = await readInstrumentFile(file, 'exs', host, 'Blue')
    expect(made).toMatchObject({ notes: ['1 of its 5 sounds was not found: "4.wav".'] })
  })
})
