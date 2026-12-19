// What a wish finds in one entry: how well that meets it, and how it is said to. How several
// wishes are added up is tested where whole requests are.

import { describe, expect, it } from 'vitest'
import { noteName } from '../entry'
import { type AskedFamily } from '../names'
import { type Card, cardOf } from '../search-card'
import { pieceKeyWish, pieceTempoWish } from '../search-piece'
import { playedWish } from '../search-played'
import { likeWish } from '../search-like'
import { goingWish } from '../search-going'
import { familyWish, NOT_MET, wordWish, worldWish } from '../search-wish'
import { type Fact, type LibrarySound, type SoundFamily, type SoundKey } from '../types'
import { findInstruments, type Making, madeSound } from './made-sounds'

const named = <T>(value: T, sure = 0.9): Fact<T> => ({ value, from: 'name', sure })

type Made = readonly [path: string, making?: Making, over?: Partial<LibrarySound>]

const soundsOf = (made: readonly Made[]): LibrarySound[] =>
  made.map(([path, making, over], number) => ({
    ...madeSound(path, { number, ...making }),
    ...over,
  }))

/** The card of each of some sounds, in their order, and then that of each instrument they make. */
function cardsOf(sounds: readonly LibrarySound[]): Card[] {
  const instruments = findInstruments(sounds)
  const entries = [...sounds, ...instruments]
  const all = new Map(entries.map((one) => [one.id, one]))
  const library = {
    ...{ sounds: () => sounds, instruments: () => instruments },
    get: (id: string) => all.get(id),
  }
  return entries.map((entry) => cardOf(library, entry))
}
const read = (...made: readonly Made[]): Card[] => cardsOf(soundsOf(made))

const ENDS = named(false)
const ROUND = named(true)
/** Struck five times in five seconds, as a phrase that was played through once. */
const PLAYED: Making = { seconds: 5, heard: { onsetsSec: [0, 0.8, 1.9, 2.7, 4.1] } }
const PHRASE: Fact<boolean> = { value: false, from: 'sound', sure: 0.7 }
/** Four notes of one flute, which make an instrument. */
const FLUTE = [60, 64, 67, 72].map((midi): Made => [
  `Copper Flute/Copper Flute ${noteName(midi)}.wav`,
  { seconds: 2, heard: { pitch: { value: midi, sure: 0.9 } } },
])

const A_MINOR: SoundKey = { root: 9, mode: 'minor' }

describe('a family that is asked for', () => {
  const asked = (family: SoundFamily, word: string, kind?: string): AskedFamily => ({
    ...{ family, word, weight: 1 },
    ...(kind !== undefined && { kind }),
  })

  it('is nearer to an organ than to a guitar where it is the keys, or a kind of them', () => {
    const [organ, guitar] = read(['Organs/Organ Alder.wav'], ['Guitars/Guitar Birch.wav'])
    for (const keys of [asked('keys', 'keys'), asked('keys', 'electric piano', 'electric piano')]) {
      const { grade } = familyWish(keys)
      expect(grade(guitar)).toBe(NOT_MET)
      expect(grade(organ)).toBeGreaterThan(2 * NOT_MET)
      expect(grade(organ)).toBeLessThan(0.7)
    }
  })

  it('is also what does the same under another name, and nothing by the name of the kind alone', () => {
    const [roll, kick] = read(['Snares/Snare Roll Alder.wav'], ['Kicks/Kick Sub Birch.wav'])
    expect(familyWish(asked('riser', 'build up', 'build')).grade(roll)).toBeGreaterThan(0.5)
    expect(familyWish(asked('bass', 'sub bass', 'sub')).grade(kick)).toBe(0)
  })

  it('is no drum and no horn that has a number in its name by which a bass is called as well', () => {
    const [clap, horns, bass] = read(
      ['Claps/Clap 808 Alder.wav'],
      ['Brass/Horns 808 Cedar.wav'],
      ['Bass/808 Birch C.wav'],
    )
    const sub = familyWish(asked('bass', 'sub bass', 'sub'))
    expect(sub.grade(clap)).toBe(0)
    expect(sub.grade(horns)).toBe(NOT_MET)
    expect(sub.grade(bass)).toBeGreaterThan(0.7)
  })
})

describe('an instrument and the way it is played', () => {
  const organ: AskedFamily = { family: 'organ', word: 'organ', weight: 1 }
  const stab: AskedFamily = { family: 'stab', word: 'stab', weight: 1 }
  const { grade, why } = playedWish(organ, stab)

  it('is the very thing where both are said, whichever of the two is its label', () => {
    for (const family of ['organ', 'stab'] as const) {
      const [both] = read(['One/Organ Stab Alder.wav', {}, { family: named(family, 0.6) }])
      expect(grade(both)).toBe(1)
    }
  })

  it('is worth more by the instrument than by the way, and as little as ever by neither', () => {
    const [alone, other, guitar, kick] = read(
      ['One/Organ Alder.wav'],
      ['One/Stab Birch.wav'],
      ['One/Guitar Cedar.wav'],
      ['One/Kick Dogwood.wav'],
    )
    expect(grade(alone)).toBeLessThan(familyWish(organ).grade(alone))
    expect(grade(alone)).toBeGreaterThan(0.7)
    expect(grade(other)).toBeGreaterThan(0.5)
    expect(grade(other)).toBeLessThan(0.7)
    expect([guitar, kick].map(grade)).toEqual([NOT_MET, 0])
    expect([alone, other].map(why)).toEqual(['organ', 'stab'])
  })
})

describe('a thing of the world', () => {
  const { grade } = worldWish('train')
  const grades = (name: string, families: readonly SoundFamily[]) =>
    read(...families.map((family): Made => [`One/${name}.wav`, {}, { family: named(family) }])).map(
      grade,
    )

  it('is what was recorded there and is called so, and no music that is', () => {
    const world = ['ambience', 'foley', 'effect', 'texture', 'noise'] as const
    expect(grades('Copper Train', world)).toEqual([1, 1, 1, 1, 1])
    expect(grades('Copper Alder', world)).toEqual([0, 0, 0, 0, 0])
    expect(grades('Copper Train', ['voice', 'kick', 'pad', 'unknown'])).toEqual([0, 0, 0, 0])
  })
})

describe('a word', () => {
  const ofKind = (word: string, kindOf: SoundFamily) =>
    wordWish(word, [], { weight: 0.6, kindOf, isOfWorld: false })

  it('is met best by a name, then by a folder, and then by another word that says the same', () => {
    const [name, folder, alike, neither] = read(
      ['One/Sub Alder.wav'],
      ['Subs/Bass Birch.wav'],
      ['One/808 Cedar.wav', {}, { family: named('bass') }],
      ['One/Bass Dogwood.wav'],
    ).map(ofKind('sub', 'bass').grade)
    expect(name).toBe(1)
    expect(folder).toBeLessThan(name)
    expect(folder).toBeGreaterThan(alike)
    expect(alike).toBeGreaterThan(0.5)
    expect(neither).toBe(0)
  })

  it('that is a kind of one thing is hardly met by another in a folder called so', () => {
    const { grade } = ofKind('vinyl crackle', 'texture')
    const [voice, tagged, itself, noise] = read(
      ['Vinyl Crackle/Vocal Alder.wav'],
      ['Vinyl Crackle/Vocal Dogwood.wav', {}, { tags: ['vinyl crackle'] }],
      ['Vinyl Crackle/Vocal Vinyl Crackle Birch.wav', {}, { family: named('voice') }],
      ['Vinyl Crackle/Texture Cedar.wav'],
    )
    expect(grade(voice)).toBeLessThan(0.5)
    expect(grade(voice)).toBeGreaterThan(0)
    // Nor by the tag that it has of that folder.
    expect(grade(tagged)).toBe(grade(voice))
    // Its own name is its own word.
    expect(grade(itself)).toBe(1)
    expect(grade(noise)).toBeGreaterThan(0.8)
  })

  it.each([
    ['click', 'Clickclack'],
    ['clicking', 'Clickclack'],
    ['woody', 'Woodblock'],
    ['rusted', 'Rustbucket'],
    ['phone', 'Phonebooth'],
    ['phones', 'Phonebooth'],
    ['sub bass', 'Sub Bassline'],
  ])(
    'is nearly met by a longer one that begins with the whole of it: "%s" by "%s"',
    (word, name) => {
      const [longer] = read([`One/${name} Alder.wav`])
      const { grade, why } = wordWish(word, [], { weight: 0.6, isOfWorld: false })
      expect(grade(longer)).toBeCloseTo(0.7, 6)
      expect(why(longer)).toBe(`named much like ${word}`)
    },
  )

  it.each([
    ['phone', 'Phonic'],
    ['spanner', 'Spanish'],
    ['decay', 'Decapod'],
    ['table', 'Tabla'],
  ])('is not met by one that only shares its first letters: "%s" by "%s"', (word, name) => {
    const [other] = read([`One/${name} Alder.wav`])
    expect(wordWish(word, [], { weight: 0.6, isOfWorld: false }).grade(other)).toBe(0)
  })

  it('that is measured is met by the most of all as well as by a word that says the same, and no better', () => {
    const sounds = soundsOf(
      Array.from({ length: 40 }, (_, i): Made => [
        `Pads/Pad ${String(i)}.wav`,
        { heard: { brightnessHz: 500 + 50 * i } },
      ]),
    )
    const { grade } = wordWish('dark', sounds, { weight: 0.4, isOfWorld: false })
    const grades = cardsOf(sounds).map(grade)
    expect(grades[0]).toBeGreaterThan(0.75)
    expect(grades[0]).toBeLessThanOrEqual(0.8)
    expect(grades[10]).toBeLessThan(grades[0] / 1.5)
  })
})

describe('something that goes on', () => {
  const cards = read(
    ['One/Flute Alder.wav', PLAYED, { loop: named(true, 1) }],
    ['One/Flute Birch.wav', PLAYED, { loop: PHRASE }],
    ['One/Flute Cedar.wav', {}, { loop: ENDS }],
    ...FLUTE,
  )
  const [round, phrase, once] = cards
  const instrument = cards[cards.length - 1]

  it('is what goes round, then a phrase, then what can play one, and nothing struck once', () => {
    expect(instrument.entry.type).toBe('instrument')
    const { grade } = goingWish(true, { thing: () => 1 })
    const grades = [round, phrase, instrument, once].map(grade)
    expect(grades).toEqual([...grades].sort((a, b) => b - a))
    expect(new Set(grades).size).toBe(4)
    expect(grades[0]).toBe(1)
    // A phrase is that all the same, and an instrument is half of it.
    expect(grades[1]).toBeGreaterThan(0.6)
    expect(grades[2]).toBe(0.5)
    expect(grades[3]).toBe(0)
  })

  it('is only so much of it as it is the thing that was asked for', () => {
    const { grade } = goingWish(true, { thing: () => NOT_MET })
    for (const card of [round, phrase, instrument]) {
      expect(grade(card)).toBeCloseTo(NOT_MET * goingWish(true, { thing: () => 1 }).grade(card), 6)
    }
  })

  it('is a little more of it the surer it is that it does', () => {
    const { grade } = goingWish(true, { thing: () => 1 })
    const [sure, hardly] = read(
      ['One/Flute Alder.wav', {}, { loop: named(true, 0.9) }],
      ['One/Flute Birch.wav', {}, { loop: named(true, 0.5) }],
    )
    expect(grade(hardly)).toBeLessThan(grade(sure))
    expect(grade(hardly)).toBeGreaterThan(0.85)
  })

  it('is no less of it where that is hardly sure, which is counted with the thing itself', () => {
    const flute = familyWish({ family: 'winds', word: 'flute', weight: 1 })
    const [sure, hardly] = read(
      ['One/Flute Alder.wav', {}, { loop: ROUND, family: named('winds', 0.9) }],
      ['One/Flute Birch.wav', {}, { loop: ROUND, family: named('winds', 0.5) }],
    )
    expect(flute.grade(hardly)).toBeLessThan(flute.grade(sure))
    const { grade } = goingWish(true, { thing: flute.grade, family: 'winds' })
    expect(grade(hardly)).toBe(grade(sure))
  })

  it('is no more of it than what is called so is that, however sure it is something else', () => {
    const hit = familyWish({ family: 'impact', word: 'impact', weight: 1 })
    const [stab, tom] = read(
      ['One/Stab Impact Alder.wav', {}, { loop: ENDS, family: named('stab', 0.4) }],
      ['One/Tom Impact Birch.wav', {}, { loop: ENDS, family: named('tom', 0.9) }],
    )
    const { grade } = goingWish(false, { thing: hit.grade, family: 'impact' })
    expect(grade(stab)).toBe(grade(tom))
    expect(grade(stab)).toBeLessThan(0.7)
  })

  it('is all of it at most, where a way to play is said as well', () => {
    const asked = (family: SoundFamily): AskedFamily => ({ family, word: family, weight: 1 })
    const thing = playedWish(asked('organ'), asked('stab')).grade
    const { grade } = goingWish(true, { thing, family: 'organ' })
    const [organ] = read([
      'One/Organ Stab Alder.wav',
      {},
      { loop: named(true, 1), family: named('organ', 0.6) },
    ])
    expect(grade(organ)).toBe(1)
  })

  it('weighs as much as what it is', () => {
    const thing = familyWish({ family: 'winds', word: 'flute', weight: 1 })
    for (const goesOn of [true, false]) {
      expect(goingWish(goesOn, { thing: thing.grade }).weight).toBe(thing.weight)
    }
  })
})

describe('the tempo of a piece', () => {
  it('is half met by what is struck once where something that goes on is asked for', () => {
    const [note, called, rain] = read(
      ['One/Flute Alder C4.wav', {}, { loop: ENDS }],
      ['One/Flute Birch 120bpm.wav', {}, { loop: ENDS, tempo: named(120) }],
      ['Field/Rain Cedar.wav', { seconds: 30 }],
    )
    const [on, once] = [pieceTempoWish(120, true), pieceTempoWish(120, false)]
    // One note has no tempo, whatever its name says.
    expect([note, called, rain].map(on.grade)).toEqual([0.5, 0.5, 1])
    expect([note, called, rain].map(once.grade)).toEqual([1, 1, 1])
  })

  it('is met by a phrase that says it, and half by one that says none', () => {
    const [says, none] = read(
      ['One/Flute Alder 120bpm.wav', PLAYED, { loop: PHRASE, tempo: named(120) }],
      ['One/Flute Birch.wav', PLAYED, { loop: PHRASE, tempo: null }],
    )
    const { grade } = pieceTempoWish(120, true)
    expect(grade(says)).toBeGreaterThan(0.9)
    expect(grade(none)).toBe(0.5)
  })
})

describe('a loop whose beats have to be counted at double to go into a piece', () => {
  it('is half as good as one that goes in as it is, by its tempo or by its beats and its length', () => {
    const [slow, slowByBeats, fit] = read(
      ['One/Flute Loop Alder.wav', { seconds: 8 }, { beats: named(8), tempo: named(60) }],
      ['One/Flute Loop Birch.wav', { seconds: 8 }, { beats: named(8), tempo: null }],
      ['One/Flute Loop Cedar.wav', { seconds: 4 }, { beats: named(8), tempo: null }],
    )
    const { grade } = pieceTempoWish(120, true)
    expect(grade(fit)).toBeGreaterThan(0.9)
    expect(grade(slow)).toBeCloseTo(grade(fit) / 2, 6)
    expect(grade(slowByBeats)).toBe(grade(slow))
  })
})

describe('the key of a piece', () => {
  it('is half met by what is struck once where something that goes on is asked for', () => {
    const cards = read(
      ['One/Kick Alder.wav', {}, { loop: ENDS }],
      ['One/Flute Birch C4.wav', {}, { loop: ENDS, note: named(60) }],
      ['One/Drum Loop Cedar.wav', { heard: { onsetsSec: [0, 0.5] } }, { loop: ROUND }],
    )
    expect(cards.map(pieceKeyWish(A_MINOR, true).grade)).toEqual([0.5, 0.5, 1])
    expect(cards.map(pieceKeyWish(A_MINOR, false).grade)).toEqual([1, 1, 1])
  })

  it('is not known of a loop by the note in it, as it is of nothing that is in none', () => {
    const [note, loop, unknown] = read(
      ['One/Bass Alder.wav', {}, { loop: ENDS, note: named(33) }],
      ['One/Bass Birch.wav', { heard: { onsetsSec: [0, 0.5] } }, { loop: ROUND, note: named(33) }],
      ['One/Bass Cedar.wav', { heard: { onsetsSec: [0, 0.5] } }, { loop: ROUND, note: null }],
    ).map(pieceKeyWish(A_MINOR, false).grade)
    expect(note).toBe(1)
    expect(loop).toBe(unknown)
    expect(unknown).toBeLessThan(0.5)
  })

  /** What one chord is worth in A minor. */
  const chord = (root: number, mode: SoundKey['mode'], sure = 0.9): number => {
    const key = named({ root, mode }, sure)
    const [card] = read(['One/Piano Chord Alder.wav', {}, { loop: ENDS, note: null, key }])
    return pieceKeyWish(A_MINOR, false).grade(card)
  }

  it('is met by a chord that has its notes, and counts against one that has others', () => {
    const [own, relative, next, far] = [
      chord(9, 'minor'),
      chord(0, 'major'),
      chord(4, 'minor'), // All of its notes but one.
      chord(4, 'major'),
    ]
    expect(own).toBeGreaterThan(relative)
    expect(relative).toBeGreaterThan(0.8)
    expect(next).toBeLessThan(0)
    expect(far).toBeLessThan(next)
    // Nobody can say that against what has no key that is known.
    const [unknown] = read(['One/Piano Chord Birch.wav', {}, { loop: ENDS, note: null, key: null }])
    const grade = pieceKeyWish(A_MINOR, false).grade(unknown)
    expect(grade).toBeGreaterThan(0)
    expect(grade).toBeLessThan(relative)
  })

  it('is met by what can be moved there the less the farther that is, and so by a chord that has a note', () => {
    const key = named({ root: 11, mode: 'minor' } as const, 0.9) // Down two semitones.
    const [round, played, stays] = read(
      ['One/Piano Loop Alder.wav', { heard: { onsetsSec: [0, 0.5] } }, { loop: ROUND, key }],
      ['One/Piano Chord Birch.wav', {}, { loop: ENDS, note: named(59), key }],
      ['One/Piano Chord Cedar.wav', {}, { loop: ENDS, note: null, key }],
    ).map(pieceKeyWish(A_MINOR, false).grade)
    // Two semitones are a third of what a sound can be moved by.
    expect(round).toBeGreaterThan(0.6)
    expect(played).toBe(round)
    expect(stays).toBeLessThan(0)
  })

  it('is met by either chord that a letter can stand for, and by the one that a name says', () => {
    // C minor is none of its chords, and what is only called C may be the major one.
    expect(chord(0, 'minor', 0.7)).toBeLessThan(chord(0, 'minor', 0.5))
    expect(chord(0, 'minor', 0.5)).toBe(chord(0, 'major', 0.5))
  })
})

describe('what is like another', () => {
  it('goes round where that does, and may be a phrase where that is struck once', () => {
    const [model, once, phrase, round] = read(
      ['One/Flute Alder.wav', PLAYED, { loop: named(false, 1) }],
      ['One/Flute Birch.wav', PLAYED, { loop: named(false, 1) }],
      ['One/Flute Cedar.wav', PLAYED, { loop: PHRASE }],
      ['One/Flute Dogwood.wav', PLAYED, { loop: ROUND }],
    )
    expect([model, once, phrase, round].map(({ goes }) => goes)).toEqual([
      ...[null, null, 'on', 'round'],
    ])
    const { grade } = likeWish(model)
    expect(grade(phrase)).toBe(grade(once))
    expect(grade(round)).toBeLessThan(grade(once))
  })
})
