// One line about a sound of a person's own. It begins with what a piece calls
// the sound by, and what is hardly known is said to be so.

import { describe, expect, it } from 'vitest'
import { type Making, madeId } from '../../library/__tests__/made-sounds'
import { type HeardSound, type SoundKey } from '../../library/types'
import {
  entryLine,
  type ForPiece,
  pieceNamed,
  playedOnce,
  RUN,
  stepsOf,
  STRUCK,
} from '../tools/say-entry'
import { type Filed, kitOf, libraryOf, listed } from './tools-support'

const HITS: Partial<HeardSound> = { onsetsSec: [0, 0.5, 1, 1.5] }
const GOES_ROUND = { value: true, sure: 0.9 }

/** What is said of the first file of a folder. */
function said(files: readonly Filed[], options?: Parameters<typeof entryLine>[2]): string {
  const library = libraryOf({ '/home/me/My sounds': files })
  const entry = library.get(madeId(1))
  if (!entry) throw new Error('none of the files has the number 1')
  return entryLine(library, entry, options)
}
const line = (path: string, making: Making = {}): string =>
  said([listed(path, { number: 1, ...making })]).replace(`${madeId(1)} `, '')

describe('one line about a sound', () => {
  it('begins with its id, and goes from what it is called to where it lies', () => {
    const cello = listed('Night Pack/Loops/Strings/Cello Sad 100bpm Emin loop.wav', {
      ...{ number: 1, seconds: 9.6, heard: HITS },
    })
    expect(said([cello])).toBe(
      'lib:caaaaaaaaaaa "Cello Sad 100bpm Emin loop": strings, loop of 16 beats at 100 BPM in E minor, 9.6 s, in "Night Pack/Loops/Strings"',
    )
  })

  it.each<[string, string, Making]>([
    [
      '"Dusty Kick 01": kick, one-shot, 0.46 s, in "Kicks"',
      'Kicks/Dusty Kick 01.wav',
      { seconds: 0.456 },
    ],
    // A tune meets the ends of what has a note. A drum is struck, and a loop runs.
    [
      '"Pluck C2": bass, one-shot at C2, 0.5 s, plays C0 to C4, in "Bass"',
      'Bass/Pluck C2.wav',
      { seconds: 0.5 },
    ],
    ['"Crash C3": cymbal, one-shot at C3, 7 s, in "Drums"', 'Drums/Crash C3.wav', { seconds: 7 }],
    [
      '"E-Piano Dm": keys, one-shot in D minor, 3 s, plays D2 to D6, in "Keys"',
      'Keys/E-Piano Dm.wav',
      { seconds: 3 },
    ],
    [
      '"Rain": ambience, goes on with no beat, 78 s, in "Field"',
      'Field/Rain.wav',
      { seconds: 78.4 },
    ],
    [
      '"Viola A3": strings, a note that can be held at A3, 6 s, plays A1 to A5, in "Held"',
      'Held/Viola A3.wav',
      { seconds: 6, facts: { rootNote: 57, loop: { startFrame: 40_000, endFrame: 200_000 } } },
    ],
    [
      '"Slow loop": beat, loop of no tempo that is known, 4.8 s, in "Drums"',
      'Drums/Slow loop.wav',
      { seconds: 4.8, heard: { ...HITS, loop: GOES_ROUND } },
    ],
  ])('says %s', (expected, path, making) => {
    expect(line(path, making)).toBe(expected)
  })

  it('says where nobody knows what it is, and the folder that was named where it lies in no other', () => {
    expect(line('Blue.wav', { seconds: 2 })).toBe(
      '"Blue": of a kind that nobody knows, one-shot, 2 s, in "My sounds"',
    )
  })

  it('has a doubt once for all that follows and was hardly told', () => {
    const heard = (name: string, loop: number): string =>
      line(`${name}.wav`, {
        seconds: 12.34,
        heard: {
          ...{ ...HITS, family: { value: 'guitar', sure: 0.3 }, loop: { value: true, sure: loop } },
          tempo: { value: { bpm: 91.27, beats: null }, sure: 0.4 },
          key: { value: { root: 9, mode: 'minor' }, sure: 0.55 },
        },
      })
    expect(heard('REC0012', 0.5)).toContain(
      ': perhaps guitar, perhaps loop at 91.3 BPM in A minor, 12.3 s',
    )
    expect(heard('REC0012', 0.55)).toContain(', perhaps loop at 91.3 BPM')
    expect(heard('REC0012', 0.9)).toContain(', loop perhaps at 91.3 BPM in A minor, ')
    expect(heard('REC0012 97bpm', 0.9)).toContain(' at 97 BPM perhaps in A minor, ')
  })

  it('is as sure of the beats and the tempo of a loop as of the surer of them', () => {
    const guessed = listed('REC0012.wav', {
      ...{ number: 1, seconds: 5.26 },
      heard: { ...HITS, loop: GOES_ROUND, tempo: { value: { bpm: 91.27, beats: 8 }, sure: 0.4 } },
    })
    const library = libraryOf({ '/sounds': [guessed] })
    const told = (): string => {
      const entry = library.get(madeId(1))
      return entry ? entryLine(library, entry) : ''
    }
    expect(told()).toContain(', loop perhaps of 8 beats at 91.3 BPM, ')
    void library.correct(madeId(1), { by: 'person', beats: 8 })
    expect(told()).toContain(', loop of 8 beats at 91.3 BPM, ')
  })

  it('has the drums of a kit by their names, the first of them where there are many', () => {
    const drums = ['Kick', 'Snare', 'Clap', 'Open Hat', 'Closed Hat', 'Crash', 'Ride', 'Low Tom']
    const files = drums.map((name, i) => listed(`Kit/${name}.wav`, { number: i + 1 }))
    const kit = (count: number): string => {
      const file = kitOf(
        'Kit/Dusty.sfz',
        Array.from({ length: count }, (_, i) => [36 + i, i + 1] as const),
      )
      const library = libraryOf({ '/sounds': [...files, file] })
      return entryLine(library, file.instrument)
    }
    expect(kit(3)).toMatch(/^lib:\w{12} "Dusty": a kit of 3 drums: kick, snare and clap, in /)
    expect(kit(8)).toContain(
      ': a kit of 8 drums: kick, snare, clap, open hat, closed hat, crash and 2 more, in ',
    )
  })

  it('has the recordings of an instrument and the keys it plays', async () => {
    const notes = ['C3', 'E3', 'G3', 'C4'].map((note, i) =>
      listed(`Upright/Felt Piano ${note}.wav`, { number: i + 1, seconds: 5 }),
    )
    const library = libraryOf({ '/sounds': notes })
    const { hits } = await library.search({ type: 'instrument' })
    expect(entryLine(library, hits[0].entry)).toMatch(
      /^lib:\w{12} "Felt Piano": piano, an instrument of 4 recordings, C2 to C5, in "Upright"$/,
    )
  })

  it('has both of what an instrument may be, where neither its name nor its notes tell which', async () => {
    const played = async (name: string, ...notes: readonly string[]): Promise<string> => {
      const files = notes.map((note, i) =>
        listed(`Old/${name} ${note}.wav`, { number: i + 1, seconds: 5 }),
      )
      const library = libraryOf({ '/sounds': files })
      const { hits } = await library.search({ type: 'instrument' })
      return entryLine(library, hits[0].entry)
    }
    expect(await played('Copper Upright', 'C2', 'G2', 'C3', 'C4')).toContain(
      ': perhaps piano or bass, an instrument of 4 recordings, ',
    )
    expect(await played('Copper Upright', 'C2', 'C4', 'C6')).toContain(
      ': piano, an instrument of 3 recordings, ',
    )
    // What else it is called is no other thing that it may be.
    expect(await played('Copper Organ Piano', 'C2', 'C4', 'C6')).toContain(
      ': piano, an instrument of 3 recordings, ',
    )
  })

  it('has no other thing for what an instrument may be than a tag that is one', async () => {
    const files = ['C2', 'C3', 'C4'].map((note, i) =>
      listed(`Old/Copper Piano ${note}.wav`, { number: i + 1, seconds: 5 }),
    )
    const library = libraryOf({ '/sounds': files })
    const { hits } = await library.search({ type: 'instrument' })
    const said = (...tags: readonly string[]): string => {
      const family = { value: 'piano', from: 'name', sure: 0.5 } as const
      return entryLine(library, { ...hits[0].entry, family, tags })
    }
    expect(said('copper', 'soft')).toContain(': perhaps piano, an instrument')
    expect(said('copper', 'piano')).toContain(': perhaps piano, an instrument')
    expect(said('copper', 'piano', 'bass')).toContain(': perhaps piano or bass, an instrument')
  })

  it('has nothing beside a kind that nobody knows', async () => {
    const files = ['C2', 'C3', 'C4'].map((note, i) =>
      listed(`Old/Copper ${note}.wav`, { number: i + 1, seconds: 5 }),
    )
    const library = libraryOf({ '/sounds': files })
    const { hits } = await library.search({ type: 'instrument' })
    const family = { value: 'unknown', from: 'sound', sure: 0.2 } as const
    expect(entryLine(library, { ...hits[0].entry, family, tags: ['bass'] })).toContain(
      ': of a kind that nobody knows, an instrument',
    )
  })

  it('has first of all that it was turned down, by whom and why', async () => {
    const library = libraryOf({ '/home/me/My sounds': [listed('Kicks/Kick.wav', { number: 1 })] })
    const told = async (by: 'person' | 'model', rejected: string | null): Promise<string> => {
      await library.correct(madeId(1), { by, rejected })
      const entry = library.get(madeId(1))
      return entry ? entryLine(library, entry) : ''
    }
    const plain = `${madeId(1)} "Kick": kick, one-shot, 1 s, in "Kicks"`
    expect(await told('model', null)).toBe(plain)
    expect(await told('model', 'clicks')).toBe(
      plain.replace(': ', ': not to be used, as a model said ("clicks"), '),
    )
    expect(await told('person', 'too "bright"')).toBe(
      plain.replace(': ', String.raw`: not to be used, as a person said ("too \"bright\""), `),
    )
  })

  it('ends with the folders right over it, which a search takes as they stand', async () => {
    const pack = 'Organic Things From The North Vol. 2'
    const path = `sounds/packs/${pack}/loops/strings_loops/cello.wav`
    expect(line(path)).toContain(`, in "packs/${pack}/loops/strings_loops"`)
    const long = 'a'.repeat(70)
    expect(line(`Top/${long}/loops/low/cello.wav`)).toContain(`, in "${long}/loops/low"`)
    expect(line(`Top/${long}/${long}/cello.wav`)).toContain(`, in "${long}"`)
    expect(line(`Top/${long}${long}/cello.wav`)).toContain(`, in "${'a'.repeat(80)}"`)
    // A sign that takes two characters is there whole or not at all.
    const nearly = 'a'.repeat(79)
    expect(line(`Top/${nearly}👏 claps/cello.wav`)).toContain(`, in "${nearly}"`)
    const library = libraryOf({ '/sounds': [listed(path, { number: 1 })] })
    for (const within of [`packs/${pack}/loops/strings_loops`, pack]) {
      expect((await library.search({ within: { path: within } })).hits).toHaveLength(1)
    }
  })
})

describe('a line about a loop for a piece', () => {
  const E_MINOR: SoundKey = { root: 4, mode: 'minor' }
  const key = (root: number): SoundKey => ({ root, mode: 'minor' })
  const cello = listed('Cello 100bpm Emin loop.wav', { number: 1, seconds: 9.6, heard: HITS })
  const drums = listed('Drum loop 100bpm.wav', { number: 1, seconds: 9.6, heard: HITS })
  const fit = (file: Filed, piece: ForPiece): string =>
    said([file], { piece }).replace(/^.* 9\.6 s, |in "My sounds"$/g, '')

  it.each<[string, Filed, ForPiece]>([
    ['fits the piece as it is, ', cello, { bpm: 100, key: E_MINOR }],
    ['fits the piece 4% faster and 2 semitones up, ', cello, { bpm: 104, key: key(6) }],
    ['fits the piece 20% slower and 1 semitone down, ', cello, { bpm: 80, key: key(3) }],
    ['fits the piece 1% faster, ', cello, { bpm: 100.6 }],
    ['fits the piece as it is, ', cello, { bpm: 100.4 }],
    ['fits the piece as it is, counted as 8 beats, ', cello, { bpm: 50 }],
    ['does not go round at 140 BPM, ', cello, { bpm: 140, key: E_MINOR }],
    ['has the notes of G major, ', cello, { key: { root: 7, mode: 'major' } }],
    ['4 semitones down to C minor, ', cello, { key: key(0) }],
    // Drums have no key to be moved to.
    ['fits the piece as it is, ', drums, { bpm: 100, key: E_MINOR }],
    ['', drums, { key: E_MINOR }],
  ])('says "%s"', (expected, file, piece) => {
    expect(fit(file, piece)).toBe(expected)
  })

  it('says where its key is not known, and how many beats it was taken to have', () => {
    const unknown = listed('Cello loop.wav', {
      ...{ number: 1, seconds: 9.6, heard: { ...HITS, loop: GOES_ROUND } },
    })
    expect(fit(unknown, { bpm: 100, key: E_MINOR })).toBe(
      'fits the piece as it is, counted as 16 beats, its key is not known for sure, ',
    )
    expect(fit(unknown, { key: E_MINOR })).toBe('its key is not known for sure, ')
  })

  it('has the root of its key where no more is known, and what it is taken for in the piece', () => {
    const letter = listed('Cello 100bpm C loop.wav', { number: 1, seconds: 9.6, heard: HITS })
    expect(said([letter])).toContain(
      ': strings, loop of 16 beats at 100 BPM in C, major or minor not heard, 9.6 s, ',
    )
    expect(fit(letter, { bpm: 100, key: E_MINOR })).toBe(
      'fits the piece 4 semitones up, if it is in C minor, ',
    )
    expect(fit(letter, { bpm: 100, key: { root: 0, mode: 'major' } })).toBe(
      'fits the piece as it is, if it is in C major, ',
    )
    expect(fit(letter, { key: E_MINOR })).toBe('4 semitones up to E minor, if it is in C minor, ')
    expect(fit(letter, { key: key(0) })).toBe('has the notes of C minor, if it is in C minor, ')
    expect(fit(letter, { bpm: 100 })).toBe('fits the piece as it is, ')
    expect(said([listed('Slow Piano Chord C.wav', { number: 1 })])).toContain(
      'one-shot in C, major or minor not heard, 1 s',
    )
  })

  it('says nothing of it where a sound goes into any piece', () => {
    const rain = listed('Rain.wav', { number: 1, seconds: 40 })
    const kick = listed('Kick.wav', { number: 1 })
    for (const each of [rain, kick]) {
      expect(said([each], { piece: { bpm: 100, key: E_MINOR } })).toBe(said([each]))
    }
  })
})

describe('the piece that a call names', () => {
  it('has the tempo and the key that were said', () => {
    expect(pieceNamed({})).toEqual({ bpm: undefined })
    expect(pieceNamed({ tempo: 96 })).toEqual({ bpm: 96 })
    expect(pieceNamed({ tempo: 96, key: 'Bb' })).toEqual({
      ...{ bpm: 96, key: { root: 10, mode: 'major' } },
    })
    // The notes of a mode are those of a key, and what has a root alone goes to that of the mode.
    expect(pieceNamed({ key: 'F# dorian' })).toEqual({
      key: { root: 4, mode: 'major', own: { root: 6, scale: 'dorian' } },
    })
  })

  it('is told how a key is written where that is none', () => {
    expect(pieceNamed({ key: 'sad' })).toBe(
      '"sad" is no key. One is written as "D minor", "Bb" or "F# dorian".',
    )
  })
})

describe('what a section has to play a sound', () => {
  it('strikes what is short, and lets what is long play once from its start', () => {
    expect([0.2, 3.9].map(playedOnce)).toEqual([STRUCK, STRUCK])
    expect([4, 60].map(playedOnce)).toEqual([RUN, RUN])
  })

  it.each<[string[], Record<string, string>]>([
    [['crash', 'kick', 'ride', 'snare'], { kick: 'x... x...', snare: '.... x...' }],
    [['low kick', 'shaker', 'clap'], { 'low kick': 'x... x...', clap: '.... x...' }],
    [['cowbell', 'bongo'], { cowbell: 'x... x...', bongo: '.... x...' }],
    [['kick', 'high kick'], { kick: 'x... x...', 'high kick': '.... x...' }],
    [['gong'], { gong: 'x... x...' }],
  ])('strikes a kit of %j with its kick and what goes against it', (drums, steps) => {
    expect(JSON.parse(stepsOf(drums))).toEqual({ steps })
  })
})

describe('what a search found a sound by', () => {
  it('is said where the line has not said it', () => {
    const snare = listed('Tape Drums/Snare.wav', { number: 1 })
    const why = [
      ...['snare', 'named snare', 'tagged tape', 'tagged sad', 'a one-shot', 'in E minor'],
      ...['warm: darker than most of its kind', 'a recording of the instrument Old Kit'],
      ...['goes round at 100 BPM', 'away: it was not there when last looked for'],
    ]
    expect(said([snare], { why })).toBe(
      `${madeId(1)} "Snare": snare, one-shot, 1 s, tagged sad, warm: darker than most of its kind, a recording of the instrument Old Kit, away: it was not there when last looked for, in "Tape Drums"`,
    )
  })
})
