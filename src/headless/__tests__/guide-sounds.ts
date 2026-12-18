// The sounds of a made-up person, for whom the examples of the guide are
// written. Each is made by arithmetic here and heard as a scan hears a file,
// so that an example can search for it, play it and cut it as it would any
// other. An example that needs one which is not here gets it with a line of
// its own: where it lies and how it is called, as a person would have it, and
// how it is made. It has to be what its name says. Three or more in one folder
// that are named by their notes, "Upright C3.wav" and so on, are an instrument
// as well, here as after a scan: "Upright", which is all that their names share.

import {
  dullNoise,
  dying,
  harmonics,
  hertz,
  laid,
  type Partial,
  shaped,
  thump,
  tick,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { readPhrase } from '../music'

/** The folder that all of them lie in, as an example names it. */
export const SOUNDS_FOLDER = '~/Sounds'

type Laid = readonly [atSec: number, sound: Float32Array, gain?: number]

/** A stroke on a snare: another `seed` is another stroke. */
const snareOf = (seed: number): Float32Array =>
  laid(0.3, [
    [0, tick(0.25, 0.5, seed)],
    [0, thump(240, 185, 0.14), 0.6],
  ])

/** Four bars of drums, as a hand plays them: no bar is quite like another. */
function breakAt(bpm: number): Float32Array {
  const beat = 60 / bpm
  const kick = thump(140, 52, 0.4)
  const snare = snareOf(7)
  const hat = tick(0.06, 0.3, 11)
  const hits = [0, 1, 2, 3].flatMap((bar): Laid[] => {
    const at = (beats: number): number => (bar * 4 + beats) * beat
    return [
      ...[0, 2.5].map((beats): Laid => [at(beats), kick]),
      ...(bar % 2 === 1 ? [[at(1.75), kick, 0.6] as const] : []),
      ...[1, 3].map((beats): Laid => [at(beats), snare]),
      ...(bar === 3 ? [[at(3.75), snare, 0.4] as const] : []),
      ...Array.from({ length: 8 }, (_, i): Laid => [at(i / 2), hat, i % 2 === 0 ? 1 : 0.5]),
    ]
  })
  // As if from a tape: its strokes stand no further over the rest than those of a worn recording do.
  return laid(16 * beat, hits).map((x) => 0.7 * Math.tanh(2.4 * x))
}

/** A chord to a bar, struck softly on strings that ring. */
function chordsAt(bpm: number, chords: readonly (readonly number[])[]): Float32Array {
  const bar = (4 * 60) / bpm
  const notes = chords.flatMap((chord, at) =>
    chord.map((note, i): Laid => [
      at * bar + i * 0.012,
      shaped(tone(bar - 0.05, hertz(note), harmonics(1, 6)), dying(3.2)),
      0.12,
    ]),
  )
  return laid(chords.length * bar, notes)
}

/** How bright a string is that is struck softly, and one that is struck hard. */
const SOFT = harmonics(1, 3)
const HARD = harmonics(1, 10)

/** A note of a string or of a glass that is struck and rings. */
const struck = (note: number, sec: number, partials: Partial[]): Float32Array =>
  shaped(tone(sec, hertz(note), partials), dying(1.6 * sec))

/** The same thing at several notes, each in a file that `named` gives the path of. */
const atNotes = (
  notes: readonly (readonly [name: string, note: number])[],
  named: (name: string) => string,
  made: (note: number) => Float32Array,
): Record<string, () => Float32Array> =>
  Object.fromEntries(notes.map(([name, note]) => [named(name), () => made(note)]))

/** Three notes of a piano that are left to ring, softly and then hard, two seconds for each. */
const eveningTake = (): Float32Array =>
  laid(
    13,
    [48, 51, 54, 48, 51, 54].map((note, i): Laid => [
      1 + 2 * i,
      struck(note, 1.8, i < 3 ? SOFT : HARD),
      i < 3 ? 0.1 : 0.3,
    ]),
  )

/** A tone that comes in and goes out softly, as that of a bow or of a voice does. */
const sustained = (note: number, sec: number, partials: Partial[]): Float32Array =>
  shaped(tone(sec, hertz(note), partials), (at) => 0.25 * Math.min(1, at / 0.05, (sec - at) / 0.08))

/** The two pitches at which a mouth rings, in Hz, for each of four vowels. */
const MOUTH = [
  [700, 1200],
  [400, 2000],
  [350, 900],
  [550, 1700],
] as const

/** Somebody who speaks: a syllable at each of these notes, and a breath of silence before and behind them. */
function spoken(notes: readonly number[], gain: number): Float32Array {
  const [each, sec] = [0.3, 0.26]
  const near = (hz: number, ring: number): number => 1 / (1 + ((hz - ring) / 90) ** 2)
  const syllables = notes.map((note, i): Laid => {
    const [first, second] = MOUTH[i % MOUTH.length]
    const voice = harmonics(1, 30).map(([ratio]): Partial => {
      const hz = ratio * hertz(note)
      return [ratio, near(hz, first) + 0.5 * near(hz, second) + 0.02]
    })
    const syllable = shaped(tone(sec, hertz(note), voice), (at) =>
      Math.min(1, at / 0.02, (sec - at) / 0.04),
    )
    return [0.8 + i * each, syllable, gain]
  })
  return laid(1.7 + notes.length * each, syllables)
}

/** A line in the notation of a piece as somebody plays it. `made` makes each of its notes. */
function played(
  bpm: number,
  line: string,
  made: (note: number, sec: number) => Float32Array,
): Float32Array {
  const { notes, beats } = readPhrase(line, 4).value
  const seconds = (count: number): number => (count * 60) / bpm
  return laid(
    seconds(beats),
    notes.map((each): Laid => [seconds(each.beat), made(each.note, seconds(each.beats))]),
  )
}

/** How far a hand lies behind the beat at each bar line, in ms: it leans one way for a while, and then the other. */
const LEANS = [0, 12, 22, 14, 2, -10, -14, -4, 6, 6]

/** A line over a chord to a bar, as somebody plays both by themselves who keeps the beat in their head. It begins after a second. */
function leaningTake(
  bpm: number,
  line: string,
  chords: readonly (readonly number[])[],
): Float32Array {
  const { notes, beats } = readPhrase(line, 4).value
  const seconds = (count: number): number => {
    const bar = Math.min(LEANS.length - 2, Math.floor(count / 4))
    const behind = LEANS[bar] + (count / 4 - bar) * (LEANS[bar + 1] - LEANS[bar])
    return 1 + (count * 60) / bpm + behind / 1000
  }
  // What is held rings on a little under the next.
  const held = (note: number, beat: number, long: number, gain: number, spread = 0): Laid => [
    seconds(beat) + spread,
    struck(note, 1.15 * (seconds(beat + long) - seconds(beat)), harmonics(1, 9)),
    gain,
  ]
  return laid(2 + (beats * 60) / bpm, [
    ...notes.map((each) =>
      held(each.note, each.beat, each.beats, each.beat % 1 === 0 ? 0.26 : 0.18),
    ),
    ...chords.flatMap((chord, bar) =>
      chord.map((note, i) => held(note, 4 * bar, 4, 0.09, 0.012 * (i + 1))),
    ),
  ])
}

/** A finished recording: the chords, the cello and the bass from the list below, each of them this loud. */
const together = (chords: number, cello: number, bass: number): Float32Array =>
  laid(12, [
    [0, SOUNDS['Felt piano/Felt chords 84bpm Dm.wav'](), chords],
    [0, SOUNDS['Porch session/Porch cello 84bpm Dm.wav'](), cello],
    [0, SOUNDS['Porch session/Porch bass 84bpm Dm.wav'](), bass],
  ])

/** The notes of the upright piano that were recorded, each of them softly and hard. */
const UPRIGHT = [
  ['C3', 48],
  ['F3', 53],
  ['A#3', 58],
  ['D#4', 63],
] as const

/** All of them, by where they lie in the folder. */
export const SOUNDS: Readonly<Record<string, () => Float32Array>> = {
  'Dusty drums/Dusty break 84bpm.wav': () => breakAt(84),
  'Felt piano/Felt chords 84bpm Dm.wav': () =>
    chordsAt(84, [
      [50, 57, 60, 65],
      [46, 57, 62, 65],
      [53, 57, 60, 62],
      [48, 55, 60, 64],
    ]),
  'Kitchen/Wine glass.wav': () => struck(69, 3, harmonics(1, 2)),
  ...atNotes(
    [
      ['1', 50],
      ['2', 55],
      ['3', 62],
      ['4', 69],
    ],
    (name) => `Bowls/Bowl ${name}.wav`,
    (note) => struck(note, 3, harmonics(1, 3)),
  ),
  ...atNotes(
    UPRIGHT,
    (name) => `Upright piano/Upright piano ${name} p 1.wav`,
    (note) => struck(note, 2, SOFT),
  ),
  ...atNotes(
    UPRIGHT,
    (name) => `Upright piano/Upright piano ${name} f 1.wav`,
    (note) => struck(note, 2, HARD),
  ),
  'Old upright/Evening take.wav': eveningTake,
  // A tune with its chords, played to no machine: a hand that keeps a beat, and is never quite on it.
  'Old upright/Sunday take.wav': () =>
    leaningTake(
      84,
      'A4:1.5 C5:0.5 D5:1 C5 | A4:1.5 F4:0.5 G4:1 A4 | C5:1.5 D5:0.5 F5:1 D5 | C5:2 G4:0.5 A4 G4:1 | ' +
        'A4:1.5 C5:0.5 D5:1 F5 | D5:1.5 C5:0.5 A4:2 | C5:1.5 A4:0.5 G4:1 F4 | E4:1 F4 G4 E4 | D4:4',
      [
        [50, 57, 60, 65],
        [46, 53, 62],
        [53, 57, 62],
        [48, 55, 64],
        [50, 57, 60, 65],
        [46, 53, 62],
        [53, 57, 62],
        [48, 55, 60],
        [50, 57, 65],
      ],
    ),
  // A bass and a cello that go with the felt chords.
  'Porch session/Porch bass 84bpm Dm.wav': () =>
    played(
      84,
      'D2:1.5 D2:0.5 A2:1 F2 | Bb1:1.5 Bb1:0.5 F2:1 D2 | F2:1.5 F2:0.5 C3:1 A2 | C2:1.5 C2:0.5 G2:1 E2',
      (note, sec) => struck(note, sec, harmonics(1, 5)).map((x) => 0.4 * x),
    ),
  'Porch session/Porch cello 84bpm Dm.wav': () =>
    played(84, 'A3:3 C4:1 | D4:4 | C4:2 A3:2 | G3:4', (note, sec) =>
      sustained(note, sec, harmonics(1, 8)),
    ),
  'Porch session/Porch rain.wav': () => dullNoise(12, 0.6, 0.12, 5),
  // Three lines with no beat, each length in seconds. The first begins a half step over the root.
  'Porch session/Sung lines.wav': () =>
    played(
      60,
      'r:0.6 Eb4:0.4 F4:0.7 A4:1.3 r:1.1 A4:0.4 G4:0.3 F4:1.7 r:0.7 D5:0.8 C5:1.5 r:1.1',
      (note, sec) => sustained(note, sec, harmonics(1, 4)),
    ),
  // Tuned by itself: 30 cents under all that is in the key of its name.
  'Old harp/Old harp 84bpm Dm.wav': () =>
    played(
      84,
      'D4:0.5 F4 A4 C5 A4 F4 A4 F4 | D4 F4 A4 D5 A4 F4 A4 F4 | C4 F4 A4 C5 A4 F4 A4 F4 | C4 E4 G4 C5 G4 E4 G4 E4',
      (note, sec) => struck(note - 0.3, 2 * sec, SOFT).map((x) => 0.3 * x),
    ),
  'Attic drums/Kick.wav': () => thump(140, 52, 0.4),
  'Attic drums/Kick soft.wav': () => thump(110, 52, 0.3).map((x) => 0.4 * x),
  'Attic drums/Snare 1.wav': () => snareOf(7),
  'Attic drums/Snare 2.wav': () => snareOf(8),
  'Attic drums/Closed Hat.wav': () => tick(0.06, 0.3, 11),
  'Attic drums/Open Hat.wav': () => tick(0.5, 0.3, 12),
  // The second is spoken much more softly than the first.
  'Announcer/The last train is late.wav': () => spoken([48, 50, 51, 48, 43], 0.3),
  'Announcer/Stand back from the edge.wav': () => spoken([52, 55, 50, 48, 45], 0.08),
  // Three finished recordings of the kind of music that they like, each of them mixed in its own way.
  'Quiet records/One.wav': () => together(1, 0.4, 0.5),
  'Quiet records/Two.wav': () => together(0.7, 0.6, 0.8),
  'Quiet records/Three.wav': () => together(1.2, 0.3, 0.3),
  // An old drum machine, by the letters that such a one has on its keys, and hats that lie somewhere else.
  'Old machine/BD 04.wav': () => thump(120, 49, 0.9, 0.015),
  'Old machine/SD 1.wav': () => snareOf(9),
  'Old machine/SD 2.wav': () => snareOf(10),
  'Old machine/CP 1.wav': () => tick(0.2, 0.5, 13),
  'Old machine/CY 1.wav': () => tick(2.5, 0.3, 14),
  ...Object.fromEntries(
    [1, 2, 3].map((take) => [`Hat box/CH ${take}.wav`, () => tick(0.06, 0.3, 14 + take)]),
  ),
  'Hat box/OH 1.wav': () => tick(0.6, 0.3, 18),
}
