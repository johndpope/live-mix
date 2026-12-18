// What a person said before, as whoever makes a piece is told it: what the
// piece does again that they called wrong, what they said of this very piece, of
// one of its title in another folder and of others, and what they liked. It is
// told while the piece is read, before anybody listens, and it never stops the
// piece being made.

import { type JsonObject } from '../../core/json'
import { inside } from '../fields'
import { issueLine } from '../issues'
import {
  type HeardBlind,
  heardBlind,
  type InHand,
  lessonsFor,
  likedFor,
  madeSince,
} from '../listening/for-piece'
import {
  heardIn,
  knownIn,
  type Lesson,
  lessonsOf,
  wrongElsewhere,
  wrongIn,
} from '../listening/lessons'
import { makerLine } from '../listening/say-lesson'
import {
  type HeardVersion,
  isElsewhere,
  knownBy,
  spokenOf,
  whereItIs,
} from '../listening/spoken-of'
import { dislikedIn, type Liked, type Verdict, verdictsRead } from '../listening/verdicts'
import { areHere, hereIn, whose } from '../listening/whose'
import { type Piece } from '../piece'
import { holdsBroken, isHeld } from '../piece/holds'
import { placeAt } from '../report/moments'
import { counted, quoted, quotedUpTo } from '../say'
import { type ToolHost } from './host'
import { digestHere, isOfOne } from './made-here'
import { playedInPiece } from './played'
import { rejectedIn } from './rejected'
import { stillOffered } from './say-rejected'
import { soundOf } from './sound-names'
import { inSeries, nameOfTitle } from './works'

/** How many are told of what they said of this very piece, or of one of its title elsewhere, and how many of what they said of others. */
const MOST_OWN = 8
const MOST_OTHERS = 5
/** How many places are told of at which they heard something wrong in blind reels of this very piece. */
const MOST_BLIND = 2
/** How many are told of what they liked, in this piece and in others. */
const MOST_LIKED_OWN = 6
const MOST_LIKED = 3
/** How many are told of what they did not like in trials and is played here. */
const MOST_DISLIKED = 3
/** How much of their words on this very piece a line holds, in characters. Those on others are cut shorter. */
const LETTERS = 160
const LETTERS_LIKED = 100

/** Where a document says what a part of this name plays. */
const soundAt = (name: string): string => inside(inside('parts', name), 'sound')

/** It can be the same piece, begun again in another place, and it can be another. */
const OF_ITS_TITLE = 'a piece of this title that was made in another folder'

/** How many more there are than were told. */
const tailOf = (more: number, what = ''): string[] =>
  more > 0 ? [`- and ${more} more${what}`] : []

/** Each line is told once: of two pieces in two other folders nothing in it says which of them it is of. */
const listedUp = (lines: readonly string[], most: number, what?: string): string[] => {
  const all = [...new Set(lines)]
  return [...all.slice(0, most).map((line) => `- ${line}`), ...tailOf(all.length - most, what)]
}

const under = (head: string, lines: readonly string[]): string[] =>
  lines.length > 0 ? [head, ...lines] : []

const toldUnder = (head: string, lines: readonly string[], most: number): string[] =>
  under(head, listedUp(lines, most))

const likedLine = (its: Liked): string => {
  const { sound, as, words } = its
  const of = `${its.of}${whereItIs(its)}`
  const what = sound === undefined || as === undefined ? of : `${quoted(sound)}, as ${as}, in ${of}`
  return `${what}${words === undefined ? '' : `: ${quotedUpTo(words, LETTERS_LIKED)}`}`
}

/**
 * What they did not like in trials that a part of this piece plays, where it was
 * heard as what it is here. It is offered still, and whoever makes the piece can
 * take another one.
 */
async function dislikedOf(
  { parts }: Piece,
  document: JsonObject,
  verdicts: readonly Verdict[],
  host: Pick<ToolHost, 'works' | 'library' | 'hearFile'>,
): Promise<readonly Liked[]> {
  const roles = new Map(parts.map(({ name, role }) => [soundAt(name), role]))
  const all = dislikedIn(verdicts).filter(({ as }) => as && [...roles.values()].includes(as))
  if (all.length === 0) return []
  const played = await Promise.all(
    playedInPiece(document)
      .filter(({ path }) => roles.has(path))
      .map(async (each) => {
        const its = await soundOf(each, host)
        return { ...its, digest: await digestHere(its.id, host.works), role: roles.get(each.path) }
      }),
  )
  const isPlayed = await Promise.all(
    all.map(async ({ as, choice }) => {
      const its = choice && (await soundOf(choice, host))
      return played.some(
        (each) =>
          each.role === as &&
          each.id === its?.id &&
          each.preset === its.preset &&
          isOfOne(each, its),
      )
    }),
  )
  return all.filter((_, n) => isPlayed[n])
}

/** Of some lists of what they said of sounds those that may still be offered. What was rejected is looked up once for all, and not where they chose nothing. */
const offeredStill = async (
  lists: readonly (readonly Liked[])[],
  host: Pick<ToolHost, 'records' | 'works' | 'library' | 'hearFile'>,
): Promise<readonly (readonly Liked[])[]> =>
  lists.flat().some(({ choice }) => choice)
    ? stillOffered(lists, await rejectedIn(host), host)
    : lists

/** Whether a lesson has all in it that another one is of: the same matter, in the same versions. */
const isIn = (one: Lesson, lesson: Lesson): boolean => {
  const versions = heardIn(lesson).map((its) => `${its.of}${whereItIs(its)}`)
  return (
    one.matter === lesson.matter &&
    heardIn(one).every((its) => versions.includes(`${its.of}${whereItIs(its)}`))
  )
}

/**
 * All of it in lines, with what cannot be read of it before all else, and none
 * where they said nothing yet. `from` is the version that the piece is made from.
 */
export async function saidBefore(
  piece: Piece,
  document: JsonObject,
  host: Pick<ToolHost, 'records' | 'works' | 'library' | 'hearFile'>,
  from?: string,
): Promise<string[]> {
  const { its, unread } = await verdictsRead(host)
  if (its.length === 0) return [...unread]
  const here = hereIn(host.works)
  // What is made from an older version is told of the later ones by name, so those have to be there.
  const verdicts = await whose(its, here, from)
  // Something else can have its title here, and then it has another name than that.
  const { title } = piece
  const kept = await host.works.newest({ kind: 'piece', title }).catch(() => undefined)
  const name = kept?.name ?? nameOfTitle(title, 'piece')
  const { series } = inSeries(name)
  // Under another title it is another piece, whatever it is made from.
  const begins = from === undefined ? undefined : inSeries(from)
  const titles = new Set([series, inSeries(nameOfTitle(title, 'piece')).series])
  const ofTitle = verdicts.filter(
    (each) => spokenOf(each).kind === 'piece' && titles.has(inSeries(each.work).series),
  )
  const inHand: InHand = {
    own: titles,
    ...(begins && titles.has(begins.series) && { from: begins }),
    elsewhere: new Set(ofTitle.filter(isElsewhere).map(knownBy)),
    roles: piece.parts.map(({ role }) => role),
    // A folder that cannot be read says so where something is kept in it.
    made: (await here.made()) ?? [],
  }
  // What was said of a sound or of a rehearsal is of those alone.
  const lessons = lessonsOf(verdicts).filter(({ kind = 'piece' }) => kind === 'piece')
  const own = wrongIn(titles, verdicts, inHand.from)
  const elsewhere = wrongElsewhere(inHand.elsewhere, verdicts)
  // What they said of this very piece stands by itself, whatever they said of others since, and so
  // does what they said of each of its title elsewhere. A lesson of one of them alone is that same
  // one. One of several is told with each, unless a part that is here is left out by that: they can
  // have said the same words of another part since.
  const isMeasured = (lesson: Lesson): boolean => isHeld(lesson, piece)
  const ofThese = [...own, ...elsewhere].filter(isMeasured)
  const isOfTitle = (lesson: Lesson): boolean => {
    const works = knownIn(lesson)
    const told = ofThese.filter(({ matter }) => matter === lesson.matter)
    return (
      works.length > 1 &&
      works.every((work) => titles.has(work) || inHand.elsewhere.has(work)) &&
      piece.parts.every(
        ({ name: part }) =>
          !lesson.parts.includes(part) || told.some(({ parts }) => parts.includes(part)),
      )
    )
  }
  const ofOthers = lessons
    .filter(isMeasured)
    .filter((lesson) => !isOfTitle(lesson) && !ofThese.some((one) => isIn(lesson, one)))
  const broken = holdsBroken(piece, [...ofThese, ...ofOthers]).map(issueLine)
  // One that can be measured is told where the piece breaks it, and has been kept where it does not.
  const left = (all: readonly Lesson[]): Lesson[] => all.filter((lesson) => !isMeasured(lesson))
  const said = lessonsFor(
    { own: left(own), elsewhere: left(elsewhere), others: left(lessons) },
    inHand,
  )
  const blind = heardBlind(verdicts, inHand)
  // A number is given again once its version was thrown away. What has it by now was made since.
  const isHere = await areHere(
    [...said.own.flatMap((lesson) => heardIn(lesson).slice(-1)), ...blind],
    here,
  )
  const madeAfter = (last: HeardVersion): string => {
    const isGiven = isHere(last.of) && !isHere(last.of, last)
    const since = madeSince(last.of, inHand) + (isGiven ? 1 : 0)
    return since > 0 ? `, ${counted(since, 'render')} since` : ''
  }
  const ownLine = (lesson: Lesson): string =>
    `${makerLine(lesson, LETTERS)}${madeAfter(heardIn(lesson).at(-1) ?? { of: '' })}`
  const liked = likedFor(verdicts, inHand)
  const [likedOthers, disliked] = await offeredStill(
    [liked.others, await dislikedOf(piece, document, verdicts, host)],
    host,
  )
  const wrong = [
    ...toldUnder('This piece does again what they called wrong:', broken, broken.length),
    ...under('What they called wrong in this piece before:', [
      ...listedUp(said.own.map(ownLine), MOST_OWN),
      ...listedUp(
        blind.map((its) => `${blindLine(its)}${madeAfter(its)}`),
        MOST_BLIND,
        ' such place',
      ),
    ]),
    ...toldUnder(
      `What they called wrong in ${OF_ITS_TITLE}:`,
      said.elsewhere.map((lesson) => makerLine(lesson, LETTERS)),
      MOST_OWN,
    ),
    ...toldUnder(
      'What they called wrong in others, the nearest to this one first:',
      said.others.map((lesson) => makerLine(lesson)),
      MOST_OTHERS,
    ),
  ]
  return [
    ...unread,
    ...wrong,
    ...toldUnder(
      'What they liked in this piece, to be kept:',
      liked.own.map(likedLine),
      MOST_LIKED_OWN,
    ),
    ...toldUnder(
      `What they liked in ${OF_ITS_TITLE}:`,
      liked.elsewhere.map(likedLine),
      MOST_LIKED_OWN,
    ),
    ...disliked.slice(0, MOST_DISLIKED).map((its) => `They did not like ${likedLine(its)}`),
    ...tailOf(disliked.length - MOST_DISLIKED),
    ...toldUnder('What they liked in others:', likedOthers.map(likedLine), MOST_LIKED),
    ...howToTake(wrong, {
      isInWords: [broken, said.own, said.elsewhere, said.others].some(({ length }) => length > 0),
      isBlind: blind.length > 0,
    }),
  ]
}

/** Where they heard something wrong in a blind reel, and what the report says there. */
const blindLine = ({ of, truth: { at, code, what } }: HeardBlind): string =>
  `In a blind reel of ${of} they heard something wrong at ${placeAt(at)}, where the report says ${what === 'clean' ? 'nothing' : (code ?? 'something')}`

/**
 * How what they called wrong is to be taken, with what a mark on a line means only
 * where one has it. `isInWords` and `isBlind` say whether any of it is in their
 * words, or their yes to a blind reel, which has none.
 */
function howToTake(
  wrong: readonly string[],
  { isInWords, isBlind }: { readonly isInWords: boolean; readonly isBlind: boolean },
): string[] {
  if (wrong.length === 0) return []
  const has = (mark: string): boolean => wrong.some((line) => line.includes(mark))
  const said = [
    ...(isInWords
      ? ['Nothing here measures what has no figure beside it, so act on their words.']
      : []),
    ...(isBlind ? ['In a blind reel nobody asks what it is that they hear: ask them.'] : []),
    ...(has(', not said again of ')
      ? ['Not said again means they were silent on it, and not that it is mended.']
      : []),
    ...(wrong.some((line) => /, \d+ renders? since$/.test(line))
      ? [
          'A render since may not have it any more: look at what is different there before you change anything for it.',
        ]
      : []),
    `Only their own word takes one off. keep_verdict with a name in "of" tells all they said of it${
      has(' in another folder') ? ', where that is in this folder' : ''
    }.`,
  ]
  return [said.join(' ')]
}
