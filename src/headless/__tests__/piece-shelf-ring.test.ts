// A sampled piano whose loud notes were cut short, and whose soft ones have a
// hole in them, as a part of a piece plays it. The same strings are here uncut,
// so what it should have been is known.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { ZONE_SAMPLER_DESCRIPTOR } from '../../dsp/devices/zone-sampler.gen'
import { noteFrequency } from '../../dsp/note-frequency'
import { type RingJob } from '../../library/ringing/ring'
import { soundId } from '../../library/entry'
import { cut, parted, type Strike, struck, together } from '../../library/ringing/__tests__/strings'
import { type InstrumentZone, type LibraryInstrument, type SoundFamily } from '../../library/types'
import { inline, type Workers } from '../jobs'
import { type PartSound, type StruckNote } from '../piece/format'
import { HeldRenders } from '../piece/held'
import { renderPiece } from '../piece/render'
import { type Shelf, shelfSound } from '../piece/shelf'
import { type MendedInstrument, mendingOf } from '../piece/shelf-ring'
import { loadZones } from '../piece/shelf-zones'
import { RATE } from './context-support'
import { inLibrary, levelAt, partOf, played, readyFor, type Recorded } from './shelf-support'
import { readAssetsFromSource } from './support'

// Strings of many seconds are made and heard here.
vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

// --- A piano that is made here ------------------------------------------------------

const HOLE = 819
const audioOf = (channels: readonly Float32Array[]): PlanarAudio => ({
  channels: channels.slice(0, 1),
  sampleRate: RATE,
})
const string = (note: number, over: Partial<Strike>): Float32Array[] =>
  struck({ hz: noteFrequency(note), seconds: 9, rate: RATE, partials: 8, ...over })
const [LOUD, SOFT] = [
  { level: 0.4, duller: 0.8 },
  { level: 0.05, duller: 2, before: 0.02 },
]
const LOUD_ZONE = { lowVelocity: 64, highVelocity: 127 }
const SOFT_ZONE = { lowVelocity: 0, highVelocity: 63 }

/** Two keys, each struck softly and hard: the hard ones cut after three seconds, the soft ones with a hole after 3.7. */
const KEYS = [48, 55]
const recorded = KEYS.map((note) => ({
  note,
  uncut: string(note, LOUD),
  loud: cut(string(note, LOUD), 3, RATE),
  soft: parted(string(note, SOFT), 3.7 * RATE, HOLE),
}))
const grand = (cutShort: boolean): Recorded[] =>
  recorded.flatMap(({ note, uncut, loud, soft }) => [
    { note, audio: audioOf(soft), zone: SOFT_ZONE },
    { note, audio: audioOf(cutShort ? loud : uncut), zone: LOUD_ZONE },
  ])

/** Workers that tell what recordings they mended. */
function counting(): { workers: Workers; jobs: RingJob[] } {
  const jobs: RingJob[] = []
  const run: Workers['run'] = (name, input, how) => {
    if (name === 'ring') jobs.push(input as RingJob)
    return inline.run(name, input, how)
  }
  return { jobs, workers: { width: 2, run } }
}

/** A library with one instrument in it, what is read of it and what is mended. */
function kept(recordings: readonly Recorded[], family: SoundFamily = 'piano') {
  const { shelf, instrument } = inLibrary(recordings, family)
  const reads: string[] = []
  const told: Shelf = {
    ...shelf,
    audio: (id) => {
      reads.push(id)
      return shelf.audio(id)
    },
  }
  const { workers, jobs } = counting()
  const sound = async (): Promise<PartSound> => {
    const found = await shelfSound(told, instrument.id, workers)
    if (!found || 'wrong' in found) throw new Error(found?.wrong ?? 'there is no such instrument')
    return found.sound
  }
  return { shelf: told, instrument, reads, jobs, workers, sound }
}
type Kept = ReturnType<typeof kept>

const note = (over: Partial<StruckNote>): StruckNote => ({
  note: 48,
  gain: 0.9,
  seconds: 1,
  ...over,
})

/** What some notes read of it, where nothing but the ringing is seen to. */
function readsOf(
  { shelf, instrument, workers }: Kept,
  notes: readonly StruckNote[],
  over: Partial<MendedInstrument> = {},
) {
  const { zones } = instrument
  const mending = mendingOf(
    shelf,
    { own: zones, tuned: () => zones, ends: 'alone', dies: undefined, ...over },
    workers,
  )
  const sampler = { deviceId: ZONE_SAMPLER_DESCRIPTOR.id, params: { release: 0.35 } }
  return {
    ...{ mending, sampler },
    read: (signal?: AbortSignal) => mending.reads(zones, notes, sampler, signal),
    load: async () => {
      const { shelf: from, zones: those } = await mending.reads(zones, notes, sampler)
      return loadZones(from, 'A piano', those, notes, sampler)
    },
  }
}

const largest = (values: readonly number[]): number =>
  values.reduce((most, value) => Math.max(most, Math.abs(value)), 0)

// --- What is heard ------------------------------------------------------------------

describe('a piano whose loud notes were cut short', () => {
  const [short, whole] = [kept(grand(true)), kept(grand(false))]
  /** One note of six seconds, forty beats a minute. */
  const hear = async (one: Kept): Promise<Float32Array> =>
    (await played(await one.sound(), 'C3:4 | r:4', { tempo: 40 })).left

  it('rings on as it would have, had nobody cut them', async () => {
    const [is, was] = await Promise.all([hear(short), hear(whole)])
    const off = Array.from({ length: 11 }, (_, i) => 0.5 + i / 2).map(
      (sec) => levelAt(is, sec, 0.5) - levelAt(was, sec, 0.5),
    )
    expect(largest(off)).toBeLessThan(1)
    expect(short.jobs).toHaveLength(1)
    expect(whole.jobs).toHaveLength(0)
  })

  it('rings on as well where they had hardly got softer by then', async () => {
    const early = ([sound]: readonly Float32Array[]) => audioOf([sound.slice(0, 0.9 * RATE)])
    const cutEarly = kept(recorded.map(({ note, uncut }) => ({ note, audio: early(uncut) })))
    const [is, was] = await Promise.all([hear(cutEarly), hear(whole)])
    const off = [0.5, 1, 1.5].map((sec) => levelAt(is, sec, 0.5) - levelAt(was, sec, 0.5))
    expect(largest(off)).toBeLessThan(3)
  })

  it('has its notes made longer by the workers, once for all that plays them', async () => {
    const one = kept(grand(true))
    const sound = await one.sound()
    // All stretches of a part are made ready before any of them is read.
    const lengths = [4, 6, 5]
    const stretches = lengths.map((seconds) => readyFor(sound, [{ note: 48, gain: 0.9, seconds }]))
    const loaded = await Promise.all(
      stretches.map(({ zones }, i) => zones([note({ seconds: lengths[i] })])),
    )
    expect(one.jobs).toHaveLength(1)
    expect(one.jobs[0].frames / RATE).toBeGreaterThan(6)
    expect(one.jobs[0].frames / RATE).toBeLessThan(7)
    // Each stretch is handed as much of it as its own notes hear.
    loaded.forEach(([{ zones }], i) => {
      const seconds = zones.samples[0].channels[0].length / RATE
      expect(Math.abs(seconds - lengths[i])).toBeLessThan(0.5)
    })
    // It is kept for the pieces that come after, and so is what is known of its recordings.
    const before = one.reads.length
    await readyFor(await one.sound(), [{ note: 48, gain: 0.9, seconds: 6 }]).zones([
      note({ seconds: 6 }),
    ])
    expect(one.jobs).toHaveLength(1)
    expect(one.reads).toHaveLength(before)
  })
})

describe('an instrument of which somebody says what it is', () => {
  type Family = LibraryInstrument['family']
  const by = (from: Family['from'], value: SoundFamily): Family => ({ value, from, sure: 1 })

  /** A synth of recordings that were cut short, of which can be said that it is something else. */
  function labelled(recordings: readonly Recorded[]) {
    const { shelf, instrument } = inLibrary(recordings, 'synth')
    let family = by('name', 'synth')
    const told: Shelf = {
      ...shelf,
      get: (id) => (id === instrument.id ? { ...instrument, family } : shelf.get(id)),
    }
    const held = new HeldRenders()
    const making = async (as: Family) => {
      family = as
      const found = await shelfSound(told, instrument.id)
      if (!found || 'wrong' in found) throw new Error('there is no such instrument')
      const { sound } = found
      const prepared = await partOf(sound, 'C3:4 | r:4', { tempo: 40 })
      const [{ made }] = (await renderPiece(prepared.piece, { held, sliceMs: 0 })).parts[0].sounds
      const { channels, sampleRate } = made.audio
      const { key } = prepared.parts[0].work[0]
      return { content: sound.content, key, sound: soundId(channels, sampleRate) }
    }
    return { id: instrument.id, making }
  }
  const cutShort = (...strikes: readonly Partial<Strike>[]): Recorded[] =>
    KEYS.flatMap((note) =>
      strikes.map((strike) => ({
        ...{ note, audio: audioOf(cut(string(note, strike), 3, RATE)) },
        zone: { lowNote: note - 3, highNote: note + 3 },
      })),
    )

  it('is played as that from then on, though the same was made of it before', async () => {
    const one = cutShort(LOUD)
    // Two on each key sound together, and are as long as they are whatever they are taken for.
    const both = cutShort(LOUD, { ...LOUD, level: 0.3, duller: 1.6 })
    for (const [recordings, ...others] of [
      [one, 'keys'],
      [both, 'mallet', 'organ', 'piano'],
    ] as const) {
      const { id, making } = labelled(recordings)
      const first = await making(by('name', 'synth'))
      // What nobody said is known by its recordings, as it is in every piece that was made.
      expect(first.content).toBe(id)
      let before = first
      for (const other of others) {
        const now = await making(by('person', other))
        const alone = await labelled(recordings).making(by('person', other))
        expect(now, other).toEqual(alone)
        const isSame = (what: 'content' | 'key' | 'sound') => now[what] === before[what]
        expect([other, isSame('sound'), isSame('key'), isSame('content')]).toEqual([
          ...[other, false, false, false],
        ])
        before = now
      }
      expect(await making(by('name', 'synth'))).toEqual(first)
    }
  })
})

// --- What is read -------------------------------------------------------------------

describe('what the notes of such a piano read', () => {
  it('is its recordings as they are, where they end before those do', async () => {
    const one = kept(grand(true))
    // One that is over shortly before its recording stops does not hear that either.
    const late = await readsOf(kept(grand(true)), [note({ seconds: 2.9 })]).read()
    expect(late.zones).toEqual(one.instrument.zones)
    const { shelf, zones } = await readsOf(one, [
      note({ seconds: 1.5 }),
      note({ gain: 0.2 }),
    ]).read()
    expect(zones).toBe(one.instrument.zones)
    expect(one.jobs).toHaveLength(0)
    // They were read to be looked at, and what is played of them is not read again.
    const [{ sound, highVelocity }] = zones
    expect(highVelocity).toBe(SOFT_ZONE.highVelocity)
    const { channels } = await shelf.audio(sound, RATE)
    expect(channels[0].subarray(0, RATE)).toEqual(recorded[0].soft[0].subarray(0, RATE))
    expect(one.reads).toHaveLength(2)
    // One that is wanted for longer than that is.
    expect((await shelf.audio(zones[1].sound, 3 * RATE)).channels[0]).toHaveLength(3 * RATE)
    expect(one.reads).toHaveLength(3)
  })

  it('is no more than its own part of a file that holds several of them', async () => {
    const [{ loud, soft }] = recorded
    const end = loud[0].length
    const both = new Float32Array(end + soft[0].length)
    both.set(loud[0])
    both.set(soft[0], end)
    const file = audioOf([both])
    const inOne = kept([
      { note: 48, audio: file, zone: { ...SOFT_ZONE, startFrame: end } },
      { note: 48, audio: file, zone: { ...LOUD_ZONE, endFrame: end } },
    ])
    const apart = kept([
      { note: 48, audio: audioOf(soft), zone: SOFT_ZONE },
      { note: 48, audio: audioOf(loud), zone: LOUD_ZONE },
    ])
    const heard = async (one: Kept) => {
      const [{ zones }] = await readsOf(one, [
        note({ seconds: 6 }),
        note({ gain: 0.2, seconds: 6 }),
      ]).load()
      const lengths = one.jobs.map(({ audio, longer }) =>
        [audio, longer?.audio].map((each) => each?.channels[0].length),
      )
      return { audio: zones.samples.map(({ channels }) => channels), lengths }
    }
    const [one, two] = [await heard(inOne), await heard(apart)]
    expect(one.audio).toHaveLength(2)
    expect(one).toEqual(two)
  })

  it('is a longer recording of the same key, and the nearest to it in how hard it was struck', async () => {
    const layers = [2, 4, 6.4, 7.2].map((seconds) => cut(recorded[0].uncut, seconds, RATE))
    const velocities = [
      [100, 127],
      [80, 99],
      [50, 79],
      [1, 49],
    ]
    const near = string(49, SOFT)
    const recordings = [
      ...layers.map((channels, i): Recorded => ({
        ...{ note: 48, audio: audioOf(channels) },
        zone: { lowVelocity: velocities[i][0], highVelocity: velocities[i][1] },
      })),
      { note: 49, audio: audioOf(near) },
    ]
    const one = kept(recordings)
    await readsOf(one, [note({ gain: 1, seconds: 5 })]).load()
    const lengths = one.jobs.map(({ longer }) => (longer?.audio.channels[0].length ?? 0) / RATE)
    // Two are nearly as long as each other, one is nearer to it and far shorter, and one of another key is the longest.
    expect(lengths).toEqual([6.4])
  })

  it('is none that is hardly longer, and it dies away by itself then', async () => {
    const isJoined = async (seconds: number, longer: number): Promise<boolean> => {
      const one = kept([
        { note: 48, audio: audioOf(cut(recorded[0].uncut, seconds, RATE)), zone: LOUD_ZONE },
        { note: 48, audio: audioOf(cut(string(48, SOFT), longer, RATE)), zone: SOFT_ZONE },
      ])
      await readsOf(one, [note({ seconds: 8 })]).load()
      expect(one.jobs).toHaveLength(1)
      return one.jobs[0].longer !== undefined
    }
    // By a second at least, and by a third or so of all of it.
    expect(await isJoined(2, 2.8)).toBe(false)
    expect(await isJoined(2, 3.2)).toBe(true)
    expect(await isJoined(5, 6.3)).toBe(false)
    expect(await isJoined(5, 6.8)).toBe(true)
  })

  it('goes by as much slower as it was recorded at fewer frames a second', async () => {
    const half = { ...audioOf(struck({ hz: noteFrequency(48), seconds: 9, rate: RATE / 2 })) }
    const one = kept([
      { note: 48, audio: audioOf(recorded[0].loud), zone: LOUD_ZONE },
      { note: 48, audio: { ...half, sampleRate: RATE / 2 }, zone: SOFT_ZONE },
    ])
    await readsOf(one, [note({ seconds: 5 })]).load()
    expect(one.jobs.map(({ longer }) => longer?.pace)).toEqual([0.5])
  })

  it('is kept until there is too much of it, and what was used last the longest', async () => {
    const one = kept(grand(true))
    /** As much of it as is kept at all. */
    const long = 1500
    const loaded = async (...keys: number[]): Promise<number> => {
      for (const key of keys) await readsOf(one, [note({ note: key, seconds: long })]).read()
      return one.jobs.length
    }
    const audio = async (key: number): Promise<number> => {
      const { shelf, zones } = await readsOf(one, [note({ note: key, seconds: long })]).read()
      const zone = zones.find(({ rootNote, lowVelocity }) => rootNote === key && lowVelocity === 64)
      await shelf.audio(zone?.sound ?? '', long * RATE)
      return one.jobs.length
    }
    expect(await loaded(48, 55)).toBe(0)
    expect(await audio(48)).toBe(1)
    expect(await audio(48)).toBe(1)
    expect(await audio(55)).toBe(2)
    expect(await audio(55)).toBe(2)
    expect(await audio(48)).toBe(3)
  })

  it('is a longer recording of a key beside it, where its own has none, and none of one further away', async () => {
    const lengthOf = async (key: number): Promise<number | undefined> => {
      const other = { note: key, audio: audioOf(string(key, SOFT)) }
      const one = kept([{ note: 48, audio: audioOf(recorded[0].loud) }, other])
      await readsOf(one, [note({ seconds: 5 })]).load()
      expect(one.jobs).toHaveLength(1)
      return one.jobs[0].longer?.pace
    }
    expect(await lengthOf(51)).toBeCloseTo(2 ** (-3 / 12), 6)
    expect(await lengthOf(45)).toBeCloseTo(2 ** (3 / 12), 6)
    expect(await lengthOf(52)).toBeUndefined()
  })

  it('is one without the hole that a soft one has, with where it goes round as much sooner', async () => {
    const loop = { startFrame: 6 * RATE, endFrame: 6.5 * RATE, crossfadeSec: 0.01 }
    const [{ note: key, soft }] = recorded
    const one = kept([{ note: key, audio: audioOf(soft), zone: { loop } }])
    const held = await readsOf(one, [note({ seconds: 8 })]).read()
    const [zone] = held.zones
    expect(zone.loop).toEqual({
      ...{ startFrame: 6 * RATE - HOLE, endFrame: 6.5 * RATE - HOLE },
      crossfadeSec: 0.01,
    })
    const { channels } = await held.shelf.audio(zone.sound, 6.5 * RATE - HOLE)
    const plain = string(key, SOFT)[0]
    expect(channels[0].subarray(0, 6 * RATE)).toEqual(plain.subarray(0, 6 * RATE))
    // It is not made to ring on, since it goes round.
    expect(one.jobs[0].hz).toBeUndefined()

    // A note that ends before that has no need of where it goes round, or of all that comes before it.
    const [short] = (await readsOf(one, [note({ seconds: 4 })]).read()).zones
    expect(short.loop).toBeUndefined()
    // One that ends before the hole reads it as it is.
    const before = await readsOf(one, [note({ seconds: 2 })]).read()
    expect(before.zones).toBe(one.instrument.zones)
  })

  it('is no other beside one that has a hole and is over before it stops', async () => {
    const [{ loud, soft }] = recorded
    const one = kept([
      { note: 48, audio: audioOf(parted(loud, RATE, HOLE)), zone: LOUD_ZONE },
      { note: 48, audio: audioOf(soft), zone: SOFT_ZONE },
    ])
    await readsOf(one, [note({ seconds: 2 })]).load()
    expect(one.jobs.map(({ longer }) => longer)).toEqual([undefined])
    expect(new Set(one.reads)).toEqual(new Set([one.instrument.zones[0].sound]))
  })

  it('has no hole taken out of it that its zone does not play', async () => {
    const [{ soft }] = recorded
    const [before, behind] = [3.6 * RATE, 3.7 * RATE + HOLE]
    const one = kept([
      { note: 48, audio: audioOf(soft), zone: { ...SOFT_ZONE, endFrame: before } },
      { note: 48, audio: audioOf(soft), zone: { ...LOUD_ZONE, startFrame: behind } },
    ])
    const notes = [note({ gain: 0.2, seconds: 5 }), note({ seconds: 5 })]
    const { zones } = await readsOf(one, notes, { ends: 'held' }).read()
    expect(zones).toBe(one.instrument.zones)
  })

  it('is longer where nobody keeps its notes going, and no longer where somebody does', async () => {
    const jobs = async (ends: MendedInstrument['ends'], zone: Partial<InstrumentZone> = {}) => {
      const [{ loud, soft }] = recorded
      const one = kept([
        { note: 48, audio: audioOf(loud), zone: { ...LOUD_ZONE, ...zone } },
        { note: 48, audio: audioOf(soft), zone: SOFT_ZONE },
      ])
      await readsOf(one, [note({ seconds: 5 })], { ends }).load()
      return one.jobs.map(({ longer }) => (longer ? 'joined' : 'by itself'))
    }
    expect(await jobs('alone')).toEqual(['joined'])
    // What sounds together with it can be another place that the same stroke was heard from.
    expect(await jobs('together')).toEqual(['by itself'])
    expect(await jobs('held')).toEqual([])
    expect(await jobs(undefined)).toEqual([])
    // One that goes round is held for as long as it is wanted.
    const loop = { startFrame: 2 * RATE, endFrame: 2.9 * RATE }
    expect(await jobs('alone', { loop })).toEqual([])
    // A recording that sounds the same on every key is brought to no other.
    expect(await jobs('alone', { pitchTrack: 0 })).toEqual(['by itself'])
  })

  it('is longer though it has hardly got softer, where it is struck for sure and was never held', async () => {
    const jobs = async (falls: number, over: Partial<MendedInstrument>) => {
      const short = string(48, { ...LOUD, falls, seconds: 2 })
      const one = kept([{ note: 48, audio: audioOf(short) }])
      await readsOf(one, [note({ seconds: 5 })], over).load()
      return one.jobs.map(({ evenly }) => (evenly ? 'evenly' : 'ever slower'))
    }
    expect(await jobs(1, {})).toEqual([])
    expect(await jobs(6, {})).toEqual(['ever slower'])
    expect(await jobs(1, { dies: 'slower' })).toEqual(['ever slower'])
    expect(await jobs(1, { dies: 'evenly' })).toEqual(['evenly'])
    expect(await jobs(1, { dies: 'slower', ends: 'held' })).toEqual([])
  })

  it('is no other beside that of a reed, in which a note can grow that dies in this one', async () => {
    // Struck hard it swings so wide that its pickup hears little of its lowest note at first.
    const grows = string(48, { level: 0.01, falls: -4, partials: 1 })
    const one = kept(
      [
        { note: 48, audio: audioOf(recorded[0].loud), zone: LOUD_ZONE },
        { note: 48, audio: audioOf(together(string(48, SOFT), grows)), zone: SOFT_ZONE },
      ],
      'keys',
    )
    const { left } = await played(await one.sound(), 'C3:4 | r:4', { tempo: 40 })
    const levels = [1, 2, 3, 4, 5].map((sec) => levelAt(left, sec, 0.5))
    levels.slice(1).forEach((level, i) => expect(level).toBeLessThan(levels[i] - 3))
    expect(new Set(one.reads)).toEqual(new Set([one.instrument.zones[0].sound]))
  })

  it('starts where its file has it start, whatever is left out of it before it speaks', async () => {
    const one = kept(grand(true))
    const { mending, sampler } = readsOf(one, [])
    const notes = [note({ seconds: 5 })]
    const later = one.instrument.zones.map((zone) => ({ ...zone, startFrame: 200 }))
    const [asked, moved] = [one.instrument.zones, later].map((zones) =>
      mending.reads(zones, notes, sampler),
    )
    const sounds = [(await asked).zones, (await moved).zones].map((zones) => zones[1].sound)
    expect(sounds[0]).toBe(sounds[1])
    expect((await moved).zones[1].startFrame).toBe(200)
  })

  it('is looked at and made no further once the call is ended', async () => {
    const keys = Array.from({ length: 12 }, (_, i) => 30 + 4 * i)
    // Each is a little softer than the one before it: what is the same is one recording to a library.
    const softer = (by: number) => recorded[0].loud.map((channel) => channel.map((x) => x * by))
    const one = kept(keys.map((note, i) => ({ note, audio: audioOf(softer(1 - i / 100)) })))
    const notes = keys.map((key) => note({ note: key, seconds: 5 }))
    // It has ended before anything is read, and an instrument in a piece hands that on.
    const { plays } = await one.sound()
    const ready = plays.kind === 'instrument' ? plays.ready?.(notes) : undefined
    const over = AbortSignal.abort(new Error('enough'))
    await expect(ready?.zones(notes, over)).rejects.toThrow('enough')
    expect(one.reads).toHaveLength(0)

    // It ends while the first of them is looked at.
    const early = new AbortController()
    const run: Workers['run'] = (...asked) => {
      early.abort(new Error('enough'))
      return one.workers.run(...asked)
    }
    const from = { ...one, workers: { ...one.workers, run } }
    await expect(readsOf(from, notes).read(early.signal)).rejects.toThrow('enough')
    // No more than those that are looked at side by side.
    expect(one.reads.length).toBeLessThanOrEqual(4)

    // It ends when all of them were looked at, and one is made.
    const late = new AbortController()
    const { zones, shelf } = await readsOf(one, notes).read(late.signal)
    await shelf.audio(zones[0].sound, 5 * RATE)
    late.abort(new Error('enough'))
    await expect(shelf.audio(zones[1].sound, 5 * RATE)).rejects.toThrow('enough')
    expect(one.jobs).toHaveLength(1)
  })

  it('is told of what is not there as it is of any other recording', async () => {
    const notes = [note({ seconds: 5 })]
    // Where it is looked at first, and where the longer one is read that it goes over into.
    for (const reads of [0, 1]) {
      const one = kept(grand(true))
      let left = reads
      const shelf: Shelf = {
        ...one.shelf,
        audio: (id) => {
          left -= 1
          return left < 0 ? Promise.reject(new Error('it has gone')) : one.shelf.audio(id)
        },
      }
      const from = { ...one, shelf }
      await expect(readsOf(from, notes).load()).rejects.toThrow('it has gone')
      // What could not be read then is asked for again.
      left = Infinity
      await expect(readsOf(from, notes).load()).resolves.toHaveLength(1)
    }
  })
})
