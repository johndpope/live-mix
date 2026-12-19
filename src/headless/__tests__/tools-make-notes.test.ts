// The notes of a piece as a MIDI file, which is kept beside its sound and told
// of where the sound is.

import { fileLines } from '../tools/say-work'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { notesIn, readMidi } from '../sheet/__tests__/support'
import { makeMusic } from '../tools/make-music'
import { memoryWorks } from '../tools/memory-works'
import { callTool } from '../tools/tool'
import { type WorkFiles, type Works } from '../tools/works'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const FILES: WorkFiles = {
  audio: ['/short/1.wav'],
  midi: '/short/1.mid',
  document: '/short/1.json',
}

describe('the notes of a piece', () => {
  it('are handed over with its sound, and told of beside it', async () => {
    const held = memoryWorks()
    const kept: (Uint8Array | undefined)[] = []
    const works: Works = {
      ...held,
      keep: async (...its) => {
        kept.push(its[3])
        return { ...(await held.keep(...its)), files: FILES }
      },
    }
    const piece: JsonObject = {
      ...{ title: 'Short', tempo: 240 },
      parts: { keys: { sound: 'felt-piano' }, low: { sound: 'synth kick' } },
      sections: {
        A: { bars: 1, play: { keys: 'D4:2 [F4 A4]:2', low: { steps: { kick: 'x...' } } } },
      },
    }
    const { text, data } = await callTool(makeMusic, { piece }, hostOf({ works }))
    expect(text.split('\n').slice(0, 3)).toEqual([
      ...['short@1 is made.', 'file: /short/1.wav', 'midi: /short/1.mid'],
    ])
    expect(data).toMatchObject({ files: FILES })

    expect(kept).toHaveLength(1)
    const { tracks, division } = readMidi(kept[0] ?? new Uint8Array())
    const names = tracks.map((events) => events.find(({ kind }) => kind === 3)?.text)
    expect(names).toEqual(['Short', 'keys', 'low'])
    // Beats and keys, as they are written: D4, and then F4 with A4. A hand is never quite on the beat.
    const beat = (ticks: number): number => Math.round((ticks / division) * 16) / 16
    expect(notesIn(tracks[1]).map(([from, , key]) => [beat(from), key])).toEqual([
      ...[
        [0, 62],
        [2, 65],
        [2, 69],
      ],
    ])
    // A kick is key 36 of channel 10. It comes four times in this bar.
    const kicks = notesIn(tracks[2]).map(([from, , key, , channel]) => [beat(from), key, channel])
    expect(kicks).toEqual([0, 1, 2, 3].map((at) => [at, 36, 10]))
  })

  it('are named after the sound and before the picture', () => {
    expect(fileLines({ ...FILES, picture: '/short/1.png' })).toEqual([
      ...['file: /short/1.wav', 'midi: /short/1.mid', 'picture: /short/1.png'],
    ])
  })
})
