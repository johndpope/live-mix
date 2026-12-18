// What is written of how each thing measures: every figure is what its comment
// says, everything that ships has its own, and measured again it is the same.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { seededUnit } from '../../core/clips/chance'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { catalogueEntries } from '../catalogue/entries'
import { asKept, factsOf, rowOf } from '../catalogue/facts'
import { factsOfEffect, factsOfNotes, factsOfRecipe, notesThatSpeak } from '../catalogue/hear'
import { measureEntry } from '../catalogue/measure'
import { type CatalogueFacts } from '../catalogue/types'
import { inline, type Jobs, type Workers } from '../jobs'
import { soundFinder } from '../tools/finder'
import { memoryWorks } from '../tools/memory-works'
import { readAssetsFromSource } from './support'

// Some things are rendered here, and the machine may have more to do.
vi.setConfig({ testTimeout: 120_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RATE = 48_000

/** The same in two channels: what `at` is at each second of it. */
const sound = (seconds: number, at: (sec: number) => number): PlanarAudio => {
  const channel = Float32Array.from({ length: seconds * RATE }, (_, i) => at(i / RATE))
  return { channels: [channel, channel], sampleRate: RATE }
}
const tone = (hz: number, sec: number): number => Math.sin(2 * Math.PI * hz * sec)
/** `decibels` as a factor. */
const factor = (decibels: number): number => 10 ** (decibels / 20)

describe('the figures of a sound', () => {
  // The standard makes a tone of 997 Hz at full scale in two channels 0 LUFS.
  const phrase = sound(4, (sec) => 0.1 * tone(997, sec))

  it('has the loudness of its phrase, and the centre of its power', () => {
    const { loudness, brightness } = factsOfNotes(phrase, phrase, 1)
    expect(loudness).toBeCloseTo(-20, 1)
    expect(Math.abs(brightness - 997)).toBeLessThan(15)
  })

  it('has the centre of both sides, however unlike they are', () => {
    const [low, high] = [500, 4000].map((hz) => sound(4, (sec) => 0.1 * tone(hz, sec)).channels[0])
    const { brightness } = factsOfNotes({ channels: [low, high], sampleRate: RATE }, phrase, 1)
    // Either alone would be at one of the two.
    expect(brightness).toBeGreaterThan(900)
    expect(brightness).toBeLessThan(3000)
  })

  it('is that of silence where nothing comes', () => {
    const silence = sound(4, () => 0)
    expect(factsOfNotes(silence, silence, 1)).toEqual({
      ...{ loudness: -70, brightness: 0, attack: 0, tail: 0, seconds: 0 },
    })
  })

  it('takes the seconds until a note is within 6 dB of its loudest as the attack', () => {
    const slow = sound(8, (sec) => Math.min(1, sec / 2) * tone(440, sec))
    // Half way up is 6 dB under the top.
    expect(factsOfNotes(phrase, slow, 8).attack).toBeCloseTo(1, 1)
    const struck = sound(8, (sec) => tone(440, sec))
    expect(factsOfNotes(phrase, struck, 8).attack).toBeLessThan(0.02)
  })

  it('takes the seconds until it is 40 dB down after its key is let go as the tail', () => {
    // At 20 dB a second, which takes two seconds.
    const held = sound(8, (sec) => factor(-20 * Math.max(0, sec - 4)) * tone(440, sec))
    const facts = factsOfNotes(phrase, held, 4)
    expect(facts.tail).toBeCloseTo(2, 1)
    expect(facts.seconds).toBeCloseTo(6, 1)
  })

  it('has no tail where it has rung out before its key is let go', () => {
    const plucked = sound(8, (sec) => factor(-40 * sec) * tone(440, sec))
    const facts = factsOfNotes(phrase, plucked, 4)
    expect(facts.tail).toBe(0)
    expect(facts.seconds).toBeCloseTo(1, 1)
  })
})

describe('the notes a sound is good for', () => {
  const measured = (
    from: number,
    to: number,
    of: (note: number) => { loudness?: number; pitch?: number | null },
  ) =>
    Array.from({ length: (to - from) / 6 + 1 }, (_, n) => {
      const note = from + 6 * n
      return { note, loudness: -20, pitch: note, ...of(note) }
    })

  it('are those that are at least half as loud as the middle', () => {
    const notes = measured(24, 108, (note) => ({
      loudness: note < 36 ? -31 : note > 84 ? -40 : -20,
    }))
    expect(notesThatSpeak(notes, 60)).toEqual({ lowest: 36, highest: 84 })
  })

  it('end where a note comes out in another octave', () => {
    const notes = measured(24, 108, (note) => ({ pitch: note > 90 ? note - 12 : note }))
    expect(notesThatSpeak(notes, 60)).toEqual({ lowest: 24, highest: 90 })
  })

  it('are all of them for one that is played an octave down everywhere', () => {
    const notes = measured(24, 108, (note) => ({ pitch: note - 12 }))
    expect(notesThatSpeak(notes, 60)).toEqual({ lowest: 24, highest: 108 })
  })

  it('are all of them for one that has no pitch', () => {
    const notes = measured(24, 108, () => ({ pitch: null }))
    expect(notesThatSpeak(notes, 60)).toEqual({ lowest: 24, highest: 108 })
  })

  it('do not end where it is not plain in which octave one comes out', () => {
    // A bell whose pitch is read a fifth higher, and a note too low for its pitch to be read.
    const bell = measured(24, 108, (note) => ({ pitch: note > 84 ? note + 7 : note }))
    expect(notesThatSpeak(bell, 60)).toEqual({ lowest: 24, highest: 108 })
    const low = measured(24, 108, (note) => ({ pitch: note < 30 ? note - 12 : note }))
    expect(notesThatSpeak(low, 60)).toEqual({ lowest: 24, highest: 108 })
  })

  it('are not told where no two in a row come out alike', () => {
    // Every other one is an octave down.
    const notes = measured(48, 108, (note) => ({ pitch: note % 12 === 0 ? note : note - 12 }))
    expect(notesThatSpeak(notes, 60)).toEqual({})
  })

  it('are not told of a kit, whose keys are its drums', async () => {
    const heard = sound(1, (sec) => 0.1 * tone(440, sec))
    const workers: Workers = {
      width: 1,
      run: <Name extends keyof Jobs>() => Promise.resolve(heard) as ReturnType<Jobs[Name]>,
    }
    const rangeOf = async (id: string): Promise<(number | undefined)[]> => {
      const entry = { kind: 'sound', id, name: '', about: '', family: 'keys' } as const
      const { lowest, highest } = await measureEntry(entry, { workers })
      return [lowest, highest]
    }
    expect(await rangeOf('felt-piano')).toEqual([24, 108])
    expect(await rangeOf('drum-kit')).toEqual([undefined, undefined])
  })
})

describe('the figures of an effect', () => {
  // As much at 500 Hz as at 4000.
  const before = sound(8, (sec) => (sec < 4 ? 0.1 * (tone(500, sec) + tone(4000, sec)) : 0))

  it('says how much louder and how much brighter it makes what goes in', () => {
    const after = sound(8, (sec) =>
      sec < 4 ? 0.05 * (tone(500, sec) + Math.sqrt(0.1) * tone(4000, sec)) : 0,
    )
    const facts = factsOfEffect(before, after, 4)
    // The standard weighs the high half 4 dB more than the low one.
    const weighed = 10 ** 0.4
    const left = (0.05 ** 2 * (1 + 0.1 * weighed)) / (0.1 ** 2 * (1 + weighed))
    expect(facts.louder).toBeCloseTo(10 * Math.log10(left), 0)
    // From half of it to one part in eleven.
    expect(facts.brighter).toBeCloseTo(10 * Math.log10(1 / 11 / 0.5), 1)
    expect(facts.attack).toBeUndefined()
  })

  it('takes how long it goes on after what goes in has stopped as its tail', () => {
    const after = sound(8, (sec) => factor(-20 * Math.max(0, sec - 4)) * 0.1 * tone(500, sec))
    const facts = factsOfEffect(before, after, 4)
    expect(facts.tail).toBeCloseTo(2, 1)
    expect(facts.seconds).toBe(facts.tail)
    expect(factsOfEffect(before, before, 4).tail).toBeLessThan(0.05)
    // What cuts it short has no tail, and not less than none.
    const cut = sound(8, (sec) => (sec < 2 ? 0.1 * tone(500, sec) : 0))
    expect(factsOfEffect(before, cut, 4).tail).toBe(0)
  })

  it('says how loud it is only while something goes in', () => {
    const level = (sec: number) => 0.1 * tone(500, sec)
    const after = sound(8, (sec) => (sec < 4 ? 1 : 0.5) * level(sec))
    const held = sound(8, (sec) => (sec < 4 ? level(sec) : 0))
    expect(factsOfEffect(held, after, 4).louder).toBeCloseTo(0, 1)
  })

  it('says in figures what lets nothing through', () => {
    const facts = factsOfEffect(
      before,
      sound(8, () => 0),
      4,
    )
    expect(facts).toMatchObject({ loudness: -70, brightness: 0, tail: 0 })
    expect(facts.brighter).toBeLessThan(-40)
    expect(Number.isFinite(facts.brighter)).toBe(true)
  })
})

describe('the figures of a recipe', () => {
  /** It grows for a second, and is 40 dB down a second after that. */
  const swell = sound(
    3,
    (sec) => factor(sec < 1 ? 20 * (sec - 1) : -40 * (sec - 1)) * tone(997, sec),
  )

  it('are those of its loudest moment, and of how it comes and goes', () => {
    const facts = factsOfRecipe(swell, false)
    expect(facts.loudness).toBeCloseTo(-0.8, 0)
    expect(facts.attack).toBeCloseTo(0.7, 1)
    expect(facts.tail).toBeCloseTo(1, 1)
    expect(facts.seconds).toBeCloseTo(2, 1)
  })

  it('are only how loud, how bright and how long it is where it goes round', () => {
    const facts = factsOfRecipe(
      sound(3, (sec) => 0.1 * tone(997, sec)),
      true,
    )
    expect(facts.seconds).toBe(3)
    expect(facts).not.toHaveProperty('attack')
    expect(facts).not.toHaveProperty('tail')
  })

  it('are told of the loudest moment where that is at the seam of one that goes round', () => {
    const ends = sound(3, (sec) => (sec < 0.025 || sec >= 2.975 ? tone(1000, sec) : 0))
    const apart = factsOfRecipe(ends, true).loudness - factsOfRecipe(ends, false).loudness
    // Twice as much of it is heard at once.
    expect(apart).toBeCloseTo(10 * Math.log10(2), 0)
  })
})

describe('the notes of a recipe', () => {
  const [clink, flick, beep] = ['glass-clink', 'switch-flick', 'alarm-beep'].map((id) =>
    catalogueEntries().find((entry) => entry.kind === 'recipe' && entry.id === id),
  )

  it('are those that a part is given of it, which refuses all others', async () => {
    const found = await soundFinder({ workers: inline, works: memoryWorks() }).find('glass-clink')
    const range = 'sound' in found ? found.sound.range : undefined
    // The two glasses have their note at G6, and a sound goes two octaves either way.
    expect(range).toEqual([67, 115])
    expect(clink && (await measureEntry(clink))).toMatchObject({ lowest: 67, highest: 115 })
    expect(clink?.facts).toMatchObject({ lowest: 67, highest: 115 })
  })

  it('are none where no note was found in it, and where it goes round, which is held and has no tune', () => {
    for (const entry of [flick, beep]) {
      expect(entry?.facts).toBeDefined()
      expect(entry?.facts).not.toHaveProperty('lowest')
    }
  })
})

describe('what is kept of them', () => {
  it('is there for everything that ships', () => {
    const lacking = catalogueEntries().filter((entry) => factsOf(entry) === undefined)
    expect(lacking.map(({ id, preset = '' }) => `${id} ${preset}`)).toEqual([])
  })

  it('is nothing for what is not among it', () => {
    expect(factsOf({ kind: 'sound', id: 'no-such-thing' })).toBeUndefined()
    // That is a sound, and no effect.
    expect(factsOf({ kind: 'sound', id: 'felt-piano' })).toBeDefined()
    expect(factsOf({ kind: 'effect', id: 'felt-piano' })).toBeUndefined()
  })

  it('is a row of what its kind has, in as few signs as say it, and is read as that', () => {
    const heard = { loudness: -19.6, brightness: 1234, attack: 0.0123, tail: 0.5, seconds: 4.56 }
    const told = { loudness: -20, brightness: 1200, attack: 0.012, tail: 0.5, seconds: 4.6 }
    const range = { lowest: 24, highest: 96 }
    expect(rowOf('sound', { ...heard, ...range })).toBe('-20 1200 .012 .5 4.6 24 96')
    expect(asKept('sound', { ...heard, ...range })).toEqual({ ...told, ...range })
    expect(asKept('sound', heard)).toStrictEqual(told)
    expect(asKept('recipe', heard)).toEqual(told)
    expect(rowOf('recipe', { ...heard, ...range })).toBe('-20 1200 .012 .5 4.6 24 96')
    expect(asKept('recipe', { ...heard, ...range })).toEqual({ ...told, ...range })

    const round = { loudness: -19.6, brightness: 1234, seconds: 4.56 }
    expect(asKept('recipe', round)).toEqual({ loudness: -20, brightness: 1200, seconds: 4.6 })

    // What goes in is at -20 LUFS, so what it comes to says how much louder it is.
    const changed = { loudness: -14.4, brightness: 987, tail: 2.34, seconds: 2.34 }
    const effect = { ...changed, louder: 5.6, brighter: -3.4 }
    expect(rowOf('effect', effect)).toBe('-14 990 2.3 -3')
    expect(asKept('effect', effect)).toEqual({
      ...{ loudness: -14, brightness: 990, tail: 2.3, seconds: 2.3 },
      ...{ louder: 6, brighter: -3 },
    })
  })

  /** How far a figure may be from what is kept of it: whole decibels, the notes as they are, and two digits of the rest. */
  const spare = (figure: string, value: number): number => {
    if (['loudness', 'louder', 'brighter'].includes(figure)) return 1
    return ['lowest', 'highest'].includes(figure) ? 0 : 0.02 + Math.abs(value) / 10
  }

  it('is what comes out when some things are measured again', async () => {
    const bank = catalogueEntries()
    const drawn = bank
      .map((entry) => ({ entry, at: seededUnit(4, entry.kind, entry.id, entry.preset ?? '') }))
      .sort((a, b) => a.at - b.at)
      .slice(0, 10)
      .map(({ entry }) => entry)
    expect(new Set(drawn.map(({ kind }) => kind)).size).toBeGreaterThan(1)
    // And two that are measured in a way of their own: what goes round, and an
    // effect that has to have an audio context.
    const others = ['alarm-beep', 'filter']
    const own = bank.filter(({ id, preset }) => others.includes(id) && preset === undefined)
    expect(own).toHaveLength(2)
    for (const entry of [...drawn, ...own]) {
      const name = `${entry.id} ${entry.preset ?? ''}`
      const kept = entry.facts ?? { loudness: 0, brightness: 0, seconds: 0 }
      const again = await measureEntry(entry)
      expect(Object.keys(kept).sort(), name).toEqual(Object.keys(again).sort())
      for (const [figure, value] of Object.entries(again)) {
        const apart = Math.abs(value - (kept[figure as keyof CatalogueFacts] ?? Number.NaN))
        expect(apart, `${name}: ${figure}`).toBeLessThanOrEqual(spare(figure, value))
      }
    }
  })

  it('cannot be measured of a recipe that there is not', async () => {
    const entry = { kind: 'recipe', id: 'no-such', name: '', about: '', family: 'places' } as const
    await expect(measureEntry(entry)).rejects.toThrow('there is no recipe "no-such"')
  })
})
