// All that is known of a sound of a person's own, as it is told to whoever is
// about to use it: each fact with who says so, what its hits are struck on,
// what a piece does to it, and what is written to play it.

import { describe, expect, it } from 'vitest'
import { madeId } from '../../library/__tests__/made-sounds'
import { type HeardSound, type LibraryInstrument, type SoundKey } from '../../library/types'
import { entryTold } from '../tools/describe-entry'
import { type ToolLibrary } from '../tools/library'
import { type ForPiece } from '../tools/say-entry'
import { type Disk, kitOf, libraryOf, listed } from './tools-support'

const FOLDER = '/home/me/My sounds'
const ID = madeId(1)
const HITS: Partial<HeardSound> = { onsetsSec: [0, 0.6, 0.9, 1.2, 1.81, 2.4, 9.59] }
const E_MINOR: SoundKey = { root: 4, mode: 'minor' }

type Files = Disk[string]
type Making = Omit<Parameters<typeof listed>[1], 'number'>

/** What is told of the file with the number 1, with `over` in place of what the library has. */
async function told(
  files: Files,
  piece?: ForPiece,
  over: Partial<ToolLibrary> = {},
): Promise<string[]> {
  const library = { ...libraryOf({ [FOLDER]: files }), ...over }
  const entry = library.get(ID)
  if (!entry) throw new Error('none of the files has the number 1')
  return (await entryTold(library, entry, piece)).split('\n- ')
}
/** What is told of one file, from the line that begins with `label` on to its end. */
async function line(
  label: string,
  path: string,
  making: Making = {},
  piece?: ForPiece,
): Promise<string | undefined> {
  const lines = await told([listed(path, { number: 1, ...making })], piece)
  const found = lines.filter((each) => each.startsWith(label))
  expect(found.length, label).toBeLessThan(2)
  return found.at(0)?.slice(label.length)
}

const CELLO = 'Night/Cello Sad 100bpm Emin loop.wav'
const LOOP: Making = { seconds: 9.6, heard: HITS }

describe('a recording', () => {
  it('is told from what it is to where it lies, each fact with who says so', async () => {
    const library = libraryOf({ [FOLDER]: [listed(CELLO, { number: 1, ...LOOP })] })
    await library.correct(ID, { by: 'person', key: { root: 7, mode: 'major' } })
    await library.correct(ID, { by: 'model', family: 'strings' })
    const entry = library.get(ID)
    if (!entry) throw new Error('it is not there')
    expect((await entryTold(library, entry, { bpm: 100, key: E_MINOR })).split('\n- ')).toEqual([
      `${ID} "Cello Sad 100bpm Emin loop", in the library:`,
      'kind: strings, as a model said',
      'plays: as a loop, by its name (once by its sound)',
      'beats: 16, by its name',
      'tempo: 100 BPM, by its name',
      'key: G major, as a person said (E minor by its name)',
      'length: 9.6 s (stereo, 44.1 kHz, 24 bit, wav)',
      'level: -18.0 LUFS, -14.0 dB where it is loudest, peaks at -3.0 dB',
      'spectrum: centred on 1500 Hz, with 25% under 150 Hz, 50% up to 2 kHz, 20% up to 8 kHz and 5% over that',
      'hits, on these of its 16 beats: 0 1 1.5 2 3 4',
      'in a piece at 100 BPM in E minor: it holds 16 beats at 100 BPM and is played as it is',
      `to play it: a part with {"sound":"${ID}"}, and in a section {"hold":true} to let it run, or {"cut":"0-4 0-4 4-8"} for pieces of it by its beats`,
      'words: cello, sad',
      `lies in: "${FOLDER}/Night/Cello Sad 100bpm Emin loop.wav"`,
      'it cannot be played now: "Cello Sad 100bpm Emin loop" is not where it was',
    ])
  })

  it('has a "perhaps" where it was hardly told, and what its file says as that', async () => {
    const guessed: Making = {
      seconds: 5.26,
      heard: {
        ...{ ...HITS, loop: { value: true, sure: 0.9 }, family: { value: 'guitar', sure: 0.3 } },
        tempo: { value: { bpm: 91.27, beats: 8 }, sure: 0.4 },
        key: { value: { root: 9, mode: 'minor' }, sure: 0.55 },
      },
    }
    expect((await told([listed('REC0012.wav', { number: 1, ...guessed })])).slice(1, 6)).toEqual([
      'kind: perhaps guitar, by its sound',
      'plays: as a loop, by its sound',
      'beats: perhaps 8, by its sound',
      'tempo: perhaps 91.3 BPM, by its sound',
      'key: perhaps A minor, by its sound',
    ])
    const rooted: Making = { facts: { rootNote: 57 } }
    expect(await line('note: ', 'Viola.wav', rooted)).toBe('A3, as its file says')
    expect(await line('kind: ', 'REC0012.wav')).toBe('nobody knows')
    expect(await line('tempo: ', 'REC0012.wav')).toBeUndefined()
  })

  it('has the root of a key of which no more is known, what else was found, and how it is settled', async () => {
    const heard = { ...HITS, loop: { value: true, sure: 0.9 } } as const
    const settle = 'label_sound with "key": "C major" or "C minor" settles it'
    expect(await line('key: ', 'Viola loop 100bpm C.wav', { seconds: 9.6, heard })).toBe(
      `C, major or minor not heard, by its name. ${settle}`,
    )
    const [C, G] = [0, 7]
    const noteShares = Array.from({ length: 12 }, (_, i) => (i === C || i === G ? 0.5 : 0))
    const key = { value: { root: G, mode: 'major' }, sure: 0.62 } as const
    const more: Making = {
      ...{ seconds: 9.6, heard: { ...heard, key, noteShares } },
      facts: { rootNote: 58, beats: 16 },
    }
    expect(await line('key: ', 'Viola loop 100bpm C.wav', more)).toBe(
      `C, major or minor not heard, by its name (Bb as its file says, G major by its sound). ${settle}`,
    )
    // A key that was hardly heard is told nowhere, and so not here.
    const guess: Making = { ...more, heard: { ...more.heard, key: { ...key, sure: 0.45 } } }
    expect(await line('key: ', 'Viola loop 100bpm C.wav', guess)).toBe(
      `C, major or minor not heard, by its name (Bb as its file says). ${settle}`,
    )
  })

  it('has what is in doubt in words', async () => {
    const other: Making = { heard: { pitch: { value: 43.02, sure: 0.9 } } }
    expect(await line('note: ', 'Pluck C2.wav', other)).toBe(
      'perhaps C2, by its name (G2 by its sound)',
    )
    expect(await line('in doubt: ', 'Pluck C2.wav', other)).toBe(
      'Its name says C, and the note heard is G2.',
    )
    expect(await line('in doubt: ', 'Pluck C2.wav')).toBeUndefined()
    // Two who say the same in words are one, however little apart they are.
    const near: Making = { heard: { pitch: { value: 36.2, sure: 0.9 } } }
    expect(await line('note: ', 'Pluck C2.wav', near)).toBe('C2, by its name')
  })

  it('says when it is heard where it has one sound in it, and how it is stored', async () => {
    const late: Making = { seconds: 6, heard: { speaksSec: 0.5, attackSec: 2.5, tailSec: 4 } }
    expect(await line('length: ', 'Swell.wav', late)).toBe(
      '6 s (stereo, 44.1 kHz, 24 bit, wav), heard from 0.5 s on, at its loudest 2.5 s later and gone after 4 s',
    )
    const atOnce: Making = { seconds: 6, heard: { attackSec: 2.5, tailSec: 4 } }
    expect(await line('length: ', 'Swell.wav', atOnce)).toBe(
      '6 s (stereo, 44.1 kHz, 24 bit, wav), at its loudest after 2.5 s and gone after 4 s',
    )
    const several: Making = { heard: { ...HITS, channels: 1, sampleRate: 48000, speaksSec: 0.019 } }
    expect(await line('length: ', 'Memo.wav', several)).toBe('1 s (mono, 48 kHz, 24 bit, wav)')
    expect(await line('length: ', 'Memo.wav', { heard: { ...HITS, channels: 6 } })).toContain(
      '(6 channels, ',
    )
    expect(await line('length: ', 'Memo.wav', { heard: { ...HITS, speaksSec: 0.02 } })).toBe(
      '1 s (stereo, 44.1 kHz, 24 bit, wav), heard from 0.02 s on',
    )
    const { found } = listed('Memo.caf', { number: 1, heard: HITS })
    const header = { ...found.header, format: 'caf', bits: 0 } as const
    const packed = await told([{ found: { ...found, header } }])
    expect(packed).toContain('length: 1 s (stereo, 44.1 kHz, caf)')
  })

  it('says only that of one that is silent or too short to measure', async () => {
    const silent: Making = {
      heard: {
        ...{ silent: true, lufs: null, loudestDb: null, peakDb: null, brightnessHz: null },
        onsetsSec: [],
      },
    }
    expect(await line('level: ', 'Top.wav', silent)).toBe('silent')
    expect(await line('spectrum: ', 'Top.wav', silent)).toBeUndefined()
    expect(await line('level: ', 'Tick.wav', { heard: { lufs: null } })).toBe(
      '-14.0 dB where it is loudest, peaks at -3.0 dB',
    )
  })
})

describe('the hits of a recording', () => {
  it('are on the sixteenths they are near to, and as they were heard where they are near to none', async () => {
    const seconds = 4.8 // eight beats at 100 BPM, each of .6 s
    const onsetsSec = [0, 0.6 * 1.039, 0.6 * 1.541, 0.6 * 2.11, 0.6 * 7.95]
    expect(await line('hits, ', 'Drum loop 100bpm.wav', { seconds, heard: { onsetsSec } })).toBe(
      'on these of its 8 beats: 0 1 1.54 2.11 7.95',
    )
  })

  it('are those that are heard as it goes round', async () => {
    // It rings on for a second after its eight beats, and something is struck in that.
    const onsetsSec = [0, 2.4, 4.79, 5.3]
    expect(
      await line('hits, ', 'Drum loop 100bpm.wav', {
        ...{ seconds: 5.8, facts: { beats: 8, tempo: 100 }, heard: { onsetsSec } },
      }),
    ).toBe('on these of its 8 beats: 0 4')
  })

  it('are told by seconds where it has no beats, and not at all where there is one', async () => {
    const onsetsSec = [0, 3.111, 7.5]
    expect(await line('hits, ', 'Memo.wav', { seconds: 20, heard: { onsetsSec } })).toBe(
      'after: 0s 3.11s 7.5s',
    )
    expect(await line('hits, ', 'Memo.wav', { heard: { onsetsSec: [0.4] } })).toBeUndefined()
  })

  it('are counted from the forty-ninth on', async () => {
    const heard = (count: number): Partial<HeardSound> => ({
      onsetsSec: Array.from({ length: count }, (_, i) => i / 4),
    })
    const said = await line('hits, ', 'Memo.wav', { seconds: 20, heard: heard(50) })
    expect(said).toMatch(/ 11\.5s 11\.75s and 2 more$/)
    expect(await line('hits, ', 'Memo.wav', { seconds: 20, heard: heard(48) })).toMatch(/ 11\.75s$/)
  })
})

describe('how its hits lie against the beat', () => {
  /** A loop of eight beats at 100 BPM that is struck on every eighth, so many ms behind it. */
  const struck = (late: (n: number) => number, count = 16): Making => ({
    ...{ seconds: 4.8, facts: { beats: 8, tempo: 100 } },
    heard: { onsetsSec: Array.from({ length: count }, (_, n) => n * 0.3 + late(n) / 1000) },
  })
  const beside = (
    making: Making,
    piece: ForPiece | undefined = { bpm: 100 },
    path = 'Piano loop.wav',
  ): Promise<string | undefined> => line('beside the beat ', path, making, piece)

  it('is told where a piece has a tempo: where they are on the whole, and how far apart', async () => {
    // Two by two they lie as far behind their places as before them.
    expect(await beside(struck((n) => (n % 4 < 2 ? 32 : -32)))).toBe(
      'at 100 BPM: its 16 hits are 0 ms behind the sixteenths on the whole, with 64 ms between the early ones and the late ones, which stumbles beside a drum unless some of them are an echo',
    )
    expect(await beside(struck((n) => (n % 4 < 2 ? 50 : 14)))).toBe(
      'at 100 BPM: its 16 hits are 32 ms behind the sixteenths on the whole, with 36 ms between the early ones and the late ones',
    )
  })

  it('is told as the piece plays it: a loop that is slowed down is as far off as it is slower', async () => {
    const late = struck((n) => (n % 4 < 2 ? 32 : -32))
    expect(await beside(late, { bpm: 80 })).toMatch(
      /^at 80 BPM: its 16 hits .*, with 80 ms between the early ones and the late ones, which /,
    )
  })

  it('is told by the parts of a beat that they fall on', async () => {
    const triplets = Array.from({ length: 24 }, (_, n) => n * 0.2 + 0.01)
    expect(await beside({ ...struck(() => 0), heard: { onsetsSec: triplets } })).toBe(
      'at 100 BPM: its 24 hits are 10 ms behind the triplets on the whole, with 0 ms between the early ones and the late ones',
    )
  })

  it('has another word for one that drifts, since its tempo is not the one it is taken for', async () => {
    // Twelve milliseconds later on every beat of six hundred.
    expect(await beside(struck((n) => n * 6))).toBe(
      'at 100 BPM: its 16 hits go from 0 ms behind the beat at its start to 90 ms behind it at its end, so it is 2% slower than it is taken for',
    )
    expect(await beside(struck((n) => 45 - n * 6))).toMatch(
      / go from 45 ms behind the beat at its start to 45 ms before it at its end, so it is 2% faster /,
    )
    // At its end it is more than a sixteenth before its place, and nearer to another one.
    expect(await beside(struck((n) => n * -12))).toMatch(
      / go from 0 ms behind the beat at its start to 180 ms before it at its end, so it is 4\.2% faster /,
    )
  })

  it('counts from the start of a recording that has no beats of its own', async () => {
    const memo: Making = { ...struck((n) => 70 + (n % 4 < 2 ? 32 : -32)), facts: {} }
    expect(await beside(memo, { bpm: 100 }, 'Memo.wav')).toMatch(
      /^at 100 BPM: its 16 hits are 70 ms behind the sixteenths on the whole, with 64 ms /,
    )
  })

  it('counts nothing that is struck when its beats are over: a loop can ring out behind them', async () => {
    // Nine beats and a half long, so its file is believed that it has eight and a tail.
    const onsetsSec = [...Array.from({ length: 16 }, (_, n) => n * 0.3), 4.9, 5.2, 5.5]
    expect(await beside({ ...struck(() => 0), seconds: 5.7, heard: { onsetsSec } })).toBe(
      'at 100 BPM: its 16 hits are 0 ms behind the sixteenths on the whole, with 0 ms between the early ones and the late ones',
    )
  })

  it('is left out with no tempo, of a few hits, and of what goes on with no beat', async () => {
    const late = (n: number): number => (n % 4 < 2 ? 32 : -32)
    expect(await beside(struck(late), {})).toBeUndefined()
    expect(await beside(struck(late, 8))).toMatch(/ its 8 hits /)
    // Of fewer than twelve a single one that is meant to come early decides how far apart they are.
    expect(await beside(struck(late, 12))).toMatch(/ its 12 hits .*, which stumbles beside a drum /)
    expect(await beside(struck(late, 11))).toMatch(/ its 11 hits .* and the late ones$/)
    expect(await beside(struck(late, 7))).toBeUndefined()
    const rain: Making = { ...struck(late), facts: {} }
    expect(await beside({ ...rain, seconds: 60 }, { bpm: 100 }, 'Field/Rain.wav')).toBeUndefined()
  })
})

describe('how a loop goes', () => {
  /** What is told of a loop of two bars at 100 BPM that is struck at these beats, with no tempo of a piece. */
  const goes = (beats: readonly number[], piece: ForPiece = {}): Promise<string | undefined> =>
    line(
      'goes: ',
      'Drum loop 100bpm.wav',
      { seconds: 4.8, heard: { onsetsSec: beats.map((beat) => beat * 0.6) } },
      piece,
    )
  const every = (apart: number, late: (n: number) => number = () => 0): number[] =>
    Array.from({ length: Math.round(8 / apart) }, (_, n) => n * apart + late(n))

  it('is straight, in triplets, or swung by as much as what is written can be', async () => {
    expect(await goes(every(1 / 4))).toBe('straight')
    expect(await goes(every(1 / 2))).toBe('straight')
    expect(await goes(every(1 / 3))).toBe('in triplets')
    // As late all through as somebody plays, and no hit just on its place.
    expect(await goes(every(1 / 3, (n) => 0.02 + (n % 2) * 0.02))).toBe('in triplets')
    expect(await goes(every(1 / 4, (n) => (n % 2) * 0.04))).toBe(
      'swung, as "feel": {"swing": 0.58, "grid": 0.25} swings what is written',
    )
    expect(await goes(every(1 / 2, (n) => (n % 2) * 0.12))).toBe(
      'swung, as "feel": {"swing": 0.62, "grid": 0.5} swings what is written',
    )
    // With the tempo of a piece it is the same loop.
    expect(await goes(every(1 / 3), { bpm: 120 })).toBe('in triplets')
  })

  it('is left out where nothing off the beat says it, and where it is on both', async () => {
    expect(await goes(every(1))).toBeUndefined()
    expect(await goes([0, 1, 1.5, 2, 3])).toBeUndefined()
    expect(await goes([...every(1 / 4).slice(0, 16), ...every(1 / 3).slice(12)])).toBeUndefined()
  })
})

describe('the beat that a take keeps by itself', () => {
  /** Eighths at a tempo that can change from one to the next, each a few ms beside its place, in no order. */
  const eighths = (count: number, bpm: (n: number) => number, astray = 1): number[] => {
    let at = 0.4
    return Array.from({ length: count }, (_, n) => {
      if (n > 0) at += 30 / bpm(n)
      return at + (astray * (((n * 7) % 11) - 5)) / 1000
    })
  }
  const kept = async (onsetsSec: readonly number[], piece?: ForPiece): Promise<string[]> => {
    const memo = listed('Memo.wav', { number: 1, seconds: 60, heard: { onsetsSec }, facts: {} })
    return (await told([memo], piece)).filter((each) => each.startsWith('keeps '))
  }

  it('is told with its tempo and with how near to it all of its hits are', async () => {
    const [said, ...others] = await kept(eighths(81, () => 84))
    expect(others).toEqual([])
    expect(said).toMatch(
      /^keeps a beat of its own: 84\.0 BPM, nine of ten of its 81 hits within [45] ms$/,
    )
    // It is told as it was heard, whatever tempo the piece has.
    expect(
      await kept(
        eighths(81, () => 84),
        { bpm: 120 },
      ),
    ).toEqual([said])
    const threes = eighths(60, () => 135).map((sec) => sec)
    expect((await kept(threes))[0]).toMatch(/^keeps a beat of its own: /)
  })

  it('is told of one that goes faster and slower, and of one that keeps none', async () => {
    const [wanders] = await kept(eighths(81, (n) => 84 + 6 * Math.sin(n / 12)))
    expect(wanders).toMatch(
      /^keeps a beat of its own that wanders: 8\d\.\d BPM on the whole and from (7[789]|80|81)\.\d to (8[789]|90)\.\d, nine of ten of its 81 hits within \d+ ms of the beat around them$/,
    )
    let state = 7
    const draw = (): number => (state = (state * 16_807) % 2_147_483_647) / 2_147_483_647
    let at = 0
    const [none] = await kept(Array.from({ length: 40 }, () => (at += 0.08 + 0.7 * draw())))
    expect(none).toMatch(
      /^keeps no beat of its own: at the best, at \d+\.\d BPM, nine of ten of its 40 hits within \d+ ms$/,
    )
  })

  it('is left out of a few hits, of a loop that has beats, and of what goes on with none', async () => {
    expect(await kept(eighths(7, () => 84))).toEqual([])
    const loop = listed('Drum loop 100bpm.wav', {
      ...{ number: 1, seconds: 9.6 },
      heard: { onsetsSec: Array.from({ length: 32 }, (_, n) => n * 0.3) },
    })
    expect((await told([loop])).filter((each) => each.startsWith('keeps '))).toEqual([])
  })
})

describe('what a piece does to it', () => {
  it.each<[string, string, ForPiece]>([
    [
      'at 104 BPM in F# minor: it holds 16 beats at 100 BPM and is stretched to play at 104 and moved up 2 semitones, from E minor to F# minor',
      CELLO,
      { bpm: 104, key: { root: 6, mode: 'minor' } },
    ],
    [
      'at 104 BPM in E minor: it holds 16 beats at 100 BPM and is cut at its hits to play at 104',
      'Drum loop 100bpm.wav',
      { bpm: 104, key: E_MINOR },
    ],
    ['in C minor: 4 semitones down to C minor', CELLO, { key: { root: 0, mode: 'minor' } }],
    [
      'at 100 BPM in E minor: it holds 16 beats at 100 BPM and is played as it is',
      'Drum loop 100bpm.wav',
      { bpm: 100, key: E_MINOR },
    ],
  ])('is said: %s', async (expected, path, piece) => {
    expect(await line('in a piece ', path, LOOP, piece)).toBe(expected)
  })

  it('is why it does not go round, with the speed at which it can be cut all the same', async () => {
    const piece = { bpm: 140, key: E_MINOR }
    expect(await line('in a piece ', CELLO, LOOP, piece)).toMatch(
      /^at 140 BPM in E minor: it does not go round, since read as 16 beats at 100 BPM; /,
    )
    expect(await line('to play it: ', CELLO, LOOP, piece)).toBe(
      `a part with {"sound":"${ID}"}, and in a section {"cut":"0-16","speed":1.4} to let it run, or {"cut":"0-4 0-4 4-8","speed":1.4} for pieces of it by its beats`,
    )
  })

  it('is cut off after its last beat where it rings on, at its own speed', async () => {
    const ringing: Making = { seconds: 5.8, facts: { beats: 8, tempo: 100 }, heard: HITS }
    for (const piece of [undefined, { bpm: 100 }]) {
      expect(await line('to play it: ', 'Drum loop.wav', ringing, piece)).toBe(
        `a part with {"sound":"${ID}"}, and in a section {"cut":"0-8"} to let it run, or {"cut":"0-4 0-4 4-8"} for pieces of it by its beats`,
      )
    }
  })

  it('counts its beats there, as they are played', async () => {
    const slow: Making = { seconds: 4.8, heard: { ...HITS, loop: { value: true, sure: 0.9 } } }
    expect(await line('beats: ', 'Slow loop.wav', slow)).toBe(
      'nobody knows. With the "tempo" of a piece it is told how many it has there',
    )
    expect(await line('hits, ', 'Slow loop.wav', slow)).toBe('after: 0s 0.6s 0.9s 1.2s 1.81s 2.4s')
    expect(await line('to play it: ', 'Slow loop.wav', slow)).toContain(
      ' or {"cut":"0-2 0-2 2-4"} for pieces of it by its beats',
    )
    expect(await line('beats: ', 'Slow loop.wav', slow, { bpm: 100 })).toBeUndefined()
    expect(await line('hits, ', 'Slow loop.wav', slow, { bpm: 100 })).toBe(
      'on these of its 8 beats: 0 1 1.5 2 3 4',
    )
    // At half the tempo it has half the beats.
    expect(await line('hits, ', CELLO, LOOP, { bpm: 50 })).toBe(
      'on these of its 8 beats: 0 0.5 0.75 1 1.5 2',
    )
  })

  it('is left out where nothing is done, and where there is no piece', async () => {
    expect(await line('in a piece ', CELLO, LOOP)).toBeUndefined()
    const piece = { bpm: 100, key: E_MINOR }
    for (const path of ['Kick.wav', 'Field/Rain.wav']) {
      expect(await line('in a piece ', path, { seconds: 8 }, piece), path).toBeUndefined()
    }
  })
})

describe('how it is played', () => {
  const held: Making = {
    ...{ seconds: 6, facts: { rootNote: 57, loop: { startFrame: 40_000, endFrame: 200_000 } } },
  }
  it.each<[string, string, Making]>([
    ['"x... x..." to strike it as it was recorded', 'Kick.wav', { seconds: 0.4 }],
    // A cymbal rings for long, and is struck all the same. No drum has a note to be played at.
    ['"x... x..." to strike it as it was recorded', 'Crash C3.wav', { seconds: 7 }],
    [
      '"x... x..." to strike it as it was recorded, or notes from C0 to C4 to play it higher and lower than its own "C2:2"',
      'Pluck C2.wav',
      { seconds: 0.5 },
    ],
    [
      '{"hold":true} to play it once from its start, or {"cut":"0s-2s"} for a piece of it',
      'Voice Memo.wav',
      { seconds: 4 },
    ],
    [
      '{"hold":true} to let it go on, or {"cut":"0s-4s"} for a piece of it',
      'Field/Rain.wav',
      { seconds: 78 },
    ],
    ['notes from A1 to A5, each held for as long as it lasts: "A3:4"', 'Held/Viola A3.wav', held],
    [
      '{"hold":true} to let it run, or {"cut":"0-1 0-1 1-2"} for pieces of it by its beats',
      'Drum loop 120bpm.wav',
      { seconds: 1, heard: { onsetsSec: [0, 0.5] }, facts: { beats: 2 } },
    ],
    [
      '{"hold":true} to let it run',
      'Drum loop 60bpm.wav',
      { seconds: 1, heard: { onsetsSec: [0, 0.5] }, facts: { beats: 1 } },
    ],
  ])('is said: %s', async (expected, path, making) => {
    expect(await line('to play it: ', path, making)).toBe(
      `a part with {"sound":"${ID}"}, and in a section ${expected}`,
    )
  })

  it('is said to go on, or to be a note that can be held, where that is so', async () => {
    expect(await line('plays: ', 'Field/Rain.wav', { seconds: 78 })).toBe('on and on, with no beat')
    expect(await line('plays: ', 'Held/Viola A3.wav', held)).toBe(
      'a note that can be held, as its file says',
    )
    expect(await line('plays: ', 'Kick.wav')).toBe('once, by its sound')
  })
})

describe('an instrument', () => {
  const NOTES = [1, 2, 3].map((number) =>
    listed(`Piano/One ${number}.wav`, { number, seconds: 2 + number }),
  )
  const PIANO: LibraryInstrument = {
    ...{ type: 'instrument', id: 'lib:pianopianopi', name: 'Old upright', made: 'sfz', tags: [] },
    family: { value: 'piano', from: 'name', sure: 0.9 },
    zones: [
      {
        ...{ sound: ID, rootNote: 48, lowNote: 40, highNote: 54, highVelocity: 63 },
        turn: { group: 0, position: 0, of: 2 },
      },
      { sound: madeId(2), rootNote: 48, lowNote: 40, highNote: 54, lowVelocity: 64 },
      { sound: madeId(3), rootNote: 60, lowNote: 55, highNote: 72 },
    ],
    envelope: { releaseSec: 0.4 },
    ...{ lowNote: 40, highNote: 72, places: [] },
    notes: ['a filter that follows the keys is left out', 'a pan is left out'],
  }
  async function ofInstrument(instrument: LibraryInstrument, files: Files = NOTES) {
    const file = { path: 'Piano/Old upright.sfz', instrument }
    const library = libraryOf({ [FOLDER]: [...files, file] })
    const entry = library.get(instrument.id)
    if (!entry) throw new Error('it is not there')
    return (await entryTold(library, entry)).split('\n- ')
  }

  it('is told with what it is made of, what it plays and how long a note lasts', async () => {
    expect(await ofInstrument(PIANO)).toEqual([
      'lib:pianopianopi "Old upright", in the library:',
      'kind: piano, by its name',
      'made of: 3 recordings from C3 to C4, put together by its .sfz file, 2 layers from soft to loud, 2 takes in turn',
      'notes: E2 to C5',
      'a note lasts as long as its recording: 3 s to 5 s. One that stops while it sounds rings on from there',
      'dies away over 0.4 s once let go',
      'as it was read: a filter that follows the keys is left out; a pan is left out',
      'to play it: a part with {"sound":"lib:pianopianopi"}, and in a section notes: "C4:2". Its "params" are those of zone-sampler',
      `lies in: "${FOLDER}/Piano/Old upright.sfz"`,
    ])
  })

  it('has both of what it may be where nobody is sure, as the lists have them', async () => {
    const kind = async (
      family: LibraryInstrument['family'],
      ...tags: readonly string[]
    ): Promise<string | undefined> => (await ofInstrument({ ...PIANO, family, tags })).at(1)
    const guessed = { value: 'bass', from: 'name', sure: 0.5 } as const
    expect(await kind(guessed, 'upright', 'piano')).toBe('kind: perhaps bass or piano, by its name')
    expect(await kind(guessed, 'upright')).toBe('kind: perhaps bass, by its name')
    expect(await kind({ ...guessed, sure: 0.9 }, 'piano')).toBe('kind: bass, by its name')
    // What somebody else says of it stays one thing.
    const also = { value: 'pad', from: 'sound', sure: 0.7 } as const
    expect(await kind({ ...guessed, also }, 'piano')).toBe(
      'kind: perhaps bass or piano, by its name (pad by its sound)',
    )
    expect(await kind({ value: 'unknown', from: 'sound', sure: 0.2 }, 'piano')).toBe(
      'kind: nobody knows',
    )
  })

  it('says from which note to which it was recorded, where it plays others too', async () => {
    const madeOf = async (keys: readonly number[], lowNote: number, highNote: number) => {
      const zones = keys.map((key, i) => ({
        ...{ sound: madeId(1 + (i % 3)), rootNote: key, lowNote: key, highNote: key },
      }))
      return (await ofInstrument({ ...PIANO, zones, lowNote, highNote })).at(2)
    }
    const made = ', put together by its .sfz file'
    // Also where they do not come in order, and where only one end of it goes further.
    expect(await madeOf([60, 48, 64], 48, 72)).toBe(`made of: 3 recordings from C3 to E4${made}`)
    expect(await madeOf([60, 48, 64], 40, 64)).toBe(`made of: 3 recordings from C3 to E4${made}`)
    expect(await madeOf([60], 40, 72)).toBe(`made of: 1 recording at C4${made}`)
    expect(await madeOf([60, 48, 64], 48, 64)).toBe(`made of: 3 recordings${made}`)
  })

  it('has as many layers as the key that has the most of them, however many takes there are', async () => {
    const layered = (keys: readonly [number, number], softest: readonly number[]) =>
      softest.map((lowVelocity) => ({
        ...{ sound: ID, rootNote: keys[0], lowNote: keys[0], highNote: keys[1], lowVelocity },
      }))
    const zones = [...layered([40, 54], [0, 64]), ...layered([55, 72], [0, 0, 40, 40, 90])]
    expect((await ofInstrument({ ...PIANO, zones })).at(2)).toBe(
      'made of: 1 recording from E2 to G3, put together by its .sfz file, 3 layers from soft to loud',
    )
  })

  it('is played at a note that it has', async () => {
    const played = async (lowNote: number, highNote: number): Promise<string> =>
      (await ofInstrument({ ...PIANO, lowNote, highNote })).join()
    expect(await played(28, 52)).toContain(' notes: "E3:2"')
    expect(await played(72, 96)).toContain(' notes: "C5:2"')
  })

  it('says how far it goes from soft to hard as it was recorded, and what plays it so', async () => {
    /** As it is with the soft one of its recordings so loud and the hard one, and with what its file says. */
    const goes = async (soft: number, hard: number, rangeDb?: number): Promise<string[]> => {
      const files = [soft, hard, hard].map((loudestDb, i) =>
        listed(`Piano/One ${i + 1}.wav`, { number: i + 1, heard: { loudestDb } }),
      )
      const lines = await ofInstrument(
        { ...PIANO, ...(rangeDb !== undefined && { rangeDb }) },
        files,
      )
      return lines.filter((line) => line.includes('from pp to ff'))
    }
    expect(await goes(-32, -14)).toEqual([
      'from pp to ff: 18 dB by its recordings. A part plays it so with "range":18',
    ])
    expect(await goes(-32, -14, 4.2)).toEqual([
      'from pp to ff: 22 dB by its recordings and its file. A part plays it so with "range":22',
    ])
    expect(await goes(-14, -14, 21.23)).toEqual([
      'from pp to ff: 21 dB by its recordings and its file. A part plays it so with "range":21',
    ])
    // As far as a part can go, and nothing where all are as loud.
    expect(await goes(-50, -14, 21)).toEqual([
      'from pp to ff: 57 dB by its recordings and its file. A part plays it so with "range":40',
    ])
    expect(await goes(-14, -14)).toEqual([])
    expect(await goes(-14, -14, 0)).toEqual([])
  })

  it('rings on also where one key plays several recordings at once', async () => {
    const near = PIANO.zones.map(({ turn: _, ...zone }) => zone)
    const zones = [...near, { ...near[0], sound: madeId(2) }]
    expect(await ofInstrument({ ...PIANO, zones })).toContain(
      'a note lasts as long as its recording: 3 s to 5 s. One that stops while it sounds rings on from there',
    )
  })

  it('rings on where it is softer by then, where only its sound says what it is', async () => {
    const family = { value: 'guitar', from: 'sound', sure: 0.7 } as const
    expect(await ofInstrument({ ...PIANO, family })).toContain(
      'a note lasts as long as its recording: 3 s to 5 s. One that stops while it sounds rings on from there, where it is 6 dB softer by then',
    )
  })

  it('is told however many lines its file has, each of which plays a recording', async () => {
    const zones = Array.from({ length: 150_000 }, (_, i) => PIANO.zones[i % PIANO.zones.length])
    expect(await ofInstrument({ ...PIANO, zones })).toContain(
      'a note lasts as long as its recording: 3 s to 5 s. One that stops while it sounds rings on from there',
    )
  })

  it('stops with its recording where it was blown or bowed', async () => {
    const family = { value: 'strings', from: 'name', sure: 0.9 } as const
    // As loud all along as at its loudest: strings that die away are those of a harp.
    const bowed = NOTES.map(({ found }) => ({
      found: { ...found, heard: { ...found.heard, lufs: -15, loudestDb: -14, tailSec: 3 } },
    }))
    expect(await ofInstrument({ ...PIANO, family }, bowed)).toContain(
      'a note lasts no longer than its recording: 3 s to 5 s',
    )
  })

  it('holds a note where every recording goes round', async () => {
    const loop = { startFrame: 100, endFrame: 20_000 }
    const zones = PIANO.zones.map((zone) => ({ ...zone, loop }))
    const lasting = 'a note lasts for as long as it is held'
    expect(await ofInstrument({ ...PIANO, zones })).toContain(lasting)
    const some = [...zones.slice(1), PIANO.zones[0]]
    expect(await ofInstrument({ ...PIANO, zones: some })).not.toContain(lasting)
  })

  it('that names make lies where its recordings do', async () => {
    const notes = ['C3', 'E3', 'G3', 'C4'].map((note, i) =>
      listed(`Upright/Felt Piano ${note}.wav`, { number: i + 1, seconds: 5 }),
    )
    const library = libraryOf({ [FOLDER]: notes })
    const { hits } = await library.search({ type: 'instrument' })
    const lines = (await entryTold(library, hits[0].entry)).split('\n- ')
    expect(lines).toContain(
      'made of: 4 recordings from C3 to C4, put together by the notes in their names',
    )
    expect(lines).toContain(
      'a note lasts as long as its recording: 5 s. One that stops while it sounds rings on from there',
    )
    expect(lines.at(-1)).toBe(`lies in: "${FOLDER}/Upright/Felt Piano C3.wav"`)
  })

  it('that is a kit has its drums by their names, and is struck', async () => {
    const drums = ['Crash', 'Kick', 'Snare'].map((name, i) =>
      listed(`Kit/${name}.wav`, { number: i + 1 }),
    )
    const { instrument } = kitOf('Kit/Dusty.sfz', [
      [30, 1],
      [36, 2],
      [38, 3],
    ])
    const lines = await ofInstrument(instrument, drums)
    expect(lines).toContain('drums: crash, kick, snare')
    expect(lines).toContain('made of: 3 recordings, put together by its .sfz file')
    expect(lines.filter((each) => each.startsWith('notes: '))).toEqual([])
    expect(lines.join()).toContain(
      ', and in a section {"steps":{"kick":"x... x...","snare":".... x..."}}. Its "params"',
    )
  })
})

describe('where it lies', () => {
  const KICK = 'Kick.wav'

  it('is the whole path of every file it is in, three of them where there are many', async () => {
    const files = (count: number) =>
      Array.from({ length: count }, (_, i) => listed(`Copy ${i}/${KICK}`, { number: 1 }))
    const places = async (count: number): Promise<string | undefined> =>
      (await told(files(count))).find((each) => each.startsWith('lies in: '))
    expect(await places(2)).toBe(
      `lies in: "${FOLDER}/Copy 0/Kick.wav" and "${FOLDER}/Copy 1/Kick.wav"`,
    )
    expect(await places(5)).toMatch(/Copy 2\/Kick\.wav" and 2 more$/)
  })

  it('says a path once where a folder is in the library, and one in it too', async () => {
    const within = [listed(KICK, { number: 1 }), listed(`Copy/${KICK}`, { number: 1 })]
    const all = within.map(({ found }) => listed(`Packs/${found.place.path}`, { number: 1 }))
    const both = libraryOf({ [FOLDER]: all, [`${FOLDER}/Packs`]: within })
    expect((await told(all, undefined, both)).filter((each) => each.startsWith('lies in'))).toEqual(
      [`lies in: "${FOLDER}/Packs/Kick.wav" and "${FOLDER}/Packs/Copy/Kick.wav"`],
    )
  })

  it('says which of them is a part of a longer file, and which is not there now', async () => {
    const file = listed('All of them.wav', { number: 1 })
    const place = { ...file.found.place, stretch: { from: 100, to: 900 }, away: true }
    expect(await told([{ found: { ...file.found, place } }])).toContain(
      `lies in: "${FOLDER}/All of them.wav", as a part of it, where it is not now`,
    )
  })

  it('is said with who has to be named, and with what is near to one that cannot be played', async () => {
    const files = [listed(KICK, { number: 1 }), listed('Kick 2.wav', { number: 2 })]
    const lines = await told(files, undefined, {
      credit: () => 'A player, of a pack',
      missing: () => Promise.resolve({ said: 'it is gone', near: [madeId(2), madeId(77)] }),
    })
    expect(lines).toContain('to be said wherever it is heard: A player, of a pack')
    expect(lines.at(-1)).toBe(
      `it cannot be played now: it is gone. Near to it: ${madeId(2)} ("Kick 2")`,
    )
    // The library says it in whole sentences.
    const gone = { said: 'It is gone. Look for it.', near: [madeId(2)] }
    const said = await told(files, undefined, { missing: () => Promise.resolve(gone) })
    expect(said.at(-1)).toBe(
      `it cannot be played now: It is gone. Look for it. Near to it: ${madeId(2)} ("Kick 2")`,
    )
    const there = await told(files, undefined, { missing: () => Promise.resolve(null) })
    expect(there.at(-1)).toBe(`lies in: "${FOLDER}/Kick.wav"`)
  })
})
