// What everything that a report says rests on. Each problem, each remark and
// each figure has a row in `CLAIMS`: something of which it is true, and the
// same with its cause taken away, of which it is not said any more, or in
// which its figure has moved. The rows are held by the types of a report, so
// a new code or a new figure without one does not compile. What a report has
// beside its figures is listed by its name: a new field is a figure until it
// is put there.
//
// Most of the pieces are made of plain tones, because what comes of those can
// be reckoned beforehand: how loud each is follows from its role and its level,
// and it lies in one band. The two sides of a pair lie close to the limit from
// which a thing is said, so that a limit that moves is noticed as well. What
// was planted in real pieces is in `report-planted.test.ts`, and what else a
// remark tells apart is in `report-remarks.test.ts`.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { noteFrequency } from '../../dsp/note-frequency'
import { readPitch } from '../music'
import { changePiece } from '../piece/change'
import { type PartSound } from '../piece/format'
import { type Role } from '../piece/roles'
import {
  BALANCE_BANDS,
  type NoteReport,
  type PartReport,
  type PieceReport,
  type Problem,
  type ProblemCode,
  type Remark,
  type RemarkCode,
  type Report,
  reportSound,
  type SectionReport,
  type WholeReport,
} from '../report'
import { besideProfile } from '../report/profile'
import { noted } from './groove-support'
import { LOW, pianoOf } from './pedal-support'
import { click, hiss, recording, STRICT, take, tone } from './piece-support'
import { TONE_CLAIMS } from './report-claims-tones'
import { Reporter } from './report-support'

// --- What a row is ------------------------------------------------------------------

/**
 * What is told of a thing as it was given, and is measured of nothing: names,
 * what was asked, what a mix goes through, and where it stands in the document.
 * The sections and the parts of a piece are lists, and what is in them has rows
 * of its own. So has what is in the fields of a report.
 */
type GivenOfReport = 'format' | 'title'
type HasRows = 'problems' | 'remarks' | 'whole' | 'piece' | 'stretches'
type GivenOfPiece = 'bars' | 'tempo' | 'key' | 'loop' | 'asked' | 'through' | 'sections' | 'parts'
type GivenOfSection = 'name' | 'bar' | 'bars' | 'startSec' | 'endSec'
type GivenOfPart = 'name' | 'sound' | 'preset' | 'role' | 'level'
type GivenOfNote = 'part' | 'section'
type GivenOfStretch = 'startSec'
/** What a problem or a remark is of, and what answers it, which `report-answers.test.ts` holds. */
type GivenOfProblem = 'code' | 'said' | 'parts' | 'sections' | 'wanted' | 'try' | 'how'
/** What has no row here: when a thing is heard, what came near a problem, and what a report is read beside. */
type HasNoRow = 'at' | 'close' | 'profile' | 'unseen' | 'game'
/** What is only said of the rehearsal of a game, which has its rows in `game-rehearse.test.ts`. */
export type OfAGame =
  | 'missing'
  | 'never_heard'
  | 'covered_line'
  | 'held_down'
  | 'cut_music'
  | 'gap_in_music'
  | 'as_made'

/** The fields of something but for some of them, all of which it has. */
type FieldsBut<Of, Some extends keyof Of> = Exclude<keyof Of, Some>

type Band = (typeof BALANCE_BANDS)[number][0]

/** Every figure of a report, by where it lies in it. A field that holds several is taken apart. */
type Figure =
  | `whole.${FieldsBut<WholeReport, 'balance' | 'silence'>}`
  | `whole.balance.${Band}`
  | `whole.silence.${'before' | 'after'}`
  | `piece.${FieldsBut<PieceReport, GivenOfPiece>}`
  | `section.${FieldsBut<SectionReport, GivenOfSection>}`
  | `part.${FieldsBut<PartReport, GivenOfPart | 'range'>}`
  | `part.range.${'lowest' | 'highest'}`
  | `note.${FieldsBut<NoteReport, GivenOfNote>}`
  | `stretches.${FieldsBut<NonNullable<Report['stretches']>[number], GivenOfStretch>}`
  | `problem.${Exclude<keyof Problem | keyof Remark, GivenOfProblem | HasNoRow>}`
  | `report.${Exclude<keyof Report, GivenOfReport | HasRows | HasNoRow>}`

/** Something that is reported on twice: as it is, and with the cause of one thing in it taken away. */
export interface Twice {
  readonly in: 'piece' | 'sound'
  readonly of: () => Promise<Report>
  readonly without: () => Promise<Report>
}

/** Something that is said of the one and not of the other. */
interface Said extends Twice {
  /** What it is said of, and then what it is not said of. */
  readonly when: string
  /** What its words have to name: what it is about, and the figure it rests on. */
  readonly said: RegExp
  /** What the figure of a problem has to lie between, by what was planted. */
  readonly measured?: readonly [least: number, most: number]
}

/** A figure that is another one without its cause. */
interface Moved extends Twice {
  /** What is taken away. */
  readonly when: string
  readonly read: (report: Report) => number | null | undefined
  /**
   * How far it moves at the least, under nothing for one that falls. Each is
   * reckoned from what is taken away and never read off a report. Two figures
   * that are told to a tenth can lie a tenth nearer to each other than they are.
   */
  readonly moves: number
}

type Rows<Row> = readonly [Row, ...Row[]]

/** Every claim there is, each with what shows that it goes with its cause. */
export type Claims = Readonly<Record<Exclude<ProblemCode | RemarkCode, OfAGame>, Rows<Said>>> &
  Readonly<Record<Figure, Rows<Moved>>>

// --- Pieces of plain tones ------------------------------------------------------------

/** A tone that is held for as long as it is played, up to sixteen seconds. */
export const hum = (id: string, hz: number, role: Role): PartSound =>
  recording(
    id,
    { seconds: 16, note: 60, takes: () => Promise.resolve([take(16, tone(hz, 0.2))]) },
    { role },
  )

/** A tone that comes and goes in ten milliseconds. */
const tick =
  (hz: number, gain: number): ((sec: number) => number) =>
  (sec) =>
    sec < 0.01 ? tone(hz, gain)(sec) * Math.sin(Math.PI * sec * 100) ** 2 : 0

/** Twelve knocks on the eighths of 120 BPM, two by two behind their places and before them, so many ms from the one side to the other. */
const strayed = (ms: number): PartSound => {
  const onsetsSec = Array.from({ length: 12 }, (_, n) => n / 4 + (n % 4 < 2 ? ms : -ms) / 2000)
  const strike = click(0.5)
  const at = (sec: number): number => onsetsSec.reduce((sum, each) => sum + strike(sec - each), 0)
  return recording(
    `strayed ${ms}`,
    { seconds: 4, onsetsSec, takes: () => Promise.resolve([take(4, at)]) },
    { role: 'chords' },
  )
}

export const reporter = new Reporter(
  ...[hum('mid', 1000, 'lead'), hum('low', 350, 'chords'), hum('high', 6300, 'pad')],
  ...[hum('deep', 60, 'bass'), hum('as deep', 80, 'pad'), hum('higher', 2800, 'pad')],
  hum('hush', 0, 'pad'),
  // Two that sound at the pitch of the key they are struck on.
  hum('at its pitch', noteFrequency(60), 'lead'),
  recording(
    'ground',
    {
      seconds: 16,
      note: 36,
      takes: () => Promise.resolve([take(16, tone(noteFrequency(36), 0.2))]),
    },
    { role: 'bass' },
  ),
  recording(
    'credited',
    { seconds: 16, note: 60, takes: () => Promise.resolve([take(16, tone(6300, 0.2))]) },
    { role: 'pad', credit: 'Played by somebody' },
  ),
  recording(
    'clack',
    { seconds: 0.01, takes: () => Promise.resolve([take(0.01, click(0.5))]) },
    { role: 'percussion' },
  ),
  recording(
    'tick',
    { seconds: 0.05, takes: () => Promise.resolve([take(0.05, tick(8000, 0.4))]) },
    { role: 'percussion' },
  ),
  recording(
    'rain',
    { seconds: 16, note: 60, takes: () => Promise.resolve([take(16, hiss(0.2))]) },
    { role: 'texture' },
  ),
  ...[strayed(41), strayed(39)],
  // Eight beats of 120 BPM with a rest in every fourth of them.
  recording(
    'sung',
    {
      ...{ seconds: 4, loop: { seconds: 4, beats: 8, tempo: 120, key: null, hits: false } },
      takes: () => Promise.resolve([take(4, (sec) => (sec % 2 < 1.5 ? tone(440, 0.2)(sec) : 0))]),
    },
    { role: 'lead' },
  ),
)

/** A piece, and the same after a change as `changePiece` takes one. */
const piece = (document: JsonObject, change: JsonObject): Twice => ({
  in: 'piece',
  of: async () => (await reporter.of(document)).report,
  without: async () => (await reporter.changed(document, change)).report,
})

/** The same two beside one recording, of which nothing is known but how far its peak lies over its loudness. */
const besideDense = (overLoudness: number, { of, without, ...twice }: Twice): Twice => {
  const track = {
    ...{ loudness: null, range: null, width: null, overLoudness, seconds: 100 },
    balance: BALANCE_BANDS.map(() => null),
  }
  const laid = async (its: Promise<Report>): Promise<Report> =>
    besideProfile(await its, { title: 'some', tracks: [track] })
  return { ...twice, of: () => laid(of()), without: () => laid(without()) }
}

/** What else there is lies under this one: it is most of what is heard. */
export const LEAD = { lead: { sound: 'mid' } }

const allPlay = (parts: JsonObject, play: JsonValue): JsonObject =>
  Object.fromEntries(Object.keys(parts).map((name) => [name, play]))

/** A piece of one section, two bars or four seconds long, in which each part holds one note, the same for all. */
export const tones = (
  parts: JsonObject,
  more: JsonObject = {},
  section: JsonObject = {},
): JsonObject => ({
  ...{ tempo: 120, feel: STRICT, parts },
  sections: { A: { bars: 2, play: allPlay(parts, 'C4:8'), ...section } },
  ...more,
})

/** The same with a tune for its one part. */
const tune = (play: JsonValue, more: JsonObject = {}, section: JsonObject = {}): JsonObject =>
  tones(LEAD, more, { play: { lead: play }, ...section })

const IN_C = { key: 'C major' }

const ON_EACH_BEAT = { steps: 'x...x...x...x...' }

/** A tone that is struck on every beat of two sections, in a hall that is so loud. */
const inHall = (level: number): JsonObject =>
  tones(
    { lead: { ...LEAD.lead, send: { hall: 0 } } },
    {
      spaces: { hall: { device: 'hall-reverb', level } },
      sections: {
        A: { bars: 4, play: { lead: Array(4).fill('C4:1 E4 G4 E4').join(' | ') } },
        B: { like: 'A' },
      },
      form: 'A B',
    },
  )

/**
 * A clack is hardly more than a peak, and what is struck on the beat is brought no further up
 * than to 16 dB over the mix by its peaks. By its loudness it would come so much further, in dB.
 */
const HELD_BACK = 7.2
/** A clack that is so far from where its loudness alone would put it. */
const clackAt = (level: number): JsonObject => ({
  ...{ sound: 'clack', role: 'snare', level: level + HELD_BACK },
})

/** A tone with a clack on each beat, so far from where its loudness puts it, brought to a loudness. */
const clacks = (level: number, loudness: number, more: JsonObject = {}): JsonObject => {
  const parts = { ...LEAD, clacks: clackAt(level), ...more }
  const play = { ...allPlay(parts, 'C4:8'), clacks: ON_EACH_BEAT }
  return tones(parts, asked(loudness), { play })
}

/** Four soft seconds of a tone, and four loud ones that have a clack on each beat as well. */
const arrival = (loudness: number): JsonObject =>
  tones(
    { ...LEAD, clacks: clackAt(0) },
    {
      ...asked(loudness),
      sections: {
        A: { bars: 2, play: { lead: 'C4:8' }, moves: { 'mix.level': -8 } },
        B: { bars: 2, play: { lead: 'C4:8', clacks: ON_EACH_BEAT } },
      },
      form: 'A B',
    },
  )

/** A tone with six ticks in its two bars, so far from where their role has them, or with fewer. */
const ticks = (level: number): JsonObject =>
  tones(
    { ...LEAD, ticks: { sound: 'tick', level } },
    {},
    { play: { lead: 'C4:8', ticks: 'x...x...x...x... | x...x...........' } },
  )
const FIVE_TICKS = 'x...x...x...x... | x...............'

/** A kick on each beat of two sections, and in the second of them it is tuned so many half steps higher. */
const kitMoved = (tune: number): JsonObject =>
  tones(
    { kit: { sound: 'drum-kit' } },
    {
      sections: {
        A: { bars: 1, play: { kit: { steps: { kick: 'x...x...x...x...' } } } },
        B: { like: 'A', moves: { 'kit.tune': tune } },
      },
      form: 'A B',
    },
  )

/** The level at which rain lies 17 dB under a tone. Another decibel down it is not noticed any more. */
const RAINS = 5

/** A tone all through, in sections of four seconds. In A it rains, in B five decibels softer, and in C it does not. */
const rain = (form: string): JsonObject =>
  tones(
    { ...LEAD, rain: { sound: 'rain', level: RAINS } },
    {
      sections: {
        A: { bars: 2, play: { lead: 'C4:8', rain: 'C4:8' } },
        B: { like: 'A', moves: { 'rain.level': -5 } },
        C: { like: 'A', play: { rain: 'off' } },
      },
      form,
    },
  )

/** Such knocks over a drum that strikes on every beat of two bars. */
const strays = (ms: number): JsonObject =>
  tones(
    { take: { sound: `strayed ${ms}` }, kick: { sound: 'clack', role: 'kick' } },
    {},
    { play: { take: { cut: '0s-4s' }, kick: ON_EACH_BEAT } },
  )

/** Sections of one tone in some order, B so much louder than A. */
const inOrder = (form: string, by = 0): JsonObject =>
  tones(LEAD, {
    sections: {
      A: { bars: 2, play: { lead: 'C4:8' } },
      B: { like: 'A', moves: { 'mix.level': by } },
    },
    form,
  })

/** A tone, then a section of so many bars that has it for some beats and rests, and the tone again. */
const pause = (bars: number, beats: number, moves: JsonObject = {}): JsonObject =>
  tones(LEAD, {
    sections: {
      A: { bars: 1, play: { lead: 'C4:4' } },
      B: { bars, play: { lead: heldFor(beats) }, moves },
    },
    form: 'A B A',
  })
const heldFor = (beats: number): JsonObject => ({ notes: [[0, beats, 'C4']] })

/** Two parts as far apart from left to right as there is room, with so much left of the sides of the whole. */
const apart = (width: number): JsonObject =>
  tones({ lead: { sound: 'mid', pan: -1 }, other: { sound: 'mid', pan: 1 } }, sides(width), {
    play: { lead: 'C4:8', other: 'D4:8' },
  })
const sides = (width: number): JsonObject => ({
  mix: { effects: [{ device: 'utility', params: { width } }] },
})

/** One tone to one side, and the same less far. With `a` as so much of a quarter turn it leans by 20 lg((1 + sin a) / cos a): by 6.2 dB at 0.42 and by 5.9 at 0.4. */
const leaning = (pan: number): JsonObject => tones({ lead: { sound: 'mid', pan } })
const panned = (pan: number): JsonObject => ({ parts: { lead: { pan } } })

/** Half notes or chords that are struck by turns so hard, so many of them. */
const byTurns = (what: string, count: number, one: number, other: number): string =>
  Array.from({ length: count }, (_, n) => `${what}:2@${n % 2 === 0 ? one : other}`).join(' ')
/** Eight chords, each harder or softer than the last. */
const EIGHT = byTurns('[C4 E4]', 8, 60, 100)

/** Eight bars of three strokes, no two of them alike. */
const FREE = [
  ...['x.....x...x.....', '...x....x....x..', '..x..x.......x..', 'x......x.....x..'],
  ...['....x..x...x....', 'x..x.......x....', '..x......x..x...', '.x....x...x.....'],
]
/** The same with the first of them so many times, in every second bar. */
const often = (times: number): readonly string[] =>
  FREE.map((row, bar) => (bar % 2 === 0 && bar < 2 * times ? FREE[0] : row))
/** Eight bars of chords in a rhythm, or more of them, over a drum on each beat. */
const overKick = (rows: readonly string[], bars = 8): JsonObject => ({
  ...{ tempo: 120, feel: STRICT, parts: { ...LEAD, kick: { sound: 'clack', role: 'kick' } } },
  sections: {
    A: {
      ...{ bars, chords: 'Am | F' },
      play: { lead: { follow: 'chords', rhythm: rows.join(' ') }, kick: ON_EACH_BEAT },
    },
  },
})

/** Four parts that all play in both of its sections. */
const FOUR = {
  ...{ ...LEAD, chords: { sound: 'low' } },
  ...{ pad: { sound: 'high' }, bass: { sound: 'deep' } },
}
const FOUR_EVERYWHERE = tones(FOUR, {
  sections: { A: { bars: 1, play: allPlay(FOUR, 'C4:4') }, B: { like: 'A' } },
  form: 'A B A',
})

/** A lead, and a pad under it. */
const TWO = { ...LEAD, pad: { sound: 'high' } }

/** A change to that pad: before it comes into the mix it is turned down by so much, once or more often. */
const madeSoft = (...by: readonly number[]): JsonObject => ({
  parts: { pad: { effects: by.map((gainDb) => ({ device: 'utility', params: { gainDb } })) } },
})
const withSoft = (...by: readonly number[]): JsonObject =>
  changePiece(tones(TWO), madeSoft(...by)).document

/** A lead, and a part that lies in its place 10.5 dB under it. */
const COVERED = tones(
  { ...LEAD, under: { sound: 'mid', role: 'chords', level: -6.5 } },
  {},
  { play: { lead: 'C4:8', under: 'C#4:8' } },
)

export const level = (part: string, to: number): JsonObject => ({
  parts: { [part]: { level: to } },
})
const asked = (loudness: number): JsonObject => ({ mix: { loudness } })
export const plays = (section: string, play: JsonObject): JsonObject => ({
  sections: { [section]: { play } },
})
/** Two who join them: one holds a tone in each bar, and one moves in sixteenths. */
const JOINED: JsonObject = {
  parts: { pad: { sound: 'high' }, shaker: { sound: 'clack', role: 'percussion' } },
  ...plays('A', { pad: 'C4:4', shaker: { steps: 'x' } }),
}
/** Twice eight bars of short chords that go round with a drum and that such two join. Nobody holds anything there between 250 and 2500 Hz. */
const HOLLOW: JsonObject = {
  ...{ tempo: 120, feel: STRICT, form: 'A A' },
  parts: {
    ...{ ...LEAD, kick: { sound: 'clack', role: 'kick' } },
    ...{ pad: { sound: 'high' }, shaker: { sound: 'tick' } },
  },
  sections: {
    A: {
      bars: 8,
      play: {
        lead: noted('x..x..x......... ..x...x...x.....'.repeat(4), ['C4', 'E4', 'G4']),
        ...{ kick: ON_EACH_BEAT, pad: 'C4:4', shaker: { steps: 'x' } },
      },
    },
  },
}
/** A chord of eight seconds, whose low note is let go after four. */
const LAST = tones(
  { ...LEAD, bass: 'ground' },
  {},
  { bars: 4, play: { lead: '[C4 E4 G4]:16', bass: 'C2:8 r:8' } },
)
const moves = (section: string, to: JsonObject): JsonObject => ({
  sections: { [section]: { moves: to } },
})
/** Another pedal for the piano of `pianoOf`. */
const pedal = (to: JsonValue): JsonObject => ({ parts: { keys: { pedal: to } } })
/** A low chord for each of two bars, whose keys stay down for so much of what is written. */
const heldOver = (hold: number): JsonObject => ({ notes: '[C2 G2 E3]:4 | [F2 C3 A3]:4', hold })
/** What takes a part out of a piece, as far as section A has something of it. */
const without = (part: string): JsonObject => ({
  parts: { [part]: null },
  ...plays('A', { [part]: null }),
})

// --- Plain sounds --------------------------------------------------------------------

/** A sound that came from anywhere, and another. */
const sound = (of: () => PlanarAudio, other: () => PlanarAudio): Twice => {
  const reported = async (audio: PlanarAudio): Promise<Report> =>
    (await reportSound('A sound', { audio })).report
  return { in: 'sound', of: () => reported(of()), without: () => reported(other()) }
}

type Wave = (sec: number) => number

const HUM = tone(1000, 0.2)
const HALF_AS_HIGH = tone(1000, 0.1)

/** A wave from one second to another, and nothing before and after. */
const between =
  (start: number, end: number, wave: Wave = HUM): Wave =>
  (sec) =>
    sec >= start && sec < end ? wave(sec) : 0

/** A short knock at a second, so high. */
const knock =
  (atSec: number, height = 0.8): Wave =>
  (sec) =>
    click(height)(sec - atSec)

const together =
  (...waves: readonly Wave[]): Wave =>
  (sec) =>
    waves.reduce((sum, wave) => sum + wave(sec), 0)

/** A tone for some seconds that then rings on for some more, so many dB softer, and is let out at its end. */
const ringing = (seconds: number, on: number, under: number) => (): PlanarAudio =>
  take(seconds + on, (sec) => {
    const level = sec < seconds ? 1 : 10 ** (-under / 20)
    return HUM(sec) * level * Math.min(1, (seconds + on - sec) / 0.02)
  })

/** Two seconds with a wave for each side. */
const onEachSide = (left: Wave, right: Wave): PlanarAudio => {
  const [one, other] = [take(2, left), take(2, right)]
  return { ...one, channels: [...one.channels, ...other.channels] }
}

/** A tone so high that both sides share, and another that is upside down on the right. */
const half = (shared: number): PlanarAudio => {
  const both = tone(1300, shared)
  return onEachSide(
    (sec) => both(sec) + HUM(sec),
    (sec) => both(sec) - HUM(sec),
  )
}

/** A tone that dies away, and in it so many places where some samples in a row stand at one height. */
const flat = (places: number, samples: number, height: number) => (): PlanarAudio => {
  const audio = take(1, (sec) => HUM(sec) * (1 - sec))
  const [channel] = audio.channels
  for (let n = 1; n <= places; n += 1) channel.fill(height, n * 4800, n * 4800 + samples)
  return audio
}

/** A second of a tone that is so many decibels down when it stops: its last twentieth lies that far under its first. */
const dying = (by: number) => (): PlanarAudio =>
  take(1, (sec) => HUM(sec) * 10 ** ((-by * sec) / 0.95 / 20))

/** A second of a tone that is let out in its last instants. */
const letOutIn = (seconds: number) => (): PlanarAudio =>
  take(1, (sec) => HUM(sec) * Math.min(1, (1 - sec) / seconds))

/** A wave of a quarter of the rate whose samples all lie halfway between a rise and a peak, eased in and out. */
const betweenSamples = (peak: number) => (): PlanarAudio => {
  const wave = tone(12_000, peak)
  return take(1, (sec) => wave(sec + 1 / 96_000) * Math.min(1, sec * 10, (1 - sec) * 10))
}

/** The middle of each band of a balance, in Hz, or near it. */
const MIDDLES: Readonly<Record<Band, number>> = {
  ...{ sub: 35, bass: 120, 'low mids': 350, mids: 1000 },
  ...{ 'upper mids': 2800, highs: 6300, air: 13_000 },
}

/** A tone in every band, one of which loses 12 dB. */
const takenFrom = (band: Band): Moved => {
  const tones = (softer?: Band): PlanarAudio => {
    const waves = Object.entries(MIDDLES).map(([name, hz]) =>
      tone(hz, name === softer ? 0.0125 : 0.05),
    )
    return take(2, together(...waves))
  }
  return {
    ...sound(tones, () => tones(band)),
    when: `its ${band} are turned down 12 dB`,
    read: ({ whole }) => whole.balance[BALANCE_BANDS.findIndex(([name]) => name === band)],
    // It is told beside an even mix that is as loud as the whole. No tone is more than a quarter of
    // that to an ear, so without one of them the whole is 1.2 dB softer at most.
    moves: -10.7,
  }
}

// --- What is read of a report ----------------------------------------------------------

const sectionOf = ({ piece }: Report, name: string): SectionReport | undefined =>
  piece?.sections.find((section) => section.name === name)
const partOf = ({ piece }: Report, name = 'lead'): PartReport | undefined =>
  piece?.parts.find((part) => part.name === name)
/** The first note that is outside the chord and the key. */
const strangeIn = ({ piece }: Report): NoteReport | undefined => piece?.outside[0]
/** The lowest or the highest note of the lead, in half steps. */
const noteOf = (report: Report, end: 0 | 1): number | undefined =>
  readPitch(partOf(report)?.range?.[end] ?? '')

// --- The rows ------------------------------------------------------------------------

export const CLAIMS = {
  // What is said of tones beside each other.
  ...TONE_CLAIMS,

  // Problems, each said on one side of its limit and not on the other.
  silent: [
    {
      ...piece(tones({ lead: { sound: 'hush' } }), { parts: LEAD }),
      when: 'a piece whose one part makes no sound, and not with a sound that does',
      said: /^nothing is heard in it/,
    },
    {
      ...sound(
        () => take(1, () => 0),
        () => take(1, knock(0.5)),
      ),
      when: 'a file with nothing in it, and not one with a single knock',
      said: /^nothing is heard in it/,
    },
    {
      // A tone is brought to the loudness that was asked, unless there is too little of it to have one.
      ...piece(tones(LEAD, {}, { moves: { 'mix.level': -60 } }), moves('A', { 'mix.level': -40 })),
      when: 'a piece that is moved 60 dB down all through, and not one that is moved 40',
      said: /^nothing is heard in it/,
    },
    {
      // A full tone on one side is -3 LUFS, and these are 62.4 and 61.7 dB softer.
      ...sound(
        () => take(1, tone(1000, 0.00076)),
        () => take(1, tone(1000, 0.00082)),
      ),
      when: 'a file at -65.4 LUFS, and not one at -64.7',
      said: /^nothing is heard in it/,
    },
  ],
  silent_part: [
    {
      // The place of a pad is 7 dB under that of a lead, which is all there is beside it.
      ...piece(tones({ ...LEAD, pad: { sound: 'high', level: -30 } }), level('pad', -26)),
      when: 'a part that lies 37 dB under the whole, and not 33',
      said: /^"pad" is not heard: it lies 37 dB under the whole/,
      measured: [-37.2, -36.8],
    },
    {
      ...piece(tones({ ...LEAD, pad: { sound: 'hush' } }), { parts: { pad: { sound: 'high' } } }),
      when: 'a part that makes no sound, and not with a sound that does',
      said: /^"pad" plays and makes no sound that can be heard/,
    },
    {
      // Down to -59 dB it is only soft, and the mix brings it to its place. From there on it is nothing.
      ...piece(withSoft(-60), madeSoft(-59)),
      when: 'a part that is taken away before the mix, and not one that is made softly',
      said: /^"pad" plays and makes no sound that can be heard$/,
    },
    {
      // By itself it is made at -12.8 dB, and one step of a file of 16 bits lies at -90.3.
      ...piece(withSoft(-40, -38), madeSoft(-40, -37)),
      when: 'a part of which 90.8 dB under full scale is left before the mix, and not 89.8',
      said: /^"pad" plays and makes no sound that can be heard until the mix turns it up by 64 dB$/,
    },
  ],
  hidden_part: [
    {
      // A tone that has the part `m` of the power of another in its place keeps
      // (1 + m)^0.3 - 1 of its m^0.3. At 10.5 dB under it that is 5 in a hundred,
      // and at 7.5 it is 8. A little more of it lies beside the other, where nothing covers it.
      ...piece(COVERED, level('under', -3.5)),
      when: 'a tone 10 dB under one that lies in its place, and not 7',
      said: /^"under" is covered in A: \d(\.\d)?% of .* where 7% is the least, most of it lost to "lead" between 890 and 1\.1k Hz/,
      measured: [0.05, 0.065],
    },
  ],
  far_part: [
    {
      ...piece(
        tones({ ...LEAD, far: { sound: 'high' } }, {}, { moves: { 'far.level': -16 } }),
        moves('A', { 'far.level': -14 }),
      ),
      when: 'a part that is moved 16 dB down, and not 14',
      said: /^"far" is far away most of the time: its moves take 16 dB from it/,
      measured: [-16.1, -15.9],
    },
    {
      // It is as far down as it goes on each beat, and has come a quarter of the way back at the next.
      ...piece(
        clacks(-10, -20, { far: { sound: 'high', duck: { by: 'clacks', down: 30, back: 4 } } }),
        { parts: { far: { duck: { down: 6, back: 0.5 } } } },
      ),
      when: 'a part that steps back 30 dB on each beat for four beats, and not 6 for a half',
      said: /^"far" is far away most of the time: stepping back for "clacks" takes \d\d dB/,
      measured: [-30, -22.5],
    },
  ],
  crowded_low_end: [
    {
      // The place of a pad is 5 dB under that of a bass, so with 5 more it is as loud. An ear
      // takes 80 Hz for 1.2 dB louder than 60, and it has so much less power.
      ...piece(
        tones({ ...LEAD, bass: { sound: 'deep' }, pad: { sound: 'as deep', level: 5 } }),
        level('pad', 2),
      ),
      when: 'a part a decibel under the bass where that one lives, and not four',
      said: /^"pad" is as strong as "bass" under 112 Hz/,
      measured: [-1.3, -1],
    },
    {
      // To an ear a pad at -6 is 13 dB under this lead, and at -8 it is 15. It takes 80 Hz for
      // 2.5 dB softer than a tone of 1000, so in power these are 11 and 13.
      ...piece(
        tones({
          ...LEAD,
          bass: { sound: 'deep', level: -12 },
          pad: { sound: 'as deep', level: -6 },
        }),
        { parts: { bass: { level: -14 }, pad: { level: -8 } } },
      ),
      when: 'a part as strong as the bass where both are 11 dB under the whole, and not 13',
      said: /^"pad" is as strong as "bass" under 112 Hz/,
    },
    {
      // The place of a drone is a decibel under that of a pad.
      ...piece(
        tones({
          ...LEAD,
          drone: { sound: 'deep', role: 'drone' },
          pad: { sound: 'as deep', level: -1 },
        }),
        level('pad', -4),
      ),
      when: 'a part a decibel under a drone where that one lives, and not four',
      said: /^"pad" is as strong as "drone" under 112 Hz/,
      measured: [-1.3, -1],
    },
  ],
  empty_section: [
    {
      ...piece(pause(4, 6.4), plays('B', { lead: heldFor(9.6) })),
      when: 'a section that rests for six tenths of its 8 seconds, and not for four',
      said: /^section "B" is silent for 5 seconds/,
      measured: [4.6, 4.8],
    },
    {
      ...piece(pause(2, 1.4), plays('B', { lead: heldFor(2.6) })),
      when: 'a section that rests for 3.3 of its 4 seconds, and not for 2.7',
      said: /^section "B" is silent for 3 seconds/,
      measured: [3.1, 3.3],
    },
    {
      // What is as loud as a piece is that asks for nothing, -14 LUFS, is brought so far down.
      ...piece(pause(4, 16, { 'mix.level': -54 }), moves('B', { 'mix.level': -48 })),
      when: 'a section at -68 LUFS, and not at -62',
      said: /^section "B" is silent for 8 seconds/,
      measured: [7.8, 8],
    },
  ],
  loudness_missed: [
    {
      // With 12 dB taken off its clacks, which is the most there is, it comes to -19.5 however
      // loud it is asked.
      ...piece(clacks(0, -18.2), asked(-18.9)),
      when: 'a piece that comes to 1.3 LU under what was asked, and not to 0.6',
      said: /^it came to -19\.\d LUFS where -18\.2 was asked/,
      measured: [-20, -19],
    },
  ],
  clipped: [
    {
      ...sound(flat(3, 3, 1), flat(2, 3, 1)),
      when: 'a wave that is flat at full scale in three places, and not in two',
      said: /^the sound is cut off flat at full scale in 3 places/,
      measured: [3, 3],
    },
    {
      ...sound(flat(3, 3, 1), flat(3, 2, 1)),
      when: 'a wave that stands still for three samples, and not for two',
      said: /in 3 places/,
    },
    {
      ...sound(flat(3, 3, 1), flat(3, 3, 0.98)),
      when: 'a wave that is flat at full scale, and not a little under it',
      said: /in 3 places/,
    },
  ],
  cut_ending: [
    {
      ...sound(dying(27), dying(33)),
      when: 'a tone that stops 27 dB under its loudest, and not 33',
      said: /^it stops 27 dB under its loudest/,
      measured: [27, 27],
    },
    {
      // In its last thousandth it is a twelfth as strong as before, or a twenty-seventh.
      ...sound(letOutIn(0.002), letOutIn(0.003)),
      when: 'a tone that is let out in two thousandths of a second, and not in three',
      said: /^it stops 0(\.\d)? dB under its loudest/,
    },
    {
      ...sound(
        () => take(1, HUM),
        () => take(1, tone(1000, 0.0004)),
      ),
      when: 'a tone that stops while it is loud, and not one at -71 LUFS',
      said: /^it stops 0 dB under its loudest/,
    },
  ],
  one_sided: [
    {
      ...piece(leaning(-0.42), panned(-0.4)),
      when: 'a part that a pan of -0.42 puts 6.2 dB to the left, and not one at -0.4',
      said: /^its right side lies 6\.2 dB under its left: "lead" has a pan of -0\.42$/,
      measured: [6.1, 6.3],
    },
    {
      ...sound(
        () => onEachSide(HUM, tone(1000, 0.2 * 10 ** (-6.1 / 20))),
        () => onEachSide(HUM, tone(1000, 0.2 * 10 ** (-5.9 / 20))),
      ),
      when: 'a file whose right side lies 6.1 dB under its left, and not 5.9',
      said: /^its right side lies 6\.1 dB under its left$/,
      measured: [6.1, 6.1],
    },
  ],
  gone_in_mono: [
    ...TONE_CLAIMS.gone_in_mono,
    {
      // The tone on both sides stays, and the one that is upside down on one of them goes: 10 lg(1 + 0.2^2 / 0.112^2) is lost.
      ...sound(
        () => half(0.112),
        () => half(0.118),
      ),
      when: 'a file that is 6.2 dB softer where both sides are added up, and not one that is 5.9',
      said: /^it is 6 dB softer where left and right come out of one speaker$/,
      measured: [6.1, 6.3],
    },
  ],

  // Remarks, the same way.
  wrong_notes: [
    {
      ...piece(tune('A4:4 | A#4:4', { key: 'A minor' }), plays('A', { lead: 'A4:4 | G#4:4' })),
      when: 'a note that is in no scale of its key, and not the raised seventh of a minor one',
      said: /^one note is outside both the chord and the key: A#4 \("lead" in A, bar 2, beat 1\)/,
    },
  ],
  rubbing_notes: [
    {
      ...piece(
        tune('E4:2 F4:1 E4:5', { key: 'C major' }, { chords: 'C | C' }),
        plays('A', { lead: 'E4:2 F4:0.75 E4:5.25' }),
      ),
      when: 'a beat of a note a half step over one of the chord, and not three quarters of one',
      said: /^one note is a half step over a note of the chord, and long: F4 over C \("lead" in A, bar 1, beat 3\)/,
    },
  ],
  low_thirds: [
    {
      ...piece(tune('[A2 C#3]:8'), plays('A', { lead: '[Bb2 D3]:8' })),
      when: 'a third on A2, and not on B flat 2',
      said: /^"lead" plays thirds or less under B flat 2 in 1 bar/,
    },
    {
      ...piece(tune('[A2 C#3]:8'), plays('A', { lead: '[A2 D3]:8' })),
      when: 'a third on A2, and not a fourth',
      said: /^"lead" plays thirds or less/,
    },
  ],
  drum_off_key: [
    {
      ...piece(
        tones(
          { kit: { sound: 'club-kit' } },
          { key: 'C minor' },
          { play: { kit: { steps: { ride: 'x...' } } } },
        ),
        { key: 'C major' },
      ),
      when: 'a ride that rings at A7 and E8 in C minor, and not in C major',
      said: /^the ride of "kit" rings at .* and A7 and E8 lie outside C minor/,
    },
  ],
  muddy_pedal: [
    {
      ...piece(pianoOf('down'), pedal('chords')),
      when: 'a pedal that is held over a change of harmony, and not one that changes with it',
      said: /^"keys" keeps its pedal down while the harmony changes, .*\bF2 under G \(A, bar 3, beat 1\)/,
    },
    {
      ...piece(pianoOf('down'), pedal('off')),
      when: 'low notes under a pedal that is held, and not the same ones with no pedal',
      said: /^"keys" keeps its pedal down while the harmony changes/,
    },
    {
      ...piece(pianoOf('down'), plays('A', { keys: LOW.replace(/2/g, '3') })),
      when: 'low notes under a pedal that is held, and not the same ones from C3 up',
      said: /^"keys" keeps its pedal down while the harmony changes/,
    },
    {
      ...piece(
        pianoOf('down', { bars: 2, chords: 'Cmaj7 | D', play: { keys: 'B2:1 E4:3 | D3:1 A3:3' } }),
        plays('A', { keys: 'C3:1 E4:3 | D3:1 A3:3' }),
      ),
      when: 'a B2 that rings on under a D, and not a C3',
      said: /: B2 under D \(A, bar 2, beat 1\)\. /,
    },
    {
      ...piece(
        pianoOf([0, 5.2], { bars: 2, chords: 'C | G', play: { keys: 'C2:1 G3:3 | G2:1 D4:3' } }),
        pedal([0, 5]),
      ),
      when: 'a pedal that comes up 1.2 beats after the harmony has changed, and not one beat after',
      said: /: C2 under G \(A, bar 2, beat 1\)\. /,
    },
    {
      ...piece(
        pianoOf('chords', { bars: 2, chords: 'C | F', play: { keys: heldOver(1.1) } }),
        plays('A', { keys: heldOver(1) }),
      ),
      when: 'low keys that are still down as the pedal goes down again, and not once they are let go',
      said: /^"keys" still holds low notes as its pedal goes down again .*: G2 under F \(A, bar 2, beat 1\)\. /,
    },
  ],
  struck_at_once: [
    {
      ...piece(
        tune(EIGHT, {}, { bars: 4 }),
        plays('A', { lead: `${byTurns('[C4 E4]', 7, 60, 100)} C4:2` }),
      ),
      when: 'eight chords, and not seven and a note',
      said: /^the notes of each chord of "lead" \(8\) begin in one instant/,
    },
    {
      ...piece(tune(EIGHT, { feel: { ...STRICT, roll: 9 } }, { bars: 4 }), { feel: { roll: 11 } }),
      when: 'chords whose notes begin within 9 milliseconds, and not within 11',
      said: /^the notes of each chord of "lead" \(8\) begin in one instant/,
    },
    {
      ...piece(tune(EIGHT, {}, { bars: 4 }), { parts: { lead: { role: 'pad' } } }),
      when: 'the chords of a lead, and not of a pad',
      said: /^the notes of each chord of "lead" \(8\) begin in one instant/,
    },
  ],
  one_touch: [
    {
      ...piece(
        tune(byTurns('C4', 12, 80, 118), {}, { bars: 6 }),
        plays('A', { lead: byTurns('C4', 12, 80, 122) }),
      ),
      when: 'notes that are struck 80 and 118 hard by turns, and not 80 and 122',
      said: /^"lead" \(80 to 118 of 127\) strikes all of its notes about as hard/,
    },
    {
      ...piece(
        tune(byTurns('C4', 12, 80, 118), {}, { bars: 6 }),
        plays('A', { lead: `${byTurns('C4', 11, 80, 118)} r:2` }),
      ),
      when: 'twelve notes, and not eleven',
      said: /^"lead" \(80 to 118 of 127\) strikes all of its notes about as hard/,
    },
    {
      ...piece(
        overKick(['x..x..x.........']),
        plays('A', { lead: { follow: 'chords', rhythm: 'x..x..X.........' } }),
      ),
      when: 'a figure over a drum whose three strokes are alike, and not with an accent on one',
      said: /^"lead" strikes all 3 strokes of its figure about as hard/,
    },
    {
      ...piece(
        {
          ...{ tempo: 120, feel: STRICT, parts: { keys: 'felt-piano' } },
          sections: {
            A: {
              bars: 4,
              play: { keys: 'C4:1 E4 G4 C5 | A4:2 G4:1 E4 | F4:1 A4 C5 F5 | E5:2 D5:1 C5' },
            },
          },
        },
        { performing: true },
      ),
      when: 'a tune that is played as it is written, and not one that a hand performs',
      said: /about as hard: "performing": true has a hand play it, "@" behind a note, or X, x and o in a "rhythm", say how hard/,
    },
  ],
  no_figure: [
    {
      ...piece(overKick(FREE), plays('A', { lead: { rhythm: FREE.slice(0, 2).join(' ') } })),
      when: 'chords that are struck somewhere else in each of eight bars, and not ones that go round in two of them',
      said: /^over drums that go round, the chords of "lead" never settle on a figure, and each of their 8 bars has a rhythm of its own: /,
    },
    {
      ...piece(overKick(FREE), plays('A', { kick: { steps: [...FREE].reverse().join(' ') } })),
      when: 'chords over a kick that is the same in every bar, and not over one that never is',
      said: /^over drums that go round, the chords of "lead" never settle on a figure/,
    },
    {
      ...piece(overKick(often(3)), plays('A', { lead: { rhythm: often(4).join(' ') } })),
      when: 'a rhythm that is in three of eight bars, and not one that is in four of them',
      said: /^over drums that go round, .*, "x\.{5}x\.{3}x\.{5}", is in 3 of 8 bars: /,
    },
  ],
  bare: [
    {
      ...piece(overKick(FREE, 16), JOINED),
      when: 'chords and a beat that nobody joins, and not where one holds and another one moves',
      said: /^over drums that go round, no more than two others join the chords of "lead" and the beat in 16 of 16 bars, /,
    },
    {
      ...piece(overKick(FREE, 16), { sections: { A: { bars: 15 } } }),
      when: 'sixteen bars of them, and not fifteen',
      said: /^over drums that go round, no more than two others join the chords of "lead"/,
    },
  ],
  hollow: [
    {
      ...piece(changePiece(HOLLOW, { parts: { pad: { sound: 'mid' } } }).document, level('pad', 4)),
      when: 'a groove with a tone at 1000 Hz held as loud as a pad is, and not 4 dB louder',
      said: /^between the strokes of "lead" what lies from 250 to 2500 Hz falls by 1\d dB for two sixteenths or longer, .*, turn up "pad", which holds there and is too soft, to a "level" of 4$/,
    },
    {
      ...piece(HOLLOW, { form: 'A' }),
      when: 'twice eight bars of it, and not eight',
      said: /^between the strokes of "lead" .*, and so in 16 bars: /,
    },
  ],
  bare_tone: [
    {
      ...piece(
        tones({ lead: 'at its pitch' }, {}, { play: { lead: 'C5:1 D5 E5 F5 | G5 A5 G5 E5' } }),
        plays('A', { lead: 'C5:1 D5 E5 F5 | G5 A5 G5 r' }),
      ),
      when: 'eight notes that have nothing over their first partial, and not seven',
      said: /^"lead" plays 8 notes from C5 up that are nearly plain sines, with all their overtones together \d\d dB under/,
    },
    {
      ...piece(
        tones({ lead: 'at its pitch' }, {}, { play: { lead: 'C5:1 D5 E5 C5 | C5 D5 E5 C5' } }),
        plays('A', { lead: 'B4:1 C#5 D#5 B4 | B4 C#5 D#5 B4' }),
      ),
      when: 'a tune from C5 up, and not from B4',
      said: /^"lead" plays 8 notes from C5 up that are nearly plain sines, /,
    },
  ],
  limited: [
    {
      ...piece(clacks(-10, -15), asked(-16)),
      when: 'peaks that are held down by more than 6 dB, and not by less',
      said: /^its peaks are held down by 6(\.\d)? dB to make it this loud/,
    },
  ],
  too_peaky: [
    {
      ...besideDense(15, piece(clacks(-9, -16), { parts: { clacks: clackAt(-11) } })),
      when: 'peaks that are held down by 6.7 dB to be as dense as a recording, and not by 4.7',
      said: /^at -16 LUFS its last limiter holds 6\.\d dB and makes it 5\.\d dB denser, nearly as dense as that of "some": leave [45](\.\d)? dB of that to the limiter, and 0\.\d dB to drive /,
    },
  ],
  lopsided: [
    {
      ...piece(tones({ ...LEAD, chords: { sound: 'low', level: -1 } }), level('chords', 2.2)),
      when: 'a band half a decibel over 6 dB, and not half a decibel under it',
      said: /^it has far more mids \(6\.\d dB\) than an even mix/,
    },
  ],
  dark: [
    {
      ...piece(tones({ ...LEAD, pad: { sound: 'high', level: -15.7 } }), level('pad', -14.5)),
      when: 'highs half a decibel further down than 12 dB, and not half a decibel less far',
      said: /^there is little over 4 kHz, 12\.\d dB less than in an even mix/,
    },
  ],
  dry: [
    {
      ...piece(tones(LEAD), {
        spaces: { hall: 'hall-reverb' },
        parts: { lead: { send: { hall: -12 } } },
      }),
      when: 'a piece with no room, and not one that is sent to one',
      said: /^nothing in it stands in a room/,
    },
    {
      ...piece(tones(LEAD, { spaces: { hall: 'hall-reverb' } }), {
        parts: { lead: { send: { hall: -12 } } },
      }),
      when: 'a piece with a room that no part is sent to, and not once one is',
      said: /^nothing in it stands in a room/,
    },
  ],
  wet: [
    {
      ...piece(inHall(-14), { spaces: { hall: { level: -16 } } }),
      when: 'a room that is 26.5 dB down half a second later, and not once it is 28.5 dB down',
      said: /^its rooms ring on into the next note: .* still 26\.\d dB under what is played/,
    },
    {
      ...piece(inHall(-14), { spaces: { hall: { device: 'tape-echo' } } }),
      when: 'a room, and not an echo in its place',
      said: /^its rooms ring on .* Most of it is "lead" in "hall": /,
    },
  ],
  clean: [
    {
      ...piece(tones(LEAD), { mix: { effects: ['tape'] } }),
      when: 'a piece that goes through nothing, and not one that goes through tape',
      said: /^it is as clean as it was made/,
    },
    {
      ...piece(
        tones(
          { ...LEAD, driven: { sound: 'low', effects: ['tape'] } },
          {},
          { play: { lead: 'C4:8' } },
        ),
        plays('A', { driven: 'C4:8' }),
      ),
      when: 'a piece whose one driven part plays nothing, and not once it does',
      said: /^it is as clean as it was made/,
    },
  ],
  narrow: [
    {
      // With 15 in a hundred of its sides left they lie 16.5 dB under the middle, and with 17 15.4.
      ...piece(apart(0.15), sides(0.17)),
      when: 'sides that lie 16.5 dB under the middle, and not 15.4',
      said: /^the sides lie 16\.5 dB under the middle/,
    },
  ],
  one_loudness: [
    {
      ...piece(inOrder('A B A', -2.1), moves('B', { 'mix.level': -2.9 })),
      when: 'sections that differ by 2.1 LU, and not by 2.9',
      said: /^every section is as loud as the others, within 2\.1 LU/,
    },
    {
      ...piece(inOrder('A B A'), { form: 'A B' }),
      when: 'three sections of one loudness, and not two',
      said: /^every section is as loud as the others, within 0(\.\d)? LU/,
    },
    {
      ...piece(inOrder('A B A'), { form: 'A A A' }),
      when: 'sections of two names, and not one that comes three times',
      said: /^every section is as loud as the others/,
    },
  ],
  all_play: [
    {
      ...piece(FOUR_EVERYWHERE, without('bass')),
      when: 'four parts that play all through, and not three',
      said: /^every part plays in every section/,
    },
    {
      ...piece(FOUR_EVERYWHERE, { form: 'A B' }),
      when: 'parts that play in three sections, and not in two',
      said: /^every part plays in every section/,
    },
    {
      ...piece(FOUR_EVERYWHERE, plays('B', { bass: 'off' })),
      when: 'parts that all play in both, and not one that rests in one of them',
      said: /^every part plays in every section/,
    },
  ],
  same_again: [
    {
      ...piece(inOrder('A B A B A'), { form: 'A B A B' }),
      when: 'a section that comes three times, and not two that come twice',
      said: /^"A" is played 3 times and is written once/,
    },
  ],
  one_bar: [
    {
      ...piece(tune('C4:4', {}, { bars: 12 }), { sections: { A: { bars: 11 } } }),
      when: 'one bar twelve times over, and not eleven',
      said: /^"lead" plays the same bar over and over/,
    },
    {
      ...piece(
        tones(
          {
            ...LEAD,
            kick: { sound: 'clack', role: 'kick' },
            snare: { sound: 'clack', role: 'snare' },
          },
          {
            sections: {
              A: { bars: 12, play: { lead: 'C4:48', kick: ON_EACH_BEAT, snare: ON_EACH_BEAT } },
              B: { like: 'A' },
            },
            form: 'A B',
          },
        ),
        plays('B', { snare: { steps: 'x...x...x...x.x.' } }),
      ),
      when: 'drums in which nothing changes at all, and not once one of them does',
      said: /^"kick" and "snare" play the same bar each over and over/,
    },
  ],
  silence_before: [
    {
      ...sound(
        () => take(3, between(1.1, 3)),
        () => take(3, between(0.9, 3)),
      ),
      when: 'a sound that begins after 1.1 seconds, and not after 0.9',
      said: /^it begins with 1\.1 seconds of silence/,
    },
    {
      ...piece(tune('r:2.4 C4:5.6'), plays('A', { lead: 'r:1.6 C4:6.4' })),
      when: 'a piece that begins after 1.2 seconds, and not after 0.8',
      said: /^it begins with 1\.2 seconds of silence/,
    },
  ],
  silence_inside: [
    {
      ...sound(
        () => take(6, together(between(0, 1), between(4.2, 6))),
        () => take(6, together(between(0, 1), between(3.8, 6))),
      ),
      when: 'silence of 3.2 seconds between two tones, and not of 2.8',
      said: /^it is silent for 3\.[12] seconds from 0:01/,
    },
    {
      // A full tone on one side is -3 LUFS, and these are 67 and 57 dB softer.
      ...sound(
        () => take(6, together(between(0, 1), between(1, 5, tone(1000, 0.00045)), between(5, 6))),
        () => take(6, together(between(0, 1), between(1, 5, tone(1000, 0.0014)), between(5, 6))),
      ),
      when: 'four seconds at -70 LUFS between two tones, and not at -60',
      said: /^it is silent for (3\.9|4) seconds from 0:01/,
    },
  ],
  sudden_end: [
    {
      // Half a wave from all of it to nothing passes 20 dB a fifth of its time before its end, and 40 a fifteenth.
      ...piece(tones(LEAD, { mix: { fadeOut: 4 } }, { bars: 8, play: { lead: 'C4:32' } }), {
        mix: { fadeOut: 8 },
      }),
      when: 'a tone that is faded out in two seconds, and not in four',
      said: /^it is gone 0\.[23] seconds after it was last within 20 dB of the whole/,
    },
    {
      ...sound(ringing(12, 0.4, 30), ringing(12, 0.5, 30)),
      when: 'a sound that rings on for 0.4 seconds, and not for 0.5',
      said: /^it is gone 0\.4 seconds after it was last within 20 dB of the whole/,
    },
    {
      ...sound(ringing(12, 2, 19), ringing(12, 2, 21.5)),
      when: 'one that ends 19 dB under the whole, and not one that is 21.5 dB under it for two seconds',
      said: /^it is gone 0\.1 seconds after it was last within 20 dB of the whole/,
    },
    {
      ...sound(ringing(12, 2, 41.5), ringing(12, 2, 38.5)),
      when: 'one that goes on for two seconds 41.5 dB under the whole, and not 38.5 dB under it',
      said: /^it is gone 0\.1 seconds after it was last within 20 dB of the whole/,
    },
    {
      ...sound(ringing(10.3, 0, 0), ringing(9.7, 0, 0)),
      when: 'a sound of 10.3 seconds, and not of 9.7',
      said: /^it is gone 0\.1 seconds after it was last within 20 dB of the whole/,
    },
  ],
  over_full_scale: [
    {
      ...sound(betweenSamples(1.05), betweenSamples(0.95)),
      when: 'a wave that comes to 1.05 of full scale between its samples, and not to 0.95',
      said: /^between its samples it goes 0\.[45] dB over full scale/,
    },
  ],
  ringing_stroke: [
    {
      ...piece(ticks(-14), plays('A', { ticks: FIVE_TICKS })),
      when: 'a tick that comes six times, and not five',
      said: /^"ticks" strikes one short tone of 8000 Hz 6 times, up to 1\.\d dB over the whole mix/,
    },
    {
      ...piece(ticks(-17), level('ticks', -19)),
      when: 'ticks 1.6 dB under what is around them, and not 3.6',
      said: /^"ticks" strikes one short tone of 8000 Hz 6 times, up to 1\.\d dB under the whole mix/,
    },
  ],

  held_noise: [
    {
      ...piece(rain('A A'), level('rain', RAINS - 1)),
      when: 'rain 17.1 dB under a tone, and not 18.1',
      said: /^"rain" holds a noise that stands still under 100% of the piece, 17\.1 dB under the whole mix where it is plainest: /,
    },
    {
      ...piece(rain('A B B B B'), { form: 'A B B B B B' }),
      when: 'rain that is noticed in a sixth of a piece, and not in an eighth',
      said: /^"rain" holds a noise that stands still under 100% of the piece, 17\.\d dB under the whole mix/,
    },
    {
      ...piece(rain('A A C C'), { form: 'A A C C C' }),
      when: 'rain that is there in 47 % of a piece, and not in 37 %',
      said: /^"rain" holds a noise that stands still under 47% of the piece, 17\.\d dB under the whole mix/,
    },
  ],

  off_the_beat: [
    {
      ...piece(strays(41), { parts: { take: { sound: 'strayed 39' } } }),
      when: 'a take whose strokes lie 41 ms apart, and not 39',
      said: /^"take" strays from the beat that "kick" keeps, with 41 ms between its early strokes/,
    },
    {
      ...piece(strays(41), plays('A', { take: { cut: '0s-2.6s' } })),
      when: 'a take of twelve strokes, and not of eleven',
      said: /^"take" strays from the beat that "kick" keeps, .* and 12 of 12 more than 20 ms off: /,
    },
    {
      ...piece(strays(41), plays('A', { kick: 'x...x...x...x... | x...x...x.......' })),
      when: 'a take beside eight strokes of a drum, and not beside seven',
      said: /^"take" strays from the beat that "kick" keeps, /,
    },
  ],
  low_note_stops: [
    {
      ...piece(LAST, plays('A', { bass: 'C2:16' })),
      when: 'a last chord whose low note is let go halfway, and not with the rest of it',
      said: /^"bass" lets go of C2 under the last chord, .*, and what lies from 30 to 120 Hz falls by \d\d dB more than that rest: /,
    },
    {
      ...piece(LAST, plays('A', { lead: '[C4 E4 G4]:10 r:6' })),
      when: 'where the rest of it rings on for four seconds, and not for one',
      said: /^"bass" lets go of C2 under the last chord, the rest of which rings on for 4\.\d s, /,
    },
  ],

  // What is told of the whole.
  'whole.seconds': [
    {
      ...sound(
        () => take(2, HUM),
        () => take(1, HUM),
      ),
      when: 'its second second is cut off',
      read: ({ whole }) => whole.seconds,
      moves: -1,
    },
  ],
  'whole.sampleRate': [
    {
      ...sound(
        () => take(1, HUM),
        () => ({
          sampleRate: 44_100,
          channels: [Float32Array.from({ length: 44_100 }, (_, i) => HUM(i / 44_100))],
        }),
      ),
      when: 'it has 44,100 samples in a second and not 48,000',
      read: ({ whole }) => whole.sampleRate,
      moves: -3900,
    },
  ],
  'whole.channels': [
    {
      ...sound(
        () => onEachSide(HUM, HUM),
        () => take(2, HUM),
      ),
      when: 'one of its two sides is left out',
      read: ({ whole }) => whole.channels,
      moves: -1,
    },
  ],
  'whole.loudness': [
    {
      ...sound(
        () => take(4, HUM),
        () => take(4, together(between(0, 2), between(2, 4, HALF_AS_HIGH))),
      ),
      when: 'its second half is half as high',
      read: ({ whole }) => whole.loudness,
      // A quarter of the power is left of one half, so five eighths of all of it: 2.04 dB less.
      moves: -1.9,
    },
    {
      ...piece(tones(LEAD), asked(-20)),
      when: 'the piece is asked at -20 LUFS and not at -14',
      read: ({ whole }) => whole.loudness,
      moves: -5.9,
    },
  ],
  'whole.loudest': [
    {
      ...sound(
        () => take(2, together(HALF_AS_HIGH, between(1, 1.1, HALF_AS_HIGH), knock(0.5, 0.25))),
        () => take(2, together(HALF_AS_HIGH, knock(0.5, 0.25))),
      ),
      when: 'a tenth of a second loses half its height',
      read: ({ whole }) => whole.loudest,
      // Half of its height is 6 dB. A knock that is higher than either keeps the peak where it is,
      // and adds less than an eighth to the power of the moment it is in: half a decibel.
      moves: -5.5,
    },
  ],
  'whole.momentary': [
    {
      ...sound(
        () => take(3, together(HALF_AS_HIGH, between(1, 1.5, HALF_AS_HIGH), knock(0.5, 0.25))),
        () => take(3, together(HALF_AS_HIGH, knock(0.5, 0.25))),
      ),
      when: 'half a second loses half its height',
      read: ({ whole }) => whole.momentary,
      // Half of its height is 6 dB. The knock is over in some milliseconds, which is next to nothing beside 400.
      moves: -5.8,
    },
  ],
  'whole.peak': [
    {
      ...sound(
        () => take(2, together(knock(1), tone(100, 0.2))),
        () => take(2, tone(100, 0.2)),
      ),
      when: 'a knock four times as high as the rest is left out',
      read: ({ whole }) => whole.peak,
      // Four times as high is 12.04 dB.
      moves: -11.9,
    },
  ],
  'whole.range': [
    {
      ...sound(
        () => take(16, together(between(0, 8), between(8, 16, tone(1000, 0.05)))),
        () => take(16, HUM),
      ),
      when: 'its second half is no more 12 dB softer than its first',
      read: ({ whole }) => whole.range,
      moves: -11.9,
    },
  ],
  'whole.width': [
    {
      ...sound(
        () => onEachSide(HUM, tone(1300, 0.2)),
        () => onEachSide(together(HUM, tone(1300, 0.1)), together(HALF_AS_HIGH, tone(1300, 0.2))),
      ),
      when: 'each side has half of the other in it',
      read: ({ whole }) => whole.width,
      // Two unlike sides are as strong apart as together. A half of each on the other makes one and
      // a half of what they share and a half of what they do not: a third, or 9.54 dB less.
      moves: -9.4,
    },
  ],
  'whole.lean': [
    {
      ...sound(
        () => onEachSide(HUM, HALF_AS_HIGH),
        () => onEachSide(HALF_AS_HIGH, HUM),
      ),
      when: 'its sides are changed for each other, one of them half as high',
      read: ({ whole }) => whole.lean,
      // Half as high is 6.02 dB down.
      moves: 11.9,
    },
  ],
  'whole.balance.sub': [takenFrom('sub')],
  'whole.balance.bass': [takenFrom('bass')],
  'whole.balance.low mids': [takenFrom('low mids')],
  'whole.balance.mids': [takenFrom('mids')],
  'whole.balance.upper mids': [takenFrom('upper mids')],
  'whole.balance.highs': [takenFrom('highs')],
  'whole.balance.air': [takenFrom('air')],
  'whole.silence.before': [
    {
      ...sound(
        () => take(3, between(1, 3)),
        () => take(3, between(0, 3)),
      ),
      when: 'its first second is no more silent',
      read: ({ whole }) => whole.silence[0],
      moves: -1,
    },
  ],
  'whole.silence.after': [
    {
      ...sound(
        () => take(3, between(0, 2)),
        () => take(3, between(0, 3)),
      ),
      when: 'its last second is no more silent',
      read: ({ whole }) => whole.silence[1],
      moves: -1,
    },
  ],
  'stretches.loudness': [
    {
      ...sound(
        () => take(3, HUM),
        () => take(3, together(between(0, 2), between(2, 3, HALF_AS_HIGH))),
      ),
      when: 'its last second is half as high',
      read: ({ stretches }) => stretches?.at(-1)?.loudness,
      moves: -5.9,
    },
  ],

  // What is told beside what was measured.
  'report.credits': [
    {
      ...piece(tones({ ...LEAD, pad: { sound: 'credited' } }), without('pad')),
      when: 'the one recording whose maker asks to be named is left out',
      read: ({ credits = [] }) => credits.length,
      moves: -1,
    },
  ],

  // What is told of a problem. Between what each of them has to lie is in its row above.
  'problem.measured': [
    {
      ...piece(tones({ ...LEAD, pad: { sound: 'high', level: -30 } }), level('pad', -34)),
      when: 'a part that is not heard is turned down 4 dB more',
      read: ({ problems }) => problems[0].measured,
      moves: -3.9,
    },
  ],
  'problem.bySection': [
    {
      ...piece(
        tones(
          { ...LEAD, pad: { sound: 'high', level: -30 } },
          {
            sections: { A: { bars: 2, play: allPlay(TWO, 'C4:8') }, B: { like: 'A' } },
            form: 'A B',
          },
        ),
        moves('B', { 'pad.level': -4 }),
      ),
      when: 'a part that is heard in none of two sections is turned down 4 dB more in one of them',
      read: ({ problems }) =>
        problems[0].bySection?.find(({ section }) => section === 'B')?.measured,
      moves: -3.9,
    },
  ],

  // What is told of a piece.
  'piece.limited': [
    {
      ...piece(clacks(-10, -14), asked(-18)),
      when: 'the piece is asked 4 LU softer',
      read: ({ piece }) => piece?.limited,
      // Every decibel it is turned up less is one less that lies over where its peaks may be.
      moves: -3.9,
    },
  ],
  'piece.liftLost': [
    {
      ...piece(arrival(-14), asked(-34)),
      when: 'the piece is asked so softly that no peak of it has to be held',
      read: ({ piece }) => piece?.liftLost,
      // To hold a clack 12 dB down the tone under it goes down by half and more for a twentieth of a
      // second. With one in each half second a tenth of the time has a quarter of its power at most.
      moves: -0.3,
    },
  ],
  'piece.overLoudness': [
    {
      ...piece(clacks(0, -24), without('clacks')),
      when: 'its clacks are left out',
      read: ({ piece }) => piece?.overLoudness,
      // A clack on every beat is there for a thousandth of the time. To be as loud as the tone it
      // has to have a thousand times its power, which is 30 dB, and a few less for how much
      // clearer an ear takes it. A tone by itself peaks at its loudness.
      moves: -20,
    },
  ],
  'piece.kickOver': [
    {
      ...piece(
        tones(
          { kick: { sound: 'deep', role: 'kick' }, bass: 'as deep' },
          {},
          { bars: 3, play: { kick: ON_EACH_BEAT, bass: 'C4:12' } },
        ),
        level('kick', 6),
      ),
      when: 'its kick is turned up 6 dB',
      read: ({ piece }) => piece?.kickOver,
      moves: 5.9,
    },
  ],
  'piece.rooms': [
    {
      ...piece(inHall(-14), { spaces: { hall: { level: -18 } } }),
      when: 'its room is turned down 4 dB',
      read: ({ piece }) => piece?.rooms?.late,
      moves: -3.9,
    },
  ],
  'piece.outside': [
    {
      ...piece(tune('C4:4 | F#4:4', { key: 'C major' }), plays('A', { lead: 'C4:4 | F4:4' })),
      when: 'the one note that is outside its key is put into it',
      read: ({ piece }) => piece?.outside.length,
      moves: -1,
    },
  ],
  'piece.rubbing': [
    {
      ...piece(tune('C4:4 | F4:4', { key: 'C major' }, { chords: 'C | C' }), {
        sections: { A: { chords: 'C | F' } },
      }),
      when: 'the chord under a note that rubs is one it belongs to',
      read: ({ piece }) => piece?.rubbing.length,
      moves: -1,
    },
  ],

  // What is told of a note that lies outside the chord and the key, or rubs against the chord.
  'note.bar': [
    {
      ...piece(tune('C4:4 | F#4:4', IN_C), plays('A', { lead: 'F#4:4 | C4:4' })),
      when: 'it is played in the bar before',
      read: (report) => strangeIn(report)?.bar,
      moves: -1,
    },
  ],
  'note.beat': [
    {
      ...piece(tune('C4:1.25 F#4:6.75', IN_C), plays('A', { lead: 'C4:1 F#4:7' })),
      when: 'it comes a quarter of a beat earlier',
      read: (report) => strangeIn(report)?.beat,
      moves: -0.25,
    },
  ],
  'note.note': [
    {
      ...piece(tune('F#4:8', IN_C), plays('A', { lead: 'C#4:8' })),
      when: 'it is laid five half steps lower',
      read: (report) => readPitch(strangeIn(report)?.note ?? ''),
      moves: -5,
    },
  ],
  'note.over': [
    {
      ...piece(tune('F#4:8', IN_C, { chords: 'C | C' }), {
        sections: { A: { chords: 'F | F' } },
      }),
      when: 'the chord under it stands five half steps higher',
      read: (report) => readPitch(`${strangeIn(report)?.over ?? ''}4`),
      moves: 5,
    },
  ],
  'note.times': [
    {
      ...piece(tune('F#4:8', { ...IN_C, form: 'A A A' }), { form: 'A' }),
      when: 'its section is played once and not three times',
      read: (report) => strangeIn(report)?.times,
      moves: -2,
    },
  ],

  // What is told of each section.
  'section.notesPerBar': [
    {
      ...piece(tune('C4:4 | D4:2 E4:2'), plays('A', { lead: 'C4:4 | D4:4' })),
      when: 'one note of its two bars is left out',
      read: (report) => sectionOf(report, 'A')?.notesPerBar,
      moves: -0.5,
    },
  ],
  'section.parts': [
    {
      ...piece(FOUR_EVERYWHERE, plays('B', { bass: 'off' })),
      when: 'one of its parts rests',
      read: (report) => sectionOf(report, 'B')?.parts.length,
      moves: -1,
    },
  ],
  'section.rooms': [
    {
      ...piece(inHall(-14), moves('B', { 'hall.level': -6 })),
      when: 'the room is turned down 6 dB in it',
      read: (report) => sectionOf(report, 'B')?.rooms?.late,
      moves: -5.9,
    },
  ],
  'section.loudness': [
    {
      ...piece(inOrder('A B'), moves('B', { 'mix.level': -6 })),
      when: 'it is turned down 6 dB',
      read: (report) => sectionOf(report, 'B')?.loudness,
      // The piece is brought back to its loudness, so it comes up again by the 2.04 dB that a half
      // at a quarter of its power takes from the whole.
      moves: -3.8,
    },
  ],
  'section.hole': [
    {
      ...piece(changePiece(HOLLOW, { form: 'A' }).document, {
        parts: { pad: { sound: 'mid' } },
      }),
      when: 'whoever holds there does so at 1000 Hz, and not at 6300',
      read: (report) => sectionOf(report, 'A')?.hole?.deep,
      // With nobody there it is as good as silent, and a pad in its place lies 7 dB under a lead.
      moves: -20,
    },
  ],
  'section.small': [
    {
      ...piece(
        tones(TWO, {
          parts: { lead: { sound: 'mid' }, bass: { sound: 'deep' } },
          sections: {
            A: { bars: 1, play: { bass: 'C4:4' } },
            B: { bars: 1, play: { lead: 'C4:4', bass: 'C4:4' } },
          },
          form: 'A B',
        }),
        plays('A', { lead: 'C4:4' }),
      ),
      when: 'a tone at 1000 Hz joins the one at 60 that it has',
      read: (report) => sectionOf(report, 'A')?.small,
      moves: 20,
    },
  ],
  'section.levels': [
    {
      ...piece(
        tones(TWO, {
          sections: { A: { bars: 2, play: allPlay(TWO, 'C4:8') }, B: { like: 'A' } },
          form: 'A B',
        }),
        moves('B', { 'pad.level': -6 }),
      ),
      when: 'a part is turned down 6 dB in it',
      read: (report) => sectionOf(report, 'B')?.levels.pad,
      // The pad is a sixth of what an ear hears of the two. With a quarter of that left the whole
      // is 0.6 dB softer, and it is beside the whole that it is told.
      moves: -5.3,
    },
  ],

  // What is told of each part.
  'part.range.lowest': [
    {
      ...piece(tune('C3:4 | C4:4'), plays('A', { lead: 'C4:4 | C4:4' })),
      when: 'its lowest note is laid an octave higher',
      read: (report) => noteOf(report, 0),
      moves: 12,
    },
  ],
  'part.range.highest': [
    {
      ...piece(tune('C4:4 | C5:4'), plays('A', { lead: 'C4:4 | C4:4' })),
      when: 'its highest note is laid an octave lower',
      read: (report) => noteOf(report, 1),
      moves: -12,
    },
  ],
  'part.drums': [
    {
      ...piece(
        tones(
          { kit: { sound: 'drum-kit' } },
          {},
          {
            play: { kit: { steps: { kick: 'x...', snare: '..x.' } } },
          },
        ),
        plays('A', { kit: { steps: { snare: null } } }),
      ),
      when: 'its snare is left out',
      read: (report) => partOf(report, 'kit')?.drums?.length,
      moves: -1,
    },
  ],
  'part.pieces': [
    {
      ...piece(tune({ cut: '0s-1s', at: [0, 4] }), plays('A', { lead: { cut: '0s-1s', at: [0] } })),
      when: 'one of two pieces of its recording is left out',
      read: (report) => partOf(report)?.pieces,
      moves: -1,
    },
  ],
  'part.inside': [
    {
      ...piece(
        tones({ lead: 'sung' }, {}, { play: { lead: { cut: '1-3 r:2 5-7 r:2' } } }),
        plays('A', { lead: { cut: '0-2 r:2 5-7 r:2' } }),
      ),
      when: 'one of two pieces is cut from where its phrase begins',
      read: (report) => partOf(report)?.inside,
      moves: -1,
    },
  ],
  'part.low': [
    {
      ...piece(LAST, { parts: { bass: { sound: 'mid' } } }),
      // Two octaves under its pitch that one is at 250 Hz, where half of a tone is told to lie under it.
      when: 'its bass is a tone at 250 Hz, and not at 65',
      read: (report) => partOf(report, 'bass')?.low,
      moves: -40,
    },
  ],
  'part.higher': [
    {
      ...piece(
        tones({ ...LEAD, bass: 'ground' }, {}, { play: { lead: 'C3:4 D4:4', bass: 'C2:4 D2:4' } }),
        plays('A', { lead: 'E3:4 F4:4' }),
      ),
      when: 'the part that strikes its notes an octave and two higher strikes others',
      read: (report) => partOf(report, 'bass')?.higher?.length ?? 0,
      moves: -1,
    },
  ],
  'part.notes': [
    {
      ...piece(tune('C4:4 | D4:2 E4:2'), plays('A', { lead: 'C4:4 | D4:4' })),
      when: 'one of its notes is left out',
      read: (report) => partOf(report)?.notes,
      moves: -1,
    },
  ],
  'part.bars': [
    {
      ...piece(tune('C4:4 | D4:4'), plays('A', { lead: 'C4:4 | r:4' })),
      when: 'it rests in one of its bars',
      read: (report) => partOf(report)?.bars,
      moves: -1,
    },
  ],
  'part.different': [
    {
      ...piece(tune('C4:4 | D4:4'), plays('A', { lead: 'C4:4 | C4:4' })),
      when: 'one of two unlike bars is made like the other',
      read: (report) => partOf(report)?.different,
      moves: -1,
    },
  ],
  'part.figure': [
    {
      ...piece(
        tune({ follow: 'chords', rhythm: FREE[0] }, {}, { bars: 4, chords: 'Am | F | C | G' }),
        plays('A', { lead: { rhythm: `${`${FREE[0]} `.repeat(3)}${FREE[1]}` } }),
      ),
      when: 'one of its four bars is given another rhythm',
      read: (report) => partOf(report)?.figure?.near,
      moves: -1,
    },
  ],
  'part.pedal': [
    {
      ...piece(pianoOf([0, 4, 8, 12]), pedal([0, 4, 12])),
      when: 'one of the four changes of its pedal is left out',
      read: (report) => partOf(report, 'keys')?.pedal?.[0]?.changes.length,
      moves: -1,
    },
  ],
  'part.loudness': [
    {
      // As in a section: 6 dB less, and 0.6 that come back to it with all the rest.
      ...piece(tones(TWO), level('pad', -6)),
      when: 'it is turned down 6 dB',
      read: (report) => partOf(report, 'pad')?.loudness,
      moves: -5.3,
    },
  ],
  'part.withSpaces': [
    {
      // By itself it lies 47 dB under the whole, which is next to nothing beside what comes back of it.
      ...piece(
        tones(
          { ...LEAD, pad: { sound: 'high', level: -40, send: { hall: 12 } } },
          { spaces: { hall: { device: 'hall-reverb', level: 12 } } },
        ),
        { spaces: { hall: { level: 6 } } },
      ),
      when: 'its hall is turned down 6 dB',
      read: (report) => partOf(report, 'pad')?.withSpaces,
      moves: -5.8,
    },
  ],
  'part.heard': [
    {
      ...piece(COVERED, without('lead')),
      when: 'what covers it is left out',
      read: (report) => partOf(report, 'under')?.heard,
      // It is under 1 for what is hidden. By itself all of its loudness is left, which is 14 times
      // the seven in a hundred that it has to have.
      moves: 13,
    },
  ],
  'part.peaks': [
    {
      // Far under where anything holds a peak down.
      ...piece(clacks(4, -30), { parts: { clacks: clackAt(1) } }),
      when: 'its strokes are turned down 3 dB',
      read: (report) => partOf(report, 'clacks')?.peaks?.over,
      moves: -2.9,
    },
  ],
  'part.kick': [
    {
      ...piece(kitMoved(3), moves('B', { 'kit.tune': 1 })),
      when: 'the move that tunes its kick up goes two half steps less far',
      read: (report) => readPitch(partOf(report, 'kit')?.kick?.at(-1)?.on.at(-1) ?? ''),
      moves: -2,
    },
  ],
} satisfies Claims

/** A piece with six things wrong in it, the worst first, and for each what takes away its cause and no other. */
export const SIX_AT_ONCE: {
  readonly of: JsonObject
  readonly causes: readonly { readonly found: string; readonly change: JsonObject }[]
} = {
  of: tones(
    {
      ...{ ...LEAD, clacks: clackAt(3) },
      ...{
        faint: { sound: 'high', role: 'bell', level: -40 },
        far: { sound: 'higher', role: 'pluck' },
      },
      ...{ under: { sound: 'mid', role: 'chords', level: -9 } },
      ...{ bass: { sound: 'deep' }, 'too low': { sound: 'as deep', level: 6 } },
    },
    {
      sections: {
        A: {
          bars: 2,
          play: {
            ...{ lead: 'C4:8', clacks: ON_EACH_BEAT, faint: 'C4:8', far: 'C4:8', under: 'C#4:8' },
            ...{ bass: 'C4:8', 'too low': 'C4:8' },
          },
          moves: { 'far.level': -20 },
        },
        B: { bars: 2, play: { lead: 'r:8' } },
      },
      form: 'A B A',
    },
  ),
  causes: [
    { found: 'silent_part faint', change: level('faint', 0) },
    { found: 'hidden_part under', change: level('under', 0) },
    { found: 'far_part far', change: moves('A', { 'far.level': null }) },
    { found: 'crowded_low_end too low', change: level('too low', 0) },
    { found: 'empty_section B', change: { form: 'A A' } },
    { found: 'loudness_missed', change: { parts: { clacks: clackAt(-14) } } },
  ],
}

// --- What is held of a row --------------------------------------------------------------

/** What a report says under a code. */
const saidIn = (report: Report, code: string): (Problem | Remark) | undefined =>
  [...report.problems, ...report.remarks].find((each) => each.code === code)

/** A test for each row that is shown in a piece, or in a sound that is none. */
export function claimCases(shownIn: Twice['in']): void {
  const rows = Object.entries(CLAIMS).flatMap(([claim, each]) =>
    each.filter((row) => row.in === shownIn).map((row) => ({ claim, ...row })),
  )

  describe('what is said goes with its cause', () => {
    it.each(rows.filter((row) => 'said' in row))(
      '$claim of $when',
      async ({ claim, of, without, said, ...row }) => {
        const found = saidIn(await of(), claim)
        expect(found?.said ?? 'nothing').toMatch(said)
        if ('measured' in row && row.measured) {
          const figure = found && 'measured' in found ? found.measured : undefined
          expect(figure).toBeGreaterThanOrEqual(row.measured[0])
          expect(figure).toBeLessThanOrEqual(row.measured[1])
        }
        expect(saidIn(await without(), claim)).toBeUndefined()
      },
    )
  })

  describe('a figure moves with what it measures', () => {
    it.each(rows.filter((row) => 'moves' in row))(
      '$claim when $when',
      async ({ of, without, read, moves }) => {
        const by = (read(await without()) ?? NaN) - (read(await of()) ?? NaN)
        expect(moves < 0 ? -by : by).toBeGreaterThanOrEqual(Math.abs(moves))
      },
    )
  })
}
