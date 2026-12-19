// What each recording of an instrument needs, worked out from figures alone:
// how far it is to be tuned and moved so that all of them are one instrument.

import { describe, expect, it } from 'vitest'

import { evened, type Measured, type MeasuredKey } from '../even'
import { type Take } from '../own'
import { heard, note } from './made-strokes'

const takesOf = (keys: readonly MeasuredKey[]): Take[] =>
  keys.flatMap(({ takes }) => takes.map(({ take }) => take))

/** How loud each is once it is put right. */
const levels = (keys: readonly MeasuredKey[]): number[] =>
  keys.flatMap(({ takes }) =>
    takes.map(({ take: { gainDb = 0 }, stroke }) => (stroke?.db ?? NaN) + gainDb),
  )

describe('the tuning of notes', () => {
  it('is brought to the key, in whatever octave it was heard', () => {
    const off = [
      [40, 8.5],
      [45, -31],
      [50, 2],
    ].map(([key, cents]) => ({ key, takes: [note(key, -20, cents)] }))
    const octave = {
      key: 57,
      takes: [heard('an octave up', { note: { value: 69.06, sure: 0.8 } })],
    }
    expect(takesOf(evened([...off, octave])).map(({ cents }) => cents)).toEqual([-8.5, 31, -2, -6])
  })

  it('goes by the others of the key where a note is not sure, and is left where none is', () => {
    const keys = evened([
      { key: 40, takes: [note(40, -20, 12), note(40, -20, 14), note(40, -20, 3, 0.4)] },
      { key: 45, takes: [note(45, -20, 9, 0.4)] },
    ])
    expect(takesOf(keys).map(({ cents }) => cents)).toEqual([-12, -14, -13, undefined])
  })

  it('goes by the note that it is said to be, where its partials bear that out and no ear is sure', () => {
    const hissing = heard('hissing', { note: { value: 45.4, sure: 0.4 }, asSaid: 57.17 })
    const keys = evened([{ key: 45, takes: [note(45, -20, 4), hissing] }])
    expect(takesOf(keys).map(({ cents }) => cents)).toEqual([-4, -17])
  })

  it('goes by no others that are as far apart as a voice is each time', () => {
    const sung = [note(57, -20, 21), note(57, -20, -9), note(57, -20, 0, 0.4)]
    const keys = evened([{ key: 57, takes: sung }])
    expect(takesOf(keys).map(({ cents }) => cents)).toEqual([-21, 9, undefined])
  })

  it('is told by the others of the key where the lines of a recording leave it open', () => {
    const open = (cents: number, line: number): Measured =>
      heard(`${cents}`, { note: { value: 60 + cents / 100, sure: 0.8, line: 60 + line / 100 } })
    const tuned = (...takes: readonly Measured[]) =>
      takesOf(evened([{ key: 60, takes }])).map(({ cents }) => cents)
    expect(tuned(open(11, 37), note(60, -20, 33))).toEqual([-37, -33])
    expect(tuned(open(11, 37), open(-5, 38))).toEqual([-37, -38])
    expect(tuned(open(-20, 1), open(-18, 2), note(60, -20, 3))).toEqual([-1, -2, -3])
    // It stays as it was read where the others are there, and where no other is on its line.
    expect(tuned(open(11, 37), note(60, -20, 14))).toEqual([-11, -14])
    expect(tuned(open(11, 37), note(60, -20, -20))).toEqual([-11, 20])
  })

  it('is to the key that a recording is brought to by the half steps that were asked for', () => {
    const at = (key: number, value: number, tune: number): MeasuredKey => ({
      ...{ key, takes: [heard(`${value}`, { note: { value, sure: 0.9 } }, { tune })] },
    })
    // One is a half step over its key and is moved down to it, and one an octave under and moved up.
    const brought = [at(40, 41.06, -1), at(45, 32.95, 12)]
    // One lies on its own key, and is to be heard elsewhere. One is moved the wrong way.
    const others = [at(50, 50.04, 7), at(55, 56, 1)]
    const cents = takesOf(evened([...brought, ...others])).map((take) => take.cents)
    expect(cents).toEqual([-6, 5, -4, undefined])
  })

  it('leaves alone what is so little that nobody hears it', () => {
    const keys = [
      { key: 40, takes: [note(40, -20, 0.9)] },
      { key: 45, takes: [note(45, -20, -1.2)] },
    ]
    expect(takesOf(evened(keys)).map(({ cents }) => cents)).toEqual([undefined, 1.2])
  })

  it('leaves alone what is another note, and what is a drum', () => {
    expect(takesOf(evened([{ key: 40, takes: [note(41, -20, 3)] }]))[0].cents).toBeUndefined()
    const [drum] = takesOf(evened([{ key: 45, drum: 'low tom', takes: [note(45, -20, 9)] }]))
    expect(drum.cents).toBeUndefined()
  })
})

describe('the levels of notes', () => {
  it('lie on one line over the keys, which goes as they go', () => {
    const line = (key: number): number => -20 - 0.1 * (key - 60)
    const off = [1.4, -2.2, 0.3, 2.4, -0.8, 0.1, -1.1]
    const keys = off.map((db, i) => ({
      key: 40 + 5 * i,
      takes: [note(40 + 5 * i, line(40 + 5 * i) + db)],
    }))
    const even = evened(keys)
    levels(even).forEach((level, i) => {
      // The line that is found goes by how hard they were struck as well.
      expect(Math.abs(level - line(40 + 5 * i)), `${40 + 5 * i}`).toBeLessThan(1)
    })
    // Within themselves they are on a line to the tenth that a gain is written with.
    const steps = levels(even)
      .slice(1)
      .map((level, i) => level - levels(even)[i])
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.11)
  })

  it('go by no steeper line than an instrument has', () => {
    const steep = [40, 45, 50, 55, 60, 64].map((key) => ({ key, takes: [note(key, key - 70)] }))
    const even = levels(evened(steep))
    expect(even[5] - even[0]).toBeCloseTo(6, 0)
  })

  it('go by none where there are few keys, which say how hard each was struck', () => {
    const few = [40, 47, 52].map((key, i) => ({ key, takes: [note(key, -22 + i)] }))
    expect(levels(evened(few))).toEqual([-21, -21, -21])
  })

  it('leave alone what is so little that nobody hears it', () => {
    const keys = [-20, -20.4, -21.2].map((db, i) => ({ key: 40 + 5 * i, takes: [note(40, db)] }))
    expect(takesOf(evened(keys)).map(({ gainDb }) => gainDb)).toEqual([-0.4, undefined, 0.8])
    const close = [-20, -20.4].map((db, i) => ({ key: 40 + 5 * i, takes: [note(40, db)] }))
    expect(takesOf(evened(close)).map(({ gainDb }) => gainDb)).toEqual([undefined, undefined])
  })

  it('are the same for takes that come in turn', () => {
    const keys = [
      { key: 45, takes: [note(45, -21), note(45, -18), note(45, -19.5)] },
      { key: 50, takes: [note(50, -20)] },
    ]
    const all = levels(evened(keys))
    expect(all).toHaveLength(4)
    expect(Math.max(...all) - Math.min(...all)).toBeLessThan(0.3)
  })

  it('stay as far apart as they were played for a soft and a hard take of one key', () => {
    const keys = [
      { key: 45, takes: [note(45, -31), note(45, -19)] },
      { key: 50, takes: [note(50, -20)] },
      { key: 55, takes: [note(55, -20.5)] },
    ]
    const even = evened(keys)
    const [soft, hard, beside] = levels(even)
    expect(hard - soft).toBeCloseTo(12, 1)
    expect(Math.abs(hard - beside)).toBeLessThan(0.3)
    const [first, second] = takesOf(even)
    // The soft one is for the strokes that are as much softer: 12 dB are 45 of 112, and half way in dB is 71.
    expect([first.strength, second.strength]).toEqual([
      [1, 71],
      [72, 127],
    ])
  })

  it('go in as many steps from soft to hard as they were played in, each with its own in turn', () => {
    const played = [-43, -11, -29, -24, -12, -43.5, -30.5, -20, -17]
    const takes = played.map((db) => heard(`${db}`, { db: db - 10, loudestDb: db }))
    const even = evened([{ key: 36, drum: 'kick', takes }])
    const strengths = takesOf(even).map(({ strength }) => strength?.join(' to '))
    // Half way from -43.3 to -29.8 dB lies 25 dB under the hardest, which is a stroke of 16 beside 112.
    const [softest, soft, middle, hard] = ['1 to 16', '17 to 40', '41 to 80', '81 to 127']
    expect(strengths).toEqual([
      ...[softest, hard, soft, middle, hard, softest, soft, middle, middle],
    ])
    // What comes in turn is as loud as the others of its step, and the steps stay as far apart as they were.
    const steps = [-53.3, -21.5, -39.8, -30.3]
    expect(levels(even).map((db) => steps.findIndex((step) => Math.abs(step - db) < 0.35))).toEqual(
      [0, 1, 2, 3, 1, 0, 2, 3, 3],
    )
  })

  it('come in turn where they are far apart and there is something at every level between them', () => {
    const takes = [-30, -27.5, -25, -22.5, -20].map((db) => heard(`${db}`, { db, loudestDb: db }))
    const even = evened([{ key: 38, drum: 'snare', takes }])
    expect(takesOf(even).map(({ strength }) => strength)).toEqual(takes.map(() => undefined))
  })

  it('are as they are asked for beside that', () => {
    const asked = { ...note(45, -24), take: { ...note(45).take, level: -3 } }
    const [take] = takesOf(
      evened([
        { key: 45, takes: [asked] },
        { key: 50, takes: [note(50)] },
      ]),
    )
    expect(take.level).toBe(-3)
    expect(take.gainDb).toBeGreaterThan(0)
  })

  it('are for the strokes that were asked for, whatever they are', () => {
    const takes = [
      { ...note(45, -31), take: { ...note(45).take, strength: [1, 90] as const } },
      { ...note(45, -19), take: { ...note(45).take, strength: [91, 127] as const } },
    ]
    const strengths = takesOf(evened([{ key: 45, takes }])).map(({ strength }) => strength)
    expect(strengths).toEqual([
      [1, 90],
      [91, 127],
    ])
  })
})

describe('how far up a key is brought', () => {
  it('is no further than leaves what else sounds in it far under the others', () => {
    // It is 12 dB softer than they are, and so is what sounds beside its note, by as much more as is said.
    const gainOf = (restDb: number | undefined, db = -32): number | undefined => {
      const others = [40, 45, 50].map((key) => ({ key, takes: [note(key)] }))
      const one = { ...note(55, db), ...(restDb !== undefined && { restDb }) }
      return takesOf(evened([...others, { key: 55, takes: [one] }]))[3].gainDb
    }
    expect([undefined, -40, -20].map((rest) => gainOf(rest))).toEqual([12, 12, 12])
    expect([-15, -10, -5].map((rest) => gainOf(rest))).toEqual([7, 2, undefined])
    // One that is louder than they are is turned down by all of it.
    expect(gainOf(-5, -14)).toBe(-6)
  })

  it('is one and the same for those that come in turn', () => {
    const others = [40, 45, 50].map((key) => ({ key, takes: [note(key)] }))
    const takes = [
      { ...note(55, -31), restDb: -12 },
      { ...note(55, -29), restDb: -40 },
    ]
    const made = evened([...others, { key: 55, takes }])
    expect(levels(made)[3]).toBeCloseTo(levels(made)[4], 1)
    expect(levels(made)[3]).toBeCloseTo(-28, 1)
  })
})

describe('the levels of drums', () => {
  it('stay as they were recorded beside each other', () => {
    const kit = [
      { key: 36, drum: 'kick', takes: [heard('kick', { db: -12 })] },
      { key: 42, drum: 'closed hat', takes: [heard('hat', { db: -30 })] },
    ]
    expect(takesOf(evened(kit)).map(({ gainDb }) => gainDb)).toEqual([undefined, undefined])
  })

  it('are one for those that come in turn', () => {
    const takes = [-31, -29, -30].map((db) => heard(`${db}`, { db, loudestDb: db + 9 }))
    expect(levels(evened([{ key: 42, drum: 'closed hat', takes }]))).toEqual([-30, -30, -30])
  })
})

describe('where a recording begins and ends', () => {
  it('is said in its frames, where it is not all of it', () => {
    const keys = [
      { key: 36, drum: 'kick', takes: [heard('late', { from: 1014 })] },
      { key: 38, drum: 'snare', takes: [heard('whole', { fade: 882 })] },
      {
        key: 42,
        drum: 'hat',
        takes: [heard('part', { from: 100, to: 9000 }, { from: 90, to: 9000 })],
      },
      { key: 46, drum: 'open hat', takes: [heard('turned', { turned: 300 })] },
    ]
    expect(takesOf(evened(keys)).map(({ name: _, sound: __, ...its }) => its)).toEqual([
      { from: 1014 },
      { fade: 882 },
      { from: 100, to: 9000 },
      { turned: 300 },
    ])
  })
})

describe('an instrument that is changed', () => {
  const before = [
    { key: 45, takes: [note(45, -26)] },
    { key: 50, takes: [note(50, -20)] },
    { key: 55, takes: [note(55, -21)] },
  ]

  it('has what is new brought to what is there, which stays as it is', () => {
    const made = evened(before)
    const kept = made.map((key) => ({
      ...key,
      takes: key.takes.map((one) => ({ ...one, stays: true })),
    }))
    const added = { key: 60, takes: [note(60, -12, 7)] }
    const changed = evened([...kept, added])
    expect(takesOf(changed.slice(0, 3))).toEqual(takesOf(made))
    expect(Math.abs(levels(changed)[3] - levels(changed)[2])).toBeLessThan(0.3)
    expect(takesOf(changed)[3].cents).toBe(-7)
  })

  it('leaves what somebody wrote into it by hand, whatever is measured now', () => {
    const own: Take = { sound: 'lib:50', name: '50', from: 90, cents: 12, gainDb: -7 }
    const byHand = { ...note(50, -20, 4), take: own, stays: true }
    const added = { key: 60, takes: [note(60, -12)] }
    const [take] = takesOf(evened([{ key: 50, takes: [byHand] }, added]))
    expect(take).toEqual(own)
  })

  it('is put in tune where it was another note than its key, and is moved there now', () => {
    const moved: Measured = {
      ...heard('41', { note: { value: 41.06, sure: 0.9 } }, { tune: -1 }),
      ...{ stays: true, moved: true },
    }
    const byHand: Measured = { ...moved, take: { ...moved.take, cents: 3 } }
    const asBefore: Measured = { ...moved, moved: false }
    const keys = [moved, byHand, asBefore].map((one) => ({ key: 40, takes: [one] }))
    expect(takesOf(evened(keys)).map(({ cents }) => cents)).toEqual([-6, 3, undefined])
  })

  it('leaves one alone whose recording is away', () => {
    const away: Measured = {
      take: { sound: 'lib:away', name: 'away', cents: 4, gainDb: -2 },
      stays: true,
    }
    const [take] = takesOf(evened([{ key: 45, takes: [away] }, before[1]]))
    expect(take).toEqual(away.take)
  })
})
