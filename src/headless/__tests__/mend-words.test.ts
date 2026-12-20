// The numbered lines of what there is to put right in a bank: how many are told, where they
// stand, and into which call a change goes.

import { describe, expect, it } from 'vitest'
import { type ToMend } from '../report/game'
import { mendLines } from '../report/mend-words'

describe('the lines of what there is to put right', () => {
  const its = (path: string, more: Partial<ToMend> = {}): ToMend => ({
    said: `${path}: It is so.`,
    ...more,
  })
  const calm = its('music.calm', {
    change: { music: { calm: { piece: { from: 'lake@2', change: { form: 'A B' } } } } },
    how: 'So it goes.',
  })
  const words = its('music.cave', { how: 'Write it.' })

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
    expect(mendLines([], { baked: 'whole' })).toEqual([])
  })

  it('give a change as it goes into the call that was just made, one to a piece too', () => {
    expect(mendLines([calm, words])).toEqual([
      '1. music.calm: It is so.',
      '   change: {"music":{"calm":{"piece":{"from":"lake@2","change":{"form":"A B"}}}}}',
      '   So it goes.',
      '2. music.cave: It is so.',
      '   Write it.',
    ])
  })

  it('and name the call where that is another one', () => {
    const flute = its('parts.flute', { tool: 'make_instrument', change: { name: 'My flute' } })
    expect(mendLines([flute])[1]).toBe('   change: make_instrument with {"name":"My flute"}')
  })

  it('go into the rehearsal that was baked, by its name, or into the bank that was sent', () => {
    expect(mendLines([calm, words], { baked: { rehearsal: 'harbour' } })).toEqual([
      '1. music.calm: It is so.',
      '   change: rehearse_game_audio with {"from":"harbour","change":{"music":{"calm":{"piece":{"from":"lake@2","change":{"form":"A B"}}}}}}',
      '   So it goes.',
      '2. music.cave: It is so.',
      '   Write it.',
      'Then bake harbour again.',
    ])
    expect(mendLines([calm], { baked: 'whole' }).slice(1)).toEqual([
      '   change: {"music":{"calm":{"piece":{"from":"lake@2","change":{"form":"A B"}}}}} in the bank',
      '   So it goes.',
      'Then bake the bank again.',
    ])
  })
})
