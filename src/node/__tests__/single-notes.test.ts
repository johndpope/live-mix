// A recording of single notes that somebody played for an instrument. What is said of it
// has the call that makes the instrument, and here that call is sent as it stands and a
// tune is played on what comes of it. What is no such recording is not told to be one.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { readAssetsFromSource } from '../../headless/__tests__/support'
import { apartSaid, orAsInstrument } from '../../headless/tools/as-instrument'
import { describeSoundsTool } from '../../headless/tools/describe-sounds'
import { makeInstrument } from '../../headless/tools/make-instrument'
import { makeMusic } from '../../headless/tools/make-music'
import { readNotes } from '../../headless/tools/read-notes'
import { callTool, type HeadlessTool } from '../../headless/tools/tool'
import {
  harmonics,
  hertz,
  laid,
  shaped,
  thump,
  tick,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { type Playing } from '../../library/playing'
import { type LibrarySound } from '../../library/types'
import { type Attic, atticOf } from './instrument-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 })

/** Notes that are blown for so long each, one every `every` seconds. */
const blown = (
  keys: readonly number[],
  every: number,
  seconds: number,
  [first, last] = [0.3, 0.5],
): Float32Array =>
  laid(
    keys.length * every + last,
    keys.map((key, i) => {
      const swell = (sec: number): number =>
        Math.min(1, sec / 0.06, Math.max(0, (seconds - sec) / 0.12))
      return [first + i * every, shaped(tone(seconds, hertz(key), harmonics(1, 6)), swell), 0.4]
    }),
  )

const SCALE = [69, 72, 76, 81]

let attic: Attic
beforeAll(async () => {
  readAssetsFromSource()
  attic = await atticOf({
    'Takes/reed pipe, by the window.wav': () => blown(SCALE, 2.4, 1.6),
    'Takes/hummed on the stairs.wav': () => blown([69, 72, 71, 69, 76, 74, 72, 71], 0.8, 0.8),
    'Takes/one long note.wav': () => blown([69], 6, 5),
    'Takes/hand bell.wav': () => {
      const parts = [
        [0.5, 0.5] as const,
        [1, 0.8] as const,
        [1.19, 0.6] as const,
        [2, 0.8] as const,
      ]
      return laid(8, [[0.2, shaped(tone(7.5, 523, parts), (sec) => Math.exp(-sec / 1.5)), 0.4]])
    },
    // Each of its notes stands alone as well, and it goes round by a beat.
    'Beats/pipe line 120 bpm.wav': () => blown(SCALE, 1, 0.6, [0, 0]),
    'Beats/old break 120 bpm.wav': () =>
      laid(
        4,
        Array.from({ length: 8 }, (_, i) => [
          i / 2,
          i % 2 ? tick(0.2, 0.6, 3) : thump(110, 49, 0.4),
        ]),
      ),
  })
})
afterAll(async () => {
  setAssetReader(undefined)
  await attic.close()
})

const said = async (tool: HeadlessTool, sent: JsonObject): Promise<string> => {
  const { text, failed } = await callTool(tool, sent, attic.host)
  expect(failed, text).toBeUndefined()
  return text
}

/** The arguments of the call that an answer gives. */
const callIn = (text: string): JsonObject => {
  const [, sent] = /make_instrument with (\{.*?\})/.exec(text) ?? []
  expect(sent, text).toBeDefined()
  return JSON.parse(sent) as JsonObject
}

/** What the library knows of a recording. */
const known = async (of: string): Promise<LibrarySound> => {
  const [id] = /lib:\w+/.exec(await said(readNotes, { of })) ?? []
  const its = attic.host.library?.get(id ?? '')
  if (its?.type !== 'sound') throw new Error(`There is no ${of}.`)
  return its
}

describe('a recording of single notes', () => {
  it('is read as one that can be an instrument, with a call that works as it stands', async () => {
    const text = await said(readNotes, { of: 'reed pipe, by the window' })
    expect(text).toContain('Each of its notes stands alone, so it can be an instrument')
    const call = callIn(text)
    expect(call).toMatchObject({ name: 'my reed pipe' })

    expect(await said(makeInstrument, call)).toContain('- keys: A4, C5, E5, A5.')
    const [, part] = /A part then has (\{.*?\})/.exec(text) ?? []
    const tune = await said(makeMusic, {
      piece: {
        ...{ title: 'Slow tune', tempo: 60, form: 'A' },
        parts: { reed: { ...(JSON.parse(part) as JsonObject), role: 'lead' } },
        sections: { A: { bars: 2, play: { reed: 'A4:3 B4:1 | D5:4' } } },
      },
    })
    expect(tune).toContain('slow-tune@1 is made.')
    expect(tune).toContain('| 3 | A4 to D5 |')
  })

  it('is described with that as the third way to play it', async () => {
    const text = await said(describeSoundsTool, { sounds: ['reed pipe, by the window'] })
    expect(text).toMatch(
      /"hold":true.* or \{"cut":.* or where it is single notes one after the other, /,
    )
    expect(callIn(text)).toEqual(callIn(await said(readNotes, { of: 'reed pipe, by the window' })))
  })

  it('is none that goes by a tempo, whatever its notes are', async () => {
    const [take, loop] = [await known('reed pipe, by the window'), await known('pipe line 120 bpm')]
    expect(orAsInstrument(take)).toHaveLength(1)
    expect(orAsInstrument({ ...take, tempo: loop.tempo })).toEqual([])
  })

  it('is described as none where it is a voice, or over before one could play several', async () => {
    const take = await known('reed pipe, by the window')
    const family = { ...take.family, value: 'voice' as const }
    expect(orAsInstrument({ ...take, family })).toEqual([])
    expect(orAsInstrument({ ...take, heard: { ...take.heard, seconds: 2 } })).toEqual([])
  })

  it('is read as none where that is not sure, where two notes are all, or where a beat is known', async () => {
    const take = await known('reed pipe, by the window')
    const row = Array.from({ length: 4 }, (_, i) => ({ atSec: i * 2, endSec: i * 2 + 1 }))
    const playing = (count: number, sure: number): Playing => ({
      ...{ version: 1, kind: 'line', sure, key: null, chords: [], strokes: [] },
      notes: row.slice(0, count).map((its, i) => ({ ...its, note: 60 + i, levelDb: 0, sure })),
      phrases: row.slice(0, count).map(({ atSec, endSec }) => ({ fromSec: atSec, toSec: endSec })),
    })
    expect(apartSaid(take, playing(3, 0.6), false)).toContain('make_instrument')
    expect(apartSaid(take, playing(4, 0.59), false)).toBe('')
    expect(apartSaid(take, playing(2, 0.9), false)).toBe('')
    expect(apartSaid(take, playing(4, 0.9), true)).toBe('')
  })

  it.each(['hummed on the stairs', 'one long note', 'pipe line 120 bpm', 'old break 120 bpm'])(
    'is not what "%s" is read as',
    async (of) => {
      expect(await said(readNotes, { of })).not.toContain('make_instrument')
    },
  )

  it.each(['one long note', 'hand bell', 'pipe line 120 bpm', 'old break 120 bpm'])(
    'is not what "%s" is described as',
    async (of) => {
      expect(await said(describeSoundsTool, { sounds: [of] })).not.toContain('make_instrument')
    },
  )
})
