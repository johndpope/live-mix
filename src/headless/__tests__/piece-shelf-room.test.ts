// An instrument of a person's library that asks for more than one sampler has
// room for: how its notes are shared out among several, what is left out of it
// where that is still too much, and that nothing is read in vain.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import type * as Sampler from '../../dsp/devices/zone-sampler.gen'
import { madeSound } from '../../library/__tests__/made-sounds'
import { idOfText } from '../../library/entry'
import { type InstrumentZone, type LibraryInstrument, type LibrarySound } from '../../library/types'
import { type PartSound } from '../piece/format'
import { type Shelf, shelfSound } from '../piece/shelf'
import { RATE } from './context-support'
import { bowed, lateness, type Recorded, soundingOf, soundOf, workFor } from './shelf-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

// Short recordings fill a sampler that is said to hold a hundredth of what it does,
// and fewer of them than it has zones.
vi.mock('../../dsp/devices/zone-sampler.gen', async (original) => {
  const { ZONE_SAMPLER_DEVICE: device, ...sampler } = await original<typeof Sampler>()
  const zones = { maxZones: 0, ...device.zones, maxSamples: 400, poolFloats: 160_000 }
  return { ...sampler, ZONE_SAMPLER_DEVICE: { ...device, zones } }
})

/** A recording with nothing to hear in it: how long it is, and in how many channels, is what counts here. */
const recorded = (path: string, number: number, seconds: number, channels: number): LibrarySound =>
  madeSound(path, { number, seconds, heard: { channels, sampleRate: RATE } })

/** An instrument of these zones, in a library that tells which recordings are read for it. */
async function instrumentOf(zones: readonly InstrumentZone[], sounds: readonly LibrarySound[]) {
  const instrument: LibraryInstrument = {
    ...{ type: 'instrument', id: idOfText(JSON.stringify(zones)), name: 'Odd', made: 'sfz', zones },
    family: { value: 'unknown', from: 'sound', sure: 0.2 },
    ...{ lowNote: 0, highNote: 127, tags: [], notes: [], places: [] },
  }
  const of = (id: string) => sounds.find((sound) => sound.id === id)
  const reads: string[] = []
  const reading = { now: 0, most: 0 }
  const shelf: Shelf = {
    get: (id) => (id === instrument.id ? instrument : of(id)),
    missing: () => Promise.resolve(null),
    audio: async (id) => {
      const sound = of(id)
      if (!sound) throw new Error(`there is no ${id}`)
      reads.push(sound.name)
      reading.now += 1
      reading.most = Math.max(reading.most, reading.now)
      for (let turn = 0; turn < 5; turn += 1) await Promise.resolve()
      reading.now -= 1
      const { seconds, channels } = sound.heard
      const silence = new Float32Array(Math.round(seconds * RATE))
      return { channels: Array.from({ length: channels }, () => silence), sampleRate: RATE }
    },
    credit: () => undefined,
  }
  const found = await shelfSound(shelf, instrument.id)
  if (!found || 'wrong' in found) throw new Error(found?.wrong ?? 'there is no such instrument')
  const { plays } = found.sound
  if (plays.kind !== 'instrument' || !plays.zones) throw new Error('it has no zones to read')
  return { plays: plays as Required<typeof plays>, reads, reading }
}

const LAYERS = { soft: [0, 42], firm: [43, 84], hard: [85, 127] } as const
type Layer = keyof typeof LAYERS
/** How hard a note is struck for each of them. */
const STRUCK: Readonly<Record<Layer, number>> = { soft: 0.2, firm: 0.5, hard: 0.9 }

interface Stroke {
  readonly layer: Layer
  readonly note: number
  readonly seconds?: number
}
interface Place extends Stroke, Pick<InstrumentZone, 'turn'> {
  /** The highest key that plays it, where that is not its own. */
  readonly upTo?: number
  /** How long its recording is, where that is not as long as the others. */
  readonly lasts?: number
}

const on = (layer: Layer, keys: readonly number[]): Stroke[] =>
  keys.map((note) => ({ layer, note }))

/** So many keys beside each other. */
const keysFrom = (lowest: number, count: number): number[] =>
  Array.from({ length: count }, (_, i) => lowest + i)

/** Takes of a key that are played in turn. */
const takesOf = (note: number, count: number, lasts?: number): Place[] =>
  Array.from({ length: count }, (_, i) => ({
    ...{ layer: 'firm', note, lasts },
    turn: { group: note, position: i + 1, of: count },
  }))

/** How long its recordings are. In two channels, nine of them are as many as a sampler has room for. */
const SECONDS = 0.18

/** What is loaded of a piano for some strokes, each held to its end unless told: what was read, and each sampler. */
async function loaded(has: readonly Place[], strokes: readonly Stroke[] = has) {
  const sounds = has.map(({ layer, note, turn, lasts = SECONDS }, number) =>
    recorded(
      `Grand/${layer} ${note}${turn ? ` take ${turn.position}` : ''}.wav`,
      ...([number, lasts, 2] as const),
    ),
  )
  const zones = has.map(({ layer, note, upTo = note, turn }, i): InstrumentZone => {
    const [lowVelocity, highVelocity] = LAYERS[layer]
    const keys = { rootNote: note, lowNote: note, highNote: upTo }
    return { sound: sounds[i].id, ...keys, lowVelocity, highVelocity, turn }
  })
  const { plays, reads } = await instrumentOf(zones, sounds)
  const { patch } = plays
  const params = { ...patch.instrument.params, release: 0.01 }
  const its = { ...plays, patch: { ...patch, instrument: { ...patch.instrument, params } } }
  const samplers = await its.zones(
    strokes.map(({ layer, note, seconds = 1 }) => ({ note, gain: STRUCK[layer], seconds })),
  )
  return {
    read: reads.sort(),
    strokes: samplers.map(({ notes }) => notes),
    /** How many recordings each of them holds, and in how many channels. */
    holds: samplers.map(({ zones: { samples } }) => [
      samples.length,
      ...new Set(samples.map(({ channels }) => channels.length)),
    ]),
    seconds: [
      ...new Set(
        samplers.flatMap(({ zones: { samples } }) =>
          samples.map(({ channels }) => channels[0].length / RATE),
        ),
      ),
    ],
  }
}

const named = (layer: Layer, keys: readonly number[]): string[] =>
  keys.map((key) => `${layer} ${key}`)

describe('more than one sampler holds', () => {
  it('is shared out among as many as it takes, and nothing of it is left out', async () => {
    const keys = keysFrom(40, 20)
    expect(await loaded(on('firm', keys))).toEqual({
      read: named('firm', keys),
      // Each stroke is played by one of them.
      strokes: [keysFrom(0, 9), keysFrom(9, 9), [18, 19]],
      holds: [
        [9, 2],
        [9, 2],
        [2, 2],
      ],
      seconds: [SECONDS],
    })
  })

  it('has all strokes that take turns in one, so that each take has its own', async () => {
    const keys = keysFrom(40, 5)
    const strokes = Array.from(
      { length: 30 },
      (_, i) => ({ layer: 'firm', note: 40 + (i % 5) }) as const,
    )
    const { read, ...made } = await loaded(
      keys.flatMap((note) => takesOf(note, 4)),
      strokes,
    )
    expect(read).toHaveLength(20)
    expect(made.holds).toEqual([
      [8, 2],
      [8, 2],
      [4, 2],
    ])
    const played = made.strokes.map((those) => those.map((i) => strokes[i].note))
    expect(played).toEqual(
      [[40, 41], [42, 43], [44]].map((those) => Array.from({ length: 6 }, () => those).flat()),
    )
  })

  it('has takes in one with all that any key chooses among together with them', async () => {
    const onTwoKeys = (lowest: number): Place[] =>
      takesOf(lowest, 2).map((take) => ({ ...take, upTo: lowest + 1 }))
    const { strokes, holds } = await loaded(
      [62, 61, 60].flatMap(onTwoKeys).concat(takesOf(80, 5)),
      // The third of them takes a turn of what the first did and of what the second did.
      on('firm', [63, 61, 62, 60, 80, 80, 80, 80, 80]),
    )
    expect(strokes).toEqual([keysFrom(0, 4), keysFrom(4, 5)])
    expect(holds).toEqual([
      [6, 2],
      [5, 2],
    ])
  })

  it('has a recording once in one of them, however many of its zones are played', async () => {
    const sounds = keysFrom(0, 12).map((i) => recorded(`Kit/Hit ${i}.wav`, i, SECONDS, 2))
    // Each of them on three keys.
    const zones = keysFrom(40, 36).map((key, i): InstrumentZone => ({
      ...{ sound: sounds[i % 12].id, rootNote: key, lowNote: key, highNote: key },
    }))
    const { plays, reads } = await instrumentOf(zones, sounds)
    const samplers = await plays.zones(
      keysFrom(40, 36).map((note) => ({ note, gain: 0.8, seconds: 1 })),
    )
    expect(samplers.map(({ notes, zones: { samples } }) => [notes.length, samples.length])).toEqual(
      [
        [27, 9],
        [9, 3],
      ],
    )
    expect(reads).toHaveLength(12)
  })

  it.each([
    ['recordings', 400, (i: number) => i],
    ['zones', 512, (i: number) => i % 10],
  ])('is as many %s as that as well, however short they are', async (_, most, which) => {
    const hits = keysFrom(0, 640).map((i) => recorded(`Kit/Hit ${i}.wav`, i, 0.004, 1))
    // Five layers on every key.
    const zones = hits.map((_, i): InstrumentZone => {
      const [key, layer] = [i % 128, Math.floor(i / 128)]
      const velocity = {
        lowVelocity: 25 * layer,
        highVelocity: layer === 4 ? 127 : 25 * layer + 24,
      }
      return { sound: hits[which(i)].id, rootNote: key, lowNote: key, highNote: key, ...velocity }
    })
    const { plays } = await instrumentOf(zones, hits)
    const struck = zones.map(({ rootNote, lowVelocity = 0 }) => ({
      ...{ note: rootNote, gain: (lowVelocity + 5) / 127, seconds: 1 },
    }))
    // What is struck again asks for no more.
    const samplers = await plays.zones([...struck, ...struck])
    expect(samplers.map(({ notes }) => notes.length)).toEqual([2 * most, 2 * (640 - most)])
  })

  it('is thinned out where its takes have to stay together, and nowhere else', async () => {
    const others = keysFrom(70, 5)
    const { read, holds } = await loaded(
      [...takesOf(60, 10), ...takesOf(62, 16, 0.21), ...on('firm', others)],
      [
        ...Array.from({ length: 10 }, () => on('firm', [60, 62])).flat(),
        ...on('firm', [...others, ...Array.from({ length: 10 }, () => 62)]),
      ],
    )
    // One channel is made of two, and where that is not enough one take is left, in both.
    expect(holds).toEqual([
      [1, 2],
      [10, 1],
      [5, 2],
    ])
    expect(read).toEqual(
      [
        'firm 62 take 1',
        ...keysFrom(1, 10).map((take) => `firm 60 take ${take}`),
        ...named('firm', others),
      ].sort(),
    )
  })
})

describe('more than there is room for in eight samplers', () => {
  it('leaves out the layer that the fewest notes play, but where a key has no other', async () => {
    const keys = keysFrom(40, 35)
    const { read, holds, seconds } = await loaded([
      ...on('soft', [40, 41, 90]),
      ...on('firm', keys),
      ...on('hard', keys),
    ])
    expect(read).toEqual([...named('firm', keys), ...named('hard', keys), 'soft 90'])
    expect(holds).toEqual([...Array.from({ length: 7 }, () => [9, 2]), [8, 2]])
    expect(seconds).toEqual([SECONDS])
  })

  it('leaves out one layer after another until the rest has room', async () => {
    const keys = keysFrom(40, 40)
    const { read, holds } = await loaded(
      [...on('soft', keys), ...on('firm', keys), ...on('hard', keys)],
      [...on('soft', keys.slice(2)), ...on('firm', keys), ...on('hard', keys.slice(1))],
    )
    expect(read).toEqual(named('firm', keys))
    expect(holds).toEqual([...Array.from({ length: 4 }, () => [9, 2]), [4, 2]])
  })

  it('folds two channels into one where there is no layer to leave out', async () => {
    const keys = keysFrom(20, 80)
    const { read, strokes, holds } = await loaded(on('firm', keys))
    expect(read).toEqual(named('firm', keys))
    expect(holds).toEqual(Array.from({ length: 8 }, () => [10, 1]))
    expect(strokes.flat().sort((a, b) => a - b)).toEqual(keysFrom(0, 80))
  })

  it('has each note sound to its end where every other key is left out', async () => {
    const keys = keysFrom(40, 40)
    // All of them take turns with each other, so that they stay in one.
    const has = keys.map((note): Place => ({
      ...{ layer: 'firm', note },
      turn: { group: 1, position: 1, of: 1 },
    }))
    // The short ones stay at first, and have the long ones beside them to play.
    const strokes = keys.map((note, i): Stroke => ({
      ...{ layer: 'firm', note },
      seconds: i % 2 ? 1 : 0.05,
    }))
    const { read, holds, seconds } = await loaded(has, strokes)
    expect(read).toEqual(keys.filter((_, i) => i % 4 === 0).map((key) => `firm ${key} take 1`))
    expect({ holds, seconds }).toEqual({ holds: [[10, 1]], seconds: [SECONDS] })
  })

  it('is refused before it is read where nothing that is left out would help', async () => {
    const sounds = [2, 3.5, 2].map((seconds, i) => recorded(`Odd/${i}.wav`, i, seconds, 1))
    const zones = sounds.map(({ id }, i) => ({
      ...{ sound: id, rootNote: 60 + i, lowNote: 60 + i, highNote: 60 + i },
    }))
    const { plays, reads } = await instrumentOf(zones, sounds)
    const struck = [60, 61, 62].map((note) => ({ note, gain: 0.8, seconds: 4 }))
    await expect(plays.zones(struck)).rejects.toThrow(/^live-mix: "Odd" cannot be played: it needs/)
    expect(reads).toEqual([])
  })
})

describe('the reading of recordings', () => {
  it('reads each once for one asking, and four at a time', async () => {
    const sounds = keysFrom(0, 10).map((i) => recorded(`Kit/Hit ${i}.wav`, i, 0.2, 1))
    // Each of them on two keys, so that two zones play it.
    const keys = sounds.flatMap(({ id }, i) => [40 + i, 60 + i].map((key) => ({ id, key })))
    const { plays, reads, reading } = await instrumentOf(
      keys.map(({ id, key }) => ({ sound: id, rootNote: key, lowNote: key, highNote: key })),
      sounds,
    )
    expect(reads).toEqual([])
    const [{ zones }] = await plays.zones(
      keys.map(({ key }) => ({ note: key, gain: 0.8, seconds: 1 })),
    )
    expect(zones.samples).toHaveLength(10)
    expect(reads.sort()).toEqual(sounds.map(({ name }) => name))
    expect(reading.most).toBe(4)
  })
})

describe('a recorded instrument that is made ready', () => {
  const KEYS = [56, 60, 64]
  /** Three keys in three layers, the softest of which takes long to speak. A sampler holds no two of its recordings whole. */
  const layered = (loop?: InstrumentZone['loop']): Promise<PartSound> =>
    soundOf(
      KEYS.flatMap((note) =>
        [
          { before: 0.3, db: -12, zone: { highVelocity: 42 } },
          { before: 0.05, db: -4, zone: { lowVelocity: 43, highVelocity: 84 } },
          { before: 0.05, db: 0, zone: { lowVelocity: 85 } },
        ].map(({ zone, ...how }): Recorded => ({
          ...{ note, audio: bowed(note, how) },
          zone: { ...zone, loop, lowNote: note - 2, highNote: note + 1 },
        })),
      ),
    )

  it('is heard when it is written as well where one of its layers is left out', async () => {
    // Each goes round over all of it, so that nine samplers would hold them.
    const sound = await layered({ startFrame: 0.08 * RATE, endFrame: 3 * RATE })
    const written = [...on('firm', KEYS), ...on('soft', KEYS), ...on('hard', KEYS)]
      .concat(on('firm', KEYS), on('hard', KEYS))
      .map(({ layer, note }, i) => ({
        ...{ note, gain: STRUCK[layer], atSec: 0.5 + 1.5 * i, durSec: 0.5 },
      }))
    for (const slurred of [false, true]) {
      const { notes, left, jobs } = await soundingOf(
        await workFor(
          sound,
          written.map((each) => ({ ...each, slurred })),
        ),
      )
      const hands = jobs.flatMap((job) => job.hands ?? [])
      expect(hands.map(({ zones }) => zones?.samples.length)).toEqual([1, 1, 1, 1, 1, 1])
      for (const note of notes) {
        expect(Math.abs(lateness(left, note)), `the note at ${note.atSec}`).toBeLessThan(0.025)
      }
    }
  })

  it('leaves out no more than there is no room for, until what it plays has died away', async () => {
    const sound = await layered()
    const over = { part: { params: { release: 0.25 } } }
    /** How many recordings play a note of each in every layer, of those that are struck and of those that are slurred, and whether all are as early as each other. */
    const held = async (durSec: number, ...slurred: number[]) => {
      const written = [...on('hard', KEYS), ...on('firm', KEYS), ...on('soft', KEYS)]
      const { work } = await workFor(
        sound,
        written.map(({ layer, note }, i) => ({
          ...{ note, gain: STRUCK[layer], durSec, atSec: 2 * i, slurred: slurred.includes(i) },
        })),
        { over },
      )
      const { hands = [] } = await work[0].job()
      const [struck, gone] = [false, true].map((those) =>
        hands
          .filter(({ settings }) => !!settings === those)
          .reduce((sum, { zones }) => sum + (zones?.samples.length ?? 0), 0),
      )
      const times = hands
        .filter(({ settings }) => !settings)
        .flatMap(({ notes }) => notes.map(({ at }) => at))
        .sort((a, b) => a - b)
      const apart = times.slice(1).map((at, i) => at - times[i])
      return [struck, gone, new Set(apart).size === 1]
    }
    // A sampler has room for two of them for as long as each is heard for a second and two thirds.
    expect(await held(0.9)).toEqual([9, 0, false])
    expect(await held(1.5)).toEqual([6, 0, true])
    // What is slurred has as much room of its own.
    expect(await held(1.5, 8)).toEqual([8, 1, false])
  })
})
