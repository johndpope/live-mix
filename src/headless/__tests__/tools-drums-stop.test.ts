// Drums that stop early in a piece and never come back. A part plays only in the sections that
// have it, which is easily missed where a beat is let run in the first of them.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { changePiece, checkPiece } from '../piece'
import { type ToMend } from '../report/game'
import { drumsThatStop } from '../tools/drums-stop'
import { makeMusic } from '../tools/make-music'
import { callTool } from '../tools/tool'
import { finderOf, recording } from './piece-support'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

vi.setConfig({ testTimeout: 30_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const LOOP = { beats: 8, seconds: 4, tempo: 120, hits: true }
const finder = finderOf(
  recording('old break', { seconds: 4, loop: LOOP }, { role: 'drums' }),
  recording('far thunder', { seconds: 4 }, { role: 'percussion' }),
)
const KEYS = 'A3:4'
const BEAT = { hold: true }
const FOUR = { steps: { kick: 'x...x...x...x...', hat: '..x...x...x...x.' } }

/** A piece of three sections of four bars. What each plays beside the keys is given for each. */
const pieceOf = (plays: Record<string, JsonObject>, more: JsonObject = {}): JsonObject => ({
  ...{ title: 'Low shed', tempo: 120 },
  parts: {
    keys: { sound: 'felt-piano' },
    beat: { sound: 'old break' },
    kit: { sound: 'club-kit' },
    boom: { sound: 'far thunder' },
  },
  sections: Object.fromEntries(
    Object.entries(plays).map(([name, play]) => [name, { bars: 4, play: { keys: KEYS, ...play } }]),
  ),
  ...more,
})

const read = async (written: JsonObject) => {
  const { piece, document, issues } = await checkPiece(written, { finder })
  if (!piece || !document) throw new Error(issues.map(({ message }) => message).join('; '))
  return { piece, document }
}
const toldOf = async (written: JsonObject): Promise<ToMend[]> => {
  const { piece, document } = await read(written)
  return drumsThatStop(piece, document, finder)
}
/** Which of the sections of the form have one of these parts. */
const heardIn = async (written: JsonObject, ...parts: string[]): Promise<string> => {
  const { piece } = await read(written)
  return piece.form.map(({ lines }) => (parts.some((part) => lines.has(part)) ? 'x' : '.')).join('')
}

describe('drums that stop before the half of a piece', () => {
  it('are told with the change that lets them play on, which goes through as it stands', async () => {
    const written = pieceOf({ A: { beat: BEAT }, B: {}, C: {} })
    const [its, ...others] = await toldOf(written)
    expect(others).toEqual([])
    expect(its).toEqual({
      said: '"beat" stops after bar 4 of 12 and does not come back: a part plays only in the sections whose "play" has it.',
      change: { sections: { B: { play: { beat: BEAT } }, C: { play: { beat: BEAT } } } },
      how: 'Where the piece is meant to go on without it, send {"sections":{"B":{"play":{"beat":"off"}}}} instead, and tell the person.',
    })
    const { document } = changePiece(written, its.change ?? {})
    expect(await heardIn(document, 'beat')).toBe('xxx')
    expect(await toldOf(document)).toEqual([])
  })

  it('are told no more once the piece says that they rest', async () => {
    const written = pieceOf({ A: { beat: BEAT }, B: {}, C: {} })
    const [{ how = '' }] = await toldOf(written)
    const [, off = ''] = /send (\{.*\}) instead, and tell/.exec(how) ?? []
    const { document } = changePiece(written, JSON.parse(off) as JsonObject)
    expect(await heardIn(document, 'beat')).toBe('x..')
    expect(await toldOf(document)).toEqual([])
  })

  it('are told together, by what of them plays last, with what they play there', async () => {
    const quiet = { kit: FOUR }
    const both = { beat: BEAT, kit: FOUR }
    const written = pieceOf({ A: { beat: BEAT }, B: both, C: {}, D: {} }, { form: 'A B C D D' })
    const [its] = await toldOf(written)
    expect(its.said).toMatch(/^"beat" and "kit" stop after bar 8 of 20 and do not come back: /)
    expect(its.change).toEqual({ sections: { C: { play: both }, D: { play: both } } })
    expect(its.how).toMatch(/^Where the piece is meant to go on without them, send /)
    const alone = pieceOf({ A: { beat: BEAT }, B: quiet, C: {}, D: {} }, { form: 'A B C D D' })
    expect((await toldOf(alone))[0].change).toEqual({
      sections: { C: { play: quiet }, D: { play: quiet } },
    })
  })

  it('are told with what a section has them play that is like another', async () => {
    const written = pieceOf({ A: { kit: FOUR }, C: {}, D: {} }, { form: 'A B C D D' })
    const sections = { ...(written.sections as JsonObject), B: { like: 'A' } }
    const [its] = await toldOf({ ...written, sections })
    expect(its.said).toContain('"kit" stops after bar 8 of 20')
    expect(its.change).toEqual({
      sections: { C: { play: { kit: FOUR } }, D: { play: { kit: FOUR } } },
    })
  })

  it('are a beat from two strokes a bar on', async () => {
    const [its] = await toldOf(
      pieceOf({ A: { kit: { steps: { kick: 'x.......x.......' } } }, B: {}, C: {} }),
    )
    expect(its.said).toContain('"kit" stops after bar 4 of 12')
  })

  it('come into no section that stood without them before', async () => {
    const written = pieceOf({ A: {}, B: { beat: BEAT }, C: {} }, { form: 'A B A C C' })
    const [{ change = {} }] = await toldOf(written)
    expect(change).toEqual({ sections: { C: { play: { beat: BEAT } } } })
    expect(await heardIn(changePiece(written, change).document, 'beat')).toBe('.x.xx')
  })

  it('come back where a piece goes round, and only then', async () => {
    const [its] = await toldOf(pieceOf({ A: { beat: BEAT }, B: {}, C: {} }, { loop: true }))
    expect(its.said).toContain(
      '"beat" stops after bar 4 of 12 and comes back only when the piece goes round: ',
    )
  })

  it.each<[string, Record<string, JsonObject>, JsonObject?]>([
    ['they play for more than a half of it', { A: { beat: BEAT }, B: { kit: FOUR }, C: {} }],
    ['they come back', { A: { beat: BEAT }, B: {}, C: { beat: BEAT } }],
    ['another of them comes in later', { A: { beat: BEAT }, B: {}, C: { kit: FOUR } }],
    ['there are none', { A: {}, B: {}, C: {} }],
    ['they stop at the half of it and not before', { A: { beat: BEAT }, B: {} }],
    [
      'what ends is one stroke',
      { A: { kit: { steps: { kick: 'x...............' } } }, B: {}, C: {} },
    ],
    ['what ends is a recording with no beat', { A: { boom: BEAT }, B: {}, C: {} }],
    ['what ends is cut out of one', { A: { boom: { cut: '0s-3s' } }, B: {}, C: {} }],
    ['a rest is written for them', { A: { beat: BEAT }, B: { beat: 'r:4' }, C: {} }],
    [
      'the steps of a rest are written for them',
      { A: { kit: FOUR }, B: {}, C: { kit: { steps: { kick: '................' } } } },
    ],
    [
      'all that follows was there before they came',
      { A: {}, B: { beat: BEAT } },
      { form: 'A B A A' },
    ],
    ['the piece is one section', { A: { beat: BEAT } }],
  ])('are not told where %s', async (_, plays, more) => {
    expect(await toldOf(pieceOf(plays, more))).toEqual([])
  })

  it('are told in words where the change would bring them in earlier, or be too long', async () => {
    // The first section is like the last, which is to get the beat.
    const written = pieceOf({ B: { beat: BEAT }, C: {}, D: {} }, { form: 'A B C D D' })
    const sections = { ...(written.sections as JsonObject), A: { like: 'D' } }
    const [early] = await toldOf({ ...written, sections })
    expect(early.said).toContain('stops after bar 8 of 20')
    expect(early).not.toHaveProperty('change')
    expect(early.how).toContain('{"sections":{"C":{"play":{"beat":"off"}}}}')

    const names = 'BCDEFGHIJKLMNOPQRSTUV'.split('')
    const bars = Array.from({ length: 4 }, () => 'x...x...x...x...').join(' | ')
    const full = { steps: { kick: bars, snare: bars, hat: bars } }
    const all = { A: { kit: full }, ...Object.fromEntries(names.map((name) => [name, {}])) }
    const [long] = await toldOf(pieceOf(all))
    expect(long.said).toContain('stops after bar 4 of 88')
    expect(long).not.toHaveProperty('change')
  })
})

describe('make_music', () => {
  const written = {
    ...{ title: 'Low shed', tempo: 160 },
    parts: { keys: { sound: 'felt-piano' }, kit: { sound: 'club-kit' } },
    sections: {
      A: { bars: 1, play: { keys: 'D3:2 A3:2', kit: FOUR } },
      B: { bars: 1, play: { keys: 'F3:2 C4:2' } },
      C: { bars: 1, play: { keys: 'G3:2 D4:2' } },
    },
  }
  const LINE =
    /\n1\. "kit" stops after bar 1 of 3 and does not come back: [^\n]+\n {3}change: (\{.+\})\n {3}Where the piece is meant to go on without it, send /

  it('numbers it before a piece is made and after, for as long as it is so', async () => {
    const host = hostOf()
    const checked = await callTool(makeMusic, { piece: written, check: true }, host)
    expect(checked.text).toMatch(LINE)
    expect(checked.text).toContain('its drums stop before the half of it')
    const made = await callTool(makeMusic, { piece: written }, host)
    expect(made.text).toMatch(LINE)
    const [, change = ''] = LINE.exec(made.text) ?? []
    const next = { from: 'low-shed@1', change: JSON.parse(change) as JsonObject }
    const mended = await callTool(makeMusic, next, host)
    expect(mended.text).toMatch(/^low-shed@2 is made\./)
    expect(mended.text).not.toContain('stops after bar')
  })
})
