import { describe, expect, it, vi } from 'vitest'

import { Fft } from '../fft'
import { PairedFft } from '../paired-fft'

/** Samples of plain noise, from -1 to 1. */
function noise(size: number, seed: number): Float32Array {
  let state = seed
  return Float32Array.from({ length: size }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0
    return state / 2 ** 31
  })
}

const windowOf = (size: number): Float64Array =>
  Float64Array.from({ length: size }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / size) ** 2)

/** What `Fft` makes of two sides, seen through a window from one of their samples on. */
function byFft(
  size: number,
  sides: readonly [Float32Array, Float32Array],
  window: Float64Array,
  from = 0,
): readonly [re: Float64Array, im: Float64Array] {
  const [re, im] = sides.map((side) =>
    Float64Array.from({ length: size }, (_, i) =>
      i < window.length ? (side[from + i] ?? 0) * window[i] : 0,
    ),
  )
  new Fft(size).forward(re, im)
  return [re, im]
}

/** At how many places two rows are not the same number. */
const differs = (one: Float64Array, other: Float64Array): number =>
  one.reduce((count, value, i) => count + (value === other[i] ? 0 : 1), 0)

/** At how many places a transform is not what `Fft` comes to. */
function wrongIn(
  fft: PairedFft,
  sides: readonly [Float32Array, Float32Array],
  window: Float64Array,
  from = 0,
): number {
  fft.take(0, sides[0], from)
  fft.take(1, sides[1], from)
  fft.forward()
  const [re, im] = byFft(fft.size, sides, window, from)
  return differs(re, fft.re) + differs(im, fft.im)
}

const sizes = [8, 16, 32, 64, 128, 512, 1024, 2048, 4096, 32_768, 131_072]

describe('PairedFft', () => {
  it.each(sizes)('is the transform of `Fft`, to the last bit, for %i points', (size) => {
    const sides = [noise(size, 3), noise(size, 5)] as const
    // Windows as long as the transform, a little shorter, half as long, and shorter than that.
    for (const long of [size, size - 3, size / 2, Math.round(0.37 * size)]) {
      const fft = new PairedFft(size, windowOf(long))
      expect(wrongIn(fft, sides, windowOf(long))).toBe(0)
      // Once more in the memory that the first one was in.
      expect(wrongIn(fft, [sides[1], sides[0]], windowOf(long))).toBe(0)
    }
  })

  it.each(sizes)('has the power of both sides in each of its bins, for %i points', (size) => {
    const window = windowOf(size)
    const sides = [noise(size, 7), noise(size, 11)] as const
    const fft = new PairedFft(size, window)
    expect(wrongIn(fft, sides, window)).toBe(0)
    const [re, im] = byFft(size, sides, window)
    const powerOf = (bin: number): number => {
      const other = (size - bin) % size
      const both =
        re[bin] * re[bin] + im[bin] * im[bin] + re[other] * re[other] + im[other] * im[other]
      return bin === 0 ? 2 * 0.3 * (re[0] * re[0] + im[0] * im[0]) : both * 0.3
    }
    for (const bins of [1, 2, 3, size / 2, size / 2 + 1]) {
      const power = fft.powers(bins, 0.3)
      expect(power).toHaveLength(bins)
      expect(
        differs(
          Float64Array.from({ length: bins }, (_, bin) => powerOf(bin)),
          power,
        ),
      ).toBe(0)
    }
  })

  it('is silent before the first sample and after the last one', () => {
    const window = windowOf(64)
    const fft = new PairedFft(64, window)
    const sides = [noise(100, 3), noise(100, 5)] as const
    for (const from of [-80, -64, -63, -10, 0, 30, 37, 99, 100, 400]) {
      expect(wrongIn(fft, sides, window, from)).toBe(0)
    }
    // A side of a few samples leaves nothing of what was there before it.
    const few = [sides[0].subarray(0, 5), new Float32Array(0)] as const
    expect(wrongIn(fft, few, window)).toBe(0)
  })

  it('goes on with another window, and leaves nothing of the last one', () => {
    const sides = [noise(256, 3), noise(256, 5)] as const
    const fft = new PairedFft(256, windowOf(128))
    for (const long of [100, 128, 7, 0, 90]) {
      fft.lookThrough(windowOf(long))
      expect(wrongIn(fft, sides, windowOf(long))).toBe(0)
    }
    expect(() => {
      fft.lookThrough(windowOf(129))
    }).toThrow('a window of 129 samples is too long here')
  })

  it('has no power where nothing sounds, and needs no transform for it', () => {
    const fft = new PairedFft(64, windowOf(64))
    expect(wrongIn(fft, [noise(64, 3), noise(64, 5)], windowOf(64))).toBe(0)
    expect(Math.min(...fft.powers(20, 1))).toBeGreaterThan(0)
    expect(fft.silence(20)).toEqual(new Float64Array(20))
  })

  it('leaves as many bytes of its memory alone as it is asked to', () => {
    const window = windowOf(1024)
    const fft = new PairedFft(1024, window, 100_000)
    const free = new Uint8Array(fft.memory.buffer, fft.free, 100_000).fill(170)
    expect(wrongIn(fft, [noise(1024, 3), noise(1024, 5)], window)).toBe(0)
    const power = fft.powers(513, 1)
    expect(power.byteOffset).toBe(fft.powersAt)
    expect(free.every((value) => value === 170)).toBe(true)
  })

  it('is compiled in pieces of less than 4 KB', () => {
    const compiled = vi.spyOn(WebAssembly, 'Module')
    // No other test here takes this size, so none of its pieces is there already.
    expect(new PairedFft(262_144, windowOf(64)).size).toBe(262_144)
    const bytes = compiled.mock.calls.map(([code]) => code.byteLength)
    compiled.mockRestore()
    expect(bytes.length).toBeGreaterThan(1)
    expect(Math.max(...bytes)).toBeLessThan(4096)
  })

  it('refuses a size that is no power of two or too small, and a window that is longer', () => {
    expect(() => new PairedFft(12, windowOf(12))).toThrow('no transform of 12 points')
    expect(() => new PairedFft(4, windowOf(4))).toThrow('no transform of 4 points')
    expect(() => new PairedFft(16, windowOf(17))).toThrow('16 points for 17 samples')
  })
})
