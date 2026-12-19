// The rows of `report-claims.ts` for what a report says of tones beside each
// other. Every sound here is one of so many partials and at its written pitch,
// so what rubs, what is out of tune and what is outside follows from the notes
// of a piece alone. A beat is a second.

import { type JsonObject } from '../../core/json'
import { type PartSound } from '../piece/format'
import { type Role } from '../piece/roles'
import { recording, STRICT, take } from './piece-support'
import { type Claims, type Twice } from './report-claims'
import { Reporter } from './report-support'

/** The pitch of a key that is written as C4, in Hz. */
const C4 = 440 * 2 ** (-9 / 12)

interface Made {
  /** How far it is over its keys, in cents. */
  readonly over?: number
  /** Which partials it has, each with how loud it is beside the others. */
  readonly partials?: readonly (readonly [partial: number, height: number])[]
  /** The other keys that sound with each, in half steps. */
  readonly also?: readonly number[]
  /** What its right side is of its left one. */
  readonly right?: number
}

const RICH = [1, 2, 3, 4, 5, 6, 7].map((partial) => [partial, 1 / partial] as const)

/** A sound that is held for as long as it is played, up to sixteen seconds. */
function voice(id: string, role: Role, made: Made = {}): PartSound {
  const { over = 0, partials = RICH, also = [], right = 1 } = made
  const side = (by: number) =>
    take(16, (sec) => {
      let sum = 0
      for (const half of [0, ...also]) {
        const hz = C4 * 2 ** (half / 12 + over / 1200)
        for (const [partial, height] of partials) {
          sum += 0.1 * height * Math.sin(2 * Math.PI * partial * hz * sec)
        }
      }
      return by * sum
    })
  const takes = (): ReturnType<typeof take>[] => {
    const [left, other] = [side(1), side(right)]
    return right === 1 ? [left] : [{ ...left, channels: [...left.channels, ...other.channels] }]
  }
  return recording(id, { seconds: 16, note: 60, takes: () => Promise.resolve(takes()) }, { role })
}

const reporter = new Reporter(
  ...[voice('sung', 'lead'), voice('sung under', 'pad'), voice('sung low', 'bass')],
  ...[voice('14 over', 'pad', { over: 14 }), voice('17 over', 'pad', { over: 17 })],
  voice('a half step over', 'pad', { over: 100 }),
  voice('two at once', 'pad', { also: [8] }),
  voice('turned by a third', 'pad', { right: -0.3 }),
  voice('turned by a quarter', 'pad', { right: -0.23 }),
  voice('hollow', 'bass', {
    partials: [
      [1, 1],
      [3, 1],
    ],
  }),
  voice('dull', 'bass', {
    partials: [
      [1, 1],
      [3, 0.1],
    ],
  }),
)

const piece = (document: JsonObject, change: JsonObject): Twice => ({
  in: 'piece',
  of: async () => (await reporter.of(document)).report,
  without: async () => (await reporter.changed(document, change)).report,
})

const TWO = { lead: { sound: 'sung' }, under: { sound: 'sung under' } }

/** Two bars, in C major where nothing else is said. */
const inC = (parts: JsonObject, play: JsonObject, { key = 'C major', chords = '' } = {}) => ({
  ...{ tempo: 60, feel: STRICT, key, parts },
  sections: { A: { bars: 2, play, ...(chords !== '' && { chords }) } },
})
const plays = (play: JsonObject): JsonObject => ({ sections: { A: { play } } })
const under = (sound: string): JsonObject => ({ parts: { under: { sound } } })
/** One note from the second bar on, for so many beats. */
const then = (beats: number, note: string): JsonObject => ({ notes: [[4, beats, note]] })
/** Two parts that go together. */
const TUNE = { lead: 'E4:4 G4:4', under: 'C4:4 E4:4' }
/** Four notes: what comes with each of so many is no chance. */
const FOUR = 'C4:2 E4:2 D4:2 G4:2'
/** The D of the first chord, held for so many beats. */
const heldFor = (beats: number): JsonObject => ({ notes: [[0, beats, 'D3']] })
/** A bar with so many beats of a note that C major has not, and a note of the chord for the rest. */
const outsideFor = (beats: number): string => `G#4:${beats} E4:${4 - beats}`

export const TONE_CLAIMS = {
  clash: [
    {
      ...piece(
        inC(TWO, { lead: 'C4:8', under: then(0.5, 'C#4') }),
        plays({ under: then(0.35, 'C#4') }),
      ),
      when: 'two parts a half step apart for half a beat, and not for a third of one',
      said: /^"under" rubs with "lead": C#4 beside C4, a half step apart, for 0\.5\d? beats in A, bar 2, beat 1 \(0:04\)$/,
      measured: [1, 1],
    },
    {
      ...piece(inC(TWO, { lead: 'C4:8', under: then(1, 'C#4') }), plays({ under: then(1, 'D4') })),
      when: 'two parts a half step apart, and not a whole one',
      said: /^"under" rubs with "lead": C#4 beside C4/,
    },
  ],
  clash_in_part: [
    {
      ...piece(
        inC({ lead: TWO.lead }, { lead: '[E3 F3]:1 r:7' }),
        plays({ lead: '[E3 G3]:1 r:7' }),
      ),
      when: 'two low notes of one part a half step apart, and not three',
      said: /^two notes of "lead" rub: F3 beside E3, a half step apart/,
      measured: [1, 1],
    },
  ],
  chord_rings_on: [
    {
      // It is told of what is there 0.35 s after a change.
      ...piece(
        inC(
          { lead: TWO.lead, bass: { sound: 'sung low' } },
          { lead: heldFor(4.5), bass: 'D2:4 Eb3:4' },
          { key: 'D minor', chords: 'Dm | Eb' },
        ),
        plays({ lead: heldFor(4.1) }),
      ),
      when: 'a low note that is held for half a beat into the next chord, and not for a tenth',
      said: /^"lead" rings on over the change to Eb in A, bar 2, beat 1 \(0:04\): its D3 stands \d\.\d dB over the Eb3 of "bass"/,
    },
  ],
  overtone_clash: [
    {
      // The third partial of the C sharp is a G sharp, beside the G that is held.
      ...piece(
        inC(
          { bass: { sound: 'hollow' }, lead: { sound: 'sung', level: -8 } },
          { bass: 'C#2:8', lead: 'G3:8' },
          { key: 'D major', chords: 'D | D' },
        ),
        { parts: { bass: { sound: 'dull' } } },
      ),
      when: 'a third partial as loud as its note, and not one 20 dB under it',
      said: /^a strong overtone of "bass" rubs with "lead": the 3rd partial of its C#2, G#3, beside G3/,
      measured: [1, 1],
    },
  ],
  out_of_tune: [
    {
      ...piece(
        inC({ ...TWO, under: { sound: '17 over' } }, { lead: 'C4:4 E4:4', under: 'G3:4 A3:4' }),
        under('14 over'),
      ),
      when: 'a part that is 17 cents over the others, and not 14',
      said: /^"under" is 17 cents sharp of the others as a whole/,
      measured: [16, 18],
    },
  ],
  tone_outside: [
    {
      // A note is let go over a tenth of a second, and is heard for a part of that.
      ...piece(
        inC(TWO, { lead: `E4:4 ${outsideFor(1)}`, under: 'C4:8' }, { chords: 'C | C' }),
        plays({ lead: `E4:4 ${outsideFor(0.75)}` }),
      ),
      when: 'a note that is of no chord and no scale for a beat, and not for three quarters of one',
      said: /^"lead" holds G#4 over C for \d(\.\d+)? beats? in A, bar 2, beat 1 \(0:04\), which neither/,
      measured: [1, 1],
    },
  ],
  unwritten_notes: [
    {
      ...piece(inC({ ...TWO, under: { sound: 'a half step over' } }, TUNE), under('sung under')),
      when: 'an instrument that sounds the key beside each, and not one that sounds its own',
      said: /^"under" sounds 1 half step over its keys: C#4 where C4 is written$/,
      measured: [1, 1],
    },
    {
      ...piece(
        inC({ ...TWO, under: { sound: 'two at once' } }, { lead: 'E4:4 G4:4', under: FOUR }),
        under('sung under'),
      ),
      when: 'an instrument that sounds another note with each, and not one that sounds one',
      said: /^"under" sounds a second note with its keys, 8 half steps over each .*: G#4 over C4$/,
      measured: [8, 8],
    },
  ],
  gone_in_mono: [
    {
      // Of two sides, one of which is -r of the other, (1 - r)^2 / 2 of (1 + r^2) is left on one speaker.
      ...piece(
        inC({ ...TWO, under: { sound: 'turned by a third' } }, TUNE),
        under('turned by a quarter'),
      ),
      when: 'a part that loses 6.5 dB on one speaker, and not 5.5',
      said: /^"under" is 6 dB softer where left and right come out of one speaker/,
      measured: [6.4, 6.6],
    },
  ],
  close_tones: [
    {
      ...piece(
        inC(
          { ...TWO, lead: { sound: 'sung', role: 'pad', level: 7 } },
          { lead: 'C5:3 r:5', under: 'B4:8' },
          { chords: 'Cmaj7 | Cmaj7' },
        ),
        plays({ lead: 'C5:2 r:6' }),
      ),
      when: 'a half step that the chord has for three beats, and not for two',
      said: /^close tones that are likely meant: C5 of "lead" beside B4 of "under", a half step apart, as the chord has both/,
    },
    {
      ...piece(
        inC(TWO, { lead: 'C5:1 r:7', under: 'B4:8' }, { chords: 'Cmaj7 | Cmaj7' }),
        plays({ lead: 'C5:.5 r:7.5' }),
      ),
      when: 'one beside a note that the tune holds for a beat, and not for half a one',
      said: /^"under" holds B4 a half step under the C5 of "lead", for 1 beat in A, bar 1, beat 1 \(0:00\)\. .* write A4 for B4 there, the sixth of the chord in the place of its seventh/,
    },
  ],
  'piece.twelve': [
    {
      ...piece(inC({ lead: TWO.lead }, { lead: 'C4:4 E4:4' }), plays({ lead: 'C4:4 r:4' })),
      when: 'one of its two notes, which sound for as long as each other, is left out',
      read: ({ piece: its }) => its?.twelve?.[4],
      moves: -50,
    },
  ],
} satisfies Partial<Claims>
