// Hearing measured on the labelled set, the sounds that are played once: how
// many are told from a loop, and the note of the pitched ones.
// The figures are printed, with what was missed by its name.

import { beforeAll, describe, expect, it } from 'vitest'

import { hearSound } from '../hear'
import { type HeardSound } from '../types'
import { familyFigures, printed, rangeOfSure } from './fixtures/set-figures'
import { type RenderedSound, renderedSet } from './rendered-set'

let heard: { readonly sound: RenderedSound; readonly is: HeardSound }[]

// Minutes of sound are rendered first: seconds here, and many more where every core is busy.
beforeAll(async () => {
  const set = await renderedSet(['drums', 'notes', 'noises'])
  heard = set.map((sound) => ({ sound, is: hearSound(sound.audio, sound.sampleRate) }))
}, 120_000)

describe('the sounds of the set that are played once', () => {
  it('hold every drum of the kits and two keys or more of over forty instruments', () => {
    const once = heard.filter(({ sound }) => !sound.loop)
    const keys = new Map<string, number>()
    for (const { sound } of once) {
      if (sound.note === undefined) continue
      const instrument = sound.name.split(' at ')[0]
      keys.set(instrument, (keys.get(instrument) ?? 0) + 1)
    }
    expect(once.filter(({ sound }) => sound.name.includes('-kit ')).length).toBe(36)
    expect(keys.size).toBeGreaterThan(40)
    expect(Math.min(...keys.values())).toBeGreaterThanOrEqual(2)
  })

  it('are told from loops, 95 in a hundred', () => {
    const misses = heard.filter(({ sound, is }) => is.loop.value !== sound.loop)
    const share = printed(
      'loop or not, of drums, notes and noises',
      heard.length,
      misses.map(({ sound, is }) => `${sound.name} (sure ${is.loop.sure.toFixed(2)})`),
    )
    expect(share).toBeGreaterThanOrEqual(0.95)
  })

  it('have their note to 50 cents, 95 in a hundred, an octave off being a miss', () => {
    const pitched = heard.filter(({ sound }) => !sound.loop && sound.note !== undefined)
    const misses = pitched.filter(
      ({ sound, is }) => Math.abs((is.pitch?.value ?? Infinity) - (sound.note ?? 0)) > 0.5,
    )
    const share = printed(
      'the note of a pitched one-shot',
      pitched.length,
      misses.map(
        ({ sound, is }) =>
          `${sound.name}: ${is.pitch ? `${is.pitch.value.toFixed(2)}, sure ${is.pitch.sure.toFixed(2)}` : 'none'}`,
      ),
    )
    expect(share).toBeGreaterThanOrEqual(0.95)
  })

  it('are of a family, as far as it can be told', () => {
    familyFigures(heard)
  })

  it('are told by what is surer than nothing and never more than certain', () => {
    const [least, most] = rangeOfSure(heard)
    expect(least).toBeGreaterThan(0)
    expect(most).toBeLessThanOrEqual(1)
  })
})
