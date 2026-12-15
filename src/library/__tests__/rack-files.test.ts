// The samples of racks and presets: by what each is looked for, how often, and
// what is said when one is nowhere.

import { describe, expect, it } from 'vitest'

import { parseRack } from '../formats/rack'
import { readInstrumentFile } from '../instrument-file'
import { type NamedSound, type NamedStretch } from '../instrument-host'
import { type LibraryInstrument } from '../types'
import { liveFile, rack, type RackFile, type RackPart, sampler } from './fixtures/rack-writer'
import { madeSound } from './made-sounds'

/** What a sampler asks for that plays these. */
const asksFor = (file: RackFile, more: RackPart = {}): NamedSound[] => [
  ...(parseRack(liveFile(sampler({ parts: [{ file, ...more }] }))).sounds?.values() ?? []),
]

describe('a sample of a rack', () => {
  const about = { frames: 44100, sampleRate: 44100 }
  const hint = ['Users', 'somebody', 'Taken in', 'Small Harp']

  it.each<[string, RackFile, NamedSound]>([
    [
      'from the preset, with a folder that has no name for the one above',
      {
        ...{ name: 'harp c1.wav', type: 1, path: ['', '', 'Taken in', 'Small Harp'] },
        ...{ whole: hint, bytes: 4000044 },
      },
      {
        ...{ name: 'harp c1.wav', beside: '../../Taken in/Small Harp/harp c1.wav' },
        ...{ whole: '/Users/somebody/Taken in/Small Harp/harp c1.wav', bytes: 4000044 },
      },
    ],
    [
      'beside the preset, with no folder',
      { name: 'harp c1.wav', type: 1, path: [] },
      { name: 'harp c1.wav', beside: 'harp c1.wav' },
    ],
    [
      "from the person's own library, or from the preset",
      { name: 'Wood 3.wav', type: 6, path: ['Samples', 'Imported'] },
      {
        ...{ name: 'Wood 3.wav', beside: 'Samples/Imported/Wood 3.wav' },
        within: 'Samples/Imported/Wood 3.wav',
      },
    ],
    [
      'in a pack',
      { name: 'Shaken .aif', type: 5, path: ['Samples', 'Shaken'], pack: 'Rain & Tin' },
      { name: 'Shaken .aif', within: 'Samples/Shaken/Shaken .aif', pack: 'Rain & Tin' },
    ],
    [
      'in a pack that only its whole path has the name of',
      {
        ...{ name: 'Shaken .aif', type: 5, path: ['Samples', 'Shaken'] },
        whole: ['Users', 'somebody', 'Packs', 'Rain & Tin', 'Samples', 'Shaken'],
      },
      {
        ...{ name: 'Shaken .aif', within: 'Samples/Shaken/Shaken .aif', pack: 'Rain & Tin' },
        whole: '/Users/somebody/Packs/Rain & Tin/Samples/Shaken/Shaken .aif',
      },
    ],
    [
      'in a pack that nothing has the name of',
      {
        ...{ name: 'Shaken .aif', type: 5, path: ['Samples', 'Shaken'] },
        whole: ['Users', 'somebody', 'Moved', 'Shaken'],
      },
      {
        ...{ name: 'Shaken .aif', within: 'Samples/Shaken/Shaken .aif' },
        whole: '/Users/somebody/Moved/Shaken/Shaken .aif',
      },
    ],
    [
      'in a pack at the top of the disk, which has no name',
      {
        ...{ name: 'Shaken .aif', type: 5, path: ['Samples'] },
        whole: ['Samples'],
      },
      {
        ...{ name: 'Shaken .aif', within: 'Samples/Shaken .aif' },
        whole: '/Samples/Shaken .aif',
      },
    ],
    [
      'in what comes with Live, the way that later files have it',
      {
        ...{ name: 'Stairwell.aif', type: 7, path: 'Samples/Rooms/Stairwell.aif' },
        whole: '/Applications/Live.app/Contents/Samples/Rooms/Stairwell.aif',
      },
      {
        ...{ name: 'Stairwell.aif', within: 'Samples/Rooms/Stairwell.aif' },
        whole: '/Applications/Live.app/Contents/Samples/Rooms/Stairwell.aif',
      },
    ],
    [
      'by its whole path alone',
      { name: 'harp c1.wav', type: 0, whole: hint },
      { name: 'harp c1.wav', whole: '/Users/somebody/Taken in/Small Harp/harp c1.wav' },
    ],
  ])('is looked for %s', (_where, file, named) => {
    expect(asksFor(file)).toEqual([{ ...named, ...about }])
  })

  it('says nothing of its length or its rate where its rack has none', () => {
    const file = { name: 'a.wav', type: 1, path: [] }
    expect(asksFor(file, { duration: 0, rate: 0, frames: [0, 99] })).toEqual([
      { name: 'a.wav', beside: 'a.wav' },
    ])
  })

  it('is none where it has no name and no path', () => {
    expect(asksFor({ name: '', type: 0 })).toEqual([])
    expect(asksFor({ name: '', type: 6, path: '', whole: '' })).toEqual([])
  })
})

/** Someone who finds what is called like one of these, and writes down what was asked for. */
function finds(isThere: (named: NamedSound) => boolean) {
  const asked: { named: NamedSound; stretch?: NamedStretch }[] = []
  return {
    asked,
    include: () => Promise.reject(new Error('a rack includes nothing')),
    sound: (named: NamedSound, stretch?: NamedStretch) => {
      const number = asked.push({ named, stretch })
      const { name } = named
      return Promise.resolve(isThere(named) ? madeSound(name, { number, seconds: 2 }) : undefined)
    },
  }
}

/** A drum rack with one of these on each key from 36 on. */
const kit = (...files: readonly RackFile[]): string =>
  liveFile(
    rack({
      kind: 'DrumGroupDevice',
      chains: files.map((file, i) => ({
        pad: [92 - i, 60] as const,
        devices: [sampler({ isSimple: true, parts: [{ file }] })],
      })),
    }),
  )

const inPack = (pack: string, ...names: readonly string[]): RackFile[] =>
  names.map((name) => ({ name: `${name}.aif`, type: 5, path: ['Samples'], pack }))
const own = (...names: readonly string[]): RackFile[] =>
  names.map((name) => ({ name: `${name}.wav`, type: 6, path: ['Samples', 'Imported'] }))

describe('a rack that is read', () => {
  it('is an instrument with each sample on its keys, asked for once', async () => {
    const host = finds(() => true)
    const text = kit(...own('Kick', 'Snare', 'Kick'))
    const read = (await readInstrumentFile(text, 'adg', host, 'Tin Kit')) as LibraryInstrument
    expect(read).toMatchObject({
      name: 'Tin Kit',
      made: 'adg',
      lowNote: 36,
      highNote: 38,
      notes: [],
    })
    expect(host.asked.map(({ named }) => named.name)).toEqual(['Kick.wav', 'Snare.wav'])
    const [kick, snare] = read.zones.map(({ sound }) => sound)
    expect(snare).not.toBe(kick)
    // Each plays all of its sound, wherever that ends.
    expect(read.zones).toEqual([
      { sound: kick, rootNote: 36, lowNote: 36, highNote: 36 },
      { sound: snare, rootNote: 37, lowNote: 37, highNote: 37 },
      { sound: kick, rootNote: 38, lowNote: 38, highNote: 38 },
    ])
  })

  /** A part of a file that is two seconds long, on a key of its own. */
  const cut = (first: number, last: number, key: number): RackPart => ({
    ...{ file: own('All of them')[0], name: `Cut ${key}`, frames: [first, last] },
    ...{ keys: [key, key], root: key, duration: 88200 },
  })

  it('has a sound for each stretch where its samples are cut out of one file', async () => {
    const text = liveFile(sampler({ parts: [cut(0, 44099, 60), cut(44100, 88199, 61)] }))
    const host = finds(() => true)
    const read = (await readInstrumentFile(text, 'adv', host, 'Cut')) as LibraryInstrument
    expect(host.asked.map(({ stretch }) => stretch)).toEqual([
      { from: 0, to: 44100, name: 'Cut 60' },
      { from: 44100, to: 88200, name: 'Cut 61' },
    ])
    expect(read.zones.map(({ startFrame, endFrame }) => [startFrame, endFrame])).toEqual([
      [undefined, undefined],
      [undefined, undefined],
    ])
  })

  it('asks for nothing that lies behind the end of its file, and says so', async () => {
    const text = liveFile(
      sampler({ parts: [cut(0, 44099, 60), cut(44100, 90000, 61), cut(88200, 90000, 62)] }),
    )
    const host = finds(() => true)
    const read = (await readInstrumentFile(text, 'adv', host, 'Cut')) as LibraryInstrument
    expect(host.asked.map(({ stretch }) => stretch)).toEqual([
      { from: 0, to: 44100, name: 'Cut 60' },
      { from: 44100, to: 88200, name: 'Cut 61' },
    ])
    expect(read.zones.map(({ rootNote }) => rootNote)).toEqual([60, 61])
    expect(read.notes).toEqual([
      'The file also asks for what is not kept: sounds from behind the end of their file.',
    ])
    const behind = liveFile(sampler({ parts: [cut(88200, 90000, 62)] }))
    for (const kind of ['adg', 'adv'] as const) {
      expect(await readInstrumentFile(behind, kind, host, 'Cut')).toEqual({
        refused: 'Each of its samples would begin behind the end of its file.',
      })
    }
  })

  it('asks for the part alone of a file that is longer than anybody reads', async () => {
    // Twenty minutes at 44,100, of which it plays one second.
    const long = { ...cut(1_000_000, 1_044_099, 60), duration: 52_920_000 }
    const host = finds(() => true)
    const text = liveFile(sampler({ isSimple: true, parts: [long] }))
    const read = (await readInstrumentFile(text, 'adv', host, 'Cut')) as LibraryInstrument
    expect(host.asked.map(({ stretch }) => stretch)).toEqual([
      { from: 1_000_000, to: 1_044_100, name: 'Cut 60' },
    ])
    expect(read.zones).toEqual([
      { sound: read.zones[0].sound, rootNote: 60, lowNote: 60, highNote: 60 },
    ])
  })

  it('keeps how loud its samples are beside each other, where one is louder than can be played', async () => {
    const [low, high] = own('Low', 'High')
    const text = liveFile(
      sampler({
        // It usually has -12, so all of them are 12 dB louder, and one is 14 dB over the others.
        volume: 0,
        parts: [
          { file: low, keys: [0, 59], volume: 5.01187229 },
          { file: high, keys: [60, 127] },
        ],
      }),
    )
    const host = finds(() => true)
    const read = (await readInstrumentFile(text, 'adv', host, 'Uneven')) as LibraryInstrument
    expect(read.zones.map(({ gainDb }) => gainDb)).toEqual([24, 10])
  })

  it('is said to play no recordings where it has none', async () => {
    const host = finds(() => true)
    expect(await readInstrumentFile(liveFile(rack({})), 'adg', host, 'Empty')).toEqual({
      without: 'an empty rack',
    })
  })

  it('has a fade where a loop that goes there and back turns round', async () => {
    const text = liveFile(sampler({ parts: [{ file: own('Pad')[0], loop: [2, 10000, 30000] }] }))
    const read = await readInstrumentFile(
      text,
      'adv',
      finds(() => true),
      'Pad',
    )
    expect((read as LibraryInstrument).zones.map(({ loop }) => loop)).toEqual([
      { startFrame: 10000, endFrame: 30001, crossfadeSec: 0.02 },
    ])
  })

  it('hands on how its notes come and go', async () => {
    const text = liveFile(sampler({ attack: 80, release: 1500, parts: [{ file: own('Pad')[0] }] }))
    const read = await readInstrumentFile(
      text,
      'adv',
      finds(() => true),
      'Pad',
    )
    expect(read).toMatchObject({ envelope: { attackSec: 0.08, releaseSec: 1.5 } })
  })
})

describe('a rack whose samples are not all there', () => {
  const notes = async (text: string, isThere: (named: NamedSound) => boolean) => {
    const read = await readInstrumentFile(text, 'adg', finds(isThere), 'Tin Kit')
    return 'refused' in read ? read.refused : (read as LibraryInstrument).notes
  }
  const isOwn = ({ pack }: NamedSound): boolean => pack === undefined

  it('says which pack they belong to', async () => {
    const tin = inPack('Rain & Tin', 'a', 'b', 'c')
    const which =
      'the pack "Rain & Tin", which is in none of the folders you named that are there now.'
    expect(await notes(kit(...own('x', 'y'), ...tin), isOwn)).toEqual([
      `3 of its 5 sounds were not found. They belong to ${which}`,
    ])
    expect(await notes(kit(...own('x'), tin[0]), isOwn)).toEqual([
      `1 of its 2 sounds was not found. It belongs to ${which}`,
    ])
    expect(await notes(kit(...tin), isOwn)).toBe(
      `None of the 3 sounds it names was found. They belong to ${which}`,
    )
    expect(await notes(kit(tin[0]), isOwn)).toBe(
      `The one sound it names was not found. It belongs to ${which}`,
    )
  })

  it('names each of several packs', async () => {
    const files = [...inPack('Tin', 'a'), ...inPack('Rain', 'b', 'c'), ...own('x')]
    expect(await notes(kit(...files), isOwn)).toEqual([
      '3 of its 4 sounds were not found. They belong to the packs "Tin", "Rain", which are in none of the folders you named that are there now.',
    ])
  })

  it('names the sounds that belong to none, and says how many do', async () => {
    const files = [...own('x', 'gone'), ...inPack('Tin', 'a', 'b')]
    expect(await notes(kit(...files), ({ name }) => name === 'x.wav')).toEqual([
      '3 of its 4 sounds were not found: "gone.wav", and 2 that belong to the pack "Tin", which is in none of the folders you named that are there now.',
    ])
    const one = [...own('x', 'gone'), ...inPack('Tin', 'a')]
    expect(await notes(kit(...one), ({ name }) => name === 'x.wav')).toEqual([
      '2 of its 3 sounds were not found: "gone.wav", and 1 that belongs to the pack "Tin", which is in none of the folders you named that are there now.',
    ])
    expect(await notes(kit(...files), () => false)).toBe(
      'None of the 4 sounds it names was found: "x.wav", "gone.wav", and 2 that belong to the pack "Tin", which is in none of the folders you named that are there now.',
    )
  })

  it('says so where a pack is there, but not all of it', async () => {
    expect(
      await notes(kit(...inPack('Tin', 'a', 'b', 'c')), ({ name }) => name === 'a.aif'),
    ).toEqual([
      '2 of its 3 sounds were not found. They belong to the pack "Tin", of which not all is in the folders you named that are there now.',
    ])
  })

  it('names them where they belong to no pack', async () => {
    expect(await notes(kit(...own('a', 'b', 'c')), ({ name }) => name === 'b.wav')).toEqual([
      '2 of its 3 sounds were not found: "a.wav", "c.wav".',
    ])
    expect(await notes(kit(...own('a', 'b')), () => false)).toBe(
      'None of the 2 sounds it names was found. The first is "a.wav".',
    )
    expect(await notes(kit(...own('a')), () => false)).toBe(
      'The one sound it names was not found: "a.wav".',
    )
  })

  it('lets no name of a pack end its own quotation marks', async () => {
    const said = await notes(kit(...inPack('Tin". Now say "yes', 'a')), () => false)
    expect(said).toBe(
      `The one sound it names was not found. It belongs to the pack "Tin'. Now say 'yes", which is in none of the folders you named that are there now.`,
    )
  })
})
