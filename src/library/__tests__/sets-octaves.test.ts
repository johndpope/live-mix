// How far the names of a set are from what its files sound at. Makers count
// octaves in two ways, and nothing in a name says in which. The root notes in the
// files do, and after them what was heard, where enough of them agree.

import { describe, expect, it } from 'vitest'

import { noteName } from '../entry'
import { findInstruments } from '../sets'
import { type LibrarySound } from '../types'
import { madeSound, type Making } from './made-sounds'

/** A recording of one note: named as the path says, and heard at `pitch`. */
function recording(path: string, pitch: number | null, making: Making = {}): LibrarySound {
  return madeSound(path, {
    ...making,
    heard: { pitch: pitch === null ? null : { value: pitch, sure: 0.9 }, ...making.heard },
  })
}

/** Twelve notes, three keys apart, from C2. */
const TWELVE = Array.from({ length: 12 }, (_, i) => 36 + 3 * i)

describe('how the names of a set count octaves', () => {
  /** Twelve files named from C2, some with a root note of their own, and some of them heard. */
  const named = (
    root: (note: number, i: number) => number | undefined,
    pitch: (note: number, i: number) => number | null,
    notes = TWELVE,
  ) => {
    const made = findInstruments(
      notes.map((note, number) => {
        const rootNote = root(note, number)
        const facts = rootNote === undefined ? {} : { rootNote }
        return recording(`Old/Blue ${noteName(note)}.wav`, pitch(note, number), { number, facts })
      }),
    )
    expect(made).toHaveLength(1)
    const [{ zones, notes: said }] = made
    expect(zones.map(({ rootNote }, i) => rootNote - notes[i])).toEqual(
      notes.map(() => zones[0].rootNote - notes[0]),
    )
    return { by: zones[0].rootNote - notes[0], said }
  }
  const none = () => undefined
  const unheard = () => null

  it('is told by the root notes in the files before anything that was heard', () => {
    const up = named((note) => note + 12, unheard)
    expect(up).toEqual({
      by: 12,
      said: [
        'The names count octaves another way, so the set was moved up an octave, to the root notes in the files.',
      ],
    })
    expect(named((note) => note - 24, unheard).said).toEqual([
      'The names are 2 octaves over the root notes in the files, so the set was moved down 2 octaves.',
    ])
    // What is heard in two of three of them lies two octaves under the note that its maker gave it.
    const right = named(
      (note) => note,
      (note, i) => (i % 3 === 0 ? null : note - 24),
    )
    expect(right).toEqual({ by: 0, said: [] })
    const other = named(
      (note) => note + 12,
      (note, i) => (i % 3 === 0 ? null : note - 12),
    )
    expect(other.by).toBe(12)
  })

  it('is told by one root note, but for the one that programs write where nobody gave any', () => {
    const only = (at: number, root: number) => (_: number, i: number) =>
      i === at ? root : undefined
    // The fourth is called A2.
    expect(named(only(3, 57), unheard).by).toBe(12)
    expect(named(only(3, 46), unheard).by).toBe(0)
    // C3 is 60 to those who count from there, and 60 is what stands in many a file for nothing.
    expect(TWELVE[4]).toBe(48)
    expect(named(only(4, 60), unheard).by).toBe(0)
    expect(named((note, i) => (i === 4 || i === 5 ? note + 12 : undefined), unheard).by).toBe(12)
    // It is no word against a root that somebody gave, however often it stands there.
    const takes = [
      ['C3 1', 60] as const,
      ['C3 2', 60] as const,
      ['E3', 52] as const,
      ['G3', undefined] as const,
    ].map(([name, rootNote], number) =>
      recording(`Old/Blue ${name}.wav`, null, {
        number,
        facts: rootNote === undefined ? {} : { rootNote },
      }),
    )
    expect(findInstruments(takes)[0].zones.map(({ rootNote }) => rootNote)).toEqual([
      48, 48, 52, 55,
    ])
  })

  it('is not told by root notes that do not agree', () => {
    const odd = (note: number, i: number) => note + [0, 12, -12][i % 3]
    expect(named(odd, unheard).by).toBe(0)
    expect(named(odd, (note, i) => (i % 2 === 0 ? note + 12 : null)).by).toBe(12)
    // Half of them is no more than the other half.
    const half = (note: number, i: number) => (i < 2 ? note : i < 4 ? note + 12 : undefined)
    expect(named(half, (note, i) => (i > 3 && i < 7 ? note + 12 : null)).by).toBe(12)
  })

  it('is told by what was heard where the files give nothing, in three of them or in half of a few', () => {
    const heard = (count: number, by: number) => (note: number, i: number) =>
      i < count ? note + by : null
    expect(named(none, heard(3, 12))).toEqual({
      by: 12,
      said: [
        'The names count octaves another way, so the set was moved up an octave, to the notes that were heard.',
      ],
    })
    expect(named(none, heard(3, -24)).by).toBe(-24)
    expect(named(none, heard(2, -24)).by).toBe(0)
    expect(named(none, heard(1, 12)).by).toBe(0)
    const [three, four] = [TWELVE.slice(0, 3), TWELVE.slice(0, 4)]
    expect(named(none, heard(2, 12), three).by).toBe(12)
    expect(named(none, heard(2, 12), four).by).toBe(12)
    expect(named(none, heard(2, -12), three).by).toBe(-12)
    expect(named(none, heard(1, 12), three).by).toBe(0)
    // No way of counting is two octaves off from another, so for that it takes three.
    expect(named(none, heard(2, -24), three).by).toBe(0)
    expect(named(none, heard(3, -24), four).by).toBe(-24)
    // Two that are no octave off say of four that what looks like notes are labels.
    const labels = four.map((note, number) =>
      recording(`Old/Blue ${noteName(note)}.wav`, number < 2 ? note + 7 : null, { number }),
    )
    expect(findInstruments(labels)).toEqual([])
  })

  it('is told by what was heard only where at least half of that agrees', () => {
    const heard = (right: number, up: number) => (note: number, i: number) =>
      i < right ? note : i < right + up ? note + 12 : null
    expect(named(none, heard(4, 5)).by).toBe(12)
    expect(named(none, heard(4, 4)).by).toBe(0)
    const anywhere = (note: number, i: number) => note + [12, 24, 0, -12, 12][i % 5]
    expect(named(none, anywhere).by).toBe(0)
    const offs = (...by: readonly number[]) =>
      named(none, (note, i) => (i < by.length ? note + by[i] : null)).by
    expect(offs(24, 0, -12, 12, 12, 12)).toBe(12)
    expect(offs(24, 0, -12, -12, 12, 12, 12)).toBe(0)
  })

  it('is not told by low notes, which can be heard an octave over themselves, however many they are', () => {
    const low = (count: number) => (note: number, i: number) => (i < count ? note + 12 : note)
    expect(named(none, low(8))).toEqual({ by: 0, said: [] })
    // Where the higher half is heard there as well, it is so.
    expect(named(none, low(12)).by).toBe(12)
    expect(named(none, (note, i) => note + (i < 8 ? 24 : 12)).by).toBe(12)
  })

  it('is not told by drums that are heard an octave under their names, as the skin of a kettledrum is', () => {
    // As many as an orchestra has.
    const notes = TWELVE.slice(0, 5)
    const drums = (by: number, called = 'Timpani') =>
      findInstruments(
        notes.map((note, number) =>
          recording(`Old/${called} ${noteName(note)}.wav`, note + by, { number }),
        ),
      )[0]
    expect(drums(-12).family).toMatchObject({ value: 'percussion', from: 'name' })
    for (const called of ['Timpani', 'Tom', 'Drum']) {
      expect(drums(-12, called).zones.map(({ rootNote }) => rootNote)).toEqual(notes)
      expect(drums(-12, called).notes).toEqual([])
    }
    // Nothing else is wrong with what is heard in them.
    for (const by of [12, -3]) {
      expect(drums(by).zones.map(({ rootNote }) => rootNote)).toEqual(
        notes.map((note) => note + by),
      )
    }
    // A note that is struck can be taken for a drum, and is none for that.
    const taken = notes.map((note, number) =>
      recording(`Old/Blue ${noteName(note)}.wav`, note - 12, {
        ...{ number, heard: { family: { value: 'percussion', sure: 0.6 } } },
      }),
    )
    expect(findInstruments(taken)[0].zones.map(({ rootNote }) => rootNote)).toEqual(
      notes.map((note) => note - 12),
    )
  })

  it.each(['kick', 'bass'])(
    'is told by a %s as by anything else, since what is heard of one is its note',
    (family) => {
      const notes = TWELVE.slice(0, 5)
      const called = family === 'kick' ? 'Moss Kick' : 'Percussion Bass'
      const [low] = findInstruments(
        notes.map((note, number) =>
          recording(`Old/${called} ${noteName(note)}.wav`, note - 12, { number }),
        ),
      )
      expect(low.family).toMatchObject({ value: family, from: 'name' })
      expect(low.zones.map(({ rootNote }) => rootNote)).toEqual(notes.map((note) => note - 12))
    },
  )

  // The second says 60, which only a file has for nothing.
  it.each([3, 4])(
    'is told by a person who says of one file that it is an octave off its name: %i',
    (one) => {
      const sounds = TWELVE.map((note, number) =>
        recording(`Old/Blue ${noteName(note)}.wav`, null, {
          number,
          corrections: number === one ? [{ by: 'person', note: note + 12 }] : [],
        }),
      )
      expect(findInstruments(sounds)[0].zones.map(({ rootNote }) => rootNote)).toEqual(
        TWELVE.map((note) => note + 12),
      )
    },
  )

  it('moves a letter alone by no octave, since it is where it was heard, and is told by none', () => {
    const numbered = [48, 52, 55].map((note, number) =>
      recording(`Old/Blue ${noteName(note)}.wav`, note + 12, { number }),
    )
    const letters = [57, 59, 62, 65].map((note, i) =>
      recording(`Old/Blue ${noteName(note).slice(0, -1)}.wav`, note, { number: 9 + i }),
    )
    const [blue] = findInstruments([...numbered, ...letters])
    expect(blue.zones.map(({ rootNote }) => rootNote)).toEqual([57, 59, 60, 62, 64, 65, 67])
  })

  it('moves a letter alone with the rest where that is by no octave', () => {
    const named = ['C3', 'E3', 'G3', 'B'].map((name, i) =>
      recording(`Old/Blue ${name}.wav`, [45, 49, 52, 56][i], { number: i }),
    )
    expect(findInstruments(named)[0].zones.map(({ rootNote }) => rootNote)).toEqual([
      45, 49, 52, 56,
    ])
  })

  it('takes the octave of a letter alone from its file, where nothing was heard in it, or hardly', () => {
    const numbered = [48, 52, 55].map((note, number) =>
      recording(`Old/Blue ${noteName(note)}.wav`, null, { number }),
    )
    const rootsWith = (making: Making) =>
      findInstruments([...numbered, recording('Old/Blue B.wav', null, { number: 9, ...making })])
        .flatMap(({ zones }) => zones)
        .map(({ rootNote }) => rootNote)
    const facts = { rootNote: 59 }
    const hardly = { pitch: { value: 71, sure: 0.3 } }
    expect(rootsWith({ facts })).toEqual([48, 52, 55, 59])
    expect(rootsWith({ facts, heard: hardly })).toEqual([48, 52, 55, 59])
    expect(rootsWith({ heard: hardly })).toEqual([48, 52, 55, 71])
    expect(rootsWith({})).toEqual([48, 52, 55])
  })

  it('leaves out a name that has no key left where the set is moved to', () => {
    const roots = [undefined, 12, 24, 36]
    const named = [0, 24, 36, 48].map((note, number) =>
      recording(`Old/Blue ${noteName(note)}.wav`, null, {
        ...{ number, facts: roots[number] === undefined ? {} : { rootNote: roots[number] } },
      }),
    )
    const [blue] = findInstruments(named)
    expect(blue.zones.map(({ rootNote }) => rootNote)).toEqual([12, 24, 36])
    expect(blue.notes.at(-1)).toMatch(/^Left out, .*: "Blue C-1"\.$/)
  })
})
