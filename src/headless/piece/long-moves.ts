// What moves over the whole of a piece. It stands on what it moves, under the
// name of the control alone: `"parts": {"pad": {"moves": {"level": [-20, 0]}}}`.
// A section says what moves in it under the names of both, since a section is
// of all of them.

import { type KnownDevices } from '../devices'
import { FieldReader, type Fields, inside, isMap } from '../fields'
import { plainName } from '../names'
import { quoted } from '../say'
import { MIX, type Move, type MoveTarget, type Section } from './format'
import { targetName } from './lanes'
import { meansSend, type Movable, readMoveOf, readTargetIn, tellNames } from './moves'
import { type Over } from './shaped'

/** What the moves over the whole of a piece are read against. */
export interface LongMovesContext {
  readonly movables: readonly Movable[]
  /** The parts that were written but could not be read: they have been told enough. */
  readonly unread: ReadonlySet<string>
  readonly known: KnownDevices
  /** The sections in the order they are played. None where something is wrong with them. */
  readonly form: readonly Section[]
  readonly beatsPerBar: number
}

/** Something of a document that can have moves, and where it stands. */
interface Mover {
  readonly name: string
  readonly place: 'parts' | 'groups' | 'spaces' | typeof MIX
  readonly moves: unknown
}

/** Words that stand for moves in other programs. */
const MOVE_WORDS = [
  ...['move', 'movement', 'automation', 'automations', 'automate', 'lfo', 'lfos'],
  ...['modulation', 'modulations', 'modulate'],
]

/** What to say of a field that means what moves and is called something else. `moved` is the name of something that could. */
export function meansMoves(field: string, moved: string): string | undefined {
  if (!MOVE_WORDS.includes(plainName(field))) return undefined
  return `what moves stands in "moves", as in "moves": {${quoted(moved)}: {"lfo": "sine", "every": 8, "from": -6, "to": 0}}`
}

/** What to say of moves at the top of a document, which are of nothing there. */
export function standsOnParts({ parts }: Fields): string {
  const [name = 'keys'] = isMap(parts) ? Object.keys(parts) : []
  return `stands on what it moves, for the whole piece, as in "parts": {${quoted(name)}: {"moves": {"level": [-12, 0]}}}, or in a section`
}

/** Every move that is written on a part, on a group, on a space or on the mix. */
export function readLongMoves(
  document: Fields,
  { movables, unread, known, form, beatsPerBar }: LongMovesContext,
  reader: FieldReader,
): Move[] {
  const beats = form.reduce((sum, section) => sum + section.bars * section.beatsPerBar, 0)
  const over: Over = {
    what: 'the piece',
    // Where something is wrong with its form nobody knows how long it is, and nothing is said of that.
    beats: beats > 0 ? beats : Infinity,
    beatsPerBar,
    tempo: form.reduce((most, { tempo }) => Math.max(most, ...tempo), 0),
    isSteady: new Set(form.flatMap(({ tempo }) => tempo)).size < 2,
  }
  const movers = moversOf(document)
  return movers.flatMap(({ name, place, moves }) => {
    const own = movables.find((each) => each.name === name)
    if (!own || unread.has(name)) return []
    const at = inside(place === MIX ? MIX : inside(place, name), 'moves')
    /** What those before it move, and what they are called here. */
    const moved = new Map<string, string>()
    return Object.entries(reader.map(moves, at, 'what moves') ?? {}).flatMap(([control, value]) => {
      const path = inside(at, control)
      const all = { movables, movers, known }
      const isOne = (each: string): boolean =>
        readOwn(own, each, path, all, new FieldReader()) !== undefined
      if (tellNames(control, value, path, isOne, reader)) return []
      const target = readOwn(own, control, path, all, reader)
      if (!target || meansSend(control, target, value, path, movables, known, reader)) return []
      const other = moved.get(targetName(target))
      if (other !== undefined) {
        reader.wrong(path, `is what ${quoted(other)} moves, which stands here as well`)
        return []
      }
      moved.set(targetName(target), control)
      return readMoveOf(target, value, path, movables, known, over, reader) ?? []
    })
  })
}

function moversOf(document: Fields): Mover[] {
  const all = (['parts', 'groups', 'spaces'] as const).flatMap((place) => {
    const those = document[place]
    if (!isMap(those)) return []
    return Object.entries(those).map(([name, each]) => ({
      ...{ name, place },
      moves: isMap(each) ? each.moves : undefined,
    }))
  })
  const mix = document[MIX]
  return [...all, { name: MIX, place: MIX, moves: isMap(mix) ? mix.moves : undefined }]
}

/**
 * What a name means that stands on `own`. One that says whose it is has said
 * more than it needs, and one of something else belongs there.
 */
function readOwn(
  own: Movable,
  control: string,
  path: string,
  {
    movables,
    movers,
    known,
  }: Pick<LongMovesContext, 'movables' | 'known'> & { readonly movers: readonly Mover[] },
  reader: FieldReader,
): MoveTarget | undefined {
  const isDevice = own.devices.some((each) => each && control.startsWith(`${each.deviceId}.`))
  const [whose] = isDevice
    ? []
    : movables
        .map(({ name }) => name)
        .filter((name) => control.startsWith(`${name}.`))
        .sort((a, b) => b.length - a.length)
  if (whose === undefined) return readTargetIn(own, control, path, known, reader, '', movables)
  const rest = control.slice(whose.length + 1)
  if (whose === own.name) {
    const target = readTargetIn(own, rest, path, known, reader, '', movables)
    if (target) {
      reader.mended(
        path,
        `${quoted(rest)} is enough here, where everything that moves is of ${whose}`,
      )
    }
    return target
  }
  const place = movers.find(({ name }) => name === whose)?.place ?? 'parts'
  const moves = `{"moves": {${quoted(rest)}: …}}`
  const there = place === MIX ? `"${MIX}": ${moves}` : `"${place}": {${quoted(whose)}: ${moves}}`
  reader.wrong(path, `is of ${whose}, and stands there, as in ${there}, or in a section`)
  return undefined
}
