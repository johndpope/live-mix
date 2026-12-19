import { describe, expect, it } from 'vitest'
import {
  handed,
  handFor,
  handOf,
  HANDS,
  performNotes,
  type Performing,
  type PieceAt,
  readPerforming,
  type SectionAt,
  type StruckAt,
} from '../music/performing'
import { type JsonObject, type JsonValue } from '../../core/json'
import { FieldReader } from '../fields'
import { issueLine } from '../issues'
import { bankFinder, checkPiece } from '../piece'
import { perform } from '../piece/perform'
import { strikesOf } from '../piece/strikes'
import { timelineOf } from '../piece/clock'
import { Timeline } from '../piece/timeline'
import { codeIn, fileText, tablesOn } from './docs-pages'

const BPM = 120
/** A beat of 120 bpm, in seconds. */
const BEAT = 0.5

/** That each of these is what it should be, to a thousandth. */
function expectNear(values: readonly number[], wanted: readonly number[]): void {
  expect(values).toHaveLength(wanted.length)
  values.forEach((value, n) => {
    expect(value, `${value} is not ${wanted[n]}, ${n}`).toBeCloseTo(wanted[n], 3)
  })
}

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
/** One that strikes each note as hard as it is written, so that nothing but when it does is left. */
const level: Performing = { ...piano, voice: 0, contour: 0 }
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

  it('rolls a chord over 16, 29, 35 and 39 ms, by whether it has two, three, four or more notes', () => {
    // The lowest carries in a bass. Struck no harder than the others it is ahead of none, and they are rolled over it.
    const bass = { ...context(level), role: 'bass' }
    const over = [2, 3, 4, 5, 6].map((count) => {
      const chord = Array.from({ length: count }, (_, n) => note(0, 36 + 4 * n))
      return 1000 * Math.max(...performNotes(chord, bass).map(({ atSec }) => atSec))
    })
    expectNear(over, [16, 29, 35, 39, 39])
  })

  /** How late each note of a chord of these pitches is, in ms, whose highest is struck so many units harder than the rest. */
  const lateUnder = (units: number, pitches: readonly number[] = [60, 67]): number[] => {
    const top = pitches.length - 1
    const chord = pitches.map((pitch, n) => note(0, pitch, (60 + (n === top ? units : 0)) / 127))
    return performNotes(chord, context(level)).map(({ atSec }) => 1000 * atSec)
  }

  it('strikes the line 1.12 ms ahead for each unit it is struck harder, and 1.3, up to 36 of them', () => {
    const asked = [10, 20, 36, 60].map((units) => lateUnder(units))
    expectNear(
      asked.map(([low]) => low),
      [1.12 * 10 + 1.3, 1.12 * 20 + 1.3, 1.12 * 36 + 1.3, 1.12 * 36 + 1.3],
    )
    expect(asked.map(([, line]) => line)).toEqual([0, 0, 0, 0])
    // One that is struck softer than what is under it comes after that.
    expectNear(lateUnder(-20), [0, 1.12 * 20 - 1.3])
  })

  it('rolls what is under the line over what the line has left of that, all but the last of it', () => {
    const after = 1.12 * 10 + 1.3
    expectNear(lateUnder(10, [48, 55, 60, 72]), [
      ...[after, after + (35 - after) / 3, after + ((35 - after) * 2) / 3, 0],
    ])
    // Where the line is that far ahead by itself, all of it is struck at once.
    expectNear(lateUnder(36, [48, 55, 60, 72]), [...Array<number>(3).fill(1.12 * 36 + 1.3), 0])
  })

  it('moves no note by more than four tenths of the way to the next stroke', () => {
    // A chord every fiftieth of a second.
    const chords = [0, 0.04, 0.08].flatMap((beat) => [note(beat, 60, 0.4), note(beat, 72, 0.8)])
    const played = performNotes(chords, context(level))
    expectNear(played.map(({ atSec, beat }) => 1000 * (atSec - beat * BEAT)).slice(0, 4), [
      0.4 * 20,
      0,
      0.4 * 20,
      0,
    ])
  })

  it('does not put the line ahead of a chord it is struck no harder than', () => {
    const played = performNotes([note(0, 60), note(0, 64), note(0, 67)], context(level))
    // Nothing stands over anything, so the stroke is only rolled, not led.
    expect(msOf(played)[2]).toBe(0)
    expect(msOf(played)[0]).toBe(0)
  })

  it('strikes the bass of a part that carries from below, not its top', () => {
    const bass = { ...context(piano), role: 'bass' }
    const played = performNotes([note(0, 36), note(0, 48)], bass)
    expect(msOf(played)[0]).toBe(0)
    expect(msOf(played)[1]).toBeGreaterThan(0)
  })

  it('holds a note 50 ms into the next inside a line, and lets the last go at 0.82 of its length', () => {
    const lengths = (length: number): number[] =>
      performNotes([note(0, 60), note(1, 62), note(8, 65)], context({ ...piano, length })).map(
        ({ durSec }) => 1000 * durSec,
      )
    // The first two abut, so the first is held into the second. Nothing follows that for seven beats.
    expectNear(lengths(1).slice(0, 2), [500 + 50, 500 * 0.82])
    expectNear(lengths(0.5).slice(0, 2), [500 + 25, 500 * 0.91])
  })

  it('holds what comes last in a piece for as long as it is written', () => {
    const heldFor = (more: Partial<PieceAt> = {}): number | undefined =>
      performNotes([note(0, 60), note(8, 65)], { ...context(piano), ...more }).at(-1)?.durSec
    expect(heldFor()).toBe(BEAT)
    // It is no end where it goes round, or where another section follows.
    expect(heldFor({ loop: true })).toBeLessThan(0.9 * BEAT)
    const [section] = context(piano).sections
    const after = { ...section, name: 'after', beat: section.beats }
    expect(heldFor({ sections: [section, after] })).toBeLessThan(0.9 * BEAT)
  })

  it('lets a note go as early as the measuring found where a foot holds it', () => {
    const last = (over: Partial<Performing> = {}, pedals = false): number => {
      const at = { ...context({ ...piano, ...over }), pedals: () => pedals }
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
    // And a quarter of it is left, however much is asked for.
    expect(last({ length: 2, amount: 2 }, true)).toBeCloseTo(0.25, 2)
    expect(last({ length: 2, amount: 2 })).toBeCloseTo(0.28, 2)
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

describe('whose hand a sound is played by', () => {
  const by = (name: string, role = 'chords') => handFor(name, role, false)

  it('is read from what the sound is called', () => {
    expect(by('felt-piano')).toBe('piano')
    expect(by('violin-section', 'pad')).toBe('strings')
    expect(by('nylon-guitar', 'lead')).toBe('guitar')
    expect(by('Low flute', 'lead')).toBe('winds')
    expect(by('Kalimba')).toBe('plucked')
    expect(by('a-sound-with-no-word-in-it')).toBe('keys')
  })

  it('goes by whole words, however they are written', () => {
    expect(
      ['FELT_PIANO-2', 'ePiano', 'Night tines', 'Upright, 1910'].map((name) => by(name)),
    ).toEqual(Array(4).fill('piano'))
    // A strum, a beat, an organ, a hat and a bow, each inside another word.
    const inside = ['Instrument 4', 'Heartbeat', 'Organic', 'That one', 'Rainbow', 'Harpoon']
    expect(inside.map((name) => by(name))).toEqual(Array(6).fill('keys'))
  })

  it('goes by what is done with a string before what the string is of', () => {
    expect(by('Violin, pizzicato')).toBe('plucked')
    expect(by('Upright bass', 'bass')).toBe('plucked')
    expect(by('Bowed guitar')).toBe('strings')
    expect(by('Double bass, arco', 'bass')).toBe('strings')
    expect(by('Organ with flutes')).toBe('keys')
  })

  it('goes by its part in the mix where the name says nothing, or what cannot be', () => {
    expect(by('Anything', 'pluck')).toBe('plucked')
    expect(by('Anything', 'bell')).toBe('plucked')
    // Nothing is held with a bow or a breath that is let ring as soon as it is struck.
    expect(by('Two strings', 'pluck')).toBe('plucked')
    expect(by('Pipes at noon', 'bell')).toBe('plucked')
    expect(by('Two strings', 'pad')).toBe('strings')
    expect(by('Thirteen tines', 'pluck')).toBe('piano')
  })

  it('is that of a kit for a kit and for each of its drums, whatever they are called', () => {
    expect(handFor('anything-at-all', 'chords', true)).toBe('drums')
    for (const role of ['drums', 'kick', 'snare', 'hats', 'percussion']) {
      expect(by('A piano lid', role)).toBe('drums')
    }
  })
})

describe('what each hand does', () => {
  it('is what the page says of it', () => {
    const { head, rows } = tablesOn(fileText('docs/performing.md')).get('table: hands') ?? {
      ...{ head: [], rows: [] },
    }
    const shares = head.slice(1).flatMap(codeIn)
    const said = rows.map(([hand, ...cells]) => ({
      ...{ hand: codeIn(hand)[0], amount: 1 },
      ...Object.fromEntries(shares.map((share, n) => [share, Number(cells[n])])),
    }))
    expect(said).toHaveLength(HANDS.length)
    for (const hand of HANDS) expect(said).toContainEqual(handOf(hand))
  })
})

describe('what a document says of performing', () => {
  const read = (value: unknown, base?: Performing): Performing | undefined =>
    readPerforming(value, 'performing', new FieldReader(), base)

  it('takes a hand by its name', () => {
    expect(read('piano')?.hand).toBe('piano')
    expect(read('piano')?.amount).toBe(1)
  })

  it('takes true, and false for no hand at all', () => {
    expect(read(true, piano)?.amount).toBe(1)
    expect(read(false, piano)).toBeUndefined()
  })

  it('takes a share of each thing on its own', () => {
    const half = read({ hand: 'piano', bend: 0.5, lead: 0 })
    expect(half?.bend).toBe(0.5)
    expect(half?.lead).toBe(0)
    expect(half?.spread).toBe(1)
  })

  it('says whether one player plays it, where somebody does, and nothing of it else', () => {
    expect(read({ hand: 'strings', solo: true })).toMatchObject({ hand: 'strings', solo: true })
    expect(read({ solo: false })?.solo).toBe(false)
    // What a piece says of its parts holds for one that says nothing of it.
    const all = read({ solo: true })
    expect(read({ hand: 'strings' }, all)?.solo).toBe(true)
    expect(read({ solo: false }, all)?.solo).toBe(false)
    for (const value of ['strings', { hand: 'strings' }]) {
      expect(read(value)).not.toHaveProperty('solo')
    }
    const reader = new FieldReader()
    readPerforming({ solo: 'cello' }, 'performing', reader)
    expect(reader.issues.map(issueLine)).toEqual([
      'performing.solo: is "cello", where true or false is meant',
    ])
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

describe('a share under none', () => {
  const said = (share: string): string => {
    const reader = new FieldReader()
    readPerforming({ [share]: -0.6 }, 'performing', reader)
    return reader.issues.map(issueLine).join('\n')
  }

  it('is told how shorter notes are written, where it was to make them shorter', () => {
    expect(said('length')).toBe(
      'performing.length: how far a note is held over the next or let go before it goes from 0 to 2: ' +
        '-0.6 was brought to 0. Notes are made shorter where they are played: {"notes": "C4 E4", "hold": 0.5}',
    )
    expect(said('bend')).toMatch(/-0\.6 was brought to 0$/)
  })
})

describe('a piece that asks to be performed', () => {
  const LINE = '[C3 G3 E4]:2 [C3 G3 G4]:2 | [A2 E3 A4]:2 [A2 E3 G4]:1 r:1'
  const played = async (performing?: JsonValue, part: JsonObject = {}) => {
    const { piece, issues } = await checkPiece(
      {
        ...{ title: 'Two hands', tempo: 60, parts: { keys: { sound: 'felt-piano', ...part } } },
        ...{ sections: { A: { bars: 2, play: { keys: LINE } } }, form: 'A' },
        ...(performing === undefined ? {} : { performing }),
      },
      { finder: bankFinder },
    )
    if (!piece) throw new Error(`no piece: ${JSON.stringify(issues)}`)
    expect(issues.filter(({ kind }) => kind === 'wrong')).toEqual([])
    const [its] = perform(piece, new Timeline(piece.form, piece.loop))
    return its.notes
  }
  /** How far apart the notes of the first chord are struck, in milliseconds. */
  const apart = (notes: readonly StruckAt[]): number => {
    const first = notes.filter(({ beat }) => beat === 0).map(({ atSec }) => atSec)
    return Math.round((Math.max(...first) - Math.min(...first)) * 1000)
  }

  it('has the notes of a chord struck in one instant where it says nothing', async () => {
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

  it('is as late as its feel says, and a roll that is written comes on top of what its hand does', async () => {
    /** How long after its beat each note begins, in milliseconds, from the lowest of a chord to its highest. */
    const after = async (performing: boolean, more: JsonObject = {}): Promise<number[]> => {
      const notes = await played(performing, { feel: { loose: 0, touch: 0, shape: 0, ...more } })
      return [...notes]
        .sort((a, b) => a.beat - b.beat || a.note - b.note)
        .map(({ atSec, beat }) => 1000 * (atSec - beat))
    }
    const byHand = await after(true)
    expectNear(
      await after(true, { late: 20 }),
      byHand.map((ms) => ms + 20),
    )
    const rolled = await after(false, { roll: 60 })
    expectNear(rolled.slice(0, 3), [0, 30, 60])
    expectNear(
      await after(true, { roll: 60 }),
      byHand.map((ms, n) => ms + rolled[n]),
    )
  })

  it('takes a hand from the sound a part plays, and from the document before that', () => {
    const fully: Performing = {
      ...{ amount: 1, lead: 1, spread: 1, voice: 1, bend: 1, close: 1, length: 1, contour: 1 },
      depth: 1,
    }
    const at = (instrument: string) => handed({ ...context(fully), instrument })
    // A hand on strings spreads a chord; a mouth on one tube cannot.
    expect(at('felt-piano')?.spread).toBeGreaterThan(0)
    expect(at('flute')?.spread).toBe(0)
    expect(at('flute')?.hand).toBe('winds')
    // Where the document says whose hand it is, the sound is not asked.
    expect(handed({ ...context({ ...fully, hand: 'piano' }), instrument: 'flute' })?.spread).toBe(1)
  })

  it('is left to its feel where it is switched off for a part', async () => {
    const off = await played(true, { performing: false })
    // When each note begins, how long it is and how hard it is struck, as if nobody were asked to perform.
    expect(off).toEqual(await played())
    // That is not what is written: it strays a little, and its phrase grows.
    expect(off.some(({ atSec, beat }) => Math.abs(atSec - beat) > 0.001)).toBe(true)
    const units = off.map(({ gain }) => 127 * gain)
    expect(Math.max(...units) - Math.min(...units)).toBeGreaterThan(15)
  })

  it('is played as it is written where its feel does nothing either', async () => {
    const still = { loose: 0, touch: 0, shape: 0 }
    const notes = await played(true, { performing: false, feel: still })
    expect(notes).toHaveLength(12)
    // A beat is a second here, and nobody wrote a strength.
    expect(notes.map(({ atSec }) => atSec)).toEqual(notes.map(({ beat }) => beat))
    expect(new Set(notes.map(({ gain }) => gain))).toEqual(new Set([0.72]))
    expect(notes.map(({ durSec }) => durSec)).toEqual([...Array<number>(9).fill(2), 1, 1, 1])
  })

  it('lets the end of a phrase go earlier in each section where the part has a pedal', async () => {
    const section = { bars: 2, play: { keys: LINE } }
    const { piece } = await checkPiece(
      {
        ...{ title: 'Two hands', tempo: 60, performing: true },
        ...{ parts: { keys: { sound: 'felt-piano', pedal: 'chords' } } },
        sections: { Wet: section, Dry: { ...section, pedal: { keys: 'off' } }, Last: section },
        form: 'Wet Dry Last',
      },
      { finder: bankFinder },
    )
    if (!piece) throw new Error('no piece')
    // Before the foot: what the hand itself holds down, and lets go of.
    const [wet, dry, last] = strikesOf(piece, piece.parts[0], timelineOf(piece)).map(
      ({ strikes }) => strikes[strikes.length - 1].note.durSec,
    )
    expect(wet / dry).toBeCloseTo(0.55 / 0.82, 2)
    // And what the piece ends on is held as long as it is written.
    expect(last).toBeGreaterThan(1.1 * dry)
  })
})
