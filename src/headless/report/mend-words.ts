// What there is to put right in the music of a bank, as numbered lines with the change to each.
// They stand where the problems of a sound do and are written like those, since that is what
// is answered. A rehearsal is changed by itself, and what is baked was in a bank somewhere.

import { type JsonObject } from '../../core/json'
import { listed } from '../names'
import { quoted } from '../say'
import { type ToMend } from './game'
import { listedShort } from './say'

/** How many are told at once. What is left is told again by the next answer. */
const IN_FULL = 4

/** Where the bank is that is to be changed. */
export interface OfBank {
  /** How many problems of the sound stand above them, which are numbered too. */
  readonly after?: number
  /** A rehearsal that was baked, by its name with no version: a change goes to the newest of them. */
  readonly rehearsal?: string
  /** The music of a bank that was sent whole to be baked. */
  readonly sent?: Readonly<Record<string, { readonly piece?: unknown }>>
}

/** The lines, with how what was changed comes into the bank after them. */
export function mendLines(all: readonly ToMend[], its: OfBank = {}): string[] {
  const { after = 0, rehearsal, sent } = its
  const told = all.slice(0, IN_FULL)
  const inFull = (change: JsonObject, { piece, tool }: ToMend): string =>
    piece ? inPiece(piece.name, change) : tool ? call(tool, change) : inBank(change, its)
  const lines = told.flatMap((each, index) => {
    const { said, change, piece, how } = each
    return [
      `${after + index + 1}. ${said}`,
      ...(change ? [`   change: ${inFull(change, each)}`] : []),
      ...(how
        ? [
            `   ${change || !piece ? how : `${how} That is a change to ${piece.name}, with make_music.`}`,
          ]
        : []),
    ]
  })
  const rest = all.slice(IN_FULL).map(({ said }) => said.slice(0, said.indexOf(': ')))
  const pieces = told.flatMap(({ piece }) => piece ?? [])
  return [
    ...lines,
    ...(rest.length > 0
      ? [`and ${rest.length} more, once these are answered: ${listedShort(rest, 8)}`]
      : []),
    ...(all.length === 0 || (pieces.length === 0 && !rehearsal && !sent)
      ? []
      : [nextSaid(pieces, { rehearsal, sent })]),
  ]
}

const call = (tool: string, args: JsonObject): string => `${tool} with ${JSON.stringify(args)}`

const inPiece = (from: string, change: JsonObject): string => call('make_music', { from, change })

const inBank = (change: JsonObject, { rehearsal, sent }: OfBank): string =>
  rehearsal !== undefined
    ? call('rehearse_game_audio', { from: rehearsal, change })
    : `${JSON.stringify(change)}${sent ? ' in the bank' : ''}`

/** The newest version of a piece goes by its name alone. */
const unpinned = (name: string): string => name.replace(/@[^@]*$/, '')

function nextSaid(
  pieces: readonly NonNullable<ToMend['piece']>[],
  { rehearsal, sent }: OfBank,
): string {
  if (sent) {
    const pinned = pieces.filter(({ of }) => String(sent[of]?.piece).includes('@'))
    const named = pinned.map(({ name }) => `${quoted(unpinned(name))} for ${quoted(name)}`)
    const newest =
      named.length === 0 ? '' : ` It says ${listed(named, 'and')} then, which is the newest.`
    return `Then bake the bank again.${newest}`
  }
  const music = Object.fromEntries(pieces.map(({ of, name }) => [of, { piece: unpinned(name) }]))
  const change = { music }
  if (rehearsal === undefined) {
    return `A piece that was changed is heard here once the bank has the new version: ${JSON.stringify(change)}.`
  }
  const first =
    pieces.length === 0
      ? ''
      : `The bank has the new versions once this is sent: ${inBank(change, { rehearsal })}. `
  return `${first}Then bake ${rehearsal} again.`
}
