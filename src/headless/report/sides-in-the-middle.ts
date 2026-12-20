// What puts both sides of something in the middle, where it leans by itself: an
// effect with its width at 0. A change that is told has to go through, so its
// list of effects is read here by what reads it when it is sent. One of them
// that can do it is set to it, and a list that is full takes no more. Of the two
// effects that have such a width only `utility` puts the same on both sides. The
// other one, `stereo-widener`, leaves what is low where it is, so in a piece the
// first takes its place.

import { type JsonObject, type JsonValue, sameJson } from '../../core/json'
import { controlNamed, deviceNamed } from '../devices'
import { FieldReader } from '../fields'
import { readEffects } from '../piece/effects'
import { STOCK_DEVICES } from '../piece/sounds'
import { readEffects as readSoundEffects } from '../sound/read-layer'
import { movesOf, partIn } from './document'
import { mapIn } from './heard'

/** The last effect of a part that leans: it puts the same on both sides. */
export const MIDDLE = { device: 'utility', params: { width: 0 } } as const
/** That of a sound effect, which can have no `utility`. It draws the sides of what is low together no more than some of the way. */
export const MIDDLE_OF_A_SOUND = { device: 'stereo-widener', params: { width: 0 } } as const
type Middle = typeof MIDDLE | typeof MIDDLE_OF_A_SOUND

export const inTheMiddle = ({ device }: Middle): string =>
  device === 'utility'
    ? 'The effect utility with a "width" of 0 puts both of its sides in the middle'
    : `The effect ${device} with a "width" of 0 draws both of its sides together, those of what is low the least`

/** What to do where its effects take neither, which `whose` names: those of so many parts, or of one sound. */
export const noRoom = (whose: string, last: Middle, count = 1): string =>
  `${whose} leave no room for another: put ${JSON.stringify(last)} in the place of one of them${count > 1 ? ' in each' : ''}`

/** A move of a width, or of a place inside of an effect: that of a part is `pan` alone. */
const OF_SIDES = /(^|\.)width$|\.pan$/i

/** The effects of a part that put it in the middle. Undefined where they would be refused. */
export const evenedPart = (document: JsonObject, name: string): JsonValue[] | undefined =>
  evenedIn(
    partIn(document, name),
    MIDDLE,
    (effects, reader) => readEffects(effects, '', STOCK_DEVICES, reader),
    movesOf(document, name).some((move) => OF_SIDES.test(move)),
  )

/** The same of a sound effect, by its recipe. */
export const evenedSound = (recipe: JsonObject): JsonValue[] | undefined =>
  evenedIn(recipe, MIDDLE_OF_A_SOUND, (effects, reader) => readSoundEffects(effects, '', reader))

/**
 * The last of its effects that has such a width is set to it, or makes room for
 * the one that puts the same on both sides. Another one is put behind them where
 * there is none, where that one stands so already and it leans by what comes
 * after, and where a move would take it from there again.
 */
function evenedIn(
  { effects: written = [] }: JsonObject,
  last: Middle,
  read: (effects: JsonValue[], reader: FieldReader) => unknown,
  isMoved = false,
): JsonValue[] | undefined {
  const before = Array.isArray(written) ? written : [written]
  const at = isMoved ? -1 : before.map((each) => controlsOf(each) !== undefined).lastIndexOf(true)
  const own = before.map((each, index) => (index === at ? setToIt(each, last) : each))
  return [own, [...before, last]].find((all) => {
    const reader = new FieldReader()
    if (sameJson(all, before)) return false
    read(all, reader)
    return !reader.stopped
  })
}

const asMap = (effect: JsonValue): JsonObject =>
  typeof effect === 'string' ? { device: effect } : mapIn({ effect }, 'effect')

/** The controls of an effect with such a width. Undefined for any other, and for a chain, which takes no settings. */
function controlsOf(effect: JsonValue) {
  const { device } = asMap(effect)
  const known = typeof device === 'string' ? deviceNamed(device, STOCK_DEVICES) : undefined
  return known && [MIDDLE.device, MIDDLE_OF_A_SOUND.device].some((id) => id === known.id)
    ? known
    : undefined
}

/** With its width at 0, and a `pan` of its own as well: that comes after the width. Where it is the other one, `last` stands there instead. */
function setToIt(effect: JsonValue, last: Middle): JsonValue {
  const [its, known] = [asMap(effect), controlsOf(effect)]
  if (known?.id !== last.device) return last
  const params: JsonObject = {}
  for (const [name, value] of Object.entries(mapIn(its, 'params'))) {
    const control = controlNamed(known, name)
    if (control !== 'width') params[name] = control === 'pan' ? 0 : value
  }
  return { ...its, params: { ...params, width: 0 } }
}
