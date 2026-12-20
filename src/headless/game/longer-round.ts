// The change to a piece after which a game can play it for long: it goes round in a minute or
// more, and it can be left in time. Nothing is made up for it. A section that is too long is
// cut at its bar lines, and what is new is a section in which one part is out. The change is
// made here and read before anybody is told of it, so that one which is told can be sent.

import { type JsonObject, type JsonValue } from '../../core/json'
import { MOST_PHRASES } from '../../game/bank-music'
import { isMap } from '../../game/bank-reader'
import { stops } from '../issues'
import { changePiece, type Piece } from '../piece'
import { type Section } from '../piece/format'
import { rowOf } from './comes-again'
import { phraseLengths } from './phrases'
import { type WrittenPiece } from './thing'

/** How long a round is to be, in seconds. */
const A_MINUTE = 60
/** Music can be left where a section ends, and one that lasts longer than this is left late, in seconds. */
export const LATE = 8
/** A section is cut into no shorter ones, in seconds: they are phrases, and no single beats. */
const SHORTEST = 3
/** The order in which rounds have a part out, and none in every other one. No shorter row of them comes again in so many. */
const OUT = [0, 1, 0, 2, 0, 1, 0, 3, 0, 1, 0, 2, 0, 1, 0, 4]
/** From how long on a change is not told, in characters: it is the piece written out once more. */
const LONGEST = 1500

/** What of a section can be taken over by its parts as it stands. What moves over all of it cannot. */
const STAYS = ['bars', 'tempo', 'meter', 'key', 'chords', 'play']

/** What there is to mend: a round that is over soon, sections that are too long, or both. */
export interface Wanted {
  readonly isShort: boolean
  readonly isLate: boolean
}

/** The change, or nothing where it takes somebody who knows what the piece is to say. */
export async function longerRound(
  { document, piece, read }: WrittenPiece,
  { isShort, isLate }: Wanted,
): Promise<JsonObject | undefined> {
  const names = piece.form.map(({ name }) => name)
  const taken = new Set(Object.keys(mapOf(document.sections)))
  const cuts = isLate ? cutIn(piece, mapOf(document.sections), taken) : new Map<string, Cut>()
  if (!cuts) return undefined
  const cutInto = (name: string): readonly string[] => cuts.get(name)?.names ?? [name]
  const row = rowOf(phraseLengths(piece))
  const added = isShort ? roundsOf(piece, row, cutInto, taken) : { sections: {}, form: names }
  if (!added) return undefined
  const change: JsonObject = {
    sections: {
      ...Object.fromEntries([...cuts.values()].flatMap(({ sections }) => Object.entries(sections))),
      ...added.sections,
    },
    form: formText(isShort ? added.form : names.flatMap(cutInto)),
  }
  if (added.form.length > MOST_PHRASES || JSON.stringify(change).length > LONGEST) return undefined
  const { document: changed, issues } = changePiece(document, change)
  const after = stops(issues) ? undefined : await read(changed)
  const cut = piece.form.slice(0, row.length)
  const isSame =
    after &&
    notesOf(after.form.slice(0, cut.flatMap((each) => cutInto(each.name)).length)) === notesOf(cut)
  return isSame ? change : undefined
}

/**
 * Every note of some sections in a row, with the beat it comes on, its length and its strength.
 * Cut at its bar lines a piece has the same ones, unless a note took its length from one before.
 */
function notesOf(form: readonly Section[]): string {
  let from = 0
  const notes: string[] = []
  for (const { bars, beatsPerBar, lines } of form) {
    for (const [part, its] of lines) {
      for (const line of its) {
        if (line.kind !== 'notes') continue
        for (const { beat, beats, note, velocity } of line.notes)
          notes.push(`${part} ${(from + beat).toFixed(3)} ${beats.toFixed(3)} ${note} ${velocity}`)
      }
    }
    from += bars * beatsPerBar
  }
  return notes.sort().join()
}

/** Names that hold a space are told apart by a list alone. */
const formText = (form: readonly string[]): JsonValue =>
  form.some((name) => /\s/.test(name)) ? [...form] : form.join(' ')

/** `calm2` for `calm`, or the next number that no section has. */
function nameLike(name: string, taken: Set<string>): string {
  let turn = 2
  while (taken.has(`${name}${turn}`)) turn += 1
  taken.add(`${name}${turn}`)
  return `${name}${turn}`
}

const mapOf = (value: JsonValue | undefined): JsonObject => (isMap(value) ? value : {})

// --- Further rounds --------------------------------------------------------------------------

/** The row as often as it takes, with one part out of one of its sections in every other round. */
function roundsOf(
  { parts, form }: Piece,
  row: readonly { readonly section?: string; readonly seconds: number }[],
  cutInto: (name: string) => readonly string[],
  taken: Set<string>,
): { readonly sections: JsonObject; readonly form: string[] } | undefined {
  const whole = row.flatMap(({ section = '' }) => cutInto(section))
  const seconds = row.reduce((sum, each) => sum + each.seconds, 0)
  const order = OUT.slice(0, Math.ceil(A_MINUTE / seconds))
  if (order.length * seconds < A_MINUTE) return undefined
  // The tune is the first to rest: what is under it can stand alone, and it is heard again when it comes back.
  const isTune = (name: string): boolean =>
    parts.some((part) => part.name === name && (part.role === 'lead' || part.role === 'voice'))
  const resting = row.map((_, index) => {
    const names = [...form[index].lines.keys()]
    const some = [...names.filter(isTune), ...names.filter((name) => !isTune(name))]
    return some
      .filter((part) => goesOnWithout(part, form[index]))
      .map((part) => ({ part, section: form[index].name }))
  })
  // From the last section on, so that a round begins as it always did.
  const ways = [0, 1, 2, 3].flatMap((turn) =>
    [...resting].reverse().flatMap((its) => its[turn] ?? []),
  )
  const outs = ways
    .filter(({ part, section }, i) =>
      ways.slice(0, i).every((each) => each.part !== part || each.section !== section),
    )
    .slice(0, Math.max(...order))
  if (outs.length < Math.max(...order)) return undefined
  const sections: Record<string, JsonObject> = {}
  const rounds = outs.map(({ part, section }) => {
    // Every part of a section that was cut has it out, or else it is out for a bar or two.
    const others = new Map(
      cutInto(section).map((name) => {
        const other = nameLike(section, taken)
        sections[other] = { like: name, play: { [part]: 'off' } }
        return [name, other] as const
      }),
    )
    return whole.map((name) => others.get(name) ?? name)
  })
  return { sections, form: order.flatMap((turn) => [whole, ...rounds][turn]) }
}

/** Whether something is still played in each bar of a section that had something in it, once one part is out. */
function goesOnWithout(part: string, { bars, beatsPerBar, lines }: Section): boolean {
  const isPlayed = (bar: number, out?: string): boolean =>
    [...lines].some(
      ([name, its]) =>
        name !== out &&
        its.some(
          (line) =>
            line.kind !== 'notes' ||
            line.notes.some(
              ({ beat, beats }) =>
                beat < (bar + 1) * beatsPerBar && beat + beats > bar * beatsPerBar,
            ),
        ),
    )
  return Array.from({ length: bars }, (_, bar) => bar).every(
    (bar) => isPlayed(bar, part) || !isPlayed(bar),
  )
}

// --- Shorter sections ------------------------------------------------------------------------

/** How one is cut: how many bars it has, into how many parts, and how many steps a bar has where nothing else is said. */
interface Into {
  readonly bars: number
  readonly into: number
  readonly steps: number
}

/** What becomes of one section: its parts, in their order. */
interface Cut {
  readonly names: readonly string[]
  readonly sections: JsonObject
}

/** Each section that is too long, cut into parts as long as each other, or nothing where one cannot be. */
function cutIn(
  piece: Piece,
  written: JsonObject,
  taken: Set<string>,
): Map<string, Cut> | undefined {
  const cuts = new Map<string, Cut>()
  const lengths = phraseLengths(piece)
  for (const [index, { name, bars, beatsPerBar, lines }] of piece.form.entries()) {
    const { seconds } = lengths[index]
    if (seconds <= LATE || cuts.has(name)) continue
    let into = Math.ceil(seconds / LATE)
    while (into < bars && bars % into !== 0) into += 1
    const its = whole(written, name)
    // A recording that is let run would begin again with each part.
    const isRun = [...lines.values()].flat().some(({ kind }) => kind === 'hold' || kind === 'cut')
    if (!its || isRun || bars % into !== 0 || seconds / into < SHORTEST) return undefined
    const pieces = cutUp(its, { bars, into, steps: 4 * beatsPerBar })
    if (!pieces) return undefined
    const names = pieces.map((_, i) => (i === 0 ? name : nameLike(name, taken)))
    cuts.set(name, {
      names,
      sections: Object.fromEntries(pieces.map((each, i) => [names[i], each])),
    })
  }
  // One that stays whole and is like one that is cut would be cut with it, and lose what it plays.
  const isLeft = Object.entries(written).some(([name, its]) => {
    const { like } = mapOf(its)
    return !cuts.has(name) && typeof like === 'string' && cuts.has(like)
  })
  return isLeft ? undefined : cuts
}

/** A section with all that it takes over from the one it is like. */
function whole(sections: JsonObject, name: string): JsonObject | undefined {
  const { like, ...own } = mapOf(sections[name])
  const from = typeof like === 'string' ? whole(sections, like) : {}
  if (!from || !Object.keys(own).every((key) => STAYS.includes(key))) return undefined
  return { ...from, ...own, play: { ...mapOf(from.play), ...mapOf(own.play) } }
}

function cutUp(
  { play = {}, chords, tempo, ...its }: JsonObject,
  how: Into,
): JsonObject[] | undefined {
  const { bars, into } = how
  if (typeof tempo === 'object') return undefined
  const inChords = chords === undefined ? [] : cutText(chords, how)
  const parts = Object.entries(mapOf(play)).map(
    ([part, value]) => [part, cutPlay(value, how)] as const,
  )
  if (!inChords || parts.some(([, each]) => each === undefined)) return undefined
  return Array.from({ length: into }, (_, i): JsonObject => ({
    ...its,
    ...(tempo !== undefined && { tempo }),
    bars: bars / into,
    ...(chords !== undefined && { chords: inChords[i] }),
    play: Object.fromEntries(parts.map(([part, each]) => [part, each?.[i] ?? null])),
  }))
}

/** What a part plays, cut: notes and rows of steps by their bars, and a way to follow the chords as it stands. */
function cutPlay(value: JsonValue, how: Into): JsonValue[] | undefined {
  const { into } = how
  const same = (): JsonValue[] => Array.from({ length: into }, () => value)
  if (typeof value === 'string') return /^\w*$/.test(value) ? same() : cutText(value, how)
  if (!isMap(value)) return undefined
  const { notes, steps, follow, ...others } = value
  if (Object.values(others).some((each) => typeof each === 'object')) return undefined
  if (follow !== undefined && notes === undefined && steps === undefined) return same()
  if (typeof notes === 'string' && steps === undefined && follow === undefined) {
    return cutText(notes, how)?.map((each) => ({ ...others, notes: each }))
  }
  if (!isMap(steps) || notes !== undefined || follow !== undefined) return undefined
  const inSteps =
    typeof others.step === 'number' ? { ...how, steps: how.steps / (4 * others.step) } : how
  const rows = Object.entries(steps).map(([row, signs]) => [row, cutText(signs, inSteps)] as const)
  if (rows.some(([, each]) => each === undefined)) return undefined
  return Array.from({ length: into }, (_, i) => ({
    ...others,
    steps: Object.fromEntries(rows.map(([row, each]) => [row, each?.[i] ?? ''])),
  }))
}

/** A text of bars, cut. One that is no longer than a part of the section is played in each of them. */
function cutText(text: JsonValue, { bars, into, steps }: Into): string[] | undefined {
  if (typeof text !== 'string') return undefined
  const isRow = /^[xXo.\s]+$/.test(text)
  const [its, between, count] = isRow
    ? [text.trim().split(/\s+/), ' ', text.replace(/\s/g, '').length / steps]
    : [text.split('|').map((each) => each.trim()), ' | ', text.split('|').length]
  if (count < 1 || (bars / into) % count === 0) return Array.from({ length: into }, () => text)
  if (count !== bars || its.length % into !== 0) return undefined
  const some = its.length / into
  const parts = Array.from({ length: into }, (_, i) =>
    its.slice(i * some, (i + 1) * some).join(between),
  )
  // What is tied over a line, or stands in brackets around one, is not to be cut there.
  return parts.some((part) => /^~|~$/.test(part) || !isBalanced(part)) ? undefined : parts
}

function isBalanced(text: string): boolean {
  let open = 0
  for (const sign of text) {
    if ('([{'.includes(sign)) open += 1
    if (')]}'.includes(sign)) open -= 1
    if (open < 0) return false
  }
  return open === 0
}
