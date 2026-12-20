// What a person is asked about a place of a sound, or about all of it. Whoever
// answers has not read the report and need not know a word of it. "Yes" agrees
// with the report in every question, because the answers are counted by that.

import { listed } from '../names'
import {
  BALANCE_BANDS,
  type Close,
  type Moment,
  type NoteReport,
  OVER_LOUDNESS,
  type Problem,
  type ProblemCode,
  type ProfileReport,
  type Remark,
  type RemarkCode,
  type Report,
  type SectionOutline,
  type WholeReport,
} from '../report'
import { bandsTold, strongestIn } from '../report/profile'
import { counted, quoted } from '../say'
import { notesOf } from './standing'

/** Something that a report says: a problem, a remark, or what came near to being a problem. */
export type Claim = Problem | Remark | Close

/** What a question goes by beside what it is about: a report has it, and most of it so does what is kept of one. */
export interface AskedOf {
  readonly whole: Pick<WholeReport, 'balance'>
  readonly profile?: Pick<ProfileReport, 'outside'>
  readonly piece?: Laid
}

/** What is asked about a claim at one of its times. */
type Asks = (claim: Claim, at: Moment, report: AskedOf) => string

/** What is asked about all of a sound, or about all that some of its parts play: what is true of all of it is heard as much in one place as in the next. */
interface AsksOfAll {
  readonly ofAll: (claim: Claim) => string
}

/** How many parts a question names. */
const NAMED = 3

/** Two beats of a bar this near are one: a note and a moment are rounded each in its own way. */
const SAME_BEAT = 0.02

/** What a band that is too strong is heard as. */
const TOO_MUCH: Readonly<Record<(typeof BALANCE_BANDS)[number][0], string>> = {
  sub: 'Does it rumble too much here?',
  bass: 'Is there too much bass here?',
  'low mids': 'Does it sound boomy here?',
  mids: 'Does it sound boxed in here, as if through a telephone?',
  'upper mids': 'Is it hard on the ear here?',
  highs: 'Does it sound too sharp here?',
  air: 'Is there too much hiss here?',
}

const torn: Asks = () => 'Does it crackle or sound torn here?'
const pressedFlat: Asks = () => 'Do the hits sound pressed flat here?'
const stopsHere: Asks = () => 'It ends here. Does it stop too suddenly?'
const silentFrom: Asks = (_, at) => `From here on it is silent for ${long(at)}. Is that too long?`
// Where more than two parts are named, each time says which two are meant.
const clashHere: Asks = ({ parts = [] }, at) =>
  `Do the notes of ${listed((at.parts ?? parts).slice(0, NAMED).map(the))} clash here?`

const QUESTIONS = {
  // Of a game it is a sound of the bank that has nothing in it.
  silent: {
    ofAll: ({ parts }) =>
      parts
        ? `Do you miss ${oneNamed(parts)} in it?`
        : 'Is there nothing to hear in it, from beginning to end?',
  },
  silent_part: ({ parts }) => `Do you find ${oneOf(parts)} too soft to hear here?`,
  // The part that is covered comes first, and after it what covers it.
  hidden_part: ({ parts }) => `Do you find ${oneOf(parts?.slice(0, 1))} hard to hear here?`,
  far_part: ({ parts }) => `Do you find ${oneOf(parts)} too far away here?`,
  crowded_low_end: ({ parts = [] }) =>
    `Is it muddy down low here, where ${listed(parts.map(the))} play?`,
  empty_section: silentFrom,
  loudness_missed: () => 'Do the loudest moments stick out too far here?',
  clipped: torn,
  cut_ending: stopsHere,
  one_sided: { ofAll: () => 'Does nearly all of it come from one side, left or right?' },
  clash: clashHere,
  clash_in_part: ({ parts }) => `Do two notes of ${oneOf(parts)} clash with each other here?`,
  // The part that has to change comes first, and after it what it does not fit with.
  chord_rings_on: ({ parts }) =>
    `Do the notes of ${oneOf(parts?.slice(0, 1))} ring on for too long here?`,
  overtone_clash: ({ parts = [] }) =>
    `Does something in the sound of ${oneOf(parts.slice(0, 1))} clash with ${oneOf(parts.slice(1))} here?`,
  out_of_tune: ({ parts }) =>
    `Do you find ${oneOf(parts?.slice(0, 1))} out of tune with the rest here?`,
  tone_outside: ({ parts }) => `Does a note of ${oneOf(parts)} sound wrong here?`,
  unwritten_notes: ({ parts }) =>
    `Do the notes of ${oneOf(parts?.slice(0, 1))} sound like the wrong ones here?`,
  gone_in_mono: {
    ofAll: ({ parts }) =>
      parts
        ? `Do you miss ${oneOf(parts)} when you play it on one speaker?`
        : 'Is most of it gone when you play it on one speaker?',
  },
  wrong_notes: (claim, at, report) =>
    `Does a note of ${oneOf(playing(claim, at, report.piece))} sound wrong here?`,
  rubbing_notes: (claim, at, report) =>
    `Does a note of ${oneOf(playing(claim, at, report.piece))} clash with the others here?`,
  low_thirds: ({ parts }) => `Do the low notes of ${oneOf(parts)} sound muddy here?`,
  drum_off_key: ({ parts }) => `Does something in ${oneOf(parts)} ring out of tune here?`,
  muddy_pedal: ({ parts }) => `Do the low notes of ${oneOf(parts)} ring on for too long here?`,
  close_tones: clashHere,
  struck_at_once: {
    ofAll: ({ parts }) =>
      `Do the chords of ${oneOf(parts)} sound to you as if a machine strikes them?`,
  },
  one_touch: {
    ofAll: ({ parts }) =>
      `Do the notes of ${oneOf(parts)} sound too even to you, all about as loud?`,
  },
  no_figure: {
    ofAll: ({ parts }) =>
      `Over these drums, do you miss a rhythm in the chords of ${oneOf(parts)} that comes back?`,
  },
  bare: {
    ofAll: ({ parts }) =>
      `Over these drums, does it sound empty to you between the chords of ${oneOf(parts)}?`,
  },
  limited: pressedFlat,
  // Its peaks stick out where they lie further over the rest than those of the recordings. Else its last limiter keeps them down.
  too_peaky: (claim, at, report) =>
    report.profile?.outside.some(({ figure, by }) => figure === OVER_LOUDNESS && Number(by) > 0)
      ? 'Do the hits stick out from the rest here?'
      : pressedFlat(claim, at, report),
  lopsided: (_, __, { whole: { balance } }) => TOO_MUCH[strongestIn(balance) ?? 'sub'],
  dark: { ofAll: () => 'Does all of it sound dark to you, as if from behind a curtain?' },
  dry: { ofAll: () => 'Does all of it sound dry to you, as if there were no room around it?' },
  wet: () => 'Does one note ring on into the next here, as if the room were too big?',
  clean: {
    ofAll: () => 'Does all of it sound too clean to you, with nothing rough or warm in it?',
  },
  narrow: { ofAll: () => 'Does all of it sound narrow to you, as if it came from one spot?' },
  one_loudness: { ofAll: () => 'Does it stay equally loud to you, from beginning to end?' },
  all_play: {
    ofAll: () => 'Do you miss a stretch of it in which something stays out for a while?',
  },
  same_again: () => 'By the time the piece gets here, have you heard what plays here too often?',
  one_bar: ({ parts }, at) =>
    `By the time the piece gets here, do you miss a change in ${oneOf(at.parts ?? parts)}?`,
  silence_before: (_, at) => `It begins with ${long(at)} of silence. Is that too long?`,
  silence_inside: silentFrom,
  sudden_end: stopsHere,
  over_full_scale: torn,
  ringing_stroke: ({ parts }) =>
    `Do you hear a short tick in ${oneOf(parts)} that sticks out here?`,
  held_noise: () => 'Is there a noise under it here that you would rather not hear?',
  off_the_beat: ({ parts }) => `Does ${oneOf(parts)} come too early or too late here?`,
  hollow: ({ parts }) => `Is it empty here each time between the chords of ${oneOf(parts)}?`,
  bare_tone: ({ parts }) => `Is ${oneOf(parts)} as plain as a whistle to you here?`,
  low_note_stops: ({ parts }) => `Does ${oneOf(parts)} stop too early here, before the rest?`,
  // A rehearsal is one take of what a game does. What is said of it names its seconds in words, and none that a reel could cut out.
  missing: { ofAll: () => 'Do you miss a sound in it that should be there?' },
  never_heard: { ofAll: ({ parts }) => `Do you miss ${oneNamed(parts)} in it?` },
  covered_line: { ofAll: ({ parts }) => `Is ${oneNamed(parts)} hard to understand in it?` },
  held_down: {
    ofAll: () => 'Does all else in it duck away for a moment when something loud comes?',
  },
  cut_music: {
    ofAll: ({ parts }) =>
      `Does the music ${oneNamed(parts)} break off before it has come to an end?`,
  },
  gap_in_music: {
    ofAll: ({ parts }) => `Does the music ${oneNamed(parts)} all but stop for a while in it?`,
  },
  as_made: { ofAll: () => 'Does anything in it sound otherwise than it was meant to?' },
} satisfies Record<ProblemCode | RemarkCode, Asks | AsksOfAll>

/** What is asked about all of a sound where the question at a place says where that is, or how long something lasts there. */
const WITHOUT_PLACE: Partial<Record<Claim['code'], (claim: Claim) => string>> = {
  empty_section: () => 'Is it silent for too long anywhere in it?',
  silence_inside: () => 'Is it silent for too long anywhere in it?',
  silence_before: () => 'Is it silent for too long before it begins?',
  cut_ending: () => 'Does it stop too suddenly?',
  sudden_end: () => 'Does it stop too suddenly?',
  same_again: () => 'Do you hear the same too often in it?',
  one_bar: ({ parts }) => `Do you miss a change in ${oneOf(parts)}?`,
}

/** What is asked about every place of a blind reel. It leads to none of them. */
export const BLIND_QUESTION = 'Does anything sound wrong to you here?'

/**
 * What nobody hears in a few seconds who is not told what to compare: that the
 * piece ends there, or what has been played by then. No blind reel asks about
 * these, and what was answered to one that did says nothing of them.
 */
const ONLY_TOLD: readonly Claim['code'][] = ['same_again', 'one_bar', 'sudden_end', 'cut_ending']

/** Whether that is heard in a few seconds without a word on what to listen for. */
export const isHeardUntold = ({ code }: { readonly code?: Claim['code'] }): boolean =>
  code === undefined || !ONLY_TOLD.includes(code)

/** What to ask about a claim at one of its times. Undefined for one that is true of all of a sound. */
export function questionOf(claim: Claim, at: Moment, report: AskedOf): string | undefined {
  const asks: Asks | AsksOfAll = QUESTIONS[claim.code]
  return typeof asks === 'function' ? asks(claim, at, report) : undefined
}

/**
 * What to ask about all of a sound, for what is true of all of it. Undefined for
 * what is heard somewhere, and for a code of a later version of this package: a
 * report that was kept can have one.
 */
export function questionOfAll(claim: Claim): string | undefined {
  const asks: Asks | AsksOfAll = QUESTIONS[claim.code]
  return typeof asks === 'object' ? asks.ofAll(claim) : undefined
}

/** Somewhere in a sound, and nobody knows where. */
const NOWHERE: Moment = { seconds: NaN }

/**
 * What to ask about all of a sound of which no place is asked about: what is true
 * of all of it, or else what would be asked at a place. So a report has something
 * with no time, and a sound can be too short to cut one out. Undefined for a code
 * of a later version of this package.
 */
export function questionOfWhole(claim: Claim, report: Report): string | undefined {
  if (claim.code === 'lopsided') return tooMuchIn(bandsTold(report))
  const asked = WITHOUT_PLACE[claim.code]?.(claim) ?? questionOf(claim, NOWHERE, report)
  return asked === undefined ? questionOfAll(claim) : withoutHere(asked)
}

const withoutHere = (question: string): string => question.replace(' here', '')

/** `Does it sound too sharp, or is there too much hiss?`: a yes means one of these bands at least. */
function tooMuchIn(bands: readonly string[]): string | undefined {
  const asked = BALANCE_BANDS.flatMap(([band]) =>
    bands.includes(band) ? [withoutHere(TOO_MUCH[band])] : [],
  )
  return asked.length > 0 ? eitherOf(asked) : undefined
}

/** Some questions as one, each of them once: a yes is one to any of them. */
export function eitherOf(questions: readonly string[]): string {
  const [first, ...others] = [...new Set(questions)].map((its) => its.replace(/\?$/, ''))
  return `${[first, ...others.map((its) => `or ${its[0].toLowerCase()}${its.slice(1)}`)].join(', ')}?`
}

const the = (part: string): string => `the ${part}`

/** `the pad`, `the pad or the lead`: a yes means one of them at least. */
const oneOf = (parts: readonly string[] = []): string =>
  anyOf(parts.map(the), 'another part') || 'a part'

/** The same of what a game plays, which goes by its name in the bank: `"gull"`, `"hello" or "bye"`. */
const oneNamed = (names: readonly string[] = []): string =>
  anyOf(names.map(quoted), 'another one') || 'something'

const anyOf = (all: readonly string[], more: string): string =>
  listed(all.length > NAMED ? [...all.slice(0, NAMED), more] : all, 'or')

/** How long something lasts, as a person would count it. */
const long = ({ lasts = 0 }: Moment): string => counted(Math.round(lasts), 'second')

/** The band that a question is about. Undefined for one that is about none. */
export const bandIn = (question: string): string | undefined =>
  BALANCE_BANDS.find(([band]) => TOO_MUCH[band] === question)?.[0]

/** Which notes the remarks of a report are of, and where its sections are played: a report of a piece has that, and so has what is kept of one. */
export interface Laid {
  readonly outside?: readonly NoteReport[]
  readonly rubbing?: readonly NoteReport[]
  readonly sections?: readonly Pick<SectionOutline, 'name' | 'bar' | 'bars'>[]
}

/** The bar of its section that a moment is in, from 1: it names that of the piece. Undefined where nobody knows. */
export function barInSection(
  { section, bar = 0 }: Moment,
  { sections = [] }: Laid,
): number | undefined {
  const place = sections.find(
    ({ name, bar: first, bars }) => name === section && bar >= first && bar < first + bars,
  )
  return place && bar - place.bar + 1
}

/** The notes that a claim is of in the bar of a moment, and all of them without one. A note names the bar of its section. */
export function notesIn(
  { code }: Pick<Claim, 'code'>,
  at: Moment | undefined,
  laid: Laid = {},
): readonly NoteReport[] {
  const notes = notesOf(code, laid) ?? []
  if (!at) return notes
  const bar = barInSection(at, laid)
  return notes.filter((note) => note.section === at.section && note.bar === bar)
}

/** Which of the parts a claim is about have such a note at a moment. */
export function playing(
  claim: Pick<Claim, 'code' | 'parts'>,
  at: Moment,
  laid?: Laid,
): readonly string[] | undefined {
  const { beat = 0 } = at
  const there = notesIn(claim, at, laid).filter((note) => Math.abs(note.beat - beat) < SAME_BEAT)
  return there.length > 0 ? [...new Set(there.map(({ part }) => part))] : claim.parts
}
