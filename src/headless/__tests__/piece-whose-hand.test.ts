// Whose hand plays a part of a piece that is performed: what its document says
// of it, or else what its sound is, whether that is one of the engine's or a
// recording of a person's own.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { factoryPreset } from '../../dsp/factory'
import { STOCK_WASM_DEVICES } from '../../dsp/registry'
import { madeSound } from '../../library/__tests__/made-sounds'
import { type SoundFamily } from '../../library/types'
import { handed, type HandName } from '../music/performing'
import { checkPiece } from '../piece/check'
import { type PartSound } from '../piece/format'
import { INSTRUMENT_ROLES } from '../piece/roles'
import { type Shelf, shelfSound } from '../piece/shelf'
import { bankFinder } from '../piece/sounds'
import { playerOf } from '../piece/strikes'
import {
  handOfInstrument,
  handOfRecording,
  PLAYED_BY,
  playersOfRecording,
} from '../piece/whose-hand'
import { ENDED, HATS, kitOf } from './kit-support'
import { finderOf } from './piece-support'

/** The hand that each of these parts is played by in a piece that is performed. */
async function handsOf(
  parts: Record<string, JsonObject>,
  finder = bankFinder,
  performing: JsonValue = true,
): Promise<Record<string, HandName | undefined>> {
  const play = Object.fromEntries(Object.keys(parts).map((name) => [name, 'C3:4']))
  const { piece, issues } = await checkPiece(
    {
      ...{ title: 'Many hands', tempo: 60, performing, parts },
      ...{ sections: { A: { bars: 1, play } }, form: 'A' },
    },
    { finder },
  )
  if (!piece) throw new Error(JSON.stringify(issues))
  return Object.fromEntries(piece.parts.map((part) => [part.name, handed(playerOf(part))?.hand]))
}

describe('whose hand plays a sound of the engine', () => {
  it('knows each instrument of its list, once', () => {
    const listed = Object.values(PLAYED_BY).flat()
    const there = STOCK_WASM_DEVICES.filter(({ category }) => category === 'instrument')
    expect(listed.filter((id) => !there.some((device) => device.id === id))).toEqual([])
    expect(new Set(listed).size).toBe(listed.length)
  })

  it('is told by the instrument, whatever a preset of it is called', async () => {
    const called = {
      'dry-booth-tines': 'piano',
      'suitcase-phaser': 'piano',
      'tines-over-felt': 'piano',
      // An upright that is a bass, flutes that are an organ's, and a flame that beats.
      'far-dark-upright': 'plucked',
      'flute-pipe-cascade': 'keys',
      'chapel-flutes-nave': 'keys',
      'flame-organ-beating-pair-drift': 'keys',
      'steel-fingerstyle-room': 'guitar',
      'twelve-string-hall': 'guitar',
    } as const
    const ids = Object.keys(called)
    expect(ids.filter((id) => factoryPreset(id) === undefined)).toEqual([])
    expect(await handsOf(Object.fromEntries(ids.map((id) => [id, { sound: id }])))).toEqual(called)
  })

  it('plucks what is a pluck of a string that can be bowed', async () => {
    expect(handOfInstrument('bowed-string', 'pluck')).toBe('plucked')
    expect(handOfInstrument('bowed-string', INSTRUMENT_ROLES['bowed-string'])).toBe('strings')
    expect(await handsOf({ it: { sound: 'close-pizzicato' } })).toEqual({ it: 'plucked' })
  })

  it('stays what it is whatever its part is in the mix', async () => {
    const parts = {
      piano: { sound: 'felt-piano', role: 'pluck' },
      flute: { sound: 'flute', role: 'bell' },
    }
    expect(await handsOf(parts)).toEqual({ piano: 'piano', flute: 'winds' })
  })

  it('is a kit where its part is a drum, but for one that has a hand of its own', async () => {
    const parts = {
      plain: { sound: 'ember', role: 'percussion' },
      tines: { sound: 'ember-tine-keys', role: 'kick' },
      handpan: { sound: 'handpan', role: 'percussion' },
      piano: { sound: 'felt-piano', role: 'kick' },
    }
    const hands = { plain: 'drums', tines: 'drums', handpan: 'plucked', piano: 'piano' }
    expect(await handsOf(parts)).toEqual(hands)
  })

  it('is what the document says, where that says it', async () => {
    const parts = {
      piano: { sound: 'felt-piano', performing: { hand: 'guitar' } },
      other: { sound: 'felt-piano' },
      exact: { sound: 'felt-piano', performing: false },
    }
    expect(await handsOf(parts)).toEqual({ piano: 'guitar', other: 'piano', exact: undefined })
  })

  it('is what the piece names for all of it, but for a kit and for each part that is a drum', async () => {
    const parts = {
      bass: { sound: 'string-bass' },
      half: { sound: 'organ', performing: { bend: 0.5 } },
      flute: { sound: 'flute', performing: 'winds' },
      exact: { sound: 'organ', performing: false },
      kit: { sound: 'drum-kit' },
      // It is played as a kit, whatever it is in the mix.
      far: { sound: 'drum-kit', role: 'texture' },
      kick: { sound: 'ember', role: 'kick' },
      // What it is by its name alone.
      hats: { sound: 'ember' },
      handpan: { sound: 'handpan', role: 'percussion' },
      asked: { sound: 'drum-kit', performing: 'piano' },
    }
    const hands = {
      ...{ bass: 'piano', half: 'piano', flute: 'winds', exact: undefined },
      ...{ kit: 'drums', far: 'drums', kick: 'drums', hats: 'drums' },
      ...{ handpan: 'plucked', asked: 'piano' },
    }
    expect(await handsOf(parts, bankFinder, 'piano')).toEqual(hands)
    expect(await handsOf(parts, bankFinder, { hand: 'piano', amount: 0.5 })).toEqual(hands)
  })

  it('is told by its name for an instrument that is played in many ways', async () => {
    const parts = {
      tines: { sound: 'ember-tine-keys' },
      ember: { sound: 'ember' },
      kit: { sound: 'drum-kit' },
    }
    expect(factoryPreset('ember-tine-keys')?.instrument?.deviceId).toBe('ember')
    expect(await handsOf(parts)).toEqual({ tines: 'piano', ember: 'keys', kit: 'drums' })
  })
})

/** A sound of a person's own as a part plays it, with nothing known of it but what its file is called. Each has its number. */
async function onAShelf(path: string, number = 0): Promise<PartSound> {
  const entry = madeSound(path, { number })
  const shelf: Shelf = {
    get: (id) => (id === entry.id ? entry : undefined),
    missing: () => Promise.resolve(null),
    audio: () => Promise.reject(new Error('nobody listens here')),
    credit: () => undefined,
  }
  const found = await shelfSound(shelf, entry.id)
  if (!found || 'wrong' in found) throw new Error(found?.wrong ?? 'there is no such sound')
  return found.sound
}

describe('whose hand plays a recording', () => {
  const by = (family: SoundFamily, name: string, tags: string[] = []) =>
    handOfRecording({ name, tags, family: { value: family, from: 'sound', sure: 0.8 } })

  it('is told by what it was heard to be, whatever it is called', () => {
    expect(by('piano', 'Room 4 C3')).toBe('piano')
    expect(by('strings', 'Take 12, grand hall')).toBe('strings')
    expect(by('winds', 'Take 13')).toBe('winds')
    expect(by('brass', 'Take 14')).toBe('winds')
    expect(by('voice', 'Take 15')).toBe('winds')
    expect(by('guitar', 'Plucked in the kitchen')).toBe('guitar')
    expect(by('organ', 'Pipe 8 foot')).toBe('keys')
    expect(by('mallet', 'Bars')).toBe('plucked')
    expect(by('bell', 'Small one')).toBe('plucked')
    expect(by('pluck', 'Low one')).toBe('plucked')
  })

  it('is told by its name and by its tags where that leaves it open', () => {
    expect(by('keys', 'Accordion')).toBeUndefined()
    expect(by('keys', 'Stage, Rhodes')).toBe('piano')
    expect(by('keys', 'MK1 C3', ['electric piano'])).toBe('piano')
    expect(by('bass', 'Growl')).toBeUndefined()
    expect(by('bass', 'Fingers', ['upright bass'])).toBe('plucked')
    expect(by('bass', 'Bass guitar, soft')).toBe('guitar')
    expect(by('unknown', 'Viola 3')).toBe('strings')
  })

  it('is that of a pluck for a string that is called one', () => {
    expect(by('strings', 'Viola pizz')).toBe('plucked')
    expect(by('strings', 'Low', ['harp'])).toBe('plucked')
    expect(by('strings', 'Low', ['cello'])).toBe('strings')
  })

  it('is that of drums for a kit, whatever it is called and filed under', async () => {
    expect(by('kit', 'Felt kit', ['orchestra'])).toBe('drums')
    const { id, instrument, shelf } = await kitOf(ENDED, HATS, 'Guitar shop kit')
    const family = { value: 'percussion', from: 'person', sure: 1 } as const
    for (const kit of [instrument, { ...instrument, family }]) {
      const get = (asked: string) => (asked === id ? kit : shelf.get(asked))
      const found = await shelfSound({ ...shelf, get }, id)
      if (!found || 'wrong' in found) throw new Error(found?.wrong ?? 'there is no such kit')
      // A guitarist would strum what is written for one moment.
      expect(await handsOf({ kit: { sound: id } }, finderOf(found.sound))).toEqual({ kit: 'drums' })
    }
  })

  it('goes with the sound into the part that plays it', async () => {
    expect((await onAShelf('Old piano C3.wav')).hand).toBe('piano')
    expect((await onAShelf('Viola pizz C3.wav')).hand).toBe('plucked')
    expect((await onAShelf('Something C3.wav')).hand).toBeUndefined()
  })

  it('is a kit where its part is a drum, but for one that its family or its name gives a hand', async () => {
    const piano = await onAShelf('Old piano C3.wav', 1)
    const other = await onAShelf('Something C3.wav', 2)
    const hands = (role: string) =>
      handsOf(
        { piano: { sound: piano.id, role }, other: { sound: other.id, role } },
        finderOf(piano, other),
      )
    expect(await hands('percussion')).toEqual({ piano: 'piano', other: 'drums' })
    expect(await hands('lead')).toEqual({ piano: 'piano', other: 'keys' })
  })
})

describe('how many play in a recording', () => {
  const by = (name: string, tags: string[] = [], family: SoundFamily = 'strings') =>
    playersOfRecording({ name, tags, family: { value: family, from: 'sound', sure: 0.8 } })

  it('is one where its name or its tags say so', () => {
    expect(by('Solo cello')).toBe('one')
    expect(by('Viola', ['bowed', 'solo'])).toBe('one')
    expect(by('Oboe, soloist', [], 'winds')).toBe('one')
    expect(by('VLN_solo_vib')).toBe('one')
  })

  it('is many where they do, and in a choir always', () => {
    expect(by('Cello section')).toBe('many')
    expect(by('Violas', ['ens'])).toBe('many')
    expect(by('Clarinets a3', ['ensemble'], 'winds')).toBe('many')
    expect(by('String quartet')).toBe('many')
    expect(by('Horns, long', [], 'winds')).toBe('many')
    expect(by('Woodwinds, short', [], 'winds')).toBe('many')
    expect(by('Orchestra', [], 'winds')).toBe('many')
    expect(by('Aah', [], 'choir')).toBe('many')
  })

  it('is not known where they say neither or both', () => {
    expect(by('Cello')).toBeUndefined()
    expect(by('Strings', ['bowed', 'warm'])).toBeUndefined()
    expect(by('Solo section')).toBeUndefined()
    // A folder of flutes has a flute in it, and one of an orchestra has too.
    expect(by('Flute 1', ['flutes'], 'winds')).toBeUndefined()
    expect(by('Flute 1', ['orchestra', 'woodwinds'], 'winds')).toBeUndefined()
    // A word is no other word that begins or ends like it.
    expect(by('Intersection, long')).toBeUndefined()
    expect(by('Densely bowed')).toBeUndefined()
  })

  it('goes with the sound into the part that plays it', async () => {
    expect((await onAShelf('Solo cello C3.wav')).players).toBe('one')
    expect((await onAShelf('Cello ensemble C3.wav')).players).toBe('many')
    expect((await onAShelf('Cello C3.wav')).players).toBeUndefined()
  })
})
