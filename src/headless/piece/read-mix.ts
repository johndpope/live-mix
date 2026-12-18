// What a document says of the whole mix: how loud it is to be, what no peak
// goes over, what it goes through and how loud it comes there, and how it
// begins and ends. A ready chain stands for all of these but the last two. Its
// moves are read with all the others.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type KnownDevices } from '../devices'
import { type FieldReader, inside } from '../fields'
import { readEffects } from './effects'
import { MIX, type PieceMix } from './format'
import { meansMoves } from './long-moves'
import { MIX_PRESETS, mixPresetNamed, placeOfChain } from './mix-presets'

/** What a mix has when its document says nothing. */
export const USUAL_MIX = { loudness: -14, peak: -1 } as const
const FIELDS = ['preset', 'loudness', 'peak', 'effects', 'into', 'fadeIn', 'fadeOut', 'moves']

/** What stands for all of a mix but its fades and moves, and gives way to another chain. */
export const CHAIN_FIELDS = ['loudness', 'peak', 'into', 'effects']

/** A mix that was read, and how it is kept: with a chain that it names written out. */
export interface ReadMix {
  readonly mix: PieceMix
  readonly document: JsonValue | undefined
}

/** Reads what stands in "mix". */
export function readMix(
  written: JsonValue | undefined,
  devices: KnownDevices,
  reader: FieldReader,
): ReadMix {
  const alone = typeof written === 'string' ? mixPresetNamed(written) : undefined
  if (alone) reader.wrong(MIX, placeOfChain(alone))
  const given = (alone ? undefined : reader.map(written, MIX, 'what is said of the whole')) ?? {}
  reader.only(given, MIX, FIELDS, (field) => meansMoves(field, 'level'))
  const map = withChain(given as JsonObject, reader)
  const number = (
    field: 'loudness' | 'peak' | 'into' | 'fadeIn' | 'fadeOut',
    what: string,
    least: number,
    most: number,
  ): number | undefined =>
    reader.number(map[field], inside(MIX, field), { what, least, most, bring: true })
  const into = number('into', 'how loud it comes to its effects, in LUFS,', -40, -6)
  const effects = readEffects(map.effects, inside(MIX, 'effects'), devices, reader)
  if (into !== undefined && effects.length === 0 && !reader.stopped) {
    reader.mended(inside(MIX, 'into'), 'does nothing: the mix has no effects to come to')
  }
  const mix = {
    loudness:
      number('loudness', 'the loudness of the whole in LUFS', -40, -6) ?? USUAL_MIX.loudness,
    peak: number('peak', 'what no peak goes over, in dB,', -12, 0) ?? USUAL_MIX.peak,
    effects,
    ...(into !== undefined && { into }),
    fadeIn: number('fadeIn', 'the beats it takes to come in', 0, 128) ?? 0,
    fadeOut: number('fadeOut', 'the beats it takes to go out', 0, 128) ?? 0,
  }
  return { mix, document: map === given ? written : map }
}

/** A mix with the chain it names written out under what else it says. As it was where it names none that can be. */
function withChain(given: JsonObject, reader: FieldReader): JsonObject {
  const path = inside(MIX, 'preset')
  const names = MIX_PRESETS.map(({ name }) => name)
  const name = reader.word(given.preset, path, 'a chain for the mix', names)
  const chain = MIX_PRESETS.find((each) => each.name === name)
  if (!chain) return given
  if (given.effects !== undefined) {
    reader.wrong(
      inside(MIX, 'effects'),
      'stand beside "preset", and both say what the mix goes through: leave one of the two out',
    )
    return given
  }
  const { loudness, peak, into, effects } = chain.mix
  const stands = {
    loudness: given.loudness ?? loudness,
    peak: given.peak ?? peak,
    into: given.into ?? into,
    effects: structuredClone(effects),
  }
  reader.mended(
    path,
    `the chain "${chain.name}" is on, and is kept as what it stands for: ${JSON.stringify(stands)}. A change sets one of its knobs to another value by its name: {"mix": {"moves": {"ambient-eq.air": …}}}`,
  )
  const rest = Object.entries(given).filter(([key]) => !['preset', ...CHAIN_FIELDS].includes(key))
  return { ...stands, ...Object.fromEntries(rest) }
}
