// Music cut into phrases and layers. A layer can be there or not, and the
// phrases follow on each other in the game, so what counts is that all of it
// together is the piece: the layers of a phrase are the phrase, and the
// phrases with their tails are the whole.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { BUDGET } from '../../game/loader'
import { type MusicSound, renderMusic, type RenderMusicOptions } from '../game/music'
import { saidOfMusic } from '../game/music-said'
import { truePeakOf } from '../piece/finish'
import { type PartSound, type Piece } from '../piece/format'
import { HeldRenders } from '../piece/held'
import { mixOf } from '../piece/mix'
import { renderPiece } from '../piece/render'
import { dbOf, gainOf, hear, loudnessOf } from '../piece/series'
import { apart, around, inARow, RATE, SOUNDS, summed, watched } from './game-support'
import { barOf, kitOf, pieceWith } from './kit-support'
import { pieceOf, STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** Two sections at 120: a pad that ducks for a kick, a tune in a hall and in a delay, and levels that move over the border. */
const PARTS: JsonObject = {
  thud: 'thud',
  air: { sound: 'air', duck: { by: 'thud', down: 9, back: 1 }, send: { hall: -14 } },
  bell: { sound: 'bell', send: { hall: -6, echo: -9 } },
}
const EVENING: JsonObject = {
  feel: STRICT,
  parts: PARTS,
  spaces: {
    hall: 'hall-reverb',
    echo: { device: 'delay', params: { timeSec: 0.375, feedback: 0.4 } },
  },
  sections: {
    quiet: {
      bars: 2,
      play: { thud: 'x...x...x...x..x', air: { hold: true }, bell: 'C5:2 E5:1 G5:1 | A5:3 G5:1' },
      moves: { 'air.level': [0, -6] },
    },
    busy: {
      bars: 2,
      play: { thud: 'x.x.x...x.x.x...', air: { hold: true }, bell: 'D5:1 F5:1 A5:1 F5:1 | C5:4' },
      moves: { 'bell.level': [-12, 0], 'hall.level': [0, -6] },
    },
  },
  form: 'quiet busy',
}

const LAYERS = { tune: { parts: ['bell'] }, beat: { parts: ['thud'] } }

/** A piano of which nothing goes on by itself through the piece, which a phrase would begin anew. */
const CLEAN: JsonObject = { sound: 'tine-piano', preset: 'Clean and open' }
/** An open hat at the end of a bar, which the closed one at its start ends in the next. */
const HATS: JsonObject = { steps: { hat: 'x...............', 'open hat': '..............x.' } }

/** What several pieces here have in common is made once. */
const RUN = { sampleRate: RATE, sliceMs: 0, held: new HeldRenders() }

const madeOf = async (
  document: JsonObject,
  layers?: RenderMusicOptions['layers'],
): Promise<MusicSound> =>
  renderMusic(await pieceOf(document, ...SOUNDS), { ...RUN, ...(layers && { layers }) })

/** What there is to say of it. */
const saidOf = async (document: JsonObject, made: MusicSound): Promise<string> =>
  saidOfMusic(await pieceOf(document, ...SOUNDS), {}, made).join(' ')

/** The mix of a piece before it is finished: with no limiter over it, and as loud as it comes. */
async function mixedFrom(piece: Piece): Promise<PlanarAudio> {
  const { prepared, parts } = await renderPiece(piece, RUN)
  return mixOf(prepared, parts, { sliceMs: 0 })
}
const mixedOf = async (document: JsonObject): Promise<PlanarAudio> =>
  mixedFrom(await pieceOf(document, ...SOUNDS))

/** A piece goes out in its last twentieth of a second, and a phrase of it does not. */
const beforeItGoesOut = ({ channels, sampleRate }: PlanarAudio): PlanarAudio => ({
  sampleRate,
  channels: channels.map((each) => each.subarray(0, each.length - RATE / 20)),
})

describe('the phrases of a piece', () => {
  it('have layers that add up to them, without what layers can not share', async () => {
    const whole = await madeOf(EVENING)
    const parted = await madeOf(
      {
        ...EVENING,
        parts: {
          ...PARTS,
          thud: { sound: 'thud', group: 'strip' },
          bell: { sound: 'bell', group: 'strip', send: { hall: -6, echo: -9 } },
        },
        ...{ groups: { strip: { effects: ['tape'] } }, mix: { effects: ['compressor'] } },
      },
      LAYERS,
    )
    expect(parted.leftOut).toEqual([
      { device: 'compressor', where: 'mix' },
      { device: 'tape', where: 'group', of: 'strip' },
    ])
    expect(whole.phrases.map(({ layers }) => [...layers.keys()])).toEqual([['main'], ['main']])
    expect(parted.phrases.map(({ layers }) => [...layers.keys()].sort())).toEqual([
      ['beat', 'main', 'tune'],
      ['beat', 'main', 'tune'],
    ])
    parted.phrases.forEach((phrase, index) => {
      const by = gainOf(whole.fileDb - parted.fileDb)
      expect(apart(summed(phrase), summed(whole.phrases[index]), by)).toBeLessThan(-80)
    })
  })

  it('are the piece, one after the other with their tails', async () => {
    const mix = await mixedOf(EVENING)
    const { phrases, fileDb } = await madeOf(EVENING, LAYERS)
    expect(phrases.map(({ section, seconds }) => [section, seconds])).toEqual([
      ['quiet', 4],
      ['busy', 4],
    ])
    const heard = beforeItGoesOut(mix)
    const row = inARow(phrases, heard.channels[0].length)
    expect(apart(row, heard, gainOf(-fileDb))).toBeLessThan(-60)
  })

  it.each(['saturator', 'compressor'])(
    'go as hard into the %s of a part as all of it did, however soft they are',
    async (device) => {
      const document: JsonObject = {
        ...{ feel: STRICT, form: 'loud soft' },
        parts: { bell: { sound: 'bell', effects: [device] } },
        sections: {
          loud: { bars: 1, play: { bell: 'C5:1 C5:1 C5:2' } },
          soft: {
            ...{ bars: 1, play: { bell: 'C5:1 C5:1 C5:2' } },
            moves: { 'bell.dynamics': 30 },
          },
        },
      }
      const { phrases, fileDb } = await madeOf(document)
      const heard = beforeItGoesOut(await mixedOf(document))
      const row = inARow(phrases, heard.channels[0].length)
      expect(apart(row, heard, gainOf(-fileDb))).toBeLessThan(-60)
    },
  )

  it('go as deep as the piece where a hand performs it, also once a device is out of the mix', async () => {
    const keys = { ...CLEAN, performing: true }
    const document: JsonObject = {
      ...{ feel: STRICT, form: 'soft full', parts: { keys, thud: 'thud' } },
      sections: {
        soft: { bars: 1, play: { keys: 'C5:1@30 E5:1@50 G5:1@70 E5:1@40', thud: 'x...x...' } },
        full: { bars: 1, play: { keys: 'D5:1@60 F5:1@80 A5:1@110 F5:1@70', thud: 'x...x...' } },
      },
    }
    const heard = beforeItGoesOut(await mixedOf(document))
    const mixes: JsonObject[] = [{}, { mix: { effects: ['compressor'] } }]
    for (const more of mixes) {
      const { phrases, fileDb } = await madeOf({ ...document, ...more }, LAYERS)
      const row = inARow(phrases, heard.channels[0].length)
      expect(apart(row, heard, gainOf(-fileDb))).toBeLessThan(-60)
    }
  })

  it('go as hard into its effects as they did where a part comes in late, after a long rest', async () => {
    // What a part plays between two long rests is made by itself, and meets its effects at a level of its own.
    const squeezed = { device: 'compressor', params: { threshold: -40, ratio: 8 } }
    const document: JsonObject = {
      ...{ feel: STRICT, loop: true, form: 'loud rest soft pause' },
      parts: { bell: { sound: 'bell', effects: [squeezed] } },
      sections: {
        loud: { bars: 1, play: { bell: 'r:2 C5:2@ff' } },
        soft: { bars: 1, play: { bell: 'r:1 C5:1@pp r:2' } },
        ...{ rest: { bars: 8, play: {} }, pause: { bars: 7, play: {} } },
      },
    }
    const { phrases, fileDb } = await madeOf(document)
    const round = around(phrases, 34 * RATE)
    expect(apart(round, await mixedOf(document), gainOf(-fileDb))).toBeLessThan(-60)
  })

  it('go as hard into the effects of a group and of the whole as all of it did', async () => {
    // One phrase alone: of two, the tail of the first does not go through them with the second.
    const document: JsonObject = {
      ...{ ...EVENING, form: 'busy' },
      parts: { ...PARTS, bell: { sound: 'bell', group: 'strip', send: { hall: -6, echo: -9 } } },
      groups: { strip: { effects: ['saturator'] } },
      mix: { effects: ['saturator'], into: -12 },
    }
    const heard = beforeItGoesOut(await mixedOf(document))
    const { phrases, fileDb } = await madeOf(document)
    const row = inARow(phrases, heard.channels[0].length)
    expect(apart(row, heard, gainOf(-fileDb))).toBeLessThan(-60)
  })

  it('are the piece round after round, with a loop that is held all the way through it', async () => {
    const document: JsonObject = {
      ...{ feel: STRICT, loop: true, form: 'quiet busy' },
      parts: { drums: 'beats', bell: 'bell' },
      sections: {
        quiet: { bars: 1, play: { drums: { hold: true }, bell: 'C5:3 G5:1' } },
        busy: { bars: 2, play: { drums: { hold: true }, bell: 'D5:1 F5:1 A5:2 | C5:4' } },
      },
    }
    const { phrases, fileDb } = await madeOf(document, { beat: { parts: ['drums'] } })
    const round = around(phrases, 6 * RATE)
    expect(apart(round, await mixedOf(document), gainOf(-fileDb))).toBeLessThan(-60)
  })

  it('are the piece round after round, where one ends a drum and lets a key go in the next', async () => {
    const kit = await kitOf()
    const document: JsonObject = {
      // The foot stays down, so a key rings until it is struck again in the round after.
      ...{ loop: true, parts: { kit: { sound: kit.id }, keys: { ...CLEAN, pedal: 'down' } } },
      sections: { a: { bars: 1, play: { kit: HATS, keys: 'C4:1 E4:1 r:2' } } },
    }
    const piece = await pieceWith(document, kit)
    const { phrases, fileDb } = await renderMusic(piece, RUN)
    const round = around(phrases, 2 * RATE)
    expect(apart(round, await mixedFrom(piece), gainOf(-fileDb))).toBeLessThan(-60)
  })

  it('end a drum at the start of a round also where the piece itself ends before it', async () => {
    const kit = await kitOf()
    const roundOf = async (loop: boolean): Promise<PlanarAudio> => {
      const { phrases } = await renderMusic(await pieceWith(barOf(kit, HATS, { loop }), kit), RUN)
      return around(phrases, 2 * RATE)
    }
    expect(apart(await roundOf(false), await roundOf(true))).toBeLessThan(-60)
  })

  it('step back at the start of a round for a stroke at the end of the one before', async () => {
    const document: JsonObject = {
      ...{ feel: STRICT, loop: true, form: 'a b' },
      parts: { thud: 'thud', bell: { sound: 'bell', duck: { by: 'thud', down: 12, back: 1 } } },
      sections: {
        a: { bars: 1, play: { bell: 'C5:4' } },
        b: { bars: 1, play: { bell: 'E5:4', thud: '..............x.' } },
      },
    }
    const { phrases, fileDb } = await madeOf(document, LAYERS)
    const round = around(phrases, 4 * RATE)
    expect(apart(round, await mixedOf(document), gainOf(-fileDb))).toBeLessThan(-60)
  })

  it('are under -1 dBTP together, and as loud as the piece where the game turns them up', async () => {
    // Strokes over a held tone: to be as loud as it is asked to be, it needs its limiter.
    const { phrases, levelDb } = await madeOf(
      {
        parts: { thud: 'thud', air: 'air' },
        ...{ form: 'a b', mix: { loudness: -12 } },
        sections: {
          a: { bars: 1, play: { thud: 'x...x...x...x...', air: { hold: true } } },
          b: { bars: 1, play: { thud: 'x...x...x.x.x.x.', air: { hold: true } } },
        },
      },
      { beat: { parts: ['thud'] } },
    )
    const round = around(phrases, 4 * RATE)
    const peak = dbOf(truePeakOf(round, true))
    expect(peak).toBeLessThan(-0.95)
    expect(peak).toBeGreaterThan(-1.5)
    expect(levelDb).toBeGreaterThan(1)
    const loud = loudnessOf(hear(round).power) + levelDb
    expect(Math.abs(loud - -12)).toBeLessThan(1)
  })

  it('are held to the piece as nobody slows down for its end, since a game goes on there', async () => {
    const heldTo = async (performing: JsonValue): Promise<JsonObject> => {
      const { fileDb, levelDb, partsDb, phrases } = await madeOf(
        {
          ...{ feel: STRICT, performing, parts: { keys: CLEAN, bell: 'bell' }, form: 'a b' },
          // Two layers go through it, so what each part is set to is found without it.
          mix: { effects: ['compressor'] },
          sections: {
            a: { bars: 2, play: { keys: 'C5:1 E5 G5 E5 | F5 A5 G5 E5', bell: 'C4:4 | F4:4' } },
            b: {
              bars: 2,
              play: { keys: 'C5:1 E5 G5 E5 | D5 F5 r [C4 C5]@120', bell: 'C4:4 | G4:4' },
            },
          },
        },
        { tune: { parts: ['bell'] } },
      )
      const louderDb = phrases.map((phrase) => phrase.louderDb)
      return { fileDb, levelDb, louderDb, partsDb: Object.fromEntries(partsDb) }
    }
    // `close` is how far a hand slows down there.
    expect(await heldTo(true)).toEqual(await heldTo({ close: 0 }))
  })

  it('are held to each time of a section as the piece has it', async () => {
    const { phrases } = await madeOf({
      ...{ feel: { loose: 0, touch: 2, shape: 0 }, parts: { bell: 'bell' }, form: 'a a a' },
      sections: { a: { bars: 1, play: { bell: 'C4:4' } } },
    })
    // It is struck otherwise each time there, and a game has one sound for all three.
    const louder = phrases.map(({ louderDb }) => louderDb)
    expect(Math.max(...louder) - Math.min(...louder)).toBeGreaterThan(1)
  })

  it('tell where they are louder than the piece was, for what held it down is gone', async () => {
    const document = {
      parts: { air: 'air', bell: 'bell' },
      mix: { effects: [{ device: 'compressor', params: { threshold: -60, ratio: 8 } }] },
      form: 'quiet loud',
      sections: {
        quiet: { bars: 2, play: { air: { hold: true } }, moves: { 'air.level': -20 } },
        loud: { bars: 2, play: { air: { hold: true }, bell: 'C5:1 C5:1 C5:1 C5:1 | C5:4' } },
      },
    }
    const made = await madeOf(document, { tune: { parts: ['bell'] } })
    const [quiet, loud] = made.phrases
    expect(quiet.louderDb).toBeLessThan(-10)
    expect(Math.abs(loud.louderDb)).toBeLessThan(2)
    expect(made.changedDb).toBeGreaterThan(10)
    const said = await saidOf(document, made)
    expect(said).toMatch(
      /Beside the rest of the music, "quiet" is \d+\.\d dB softer than .*: nothing holds the mix any more\.$/,
    )
    expect(said).not.toContain('"loud"')
  })

  it('are one sound where a section comes again, and silence where nothing plays', async () => {
    const { phrases } = await madeOf(
      {
        ...{ parts: { bell: 'bell' }, form: 'a rest again', loop: true },
        sections: {
          a: { bars: 1, play: { bell: 'C5:2 E5:2' } },
          ...{ rest: { bars: 1, play: {} }, again: { like: 'a' } },
        },
      },
      { tune: { parts: ['bell'] } },
    )
    expect(phrases.map(({ section }) => section)).toEqual(['a', 'rest', 'again'])
    expect(phrases.map(({ layers }) => [...layers.keys()])).toEqual([['tune'], ['main'], ['tune']])
    expect(phrases[2].layers.get('tune')).toBe(phrases[0].layers.get('tune'))
    // A phrase with no file at all would be left out, and the music would go on too soon.
    const rest = phrases[1].layers.get('main')
    expect(rest?.channels.map((each) => each.length > 0 && each.every((x) => x === 0))).toEqual([
      ...[true, true],
    ])
  })
})

describe('music for a game', () => {
  it('asks for nothing that only a report would', async () => {
    const { workers, jobs } = watched()
    const run = { ...RUN, held: new HeldRenders(), workers }
    const piece = await pieceOf({ ...EVENING, mix: { effects: ['compressor'] } }, ...SOUNDS)
    await renderMusic(piece, run)
    const made = jobs.length
    await renderPiece(piece, run)
    // What the compressor gives back is tried only now, and only now are its hall and its echo knocked on.
    expect(jobs.slice(made)).toEqual(['stretch', 'stretch', 'stretch'])
  })
})

describe('what is said of music in layers', () => {
  const layers = { tune: { parts: ['bell'] } }
  /** So soft that the limiter at its end has nothing to hold, whose absence would be told as well. */
  const one = (more: JsonObject): JsonObject => ({
    ...{ parts: { thud: 'thud', bell: 'bell' }, form: 'a', mix: { loudness: -20 } },
    sections: { a: { bars: 1, play: { thud: 'x...x...x...x...', bell: 'C5:4' } } },
    ...more,
  })

  it('is how much louder it came out where the limiter had to hold it down', async () => {
    const saidAt = async (loudness: number): Promise<string> => {
      const document = one({ mix: { loudness } })
      return saidOf(document, await madeOf(document, layers))
    }
    expect(await saidAt(-10)).toMatch(
      /^Its mix came out \d+\.\d dB louder without the limiter at its end, which the level of the music makes up for\.$/,
    )
    expect(await saidAt(-20)).toBe('')
  })

  it('is nothing where what is left out did nothing, however loud the piece had to come to it', async () => {
    const effects = [{ device: 'compressor', params: { threshold: -10, knee: 0 } }]
    const made = await madeOf(one({ mix: { loudness: -20, effects, into: -34 } }), layers)
    expect(made.leftOut).toEqual([{ device: 'compressor', where: 'mix' }])
    expect(made.changedDb).toBeCloseTo(0, 1)
  })

  it('is each room that every layer has one of its own of, and none that adds up', async () => {
    const parts = {
      thud: { sound: 'thud', send: { cave: -12 } },
      bell: { sound: 'bell', send: { cave: -6 } },
    }
    const saidIn = async (cave: string): Promise<string> => {
      const document = one({ parts, spaces: { cave } })
      return saidOf(document, await madeOf(document, layers))
    }
    expect(await saidIn('spring-reverb')).toMatch(
      /^Each layer has one of its own of the spring-reverb of the space "cave"/,
    )
    expect(await saidIn('hall-reverb')).toBe('')
  })

  it('is each section that stands otherwise to most of the others than it did, and why where that is known', async () => {
    const bar = (note: string): JsonObject => ({ bars: 1, play: { bell: `${note}:4` } })
    const sections = { a: bar('C5'), b: bar('D5'), c: bar('E5') }
    const document = one({ form: 'a b c', sections })
    const made = await madeOf(document)
    /** The same with its sections so much louder than they were, and so far under the strongest of them. */
    const saidAt = (louder: readonly number[], under: readonly number[], held: number) => {
      const phrases = made.phrases.map((each, i) => {
        return { ...each, louderDb: louder[i], underDb: under[i] }
      })
      return saidOf(document, { ...made, phrases, heldDb: held })
    }
    // Two of them are as they were beside each other, so it is the third that stands out.
    expect(await saidAt([-1.4, 0.1, -1.4], [3, 0, 3], 2)).toBe(
      'Beside the rest of the music, "b" is 1.5 dB louder than in the piece as it was written: nothing holds the mix any more. At "loudness" -22 in its "mix" the piece is not held down either, and is as the game has it.',
    )
    expect(await saidAt([-1.4, 0.1, -1.4], [3, 0, 3], 0)).toMatch(
      / than in the piece as it was written\.$/,
    )
    expect(await saidAt([-0.9, 0, 0.9], [0, 0, 0], 2)).toBe('')
    // Nobody hears how loud something is that is hardly heard.
    expect(await saidAt([0, 9, 0], [0, 50, 0], 2)).toBe('')
  })

  it('names how loud a piece can be asked that its limiter has nothing to do in, as a game has none', async () => {
    const saidAt = async (loudness: number): Promise<string> => {
      const document = one({
        ...{ form: 'calm wild', loop: true, mix: { loudness } },
        sections: {
          calm: { bars: 2, play: { bell: 'C4:8' } },
          wild: { bars: 2, play: { bell: 'C4:8', thud: 'xxxxxxxxxxxxxxxx' } },
        },
      })
      return saidOf(document, await madeOf(document, layers))
    }
    const said = await saidAt(-6)
    expect(said).toContain('nothing holds the mix any more. At "loudness" -')
    expect(await saidAt(Number(/At "loudness" (-\d+) in/.exec(said)?.[1]))).toBe('')
  })

  it('is nothing of a section that comes again and is as loud as one of its times was', async () => {
    const document = one({
      form: 'a a a b',
      sections: {
        a: { bars: 1, play: { bell: 'C5:4' } },
        b: { bars: 4, play: { bell: 'E5:16' } },
      },
    })
    const made = await madeOf(document)
    const [first, second, third] = made.phrases.map(({ layers }) => layers.get('main'))
    expect([second, third]).toEqual([first, first])
    const saidAt = (...louder: readonly number[]) => {
      const phrases = made.phrases.map((each, i) => ({ ...each, louderDb: louder[i], underDb: 0 }))
      return saidOf(document, { ...made, phrases, heldDb: 0 })
    }
    // As the piece plays it, it was 3 dB softer the third time, and a game has the first for all of them.
    expect(await saidAt(0.1, 1.1, 3.1, 0)).toBe('')
    // It lies between two of them, and both are far from it.
    expect(await saidAt(-2, 2, 2, 0)).toBe('')
    // None of them was as this one is, and the nearest says how far that is.
    expect(await saidAt(-2.4, -3, -5, 0)).toContain('"a" is 2.4 dB softer than')
  })

  it('is each part that an instrument plays another way in the piece, for what it has in it there', async () => {
    const document = one({})
    const made = await madeOf(document)
    const saidAt = (thud: number, bell: number): Promise<string> =>
      saidOf(document, { ...made, partsDb: new Map(Object.entries({ thud, bell })) })
    expect(await saidAt(1.4, -2.2)).toBe(
      'Each phrase begins with its instruments at rest, and in the piece they still have in them what they played before. So "thud" is up to 1.4 dB louder and "bell" is up to 2.2 dB softer than there.',
    )
    expect(await saidAt(0.9, -0.9)).toBe('')
  })

  it('is each part whose recording is cut past the end of a section, and is gone with it', async () => {
    /** Two seconds with so much of a recording laid half a second in. */
    const saidWith = async (
      cut: string,
      sounds: readonly PartSound[] = SOUNDS,
    ): Promise<string> => {
      const document = one({
        ...{ parts: { thud: 'thud', beats: 'beats' }, form: 'a b' },
        sections: {
          a: { bars: 1, play: { thud: 'x...............', beats: { cut, at: 1 } } },
          b: { bars: 1, play: { thud: 'x...............' } },
        },
      })
      const piece = await pieceOf(document, ...sounds)
      return saidOfMusic(piece, {}, await renderMusic(piece, RUN)).join(' ')
    }
    expect(await saidWith('0s-1s')).not.toContain('cut out of')
    expect(await saidWith('0s-2s')).toContain(
      '"beats" is cut out of a recording past the end of a section, and each section has it up to its own end: where the music stops or a layer leaves, it is gone at once.',
    )
    const made = { as: 'piece', ofRecordings: false } as const
    const own = SOUNDS.map((sound) => (sound.id === 'beats' ? { ...sound, made } : sound))
    expect(await saidWith('0s-2s', own)).toContain('"beats" is cut out of a piece past the end of')
  })

  it('is no other loudness of a section than what is heard of it', async () => {
    // Of a stroke and a long rest a meter counts the stroke alone, or its last breath as well.
    const document = one({
      ...{ form: 'a b', loop: true, mix: { loudness: -20, effects: ['compressor'] } },
      sections: {
        a: { bars: 1, play: { bell: 'C5:1 E5:1 G5:1 E5:1', thud: 'x...x...x...x...' } },
        b: { bars: 4, play: { bell: 'C5:1@20 r:15' } },
      },
    })
    const { phrases } = await madeOf(document)
    expect(phrases[1].underDb).toBeGreaterThan(15)
    expect(Math.max(...phrases.map(({ louderDb }) => Math.abs(louderDb)))).toBeLessThan(0.3)
  })

  it('is how much louder its mix came out, and for what where that is known', async () => {
    const document = one({})
    const made = { ...(await madeOf(document)), changedDb: 3 }
    const faded = { ...document, mix: { fadeOut: 2 } }
    const [plain, held, gone] = await Promise.all([
      saidOf(document, { ...made, heldDb: 0 }),
      saidOf(document, { ...made, heldDb: 2 }),
      saidOf(faded, { ...made, heldDb: 2 }),
    ])
    expect(plain).toMatch(/^Its mix came out 3\.0 dB louder, which the level/)
    expect(held).toMatch(/^Its mix came out 3\.0 dB louder without the limiter at its end, which/)
    expect(gone).toMatch(/so that was left out\. Its mix came out 3\.0 dB louder for that, which/)
  })

  it('is that a pickup before all else is heard from the second time round on', async () => {
    const bell = [
      [-1, 1, 'G4'],
      [0, 1, 'C5'],
    ]
    const document = one({ sections: { a: { bars: 1, pickup: 1, play: { bell } } } })
    const said = await saidOf(document, await madeOf(document, layers))
    expect(said).toMatch(/^The pickup of "a" is at the end of the last phrase/)
    // That of a later section can be longer than all there is before it.
    const late = [
      [-3, 1, 'G4'],
      [0, 1, 'C5'],
    ]
    const short = one({
      form: 'x a',
      sections: {
        x: { bars: 1, meter: '1/4', play: { bell: 'E4' } },
        a: { bars: 1, pickup: 3, play: { bell: late } },
      },
    })
    expect(await saidOf(short, await madeOf(short, layers))).toContain(
      'The start of the pickup of "a" is at the end of the last phrase',
    )
    // In one that goes round it was there already.
    const round = { ...document, loop: true }
    expect(await saidOf(round, await madeOf(round, layers))).toBe('')
  })

  it('is that all of it at once is more than a game holds, where it is', async () => {
    const document = one({})
    const made = await madeOf(document)
    /**
     * The same with a sound of so many bytes, which comes in two phrases and is
     * held once: how much of it `ringsOn` after its phrase, and how much of it
     * is of sections that come `again` as another sound.
     */
    const saidOfSize = (
      bytes: number,
      { ringsOn = 0, again = 0, ...more }: { ringsOn?: number; again?: number } & JsonObject = {},
    ): Promise<string> => {
      const side = new Float32Array(bytes / 8)
      const main = { sampleRate: RATE, channels: [side, side] }
      const [phrase] = made.phrases
      const seconds = ((1 - ringsOn) * side.length) / RATE
      const phrases = [1, 2].map(() => ({ ...phrase, seconds, layers: new Map([['main', main]]) }))
      const others = main.channels.map((each) => each.subarray(0, again * side.length))
      return saidOf(
        { ...document, ...more },
        { ...made, phrases, again: [{ ...main, channels: others }] },
      )
    }
    expect(await saidOfSize(BUDGET)).toBe('')
    const said = await saidOfSize(1.25 * BUDGET)
    expect(said).toMatch(/^Decoded it is 120\.0 MB, .* holds 96\.0 MB .*"budgetBytes"/)
    expect(said).toContain('It plays all the same')
    expect(said).not.toContain('of that')

    // What much of it is, where there is something to do about that.
    expect(await saidOfSize(1.25 * BUDGET, { ringsOn: 0.2, again: 0.2 })).toBe(said)
    expect(await saidOfSize(1.25 * BUDGET, { ringsOn: 0.5 })).toMatch(
      / 60\.0 MB of that rings on after its phrase, .*"pedal" is changed .*"params" of an instrument/,
    )
    expect(await saidOfSize(1.25 * BUDGET, { again: 0.5 })).toMatch(
      / 60\.0 MB of that is sections that come again .* since the sections around them do something/,
    )
    // A knob that is turned is somewhere, and goes nowhere.
    const turned = { effects: ['eq3'], moves: { lowGain: 2 } }
    expect(await saidOfSize(1.25 * BUDGET, { again: 0.5, mix: turned })).toMatch(
      / 60\.0 MB of that is .* since the sections around them do something/,
    )
    const mix = { moves: { level: [-6, 0] } }
    expect(await saidOfSize(1.25 * BUDGET, { again: 0.5, mix })).toMatch(
      / 60\.0 MB of that is .* since what moves over the whole piece is somewhere else by then\.$/,
    )
    const parts = { thud: 'thud', bell: { sound: 'bell', pedal: 'bar' } }
    expect(await saidOfSize(1.25 * BUDGET, { again: 0.5, parts })).toMatch(
      / 60\.0 MB of that is .* since the "pedal" comes up at another time after them, or what /,
    )
    expect(await saidOfSize(1.25 * BUDGET, { again: 0.5, mix, parts })).toMatch(
      / since what moves over the whole piece .* by then, and since the "pedal" comes up at another/,
    )
    expect(await saidOfSize(BUDGET, { ringsOn: 0.5, again: 0.5 })).toBe('')
  })
})
