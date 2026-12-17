// All there is to say of a thing that comes with the package: what it is, what
// is written to have it, what can be set of it, and what it is made of, so that
// something else can be made of that.

import { type PatchMaker } from '../../core/devices/patch'
import { makePhrase } from '../../core/makers'
import {
  type CatalogueDescription,
  type DescribedChain,
  type DescribedDevice,
  type DescribedPreset,
  type DescribedRecipe,
} from '../catalogue'
import { listed } from '../names'
import { bankHead, bankName } from './say-bank'
import { playedOnce, RUN, stepsOf } from './say-entry'
import { controlSaid, handleSaid } from './say-settings'

/**
 * A thing that comes with the package with all that is known of it. Where its
 * settings take more than so many letters, each is told in its first sentence.
 */
export function bankTold(told: CatalogueDescription, letters: number): string {
  const { entry } = told
  return [`${bankHead(entry)}. ${entry.about}`, ...linesOf(told, letters)].join('\n- ')
}

function linesOf(told: CatalogueDescription, letters: number): string[] {
  switch (told.of) {
    case 'device':
      return ofDevice(told, letters)
    case 'preset':
      return ofPreset(told)
    case 'chain':
      return ofChain(told)
    case 'recipe':
      return ofRecipe(told)
  }
}

const written = (value: object): string => JSON.stringify(value)
const below = (heading: string, lines: readonly string[]): string =>
  [`${heading}:`, ...lines.map((line) => `  - ${line}`)].join('\n')

const drumsSaid = (drums: readonly string[] | undefined): string[] =>
  drums ? [`drums: ${drums.join(', ')}`] : []

/** What a section has for a kit. What has notes is written as any part is. */
const inSection = (drums: readonly string[] | undefined): string =>
  drums ? `, and in a section ${stepsOf(drums)}` : ''

function ofDevice({ entry, controls, presets, drums }: DescribedDevice, letters: number): string[] {
  const { id, preset, kind } = entry
  const named = { ...(preset !== undefined && { preset }) }
  // One of its settings stands for how all of them are written.
  const [first] = Object.entries(controls).map(([name, { usual }]) => ({
    params: { [name]: usual },
  }))
  const settings = Object.entries(controls).map(([name, control]) => controlSaid(name, control))
  const isLong = settings.join('').length > letters
  const told = settings.map((each) => (isLong ? each.replace(/^(.*?\.) .*$/s, '$1') : each))
  return [
    kind === 'effect'
      ? `to use it: ${written({ device: id, ...named, ...first })} in "effects"`
      : `to play it: a part with ${written({ sound: id, ...named, ...first })}${inSection(drums)}`,
    ...drumsSaid(drums),
    ...(presets.length === 0
      ? []
      : [`presets: ${presets.map((each) => JSON.stringify(each.preset)).join(', ')}`]),
    ...(told.length === 0
      ? []
      : [
          below(
            `settings, each with what it is ${preset === undefined ? 'where nothing is said' : 'in this preset'} in brackets`,
            told,
          ),
        ]),
  ]
}

function ofPreset({ entry, instrument, effects, maker, drums }: DescribedPreset): string[] {
  const { device, ...set } = instrument
  const whole = { sound: device, ...set, ...(effects.length > 0 && { effects }) }
  return [
    `to play it: a part with ${written({ sound: entry.id })}${inSection(drums)}. "params" are those of ${device}, and go over what it has`,
    ...drumsSaid(drums),
    `the same as a part of its own, to change more of it: ${written(whole)}`,
    ...(maker ? [`${makerSaid(maker)}, and only the preset does that`] : []),
  ]
}

/** A line of single notes, a second from one to the next, to see what is made of it. */
const LINE = [60, 64, 62, 67].map((note, atSec) => ({ atSec, durSec: 0.9, note }))
/** What begins within this of a note begins with it, in seconds. */
const TOGETHER_SEC = 0.03

/** What a sound plays beside what is written: other notes, or the same ones on a second instrument. */
function makerSaid(maker: PatchMaker): string {
  const made = makePhrase(LINE, maker, { durationSec: LINE.length })
  const isWritten = made.every(({ atSec, note }) =>
    LINE.some((its) => its.note === note && Math.abs(atSec - its.atSec) < TOGETHER_SEC),
  )
  const also = Object.entries(maker.parts ?? {}).flatMap(([part, { deviceId, preset }]) =>
    made.some((its) => its.part === part) ? [bankName({ id: deviceId, preset })] : [],
  )
  return isWritten && also.length > 0
    ? `each of its notes is played on ${listed(also)} as well`
    : 'it plays notes of its own beside those that are written'
}

const ofChain = ({ entry, effects }: DescribedChain): string[] => [
  `to use it: ${written({ device: entry.id })} in "effects". It takes no settings`,
  `the same as effects of your own, to change them: ${written(effects)}`,
]

function ofRecipe({ entry: { id, facts }, recipe, kinds }: DescribedRecipe): string[] {
  const [layer] = Object.keys(recipe.layers)
  const played = recipe.loop ? RUN : playedOnce(facts?.seconds ?? 0)
  const change = { layers: { [layer]: { level: -6 } } }
  return [
    `to make it: make_sound with ${written({ from: id })}, or with what is to be different, as in ${written({ from: id, change })}`,
    `to play it as it is: a part with ${written({ sound: id })}, and in a section ${played}`,
    `written out: ${written(recipe)}`,
    ...Object.entries(kinds).map(([kind, { about, handles }]) =>
      below(
        `what can be said of a layer that is ${kind} (${about.replace(/\.$/, '')}). What moves takes a list as well, as in [0.2, 0.9]`,
        Object.entries(handles).map(([name, handle]) => handleSaid(name, handle)),
      ),
    ),
  ]
}
