// An instrument that was made here, as the library reads its file: with the
// names of its drums, at the levels and the tuning that stand in it, and under
// an id that is its own for as long as the file is what it is.

import { describe, expect, it } from 'vitest'

import { readKept } from '../../entry'
import { drumsOf } from '../../formats/drums'
import { readInstrumentFile } from '../../instrument-file'
import { type NamedSound, type NamedStretch } from '../../instrument-host'
import { playable } from '../../playable'
import { type LibraryInstrument, type LibrarySound } from '../../types'
import { madeSound } from '../../__tests__/made-sounds'
import { type OwnInstrument, spread, type Take } from '../own'
import { ownFile } from '../own-file'

const note = (value: number) => ({ pitch: { value, sure: 0.9 } })
const kick = madeSound('Mine/BD 04.wav', { number: 1, seconds: 0.5 })
const wobble = madeSound('Mine/FX 3.wav', { number: 2, seconds: 1 })
const open = madeSound('Mine/OH 1.wav', { number: 3, seconds: 1 })
// A string that is 20 cents flat and one that is 6 dB softer than the others.
const low = madeSound('Mine/low.wav', { number: 4, seconds: 3, heard: note(39.8) })
const soft = madeSound('Mine/a.wav', {
  number: 5,
  seconds: 3,
  heard: { ...note(45), loudestDb: -20 },
})
const high = madeSound('Mine/d.wav', { number: 6, seconds: 3, heard: note(50) })
const SOUNDS = [kick, wobble, open, low, soft, high]

const KIT: OwnInstrument = {
  keys: [
    {
      key: 36,
      low: 36,
      high: 36,
      drum: 'kick',
      takes: [{ sound: kick.id, name: 'BD 04', from: 90 }],
    },
    { key: 46, low: 46, high: 46, drum: 'open hat', takes: [{ sound: open.id, name: 'OH 1' }] },
    { key: 82, low: 82, high: 82, drum: 'wobble', takes: [{ sound: wobble.id, name: 'FX 3' }] },
  ],
  stops: { wobble: ['open hat'] },
  right: ['2 ms of silence before "BD 04" is left out.'],
  weak: ['every drum has one recording, so every stroke of it is the same.'],
}

const STRINGS: OwnInstrument = {
  keys: spread([
    { key: 40, takes: [{ sound: low.id, name: 'low', cents: 12 }] },
    { key: 45, takes: [{ sound: soft.id, name: 'a', from: 4410, gainDb: 1.5 }] },
    { key: 50, takes: [{ sound: high.id, name: 'd' }] },
  ]),
  ...{ stops: {}, right: [], weak: [] },
}

async function read(
  text: string,
  called = 'attic machine@2',
  sounds: readonly LibrarySound[] = SOUNDS,
): Promise<LibraryInstrument & { readonly stretches: readonly (NamedStretch | undefined)[] }> {
  const stretches: (NamedStretch | undefined)[] = []
  const host = {
    include: () => Promise.resolve(undefined),
    sound: ({ id }: NamedSound, stretch?: NamedStretch) => {
      stretches.push(stretch)
      return Promise.resolve(sounds.find((sound) => sound.id === id))
    },
  }
  const made = await readInstrumentFile(text, 'sfz', host, called)
  if (!('zones' in made)) throw new Error(JSON.stringify(made))
  return { ...made, stretches }
}

const shelf = { get: (id: string) => SOUNDS.find((sound) => sound.id === id) }
const heardIn = (id: string) => shelf.get(id)?.heard

describe('a kit that was made here', () => {
  const text = ownFile('attic machine, version 2', KIT)

  it('has the drums that its file names, whatever their recordings are called', async () => {
    const kit = await read(text)
    expect(drumsOf(shelf, kit)).toEqual({ kick: 36, 'open hat': 46, wobble: 82 })
    expect(kit).toMatchObject({
      name: 'attic machine',
      family: { value: 'kit', from: 'file', sure: 1 },
      own: { version: 2 },
    })
    expect(kit.notes).toEqual(['As its file says, "wobble" stops "open hat".'])
  })

  it('is played from the first frame that its file names, and no recording is heard again for that', async () => {
    const { zones, stretches } = await read(text)
    expect(zones[0]).toMatchObject({ sound: kick.id, startFrame: 90 })
    expect(stretches).toEqual([undefined, undefined, undefined])
  })
})

describe('an instrument with notes that was made here', () => {
  const text = ownFile('evening guitar, version 1', STRINGS)

  it('is played at the levels and the tuning of its file, and not at those that are heard', async () => {
    const made = await read(text, 'evening guitar@1')
    const { zones } = playable(made, heardIn)
    const played = zones(0, 40).filter(({ rootNote, turn }) => turn === undefined || rootNote > 0)
    const byRoot = new Map(played.map((zone) => [zone.rootNote, zone]))
    // What was heard would have the low string up by 20 cents, and the soft one by 6 dB.
    expect(byRoot.get(40)?.tuneCents).toBe(12)
    expect((byRoot.get(45)?.gainDb ?? 0) - (byRoot.get(50)?.gainDb ?? 0)).toBeCloseTo(1.5, 2)
    // The same without the word that it is meant so.
    const other = await read(text.replace('hint_as_written=1\n', ''), 'evening guitar')
    const worked = playable(other, heardIn).zones(0, 40)
    expect(worked.find(({ rootNote }) => rootNote === 45)?.gainDb).toBeCloseTo(
      (worked.find(({ rootNote }) => rootNote === 50)?.gainDb ?? 0) + 6,
      1,
    )
  })

  it('has every part of a recording as a sound of its own, so that it is heard by itself', async () => {
    const { stretches } = await read(text, 'evening guitar@1')
    expect(stretches.filter(Boolean)).toEqual([{ from: 4410, to: Number.MAX_SAFE_INTEGER }])
    // Without the mark it is a zone that starts later in the whole of it.
    const other = await read(text.replace('hint_as_written=1\n', ''), 'evening guitar')
    expect(other.stretches.filter(Boolean)).toEqual([])
  })
})

describe('the id of an instrument that was made here', () => {
  const text = ownFile('attic machine, version 2', KIT)

  it('is of what its file says and of which version it is', async () => {
    const [kit, same] = [await read(text), await read(text)]
    expect(same.id).toBe(kit.id)
    const others = [
      await read(text, 'attic machine@3'),
      await read(text, 'cellar machine@2'),
      await read(text.replace('offset=90', 'offset=91')),
      await read(text.replace('label_key82=wobble', 'label_key82=wibble')),
    ]
    expect(new Set([kit, ...others].map(({ id }) => id)).size).toBe(5)
  })

  it('stays while one of its recordings is not there, which is told by its name', async () => {
    const kit = await read(text)
    const lacking = await read(text, 'attic machine@2', [kick, wobble])
    expect(lacking.id).toBe(kit.id)
    expect(lacking.own?.lacks).toEqual(['OH 1'])
    expect(kit.own?.lacks).toBeUndefined()
  })
})

describe('what a file that was made here says of its keys', () => {
  /** The strings, with something on the middle one that somebody asked for. */
  const asking = (asked: Partial<Take>): OwnInstrument => ({
    ...STRINGS,
    keys: STRINGS.keys.map((own) =>
      own.key === 45 ? { ...own, takes: own.takes.map((take) => ({ ...take, ...asked })) } : own,
    ),
  })
  const askedOf = async (asked: Partial<Take>): Promise<LibraryInstrument['own']> =>
    (await read(ownFile('evening guitar', asking(asked)), 'evening guitar@1')).own

  it('is which of them were given a level, a tuning or a place, and not what put them right', async () => {
    expect(await askedOf({})).toEqual({ version: 1 })
    for (const asked of [{ level: -2 }, { tune: 12 }, { pan: 0.3 }]) {
      expect(await askedOf(asked)).toEqual({ version: 1, asked: [45] })
    }
  })

  it('is kept with the instrument, for a copy of it that lies in a folder of the library', async () => {
    const made = await read(ownFile('guitar', asking({ level: -2 })), 'guitar@1', [low, soft])
    const place = { folder: 'packs', path: 'guitar@1.sfz', size: 1, changedMs: 1 }
    const index = { version: 1, instruments: [{ ...made, places: [place] }] }
    const kept = readKept(JSON.parse(JSON.stringify(index)), undefined)
    expect(kept.instruments[0].own).toEqual({ version: 1, lacks: ['d'], asked: [45] })
  })
})
