// A group in a row of steps, with how often it is played: written and counted
// as a group of notes is, and heard as the same row with its steps written out.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { issueLine } from '../issues'
import { readRhythm, readSteps } from '../music/steps'
import { type BarShape } from '../music/types'
import { checkPiece } from '../piece/check'

const shape = (bars: number, pickup = 0): BarShape => ({ beatsPerBar: 4, bars, pickup })
const read = (kick: string, bars = 1, pickup = 0) => readSteps({ kick }, shape(bars, pickup))
const said = (kick: string, bars = 1): string[] =>
  read(kick, bars).issues.map(({ kind, message, bar }) =>
    [kind, ...(bar === undefined ? [] : [`bar ${bar}`]), message].join(' '),
  )

describe('a group of steps', () => {
  it.each([
    ['(x...)*4', 'x... x... x... x...', 1],
    ['(x..x)*2 (X.o.)*2', 'x..x x..x X.o. X.o.', 1],
    ['((x.)*2 x...)*2', 'x.x. x... x.x. x...', 1],
    ['(x...) x... (x.x.)*2', 'x... x... x.x. x.x.', 1],
    ['x... (x...) * 3', 'x... x... x... x...', 1],
    ['(x...)*4 | (x.x.)*4', 'x... x... x... x... | x.x. x.x. x.x. x.x.', 2],
  ])('%s is %s', (grouped, plain, bars) => {
    expect(read(grouped, bars)).toEqual(read(plain, bars))
    expect(read(grouped, bars).issues).toEqual([])
  })

  it('has a bar line between one time and the next where whole bars come again', () => {
    const two = '(x.)*8 | (x...)*4'
    const plain = 'x.x.x.x.x.x.x.x. | x...x...x...x...'
    for (const [grouped, written, bars] of [
      [`(${two})*2`, `${plain} | ${plain}`, 4],
      [`(${two} |)*2`, `${plain} | ${plain}`, 4],
      [`(| ${two} |)*2 | (x.x.)*4`, `${plain} | ${plain} | x.x.x.x.x.x.x.x.`, 5],
      [`(${two} |)*2 (${two})*1`, `${plain} | ${plain} | ${plain}`, 6],
      // An empty bar is a rest, and stays one.
      [
        '((x...)*4 | | (x...)*4)*2',
        Array(2).fill('x...x...x...x... | | x...x...x...x...').join(' | '),
        6,
      ],
      // This one begins in the middle of a bar, and so does each time of it.
      [
        'x... (x... x... x... | x...)*2 x... x... x...',
        'x...x...x...x... | x...x...x...x... | x...x...x...x...',
        3,
      ],
    ] as const) {
      expect(read(grouped, bars), grouped).toEqual(read(written, bars))
      expect(read(grouped, bars).issues, grouped).toEqual([])
    }
    const early = '..x. | (x...)*4'
    expect(readSteps({ kick: early }, shape(1, 1))).toEqual(
      readSteps({ kick: '..x. | x...x...x...x...' }, shape(1, 1)),
    )
  })

  it('is told of as its steps are: how many there are, and the digits among them', () => {
    expect(said('(x...)*3')).toEqual(said('x...x...x...'))
    expect(said('(x...)*5')).toEqual(said('x...x...x...x...x...'))
    expect(said('(1000)*4')).toEqual(['mended 1 was read as x and 0 as a rest in kick'])
    expect(said('(x)*10 ......')).toEqual([])
    expect(said('(x.q.)*4')).toEqual(said('x.q.x.q.x.q.x.q.'))
    expect(said('()*4')).toEqual(['mended kick has no steps, so it is silent'])
  })

  it('stands in a rhythm as well', () => {
    expect(readRhythm('(x..x)*2 (x.x.)*2', shape(1))).toEqual(
      readRhythm('x..xx..xx.x.x.x.', shape(1)),
    )
  })

  it('is refused where nobody can tell how it was meant, with how it is written', () => {
    const TIMES = 'after it stands * and how often it is played, 1 to 64, as in (x...)*4'
    for (const [row, message] of [
      ['(x...', 'kick has a ( that is not closed with a ), as in (x...)*4'],
      ['x...)*4', 'kick has a ) that closes no (, and a group is written as in (x...)*4'],
      ['(x...)*', `kick has ")*" at the end of a group: ${TIMES}`],
      ['(x...)*0', `kick has ")*0" at the end of a group: ${TIMES}`],
      ['(x...)*65', `kick has ")*65" at the end of a group: ${TIMES}`],
      ['(x...)x4', `kick has ")x4" at the end of a group: ${TIMES}`],
    ]) {
      expect(said(row), row).toEqual([`wrong bar 1 ${message}`])
    }
    expect(said('(x...)*4 | (x...', 2)[0]).toContain('wrong bar 2 kick has a ( that is not')
  })

  it('is shown where a row says in other signs that its steps come again', () => {
    const HOW = 'a rest. Steps that come again are a group, as in (x...)*4'
    for (const row of [
      ...['[x...]*4', '{x...}*4', '4*(x...)', '4(x...)', '(x...)4', '(x...)^4', 'x...*4'],
      ...['(x...),4', '(x...)*4.5', '(x...)*4*2', 'x... x3'],
    ]) {
      const [first] = said(row)
      expect(first, row).toContain(HOW)
    }
    // A sign that is none of a row says nothing of steps that come again.
    expect(said('x.q.x...x...x...')[0]).toMatch(/and \. or - for a rest$/)
  })

  it('goes no deeper than one of notes, and to no more than there can be', () => {
    const deep = (levels: number, times: number): string =>
      `${'('.repeat(levels)}x${`)*${times}`.repeat(levels)}`
    expect(said(deep(8, 1))).toEqual([])
    expect(said(deep(9, 1))).toEqual([
      'wrong bar 1 kick has groups that stand more than 8 deep in each other, which is the most there can be',
    ])
    expect(said(deep(8, 64))).toEqual([
      'wrong bar 1 kick comes to more than 20,000 steps, which is the most there can be',
    ])
    expect(said(`${'('.repeat(8)} | ${')*64'.repeat(8)}`)).toHaveLength(1)
  })
})

describe('a group of steps in a piece', () => {
  const told = async (play: JsonObject | string): Promise<string[]> => {
    const parts = { bells: { sound: 'tine-piano' } }
    const sections = { A: { bars: 1, play: { bells: play } } }
    const { issues } = await checkPiece({ title: 'A test', tempo: 84, parts, sections })
    return issues.filter(({ usual }) => !usual).map(issueLine)
  }

  it('is taken for each row, also where nothing says that they are steps', async () => {
    expect(await told({ steps: { C4: '(x...)*4', G4: '(..x.)*4' } })).toEqual([])
    expect(await told({ C4: '(x...)*4' })).toEqual([
      'sections.A.play.bells: rows of steps with nothing around them were read as "steps"',
    ])
  })

  it('is known for steps where it stands alone, and not for notes', async () => {
    for (const [text, play] of [
      ['(x...)*4', '(x...)*4'],
      ['(x...)*4', { steps: '(x...)*4' }],
      ['(x...)x4', '(x...)x4'],
      ['(x...) × 4', '(x...) × 4'],
    ] as const) {
      const [only, ...more] = await told(play)
      expect(only).toContain(
        `"${text}" says when and not what: name the note, as in {"steps": {"C3": "x..x"}}`,
      )
      expect(more).toEqual([])
    }
    // Notes in a group stay notes.
    expect(await told('(C4:1)*4')).toEqual([])
    expect(await told('(60)*4')).toEqual([])
  })
})
