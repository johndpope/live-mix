// Instruments whose recordings sound at other notes than their file has them at,
// as one does that was put on the keys by ear. The recordings are made here, so
// that their notes are known, and they are heard as those of a person are.

import { describe, expect, it } from 'vitest'

import { soundId } from '../entry'
import { hearSound } from '../hear'
import { readInstrumentFile } from '../instrument-file'
import { type Correction, type LibraryInstrument, type LibrarySound } from '../types'
import { dying, harmonics, hertz, laid, noise, RATE, shaped, tone } from './fixtures/made-audio'
import { madeSound } from './made-sounds'

/** A string that is struck and rings for a second, or what has other partials than one. */
const struck = (note: number, partials = harmonics(1, 4)): Float32Array =>
  shaped(tone(1, hertz(note), partials), dying(1.5))

/** A recording as the library has it once it was listened to. */
function heardIn(path: string, samples: Float32Array, corrections: Correction[] = []) {
  const heard = hearSound([samples], RATE)
  const sound = madeSound(path, { seconds: heard.seconds, heard, corrections })
  return { ...sound, id: soundId([samples], RATE) }
}

/** The instrument that an sfz file makes of some recordings, the first of them `0.wav`. */
async function read(
  recordings: readonly LibrarySound[],
  regions: readonly string[],
  name = 'Blue',
): Promise<LibraryInstrument> {
  const text = regions.map((region, i) =>
    region.includes('sample=') ? `<region> ${region}` : `<region> sample=${i}.wav ${region}`,
  )
  const host = {
    include: () => Promise.resolve(undefined),
    sound: ({ name }: { name: string }) => Promise.resolve(recordings[parseInt(name, 10)]),
  }
  const made = await readInstrumentFile(text.join('\n'), 'sfz', host, name)
  if (!('zones' in made)) throw new Error(JSON.stringify(made))
  return made
}

/** Where the zones of an instrument lie: the root, and the lowest and the highest key. */
const placed = ({ zones }: LibraryInstrument) =>
  zones.map(({ rootNote, lowNote, highNote }) => [rootNote, lowNote, highNote])

const at = (root: number, low = root, high = root): string =>
  `pitch_keycenter=${root} lokey=${low} hikey=${high}`

const OVER_ALL = at(60, 0, 127)

describe('an instrument whose recordings sound at other notes than its file says', () => {
  it('is moved by as far as they agree on, its keys with its roots, and says so', async () => {
    // Each is recorded an octave under the root that it has.
    const bass = await read(
      [36, 43, 50].map((note) => heardIn(`${note}.wav`, struck(note))),
      [at(48, 40, 51), at(55, 52, 58), at(62, 59, 74)],
    )
    expect(placed(bass)).toEqual([
      [36, 28, 39],
      [43, 40, 46],
      [50, 47, 62],
    ])
    expect([bass.lowNote, bass.highNote]).toEqual([28, 62])
    expect(bass.notes).toEqual([
      'Its recordings sound an octave under the notes that its file has them at, so all of it was moved down an octave: the note that is written is the note that is heard.',
    ])
  })

  it.each([
    // What nobody set is C4, which those who count from there call C3.
    [67, 67, 'sounds 7 semitones over the note that its file has it at', 'up 7 semitones'],
    [24, 24, 'sounds 3 octaves under the note that its file has it at', 'down 3 octaves'],
    [61, 61, 'sounds a semitone over the note that its file has it at', 'up a semitone'],
  ])(
    'is moved also where it has one recording, whatever note that is: %i',
    async (note, root, sounds, moved) => {
      const one = await read([heardIn('a.wav', struck(note))], [OVER_ALL])
      // What went on to both ends of the keyboard still does.
      expect(placed(one)).toEqual([[root, 0, 127]])
      expect(one.notes).toEqual([
        `Its recording ${sounds}, so all of it was moved ${moved}: the note that is written is the note that is heard.`,
      ])
    },
  )

  it('is moved by whole semitones, and each recording is as far out of tune as it was', async () => {
    const sharp = await read(
      [48.3, 55.2, 62.25].map((note) => heardIn(`${note}.wav`, struck(note + 12))),
      [at(48, 40, 51), at(55, 52, 58), at(62, 59, 74)],
    )
    expect(sharp.zones.map(({ rootNote, tuneCents }) => [rootNote, tuneCents])).toEqual([
      [60, undefined],
      [67, undefined],
      [74, undefined],
    ])
  })

  it('stays where it is when its recordings are at their notes, or only out of tune', async () => {
    const right = await read([heardIn('a.wav', struck(60))], [OVER_ALL])
    expect(placed(right)).toEqual([[60, 0, 127]])
    expect(right.notes).toEqual([])
    const flat = await read([heardIn('a.wav', struck(59.45))], [OVER_ALL])
    expect(placed(flat)).toEqual([[60, 0, 127]])
    expect(flat.notes).toEqual([])
  })

  it('counts from where its file tunes a recording to', async () => {
    const sounds = [heardIn('a.wav', struck(67))]
    const tuned = await read(sounds, [`${OVER_ALL} transpose=-7`])
    expect(placed(tuned)).toEqual([[60, 0, 127]])
    expect(tuned.notes).toEqual([])
    // Five semitones more are an octave over its root.
    const higher = await read(sounds, [`${OVER_ALL} transpose=5 tune=3`])
    expect(higher.zones).toMatchObject([{ rootNote: 72, tuneCents: 503 }])
  })

  it.each(['person', 'model'] as const)(
    'goes by what a %s said of a recording before what was heard in it',
    async (by) => {
      const said: Correction[] = [{ by, note: 55 }]
      const one = await read([heardIn('a.wav', struck(67), said)], [OVER_ALL])
      expect(placed(one)).toEqual([[55, 0, 127]])
    },
  )

  it('keeps the id that its file gives it, so that what was said of it and what plays it still find it', async () => {
    const sounds = [36, 43].map((note) => heardIn(`${note}.wav`, struck(note)))
    const regions = [at(48, 40, 51), at(55, 52, 58)]
    const moved = await read(sounds, regions)
    const unheard = sounds.map((sound) => ({ ...sound, heard: { ...sound.heard, pitch: null } }))
    const unmoved = await read(
      unheard.map((sound) => ({ ...sound, note: null })),
      regions,
    )
    expect(placed(unmoved)).toEqual([
      [48, 40, 51],
      [55, 52, 58],
    ])
    expect(moved.id).toBe(unmoved.id)
  })
})

describe('how many have to agree before an instrument is moved', () => {
  const hiss = (seed: number) => heardIn(`${seed}.wav`, shaped(noise(0.3, 0.5, seed), dying(0.3)))
  /** Keys from 48 up, each with a recording that is so far from it, or with one that has no note. */
  const keyed = (...offs: readonly (number | null)[]) =>
    read(
      offs.map((off, i) =>
        off === null ? hiss(i + 1) : heardIn(`${i}.wav`, struck(48 + 3 * i + off)),
      ),
      offs.map((_, i) => at(48 + 3 * i, 47 + 3 * i, 49 + 3 * i)),
    )
  const movedBy = async (...offs: readonly (number | null)[]) =>
    (await keyed(...offs)).zones[0].rootNote - 48

  it('is half of those that follow the keys', async () => {
    expect(await movedBy(12, 12, null, null)).toBe(12)
    expect(await movedBy(12, null, null)).toBe(0)
    // One of many says nothing of the rest.
    expect(await movedBy(-12, ...new Array<null>(9).fill(null))).toBe(0)
  })

  it('is more than those that say otherwise', async () => {
    expect(await movedBy(-12, -12, -12, 0)).toBe(-12)
    expect(await movedBy(-12, -12, 0, 0)).toBe(0)
    expect(await movedBy(-12, 7)).toBe(0)
    expect(await movedBy(-12, -12, 7, 7)).toBe(0)
    // Of low notes that are heard an octave up the higher half tells, and not the highest alone.
    expect(await movedBy(12, 12, 12, 12, 0)).toBe(12)
    expect(await movedBy(12, 12, 12, 0, 0)).toBe(0)
    expect(await movedBy(7, 7, 7, 0, 0)).toBe(7)
  })

  it('is told by nothing that was not surely heard', async () => {
    const sound = heardIn('a.wav', struck(67))
    const heardAs = (sure: number) => {
      return { ...sound, heard: { ...sound.heard, pitch: { value: 67, sure } } }
    }
    expect(placed(await read([heardAs(0.59)], [OVER_ALL]))).toEqual([[60, 0, 127]])
    expect(placed(await read([heardAs(0.6)], [OVER_ALL]))).toEqual([[67, 0, 127]])
  })

  it('is told by a recording alone only where that is of one note', async () => {
    // A note every 0.6 seconds for half a minute, and every seventh of them is another one.
    const tune = (other: number) =>
      heardIn(
        `${other}.wav`,
        laid(
          30,
          Array.from({ length: 50 }, (_, i) => {
            const note = i % 7 === other ? 79 : 72
            return [0.6 * i, shaped(tone(0.6, hertz(note), harmonics(1, 4)), dying(1.5))] as const
          }),
        ),
      )
    const left = tune(6)
    // The hearing listens at a few places, and is as sure of it as of any note.
    expect(left.heard.pitch?.value).toBeCloseTo(72, 1)
    expect(left.heard.pitch?.sure).toBeGreaterThan(0.6)
    const one = await read([left], [OVER_ALL])
    expect(placed(one)).toEqual([[60, 0, 127]])
    expect(one.notes).toEqual([])
    // Beside it there can be one for the right side, and the two say no more than one.
    expect(placed(await read([left, tune(5)], [OVER_ALL, OVER_ALL]))).toEqual([
      [60, 0, 127],
      [60, 0, 127],
    ])
    // Unless a person says that it is one.
    const said = { ...left, note: { value: 72, from: 'person', sure: 1 } as const }
    expect(placed(await read([said], [OVER_ALL]))).toEqual([[72, 0, 127]])
  })

  it('is told by one that trembles, or that has an echo, as by any other', async () => {
    const trembling = shaped(
      tone(6, hertz(67), harmonics(1, 4)),
      (sec) => 0.5 - 0.3 * Math.sin(2 * Math.PI * 6 * sec),
    )
    const echo = laid(
      4,
      Array.from({ length: 8 }, (_, i) => [i / 2, struck(67), 0.8 ** i] as const),
    )
    for (const samples of [trembling, echo]) {
      const sound = heardIn('a.wav', samples)
      expect(sound.heard.onsetsSec.length).toBeGreaterThan(3)
      expect(placed(await read([sound], [OVER_ALL]))).toEqual([[67, 0, 127]])
    }
  })

  it('is told by a long one that is struck three times, and by none that is struck four', async () => {
    for (const [times, root] of [[3, 67] as const, [4, 60] as const]) {
      const rings = shaped(tone(20 / times, hertz(67), harmonics(1, 4)), dying(9))
      const all = Array.from({ length: times }, (_, i) => [(20 * i) / times, rings] as const)
      const sound = heardIn('a.wav', laid(20, all))
      expect(sound.heard.onsetsSec).toHaveLength(times)
      expect(sound.heard.pitch?.sure).toBeGreaterThan(0.6)
      expect(placed(await read([sound], [OVER_ALL]))).toEqual([[root, 0, 127]])
    }
  })

  it('is told by long ones that bear each other out, at several notes', async () => {
    // Each is struck again and again for twenty seconds, as strings are that tremble.
    const held = (note: number) =>
      heardIn(
        `${note}.wav`,
        shaped(
          tone(20, hertz(note), harmonics(1, 3)),
          (sec) => 0.5 - 0.4 * Math.sin(12 * Math.PI * sec),
        ),
      )
    const strings = await read([held(60), held(67)], [at(48, 40, 51), at(55, 52, 60)])
    expect(placed(strings)).toEqual([
      [60, 52, 63],
      [67, 64, 72],
    ])
  })
})

describe('what is not moved', () => {
  it('are the drums of a kit, each on the key that it is struck by', async () => {
    const names = ['Kick', 'Tom Low', 'Tom High', 'Snare']
    const kit = await read(
      names.map((name, i) => heardIn(`${name}.wav`, struck(48 + i))),
      names.map((_, i) => at(36 + i)),
      'Dusty Kit',
    )
    expect(kit.zones.map(({ rootNote }) => rootNote)).toEqual([36, 37, 38, 39])
    expect(kit.notes).toEqual([])
  })

  it('are not the drums that have a pitch, which are played by notes', async () => {
    const drums = await read(
      [40, 45, 50].map((note) => heardIn(`Timpani ${note}.wav`, struck(note))),
      [at(28, 26, 30), at(33, 31, 35), at(38, 36, 40)],
      'Blue Timpani',
    )
    expect(drums.family.value).toBe('percussion')
    expect(placed(drums)).toEqual([
      [40, 38, 42],
      [45, 43, 47],
      [50, 48, 52],
    ])
    // A kick has no more than one partial that is heard, which is its note.
    const kick = await read(
      [28, 33].map((note) => heardIn(`${note}.wav`, struck(note, [[1, 1]]))),
      [at(40, 38, 42), at(45, 43, 47)],
      'Moss Kick',
    )
    expect(kick.family.value).toBe('kick')
    expect(placed(kick)).toEqual([
      [28, 26, 30],
      [33, 31, 35],
    ])
  })

  it('is told by its own name before those of its recordings whether it is such a drum', async () => {
    const roots = async (name: string, recordings: string): Promise<number[]> => {
      const { zones } = await read(
        [28, 33].map((note) => heardIn(`${recordings} ${note}.wav`, struck(note))),
        [at(40, 38, 42), at(45, 43, 47)],
        name,
      )
      return zones.map(({ rootNote }) => rootNote)
    }
    expect(await roots('Blue Bass', 'Tom')).toEqual([28, 33])
    expect(await roots('Blue Timpani', 'Bass')).toEqual([40, 45])
  })

  it('is what plays the same on every key', async () => {
    const still = await read([heardIn('a.wav', struck(67))], [`${OVER_ALL} pitch_keytrack=0`])
    expect(placed(still)).toEqual([[60, 0, 127]])
    expect(still.notes).toEqual([])
  })

  it('is not so where it lies on the keys of notes that are', async () => {
    // The knocks of the hammers go with the strings, however many there are.
    const knock = (seed: number) =>
      heardIn(`${seed}.wav`, shaped(noise(0.2, 0.5, seed), dying(0.1)))
    const both = await read(
      [heardIn('a.wav', struck(48)), knock(1), knock(2), knock(3)],
      [at(60, 50, 70), ...new Array<string>(3).fill(`${at(60, 50, 70)} pitch_keytrack=0`)],
      'Blue Piano',
    )
    expect(placed(both)).toEqual(new Array(4).fill([48, 38, 58]))
  })
})

describe('the ends of the keyboard', () => {
  it('cut off the keys that would lie past them', async () => {
    const low = await read(
      [36, 48].map((note) => heardIn(`${note}.wav`, struck(note))),
      [at(60, 20, 65), at(72, 66, 100)],
    )
    expect(placed(low)).toEqual([
      [36, 0, 41],
      [48, 42, 76],
    ])
    const high = await read(
      [84, 96].map((note) => heardIn(`${note}.wav`, struck(note))),
      [at(60, 50, 65), at(72, 66, 110)],
    )
    expect(placed(high)).toEqual([
      [84, 74, 89],
      [96, 90, 127],
    ])
  })

  it('are still reached by what reached them', async () => {
    const all = await read(
      [36, 48, 60].map((note) => heardIn(`${note}.wav`, struck(note))),
      [at(48, 0, 53), at(60, 54, 65), at(72, 66, 127)],
    )
    expect(placed(all)).toEqual([
      [36, 0, 41],
      [48, 42, 53],
      [60, 54, 127],
    ])
  })

  it('leave out a recording that has no key left, which is said', async () => {
    const sounds = [36, 48, 60].map((note) => heardIn(`${note}.wav`, struck(note)))
    const regions = [at(60, 50, 65), at(72, 66, 77), at(84, 78, 90)]
    const creak = heardIn('c.wav', shaped(noise(0.2), dying(0.2)))
    const bass = await read([...sounds, creak], [...regions, at(12, 10, 14)])
    expect(placed(bass)).toEqual([
      [36, 26, 41],
      [48, 42, 53],
      [60, 54, 66],
    ])
    expect(bass.notes).toEqual([
      'Its recordings sound 2 octaves under the notes that its file has them at, so all of it was moved down 2 octaves: the note that is written is the note that is heard. 1 of its 4 zones has no key on the keyboard there, and was left out.',
    ])
  })

  it('hold an instrument where it is that would have no key left', async () => {
    // Three octaves further up its keys would begin at 136.
    const one = await read([heardIn('a.wav', struck(96))], [at(60, 100, 110)])
    expect(placed(one)).toEqual([[60, 100, 110]])
    expect(one.notes).toEqual([])
  })

  it('hold a root that would lie past them, with the recording at the same notes', async () => {
    const sounds = [36, 48, 60].map((note) => heardIn(`${note}.wav`, struck(note)))
    const regions = [at(60, 50, 65), at(72, 66, 77), at(84, 78, 90)]
    const creak = heardIn('c.wav', shaped(noise(0.2), dying(0.2)))
    const half = ' pitch_keytrack=50'
    const bass = await read([...sounds, creak], [...regions, `${at(20, 30, 40)}${half}`])
    // Its lowest key has five semitones more than its recording, as it had on key 30.
    expect(bass.zones[3]).toEqual({
      ...{ sound: creak.id, rootNote: 0, lowNote: 6, highNote: 16 },
      ...{ pitchTrack: 0.5, tuneCents: 200 },
    })
  })
})
