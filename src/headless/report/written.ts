// What two versions of a piece write of what their parts play, of a pedal, of
// how much louder harder is and of what moves. A report has little of these, and
// a figure shows at the most that one of them is another, so the documents are
// read. Both of them could be made, so nothing is told here of what is wrong in
// one.

import { type JsonObject } from '../../core/json'
import { FieldReader } from '../fields'
import { MIX } from '../piece/format'
import { type Pedalling, readPedal } from '../piece/pedal'
import { quoted } from '../say'
import { movedBy, partIn, sectionIn } from './document'
import { mapIn } from './heard'
import { type OtherField } from './otherwise'
import { type Played, playedApart } from './rewritten'
import { listedShort } from './say'
import { moveKey, moveNamed, moveSays, rangeSays, STRAIGHT } from './says'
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

/** What the second of two versions writes otherwise in what both of them have. */
export interface WrittenApart {
  /** In words. */
  readonly said: readonly string[]
  /** The parts that play something else, or the same in another way. */
  readonly players: readonly string[]
  /** The parts, the groups and the spaces that the rest is told of. */
  readonly of: ReadonlySet<string>
  /** Whether that tells of a field which is another, or it says what it did in other words. */
  readonly isTold: (its: OtherField) => boolean
}

/** The most that are named of one kind. */
export const MOST = 6

export function writtenApart(
  versions: Versions,
  { there, pedals, moves }: WrittenWords,
): WrittenApart {
  const { documents, parts, sections } = versions
  const { played, motifs } = playedApart(documents, parts, sections)
  const foot = apart(versions, pedalsIn)
  const moved = apart(versions, movesIn)
  const ranges = parts.flatMap((part) => {
    const [was, is] = documents.map((document) => rangeSays(partIn(document, part)))
    return was === is ? [] : [{ of: part, said: `${quoted(part)} ${is} (${there} ${was})` }]
  })
  const told = (before: string, some: readonly string[]): string[] =>
    some.length > 0 ? [`${before} ${listedShort(some, MOST)}`] : []
  const all = [foot, moved].flatMap(({ first, second, other }) => [...first, ...second, ...other])
  const keys = new Set(all.flatMap(({ key, ofPart = key }) => [key, ofPart]))
  const isBoth = (kind: OtherField['kind'], of: string): boolean =>
    kind !== 'parts' || parts.includes(of)
  const players = [...played].flatMap(([part, its]) =>
    [...its.values()].some((how) => how !== 'same' && how !== 'rests') ? [part] : [],
  )
  return {
    said: [
      ...playing('others', 'something else', played),
      ...playing('strengths', 'harder or softer', played),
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
    players,
    of: new Set([...all, ...ranges].map(({ of }) => of)),
    isTold({ kind, of, field, each = '', only }) {
      const inSection = kind === 'sections'
      switch (field) {
        case 'play': {
          const how = played.get(each)?.get(of)
          const isSame = how === 'same' || how === 'rests'
          return how === 'others' || how === 'strengths' || (isSame && only === undefined)
        }
        case 'motifs':
          return motifs.has(each)
        case 'pedal':
          return keys.has(inSection ? keyOf(field, each, of) : keyOf(field, of))
        case 'moves':
          return inSection ? keys.has(keyOf(field, moveKey(each), of)) : isBoth(kind, of)
        default:
          return field === 'range' && isBoth(kind, of)
      }
    },
  }
}

/** The parts that play in this way, with where: once if that is the same for all, and not at all if it is wherever they play. */
function playing(
  how: Played,
  said: string,
  played: ReadonlyMap<string, ReadonlyMap<string, Played>>,
): string[] {
  const all = [...played].flatMap(([part, its]) => {
    const plays = [...its].filter(([, each]) => each !== 'rests')
    const within = plays.flatMap(([section, each]) => (each === how ? [section] : []))
    if (within.length === 0) return []
    const isAll = within.length === plays.length
    return [{ part, where: isAll ? '' : ` (in ${listedShort(within, MOST)})` }]
  })
  if (all.length === 0) return []
  const [{ where: first }] = all
  const isOne = all.every(({ where }) => where === first)
  const names = all.map(({ part, where }) => `${quoted(part)}${isOne ? '' : where}`)
  const play = all.length === 1 ? 'plays' : 'play'
  return [`${listedShort(names, MOST)} ${play} ${said}${isOne ? first : ''}`]
}

/** A pedal or a move, as one version writes it for one place. */
interface Written {
  /** What tells it from the others: what it is of, and where. */
  readonly key: string
  /** The key of the pedal that the part has over the whole piece, where the section has none of its own. */
  readonly ofPart?: string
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

const keyOf = (field: 'pedal' | 'moves', of: string, section?: string): string =>
  JSON.stringify([field, of, section ?? null])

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
      const isOwn = Object.hasOwn(pedals, part)
      const value = isOwn ? pedals[part] : partIn(document, part).pedal
      const read = readPedal(value, '', undefined, new FieldReader())
      if (!read || read.change === 'off') return []
      const row = rows?.find((each) => each.section === section)
      return [
        {
          ...{ key: keyOf('pedal', part, section), section, name: part, of: part },
          ...(!isOwn && { ofPart: keyOf('pedal', part) }),
          says: JSON.stringify(read),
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
      return { of, name: moveNamed(control, of), section: undefined, value }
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
      return { ...its, ...moveSays(value), key: keyOf('moves', moveKey(its.name), its.section) }
    })
}
