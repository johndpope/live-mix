// What two versions of a piece write of a pedal, of how much louder harder is
// and of what moves. A report has little of these, and a figure shows at the
// most that one of them is another, so the documents are read. Both of them
// could be made, so nothing is told here of what is wrong in one.

import { canonicalJson, type JsonObject, type JsonValue } from '../../core/json'
import { FieldReader } from '../fields'
import { plainName } from '../names'
import { MIX } from '../piece/format'
import { curveMeant, inOurWords, inPairs, isMap } from '../piece/moving-words'
import { type Pedalling, readPedal } from '../piece/pedal'
import { readRange } from '../piece/range'
import { amount, quoted } from '../say'
import { movedBy, partIn, sectionIn } from './document'
import { mapIn } from './heard'
import { listedShort } from './say'
import { type PieceReport } from './types'

/** What is said of what only the first of two has, and of what only the second has. */
export type Pair = readonly [first: string, second: string]

/** The words for what two versions write. */
export interface WrittenWords {
  /** What stands before that which the first has. */
  readonly there: string
  readonly pedals: Pair
  readonly moves: Pair
}

/** Two versions of a piece, with the parts that both have and the sections that both play. */
export interface Versions {
  readonly documents: readonly [before: JsonObject, after: JsonObject]
  /** What the report of each has of it. */
  readonly pieces: readonly [before: PieceReport, after: PieceReport]
  readonly parts: readonly string[]
  readonly sections: readonly string[]
}

/** The most that are named of one kind. */
const MOST = 6
/** How a move goes that says nothing of it. */
const STRAIGHT = 'straight'

/** What the second of two versions writes otherwise, in words, and the parts that are heard otherwise for it. */
export function writtenApart(
  versions: Versions,
  { there, pedals, moves }: WrittenWords,
): { readonly said: readonly string[]; readonly touched: ReadonlySet<string> } {
  const { documents, parts, sections } = versions
  const foot = apart(versions, pedalsIn)
  const moved = apart(versions, movesIn)
  const ranges = parts.flatMap((part) => {
    const [was, is] = documents.map((document) => rangeIn(document, part))
    return was === is ? [] : [{ of: part, said: `${quoted(part)} ${is} (${there} ${was})` }]
  })
  const told = (before: string, some: readonly string[]): string[] =>
    some.length > 0 ? [`${before} ${listedShort(some, MOST)}`] : []
  const all = [foot, moved].flatMap(({ first, second, other }) => [...first, ...second, ...other])
  const changed = new Set([...all, ...ranges].map(({ of }) => of))
  const isTouched = (part: string): boolean => {
    const groups = documents.map((document) => partIn(document, part).group)
    return [part, ...groups].some((name) => typeof name === 'string' && changed.has(name))
  }
  return {
    said: [
      ...told(`${pedals[0]} for`, placed(foot.first, sections)),
      ...told(`${pedals[1]} for`, placed(foot.second, sections)),
      ...told('another pedal for', placed(foot.other, sections)),
      ...told(
        'from pp to ff:',
        ranges.map(({ said }) => said),
      ),
      ...told(`${moves[1]}:`, placed(moved.second)),
      ...told(`${moves[0]}:`, placed(moved.first)),
      ...told('moves in another way:', placed(moved.other)),
    ],
    touched: new Set(parts.filter(isTouched)),
  }
}

/** A pedal or a move, as one version writes it for one place. */
interface Written {
  /** What tells it from the others: what it is of, and where. */
  readonly key: string
  /** `keys`, or `pad.level`. */
  readonly name: string
  /** The part, the group, the space or the mix that it is of. */
  readonly of: string
  /** The section that it is in. Absent where it goes over the whole piece. */
  readonly section?: string
  /** All that it says, the same for two that say the same in other words. */
  readonly says: string
  /** What comes of it, where its report has that. Two that come to the same are one, whatever they say. */
  readonly comes?: string
  /** How it goes from one value to the next, for what moves. */
  readonly how?: string
}

/** What only the first version writes, what only the second does, and what that writes in another way. */
function apart(
  versions: Versions,
  read: (versions: Versions, which: 0 | 1) => readonly Written[],
): Readonly<Record<'first' | 'second' | 'other', readonly Written[]>> {
  const [was, is] = ([0, 1] as const).map(
    (which) => new Map(read(versions, which).map((its) => [its.key, its])),
  )
  const without = (all: typeof was, those: typeof was): Written[] =>
    [...all.values()].filter(({ key }) => !those.has(key))
  const plain = (its: Written): Written => ({ ...its, how: undefined })
  return {
    first: without(was, is).map(plain),
    second: without(is, was).map((its) => (its.how === STRAIGHT ? plain(its) : its)),
    other: [...is.values()].flatMap((its) => {
      const old = was.get(its.key)
      if (!old || old.says === its.says) return []
      if (old.comes !== undefined && old.comes === its.comes) return []
      return [old.how === its.how ? plain(its) : its]
    }),
  }
}

/**
 * Each of them once, with how it goes and where that is, as in `"pad.level" (in
 * waves, in A and B)`. Of one that is in all of `sections` no place is named.
 */
function placed(some: readonly Written[], sections?: readonly string[]): string[] {
  const alike = new Map<string, Written[]>()
  for (const its of some) {
    const { name, how = '', section } = its
    const key = JSON.stringify([name, how, section === undefined])
    alike.set(key, [...(alike.get(key) ?? []), its])
  }
  return [...alike.values()].map((its) => {
    const [{ name, how, section }] = its
    const within = its.flatMap((each) => each.section ?? [])
    const where = section === undefined ? 'over the whole piece' : `in ${listedShort(within, MOST)}`
    const more = [how, within.length === sections?.length ? undefined : where]
    const said = more.filter((each) => each !== undefined).join(', ')
    return `${quoted(name)}${said === '' ? '' : ` (${said})`}`
  })
}

// --- What one version says ---------------------------------------------------------------

/** How much louder a part is where it is played harder. */
function rangeIn(document: JsonObject, part: string): string {
  const range = readRange(partIn(document, part), '', new FieldReader())
  return range ? `${amount(range.db)} dB` : 'as it comes'
}

/**
 * The pedal of each part in each section: as that says it, or else as the part
 * does. Once a bar and with the harmony are one where the harmony changes once
 * a bar, so it is told by where it comes up as well.
 */
function pedalsIn({ documents, pieces, parts, sections }: Versions, which: 0 | 1): Written[] {
  const document = documents[which]
  const own = sections.map((name) => [name, mapIn(sectionIn(document, name), 'pedal')] as const)
  return parts.flatMap((part) => {
    const rows = pieces[which].parts.find(({ name }) => name === part)?.pedal
    return own.flatMap(([section, pedals]) => {
      const value = Object.hasOwn(pedals, part) ? pedals[part] : partIn(document, part).pedal
      const read = readPedal(value, '', undefined, new FieldReader())
      if (!read || read.change === 'off') return []
      const row = rows?.find((each) => each.section === section)
      const key = JSON.stringify([part, section])
      return [
        {
          ...{ key, section, name: part, of: part, says: JSON.stringify(read) },
          comes: rows && comesOf(read, row?.changes),
        },
      ]
    })
  })
}

/** What comes of a pedal in a section, from the beats on which it comes up there. A part that rests there has none. */
function comesOf({ change, depth }: Pedalling, ups?: readonly number[]): string | undefined {
  const marks = typeof change === 'object' ? change : undefined
  // A foot that goes by a rule stays off the pedal for as long as nothing is played.
  if (!ups) return marks || change === 'down' ? undefined : 'up'
  // Between two of them it is as far down as it goes, but for marks that say another depth.
  const isEven = !marks || marks.every((mark) => mark.lifts && mark.depth === depth)
  return isEven ? JSON.stringify([depth, ups]) : undefined
}

/** What moves over the whole piece and in each section, but for the parts that only one version has. */
function movesIn({ documents, parts, sections }: Versions, which: 0 | 1): Written[] {
  const document = documents[which]
  const movers = [
    ...['parts', 'groups', 'spaces'].flatMap((field) => Object.entries(mapIn(document, field))),
    ...Object.entries({ [MIX]: mapIn(document, MIX) }),
  ]
  const long = movers.flatMap(([of, its]) =>
    Object.entries(mapIn(its, 'moves')).map(([control, value]) => {
      // It may say whose it is, which is clear from where it stands.
      const name = control.startsWith(`${of}.`) ? control : `${of}.${control}`
      return { of, name, section: undefined, value }
    }),
  )
  const own = sections.flatMap((section) =>
    Object.entries(mapIn(sectionIn(document, section), 'moves')).map(([name, value]) => {
      return { of: movedBy(document, name) ?? name, name, section, value }
    }),
  )
  const all = mapIn(document, 'parts')
  return [...long, ...own]
    .filter(({ of }) => parts.includes(of) || !Object.hasOwn(all, of))
    .map(({ value, ...its }) => {
      // One control can be spelled in more than one way.
      const key = JSON.stringify([its.section ?? null, plainName(its.name)])
      return { ...its, ...wayOf(value), key }
    })
}

/** What a move says, and how it goes from one value to the next. */
function wayOf(value: JsonValue): Pick<Written, 'says' | 'how'> {
  // What moves and in which meter is another thing: both versions are read alike.
  const usual = { beatsPerBar: 4, isEven: true }
  const read = isMap(value) ? inOurWords(value, '', usual, new FieldReader()) : undefined
  const { fields = { values: value }, isLfo = false } = read ?? {}
  const { values = [], curve = STRAIGHT, phase = 0, fade = 0, ...others } = fields
  // Each value with its beat, where it has one, and the curve from there to the next.
  const points = [inPairs(values)].flat().map((point: unknown) => {
    const [beat, to, by] = Array.isArray(point) ? (point as unknown[]) : [null, point]
    return [beat, to, by === undefined ? curve : curveMeant(by, usual.isEven).curve]
  })
  const bent = points.slice(0, -1).filter(([, , by]) => by !== STRAIGHT)
  const isInSteps = bent.length > 0 && bent.every(([, , by]) => by === 'steps')
  const says = { ...others, points, curve, phase, fade }
  return {
    says: JSON.stringify(canonicalJson(says as JsonObject)),
    how: isLfo ? 'in waves' : isInSteps ? 'in steps' : bent.length > 0 ? 'on a curve' : STRAIGHT,
  }
}
