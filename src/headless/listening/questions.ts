// What a person is asked about a place of a sound. Whoever answers has not
// read the report and need not know a word of it. "Yes" agrees with the report
// in every question, because the answers are counted by that.

import { listed } from '../names'
import {
  BALANCE_BANDS,
  type Close,
  type Moment,
  OVER_LOUDNESS,
  type Problem,
  type ProblemCode,
  type Remark,
  type RemarkCode,
  type Report,
} from '../report'
import { counted } from '../say'

/** Something that a report says: a problem, a remark, or what came near to being a problem. */
export type Claim = Problem | Remark | Close

/** What is asked about a claim at one of its times. */
type Asks = (claim: Claim, at: Moment, report: Report) => string

/** Stands where nothing is asked: what is true of all of a sound is heard as much in one place as in the next. */
const TRUE_OF_ALL = 'true of all of it'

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

const QUESTIONS = {
  silent: TRUE_OF_ALL,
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
  wrong_notes: (claim, at, report) =>
    `Does a note of ${oneOf(playing(claim, 'outside', at, report))} sound wrong here?`,
  rubbing_notes: (claim, at, report) =>
    `Does a note of ${oneOf(playing(claim, 'rubbing', at, report))} clash with the others here?`,
  low_thirds: ({ parts }) => `Do the low notes of ${oneOf(parts)} sound muddy here?`,
  limited: pressedFlat,
  // Its peaks stick out where they lie further over the rest than those of the recordings. Else its last limiter keeps them down.
  too_peaky: (claim, at, report) =>
    report.profile?.outside.some(({ figure, by }) => figure === OVER_LOUDNESS && Number(by) > 0)
      ? 'Do the hits stick out from the rest here?'
      : pressedFlat(claim, at, report),
  lopsided: (_, __, { whole: { balance } }) => {
    const over = balance.map((each) => each ?? -Infinity)
    return TOO_MUCH[BALANCE_BANDS[over.indexOf(Math.max(...over))][0]]
  },
  dark: TRUE_OF_ALL,
  dry: TRUE_OF_ALL,
  clean: TRUE_OF_ALL,
  narrow: TRUE_OF_ALL,
  one_loudness: TRUE_OF_ALL,
  all_play: TRUE_OF_ALL,
  same_again: () => 'By the time the piece gets here, have you heard what plays here too often?',
  one_bar: ({ parts }) =>
    `By the time the piece gets here, do you miss a change in ${oneOf(parts)}?`,
  silence_before: (_, at) => `It begins with ${long(at)} of silence. Is that too long?`,
  silence_inside: silentFrom,
  sudden_end: stopsHere,
  over_full_scale: torn,
} satisfies Record<ProblemCode | RemarkCode, Asks | typeof TRUE_OF_ALL>

/** What is asked about every place of a blind reel. It leads to none of them. */
export const BLIND_QUESTION = 'Does anything sound wrong to you here?'

/** What to ask about a claim at one of its times. Undefined for one that is true of all of a sound. */
export function questionOf(claim: Claim, at: Moment, report: Report): string | undefined {
  const asks: Asks | typeof TRUE_OF_ALL = QUESTIONS[claim.code]
  return asks === TRUE_OF_ALL ? undefined : asks(claim, at, report)
}

const the = (part: string): string => `the ${part}`

/** `the pad`, `the pad or the lead`: a yes means one of them at least. */
function oneOf(parts: readonly string[] = []): string {
  const named = parts.slice(0, NAMED).map(the)
  return listed(parts.length > NAMED ? [...named, 'another part'] : named, 'or') || 'a part'
}

/** How long something lasts, as a person would count it. */
const long = ({ lasts = 0 }: Moment): string => counted(Math.round(lasts), 'second')

/**
 * Which of the parts a claim is about have such a note at a moment. A note
 * names the bar of its section, and a moment that of the piece.
 */
function playing(
  { parts }: Claim,
  which: 'outside' | 'rubbing',
  { section, bar = 0, beat = 0 }: Moment,
  { piece }: Report,
): readonly string[] | undefined {
  const place = piece?.sections.find(
    ({ name, bar: first, bars }) => name === section && bar >= first && bar < first + bars,
  )
  const inSection = bar - (place?.bar ?? bar) + 1
  const there = (piece?.[which] ?? []).filter(
    (note) =>
      note.section === section && note.bar === inSection && Math.abs(note.beat - beat) < SAME_BEAT,
  )
  return there.length > 0 ? [...new Set(there.map(({ part }) => part))] : parts
}
