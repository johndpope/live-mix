// What there is to put right in the music of a bank, as numbered lines with the change to each.
// They stand where the problems of a sound do and are written like those, since that is what
// is answered. A rehearsal is changed by itself, and what is baked was in a bank somewhere.

import { type JsonObject } from '../../core/json'
import { type ToMend } from './game'
import { listedShort } from './say'

/** How many are told at once. What is left is told again by the next answer. */
const IN_FULL = 4

/** Where the bank is that is to be changed. */
export interface OfBank {
  /** How many problems of the sound stand above them, which are numbered too. */
  readonly after?: number
  /** What was baked: a rehearsal by its name with no version, since a change goes to the newest of them, or a bank that was sent whole. */
  readonly baked?: { readonly rehearsal: string } | 'whole'
  /** Whether it was only looked at, and is still to be baked. */
  readonly isUnmade?: boolean
}

/** The lines, and that it is to be baked again after them. */
export function mendLines(
  all: readonly ToMend[],
  { after = 0, baked, isUnmade = false }: OfBank = {},
): string[] {
  const rest = all.slice(IN_FULL).map(({ said }) => said.slice(0, said.indexOf(': ')))
  return [
    ...all
      .slice(0, IN_FULL)
      .flatMap(({ said, change, tool, how }, index) => [
        `${after + index + 1}. ${said}`,
        ...(change ? [`   change: ${tool ? call(tool, change) : inBank(change, baked)}`] : []),
        ...(how ? [`   ${how}`] : []),
      ]),
    ...(rest.length > 0
      ? [`and ${rest.length} more, once these are answered: ${listedShort(rest, 8)}`]
      : []),
    ...(baked && all.length > 0
      ? [
          `Then bake ${baked === 'whole' ? 'the bank' : baked.rehearsal}${isUnmade ? '' : ' again'}.`,
        ]
      : []),
  ]
}

const call = (tool: string, args: JsonObject): string => `${tool} with ${JSON.stringify(args)}`

function inBank(change: JsonObject, baked: OfBank['baked']): string {
  if (baked === undefined) return JSON.stringify(change)
  return baked === 'whole'
    ? `${JSON.stringify(change)} in the bank`
    : call('rehearse_game_audio', { from: baked.rehearsal, change })
}
