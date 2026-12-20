// All there is to say of a thing that comes with the package: what it is, what
// is written to have it, what can be set of it, and what it is made of, so that
// something else can be made of that.

import { type PatchMaker } from '../../core/devices/patch'
import { makePhrase } from '../../core/makers'
import {
  type CatalogueDescription,
  type CatalogueEntry,
  type CatalogueFacts,
  type DescribedChain,
  type DescribedDevice,
  type DescribedPreset,
  type DescribedRecipe,
} from '../catalogue'
import { INTO_EFFECTS } from '../catalogue/facts'
import { pitchName } from '../music'
import { listed } from '../names'
import { pingsOf } from '../piece/drums'
import { amount } from '../say'
import { ringsOn, type SoundRecipe, strokesOf } from '../sound'
import { bankHead, bankName, lastingSaid, rangeOf } from './say-bank'
import { playedOnce, RUN, secondsSaid, stepsOf, STRUCK, tunePlayed } from './say-entry'
import { controlSaid, handleSaid } from './say-settings'
import { unevenSaid } from './say-uneven'

/**
 * A thing that comes with the package with all that is known of it. Where its
 * settings take more than so many letters, each is told in its first sentence.
 */
export function bankTold(told: CatalogueDescription, letters: number): string {
  const { entry } = told
  const { drums } = told.of === 'device' || told.of === 'preset' ? told : {}
  const head = [`${bankHead(entry)}. ${entry.about}`, ...measuredSaid(entry, drums?.at(0))]
  return [head.join(' '), ...linesOf(told, letters)].join('\n- ')
}

/** Every figure that was measured of it, with what it was counted from. The one note of a kit is its first `drum`. */
function measuredSaid({ kind, facts }: CatalogueEntry, drum: string | undefined): string[] {
  if (!facts) return []
  const { loudness, brightness, attack, tail = 0, seconds, brighter = 0 } = facts
  const level = `${amount(loudness)} LUFS`
  const centre = `centred on ${amount(brightness)} Hz`
  const there = `there ${attack ? `after ${secondsSaid(attack)}` : 'at once'}`
  switch (kind) {
    case 'sound': {
      const gone =
        tail > 0 ? `${lastingSaid(tail)} after its key is let go` : `after ${secondsSaid(seconds)}`
      const note = drum === undefined ? 'A note held for 4 s' : `Its ${drum}`
      return [`Measured: ${level} over a phrase, ${centre}. ${note} is ${there} and gone ${gone}.`]
    }
    case 'effect': {
      const more = `${amount(Math.abs(brighter))} dB ${brighter > 0 ? 'more' : 'less'}`
      const high = `${brighter === 0 ? 'as much' : more} over 2 kHz`
      const gone = tail > 0 ? `${lastingSaid(tail)} after` : 'as soon as'
      return [
        `Measured with ${INTO_EFFECTS} LUFS going in: ${level} comes out, ${centre}, with ${high}, and is gone ${gone} what goes in stops.`,
      ]
    }
    case 'recipe': {
      const lasts =
        attack === undefined
          ? `. Once round takes ${secondsSaid(seconds)}`
          : `, ${there} and gone ${secondsSaid(tail)} after its loudest moment`
      return [`Measured: ${level} where it is loudest, ${centre}${lasts}.`]
    }
  }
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

/** The drums of a kit, and those of them that ring at notes of their own. */
const drumsSaid = (drums: readonly string[] | undefined, deviceId: string): string[] =>
  drums
    ? [
        `drums: ${drums.join(', ')}`,
        ...Object.entries(pingsOf(deviceId)).flatMap(([drum, notes]) => {
          if (!drums.includes(drum)) return []
          const named = [...notes].sort((a, b) => a - b).map((note) => pitchName(note))
          return `its ${drum} rings at ${listed(named)}, moved by "tune", and stands in a key only where those fit. "ride-cymbal" is a ride with no note`
        }),
      ]
    : []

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
    ...unevenSaid(id),
    ...drumsSaid(drums, id),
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
    ...unevenSaid(device),
    ...drumsSaid(drums, device),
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
  const change = { layers: { [layer]: { level: -6 } } }
  const { steps, more } = playedSaid(id, recipe, facts)
  return [
    `to make it: make_sound with ${written({ from: id })}, or with what is to be different, as in ${written({ from: id, change })}`,
    `to play it as it is: a part with ${written({ sound: id })}, and in a section ${steps}`,
    ...more,
    `written out: ${written(recipe)}`,
    ...Object.entries(kinds).map(([kind, { about, handles }]) =>
      below(
        `what can be said of a layer that is ${kind} (${about.replace(/\.$/, '')}). What moves takes a list as well, as in [0.2, 0.9]`,
        Object.entries(handles).map(([name, handle]) => handleSaid(name, handle)),
      ),
    ),
  ]
}

/** The tempo at which it is said how many beats something lasts. */
const TEMPO = 120

/** What a section has for a recipe, and what else is to be known of playing it. */
function playedSaid(
  id: string,
  recipe: SoundRecipe,
  facts: CatalogueFacts | undefined,
): { readonly steps: string; readonly more: readonly string[] } {
  if (recipe.loop) return { steps: RUN, more: [] }
  if (strokesOf(recipe).length > 0) {
    const said =
      'an "o" is a softer and darker stroke of its own, and an "X" the hardest and brightest. Each rings on under the next. A note with a length, as in "C4:1", is stopped by a hand after that'
    return { steps: STRUCK, more: [said] }
  }
  const rolled = Object.entries(recipe.layers).find(([, { roll }]) => typeof roll === 'number')
  if (!ringsOn(recipe) || !rolled) {
    return {
      steps: `${playedOnce(facts?.seconds ?? 0)}${tunePlayed(facts && rangeOf(facts))}`,
      more: [],
    }
  }
  const [layer, { roll }] = rolled
  const shorter = { from: id, change: { layers: { [layer]: { roll: 2 } } } }
  const said = `it is full ${amount(Number(roll))} s after it begins, so begin it that long before what it leads to: ${amount((Number(roll) * TEMPO) / 60)} beats at ${TEMPO}. To have another length, make it with ${written(shorter)} and play what comes of that`
  return { steps: '"x... ...."', more: [said] }
}
