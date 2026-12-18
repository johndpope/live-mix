import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { readChord, readChords } from '../music/chords'
import { follow, type FollowOptions } from '../music/follow'
import { readRhythm } from '../music/steps'
import { type BarShape, type BeatNote, type TimedChord, VELOCITY } from '../music/types'

const bars = (count: number): BarShape => ({ beatsPerBar: 4, bars: count })

/** Chords written with bar lines, one read per bar written. */
const progression = (text: string): readonly TimedChord[] => {
  const { value, issues } = readChords(text, bars(text.split('|').length))
  expect(issues, text).toEqual([])
  return value
}

const options = (more: Partial<FollowOptions> = {}): FollowOptions => ({
  ...{ style: 'chords', low: 48, high: 84, seed: 1, place: ['keys', 'A'], shape: bars(4) },
  ...more,
})

/** The notes at each time there are any, lowest first. */
const struck = (notes: readonly BeatNote[]): number[][] => {
  const at = new Map<number, number[]>()
  for (const { beat, note } of notes) at.set(beat, [...(at.get(beat) ?? []), note])
  return [...at.values()].map((chord) => chord.sort((a, b) => a - b))
}

const classes = (notes: readonly number[]): number[] =>
  notes.map((note) => note % 12).sort((a, b) => a - b)

/** Whether no two neighbours stand closer than three semitones under C3. */
const clear = (chord: readonly number[]): boolean =>
  chord.every((note, i) => i === 0 || note >= 48 || note - chord[i - 1] >= 3)

/**
 * Whether two notes of a chord rub because they lie low: a half step apart
 * under E3, or with no third note beside them, a half step and an octave over
 * a note under D4 that has no major third over it, or a major seventh under D3.
 */
const rubs = (chord: readonly number[]): boolean =>
  chord.some((low) => {
    const over = new Set(chord.map((note) => (note - low + 120) % 12))
    return chord.some((note) => {
      const half = note - low
      if (half === 1) return low < 52 || (note < 62 && over.size < 3)
      return (half === 13 && low < 62 && !over.has(4)) || (half === 11 && note < 50)
    })
  })

const moved = (from: readonly number[], to: readonly number[]): number =>
  to.reduce((sum, note, i) => sum + Math.abs(note - from[i]), 0)

/** Every way there is to set out the pitch classes of a chord in a range, each way lowest first. */
function arrangements(chord: readonly number[], low: number, high: number): number[][] {
  let ways: number[][] = [[]]
  for (const one of classes(chord)) {
    const places = Array.from({ length: high - low + 1 }, (_, i) => low + i)
    ways = ways.flatMap((way) =>
      places
        .filter((note) => note % 12 === one)
        // The same class twice is one way and not two.
        .filter((note) => way.every((other) => other % 12 !== one || other < note))
        .map((note) => [...way, note]),
    )
  }
  return ways.map((way) => way.sort((a, b) => a - b)).filter(clear)
}

const SYMBOLS = [
  ...['Dm9', 'G7', 'Cmaj7', 'A7b9', 'F', 'Bb13', 'Em', 'F#m7b5', 'B7', 'Ebmaj9', 'Abm6', 'C#dim7'],
  ...['Gsus4', 'D5', 'E7#9', 'C6/9', 'A/C#', 'Faug', 'Bbadd9', 'G11', 'Db7alt', 'Fm11'],
]

describe('chords that are held', () => {
  it('sound from where each one stands for as long as it stands', () => {
    const { notes, last } = follow(progression('Dm7:3 G7 | N.C. | Cmaj7'), options())
    expect(notes).toHaveLength(12)
    expect(new Set(notes.map(({ beat, beats }) => `${beat} for ${beats}`))).toEqual(
      new Set(['0 for 3', '3 for 1', '8 for 4']),
    )
    expect(new Set(notes.map(({ velocity }) => velocity))).toEqual(new Set([VELOCITY.plain]))
    const voicings = struck(notes)
    expect(voicings.map(classes)).toEqual([
      [0, 2, 5, 9],
      [2, 5, 7, 11],
      [0, 4, 7, 11],
    ])
    expect(last).toEqual(voicings[2])
  })

  it('move no more than they have to, from chord to chord', () => {
    const random = seededRandom(7, 'progressions')
    for (const [low, high] of [
      [48, 84],
      [40, 70],
      [36, 62],
      [60, 79],
      [55, 91],
    ]) {
      for (const voices of [3, 4, 5, 6]) {
        const text = Array.from(
          { length: 12 },
          () => SYMBOLS[Math.floor(random() * SYMBOLS.length)],
        ).join(' | ')
        const { notes } = follow(progression(text), options({ low, high, voices }))
        const voicings = struck(notes)
        expect(voicings).toHaveLength(12)
        voicings.forEach((voicing, i) => {
          const name = `${text}, ${voices} voices from ${low} to ${high}, bar ${i + 1}`
          // A chord of two notes may have fewer places in the range than there are voices.
          const places = Array.from({ length: high - low + 1 }, (_, at) => low + at).filter(
            (note) => voicing.some((other) => other % 12 === note % 12),
          )
          expect(voicing, name).toHaveLength(Math.min(voices, places.length))
          expect(voicing[0], name).toBeGreaterThanOrEqual(low)
          expect(voicing[voicing.length - 1], name).toBeLessThanOrEqual(high)
          expect(clear(voicing), name).toBe(true)
          const ways = arrangements(voicing, low, high)
          const clean = ways.filter((way) => !rubs(way))
          expect(rubs(voicing), name).toBe(clean.length === 0)
          if (voicings[i - 1]?.length !== voicing.length) return
          const least = (clean.length > 0 ? clean : ways).reduce(
            (best, way) => Math.min(best, moved(voicings[i - 1], way)),
            Infinity,
          )
          expect(moved(voicings[i - 1], voicing), name).toBe(least)
        })
      }
    }
  })

  it('go past a way in which two notes rub low down, to the nearest in which none do', () => {
    const next = (symbol: string, from: number[], more: Partial<FollowOptions> = {}): number[][] =>
      struck(follow(progression(symbol), options({ from, ...more })).notes)
    // Eb4 lies a half step and an octave over D3. With Eb3 and D4 each moves by one, and no more.
    expect(next('Ebmaj7', [50, 58, 63, 67])).toEqual([[51, 58, 62, 67]])
    // Eb3 and D3 are a half step apart under E3, and Eb4 is as near to D3 as it was.
    expect(next('Ebmaj7', [50, 51, 55, 58])).toEqual([[51, 55, 58, 62]])
    // C#2 and C3 are a major seventh apart under D3, and two of the four go four half steps to part them.
    expect(next('Dbmaj7', [37, 48, 53, 56], { low: 36 })).toEqual([[37, 44, 53, 60]])
  })

  it('keep what rubs where the chord is called after it, or where it lies high enough', () => {
    const stays = (symbol: string, from: number[]): void => {
      expect(struck(follow(progression(symbol), options({ from })).notes), symbol).toEqual([from])
    }
    // The flat ninth over its root, with the third between them.
    stays('A7b9', [57, 61, 67, 70])
    stays('Cmaj7', [59, 60, 64, 67])
    stays('Ebmaj7', [62, 67, 70, 75])
  })

  it('have the nearest notes where each way has two that rub', () => {
    // One octave has one place for each of them, and D#3 lies right under E3.
    const { notes } = follow(progression('Emaj7'), options({ high: 60 }))
    expect(struck(notes)).toEqual([[51, 52, 56, 59]])
  })

  it('begin near the middle of the range, or where the chords before ended', () => {
    for (const symbol of SYMBOLS) {
      for (const [low, high] of [
        [48, 84],
        [36, 72],
        [60, 96],
      ]) {
        const [first] = struck(follow(progression(symbol), options({ low, high })).notes)
        const middle = first.reduce((sum, note) => sum + note, 0) / first.length
        expect(Math.abs(middle - (low + high) / 2), `${symbol} from ${low}`).toBeLessThan(3.5)
      }
    }
    const from = [72, 76, 79, 83]
    const { notes } = follow(progression('Am7'), options({ from }))
    // Of C E G B, only the B has to move, to the A under it.
    expect(struck(notes)).toEqual([[72, 76, 79, 81]])
    expect(follow([], options({ from }))).toEqual({ notes: [], last: from })
  })

  it('keep the third and the seventh, and leave out the fifth and then the root', () => {
    const left = (symbol: string, voices: number): number[] =>
      classes(struck(follow(progression(symbol), options({ voices })).notes)[0])
    // D F A C E, without the A, then without the D, then without the E.
    expect(left('Dm9', 5)).toEqual([0, 2, 4, 5, 9])
    expect(left('Dm9', 4)).toEqual([0, 2, 4, 5])
    expect(left('Dm9', 3)).toEqual([0, 4, 5])
    expect(left('Dm9', 2)).toEqual([0, 5])
    // Bb D F Ab C G: the thirteenth goes last of what is stacked on the seventh.
    expect(left('Bb13', 3)).toEqual([2, 7, 8])
    expect(left('C7', 3)).toEqual([0, 4, 10])
    // A fifth that is lowered is what the chord is called after, so the root goes first.
    expect(left('Cm7b5', 3)).toEqual([3, 6, 10])
  })

  it('double the root, then the fifth, when there are fewer notes than voices', () => {
    const of = (symbol: string, voices: number): number[] =>
      classes(struck(follow(progression(symbol), options({ voices })).notes)[0])
    expect(of('C', 4)).toEqual([0, 0, 4, 7])
    expect(of('C', 5)).toEqual([0, 0, 4, 7, 7])
    expect(of('C5', 4)).toEqual([0, 0, 7, 7])
    // Three octaves hold ten notes of the chord, and eight voices are the most there can be.
    expect(of('C', 8)).toHaveLength(8)
    expect(of('C', 12)).toHaveLength(8)
  })

  it('stand wide apart under C3', () => {
    for (const symbol of SYMBOLS) {
      for (const voices of [3, 4, 5]) {
        const { notes } = follow(progression(symbol), options({ low: 28, high: 52, voices }))
        const [voicing] = struck(notes)
        expect(clear(voicing), `${symbol}: ${voicing.join(' ')}`).toBe(true)
      }
    }
    // An octave with no room for all of them holds as many as it has room for.
    const { notes } = follow(progression('Dm9'), options({ low: 36, high: 47 }))
    expect(notes.length).toBeGreaterThan(1)
    expect(clear(struck(notes)[0])).toBe(true)
  })
})

describe('chords that are struck', () => {
  it('sound at each hit of a rhythm, as hard as it says, and not where there is no chord', () => {
    const rhythm = readRhythm('X..x..o.', { beatsPerBar: 4, bars: 2 }, { step: 0.5 }).value
    const { notes } = follow(progression('Am | N.C.'), options({ rhythm, voices: 3 }))
    expect([...new Set(notes.map(({ beat }) => beat))]).toEqual([0, 1.5, 3])
    expect(notes.filter((_, i) => i % 3 === 0).map(({ beats }) => beats)).toEqual([1.5, 1.5, 1])
    expect(notes.filter((_, i) => i % 3 === 0).map(({ velocity }) => velocity)).toEqual([
      VELOCITY.accent,
      VELOCITY.plain,
      VELOCITY.soft,
    ])
    // The same voicing each time.
    expect(new Set(struck(notes).map((chord) => chord.join(' '))).size).toBe(1)
    const softer = follow(progression('Am | N.C.'), options({ rhythm, voices: 1, velocity: 0.36 }))
    expect(softer.notes[0].velocity).toBeCloseTo(0.48, 10)
    const louder = follow(progression('Am | N.C.'), options({ rhythm, voices: 1, velocity: 0.9 }))
    expect(louder.notes[0].velocity).toBe(1)
  })

  it('sound every so many beats from where each one begins, and never past its end', () => {
    const { notes } = follow(progression('Am | F:2.5 G'), options({ every: 1, voices: 1 }))
    expect(notes.map(({ beat, beats }) => [beat, beats])).toEqual([
      ...[0, 1, 2, 3, 4, 5].map((beat) => [beat, 1]),
      [6, 0.5],
      [6.5, 1],
      [7.5, 0.5],
    ])
  })

  it('are not heard where no hit falls on them, and are not moved to or from', () => {
    // One hit where the first bar begins and one where the third does.
    const rhythm = readRhythm('x...|....', bars(4), { step: 1 }).value
    const chords = progression('C | F | C Ebm7 | C')
    const [first, third, ...more] = struck(follow(chords, options({ rhythm })).notes)
    expect(more).toEqual([])
    // By way of the F, the second C would stand somewhere else.
    expect(third).toEqual(first)
    expect(struck(follow(chords, options()).notes)[2]).not.toEqual(first)
    for (const style of ['arp', 'strum'] as const) {
      const { notes } = follow(chords, options({ style, rhythm, voices: 1 }))
      expect(notes.map(({ beat }) => beat)).toEqual([0, 8])
    }
    for (const line of ['roots', 'octaves', 'fifths', 'walk'] as const) {
      const { notes } = follow(chords, options({ style: 'bass', line, low: 28, rhythm }))
      expect(notes, line).toEqual([
        { beat: 0, beats: 4, note: 36, velocity: VELOCITY.plain },
        { beat: 8, beats: 2, note: 36, velocity: VELOCITY.plain },
      ])
    }
  })

  it('are let go before the next hit or after it, by as much as they are told to hold', () => {
    const beats = (more: Partial<FollowOptions>): number[] =>
      follow(progression('Am'), options({ voices: 1, ...more })).notes.map((note) => note.beats)
    expect(beats({ every: 2, hold: 0.5 })).toEqual([1, 1])
    expect(beats({ hold: 0.25 })).toEqual([1])
    // From a twentieth of the time: a note held for none of it would be none.
    expect(beats({ hold: 0 })).toEqual([0.2])
    const rhythm = readRhythm('x..x', bars(1), { step: 1 }).value
    expect(beats({ rhythm, hold: 0.5 })).toEqual([1.5, 0.5])
    // What is held into the next hit goes over the end of its chord as well.
    expect(beats({ every: 2, hold: 1.25 })).toEqual([2.5, 2.5])
    expect(beats({ rhythm, hold: 1.5 })).toEqual([4.5, 1.5])
  })

  it('are given the time to the next hit or to the end of their chord, however long they are held', () => {
    // The first of two chords is struck in the middle of its bar, and so is the second.
    const rhythm = readRhythm('..x.', bars(2), { step: 1 }).value
    const given = (hold?: number): (number | undefined)[][] =>
      follow(progression('Am | Dm'), options({ voices: 1, rhythm, hold })).notes.map((note) => [
        note.beats,
        note.given,
      ])
    // A hold is a share of the time to the next hit, which is cut where the chord ends.
    expect(given(0.25)).toEqual([
      [1, 2],
      [0.5, 2],
    ])
    expect(given(0.5)).toEqual([
      [2, 2],
      [1, 2],
    ])
    expect(given(1.5)).toEqual([
      [3, 2],
      [3, 2],
    ])
    expect(given()).toEqual([
      [2, undefined],
      [2, undefined],
    ])
    // Each string of a strum has the less of it the later it comes.
    const strings = follow(progression('Am'), options({ style: 'strum', hold: 0.5 })).notes
    expect(strings.length).toBeGreaterThan(2)
    for (const { beat, beats, given: its = 0 } of strings) {
      expect(beat + beats).toBeCloseTo(2, 9)
      expect(beat + its).toBeCloseTo(4, 9)
    }
  })
})

describe('an arpeggio', () => {
  const held = struck(follow(progression('Cmaj7'), options()).notes)[0]
  const played = (more: Partial<FollowOptions> = {}, text = 'Cmaj7'): readonly BeatNote[] =>
    follow(progression(text), options({ style: 'arp', ...more })).notes
  const order = (more: Partial<FollowOptions>): number[] =>
    played(more).map(({ note }) => held.indexOf(note))

  it('plays the chord one note at a time, twice a beat when nothing else is said', () => {
    expect(played().map(({ beat, beats }) => [beat, beats])).toEqual(
      [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((beat) => [beat, 0.5]),
    )
    expect(order({})).toEqual([0, 1, 2, 3, 0, 1, 2, 3])
    expect(order({ every: 1 })).toEqual([0, 1, 2, 3])
    const rhythm = readRhythm('x.xx', bars(1), { step: 1 }).value
    expect(played({ rhythm }).map(({ beat }) => beat)).toEqual([0, 2, 3])
  })

  it('goes up, down, both ways without playing an end twice, or in no order', () => {
    expect(order({ order: 'up' })).toEqual([0, 1, 2, 3, 0, 1, 2, 3])
    expect(order({ order: 'down' })).toEqual([3, 2, 1, 0, 3, 2, 1, 0])
    expect(order({ order: 'up-down' })).toEqual([0, 1, 2, 3, 2, 1, 0, 1])
    const random = order({ order: 'random', every: 0.25 })
    expect(new Set(random)).toEqual(new Set([0, 1, 2, 3]))
    expect(random).not.toEqual(order({ order: 'up', every: 0.25 }))
    expect(order({ order: 'up-down', voices: 1 })).toHaveLength(8)
  })

  it('begins again with each chord', () => {
    const notes = played({ every: 1.5 }, 'Cmaj7 | Am7')
    expect(notes.map(({ beat }) => beat)).toEqual([0, 1.5, 3, 4, 5.5, 7])
    const second = struck(follow(progression('Cmaj7 | Am7'), options()).notes)[1]
    expect(notes[3].note).toBe(second[0])
  })
})

describe('a strum', () => {
  it('goes over the strings one after the other, down and up in turn', () => {
    const { notes } = follow(progression('Em7'), options({ style: 'strum', every: 2 }))
    const held = struck(follow(progression('Em7'), options()).notes)[0]
    expect(notes.map(({ note }) => note)).toEqual([...held, ...[...held].reverse()])
    notes.forEach(({ beat, beats }, i) => {
      expect(beat).toBeCloseTo(i < 4 ? i * 0.04 : 2 + (i - 4) * 0.04, 10)
      // They ring until the next one.
      expect(beat + beats).toBeCloseTo(i < 4 ? 2 : 4, 10)
    })
    // Each knows the stroke that it is a string of, and a chord that is struck at once has none.
    expect(notes.map(({ stroke }) => stroke)).toEqual([0, 0, 0, 0, 2, 2, 2, 2])
    const [chord] = follow(progression('Em7'), options()).notes
    expect(chord.stroke).toBeUndefined()
    const wide = follow(progression('Em7'), options({ style: 'strum', spread: 0.1 })).notes
    expect(wide[3].beat).toBeCloseTo(0.3, 10)
  })

  it('leaves every string a length, however wide it is spread', () => {
    const { notes } = follow(
      progression('Em7'),
      options({ style: 'strum', every: 0.25, spread: 1, voices: 6 }),
    )
    expect(notes).toHaveLength(96)
    for (const { beat, beats } of notes) {
      expect(beats).toBeGreaterThan(0)
      expect(beat + beats).toBeLessThanOrEqual(4 + 1e-9)
    }
    // The last of them is struck half way to the next stroke, or to where they are let go.
    for (const [hold, last] of [
      [0.5, 0.5],
      [1, 1],
      [1.5, 1],
    ]) {
      const wide = options({ style: 'strum', every: 2, spread: 1, hold })
      const strings = follow(progression('Em7'), wide).notes
      expect(strings[3].beat, `${hold}`).toBeCloseTo(last, 9)
      expect(strings[3].beats, `${hold}`).toBeCloseTo(2 * hold - last, 9)
    }
  })
})

describe('a bass line', () => {
  const bass = (text: string, more: Partial<FollowOptions> = {}): readonly BeatNote[] =>
    follow(progression(text), options({ style: 'bass', low: 28, high: 60, ...more })).notes

  it('plays the note under each chord, in the lowest octave there is', () => {
    const notes = bass('Dm9 | A/C# | E7 | Eb')
    // E1 is 28, so D and C# stand above it and D# too.
    expect(notes.map(({ note }) => note)).toEqual([38, 37, 28, 39])
    expect(notes.map(({ beat, beats }) => [beat, beats])).toEqual([
      [0, 4],
      [4, 4],
      [8, 4],
      [12, 4],
    ])
    expect(bass('Dm9', { every: 1 }).map(({ note }) => note)).toEqual([38, 38, 38, 38])
  })

  it('leaves the voicing it is handed as it was, for the chords that go on from there', () => {
    const from = [60, 65, 69]
    for (const line of ['roots', 'octaves', 'fifths', 'walk'] as const) {
      const bass = options({ style: 'bass', line, low: 28, from })
      expect(follow(progression('Dm9 | G7'), bass).last, line).toEqual(from)
    }
  })

  it('goes between the note and its octave, or its fifth, on every beat or at each hit', () => {
    expect(bass('Dm9', { line: 'octaves' }).map(({ note }) => note)).toEqual([38, 50, 38, 50])
    expect(bass('Dm9', { line: 'octaves', every: 2 }).map(({ note }) => note)).toEqual([38, 50])
    expect(bass('Dm9', { line: 'fifths' }).map(({ note }) => note)).toEqual([38, 45, 38, 45])
    // The fifth of B half diminished is F, and of C over G it is the G it stands on.
    expect(bass('Bm7b5', { line: 'fifths' }).map(({ note }) => note)).toEqual([35, 41, 35, 41])
    expect(bass('C/G', { line: 'fifths' }).map(({ note }) => note)).toEqual([31, 36, 31, 36])
    // Where the octave above is out of reach it stays where it is.
    expect(bass('Dm9', { line: 'octaves', high: 45 }).map(({ note }) => note)).toEqual([
      ...[38, 38, 38, 38],
    ])
  })

  it('walks a note a beat, from each bass note to the next by a step or a fifth', () => {
    const random = seededRandom(3, 'walks')
    const pick = (): string => SYMBOLS[Math.floor(random() * SYMBOLS.length)]
    const arrivals = new Set<number>()
    for (let seed = 0; seed < 60; seed += 1) {
      const text = Array.from({ length: 8 }, (_, i) =>
        i % 3 === 2 ? `${pick()} ${pick()}` : pick(),
      ).join(' | ')
      const chords = progression(text)
      const notes = bass(text, { line: 'walk', seed })
      expect(notes.map(({ beat, beats }) => [beat, beats])).toEqual(
        Array.from({ length: 32 }, (_, beat) => [beat, 1]),
      )
      const line = notes.map(({ note }) => note)
      for (const { beat: begins, beats, chord } of chords) {
        const name = `${text}, seed ${seed}, beat ${begins}: ${line.join(' ')}`
        if (!chord) throw new Error('no chord')
        const own = (note: number): boolean =>
          [chord.bass, ...chord.tones.map((tone) => (chord.root + tone) % 12)].includes(note % 12)
        expect(line[begins] % 12, name).toBe(chord.bass)
        expect(line[begins], name).toBeLessThan(40)
        for (let beat = begins; beat < begins + beats; beat += 1) {
          const [note, next] = [line[beat], line[beat + 1]]
          expect(note >= 28 && note <= 60, name).toBe(true)
          expect(next, name).not.toBe(note)
          const changes = beat === begins + beats - 1 && next !== undefined
          if (changes) expect([1, 2, 7], name).toContain(Math.abs(next - note))
          if (changes) arrivals.add(Math.abs(next - note))
          if (own(note)) continue
          // A note that is not the chord's goes on by a step, and comes by one unless it is the
          // last before the next chord, which some chords can be reached by in no other way.
          expect(Math.abs(next - note), name).toBeLessThanOrEqual(2)
          if (!changes) expect(Math.abs(note - line[beat - 1]), name).toBeLessThanOrEqual(2)
        }
      }
    }
    // Each of the three is taken somewhere.
    expect(arrivals.size).toBe(3)
  })

  it('walks within two octaves of its lowest note, however long a chord lasts', () => {
    for (let seed = 0; seed < 10; seed += 1) {
      const notes = bass(`Dm9 ${'| % '.repeat(15)}| G7`, { line: 'walk', high: 96, seed })
      expect(notes).toHaveLength(68)
      expect(Math.max(...notes.map(({ note }) => note))).toBeLessThanOrEqual(28 + 24)
    }
  })

  it('walks by the notes of its section’s chords where they lead on', () => {
    // Together they are the notes of D minor.
    const scale = [2, 4, 5, 7, 9, 10, 0]
    for (let seed = 0; seed < 100; seed += 1) {
      const notes = bass('Dm9 | Bbmaj7 | F6 | C6/9', { line: 'walk', seed })
      const outside = notes.filter(({ note }) => !scale.includes(note % 12))
      expect(outside, `seed ${seed}`).toEqual([])
    }
  })
})

describe('what is left to chance', () => {
  it('comes out the same for one seed and place, and otherwise for another', () => {
    const chords = progression('Dm9 | G7 | Cmaj7 | A7')
    for (const more of [
      { style: 'arp', order: 'random' },
      { style: 'bass', line: 'walk', low: 28, high: 60 },
    ] satisfies Partial<FollowOptions>[]) {
      const notes = follow(chords, options(more)).notes
      expect(follow(chords, options(more)).notes).toEqual(notes)
      expect(follow(chords, options({ ...more, seed: 2 })).notes).not.toEqual(notes)
      expect(follow(chords, options({ ...more, place: ['keys', 'B'] })).notes).not.toEqual(notes)
    }
  })

  it('is bounded, whatever it is asked for', () => {
    const began = process.cpuUsage()
    const chord = readChord('C13#11')
    if (!chord) throw new Error('no chord')
    const long = Array.from({ length: 64 }, (_, i) => ({ beat: 4 * i, beats: 4, chord }))
    for (const more of [
      { voices: 8, low: 0, high: 127 },
      { voices: 100, low: 0, high: 127 },
      { every: 0 },
      { every: 1e-12 },
      { low: 80, high: 40 },
      { style: 'bass', line: 'walk', low: 60, high: 62 },
    ] satisfies Partial<FollowOptions>[]) {
      for (const { note, beats } of follow(long, options(more)).notes) {
        expect(note >= 0 && note <= 127 && beats > 0).toBe(true)
      }
    }
    // What this process worked, whatever else the machine was doing.
    const { user, system } = process.cpuUsage(began)
    expect((user + system) / 1e6).toBeLessThan(3)
  })
})
