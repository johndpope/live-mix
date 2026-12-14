// The two checksums, held to the values that their definitions are published
// with. The other tests of archives rest on them: their writers use them too.

import { describe, expect, it } from 'vitest'

import { Crc, crc32 } from '../library/unpack/crc'

const DIGITS = new TextEncoder().encode('123456789')

describe('a checksum', () => {
  it('is the one that its definition gives for nine digits', () => {
    expect(crc32(DIGITS)).toBe(0xcbf43926)
    expect([...new Crc(32).add(DIGITS).digest()]).toEqual([0x26, 0x39, 0xf4, 0xcb])
    // 0x995dc9bbdf1939fa, the smallest byte first.
    expect([...new Crc(64).add(DIGITS).digest()]).toEqual([
      0xfa, 0x39, 0x19, 0xdf, 0xbb, 0xc9, 0x5d, 0x99,
    ])
  })

  it('is the same whatever the pieces that the bytes come in', () => {
    for (const bits of [32, 64] as const) {
      const whole = new Crc(bits).add(DIGITS).digest()
      for (let at = 0; at <= DIGITS.length; at += 1) {
        const inTwo = new Crc(bits).add(DIGITS.subarray(0, at)).add(DIGITS.subarray(at))
        expect(inTwo.digest()).toEqual(whole)
      }
    }
  })
})
