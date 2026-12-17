// How much the LFOs of a piece ask for. Every round of one is drawn with some
// points, and all of them are held while the piece is made. One that asks for
// more than that can bear is told so before anything is made of it.

import { inside } from '../fields'
import { quoted } from '../say'
import { MIX, type Move, type Piece } from './format'
import { targetName } from './lanes'
import { type Timeline } from './timeline'
import { pointsARound } from './waves'

/** The most points they can take together. Eight sines of 8 rounds a second take fewer in the longest piece there is. */
const MOST_POINTS = 500_000

/** An LFO, where in the document it stands, and what it takes in all the places it plays in. */
interface Drawn {
  readonly path: string
  readonly move: Move
  readonly points: number
}

/** What to say of a piece whose LFOs take too many points, and where. Nothing where they do not. */
export function tooManyPoints(
  piece: Piece,
  { places }: Timeline,
): (Pick<Drawn, 'path'> & { readonly message: string }) | undefined {
  const drawn = new Map<string, Drawn>()
  for (const { section, beats, startSec, endSec } of places) {
    const own = new Set(section.moves.map(({ target }) => targetName(target)))
    const all = [
      ...section.moves.map((move) => ({ move, path: inside('sections', section.name) })),
      // A section that moves the same itself has the word.
      ...piece.moves
        .filter(({ target }) => !own.has(targetName(target)))
        .map((move) => ({ move, path: whereIs(move.target.of, piece) })),
    ]
    for (const { move, path } of all) {
      if (!move.lfo) continue
      const { every, wave } = move.lfo
      const rounds = 'beats' in every ? beats / every.beats : (endSec - startSec) / every.seconds
      const name = `${path}\n${targetName(move.target)}`
      const before = drawn.get(name)?.points ?? 0
      drawn.set(name, { path, move, points: before + rounds * pointsARound(wave) })
    }
  }
  const all = [...drawn.values()]
  const sum = all.reduce((before, { points }) => before + points, 0)
  if (sum <= MOST_POINTS) return undefined
  const { path, move, points } = all.reduce((most, each) =>
    each.points > most.points ? each : most,
  )
  const { target, lfo } = move
  const name = `${target.of}.${target.kind === 'control' ? target.control : target.kind}`
  const lighter =
    lfo?.wave === 'sine'
      ? `, and so does "triangle", with ${pointsARound('triangle')} points a round where "sine" has ${pointsARound('sine')}`
      : ''
  return {
    path: inside(path, 'moves'),
    message: `the LFOs of the piece take about ${Math.round(sum)} points, and ${MOST_POINTS} is the most there can be. ${quoted(name)} has ${Math.round(points)} of them: fewer rounds take less${lighter}`,
  }
}

/** Where in a document something stands that moves. */
function whereIs(name: string, { parts, groups }: Piece): string {
  if (name === MIX) return MIX
  const isIn = (those: readonly { readonly name: string }[]): boolean =>
    those.some((each) => each.name === name)
  return inside(isIn(parts) ? 'parts' : isIn(groups) ? 'groups' : 'spaces', name)
}
