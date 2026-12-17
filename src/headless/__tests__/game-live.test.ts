// A piece as notes, for a game that plays it while it runs. What it says has to
// be what a game's player reads: each part with its instrument, as loud as it
// is in the piece, and each note in seconds from where its phrase begins.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { readBank } from '../../game/bank'
import { liveMusic, whyNotLive } from '../game/live'
import { renderPiece } from '../piece/render'
import { dbOf } from '../piece/series'
import { AIR, BELL, RATE } from './game-support'
import { pieceOf, STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RUN = { sampleRate: RATE, sliceMs: 0 }

/** A bass that is held through both bars and a tune over it, at 120: a bar is two seconds. */
const EVENING: JsonObject = {
  feel: STRICT,
  parts: {
    low: { sound: 'fm-bass', level: -3, group: 'strings', send: { hall: -12, echo: -6 } },
    tune: { sound: 'fm-glass', pan: 0.4, effects: ['eq3'], duck: 'low' },
  },
  groups: { strings: { level: -2, effects: ['tape'] } },
  spaces: { hall: 'hall-reverb', echo: 'delay' },
  mix: { effects: ['compressor'] },
  sections: {
    a: { bars: 1, play: { low: { hold: ['C2'] }, tune: 'C5:1 E5:3' } },
    b: {
      ...{ bars: 1, play: { low: { hold: ['C2'] }, tune: 'r:2 G5:2' } },
      moves: { 'tune.level': [0, -6] },
    },
  },
  form: 'a b',
}

describe('a piece that a game plays note by note', () => {
  it('has the notes of each part in each phrase, and what plays them', async () => {
    const piece = await pieceOf(EVENING)
    const { phrases, parts } = await liveMusic(piece, {
      ...RUN,
      layers: { melody: { parts: ['tune'] } },
      parts: { tune: { turns: [{ dial: 'danger', param: 'index', from: 0, to: 1 }] } },
    })
    const velocity = expect.any(Number) as number
    expect(phrases).toEqual([
      {
        ...{ section: 'a', seconds: 2 },
        notes: {
          // It is struck once and goes on into the next phrase.
          low: [{ at: 0, seconds: 4, note: 36, velocity }],
          tune: [
            { at: 0, seconds: 0.5, note: 72, velocity },
            { at: 0.5, seconds: 1.5, note: 76, velocity },
          ],
        },
      },
      {
        ...{ section: 'b', seconds: 2 },
        notes: { tune: [{ at: 1, seconds: 1, note: 79, velocity }] },
      },
    ])
    expect(parts.low).toMatchObject({
      patch: { id: 'fm-bass', instrument: { deviceId: 'fm-bass' }, effects: [] },
      room: -12,
    })
    expect(parts.tune).toMatchObject({
      patch: { instrument: { deviceId: 'fm-glass' }, effects: [{ deviceId: 'eq3' }] },
      ...{ pan: 0.4, layer: 'melody' },
      turns: [{ dial: 'danger', param: 'index', from: 0, to: 1 }],
    })
    expect(parts.tune).not.toHaveProperty('room')
  })

  it('strikes anew in each phrase what is held by a layer, which can come in at any of them', async () => {
    const piece = await pieceOf(EVENING)
    const { phrases } = await liveMusic(piece, { ...RUN, layers: { deep: { parts: ['low'] } } })
    const velocity = expect.any(Number) as number
    expect(phrases.map(({ notes }) => notes?.low)).toEqual([
      [{ at: 0, seconds: 2, note: 36, velocity }],
      [{ at: 0, seconds: 2, note: 36, velocity }],
    ])
  })

  it('has each part as loud as it is in the piece, and a bank can turn one up from there', async () => {
    const piece = await pieceOf(EVENING)
    const written = await renderPiece(piece, RUN)
    const gainOf = (name: string): number =>
      dbOf(written.parts.find(({ part }) => part.name === name)?.gain ?? 0)
    const { parts } = await liveMusic(piece, { ...RUN, parts: { tune: { level: 4, room: -20 } } })
    // Its own level and that of its group.
    expect(parts.low.level).toBeCloseTo(gainOf('low') - 3 - 2, 1)
    expect(parts.tune.level).toBeCloseTo(gainOf('tune') + 4, 1)
    expect(parts.tune.room).toBe(-20)
  })

  it('is music that a bank can have, also where a preset of a pack plays it', async () => {
    const piece = await pieceOf({
      parts: { tune: 'short-wood-marimba' },
      sections: { a: { bars: 1, play: { tune: 'C5:4' } } },
      form: 'a',
    })
    const { phrases, parts } = await liveMusic(piece, RUN)
    expect(parts.tune.patch).toMatchObject({ id: 'short-wood-marimba', name: 'Short wood marimba' })
    const { issues } = readBank({ format: 1, music: { village: { phrases, parts } } })
    expect(issues).toEqual([])
  })

  it('says what of the piece is not in it', async () => {
    const { without } = await liveMusic(await pieceOf(EVENING), RUN)
    expect(without).toEqual([
      'the compressor of the mix',
      'the tape of the group "strings"',
      'the space "hall", for which the room the game is in is heard',
      'the space "echo"',
      'how "tune" steps back for "low"',
      'what "tune.level" does in "b"',
    ])
  })

  it('has in its notes how hard a part plays, also where a section moves that', async () => {
    const sections = {
      a: {
        ...{ bars: 1, play: { tune: 'C5:1 C5:1 C5:1 C5:1' } },
        moves: { 'tune.dynamics': [40, 110] },
      },
    }
    const { phrases, without } = await liveMusic(
      await pieceOf({ ...EVENING, sections, form: 'a' }),
      RUN,
    )
    const hard = phrases[0].notes?.tune.map(({ velocity = 0 }) => velocity) ?? []
    expect(hard).toHaveLength(4)
    expect([...hard].sort((a, b) => a - b)).toEqual(hard)
    expect(hard[3]).toBeGreaterThan(1.5 * hard[0])
    expect(without.join()).not.toContain('dynamics')
  })

  it('strikes each note as hard as the piece does, also where a hand goes deeper than its instrument', async () => {
    const piece = await pieceOf({
      ...{ feel: STRICT, performing: true, parts: { keys: 'tine-piano' }, form: 'soft full' },
      sections: {
        soft: { bars: 1, play: { keys: ['C5:1@30 E5:1@50 G5:1@70 E5:1@40', { hold: ['C3'] }] } },
        full: { bars: 1, play: { keys: 'D5:1@60 F5:1@80 A5:1@110 F5:1@70' } },
      },
    })
    const { prepared } = await renderPiece(piece, RUN)
    const [{ played, work }] = prepared.parts
    /** How hard each note is struck, in the order of their pitch. */
    const hard = (all: readonly { note: number; gain?: number }[]): number[][] =>
      all
        .map(({ note, gain = 0 }) => [note, Number(gain.toFixed(4))])
        .sort(([a, x], [b, y]) => a - b || x - y)
    const struck = hard(work.flatMap(({ stretch }) => stretch.sounds))
    // Its player means them otherwise: the instrument gives less than half of that by itself.
    expect(struck).toHaveLength(9)
    expect(struck).not.toEqual(hard([...played.notes, ...played.held]))
    const { phrases } = await liveMusic(piece, RUN)
    const live = phrases.flatMap(({ notes }) => notes?.keys ?? [])
    expect(hard(live.map(({ note = 0, velocity }) => ({ note, gain: velocity })))).toEqual(struck)
  })

  it('has no part that plays recordings, and says what to do with one', async () => {
    const piece = await pieceOf(
      {
        parts: { tune: 'bell', wind: 'air', keys: 'fm-glass', spine: 'One spine, five players' },
        sections: { a: { bars: 1, play: { tune: 'C5:4', wind: { hold: true } } } },
        form: 'a',
      },
      ...[BELL, AIR],
    )
    const [tune, wind, keys, spine] = piece.parts.map(whyNotLive)
    expect(tune).toBe(
      'plays the recording "bell", and while a game runs it can only play instruments of the engine: take "live" off this music, so that it is baked to files, or give the part an instrument',
    )
    expect(wind).toContain('plays the recording "air"')
    expect(keys).toBeUndefined()
    expect(spine).toContain('a note maker')
  })
})
