// What is measured of one stroke. Each is made with a fault of a known size, so
// what should be found is known from its making.

import { describe, expect, it, vi } from 'vitest'

import { dying, laid, noise, RATE, shaped, thump, tone } from '../../__tests__/fixtures/made-audio'
import { letGoAfter, strokeIn } from '../stroke'
import { centsHeard, pluck, type Pluck } from './made-plucks'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

const measured = (...channels: readonly Float32Array[]) => strokeIn(channels, RATE)
const inMs = (frames: number): number => (1000 * frames) / RATE

describe('where a stroke begins', () => {
  it('is where it is struck, whatever silence or noise lies before it', () => {
    const struck = pluck({ key: 52 }, 1.5)
    for (const [before, hiss] of [
      [0.3, 0],
      [0.3, 0.002],
      [0.04, 0.004],
    ]) {
      const audio = laid(before + 1.5, [
        [before, struck],
        [0, noise(before + 1.5, hiss, 5)],
      ])
      const early = 1000 * before - inMs(measured(audio).from)
      expect(early).toBeGreaterThanOrEqual(0)
      expect(early).toBeLessThan(8)
    }
  })

  it('is the start of a recording that begins at once', () => {
    expect(measured(pluck({ key: 40 }, 1)).from).toBe(0)
    expect(measured(thump(150, 50, 0.4)).from).toBe(0)
  })

  it('is where a bow comes on, and not only where it is at its loudest', () => {
    for (const seconds of [0.4, 1]) {
      const slow = shaped(tone(2, 220, [[1, 0.5]]), (at) => Math.min(1, at / seconds))
      // 40 dB under its full level it is there after a hundredth of its climb. Nothing after that is cut.
      const begins = inMs(measured(laid(2.5, [[0.5, slow]])).from)
      expect(begins).toBeGreaterThan(490)
      expect(begins).toBeLessThan(515)
    }
  })

  it('is where a scrape or a breath begins that is soft before it is loud, and is no hiss', () => {
    const softFor = (seconds: number, underDb: number) => {
      const soft = 0.5 * 10 ** (-underDb / 20)
      return inMs(
        measured(
          laid(2, [
            [0, tone(seconds, 90, [[1, soft]])],
            [seconds, tone(2 - seconds, 90, [[1, 0.5]])],
          ]),
        ).from,
      )
    }
    for (const underDb of [12, 20, 27]) expect(softFor(0.3, underDb), String(underDb)).toBe(0)
    // Further down than 30 dB nobody hears it beside what follows.
    for (const underDb of [33, 60]) expect(softFor(0.3, underDb)).toBeGreaterThan(280)
  })
})

describe('where a stroke ends', () => {
  it('is faded where it was cut while it sounds, and left alone where it died away', () => {
    const cut = measured(pluck({ key: 52, rings: 6 }, 0.8))
    expect(cut.to).toBe(Math.round(0.8 * RATE))
    expect(inMs(cut.fade ?? 0)).toBeGreaterThan(10)
    expect(inMs(cut.fade ?? 0)).toBeLessThanOrEqual(20)
    expect(measured(pluck({ key: 52, rings: 1 }, 1.5)).fade).toBeUndefined()
    // One that was faded out by whoever recorded it is over at its end.
    const faded = shaped(pluck({ key: 52, rings: 6 }, 0.8), (at) => Math.min(1, (0.8 - at) / 0.1))
    expect(measured(faded).fade).toBeUndefined()
  })

  it('is faded where a fade was not brought to its end, and it stops with a step', () => {
    // It falls by 20 dB over its last 60 ms, and stops there.
    const falling = (at: number): number => (at < 0.74 ? 1 : 10 ** ((0.74 - at) / 0.06))
    const left = measured(shaped(pluck({ key: 52, rings: 6 }, 0.8), falling))
    expect(inMs(left.fade ?? 0)).toBeGreaterThan(10)
  })

  it('is faded where it comes to rest beside zero, which some recorders leave it at', () => {
    const struck = shaped(thump(150, 50, 0.4), (at) => Math.min(1, (0.4 - at) / 0.05))
    const beside = (constant: number) => measured(struck.map((x) => 0.6 * x + constant))
    for (const constant of [0.1, -0.02]) {
      expect(inMs(beside(constant).fade ?? 0), String(constant)).toBeGreaterThan(10)
      expect(beside(constant).restsAt).toBeCloseTo(constant, 3)
    }
    // Such a step nobody hears beside the stroke.
    for (const one of [beside(0.0005), measured(struck)]) {
      expect([one.fade, one.restsAt]).toEqual([undefined, undefined])
    }
  })

  it('rings on from where it was cut once it is 6 dB softer, and stops dead before that', () => {
    /** One tone that falls by so many dB in a second. */
    const falling = (db: number, seconds: number) =>
      measured(shaped(tone(seconds, 440, [[1, 0.4]]), (at) => 10 ** ((-db * at) / 20)))
    expect([0.25, 0.3, 0.35].map((seconds) => falling(18, seconds).ringsOn)).toEqual([
      ...[false, false, false],
    ])
    expect([0.5, 0.8, 1.5].map((seconds) => falling(18, seconds).ringsOn)).toEqual([
      ...[true, true, true],
    ])
    // A slow one takes longer for that, and one that is held never comes to it.
    expect([falling(6, 0.8), falling(6, 1.5), falling(0, 3)].map((one) => one.ringsOn)).toEqual([
      ...[false, true, false],
    ])
    // What is over by itself is not cut.
    expect(measured(pluck({ key: 52, rings: 1 }, 1.5)).ringsOn).toBeUndefined()
  })

  it('takes no more than an eighth of a short one', () => {
    const short = shaped(noise(0.04), dying(0.5))
    expect(inMs(measured(short).fade ?? 0)).toBeCloseTo(5, 0)
  })
})

describe('the note of a stroke', () => {
  it('is measured to a cent or two over its first second', () => {
    const those: readonly Pluck[] = [
      { key: 28, cents: 11 },
      { key: 40, cents: -8.5 },
      { key: 45, cents: 6, glide: 14 },
      { key: 52, cents: -31, rings: 1.5 },
      { key: 64, cents: 3, glide: 20 },
      { key: 76, cents: 24, rings: 2 },
    ]
    for (const one of those) {
      const { note } = measured(laid(2.2, [[0.1, pluck(one, 2)]]))
      const off = 100 * ((note?.value ?? 0) - one.key) - centsHeard(one)
      expect(Math.abs(off), `${one.key}`).toBeLessThan(2)
      expect(note?.sure).toBeGreaterThan(0.8)
    }
  })

  it('is none for a chord and for a hiss', () => {
    const chord = [40, 47, 52, 56].map((key): [number, Float32Array] => [0, pluck({ key }, 1.5)])
    expect(measured(laid(1.5, chord)).note?.sure ?? 0).toBeLessThan(0.6)
    expect(measured(shaped(noise(1), dying(1))).note).toBeNull()
  })

  it('is the one that it is said to be where its partials bear that out, though it hisses too much to be sure of', () => {
    for (const key of [28, 45, 64]) {
      const hissing = laid(1.3, [
        [0, pluck({ key, cents: -17 }, 1.3)],
        [0, noise(1.3, 0.2, 7)],
      ])
      const { note, asSaid: unsaid } = measured(hissing)
      expect(note?.sure ?? 0, `${key}`).toBeLessThan(0.6)
      expect(unsaid, `${key}`).toBeUndefined()
      const asSaid = (by: number): number | undefined =>
        strokeIn([hissing], RATE, { said: key + by }).asSaid
      // Names count octaves in more than one way.
      for (const by of [0, 12, -12]) {
        const off = 100 * ((asSaid(by) ?? NaN) - key)
        expect(Math.abs(off - 1200 * Math.round(off / 1200) + 17), `${key} ${by}`).toBeLessThan(2)
      }
      expect([-3, -1, 1, 5].map(asSaid).filter(Boolean), `${key}`).toEqual([])
    }
    expect(strokeIn([noise(1)], RATE, { said: 45 }).asSaid).toBeUndefined()
  })

  it('is the one that it is said to be where it lies nearly half way to another', () => {
    const asSaid = (cents: number, said: number): number | undefined => {
      const hissing = laid(1.3, [
        [0, pluck({ key: 40, cents }, 1.3)],
        [0, noise(1.3, 0.2, 7)],
      ])
      return strokeIn([hissing], RATE, { said }).asSaid
    }
    for (const cents of [-42, 42]) {
      const off = 100 * ((asSaid(cents, 40) ?? NaN) - 40)
      expect(Math.abs(off - cents), `${cents}`).toBeLessThan(3)
    }
    // From half way on it is the other.
    expect([asSaid(-36, 39), asSaid(36, 41)]).toEqual([undefined, undefined])
  })

  it('says how far it bends', () => {
    expect(Math.abs(measured(pluck({ key: 57, glide: 12 }, 1.5)).bends)).toBeLessThan(10)
    let phase = 0
    const slid = Float32Array.from({ length: RATE }, (_, i) => {
      phase += (2 * Math.PI * 220 * 2 ** (i / RATE / 12)) / RATE
      return 0.4 * Math.sin(phase)
    })
    expect(measured(slid).bends).toBeGreaterThan(30)
  })

  it('has not moved where another note that it is a partial of is taken for it half way through', () => {
    // The low one rings on longer, and the third partial of it is the other.
    const both = laid(2.5, [
      [0.1, pluck({ key: 43, rings: 9, seed: 1 }, 2.4)],
      [1.2, pluck({ key: 62, db: 15, seed: 2 }, 1.3)],
    ])
    const { note, bends } = strokeIn([both], RATE, { from: Math.round(1.196 * RATE) })
    expect(note?.value).toBeCloseTo(62, 1)
    expect(Math.abs(bends)).toBeLessThan(10)
  })
})

describe('how loud a stroke is', () => {
  it('differs by what it was made with, whatever lies around it', () => {
    const { db } = measured(pluck({ key: 52 }, 2))
    const soft = measured(laid(3, [[0.7, pluck({ key: 52, db: -9 }, 2)]]))
    expect(soft.db - db).toBeCloseTo(-9, 1)
    // It is told in steps of 5 ms, and where those lie makes for a tenth of a dB.
    const { loudestDb } = measured(pluck({ key: 52 }, 2))
    expect(Math.abs(soft.loudestDb - loudestDb + 9)).toBeLessThan(0.3)
  })

  it('is the same on one channel as on two that are alike', () => {
    const one = pluck({ key: 52 }, 2)
    expect(measured(one, one).db).toBeCloseTo(measured(one).db, 6)
  })

  it('counts the same for one that rings on and one that is damped after its first half second', () => {
    const [long, short] = [2, 0.5].map((sec) => measured(pluck({ key: 52, rings: 8 }, sec)).db)
    expect(Math.abs(long - short)).toBeLessThan(0.2)
  })
})

describe('a stroke that was let go at a second that somebody else found', () => {
  const steady = tone(1, 440, [[1, 0.3]])
  const goneAfter = (seconds: number) => {
    const audio = shaped(steady, (at) => (at < seconds ? 1 : 0))
    const stroke = measured(audio)
    return { stroke, its: letGoAfter(stroke, [audio], RATE, seconds) }
  }

  it('is as loud as what sounds of it, and not as it is with the silence after that', () => {
    const { db } = measured(steady)
    for (const seconds of [0.1, 0.2]) {
      const { stroke, its } = goneAfter(seconds)
      // Loudness is that of 0.4 seconds: a quarter of it sounds, or a half.
      expect(stroke.db - db).toBeCloseTo(10 * Math.log10(seconds / 0.4), 0)
      expect(Math.abs(its.db - db)).toBeLessThan(0.3)
    }
    const { stroke, its } = goneAfter(0.6)
    expect(its.db).toBeCloseTo(stroke.db, 6)
  })

  it('is at its level up to there, and gone soon after', () => {
    const { letGo } = goneAfter(0.2).its
    expect(letGo?.at).toBe(Math.round(0.2 * RATE))
    expect(inMs((letGo?.goneAt ?? 0) - (letGo?.at ?? 0))).toBeLessThan(60)
  })
})

describe('how long a stroke rings', () => {
  it('is told until it is 30 dB down, or over', () => {
    const { ringsSec } = measured(tone(3, 220).map((value, i) => value * dying(4)(i / RATE)))
    expect(ringsSec).toBeCloseTo(2, 1)
    expect(measured(pluck({ key: 52, rings: 20 }, 0.7)).ringsSec).toBeCloseTo(0.7, 1)
  })
})

describe('two channels that cancel each other', () => {
  const left = pluck({ key: 64 }, 1.5)

  it('are told where one of them is the other turned over', () => {
    expect(
      measured(
        left,
        left.map((value) => -0.9 * value),
      ).turned,
    ).toBe(0)
  })

  it('are told over 300 Hz alone where their lows are one', () => {
    const low = tone(1.5, 90, [[1, 0.05]])
    const over = (sign: number) => left.map((value, i) => sign * value + low[i])
    expect(measured(over(1), over(-1)).turned).toBe(300)
  })

  it('are none where they are alike, where they only differ, and where there is one', () => {
    expect(measured(left, left).turned).toBeUndefined()
    expect(measured(noise(1, 0.5, 1), noise(1, 0.5, 2)).turned).toBeUndefined()
    expect(measured(left).turned).toBeUndefined()
  })

  it('are left as they are where turning one of them over mends too little', () => {
    // Added up, a side and `share` of it turned over lose 10 log of 2 (1 + share^2) / (1 - share)^2
    // in dB: 4.5 for 0.15, and 1.9 with one turned over, 6.5 and 1.1 for 0.3.
    const beside = (share: number) =>
      measured(
        left,
        left.map((value) => -share * value),
      ).turned
    expect([beside(0.15), beside(0.3)]).toEqual([undefined, 0])
  })

  it('are measured as they are played, turned over', () => {
    const turned = measured(
      left,
      left.map((value) => -value),
    )
    expect(turned.note?.value).toBeCloseTo(64, 1)
    expect(turned.db).toBeCloseTo(measured(left).db, 1)
  })
})

describe('how far a stroke leans to one side', () => {
  const struck = pluck({ key: 64 }, 1.5)
  const by = (share: number) => struck.map((value) => share * value)

  it('is how much louder its right side is than its left, in dB', () => {
    // Half as high is 6.02 dB softer, and a quarter 12.04.
    expect(measured(struck, by(0.5)).lean).toBeCloseTo(-6.02, 2)
    expect(measured(by(0.25), struck).lean).toBeCloseTo(12.04, 2)
    expect(measured(struck, by(1)).lean).toBeCloseTo(0, 6)
    // And the same of a side that was turned over, which is played turned back.
    const turned = measured(struck, by(-0.5))
    expect(turned.turned).toBe(0)
    expect(turned.lean).toBeCloseTo(-6.02, 2)
  })

  it('counts from where it is struck, whatever one side has before that', () => {
    const bump = laid(2.5, [[0, thump(150, 50, 0.4)]])
    const [left, right] = [1, 0.5].map((share) => laid(2.5, [[1, by(share)]]))
    const both = right.map((value, i) => value + bump[i])
    const part = strokeIn([left, both], RATE, { from: RATE / 2 })
    expect(part.from).toBeGreaterThan(0.9 * RATE)
    expect(part.lean).toBeCloseTo(-6.02, 1)
  })

  it('is no more than 40 dB where a side has nothing on it, and none of one channel', () => {
    const nothing = new Float32Array(struck.length)
    expect(measured(struck, nothing).lean).toBe(-40)
    expect(measured(nothing, struck).lean).toBe(40)
    expect(measured(struck).lean).toBeUndefined()
  })
})

describe('what holds nothing', () => {
  it('is told as silent', () => {
    expect(measured(new Float32Array(RATE)).silent).toBe(true)
    expect(measured(new Float32Array(0)).silent).toBe(true)
    expect(measured(pluck({ key: 52 }, 1)).silent).toBe(false)
  })
})
