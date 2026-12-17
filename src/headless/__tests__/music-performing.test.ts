import { describe, expect, it } from 'vitest'
import {
  type Bend,
  bendTempo,
  factorAt,
  handed,
  handFor,
  handOf,
  performNotes,
  type Performing,
  readPerforming,
  type SectionAt,
  type StruckAt,
} from '../music/performing'
import { type JsonValue } from '../../core/json'
import { FieldReader } from '../fields'
import { bankFinder, checkPiece } from '../piece'
import { perform } from '../piece/perform'
import { strikesOf } from '../piece/strikes'
import { timelineOf } from '../piece/clock'
import { Timeline } from '../piece/timeline'

const BPM = 120
/** A beat of 120 bpm, in seconds. */
const BEAT = 0.5

const section = (over: Partial<SectionAt> = {}): SectionAt => ({
  ...{ name: 'a', round: 0, beat: 0, beats: 16, beatsPerBar: 4, bpm: [BPM, BPM] },
  ...{ steady: false },
  ...over,
})

/** A note on a beat, as long as a beat, struck as hard as the document asked. */
const note = (beat: number, pitch: number, gain = 0.72): StruckAt => ({
  atSec: beat * BEAT,
  durSec: BEAT,
  note: pitch,
  gain,
  beat,
})

const context = (performing: Performing, over: Partial<SectionAt> = {}) => ({
  ...{ part: 'keys', role: 'chords', instrument: 'felt-piano', drums: false },
  ...{ seed: 1, loop: false },
  ...{ sections: [section(over)], secondsAt: (beat: number) => beat * BEAT },
  ...{ beatAt: (sec: number) => sec / BEAT, performing },
})

const piano = handOf('piano')
/** Each note's millisecond, counted from the beat it is written on. */
const msOf = (notes: readonly StruckAt[]): number[] =>
  notes.map(({ atSec, beat }) => Math.round((atSec - beat * BEAT) * 1000))

describe('a part as it is performed', () => {
  it('gives back every note it was given, on the beat it was written on', () => {
    const written = [note(0, 60), note(0, 64), note(0, 67), note(1, 62), note(2, 65)]
    const played = performNotes(written, context(piano))
    expect(played).toHaveLength(written.length)
    expect(played.map(({ note: pitch }) => pitch)).toEqual([60, 64, 67, 62, 65])
    expect(played.map(({ beat }) => beat)).toEqual([0, 0, 0, 1, 2])
  })

  it('does nothing at all where none of it is asked for', () => {
    const written = [note(0, 60), note(0, 64), note(0, 67)]
    expect(performNotes(written, context({ ...piano, amount: 0 }))).toEqual(written)
  })

  it('strikes the line that carries a chord first, and the rest behind it', () => {
    const played = performNotes([note(0, 60), note(0, 64), note(0, 67)], context(piano))
    const [low, middle, high] = msOf(played)
    // The highest note carries a right hand, so it is struck on its own beat.
    expect(high).toBe(0)
    expect(low).toBeGreaterThan(0)
    expect(middle).toBeGreaterThan(low)
  })

  it('spreads a bigger chord wider than a smaller one, as it was measured', () => {
    const spread = (pitches: readonly number[]): number => {
      const played = performNotes(
        pitches.map((pitch) => note(0, pitch)),
        context(piano),
      )
      const ms = msOf(played)
      return Math.max(...ms) - Math.min(...ms)
    }
    const [two, three, four, five] = [
      spread([60, 67]),
      spread([60, 64, 67]),
      spread([60, 64, 67, 72]),
      spread([60, 64, 67, 72, 76]),
    ]
    expect(two).toBeLessThan(three)
    expect(three).toBeLessThan(four)
    expect(four).toBeLessThan(five)
    // The measured medians: 16, 29, 35 and 39 ms.
    expect(five).toBeLessThanOrEqual(39)
    expect(two).toBeGreaterThan(0)
  })

  it('does not put the line ahead of a chord it is struck no harder than', () => {
    const flat: Performing = { ...piano, voice: 0, contour: 0 }
    const played = performNotes([note(0, 60), note(0, 64), note(0, 67)], context(flat))
    // Nothing stands over anything, so the stroke is only rolled, not led.
    expect(msOf(played)[2]).toBe(0)
    expect(msOf(played)[0]).toBe(0)
  })

  it('strikes nothing harder than the document wrote it, and the line no softer', () => {
    const written = [note(0, 60), note(0, 64), note(0, 67)]
    const played = performNotes(written, context(piano))
    for (const [place, { gain }] of played.entries()) {
      expect(gain).toBeLessThanOrEqual(written[place].gain)
    }
    // The highest note carries this part, so it keeps what the document asked for.
    expect(played[2].gain).toBe(written[2].gain)
    // And the notes inside the stroke do not all stand alike.
    expect(new Set(played.map(({ gain }) => gain)).size).toBe(3)
  })

  it('does not run into the ceiling on a chord that is already struck hard', () => {
    const leanOf = (gain: number): number => {
      const chord = [note(0, 60, gain), note(0, 64, gain), note(0, 67, gain)]
      const played = performNotes(chord, context(piano))
      expect(played[2].gain).toBe(gain)
      return (played[2].gain - played[1].gain) * 127
    }
    // A chord written at the top leans exactly as far as the same chord written
    // low, in the velocity units a hand leans in, because every hand of this is a
    // cut and nothing is ever lifted into the ceiling.
    expect(leanOf(1)).toBeCloseTo(leanOf(0.5), 6)
    expect(leanOf(1)).toBeGreaterThan(1)
  })

  it('leans hardest on the line where the phrase is fullest', () => {
    // Twelve chords that abut, which is one phrase: it grows to the note it is
    // going to and falls away after it.
    const beats = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    const played = performNotes(
      beats.flatMap((beat) => [note(beat, 60), note(beat, 67)]),
      context(piano),
    )
    const leans = beats.map((_, i) => (played[2 * i + 1].gain - played[2 * i].gain) * 127)
    const most = Math.max(...leans)
    // At its fullest the line stands over the rest by what was measured of a
    // hand, 16.7 velocity units, and at the phrase's edges it hardly leans.
    expect(most).toBeCloseTo(16.7, 1)
    expect(leans[0]).toBeLessThan(3)
    expect(leans[leans.length - 1]).toBeLessThan(3)
    expect(leans.indexOf(most)).toBeGreaterThan(2)
  })

  it('strikes the bass of a part that carries from below, not its top', () => {
    const bass = { ...context(piano), role: 'bass' }
    const played = performNotes([note(0, 36), note(0, 48)], bass)
    expect(msOf(played)[0]).toBe(0)
    expect(msOf(played)[1]).toBeGreaterThan(0)
  })

  it('holds a note into the next inside a line and lets the last of one go early', () => {
    const played = performNotes([note(0, 60), note(1, 62), note(8, 65)], context(piano))
    // The first two abut, so the first is held into the second.
    expect(played[0].atSec + played[0].durSec).toBeGreaterThan(played[1].atSec)
    // Nothing follows the second for seven beats, so it is let go early.
    expect(played[1].durSec).toBeLessThan(BEAT)
  })

  it('lets a note go as early as the measuring found where a foot holds it', () => {
    const last = (over: Partial<typeof piano> = {}, pedals = false): number => {
      const at = { ...context({ ...piano, ...over }), pedals }
      const played = performNotes([note(0, 60), note(1, 62), note(8, 65)], at)
      return played[1].durSec / BEAT
    }
    // With no pedal the hand stays mild, because nothing would hold the sound.
    expect(last()).toBeCloseTo(0.82, 2)
    // With one, it lets go at what was measured over whole performances, and
    // the string rings on until the dampers come back.
    expect(last({}, true)).toBeCloseTo(0.55, 2)
    // Either way, half as much asked for is half as far from the written length.
    expect(last({ length: 0.5 }, true)).toBeCloseTo(0.775, 2)
  })

  it('leaves a note that is written to ring past the next stroke alone', () => {
    const held: StruckAt = { ...note(0, 60), durSec: 8 }
    const played = performNotes([held, note(1, 62)], context(piano))
    expect(played[0].durSec).toBe(8)
  })

  it('does nothing to a kit', () => {
    const drums = { ...context(handOf('drums')), drums: true, role: 'drums' }
    const written = [note(0, 36), note(0, 42), note(1, 38)]
    expect(performNotes(written, drums)).toEqual(written)
  })
})

describe('the clock a piece is played against', () => {
  const lines = (notes: readonly StruckAt[]) => [{ ...player, notes }]
  const player = { part: 'keys', role: 'chords', instrument: 'felt-piano', drums: false }
  const at = (sections: readonly SectionAt[], performing: Performing) => ({
    ...{ seed: 1, loop: false, sections, performing },
    ...{ secondsAt: (beat: number) => beat * BEAT, beatAt: (sec: number) => sec / BEAT },
  })
  /** A line of one note to the beat, resting where a phrase should end. */
  const walk = (beats: readonly number[]): StruckAt[] => beats.map((beat) => note(beat, 64))

  it('is empty where nothing is bent, and the piece keeps the tempo it is written at', () => {
    const still = { ...piano, bend: 0, close: 0 }
    expect(bendTempo(lines(walk([0, 1, 2, 3])), at([section()], still))).toEqual([])
    expect(factorAt([], 2)).toBe(1)
  })

  it('leaves a section alone where a loop plays in it and keeps one tempo', () => {
    const steady = [section({ beats: 8, steady: true })]
    expect(
      bendTempo(lines(walk([0, 1, 2, 3, 4, 5, 6, 7])), at(steady, { ...piano, close: 0 })),
    ).toEqual([])
  })

  it('slows at the end of a phrase', () => {
    const notes = walk([0, 1, 2, 3, 4, 5, 6, 7])
    const curve = bendTempo(lines(notes), at([section({ beats: 8 })], { ...piano, close: 0 }))
    expect(curve.length).toBeGreaterThan(0)
    expect(factorAt(curve, 7.9)).toBeLessThan(1)
  })

  it('comes to a stop at the very end, and never further than a player would go', () => {
    const notes = walk([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
    const curve = bendTempo(lines(notes), at([section()], piano))
    const end = factorAt(curve, 16)
    // The measured fit leaves 0.43 of the tempo at the end where the slowing is full.
    expect(end).toBeGreaterThan(0.4)
    expect(end).toBeLessThan(0.5)
    expect(factorAt(curve, 12)).toBeGreaterThan(end)
  })

  it('falls away faster the nearer the end it comes', () => {
    const notes = walk([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
    const curve = bendTempo(lines(notes), at([section()], { ...piano, bend: 0 }))
    const fell = (from: number, to: number): number => factorAt(curve, from) - factorAt(curve, to)
    expect(fell(14, 15)).toBeGreaterThan(fell(10, 11))
  })

  it('keeps every point inside what a player would do', () => {
    const notes = walk([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
    const curve: Bend[] = bendTempo(lines(notes), at([section()], { ...piano, amount: 4 }))
    for (const [, factor] of curve) {
      expect(factor).toBeGreaterThanOrEqual(0.4)
      expect(factor).toBeLessThanOrEqual(1.45)
    }
  })

  it('is one clock, made of the phrases of every part together', () => {
    const left = walk([0, 2, 4, 6])
    const right = walk([1, 3, 5, 7])
    const one = bendTempo(
      [
        { ...player, notes: left },
        { ...player, notes: right },
      ],
      at([section({ beats: 8 })], { ...piano, close: 0 }),
    )
    const alone = bendTempo(lines(left), at([section({ beats: 8 })], { ...piano, close: 0 }))
    expect(one).not.toEqual(alone)
  })
})

describe('whose hand a sound is played by', () => {
  it('is read from what the sound is called', () => {
    expect(handFor('felt-piano', 'chords', false)).toBe('piano')
    expect(handFor('violin-section', 'pad', false)).toBe('strings')
    expect(handFor('nylon-guitar', 'lead', false)).toBe('guitar')
    expect(handFor('anything-at-all', 'kit', true)).toBe('drums')
    expect(handFor('a-sound-with-no-word-in-it', 'chords', false)).toBe('keys')
  })
})

describe('what a document says of performing', () => {
  const read = (value: unknown, base?: Performing): Performing | undefined =>
    readPerforming(value, 'performing', new FieldReader(), base)

  it('takes a hand by its name', () => {
    expect(read('piano')?.hand).toBe('piano')
    expect(read('piano')?.amount).toBe(1)
  })

  it('takes true, and false leaves the notes as they are written', () => {
    expect(read(true, piano)?.amount).toBe(1)
    expect(read(false, piano)).toBeUndefined()
  })

  it('takes a share of each thing on its own', () => {
    const half = read({ hand: 'piano', bend: 0.5, lead: 0 })
    expect(half?.bend).toBe(0.5)
    expect(half?.lead).toBe(0)
    expect(half?.spread).toBe(1)
  })

  it('is nothing where it is left out, which is the piece as it is written', () => {
    expect(read(undefined)).toBeUndefined()
  })

  it('says what is wrong rather than bringing a share in silently', () => {
    const reader = new FieldReader()
    readPerforming({ hand: 'piano', bend: 9 }, 'performing', reader)
    expect(reader.issues.length).toBeGreaterThan(0)
  })
})

describe('a piece that asks to be performed', () => {
  const LINE = '[C3 G3 E4]:2 [C3 G3 G4]:2 | [A2 E3 A4]:2 [A2 E3 G4]:1 r:1'
  const played = async (performing?: JsonValue) => {
    const { piece, issues } = await checkPiece(
      {
        ...{ title: 'Two hands', tempo: 60, parts: { keys: { sound: 'felt-piano' } } },
        ...{ sections: { A: { bars: 2, play: { keys: LINE } } }, form: 'A' },
        ...(performing === undefined ? {} : { performing }),
      },
      { finder: bankFinder },
    )
    if (!piece) throw new Error(`no piece: ${JSON.stringify(issues)}`)
    expect(issues.filter(({ kind }) => kind === 'wrong')).toEqual([])
    const [part] = perform(piece, new Timeline(piece.form, piece.loop))
    return part.notes
  }
  /** How far apart the notes of the first chord are struck, in milliseconds. */
  const apart = (notes: readonly StruckAt[]): number => {
    const first = notes.filter(({ beat }) => beat === 0).map(({ atSec }) => atSec)
    return Math.round((Math.max(...first) - Math.min(...first)) * 1000)
  }

  it('is played as it is written where it says nothing', async () => {
    expect(apart(await played())).toBe(0)
  })

  it('rolls its chords and leans on its line where it says so', async () => {
    const notes = await played(true)
    expect(apart(notes)).toBeGreaterThan(5)
    const first = notes.filter(({ beat }) => beat === 0)
    const top = first.find(({ note: pitch }) => pitch === 64)
    expect(top?.atSec).toBeCloseTo(0, 3)
    expect(new Set(first.map(({ gain }) => gain)).size).toBe(3)
  })

  it('takes a hand from the sound a part plays, and from the document before that', () => {
    const fully: Performing = {
      ...{ amount: 1, lead: 1, spread: 1, voice: 1, bend: 1, close: 1, length: 1, contour: 1 },
    }
    const at = (instrument: string) => handed({ ...context(fully), instrument })
    // A hand on strings spreads a chord; a mouth on one tube cannot.
    expect(at('felt-piano').spread).toBeGreaterThan(0)
    expect(at('flute').spread).toBe(0)
    expect(at('flute').hand).toBe('winds')
    // Where the document says whose hand it is, the sound is not asked.
    expect(handed({ ...context({ ...fully, hand: 'piano' }), instrument: 'flute' }).spread).toBe(1)
  })

  it('lets its notes go earlier where the document gives the part a pedal', async () => {
    const lastOf = async (pedal?: JsonValue): Promise<number> => {
      const { piece } = await checkPiece(
        {
          ...{ title: 'Two hands', tempo: 60, performing: true },
          ...{ parts: { keys: { sound: 'felt-piano', ...(pedal ? { pedal } : {}) } } },
          ...{ sections: { A: { bars: 2, play: { keys: LINE } } }, form: 'A' },
        },
        { finder: bankFinder },
      )
      if (!piece) throw new Error('no piece')
      // Before the foot: what the hand itself holds down, and lets go of.
      const struck = strikesOf(piece, piece.parts[0], timelineOf(piece))
      const notes = struck.flatMap(({ strikes }) => strikes.map(({ note }) => note))
      const last = notes[notes.length - 1]
      return last.durSec
    }
    const alone = await lastOf()
    const footed = await lastOf({ change: 'chords', depth: 1 })
    expect(footed).toBeLessThan(alone)
    expect(footed / alone).toBeCloseTo(0.55 / 0.82, 2)
  })

  it('is left exactly as written where it is switched off for a part', async () => {
    const { piece } = await checkPiece(
      {
        ...{ title: 'Two hands', tempo: 60, performing: true },
        ...{ parts: { keys: { sound: 'felt-piano', performing: false } } },
        ...{ sections: { A: { bars: 2, play: { keys: LINE } } }, form: 'A' },
      },
      { finder: bankFinder },
    )
    if (!piece) throw new Error('no piece')
    const [part] = perform(piece, new Timeline(piece.form, piece.loop))
    expect(apart(part.notes)).toBe(0)
  })
})
