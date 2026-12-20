// What a change sets and a move over the whole piece holds. Nobody hears the
// setting then, and whoever sent it is told so.

import { describe, expect, it } from 'vitest'
import { type JsonObject } from '../../core/json'
import { issueLine } from '../issues'
import { changePiece } from '../piece/change'
import { type Course, coursesOf } from '../piece/lanes'
import { STOCK_DEVICES } from '../piece/sounds'
import { Timeline } from '../piece/timeline'
import { mendedLines } from '../tools/issue-lines'
import { pieceOf } from './piece-support'

const BASE: JsonObject = {
  parts: {
    keys: {
      sound: 'felt-piano',
      group: 'all',
      ...{ level: -3, pan: -0.25, params: { felt: 0.4, width: 0.5 }, send: 'hall' },
      effects: [{ device: 'auto-filter', params: { cutoffHz: 900 } }],
      moves: {
        ...{ level: -6, dynamics: 'mf', felt: 0.8 },
        pan: { lfo: 'sine', every: 8, from: -0.4, to: 0.4 },
        'auto-filter.cutoffHz': [400, 4000],
      },
    },
    bass: { sound: 'string-bass', pan: 0.1 },
    tine: { sound: 'Ember tine keys', params: { cutoff: 700 }, moves: { 'tine.cutoff': 1200 } },
  },
  groups: { all: { effects: ['tape', { device: 'tape' }], moves: { 'tape 2.drive': 0.6 } } },
  spaces: {
    hall: {
      device: 'hall-reverb',
      effects: [{ device: 'auto-filter', params: { cutoffHz: 3000 } }],
      moves: { midDecay: [2, 6], 'auto-filter.cutoffHz': 5000 },
    },
  },
  sections: { A: { bars: 2, play: { keys: 'D4:8', bass: 'D2:8', tine: 'A4:8' } } },
  mix: {
    effects: [
      { device: 'ambient-eq', params: { low: 7, presence: -8, air: 12 } },
      { device: 'stereo-widener', params: { width: 0.38 } },
    ],
    moves: { 'ambient-eq.presence': -12, 'ambient-eq.air': [9], width: 0.38, level: -1 },
  },
}

const changed = (change: JsonObject, base = BASE): { document: JsonObject; said: string[] } => {
  const { document, issues } = changePiece(base, change)
  return { document, said: issues.map((issue) => `${issue.kind}: ${issueLine(issue)}`) }
}
const effects = (low: number, presence: number, air: number, width: number): JsonObject => ({
  mix: {
    effects: [
      { device: 'ambient-eq', params: { low, presence, air } },
      { device: 'stereo-widener', params: { width } },
    ],
  },
})

/** Where each thing that moves goes over a piece, by what it is. */
async function coursesIn(document: JsonObject): Promise<Course[]> {
  const piece = await pieceOf(document)
  return coursesOf(piece, new Timeline(piece.form, piece.loop), STOCK_DEVICES).map((course) => ({
    ...course,
    // What it would be with no move is what a change sets.
    base: course.target.kind === 'level' ? course.base : 0,
  }))
}

describe('a setting in a change that a move over the whole piece holds', () => {
  it('is told not to be heard, with what holds it and how that is taken away', () => {
    const change = effects(3, 0, 12, 0.38)
    const { document, said } = changed(change)
    // The low is held by nothing, and the other two are what they were.
    expect(said).toEqual([
      'mended: mix.effects: ambient-eq.presence is 0 here and is not heard, since "moves" holds it at -12 over the whole piece. null there takes the move away, as in {"mix":{"moves":{"ambient-eq.presence":null}}}',
    ])
    // It is only said: all of it is kept as it was sent.
    const { effects: sent } = change.mix as JsonObject
    expect(document).toEqual({ ...BASE, mix: { ...(BASE.mix as JsonObject), effects: sent } })
  })

  it('is told of whatever has moves, at its place, and is heard once the move is gone', async () => {
    const keys = (more: JsonObject): JsonObject => ({ parts: { keys: more } })
    const cases: [change: JsonObject, said: string][] = [
      [
        keys({ params: { felt: 0.1 } }),
        'parts.keys.params: felt is 0.1 here and is not heard, since "moves" holds it at 0.8 over the whole piece.',
      ],
      [
        keys({ pan: 0.5 }),
        'parts.keys: pan is 0.5 here and is not heard, since "moves" moves it over the whole piece.',
      ],
      [
        keys({ effects: [{ device: 'Auto Filter', params: { cutoffHz: 2000 } }] }),
        'parts.keys.effects: auto-filter.cutoffHz is 2000 here and is not heard, since "moves" moves it over the whole piece.',
      ],
      // The one effect there is, whose name the change leaves out.
      [
        keys({ effects: { params: { cutoffHz: 2000 } } }),
        'parts.keys.effects: auto-filter.cutoffHz is 2000 here and is not heard, since "moves" moves it over the whole piece.',
      ],
      [
        { parts: { tine: { params: { cutoff: 900 } } } },
        'parts.tine.params: tine.cutoff is 900 here and is not heard, since "moves" holds it at 1200 over the whole piece.',
      ],
      [
        { groups: { all: { effects: ['tape', { device: 'tape', params: { drive: 0.1 } }] } } },
        'groups.all.effects: tape 2.drive is 0.1 here and is not heard, since "moves" holds it at 0.6 over the whole piece.',
      ],
      [
        { spaces: { hall: { params: { midDecay: 4 } } } },
        'spaces.hall.params: midDecay is 4 here and is not heard, since "moves" moves it over the whole piece.',
      ],
      [
        { spaces: { hall: { effects: [{ device: 'auto-filter', params: { cutoffHz: 800 } }] } } },
        'spaces.hall.effects: auto-filter.cutoffHz is 800 here and is not heard, since "moves" holds it at 5000 over the whole piece.',
      ],
    ]
    const before = await coursesIn(BASE)
    for (const [change, line] of cases) {
      const { document, said } = changed(change)
      expect(said).toHaveLength(1)
      const [, what, takes] = /^mended: (.*?) null there takes the move away, as in (.*)$/.exec(
        said[0],
      ) ?? ['', said[0], '{}']
      expect(what).toBe(line)
      // It is so: nothing that moves goes another way with it.
      expect(await coursesIn(document)).toEqual(before)
      // What the line says to send leaves the setting, and nothing that holds it.
      const then = changed(JSON.parse(takes) as JsonObject, document)
      expect(then.said).toEqual([])
      expect(await coursesIn(then.document)).toHaveLength(before.length - 1)
      expect(changed(change, then.document)).toEqual({ document: then.document, said: [] })
    }
  })

  it('is told of a knob that is sent alone, of the one effect there is', () => {
    const held = { effects: ['auto-filter'], moves: { 'auto-filter.cutoffHz': 2000 } }
    const base = {
      // The sound of this one has effects itself, and they come first.
      parts: { slow: { sound: 'Slowed tape piano', ...held } },
      groups: { all: { ...held, effects: 'auto-filter' } },
      spaces: { hall: { device: 'hall-reverb', ...held } },
      mix: { ...held, effects: [{ device: 'auto-filter', params: { q: 2 } }] },
    }
    for (const place of [['parts', 'slow'], ['groups', 'all'], ['spaces', 'hall'], ['mix']]) {
      const knobs = { effects: { params: { cutoffHz: 500, q: 3 } } }
      const change = place.reduceRight<JsonObject>((within, name) => ({ [name]: within }), knobs)
      const what = `mended: ${place.join('.')}.effects: auto-filter.cutoffHz is 500 here`
      expect(changed(change, base).said).toEqual([
        expect.stringContaining(`${what} and is not heard, since "moves" holds it at 2000`),
      ])
    }
  })

  it('is told by its name where it is a setting of names', () => {
    const wah = (type: string): JsonObject => ({
      device: 'auto-filter',
      params: { type, cutoffHz: 900 },
    })
    const keys = {
      ...{ sound: 'felt-piano', effects: [wah('Lowpass')] },
      moves: { 'auto-filter.type': ['Highpass'] },
    }
    const change = { parts: { keys: { effects: [wah('Bandpass')] } } }
    expect(changed(change, { parts: { keys } }).said).toEqual([
      expect.stringContaining(
        'parts.keys.effects: auto-filter.type is Bandpass here and is not heard, since "moves" holds it at Highpass over the whole piece.',
      ),
    ])
  })

  it('is told of an instrument that somebody made, which has the settings of the sampler', () => {
    const own = { sound: 'lib:abcdefghjkmn', params: { attack: 0.01 }, moves: { attack: 0.5 } }
    const base = { ...BASE, parts: { ...(BASE.parts as JsonObject), own } }
    expect(changed({ parts: { own: { params: { attack: 0.2 } } } }, base).said).toEqual([
      expect.stringContaining('parts.own.params: attack is 0.2 here and is not heard'),
    ])
    expect(changed({ parts: { own: { params: { release: 2 } } } }, base).said).toEqual([])
  })

  it('is not told of a level, which is heard: a move of it counts from there', async () => {
    const { document, said } = changed({ parts: { keys: { level: -9 } } })
    expect(said).toEqual([])
    expect(await coursesIn(document)).not.toEqual(await coursesIn(BASE))
  })

  it('is told of what the change itself writes anew, and of nothing else', () => {
    const none: JsonObject[] = [
      // As it was, and as the move has it.
      effects(7, -8, 12, 0.38),
      effects(7, -12, 9, 0.38),
      // A setting that is there in any case, and one that nothing moves.
      { parts: { keys: { params: { felt: 0.4, width: 1 } }, bass: { pan: -0.5 } } },
      // The change says itself what becomes of the move.
      { mix: { ...(effects(7, 0, 12, 0.38).mix as JsonObject), moves: null } },
      {
        mix: {
          ...(effects(7, 0, 12, 0.38).mix as JsonObject),
          moves: { 'ambient-eq.presence': 2 },
        },
      },
      // A part that is new has its moves from whoever wrote it.
      { parts: { harp: { sound: 'harp', pan: 0.3, moves: { pan: [-1, 1] } } } },
      // Another sound comes with settings of its own, and the change writes none of them.
      { parts: { tine: { sound: 'Ember tine keys', params: null } } },
    ]
    for (const change of none) expect(changed(change).said, JSON.stringify(change)).toEqual([])
    // A part that goes takes its moves along, and that is all that is told of it.
    expect(changed({ parts: { keys: null } }).said).toEqual([
      'mended: parts: "keys" went, with all that the sections play, pedal and move of it',
    ])
    // What stood there by itself was never written, and is what it was all the same.
    const eq = { low: 7, presence: -8, air: 12 }
    const wide = { device: 'stereo-widener', params: { width: 0.38 } }
    const having = (params: JsonObject): JsonObject => ({
      effects: [{ device: 'ambient-eq', params }, wide],
    })
    const usual = { ...BASE, mix: { ...having(eq), moves: { 'ambient-eq.body': 4 } } }
    const body = (is: number): JsonObject => ({ mix: having({ ...eq, body: is }) })
    expect(changed(body(0), usual).said).toEqual([])
    expect(changed(body(1), usual).said).toHaveLength(1)
    // So it is with the middle, and with what a preset or a ready sound sets.
    const [keys, tine] = [{ sound: 'felt-piano', preset: 'Intimate' }, { sound: 'Ember tine keys' }]
    const ready = {
      parts: {
        keys: { ...keys, moves: { pan: [-1, 1], felt: 0.2 } },
        tine: { ...tine, moves: { cutoff: 1200 } },
      },
    }
    const sets = (pan: number, felt: number, cutoff: number): JsonObject => ({
      parts: { keys: { pan, params: { felt } }, tine: { params: { cutoff } } },
    })
    expect(changed(sets(0, 0.9, 900), ready).said).toEqual([])
    expect(changed(sets(0.1, 0.8, 800), ready).said).toHaveLength(3)
  })

  it('is not told of a setting that only has the name of one that moves in an effect of its sound', () => {
    const slow = { sound: 'Slowed tape piano', moves: { 'expanse.width': 0.9 } }
    const { said } = changed({ parts: { slow: { params: { width: 0.2 } } } }, { parts: { slow } })
    expect(said).toEqual([])
  })

  it('is told six times at most, with how to take a move away once, and then counted', () => {
    const knobs = [
      ...['low', 'body', 'presence', 'air', 'clear', 'clearTime'].map((key) => ['ambient-eq', key]),
      ...['drive', 'age'].map((key) => ['tape', key]),
    ]
    const set = (count: number): JsonObject => ({
      mix: {
        effects: ['ambient-eq', 'tape'].map((device) => {
          const its = knobs.slice(0, count).filter(([of]) => of === device)
          return { device, params: Object.fromEntries(its.map(([, key]) => [key, 1])) }
        }),
      },
    })
    const lines = (count: number): string[] => {
      const moves = Object.fromEntries(
        knobs.slice(0, count).map(([device, key]) => [`${device}.${key}`, 0.5]),
      )
      const base = { ...BASE, mix: { ...(set(0).mix as JsonObject), moves } }
      return mendedLines(changePiece(base, set(count)).issues).slice(1, -1)
    }
    const six = lines(6)
    expect(six).toHaveLength(6)
    expect(six.filter((line) => line.includes('null there takes the move away'))).toEqual([six[0]])
    expect(six[5]).toBe(
      '- mix.effects: ambient-eq.clearTime is 1 here and is not heard, since "moves" holds it at 0.5 over the whole piece',
    )
    expect(lines(7).slice(0, 6)).toEqual(six)
    expect(lines(7).slice(6)).toEqual([
      '- and one more setting of this change is not heard, for the same reason',
    ])
    expect(lines(8).slice(6)).toEqual([
      '- and 2 more settings of this change are not heard, for the same reason',
    ])
  })
})
