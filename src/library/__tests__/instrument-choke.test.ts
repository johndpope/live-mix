// Drums that end each other, from the file of a kit into the library: what its
// zones keep of it, what its id says of it, and the sentence that tells a person
// which drum stops which.

import { describe, expect, it } from 'vitest'

import { readKept } from '../entry'
import { INSTRUMENT_VERSION, readInstrumentFile } from '../instrument-file'
import { type InstrumentFileKind } from '../instrument-host'
import { type LibraryInstrument, type LibrarySound } from '../types'
import { liveFile, rack, simple } from './fixtures/rack-writer'
import { madeSound } from './made-sounds'

/** What a file makes of sounds with the names it has for them, whatever those are. */
async function made(
  text: string,
  kind: InstrumentFileKind = 'sfz',
  name = 'Attic Kit',
): Promise<LibraryInstrument> {
  const sounds = new Map<string, LibrarySound>()
  const read = await readInstrumentFile(
    text,
    kind,
    {
      include: () => Promise.resolve(undefined),
      sound: ({ name: called, id }) => {
        const sound = sounds.get(called) ?? madeSound(called, { number: sounds.size })
        sounds.set(called, sound)
        return Promise.resolve(id ? { ...sound, id } : sound)
      },
    },
    name,
  )
  if (!('zones' in read)) throw new Error(JSON.stringify(read))
  return read
}

/** The regions of a kit: each a sound, its key and what is said of it beside. */
const regions = (...all: readonly (readonly [name: string, key: number, words?: string])[]) =>
  all.map(([name, key, words = '']) => `<region> key=${key} ${words} sample=${name}.wav`).join('\n')

const HATS = regions(
  ...([
    ['Kick', 36],
    ['CH', 42, 'group=1'],
    ['Pedal Hat', 44, 'group=1'],
    ['OH', 46, 'group=2 off_by=1 off_time=0.04'],
  ] as const),
)

describe('the zones of a kit whose drums end each other', () => {
  it('say so, and are read again as they were kept', async () => {
    const kit = await made(HATS)
    expect(kit.zones.map(({ choke }) => choke)).toEqual([
      undefined,
      { group: 1 },
      { group: 1 },
      { group: 2, by: [1], fadeSec: 0.04 },
    ])
    expect('choke' in kit.zones[0]).toBe(false)
    const place = { folder: 'packs', path: 'Attic Kit.sfz', size: 1, changedMs: 1 }
    const index = { version: 1, instruments: [{ ...kit, places: [place] }] }
    const kept = readKept(JSON.parse(JSON.stringify(index)), undefined)
    expect(kept.instruments.map(({ zones }) => zones)).toEqual([kit.zones])
    // Version 4 kept nothing of it, so what that has read is read once more.
    expect(INSTRUMENT_VERSION).toBeGreaterThan(4)
  })
})

describe('the id of a kit whose drums end each other', () => {
  const plain = HATS.replace(/ (group|off_by|off_time)=\S+/g, '')

  it('is the one it had before anybody read that, so that a piece still finds it', async () => {
    expect((await made(HATS)).id).toBe((await made(plain)).id)
    expect((await made(HATS)).zones).not.toEqual((await made(plain)).zones)
  })

  it('tells one version from another where its sounds are named by their ids', async () => {
    const ids: Record<string, string> = {
      ...{ 'Kick.wav': 'lib:aaaaaaaaaaaa', 'CH.wav': 'lib:bbbbbbbbbbbb' },
      ...{ 'Pedal Hat.wav': 'lib:cccccccccccc', 'OH.wav': 'lib:dddddddddddd' },
    }
    const byId = (text: string): string =>
      text.replace(/sample=(.+)$/gm, (_, name: string) => `sample=${ids[name]} // ${name}`)
    const [one, other] = [await made(byId(HATS)), await made(byId(plain))]
    expect(one.zones.map(({ sound }) => sound)).toEqual(Object.values(ids))
    expect(one.id).not.toBe(other.id)
    // And it is the same one each time that it is read.
    expect((await made(byId(HATS))).id).toBe(one.id)
  })
})

describe('what is said of drums that end each other', () => {
  const notes = async (...given: Parameters<typeof made>) => (await made(...given)).notes

  it('is which one stops which, by the names that a pattern has for them', async () => {
    expect(await notes(HATS)).toEqual([
      'As its file says, "closed hat" and "pedal hat" stop "open hat".',
    ])
  })

  it('is one sentence for all of them, in whatever order the file has them', async () => {
    const text = regions(
      ['Muted Conga', 62, 'group=4 off_by=5'],
      ['Open Conga', 63, 'group=5 off_by=4'],
      ['Crash', 49, 'group=3 off_by=3'],
      ['OH', 46, 'group=2 off_by=1'],
      ['CH', 42, 'group=1'],
      ['Kick', 36],
    )
    const [said, ...others] = await notes(text)
    expect(others).toEqual([])
    expect(said).toBe(
      'As its file says, "conga" and "conga 2" stop each other, "closed hat" stops "open hat", and "crash" stops itself.',
    )
  })

  it('names a drum once that lies on several keys', async () => {
    const wide = regions(['CH', 42, 'group=1'], ['OH', 46, 'group=2 off_by=1'])
      .replace('key=42', 'lokey=41 hikey=43 pitch_keytrack=0')
      .replace('key=46', 'lokey=45 hikey=47 pitch_keytrack=0')
    expect(await notes(wide)).toEqual(['As its file says, "closed hat" stops "open hat".'])
  })

  it('is that the pads of a rack stop each other where they are in one group', async () => {
    const pad = (key: number, name: string, choke = 0) => ({
      ...{ pad: [128 - key, 60] as const, choke },
      devices: [simple(name)],
    })
    const pads = [pad(36, 'Kick'), pad(42, 'CH', 1), pad(44, 'Pedal Hat', 1), pad(46, 'OH', 1)]
    const text = liveFile(rack({ kind: 'DrumGroupDevice', chains: pads }))
    expect(await notes(text, 'adg')).toEqual([
      'As its file says, "closed hat", "pedal hat" and "open hat" stop each other.',
    ])
  })

  it('is that they stop themselves as well where one group ends its own', async () => {
    const own = 'group=1 off_by=1'
    expect(await notes(regions(['Kick', 36], ['CH', 42, own], ['OH', 46, own]))).toEqual([
      'As its file says, "closed hat" and "open hat" stop each other and themselves.',
    ])
  })

  it('names the keys of a kit whose sounds are no drums', async () => {
    const text = regions(['Door Slam', 48, 'group=1'], ['Door Creak', 50, 'off_by=1'])
    expect(await notes(text.replaceAll('<region>', '<region> pitch_keytrack=0'))).toEqual([
      'As its file says, C3 stops D3.',
    ])
  })

  it('is that a piece does without it for an instrument that is played by its notes', async () => {
    const text = [48, 60, 72]
      .map((key, i) => {
        const keys = `pitch_keycenter=${key} lokey=${key - 6} hikey=${key + 5}`
        return `<region> sample=Flute ${i + 1}.wav ${keys} group=1 off_by=1`
      })
      .join('\n')
    expect(await notes(text, 'sfz', 'Small Flute')).toEqual([
      'Its file has some of its notes end others, but in a piece each is as long as it is written.',
    ])
  })

  it('counts what would be too many to read', async () => {
    const pairs = async (count: number): Promise<string> => {
      const many = Array.from({ length: 2 * count }, (_, i) => {
        const words = i % 2 === 0 ? `group=${i + 1}` : `off_by=${i}`
        return [`Tom ${i}`, 30 + i, words] as const
      })
      return (await notes(regions(...many)))[0]
    }
    // Six are told: "tom" stops "tom 2", "tom 3" stops "tom 4" and so on.
    const [six, twenty] = [await pairs(6), await pairs(20)]
    expect([six, twenty].map((said) => said.match(/ stops /g)?.length)).toEqual([6, 6])
    expect(six).toMatch(/, and "tom 11" stops "tom 12"\.$/)
    expect(twenty).toMatch(/^As its file says, .*, and 14 more like these\.$/)
    // And four drums are named that stop one.
    const enders = async (count: number): Promise<string> => {
      const those = Array.from(
        { length: count },
        (_, i) => [`Tom ${i}`, 40 + i, 'group=1'] as const,
      )
      return (await notes(regions(...those, ['Crash', 60, 'off_by=1'])))[0]
    }
    expect(await enders(4)).toMatch(/ says, "tom", "tom 2", "tom 3" and "tom 4" stop "crash"\.$/)
    expect(await enders(5)).toMatch(/ says, "tom", "tom 2", "tom 3", "tom 4" and 1 more stop /)
  })

  it('is nothing where nobody ends anybody', async () => {
    expect(await notes(regions(['Kick', 36, 'group=1'], ['CH', 42, 'group=2']))).toEqual([])
  })
})
