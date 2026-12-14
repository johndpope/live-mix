// An instrument of a person's library as a part of a piece: which of its
// recordings are read for the notes it plays, and how much of each. Whatever is
// not read, what is heard has to be what it would be with all of them there.

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type Patch } from '../../core/devices/patch'
import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import type * as Sampler from '../../dsp/devices/zone-sampler.gen'
import { ZONE_SAMPLER_DEVICE } from '../../dsp/devices/zone-sampler.gen'
import { noteFrequency } from '../../dsp/note-frequency'
import { type PhraseNote, renderPatch } from '../../dsp/patch-render'
import { type PreparedZoneLoad, prepareZoneLoad, type Zone } from '../../dsp/zones/zone-map'
import { madeSound, type Making } from '../../library/__tests__/made-sounds'
import { idOfText, noteName, soundId } from '../../library/entry'
import { findInstruments } from '../../library/sets'
import { type InstrumentZone, type LibraryInstrument, type LibrarySound } from '../../library/types'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { type PartSound } from '../piece/format'
import { prepare } from '../piece/prepare'
import { type Shelf, shelfSound } from '../piece/shelf'
import { loadZones } from '../piece/shelf-zones'
import { renderStretch } from '../piece/stretch-job'
import { RATE } from './context-support'
import { STRICT, take, tone } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** The floats that a sampler is said to hold: as many as it does, unless a test says less. */
const room = vi.hoisted(() => ({ floats: 16_000_000 }))
vi.mock('../../dsp/devices/zone-sampler.gen', async (original) => {
  const { ZONE_SAMPLER_DEVICE: device, ...sampler } = await original<typeof Sampler>()
  const zones = {
    ...{ maxZones: 0, maxSamples: 0, ...device.zones },
    get poolFloats() {
      return room.floats
    },
  }
  return { ...sampler, ZONE_SAMPLER_DEVICE: { ...device, zones } }
})

// --- A library in memory ------------------------------------------------------------

/** A recording a person has, with its samples. */
interface Kept {
  readonly entry: LibrarySound
  readonly audio: PlanarAudio
}

function kept(path: string, audio: PlanarAudio, { heard, ...making }: Making = {}): Kept {
  const { channels, sampleRate } = audio
  const entry = madeSound(path, {
    ...making,
    seconds: channels[0].length / sampleRate,
    heard: { channels: channels.length, sampleRate, ...heard },
  })
  return { entry: { ...entry, id: soundId(channels, sampleRate) }, audio }
}

/** Noise that dies away, another for each seed. */
function rustle(seed: number, seconds: number, sampleRate = RATE, channels = 1): PlanarAudio {
  const random = seededRandom(seed, 'a recording of a test')
  const frames = Math.round(seconds * sampleRate)
  const one = () =>
    Float32Array.from({ length: frames }, (_, i) => (random() - 0.5) * (1 - i / (2 * frames)))
  return { channels: Array.from({ length: channels }, one), sampleRate }
}

/** The instrument that files named by note make. */
function setOf(recordings: readonly Kept[]): LibraryInstrument {
  const found = findInstruments(recordings.map(({ entry }) => entry))
  if (found.length !== 1) throw new Error(`they make ${found.length} instruments`)
  return found[0]
}

/** One of these zones. */
const instrumentOf = (zones: readonly InstrumentZone[]): LibraryInstrument => ({
  ...{ type: 'instrument', id: idOfText(JSON.stringify(zones)), name: 'Odd', made: 'sfz', zones },
  family: { value: 'unknown', from: 'sound', sure: 0.2 },
  lowNote: Math.min(...zones.map(({ lowNote }) => lowNote)),
  highNote: Math.max(...zones.map(({ highNote }) => highNote)),
  ...{ tags: [], notes: [], places: [] },
})

/** An instrument in a library that tells what is read of it. */
function libraryOf(instrument: LibraryInstrument, recordings: readonly Kept[]) {
  const reads: string[] = []
  const of = (id: string): Kept | undefined => recordings.find(({ entry }) => entry.id === id)
  const shelf: Shelf = {
    get: (id) => (id === instrument.id ? instrument : of(id)?.entry),
    missing: () => Promise.resolve(null),
    audio: async (id) => {
      const audio = of(id)?.audio
      if (!audio) throw new Error(`there is no ${id}`)
      reads.push(id)
      return audio
    },
    credit: () => undefined,
  }
  /** The names of what was read, each once, in their order. */
  const named = (): string[] => [...new Set(reads)].map((id) => of(id)?.entry.name ?? id).sort()
  return { shelf, reads, named, instrument, recordings }
}
type Library = ReturnType<typeof libraryOf>

async function soundOf({ shelf, instrument: { id } }: Library): Promise<PartSound> {
  const found = await shelfSound(shelf, id)
  if (!found || 'wrong' in found) throw new Error(found?.wrong ?? 'there is no such sound')
  return found.sound
}

// --- With all of it there -----------------------------------------------------------

/** What it does hold, whatever is said of it later. */
const CAPACITY = { maxZones: 0, maxSamples: 0, poolFloats: 0, ...ZONE_SAMPLER_DEVICE.zones }

const asZone = ({ turn, loop, ...zone }: InstrumentZone): Zone => ({
  ...{ sample: zone.sound, rootKey: zone.rootNote, tuneCents: zone.tuneCents },
  ...{ loKey: zone.lowNote, hiKey: zone.highNote },
  ...{ loVel: zone.lowVelocity, hiVel: zone.highVelocity, gainDb: zone.gainDb, pan: zone.pan },
  ...{ start: zone.startFrame, end: zone.endFrame },
  loop: loop && { start: loop.startFrame, end: loop.endFrame, crossfadeSec: loop.crossfadeSec },
  roundRobin: turn && { group: turn.group, position: turn.position, length: turn.of },
})

/** Every recording of an instrument, whole. */
function everything({ instrument, recordings }: Library): PreparedZoneLoad {
  const samples = Object.fromEntries(recordings.map(({ entry, audio }) => [entry.id, audio]))
  const { plan, load } = prepareZoneLoad({ zones: instrument.zones.map(asZone) }, samples, CAPACITY)
  if (!load) throw new Error(plan.ok ? 'nothing was loaded' : plan.reason)
  return load
}

/** How many samples of two renders are not the same. */
const differing = (one: PlanarAudio, other: PlanarAudio): number =>
  one.channels.reduce(
    (sum, channel, c) =>
      channel.reduce((count, x, i) => count + Number(x !== other.channels[c][i]), sum),
    0,
  )

const level = (x: Float32Array): number =>
  Math.sqrt(x.reduce((sum, value) => sum + value * value, 0) / x.length)

/** A sampler that rings on for so many seconds after a note is let go. */
const RELEASE = 0.4
const SAMPLER = { deviceId: 'zone-sampler', params: { release: RELEASE, tone: 18000 } }

type Stroke = Required<Omit<PhraseNote, 'part'>>

/** What is read of a library for some notes, for each sampler that plays any of them. */
const loadedFor = ({ shelf, instrument: { name, zones } }: Library, notes: readonly Stroke[]) =>
  loadZones(
    ...([shelf, name, zones] as const),
    notes.map(({ note, gain, durSec }) => ({ note, gain, seconds: durSec + RELEASE })),
    SAMPLER,
  )

/** Some notes on one sampler, for so many seconds. */
const sounding = (
  notes: readonly Stroke[],
  zones: PreparedZoneLoad,
  durationSec: number,
  params: Readonly<Record<string, number>> = {},
): Promise<PlanarAudio> => {
  const patch: Patch = {
    ...{ id: 'it', name: 'It', category: 'test', description: '', effects: [] },
    instrument: { ...SAMPLER, params: { ...SAMPLER.params, ...params } },
  }
  return renderPatch(patch, {
    ...{ durationSec, sampleRate: RATE, phrase: { notes }, zones, sliceMs: 0 },
  })
}

/** Until a second after the last of them. */
const lasting = (notes: readonly Stroke[]): number =>
  Math.max(...notes.map(({ atSec, durSec }) => atSec + durSec)) + 1

/**
 * Plays notes with what is read for them, and with everything. Answers how
 * many samples of the two are not the same, and what was handed over.
 */
async function both(library: Library, notes: readonly Stroke[]) {
  const [{ zones: load }, ...others] = await loadedFor(library, notes)
  expect(others).toEqual([])
  const heard = await sounding(notes, load, lasting(notes))
  expect(level(heard.channels[0])).toBeGreaterThan(1e-4)
  const all = await sounding(notes, everything(library), lasting(notes))
  return { apart: differing(heard, all), load }
}

/** The job of a part that plays this with a sound, and what is said of it. */
async function jobOf(sound: PartSound, play: string, over: JsonObject = {}) {
  const { bars = 1, tempo = 60, ...part } = over
  const { piece, issues } = await checkPiece(
    {
      ...{ title: 'A test', tempo },
      parts: { it: { sound: sound.id, feel: STRICT, ...part } },
      sections: { A: { bars, play: { it: play } } },
    },
    { finder: { find: () => Promise.resolve({ sound }) } },
  )
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  return prepare(piece, RATE).parts[0].work[0].job()
}

/**
 * The same of a part of a piece: how many samples are not what they would be
 * with each recording read to its end, and how long what was read of them is.
 */
async function inPart(library: Library, play: string, params: JsonObject, bars = 1) {
  const sound = await soundOf(library)
  const { plays } = sound
  if (plays.kind !== 'instrument' || !plays.ready) throw new Error('it is not made ready')
  const { ready } = plays
  let whole: PreparedZoneLoad | undefined
  const told: PartSound = {
    ...sound,
    plays: {
      ...plays,
      ready(notes) {
        const made = ready.call(this, notes)
        const zones: typeof made.zones = async (struck) => {
          const asked = struck.map((each) => ({ ...each, seconds: 1000 }))
          whole = (await made.zones(asked))[0].zones
          return made.zones(struck)
        }
        return { ...made, zones }
      },
    },
  }
  const job = await jobOf(told, play, { params, bars })
  const [hand, ...others] = job.hands ?? []
  expect(others).toEqual([])
  const { audio } = await renderStretch(job, { sliceMs: 0 })
  const all = await renderStretch({ ...job, hands: [{ ...hand, zones: whole }] }, { sliceMs: 0 })
  if (!hand.zones) throw new Error('nothing was read for it')
  expect(level(audio.channels[0])).toBeGreaterThan(1e-4)
  return { apart: differing(audio, all.audio), lengths: lengths(hand.zones) }
}

/** How long what was handed over is, for each recording, in seconds. */
const lengths = ({ samples }: PreparedZoneLoad): number[] =>
  samples.map(({ channels, sampleRate }) => channels[0].length / sampleRate)

// --- Which of them ------------------------------------------------------------------

/** How much there is of a frequency. */
function toneLevel(x: Float32Array, hz: number): number {
  let re = 0
  let im = 0
  x.forEach((value, i) => {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / x.length)
    const phase = (2 * Math.PI * hz * i) / RATE
    re += window * value * Math.cos(phase)
    im -= window * value * Math.sin(phase)
  })
  return Math.hypot(re, im)
}

describe('twelve recordings named by note', () => {
  const ROOTS = Array.from({ length: 12 }, (_, i) => 36 + 4 * i)
  /** An overtone that a recording has and the two beside it have not. */
  const marked = (root: number): number => [3, 5, 7][ROOTS.indexOf(root) % 3]
  const piano = ROOTS.map((root) => {
    const hz = noteFrequency(root)
    const [low, high] = [tone(hz, 0.3), tone(hz * marked(root), 0.1)]
    return kept(
      `Felt/Felt Piano ${noteName(root)}.wav`,
      take(1.2, (sec) => low(sec) + high(sec)),
      { heard: { pitch: { value: root, sure: 0.9 } } },
    )
  })
  const library = () => libraryOf(setOf(piano), piano)

  it('play as one instrument, each note the recording that is nearest', async () => {
    const all = library()
    const job = await jobOf(await soundOf(all), 'C2 D2 Eb2 G3 | Ab5 F#6', { bars: 2 })
    const { audio } = await renderStretch(job, { sliceMs: 0 })
    const nearest = [
      [36, 36],
      [38, 36],
      [39, 40],
      [55, 56],
      [80, 80],
      [90, 80],
    ]
    nearest.forEach(([note, root], beat) => {
      const heard = audio.channels[0].subarray((beat + 0.1) * RATE, (beat + 0.5) * RATE)
      const overtones = [3, 5, 7].map((times) => toneLevel(heard, noteFrequency(note) * times))
      expect(overtones.indexOf(Math.max(...overtones)), noteName(note)).toBe(
        [3, 5, 7].indexOf(marked(root)),
      )
      // In tune, and not a quarter tone to either side of it.
      const around = [-0.5, 0, 0.5].map((off) =>
        toneLevel(heard, noteFrequency(note + off) * marked(root)),
      )
      expect(around[1]).toBeGreaterThan(4 * Math.max(around[0], around[2]))
    })
    // And no more than these are read for it.
    expect(all.named()).toEqual(['C2', 'E2', 'Ab3', 'Ab5'].map((at) => `Felt Piano ${at}`).sort())
  })

  it('are an instrument of the family they are of, from their lowest key to their highest', async () => {
    const all = library()
    expect(await soundOf(all)).toMatchObject({
      ...{ id: all.instrument.id, content: all.instrument.id, name: all.instrument.name },
      // It goes on for an octave past its last recordings.
      ...{ role: 'chords', range: [24, 92] },
      plays: { patch: { instrument: { deviceId: 'zone-sampler', params: { tone: 18000 } } } },
    })
    expect((await soundOf(all)).drums).toBeUndefined()
  })
})

describe('recordings in layers and takes', () => {
  const cello = ['C2', 'G2', 'D3'].flatMap((note, n) =>
    [1, 2].flatMap((layer) =>
      [1, 2].map((take) =>
        kept(
          `Cello/Cello ${note} v${layer} rr${take}.wav`,
          rustle(100 * n + 10 * layer + take, 0.6, layer === 1 ? 44100 : 48000, take),
        ),
      ),
    ),
  )

  it('are read for the notes that play them, and heard as if all of them were', async () => {
    const library = libraryOf(setOf(cello), cello)
    const strokes: [note: number, gain: number][] = [
      [36, 0.3],
      [36, 0.9],
      [36, 0.3],
      [36, 0.3],
      [43, 0.9],
    ]
    const { apart } = await both(
      library,
      strokes.map(([note, gain], i) => ({ atSec: i * 0.4, durSec: 0.35, note, gain })),
    )
    expect(apart).toBe(0)
    // C2 softly three times over, which is its first take, its second and its first again.
    expect(library.named()).toEqual([
      'Cello C2 v1 rr1',
      'Cello C2 v1 rr2',
      'Cello C2 v2 rr1',
      'Cello G2 v2 rr1',
    ])
  })
})

describe('a note that several recordings could play', () => {
  const parts = ['One', 'Two', 'Three', 'Four', 'Five'].map((name, i) =>
    kept(`Odd/${name}.wav`, rustle(i, 0.3)),
  )
  const zone = (name: string, lowNote: number, highNote: number, over = {}): InstrumentZone => {
    const sound = parts.find(({ entry }) => entry.name === name)?.entry.id ?? ''
    return { sound, rootNote: highNote, lowNote, highNote, ...over }
  }
  /** One of two that take turns. */
  const turn = (position: number) => ({ turn: { group: 1, position, of: 2 } })

  it.each<{ it: string; zones: InstrumentZone[]; note: number; gain?: number; read: string[] }>([
    {
      it: 'the first four, where more would sound together',
      zones: ['Five', 'Four', 'Three', 'Two', 'One'].map((name) => zone(name, 60, 60)),
      note: 60,
      read: ['Five', 'Four', 'Three', 'Two'],
    },
    {
      it: 'what sounds of the first sixteen on its key',
      zones: [
        zone('One', 60, 60, turn(1)),
        ...Array.from({ length: 14 }, () => zone('Two', 60, 60, turn(2))),
        ...[zone('Three', 60, 60), zone('Four', 60, 60)],
      ],
      note: 60,
      read: ['One', 'Three'],
    },
    {
      it: 'the nearest keys, where none has the note',
      zones: [zone('One', 40, 44), zone('Two', 50, 52), zone('Three', 60, 64)],
      note: 56,
      read: ['Two'],
    },
    {
      it: 'the first of two notes that are as near, with what sounds with it',
      zones: [
        ...[zone('One', 40, 46), zone('Two', 54, 66, { rootNote: 54 })],
        ...[zone('Three', 54, 60), zone('Four', 40, 46)],
      ],
      note: 50,
      read: ['One', 'Four'],
    },
    {
      it: 'the nearest layer, where none is for so hard a stroke',
      zones: [zone('One', 60, 60, { highVelocity: 40 }), zone('Two', 60, 60, { highVelocity: 80 })],
      ...{ note: 60, gain: 1 },
      read: ['Two'],
    },
    {
      it: 'the layer of the whole velocity that a stroke is nearest to',
      zones: [zone('One', 60, 60, { highVelocity: 42 }), zone('Two', 60, 60, { lowVelocity: 43 })],
      ...{ note: 60, gain: 42.6 / 127 },
      read: ['Two'],
    },
  ])('reads $it', async ({ zones, note, gain = 0.8, read }) => {
    const library = libraryOf(instrumentOf(zones), parts)
    const { apart } = await both(library, [{ atSec: 0, durSec: 0.2, note, gain }])
    expect(apart).toBe(0)
    expect(library.named()).toEqual([...read].sort())
  })

  it('does not read one that takes its turn and is not heard', async () => {
    const zones = [
      ...['One', 'Two', 'Three', 'Four'].map((name) => zone(name, 60, 60)),
      // Four sound already. After this one it is the turn of the second take all the same.
      zone('Five', 60, 60, turn(1)),
      ...[zone('One', 61, 61, turn(1)), zone('Two', 61, 61, turn(2))],
    ]
    const library = libraryOf(instrumentOf(zones), parts)
    const { apart } = await both(
      library,
      [60, 61].map((note, i) => ({ atSec: 0.3 * i, durSec: 0.2, note, gain: 0.8 })),
    )
    expect(apart).toBe(0)
    expect(library.named()).toEqual(['Four', 'One', 'Three', 'Two'])
  })
})

/** An instrument of no order at all: zones over one another and with holes between them, in layers and in turns. */
function drawn(seed: number): { library: Library; notes: Parameters<typeof both>[1] } {
  const random = seededRandom(seed, 'an instrument that was drawn by lot')
  const whole = (low: number, high: number): number => low + Math.floor(random() * (high - low + 1))
  const one = <T>(all: readonly T[]): T => all[whole(0, all.length - 1)]
  const some = <T>(share: number, value: () => T): T | undefined =>
    random() < share ? value() : undefined
  const recordings = Array.from({ length: whole(3, 9) }, (_, i) =>
    kept(
      `Odd/Odd ${seed} ${i}.wav`,
      rustle(1000 * seed + i, 0.15 + random() * 1.5, one([16000, 22050, 48000]), whole(1, 2)),
    ),
  )
  const ends = (low: number, high: number): [number, number] => {
    const [a, b] = [whole(low, high), whole(low, high)]
    return [Math.min(a, b), Math.max(a, b)]
  }
  // Few of each, so that zones share them.
  const keys = Array.from({ length: whole(1, 5) }, () => ends(40, 80))
  const layers = [[0, 127] as const, ...Array.from({ length: whole(0, 3) }, () => ends(0, 127))]
  const zones = Array.from({ length: whole(2, 44) }, (): InstrumentZone => {
    const { entry, audio } = one(recordings)
    const frames = audio.channels[0].length
    const [lowNote, highNote] = one(keys)
    const [lowVelocity, highVelocity] = one(layers)
    const turns = some(0.6, () => whole(2, 4))
    return {
      ...{ sound: entry.id, rootNote: whole(45, 75), lowNote, highNote },
      ...{ lowVelocity, highVelocity },
      tuneCents: some(0.5, () => whole(-90, 90)),
      gainDb: some(0.5, () => whole(-9, 3)),
      pan: some(0.5, () => random() * 2 - 1),
      startFrame: some(0.3, () => whole(1, Math.round(frames / 4))),
      endFrame: some(0.3, () => whole(Math.round(frames / 2), frames)),
      loop: some(0.3, () => ({
        startFrame: whole(Math.round(frames / 4), Math.round(frames / 3)),
        endFrame: whole(Math.round(frames / 2.5), frames),
        crossfadeSec: some(0.5, () => random() * 0.02),
      })),
      // Not every turn has a take, and one group goes over several ranges of keys.
      turn:
        turns === undefined
          ? undefined
          : { group: whole(1, 4), position: whole(1, turns), of: turns },
    }
  })
  const notes = Array.from({ length: 14 }, (_, i) => ({
    atSec: i * 0.12,
    durSec: 0.05 + random() * 0.4,
    note: whole(30, 90),
    gain: random(),
  }))
  return { library: libraryOf(instrumentOf(zones), recordings), notes }
}

describe('an instrument of any zones at all', () => {
  it('is heard to the sample as it is with everything loaded', async () => {
    let read = 0
    let there = 0
    for (let seed = 1; seed <= 20; seed += 1) {
      const { library, notes } = drawn(seed)
      const { apart } = await both(library, notes)
      expect(apart, `the instrument of seed ${seed}`).toBe(0)
      read += new Set(library.reads).size
      there += new Set(library.instrument.zones.map(({ sound }) => sound)).size
    }
    expect(read).toBeLessThan(there)
  })
})

describe('notes that need more than one sampler holds', () => {
  afterEach(() => {
    room.floats = CAPACITY.poolFloats
  })

  it('are heard as they would be if one held all of it', async () => {
    const random = seededRandom(1, 'a drummer of a test')
    const LAYERS = [0, 40, 80, 128]
    const recordings: Kept[] = []
    const zones = [36, 38, 42, 46, 49, 51].flatMap((key) =>
      [0, 1, 2].flatMap((layer) =>
        [1, 2, 3, 4].map((position): InstrumentZone => {
          const path = `Kit/${key} v${layer} rr${position}.wav`
          const one = kept(path, rustle(recordings.length, 0.25))
          recordings.push(one)
          return {
            ...{ sound: one.entry.id, rootNote: key, lowNote: key, highNote: key },
            ...{ lowVelocity: LAYERS[layer], highVelocity: LAYERS[layer + 1] - 1 },
            turn: { group: 10 * key + layer, position, of: 4 },
          }
        }),
      ),
    )
    const keys = zones.map(({ rootNote }) => rootNote)
    const strokes = Array.from({ length: 120 }, (_, i) => ({
      ...{ atSec: 0.05 * i, durSec: 0.2 },
      ...{ note: keys[Math.floor(random() * keys.length)], gain: 0.05 + 0.95 * random() },
    }))
    const library = libraryOf(instrumentOf(zones), recordings)
    // Sixteen of the 72.
    room.floats = 200_000
    const loaded = await loadedFor(library, strokes)
    expect(loaded).toHaveLength(5)
    expect(loaded.flatMap(({ notes }) => notes).sort((a, b) => a - b)).toEqual(
      strokes.map((_, i) => i),
    )

    // So softly that the end of a sampler bends nothing, and several can be added.
    const quiet = { volume: -40 }
    const all = await sounding(strokes, everything(library), lasting(strokes), quiet)
    const sum = new Float32Array(all.channels[0].length)
    for (const { notes, zones: load } of loaded) {
      const those = notes.map((i) => strokes[i])
      const { channels } = await sounding(those, load, lasting(strokes), quiet)
      channels[0].forEach((x, i) => (sum[i] += x))
    }
    const apart = sum.map((x, i) => x - all.channels[0][i])
    expect(level(apart)).toBeLessThan(1e-4 * level(sum))
  })
})

// --- How much of them ---------------------------------------------------------------

describe('a recording that is longer than its note', () => {
  const SLOW = 8000
  const bowls = [48, 60, 72].map((root) =>
    kept(`Bowls/Bowl ${noteName(root)}.wav`, rustle(root, 20, SLOW)),
  )
  const library = () => libraryOf(setOf(bowls), bowls)
  /** A note is 60 dB down after its release, and the sampler lets go of it at 100. */
  const GONE = (RELEASE * 100) / 60

  it('is read for as long as the note is heard, at the speed it goes by', async () => {
    const all = library()
    const { apart, load } = await both(all, [{ atSec: 0, durSec: 1, note: 60, gain: 0.8 }])
    expect(apart).toBe(0)
    const [sec] = lengths(load)
    expect(sec).toBeGreaterThan(1 + GONE)
    expect(sec).toBeLessThan(1 + GONE + 0.1)
    // An octave up it goes by twice as fast.
    const high = await both(all, [{ atSec: 0, durSec: 1, note: 84, gain: 0.8 }])
    expect(high.apart).toBe(0)
    expect(lengths(high.load)[0]).toBeGreaterThan(2 * (1 + GONE))
    expect(lengths(high.load)[0]).toBeLessThan(2 * (1 + GONE) + 0.1)
  })

  it('is read for the longest of the notes that play it', async () => {
    const { apart, load } = await both(library(), [
      { atSec: 0, durSec: 0.2, note: 60, gain: 0.8 },
      { atSec: 0.5, durSec: 2, note: 60, gain: 0.8 },
      { atSec: 3, durSec: 0.2, note: 61, gain: 0.8 },
    ])
    expect(apart).toBe(0)
    expect(load.samples).toHaveLength(1)
    expect(lengths(load)[0]).toBeGreaterThan(2 + GONE)
    expect(lengths(load)[0]).toBeLessThan(2 + GONE + 0.1)
  })

  it('is read farther for a part that has it an octave up, or lets it ring', async () => {
    const usual = await inPart(library(), 'C4', { release: RELEASE })
    expect(usual.apart).toBe(0)
    expect(usual.lengths[0]).toBeLessThan(1 + GONE + 0.1)
    // Eleven semitones and a hundred cents are the octave.
    const changed = await inPart(library(), 'C4', { tune: 11, fine: 100, release: 3 })
    expect(changed.apart).toBe(0)
    // Five seconds until 100 dB, and all of it at twice the speed.
    expect(changed.lengths[0]).toBeGreaterThan(2 * (1 + 5))
    expect(changed.lengths[0]).toBeLessThan(2 * (1 + 5) * 1.02)
  })

  it('is read to the very end of a long release, which is a little longer than it says', async () => {
    // The second note goes on until the first has gone, so that its very end is rendered.
    const play = 'C4:1 r:3 | r:4 | r:4 | C5:1 r:3'
    const { apart, lengths } = await inPart(library(), play, { release: 11 }, 4)
    expect(apart).toBe(0)
    // And not to its own end.
    expect(lengths[0]).toBeLessThan(20)
  })

  it('is read far enough for a key that is so far under it that it can go by no slower', async () => {
    // A frame of its 8,000 a second would last for 32 times 6 of the 48,000 that are rendered.
    // The sampler has none last for longer than 64.
    const far = [kept('Far/Glass.wav', rustle(1, 4, SLOW))]
    const zones = [{ sound: far[0].entry.id, rootNote: 96, lowNote: 36, highNote: 96 }]
    const { apart } = await both(libraryOf(instrumentOf(zones), far), [
      { atSec: 0, durSec: 2, note: 36, gain: 0.8 },
    ])
    expect(apart).toBe(0)
  })

  it('is read a little past its note, since the end of what there is fades', async () => {
    const { apart } = await inPart(library(), 'C4', { release: 0.01 })
    expect(apart).toBe(0)
  })

  /** A bowl on one key, in a zone that says more of it, for a note of five seconds. */
  const struck = (over: Partial<InstrumentZone>) => {
    const key = { rootNote: 60, lowNote: 60, highNote: 60 }
    const zones = [{ sound: bowls[0].entry.id, ...key, ...over }]
    return both(libraryOf(instrumentOf(zones), bowls), [
      { atSec: 0, durSec: 5, note: 60, gain: 0.8 },
    ])
  }

  it.each<[what: string, over: Partial<InstrumentZone>]>([
    ['is played once', {}],
    ['would go round past it', { loop: { startFrame: SLOW, endFrame: 4 * SLOW } }],
  ])('is read no farther than the end of its zone where it %s', async (_, over) => {
    const { apart, load } = await struck({ ...over, endFrame: 2 * SLOW })
    expect(apart).toBe(0)
    expect(lengths(load)[0]).toBeCloseTo(2, 2)
  })

  it('is read for as long as its note where its loop is too short to go round', async () => {
    const { apart, load } = await struck({ loop: { startFrame: 100, endFrame: 102 } })
    expect(apart).toBe(0)
    expect(lengths(load)[0]).toBeGreaterThan(5 + GONE)
  })

  it('is read to the end of its loop where it has one', async () => {
    const organ = [48, 60, 72].map((root) =>
      kept(`Organ/Organ ${noteName(root)}.wav`, rustle(root, 10, SLOW), {
        facts: { loop: { startFrame: SLOW, endFrame: 2 * SLOW } },
      }),
    )
    const { apart, load } = await both(libraryOf(setOf(organ), organ), [
      { atSec: 0, durSec: 6, note: 60, gain: 0.8 },
    ])
    expect(apart).toBe(0)
    expect(lengths(load)).toEqual([2])
  })
})
