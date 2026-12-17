// The ready chains for the whole of a piece: what each stands for, what a
// document that names one is told, what is kept of it, and what becomes of its
// moves.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { issueLine } from '../issues'
import { changePiece } from '../piece/change'
import { checkPiece, type CheckedPiece } from '../piece/check'
import { type Move } from '../piece/format'
import { MIX_PRESETS } from '../piece/mix-presets'
import { renderPiece } from '../piece/render'
import { makeMusic } from '../tools/make-music'
import { readAssetsFromSource } from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const SONG: JsonObject = {
  ...{ title: 'A test', tempo: 120, seed: 1 },
  parts: { keys: { sound: 'felt-piano' } },
  sections: { A: { bars: 1, play: { keys: 'D4:4' } } },
}

const mixed = (mix: JsonValue, base: JsonObject = SONG): Promise<CheckedPiece> =>
  checkPiece({ ...base, mix })
const lines = ({ issues }: CheckedPiece): string[] =>
  issues.map((issue) => `${issue.kind}: ${issueLine(issue)}`)

/** What is told where a mix has nothing left that it could come to. */
const NO_INTO = 'mix: it has no effects now, so "into" of the one before went'

/** The chain for music to dance to, as it was measured. */
const HOUSE: JsonObject = {
  ...{ loudness: -14, peak: -4, into: -20 },
  effects: [
    {
      device: 'ambient-eq',
      params: { lowCut: 28, low: 2, body: -2.5, presence: -1, air: 1, clear: 0 },
    },
    {
      device: 'compressor',
      params: { threshold: -18, ratio: 2, attack: 0.03, release: 0.1, knee: 10 },
    },
    { device: 'tape', preset: 'Mastering deck', params: { drive: 0.25, hiss: 0, tone: 0.65 } },
    { device: 'stereo-widener', params: { width: 0.5 } },
    { device: 'saturator', params: { curve: 'Hard', driveDb: 12, outputDb: -12 } },
  ],
}

/** What differs from one chain to the next: rumble and tone, the compressor, the tape and the clip. */
const KNOBS = [
  ...['lowCut', 'low', 'body', 'presence', 'air'],
  ...['threshold', 'ratio', 'attack', 'release', 'knee'],
  ...['drive', 'driveDb'],
]

describe('a chain for the mix by its name', () => {
  it('is one of five, each for one kind of music', () => {
    const levels = MIX_PRESETS.map(({ name, mix: { loudness, peak, into } }) => [
      ...[name, loudness, peak, into],
    ])
    expect(levels).toEqual([
      ['Quiet acoustic', -14, -1, -20],
      ['Slow and wide', -14, -1, -20],
      ['Breaks with strings', -14, -1, -20],
      ['House and garage', -14, -4, -20],
      ['Bright and short', -14, -3, -20],
    ])
  })

  it('has the numbers with which all that the docs and the guide say of it was measured', () => {
    const numbers = MIX_PRESETS.map(({ name, mix: { effects } }) => {
      const params = Object.assign({}, ...effects.map((each) => each.params)) as JsonObject
      return [name, ...KNOBS.map((knob) => params[knob] ?? 'none')]
    })
    expect(numbers).toEqual([
      ['Quiet acoustic', 20, 1.5, -3, -2, 4, -26, 1.2, 0.01, 0.3, 14, 0.2, 'none'],
      ['Slow and wide', 28, 2, -3.5, -4, 2.5, -19, 2, 0.03, 0.2, 10, 0.35, 10],
      ['Breaks with strings', 28, 2, -2.5, -3, 1.5, -18, 2, 0.03, 0.15, 10, 0.3, 9],
      ['House and garage', 28, 2, -2.5, -1, 1, -18, 2, 0.03, 0.1, 10, 0.25, 12],
      ['Bright and short', 30, 1.5, -2.5, -1.5, 2.5, -18, 2, 0.03, 0.1, 10, 0.2, 11],
    ])
  })

  it('is a copy of its own in each document: one that is altered leaves the chain as it was', async () => {
    const written = async (): Promise<JsonObject[]> => {
      const { document } = await mixed({ preset: 'Slow and wide' })
      return (document?.mix as JsonObject).effects as JsonObject[]
    }
    const [tone] = await written()
    Object.assign(tone.params as JsonObject, { air: 12 })
    expect((await written())[0]).toMatchObject({ params: { air: 2.5 } })
  })

  it.each(MIX_PRESETS.map(({ name }) => name))(
    'is made of devices that are there, and takes its peaks off with the last of them: %s',
    async (name) => {
      const checked = await mixed({ preset: name })
      expect(lines(checked)).toEqual([expect.stringMatching(/^mended: mix\.preset: /)])
      const { effects = [] } = checked.piece?.mix ?? {}
      const clips = name !== 'Quiet acoustic'
      expect(effects.map(({ deviceId }) => deviceId)).toEqual([
        ...['ambient-eq', 'compressor', 'tape', 'stereo-widener'],
        ...(clips ? ['saturator'] : []),
      ])
      // What a clip is driven by is taken back behind it.
      const { driveDb, outputDb } = effects[4]?.params ?? { driveDb: 0, outputDb: 0 }
      expect(driveDb + outputDb).toBe(0)
    },
  )

  it('is kept written out, with what is on said once', async () => {
    const first = await mixed({ preset: 'House and garage', fadeOut: 8 })
    expect(first.document?.mix).toEqual({ ...HOUSE, fadeOut: 8 })
    expect(lines(first)).toEqual([
      `mended: mix.preset: the chain "House and garage" is on, and is kept as what it stands for: ${JSON.stringify(HOUSE)}. A change turns one of its knobs by its name: {"mix": {"moves": {"ambient-eq.air": …}}}`,
    ])
    const again = await checkPiece(first.document)
    expect(lines(again)).toEqual([])
    expect(again.piece).toEqual(first.piece)
    expect(again.piece?.mix).toMatchObject({ loudness: -14, peak: -4, fadeOut: 8 })
  })

  it('gives way to the levels that are written beside it', async () => {
    const levels = { loudness: -18, peak: -2, into: -17 }
    const { piece, document } = await mixed({ preset: 'slow and wide', ...levels })
    expect(piece?.mix).toMatchObject(levels)
    expect(piece?.mix.effects).toHaveLength(5)
    expect(document?.mix).toMatchObject(levels)
  })

  it('stands beside no effects: both say what the mix goes through', async () => {
    const mix = { preset: 'House and garage', effects: ['tape'] }
    const checked = await mixed(mix)
    expect(lines(checked)).toEqual([
      'wrong: mix.effects: stand beside "preset", and both say what the mix goes through: leave one of the two out',
    ])
    // It is kept as it was written, so that a change can take either away.
    expect(checked.document?.mix).toEqual(mix)
  })

  it('is told with the five there are where it is none of them', async () => {
    const checked = await mixed({ preset: 'Loud' })
    expect(lines(checked)).toEqual([
      'wrong: mix.preset: "Loud" is not a chain for the mix, which is one of Quiet acoustic, Slow and wide, Breaks with strings, House and garage or Bright and short',
    ])
    expect(checked.document?.mix).toEqual({ preset: 'Loud' })
    expect(lines(await mixed({ preset: 'House and garag' }))).toEqual([
      'wrong: mix.preset: "House and garag" is not a chain for the mix. Nearest: House and garage.',
    ])
    expect(lines(await mixed({ preset: 3 }))).toEqual([
      expect.stringMatching(/^wrong: mix\.preset: 3 is not a chain for the mix, which is one of /),
    ])
  })
})

describe('a chain for the mix that a change names', () => {
  const changed = (mix: JsonObject): ReturnType<typeof changePiece> =>
    changePiece({ ...SONG, mix: { ...HOUSE } }, { mix })

  it('takes the place of the one before, and leaves the fades', async () => {
    const { document } = await mixed({ preset: 'House and garage', fadeOut: 8 })
    const next = changePiece(document ?? {}, { mix: { preset: 'Quiet acoustic' } })
    expect(next.issues.map(issueLine)).toEqual([
      'mix.preset: is all of a mix, so "loudness", "peak", "into" and "effects" of the one before went',
    ])
    const { piece } = await checkPiece(next.document)
    expect(piece?.mix).toMatchObject({ loudness: -14, peak: -1, fadeOut: 8 })
    expect(piece?.mix.effects.map(({ deviceId }) => deviceId)).toEqual(
      expect.not.arrayContaining(['saturator']),
    )
  })

  it('takes the place of effects that cannot be read, so that it puts such a draft right', async () => {
    const mix = { loudness: -12, effects: ['ambient-queue'], moves: { level: -2 } }
    const { document: draft, issues } = await mixed(mix)
    expect(issues.map(({ kind, path }) => [kind, path])).toEqual([['wrong', 'mix.effects[0]']])
    const next = changePiece(draft ?? {}, { mix: { preset: 'Slow and wide' } })
    expect(next.issues.map(issueLine)).toEqual([
      'mix.preset: is all of a mix, so "loudness" and "effects" of the one before went',
    ])
    expect(next.document.mix).toEqual({ preset: 'Slow and wide', moves: { level: -2 } })
  })

  it('has beside it what the change says beside it', () => {
    const { document } = changed({ preset: 'Slow and wide', peak: -2 })
    expect(document.mix).toEqual({ preset: 'Slow and wide', peak: -2 })
  })

  it('leaves a mix alone where it takes one away, and says how that is done', async () => {
    const said =
      'mix.preset: null takes nothing away, since a chain is kept as what it stands for: null for "loudness", "peak" and "effects" does'
    const { document, issues } = changed({ preset: null })
    expect(document.mix).toEqual(HOUSE)
    expect(issues.map(issueLine)).toEqual([said])
    const off = { loudness: null, peak: null, effects: null }
    for (const change of [off, { preset: null, ...off }]) {
      const without = changed(change)
      expect(without.document).toEqual({ ...SONG, mix: {} })
      // How loud it came to them goes with them.
      expect(without.issues.map(issueLine)).toEqual([NO_INTO])
    }
    expect(changed({ ...off, into: null }).issues).toEqual([])
    // Where a name stands, null takes that away as it does everywhere.
    const { document: draft } = await mixed({ preset: 'Loud', effects: ['tape'] })
    const righted = changePiece(draft ?? {}, { mix: { preset: null } })
    expect(righted).toMatchObject({ document: { mix: { effects: ['tape'] } }, issues: [] })
    expect(changePiece(SONG, { mix: { preset: null } }).issues).toEqual([])
  })

  it('takes nothing with it where its name is none of them', async () => {
    const { document, issues } = changed({ preset: 'Loud' })
    expect(document.mix).toEqual({ ...HOUSE, preset: 'Loud' })
    expect(issues).toEqual([])
    // Nor where effects stand beside it, which would take what moves in the ones before.
    const mix = { ...HOUSE, moves: { 'saturator.driveDb': 9 } }
    const beside = { preset: 'Loud', effects: ['tape'] }
    expect(changePiece({ ...SONG, mix }, { mix: beside })).toMatchObject({
      ...{ document: { mix: { ...mix, ...beside } }, issues: [] },
    })
    // So the draft can still be put right either way.
    const right = changePiece(document, { mix: { preset: 'Quiet acoustic' } })
    expect(right.document.mix).toEqual({ preset: 'Quiet acoustic' })
    expect(changePiece(document, { mix: { preset: null } }).document.mix).toEqual(HOUSE)
  })

  it('takes nothing with it where it is all that stands in the place of the mix', () => {
    const base = { ...SONG, mix: { ...HOUSE, fadeOut: 8 } }
    const slip = (mix: JsonValue, said: string): void => {
      const { document, issues } = changePiece(base, { mix })
      expect(document).toEqual(base)
      expect(issues.map((issue) => `${issue.kind}: ${issueLine(issue)}`)).toEqual([said])
    }
    slip(
      'Slow and wide',
      'wrong: mix: "Slow and wide" is a chain for the whole mix of a piece, and stands there: "mix": {"preset": "Slow and wide"}',
    )
    slip(
      ['Slow and wide'],
      'wrong: mix: is a list of 1, where what is said of the whole is meant, written as an object',
    )
  })
})

/** What moves in the first section of a piece, or over all of it, each as its device and what is moved there. */
const targets = (moves: readonly Move[] = []): string[] =>
  moves.map(({ target }) =>
    target.kind === 'control'
      ? `${target.of} ${target.device} ${target.control}`
      : `${target.of} ${target.kind}`,
  )

describe('what moves in a mix that names a chain', () => {
  const inSection = (moves: JsonObject): JsonObject => {
    const { A } = SONG.sections as Record<string, JsonObject>
    return { ...SONG, sections: { A: { ...A, moves } } }
  }

  it('is a knob of the chain by its name, and the level of it all', async () => {
    const base = inSection({
      'mix.level': [-6, 0],
      'mix.ambient-eq.air': [-6, 3],
      'mix.width': [0.3, 0.5],
    })
    const moves = { level: -2, 'saturator.driveDb': 9, width: 0.56 }
    const checked = await mixed({ preset: 'House and garage', moves }, base)
    expect(lines(checked)).toEqual([expect.stringMatching(/^mended: mix\.preset: the chain /)])
    expect(targets(checked.piece?.form[0].moves)).toEqual(['mix level', 'mix 0 air', 'mix 3 width'])
    expect(targets(checked.piece?.moves)).toEqual(['mix level', 'mix 4 driveDb', 'mix 3 width'])
  })

  it('turns a knob with one value as if that stood in the chain', async () => {
    const [eq, ...others] = HOUSE.effects as JsonObject[]
    const params = { ...(eq.params as JsonObject), body: -6 }
    const heard = async (mix: JsonObject): Promise<Float32Array> => {
      const { piece } = await mixed(mix)
      if (!piece) throw new Error('the piece is refused')
      return (await renderPiece(piece)).audio.channels[0]
    }
    const turned = await heard({
      preset: 'House and garage',
      moves: { 'ambient-eq.body': -6 },
    })
    const apart = (other: Float32Array): number =>
      turned.reduce((most, each, at) => Math.max(most, Math.abs(each - other[at])), 0)
    const written = await heard({ ...HOUSE, effects: [{ ...eq, params }, ...others] })
    expect([written.length, apart(written)]).toEqual([turned.length, 0])
    expect(apart(await heard({ preset: 'House and garage' }))).toBeGreaterThan(0.01)
  }, 60_000)

  it('gives way to another chain where it was a setting, or where its device is gone', () => {
    const base = inSection({
      ...{ 'mix.level': [-6, 0], 'mix.ambient-eq.air': 3 },
      ...{ 'mix.saturator.driveDb': [4, 10], 'keys.level': -3 },
    })
    const toAndFro = { lfo: 'sine', every: 2, from: 0.3, to: 0.4 }
    const long = {
      ...{ level: -2, width: 0.56, 'ambient-eq.body': [-4], 'mix.compressor.ratio': 3 },
      ...{ 'ambient-eq.air': [-6, 3], 'saturator.outputDb': [-4, -10], 'tape.tone': toAndFro },
    }
    const change = { mix: { preset: 'Quiet acoustic', moves: { 'tape.drive': 0.1 } } }
    const { document, issues } = changePiece(
      { ...base, mix: { ...HOUSE, moves: { ...long, 'tape.drive': 0.3 } } },
      change,
    )
    expect(issues.map((issue) => `${issue.kind}: ${issueLine(issue)}`)).toEqual([
      'mended: mix.preset: is all of a mix, so "loudness", "peak", "into" and "effects" of the one before went',
      'mended: mix.moves: the mix has other effects now, so "width", "ambient-eq.body", "mix.compressor.ratio" and "saturator.outputDb" of the one before went',
      'mended: sections.A.moves: the mix has other effects now, so "mix.saturator.driveDb" of the one before went',
    ])
    // How loud it is and the way that something goes belong to the piece, and what the change says stands.
    expect(document.mix).toEqual({
      preset: 'Quiet acoustic',
      moves: { level: -2, 'ambient-eq.air': [-6, 3], 'tape.tone': toAndFro, 'tape.drive': 0.1 },
    })
    expect((document.sections as Record<string, JsonObject>).A.moves).toEqual({
      ...{ 'mix.level': [-6, 0], 'mix.ambient-eq.air': 3, 'keys.level': -3 },
    })
  })

  it('goes with an effect that is taken off, and stays with one that is written again', () => {
    const moves = { level: -2, 'ambient-eq.air': 3, 'saturator.driveDb': 9 }
    // In a section this is of a part that has the name of an effect.
    const ofPart = inSection({ 'tape.drive': [0.1, 0.4] })
    const base: JsonObject = { ...ofPart, mix: { ...HOUSE, moves } }
    const peak = expect.stringMatching(/^mix\.peak: stays at -4/)
    const none = changePiece(base, { mix: { effects: null } })
    expect(none.issues.map(issueLine)).toEqual([
      NO_INTO,
      'mix.moves: the mix has no effects now, so "ambient-eq.air" and "saturator.driveDb" of the one before went',
      peak,
    ])
    expect(none.document).toEqual({
      ...ofPart,
      mix: { loudness: -14, peak: -4, moves: { level: -2 } },
    })
    const others = changePiece(base, { mix: { effects: ['tape', 'ambient-eq'] } })
    expect(others.issues.map(issueLine)).toEqual([
      'mix.moves: the mix has other effects now, so "saturator.driveDb" of the one before went',
      peak,
    ])
    const stay = { into: -20, moves: { level: -2, 'ambient-eq.air': 3 } }
    expect(others.document.mix).toMatchObject(stay)
    // One that is refused takes nothing: its draft is put right by a name alone.
    const refused = changePiece(base, { mix: { effects: ['tape', 'ambient-queue'] } })
    expect(refused).toMatchObject({ document: { mix: { moves } }, issues: [] })
    // Nor does a draft with both, once its effects leave the chain that it names alone.
    const chain = { preset: 'House and garage', moves: { 'ambient-eq.air': 3, 'tape.drive': 0.5 } }
    const both = { ...SONG, mix: { ...chain, effects: ['tape'] } }
    const righted = changePiece(both, { mix: { effects: null } })
    expect(righted).toEqual({ document: { ...SONG, mix: chain }, issues: [] })
  })

  it('leaves the low peak of a chain where its clip goes, and says that it is there', () => {
    const said =
      'mended: mix.peak: stays at -4, which was chosen for the clip of "House and garage". With no clip the limiter alone holds the peaks under it: null puts it back at -1'
    const told = (mix: JsonObject, was: JsonObject = HOUSE): string[] =>
      changePiece({ ...SONG, mix: was }, { mix }).issues.map(
        (issue) => `${issue.kind}: ${issueLine(issue)}`,
      )
    const effects = HOUSE.effects as JsonObject[]
    for (const others of [null, ['tape'], effects.slice(0, 4)]) {
      const rest = others === null ? [`mended: ${NO_INTO}`] : []
      expect(told({ effects: others })).toEqual([...rest, said])
      // Nor is it said of one that the change sets, or that was set apart from the chain.
      expect(told({ effects: others, peak: null })).toEqual(rest)
      expect(told({ effects: others, peak: -4 })).toEqual(rest)
      expect(told({ effects: others }, { ...HOUSE, peak: -3 })).toEqual(rest)
    }
    // The clip is still there, or the peak is the usual one.
    expect(told({ effects: [...effects].reverse() })).toEqual([])
    const breaks = MIX_PRESETS.find(({ name }) => name === 'Breaks with strings')?.mix ?? {}
    expect(told({ effects: null }, { ...breaks })).toEqual([`mended: ${NO_INTO}`])
    // Another chain has a peak of its own.
    expect(told({ preset: 'Quiet acoustic' })).toEqual([expect.stringMatching(/is all of a mix/)])
  })

  it('goes with a mix that is taken away, and is told only where the change does not say it', () => {
    const move = { 'mix.saturator.driveDb': [4, 10] }
    const base: JsonObject = {
      ...inSection({ 'mix.level': [-6, 0], ...move }),
      mix: { ...HOUSE, fadeOut: 8, moves: { 'ambient-eq.air': 3 } },
    }
    const without = changePiece(base, { mix: null })
    expect(without.document).toEqual(inSection({ 'mix.level': [-6, 0] }))
    expect(without.issues.map(issueLine)).toEqual([
      'sections.A.moves: the mix has no effects now, so "mix.saturator.driveDb" of the one before went',
    ])
    const mix = { preset: 'Quiet acoustic', moves: null }
    const all =
      'mix.preset: is all of a mix, so "loudness", "peak", "into" and "effects" of the one before went'
    for (const A of [null, { moves: null }, { moves: { 'mix.saturator.driveDb': null } }]) {
      expect(changePiece(base, { mix, sections: { A } }).issues.map(issueLine)).toEqual([all])
    }
    // One that it writes again is no longer of the one before, and is refused where it stands.
    const again = changePiece(base, { mix, sections: { A: { moves: move } } })
    expect(again.issues.map(issueLine)).toEqual([all])
    expect(again.document.sections).toMatchObject({ A: { moves: move } })
  })
})

describe('how loud a mix comes to what it goes through', () => {
  const keys = { sound: 'felt-piano', group: 'low' }
  const play = { keys: 'D4:4 | A3:4', bass: 'D2:4 | A1:4' }
  const base: JsonObject = {
    ...{ ...SONG, parts: { keys, bass: 'string-bass' }, groups: { low: { level: -2 } } },
    sections: { A: { bars: 2, play }, B: { like: 'A' } },
    form: 'A B',
  }
  /** The same with most of it far down, on the way of a part, of its group and of the whole. */
  const down: JsonObject = {
    ...{ ...base, sections: { A: { bars: 2, play }, B: { like: 'A' } } },
    parts: {
      keys: { ...keys, moves: { level: -4 } },
      bass: { sound: 'string-bass', moves: { level: -9 } },
    },
    groups: { low: { level: -2, moves: { level: -8 } } },
  }
  /** What a piece came to before it was turned up to its loudness, with no peak held down. */
  const came = async (piece: JsonObject, mix: JsonObject): Promise<number> => {
    const read = (await mixed({ loudness: -30, ...mix }, piece)).piece
    if (!read) throw new Error('the piece is refused')
    const { loudness, gainDb } = await renderPiece(read)
    return loudness - gainDb
  }

  it.each([false, true])(
    'is what it says in "into", with all that moves its levels, where it goes round: %s',
    async (loop) => {
      const moves = { level: -3 }
      const [asWritten, moved] = [base, down].map((each) => ({ ...each, loop }))
      expect(await came(asWritten, {})).toBeCloseTo(-20, 0)
      // Where nothing is said of it, what moves makes it less.
      expect(await came(moved, { moves })).toBeLessThan(-28)
      const there = await came(moved, { moves, into: -20 })
      expect(there).toBeCloseTo(-20, 0)
      expect((await came(moved, { moves, into: -26 })) - there).toBeCloseTo(-6, 3)
      // One that nothing moves is where it was.
      expect(await came(asWritten, { into: -20 })).toBeCloseTo(await came(asWritten, {}), 0)
    },
    60_000,
  )

  it('is brought in where it is out of reach, and stands for nothing where it is not said', async () => {
    const checked = await mixed({ effects: ['tape'], into: -60 })
    expect(lines(checked)).toEqual([
      'mended: mix.into: how loud it comes to its effects, in LUFS, goes from -40 to -6: -60 was brought to -40',
    ])
    expect(checked.piece?.mix.into).toBe(-40)
    expect((await mixed({ effects: ['tape'] })).piece?.mix).not.toHaveProperty('into')
  })
})

describe('where an agent learns of the chains', () => {
  it('is what the tool says of itself', () => {
    expect(makeMusic.description).toContain(
      '"mix":{"preset":"…"} finishes the whole with a ready chain for its kind of music: "Quiet acoustic", "Slow and wide", "Breaks with strings", "House and garage" or "Bright and short".',
    )
  })

  it('is what it is told that names one anywhere else', async () => {
    const place =
      '"House and garage" is a chain for the whole mix of a piece, and stands there: "mix": {"preset": "House and garage"}'
    expect(lines(await mixed({ effects: ['house and garage'] }))).toEqual([
      `wrong: mix.effects[0]: ${place}`,
    ])
    expect(lines(await mixed('House and Garage'))).toEqual([`wrong: mix: ${place}`])
    expect(lines(await mixed('loud'))).toEqual([
      'wrong: mix: is "loud", where what is said of the whole is meant, written as an object',
    ])
    const parts = { keys: { sound: 'felt-piano', effects: { device: 'Slow and wide' } } }
    expect(lines(await checkPiece({ ...SONG, parts }))).toEqual([
      'wrong: parts.keys.effects.device: "Slow and wide" is a chain for the whole mix of a piece, and stands there: "mix": {"preset": "Slow and wide"}',
    ])
  })
})
