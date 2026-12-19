// Chords of what is bowed, blown or sung go over into each other: a tone that
// the next chord does not have is held on under it until that one has come up.
// The engine holds it so, and it is no note of that chord. So nothing is told
// of it, before a piece is made or once it is. What rubs there for any other
// reason is told as it is anywhere.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { TONE_FRAME } from '../report/tones'
import { BOTH, inShort } from './harmony-both'
import { BEAT, faultsOf, partWritten, timeOf } from './harmony-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** Chords a half step apart, so what is held on of each lies right beside the next. */
const TRIADS = 'C | Db | C | Db'
const SEVENTHS = 'Cmaj7 | Dbmaj7 | Cm7 | Dbmaj7'

/** A part that follows these chords. */
const song = (
  chords: string,
  part: JsonObject,
  { tempo = 60, row = '' }: { readonly tempo?: number; readonly row?: string } = {},
): JsonObject => ({
  ...{ tempo, key: 'C minor', parts: { held: { role: 'chords', ...part } } },
  sections: {
    A: {
      ...{ bars: 4, chords },
      play: { held: row === '' ? { follow: 'chords' } : [{ follow: 'chords' }, row] },
    },
  },
})

describe.each(BOTH)('a chord that goes over into the next, %s', (_, tellOf) => {
  it.each([
    ['bowed-string', SEVENTHS, 60],
    ['horns', TRIADS, 60],
    // A beat is half a second here, and what is let go takes longer than that to die away.
    ['horns', TRIADS, 120],
    ['choir', SEVENTHS, 120],
  ])('of %s rubs with nothing: %s at %s', async (sound, chords, tempo) => {
    expect(inShort(await tellOf(song(chords, { sound }, { tempo })))).toEqual([])
  })

  it('hides nothing that is written beside it', async () => {
    const wrong = song(TRIADS, { sound: 'horns' }, { row: 'Db4:4 | r:4 | r:4 | r:4' })
    expect(inShort(await tellOf(wrong))).toContain('clash_in_part')
  })
})

it('is told of a chord whose sound rings into the next for seconds, which only the finished piece shows', async () => {
  const [, [, once]] = BOTH
  const rings = song(TRIADS, { sound: 'choir', params: { release: 8 } })
  expect(inShort(await once(rings))).toEqual(['clash_in_part'])
})

describe('a tone that is held on under the next chord', () => {
  /** A C under C major and a D flat after it. The C is held on for so many beats, and dies away in so many. */
  function told(under: number, dies: number, goesOver = true): string[] {
    const timeline = timeOf('C | Db', { bars: 2 })
    const part = partWritten(
      'strings',
      [
        [60, 0, 4 + under + dies],
        [61, 4, 4],
      ],
      timeline,
    )
    const frameAt = (beat: number): number => Math.round((beat * BEAT) / TONE_FRAME)
    const [left, next] = part.tones
    const held = { ...left, down: frameAt(4), damped: frameAt(4 + under) }
    return faultsOf([{ ...part, goesOver, tones: [held, next] }], timeline)
  }

  it('is no note of it, however long that is', () => {
    expect(told(1.5, 0)).toEqual([])
    expect(told(3.5, 0)).toEqual([])
  })

  it('may die away under it for a second', () => {
    expect(told(1, 1.8)).toEqual([])
    expect(told(1, 2.8)).toEqual(['clash 60.0 61.0 at 5'])
  })

  it('is in the way where its part goes over into nothing', () => {
    expect(told(1.5, 0, false)).toEqual(['clash 60.0 61.0 at 4'])
  })
})
