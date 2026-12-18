import { describe, expect, it } from 'vitest'
import { type JsonValue } from '../../core/json'
import { applyChange, refusedKeys } from '../change'
import { issueLine, stops } from '../issues'
import { isName, NAME_RULE, nearestNames } from '../names'

const parsed = (text: string): JsonValue => JSON.parse(text) as JsonValue

describe('a change to a document', () => {
  const piece = parsed(
    '{"tempo": 84, "parts": {"keys": {"sound": "felt-piano", "level": 0}, "pad": {"sound": "pad"}}}',
  )

  it('puts what it names in the place of what was there and leaves the rest', () => {
    expect(applyChange(piece, parsed('{"parts": {"keys": {"level": -4}}}'))).toEqual({
      tempo: 84,
      parts: { keys: { sound: 'felt-piano', level: -4 }, pad: { sound: 'pad' } },
    })
  })

  it('takes a key away for null, and keeps no null of its own', () => {
    expect(applyChange(piece, parsed('{"parts": {"pad": null, "bass": {"sound": null}}}'))).toEqual(
      { tempo: 84, parts: { keys: { sound: 'felt-piano', level: 0 }, bass: {} } },
    )
  })

  it('keeps the order of the parts, with new ones last', () => {
    const changed = applyChange(piece, parsed('{"parts": {"bass": {}, "keys": {"level": 1}}}'))
    expect(Object.keys((changed as { parts: object }).parts)).toEqual(['keys', 'pad', 'bass'])
  })

  it('changes neither what it was given nor the answer through it', () => {
    const base = parsed('{"a": {"b": [1, 2]}}') as { a: { b: number[] } }
    const change = parsed('{"c": {"d": [3]}}') as { c: { d: number[] } }
    const changed = applyChange(base, change) as unknown as typeof base & typeof change
    changed.a.b.push(9)
    changed.c.d.push(9)
    expect(base.a.b).toEqual([1, 2])
    expect(change.c.d).toEqual([3])
  })

  it('refuses the keys every object shares, wherever they stand, and leaves Object as it was', () => {
    for (const key of ['__proto__', 'constructor', 'prototype']) {
      const change = parsed(`{"parts": {"keys": [{"${key}": {"polluted": true}}]}}`)
      expect(refusedKeys(change)).toEqual([`parts.keys[0].${key}`])
      expect(() => applyChange(piece, change)).toThrow(key)
      expect(() => applyChange(change, {})).toThrow(key)
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('finds every one of them, however many there are', () => {
    const many = Array.from({ length: 200_000 }, () => ({ constructor: 1 }))
    const found = refusedKeys({ parts: many })
    expect(found).toHaveLength(200_000)
    expect(found.at(-1)).toBe('parts[199999].constructor')
  })
})

describe('names', () => {
  it('takes letters, digits and a few signs, and nothing that could lead out of a folder', () => {
    for (const name of ['keys', 'Verse 1', 'B-flat', "Ben's_pad", 'été', '808', 'a.b']) {
      expect(isName(name), name).toBe(true)
    }
    for (const name of ['', ' keys', 'keys ', '../x', 'a/b', '.hidden', 'x\n', '__proto__', '-'])
      expect(isName(name), name).toBe(false)
    expect(isName('x'.repeat(49))).toBe(false)
  })

  it('says of every sign that can be in a name whether one can end with it', () => {
    const [, ends = '', holds = ''] =
      /ends with one of them or with (.+), and holds .+ spaces and (.+), 48 /.exec(NAME_RULE) ?? []
    const signs = holds.split(' ')
    expect(signs).toHaveLength(6)
    for (const sign of signs) {
      expect(isName(`a${sign}b`), sign).toBe(true)
      expect(isName(`a${sign}`), sign).toBe(ends.split(' ').includes(sign))
    }
  })

  it('finds what a mistyped name was meant to be', () => {
    const presets = ['Felt', 'Bare', 'Intimate', 'Hall', 'Close and creaky']
    expect(nearestNames('Intimite', presets)[0]).toBe('Intimate')
    expect(nearestNames('close', presets)[0]).toBe('Close and creaky')
    expect(nearestNames('creaky', presets)[0]).toBe('Close and creaky')
    expect(nearestNames('kcik', ['kick', 'snare'])).toEqual(['kick'])
    expect(nearestNames('zzz', presets)).toEqual([])
    expect(nearestNames('zzz', presets, 2, true)).toEqual(['Felt', 'Bare'])
  })

  it('finds a name of two letters where it is meant, and not in every word that has them', () => {
    const fields = ['cut', 'speed', 'at']
    for (const each of ['rate', 'repeat', 'start', 'beats']) {
      expect(nearestNames(each, fields), each).not.toContain('at')
    }
    for (const each of ['att', 'At', 'ta', 'atbeat']) {
      expect(nearestNames(each, fields)[0], each).toBe('at')
    }
  })
})

describe('an issue as a line', () => {
  it('says where, what and what exists', () => {
    expect(
      issueLine({
        kind: 'wrong',
        path: 'sections.A.play.keys',
        bar: 3,
        message: 'holds 5 beats where 4 fit',
      }),
    ).toBe('sections.A.play.keys, bar 3: holds 5 beats where 4 fit')
    expect(
      issueLine({
        kind: 'wrong',
        path: 'parts.bass.preset',
        message: 'string-bass has no preset "Fat"',
        near: ['Flat', 'Fast'],
      }),
    ).toBe('parts.bass.preset: string-bass has no preset "Fat". Nearest: Flat, Fast.')
  })

  it('tells what stops the work from what was mended', () => {
    expect(stops([{ kind: 'mended' }])).toBe(false)
    expect(stops([{ kind: 'mended' }, { kind: 'wrong' }])).toBe(true)
  })
})
