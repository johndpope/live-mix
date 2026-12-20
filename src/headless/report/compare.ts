// What is different between two sounds, from their reports. A piece is always
// brought to the loudness that was asked, so one part that was turned up moves
// all the others down. That is told once and not for each of them: a part has
// moved when it moved against the others. What a report has nothing of is told
// where the documents of both are at hand, and then nothing that is another is
// left out.

import { type JsonObject, type JsonValue } from '../../core/json'
import { listed } from '../names'
import { groupOf, type Role } from '../piece/roles'
import { dbOf, gainOf } from '../piece/series'
import { counted, quoted } from '../say'
import { movedBy, partIn } from './document'
import { gamesApart } from './game-words'
import { TONE_CODES } from './harmony-groups'
import { hasTones, isWorseNow, tonesApart } from './harmony-words'
import { canSay, type ReportOn, reportOn } from './of-sound'
import { type OtherField, otherFields, ownersSaid } from './otherwise'
import { BESIDE, besideEvenMix, figureRemarks } from './profile'
import { type ProfileReport } from './profile-figures'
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
import { MOST, type Pair, writtenApart, type WrittenWords } from './written'

/** Two loudnesses an ear can tell apart, and two levels of a part or a section beside the others, in dB. */
const LOUDER = 0.2
const MOVED = 0.5
/** What colours a sound: in one of its bands, in its peaks, and in its range, its width and its rooms. */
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
  // Nobody measured what the rooms of a piece still give back half a second later.
  wet: 9,
  // Nobody looked at what a dial leaves of each section, or at how far a whole leans.
  gap_in_music: 10,
  one_sided: 10,
}
/** What is only said of a piece whose tones were held against each other. What is gone on one speaker is said of any sound. */
const OF_TONES: readonly (ProblemCode | RemarkCode)[] = [
  ...TONE_CODES.filter((code) => code !== 'gone_in_mono'),
  'close_tones',
]
/** Whether a report was made since the two sides of a whole are looked at. Of the parts of a piece it was said before that what is gone on one speaker. */
const looksAtSides = ({ whole, piece }: Report, code: ProblemCode | RemarkCode): boolean =>
  whole.lean !== undefined || !(code === 'one_sided' || (code === 'gone_in_mono' && !piece))

/** The format that a report is in. The first ones were called 1 as well, and had nothing of what came near. */
const formatOf = ({ format, close }: Report): number => (close ? format : 0)

/**
 * Whether a report would have said what another one does: it was made late enough
 * for that, or no earlier than the other, and of what can have it.
 */
const couldSay = (report: Report, code: ProblemCode | RemarkCode, other: Report): boolean =>
  (areOfOneKind(report, other) || looksFor(reportOn(report), code)) &&
  formatOf(report) >= Math.min(SAID_FROM[code] ?? 0, formatOf(other)) &&
  (hasTones(report) || !OF_TONES.includes(code)) &&
  looksAtSides(report, code)

/** Whether both are on a piece, both on a rehearsal, or both on neither. */
const areOfOneKind = (one: Report, other: Report): boolean => reportOn(one) === reportOn(other)

/** Of a piece nobody looks for a silence inside it, though it can have one. */
const looksFor = (on: ReportOn, code: ProblemCode | RemarkCode): boolean =>
  canSay(on, code) && !(on === 'piece' && code === 'silence_inside')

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
  /** What stands before `shares`, of a part that has one place with others in that one alone. */
  readonly sharing: Pair
  readonly sections: Pair
  readonly problems: Pair
  readonly outside: Pair
  readonly remarks: Pair
  /** Of what is only another in the document. */
  readonly changed: string
}

const WORDS: Readonly<Record<Compared, Words>> = {
  since: {
    there: 'before',
    unheld: 'no longer held down',
    parts: ['gone', 'new'],
    sharing: ['no longer ', ''],
    pedals: ['no pedal any more', 'a pedal now'],
    moves: ['moves no longer', 'moves now'],
    sections: ['silent now', 'heard now'],
    problems: ['answered', 'new'],
    outside: ['no longer outside', 'outside now'],
    remarks: ['no longer worth a look', 'worth a look now'],
    changed: 'changed',
  },
  beside: {
    there: 'there',
    unheld: 'not held down',
    parts: ['there alone', 'here alone'],
    sharing: ['there ', 'here '],
    pedals: ['a pedal there alone', 'a pedal here alone'],
    moves: ['moves there alone', 'moves here alone'],
    sections: ['heard there alone', 'heard here alone'],
    problems: ['a problem there alone', 'a problem here alone'],
    outside: ['outside there alone', 'outside here alone'],
    remarks: ['worth a look there alone', 'worth a look here alone'],
    changed: 'different',
  },
}

/** What is said of two in which nothing at all is another. */
export const NOTHING = 'nothing in it is different'

/** The documents of two of one kind, the one before first. */
type Documents = readonly [before: JsonObject, after: JsonObject]

/** What the second of two plays otherwise though both documents name the same. */
export interface PlayedAnew {
  /** What there is to say of it: `another recording for "take"`. Empty where nobody can tell what it comes to. */
  readonly said: readonly string[]
  /** The parts that it is said of. */
  readonly parts: readonly string[]
}

/**
 * What is different in `after`, in words, what matters most first. `how` is
 * 'since' where it was made from `before`, and 'beside' where that is another
 * sound. Without the `documents` of both it goes by what was measured, and is
 * empty where they measure the same. With them it also tells what the parts of
 * two pieces play otherwise, of their pedals, their ranges and what moves, and
 * names every other field in which the documents differ. Of two in which none
 * does, it says that nothing is different. A document names what it plays, and
 * another recording can lie under that name by then: whoever knows of it hands
 * that on as `anew`.
 */
export function compareReports(
  before: Report,
  after: Report,
  how: Compared = 'since',
  documents?: Documents,
  anew?: PlayedAnew,
): string[] {
  const words = WORDS[how]
  const louder = change(loudnessIn(before), loudnessIn(after)) ?? 0
  const areAlike = isOffTheFile(before) === isOffTheFile(after)
  const problems = [before, after].map(
    (report) => new Map(report.problems.map((each) => [problemNamed(each), each.code])),
  )
  // A document of another kind has other fields altogether.
  const both = areOfOneKind(before, after) ? documents : undefined
  const others = both ? otherFields(both) : []
  const fields = others.filter((its) => its.kind !== 'whole' || its.field !== 'title')
  const areRenamed = fields.length < others.length
  const inside =
    before.piece && after.piece
      ? piecesApart(
          before.piece,
          after.piece,
          louder,
          areAlike,
          words,
          both && { documents: both, fields, anew },
        )
      : {
          said: [
            ...(anew?.said ?? []),
            ...(before.game && after.game ? gamesApart(before.game, after.game) : []),
          ],
          rest: fields,
        }
  const said = [
    ...told(isFar(louder, LOUDER), `the whole ${signed(louder)} dB`),
    ...inside.said,
    ...restApart(inside, whatIs(before), words, how === 'beside' && areRenamed),
    ...figuresApart(before, after, louder, words),
    ...inOneAlone(knownToBoth(problems, before, after), words.problems),
    ...tonesApart(before, after, words.there),
    ...remarksApart(before, after, words),
  ]
  if (said.length > 0 || !both || anew) return said
  return [areRenamed ? `${NOTHING} but its title` : NOTHING]
}

const whatIs = ({ piece, game }: Report): string => (piece ? 'piece' : game ? 'rehearsal' : 'sound')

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

/** Two documents, and the fields in which the second says something else. */
interface Written {
  readonly documents: Documents
  readonly fields: readonly OtherField[]
  readonly anew?: PlayedAnew
}

/** What is said of what two have in them, and the fields of their documents that this does not tell. */
interface Inside {
  readonly said: readonly string[]
  readonly rest: readonly OtherField[]
}

/** What is different in two pieces. How far each part moved is told where all of them are measured in one way. */
function piecesApart(
  was: PieceReport,
  is: PieceReport,
  louder: number,
  areAlike: boolean,
  words: Words,
  written?: Written,
): Inside {
  const { said, isTold } = partsApart(was, is, areAlike ? louder : null, words, written)
  return {
    said: [
      ...said,
      ...groundApart(was, is, words),
      ...roomsApart(was, is),
      ...sectionsApart(was, is, louder, words),
    ],
    rest: written?.fields.filter((its) => !isTold(its) && !isOfForm(was, is, its)) ?? [],
  }
}

/** Whether a field is told by the tempo, the key and the form, which also tells of a section that only one of the two has. */
function isOfForm(was: PieceReport, is: PieceReport, { kind, of, field }: OtherField): boolean {
  if (kind === 'sections' && field === undefined) {
    return formOf(was).includes(of) !== formOf(is).includes(of)
  }
  if (kind !== 'whole') return false
  return field === 'form' || field === 'key' || (field === 'tempo' && tempoOf(was) !== tempoOf(is))
}

/** The rest of it, by whose it is and by the key it stands under. Two that have little in common would be a list of everything. */
function restApart(
  { said, rest }: Inside,
  whole: string,
  { changed, parts }: Words,
  areStrangers: boolean,
): string[] {
  const owners = ownersSaid(rest, whole, parts)
  if (areStrangers && owners.length > MOST) return ['much else is different']
  const also = said.length > 0 ? 'also ' : ''
  return told(owners.length > 0, `${also}${changed}: ${listedShort(owners, MOST)}`)
}

const tempoOf = ({ tempo: [from, to] }: PieceReport): string =>
  from === to ? String(from) : `${from} to ${to}`

/** Another tempo and another key, of which no level tells. */
function groundApart(was: PieceReport, is: PieceReport, { there }: Words): string[] {
  return [
    ...told(tempoOf(was) !== tempoOf(is), `its tempo ${tempoOf(is)} BPM, ${there} ${tempoOf(was)}`),
    ...told(was.key !== is.key, `its key ${is.key ?? 'none'}, ${there} ${was.key ?? 'none'}`),
  ]
}

/** How much louder the rooms still are half a second later, where both have some. */
function roomsApart(was: PieceReport, is: PieceReport): string[] {
  const by = change(was.rooms?.late ?? null, is.rooms?.late ?? null)
  return isFar(by, OPENED)
    ? [`its rooms ${signed(by)} dB half a second after something is played`]
    : []
}

/**
 * What is different in the parts, and whether that tells of a field of their
 * documents. `louder` is null where how loud those are is not to be compared.
 */
function partsApart(
  was: PieceReport,
  is: PieceReport,
  louder: number | null,
  words: Words,
  { documents, fields = [], anew }: Partial<Written> = {},
): { readonly said: readonly string[]; readonly isTold: (its: OtherField) => boolean } {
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
  // The documents tell that better than what is counted in the reports.
  const rewritten = documents
    ? []
    : both.filter(({ old, part }) => playedIn(old) !== playedIn(part))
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
  const others = new Set<JsonValue | undefined>([
    ...(written?.of ?? []),
    ...(anew?.parts ?? []),
    ...fields.flatMap(({ kind, of }) => (kind === 'parts' || kind === 'groups' ? [of] : [])),
  ])
  const isOther = (part: string): boolean =>
    others.has(part) || !!documents?.some((each) => others.has(partIn(each, part).group))
  // What a part plays does not move it: each is as loud as its role has it, by all that it plays.
  const alike = both.filter(
    (each) =>
      each.old.level === each.part.level &&
      each.old.role === each.part.role &&
      !isOther(each.part.name) &&
      ![resounded, reset].some((changed) => changed.includes(each)),
  )
  // Those that nobody touched say how far the others were moved with them, and best those whose place is as it was.
  const untouched = alike.filter(
    (each) => !rewritten.includes(each) && !written?.players.includes(each.part.name),
  )
  const inPlace = (some: typeof both): typeof both =>
    some.filter(({ part }) => placeApart(was, is, part.role).flat().length === 0)
  const all = usual(
    [inPlace(untouched), inPlace(alike), untouched, both]
      .map((some) => some.flatMap(({ by }) => by ?? []))
      .find((some) => some.length > 0) ?? [],
  )
  const moved = both.flatMap((each): Moved[] => {
    const { part, by } = each
    if (louder === null || by === null || !isFar(by - all, MOVED)) return []
    const [went, came] = alike.includes(each) ? placeApart(was, is, part.role) : [[], []]
    return [{ name: part.name, by: by - all, others: by < all ? came : went }]
  })
  const against = change(louder, all)
  const namesOf = (some: typeof both): string => named(some.map(({ part }) => part.name))
  const fresh = is.parts.flatMap(({ name }) => (before.has(name) ? [] : [name]))
  const gone = was.parts.flatMap(({ name }) => (left.has(name) ? [] : [name]))
  // A part that came or went moves the others against the whole, as one does that was turned up or down.
  const areMoved = moved.length > 0 || (both.length > 0 && fresh.length + gone.length > 0)
  const said = [
    ...told(fresh.length > 0, `${named(fresh)} ${second}`),
    ...told(gone.length > 0, `${named(gone)} ${first}`),
    ...told(resounded.length > 0, `another sound for ${namesOf(resounded)}`),
    ...told(reset.length > 0, `another preset for ${namesOf(reset)}`),
    ...(anew?.said ?? []),
    ...told(
      rewritten.length > 0,
      `${namesOf(rewritten)} ${rewritten.length === 1 ? 'plays' : 'play'} something else`,
    ),
    ...(written?.said ?? []),
    ...told(
      louder === null,
      `how loud each part is was measured in another way ${words.there}, and is not compared`,
    ),
    ...movesSaid(moved, words),
    ...(areMoved && isFar(against, MOVED)
      ? [`the rest ${signed(against)} dB against the whole`]
      : []),
  ]
  const tells: Readonly<Record<string, readonly string[]>> = {
    sound: resounded.map(({ part }) => part.name),
    preset: [...resounded, ...reset].map(({ part }) => part.name),
    level: moved.map(({ name }) => name),
  }
  /** Whether a field is of a part that came or went, or that only one of two has: that says all of it. */
  const isInOne = ({ kind, of, field, each = '' }: OtherField): boolean => {
    const movers =
      field === 'moves' ? documents?.map((document) => movedBy(document, each)) : [each]
    const parts = kind === 'parts' ? [of] : kind === 'sections' ? movers : []
    return [...fresh, ...gone].some((name) => parts?.includes(name))
  }
  return {
    said,
    isTold: (its) =>
      (its.kind === 'parts' && tells[its.field ?? '']?.includes(its.of)) ||
      isInOne(its) ||
      written?.isTold(its) === true,
  }
}

const named = (names: readonly string[]): string => listedShort(names.map(quoted), 6)

/**
 * The parts that have one place in the mix with a `role` in the first of two
 * pieces alone, and those that have it in the second alone. All of one place are
 * as loud together as one would be there: each that comes turns the others down,
 * and each that goes lets them up.
 */
function placeApart(was: PieceReport, is: PieceReport, role: Role): readonly (readonly string[])[] {
  const [had, has] = [was, is].map(({ parts }) =>
    parts.flatMap((part) => (groupOf(part.role) === groupOf(role) ? [part.name] : [])),
  )
  return [had.filter((name) => !has.includes(name)), has.filter((name) => !had.includes(name))]
}

/** A part that moved against the rest, how far in dB, and who came into its place or left it where that is why. */
interface Moved {
  readonly name: string
  readonly by: number
  readonly others: readonly string[]
}

/** What is said of them: those that moved for one reason together, with that behind them once, and first those that have none. */
function movesSaid(moved: readonly Moved[], { sharing }: Words): string[] {
  const whyOf = ({ by, others }: Moved): string => {
    const shares = `${sharing[by < 0 ? 1 : 0]}${others.length === 1 ? 'shares' : 'share'}`
    return others.length === 0 ? '' : `, since ${named(others)} ${shares} the place of`
  }
  return [...new Set(moved.map(whyOf))].sort().map((why) => {
    const its = moved.filter((each) => whyOf(each) === why)
    const said = its.map(({ name, by }) => `${quoted(name)} ${signed(by)} dB`)
    const role = its.length === 1 ? 'its role' : 'their role'
    return `${listedShort(said, 8)} against the rest${why && `${why} ${role}`}`
  })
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

/** As many sections of a form are named from its start on. */
const FORM_NAMED = 12

/** Another form. Where it is the same for as long as it would be named, that front is counted, and what comes after it is named. */
function formsApart(before: readonly string[], after: readonly string[], there: string): string {
  const other = after.findIndex((name, n) => name !== before[n])
  const shared = other < 0 ? after.length : other
  if (shared < FORM_NAMED) {
    return `its form ${listedShort(after, FORM_NAMED)}, ${there} ${listedShort(before, FORM_NAMED)}`
  }
  const [had, has] = [before, after].map((form) => listedShort(form.slice(shared), MOST) || 'none')
  return `its form after the first ${shared} sections ${has}, ${there} ${had}`
}

function sectionsApart(
  was: PieceReport,
  is: PieceReport,
  louder: number,
  { there, sections }: Words,
): string[] {
  const [before, after] = [formOf(was), formOf(is)]
  if (!isSameForm(was, is)) return [formsApart(before, after, there)]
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
 * nothing is said of what depends on that. Beside an even mix a piece alone is
 * told of it, so two of one kind are what can be compared there.
 */
function remarksApart(before: Report, after: Report, words: Words): string[] {
  const areBeside = isBesideOne(before.profile, after.profile)
  const both = areBeside ? [before, after] : [before, after].map(besideEvenMix)
  const areBesideEvenMix = !(before.profile ?? after.profile) && areOfOneKind(before, after)
  const unlike = areBeside ? figureRemarks : areBesideEvenMix ? [] : BESIDE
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
 * could not: it was made too early to, nothing is known of its tones, or it is of
 * a kind in which nobody looks for that.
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
