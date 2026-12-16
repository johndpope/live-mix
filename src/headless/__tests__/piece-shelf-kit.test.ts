// A kit of a person's own drums as a part of a piece: what its drums are
// called, and that a pattern that says `snare` plays the snare.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { madeSound, type Making } from '../../library/__tests__/made-sounds'
import { soundId } from '../../library/entry'
import { readInstrumentFile } from '../../library/instrument-file'
import { type LibraryInstrument, type LibrarySound, type SoundFamily } from '../../library/types'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { drumNamed } from '../piece/drums'
import { type PartSound } from '../piece/format'
import { prepare } from '../piece/prepare'
import { type Shelf, shelfSound } from '../piece/shelf'
import { renderStretch } from '../piece/stretch-job'
import { RATE } from './context-support'
import { STRICT, take, tone } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

// --- A kit in memory ----------------------------------------------------------------

interface Kept {
  readonly entry: LibrarySound
  readonly audio: PlanarAudio
}

/** Each recording of a kit has a tone of its own, so that it can be told which one is heard. */
const toneOf = (place: number): number => 300 * 1.35 ** place

/** Recordings by where they lie, in order. */
const recordingsOf = (paths: readonly string[], making: Making = {}): Kept[] =>
  paths.map((path, place) => {
    const at = tone(toneOf(place), 0.5)
    const audio = take(0.15, (sec) => at(sec) * Math.exp(-sec * 25))
    const heard = { channels: 1, sampleRate: RATE, ...making.heard }
    const entry = madeSound(path, { seconds: 0.15, ...making, heard })
    return { entry: { ...entry, id: soundId(audio.channels, RATE) }, audio }
  })

/** A kit as its file puts it together: each recording on its key. */
async function kitOf(
  name: string,
  recordings: readonly Kept[],
  keys: readonly (number | string)[],
): Promise<{ instrument: LibraryInstrument; shelf: Shelf }> {
  const at = (key: number | string) => (typeof key === 'number' ? `key=${key}` : key)
  const instrument = await readInstrumentFile(
    recordings.map((_, place) => `<region> sample=${place}.wav ${at(keys[place])}`).join('\n'),
    'sfz',
    {
      include: () => Promise.resolve(undefined),
      sound: ({ name }) => Promise.resolve(recordings[parseInt(name, 10)].entry),
    },
    name,
  )
  if (!('zones' in instrument)) throw new Error(JSON.stringify(instrument))
  const of = (id: string): Kept | undefined => recordings.find(({ entry }) => entry.id === id)
  const shelf: Shelf = {
    get: (id) => (id === instrument.id ? instrument : of(id)?.entry),
    missing: () => Promise.resolve(null),
    audio: (id) => Promise.resolve(of(id)?.audio ?? { channels: [], sampleRate: RATE }),
    credit: () => undefined,
  }
  return { instrument, shelf }
}
type Kit = Awaited<ReturnType<typeof kitOf>>

async function soundOf({ instrument, shelf }: Kit): Promise<PartSound> {
  const found = await shelfSound(shelf, instrument.id)
  if (!found || 'wrong' in found) throw new Error(found?.wrong ?? 'there is no such sound')
  return found.sound
}

/** The drums of a kit of these files, put on keys from `lowest` up. */
async function drumsOf(paths: readonly string[], lowest = 84, making?: Making) {
  const keys = paths.map((_, i) => lowest + i)
  return (await soundOf(await kitOf('Dusty Kit', recordingsOf(paths, making), keys))).drums
}

/** How much there is of a frequency. */
function toneLevel(x: Float32Array, hz: number): number {
  let re = 0
  let im = 0
  x.forEach((value, i) => {
    const phase = (2 * Math.PI * hz * i) / RATE
    re += value * Math.cos(phase)
    im -= value * Math.sin(phase)
  })
  return Math.hypot(re, im)
}

/** Which recording is heard at each beat of a bar, by its place among them. Null where nothing is. */
async function heardIn({ instrument, shelf }: Kit, steps: JsonObject): Promise<(number | null)[]> {
  const { piece, issues } = await checkPiece(
    {
      ...{ title: 'A test', tempo: 120 },
      parts: { it: { sound: instrument.id, feel: STRICT } },
      sections: { A: { bars: 1, play: { it: { steps } } } },
    },
    {
      finder: {
        find: async (asked) => (await shelfSound(shelf, asked)) ?? { wrong: `has no ${asked}` },
      },
    },
  )
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  const job = await prepare(piece, RATE).parts[0].work[0].job()
  const [left] = (await renderStretch(job, { sliceMs: 0 })).audio.channels
  return [0, 1, 2, 3].map((beat) => {
    const bit = left.subarray((beat / 2) * RATE, (beat / 2 + 0.1) * RATE)
    const levels = instrument.zones.map((_, place) => toneLevel(bit, toneOf(place)))
    const most = Math.max(0, ...levels)
    return most > 1 ? levels.indexOf(most) : null
  })
}

// --- By the names of its files ------------------------------------------------------

describe('a kit of named recordings', () => {
  const NINE = [
    ...['Kick 01', 'Snare Tight', 'Hat Closed', 'Hat Open', 'Clap'],
    ...['Rimshot', 'Tom Low', 'Tom High', 'Crash'],
  ]
  // Where a pad of its own has them, and no map.
  const KEYS = [60, 61, 62, 63, 64, 65, 66, 67, 68]
  const nine = () => kitOf('Dusty Kit', recordingsOf(NINE.map((name) => `Dusty/${name}.wav`)), KEYS)

  it('is played by the names of its drums', async () => {
    const kit = await nine()
    const steps = {
      ...{ kick: 'x...|....|....|....', snare: '....|x...|....|....' },
      ...{ hat: '....|....|x...|....', 'open hat': '....|....|....|x...' },
    }
    const flat = Object.entries(steps).map(([drum, row]) => [drum, row.replaceAll('|', '')])
    expect(await heardIn(kit, Object.fromEntries(flat) as JsonObject)).toEqual([0, 1, 2, 3])
  })

  it('has all of them, in place of a lowest and a highest note', async () => {
    const sound = await soundOf(await nine())
    expect(sound.role).toBe('drums')
    expect(sound.range).toBeUndefined()
    expect(sound.drums).toEqual({
      ...{ kick: 60, snare: 61, 'closed hat': 62, 'open hat': 63, clap: 64 },
      ...{ rim: 65, 'low tom': 66, 'high tom': 67, crash: 68 },
    })
  })
})

describe('the name of a drum', () => {
  it.each([
    ['Hat Closed', 'closed hat'],
    ['CH 02', 'closed hat'],
    ['HiHat 3', 'closed hat'],
    ['OH 1', 'open hat'],
    ['Hat Half Open', 'open hat'],
    ['Hat Half', 'open hat'],
    ['Pedal Hat', 'pedal hat'],
    ['HiHat Foot', 'pedal hat'],
    ['Floor Tom', 'floor tom'],
    ['LT', 'low tom'],
    ['Mid Tom', 'mid tom'],
    ['Hi Tom', 'high tom'],
    ['Tom 1', 'tom'],
    ['Ride Edge', 'ride'],
    ['Ride Bell', 'ride bell'],
    ['Splash', 'splash'],
    ['Cymbal 2', 'crash'],
    ['Sidestick', 'rim'],
    ['Finger Snap', 'clap'],
    ['Conga Hi', 'high conga'],
    ['Low Bongo', 'low bongo'],
    ['Cowbell', 'cowbell'],
    ['Perc 4', 'percussion'],
    ['Maracas', 'shaker'],
    // No drum, so it keeps the name it has.
    ['Laser Zap', 'Laser Zap'],
  ])('is what its file says: %s', async (file, drum) => {
    const drums = await drumsOf(['Kick.wav', 'Snare.wav', 'Kick 2.wav', `${file}.wav`])
    expect(drums?.[drum]).toBe(87)
  })

  it('counts those that would be called the same, from the lowest key up', async () => {
    const files = ['Snares/Wide', 'Snares/Tight', 'Kick', 'Snares/Brushed', 'Hat']
    const recordings = recordingsOf(files.map((file) => `${file}.wav`))
    expect(
      (await soundOf(await kitOf('Dusty Kit', recordings, [88, 85, 86, 84, 87]))).drums,
    ).toEqual({ snare: 84, 'snare 2': 85, kick: 86, 'closed hat': 87, 'snare 3': 88 })
  })

  it.each([
    ['Open Hats/Hat 01', 'open hat'],
    ['OH/Hat 04', 'open hat'],
    ['Cymbals/Ride/Cymbal_01', 'ride'],
    ['Splashes/Cym 1', 'splash'],
    ['Floor Toms/Tom 01', 'floor tom'],
    ['Tambourines/Perc 2', 'tambourine'],
    // The folder of these drums before those around it.
    ['Open Air Kit/Closed Hats/Hat 1', 'closed hat'],
    ['High Quality/Floor Toms/Tom 1', 'floor tom'],
  ])('is what its folder says where its file does not: %s', async (file, drum) => {
    expect(await drumsOf([`${file}.wav`])).toEqual({ [drum]: 84 })
  })

  it('is that of its own file where a folder says another', async () => {
    const drums = await drumsOf(['Hats/Open/Closed Hat.wav', 'Hats/Open/Hat 1.wav', 'Kick.wav'])
    expect(drums).toEqual({ 'closed hat': 84, 'open hat': 85, kick: 86 })
  })

  it('is the one that a person gave it where its file or its folder says another', async () => {
    const named = [{ by: 'person', name: 'Open Hat' }] as const
    const open = await drumsOf(['Closed Hat.wav'], 84, { corrections: named })
    expect(open).toEqual({ 'open hat': 84 })
    const tagged = [{ by: 'person', tag: ['closed'] }] as const
    const closed = await drumsOf(['Open Hats/Hat 1.wav'], 84, { corrections: tagged })
    expect(closed).toEqual({ 'closed hat': 84 })
  })

  it('is that of a tom, whatever else it is tagged', async () => {
    const corrections = [{ by: 'person', tag: ['percussion', 'conga'] }] as const
    expect(await drumsOf(['Low Tom.wav'], 84, { corrections })).toEqual({ 'low tom': 84 })
  })

  it('finds its own drum where two are written alike', async () => {
    const files = ['Kick', 'Snare', 'Hat', 'Laser Zap', 'laser_zap']
    const drums = (await drumsOf(files.map((file) => `${file}.wav`))) ?? {}
    expect(Object.keys(drums).map((name) => drumNamed(name, drums))).toEqual([84, 85, 86, 87, 88])
  })

  it('is one for a key, that of the first of what lies on it', async () => {
    const recordings = recordingsOf(['Snare.wav', 'Clap.wav', 'Kick.wav', 'Hat.wav'])
    const keys = ['key=40', 'key=40', 'lokey=50 hikey=52 pitch_keycenter=60', 41]
    expect((await soundOf(await kitOf('Dusty Kit', recordings, keys))).drums).toEqual({
      ...{ snare: 40, 'closed hat': 41, kick: 52 },
    })
  })
})

// --- With names that say nothing ----------------------------------------------------

describe('a kit of numbered recordings', () => {
  const NUMBERED = Array.from({ length: 9 }, (_, i) => `Kit A/0${i + 1}.wav`)
  const heardAs = (value: SoundFamily): Making => ({ heard: { family: { value, sure: 0.4 } } })
  const MAPPED = [36, 37, 38, 39, 42, 44, 46, 48, 49]
  const BY_THE_MAP = {
    ...{ kick: 36, rim: 37, snare: 38, clap: 39, 'closed hat': 42, 'pedal hat': 44 },
    ...{ 'open hat': 46, 'mid tom': 48, crash: 49 },
  }

  it('is played by the names of the General MIDI map, on its keys', async () => {
    const kit = await kitOf('Kit A', recordingsOf(NUMBERED, heardAs('percussion')), MAPPED)
    const steps = { kick: 'x', snare: '....x', hat: '........x', crash: '............x' }
    const bar = (row: string): string => row.padEnd(16, '.')
    const rows = Object.entries(steps).map(([drum, row]) => [drum, bar(row)])
    expect(await heardIn(kit, Object.fromEntries(rows) as JsonObject)).toEqual([0, 2, 4, 8])
    expect((await soundOf(kit)).drums).toEqual(BY_THE_MAP)
  })

  it.each(['Drums & Percussion/Kit A', 'Percussion', 'Lofi Beats/Kit A'])(
    'is so in a folder that says no more than that they are drums: %s',
    async (folder) => {
      const paths = NUMBERED.map((path) => path.replace('Kit A', folder))
      const kit = await kitOf('Kit A', recordingsOf(paths, heardAs('percussion')), MAPPED)
      expect((await soundOf(kit)).drums).toMatchObject({ kick: 36, snare: 38, crash: 49 })
    },
  )

  it('is so where its folder makes no drums of some of them', async () => {
    const paths = NUMBERED.map((path) => path.replace('Kit A', 'Hits'))
    const recordings = [
      ...recordingsOf(paths.slice(0, 3), heardAs('percussion')),
      ...recordingsOf(paths, { heard: { family: { value: 'hat', sure: 0.9 } } }).slice(3),
    ]
    expect(recordings[0].entry.family).toMatchObject({ value: 'impact', from: 'name' })
    expect((await soundOf(await kitOf('Kit A', recordings, MAPPED))).drums).toEqual(BY_THE_MAP)
  })

  it('is called by what it is where its files say so, however little that is', async () => {
    const called = async (paths: readonly string[], making: Making) =>
      (await soundOf(await kitOf('Kit A', recordingsOf(paths, making), [36, 37, 38]))).drums
    const three = { percussion: 36, 'percussion 2': 37, 'percussion 3': 38 }
    expect(await called(['Perc 1.wav', 'Perc 2.wav', 'Perc 3.wav'], {})).toEqual(three)
    // A folder of beats is one where they go round.
    const loops = await called(['Beats/1.wav', 'Beats/2.wav', 'Beats/3.wav'], {
      seconds: 2,
      heard: { loop: { value: true, sure: 0.8 } },
    })
    expect(loops).toEqual({ beat: 36, 'beat 2': 37, 'beat 3': 38 })
  })

  it('keeps those names when somebody says what some of them are', async () => {
    const said: Readonly<Record<number, SoundFamily>> = { 1: 'shaker', 3: 'percussion' }
    const recordings = recordingsOf(NUMBERED, heardAs('percussion')).map((each, i): Kept => {
      const family = said[i] && ({ value: said[i], from: 'person', sure: 1 } as const)
      return { ...each, entry: { ...each.entry, ...(family && { family }) } }
    })
    expect((await soundOf(await kitOf('Kit A', recordings, MAPPED))).drums).toMatchObject({
      ...{ kick: 36, shaker: 37, snare: 38, percussion: 39, 'closed hat': 42 },
    })
  })

  it('is called by what was heard where only one of them is numbered', async () => {
    const paths = ['Kick.wav', 'Snare.wav', 'Hat.wav', '04.wav']
    const kit = await kitOf('Kit A', recordingsOf(paths, heardAs('percussion')), [36, 38, 42, 39])
    expect((await soundOf(kit)).drums).toEqual({
      ...{ kick: 36, snare: 38, percussion: 39, 'closed hat': 42 },
    })
  })

  it('is called by what was heard where its keys are those of no map', async () => {
    const recordings = [
      ...recordingsOf(NUMBERED.slice(0, 2), heardAs('snare')),
      ...recordingsOf(NUMBERED.slice(0, 4), heardAs('hat')).slice(2),
    ]
    const keys = [80, 81, 82, 83]
    expect((await soundOf(await kitOf('Kit A', recordings, keys))).drums).toEqual({
      ...{ snare: 80, 'snare 2': 81, 'closed hat': 82, 'closed hat 2': 83 },
    })
  })
})

describe('an instrument that is no kit', () => {
  it('is one whose name says what it is, whatever was heard in its recordings', async () => {
    const recordings = recordingsOf(['a.wav', 'b.wav', 'c.wav'], {
      heard: { family: { value: 'percussion', sure: 0.4 } },
    })
    const sound = await soundOf(await kitOf('Marimba', recordings, [48, 60, 72]))
    expect(sound).toMatchObject({ role: 'pluck', range: [48, 72] })
    expect(sound.drums).toBeUndefined()
  })

  it('is one of drums with a pitch, each of which is for several keys: they are played by notes', async () => {
    const recordings = recordingsOf(['Timpani 1.wav', 'Timpani 2.wav', 'Timpani 3.wav'])
    const keys = ['lokey=36 hikey=43', 'lokey=44 hikey=47', 'lokey=48 hikey=60'].map(
      (own, i) => `${own} pitch_keycenter=${40 + 5 * i}`,
    )
    const sound = await soundOf(await kitOf('Timpani', recordings, keys))
    expect(sound).toMatchObject({ role: 'percussion', range: [36, 60] })
    expect(sound.drums).toBeUndefined()
    // They are made ready as those of any other instrument are.
    expect('ready' in sound.plays).toBe(true)
    // The drums of a kit have two keys each where there is one for each hand.
    const hands = [36, 38, 40].map((key) => `lokey=${key} hikey=${key + 1} pitch_keycenter=${key}`)
    const drums = recordingsOf(['Kick.wav', 'Snare.wav', 'Crash.wav'])
    expect((await soundOf(await kitOf('Dusty Kit', drums, hands))).drums).toEqual({
      ...{ kick: 36, snare: 38, crash: 40 },
    })
  })

  it('is one that is called something else, and has a drum for several keys', async () => {
    const over = ['lokey=21 hikey=60 pitch_keycenter=31']
    const bass = await soundOf(await kitOf('Long Bass', recordingsOf(['BD 10.wav']), over))
    expect(bass).toMatchObject({ role: 'bass', range: [21, 60] })
    expect(bass.drums).toBeUndefined()
    // Called a kick it is that, and so it is with more recordings of it.
    const kick = await kitOf('Dusty Kick', recordingsOf(['BD 10.wav']), over)
    expect((await soundOf(kick)).drums).toEqual({ kick: 31 })
    const layers = ['hivel=63', 'lovel=64'].map((layer) => `${over[0]} ${layer}`)
    const both = await kitOf('Dusty Kick', recordingsOf(['BD 10.wav', 'BD 11.wav']), layers)
    expect((await soundOf(both)).drums).toEqual({ kick: 31 })
  })

  it('is none where each of its drums sounds the same on all the keys that it has', async () => {
    const recordings = recordingsOf(['Kick.wav', 'Snare.wav', 'Crash.wav'])
    const { instrument, shelf } = await kitOf('Dusty Kit', recordings, [36, 48, 60])
    const zones = instrument.zones.map((zone) => ({ ...zone, highNote: zone.lowNote + 11 }))
    const drumsOn = async (pitchTrack: number) => {
      const wide = { ...instrument, zones: zones.map((zone) => ({ ...zone, pitchTrack })) }
      return (
        await soundOf({
          instrument: wide,
          shelf: { ...shelf, get: (id) => (id === wide.id ? wide : shelf.get(id)) },
        })
      ).drums
    }
    expect(await drumsOn(0)).toEqual({ kick: 36, snare: 48, crash: 60 })
    expect(await drumsOn(1)).toBeUndefined()
  })

  it('is one of which no more than half are drums', async () => {
    const paths = ['Kick.wav', 'Snare.wav', 'Piano C3.wav', 'Piano G3.wav']
    const { drums } = await soundOf(await kitOf('Odds', recordingsOf(paths), [36, 38, 48, 55]))
    expect(drums).toBeUndefined()
  })
})
