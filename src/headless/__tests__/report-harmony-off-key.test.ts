// A part that lies a half step beside the key in all of a section: that is one
// mistake, however many notes it has, and it is told as one, with the one change
// that takes it back. A section that only leaves its key is none.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { changePiece } from '../piece/change'
import { type PartHeard } from '../report/harmony-scene'
import {
  givenOf,
  type MadeTone,
  partKnown,
  partWritten,
  timeOf,
  type Told,
  toldOf,
} from './harmony-support'
import { recording } from './piece-support'

const KEYS = '[F3 A3 C4]:4 | [F3 A3 D4]:4 | [F3 Bb3 D4]:4 | [E3 G3 C4]:4'
const BASS = 'F2:2 A2:2 | D2:2 F2:2 | Bb1:2 D2:2 | C2:2 E2:2'
/** The same line with every note of it a half step up. */
const HIGHER = 'F#2:2 A#2:2 | D#2:2 F#2:2 | B1:2 D#2:2 | C#2:2 F2:2'
const DOWN = 'Write all of its notes in B 1 semitone down: there it lies a half step over the key'

/** Two sections in F major: in A the bass is right, and in B it plays another line beside the keys. */
const piece = (
  line: string,
  { keys = KEYS, bass = BASS, ...more }: { keys?: string; bass?: string; key?: string } = {},
  chords: JsonObject = {},
): JsonObject => ({
  key: 'F major',
  ...more,
  parts: { keys: { sound: 'tine-piano' }, bass: { sound: 'string-bass' } },
  form: 'A B A',
  sections: {
    A: { bars: 4, play: { keys: KEYS, bass }, ...chords },
    B: { bars: 4, play: { keys, bass: line }, ...chords },
  },
})

/** What is told of the tones, with where that is, and what is said of the notes besides. */
const saidOf = ({ problems, slips }: Told): string[] => [
  ...problems.map(
    ({ code, parts = [], at = [], how }) =>
      `${code} ${parts.join(' ')} in ${[...new Set(at.map(({ section }) => section))].join()}: ${how}`,
  ),
  ...slips.map(({ code, said }) => `${code} ${said}`),
]

/** The same with a voice that has a line of its own in B. */
function withVoice(line: string, document: JsonObject): JsonObject {
  const { parts, sections } = document as { parts: JsonObject; sections: { B: JsonObject } }
  const play = { ...(sections.B.play as JsonObject), voice: line }
  return {
    ...document,
    parts: { ...parts, voice: { sound: 'flute' } },
    sections: { ...sections, B: { ...sections.B, play } },
  }
}

describe('a part that lies a half step beside the key in all of a section', () => {
  const CHORDS = { chords: 'F | Dm | Bb | C' }

  it.each<[title: string, key: string | undefined, chords: JsonObject]>([
    ['the key is written', 'F major', {}],
    ['the chords are', undefined, CHORDS],
    ['both are', 'F major', CHORDS],
  ])('is told of once, by one change, where %s', async (_, key, chords) => {
    const { key: own, ...rest } = piece(HIGHER, {}, chords)
    const told = await toldOf({ ...rest, ...(key && { key: own }) })
    expect(saidOf(told)).toEqual([`clash bass keys in B: ${DOWN}`])
    // That change, as a hand makes it.
    expect(saidOf(await toldOf(piece(BASS, {}, chords)))).toEqual([])
  })

  it('has it told of all of its notes, and nothing else of any of them', async () => {
    // The second bar rubs with nothing: only the key says that its notes are wrong.
    const keys = KEYS.replace('[F3 A3 D4]:4', 'r:4')
    expect(saidOf(await toldOf(piece(HIGHER, { keys })))).toEqual([`clash bass keys in B: ${DOWN}`])
    // Two of these only pass from one to the next, and would be left alone in a line that is right.
    const steps = 'F#2:.5 G#2:.5 A#2:.5 B2:.5 C#3:2 | r:4 | B2:2 D#2:2 | C#2:2 F2:2'
    const { places } = await toldOf(piece(steps))
    expect(places.map((all) => all.length)).toEqual([9])
  })

  it('gives way to the others, also where what it has is of the chord and theirs is not', async () => {
    // An E over D minor is no tone of it. The bass has the F of the chord there, where an E was meant.
    const line = 'F#2:2 A#2:2 | F2:4 | B1:2 D#2:2 | C#2:2 G#2:2'
    const keys = '[F3 A3 C4]:4 | [D4 A4]:4 | [F3 Bb3 D4]:4 | [E3 G3 C4]:4'
    const told = await toldOf(withVoice('r:4 | E3:4 | r:8', piece(line, { keys }, CHORDS)))
    expect(saidOf(told)).toEqual([`clash bass keys voice in B: ${DOWN}`])
  })

  it('has what the notes alone would be told of in that one problem as well', async () => {
    // The F of the bass is of F major, and lies outside of the chord that is written here.
    const keys = KEYS.replace('[E3 G3 C4]:4', '[G3 C4]:4')
    expect(saidOf(await toldOf(piece(HIGHER, { keys }, CHORDS)))).toEqual([
      `clash bass keys in B: ${DOWN}`,
    ])
  })

  it('is held to what a minor key has besides, and to the chords that leave the key', async () => {
    // The seventh of D minor is raised, and the third of D7 is none of F major.
    const minor = await toldOf(
      piece('D#2:2 G#2:2 | D2:2 D#2:2 | C#2:2 F#2:2', {
        key: 'D minor',
        keys: '[F3 A3]:4 | [E3 A3 C#4]:4 | [F3 A3 C4]:4 | [F3 A3 D4]:4',
      }),
    )
    expect(minor.problems.map(({ how }) => how)).toEqual([DOWN])
    const leaves = await toldOf(
      piece(
        'F#2:2 D#2:2 | D#2:2 G2:2 | G#2:2 D#2:2 | C#2:2 F2:2',
        { keys: '[F3 A3 C4]:4 | [A3 C4]:4 | [G3 Bb3 D4]:4 | [E3 G3 C4]:4' },
        { chords: 'F | D7 | Gm | C' },
      ),
    )
    expect(leaves.problems.at(0)?.how).toBe(DOWN)
  })

  it('is told the way back that goes with what the others play', async () => {
    // Every one of these notes would be of the key a half step up as well as down.
    const told = async (line: string, keys: string): Promise<string[]> =>
      saidOf(await toldOf(piece(line, { keys })))
    const [higher, lower] = ['D#2:4 | G#2:4 | C#2:4 | F#2:4', 'C#2:4 | F#2:4 | B1:4 | G#1:4']
    const roots = '[D3 F3 A3]:4 | [D3 G3 Bb3]:4 | [E3 G3 C4]:4 |'
    expect(await told(higher, `${roots} [F3 A3 C4]:4`)).toEqual([`clash bass keys in B: ${DOWN}`])
    expect(await told(lower, `${roots} [E3 A3 C4]:4`)).toEqual([
      'clash bass keys in B: Write all of its notes in B 1 semitone up: there it lies a half step under the key',
    ])
    // Chords without the root of any of them do not say it.
    const without = '[F3 A3 C4]:4 | [F3 Bb3 D4]:4 | [E3 Bb3 D4]:4 | [E3 A3 C4]:4'
    expect(await told(higher, without)).toEqual([
      'clash bass keys in B: Write all of its notes in B 1 semitone down or 1 semitone up: there it lies a half step beside the key',
    ])
  })

  it('is one beside a kit that rings on notes which the key lacks', async () => {
    const toms = [42, 44, 49, 51].map((note, i): MadeTone => [note, 16 + 4 * i, 2])
    const { parts, sections, ...rest } = piece(HIGHER) as {
      parts: JsonObject
      sections: Record<string, JsonObject & { play: JsonObject }>
    }
    const { B } = sections
    const drums = { steps: { 'low tom': 'x...' } }
    const told = await toldOf(
      {
        ...rest,
        parts: { ...parts, drums: { sound: 'drum-kit' } },
        sections: { ...sections, B: { ...B, play: { ...B.play, drums } } },
      },
      { drums: partKnown('drums', toms, timeOf('', { bars: 12 }), true) },
    )
    expect(told.problems.filter(({ parts: [part] = [] }) => part === 'bass')).toMatchObject([
      { code: 'clash', how: DOWN },
    ])
  })

  it('is one where its instrument sounds a second note with each key', async () => {
    // A major third over each, which the key has for some of them alone.
    const line = [0, 1, 0].flatMap((up, lap) =>
      [41, 45, 38, 41, 34, 38, 36, 40].map((note, i): MadeTone => [note + up, 16 * lap + 2 * i, 2]),
    )
    const thirds = line.map(([note, ...at]): MadeTone => [note + 4, ...at])
    const time = timeOf('', { bars: 12 })
    const bass = partWritten('bass', line, time)
    const over = partKnown('bass', thirds, time).tones
    const heard: PartHeard = {
      ...bass,
      tones: [...bass.tones, ...over.map((tone) => ({ ...tone, isAdded: true }))],
      adds: [{ what: 'second', by: 4, beside: -3, share: 1 }],
      added: givenOf(thirds).map((given) => ({ ...given, key: given.note - 4, what: 'second' })),
    }
    const { problems } = await toldOf(piece(HIGHER), { bass: heard })
    expect(problems.map(({ code, how }) => [code, how])).toEqual([
      ['unwritten_notes', 'Give it another sound, or write it so that both notes fit'],
      ['clash', DOWN],
    ])
  })

  it('is told of beside a wrong note that it has elsewhere', async () => {
    const bass = BASS.replace('Bb1:2', 'B1:2')
    expect(saidOf(await toldOf(piece(HIGHER, { bass })))).toEqual([
      `clash bass keys in B,A: ${DOWN}; write Bb1 or C2 for B1 in A, bar 3, beat 1`,
    ])
  })

  it('has two notes of its own hand that rub told beside it, which rub a half step further as well', async () => {
    // The D is right by the key and stays down beside the other one, so that it is no note to write there.
    const line = 'F#2:1 A#2:1 F#2:1 A#2:1 | D#2:1 F#2:1 D#2:1 F#2:1 | B1:2 D#2:2 | [C#2 D2]:4'
    const keys = KEYS.replace('[E3 G3 C4]:4', 'r:4')
    expect(saidOf(await toldOf(piece(line, { keys })))).toEqual([
      `clash bass keys in B: ${DOWN}`,
      'clash_in_part bass in B: Write C2 or Bb1 for Db2 in B, bar 4, beat 1',
    ])
  })

  it('has no say in what another part is to write in the place of a wrong note', async () => {
    // With the bass a half step down again, an F and a G go with it.
    const { problems } = await toldOf(withVoice('Gb4:4 | r:12', piece(HIGHER)))
    expect(problems.map(({ parts: [part] = [], how }) => [part, how])).toEqual([
      ['bass', DOWN],
      ['voice', 'Write F4 or G4 for Gb4 in B, bar 1, beat 1'],
    ])
  })

  it('is moved back where it is a recording', async () => {
    const hum = recording('hum', {
      seconds: 8,
      loop: { seconds: 8, tempo: 120, beats: 16, key: null, hits: true },
    })
    const notes = [41, 45, 38, 41, 34, 38, 36, 40]
    const tones = [0, 16, 32].flatMap((start) =>
      notes.map((note, i): MadeTone => [start === 16 ? note + 1 : note, start + 2 * i, 2]),
    )
    const parts = { keys: { sound: 'tine-piano' }, bass: { sound: 'hum' } }
    const play = { play: { keys: KEYS, bass: 'hold' }, bars: 4 }
    const written = { ...piece(''), parts, sections: { A: play, B: play } }
    const told = await toldOf(written, { bass: tones }, hum)
    expect(saidOf(told)).toEqual([
      'clash bass keys in B: Its tones fit what the others play 1 semitone down',
    ])
    const [{ try: change = {} }] = told.problems
    expect(changePiece(told.document, change).document).toMatchObject({
      sections: { B: { play: { bass: { semitones: -1 } } } },
    })
  })
})

describe('a section that leaves its key', () => {
  it('is none that is off where the other parts go with it', async () => {
    // All of it a half step up, and nobody wrote the new key.
    const keys = '[F#3 A#3 C#4]:4 | [F#3 A#3 D#4]:4 | [F#3 B3 D#4]:4 | [F3 G#3 C#4]:4'
    expect(saidOf(await toldOf(piece(HIGHER, { keys })))).toEqual([])
    // F, A flat, B flat, D flat, E flat in fifths: what F major borrows from the minor one.
    const fifths = '[C4 F4]:4 | [Eb4 Ab4]:4 | [F4 Bb4]:2 [Ab3 Db4]:2 | [Bb3 Eb4]:4'
    const borrowed = piece('F2:4 | Ab2:4 | Bb1:2 Db2:2 | Eb2:4', { keys: fifths })
    expect(saidOf(await toldOf(borrowed))).toEqual([])
  })

  it.each([
    [
      'has no more notes outside it than a key borrows',
      'F2:4 | Ab2:4 | Bb1:2 Db2:2 | Eb2:4',
      '[F4 C5]:4 | [G4 C5]:4 | [F4 C5]:2 [G4 C5]:2 | [D4 G4]:4',
    ],
    [
      'has most of its notes in it',
      'F2:1 F2:1 F2:1 F2:1 | F#2:4 | Bb1:1 Bb1:1 B1:2 | C#2:2 G#2:2',
      KEYS,
    ],
    ['has only a chord beside it that is held', HIGHER, '[F3 A3 C4]:16'],
    ['is one bar of the line', 'F2:2 A2:2 | D#2:2 F#2:2 | B1:2 D2:2 | C2:2 E2:2', KEYS],
  ])('is told of note by note where it %s', async (_, line, keys) => {
    const { problems } = await toldOf(piece(line, { keys }))
    expect(problems.length).toBeGreaterThan(0)
    for (const { how } of problems)
      expect(how).toMatch(/^(Write|End) \S+ (or \S+ )?(for \S+ )?in B, bar /)
  })
})
