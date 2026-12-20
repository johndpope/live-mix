// What a change makes of a bank: the pieces and the sounds in it are changed as those
// that make_music and make_sound made, and less than a piece in the place of the name of
// one is a change to that.

import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { changedBank } from '../game/change-bank'

const LAKE = 'lake@1'
const TAPE = { device: 'tape', preset: 'Hot glue', params: { drive: 0.7, hiss: 0 } }
const DRUM = { sound: 'club-kit' }
const FLUTE = { sound: 'flute' }

/** What the music of the hall has for its piece once `sent` is laid on what `stood` there, and what is said of it. */
function laid(
  stood: JsonValue,
  sent: JsonObject,
  field = 'music',
): { piece: JsonValue; said: string[] } {
  const { bank, issues } = changedBank(
    { title: 'Harbour', [field]: { hall: { level: -3, piece: stood } } },
    { [field]: { hall: { piece: sent } } },
  )
  const { level, piece } = (bank as Record<string, Record<string, JsonObject>>)[field].hall
  expect(level).toBe(-3)
  return { piece, said: issues.map(({ path, message }) => `${path}: ${message}`) }
}

describe('a change to a bank', () => {
  const PIECE = {
    ...{ title: 'Lake', form: 'a b' },
    parts: {
      drum: { ...DRUM, effects: [TAPE] },
      tune: { sound: 'tine-piano', preset: 'Bell tines' },
    },
    sections: { a: { bars: 1, play: { drum: 'x...' } }, b: { bars: 1, play: { tune: 'C5:4' } } },
  }

  it.each(['music', 'stings'])('goes into a piece that is written in its %s', (field) => {
    const turned = { parts: { drum: { effects: { device: 'tape', params: { drive: 0.4 } } } } }
    const { piece, said } = laid(PIECE, turned, field)
    expect(said).toEqual([])
    expect(piece).toMatchObject({
      ...{ title: 'Lake', form: 'a b' },
      parts: {
        drum: { effects: { ...TAPE, params: { drive: 0.4, hiss: 0 } } },
        tune: PIECE.parts.tune,
      },
    })

    // A list is all there is of the effects there as well, and what it lets go is told.
    const listed = laid(PIECE, { parts: { drum: { effects: [turned.parts.drum.effects] } } }, field)
    expect(listed.said).toEqual([
      `${field}.hall.piece.parts.drum.effects: is a list, which is written whole, so tape lost its preset "Hot glue" and "hiss" at 0. An object in its place would have kept the rest: "effects": {"device":"tape","params":{"drive":0.4}}. What went is back once it is named`,
    ])

    const other = laid(PIECE, { parts: { tune: FLUTE, drum: null } }, field)
    expect(other.said).toEqual([
      `${field}.hall.piece.parts: "drum" went, with all that the sections play, pedal and move of it`,
      `${field}.hall.piece.parts.tune.sound: has another sound now, so "preset" of the one before went`,
    ])
    expect(other.piece).toMatchObject({ parts: { tune: FLUTE } })
    expect(other.piece).not.toHaveProperty('parts.drum')
  })

  it('goes into a sound that is written there', () => {
    const step = { level: -6, sound: { from: 'footstep-stone', effects: [TAPE] } }
    const wind = { sound: { from: 'wind-soft', layers: { gust: { effects: [TAPE] } } } }
    const bank = { sounds: { step }, ambience: { night: { beds: { wind } } } }
    const effects = { device: 'tape', params: { hiss: 0.2 } }
    const change = {
      sounds: { step: { sound: { effects } } },
      ambience: { night: { beds: { wind: { sound: { layers: { gust: { effects } } } } } } },
    }
    const kept = structuredClone([bank, change])
    const both = { ...TAPE, params: { drive: 0.7, hiss: 0.2 } }
    expect(changedBank(bank, change)).toEqual({
      bank: {
        sounds: { step: { level: -6, sound: { from: 'footstep-stone', effects: both } } },
        ambience: {
          night: {
            beds: { wind: { sound: { from: 'wind-soft', layers: { gust: { effects: both } } } } },
          },
        },
      },
      issues: [],
    })
    // A list lets go what it does not say, wherever a sound is written.
    const layers = { gust: { effects: [effects] } }
    const lists = changedBank(bank, {
      sounds: { step: { sound: { effects: [effects] } } },
      ambience: { night: { beds: { wind: { sound: { layers } } } } },
    })
    const lost = 'so tape lost its preset "Hot glue" and "drive" at 0.7. An object in its place'
    expect(lists.issues.map(({ path, message }) => [path, message.includes(lost)])).toEqual([
      ['sounds.step.sound.effects', true],
      ['ambience.night.beds.wind.sound.layers.gust.effects', true],
    ])
    // Another device has none of what was turned on the one before.
    const echo = changedBank(bank, { sounds: { step: { sound: { effects: { device: 'echo' } } } } })
    expect(echo.issues).toMatchObject([
      {
        path: 'sounds.step.sound.effects.device',
        message: 'has another device now, so "preset" and "params" of the one before went',
      },
    ])
    expect([bank, change]).toEqual(kept)
  })

  const NEW = { bars: 1, play: { tune: 'C5:4' } }
  it.each<[string, JsonObject]>([
    ['another form', { form: 'b a' }],
    ['what takes something away', { parts: { drum: null }, tempo: null }],
    ['a part more', { parts: { tune: FLUTE } }],
    ['a part more with its notes', { parts: { tune: FLUTE }, sections: { a: { play: {} } } }],
    ['sections more', { sections: { c: NEW }, form: 'a b c' }],
    [
      'a part more in sections more, behind those that are there',
      { parts: { tune: FLUTE }, sections: { c: NEW }, form: 'a b c' },
    ],
    [
      'one in which a part plays that is there',
      { parts: { tune: FLUTE }, sections: { c: { bars: 1, play: { tune: 'C5:4', drum: 'x' } } } },
    ],
    [
      'one that is like a section that is there',
      { parts: { tune: FLUTE }, sections: { c: { like: 'a', play: { tune: 'C5:4' } } } },
    ],
    [
      'the level of a part that is there',
      { parts: { tune: { level: -6 } }, sections: { c: NEW }, form: 'c' },
    ],
    [
      'a part more that is sent to a space that is there',
      { parts: { tune: { ...FLUTE, send: ['hall', { hall: -6 }] } }, sections: { c: NEW } },
    ],
    [
      'a part more in a group that is there',
      { parts: { tune: { ...FLUTE, group: 'band' } }, sections: { c: NEW } },
    ],
    [
      'one that plays a motif that is there',
      { parts: { tune: FLUTE }, sections: { c: { bars: 1, play: { tune: { motif: 'call' } } } } },
    ],
    [
      'one with a pedal of a part that is there',
      { parts: { tune: FLUTE }, sections: { c: { ...NEW, pedal: { keys: 'chords' } } } },
    ],
  ])('laid on the name of a piece is one to that: %s', (_, sent) => {
    expect(laid(LAKE, sent)).toEqual({ piece: { from: LAKE, change: sent }, said: [] })
  })

  it.each<[string, JsonObject]>([
    ['with no form', { parts: { tune: FLUTE }, sections: { c: NEW } }],
    [
      'whose form is written as letters',
      { parts: { tune: 'flute' }, sections: { c: NEW }, form: 'cc' },
    ],
    [
      'as long as its chords, and one like that',
      {
        parts: { keys: { preset: 'Ember tine keys' } },
        sections: { c: { chords: 'Cm7', play: { keys: { follow: 'chords' } } }, d: { like: 'c' } },
        form: ['c', 'd'],
      },
    ],
    [
      'with a space, a group and a motif of its own',
      {
        spaces: { hall: 'hall-reverb' },
        groups: { band: { level: -2 } },
        motifs: { call: 'C5:4' },
        parts: { tune: { ...FLUTE, send: { hall: -9 }, group: 'band' } },
        sections: { c: { bars: 1, pedal: { tune: 'chords' }, play: { tune: { motif: 'call' } } } },
      },
    ],
  ])('has a piece of its own in the place of a name, and says so: %s', (_, sent) => {
    expect(laid(LAKE, sent)).toEqual({
      piece: sent,
      said: [
        'music.hall.piece: is a piece of its own now, in the place of lake@1, since it has all that one needs. A change to that is {"from":"lake@1","change":{…}}',
      ],
    })
  })

  it('goes on from a change that was refused, and keeps what that takes away', () => {
    const stood = { from: LAKE, change: { parts: { drum: null, tune: { effects: [TAPE] } } } }
    const effects = { device: 'tape', params: { drive: 0.4 } }
    expect(laid(stood, { form: 'b', tempo: null, parts: { tune: { effects } } })).toEqual({
      piece: {
        from: LAKE,
        change: {
          ...{ form: 'b', tempo: null },
          parts: {
            drum: null,
            tune: { effects: { ...TAPE, params: { drive: 0.4, hiss: 0 } } },
          },
        },
      },
      said: [],
    })
    expect(laid(LAKE, { from: 'pond@1' })).toEqual({ piece: { from: 'pond@1' }, said: [] })
  })

  it('has the name in a change that was refused put right by that alone', () => {
    const change = { form: 'b', parts: { drum: null } }
    expect(laid({ from: 'laek@1', change }, { from: LAKE })).toEqual({
      ...{ piece: { from: LAKE, change }, said: [] },
    })
    expect(laid({ change }, { from: LAKE })).toEqual({ piece: { from: LAKE, change }, said: [] })
  })

  it('is one to what stands there where it says that it is a change, and no more', () => {
    const change = { form: 'b', parts: { drum: null } }
    expect(laid(LAKE, { change })).toEqual({ piece: { from: LAKE, change }, said: [] })
    // It is none of its own then, whatever it has.
    const whole = { parts: { tune: FLUTE }, sections: { c: NEW } }
    expect(laid(LAKE, { change: whole })).toEqual({
      piece: { from: LAKE, change: whole },
      said: [],
    })
    expect(laid(PIECE, { change: { form: 'b a' }, tempo: 90 })).toEqual({
      ...{ piece: { ...PIECE, form: 'b a', tempo: 90 }, said: [] },
    })
    const refused = { from: LAKE, change: { form: 'c', tempo: null }, title: 'Pond' }
    expect(laid(refused, { change: { form: 'b' } })).toEqual({
      piece: { from: LAKE, change: { form: 'b', tempo: null, title: 'Pond' } },
      said: [],
    })
    // What is no change leaves what stands there as it is.
    expect(laid(PIECE, { change: 'slower' })).toEqual({
      piece: PIECE,
      said: [
        'music.hall.piece.change: names what is to be different in that piece, such as {"form":"A B A"}',
      ],
    })
    expect(laid(PIECE, { from: 3, change: { form: 'b' } })).toEqual({
      piece: PIECE,
      said: [
        'music.hall.piece.from: is the name of the piece that is to be changed, such as "harbour-at-six@2"',
      ],
    })
  })

  const REFUSED = { from: 'lake@2', change: { form: 'c', tempo: 90 } }
  it.each<[string, JsonObject, JsonObject]>([
    ['a piece that is written there', PIECE, { from: 'lake@2', change: { form: 'a' } }],
    ['a change that was refused', REFUSED, { from: 'lake@2', change: { form: 'a' } }],
    ['a change that was refused, by its name alone', REFUSED, { from: 'lake@2' }],
  ])('begins at a name again in the place of %s, and says what is gone', (_, stood, again) => {
    expect(laid(stood, again)).toEqual({
      piece: again,
      said: [
        'music.hall.piece: begins at lake@2 again, so nothing is left of what stood here, nor of what was changed in it. A change to that is sent with no "from"',
      ],
    })
  })
})
