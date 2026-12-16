// Whole pieces with a part that cuts a recording: what is heard of it in the
// mix, and when.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { renderPiece } from '../piece/render'
import { pieceOf, recording, STRICT, take } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** At 120 BPM. */
const BEAT = 0.5
/** What each beat of the loop sounds at: none is a multiple of another, nor near it. */
const PITCHES = [220, 277, 349, 415, 523, 659, 784, 932]

/** Eight beats, each with a tone of its own. */
const SCALE = recording('scale', {
  seconds: 4,
  loop: { seconds: 4, tempo: 120, beats: 8, hits: false },
  takes: () =>
    Promise.resolve([
      take(4, (sec) => 0.3 * Math.sin(2 * Math.PI * PITCHES[Math.floor(sec / BEAT)] * sec)),
    ]),
})

/** How much there is of a frequency from one second to another. */
function amountOf({ channels, sampleRate }: PlanarAudio, hz: number, [from, to]: number[]): number {
  let [re, im] = [0, 0]
  const turn = (2 * Math.PI * hz) / sampleRate
  for (let i = Math.round(from * sampleRate); i < Math.round(to * sampleRate); i += 1) {
    re += channels[0][i] * Math.cos(turn * i)
    im += channels[0][i] * Math.sin(turn * i)
  }
  return Math.hypot(re, im)
}

/** Which beat of the loop each beat of a render sounds like, at `ratio` times its pitch. */
const beatsIn = (audio: PlanarAudio, count: number, ratio = 1): number[] =>
  Array.from({ length: count }, (_, beat) => {
    const within = [beat * BEAT + 0.05, (beat + 1) * BEAT - 0.05]
    const amounts = PITCHES.map((hz) => amountOf(audio, hz * ratio, within))
    return amounts.indexOf(Math.max(...amounts))
  })

/** A piece of two bars at 120 with nothing in it but this of the loop. */
const render = async (play: JsonObject | string, more: JsonObject = {}): Promise<PlanarAudio> => {
  const piece = await pieceOf(
    {
      ...{ tempo: 120, feel: STRICT, parts: { tune: SCALE.id } },
      ...{ sections: { A: { bars: 2, play: { tune: play } } }, form: 'A', ...more },
    },
    SCALE,
  )
  return (await renderPiece(piece, { sliceMs: 0 })).audio
}

describe('a piece with a part that cuts a recording', () => {
  it('has each piece where it is written', async () => {
    const audio = await render('4-6 0-1 7-8 | 3-0 5-6')
    expect(beatsIn(audio, 8)).toEqual([4, 5, 0, 7, 2, 1, 0, 5])
  })

  it('has them as high and as fast as it runs', async () => {
    const audio = await render({ cut: '0-4 | 4-8', speed: 0.5 })
    // At half the speed a beat of it lasts for two, an octave down.
    expect(beatsIn(audio, 8, 0.5)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
  })

  it('goes on from its end to its start where the piece loops', async () => {
    const audio = await render('2-6 | 6-10', { loop: true })
    const [left] = audio.channels
    expect(left.length).toBe(8 * BEAT * audio.sampleRate)
    expect(beatsIn(audio, 8)).toEqual([2, 3, 4, 5, 6, 7, 0, 1])
    // From its last frame to its first is a step like those beside it.
    const steps = left.subarray(1).map((x, i) => Math.abs(x - left[i]))
    const most = steps.reduce((sum, step) => Math.max(sum, step), 0)
    expect(Math.abs(left[0] - left[left.length - 1])).toBeLessThan(most)
  })
})
