// What a person said before, as whoever makes a piece is told it: what the
// piece does again that they called wrong, what they said of this very piece, of
// one of its title in another folder and of others, and what they liked. It is
// told while the piece is read, before anybody listens, and it never stops the
// piece being made.

import { type JsonObject } from '../../core/json'
import { inside } from '../fields'
import { issueLine } from '../issues'
import {
  heardBlind,
  type InHand,
  lessonsFor,
  type LikedBefore,
  likedFor,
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
import { isElsewhere, knownBy, spokenOf, whereItIs } from '../listening/spoken-of'
import { dislikedIn, type Liked } from '../listening/tally'
import { type Verdict, verdictsRead } from '../listening/verdicts'
import { sinceHeard } from '../listening/way'
import { hereIn, whose } from '../listening/whose'
import { type Piece } from '../piece'
import { holdsBroken, isHeld } from '../piece/holds'
import { quoted, quotedUpTo, tailOf } from '../say'
import { type ToolHost } from './host'
import { digestHere, isOfOne } from './made-here'
import { playedInPiece } from './played'
import { rejectedIn } from './rejections-kept'
import { stillOffered } from './say-rejected'
import { soundOf } from './sound-names'
import {
  howToTake,
  LETTERS,
  listedUp,
  nameOfAll,
  notNamedBelow,
  stillWrongLines,
  under,
} from './still-wrong'
import { inSeries, type KeptWork, nameOfTitle, readWorkName, versionName } from './works'

/** How many are told of what they said of a piece of this title elsewhere, and how many of what they said of others. */
const MOST_THERE = 8
const MOST_OTHERS = 5
/** How many are told of what they liked, in this piece and in others. */
const MOST_LIKED_OWN = 6
const MOST_LIKED = 3
/** How many are told of what they did not like in trials and is played here. */
const MOST_DISLIKED = 3
/** How much of what they liked a line holds, in characters. */
const LETTERS_LIKED = 100

/** Where a document says what a part of this name plays. */
const soundAt = (name: string): string => inside(inside('parts', name), 'sound')

/** It can be the same piece, begun again in another place, and it can be another. */
const OF_ITS_TITLE = 'a piece of this title that was made in another folder'

const toldUnder = (head: string, lines: readonly string[], most: number): string[] =>
  under(head, listedUp(lines, most))

const likedLine = (its: LikedBefore): string => {
  const { sound, as, words, aside = '' } = its
  const of = `${its.of}${whereItIs(its)}${aside}`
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

/** Which version is told of what they said before. */
interface ToldOf {
  /** The one that the piece is made from, or the one that is shown. */
  readonly from?: string
  /** The piece itself, where it is there already and is shown with its report. */
  readonly shown?: KeptWork
  /** Whether it is made now, and gets the next number. */
  readonly isMade?: boolean
}

/**
 * All of it in lines, with what cannot be read of it before all else, and none
 * where they said nothing yet. Of one that is shown its report tells what they
 * said of that very version, and nothing is to be kept of what is not changed.
 */
export async function saidBefore(
  piece: Piece,
  document: JsonObject,
  host: Pick<ToolHost, 'records' | 'works' | 'library' | 'hearFile'>,
  { from, shown, isMade = false }: ToldOf,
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
  const { series, version } = inSeries(name)
  // One that was thrown away can have had that number before.
  const next = isMade ? versionName(readWorkName(name).name, version + 1) : undefined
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
  const since = await sinceHeard(verdicts, inHand, here, from ?? kept?.name, next)
  const all = wrongIn(titles, verdicts, since.from)
  const own = notNamedBelow(all, its, shown)
  const elsewhere = wrongElsewhere(inHand.elsewhere, verdicts)
  // What they said of this very piece stands by itself, whatever they said of others since, and so
  // does what they said of each of its title elsewhere. A lesson of one of them alone is that same
  // one. One of several is told with each, unless a part that is here is left out by that: they can
  // have said the same words of another part since.
  const isMeasured = (lesson: Lesson): boolean => isHeld(lesson, piece)
  const ofThese = [...all, ...elsewhere].filter(isMeasured)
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
  const broken = holdsBroken(piece, [
    ...[...own, ...elsewhere].filter(isMeasured),
    ...ofOthers,
  ]).map(issueLine)
  // One that can be measured is told where the piece breaks it, and has been kept where it does not.
  const left = (all: readonly Lesson[]): Lesson[] => all.filter((lesson) => !isMeasured(lesson))
  const said = lessonsFor(
    { own: left(own), elsewhere: left(elsewhere), others: left(lessons) },
    inHand,
  )
  const still = { lessons: said.own, blind: heardBlind(verdicts, inHand, since) }
  const liked = likedFor(verdicts, inHand, since)
  const [likedOthers, disliked] = await offeredStill(
    [liked.others, await dislikedOf(piece, document, verdicts, host)],
    host,
  )
  const wrong = [
    ...toldUnder('This piece does again what they called wrong:', broken, broken.length),
    ...stillWrongLines(still, since),
    ...toldUnder(
      `What they called wrong in ${OF_ITS_TITLE}:`,
      said.elsewhere.map((lesson) => makerLine(lesson, LETTERS)),
      MOST_THERE,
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
      shown ? [] : liked.own.map(likedLine),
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
      isBlind: still.blind.length > 0,
      name: nameOfAll(still, wrong, kept?.name),
    }),
  ]
}
