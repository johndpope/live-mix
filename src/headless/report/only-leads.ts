// Parts that are there for others to step back for, and for nothing else: a
// beat that nobody is meant to hear, under which a pad breathes. Such a part
// is written with a `level` far down, and a report that calls it missing
// names a change that would make it as loud as a drum.

import { type PreparedPiece } from '../piece/prepare'

/**
 * How far down a part is turned that is not meant to be heard, in dB from
 * where its role puts it. No role is put so high that a part would still be
 * heard there beside others that stand where theirs put them.
 */
const TURNED_DOWN = -30

/**
 * The parts that others step back for and that are turned down so far, by
 * themselves or with their group. A beat for that is one sound struck again and
 * again, or drums that are each named as the ones that count. A whole kit or a
 * bass has more to play than that, and is missing where nobody hears it.
 */
export function onlyLeads({
  piece: { parts, groups },
  parts: playing,
}: Pick<PreparedPiece, 'piece' | 'parts'>): ReadonlySet<string> {
  const leaders = parts.flatMap(({ duck }) => duck?.by ?? [])
  const ofGroup = new Map(groups.map(({ name, level }) => [name, level]))
  const isDown = ({ level, group }: (typeof parts)[number]): boolean =>
    level + (group === undefined ? 0 : (ofGroup.get(group) ?? 0)) <= TURNED_DOWN
  return new Set(
    playing.flatMap(({ played: { part, notes } }) => {
      const led = leaders.filter((leader) => leader.part === part.name)
      if (led.length === 0 || !isDown(part)) return []
      const struck = new Set(notes.map(({ note }) => note))
      const counts = (note: number): boolean => led.some((leader) => leader.note === note)
      return struck.size === 1 || [...struck].every(counts) ? [part.name] : []
    }),
  )
}
