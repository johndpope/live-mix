// Rooms that ring on into what comes next. What is told is no loud room and no
// long one: it is what the rooms still give back half a second after something
// was played, beside what is played by then. The remark is the other side of
// `dry`, and comes with what makes the rooms as small as it takes.

import { quoted } from '../say'
import { type HeardPiece } from './heard'
import { type Found, holding } from './moments'
import { type Around, aroundOf, besidePlayed, mostOf } from './rooms'
import { listedShort, rounded } from './say'
import { type Smaller, smallerRooms, type TriedIn } from './smaller-rooms'
import { type PieceReport, type Remark, type SectionReport } from './types'

/**
 * Rooms that are louder than this half a second later, in dB beside what is
 * played by then, ring too long. Of twenty finished pieces the owner called the
 * rooms of five too much and liked four others: it lies halfway between the two.
 */
export const WET = -27.5
/** A section stands out when its rooms are so much louder than those of the whole piece, in dB. */
const STANDS_OUT = 1

/** What is said of rooms that ring too long, by their figure in the report, with what makes them ring shorter. */
export async function wetSaid(
  heard: HeardPiece,
  { rooms, sections }: Pick<PieceReport, 'rooms' | 'sections'>,
  tried: TriedIn,
): Promise<Found<Remark>[]> {
  if (!rooms || rooms.late <= WET) return []
  const around = aroundOf(heard)
  const share = mostOf(around.rooms)?.share ?? 0
  const smaller = await smallerRooms(heard.rendered, around, WET, tried)
  const said = [
    `its rooms ring on into what comes next: half a second after something is played they are still ${beside(rooms.late)} what is played by then, and ${-WET} dB under it leaves the next note alone${wettest(sections, rooms.late)}`,
    `${share > 0.5 ? 'Most' : 'More'} of it is ${quoted(rooms.part)} in ${quoted(rooms.space)}${share > 0.5 ? '' : ' than anything else'}${mendSaid(smaller)}`,
    ...echoSaid(around, rooms.late),
  ].join('. ')
  const places = heard.places.map(({ place: { startSec, endSec } }, index) => ({
    ...{ startSec, endSec, weight: (sections[index].rooms?.late ?? -Infinity) - WET },
  }))
  return [{ its: { code: 'wet', said }, where: holding(places, ({ weight }) => weight) }]
}

const beside = (db: number): string =>
  db > 0 ? `${rounded(db)} dB over` : `${rounded(-db)} dB under`

/** The sections in which the rooms ring loudest, where some do more than others. */
function wettest(sections: readonly SectionReport[], all: number): string {
  const lates = sections.map(({ rooms }) => rooms?.late ?? -Infinity)
  const most = Math.max(...lates)
  if (most < all + STANDS_OUT) return ''
  const names = sections.filter((_, index) => lates[index] > most - STANDS_OUT)
  return `. It is most in ${listedShort([...new Set(names.map(({ name }) => quoted(name)))])}`
}

const mendSaid = (smaller: Smaller | undefined): string => {
  if (!smaller) return ': smaller rooms, or less sent to them, let go of it'
  const { does, all, change } = smaller
  const made = {
    shorter: 'makes that room as much shorter as it takes',
    softer: 'turns that room down by as much as it takes',
    'shorter and softer': 'makes that room shorter and turns it down, by as much as it takes',
  }[does]
  const madeOfAll = does === 'softer' ? 'turns' : 'makes it shorter and turns'
  return all
    ? `, and that room alone is not enough: ${JSON.stringify(change)} ${madeOfAll} all of them down alike`
    : `: ${JSON.stringify(change)} ${made}`
}

/** An echo that gives back more so late than the rooms do. It is no room, and is not in their figure. */
function echoSaid(around: Around, late: number): string[] {
  const echo = besidePlayed(around, around.echoes)
  const most = mostOf(around.echoes)
  if (!echo || !most || echo.late <= late) return []
  return [
    `The echo ${quoted(most.its.space)} carries more so late, ${beside(echo.late)} what is played, and is not counted, since it is no room`,
  ]
}
