// How a part is read: what plays it, what it is in the mix, where it goes and
// how it is played.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { FACTORY_PRESETS } from '../../dsp/factory'
import { STOCK_WASM_DEVICES } from '../../dsp/registry'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { drumNamed, kitDrums, kitsWith } from '../piece/drums'
import { type PiecePart } from '../piece/format'
import { CATEGORY_ROLES, INSTRUMENT_ROLES, roleNamed, ROLES } from '../piece/roles'
import { bankSound, type SoundFinder } from '../piece/sounds'
import { finderOf, recording } from './piece-support'

const TAPE = recording('my tape', { seconds: 1 })

/** The part `name` of a piece that has nothing else of note, and what is said of it. */
async function read(
  part: JsonValue,
  name = 'one',
  more: JsonObject = {},
): Promise<{ part: PiecePart | undefined; parts: readonly PiecePart[]; said: string[] }> {
  const { piece, issues } = await checkPiece(
    {
      ...{ title: 'A test', parts: { [name]: part, ...(more.parts as JsonObject) } },
      spaces: { hall: 'hall-reverb', echo: 'tape-echo' },
      sections: {
        A: {
          ...{ bars: 1, chords: 'C' },
          play: {
            [name]: { follow: 'chords' },
            ...Object.fromEntries(
              Object.entries((more.parts ?? {}) as JsonObject).map(([each, sound]) => [
                each,
                sound === 'drum-kit' ? { steps: { kick: 'x...', snare: 'x...' } } : 'x...',
              ]),
            ),
          },
        },
      },
    },
    { finder: finderOf(TAPE) },
  )
  // That a space is sent nothing is no news of the part.
  const said = issues.filter(({ path }) => path.startsWith(`parts.${name}`)).map(issueLine)
  const parts = piece?.parts ?? []
  return { part: parts.find((each) => each.name === name), parts, said }
}

describe('what a part is in the mix', () => {
  it('is known of every instrument there is, and of every category of the bank', () => {
    const instruments = STOCK_WASM_DEVICES.filter(({ category }) => category === 'instrument')
    expect(instruments.map(({ id }) => id).filter((id) => !INSTRUMENT_ROLES[id])).toEqual([])
    expect(Object.keys(INSTRUMENT_ROLES)).toHaveLength(instruments.length)
    const categories = new Set(FACTORY_PRESETS.map(({ category }) => category))
    expect([...categories].filter((each) => !CATEGORY_ROLES[each])).toEqual([])
  })

  it('is read in the words that are usual for it', () => {
    expect(ROLES.map(roleNamed)).toEqual(ROLES)
    expect(['Melody', 'Hi-Hats', 'Pad 2', 'sub_bass', 'fx', '808'].map(roleNamed)).toEqual([
      'lead',
      'hats',
      'pad',
      'bass',
      'effect',
      'bass',
    ])
    expect(roleNamed('something')).toBeUndefined()
  })

  it('is what it says, or what its name says, or what its sound is', async () => {
    const roleOf = async (part: JsonValue, name?: string) => (await read(part, name)).part?.role
    expect(await roleOf({ sound: 'felt-piano', role: 'bass' }, 'pad')).toBe('bass')
    expect(await roleOf('felt-piano', 'lead')).toBe('lead')
    expect(await roleOf('felt-piano', 'one')).toBe('chords')
  })

  it('is the drums for a kit, though it is called something else', async () => {
    const { parts } = await read('felt-piano', 'one', { parts: { hook: 'drum-kit' } })
    expect(parts.find(({ name }) => name === 'hook')?.role).toBe('drums')
  })

  it('is refused where it is none, with those that are near', async () => {
    const { said } = await read({ sound: 'felt-piano', role: 'leed' })
    expect(said).toEqual([expect.stringMatching(/"leed" is nothing a part can be.*lead/)])
  })
})

describe('what plays a part', () => {
  it('can be a preset by its name alone, also where the part only names a preset', async () => {
    const preset = FACTORY_PRESETS.find(({ category }) => category === 'pad')
    if (!preset) throw new Error('the bank has no pad')
    const plain = await read(preset.name)
    expect(plain.part?.sound.id).toBe(preset.id)
    expect(plain.said).toEqual([])
    const alone = await read({ preset: preset.name })
    expect(alone.part?.sound.id).toBe(preset.id)
    expect(alone.said).toEqual([expect.stringContaining('was read as the sound of the part')])
    const beside = await read({ sound: preset.instrument.deviceId, preset: preset.name })
    expect(beside.part?.sound.id).toBe(preset.id)
    expect(beside.said).toEqual([expect.stringContaining('is in the bank')])
  })

  it('is kept without the preset that it was read from, and a kept one that says it twice is read again', async () => {
    const id = 'warm-chorus-pad'
    const device = 'ladder-pad'
    const preset = 'Warm chorus pad'
    const keptOf = async (pad: JsonObject) => {
      const { piece, document, issues } = await checkPiece({
        ...{ title: 'A test', tempo: 100, parts: { pad } },
        sections: { A: { bars: 1, play: { pad: 'C4:4' } } },
      })
      const kept = (document?.parts as JsonObject).pad
      return { sound: piece?.parts[0].sound.id, kept, said: issues.map(issueLine) }
    }
    const instrument = FACTORY_PRESETS.find((each) => each.id === id)?.instrument.deviceId ?? device
    const ways: readonly JsonObject[] = [{ preset }, { sound: instrument, preset }]
    for (const written of ways) {
      const { sound, kept, said } = await keptOf({ ...written, level: -3 })
      expect([sound, kept, said.length]).toEqual([id, { sound: id, level: -3 }, 1])
      expect(await keptOf(kept as JsonObject)).toEqual({ sound: id, kept, said: [] })
    }
    // Pieces were kept with both.
    const both = { sound: id, preset, level: -3 }
    expect(await keptOf(both)).toEqual({ sound: id, kept: { sound: id, level: -3 }, said: [] })
    // Another preset beside it is none that it has, and stays to be put right.
    const other = { sound: id, preset: 'Lean' }
    expect(await keptOf(other)).toEqual({
      ...{ sound: undefined, kept: other },
      said: ['parts.pad.preset: "Warm chorus pad" is a preset itself, and has no presets'],
    })
  })

  it('can be found with a preset of its instrument, which stands beside it from then on', async () => {
    const felt = bankSound('felt-piano')
    if (!felt) throw new Error('the bank has no such piano')
    const finder: SoundFinder = {
      find: () => Promise.resolve({ sound: felt, preset: 'Close and creaky', said: 'was found' }),
    }
    const found = async (keys: JsonObject) => {
      const { piece, document, issues } = await checkPiece(
        {
          ...{ title: 'A test', tempo: 100 },
          parts: { keys: { sound: 'a small sad piano', ...keys } },
          sections: { A: { bars: 1, play: { keys: 'C4:4' } } },
        },
        { finder },
      )
      const plays = piece?.parts[0].sound.plays
      return {
        instrument: plays?.kind === 'instrument' ? plays.patch.instrument : undefined,
        written: (document?.parts as JsonObject).keys,
        said: issues.map(issueLine),
      }
    }
    expect(await found({})).toEqual({
      instrument: { deviceId: 'felt-piano', preset: 'Close and creaky' },
      written: { sound: 'felt-piano', preset: 'Close and creaky' },
      said: ['parts.keys.sound: was found'],
    })
    // What the document says itself goes before what was found.
    expect((await found({ preset: 'Next room' })).written).toEqual({
      sound: 'felt-piano',
      preset: 'Next room',
    })
  })

  it('is looked for as that of a part, with what its role or its name says it is', async () => {
    const asked: unknown[] = []
    const finder: SoundFinder = {
      find: (text, part) => {
        asked.push([text, part])
        return Promise.resolve({ sound: TAPE })
      },
    }
    const parts = {
      splash: 'a splash',
      pool: { sound: 'a splash', role: 'field' },
      Textures: { sound: 'a splash' },
      keys: { sound: 'a splash', role: 'hats' },
      piano: { sound: 'felt-piano' },
    }
    await checkPiece(
      { title: 'A test', parts, sections: { A: { bars: 1, play: { splash: 'x...' } } } },
      { finder },
    )
    expect(asked).toEqual([
      ['a splash', { role: undefined }],
      ['a splash', { role: 'texture' }],
      ['a splash', { role: 'texture' }],
      ['a splash', { role: 'hats' }],
    ])
  })

  it('has its settings put on it', async () => {
    const { part, said } = await read({ sound: 'organ', params: { tone: 900 } })
    expect(said).toEqual([])
    expect(part?.sound.plays.kind === 'instrument' && part.sound.plays.patch.instrument).toEqual({
      deviceId: 'organ',
      params: { tone: 900 },
    })
  })

  it('has none to set where it is a recording', async () => {
    const { said } = await read({ sound: 'my tape', params: { tone: 900 } })
    expect(said).toEqual([expect.stringContaining('is a recording, and has no params')])
  })

  it('is called what it is where it was made here, and has none to set either', async () => {
    const made = { as: 'sound effect', ofRecordings: false } as const
    const flick = recording('switch-flick', { seconds: 0.3 }, { name: 'Switch flick', made })
    const { issues } = await checkPiece(
      {
        ...{ title: 'A test', tempo: 100, parts: { it: { sound: 'the switch', preset: 'Warm' } } },
        sections: { A: { bars: 1, play: { it: 'C4:4' } } },
      },
      { finder: { find: () => Promise.resolve({ sound: flick }) } },
    )
    expect(issues.map(issueLine)).toEqual([
      'parts.it.preset: "Switch flick" is a sound effect, and has no preset',
    ])
  })

  it('has to be named', async () => {
    const { said } = await read({ level: -3 })
    expect(said).toEqual([expect.stringContaining('names no sound, as in {"sound": "felt-piano"}')])
  })
})

describe('where a part goes', () => {
  const piano = (more: JsonObject): JsonObject => ({ sound: 'felt-piano', ...more })

  it('is told from left to right, also in percent', async () => {
    expect((await read(piano({ pan: -0.3 }))).part?.pan).toBe(-0.3)
    const percent = await read(piano({ pan: -30 }))
    expect(percent.part?.pan).toBe(-0.3)
    expect(percent.said).toEqual([expect.stringContaining('-30 was read as -30 percent')])
  })

  it('is all the way to its side where a little more than that is asked for', async () => {
    for (const [asked, side, percent] of [
      [1.2, 1, 0.012],
      [-1.5, -1, -0.015],
      [2, 1, 0.02],
    ]) {
      const { part, said } = await read(piano({ pan: asked }))
      expect(part?.pan).toBe(side)
      expect(said).toEqual([
        `parts.one.pan: a pan goes from -1 to 1: ${asked} was brought to ${side}, and ${asked} percent is written ${percent}`,
      ])
    }
    expect((await read(piano({ pan: -2.5 }))).part?.pan).toBe(-0.025)
  })

  it('is told of its spaces by their names, by one name or with how much', async () => {
    const sends = async (send: JsonValue) => [...((await read(piano({ send }))).part?.sends ?? [])]
    expect(await sends('hall')).toEqual([['hall', -12]])
    expect(await sends(['hall', 'echo'])).toEqual([
      ['hall', -12],
      ['echo', -12],
    ])
    expect(await sends({ hall: -20 })).toEqual([['hall', -20]])
    const { said } = await read(piano({ send: 'hal' }))
    expect(said).toEqual([expect.stringMatching(/no space "hal".*hall/)])
    expect((await read(piano({ send: ['hall', { echo: -20 }] }))).said).toEqual([
      expect.stringMatching(
        /send\[1\]: is an object, .*\{"hall": -12\} in place of the whole list/,
      ),
    ])
  })

  const duck = async (value: JsonValue) => {
    const more = { parts: { beat: 'drum-kit', tick: 'my tape' } }
    const { part, said } = await read(piano({ duck: value }), 'one', more)
    return part?.duck ?? said
  }

  it('makes room for another part, or for one drum of it', async () => {
    const kick = { by: [{ part: 'beat', note: 60 }], down: 6, back: 0.5 }
    const snare = [{ part: 'beat', note: 62 }]
    expect(await duck('beat')).toEqual(kick)
    expect(await duck('kick')).toEqual(kick)
    expect(await duck('beat.snare')).toEqual({ ...kick, by: snare })
    expect(await duck({ by: 'beat', voice: 'snare', down: -9, back: 1 })).toEqual({
      ...{ by: snare, down: 9, back: 1 },
    })
    expect(await duck('tick')).toEqual({ ...kick, by: [{ part: 'tick', note: undefined }] })
    expect(await duck('one')).toEqual([expect.stringContaining('cannot make room for itself')])
    expect(await duck('beat.gong')).toEqual([expect.stringContaining('no part and no drum')])
    expect(await duck({ down: 3 })).toEqual([expect.stringContaining('says no part')])
  })

  it('is told which drum counts where two are named', async () => {
    const more = { parts: { beat: 'drum-kit' } }
    const both = async (by: string, voice: string) => {
      const { part, said } = await read(piano({ duck: { by, voice } }), 'one', more)
      return [part?.duck?.by, said]
    }
    const kick = [{ part: 'beat', note: 60 }]
    for (const by of ['kick', 'beat.kick']) {
      // A piece that was made with both keeps its sound.
      expect(await both(by, 'snare')).toEqual([
        kick,
        [
          'parts.one.duck.voice: is left out, since "by" is one drum already: "by": "beat.snare" makes room for that one',
        ],
      ])
      expect(await both(by, 'gong')).toEqual([
        kick,
        ['parts.one.duck.voice: is left out, since "by" is one drum already'],
      ])
      expect(await both(by, 'bd')).toEqual([kick, []])
    }
  })

  it('is told of all the kits that have a drum, and of the longest name that a dot ends', async () => {
    const duckOf = async (value: string, ...kits: readonly string[]) => {
      const parts = Object.fromEntries(kits.map((name) => [name, 'drum-kit']))
      const { part, said } = await read(piano({ duck: value }), 'one', { parts })
      return part?.duck?.by ?? said
    }
    expect(await duckOf('kick', 'beat', 'more')).toEqual([
      'parts.one.duck: "kick" is a drum of "beat" and "more": say which, as in "beat.kick"',
    ])
    expect(await duckOf('beat.kick', 'beat', 'more')).toEqual([{ part: 'beat', note: 60 }])
    for (const kits of [
      ['beat', 'beat.low'],
      ['beat.low', 'beat'],
    ]) {
      expect(await duckOf('beat.low.kick', ...kits)).toEqual([{ part: 'beat.low', note: 60 }])
      expect(await duckOf('beat.low tom', ...kits)).toEqual([{ part: 'beat', note: 69 }])
    }
  })

  it('names a group and a space as they are written, with a space at an end', async () => {
    const { issues } = await checkPiece({
      ...{ title: 'A test', tempo: 100, groups: { soft: {} }, spaces: { hall: 'hall-reverb' } },
      parts: { pad: { sound: 'felt-piano', group: 'soft ', send: { 'hall ': -12 } } },
      sections: { A: { bars: 1, play: { pad: 'C4:4' } } },
    })
    expect(issues.map(issueLine)).toEqual([
      'parts.pad.group: there is no group "soft ". Nearest: soft.',
      'parts.pad.send.hall : there is no space "hall ". Nearest: hall.',
    ])
  })

  it('is told which drums of a kit are near to one that it does not have', async () => {
    expect(await duck('beat.snar')).toEqual([
      'parts.one.duck: there is no part and no drum "beat.snar". Nearest: beat.snare.',
    ])
    expect(await duck({ by: 'beat', voice: 'snar' })).toEqual([
      'parts.one.duck.by: there is no part and no drum "snar" in "beat". Nearest: beat.snare.',
    ])
    // The kit alone would mean its kick, which nobody asked for.
    const [line] = (await duck('beat.gong')) as string[]
    expect(line).toMatch(/Nearest: beat\.[a-z ]+, beat\.[a-z ]+, beat\.[a-z ]+\.$/)
  })

  it('makes room for several, and for each of them once', async () => {
    const both = [
      { part: 'tick', note: undefined },
      { part: 'beat', note: 62 },
    ]
    expect(await duck(['tick', 'beat.snare'])).toEqual({ by: both, down: 6, back: 0.5 })
    expect(await duck({ by: ['tick', 'snare'], down: 4, back: 1 })).toEqual({
      ...{ by: both, down: 4, back: 1 },
    })
    const kick = { by: [{ part: 'beat', note: 60 }], down: 6, back: 0.5 }
    expect(await duck(['kick', 'beat', 'beat.kick'])).toEqual(kick)
    expect(await duck({ by: ['beat'], voice: 'kick' })).toEqual(kick)
  })

  it('says which name of several is wrong, and where it stands', async () => {
    expect(await duck(['tick', 'gong', 'one'])).toEqual([
      expect.stringMatching(/^parts\.one\.duck\[1\]: there is no part and no drum "gong"/),
      expect.stringMatching(/^parts\.one\.duck\[2\]: is the part itself/),
    ])
    expect(await duck({ by: ['tick', 3] })).toEqual([
      expect.stringMatching(/^parts\.one\.duck\.by\[1\]: /),
    ])
    expect(await duck({ by: ['tick', 'beat'], voice: 'snare' })).toEqual([
      'parts.one.duck.voice: goes with one part alone: among several a drum is named after its part, as in "beat.snare"',
    ])
    expect(await duck([])).toEqual([expect.stringContaining('says no part')])
    expect(await duck(Array.from({ length: 9 }, () => 'tick'))).toEqual([
      expect.stringContaining('holds 9 parts to make room for, and 8 is the most'),
    ])
  })
})

describe('how a part is played', () => {
  const feel = async (value: JsonObject, more: JsonObject = {}) => {
    const { part, said } = await read({ sound: 'felt-piano', feel: value }, 'one', more)
    return part?.feel ?? said
  }

  it('is a little loose when nothing is said, and else what is said', async () => {
    const usual = { swing: 0.5, grid: 0.5, loose: 0.2, touch: 0.2, shape: 0.5, late: 0, roll: 0 }
    expect(await feel({})).toEqual(usual)
    const said = { swing: 0.6, grid: 0.25, loose: 0, touch: 1, shape: 1, late: -12, roll: 80 }
    expect(await feel(said)).toEqual(said)
  })

  it('comes late by so many milliseconds and takes so many for a chord, and no more', async () => {
    expect(await feel({ late: 90, roll: 900 })).toMatchObject({ late: 60, roll: 400 })
    expect(await feel({ late: -90, roll: -5 })).toMatchObject({ late: -60, roll: 0 })
  })

  it('is told of a number that is past its end, and is refused what is no number', async () => {
    const told = async (value: JsonObject): Promise<string[]> =>
      (await read({ sound: 'felt-piano', feel: value })).said
    expect(await told({ shape: 70 })).toEqual([
      'parts.one.feel.shape: how far its phrases rise and fall, from none to most, goes from 0 to 1: 70 was brought to 1',
    ])
    expect(await told({ late: '20ms' })).toEqual([
      'parts.one.feel.late: is "20ms", where how many milliseconds it sits behind the beat is meant, from -60 to 60',
    ])
  })

  it('swings by the share of a pair, which is also read in percent', async () => {
    expect(await feel({ swing: 60 })).toMatchObject({ swing: 0.6 })
    expect(await feel({ swing: 0.2 })).toEqual([expect.stringContaining('is 0.2, where')])
  })
})

describe('the drums of a kit', () => {
  it('are found by the words there are for them', () => {
    const kit = kitDrums('drum-kit') ?? {}
    const notes = ['kick', 'BD', 'Snare', 'hh', 'Open Hi-Hat', 'oh', 'side-stick', 'tom'].map(
      (word) => drumNamed(word, kit),
    )
    expect(notes).toEqual([60, 60, 62, 65, 67, 67, 64, 69])
    expect(drumNamed('cowbell', kit)).toBeUndefined()
    expect(drumNamed('constructor', kit)).toBeUndefined()
  })

  it('are told of by the kits that have them', () => {
    expect(kitsWith('cowbell')).toEqual(['club-kit'])
    expect(kitsWith('kick')).toEqual(['drum-kit', 'club-kit'])
    expect(kitsWith('gong')).toEqual([])
    expect(kitDrums('felt-piano')).toBeUndefined()
  })
})
