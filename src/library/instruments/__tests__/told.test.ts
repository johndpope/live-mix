// What is said of an instrument that was put together. Each of these begins with
// figures, so that a sentence is held to what was worked out and not to itself.

import { describe, expect, it } from 'vitest'

import { evened, type Measured, type MeasuredKey } from '../even'
import { told } from '../told'
import { heard, note, RATE } from './made-strokes'

/** What is said of keys once they are put right. */
const saidOf = (asked: readonly MeasuredKey[]) => told(evened(asked), asked)
const keysOf = (...keys: readonly (readonly [key: number, ...takes: Measured[]])[]) =>
  keys.map(([key, ...takes]): MeasuredKey => ({ key, takes }))
const drumsOf = (drums: Readonly<Record<string, readonly Measured[]>>): MeasuredKey[] =>
  Object.entries(drums).map(([drum, takes], i) => ({ key: 36 + i, drum, takes }))

describe('what was put right', () => {
  it('is the tuning and the levels of notes, each from the least to the most', () => {
    const { right } = saidOf(
      keysOf(
        [40, note(40, -20, 8.5)],
        [43, note(43, -22, -6)],
        [46, note(46, -20)],
        [49, note(49, -17.5)],
      ),
    )
    expect(right).toEqual([
      '2 of its 4 recordings are tuned, by -8.5 to 6 cents.',
      '2 of its 4 recordings are brought to the level of the others, by -2.5 to 2 dB.',
    ])
    expect(saidOf(keysOf([40, note(40, -20, 3)], [45, note(45)])).right).toEqual([
      '1 of its 2 recordings is tuned, by -3 cents.',
    ])
    expect(saidOf(keysOf([40, note(40, -20, 3)])).right).toEqual([
      'Its one recording is tuned, by -3 cents.',
    ])
    expect(saidOf(keysOf([40, note(40)], [45, note(45)])).right).toEqual([])
    // It was brought to the level of others that were taken away since.
    const left = { ...heard('left', {}, { gainDb: -0.4 }), stays: true }
    expect(saidOf(keysOf([40, left])).right).toEqual([
      'Its one recording is as loud as it was beside others, by -0.4 dB.',
    ])
  })

  it('counts a recording once that lies on two keys, and the strokes of one that holds several', () => {
    const low = { value: 40.07, sure: 1 }
    const off = heard('low', { note: low })
    expect(saidOf(keysOf([40, off], [41, note(41)], [52, off])).right).toEqual([
      '1 of its 2 recordings is tuned, by -7 cents.',
    ])
    expect(saidOf(keysOf([40, off], [52, off])).right).toEqual([
      'Its one recording is tuned, by -7 cents.',
    ])
    const strokes = [40, 45, 50].map((key, i) => {
      const from = (1 + i) * RATE
      return heard(
        `take at ${1 + i} s`,
        { from, note: { value: key + 0.05 * i, sure: 1 } },
        { sound: 'lib:take', from },
      )
    })
    expect(saidOf(keysOf(...strokes.map((one, i) => [40 + 5 * i, one] as const))).right).toEqual([
      '2 of its 3 strokes are tuned, by -10 to -5 cents.',
    ])
    const above = strokes.map((one, i) => [28 + 5 * i, one] as const)
    expect(saidOf(keysOf(...above)).weak[0]).toMatch(/^3 of its 3 strokes are heard an octave over/)
  })

  it('is what a drum plays in turn, and never how loud one drum is beside another', () => {
    const { right } = saidOf(
      drumsOf({
        kick: [heard('kick', { db: -9 })],
        snare: [heard('one', { db: -12 }), heard('two', { db: -13 })],
        'closed hat': [heard('a', { db: -30 }), heard('b', { db: -30 })],
      }),
    )
    expect(right).toEqual([
      'What comes in turn on snare is brought to one level, by -0.5 to 0.5 dB.',
    ])
  })

  it('is what lies before a stroke, and an end that was cut', () => {
    const late = (name: string, ms: number) => heard(name, { from: Math.round((RATE * ms) / 1000) })
    const cut = (name: string) => heard(name, { fade: 882 })
    expect(saidOf(drumsOf({ kick: [late('late', 23)], snare: [cut('short')] })).right).toEqual([
      '23 ms of silence before "late" is left out.',
      '"short" stops while it still sounds, so its end is faded.',
    ])
    const many = [30, 12, 8, 7, 60, 5].map((ms, i) => late(`late ${i}`, ms))
    expect(saidOf(drumsOf({ kick: many, snare: [cut('a'), cut('b')] })).right).toEqual([
      'Silence before the stroke is left out: 60 ms of "late 4", 30 ms of "late 0", 12 ms of "late 1", 8 ms of "late 2" and 2 more.',
      '"a" and "b" stop while they still sound, so their ends are faded.',
    ])
    // One that comes to rest beside zero does not sound any more, and ends with a step.
    const beside = heard('beside', { fade: 882, restsAt: 0.02 })
    expect(saidOf(drumsOf({ kick: [beside], snare: [cut('a')] })).right).toEqual([
      '"a" stops while it still sounds, so its end is faded.',
      '"beside" does not come to rest at zero, so its end is faded.',
    ])
    // A part of a recording was cut where it was asked for.
    const part = heard('part', { from: 900, to: 5000, fade: 80 }, { from: 0, to: 5000 })
    expect(saidOf(drumsOf({ kick: [part] })).right).toEqual([])
    // And one that was asked for from a place on: what came before that need not have been silent.
    const rest = heard('take at 0.6 s', { from: 26_460, fade: 80 }, { from: 26_460 })
    expect(saidOf(drumsOf({ kick: [rest] })).right).toEqual([
      '"take at 0.6 s" stops while it still sounds, so its end is faded.',
    ])
  })

  it('is a side that is turned over, and a soft take beside a hard one', () => {
    const asked = keysOf(
      [40, heard('soft', { loudestDb: -30, db: -36 }), heard('hard', { loudestDb: -18, db: -24 })],
      [45, heard('wide', { turned: 300, db: -24 }), heard('wider', { turned: 0, db: -24 })],
    )
    expect(saidOf(asked).right).toEqual([
      'The two sides of "wide" and "wider" cancel each other, so one of them is played turned over.',
      'On E2 the softer recordings are for soft strokes and the harder ones for hard strokes, 12 dB apart as they were played. With "strength":[1,127] on each they are played in turn.',
    ])
  })
})

describe('how loud the drums of a kit are', () => {
  /** Drums on the keys that they have in every kit. */
  const kit = (drums: Readonly<Record<string, readonly Measured[]>>) => {
    const keys: Readonly<Record<string, number>> = { kick: 36, snare: 38, clap: 39, tom: 45 }
    return drumsOf(drums).map((own) => ({ ...own, key: keys[own.drum ?? ''] ?? 42 }))
  }

  it('is told beside the kick, with what was asked for and what was put right', () => {
    const drums = {
      snare: [heard('one', { db: -12 }, { level: 2 }), heard('two', { db: -13 }, { level: 2 })],
      kick: [heard('kick', { db: -9 })],
      'closed hat': [
        heard('soft', { db: -40, loudestDb: -30 }),
        heard('hard', { db: -30, loudestDb: -20 }, { level: -1.5 }),
      ],
    }
    // The two of the snare come to -12.5 dB. Of a soft and a hard one the hard one counts.
    expect(saidOf(kit(drums)).levels).toMatch(
      /^Beside the kick, as loud as the ear has them: snare -1\.5 dB, closed hat -22\.5 dB\. A "level" counts /,
    )
  })

  it('is told of a drum that another one ends as it is heard until then as well', () => {
    const stops = { 'closed hat': ['open hat', 'clap'] }
    const levelsOf = (drums: Readonly<Record<string, readonly Measured[]>>) => {
      const asked = kit(drums)
      return told(evened(asked), asked, { stops }).levels
    }
    const drums = {
      ...{ kick: [heard('kick', { db: -9 })], 'closed hat': [heard('c', { db: -20 })] },
      'open hat': [heard('o', { db: -15, soonDb: -19.4 })],
      // One that is over before that is as loud as it was.
      clap: [heard('p', { db: -12, soonDb: -12.4 })],
    }
    expect(levelsOf(drums)).toBe(
      'Beside the kick, as loud as the ear has them: closed hat -11 dB, open hat -6 dB (-10.4 dB where it is ended after 0.15 s), clap -3 dB.',
    )
    const asked = { ...drums, 'open hat': [heard('o', { db: -15, soonDb: -19.4 }, { level: 4 })] }
    expect(levelsOf(asked)).toBe(
      'Beside the kick, as loud as the ear has them: closed hat -11 dB, open hat -2 dB (-6.4 dB where it is ended after 0.15 s), clap -3 dB. A "level" counts from the recording, so what is missing is added to the one that a drum has.',
    )
    // Without anything that ends it there is nothing to say of that.
    expect(saidOf(kit(drums)).levels).not.toContain('ended')
  })

  it('is told beside the loudest where there is no kick, and not of one alone', () => {
    const [clap, tom] = [[heard('c', { db: -14 })], [heard('t', { db: -10 })]]
    expect(saidOf(kit({ clap, tom })).levels).toBe(
      'Beside the tom, as loud as the ear has them: clap -4 dB.',
    )
    expect(saidOf(kit({ clap })).levels).toBeUndefined()
    expect(saidOf(keysOf([40, note(40)], [45, note(45)])).levels).toBeUndefined()
  })
})

describe('the note of a kick', () => {
  const kicks = (...takes: readonly Measured[]) => saidOf(drumsOf({ kick: takes })).note
  const at = (value: number, tune?: number, sure = 0.9) =>
    heard(`${value}`, { note: { value, sure } }, { ...(tune !== undefined && { tune }) })

  it('is told with how far off it is, and with the tuning that puts it there', () => {
    expect(kicks(at(31.22))).toBe(
      'The kick is heard as G1, 22 cents over it: "tune": -0.22 puts it there.',
    )
    // What was asked for moves it, and what is told is what it is to be then.
    expect(kicks(at(31.22, 2))).toBe(
      'The kick is heard as A1, 22 cents over it: "tune": 1.78 puts it there.',
    )
    expect(kicks(at(28.7, -1))).toBe(
      'The kick is heard as E1, 30 cents under it: "tune": -0.7 puts it there.',
    )
    expect(kicks(at(33.03))).toBe('The kick is heard as A1.')
  })

  it('is told of several that are one drum, and not where nobody can tell it', () => {
    expect(kicks(at(31.2), at(31.3), at(31.25))).toBe(
      'The kick is heard as G1, 25 cents over it: "tune": -0.25 puts it there.',
    )
    expect(kicks(at(31.2), at(33))).toBeUndefined()
    expect(kicks(at(31.2, 0, 0.4))).toBeUndefined()
    expect(saidOf(drumsOf({ snare: [at(55.2)] })).note).toBe(
      'The snare is heard as G3, 20 cents over it: "tune": -0.2 puts it there.',
    )
    expect(saidOf(keysOf([40, note(40)])).note).toBeUndefined()
  })
})

describe('what is weak', () => {
  it('is a drum that has one recording alone', () => {
    const one = (name: string) => [heard(name, {})]
    const { weak } = saidOf(
      drumsOf({ ...{ kick: one('k'), snare: [...one('s'), ...one('t')], clap: one('c') } }),
    )
    expect(weak).toEqual([
      'kick and clap have one recording each, so every stroke of them is the same. A list of recordings is taken in turn.',
    ])
    // The same one twice is no other one. Two parts of a recording are two.
    const twice = [...one('s'), heard('s', {}, { level: -3 })]
    const parts = [heard('p', {}, { to: 900 }), heard('p', { from: 900 }, { from: 900 })]
    expect(saidOf(drumsOf({ snare: twice, clap: parts })).weak).toEqual([
      'snare has one recording, so every stroke of it is the same. A list of recordings is taken in turn.',
    ])
    // At another tuning it is another one, which is how one hat is made into three.
    const three = [-0.3, 0, 0.3].map((tune) => heard('h', {}, { tune }))
    expect(saidOf(drumsOf({ hat: three })).weak).toEqual([])
    expect(saidOf(keysOf([45, note(45), note(45)])).weak).toEqual([
      expect.stringMatching(/^It is one recording, so every note of it is the same one/),
    ])
  })

  /** A note that is cut while it sounds: it can have been held until then, where it does not ring on. */
  const cut = (key: number, ringsSec: number, ringsOn = false) =>
    heard(`${key}`, {
      ...{ ringsSec, to: ringsSec * RATE, ringsOn, ...(!ringsOn && { held: true }) },
      note: { value: key, sure: 1 },
    })

  it('is a key whose recording is cut before it is softer, with how long it is and what mends it', () => {
    const mends = (it: string, they: string) =>
      `and a longer note stops dead there. ${they} would ring on from an end that is 6 dB softer, or under a name that says what is struck or plucked, such as "evening guitar". Write ${it} short, or take a longer part of ${it}, or none: the keys beside ${it} play the note then.`
    const long = [40, note(40)] as const
    expect(saidOf(keysOf(long, [45, cut(45, 0.3), cut(45, 1.4, true)])).weak).toEqual([
      `A2 (0.3 s) is cut while it sounds, ${mends('it', 'It')}`,
    ])
    expect(saidOf(keysOf(long, [45, cut(45, 0.3)], [50, cut(50, 0.25)])).weak).toEqual([
      `A2 (0.3 s) and D3 (0.25 s) are cut while they sound, ${mends('them', 'They')}`,
    ])
    // Nothing else is there to play it.
    expect(saidOf(keysOf([45, cut(45, 0.3)])).weak[0]).toMatch(
      / Write it short, or take a longer part of it\.$/,
    )
    // A drum ends where it is cut.
    expect(saidOf(drumsOf({ snare: [cut(45, 0.3), cut(45, 0.2)] })).weak).toEqual([
      expect.stringMatching(/^snare has one recording/),
    ])
  })

  it('is no such key where it is known to be struck, unless nothing can be told from its recording', () => {
    const weakOf = (one: Measured) => {
      const asked = keysOf([40, note(40)], [45, one])
      return told(evened(asked), asked, { isStruck: true }).weak
    }
    expect(weakOf(cut(45, 0.3))).toEqual([])
    const tooShort = heard('45', {
      ...{ ringsSec: 0.1, to: 0.1 * RATE, ringsOn: false },
      note: { value: 45, sure: 1 },
    })
    expect(weakOf(tooShort)).toEqual([
      expect.stringMatching(/^A2 \(0\.1 s\) is cut while it sounds/),
    ])
  })

  it('is no such key where a bow came off its string: what is cut after that is the room', () => {
    const bowed = heard('45', {
      ...{ ringsSec: 3, to: 3 * RATE, ringsOn: false },
      ...{
        letGo: { at: 2 * RATE, goneAt: 2.2 * RATE, ringsOn: false },
        note: { value: 45, sure: 1 },
      },
    })
    const asked = keysOf([40, note(40)], [45, bowed])
    expect(told(evened(asked), asked, { isHeld: true }).weak).toEqual([])
    // Nobody knows of what kind this one is.
    expect(told(evened(asked), asked).weak).toEqual([
      expect.stringMatching(/^A2 \(3 s\) is cut while it sounds/),
    ])
  })

  it('is told once where it was stopped while it rang, whatever is cut after that', () => {
    const stopped = heard('45', {
      ...{ ringsSec: 0.6, to: 0.6 * RATE, ringsOn: false },
      ...{
        letGo: { at: 0.35 * RATE, goneAt: 0.5 * RATE, ringsOn: true },
        note: { value: 45, sure: 1 },
      },
    })
    expect(saidOf(keysOf([40, note(40)], [45, stopped, cut(45, 0.3)])).weak).toEqual([
      'On A2 (0.35 s) the note was stopped while it rang, and a longer one is over there. Write it short, or hold it longer in another recording.',
    ])
  })

  it('is a note that rings far shorter than those beside it', () => {
    const weakOf = (...rings: readonly number[]) => {
      const takes = rings.map((ringsSec, i) =>
        heard(`${i}`, { ringsSec, note: { value: 40 + 3 * i, sure: 1 } }),
      )
      return saidOf(keysOf(...takes.map((one, i) => [40 + 3 * i, one, one] as const))).weak
    }
    expect(weakOf(4.2, 4, 1.8, 3.9, 3.6)).toEqual(['Bb2 rings 1.8 s, and the keys beside it 4 s.'])
    expect(weakOf(4, 4, 1, 4, 4, 1, 4, 4, 1, 4, 4, 1, 4, 4)).toEqual([
      'Bb2 rings 1 s, and the keys beside it 4 s.',
      'G3 rings 1 s, and the keys beside it 4 s.',
      'E4 rings 1 s, and the keys beside it 4 s.',
      '1 more key rings as much shorter than those beside it.',
    ])
  })

  it('is no note that was cut while it rings, since it rings on from there', () => {
    const ringing = (key: number, ringsSec: number, cutAfter?: number) =>
      heard(`${key} for ${ringsSec}`, {
        ...{ ringsSec, note: { value: key, sure: 1 } },
        ...(cutAfter !== undefined && { ringsOn: true, to: cutAfter * RATE }),
      })
    const strings = [40, 43, 49, 52].map((key) => [key, ringing(key, 4)] as const)
    expect(saidOf(keysOf(...strings, [46, ringing(46, 0.6, 0.6)])).weak).toEqual([])
    expect(saidOf(keysOf(...strings, [46, ringing(46, 0.6, 0.6), ringing(46, 4)])).weak).toEqual([])
    // One that had died away before it was cut is as short as it is.
    expect(saidOf(keysOf(...strings, [55, ringing(55, 0.6, 1.9)])).weak).toEqual([
      'G3 rings 0.6 s, and the keys beside it 4 s.',
    ])
  })

  it('is a recording that rings far shorter than what comes in turn with it', () => {
    const ringing = (name: string, ringsSec: number, strength?: readonly [number, number]) =>
      heard(name, { ringsSec, note: { value: 45, sure: 1 } }, { ...(strength && { strength }) })
    const weakOf = (...takes: Measured[]) => saidOf(keysOf([45, ...takes])).weak
    expect(weakOf(ringing('a', 4.2), ringing('b', 0.9), ringing('c', 3.8))).toEqual([
      'On A2 "b" rings 0.9 s, and what comes in turn with it 4.2 s.',
    ])
    expect(weakOf(ringing('a', 0.4), ringing('b', 0.8))).toEqual([])
    // A soft one and a hard one do not come in turn.
    expect(weakOf(ringing('soft', 1, [1, 60]), ringing('hard', 4, [61, 127]))).toEqual([])
  })

  it('is a note that is not sure, and one that is another than its key', () => {
    const { weak } = saidOf(
      keysOf(
        [40, note(40), note(40)],
        [45, note(46, -20, 4), note(45)],
        [50, note(50, -20, 0, 0.3)],
      ),
    )
    expect(weak).toEqual([
      '"46 at -20" on A2 was heard as Bb2. Put it there, or give it "tune": -1.',
      'No sure note was heard in "50 at -20" on D3, so it is played as it was recorded. "tune" moves it where it is off.',
    ])
    const two = [note(40, -20, 0, 0.3), note(45, -20, 0, 0.3)].map((one, i) => [40 + 5 * i, one])
    expect(saidOf(keysOf(...(two as [number, Measured][]))).weak).toEqual([
      'No sure note was heard in "40 at -20" on E2 and "45 at -20" on A2, so they are played as they were recorded. "tune" moves one where it is off.',
    ])
    // One is tuned as the others of its string are, and one that its partials tell needs no word.
    const strung = [note(40, -20, 12), note(40, -20, 0, 0.3)] as const
    const hissing = heard('hissing', { asSaid: 45.17 })
    expect(saidOf(keysOf([40, ...strung], [45, hissing])).weak).toEqual([
      'No sure note was heard in "40 at -20" on E2, so it is tuned as the others on its key are. "tune" moves it where it is off.',
    ])
    expect(
      saidOf(keysOf([40, ...strung], [45, note(45, -20, 9), note(45, -30, 0, 0.3)])).weak,
    ).toEqual([
      'No sure note was heard in "40 at -20" on E2 and "45 at -30" on A2, so they are tuned as the others on their keys are. "tune" moves one where it is off.',
    ])
    // One that was given the half steps that are told of is where it belongs.
    const moved = heard('a step over', { note: { value: 46, sure: 0.9 } }, { tune: -1 })
    expect(saidOf(keysOf([40, note(40)], [45, moved])).weak).toEqual([])
    // No tuning goes further than two octaves.
    const far = [37, 35].map((key) => saidOf(keysOf([60, note(key)], [64, note(64)])).weak)
    expect(far).toEqual([
      ['"37 at -20" on C4 was heard as C#2. Put it there, or give it "tune": 23.'],
      ['"35 at -20" on C4 was heard as B1. Put it there.'],
    ])
  })

  it('is what sounds an octave from its keys, where most of it does', () => {
    const above = (key: number): [number, Measured] => [key, note(key + 12)]
    expect(saidOf(keysOf(above(45), above(50), [40, note(40, -20, 0, 0.3)])).weak).toEqual([
      '2 of its 3 recordings are heard an octave over their keys, such as A3 on A2, so a part sounds as far from what it says. A plain list of them as "notes" puts each where it is heard.',
      expect.stringMatching(/^No sure note was heard in "40 at -20" on E2/),
    ])
    // One alone can be heard wrong.
    expect(saidOf(keysOf(above(45), [50, note(50)], [55, note(55)])).weak).toEqual([])
    // And what was brought down by an octave sounds as it is written.
    const down = (key: number): [number, Measured] => [
      key,
      heard(`${key}`, { note: { value: key + 12, sure: 0.9 } }, { tune: -12 }),
    ]
    expect(saidOf(keysOf(down(45), down(50))).weak).toEqual([])
  })

  it('is a stroke that is far softer than the others, and keys that lie far apart', () => {
    const { weak } = saidOf(
      keysOf(
        ...[40, 45, 50, 64, 69].map((key) => {
          const one = note(key, key === 45 ? -29 : -20)
          return [key, one, one] as const
        }),
      ),
    )
    expect(weak).toEqual([
      'A2 was struck 9 dB softer than the others, so its noise comes up by as much.',
      'There is no recording between D3 and E4, so the notes from G3 to B3 are played 5 half steps or more away from the nearest one, and are less like it. One more recording helps the most at A3.',
    ])
    const far = saidOf(
      keysOf(...[40, 50, 60, 61, 84].map((key) => [key, note(key), note(key)] as const)),
    )
    expect(far.weak).toEqual([
      'There is no recording between E2 and D3, and between D3 and C4, and between C#4 and C6, so A2, G3 and the notes from F#4 to G5 are played 5 half steps or more away from the nearest one, and are less like it. One more recording helps the most at C#5.',
    ])
    expect(
      saidOf(keysOf(...[45, 55].map((key) => [key, note(key), note(key)] as const))).weak,
    ).toEqual([
      'There is no recording between A2 and G3, so D3 is played 5 half steps or more away from the nearest one, and is less like it. One more recording helps the most at D3.',
    ])
  })

  it('is an instrument that is one recording', () => {
    expect(saidOf(keysOf([60, note(60)])).weak).toEqual([
      'It is one recording, so every note of it is the same one, higher or lower. A list on a key is taken in turn.',
    ])
  })

  it('is one that is away, which is told by its name', () => {
    const away = { ...note(45), stroke: undefined, stays: true }
    const { weak } = saidOf(keysOf([40, note(40), note(40)], [45, away]))
    // Whoever asks for it later is told the same, and by then it can be back.
    expect(weak).toEqual([
      '"45 at -20" was away when this was made, so it was not measured and is as it was before.',
    ])
    // One that lies on two keys is named once.
    const both = saidOf(keysOf([40, note(40), note(40)], [45, away], [46, away], [50, away]))
    expect(both.weak).toEqual(weak)
    const lent = { ...note(50), stroke: undefined, stays: true }
    expect(saidOf(keysOf([40, note(40), note(40)], [45, away], [50, lent])).weak).toEqual([
      '"45 at -20" and "50 at -20" were away when this was made, so they were not measured and are as they were before.',
    ])
  })

  it('is a key whose strokes have the notes before them in them, all of them', () => {
    const over = (key: number, rung = true) => ({
      ...note(key),
      take: { ...note(key).take, ...(rung && { rung }) },
    })
    const weakOf = (...keys: readonly (readonly [number, ...Measured[]])[]) =>
      saidOf(keysOf(...keys)).weak
    expect(weakOf([40, note(40)], [45, over(45), over(45, false)])).toEqual([])
    expect(weakOf([40, note(40)], [45, over(45)])).toEqual([
      'On A2 the notes before still sound, softer: it was never struck alone.',
    ])
    expect(weakOf([40, over(40)], [45, over(45), over(45)])).toEqual([
      'On E2 and A2 the notes before still sound, softer: they were never struck alone.',
    ])
    // While an instrument is made it is known how loud they are, and the loudest one of a key counts.
    const by = (key: number, restDb: number) => ({ ...over(key), restDb })
    expect(weakOf([40, note(40)], [45, by(45, -12.4)])).toEqual([
      'On A2 (12 dB under it) another note still sounds: it was never struck alone, so what is played on it has notes in it that nobody wrote. Struck by itself in another recording, it would be clean.',
    ])
    expect(weakOf([40, by(40, -4)], [45, by(45, -18), by(45, -15)], [50, note(50)])).toEqual([
      'On E2 (4 dB under it) and A2 (15 dB) another note still sounds: they were never struck alone, so what is played on them has notes in it that nobody wrote. Struck by itself in another recording, each would be clean.',
    ])
  })

  it('is a key that slides into its note, and none that is on it as soon as the others', () => {
    const from = (key: number, ...offs: readonly number[]) =>
      [key, ...offs.map((startsOff) => ({ ...note(key), startsOff }))] as const
    expect(saidOf(keysOf(from(40, 3, -25), from(45, 24.6))).weak).toEqual([])
    expect(saidOf(keysOf(from(40, 3), from(45, -48.7, 2))).weak).toEqual([
      'A2 (49 cents low) slides into its note, each time that it is played.',
    ])
    expect(saidOf(keysOf(from(40, 31), from(45, -48.7))).weak).toEqual([
      'E2 (31 cents high) and A2 (49 cents low) slide into their notes, each time that they are played.',
    ])
  })

  it('is a key whose note is struck again and again in each of its strokes', () => {
    const rolls = (key: number, ...those: readonly boolean[]) =>
      [key, ...those.map((isRolled) => ({ ...note(key), isRolled }))] as const
    expect(saidOf(keysOf(rolls(40, false), rolls(45, true, false))).weak).toEqual([])
    expect(saidOf(keysOf(rolls(40, false), rolls(45, true))).weak).toEqual([
      'On A2 the note is struck again and again, so one note that is played on it is a roll. Struck once and left to ring in another recording, it would be a single note.',
    ])
    expect(saidOf(keysOf(rolls(40, true), rolls(45, true, true))).weak).toEqual([
      'On E2 and A2 the note is struck again and again, so one note that is played there is a roll. Struck once and left to ring in another recording, each would be a single note.',
    ])
  })
})
