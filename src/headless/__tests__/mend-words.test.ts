// The numbered lines of what there is to put right in a bank: how many are told, where they
// stand, and how what was changed comes into the bank after them.

import { describe, expect, it } from 'vitest'
import { type ToMend } from '../report/game'
import { mendLines } from '../report/mend-words'

describe('the lines of what there is to put right', () => {
  const its = (path: string, more: Partial<ToMend> = {}): ToMend => ({
    said: `${path}: It is so.`,
    ...more,
  })
  const change = { form: 'A B' }
  const calm = its('music.calm', {
    change,
    piece: { of: 'calm', name: 'lake@2' },
    how: 'So it goes.',
  })
  const mix = its('mix', { change: { mix: { music: 0 } } })

  it('go on from the problems above them, and four of them are told', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map((name) => its(`music.${name}`))
    expect(mendLines(five, { after: 2 })).toEqual([
      ...[
        '3. music.a: It is so.',
        '4. music.b: It is so.',
        '5. music.c: It is so.',
        '6. music.d: It is so.',
      ],
      'and 1 more, once these are answered: music.e',
    ])
    expect(mendLines([])).toEqual([])
  })

  it('say how a new version comes into a rehearsal', () => {
    expect(mendLines([calm, mix])).toEqual([
      '1. music.calm: It is so.',
      '   change: make_music with {"from":"lake@2","change":{"form":"A B"}}',
      '   So it goes.',
      '2. mix: It is so.',
      '   change: {"mix":{"music":0}}',
      'A piece that was changed is heard here once the bank has the new version: {"music":{"calm":{"piece":"lake"}}}.',
    ])
  })

  it('and how into what is baked: a rehearsal by its name, or a bank that was sent', () => {
    expect(mendLines([calm, mix], { rehearsal: 'harbour' }).slice(-2)).toEqual([
      '   change: rehearse_game_audio with {"from":"harbour","change":{"mix":{"music":0}}}',
      'The bank has the new versions once this is sent: rehearse_game_audio with {"from":"harbour","change":{"music":{"calm":{"piece":"lake"}}}}. Then bake harbour again.',
    ])
    expect(mendLines([mix], { rehearsal: 'harbour' }).at(-1)).toBe('Then bake harbour again.')
    expect(mendLines([calm, mix], { sent: { calm: { piece: 'lake' } } }).slice(-2)).toEqual([
      '   change: {"mix":{"music":0}} in the bank',
      'Then bake the bank again.',
    ])
    expect(mendLines([calm], { sent: { calm: { piece: 'lake@2' } } }).at(-1)).toBe(
      'Then bake the bank again. It says "lake" for "lake@2" then, which is the newest.',
    )
  })
})
