// The change to a piece after which a game can play it for long: it goes round in a minute or
// more, and it can be left in time. Nothing is made up for it. A section that is too long is
// cut at its bar lines, and what is new is a section in which one part is out. The change is
// made here and read before anybody is told of it, so that one which is told can be sent.
//
// A piece of a few seconds would be the same few bars all through such a minute, and that
// would only hide how little there is. It gets places for sections that somebody writes.

import { type JsonObject, type JsonValue } from '../../core/json'
import { MOST_PHRASES } from '../../game/bank-music'
import { isMap } from '../../game/bank-reader'
import { stops } from '../issues'
import { changePiece, type Piece } from '../piece'
import { type Section } from '../piece/format'
import { comesAgainAfter, firstRound, lastsOnce } from './comes-again'
import { phraseLengths } from './phrases'
import { type WrittenPiece } from './thing'

/** How long a round is to be, in seconds. */
const A_MINUTE = 60
/** Music in which nothing new comes for longer than this is told of, in seconds: half of that. */
export const SHORT_ROUND = A_MINUTE / 2
/**
 * What is there makes a minute by itself where its sections last this long, each of them once, in
 * seconds: three times, and the second time not quite the same. Less is little in any form.
 */
export const ENOUGH = A_MINUTE / 3
/** Music can be left where a section ends, and one that lasts longer than this is left late, in seconds. */
export const LATE = 8
/** A section is cut into no shorter ones, in seconds: they are phrases, and no single beats. */
const SHORTEST = 3
/** Sections that are to be written: so many at the most, and of no fewer seconds. */
const MOST_NEW = 6
const LEAST_SECONDS = 5
/** What stands in a change for a section that is still to be written. */
export const BLANK = '{…}'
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
  const its = inSections({ document, piece }, isLate)
  if (!its) return undefined
  const { cuts, cutInto, taken } = its
  const row = firstRound(phraseLengths(piece))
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
  if (!after || (isShort && comesAgainAfter(phraseLengths(after)) < SHORT_ROUND)) return undefined
  const cut = piece.form.slice(0, row.length)
  const count = cut.flatMap((each) => cutInto(each.name)).length
  return notesOf(after.form.slice(0, count)) === notesOf(cut) ? change : undefined
}

/** What somebody has to write so that something new comes for a minute: how many sections, of about how many seconds. */
export interface Unwritten {
  readonly count: number
  readonly seconds: number
  /** The change with a place for each of them. Absent where what is there has to be cut by hand before that. */
  readonly change?: JsonObject
}

/** One new section after what is there, and each further one after something that is known by then. */
export async function roomForMore(written: WrittenPiece, isLate: boolean): Promise<Unwritten> {
  const { document, piece } = written
  const row = firstRound(phraseLengths(piece))
  const names = row.map(({ section = '' }) => section)
  const round = comesAgainAfter(row)
  const each = round / row.length
  const seconds = Math.min(LATE, Math.max(LEAST_SECONDS, Math.round(each)))
  // As many as make a minute with what comes between them, and half a minute of their own with what is there.
  const count = Math.min(
    MOST_NEW,
    Math.max(
      Math.ceil((A_MINUTE - round + each) / (seconds + each)),
      Math.ceil((SHORT_ROUND - lastsOnce(row)) / seconds),
    ),
  )
  const cut = isLate ? await longerRound(written, { isShort: false, isLate }) : {}
  const its = cut && inSections({ document, piece }, isLate)
  if (!its) return { count, seconds }
  const known = [...new Set(names)]
  const taken = new Set([...its.taken].map((name) => name.toUpperCase()))
  const added = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter((name) => !taken.has(name)).slice(0, count)
  const form = [
    ...names,
    ...added.flatMap((name, i) => (i === 0 ? [name] : [known[(i - 1) % known.length], name])),
  ]
  return {
    ...{ count, seconds },
    change: {
      sections: {
        ...mapOf(cut?.sections),
        ...Object.fromEntries(added.map((name) => [name, BLANK])),
      },
      form: formText(form.flatMap(its.cutInto)),
    },
  }
}

/** What the sections of a piece are cut into, and the names that are taken after that. Nothing where one that is too long cannot be cut. */
function inSections(
  { document, piece }: Pick<WrittenPiece, 'document' | 'piece'>,
  isLate: boolean,
):
  | {
      readonly cuts: ReadonlyMap<string, Cut>
      readonly cutInto: (name: string) => readonly string[]
      readonly taken: Set<string>
    }
  | undefined {
  const written = mapOf(document.sections)
  const taken = new Set(Object.keys(written))
  const cuts = isLate ? cutIn(piece, written, taken) : new Map<string, Cut>()
  return cuts && { cuts, cutInto: (name) => cuts.get(name)?.names ?? [name], taken }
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

/** What is there three times, with one part out of one of its sections in the second round. */
function roundsOf(
  { parts, form }: Piece,
  row: readonly { readonly section?: string }[],
  cutInto: (name: string) => readonly string[],
  taken: Set<string>,
): { readonly sections: JsonObject; readonly form: string[] } | undefined {
  // The tune is the first to rest: what is under it can stand alone, and it is heard again when it comes back.
  const isTune = (name: string): boolean =>
    parts.some((part) => part.name === name && (part.role === 'lead' || part.role === 'voice'))
  const resting = row.flatMap((_, index) => {
    const names = [...form[index].lines.keys()]
    const some = [...names.filter(isTune), ...names.filter((name) => !isTune(name))]
    const part = some.find((name) => goesOnWithout(name, form[index]))
    return part === undefined ? [] : [{ part, section: form[index].name }]
  })
  // The last section, so that a round begins as it always did.
  const rest = resting.at(-1)
  if (!rest) return undefined
  const { part, section } = rest
  // Every part of a section that was cut has it out, or else it is out for a bar or two.
  const others = new Map(cutInto(section).map((name) => [name, nameLike(section, taken)] as const))
  const whole = row.flatMap(({ section: name = '' }) => cutInto(name))
  return {
    sections: Object.fromEntries(
      [...others].map(([name, other]) => [other, { like: name, play: { [part]: 'off' } }]),
    ),
    form: [...whole, ...whole.map((name) => others.get(name) ?? name), ...whole],
  }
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
    // A recording that is let run would begin again with each part. What an instrument holds goes on.
    const isRun = piece.parts.some(
      ({ name: part, sound: { plays } }) =>
        plays.kind === 'recording' &&
        lines.get(part)?.some(({ kind }) => kind === 'hold' || kind === 'cut'),
    )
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

/** What a part plays, cut: notes and rows of steps by their bars, and what it holds or follows as it stands. */
function cutPlay(value: JsonValue, how: Into): JsonValue[] | undefined {
  const { into } = how
  const same = (): JsonValue[] => Array.from({ length: into }, () => value)
  if (typeof value === 'string') return /^\w*$/.test(value) ? same() : cutText(value, how)
  if (!isMap(value)) return undefined
  if (value.hold !== undefined) return same()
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
