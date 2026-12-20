// What is told of drums that stop early in a piece and never come back. A part plays only in
// the sections whose "play" has it. Whoever writes a beat into the first of them and takes it
// to go on has a groove that is gone after a third, and nothing that is measured says so, since
// a beat may stop. So the change that lets it play on stands beside the line, and so does the
// one that says it is meant, after which nobody is told of it any more.

import { type JsonObject, type JsonValue } from '../../core/json'
import { stops } from '../issues'
import { listed } from '../names'
import { changePiece, checkPiece, type Piece, type SoundFinder } from '../piece'
import { isMap, mapIn } from '../piece/change-mix'
import { loopIn, type Section } from '../piece/format'
import { OFF } from '../piece/plays'
import { groupOf } from '../piece/roles'
import { type ToMend } from '../report/game'
import { quoted } from '../say'

/** What is struck less often than this is no beat, in strokes a bar: a crash and a boom stand where somebody wants them. */
const A_BEAT = 2
/** From how long on a change is not told, in characters: it is the drums of the piece written out once more. */
const LONGEST = 1500

/** One line, or none where the drums go on for a half of the piece or more, come back or are written to rest. */
export async function drumsThatStop(
  piece: Piece,
  document: JsonObject,
  finder: SoundFinder,
): Promise<ToMend[]> {
  const { form, loop } = piece
  const its = piece.parts.filter(({ role }) => groupOf(role) === 'drums')
  const drums = its.map(({ name }) => name)
  const loops = new Set(its.flatMap(({ name, sound }) => (loopIn(sound) ? [name] : [])))
  const strokes = (section: Section, part: string): number =>
    strokesIn(section, part, loops.has(part))
  const playing = (section: Section): string[] => drums.filter((part) => strokes(section, part) > 0)
  const last = form.reduce((at, section, i) => (playing(section).length > 0 ? i : at), -1)
  if (last < 0) return []
  const until = barsOf(form.slice(0, last + 1))
  const all = barsOf(form)
  const beat = playing(form[last]).filter(
    (part) => strokes(form[last], part) >= A_BEAT * form[last].bars,
  )
  if (until >= all / 2 || beat.length === 0) return []
  const rest = [...new Set(form.slice(last + 1).map(({ name }) => name))]
  // None of them is struck there. So whatever is written for one is a rest, "off" or one in notes.
  if (rest.some((name) => drums.some((part) => playedIn(document, name, part) !== undefined)))
    return []
  // One that was heard before the last of them stood without drums there, and so it is to have none.
  const without = new Set(form.slice(0, last).map(({ name }) => name))
  const out = rest.filter((name) => !without.has(name))
  if (out.length === 0) return []
  const plays = beat.map((part) => [part, playedIn(document, form[last].name, part) ?? null])
  const change = inSections(out, Object.fromEntries(plays) as JsonObject)
  const changed = changePiece(document, change)
  const { piece: after, issues } = await checkPiece(changed.document, { finder })
  // A section that is like another of these gets the beat with it, and it is to come in no earlier.
  const isGiven = (section: Section, i: number): boolean =>
    playing(section).length > playing(form[i]).length
  const isRight =
    !stops([...changed.issues, ...issues]) &&
    after?.form.every((section, i) => isGiven(section, i) === out.includes(section.name))
  const [stop, come] = beat.length === 1 ? ['stops', 'comes'] : ['stop', 'come']
  const never = beat.length === 1 ? 'does not come back' : 'do not come back'
  const back = loop ? `${come} back only when the piece goes round` : never
  const off = inSections(out.slice(0, 1), Object.fromEntries(beat.map((part) => [part, OFF])))
  return [
    {
      said: `${listed(beat.map(quoted))} ${stop} after bar ${until} of ${all} and ${back}: a part plays only in the sections whose "play" has it.`,
      ...(isRight && JSON.stringify(change).length <= LONGEST ? { change } : {}),
      how: `Where the piece is meant to go on without ${beat.length === 1 ? 'it' : 'them'}, send ${JSON.stringify(off)} instead, and tell the person.`,
    },
  ]
}

const barsOf = (sections: readonly Section[]): number =>
  sections.reduce((sum, { bars }) => sum + bars, 0)

/**
 * How often a part is struck in a section. A loop has a beat of its own, however it is played,
 * and so has what follows the chords. Any other recording is one stroke for each piece of it.
 */
const strokesIn = ({ lines }: Section, part: string, isLoop: boolean): number =>
  (lines.get(part) ?? []).reduce((sum, line) => {
    if (line.kind === 'notes') return sum + line.notes.length
    if (isLoop || line.kind === 'follow') return Infinity
    return sum + (line.kind === 'cut' ? line.pieces.length : 1)
  }, 0)

/** What the document has a part play in a section, where that says so itself or is like one that does. */
function playedIn(document: JsonObject, section: string, part: string): JsonValue | undefined {
  const sections = mapIn(document, 'sections')
  for (let name: JsonValue | undefined = section; typeof name === 'string';) {
    const its: JsonValue | undefined = sections[name]
    if (!isMap(its)) return undefined
    const play = mapIn(its, 'play')
    if (Object.hasOwn(play, part)) return play[part]
    name = its.like
  }
  return undefined
}

const inSections = (names: readonly string[], play: JsonObject): JsonObject => ({
  sections: Object.fromEntries(names.map((name) => [name, { play }])),
})
