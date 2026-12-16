// Hearing measured on the labelled set, the loops with a beat or with notes:
// how many are told from one-shots, and the tempo of the drum loops.
// The figures are printed, with what was missed by its name.

import { beforeAll, describe, expect, it } from 'vitest'

import { hearSound } from '../hear'
import { type HeardSound } from '../types'
import { familyFigures, printed, rangeOfSure } from './fixtures/set-figures'
import { type RenderedSound, renderedSet } from './rendered-set'

let heard: { readonly sound: RenderedSound; readonly is: HeardSound }[]

// Minutes of sound are rendered first: seconds here, and many more where every core is busy.
beforeAll(async () => {
  const set = await renderedSet(['beats', 'phrases'])
  heard = set.map((sound) => ({ sound, is: hearSound(sound.audio, sound.sampleRate) }))
}, 120_000)

/** Whether a tempo is right to 2 percent, or its half or its double is. */
const inTime = (heardBpm: number, tempo: number): boolean =>
  [0.5, 1, 2].some((times) => Math.abs(heardBpm / (times * tempo) - 1) <= 0.02)

describe('the loops of the set', () => {
  it('are over forty of drums at tempos from 62 to 178, and over fifteen with notes', () => {
    const drums = heard.flatMap(({ sound }) =>
      sound.family === 'beat' && sound.tempo !== undefined ? [sound.tempo] : [],
    )
    expect(drums.length).toBeGreaterThanOrEqual(40)
    expect([Math.min(...drums), Math.max(...drums)]).toEqual([62, 178])
    expect(heard.length - drums.length).toBeGreaterThanOrEqual(15)
  })

  it('are told from one-shots, 95 in a hundred', () => {
    const misses = heard.filter(({ is }) => !is.loop.value)
    const share = printed(
      'loop or not, of drum loops and loops with notes',
      heard.length,
      misses.map(({ sound, is }) => `${sound.name} (sure ${is.loop.sure.toFixed(2)})`),
    )
    expect(share).toBeGreaterThanOrEqual(0.95)
  })

  it('have their tempo to 2 percent where they are of drums, 90 in a hundred', () => {
    const tempoOf = (part: typeof heard, what: string): number =>
      printed(
        what,
        part.length,
        part
          .filter(({ sound, is }) => !inTime(is.tempo?.value.bpm ?? 0, sound.tempo ?? 0))
          .map(
            ({ sound, is }) =>
              `${sound.name}: ${is.tempo ? `${is.tempo.value.bpm.toFixed(1)}, sure ${is.tempo.sure.toFixed(2)}` : 'none'}`,
          ),
      )
    const timed = heard.filter(({ sound }) => sound.tempo !== undefined)
    tempoOf(
      timed.filter(({ sound }) => sound.family !== 'beat'),
      'the tempo of a loop with notes (no floor)',
    )
    const share = tempoOf(
      timed.filter(({ sound }) => sound.family === 'beat'),
      'the tempo of a drum loop',
    )
    expect(share).toBeGreaterThanOrEqual(0.9)
  })

  it('are in a key and of a family, as far as it can be told', () => {
    const keyed = heard.filter(({ sound }) => sound.key)
    printed(
      'the key of a loop with several notes (no floor)',
      keyed.length,
      keyed
        .filter(
          ({ sound, is }) =>
            is.key?.value.root !== sound.key?.root || is.key?.value.mode !== sound.key?.mode,
        )
        .map(
          ({ sound, is }) =>
            `${sound.name} in ${sound.key?.root} ${sound.key?.mode}: ${is.key ? `${is.key.value.root} ${is.key.value.mode}, sure ${is.key.sure.toFixed(2)}` : 'none'}`,
        ),
    )
    familyFigures(heard)
  })

  it('are told by what is surer than nothing and never more than certain', () => {
    const [least, most] = rangeOfSure(heard)
    expect(least).toBeGreaterThan(0)
    expect(most).toBeLessThanOrEqual(1)
  })
})
