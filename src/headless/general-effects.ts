// The words that are typed first for an effect and name none here: a reverb,
// an echo, an EQ, a distortion, a lowpass. The names spelled most like such a
// word are no answer, since the nearest to "reverb" takes a room away. So each
// is answered with the effects it can mean, and with what each of them is in
// two words, or with the setting that makes it one.
// A delay and a chorus are not among them: those are effects of that name.

import { type KnownDevices } from './devices'
import { listed, plainName } from './names'
import { quoted } from './say'

type Kinds = readonly (readonly [id: string, is: string])[]

const ROOMS: Kinds = [
  ['expanse', 'any size'],
  ['plate-reverb', 'metal plate'],
  ['hall-reverb', 'large hall'],
  ['spring-reverb', 'coiled springs'],
]
const ECHOES: Kinds = [
  ['delay', 'plain repeats'],
  ['tape-echo', 'wavering tape'],
  ['analog-delay', 'dark repeats'],
  ['reverse-delay', 'played backwards'],
]
const EQS: Kinds = [
  ['eq3', 'three bands'],
  ['parametric-eq', 'four bells'],
  ['ambient-eq', 'held sounds'],
]
const DRIVES: Kinds = [
  ['saturator', 'five curves'],
  ['analog-drive', 'five circuits'],
  ['re-amp', 'an amplifier'],
]

/** A filter of one kind is an effect with that for its type. The second one moves by itself. */
const passing = (type: string, named: string): Kinds => [
  ['filter', `"type": "${type}"`],
  ['auto-filter', `"type": "${named}"`],
]

/** By the word without its capitals and signs: the effects of that kind, those that fit most sounds first. */
export const GENERAL_EFFECTS: Readonly<Record<string, Kinds>> = {
  ...{ reverb: ROOMS, reverberation: ROOMS },
  ...{ echo: ECHOES, echoes: ECHOES },
  ...{ eq: EQS, equalizer: EQS, equaliser: EQS },
  ...{ distortion: DRIVES, overdrive: DRIVES },
  lowpass: passing('lowpass', 'Lowpass'),
  highpass: passing('highpass', 'Highpass'),
  bandpass: passing('bandpass', 'Bandpass'),
}

/** What a word that means a kind of effect is answered with, and nothing for any other word. */
export function whichEffect(asked: string, known: KnownDevices): string | undefined {
  const word = plainName(asked)
  const kinds = Object.hasOwn(GENERAL_EFFECTS, word) ? GENERAL_EFFECTS[word] : []
  const there = kinds.filter(([id]) => known.describe(id) !== undefined)
  if (there.length === 0) return undefined
  const all = listed(
    there.map(([id, is]) => `${id} (${is})`),
    'or',
  )
  return `${quoted(asked)} is a kind of effect, and each has a name of its own, such as ${all}`
}
