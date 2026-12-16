// Racks of Live in a library on disk. Such a file is packed, and says of each of
// its samples where that lay in a pack, in the person's own library, or beside
// it. Most of what a person's racks name lies in packs that are not there. So a
// rack says which pack it lacks, and plays once the folder of that is named.

import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { inline } from '../../headless/jobs'
import { hertz, RATE, thump, tick, tone } from '../../library/__tests__/fixtures/made-audio'
import {
  liveFile,
  rack,
  type RackChain,
  type RackFile,
  type RackPart,
  sampler,
} from '../../library/__tests__/fixtures/rack-writer'
import { soundId } from '../../library/entry'
import { type LibraryInstrument } from '../../library/types'
import { DiskLibrary } from '../library/disk-library'
import { kitFile, kitSound, wavOf } from './library-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

/** Every path that the disk was asked about. */
const disk = vi.hoisted((): { readonly asked: string[] } => ({ asked: [] }))

vi.mock('node:fs/promises', async (original) => {
  const real = await original<Record<string, unknown>>()
  const watched = Object.entries(real).map(([name, value]) => {
    if (typeof value !== 'function') return [name, value] as const
    const call = value as (...given: unknown[]) => unknown
    return [
      name,
      (path: unknown, ...more: unknown[]) => {
        disk.asked.push(String(path))
        return call(path, ...more)
      },
    ] as const
  })
  return Object.fromEntries(watched)
})

let base: string
let home: string
/** The folder of the racks. */
let mine: string
let library: DiskLibrary

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-racks-')))
  home = join(base, 'home')
  mine = join(base, 'Mine')
  await mkdir(mine)
  library = await DiskLibrary.open({ home, workers: inline, ffmpeg: null })
})

afterEach(async () => {
  await library.close()
  await rm(base, { recursive: true })
})

async function put(path: string, content: Uint8Array | string): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, content)
}

/** A file of Live, packed as it keeps them. */
const packed = (inside: string): Uint8Array => new Uint8Array(gzipSync(liveFile(inside)))

const LOW = tone(0.2, hertz(48))
const HIGH = tone(0.2, hertz(72))
const idOf = (samples: Float32Array) => soundId([samples], RATE)

/** A rack with one sampler that has one sample for the lower half of the keys and one for the upper. */
const keysOf = (low: RackFile, high: RackFile): Uint8Array => {
  const its: RackPart = { duration: LOW.length, rate: RATE }
  return packed(
    rack({
      chains: [
        {
          devices: [
            sampler({
              parts: [
                { ...its, file: low, keys: [0, 59], root: 48 },
                { ...its, file: high, keys: [60, 127], root: 72 },
              ],
            }),
          ],
        },
      ],
    }),
  )
}

const instruments = async (): Promise<LibraryInstrument[]> =>
  (await library.search({ type: 'instrument' })).hits.map(({ entry }) => entry as LibraryInstrument)

/** Holds that there is one instrument, and that it plays these sounds. */
async function expectToPlay(...sounds: readonly Float32Array[]): Promise<LibraryInstrument> {
  const [one, ...others] = await instruments()
  expect(others).toEqual([])
  expect(one?.zones.map(({ sound }) => sound)).toEqual(sounds.map(idOf))
  expect(await library.missing(one.id)).toBeNull()
  for (const each of sounds) {
    expect(await library.audio(idOf(each))).toEqual({ channels: [each], sampleRate: RATE })
  }
  return one
}

/** What is said of the one file that was passed over. */
async function saidOf(folder: string): Promise<string | undefined> {
  const { passed } = await library.add(folder)
  expect(passed).toMatchObject([{ why: 'unreadable', count: 1 }])
  return passed[0].examples[0].said
}

/** The two ways in which the versions of Live write down where a sample lay. */
const WAYS: Readonly<Record<string, (file: string) => RackFile>> = {
  'as texts': (name) => ({
    ...{ name, type: 5, pack: 'Small Pianos', path: `Samples/Soft/${name}` },
    whole: `/Users/somebody/Packs/Small Pianos/Samples/Soft/${name}`,
  }),
  'as lists of folders': (name) => ({
    ...{ name, type: 5, pack: 'Small Pianos', path: ['Samples', 'Soft'] },
    whole: ['Users', 'somebody', 'Packs', 'Small Pianos', 'Samples', 'Soft'],
  }),
}

describe.each(Object.entries(WAYS))('a rack that names the samples of a pack %s', (_, inPack) => {
  const rackOfPack = () => keysOf(inPack('C2.wav'), inPack('C4.wav'))

  it('says which pack it lacks, and plays once its folder is named, with nothing else done', async () => {
    await put(join(mine, 'Presets/Soft Keys.adg'), rackOfPack())
    expect(await saidOf(mine)).toBe(
      'None of the 2 sounds it names was found. They belong to the pack "Small Pianos", which is in none of the folders you named that are there now.',
    )
    const pack = join(base, 'Small Pianos')
    await put(join(pack, 'Samples/Soft/C2.wav'), wavOf(LOW))
    await put(join(pack, 'Samples/Soft/C4.wav'), wavOf(HIGH))
    expect((await library.add(pack)).passed).toEqual([])
    expect(await expectToPlay(LOW, HIGH)).toMatchObject({
      name: 'Soft Keys',
      notes: [],
      zones: [
        { lowNote: 0, highNote: 59, rootNote: 48 },
        { lowNote: 60, highNote: 127, rootNote: 72 },
      ],
    })
  })

  it('takes them from the pack of that name where all packs lie in one folder', async () => {
    const packs = join(base, 'Packs')
    // Another pack has files at the same paths, which are as long.
    for (const [name, low, high] of [
      ['Grand Pianos', HIGH, LOW],
      ['Small Pianos', LOW, HIGH],
      ['Tall Pianos', HIGH, LOW],
    ] as const) {
      await put(join(packs, name, 'Samples/Soft/C2.wav'), wavOf(low))
      await put(join(packs, name, 'Samples/Soft/C4.wav'), wavOf(high))
    }
    await put(join(mine, 'Soft Keys.adg'), rackOfPack())
    await library.add(packs)
    await library.add(mine)
    await expectToPlay(LOW, HIGH)
  })

  it('takes them from the copy of its pack where they are as they were', async () => {
    const longer = tone(0.3, hertz(50))
    const putPack = async (folder: string, low: Float32Array) => {
      const samples = join(base, folder, 'Small Pianos/Samples/Soft')
      await put(join(samples, 'C2.wav'), wavOf(low))
      await put(join(samples, 'C4.wav'), wavOf(HIGH))
      return join(base, folder, 'Small Pianos')
    }
    await put(join(mine, 'Soft Keys.adg'), rackOfPack())
    await library.add(mine)
    // In one pack another sound was saved over the low one. It lies where it should, and is all there is.
    await library.add(await putPack('One', longer))
    await expectToPlay(longer, HIGH)
    await library.add(await putPack('Two', LOW))
    await expectToPlay(LOW, HIGH)
  })
})

describe('a rack in the library of the person', () => {
  const KICK = thump(120, 45, 0.2)
  const SNARE = tick(0.15)
  const inLibrary = (path: string): RackFile => ({
    ...{ name: path.split('/').at(-1) ?? '', type: 6, path },
    whole: `/Users/somebody/Music/Library/${path}`,
  })
  const pad = (note: number, file: RackFile, { length }: Float32Array): RackChain => ({
    pad: [128 - note, 60],
    devices: [sampler({ isSimple: true, parts: [{ file, duration: length, rate: RATE }] })],
  })
  const kit = packed(
    rack({
      kind: 'DrumGroupDevice',
      chains: [
        pad(36, inLibrary('Samples/Imported/Kick.wav'), KICK),
        pad(38, inLibrary('Samples/Imported/Snare.wav'), SNARE),
      ],
    }),
  )

  it.each(['', 'Music/Library/', 'Music/Live/Library/'])(
    'has its samples from the top of that, where it lies in "%s"',
    async (top) => {
      await put(join(mine, top, 'Samples/Imported/Kick.wav'), wavOf(KICK))
      await put(join(mine, top, 'Samples/Imported/Snare.wav'), wavOf(SNARE))
      await put(join(mine, top, 'Presets/Instruments/Drum Rack/Dry.adg'), kit)
      expect(await library.add(mine)).toMatchObject({ sounds: 2, instruments: 1, passed: [] })
      const { zones } = await expectToPlay(KICK, SNARE)
      expect(zones.map(({ lowNote, highNote, rootNote }) => [lowNote, highNote, rootNote])).toEqual(
        [
          [36, 36, 36],
          [38, 38, 38],
        ],
      )
    },
  )
})

describe('a sample that was moved', () => {
  const named = (name: string, bytes: number): RackFile => ({
    ...{ name, type: 1, path: ['Samples'], whole: ['Elsewhere', 'Samples'], bytes },
  })

  it('is found by its name and its size, and not where those fit two that differ', async () => {
    const [low, high] = [wavOf(LOW), wavOf(HIGH)]
    const longer = tone(0.3, hertz(50))
    await put(
      join(mine, 'Racks/Keys.adg'),
      keysOf(named('low.wav', low.length), named('high.wav', high.length)),
    )
    await put(join(mine, 'Sorted/Deep/low.wav'), low)
    await put(join(mine, 'Sorted/Bright/high.wav'), high)
    // It is called the same and lies nearer, and it is another size.
    await put(join(mine, 'Racks/Old/low.wav'), wavOf(longer))
    expect((await library.add(mine)).passed).toEqual([])
    await expectToPlay(LOW, HIGH)

    // Now two fit, and they are different sounds. Nobody can tell which is meant.
    await put(join(mine, 'More/low.wav'), wavOf(tone(0.2, hertz(51))))
    await rename(join(mine, 'Sorted/Bright/high.wav'), join(mine, 'Sorted/high.wav'))
    await library.add(mine)
    const half = await expectToPlay(HIGH)
    expect(half.notes).toEqual(['1 of its 2 sounds was not found: "low.wav".'])
    // A copy of the right one takes nothing away.
    await rm(join(mine, 'More'), { recursive: true })
    await put(join(mine, 'Sorted/low.wav'), low)
    await library.add(mine)
    await expectToPlay(LOW, HIGH)
  })
})

describe('a rack that names what is in no folder of the library', () => {
  it('has nothing asked about there, whatever it says and wherever it says it', async () => {
    const other = join(base, 'Other')
    await put(join(other, 'secret.wav'), wavOf(LOW))
    await put(join(mine, 'Deep/Kick.wav'), wavOf(HIGH))
    await symlink(other, join(mine, 'Deep/Link'))
    const name = 'secret.wav'
    const paths = [
      ...['../../Other/secret.wav', '..\\..\\Other\\secret.wav', join(other, name)],
      ...['//server/share/secret.wav', '\\\\server\\share\\secret.wav', 'C:\\Other\\secret.wav'],
      ...['/Volumes/Other/secret.wav', '~/Other/secret.wav', 'file:///Other/secret.wav'],
      ...['Link/secret.wav', 'Deep/Link/secret.wav', join(mine, 'Deep/Link', name), '/dev/zero'],
      ...[`${mine}/../Other/secret.wav`, 'Samples/../../../Other/secret.wav'],
    ]
    const files = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((type): RackFile[] => [
      ...paths.flatMap((path) => [
        { name, type, path, whole: path },
        { name: path, type, path: [], whole: [] },
        { name, type, path, whole: '', pack: path },
        { name, type, path: name, whole: '', pack: path },
      ]),
      // An empty name of a folder is the one above.
      { name, type, path: ['', '', 'Other'], whole: ['..', 'Other'] },
      { name, type, path: ['..', '..', 'Other'], whole: other.split('/').slice(1) },
      { name, type, path: [`..${'/..'.repeat(9)}${other}`], whole: [`/${other}`] },
    ])
    const its: RackPart = { duration: LOW.length, rate: RATE }
    for (const [i, file] of files.entries()) {
      await put(
        join(mine, `Deep/${i}.adv`),
        packed(sampler({ parts: [{ ...its, file: { ...file, bytes: wavOf(LOW).length } }] })),
      )
    }
    const pack = join(base, 'Pack')
    await put(join(pack, 'Snare.wav'), wavOf(HIGH))
    for (const folder of [mine, pack, mine]) {
      disk.asked.length = 0
      const { instruments, passed } = await library.add(folder)
      expect(instruments).toBe(0)
      if (folder === mine) {
        // Each of them was read, and lacks what it names.
        expect(passed.find(({ why }) => why === 'unreadable')).toMatchObject({
          count: files.length,
          examples: [{}, {}, {}].map(() => ({
            said: expect.stringContaining('The one sound it names was not found') as string,
          })),
        })
      }
      const beyond = disk.asked.filter(
        (path) => ![mine, pack, home].some((each) => path === each || path.startsWith(`${each}/`)),
      )
      expect(beyond).toEqual([])
    }
    expect(library.get(idOf(LOW))).toBeUndefined()
  })

  it('says that it lacks that, as of any sound, also where another of its name is there', async () => {
    await put(join(mine, 'Deep/Kick.wav'), wavOf(HIGH))
    const file: RackFile = { name: 'Kick.wav', type: 1, path: '../../Other/Kick.wav', bytes: 99 }
    const its: RackPart = { duration: 99, rate: RATE, file }
    await put(join(mine, 'Deep/Far.adv'), packed(sampler({ parts: [its] })))
    expect(await saidOf(mine)).toContain('The one sound it names was not found')
  })
})

describe('files that were damaged', () => {
  it('are told of or give what is left in them, each of them, and the next scan says the same', async () => {
    const roll = seededRandom(7, 'damage')
    const below = (most: number) => Math.floor(roll() * most)
    const whole: Readonly<Record<string, Uint8Array>> = {
      adg: keysOf(
        { name: 'low.wav', type: 1, path: 'low.wav' },
        { name: 'high.wav', type: 1, path: 'high.wav' },
      ),
      exs: kitFile('/Elsewhere/all.caf'),
      caf: kitSound(),
      wav: wavOf(LOW),
    }
    const damaged = Object.entries(whole).flatMap(([ending, bytes]) =>
      Array.from({ length: 60 }, (_, i) => {
        const its = bytes.slice(0, i % 3 === 0 ? below(bytes.length) : undefined)
        // What a file says of itself is at its start, so half of the changes are there.
        for (let k = 0; k <= i % 5 && its.length > 0; k += 1) {
          its[below(roll() < 0.5 ? Math.min(400, its.length) : its.length)] = below(256)
        }
        return [`${i}.${ending}`, its] as const
      }),
    )
    const files = [
      ...damaged,
      ...([
        ['low.wav', wavOf(LOW)],
        ['high.wav', wavOf(HIGH)],
        ['all.caf', kitSound()],
      ] as const),
    ]
    for (const [name, bytes] of files) await put(join(mine, name), bytes)
    const { passed } = await library.add(mine)
    for (const { examples } of passed) {
      for (const { said = 'None.' } of examples) expect(said).toMatch(/^([A-Z].*\.|an? .+)$/)
    }
    type Kept = Record<'sounds' | 'instruments', readonly { places: { path: string }[] }[]> &
      Record<'unreadable', readonly { place: { path: string } }[]>
    const kept = JSON.parse(await readFile(join(home, 'library/index.json'), 'utf8')) as Kept
    const known = [...kept.sounds, ...kept.instruments].flatMap(({ places }) => places)
    const told = kept.unreadable.map(({ place }) => place)
    expect(new Set([...known, ...told].map(({ path }) => path))).toEqual(
      new Set(files.map(([name]) => name)),
    )
    // Some of each kind are still good enough, and some are not.
    for (const ending of Object.keys(whole)) {
      expect(told.filter(({ path }) => path.endsWith(ending)).length, ending).toBeGreaterThan(5)
    }
    expect((await library.add(mine)).passed).toEqual(passed)
  })
})
