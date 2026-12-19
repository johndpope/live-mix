// A name that a control of a part and a space share. A part has two things of
// that name then: its own control, and what it sends to the space. Only the
// first can move, so it is the one that is taken, and whoever meant the other
// is told so and shown what moves in its place.

import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { type Move } from '../piece/format'

/** A piano that has a control called Room and sends to a space of that name. */
const PIECE: JsonObject = {
  title: 'Named twice',
  tempo: 120,
  parts: { keys: { sound: 'felt-piano', send: { room: -12 } } },
  spaces: { room: { device: 'hall-reverb' } },
  sections: { A: { bars: 2, play: { keys: 'C4:8' } } },
}

const inA = (name: string, value: JsonValue): JsonObject => ({
  sections: { A: { moves: { [name]: value } } },
})
const overAll = (name: string, value: JsonValue): JsonObject => ({
  parts: { keys: { moves: { [name]: value } } },
})

const checked = (...changes: readonly JsonObject[]): ReturnType<typeof checkPiece> =>
  checkPiece(changes.reduce<JsonValue>((all, each) => applyChange(all, each), PIECE))
const told = async (...changes: readonly JsonObject[]): Promise<string[]> =>
  (await checked(...changes)).issues.map((issue) => `${issue.kind}: ${issueLine(issue)}`)

/** What the one move of the piece moves, and through which values. */
async function moved(...changes: readonly JsonObject[]): Promise<Partial<Move>> {
  const { piece, issues } = await checked(...changes)
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  const [{ target, values }] = [...piece.moves, ...piece.form[0].moves]
  return { target, values }
}

/** The Room of the piano, by its key. */
const ROOM = { kind: 'control', of: 'keys', device: 0, control: 'reverbSize' }
const IN_A = 'sections.A.moves.keys.room'
const OVER_ALL = 'parts.keys.moves.room'
const INSTEAD =
  'A send does not move. The level of its space does, as "room.level" in a section or as "level" in the moves of room'

describe('a move of a name that a control and a space share', () => {
  it('is of the control, and says what moves for the send', async () => {
    expect(await moved(inA('keys.room', 0.4))).toEqual({ target: ROOM, values: [0.4] })
    expect(await told(inA('keys.room', 0.4))).toEqual([
      `mended: ${IN_A}: was read as "keys.felt-piano.reverbSize", which is the control Room, and not as what "keys" sends to the space "room". ${INSTEAD}`,
    ])
    expect(await moved(overAll('room', [0, 1]))).toEqual({ target: ROOM, values: [0, 1] })
    expect(await told(overAll('room', [0, 1]))).toEqual([
      `mended: ${OVER_ALL}: was read as "felt-piano.reverbSize", which is the control Room, and not as what "keys" sends to the space "room". ${INSTEAD}`,
    ])
  })

  it('has nothing to be told of where it is written as it was read, or as what moves for the send', async () => {
    for (const name of ['keys.felt-piano.reverbSize', 'keys.reverbSize', 'keys.felt-piano.room']) {
      expect(await told(inA(name, 0.4))).toEqual([])
      expect(await moved(inA(name, 0.4))).toEqual({ target: ROOM, values: [0.4] })
    }
    expect(await told(overAll('felt-piano.reverbSize', 0.4))).toEqual([])
    expect(await told(inA('room.level', -6))).toEqual([])
    expect(await told({ spaces: { room: { moves: { level: -6 } } } })).toEqual([])
  })
})

describe('a level under 0 where such a control begins at 0', () => {
  const refused = (first: number): string =>
    `is the control Room of felt-piano, which goes from 0 to 1, and ${first} is meant for what "keys" sends to the space "room". ${INSTEAD}`

  it('can only be meant for the send, however it is written, and is refused', async () => {
    const values: [JsonValue, first: number][] = [
      [-6, -6],
      [[0, -20, -6], -20],
      [
        [
          [0, 0],
          [4, -6],
        ],
        -6,
      ],
      [{ values: [-30, 0], curve: 'ease' }, -30],
      [{ lfo: 'sine', every: 4, from: -12, to: -3 }, -12],
    ]
    for (const [value, first] of values) {
      expect(await told(inA('keys.room', value))).toEqual([`wrong: ${IN_A}: ${refused(first)}`])
      expect(await told(overAll('room', value))).toEqual([`wrong: ${OVER_ALL}: ${refused(first)}`])
    }
  })

  it('is brought to 0 as ever where no space has the name, or the device is named', async () => {
    const space = { spaces: { room: null, hall: { device: 'hall-reverb' } } }
    const elsewhere = [space, { parts: { keys: { send: { room: null, hall: -12 } } } }]
    const brought = 'Room goes from 0 to 1: -6 was brought to 0'
    expect(await told(...elsewhere, inA('keys.room', -6))).toEqual([`mended: ${IN_A}: ${brought}`])
    expect(await told(...elsewhere, inA('keys.room', 0.4))).toEqual([])
    expect(await told(inA('keys.felt-piano.room', -6))).toEqual([
      `mended: sections.A.moves.keys.felt-piano.room: ${brought}`,
    ])
  })

  it('is no level where it is the place in a round, which is told as what it is', async () => {
    const round = { lfo: 'sine', every: 4, from: 0.2, to: 0.6, phase: -90 }
    expect(await told(inA('keys.room', round))).toContain(
      `wrong: ${IN_A}.phase: is -90, and the place in a round where it begins goes from 0 to 1`,
    )
  })
})

describe('a control that goes under 0 itself', () => {
  it('is moved there, and told', async () => {
    const air = {
      parts: { keys: { send: { air: -12 }, effects: ['filter', 'ambient-eq'] } },
      spaces: { air: { device: 'hall-reverb' } },
    }
    expect(await moved(air, inA('keys.air', -6))).toEqual({
      target: { kind: 'control', of: 'keys', device: 2, control: 'air' },
      values: [-6],
    })
    expect(await told(air, inA('keys.air', -6))).toEqual([
      'mended: sections.A.moves.keys.air: was read as "keys.ambient-eq.air", which is the control Air, and not as what "keys" sends to the space "air". A send does not move. The level of its space does, as "air.level" in a section or as "level" in the moves of air',
    ])
  })
})

describe('what sends nothing anywhere', () => {
  it('has one thing of that name, and nothing is said', async () => {
    const effects = [{ device: 'distance' }]
    const group = { parts: { keys: { group: 'band' } }, groups: { band: { effects } } }
    expect(await told(group, inA('band.room', 0.4))).toEqual([])
    expect(await told({ mix: { effects } }, inA('mix.room', 0.4))).toEqual([])
  })
})
