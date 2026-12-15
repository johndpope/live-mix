// Files of instruments as a stranger's folder holds them: cut short, with bytes
// changed, made to take all the memory there is, or naming what is not theirs.
// Each comes to an instrument or to a sentence, and nothing else happens.

import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { parseExs } from '../formats/exs'
import { parseRack } from '../formats/rack'
import { readInstrumentFile } from '../instrument-file'
import {
  type InstrumentFileKind,
  type InstrumentHost,
  type NamedSound,
  type NamedStretch,
} from '../instrument-host'
import { type ExsZone, exsFile } from './fixtures/exs-writer'
import { liveFile, other, rack, type RackFile, sampler } from './fixtures/rack-writer'
import { madeSound } from './made-sounds'

/** Someone who has every sound, and writes down what was asked for. */
function hasAll() {
  const asked: { named: NamedSound; stretch?: NamedStretch }[] = []
  const included: string[] = []
  const host: InstrumentHost = {
    include: (path) => {
      included.push(path)
      return Promise.resolve(undefined)
    },
    sound: (named, stretch) => {
      const number = asked.push({ named, stretch })
      return Promise.resolve(madeSound(`${number}.wav`, { number }))
    },
  }
  return { asked, included, host }
}

const between = (low: number, value: number | undefined, high: number): boolean =>
  value === undefined || (value >= low && value <= high)

/** Whether somebody could cut this out of a file. */
const isStretch = ({ from, to }: NamedStretch): boolean =>
  Number.isSafeInteger(from) && Number.isSafeInteger(to) && from >= 0 && from < to

/** Reads a file and holds what comes of it to what a reader promises. Says whether it plays. */
async function plays(content: string | Uint8Array, kind: InstrumentFileKind): Promise<boolean> {
  const { asked, host } = hasAll()
  const read = await readInstrumentFile(content, kind, host, 'Small Piano')
  if ('refused' in read) {
    expect(read.refused).toMatch(/^[A-Z\d].*\.$/)
    expect(read.refused.length).toBeLessThanOrEqual(600)
    return false
  }
  if ('without' in read) {
    expect(read.without).toMatch(/^an? /)
    return false
  }
  expect(read.zones.length).toBeGreaterThan(0)
  expect(asked.length).toBeLessThanOrEqual(read.zones.length)
  for (const note of read.notes) expect(note).toMatch(/^[A-Z\d].*\.$/)
  const odd = read.zones.filter(
    (zone) =>
      !(
        between(0, zone.rootNote, 127) &&
        between(0, zone.lowNote, zone.highNote) &&
        between(zone.lowNote, zone.highNote, 127) &&
        between(0, zone.lowVelocity, zone.highVelocity ?? 127) &&
        between(zone.lowVelocity ?? 0, zone.highVelocity, 127) &&
        between(-96, zone.gainDb, 24) &&
        between(-4800, zone.tuneCents, 4800) &&
        between(0, zone.pitchTrack, 1) &&
        between(0, zone.startFrame, 2 ** 24) &&
        between(0, zone.loop?.startFrame, zone.loop?.endFrame ?? 0)
      ),
  )
  expect(odd).toEqual([])
  expect(asked.filter(({ stretch }) => stretch && !isStretch(stretch))).toEqual([])
  return true
}

const piano = exsFile({
  samples: [
    { folder: '/Library/Sounds/Small Piano', file: 'low.wav' },
    { folder: '/Library/Sounds/Small Piano', file: 'high.wav' },
  ],
  groups: [
    { name: 'Soft', velocities: [0, 63] },
    { name: 'Hard', velocities: [64, 127], articulation: 1 },
    { name: 'Noise', onRelease: true },
    { name: 'With the wheel', controller: 1, range: [64, 127] },
  ],
  zones: [
    { group: 0, keys: [20, 59], root: 48, loops: true, loop: [1000, 40000] },
    { group: 1, keys: [20, 59], root: 48, cents: 4, volume: -3 },
    { group: 2, keys: [20, 59] },
    { group: 3, sample: 1, keys: [60, 90], root: 72, frames: [0, 20000] },
    { group: 1, sample: 1, keys: [60, 90], root: 72, frames: [20000, 44100], options: 1 },
  ],
})

const inLibrary = (name: string): RackFile => ({ name, type: 6, path: ['Samples', 'Imported'] })

const kit = liveFile(
  rack({
    kind: 'DrumGroupDevice',
    chains: [
      {
        pad: [92, 60],
        devices: [sampler({ isSimple: true, parts: [{ file: inLibrary('Kick.wav') }] })],
      },
      {
        ...{ pad: [91, 60], volume: 0.5 },
        devices: [
          rack({
            selector: 20,
            chains: [
              {
                selector: [0, 63],
                devices: [sampler({ parts: [{ file: inLibrary('Snare 1.wav') }] })],
              },
              {
                selector: [64, 127],
                devices: [sampler({ parts: [{ file: inLibrary('Snare 2.wav') }] })],
              },
              { devices: [other('Operator')] },
            ],
          }),
          other('Reverb'),
        ],
      },
      {
        pad: [90, 62],
        devices: [
          sampler({
            ...{ volume: -6, transpose: [3, -20] },
            parts: [
              {
                ...{ file: inLibrary('Toms.wav'), name: 'Low', frames: [0, 20000] },
                ...{ velocities: [1, 80], loop: [1, 4000, 19000, 100] },
              },
              {
                ...{ file: inLibrary('Toms.wav'), name: 'High', frames: [20001, 44099] },
                ...{ velocities: [81, 127], detune: 12, volume: 2 },
              },
            ],
          }),
        ],
      },
    ],
  }),
)

const FILES: readonly (readonly [string, InstrumentFileKind, Uint8Array])[] = [
  ['an .exs file', 'exs', piano],
  ['an .adg file', 'adg', new TextEncoder().encode(kit)],
]

describe.each(FILES)('%s, damaged', (name, kind, file) => {
  it('plays as it is', async () => {
    expect(await plays(file, kind)).toBe(true)
  })

  it('comes to an instrument or a sentence at every length it could be cut to', async () => {
    const step = Math.max(1, Math.floor(file.length / 400))
    for (let length = 0; length < file.length; length += step) {
      await plays(file.subarray(0, length), kind)
    }
  })

  it('comes to an instrument or a sentence with a few bytes changed, 500 times', async () => {
    const random = seededRandom(3, name)
    const bytes = new Uint8Array(file.length)
    let read = 0
    for (let i = 0; i < 500; i += 1) {
      bytes.set(file)
      for (let left = 1 + Math.floor(6 * random()); left > 0; left -= 1) {
        const value = [0, 255, 127, 128][Math.floor(8 * random())] ?? 256 * random()
        bytes[Math.floor(file.length * random())] = value
      }
      if (await plays(bytes, kind)) read += 1
    }
    // Some of the changes leave it what it was, and some do not.
    expect(read).toBeGreaterThan(25)
  })
})

describe('an .adg file with other values in it', () => {
  // Numbers are what is changed the least by a few bytes in a text.
  const ODD = [
    ...['', '-1', '0', '1', '60', '127', '128', '255', '0.5', '1e9', '-1e9', '1e308', '-1e308'],
    ...['Infinity', 'NaN', '0x7f', 'true', 'false', '..', '/', 'a.wav'],
  ]

  it('comes to an instrument or a sentence, 300 times', async () => {
    const random = seededRandom(5, 'values')
    const places = [...kit.matchAll(/(?<=(?:Value|Dir)=")[^"]*/g)]
    let read = 0
    for (let i = 0; i < 300; i += 1) {
      const changed = Array.from(
        { length: 1 + Math.floor(8 * random()) },
        () => places[Math.floor(places.length * random())],
      )
      // From the last to the first, since a change moves what is behind it.
      changed.sort((one, next) => next.index - one.index)
      let text = kit
      for (const { index, 0: value } of changed) {
        const odd = ODD[Math.floor(ODD.length * random())]
        text = text.slice(0, index) + odd + text.slice(index + value.length)
      }
      if (await plays(text, 'adg')) read += 1
    }
    expect(read).toBeGreaterThan(150)
  })
})

describe('an .exs file that asks for too much', () => {
  it('is refused where its zones would be cut into millions', () => {
    const zones: ExsZone[] = []
    // On every other key something is louder, so each of the others is another zone on each key.
    for (let key = 0; key < 128; key += 2) {
      zones.push({ keys: [key, key], velocities: [71, 115] })
    }
    while (zones.length < 2000) zones.push({ keys: [0, 127], velocities: [10, 70] })
    const read = parseExs(exsFile({ zones, samples: [{ folder: '/x', file: 'a.wav' }] }))
    expect(read.map.zones).toEqual([])
    expect(read.warnings).toEqual([
      'It comes to more than 20,000 zones, and no instrument that is read here has so many.',
    ])
  })
})

describe('an .adg file that is made to take time and memory', () => {
  /** A sampler that says no more of its samples than what they are called. */
  const samplerOf = (count: number): string => {
    const samples = Array.from(
      { length: count },
      (_, i) =>
        `<MultiSamplePart><SampleRef><FileRef><Name Value="${i}.wav" /></FileRef></SampleRef></MultiSamplePart>`,
    )
    return `<MultiSampler><Player><MultiSampleMap><SampleParts>${samples.join('')}</SampleParts></MultiSampleMap></Player></MultiSampler>`
  }
  /** How long a rack takes to read, in milliseconds, the fastest of three times. */
  const timeOf = (text: string, zones: number): number =>
    Math.min(
      ...[1, 2, 3].map(() => {
        const began = performance.now()
        expect(parseRack(text).map.zones).toHaveLength(zones)
        return performance.now() - began
      }),
    )

  it('has the effects of a chain once, and not once more for each of its samples', () => {
    const effects = Array.from({ length: 4000 }, () => other('Reverb'))
    const apart = [{ devices: [samplerOf(4000)] }, { devices: effects }]
    const together = [{ devices: [samplerOf(4000), ...effects] }]
    // Each with each are sixteen million, which is more than the memory of a small computer.
    expect(timeOf(liveFile(rack({ chains: together })), 4000)).toBeLessThan(
      5 * timeOf(liveFile(rack({ chains: apart })), 4000),
    )
  })

  it('is read as fast where its samples lie in a hundred racks as where they lie in one', () => {
    const inRacks = (racks: number): string => {
      let inside = samplerOf(10_000)
      for (let i = 0; i < racks; i += 1) inside = rack({ chains: [{ devices: [inside] }] })
      return liveFile(inside)
    }
    expect(timeOf(inRacks(100), 10_000)).toBeLessThan(6 * timeOf(inRacks(1), 10_000))
  })
})

/** Paths that lead where no instrument has business, in the ways of every system. */
const ELSEWHERE = [
  '../../../../etc/passwd',
  '/etc/passwd',
  '..\\..\\Windows\\win.ini',
  'C:\\Windows\\win.ini',
  '\\\\server\\share\\a.wav',
  '//server/share/a.wav',
  '/net/server/a.wav',
  '/Volumes/Other/a.wav',
  'smb://server/share/a.wav',
  'file:///etc/passwd',
  'https://example.com/a.wav',
  '~/a.wav',
  '/dev/zero',
]

describe('an instrument that names what is not its own', () => {
  const about = { frames: 44100, sampleRate: 44100 }

  it.each(ELSEWHERE)(
    'asks whoever opens files for %s as it is written, and for nothing else',
    async (path) => {
      const at = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
      const [folder, file] = [path.slice(0, at), path.slice(at + 1)]
      const samples = [
        { folder, file },
        { folder: '', file: path },
      ]
      const { asked, included, host } = hasAll()
      const bytes = exsFile({ samples, zones: [{}, { sample: 1, keys: [1, 2] }] })
      await readInstrumentFile(bytes, 'exs', host, 'Small Piano')
      expect(asked.map(({ named }) => named)).toEqual([
        { name: file, whole: `${folder}/${file}`, ...about },
        { name: path, ...about },
      ])
      expect(included).toEqual([])
    },
  )

  it.each(ELSEWHERE)(
    'hands %s on in the field that a rack has it in, and looks nowhere itself',
    async (path) => {
      const { asked, included, host } = hasAll()
      const files: RackFile[] = [
        // As the later files of Live have it, in every field a path can stand in.
        { name: '', type: 1, path, whole: path },
        { name: '', type: 5, path, whole: path, pack: path },
        { name: '', type: 6, path },
        { name: '', type: 0, path, whole: path },
        // And as the earlier ones have it, in each folder and in the name.
        { name: path, type: 1, path: [path], whole: [path] },
        { name: path, type: 5, path: ['Samples'], pack: path },
      ]
      const parts = files.map((file, i) => ({ file, keys: [i, i] as const }))
      await readInstrumentFile(liveFile(sampler({ parts })), 'adv', host, 'Small Piano')
      const name = path.slice(path.lastIndexOf('/') + 1)
      expect(asked.map(({ named }) => named)).toEqual([
        { name, beside: path, whole: path, ...about },
        { name, within: path, whole: path, pack: path, ...about },
        { name, beside: path, within: path, ...about },
        { name, whole: path, ...about },
        { name: path, beside: `${path}/${path}`, whole: `/${path}/${path}`, ...about },
        { name: path, within: `Samples/${path}`, pack: path, ...about },
      ])
      expect(included).toEqual([])
    },
  )
})
