// Which instruments are louder on one key than on another, as it is told to
// whoever writes for them: both keys are struck here, and heard.

import { afterAll, beforeAll, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { renderPiece } from '../piece/render'
import { loudnessOf } from '../piece/series'
import { type Softer, UNEVEN } from '../piece/uneven'
import { pieceOf, STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** How loud each of these keys is over its first half second, in LUFS, struck as hard as 80 of 127. Each has a bar of two seconds to itself. */
async function loudnessOfKeys(sound: string, keys: readonly string[]): Promise<number[]> {
  const play = keys.map((key) => `${key}:1@80 r:3`).join(' | ')
  const piece = await pieceOf({
    ...{ tempo: 120, feel: STRICT, parts: { keys: { sound } } },
    sections: { A: { bars: keys.length, play: { keys: play } } },
  })
  // As it was made, before the mix brings it anywhere.
  const { parts } = await renderPiece(piece, { sliceMs: 0 })
  const [{ power }] = parts
  return keys.map((_, n) => loudnessOf(power, 20 * n, 20 * n + 5))
}

it.each(Object.entries(UNEVEN) as [string, readonly Softer[]][])(
  '%s has keys that are as much softer than others as is said',
  async (sound, pairs) => {
    const levels = await loudnessOfKeys(
      sound,
      pairs.flatMap(({ key, than }) => [than, key]),
    )
    pairs.forEach(({ by }, n) => {
      expect(Math.abs(levels[2 * n] - levels[2 * n + 1] - by)).toBeLessThan(2)
    })
  },
)

it.each(['tine-piano', 'mallets'])('it is not said of %s, whose keys lie nearer', async (sound) => {
  expect(UNEVEN[sound]).toBeUndefined()
  const levels = await loudnessOfKeys(sound, ['C3', 'A#3', 'D4', 'E4', 'D#5', 'C6'])
  expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(9)
})
