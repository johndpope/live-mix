// A piece as notes, for a game that plays it while it runs. What it says has to
// be what a game's player reads: each part with its instrument, as loud as it
// is in the piece, and each note in seconds from where its phrase begins.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { readBank } from '../../game/bank'
import { type LiveMusic, liveMusic, whyNotLive } from '../game/live'
import { inline, type Workers } from '../jobs'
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

/** A piano that a hand performs. It is struck harder and softer than its player means it, to be heard as that. */
const PERFORMED: JsonObject = {
  ...{ feel: STRICT, performing: true, parts: { keys: 'tine-piano' }, form: 'soft full' },
  sections: {
    soft: { bars: 1, play: { keys: ['C5:1@30 E5:1@50 G5:1@70 E5:1@40', { hold: ['C3'] }] } },
    full: { bars: 1, play: { keys: 'D5:1@60 F5:1@80 A5:1@110 F5:1@70' } },
  },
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

  it('is without the knobs of an effect that it is without, and says so once', async () => {
    const moves = { 'ambient-eq.air': 3, 'compressor.ratio': [2, 4], level: -3 }
    const tune = { sound: 'fm-glass', effects: ['eq3'], moves: { midGain: -2 } }
    const piece = await pieceOf({
      ...{ parts: { tune }, mix: { effects: ['ambient-eq', 'compressor'], moves }, form: 'a' },
      sections: { a: { bars: 1, play: { tune: 'C5:4' } } },
    })
    const { without } = await liveMusic(piece, RUN)
    expect(without).toEqual([
      'the ambient-eq and the compressor of the mix',
      ...['tune.midGain', 'mix.ratio', 'mix.level'].map(
        (name) => `what "${name}" does over the whole piece`,
      ),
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
    // It goes round, as a game has it. A piece that ends slows down there, and lies otherwise in time.
    const piece = await pieceOf({ ...PERFORMED, loop: true })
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

  it('has a part that a hand performs as loud as it is in the piece, by how hard it is struck there', async () => {
    // It goes round here too: with a slower end it is set otherwise.
    const piece = await pieceOf({ ...PERFORMED, loop: true })
    const [{ gain }] = (await renderPiece(piece, RUN)).parts
    const { parts } = await liveMusic(piece, RUN)
    expect(parts.keys.level).toBeCloseTo(dbOf(gain), 1)
  })

  it('is as loud as the piece where nobody slows down for its end, since a game goes on there', async () => {
    const of = async (performing: JsonValue): Promise<LiveMusic> =>
      liveMusic(await pieceOf({ ...PERFORMED, performing }), RUN)
    // `close` is how far a hand slows down there.
    expect(await of(true)).toEqual(await of({ close: 0 }))
  })

  it('has no part that plays recordings, and says what to do with one', async () => {
    const made = { as: 'sound effect', ofRecordings: false } as const
    const players = { keys: 'fm-glass', spine: 'One spine, five players' }
    const piece = await pieceOf(
      {
        parts: { tune: 'bell', wind: 'air', ...players, switch: 'flick' },
        sections: { a: { bars: 1, play: { tune: 'C5:4', wind: { hold: true } } } },
        form: 'a',
      },
      ...[BELL, AIR, { ...BELL, id: 'flick', name: 'Switch flick', made }],
    )
    const [tune, wind, keys, spine, clicks] = piece.parts.map(whyNotLive)
    expect(tune).toBe(
      'plays the recording "bell", and while a game runs it can only play instruments of the engine: take "live" off this music, so that it is baked to files, or give the part an instrument',
    )
    expect(wind).toContain('plays the recording "air"')
    // It was computed, and a file of it is played all the same.
    expect(clicks).toContain('plays the sound effect "Switch flick", and while a game runs')
    expect(keys).toBeUndefined()
    expect(spine).toContain('a note maker')
  })
})

describe('how loud a game plays a part that has less there than in its piece', () => {
  /** Two bars of a tune, or of a chord that is held, as a game has them. */
  const of = async (tune: JsonObject, play: JsonValue = 'C4:1 E4:1 G4:2', more: JsonObject = {}) =>
    liveMusic(
      await pieceOf({
        ...{ feel: STRICT, parts: { tune }, form: 'a a' },
        sections: { a: { bars: 1, play: { tune: play }, ...more } },
      }),
      RUN,
    )
  const HELD: JsonObject = { hold: ['C3', 'G3'] }
  const FILTER: JsonObject = { sound: 'tine-piano', effects: ['auto-filter'] }
  const PAD: JsonObject = { sound: 'aurora' }

  // What a game plays is the same notes on the same instrument, so it has to be at the same level.
  it.each<[string, JsonObject, JsonObject, JsonValue?, JsonObject?]>([
    ['its range', { sound: 'tine-piano', range: 30 }, { sound: 'tine-piano' }],
    ['a control that moves', { ...FILTER, moves: { cutoffHz: [200, 9000] } }, FILTER],
    ['where it goes', { ...FILTER, moves: { pan: [-1, 1] } }, FILTER],
    ['how a pad grows', { ...PAD, moves: { dynamics: ['pp', 'p'] } }, PAD],
    ['how softly a section has it', PAD, PAD, 'C4:4', { moves: { 'tune.dynamics': 'pp' } }],
    [
      'how softly it is held',
      { sound: 'organ', moves: { dynamics: 'pp' } },
      { sound: 'organ' },
      HELD,
    ],
  ])('is as loud without %s', async (_, tune, bare, play, more) => {
    const [music, its] = [await of(tune, play, more), await of(bare, play)]
    expect(music.without).toHaveLength(1)
    expect(music.phrases).toEqual(its.phrases)
    expect(music.parts).toEqual(its.parts)
    expect(music.levelDb).toBeCloseTo(its.levelDb, 0)
  })

  it('is as loud with its own pedal up and its keys held for that', async () => {
    const felt = { sound: 'felt-piano', params: { sustain: 1 }, pedal: 'bars' }
    const pedalled = await of(felt, 'C4:1 E4:1 r:2')
    const held = await of({ sound: 'felt-piano' }, ['C4:4', 'r:1 E4:3'])
    expect(pedalled.phrases).toEqual(held.phrases)
    expect(pedalled.parts.tune.level).toBeCloseTo(held.parts.tune.level ?? 0, 1)
  })

  it.each<[string, JsonObject]>([
    ['however loose it is played', { feel: {} }],
    ['also where a hand performs it', { performing: true }],
  ])('makes no part again of which a game leaves out nothing, %s', async (_, how) => {
    let made = 0
    const workers: Workers = {
      width: 1,
      run: (kind, ...job) => {
        if (kind === 'stretch') made += 1
        return inline.run(kind, ...job)
      },
    }
    const piece = await pieceOf({ ...EVENING, ...how, form: 'a b a' })
    // What its effects over the whole give back is asked about by a report alone.
    await renderPiece(piece, { ...RUN, workers, onlySound: true })
    const once = made
    await liveMusic(piece, { ...RUN, workers })
    expect(made).toBe(2 * once)
  })
})

describe('a piece that a game plays note by note, with a foot on the pedal', () => {
  const of = async (keys: JsonObject, more: JsonObject = {}) =>
    liveMusic(
      await pieceOf({
        ...{ feel: STRICT, parts: { keys }, form: 'a b' },
        sections: {
          a: { bars: 1, play: { keys: 'C4:1 E4:1 r:2' } },
          b: { bars: 1, play: { keys: 'F4:1 A4:1 r:2' } },
        },
        ...more,
      }),
      RUN,
    )
  const secondsOf = ({ phrases }: Awaited<ReturnType<typeof of>>): number[][] =>
    phrases.map(({ notes }) => notes?.keys.map(({ seconds }) => seconds) ?? [])

  it('has each note for as long as it rings, up to where the pedal comes up', async () => {
    const short = { sound: 'tine-piano', params: { release: 0.03 } }
    const dry = await of(short)
    expect(secondsOf(dry)).toEqual([
      [0.5, 0.5],
      [0.5, 0.5],
    ])
    // A bar is two seconds, and the last one goes over into the first.
    const wet = await of({ ...short, pedal: 'bars' })
    expect(secondsOf(wet)).toEqual([
      [2, 1.5],
      [2, 1.5],
    ])
    // A damper ends no string at once.
    const releaseOf = ({ parts }: typeof wet) => parts.keys.patch?.instrument?.params?.release
    expect([dry, wet].map(releaseOf)).toEqual([0.03, 0.08])
  })

  it('has them ring on by themselves where the instrument has a pedal of its own, which nobody moves', async () => {
    const felt = { sound: 'felt-piano', params: { sustain: 1 } }
    const wet = await of({ ...felt, pedal: 'bars' })
    expect(secondsOf(wet)).toEqual([
      [2, 1.5],
      [2, 1.5],
    ])
    expect(wet.parts.keys.patch?.instrument?.params?.sustain).toBe(0)
    // With no foot on it that pedal is as it was set.
    const { parts } = await of(felt)
    expect(parts.keys.patch?.instrument?.params?.sustain).toBe(1)
  })

  it.each(['felt-piano', 'tine-piano'])(
    'has each until its key is struck again at the latest, on a %s with the pedal down all the way',
    async (sound) => {
      const keys = { sound, pedal: 'down' }
      // A round is six seconds, and both keys of `a` are struck twice in it.
      expect(secondsOf(await of(keys, { form: 'a b a', loop: true }))).toEqual([
        [4, 4],
        [6, 6],
        [2, 2],
      ])
      // One that ends has its foot come up where the next round begins.
      expect(secondsOf(await of(keys, { form: 'a b a' }))).toEqual([
        [4, 4],
        [4, 3.5],
        [2, 1.5],
      ])
    },
  )

  it('is told what else of a part it is without', async () => {
    const keys = {
      ...{ sound: 'tine-piano', effects: ['auto-filter'], range: 30 },
      moves: { cutoffHz: [200, 6000], dynamics: ['pp', 'ff'] },
    }
    const { without, phrases } = await of(keys)
    expect(without).toEqual([
      'the "range" of "keys"',
      'what "keys.cutoffHz" does over the whole piece',
    ])
    // How hard it is struck is in its notes, also over the whole piece.
    const hard = phrases.flatMap(
      ({ notes }) => notes?.keys.map(({ velocity = 0 }) => velocity) ?? [],
    )
    expect([...hard].sort((a, b) => a - b)).toEqual(hard)
    expect(hard[3]).toBeGreaterThan(1.5 * hard[0])
  })

  it('is told that what is held does not grow', async () => {
    const play = { keys: { hold: ['C3', 'G3'] } }
    const { without } = await of(
      { sound: 'organ', moves: { dynamics: ['pp', 'ff'] } },
      { sections: { a: { bars: 1, play, moves: { 'keys.dynamics': 'mf' } } }, form: 'a' },
    )
    expect(without).toEqual([
      'what "keys.dynamics" does in "a"',
      'what "keys.dynamics" does over the whole piece',
    ])
  })
})
