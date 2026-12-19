// What a call says of an instrument: which recording lies on which drum or key,
// with what is wrong in it said at once and in words that lead on.

import { describe, expect, it } from 'vitest'

import { FieldReader } from '../fields'
import { issueLine } from '../issues'
import { drumsAsked, notesAsked, stopsAsked } from '../tools/instrument-fields'
import { takeWord } from '../tools/instrument-take'

/** Reads with a reader of its own, and gives what was read with what was said. */
function read<T>(reading: (reader: FieldReader) => T) {
  const reader = new FieldReader()
  const value = reading(reader)
  return { value, said: reader.issues.map(issueLine) }
}

const drums = (value: unknown, isChange = false) =>
  read((reader) => drumsAsked(value, 'drums', { reader, isChange }))
const notes = (value: unknown, isChange = false) =>
  read((reader) => notesAsked(value, 'notes', { reader, isChange }))

describe('the recordings of an instrument', () => {
  it('stand on each drum by a name, in a list, or with fields', () => {
    const { value, said } = drums({
      kick: 'BD 04',
      snare: ['SD 1', { sound: 'SD 2', level: -2 }],
      'open hat': { sound: 'Take', from: 1.2, to: '1.9', strength: [90, 127], tune: -2, pan: 0.5 },
    })
    expect(said).toEqual([])
    expect(value).toEqual([
      { word: 'kick', path: 'drums.kick', takes: [{ path: 'drums.kick', sound: 'BD 04' }] },
      {
        ...{ word: 'snare', path: 'drums.snare' },
        takes: [
          { path: 'drums.snare[0]', sound: 'SD 1' },
          { path: 'drums.snare[1]', sound: 'SD 2', level: -2 },
        ],
      },
      {
        ...{ word: 'open hat', path: 'drums.open hat' },
        takes: [
          {
            ...{ path: 'drums.open hat', sound: 'Take', from: 1.2, to: 1.9 },
            ...{ strength: [90, 127], tune: -2, pan: 0.5 },
          },
        ],
      },
    ])
  })

  it('stand on each key, or in a list with no keys, also where that is sent as a text', () => {
    const those = { E2: 'low', Bb2: ['a', 'b'], 60: 'middle' }
    for (const value of [those, JSON.stringify(those)]) {
      const { value: keys, said } = notes(value)
      expect(said).toEqual([])
      expect(keys).toMatchObject({
        keys: [
          { word: '60', key: 60, takes: [{ sound: 'middle' }] },
          { word: 'E2', key: 40, takes: [{ sound: 'low' }] },
          { word: 'Bb2', key: 46, takes: [{ sound: 'a' }, { sound: 'b' }] },
        ],
      })
    }
    for (const value of [['a', { sound: 'b' }], '["a",{"sound":"b"}]']) {
      expect(notes(value)).toEqual({
        value: {
          heard: [
            { path: 'notes[0]', sound: 'a' },
            { path: 'notes[1]', sound: 'b' },
          ],
        },
        said: [],
      })
    }
    expect(notes('gtr low e').value).toEqual({ heard: [{ path: 'notes', sound: 'gtr low e' }] })
  })

  it('is named by a number as well where all of the notes are in it', () => {
    expect([takeWord(808), takeWord([808]), takeWord('808')]).toEqual(['808', '808', '808'])
    expect([takeWord([808, 12]), takeWord(true), takeWord(' ')]).toEqual([
      undefined,
      undefined,
      undefined,
    ])
  })

  it('can be called by a number, which a client may send as one', () => {
    const { value, said } = drums({ kick: 808, snare: [7, { sound: 12, level: -2 }] })
    expect(said).toEqual([])
    expect(value).toMatchObject([
      { word: 'kick', takes: [{ sound: '808' }] },
      { word: 'snare', takes: [{ sound: '7' }, { sound: '12', level: -2 }] },
    ])
    expect(notes({ E2: 40, 60: '60' }).value).toMatchObject({
      keys: [
        { word: '60', key: 60, takes: [{ sound: '60' }] },
        { word: 'E2', key: 40, takes: [{ sound: '40' }] },
      ],
    })
  })

  it('are told what is wrong with each, all at once', () => {
    const { said } = drums({
      kick: true,
      snare: { from: 1 },
      rim: [],
      clap: { sound: 'CP', volume: -3 },
      'low tom': { sound: 'LT', from: 2, to: 1 },
      'high tom': { sound: 'HT', strength: [100, 60] },
      crash: { sound: 'CY', strength: 100, level: 'loud' },
      ride: { sound: 'RD', cents: -8 },
    })
    expect(said).toEqual([
      'drums.kick: is true, where the name or the id of a recording is meant',
      'drums.snare: names no recording: "sound" is its name or its id',
      'drums.rim: has no recording in it. What has none is left out',
      'drums.clap.volume: there is no "volume" here, where sound, from, to, strength, tune, level and pan can stand',
      'drums.low tom: ends at 1 s, before it begins at 2 s',
      'drums.high tom.strength: is from 100 to 60, and goes from the softest stroke it is for to the hardest, such as [60,100]',
      'drums.crash.level: is "loud", where a level in dB is meant, from -48 to 24',
      'drums.crash.strength: is 100, where the softest and the hardest stroke it is for are meant, such as [90,127]',
      'drums.ride.cents: "tune" takes them as a part of a half step: -8 cents are -0.08',
    ])
    expect(drums(['BD', 'SD']).said).toEqual([
      'drums: is a list of 2, where each drum with its recording is meant, such as {"kick":"BD 04","snare":["SD 1","SD 2"]}',
    ])
  })

  it('go round or not where they are notes, and no drum does', () => {
    const { value, said } = notes({ C4: { sound: 'reed', loop: false } })
    expect(said).toEqual([])
    expect(value).toMatchObject({ keys: [{ takes: [{ sound: 'reed', loop: false }] }] })
    expect(notes({ C4: { sound: 'reed', volume: -3, loop: 'no' } }).said).toEqual([
      'notes.C4.volume: there is no "volume" here, where sound, from, to, strength, tune, level, pan and loop can stand',
      'notes.C4.loop: is "no", where true or false is meant',
    ])
    // Null takes back that it does not, and then a place for it is looked for.
    expect(notes({ C4: { loop: null } }, true).value).toMatchObject({
      keys: [{ fields: { loop: true } }],
    })
    for (const loop of [true, 'no'])
      expect(drums({ kick: { sound: 'BD', loop } }).said).toEqual([
        'drums.kick.loop: is for the notes of an instrument, which can be held. A drum is played to its end',
      ])
  })

  it('are read where a client sends them as a text, and a text that is none can be a folder of them', () => {
    expect(drums('{"kick":"BD 04"}')).toEqual({
      value: [
        { word: 'kick', path: 'drums.kick', takes: [{ path: 'drums.kick', sound: 'BD 04' }] },
      ],
      said: [],
    })
    expect(drums('Machine').said).toEqual([
      'drums: is "Machine", where each drum with its recording is meant, such as {"kick":"BD 04","snare":["SD 1","SD 2"]}. sound_folders with {"in":"Machine"} tells what lies in a folder that is called so',
    ])
    expect(notes('low e', true).said).toEqual([
      'notes: is "low e", where each key with its recording is meant, such as {"E2":"low e","A2":["a soft","a hard"]}',
    ])
  })

  it('are told what is meant where there are none', () => {
    expect(drums({}).said).toEqual([
      'drums: has no drums in it, where each drum with its recording is meant, such as {"kick":"BD 04","snare":["SD 1","SD 2"]}',
    ])
    expect(notes([]).said).toEqual([
      'notes: has no recording in it, where a list of them is meant: ["low e","open a"]',
    ])
    expect(notes({ E2: [] }).said).toEqual([
      'notes.E2: has no recording in it. What has none is left out',
    ])
    expect(drums({ clap: [] }, true).said).toEqual([
      'drums.clap: has no recording in it. null takes it away',
    ])
  })

  it('stand on no key twice, and on none that is no note', () => {
    const { said } = notes({ Eb3: 'one', 'D#3': ['two'], H2: 'three', C: 'four', 200: 'five' })
    expect(said).toEqual([
      'notes: "200" is no key. Keys are written as E2, F#3 or Bb4, and C4 is the middle one.',
      'notes.Eb3: "Eb3" and "D#3" are one key. Give it both in a list, which is played in turn: "Eb3":["one","two"]',
      'notes: "H2" is no key. Keys are written as E2, F#3 or Bb4, and C4 is the middle one. Nearest: B2.',
      'notes: "C" is no key. Keys are written as E2, F#3 or Bb4, and C4 is the middle one. Nearest: C4.',
    ])
  })

  it('can be taken away in a change, or keep what they play and get other fields', () => {
    const { value, said } = drums(
      { 'open hat': { level: -2, tune: null }, cowbell: 'CB', clap: null },
      true,
    )
    expect(said).toEqual([])
    expect(value).toEqual([
      { word: 'open hat', path: 'drums.open hat', fields: { level: -2, tune: null } },
      { word: 'cowbell', path: 'drums.cowbell', takes: [{ path: 'drums.cowbell', sound: 'CB' }] },
      { word: 'clap', path: 'drums.clap', isGone: true },
    ])
    expect(drums({ clap: null }).said).toEqual([
      'drums.clap: is null, where the name or the id of a recording is meant',
    ])
    expect(drums({ clap: [{ level: 2 }] }, true).said).toEqual([
      'drums.clap[0]: names no recording: "sound" is its name or its id',
    ])
  })
})

describe('which drums end which', () => {
  const stops = (value: unknown, isChange = false) =>
    read((reader) => stopsAsked(value, 'stops', { reader, isChange }))

  it('stands by the drum that is struck', () => {
    expect(stops({ 'closed hat': ['open hat'], crash: 'crash' })).toEqual({
      value: { 'closed hat': ['open hat'], crash: ['crash'] },
      said: [],
    })
    expect(stops({})).toEqual({ value: {}, said: [] })
    expect(stops({ crash: null }, true)).toEqual({ value: { crash: null }, said: [] })
  })

  it('is told where it is written otherwise', () => {
    expect(stops({ crash: null, ride: 3 }).said).toEqual([
      'stops.crash: is null, where the drums that a stroke of it ends are meant, such as {"closed hat":["open hat"]}',
      'stops.ride: is 3, where the drums that a stroke of it ends are meant, such as {"closed hat":["open hat"]}',
    ])
  })
})
