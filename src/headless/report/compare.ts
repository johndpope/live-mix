// What is different between two sounds, from their reports. A piece is always
// brought to the loudness that was asked, so one part that was turned up moves
// all the others down. That is told once and not for each of them: a part has
// moved when it moved against the others. What a report has nothing of is told
// where the documents of both are at hand.

import { type JsonObject } from '../../core/json'
import { listed } from '../names'
import { dbOf, gainOf } from '../piece/series'
import { counted, quoted } from '../say'
import { gamesApart } from './game-words'
import { TONE_CODES } from './harmony-groups'
import { hasTones, isWorseNow, tonesApart } from './harmony-words'
import { BESIDE, besideEvenMix, figureRemarks, type ProfileReport } from './profile'
import { listedShort, rounded, signed } from './say'
import {
  BALANCE_BANDS,
  type PartReport,
  type PieceReport,
  type Problem,
  type ProblemCode,
  type RemarkCode,
  type Report,
  type WholeReport,
} from './types'
import { NO_MIDDLE } from './whole'
import { type Pair, writtenApart, type WrittenWords } from './written'

/** Two loudnesses an ear can tell apart, and two levels of a part or a section beside the others, in dB. */
const LOUDER = 0.2
const MOVED = 0.5
/** What colours a sound: in one of its bands, in its peaks, and in its range and its width. */
const COLOURED = 1.5
const PEAKS = 0.5
const OPENED = 1
/** Each part that moves colours a piece, so of its bands only these many are named, those that moved most. */
const BANDS_OF_A_PIECE = 2
/** Values this near to each other count as one. */
const TOGETHER = 0.25

/**
 * What a report could not say at first, or said in fewer cases than it does now,
 * and the format of those that say it as it is said now. Where only the later of
 * two says it, and the other was made too early to, it is no news.
 */
export const SAID_FROM: Readonly<Partial<Record<ProblemCode | RemarkCode, number>>> = {
  // It took nothing at all for silence, and not what is next to nothing.
  silent: 1,
  // It did not know what the effects of a group and of the mix leave of a part. Until 6 it took
  // what still rang in those of the mix for whatever part had a trace there.
  silent_part: 7,
  // It went by whole sections, then by one bar or two and by what comes in or dies away. Until 2
  // a part was not told of in bars in which one that it goes along with elsewhere did nothing,
  // and until 6 it had what still rang of others in the effects of the mix.
  hidden_part: 7,
  // It went by whole sections, and not by the bars in which the bass is heard.
  crowded_low_end: 2,
  too_peaky: 1,
  sudden_end: 1,
  // A space that no part is sent to counted, and so did the effects of a part that plays nothing.
  dry: 1,
  clean: 1,
  // The first of format 1 had nothing of how a hand strikes either, nor of whether chords come back
  // to a rhythm, and who joins them.
  struck_at_once: 2,
  // It went by all that a part strikes, and not by the strokes of a figure where the drums go round.
  one_touch: 6,
  no_figure: 2,
  bare: 2,
  // Nobody listened for a stroke that rings on, a noise that is held and a recording that strays.
  ringing_stroke: 2,
  held_noise: 2,
  off_the_beat: 2,
  // They went by how long a hand holds a note, and not by how long it is written.
  rubbing_notes: 2,
  low_thirds: 2,
  // Music and layers that a rehearsal was over too soon for stood in its times alone.
  as_made: 3,
  // Nobody held the tones of a piece against each other.
  clash: 4,
  clash_in_part: 4,
  chord_rings_on: 4,
  overtone_clash: 4,
  out_of_tune: 4,
  tone_outside: 4,
  unwritten_notes: 4,
  gone_in_mono: 4,
  close_tones: 4,
  // Nobody asked at what notes a drum rings.
  drum_off_key: 5,
  // Nobody measured what lies between the strokes of a groove, over the first partial of a tune, and under the last chord.
  hollow: 6,
  bare_tone: 6,
  low_note_stops: 6,
  // Nobody heard what comes to the ceiling that a game ends with.
  held_down: 8,
}
/** What is only said of a piece whose tones were held against each other. */
const OF_TONES: readonly (ProblemCode | RemarkCode)[] = [...TONE_CODES, 'close_tones']

/** The format that a report is in. The first ones were called 1 as well, and had nothing of what came near. */
const formatOf = ({ format, close }: Report): number => (close ? format : 0)

/**
 * Whether a report would have said what another one does: it was made late enough
 * for that, or no earlier than the other, and of what can have it.
 */
const couldSay = (report: Report, code: ProblemCode | RemarkCode, other: Report): boolean =>
  formatOf(report) >= Math.min(SAID_FROM[code] ?? 0, formatOf(other)) &&
  (hasTones(report) || !OF_TONES.includes(code))

/**
 * From this format on each part is measured by itself behind the effects over the
 * whole. Until then it was read off the finished file there, with what still rang
 * of the others and without what the last limiter holds down.
 */
const PARTS_BY_THEMSELVES = 7

/** Whether how loud its parts are was read off the finished file. */
const isOffTheFile = (report: Report): boolean =>
  formatOf(report) < PARTS_BY_THEMSELVES && report.piece?.through !== undefined

/** Whether one of them was changed into the other, or is another sound that it is set beside. */
export type Compared = 'since' | 'beside'

/** What is said of each kind of thing that only the first of them has, and only the second. */
interface Words extends WrittenWords {
  readonly unheld: string
  /** Of a part, and of what a sound can have none of: its sides, or one of its bands. */
  readonly parts: Pair
  readonly sections: Pair
  readonly problems: Pair
  readonly outside: Pair
  readonly remarks: Pair
}

const WORDS: Readonly<Record<Compared, Words>> = {
  since: {
    there: 'before',
    unheld: 'no longer held down',
    parts: ['gone', 'new'],
    pedals: ['no pedal any more', 'a pedal now'],
    moves: ['moves no longer', 'moves now'],
    sections: ['silent now', 'heard now'],
    problems: ['answered', 'new'],
    outside: ['no longer outside', 'outside now'],
    remarks: ['no longer worth a look', 'worth a look now'],
  },
  beside: {
    there: 'there',
    unheld: 'not held down',
    parts: ['there alone', 'here alone'],
    pedals: ['a pedal there alone', 'a pedal here alone'],
    moves: ['moves there alone', 'moves here alone'],
    sections: ['heard there alone', 'heard here alone'],
    problems: ['a problem there alone', 'a problem here alone'],
    outside: ['outside there alone', 'outside here alone'],
    remarks: ['worth a look there alone', 'worth a look here alone'],
  },
}

/** The documents of two pieces, the one before first. */
type Documents = readonly [before: JsonObject, after: JsonObject]

/**
 * What is different in `after`, in words, what matters most first. Nothing when
 * they measure the same. `how` is 'since' where it was made from `before`, and
 * 'beside' where that is another sound. With the `documents` of two pieces it
 * tells of their pedals, their ranges and what moves in them as well.
 */
export function compareReports(
  before: Report,
  after: Report,
  how: Compared = 'since',
  documents?: Documents,
): string[] {
  const words = WORDS[how]
  const louder = change(loudnessIn(before), loudnessIn(after)) ?? 0
  const areAlike = isOffTheFile(before) === isOffTheFile(after)
  const problems = [before, after].map(
    (report) => new Map(report.problems.map((each) => [problemNamed(each), each.code])),
  )
  return [
    ...told(isFar(louder, LOUDER), `the whole ${signed(louder)} dB`),
    ...(before.piece && after.piece
      ? piecesApart(before.piece, after.piece, louder, areAlike, words, documents)
      : []),
    ...(before.game && after.game ? gamesApart(before.game, after.game) : []),
    ...figuresApart(before, after, louder, words),
    ...inOneAlone(knownToBoth(problems, before, after), words.problems),
    ...tonesApart(before, after, words.there),
    ...remarksApart(before, after, words),
  ]
}

const told = (holds: boolean, said: string): string[] => (holds ? [said] : [])

const loudnessIn = ({ whole }: Report): number | null => whole.loudness ?? whole.loudest

/** How far a figure moved. Null where one of the two has none: that it came or went is another thing to say. */
const change = (from: number | null, to: number | null): number | null =>
  from === null || to === null ? null : to - from

/**
 * Whether a figure moved by as much as that. They have one decimal, and so has
 * what lies between two of them: -13.8 less -14 comes out a hair under 0.2.
 */
const isFar = (by: number | null, enough: number): by is number =>
  by !== null && Math.abs(rounded(by)) >= enough

/** Those of some things that only the first of two has, and those that only the second has. */
const inOne = (
  names: readonly string[],
  had: (n: number) => boolean,
  has: (n: number) => boolean,
): readonly (readonly string[])[] => [
  names.filter((_, n) => had(n) && !has(n)),
  names.filter((_, n) => !had(n) && has(n)),
]

// --- The whole ----------------------------------------------------------------------

/** What is different in the figures of the whole. */
function figuresApart(before: Report, after: Report, louder: number, words: Words): string[] {
  const [was, is] = [before.whole, after.whole]
  const seconds = rounded(is.seconds - was.seconds, 3)
  const peak = (change(was.peak, is.peak) ?? louder) - louder
  const range = change(was.range, is.range)
  // One that is silent has nothing of any of it, and that is a problem which is told.
  const areHeard = loudnessIn(before) !== null && loudnessIn(after) !== null
  return [
    ...told(
      Math.abs(seconds) >= 0.05,
      `${rounded(Math.abs(seconds))} s ${seconds > 0 ? 'longer' : 'shorter'}`,
    ),
    ...(areHeard ? balanceApart(before, after, words) : []),
    ...told(isFar(peak, PEAKS), `its peaks ${signed(peak)} dB over its loudness`),
    ...(before.piece && after.piece ? heldApart(before.piece, after.piece, words) : []),
    ...(isFar(range, OPENED) ? [`its range ${signed(range)} LU`] : []),
    ...(areHeard ? sidesApart(was, is, words) : []),
  ]
}

/** How strong the sides are beside the middle, or which of the two came or went. */
function sidesApart(
  { width: was }: WholeReport,
  { width: is }: WholeReport,
  { parts }: Words,
): string[] {
  const has = (width: number | null) => (n: number) => width !== [null, NO_MIDDLE][n]
  const apart = onlyIn(inOne(['sides', 'middle'], has(was), has(is)), parts)
  if (apart.length > 0) return apart
  const by = change(was, is)
  return isFar(by, OPENED) ? [`its sides ${signed(by)} dB`] : []
}

/** What of a sound only one of two has, each under what is said of it. */
const onlyIn = (names: readonly (readonly string[])[], words: Pair): string[] =>
  names.flatMap((its, n) => told(its.length > 0, `its ${listed(its)} ${words[n]}`))

/** The bands that are stronger or weaker, the lowest first: in a piece those that moved most. And those that came or went. */
function balanceApart(before: Report, after: Report, { parts }: Words): string[] {
  const [was, is] = [before.whole.balance, after.whole.balance]
  const moved = is.flatMap((each, band) => {
    const by = change(was[band], each)
    return isFar(by, COLOURED) ? [{ band, by }] : []
  })
  const most = before.piece && after.piece ? BANDS_OF_A_PIECE : moved.length
  const named = [...moved]
    .sort((a, b) => Math.abs(b.by) - Math.abs(a.by))
    .slice(0, most)
    .sort((a, b) => a.band - b.band)
    .map(({ band, by }) => `${BALANCE_BANDS[band][0]} ${signed(by)}`)
  const more = moved.length - named.length
  const bands = BALANCE_BANDS.map(([name]) => name)
  const has = (balance: WholeReport['balance']) => (band: number) => balance[band] !== null
  return [
    ...told(
      moved.length > 0,
      `in its balance ${listedShort(named, 7)} dB${more > 0 ? `, and in ${counted(more, 'more band')}` : ''}`,
    ),
    ...onlyIn(inOne(bands, has(was), has(is)), parts),
  ]
}

/** How far the last limiter holds its peaks down, which its loudness and its peak do not tell. */
const heldApart = (
  { limited: was }: PieceReport,
  { limited: is }: PieceReport,
  { there, unheld }: Words,
): string[] =>
  told(
    isFar(is - was, PEAKS),
    is > 0
      ? `its peaks held down ${is.toFixed(1)} dB, ${there} ${was.toFixed(1)}`
      : `its peaks ${unheld}, ${there} ${was.toFixed(1)} dB`,
  )

// --- The parts and the sections -------------------------------------------------------

/** What is different in two pieces. How far each part moved is told where all of them are measured in one way. */
const piecesApart = (
  was: PieceReport,
  is: PieceReport,
  louder: number,
  areAlike: boolean,
  words: Words,
  documents?: Documents,
): string[] => [
  ...partsApart(was, is, areAlike ? louder : null, words, documents),
  ...groundApart(was, is, words),
  ...sectionsApart(was, is, louder, words),
]

/** Another tempo and another key, of which no level tells. */
function groundApart(was: PieceReport, is: PieceReport, { there }: Words): string[] {
  const tempoOf = ({ tempo: [from, to] }: PieceReport): string =>
    from === to ? String(from) : `${from} to ${to}`
  return [
    ...told(tempoOf(was) !== tempoOf(is), `its tempo ${tempoOf(is)} BPM, ${there} ${tempoOf(was)}`),
    ...told(was.key !== is.key, `its key ${is.key ?? 'none'}, ${there} ${was.key ?? 'none'}`),
  ]
}

/** What is different in their parts. `louder` is null where how loud those are is not to be compared. */
function partsApart(
  was: PieceReport,
  is: PieceReport,
  louder: number | null,
  words: Words,
  documents?: Documents,
): string[] {
  const [first, second] = words.parts
  const before = new Map(was.parts.map((part) => [part.name, part]))
  const left = new Set(is.parts.map(({ name }) => name))
  const both = is.parts.flatMap((part) => {
    const old = before.get(part.name)
    return old ? [{ old, part, by: change(old.loudness, part.loudness) }] : []
  })
  const resounded = both.filter(({ old, part }) => old.sound !== part.sound)
  const reset = both.filter(({ old, part }) => old.sound === part.sound && isReset(old, part))
  const playedIn = playedAlike(was, is)
  const rewritten = both.filter(({ old, part }) => playedIn(old) !== playedIn(part))
  const played = formOf(was)
  const written =
    documents &&
    writtenApart(
      {
        documents,
        pieces: [was, is],
        parts: both.map(({ part }) => part.name),
        sections: [...new Set(formOf(is))].filter((name) => played.includes(name)),
      },
      words,
    )
  // Those that nobody touched say how far the others were moved with them.
  const untouched = both.filter(
    (each) =>
      each.old.level === each.part.level &&
      each.old.role === each.part.role &&
      !written?.touched.has(each.part.name) &&
      ![resounded, reset, rewritten].some((changed) => changed.includes(each)),
  )
  const all = usual((untouched.length > 0 ? untouched : both).flatMap(({ by }) => by ?? []))
  const moved = both.flatMap(({ part, by }) =>
    louder !== null && by !== null && isFar(by - all, MOVED)
      ? [`${quoted(part.name)} ${signed(by - all)} dB`]
      : [],
  )
  const against = change(louder, all)
  const named = (names: readonly string[]): string => listedShort(names.map(quoted), 6)
  const namesOf = (some: typeof both): string => named(some.map(({ part }) => part.name))
  const fresh = is.parts.flatMap(({ name }) => (before.has(name) ? [] : [name]))
  const gone = was.parts.flatMap(({ name }) => (left.has(name) ? [] : [name]))
  // A part that came or went moves the others against the whole, as one does that was turned up or down.
  const areMoved = moved.length > 0 || (both.length > 0 && fresh.length + gone.length > 0)
  return [
    ...told(fresh.length > 0, `${named(fresh)} ${second}`),
    ...told(gone.length > 0, `${named(gone)} ${first}`),
    ...told(resounded.length > 0, `another sound for ${namesOf(resounded)}`),
    ...told(reset.length > 0, `another preset for ${namesOf(reset)}`),
    ...told(
      rewritten.length > 0,
      `${namesOf(rewritten)} ${rewritten.length === 1 ? 'plays' : 'play'} something else`,
    ),
    ...(written?.said ?? []),
    ...told(
      louder === null,
      `how loud each part is was measured in another way ${words.there}, and is not compared`,
    ),
    ...told(moved.length > 0, `${listedShort(moved, 8)} against the rest`),
    ...(areMoved && isFar(against, MOVED)
      ? [`the rest ${signed(against)} dB against the whole`]
      : []),
  ]
}

/** Whether it plays another preset of its instrument. A report from before that was kept does not tell. */
const isReset = ({ preset: was }: PartReport, { preset: is }: PartReport): boolean =>
  was !== undefined && is !== undefined && was !== is

/**
 * What is counted of all that a part plays, as far as two pieces can be told
 * apart by it. In another form of the same sections it plays more of it or less,
 * in the same range. In one with another section it plays what stands there. A
 * loop that is only held is heard at the note that the key brings it to, and the
 * key is told by itself.
 */
function playedAlike(was: PieceReport, is: PieceReport): (part: PartReport) => string {
  const isSame = isSameForm(was, is)
  const [before, after] = [was, is].map((piece) => [...new Set(formOf(piece))].sort())
  const isOfTheSame = before.join('\n') === after.join('\n')
  return ({ notes, bars, different, pieces, range, drums }) =>
    JSON.stringify([
      ...(isSame ? [notes, bars, pieces] : []),
      ...(isOfTheSame && (notes > 0 || pieces) ? [different, range, drums] : []),
    ])
}

const formOf = ({ sections }: PieceReport): string[] => sections.map(({ name }) => name)

const isSameForm = (was: PieceReport, is: PieceReport): boolean =>
  formOf(was).join('\n') === formOf(is).join('\n')

function sectionsApart(
  was: PieceReport,
  is: PieceReport,
  louder: number,
  { there, sections }: Words,
): string[] {
  const [before, after] = [formOf(was), formOf(is)]
  if (!isSameForm(was, is)) {
    return [`its form ${listedShort(after, 12)}, ${there} ${listedShort(before, 12)}`]
  }
  const names = [...new Set(after)]
  // By all the times it is played: what moves over the whole piece makes one of them louder than another.
  const loudnessOf =
    ({ sections: all }: PieceReport) =>
    (n: number): number | null => {
      const times = all.filter(({ name }) => name === names[n])
      if (times.every(({ loudness }) => loudness === null)) return null
      const power = times.reduce((sum, { loudness }) => sum + gainOf(loudness ?? -Infinity) ** 2, 0)
      return rounded(dbOf(Math.sqrt(power / times.length)))
    }
  const [had, has] = [was, is].map(loudnessOf)
  const off = names.flatMap((name, n) => {
    const by = change(had(n), has(n))
    return by !== null && isFar(by - louder, MOVED) ? [`${name} ${signed(by - louder)} dB`] : []
  })
  const apart = inOne(
    names,
    (n) => had(n) !== null,
    (n) => has(n) !== null,
  )
  return [
    ...told(off.length > 0, `section ${listedShort(off, 6)} against the whole`),
    ...apart.flatMap((some, n) =>
      told(some.length > 0, `section ${listedShort(some, 6)} ${sections[n]}`),
    ),
  ]
}

// --- What is wrong and what is worth a look ------------------------------------------

/**
 * What is worth a look in one of them alone. Of two that are read beside the same
 * recordings, each figure that lies outside of those in one of them alone is
 * named, and so is no remark that says it of such a figure. Of two that are not,
 * nothing is said of what depends on that.
 */
function remarksApart(before: Report, after: Report, words: Words): string[] {
  const areBeside = isBesideOne(before.profile, after.profile)
  const both = areBeside ? [before, after] : [before, after].map(besideEvenMix)
  const unlike = [
    ...(areBeside || !(before.profile ?? after.profile) ? [] : BESIDE),
    ...(areBeside ? figureRemarks : []),
  ]
  const outside = both.map(({ profile }) => (profile?.outside ?? []).map(({ figure }) => figure))
  const remarks = both.map((report) => report.remarks.filter(({ code }) => !unlike.includes(code)))
  // A report from before has no parts on a remark, so of such a one the code alone is compared.
  const bare = remarks.flat().flatMap(({ code, parts }) => (parts ? [] : [code]))
  const isWorse = isWorseNow(before, after)
  const names = remarks.map(
    (some, n) =>
      new Map(
        some.flatMap(({ code, parts = [] }) => {
          const its = parts.filter((part) => n > 0 || !isWorse(code, part))
          return (bare.includes(code) ? [code] : its.map((part) => `${code} ${quoted(part)}`)).map(
            (name) => [name, code] as const,
          )
        }),
      ),
  )
  return [
    ...inOneAlone(outside, words.outside),
    ...inOneAlone(knownToBoth(names, before, after), words.remarks),
  ]
}

/** Whether both are read beside the same recordings. One that is among them is read beside the others alone. */
const isBesideOne = (was?: ProfileReport, is?: ProfileReport): boolean =>
  was !== undefined &&
  was.title === is?.title &&
  was.of === is.of &&
  (was.oneOf ?? is.oneOf) === undefined

/**
 * The names of what each of two says, but for what one says alone and the other
 * could not: it was made too early to, or nothing is known of its tones.
 */
function knownToBoth(
  said: readonly ReadonlyMap<string, ProblemCode | RemarkCode>[],
  before: Report,
  after: Report,
): string[][] {
  const both = [before, after]
  return said.map((its, n) =>
    [...its].flatMap(([name, code]) =>
      said[1 - n].has(name) || couldSay(both[1 - n], code, both[n]) ? [name] : [],
    ),
  )
}

/** Those that only the first of two has and those that only the second has, each under what is said of it. */
function inOneAlone(names: readonly (readonly string[])[], [first, second]: Pair): string[] {
  const [was, is] = names.map((all) => [...new Set(all)])
  const left = was.filter((each) => !is.includes(each))
  const came = is.filter((each) => !was.includes(each))
  return [
    ...told(left.length > 0, `${first}: ${listedShort(left)}`),
    ...told(came.length > 0, `${second}: ${listedShort(came)}`),
  ]
}

/** A problem in a word or two: its code, and the part or the sections it is of. The parts after the first are what does it to that one. */
export const problemNamed = ({ code, parts = [], sections = [] }: Problem): string =>
  [code, ...(parts.length > 0 ? [quoted(parts[0])] : sections)].join(' ')

/** The change that most of them share: the one that has the most others beside it, and of several the smallest. */
function usual(changes: readonly number[]): number {
  const beside = (one: number): number =>
    changes.filter((other) => Math.abs(other - one) <= TOGETHER).length
  return changes.reduce((best, each) => {
    const more = beside(each) - beside(best)
    return more > 0 || (more === 0 && Math.abs(each) < Math.abs(best)) ? each : best
  }, changes[0] ?? 0)
}
