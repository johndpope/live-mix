// What there is to say in one line of a thing that comes with the package:
// what is written to have it, what it is, and of its figures those that matter
// to whoever writes for it. A sound of a person's own has its line in
// `say-entry.ts`.

import { type CatalogueEntry, type CatalogueFacts, type CatalogueKind } from '../catalogue'
import { plainName } from '../names'
import { listedShort } from '../report/say'
import { amount, quoted } from '../say'
import { recipeNamed } from '../sound'
import { DRUMS_NAMED, notesSaid, secondsSaid, tuneSaid } from './say-entry'

/** What each is to a piece. */
const THINGS: Readonly<Record<CatalogueKind, string>> = {
  sound: 'instrument',
  effect: 'effect',
  recipe: 'sound effect',
}

/** Longer than this, a description is cut off at the end of a word. */
const LETTERS = 160

/** From here on a figure is told, since whoever writes for it has to reckon with it. */
const SLOW_SEC = 0.15
const RINGS_SEC = 1
const LOUDER_DB = 2
const BRIGHTER_DB = 3
/** The longest that anything was listened to after it was let go, in seconds. */
const LISTENED_SEC = 8
/** Between these a chord is neither dark nor bright, in Hz. */
const MIDDLE = [300, 1000] as const

/** What is written to have it. */
export const bankName = ({ id, preset }: Pick<CatalogueEntry, 'id' | 'preset'>): string =>
  preset === undefined ? id : `${id} with the preset ${quoted(preset)}`

/** What is written to have it, with what it is called where that says more. */
export function calledBy({ id, preset, name }: Pick<CatalogueEntry, 'id' | 'preset' | 'name'>) {
  const isCalledSo = preset !== undefined || plainName(name) === plainName(id)
  return isCalledSo ? bankName({ id, preset }) : `${id} ${quoted(name)}`
}

/** What it is called, what it is and its figures. */
export function bankHead(entry: CatalogueEntry): string {
  const { kind, family } = entry
  return `${calledBy(entry)}: ${[`${THINGS[kind]} (${family})`, ...figuresSaid(entry)].join(', ')}`
}

/** A thing that comes with the package in one line. */
export const bankLine = (entry: CatalogueEntry): string =>
  // What is said of a preset is said of the device it belongs to.
  `${bankHead(entry)}${entry.preset === undefined ? `. ${shortened(entry.about)}` : ''}`

function shortened(text: string): string {
  if (text.length <= LETTERS) return text
  const start = text.slice(0, LETTERS)
  return `${start.slice(0, start.lastIndexOf(' ')).replace(/[,:;]$/, '')} …`
}

function figuresSaid({ kind, id, words = [], family, facts }: CatalogueEntry): string[] {
  if (kind === 'recipe') {
    const goesRound = recipeNamed(id)?.recipe.loop === true
    if (goesRound || !facts) return goesRound ? ['goes round'] : []
    return [secondsSaid(facts.seconds), ...tuneSaid(rangeOf(facts))]
  }
  if (kind === 'effect') return facts ? ofEffect(facts) : []
  // A kit has drums where others have notes.
  if (words.length > 0) return [listedShort(words, DRUMS_NAMED)]
  return facts ? ofSound(facts, family !== 'bass') : []
}

/** How long an instrument or an effect sounds on. Nobody listened for longer than so many seconds. */
export const lastingSaid = (tail: number): string =>
  `${secondsSaid(tail)}${tail < LISTENED_SEC ? '' : ' or more'}`

const ringsOn = (tail: number): string => `rings on for ${lastingSaid(tail)}`

/** From which note to which it goes, where that is known of it. */
export const rangeOf = ({
  lowest,
  highest,
}: Pick<CatalogueFacts, 'lowest' | 'highest'>): readonly [number, number] | undefined =>
  lowest === undefined || highest === undefined ? undefined : [lowest, highest]

function ofSound(facts: CatalogueFacts, hasMiddle: boolean): string[] {
  const { attack = 0, tail = 0, brightness } = facts
  const range = rangeOf(facts)
  const [dark, bright] = MIDDLE
  return [
    ...(range ? [notesSaid(range)] : []),
    ...(attack < SLOW_SEC ? [] : [`comes in over ${secondsSaid(attack)}`]),
    ...(tail < RINGS_SEC ? [] : [ringsOn(tail)]),
    ...(hasMiddle && brightness < dark ? ['dark'] : []),
    ...(hasMiddle && brightness > bright ? ['bright'] : []),
  ]
}

function ofEffect({ tail = 0, louder = 0, brighter = 0 }: CatalogueFacts): string[] {
  return [
    ...(tail < RINGS_SEC ? [] : [ringsOn(tail)]),
    ...(Math.abs(louder) < LOUDER_DB
      ? []
      : [`${amount(Math.abs(louder))} dB ${louder > 0 ? 'louder' : 'quieter'}`]),
    ...(Math.abs(brighter) < BRIGHTER_DB ? [] : [brighter > 0 ? 'brighter' : 'darker']),
  ]
}
