// FLAC: files an encoder wrote, held to the samples they were made from, and
// streams built here bit by bit for the parts of the format an encoder seldom
// or never chooses.

import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { SoundFileError, decodeSound, readSoundHeader, sniffSound } from '../decode'
import { fromBase64 } from './fixtures/base64'
import { big, joinBytes, little } from './fixtures/byte-writer'
import { FLAC_16_MONO, FLAC_16_STEREO, FLAC_24_STEREO } from './fixtures/ffmpeg-files'
import {
  type Block,
  type Coding,
  type Residual,
  comments,
  flacFile,
  metadata,
} from './fixtures/flac-writer'
import { sourceSound } from './fixtures/source-sound'

/** A tone with noise on it that stays `headroom` bits under full scale. */
function tone(frames: number, bits: number, seed = 1, headroom = 1): number[] {
  const random = seededRandom(seed, 'tone')
  const top = 2 ** (bits - 1 - headroom)
  return Array.from({ length: frames }, (_, i) =>
    Math.round(top * (0.8 * Math.sin(i * 0.07 + seed) + 0.1 * (2 * random() - 1))),
  )
}

/** Whole numbers from one end of the depth to the other, with both ends in. */
function extremes(frames: number, bits: number, seed: number): number[] {
  const random = seededRandom(seed, 'extremes')
  const full = 2 ** (bits - 1)
  return Array.from({ length: frames }, (_, i) =>
    i % 5 === 0 ? -full : i % 7 === 0 ? full - 1 : Math.floor(2 * full * random()) - full,
  )
}

// Adding zero makes the negative zero that rounding can give a plain one.
const asHeard = (samples: readonly number[], bits: number): Float32Array =>
  Float32Array.from(samples, (sample) => sample / 2 ** (bits - 1) + 0)

const VERBATIM: Coding = { kind: 'verbatim' }
const rice = (...parts: Residual['parts']): Residual => ({ method: 0, order: 0, parts })

/** One block with every channel written the same way, read back. */
function expectBack(block: Block, bits: number): void {
  const decoded = decodeSound(flacFile({ bits, blocks: [block] }))
  expect(decoded.bits).toBe(bits)
  expect(decoded.frames).toBe(block.channels[0].length)
  decoded.audio.forEach((channel, c) => expect(channel).toEqual(asHeard(block.channels[c], bits)))
}

function refusal(call: () => unknown): SoundFileError {
  try {
    call()
  } catch (error) {
    expect(error).toBeInstanceOf(SoundFileError)
    return error as SoundFileError
  }
  throw new Error('it was read')
}

describe('FLAC files an encoder wrote', () => {
  it.each([
    ['16 bits, stereo, blocks of 576', FLAC_16_STEREO, 2, 16],
    ['24 bits, stereo, blocks of 700', FLAC_24_STEREO, 2, 24],
    ['16 bits, mono, the fastest level', FLAC_16_MONO, 1, 16],
  ])('%s', (_what, text, channels, bits) => {
    const file = fromBase64(text)
    const source = sourceSound(2000, channels, bits)
    const decoded = decodeSound(file)
    expect(sniffSound(file)).toBe('flac')
    expect(decoded).toMatchObject({ format: 'flac', sampleRate: 44100, frames: 2000, bits })
    expect(decoded.audio).toHaveLength(channels)
    decoded.audio.forEach((channel, c) =>
      expect(channel).toEqual(Float32Array.from(source[c], (sample) => sample / 2 ** (bits - 1))),
    )
  })

  it('says what its comments hold', () => {
    const file = fromBase64(FLAC_16_MONO)
    expect(readSoundHeader(file.subarray(0, 200), file.length)).toEqual({
      format: 'flac',
      sampleRate: 44100,
      channels: 1,
      frames: 2000,
      bits: 16,
      facts: { texts: ['Two tones'], tempo: 92.5, key: { root: 6, mode: 'minor' } },
    })
  })
})

describe('each way a channel can be written', () => {
  it('one value for the whole block', () => {
    expectBack({ channels: [Array<number>(192).fill(-1234)], codings: [{ kind: 'constant' }] }, 16)
  })

  it('every sample as it is', () => {
    expectBack({ channels: [extremes(100, 16, 1)], codings: [VERBATIM] }, 16)
  })

  it.each([0, 1, 2, 3, 4])('the fixed prediction of order %i', (order) => {
    const coding: Coding = { kind: 'fixed', order, residual: rice(9) }
    expectBack({ channels: [tone(300, 16)], codings: [coding] }, 16)
  })

  it.each([1, 2, 7, 8, 12, 13, 32])('a prediction of its own from %i samples', (order) => {
    // Small weights of both signs, whose sum is under one, so the prediction stays in range.
    const coefficients = Array.from({ length: order }, (_, j) =>
      Math.round(((j % 3 === 1 ? -1 : 1) * 2000) / (j + 1)),
    )
    const coding: Coding = {
      kind: 'lpc',
      coefficients,
      precision: 13,
      shift: 12,
      residual: { method: 0, order: 2, parts: [10, 11, 12, 13] },
    }
    expectBack({ channels: [tone(400, 16, order)], codings: [coding] }, 16)
  })

  it('a prediction of fifteen bits with no shift', () => {
    const coding: Coding = {
      kind: 'lpc',
      coefficients: [1, 0, -1],
      precision: 15,
      shift: 0,
      residual: rice(12),
    }
    expectBack({ channels: [tone(200, 16, 3)], codings: [coding] }, 16)
  })

  it.each([1, 3, 7])('%i low bits that are zero throughout', (wasted) => {
    const samples = tone(160, 16, wasted).map((sample) => Math.round(sample / 256) * 2 ** wasted)
    const still = Array<number>(160).fill(5 * 2 ** wasted)
    for (const coding of [
      { kind: 'verbatim', wasted },
      { kind: 'fixed', order: 2, residual: rice(6), wasted },
    ] as const) {
      expectBack({ channels: [samples], codings: [coding] }, 16)
    }
    expectBack({ channels: [still], codings: [{ kind: 'constant', wasted }] }, 16)
  })
})

describe('each way what a prediction missed can be written', () => {
  const samples = tone(256, 16, 5)
  const fixed = (residual: Residual): Coding => ({ kind: 'fixed', order: 2, residual })

  it.each([0, 1, 5, 14])('a parameter of four bits: %i', (parameter) => {
    const quiet = parameter < 5 ? samples.map((sample) => Math.round(sample / 1000)) : samples
    expectBack({ channels: [quiet], codings: [fixed(rice(parameter))] }, 16)
  })

  it.each([0, 15, 22, 30])('a parameter of five bits: %i', (parameter) => {
    const bits = parameter === 0 ? 8 : 32
    const loud = tone(256, bits, 5)
    expectBack(
      { channels: [loud], codings: [fixed({ method: 1, order: 0, parts: [parameter] })] },
      bits,
    )
  })

  it.each([0, 1] as const)('parts with no code, of several widths, by method %i', (method) => {
    const still = Array.from({ length: 64 }, (_, i) => 100 + 3 * i)
    // The second part goes up by the same step throughout, so nothing at all was missed in it.
    const rise = [...samples.slice(0, 64), ...still, ...samples.slice(128)]
    rise[62] = 94
    rise[63] = 97
    const parts = [{ plain: 17 }, { plain: 0 }, 9, { plain: 18 }]
    expectBack({ channels: [rise], codings: [fixed({ method, order: 2, parts })] }, 16)
  })

  it('a first part that the samples before the prediction fill', () => {
    const residual: Residual = { method: 0, order: 6, parts: [8, 9] }
    expectBack({ channels: [samples], codings: [{ kind: 'fixed', order: 4, residual }] }, 16)
  })

  it('runs of zeros longer than a word', () => {
    const clicks = Array<number>(64).fill(0)
    clicks[40] = 60
    clicks[41] = -61
    expectBack({ channels: [clicks], codings: [{ kind: 'fixed', order: 0, residual: rice(0) }] }, 8)
  })

  it('the widest a part without a code can be', () => {
    const loud = tone(64, 32, 8, 2)
    const coding: Coding = { kind: 'fixed', order: 0, residual: rice({ plain: 31 }) }
    expectBack({ channels: [loud], codings: [coding] }, 32)
  })
})

describe('depths, channels and blocks', () => {
  it.each([4, 5, 8, 12, 13, 16, 20, 24, 27, 32])('%i bits from end to end', (bits) => {
    for (const pairing of [undefined, 'left-side', 'side-right', 'mid-side'] as const) {
      const channels = [extremes(90, bits, 1), extremes(90, bits, 2)]
      expectBack({ channels, codings: [VERBATIM], pairing }, bits)
    }
  })

  it('predicts the 33 bits of a difference at full scale', () => {
    const left = tone(128, 32, 1, 0)
    const right = left.map((sample) => -sample)
    const coding: Coding = {
      kind: 'lpc',
      coefficients: [8190, -4096],
      precision: 14,
      shift: 12,
      residual: { method: 1, order: 0, parts: [28] },
    }
    for (const pairing of ['left-side', 'side-right', 'mid-side'] as const) {
      expectBack({ channels: [left, right], codings: [coding], pairing }, 32)
    }
  })

  it.each([1, 3, 6, 8])('%i channels', (count) => {
    const channels = Array.from({ length: count }, (_, c) => tone(50, 16, c))
    expectBack({ channels, codings: [VERBATIM] }, 16)
  })

  it('blocks of any size one after another, and a last one that is short', () => {
    // Each is numbered by the samples before it: in one byte, then in two, in three and in four.
    const sizes = [16, 192, 4096, 1, 65535, 7]
    const blocks = sizes.map((size, i) => ({
      channels: [tone(size, 16, i)],
      codings: [VERBATIM],
      sizeCode: size === 4096 ? 12 : size === 192 ? 1 : size <= 256 ? 6 : 7,
    }))
    const decoded = decodeSound(flacFile({ bits: 16, blocks, variable: true }))
    expect(decoded.audio[0]).toEqual(
      asHeard(
        blocks.flatMap((block) => block.channels[0]),
        16,
      ),
    )
  })

  it('every code for a rate, also the three that write it out', () => {
    for (let rateCode = 0; rateCode <= 14; rateCode += 1) {
      expectBack({ channels: [tone(20, 16)], codings: [VERBATIM], rateCode }, 16)
    }
  })
})

describe('a FLAC file that is not as it should be', () => {
  const block: Block = {
    channels: [tone(512, 16, 1), tone(512, 16, 2)],
    codings: [{ kind: 'fixed', order: 2, residual: rice(10) }],
    pairing: 'mid-side',
  }
  const file = flacFile({ bits: 16, blocks: [block, block, block, block] })

  it('is refused when one bit of a frame is wrong', () => {
    const damaged = file.slice()
    damaged[Math.floor(file.length / 2)] ^= 4
    expect(refusal(() => decodeSound(damaged)).reason).toBe('broken')
  })

  it('is refused when it is cut off', () => {
    const error = refusal(() => decodeSound(file.subarray(0, Math.floor(file.length * 0.8))))
    expect(error.reason).toBe('cut-off')
    expect(error.message).toContain('2,048')
    expect(error.message).toContain('1,536')
  })

  it('is refused when it claims more than its bytes could hold', () => {
    // The second is 512 frames in its last 32 bits.
    for (const total of [2 ** 36 - 1, 2 ** 32 + 512]) {
      const claim = flacFile({ bits: 16, blocks: [block], total }).subarray(0, 100)
      expect(refusal(() => readSoundHeader(claim)).reason).toBe('cut-off')
      expect(refusal(() => decodeSound(claim)).reason).toBe('cut-off')
    }
  })

  it('is refused when it is longer than was asked for', () => {
    expect(decodeSound(file, { maxSeconds: 0.05 }).frames).toBe(2048)
    expect(refusal(() => decodeSound(file, { maxSeconds: 0.04 })).reason).toBe('too-long')
  })

  it('is read to its end when it does not say how long it is', () => {
    const open = flacFile({ bits: 16, blocks: [block, block], total: 0 })
    expect(decodeSound(open).frames).toBe(1024)
    expect(readSoundHeader(open).frames).toBe(0)
    expect(refusal(() => decodeSound(open, { maxSeconds: 0.02 })).reason).toBe('too-long')
  })

  it('is read when something follows its last frame', () => {
    const tagged = joinBytes(file, big().text('TAG').zeros(125).done())
    expect(decodeSound(tagged).audio).toEqual(decodeSound(file).audio)
  })

  it('is refused when its frames are of another shape than it says', () => {
    const mono: Block = { channels: [tone(64, 16)], codings: [VERBATIM] }
    expect(
      refusal(() => decodeSound(flacFile({ bits: 16, blocks: [mono], channels: 2 }))).reason,
    ).toBe('broken')
  })

  it.each([
    ['a weight has sixteen bits', { precision: 16, shift: 0 }],
    ['the sum of a prediction is made larger and not smaller', { precision: 8, shift: -1 }],
  ])('is refused when %s, which the format does not have', (_what, shape) => {
    const coding: Coding = { kind: 'lpc', coefficients: [1], ...shape, residual: rice(9) }
    const over = flacFile({
      bits: 16,
      blocks: [{ channels: [Array<number>(64).fill(0)], codings: [coding] }],
    })
    expect(refusal(() => decodeSound(over)).reason).toBe('broken')
  })

  it('is refused when a part of a block is shorter than what its prediction begins with', () => {
    const coding: Coding = {
      kind: 'fixed',
      order: 4,
      residual: { method: 0, order: 3, parts: [5] },
    }
    const uneven = flacFile({ bits: 8, blocks: [{ channels: [tone(16, 8)], codings: [coding] }] })
    expect(refusal(() => decodeSound(uneven)).reason).toBe('broken')
  })

  it('is refused when what a prediction missed is more than 32 bits hold', () => {
    // From one end of 32 bits to the other is a step of nearly two to the power of 32.
    const ends = [-(2 ** 31), 2 ** 31 - 1, 0, 0]
    const coding: Coding = {
      kind: 'fixed',
      order: 1,
      residual: { method: 1, order: 0, parts: [30] },
    }
    const over = flacFile({ bits: 32, blocks: [{ channels: [ends], codings: [coding] }] })
    expect(refusal(() => decodeSound(over)).reason).toBe('broken')
  })

  it('is refused when a channel leaves its depth behind', () => {
    // Each sample is the one before and 100 more, which passes full scale after 327 of them.
    const climb = Array.from({ length: 400 }, (_, i) => 100 * i)
    const coding: Coding = { kind: 'fixed', order: 1, residual: rice(6) }
    const over = flacFile({ bits: 16, blocks: [{ channels: [climb], codings: [coding] }] })
    expect(refusal(() => decodeSound(over)).reason).toBe('broken')
  })
})

describe('what stands before the sound', () => {
  const block: Block = { channels: [tone(64, 16)], codings: [VERBATIM] }

  it.each([
    ['', 0],
    [', with ten bytes after it that end it', 16],
  ])(
    'reads past a tag of another kind in front, as long as one with a picture%s',
    (_what, foot) => {
      // The length of such a tag has seven bits in each byte, and counts neither its head nor its foot.
      const tag = joinBytes(
        big().text('ID3').raw([4, 0, foot, 1, 1, 2, 44]).done(),
        new Uint8Array(2 ** 21 + 2 ** 14 + 2 * 128 + 44 + (foot ? 10 : 0)),
      )
      const file = joinBytes(tag, flacFile({ bits: 16, blocks: [block] }))
      expect(sniffSound(file)).toBe('flac')
      expect(decodeSound(file).audio[0]).toEqual(asHeard(block.channels[0], 16))
      expect(sniffSound(file.subarray(0, 100))).toBeUndefined()
      expect(refusal(() => readSoundHeader(file.subarray(0, 100), file.length)).reason).toBe(
        'cut-off',
      )
    },
  )

  it('reads the comments that say what it is, however their names are written', () => {
    const more = [
      metadata(1, new Uint8Array(40)),
      comments(
        'title=Low bell',
        'ARTIST=Somebody',
        'Genre=Bells',
        'tempo=71,5',
        'bpm=',
        'description=Struck once,\nleft to ring',
        'COMMENT=é',
        'KEY=Bb minor',
        'no name at all',
        '=',
      ),
      metadata(6, new Uint8Array(3000)),
    ]
    expect(readSoundHeader(flacFile({ bits: 16, blocks: [block], more })).facts).toEqual({
      texts: ['Low bell', 'Bells', 'Struck once, left to ring', 'é'],
      tempo: 71.5,
      key: { root: 10, mode: 'minor' },
    })
  })

  it.each([
    ['Am', 9, 'minor'],
    ['C', 0, 'major'],
    ['F#', 6, 'major'],
    ['Cb', 11, 'major'],
    ['E♭ major', 3, 'major'],
    ['G#min', 8, 'minor'],
    ['F# Minor', 6, 'minor'],
    ['D♭ MAJOR', 1, 'major'],
    ['AMaj', 9, 'major'],
    ['c#m', 1, 'minor'],
    ['bb minor', 10, 'minor'],
    // Alone the large letter stands for major, and the small one for minor.
    ['CM', 0, 'major'],
    ['Cm', 0, 'minor'],
    // Places on the wheel of fifths, counted from A minor and C major.
    ['8A', 9, 'minor'],
    ['8B', 0, 'major'],
    ['1A', 8, 'minor'],
    ['12b', 4, 'major'],
    ['1m', 9, 'minor'],
    ['2d', 7, 'major'],
    ['10m', 0, 'minor'],
    ['12d', 5, 'major'],
  ] as const)('reads the key %s', (text, root, mode) => {
    const more = [comments(`INITIALKEY=${text}`)]
    const { facts } = readSoundHeader(flacFile({ bits: 16, blocks: [block], more }))
    expect(facts.key).toEqual({ root, mode })
  })

  it('takes no key from what is none', () => {
    for (const text of ['H', '13A', '0B', 'drums', 'Am7', 'minor', 'a', '']) {
      const more = [comments(`KEY=${text}`)]
      expect(readSoundHeader(flacFile({ bits: 16, blocks: [block], more })).facts).toEqual({})
    }
  })

  it('takes no tempo from a number that is none', () => {
    for (const text of ['1200', '20260301', '0', '12', 'fast']) {
      const more = [comments(`BPM=${text}`)]
      expect(readSoundHeader(flacFile({ bits: 16, blocks: [block], more })).facts).toEqual({})
    }
  })

  it('reads what is there of comments that claim too much', () => {
    const body = little().u32(4).text('test').u32(4_000_000_000)
    body.u32(9).text('TITLE=One').u32(4_000_000_000).text('TITLE=Two')
    const more = [metadata(4, body.done())]
    expect(readSoundHeader(flacFile({ bits: 16, blocks: [block], more })).facts).toEqual({
      texts: ['One'],
    })
  })
})
