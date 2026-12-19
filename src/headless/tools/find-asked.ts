// What a call of find_sounds asks for: how its fields are read, what in it cannot go together,
// and which folder, sound and piece its names mean.

import { readWords } from '../../library/names'
import { type LibraryEntry } from '../../library/types'
import { listed } from '../names'
import { idAndName, quoted } from '../say'
import { LIMITS } from './find-limits'
import { type ToolLibrary } from './library'
import { canBeOwn, type Look, type SoundKind, WELL } from './look'
import { entryNamed } from './named'
import { noPlace, placeNamed } from './packs'
import { type Rejected } from './rejected'
import { pieceNamed } from './say-entry'
import { withoutItsName } from './sound-names'

/** What a call asks for. */
export interface Asked {
  readonly text?: string
  readonly kind?: SoundKind
  readonly from?: 'library' | 'built-in' | 'made'
  readonly in?: string
  readonly tempo?: number
  readonly key?: string
  readonly seconds?: readonly [least: number, most: number]
  readonly like?: string
  readonly limit?: number
}

/** A call as it is sent, with its length in a list or as one number. */
export type Sent = Omit<Asked, 'seconds'> & { readonly seconds?: unknown }

/** What the names in a call mean. */
export type Named = Pick<Look, 'piece' | 'within' | 'like'>

/** How many are told of in a suggestion. */
const NEAREST = 3

const isLength = (value: unknown): value is number => typeof value === 'number' && value >= 0

const NUMBER = String.raw`(\d*\.?\d+) ?(?:s|secs?|seconds?)?`
/** A length written out: "about 2 seconds", "1-3 s", and the list as it stands. "Under 3" and "1:30" are none. */
const WRITTEN = [
  new RegExp(`^(?:about |~ ?)?${NUMBER}$`, 'i'),
  new RegExp(`^${NUMBER} ?(?:-|–|to|, ) ?${NUMBER}$`, 'i'),
  /^\[ ?(\d*\.?\d+) ?, ?(\d*\.?\d+) ?\]$/,
]
/** The numbers of a length that is a text, or none where it says anything else. */
const numbersOf = (text: string): number[] =>
  WRITTEN.flatMap((length) => length.exec(text.trim())?.slice(1).map(Number) ?? [])

/**
 * The least and the most that a sound may last, or what is wrong with them. One number is
 * about that long, from three quarters of it to four thirds.
 */
export function lengthIn(sent: unknown): NonNullable<Asked['seconds']> | string {
  // A field that can be of two types says none, and some clients then send it as a text.
  const told: unknown = typeof sent === 'string' ? numbersOf(sent) : sent
  const given: readonly unknown[] = Array.isArray(told) ? told : [told]
  const [least, most, ...others] = given
  if (isLength(least) && given.length === 1) return [(least * 3) / 4, (least * 4) / 3]
  if (isLength(least) && isLength(most) && least <= most && others.length === 0) {
    return [least, most]
  }
  return '"seconds" is the least and then the most, as [0.5, 4], or one number for about that long.'
}

/** What in a call is said of a person's own sounds alone, and of what comes with the package alone. */
export const ofLibrary = ({ in: folder, like, from }: Asked): string[] => [
  ...(folder === undefined ? [] : ['"in"']),
  ...(like === undefined ? [] : ['"like"']),
  ...(from === 'library' ? ['"from": "library"'] : []),
]
const ofBank = ({ kind, from }: Asked): string[] => [
  ...(kind === undefined || canBeOwn(kind) ? [] : [`"kind": "${kind}"`]),
  ...(from === 'built-in' ? ['"from": "built-in"'] : []),
]

export const lookOf = (asked: Asked, { piece, within, like }: Named): Look => ({
  where:
    ofLibrary(asked).length > 0 ? 'library' : ofBank(asked).length > 0 ? 'built-in' : undefined,
  ...{ text: asked.text, kind: asked.kind, seconds: asked.seconds, piece, like },
  ...(asked.in !== undefined && { within }),
  limit: asked.limit ?? LIMITS.usual,
})

/** What says nothing of something that was made here. */
export const NOT_OF_MADE = ['in', 'like', 'kind', 'seconds', 'tempo', 'key'] as const

/** What stands in the way of looking at all. */
export function wrongWith(asked: Asked, library: ToolLibrary | undefined): string | undefined {
  if (asked.from === 'made') {
    const others = NOT_OF_MADE.filter((name) => asked[name] !== undefined).map(quoted)
    return others.length === 0
      ? undefined
      : `${listed(others)} ${others.length === 1 ? 'does' : 'do'} not go with "from": "made". What was made here is looked for by "text" alone, the words of its title and its tags.`
  }
  const [own, bank] = [ofLibrary(asked), ofBank(asked)]
  if (own.length > 0 && bank.length > 0) {
    return `${listed(own)} ${own.length === 1 ? 'looks' : 'look'} among the person's own sounds, and ${listed(bank)} only in what comes with Live Mix. Leave one of them out.`
  }
  if (own.length > 0 && !library) {
    return `There is no library of a person's own sounds here. Without ${listed(own)} it looks through what comes with Live Mix.`
  }
  if (asked.like?.trim() === '') {
    return '"like" is empty. It is the id or the name of a sound in the library, as this tool gives it.'
  }
  if (Object.entries(asked).every(([name, value]) => name === 'limit' || value === undefined)) {
    return 'Say what to look for: "text" in ordinary words, a "kind", or both. sound_folders tells what there is in the library.'
  }
  return undefined
}

/** Reads the names in a call, or says what is wrong with one of them. */
export async function namedIn(
  asked: Asked,
  library: ToolLibrary | undefined,
  rejected: Rejected,
): Promise<Named | string> {
  const told = pieceNamed(asked)
  if (typeof told === 'string') return told
  const words = readWords(asked.text ?? '')
  const bpm = told.bpm ?? words.tempo ?? undefined
  const key = told.key ?? words.key ?? undefined
  const piece = (bpm ?? key) === undefined ? undefined : { bpm, key }
  if (!library) return { piece }

  const place = asked.in === undefined ? undefined : await placeNamed(library, asked.in)
  if (place && 'near' in place) return noPlace(asked.in ?? '', place.near)
  if (asked.like === undefined) return { piece, within: place?.within }
  const isOut = (entry: LibraryEntry): boolean => rejected.by(entry) !== undefined
  const like = await entryNamed(library, await withoutItsName(asked.like), isOut)
  if (like && 'entry' in like) return { piece, within: place?.within, like: like.entry }
  const { hits } = await library.search({ text: asked.like, limit: Infinity })
  const near = hits
    .filter(({ entry, meets }) => meets >= WELL && !isOut(entry))
    .slice(0, NEAREST)
    .map(({ entry }) => idAndName(entry))
  const what =
    near.length > 0
      ? `Was ${listed(near, 'or')} meant?`
      : 'With "text" in the place of "like" it is looked for by what it is.'
  return `The library has no sound ${quoted(asked.like)}. ${what}`
}
