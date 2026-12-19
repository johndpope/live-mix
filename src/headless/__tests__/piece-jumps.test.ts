// What is told of a level that a section moves and the next one says nothing
// of: it is back where it stood at the bar line, and a part that plays on
// there jumps. Nothing of it is told where nobody would hear a jump, or where
// it is written.

import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'

/** A pad that sinks in A and plays on in B: two bars each. */
const PIECE: JsonObject = {
  title: 'Sinking',
  tempo: 120,
  parts: { pad: { sound: 'dusk', role: 'pad' } },
  sections: {
    A: { bars: 2, play: { pad: 'D4:8' }, moves: { 'pad.level': [0, -35] } },
    B: { bars: 2, play: { pad: 'F4:8' } },
  },
  form: 'A B',
}

const told = async (...changes: readonly JsonObject[]): Promise<string[]> => {
  const document = changes.reduce<JsonValue>((all, each) => applyChange(all, each), PIECE)
  const { piece, issues } = await checkPiece(document)
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  return issues.filter(({ usual }) => !usual).map(issueLine)
}
const inA = (level: JsonValue): JsonObject => ({
  sections: { A: { moves: { 'pad.level': level } } },
})
const plays = (section: string, notes: JsonValue): JsonObject => ({
  sections: { [section]: { play: { pad: notes } } },
})

describe('a level that is back at the next bar line', () => {
  it('is told where the part plays on, with where it was and what carries it over', async () => {
    expect(await told()).toEqual([
      'sections.A.moves.pad.level: ends at -35 dB and is back at 0 dB at once at bar 3, where "pad" plays on in B. ' +
        'In the moves of B write "pad.level": [-35, 0] to come back slowly, or -35 to stay there, ' +
        'or move it over the whole piece, with "moves" on "pad" itself',
    ])
  })

  it('is told of a swell as well, which falls back', async () => {
    const [line, ...more] = await told(inA([-3, 9]))
    expect(line).toMatch(
      /ends at 9 dB and is back at 0 dB at once at bar 3, .* write .*\[9, 0\] .* or 9 to/,
    )
    expect(more).toEqual([])
  })

  it('is silent where it is no more than 6 dB', async () => {
    expect(await told(inA([0, -6]))).toEqual([])
    expect(await told(inA([-20, -6]))).toEqual([])
    expect(await told(inA([0, -35, 0]))).toEqual([])
    expect(await told(inA([0, -6.5]))).toHaveLength(1)
  })

  it('is silent where the next section says where it is', async () => {
    const inB = (level: JsonValue): JsonObject => ({
      sections: { B: { moves: { 'pad.level': level } } },
    })
    for (const level of [0, [0, -3], [-35, 0]]) expect(await told(inB(level))).toEqual([])
  })

  it('is silent where it stays about where it is: that was asked for in this section', async () => {
    expect(await told(inA(-20))).toEqual([])
    expect(await told(inA([-20, -17, -19]))).toEqual([])
    expect(
      await told(
        inA([
          [0, -20],
          [7, -20],
        ]),
      ),
    ).toEqual([])
    expect(await told(inA({ lfo: 'sine', every: 4, from: -20, to: 0 }))).toEqual([])
  })

  it('is silent where the part rests at the bar line for longer than a beat', async () => {
    expect(await told(plays('A', 'D4:6 r:2'))).toEqual([])
    expect(await told(plays('B', 'r:2 F4:6'))).toEqual([])
    expect(await told(plays('A', 'D4:7 r:1'))).toHaveLength(1)
    expect(await told(plays('B', 'r:1 F4:7'))).toHaveLength(1)
  })

  it('is silent where it went out and comes in anew, and told where one note goes through both', async () => {
    const out = inA([0, -60])
    expect(await told(out)).toEqual([])
    const held = [plays('A', { hold: 'D4' }), plays('B', { hold: 'D4' })]
    expect(await told(out, ...held)).toEqual([
      expect.stringMatching(/ends at -60 dB and is back at 0 dB .* where "pad" plays on in B/),
    ])
  })

  it('is silent where it leaves its place in the last two beats, to make room for what comes', async () => {
    const leaving = (beat: number, to: number): JsonObject =>
      inA([
        [beat, 0],
        [beat + 0.5, to],
      ])
    expect(await told(leaving(6, -30))).toEqual([])
    expect(await told(leaving(6, 9))).toEqual([])
    expect(await told(leaving(5, -30))).toHaveLength(1)
  })

  it('is told of drums by their strokes, however long they ring', async () => {
    const drums = (steps: string): JsonObject => ({
      parts: { kit: { sound: 'drum-kit' } },
      sections: {
        A: {
          moves: { 'pad.level': null, 'kit.level': [0, -20] },
          play: { kit: { steps: { kick: steps } } },
        },
        B: { play: { kit: { steps: { kick: 'x...x...x...x...' } } } },
      },
    })
    expect(await told(drums('x...x...x...x... x...x...x...x...'))).toHaveLength(1)
    expect(await told(drums('x...x...x...x... x...............'))).toEqual([])
  })

  it('goes back to where a move over the whole piece has it by then', async () => {
    const long = (level: JsonValue): JsonObject => ({ parts: { pad: { moves: { level } } } })
    // Halfway through the piece it would have come to -10.
    expect(await told(long([0, -20]))).toEqual([
      expect.stringMatching(/ends at -35 dB and is back at -10 dB at once .* \[-35, -10\]/),
    ])
    expect(await told(long(-30))).toEqual([])
  })

  it('is told of a group, a space and the whole, where any of their parts plays on', async () => {
    const more: JsonObject = {
      parts: { pad: { group: 'band', send: { hall: -12 } } },
      groups: { band: {} },
      spaces: { hall: 'hall-reverb' },
    }
    const moving = (name: string): JsonObject => ({
      sections: { A: { moves: { 'pad.level': null, [name]: [0, -30] } } },
    })
    for (const [name, where] of [
      ['band', '"moves" on "band" itself'],
      ['hall', '"moves" on "hall" itself'],
      ['mix', '"moves" on the mix'],
    ]) {
      const lines = await told(more, moving(`${name}.level`))
      expect(lines).toEqual([
        expect.stringContaining(`sections.A.moves.${name}.level: ends at -30`),
      ])
      expect(lines[0]).toContain('"pad" plays on in B')
      expect(lines[0]).toContain(where)
    }
  })

  it('is one line for a section, with each bar where it comes back', async () => {
    const C = { bars: 1, play: { pad: 'A4:4' } }
    const [line, ...more] = await told({ sections: { C }, form: 'A B A C A' })
    expect(more).toEqual([])
    expect(line).toContain(
      'at once at bar 3 and at bar 7, where "pad" plays on in B and C. In the moves of B and C write',
    )
  })

  it('is one line for a move that a section takes over from another, where it is written', async () => {
    const C = { bars: 1, play: { pad: 'A4:4' } }
    const over = { sections: { C, D: { like: 'A' } } }
    const [line, ...more] = await told(over, { form: 'A B D C' })
    expect(more).toEqual([])
    expect(line).toMatch(
      /^sections\.A\.moves\.pad\.level: .* at bar 3 and at bar 7, where "pad" plays on in B and C\. /,
    )
    // From A to D the pad sinks anew, which D says as A does.
    expect(await told(over, { sections: { B: null }, form: 'A D C' })).toEqual([
      expect.stringMatching(/^sections\.A\.moves\.pad\.level: .* at once at bar 5, where "pad" /),
    ])
  })

  it('counts the end of a piece that goes round, which is before its first bar', async () => {
    expect(await told({ form: 'B A' })).toEqual([])
    expect(await told({ form: 'B A', loop: true })).toEqual([
      expect.stringContaining('at once at bar 1, where "pad" plays on in B'),
    ])
  })
})
