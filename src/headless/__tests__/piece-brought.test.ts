// How an instrument of the engine is brought to a range, over one that is made
// up: it is as loud as a power of how hard it is struck, another one for each
// key, so how far it goes of itself is known to the bit.

import { describe, expect, it } from 'vitest'

import { ParamLane } from '../../core/automation/ParamLane'
import { type PlanarAudio } from '../../core/render/encode'
import { DYNAMICS } from '../music'
import { broughtTo, type Turned } from '../piece/brought'
import { dbOf } from '../piece/series'
import { type JobNote } from '../piece/stretch-job'

const RATE = 8000
const [PP, FF] = [DYNAMICS.pp / 127, DYNAMICS.ff / 127]
const APART_DB = dbOf(FF / PP)
const ASKED = { db: 20, asOne: false }
const ENGINE = { deviceId: 'tine-piano', sampleRate: RATE }
const note = (key: number, gain: number, atSec = 0): JobNote => ({
  ...{ note: key, gain, at: atSec * RATE, frames: RATE / 2 },
})

/**
 * One that is as loud as a stroke to this power on a key, with the notes it was
 * played in each go. What is let go is 60 dB down after so many seconds.
 */
function madeUp(powerOn: (key: number) => number, ringsSec = 0) {
  const goes: (readonly JobNote[])[] = []
  const gainOf = ({ note: key, gain }: JobNote): number => 0.5 * gain ** powerOn(key)
  const play = (notes: readonly JobNote[], frames: number): Promise<PlanarAudio> => {
    goes.push(notes)
    const channel = new Float32Array(frames)
    for (const each of notes) {
      const rings = Math.round(1.5 * ringsSec * RATE)
      const last = Math.min(frames - each.at, each.frames + rings)
      for (let i = 0; i < last; i += 1) {
        const down = i < each.frames ? 1 : 10 ** ((-3 * (i - each.frames)) / (ringsSec * RATE))
        channel[each.at + i] += down * gainOf(each) * Math.sin((2 * Math.PI * 1000 * i) / RATE)
      }
    }
    return Promise.resolve({ channels: [channel, channel], sampleRate: RATE })
  }
  return { play, goes, gainOf }
}

/** How loud each of some notes is then, in dB, in the order they are struck. */
const levels = (turned: readonly Turned[], gainOf: (note: JobNote) => number): number[] =>
  turned
    .flatMap(({ notes, gains }) => {
      const lane = new ParamLane({ breakpoints: [...gains], defaultValue: 1 })
      return notes.map((each) => ({
        at: each.at,
        db: dbOf(gainOf(each) * lane.valueAt(each.at / RATE)),
      }))
    })
    .sort((a, b) => a.at - b.at)
    .map(({ db }) => db)

describe('an instrument that is brought to a range', () => {
  it('has each key go as far, whatever that goes of itself', async () => {
    // From 5 dB to 27, and nothing of one key says how far the next one goes.
    const powers = [1, 2.5, 0.5, 1.7, 2.2]
    const one = madeUp((key) => powers[Math.round(key) - 58])
    const keys = [58, 59, 60, 61, 62]
    const notes = keys.flatMap((key, i) => [note(key, PP, 2 * i), note(key, FF, 2 * i + 1)])
    for (const db of [6, 20, 35]) {
      const turned = await broughtTo({ db, asOne: false }, notes, ENGINE, one.play)
      const made = levels(turned, one.gainOf)
      keys.forEach((key, i) => expect(made[2 * i + 1] - made[2 * i], `${key}`).toBeCloseTo(db, 1))
    }
  })

  it('is tried once on each key that it plays, softly and hard, and on that alone', async () => {
    const triedFor = async (...keys: number[]) => {
      const { play, goes } = madeUp(() => 1)
      const notes = keys.map((key) => note(key, FF))
      await broughtTo(ASKED, notes, ENGINE, play)
      return goes.map((notes) => notes.map(({ note: key, gain, at }) => [key, gain, at]))
    }
    // So a key is turned the same in each stretch of a part, whatever else is in that.
    expect(await triedFor(61, 70, 61)).toEqual([
      [[61, PP, 0]],
      [[61, FF, 0]],
      [[70, PP, 0]],
      [[70, FF, 0]],
    ])
    // A note that is a little out of tune, so that it goes round in whole waves, is on the same key.
    expect((await triedFor(60.02, 59.97)).flat()).toEqual([
      [60, PP, 0],
      [60, FF, 0],
    ])
  })

  /** Strokes of so many strengths from pp to ff, one a second. Each is held for half of it. */
  const growing = (count: number): JobNote[] =>
    Array.from({ length: count }, (_, i) => note(60, PP * (FF / PP) ** (i / (count - 1)), i))
  const expectAsAsked = (made: readonly number[]): void =>
    made.forEach((level, i) => {
      const asked = -20 * (1 - i / (made.length - 1)) + dbOf(0.5 * FF)
      expect(Math.abs(level - asked)).toBeLessThan(0.55)
    })

  it('is tried no more on a key that it was tried on as it is set, for the stretches that come after', async () => {
    const notes = [note(60, PP), note(64, FF)]
    const triedBy = async (known: string | undefined, sampleRate = RATE, power = 1) => {
      const one = madeUp(() => power)
      const turned = await broughtTo(ASKED, notes, { ...ENGINE, sampleRate, known }, one.play)
      return { count: one.goes.length, turned }
    }
    const first = await triedBy('one that is told')
    expect(first.count).toBe(4)
    expect(await triedBy('one that is told')).toEqual({ ...first, count: 0 })
    // Another, or the same at another rate, does something else of itself.
    expect((await triedBy('one that is told', 2 * RATE)).count).toBe(4)
    const other = await triedBy('another', RATE, 2)
    expect(other.count).toBe(4)
    expect(other.turned).not.toEqual(first.turned)
    for (let time = 0; time < 2; time += 1) expect((await triedBy(undefined)).count).toBe(4)
  })

  it('plays what is over before the next is struck as one of its kind, each note within half a dB', async () => {
    const one = madeUp(() => 1, 0.4)
    const turned = await broughtTo(ASKED, growing(200), ENGINE, one.play)
    expect(turned).toHaveLength(1)
    expect(turned[0].notes).toHaveLength(200)
    expectAsAsked(levels(turned, one.gainOf))
    // Two strengths alone are as loud as they are asked to be.
    const [soft, hard] = [growing(200)[0], growing(200)[199]]
    const two = levels(await broughtTo(ASKED, [soft, hard], ENGINE, one.play), one.gainOf)
    expect(two[1] - two[0]).toBeCloseTo(20, 2)
  })

  it('has more of its kind play where a note is still heard when another is struck, and turns none of those', async () => {
    // Each is heard for a second and two tenths after it was let go, so into the next one and no further.
    const one = madeUp(() => 1, 1.2)
    const turned = await broughtTo(ASKED, growing(40), ENGINE, one.play)
    expect(turned).toHaveLength(2)
    expectAsAsked(levels(turned, one.gainOf))
    for (const { notes, gains } of turned) {
      const lane = new ParamLane({ breakpoints: [...gains], defaultValue: 1 })
      for (const { at } of notes) {
        const struck = lane.valueAt(at / RATE)
        for (const sec of [0.2, 0.5, 1, 1.5]) {
          expect(lane.valueAt(at / RATE + sec), `${at / RATE} and ${sec}`).toBeCloseTo(struck, 6)
        }
      }
    }
    // In whatever order they are handed over.
    const back = growing(40).reverse()
    expect(await broughtTo(ASKED, back, ENGINE, one.play)).toHaveLength(2)
    // Of a chord those that are struck alike are turned alike.
    const chord = [PP, 0.4, 0.4, 0.6, FF].map((gain, i) => note(60 + i, gain))
    expect(await broughtTo(ASKED, chord, ENGINE, one.play)).toHaveLength(4)
    // A long note is heard for longer than a short one that was struck after it.
    const long = { ...note(48, PP), frames: 8 * RATE }
    const under = [long, note(60, PP, 1), note(64, FF, 5)]
    expect(await broughtTo(ASKED, under, ENGINE, one.play)).toHaveLength(2)
  })

  it('has as many of its kind play as there are strengths where its notes ring on for longer than one is tried', async () => {
    const one = madeUp(() => 1, 60)
    const turned = await broughtTo(ASKED, growing(60), ENGINE, one.play)
    // From none to all of the 9 dB that are missing.
    expect(turned.length).toBeGreaterThan(8)
    expect(turned.length).toBeLessThanOrEqual(11)
    expect(turned.flatMap((each) => each.notes)).toHaveLength(60)
    expectAsAsked(levels(turned, one.gainOf))
    for (const { gains } of turned) expect(new Set(gains.map(({ value }) => value)).size).toBe(1)
  })

  it('goes from one stroke to the next as a whole where it is one voice', async () => {
    const one = madeUp(() => 1)
    // The softer of two that are struck at once follows the other one.
    const notes = [note(60, FF), note(48, PP, 1), note(60, PP, 1.004), note(60, FF, 2)]
    notes.push(note(67, PP, 2.002), note(60, PP, 3))
    const turned = await broughtTo({ db: 20, asOne: true }, notes, ENGINE, one.play)
    expect(turned).toHaveLength(1)
    const lane = new ParamLane({ breakpoints: [...turned[0].gains], defaultValue: 1 })
    const at = (sec: number): number => dbOf(lane.valueAt(sec))
    const less = APART_DB - 20
    for (const [sec, db] of [
      [0, 0],
      [0.9, 0],
      [1, less],
      [1.9, less],
      // Nobody hears the soft one get louder before the next.
      [1.99, less],
      [2, 0],
      [2.9, 0],
      [3, less],
      [9, less],
    ]) {
      expect(at(sec), `${sec}`).toBeCloseTo(db, 1)
    }
  })

  it('has the noise of its pedal once, from one that plays nothing, and in no stroke that is tried', async () => {
    const one = madeUp(() => 1)
    /** How loud the noise is in each go, beside how loud it is set to be. */
    const noises: number[] = []
    const notes = [PP, 0.35, 0.5, 0.7, FF].map((gain) => note(60, gain))
    const brought = async (deviceId: string, asOne = false): Promise<Turned[]> => {
      noises.length = 0
      return broughtTo({ db: 20, asOne }, notes, { ...ENGINE, deviceId }, (those, frames, how) => {
        noises.push(how?.settings?.pedalNoise ?? 1)
        return one.play(those, frames)
      })
    }
    const turned = await brought('felt-piano')
    expect(noises).toEqual([0, 0])
    const played = turned.filter((each) => each.notes.length > 0)
    expect(played.length).toBeGreaterThan(3)
    for (const { settings } of played) expect(settings).toEqual({ pedalNoise: 0 })
    // It is heard as it is.
    expect(turned.filter((each) => each.notes.length === 0)).toEqual([{ notes: [], gains: [] }])

    const [voice, ...rest] = await brought('felt-piano', true)
    expect(voice).toMatchObject({ notes, settings: { pedalNoise: 0 } })
    expect(rest).toEqual([{ notes: [], gains: [] }])

    // Any other is silent where nobody plays, and has nothing to be set.
    const others = await brought('tine-piano')
    expect(noises).toEqual([1, 1])
    expect(others.map(({ notes: those, gains }) => ({ those, gains }))).toEqual(
      played.map(({ notes: those, gains }) => ({ those, gains })),
    )
    for (const { settings } of others) expect(settings).toBeUndefined()
  })

  it('stays as it is on a key that is silent', async () => {
    const notes = [note(60, PP), note(60, FF, 1)]
    const turned = await broughtTo(ASKED, notes, ENGINE, (_, frames) => {
      const channel = new Float32Array(frames)
      return Promise.resolve({ channels: [channel, channel], sampleRate: RATE })
    })
    for (const { gains } of turned) for (const { value } of gains) expect(value).toBeGreaterThan(0)
  })
})
